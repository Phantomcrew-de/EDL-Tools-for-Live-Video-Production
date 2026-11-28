#!/usr/bin/env node
/**
 * Copies build outputs to release/ under the fixed names used by the download page
 * (…/releases/latest/download/<name>) and writes SHA256SUMS.txt.
 */
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'release');
mkdirSync(out, { recursive: true });

function walk(dir, depth = 0) {
  if (!existsSync(dir) || depth > 6) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    const st = statSync(p);
    if (st.isDirectory()) return /\.(app|asar)$|node_modules|unpacked/.test(n) ? [] : walk(p, depth + 1);
    return [p];
  });
}
const arch = (n) => (/arm64|aarch64/i.test(n) ? 'arm64' : 'x64');
const rules = [
  [/\.dmg$/i, (n) => `EDL-Tool-Suite-macOS-${arch(n)}.dmg`],
  [/Setup\.exe$/i, (n) => `EDL-Tool-Suite-Windows-${arch(n)}-Setup.exe`],
  [/\.AppImage$/i, (n) => `EDL-Tool-Suite-Linux-${arch(n) === 'arm64' ? 'arm64' : 'x86_64'}.AppImage`],
  [/\.apk$/i, (n) => (/debug/i.test(n) ? 'EDL-Tool-Suite-Android-debug.apk' : 'EDL-Tool-Suite-Android.apk')]
];

const found = [...walk(join(root, 'dist')), ...walk(join(root, 'android/app/build/outputs/apk'))];
let copied = 0;
for (const file of found) {
  if (/unsigned|unaligned/i.test(basename(file))) continue; // only installable (signed) APKs
  const rule = rules.find(([re]) => re.test(file));
  if (!rule) continue;
  const target = rule[1](basename(file));
  copyFileSync(file, join(out, target));
  console.log(`${basename(file)} → release/${target}`);
  copied++;
}
const sums = readdirSync(out).filter((f) => f !== 'SHA256SUMS.txt').sort()
  .map((f) => `${createHash('sha256').update(readFileSync(join(out, f))).digest('hex')}  ${f}`);
writeFileSync(join(out, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
console.log(copied ? `\n${copied} artifact(s) in release/ + SHA256SUMS.txt` : 'No artifacts found in dist/ or android/.');
