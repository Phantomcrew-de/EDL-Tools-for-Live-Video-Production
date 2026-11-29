#!/usr/bin/env node
/**
 * Builds the self-hosting package of the web version (for upload via SFTP/FTPS to your own web space).
 *
 *   npm run build:web            → dist-web/htdocs/ (upload this folder's content)
 *                                  release/EDL-Tool-Suite-Web-<version>.zip
 *
 * The package contains only the static web app plus server hardening (.htaccess for Apache, nginx example),
 * SHA-256 checksums and upload instructions. No build tooling, no source maps, no secrets.
 */
import { fileURLToPath } from 'node:url';
import { deflateRawSync, crc32 } from 'node:zlib';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url));

/** Minimal ZIP writer with folders (deflate, UTF-8 names, Unix permissions). */
function makeZip(files, date = new Date()) {
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const local = []; const central = []; let offset = 0;
  for (const { name, data } of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const packed = deflateRawSync(data, { level: 9 });
    const useDeflate = packed.length < data.length;
    const body = useDeflate ? packed : data;
    const crc = crc32(data);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(useDeflate ? 8 : 0, 8);
    h.writeUInt16LE(dosTime, 10); h.writeUInt16LE(dosDate, 12); h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(body.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nameBuf.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x0314, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(useDeflate ? 8 : 0, 10); c.writeUInt16LE(dosTime, 12); c.writeUInt16LE(dosDate, 14); c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(body.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nameBuf.length, 28);
    c.writeUInt32LE((0o100644 << 16) >>> 0, 38); c.writeUInt32LE(offset, 42);
    local.push(h, nameBuf, body); central.push(c, nameBuf);
    offset += 30 + nameBuf.length + body.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

// fresh service worker + web SBOM so the package is consistent with the code
for (const s of ['build-sw.mjs', 'sbom-web.mjs']) {
  const r = spawnSync(process.execPath, [join(root, 'scripts', s)], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const out = join(root, 'dist-web');
const htdocs = join(out, 'htdocs');
rmSync(out, { recursive: true, force: true });
mkdirSync(htdocs, { recursive: true });

const SKIP = /(^|[\\/])(\.DS_Store|Thumbs\.db|desktop\.ini|\..*\.swp)$|\.map$/i;
cpSync(join(root, 'web'), htdocs, { recursive: true, filter: (src) => !SKIP.test(src) });
cpSync(join(root, 'server/htaccess'), join(htdocs, '.htaccess'));
cpSync(join(root, 'server/nginx.conf.example'), join(out, 'nginx.conf.example'));
if (existsSync(join(root, 'sbom/edl-tool-suite.web.cdx.json'))) cpSync(join(root, 'sbom/edl-tool-suite.web.cdx.json'), join(out, 'sbom.web.cdx.json'));

const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const sums = walk(htdocs).sort().map((f) => `${createHash('sha256').update(readFileSync(f)).digest('hex')}  htdocs/${relative(htdocs, f).split(sep).join('/')}`);
writeFileSync(join(out, 'SHA256SUMS.txt'), sums.join('\n') + '\n');

writeFileSync(join(out, 'ANLEITUNG.txt'), `EDL Tool Suite ${pkg.version} – Web-Version zum Selbst-Hosten
=============================================================

Hochladen: den INHALT des Ordners "htdocs" (inkl. der versteckten Datei ".htaccess")
in ein Verzeichnis deines Webspace, z. B. /edl/ → https://deine-domain.de/edl/

Sicher hochladen:
  • nur SFTP (Port 22) oder FTPS (FTP mit TLS, "explizit über TLS") verwenden –
    unverschlüsseltes FTP überträgt Passwort und Dateien im Klartext.
  • Mac: "Upload-FTP.command" im Projektordner erledigt das automatisch (lftp, Zertifikat wird geprüft).
  • FileZilla/Cyberduck: Protokoll "SFTP" oder "FTP – explizites FTP über TLS anfordern".
  • Versteckte Dateien anzeigen, sonst fehlt .htaccess (FileZilla: Server → Anzeige versteckter Dateien erzwingen).

Voraussetzungen am Server:
  • HTTPS mit gültigem Zertifikat (Pflicht: Service Worker, Mikrofon für den LTC-Reader, Sicherheit).
  • Apache: .htaccess wird automatisch verwendet (setzt Sicherheits-Header, HTTPS-Weiterleitung,
    sperrt Verzeichnis-Listing und versteckte Dateien).
  • nginx: Einstellungen aus nginx.conf.example in die Server-Konfiguration übernehmen.
  • Kein PHP, keine Datenbank, keine Cookies nötig. Die App speichert nur lokal im Browser.

Prüfen nach dem Upload:
  • https://deine-domain.de/edl/ öffnen, dann https://securityheaders.com mit der Adresse testen.
  • Datei-Integrität: SHA256SUMS.txt (z. B. "shasum -a 256 -c SHA256SUMS.txt" im entpackten Ordner).

Datenschutz (DSGVO):
  • Die Seiten laden keine externen Schriften/CDNs. YouTube (Player) und der Newsletter (CleverReach)
    werden erst nach Klick geladen (Zwei-Klick-Lösung).
  • privacy.html an deinen Betreiber anpassen (Name/Anschrift – die markierten Platzhalter)
    und auf dein Impressum verlinken. Server-Logs deines Hosters in deiner Datenschutzerklärung nennen.
`);

const files = walk(out).sort().map((f) => ({ name: `EDL-Tool-Suite-Web-${pkg.version}/${relative(out, f).split(sep).join('/')}`, data: readFileSync(f) }));
mkdirSync(join(root, 'release'), { recursive: true });
const zipPath = join(root, 'release', `EDL-Tool-Suite-Web-${pkg.version}.zip`);
writeFileSync(zipPath, makeZip(files));
console.log(`✓ Web package: ${relative(root, htdocs)}/ (${sums.length} files) and ${relative(root, zipPath)}`);
