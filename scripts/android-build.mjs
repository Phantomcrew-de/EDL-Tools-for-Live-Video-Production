#!/usr/bin/env node
/**
 * Builds the Android APK.
 *  - With a release keystore (env vars below) → signed release APK via `cap build`.
 *  - Without → debug-signed APK (installable, for local testing only).
 *
 *   EDL_KEYSTORE=/path/release.jks EDL_KEYSTORE_PASS=… EDL_KEY_ALIAS=edl EDL_KEY_PASS=… npm run android:apk
 *
 * Create a keystore once:  keytool -genkeypair -v -keystore release.jks -alias edl -keyalg RSA -keysize 4096 -validity 10000
 * Never commit the keystore or its passwords.
 */
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (cmd, args, cwd = root) => {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

const { EDL_KEYSTORE, EDL_KEYSTORE_PASS, EDL_KEY_ALIAS, EDL_KEY_PASS } = process.env;
if (EDL_KEYSTORE && EDL_KEYSTORE_PASS && EDL_KEY_ALIAS) {
  if (!existsSync(EDL_KEYSTORE)) { console.error('Keystore not found: ' + EDL_KEYSTORE); process.exit(1); }
  run('npx', ['cap', 'build', 'android', '--androidreleasetype', 'APK',
    '--keystorepath', EDL_KEYSTORE, '--keystorepass', EDL_KEYSTORE_PASS,
    '--keystorealias', EDL_KEY_ALIAS, '--keystorealiaspass', EDL_KEY_PASS || EDL_KEYSTORE_PASS,
    '--signing-type', 'apksigner']); // APK signature scheme v2/v3 (required on Android 11+)
} else {
  console.warn('⚠ No release keystore configured → building a debug-signed APK (for testing only).');
  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
  run(gradlew, ['assembleDebug'], join(root, 'android'));
}
