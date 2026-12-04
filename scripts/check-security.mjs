#!/usr/bin/env node
/**
 * Static security & privacy gate (runs before every build and in CI).
 * Fails on patterns that would weaken the guarantees documented in docs/SECURITY.md:
 *  - DOM-XSS sinks (innerHTML/outerHTML/insertAdjacentHTML/document.write), eval/new Function, string timers
 *  - inline <script> / inline event handlers / style="" attributes (CSP without 'unsafe-inline')
 *  - pages without a Content-Security-Policy
 *  - third-party resources other than the consent-gated YouTube player
 *  - insecure Electron webPreferences
 */
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const problems = [];
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const rel = (p) => relative(root, p);

for (const file of walk(join(root, 'web'))) {
  const src = readFileSync(file, 'utf8');
  if (file.endsWith('.js')) {
    const checks = [
      [/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|document\.write\s*\(/, 'DOM-XSS sink'],
      [/\beval\s*\(|new\s+Function\s*\(/, 'dynamic code execution'],
      [/set(Timeout|Interval)\s*\(\s*['"`]/, 'string timer'],
      [/\.setAttribute\(\s*['"]style['"]/, 'inline style attribute (blocked by CSP)']
    ];
    for (const [re, msg] of checks) if (re.test(src)) problems.push(`${rel(file)}: ${msg}`);
    const ext = src.match(/https?:\/\/[^\s'"`)]+/g) || [];
    for (const u of ext) {
      if (/^https:\/\/(www\.youtube\.com\/iframe_api|www\.youtube-nocookie\.com)/.test(u)) {
        if (!file.endsWith('tool-player.js')) problems.push(`${rel(file)}: YouTube outside the consent-gated player`);
        continue;
      }
      if (/^https:\/\/(github\.com|phantomcrew-de\.github\.io)\//.test(u)) continue; // links only, never loaded
      if (/^https:\/\/www\.buymeacoffee\.com\/phantomcrew\/?$/.test(u) && file.endsWith('shell.js')) continue; // explicit, user-clicked support link in update prompt
      if (/^https:\/\/seu2\.cleverreach\.com\//.test(u) && file.endsWith('landing.js')) continue; // newsletter form, only framed after a click (two-click)
      if (/^http:\/\/localhost/.test(u)) continue;
      if (/^https?:\/\/(www\.)?(w3\.org|apple\.com)\//.test(u)) continue;
      problems.push(`${rel(file)}: external URL ${u}`);
    }
  }
  if (file.endsWith('.html')) {
    if (!/http-equiv="Content-Security-Policy"/.test(src)) problems.push(`${rel(file)}: missing CSP`);
    if (/unsafe-inline|unsafe-eval/.test(src)) problems.push(`${rel(file)}: CSP allows unsafe-inline/eval`);
    if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(src)) problems.push(`${rel(file)}: inline <script>`);
    if (/\son[a-z]+\s*=\s*["']/i.test(src)) problems.push(`${rel(file)}: inline event handler`);
    if (/\sstyle\s*=\s*["']/i.test(src)) problems.push(`${rel(file)}: style attribute`);
    for (const m of src.matchAll(/<(script|link|img|iframe|source|video|audio)\b[^>]*\b(src|href)="(https?:)?\/\/([^"/]+)/gi)) {
      if (m[1].toLowerCase() === 'link' && !/rel="(stylesheet|preload|modulepreload|icon|manifest)"/.test(m[0])) continue;
      problems.push(`${rel(file)}: third-party resource ${m[4]}`);
    }
  }
}

const main = readFileSync(join(root, 'electron/main.js'), 'utf8');
for (const [re, msg] of [
  [/contextIsolation:\s*true/, 'contextIsolation must be true'],
  [/sandbox:\s*true/, 'sandbox must be true'],
  [/nodeIntegration:\s*false/, 'nodeIntegration must be false'],
  [/webviewTag:\s*false/, 'webviewTag must be false'],
  [/webSecurity:\s*true/, 'webSecurity must be true'],
  [/app\.enableSandbox\(\)/, 'app.enableSandbox() missing'],
  [/setWindowOpenHandler/, 'window.open handler missing'],
  [/will-navigate/, 'navigation guard missing'],
  [/setPermissionRequestHandler/, 'permission handler missing']
]) if (!re.test(main)) problems.push(`electron/main.js: ${msg}`);
if (/allowRunningInsecureContent:\s*true|experimentalFeatures:\s*true|enableBlinkFeatures/.test(main)) problems.push('electron/main.js: insecure webPreferences');

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
if (Object.keys(pkg.dependencies || {}).length) problems.push('package.json: runtime dependencies would be bundled into the app – review & add to SBOM');
const fuses = pkg.build && pkg.build.electronFuses;
if (!fuses || fuses.runAsNode !== false || fuses.onlyLoadAppFromAsar !== true) problems.push('package.json: Electron fuses not hardened');

if (problems.length) {
  console.error('✗ Security check failed:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('✓ Security check passed (XSS sinks, CSP, third-party resources, Electron hardening, fuses)');
