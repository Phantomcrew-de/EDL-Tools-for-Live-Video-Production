#!/usr/bin/env node
/**
 * Generates the CycloneDX 1.6 SBOM of the shipped application code (web/ + electron/),
 * including SHA-256 hashes of every first-party file, the runtime frameworks and the
 * external services the app can contact. The npm build-tool SBOM is produced separately
 * with `npm run sbom` (cyclonedx-npm).
 */
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const files = [...walk(join(root, 'web')), ...walk(join(root, 'electron'))]
  .filter((f) => /\.(js|mjs|html|css|webmanifest)$/.test(f))
  .map((f) => relative(root, f).split(sep).join('/'))
  .sort();
const sha = (f) => createHash('sha256').update(readFileSync(join(root, f))).digest('hex');
const devVer = (name) => String((pkg.devDependencies || {})[name] || '').replace(/^[\^~]/, '');

const bom = {
  bomFormat: 'CycloneDX',
  specVersion: '1.6',
  serialNumber: `urn:uuid:${randomUUID()}`,
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    tools: { components: [{ type: 'application', name: 'scripts/sbom-web.mjs', version: pkg.version }] },
    component: {
      type: 'application', 'bom-ref': 'edl-tool-suite', name: pkg.productName, version: pkg.version,
      description: pkg.description, licenses: [{ license: { id: 'GPL-3.0-only' } }],
      supplier: { name: 'Phantomcrew', url: ['https://phantomcrew.de'] },
      externalReferences: [{ type: 'vcs', url: pkg.repository.url }, { type: 'website', url: pkg.homepage }]
    },
    lifecycles: [{ phase: 'build' }]
  },
  components: [
    ...files.map((f) => ({
      type: 'file', 'bom-ref': `file:${f}`, name: f, version: pkg.version,
      hashes: [{ alg: 'SHA-256', content: sha(f) }], licenses: [{ license: { id: 'GPL-3.0-only' } }]
    })),
    {
      type: 'framework', 'bom-ref': 'electron', name: 'electron', version: devVer('electron'), purl: `pkg:npm/electron@${devVer('electron')}`,
      description: 'Desktop runtime (embeds Chromium and Node.js). Exact Chromium/Node versions: see Electron release notes.', licenses: [{ license: { id: 'MIT' } }],
      scope: 'required'
    },
    {
      type: 'framework', 'bom-ref': 'capacitor-android', name: '@capacitor/android', version: devVer('@capacitor/android'), purl: `pkg:npm/%40capacitor/android@${devVer('@capacitor/android')}`,
      description: 'Android runtime bridge (uses the Chromium-based Android System WebView).', licenses: [{ license: { id: 'MIT' } }], scope: 'required'
    },
    ...['@capacitor/core', '@capacitor/filesystem', '@capacitor/share'].map((n) => ({
      type: 'library', 'bom-ref': n, name: n, version: devVer(n), purl: `pkg:npm/${n.replace('@', '%40')}@${devVer(n)}`,
      licenses: [{ license: { id: 'MIT' } }], scope: 'required', description: 'Android build only'
    }))
  ],
  services: [
    {
      'bom-ref': 'svc-youtube', name: 'YouTube IFrame Player (youtube-nocookie.com)', provider: { name: 'Google Ireland Limited' },
      endpoints: ['https://www.youtube.com/iframe_api', 'https://www.youtube-nocookie.com/embed/'], authenticated: false, 'x-trust-boundary': true,
      data: [{ flow: 'outbound', classification: 'IP address, video ID, user agent (only after explicit consent)' }],
      description: 'Optional. Loaded by the review player only after user consent.'
    },
    {
      'bom-ref': 'svc-github-pages', name: 'GitHub Pages (hosting of the web version)', provider: { name: 'GitHub B.V. / GitHub Inc.' },
      endpoints: [pkg.homepage], authenticated: false, 'x-trust-boundary': true,
      data: [{ flow: 'inbound', classification: 'HTTP request metadata (server logs at GitHub)' }]
    }
  ],
  dependencies: [{ ref: 'edl-tool-suite', dependsOn: files.map((f) => `file:${f}`) }]
};
mkdirSync(join(root, 'sbom'), { recursive: true });
writeFileSync(join(root, 'sbom/edl-tool-suite.web.cdx.json'), JSON.stringify(bom, null, 2) + '\n');
console.log(`SBOM written: sbom/edl-tool-suite.web.cdx.json (${files.length} first-party files, 0 third-party runtime libraries in the web app)`);
