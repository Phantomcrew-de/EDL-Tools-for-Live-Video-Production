# Apps lokal bauen

Alle Apps verwenden **denselben Code aus `web/`**. Die Desktop-Apps bringen über Electron ein eigenes Chromium mit; die Android-App nutzt Capacitor mit dem Chromium-basierten Android System WebView.

> Hinweis zu Brave/Android: Electron lässt sich nur mit Chromium einbetten (Brave ist ein eigenständiger Browser und nicht einbettbar). Electron unterstützt kein Android – dafür ist Capacitor zuständig.

## Voraussetzungen

| Ziel | Benötigt |
|---|---|
| alle | Node.js ≥ 22.12, Git |
| macOS (.dmg) | macOS-Rechner (Xcode Command Line Tools) |
| Windows (.exe) | Windows-Rechner – oder Linux/macOS mit Wine (eingeschränkt) |
| Linux (AppImage) | Linux oder macOS |
| Android (.apk) | Android Studio (Otter 2025.2.1+) bzw. Android SDK 36, JDK 21 |

Cross-Builds sind eingeschränkt: macOS-Apps nur auf macOS. Für alle Plattformen auf einmal den Workflow `.github/workflows/release.yml` verwenden (Tag z. B. `v1.0.3` pushen – oder einfach `Publish-GitHub.command` starten).

## Autobuild (empfohlen)

Ein Skript pro Rechner prüft die Voraussetzungen, installiert die Abhängigkeiten, testet, baut und legt alles mit Prüfsummen in `release/` ab:

| Rechner | Doppelklick | Terminal | Ergebnis |
|---|---|---|---|
| **Mac** | `Build-macOS.command` | `npm run build:macos` | `EDL-Tool-Suite-macOS-arm64.dmg`, `…-macOS-x64.dmg`, `…-Linux-x86_64.AppImage`, `…-Linux-arm64.AppImage` |
| **Windows** | `Build-Windows.cmd` | `npm run build:windows` | `EDL-Tool-Suite-Windows-x64-Setup.exe`, `…-arm64-Setup.exe`, `EDL-Tool-Suite-Android(-debug).apk` |

Optionen (Auswahl):

```bash
# macOS
bash scripts/build-macos.sh --no-linux          # nur macOS
bash scripts/build-macos.sh --arch arm64 --clean
bash scripts/build-macos.sh --install-node      # Node 22 per Homebrew nachinstallieren
```

```powershell
# Windows (PowerShell oder als Argumente an Build-Windows.cmd)
Build-Windows.cmd -NoAndroid                    # nur Windows
Build-Windows.cmd -NoWindows -NewKeystore       # Release-Keystore anlegen + signiertes APK
Build-Windows.cmd -Keystore C:\keys\release.jks  # signiertes Release-APK (Passwort wird abgefragt)
```

Ohne Developer-ID signiert das Mac-Skript **ad hoc** (sonst meldet macOS auf Apple-Silicon-Rechnern „App ist beschädigt“). Ohne Keystore entsteht ein Debug-APK.

## Erstinstallation (manuell)

```bash
npm install            # erzeugt package-lock.json → committen, danach immer `npm ci`
npm test               # Kernlogik testen
npm start              # Desktop-App im Entwicklungsmodus (ohne DevTools)
EDL_DEV=1 npm start    # mit DevTools (nur unverpackt)
npm run serve          # Web-Version unter http://127.0.0.1:8787/
```

## Desktop

```bash
npm run dist:mac       # dist/ → release/EDL-Tool-Suite-macOS-arm64.dmg, …-x64.dmg
npm run dist:win       # release/EDL-Tool-Suite-Windows-x64-Setup.exe, …-arm64-Setup.exe
npm run dist:linux     # release/EDL-Tool-Suite-Linux-x86_64.AppImage, …-arm64.AppImage
```

Vor jedem Build laufen automatisch: Service-Worker-Generierung, Unit-Tests und der Security-Gate.
`scripts/collect-artifacts.mjs` benennt die Dateien so, wie die Download-Seite sie erwartet, und schreibt `release/SHA256SUMS.txt`.

**Signieren (optional, empfohlen):**

- macOS: `CSC_LINK` (Developer-ID-Zertifikat .p12, base64), `CSC_KEY_PASSWORD`, für Notarisierung `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`.
- Windows: `CSC_LINK`/`CSC_KEY_PASSWORD` oder Azure Trusted Signing (siehe electron-builder-Doku).
- Ohne Zertifikat entstehen lauffähige, aber unsignierte Builds (Gatekeeper/SmartScreen-Hinweis).

## Android

```bash
npm run android:init   # einmalig: Android-Projekt erzeugen, Rechte/Backup-Einstellungen setzen, Icons generieren
npm run android:apk    # Debug-APK (zum Testen) → release/EDL-Tool-Suite-Android-debug.apk
```

Signiertes Release-APK:

```bash
keytool -genkeypair -v -keystore release.jks -alias edl -keyalg RSA -keysize 4096 -validity 10000
EDL_KEYSTORE=$PWD/release.jks EDL_KEYSTORE_PASS=… EDL_KEY_ALIAS=edl EDL_KEY_PASS=… npm run android:apk
```

Keystore und Passwörter niemals committen (`*.jks` steht in `.gitignore`). `npm run android:open` öffnet das Projekt in Android Studio.

## Web-Version (GitHub Pages)

Einmalig in GitHub: *Settings → Pages → Source: GitHub Actions*. Danach veröffentlicht `.github/workflows/pages.yml` jeden Push auf `main` aus `web/`.
Alte Links (`EDL_Tabs.html#atem`, `EDL_for_ATEM_…html` usw.) werden über `EDL_Tabs.html` bzw. `404.html` auf die neuen Tools umgeleitet.

## SBOM

```bash
npm run sbom           # sbom/edl-tool-suite.web.cdx.json (App-Code mit SHA-256) + sbom/edl-tool-suite.npm.cdx.json (Build-Abhängigkeiten)
```

## Auf GitHub veröffentlichen (macOS)

`Publish-GitHub.command` doppelklicken (oder `bash scripts/publish-github.sh`). Das Skript ermittelt den neuesten GitHub-Release-Tag, schlägt die nächste Patch-Version vor und übernimmt sie nach Enter (oder erlaubt die Eingabe einer anderen Version). Mit `--version 1.0.6` lässt sich die Version direkt vorgeben; `--yes` übernimmt automatisch den Vorschlag. Die gewählte Version wird in `package.json`, App und Download-Seite gesetzt:

1. prüft git/Node, installiert bei Bedarf die GitHub CLI (`brew install gh`) und meldet dich mit der Berechtigung `workflow` an,
2. setzt die vorgeschlagene oder vorgegebene Version (package.json, App, Download-Seite), erzeugt `package-lock.json`, Service Worker und SBOM und führt die Tests aus,
3. verbindet den Ordner mit dem Repository (funktioniert auch bei einem entpackten ZIP), zeigt die Änderungen und pusht nach `main` (die alten, redundanten Dateien werden dabei im Repo gelöscht),
4. stellt GitHub Pages auf „GitHub Actions“ und bietet an, einen dauerhaften Android-Signaturschlüssel anzulegen (`~/.edl-tool-suite/android-release.jks`, Passwort im Schlüsselbund) und als Secret zu hinterlegen,
5. pusht den Tag der gewählten Version und verfolgt den Release-Build. Danach funktionieren die Links auf `download.html`.

Optionen: `--no-release` (nur Code hochladen), `--no-watch`, `--repo owner/name`, `--yes`. Ist ein Build fehlgeschlagen: `./Publish-GitHub.command --retry` – der Tag wird ersetzt und neu gebaut.

## GitHub aufräumen & absichern (macOS)

`GitHub-Aufraeumen.command`: schließt offene Dependabot-PRs samt Branches, schützt `main` (kein Löschen/Force-Push, CI „test“ muss grün sein – Admins dürfen direkt pushen) und die Release-Tags `v*` per Ruleset und aktiviert Dependabot-Warnungen, private Sicherheitsmeldungen und Secret-Scanning. Mehrfach ausführbar; `--dry-run` zeigt nur an.

## Web-Version auf eigenem Webspace (SFTP/FTPS)

`npm run build:web` erzeugt `dist-web/htdocs/` (hochzuladender Inhalt inkl. `.htaccess` mit Sicherheits-Headern) und `release/EDL-Tool-Suite-Web-<version>.zip` (auch im GitHub-Release). `Upload-FTP.command` baut und lädt per SFTP oder FTPS mit Zertifikats-/Host-Key-Prüfung hoch (lftp); unverschlüsseltes FTP wird verweigert, das Passwort nur abgefragt oder im Schlüsselbund gehalten.

## GitHub Pages reparieren

`Pages-Reparieren.command`: stellt Pages auf „GitHub Actions“, gibt `main` für die Umgebung `github-pages` frei, lädt den Pages-Workflow hoch (getrennte Jobs build → deploy, Deployment bei jedem Push auf `main`) und verfolgt das Deployment. Bei Fehlern landet das komplette Log in `pages-failed.log`.
