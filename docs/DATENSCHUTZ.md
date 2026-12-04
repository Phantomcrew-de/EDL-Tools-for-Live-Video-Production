# Datenschutz-Prüfung (DSGVO Art. 25 & 32) – EDL Tool Suite 1.0.3

Stand: 28.11.2026. Dies ist eine technische Prüfung, keine Rechtsberatung. Die nutzerseitige Datenschutzerklärung liegt in [`web/privacy.html`](../web/privacy.html).

## 1. Verarbeitungsübersicht

| Datenkategorie | Wo | Zweck | Empfänger | Rechtsgrundlage | Speicherdauer |
|---|---|---|---|---|---|
| Projekte, Marker, Kommentare, Arbeitsdatei, Presets, Spracheinstellung | localStorage auf dem Gerät | Vom Nutzer gewünschte Funktion | niemand | § 25 Abs. 2 Nr. 2 TDDDG; Art. 6 Abs. 1 lit. b/f | bis zur Löschung durch Nutzer |
| Geöffnete Dateien (EDL, CSV, Video, Ardour) | Arbeitsspeicher | Bearbeitung | niemand | – (verlassen das Gerät nicht) | Sitzung |
| Audiosignal (LTC-Reader) | Arbeitsspeicher, Echtzeit | Timecode-Dekodierung | niemand | Art. 6 Abs. 1 lit. b/f | nicht gespeichert |
| YouTube-Einwilligung | localStorage | Nachweis/Merken der Einwilligung | niemand | Art. 7 Abs. 1 | bis Widerruf |
| IP, Video-ID, Browserdaten | Google/YouTube | Videowiedergabe | Google Ireland / Google LLC | Art. 6 Abs. 1 lit. a, § 25 Abs. 1 TDDDG | nach Google |
| Server-Logs der Web-Version | GitHub Pages | Auslieferung, Sicherheit | GitHub | Art. 6 Abs. 1 lit. f | nach GitHub |

Der Betreiber (Phantomcrew) erhält **keine** personenbezogenen Daten. Eine Datenschutz-Folgenabschätzung (Art. 35) ist nicht erforderlich; ein Auftragsverarbeitungsvertrag ist mangels Verarbeitung im Auftrag nicht nötig (GitHub agiert als eigenständiger Hosting-Anbieter, Hinweis in der Datenschutzerklärung).

## 2. Befunde der alten Version

| # | Befund | Problem | Status |
|---|---|---|---|
| D1 | **Google Fonts** (`fonts.googleapis.com`) auf der Startseite ohne Einwilligung | Übermittlung der IP an Google; vgl. LG München I, Urt. v. 20.01.2022 – 3 O 17493/20 | ✅ entfernt, System-Schriften |
| D2 | **Buy-me-a-coffee-Widget-Skript** von `cdnjs.buymeacoffee.com` | Drittanbieter-Skript bei jedem Seitenaufruf | ✅ ersetzt durch einfachen Link |
| D3 | **Newsletter-Popup mit CleverReach-iframe** automatisch beim 2./3. Besuch, Besuchszähler im localStorage | Einbindung eines Drittanbieters ohne Einwilligung + nicht erforderliches Profiling der Besuchshäufigkeit | ✅ entfernt; Newsletter nur noch als Link; Altschlüssel werden bei „Daten löschen“ entfernt |
| D4 | **YouTube IFrame API** wurde im Player sofort geladen (auch ohne YouTube-Link), Titel-Resolver mit zweitem unsichtbarem Player | Übermittlung an Google ohne Einwilligung | ✅ Zwei-Klick-Lösung, `youtube-nocookie.com`, kein unsichtbarer Zweit-Player |
| D5 | **jsDelivr-CDN** (marked, FileSaver, JSZip, yjs) | IP-Übermittlung an CDN-Betreiber | ✅ keine CDNs mehr |
| D6 | **WebRTC-Sync (legacy)** über öffentliche Signalisierungsserver | IP-Adressen an unbekannte Dritte, keine Zugangskontrolle | ✅ entfernt |
| D7 | **Hilfe-Tab lud README über absolute URL** der GitHub-Pages-Seite (auch in Offline-/App-Kontext) | unnötiger Netzwerkzugriff | ✅ lokale, statische Hilfeseite |
| D8 | **Mikrofon** wurde beim Öffnen des LTC-Readers sofort angefragt | nicht erforderlich zum Zeitpunkt des Aufrufs | ✅ erst auf Nutzeraktion |
| D9 | **Teilen-Links** enthielten Projekttitel – Marker nicht, aber keine klare Trennung | Datenminimierung | ✅ Links enthalten nur Einstellungen und Titel, nie Marker/Kommentare |
| D10 | Keine Datenschutzerklärung, kein Weg zum Löschen lokaler Daten | Art. 12/13, Art. 17 | ✅ `privacy.html`, „Alle lokalen Daten löschen“ (Web, Desktop inkl. Cache), Widerruf YouTube |

## 3. Art. 25 – Datenschutz durch Technikgestaltung und datenschutzfreundliche Voreinstellungen

- **Lokale Verarbeitung als Architekturprinzip**: keine Server-Komponente, kein Konto und keine Telemetrie. Die Electron-Desktop-App fragt beim Start optional GitHub Releases nach einer neueren Version ab; dabei fällt die übliche IP-Adresse als Verbindungsdatum an, aber keine Projekt- oder Nutzungsdaten. Offline bleibt die App nutzbar und zeigt keinen Update-Hinweis.
- **Voreinstellungen**: YouTube aus bis zur Einwilligung („Einmal laden“ ohne Speicherung als Standardoption), Mikrofon aus, keine Cookies.
- **Datenminimierung**: Share-Links ohne Inhaltsdaten; Android-Backups (`allowBackup=false`, `dataExtractionRules`) deaktiviert, damit Projekte nicht ungefragt in Cloud-Backups landen; Windows-Deinstallation entfernt App-Daten (`deleteAppDataOnUninstall`).
- **Transparenz & Kontrolle**: Datenschutzerklärung in der App verlinkt; Löschen & Widerruf mit einem Klick.
- **Migration**: Alte Speicherschlüssel werden in das neue Namensschema überführt und danach gelöscht (keine Datenreste).

## 4. Art. 32 – Technische und organisatorische Maßnahmen

| Schutzziel | Maßnahmen |
|---|---|
| Vertraulichkeit | Keine Übertragung von Inhalten; CSP ohne Drittanbieter; Electron-Sandbox & Kontext-Isolation; Netzwerkfilter in der Desktop-App; Android ohne Cleartext/Backup; Cookie-Verschlüsselungs-Fuse |
| Integrität | XSS-Schutz, Eingabevalidierung, ASAR-Integrität, Prüfsummen, Build-Provenance, Code-Signing vorbereitet |
| Verfügbarkeit | Offline-fähig (PWA / Apps), robuste Parser mit Limits, lokale Autosicherung der Live-Marker bei jedem Klick |
| Belastbarkeit | Fallbacks (ScriptProcessor statt AudioWorklet, Kopieren ohne Clipboard-API) |
| Verfahren zur Überprüfung | CI mit Unit-, E2E- und Security-Gate, Dependabot, `npm audit`, SBOM je Release, Meldeweg in SECURITY.md |

## 5. Offene Punkte für den Betreiber

1. **Anschrift des Verantwortlichen** in `web/privacy.html` eintragen (Art. 13 Abs. 1 lit. a DSGVO) – Platzhalter ist gelb markiert.
2. **Impressum** (§ 5 DDG): Die Seiten verlinken auf `https://phantomcrew.de/impressum` – bitte prüfen, ob die URL stimmt.
3. Bei Wechsel des Hostings (z. B. eigene Domain) Abschnitt 3 der Datenschutzerklärung anpassen.
4. Bei Änderungen am Update-Check oder einer Einführung von Fehlerberichten: Datenschutzhinweise aktuell halten.
