/*!
 * EDL Tool Suite – Electron main process
 * Hardened according to the Electron security checklist:
 *  - custom privileged protocol (app://suite) instead of file://, path-traversal safe
 *  - sandbox + contextIsolation, no nodeIntegration, no webview, no remote content in the app frame
 *  - navigation & window.open locked, external links only https to an allow-list → system browser
 *  - permission handler: only audio input (LTC reader), clipboard write and fullscreen
 *  - strict CSP + security headers on every response, fuses flipped at package time
 *  - no telemetry; release checks and downloads run in the main process against fixed GitHub endpoints
 */
'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell, systemPreferences } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const https = require('node:https');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const SCHEME = 'app';
const HOST = 'suite';
const ORIGIN = `${SCHEME}://${HOST}`;
const WEB_ROOT = path.join(__dirname, '..', 'web');
const IS_DEV = !app.isPackaged && process.env.EDL_DEV === '1';
const PUBLIC_SITE = 'https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/';
const RELEASES_API = 'https://api.github.com/repos/Phantomcrew-de/EDL-Tools-for-Live-Video-Production/releases/latest';
const RELEASES_PAGE = 'https://github.com/Phantomcrew-de/EDL-Tools-for-Live-Video-Production/releases';
const UPDATE_STATE = path.join(app.getPath('userData'), 'update-state.json');
const REPOSITORY_URL = 'https://github.com/Phantomcrew-de/EDL-Tools-for-Live-Video-Production';
const COFFEE_URL = 'https://www.buymeacoffee.com/phantomcrew';
let pendingRelease = null;
let pendingUpdate = null;

// External links that may be opened in the user's default browser
const EXTERNAL_ALLOW = new Set([
  'github.com', 'phantomcrew.de', 'www.phantomcrew.de', 'phantomcrew-de.github.io',
  'www.buymeacoffee.com', 'buymeacoffee.com', 'seu2.cleverreach.com',
  'policies.google.com', 'docs.github.com', 'www.youtube.com', 'youtu.be', 'www.blackmagicdesign.com'
]);

const CSP = [
  "default-src 'self'",
  "script-src 'self' https://www.youtube.com https://s.ytimg.com",
  "style-src 'self'",
  "img-src 'self' data: blob: https://i.ytimg.com",
  "media-src 'self' blob: mediastream:",
  "connect-src 'self'",
  "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'self'"
].join('; ');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8'
};

/* ------------------------------------------------------------------ */
/* Must run before "ready"                                              */
/* ------------------------------------------------------------------ */
app.enableSandbox();
protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true }
}]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
  });
}
if (process.platform === 'win32') app.setAppUserModelId('de.phantomcrew.edlsuite');

/* ------------------------------------------------------------------ */
/* Protocol handler: app://suite/<path> → files inside the asar         */
/* ------------------------------------------------------------------ */
async function handleRequest(request) {
  let url;
  try { url = new URL(request.url); } catch { return new Response('Bad request', { status: 400 }); }
  if (url.host !== HOST || request.method !== 'GET') return new Response('Forbidden', { status: 403 });

  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { return new Response('Bad request', { status: 400 }); }
  if (rel.endsWith('/')) rel += 'app.html';
  const file = path.normalize(path.join(WEB_ROOT, rel));
  if (file !== WEB_ROOT && !file.startsWith(WEB_ROOT + path.sep)) return new Response('Forbidden', { status: 403 });
  if (/\.(md|map)$/i.test(file) || path.basename(file) === 'sw.js') return new Response('Not found', { status: 404 });

  let res;
  try { res = await net.fetch(pathToFileURL(file).toString()); } catch { return new Response('Not found', { status: 404 }); }
  if (!res.ok) return new Response('Not found', { status: 404 });
  const headers = new Headers({
    'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=(), microphone=(self)',
    'Cache-Control': 'no-cache'
  });
  return new Response(res.body, { status: 200, headers });
}

/* ------------------------------------------------------------------ */
/* Session hardening                                                   */
/* ------------------------------------------------------------------ */
function isAppOrigin(u) {
  try { return new URL(u).origin === ORIGIN; } catch { return false; }
}

function hardenSession(ses) {
  ses.setPermissionRequestHandler(async (wc, permission, callback, details) => {
    const fromApp = isAppOrigin(details.requestingUrl || wc.getURL());
    if (!fromApp) return callback(false);
    if (permission === 'media') {
      const types = details.mediaTypes || [];
      if (types.includes('video') || !types.includes('audio')) return callback(false);
      if (process.platform === 'darwin') {
        const ok = systemPreferences.getMediaAccessStatus('microphone') === 'granted' || (await systemPreferences.askForMediaAccess('microphone'));
        return callback(Boolean(ok));
      }
      return callback(true);
    }
    callback(['clipboard-sanitized-write', 'fullscreen'].includes(permission));
  });
  ses.setPermissionCheckHandler((wc, permission, requestingOrigin, details) => {
    if (requestingOrigin !== ORIGIN && !isAppOrigin(requestingOrigin)) return false;
    if (permission === 'media') return !details || details.mediaType !== 'video';
    return ['clipboard-sanitized-write', 'fullscreen'].includes(permission);
  });
  ses.setDevicePermissionHandler(() => false);
  ses.on('select-hid-device', (e) => e.preventDefault());
  ses.on('select-serial-port', (e) => e.preventDefault());
  ses.on('select-usb-device', (e) => e.preventDefault());

  // YouTube (only reachable after in-app consent) requires a Referer identifying the embedding site.
  ses.webRequest.onBeforeSendHeaders(
    { urls: ['https://www.youtube-nocookie.com/*', 'https://www.youtube.com/*'] },
    (details, cb) => {
      const h = details.requestHeaders;
      if (!h.Referer || h.Referer.startsWith(SCHEME + ':')) h.Referer = PUBLIC_SITE;
      cb({ requestHeaders: h });
    }
  );
  // Everything except our own scheme and YouTube (after consent) is blocked.
  const allowedRemote = /^https:\/\/([a-z0-9-]+\.)*(youtube-nocookie\.com|youtube\.com|ytimg\.com|googlevideo\.com|ggpht\.com|gstatic\.com|google\.com|googleapis\.com|doubleclick\.net)(:443)?\//i;
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (details, cb) => {
    cb({ cancel: !allowedRemote.test(details.url) });
  });

  ses.on('will-download', (_e, item) => {
    item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), path.basename(item.getFilename())) });
  });
}

/* ------------------------------------------------------------------ */
/* Window                                                              */
/* ------------------------------------------------------------------ */
function createWindow() {
  const win = new BrowserWindow({
    width: 1360, height: 900, minWidth: 380, minHeight: 520,
    backgroundColor: '#050816',
    title: 'EDL Tool Suite',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    show: false,
    autoHideMenuBar: process.platform !== 'darwin',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webviewTag: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
      navigateOnDragDrop: false,
      spellcheck: true,
      devTools: IS_DEV
    }
  });
  win.once('ready-to-show', () => win.show());
  win.loadURL(`${ORIGIN}/app.html`);
  return win;
}

app.on('web-contents-created', (_e, contents) => {
  contents.on('will-navigate', (e, url) => { if (!isAppOrigin(url)) { e.preventDefault(); openExternal(url); } });
  contents.on('will-redirect', (e, url) => { if (!isAppOrigin(url) && contents.getType() === 'window') e.preventDefault(); });
  contents.on('will-attach-webview', (e) => e.preventDefault());
  contents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });

  // Unsaved changes (editor): ask instead of silently blocking the close
  contents.on('will-prevent-unload', (e) => {
    const win = BrowserWindow.fromWebContents(contents);
    const de = app.getLocale().startsWith('de');
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question', buttons: de ? ['Verlassen', 'Bleiben'] : ['Leave', 'Stay'], defaultId: 1, cancelId: 1,
      title: 'EDL Tool Suite', message: de ? 'Ungespeicherte Änderungen verwerfen?' : 'Discard unsaved changes?'
    });
    if (choice === 0) e.preventDefault();
  });

  // Native context menu for text fields (Electron has none by default)
  contents.on('context-menu', (_ev, params) => {
    if (!params.isEditable && !params.selectionText) return;
    const tpl = params.isEditable
      ? [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }]
      : [{ role: 'copy' }];
    if (params.misspelledWord && params.dictionarySuggestions.length) {
      tpl.unshift(...params.dictionarySuggestions.slice(0, 4).map((s) => ({ label: s, click: () => contents.replaceMisspelling(s) })), { type: 'separator' });
    }
    Menu.buildFromTemplate(tpl).popup();
  });
});

function openExternal(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'mailto:') return shell.openExternal(u.toString());
    if (u.protocol === 'https:' && EXTERNAL_ALLOW.has(u.hostname)) return shell.openExternal(u.toString());
  } catch { /* invalid URL → ignore */ }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Release updates                                                     */
/* ------------------------------------------------------------------ */
function httpsRequest(url, { headers = {}, redirects = 0 } = {}) {
  return new Promise((resolve, reject) => {
    let parsed;
    try { parsed = new URL(url); } catch { return reject(new Error('Ungültige Update-Adresse')); }
    if (parsed.protocol !== 'https:' || !['api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'].includes(parsed.hostname)) {
      return reject(new Error('Nicht erlaubter Update-Host'));
    }
    const req = https.get(parsed, { headers: { 'User-Agent': `EDL-Tool-Suite/${app.getVersion()}`, ...headers }, timeout: 15000 }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if (redirects >= 5) return reject(new Error('Zu viele Weiterleitungen beim Update'));
        return resolve(httpsRequest(new URL(res.headers.location, parsed).toString(), { headers, redirects: redirects + 1 }));
      }
      resolve(res);
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung beim Update')));
    req.on('error', reject);
  });
}

async function getLatestRelease() {
  const res = await httpsRequest(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' } });
  if (res.statusCode !== 200) { res.resume(); throw new Error(`GitHub antwortete mit HTTP ${res.statusCode}`); }
  const chunks = [];
  for await (const chunk of res) chunks.push(chunk);
  const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!/^v\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(data.tag_name || '') || !Array.isArray(data.assets)) throw new Error('Ungültige Release-Daten');
  return data;
}

function versionParts(value) {
  return String(value).replace(/^v/, '').split(/[+-]/, 1)[0].split('.').map((part) => Number.parseInt(part, 10) || 0);
}

function isNewer(latest, current) {
  const a = versionParts(latest), b = versionParts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}

function getUpdateAsset(release) {
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  const name = process.platform === 'win32' ? `EDL-Tool-Suite-Windows-${arch}-Setup.exe`
    : process.platform === 'darwin' ? `EDL-Tool-Suite-macOS-${arch}.dmg`
      : `EDL-Tool-Suite-Linux-${arch === 'arm64' ? 'arm64' : 'x86_64'}.AppImage`;
  return release.assets.find((asset) => asset.name === name && Number.isFinite(asset.size) && asset.size > 0 && asset.size < 1_500_000_000);
}

function unusedDownloadPath(name, tag) {
  const downloads = app.getPath('downloads');
  const ext = path.extname(name), stem = path.basename(name, ext);
  const safeTag = tag.replace(/[^\w.-]/g, '_');
  let candidate = path.join(downloads, `${stem}-${safeTag}${ext}`), n = 1;
  while (fs.existsSync(candidate)) candidate = path.join(downloads, `${stem}-${safeTag}-${n++}${ext}`);
  return candidate;
}

async function downloadAsset(asset, tag) {
  const url = `https://github.com/Phantomcrew-de/EDL-Tools-for-Live-Video-Production/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(asset.name)}`;
  const target = unusedDownloadPath(asset.name, tag);
  const res = await httpsRequest(url);
  if (res.statusCode !== 200) { res.resume(); throw new Error(`Download fehlgeschlagen (HTTP ${res.statusCode})`); }
  const tmp = `${target}.part`;
  try {
    await new Promise((resolve, reject) => {
      let received = 0;
      const out = fs.createWriteStream(tmp, { flags: 'wx', mode: 0o600 });
      res.on('data', (chunk) => {
        received += chunk.length;
        if (received > 1_500_000_000) res.destroy(new Error('Update-Datei ist zu groß'));
      });
      out.on('finish', resolve);
      out.on('error', reject);
      res.on('error', reject);
      res.pipe(out);
    });
    if (fs.statSync(tmp).size !== asset.size) throw new Error('Die heruntergeladene Datei ist unvollständig');
    if (typeof asset.digest === 'string' && /^sha256:[a-f0-9]{64}$/i.test(asset.digest)) {
      const actual = await new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const input = fs.createReadStream(tmp);
        input.on('data', (chunk) => hash.update(chunk));
        input.on('error', reject);
        input.on('end', () => resolve(`sha256:${hash.digest('hex')}`));
      });
      if (actual.toLowerCase() !== asset.digest.toLowerCase()) throw new Error('SHA-256-Prüfung des Updates fehlgeschlagen');
    }
    fs.renameSync(tmp, target);
    return target;
  } catch (error) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* best-effort cleanup */ }
    throw error;
  }
}

function readSkippedVersion() {
  try {
    const saved = JSON.parse(fs.readFileSync(UPDATE_STATE, 'utf8'));
    return typeof saved.skippedTag === 'string' ? saved.skippedTag : '';
  } catch { return ''; }
}

function skipVersion(tag) {
  try {
    fs.mkdirSync(path.dirname(UPDATE_STATE), { recursive: true });
    fs.writeFileSync(UPDATE_STATE, JSON.stringify({ skippedTag: tag }), { mode: 0o600 });
  } catch { /* update check still works if preferences cannot be saved */ }
}

async function checkForUpdates() {
  if (IS_DEV) return;
  try {
    const release = await getLatestRelease();
    const current = app.getVersion();
    if (!isNewer(release.tag_name, current) || release.tag_name === readSkippedVersion()) return;
    pendingRelease = release;
    pendingUpdate = { currentVersion: current, latestTag: release.tag_name, repositoryUrl: REPOSITORY_URL, coffeeUrl: COFFEE_URL };
    const win = BrowserWindow.getAllWindows()[0];
    if (win && !win.isDestroyed()) win.webContents.send('edl:update-available', pendingUpdate);
  } catch {
    // Updates are optional; offline or inaccessible GitHub must not interrupt app startup.
  }
}

function isAppSender(event) {
  return Boolean(event.senderFrame && isAppOrigin(event.senderFrame.url));
}

ipcMain.handle('edl:update-info', (event) => isAppSender(event) ? pendingUpdate : null);
ipcMain.handle('edl:update-action', async (event, action) => {
  if (!isAppSender(event) || !pendingUpdate || !pendingRelease) throw new Error('forbidden');
  const tag = pendingUpdate.latestTag;
  if (action === 'later') {
    pendingUpdate = null;
    pendingRelease = null;
    return { ok: true };
  }
  if (action === 'skip') {
    skipVersion(tag);
    pendingUpdate = null;
    pendingRelease = null;
    return { ok: true };
  }
  if (action !== 'update') throw new Error('invalid action');
  const asset = getUpdateAsset(pendingRelease);
  if (!asset) throw new Error('Für dieses System ist kein passendes Installationspaket im Release vorhanden.');
  const filepath = await downloadAsset(asset, tag);
  if (process.platform === 'linux') {
    fs.chmodSync(filepath, 0o700);
    const child = spawn(filepath, [], { detached: true, stdio: 'ignore' });
    child.unref();
  } else {
    const openError = await shell.openPath(filepath);
    if (openError) throw new Error(openError);
  }
  pendingUpdate = null;
  pendingRelease = null;
  return { ok: true, filepath };
});

/* ------------------------------------------------------------------ */
/* IPC (validated sender)                                              */
/* ------------------------------------------------------------------ */
ipcMain.handle('edl:clear-data', async (event) => {
  if (!event.senderFrame || !isAppOrigin(event.senderFrame.url)) throw new Error('forbidden');
  await session.defaultSession.clearStorageData();
  await session.defaultSession.clearCache();
  return true;
});

/* ------------------------------------------------------------------ */
/* Menu                                                                */
/* ------------------------------------------------------------------ */
function buildMenu() {
  const de = app.getLocale().startsWith('de');
  const isMac = process.platform === 'darwin';
  const tpl = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    {
      label: de ? 'Ansicht' : 'View',
      submenu: [
        { role: 'reload' }, { type: 'separator' },
        { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(IS_DEV ? [{ role: 'toggleDevTools' }] : [])
      ]
    },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [
        { label: de ? 'Projekt auf GitHub' : 'Project on GitHub', click: () => openExternal('https://github.com/Phantomcrew-de/EDL-Tools-for-Live-Video-Production') },
        { label: de ? 'Neue Version suchen …' : 'Check for new version …', click: () => openExternal('https://github.com/Phantomcrew-de/EDL-Tools-for-Live-Video-Production/releases/latest') },
        { label: de ? 'Sicherheitslücke melden' : 'Report a vulnerability', click: () => openExternal('https://github.com/Phantomcrew-de/EDL-Tools-for-Live-Video-Production/security/policy') },
        { type: 'separator' },
        { label: `EDL Tool Suite ${app.getVersion()}`, enabled: false }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

/* ------------------------------------------------------------------ */
app.whenReady().then(() => {
  protocol.handle(SCHEME, handleRequest);
  hardenSession(session.defaultSession);
  buildMenu();
  createWindow();
  setTimeout(() => { void checkForUpdates(); }, 1200);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
