# Changelog

## Unreleased / Unveröffentlicht — 2026-12-04

### Sicherheit / Security
- **DE:** Wir haben technische Komponenten aktualisiert, die beim Erstellen und Verpacken der App verwendet werden. Damit sind bekannte Sicherheitslücken geschlossen – unter anderem beim Verarbeiten von Paket- und Archivdateien. An Bedienung und Funktionen ändert sich nichts; die geprüften App-Funktionen laufen weiterhin wie erwartet.
- **EN:** We updated technical components used to build and package the app. This closes known security vulnerabilities, including issues related to handling package and archive files. The app’s features and controls are unchanged, and the checked app functions continue to work as expected.

## 1.0.3 – 2026-11-29

### Neu
- **Eine Suite, ein Design**: gemeinsames Design-System (`web/assets/css/suite.css`), einheitliche Komponenten, DE/EN-Umschaltung, die in allen Tools synchron bleibt.
- **Desktop-Apps** (macOS, Windows, Linux AppImage) mit Electron 45 und eingebettetem Chromium; **Android-App** über Capacitor 8.
- **Download-Seite** (`download.html`): Hero mit App-Vorschau und Download-Button für das erkannte System (inkl. CPU-Architektur), Plattform-Karten mit Installationsschritten, Ablauf der Werkzeuge, Prüfsummen/SBOM/Selbst-bauen, FAQ; Hinweisbanner in der Web-App.
- **EDL Editor** vereint den früheren Offset-Editor und Color-Replacer: Offset (Auswahl/alle), Framerate-Umrechnung, Farb-Tausch, Bearbeiten, Sortieren, Rückgängig.
- **Konverter** vereint EDL-Konverter, EDL→Ardour, Ardour→EDL und EDL→FCPXML; mehrere Dateien → ZIP.
- **LTC** (bisher nightly) als festes Tool: Generator, Reader mit automatischer Framerate-Erkennung, A/B-Vergleich – jetzt auf dem Audio-Thread (AudioWorklet).
- **Arbeitsdatei-Leiste**: zeigt unter den Tabs die zuletzt bearbeitete Datei (Marker, Framerate, zuletzt bearbeitet in …). Mit „Weiter in Player / Editor / Konverter“ wird sie gezielt in den gewählten Tab geladen – ohne Klick bleiben die anderen Tabs unverändert. Öffnen per Klick oder Drag & Drop, Speichern als EDL. (Die alte Tab-Roundtrip-Funktion war nie verdrahtet.)
- **Autobuild-Skripte**: `Build-macOS.command` (macOS + Linux) und `Build-Windows.cmd` (Windows + Android) mit Voraussetzungs-Check, Tests, Signatur-Erkennung (ad hoc auf dem Mac, Keystore-Abfrage für Android) und Prüfsummen.
- Tastatur-Shortcuts (Live: 1–9/0; Player: M, Leertaste, ←/→; Editor: Strg/⌘+Z), Start-TC im Player.
- Datenschutzerklärung, „Alle lokalen Daten löschen“, YouTube-Zwei-Klick-Lösung.
- Unit-, Browser- und E2E-Tests, Security-Gate, SBOM, CI/Release/Pages-Workflows.

- **Startseite** (`index.html`) im Original-Design mit den Original-Screenshots (Smartphone-Viewer, Wellen-Hintergrund) – ergänzt um „⬇️ App herunterladen“. Für die CSP wurden Styles/Skripte ausgelagert; Google Fonts, das Buy-me-a-coffee-Skript und das automatisch eingeblendete Newsletter-iframe (samt Besuchszähler) wurden durch datenschutzkonforme Varianten ersetzt (System-Schrift, einfacher Link, Newsletter per Zwei-Klick).

### Fehlerbehebungen (Auswahl)
- Live: Framezähler konnte `fps` erreichen (z. B. `…:25` bei 25 fps) → ungültige Timecodes. Jetzt `floor`, max. `fps-1`.
- Live: Zeitzone ohne Sommerzeit → neue Option „Systemzeit“.
- Live: `prompt()` funktioniert in Electron nicht → eigene Dialoge.
- Player: Framerate fest auf 30 fps → EDLs aus EDL Live (25 fps) landeten an falscher Stelle. Framerate wählbar, Start-TC.
- Player: EDL-Ereignisnummern wurden ab 100 vierstellig/inkonsistent.
- Offset-Editor: Löschen eines Eintrags verschob beim Speichern alle folgenden Kommentare auf falsche Events.
- Tabs: Farb-Tool verwies auf nicht existierende `EDL_Color_Replace_1_2_DE.html`; verschachtelte `if`-Blöcke setzten die Sprache des Color-Tabs nie.
- Manifest/Service Worker mit absoluten Pfaden und nicht existierenden Dateien (`/css/styles.css`, `/js/main.js`) – auf GitHub Pages defekt.
- LTC-Generator: Bit-Timing auf ganze Samples gerundet (29,97/23,976 fps liefen falsch und wurden nur durch Resync kaschiert) → fraktionaler Akkumulator; Binary-Group-Flags für Datum falsch gesetzt (alle drei Bits); 48/50/60 fps wurden als ungültige LTC-Frames (> 39) kodiert → Frame-Paare nach ST 12; Drop-Frame-Zählung fehlte.
- LTC-Reader: Frames ≥ 30 wurden verworfen, Zeitzone fest „+1“, Kalibrierung nur einmalig; jetzt adaptiver Decoder mit Hysterese, Polaritätsunabhängig.
- Konverter: `<script src>` mit Inline-Code, CSV-Formel-Injection, Ardour-ID-Zähler wurde nicht fortgeschrieben.

### Entfernt (redundant/veraltet)
`EDL_for_ATEM_live_production_1_1_{DE,EN}.html`, `…_1_2_{DE,EN}.html`, `edl_core_logic.js`, `EDL_video_player_for_resolve_1_1_{DE,EN}.html`, `…_2_0_EN_DE.html`, `edl_review_player_2_1_beta.html`, `EDL_Offset_Editor_1_1_EN.html`, `EDL_Color_Replace_1_2_EN.html`, `EDL_converter.html`, `EDL_to_ardour.html`, `help.html` (README-Loader über CDN), `css/style.css`, `js/pwa-register.js`, `service-worker.js`, `manifest.json`, kompletter Ordner `legacy/` (inkl. WebRTC-Sync), `beta/`, `nightly/`, `screenshots/`, `icons/windows11/`, `icons/ios/`, `icons/android/`.
Alte Links werden auf die neuen Tools umgeleitet.
