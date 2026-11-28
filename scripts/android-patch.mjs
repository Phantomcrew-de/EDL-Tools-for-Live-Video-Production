#!/usr/bin/env node
/**
 * Applies the app's privacy & permission settings to the Capacitor Android project
 * (idempotent – runs after `cap add android` and every `cap sync`).
 *  - RECORD_AUDIO / MODIFY_AUDIO_SETTINGS for the LTC reader (runtime-requested by the WebView bridge)
 *  - allowBackup=false and dataExtractionRules → local projects are not copied to cloud backups (DSGVO Art. 25)
 *  - no cleartext traffic
 */
import { fileURLToPath } from 'node:url';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const manifestPath = join(root, 'android/app/src/main/AndroidManifest.xml');
if (!existsSync(manifestPath)) {
  console.error('Android project not found – run "npm run android:init" first.');
  process.exit(1);
}
let xml = readFileSync(manifestPath, 'utf8');

for (const perm of ['android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS']) {
  if (!xml.includes(perm)) xml = xml.replace(/(<application\b)/, `<uses-permission android:name="${perm}" />\n    $1`);
}
const setAttr = (name, value) => {
  const re = new RegExp(`android:${name}="[^"]*"`);
  if (re.test(xml)) xml = xml.replace(re, `android:${name}="${value}"`);
  else xml = xml.replace(/<application\b/, `<application android:${name}="${value}"`);
};
setAttr('allowBackup', 'false');
setAttr('fullBackupContent', 'false');
setAttr('usesCleartextTraffic', 'false');
setAttr('dataExtractionRules', '@xml/data_extraction_rules');
writeFileSync(manifestPath, xml);

const rules = join(root, 'android/app/src/main/res/xml/data_extraction_rules.xml');
mkdirSync(dirname(rules), { recursive: true });
writeFileSync(rules, `<?xml version="1.0" encoding="utf-8"?>
<!-- Nothing of the app is included in cloud backups or device-to-device transfers. -->
<data-extraction-rules>
  <cloud-backup><exclude domain="root" path="." /><exclude domain="file" path="." /><exclude domain="database" path="." /><exclude domain="sharedpref" path="." /><exclude domain="external" path="." /></cloud-backup>
  <device-transfer><exclude domain="root" path="." /><exclude domain="file" path="." /><exclude domain="database" path="." /><exclude domain="sharedpref" path="." /><exclude domain="external" path="." /></device-transfer>
</data-extraction-rules>
`);
// Release builds: lint findings in the generated Capacitor template must not abort the CI build
const gradleApp = join(root, 'android/app/build.gradle');
if (existsSync(gradleApp)) {
  let g = readFileSync(gradleApp, 'utf8');
  if (!g.includes('EDL-PATCH lint')) {
    g += `\n// EDL-PATCH lint\nandroid {\n    lint {\n        checkReleaseBuilds false\n        abortOnError false\n    }\n}\n`;
    writeFileSync(gradleApp, g);
  }
}
console.log('AndroidManifest patched (audio permission, no backup, no cleartext).');
