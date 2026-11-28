#!/usr/bin/env node
/**
 * Builds the Android APK.
 *  - With a release keystore (env vars below): Gradle assembleRelease → zipalign → apksigner (v2/v3 signature,
 *    required on Android 11+) → verify. Output: android/app/build/outputs/apk/release/app-release.apk
 *  - Without: debug-signed APK (installable, for local testing only).
 *
 *   EDL_KEYSTORE=/path/release.jks EDL_KEYSTORE_PASS=… EDL_KEY_ALIAS=edl EDL_KEY_PASS=… npm run android:apk
 *
 * Create a keystore once:  keytool -genkeypair -v -keystore release.jks -alias edl -keyalg RSA -keysize 4096 -validity 10000
 * Never commit the keystore or its passwords (they are passed to apksigner via environment, not the command line).
 */
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const androidDir = join(root, 'android');
const win = process.platform === 'win32';
const run = (cmd, args, cwd = root, env = process.env) => {
  console.log('› ' + [cmd, ...args].join(' '));
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: win, env });
  if (r.status !== 0) { console.error(`✗ ${cmd} failed (exit ${r.status})`); process.exit(r.status ?? 1); }
};
if (!existsSync(androidDir)) { console.error('Android project not found – run "npm run android:init" first.'); process.exit(1); }
const gradlew = win ? 'gradlew.bat' : './gradlew';

const { EDL_KEYSTORE, EDL_KEYSTORE_PASS, EDL_KEY_ALIAS, EDL_KEY_PASS } = process.env;
if (!(EDL_KEYSTORE && EDL_KEYSTORE_PASS && EDL_KEY_ALIAS)) {
  console.warn('⚠ No release keystore configured → building a debug-signed APK (for testing only).');
  run(gradlew, ['assembleDebug', '--no-daemon', '--stacktrace'], androidDir);
  process.exit(0);
}
if (!existsSync(EDL_KEYSTORE)) { console.error('Keystore not found: ' + EDL_KEYSTORE); process.exit(1); }

// newest installed build-tools (zipalign + apksigner)
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
  (win ? join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk') : join(process.env.HOME || '', process.platform === 'darwin' ? 'Library/Android/sdk' : 'Android/Sdk'));
const btDir = join(sdk, 'build-tools');
const verNum = (v) => v.split(/[.-]/).map((x) => parseInt(x, 10) || 0);
const cmp = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
const versions = existsSync(btDir) ? readdirSync(btDir).filter((v) => /^\d/.test(v)).sort(cmp) : [];
if (!versions.length) { console.error(`✗ Android build-tools not found in ${btDir} (set ANDROID_HOME).`); process.exit(1); }
const bt = join(btDir, versions.at(-1));
const zipalign = join(bt, win ? 'zipalign.exe' : 'zipalign');
const apksigner = join(bt, win ? 'apksigner.bat' : 'apksigner');
console.log('build-tools ' + versions.at(-1));

run(gradlew, ['assembleRelease', '--no-daemon', '--stacktrace'], androidDir);

const outDir = join(androidDir, 'app/build/outputs/apk/release');
const unsigned = readdirSync(outDir).find((f) => /unsigned\.apk$/i.test(f)) || readdirSync(outDir).find((f) => /\.apk$/i.test(f));
if (!unsigned) { console.error('✗ No release APK produced in ' + outDir); process.exit(1); }
const aligned = join(outDir, 'app-release-aligned.tmp.apk');
const signed = join(outDir, 'app-release.apk');
rmSync(signed, { force: true });
run(zipalign, ['-p', '-f', '4', join(outDir, unsigned), aligned]);
const env = { ...process.env, EDL_KS_PASS: EDL_KEYSTORE_PASS, EDL_K_PASS: EDL_KEY_PASS || EDL_KEYSTORE_PASS };
run(apksigner, ['sign', '--ks', EDL_KEYSTORE, '--ks-pass', 'env:EDL_KS_PASS', '--ks-key-alias', EDL_KEY_ALIAS,
  '--key-pass', 'env:EDL_K_PASS', '--out', signed, aligned], root, env);
rmSync(aligned, { force: true });
rmSync(signed + '.idsig', { force: true });
run(apksigner, ['verify', '--verbose', '--print-certs', signed]);
if (unsigned !== 'app-release.apk') rmSync(join(outDir, unsigned), { force: true });
console.log('✓ Signed APK: ' + signed);
