# Sicherheitsprüfung EDL Tool Suite 1.0.3

Stand: 28.11.2026 · Prüfgegenstand: Web-Version (`web/`), Desktop-App (`electron/`), Android-App (Capacitor) · Grundlage: Code-Review des alten Repos (Versionen 0.1 – 2.1 beta, `nightly/`, `beta/`, `legacy/`) und der Neufassung.

Referenzen: OWASP Top 10:2025, OWASP ASVS 5.0, NIST SP 800-218 (SSDF 1.1), Electron Security Checklist, DSGVO Art. 25/32 (siehe [DATENSCHUTZ.md](DATENSCHUTZ.md)).

> Ergebnis: Die Suite hat keine Server-Komponente, keine Benutzerkonten und verarbeitet ausschließlich lokale Dateien. Die relevante Angriffsfläche sind **manipulierte Eingabedateien** (EDL, CSV, Ardour-XML), **URL-Parameter/Deep-Links**, **Drittanbieter-Code** (CDNs, YouTube) und – bei der Desktop-App – die **Ausweitung von Web-Schwachstellen auf das Betriebssystem**. Alle gefundenen Schwachstellen mit Ausnahme der unten genannten Restrisiken sind behoben.

---

## 1. Befunde in der alten Version und Behebung

| # | Befund (alt) | Schwere | OWASP 2025 | Behebung in 1.0.3 |
|---|---|---|---|---|
| S1 | **DOM-XSS durch Dateiinhalte**: Offset-Editor schrieb Kommentare aus geladenen EDLs per `innerHTML` (`value="${entry.comment}"`) – eine präparierte EDL konnte Skript ausführen. Gleiches Muster in EDL Live (`innerHTML` mit Timecodes/Kommentaren, Custom-Button-Labels/Emojis). | Hoch | A05 Injection | Kein `innerHTML` mehr. Alle Ausgaben über DOM-API/`textContent` (`UI.h()`); statischer Gate `scripts/check-security.mjs` verhindert Rückfall. |
| S2 | **Keine Content-Security-Policy**, inline `<script>`, `onclick=`-Attribute. | Mittel | A02 Security Misconfiguration | Strikte CSP auf jeder Seite (`script-src 'self'`, kein `unsafe-inline`/`unsafe-eval`, `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`); in der Desktop-App zusätzlich als HTTP-Header inkl. `frame-ancestors`. |
| S3 | **Supply-Chain**: Skripte ungepinnt von CDNs (`jsdelivr` marked, FileSaver, JSZip, `yjs`/`y-webrtc` als `+esm`, Buy-me-a-coffee-Widget), ohne Subresource Integrity. Eine kompromittierte CDN-Version hätte volle Kontrolle über die Seite gehabt. | Hoch | A03 Software Supply Chain Failures | Null Laufzeit-Abhängigkeiten von Dritten: ZIP-Writer, Downloads, Markdown-Hilfe selbst implementiert bzw. ersetzt. SBOM listet alle Dateien mit SHA-256. |
| S4 | **`postMessage` mit `'*'` und ohne Absenderprüfung** zwischen Tab-Shell und Tools; `window.message`-Handler akzeptierte Nachrichten jeder Herkunft. | Mittel | A01 Broken Access Control | Ziel-Origin = eigener Origin; Empfang nur von `location.origin` **und** bekannter `event.source` (Shell ↔ eigenes iframe); Typ- und Größenprüfung (≤ 10 MB). |
| S5 | **CSS-Selector-Injection / DoS**: Projektnamen aus URL (`?title=`) in `querySelector(\`option[value="${name}"]\`)`. | Niedrig | A05 | Kein Selektor-Bau aus Daten; URL-Parameter werden validiert (Whitelist, Länge, Wertebereich). |
| S6 | **CSV-/Formel-Injection** im Konverter-Export (Marker-Texte wie `=HYPERLINK(...)`). | Niedrig | A05 | `csvEscape()` neutralisiert führende `= + - @ Tab CR` und quotet alle Felder. |
| S7 | **XML-Injection** in Ardour-Export (Escaping ohne `>` und `'`), FCPXML ok. | Niedrig | A05 | Vollständiges XML-Escaping, Ardour-ID-Zähler wird konsistent fortgeschrieben (sonst Session-Korruption). |
| S8 | **Unbegrenzte Dateigrößen** beim Einlesen. | Niedrig | A10 Mishandling of Exceptional Conditions | Größenlimit 10 MB (Ardour-Session 50 MB), max. 20 000 Events, robuste Parser ohne Exceptions bei Müll-Eingaben; `try/catch` um Storage (Quota, Privatmodus). |
| S9 | **WebRTC-Peer-Sync (legacy)** über öffentliche Signalisierungs-Server mit erratbaren 6-Hex-Raum-IDs – fremde Teilnehmer konnten Marker lesen/überschreiben, IP-Adressen wurden an Dritte übertragen. | Mittel | A01, A04 | Experimentelle Funktion entfernt. |
| S10 | **Service Worker** cachte jede Antwort, auch fremder Origins, Cache wurde nie versioniert; Manifest/SW mit absoluten Pfaden (auf GitHub Pages defekt). | Niedrig | A02/A08 | Generierter SW mit Content-Hash im Cache-Namen, nur Same-Origin, relative Pfade. |
| S11 | **`window.onbeforeunload` gab immer einen String zurück** – in Electron blockiert das das Schließen des Fensters ohne Rückfrage. | Funktional | – | Entfernt; nur der Editor warnt bei ungespeicherten Änderungen, Electron zeigt dafür einen nativen Dialog. |
| S12 | **Mikrofonzugriff beim Laden** (LTC-Reader rief `getUserMedia` sofort auf). | Niedrig (Privacy) | A04 Insecure Design | Zugriff erst nach Klick („Geräte laden“/„Start“), nur Audio. |

Weitere behobene Fehler (nicht sicherheitsrelevant) stehen im [CHANGELOG](../CHANGELOG.md).

## 2. OWASP Top 10:2025 – Abdeckung

| Kategorie | Bewertung / Maßnahmen |
|---|---|
| A01 Broken Access Control | Keine Server-Ressourcen. Origin-geprüftes Messaging (S4). Electron: Navigation & `window.open` gesperrt, Permission-Handler (nur Audio-Eingang, Zwischenablage, Vollbild), `app://`-Protokoll mit Pfad-Traversal-Schutz. |
| A02 Security Misconfiguration | CSP, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP (Desktop-Header), keine Debug-Tools im Release, Android ohne Cleartext, ohne Backup, WebView-Debugging aus. |
| A03 Software Supply Chain Failures | Keine Laufzeit-Abhängigkeiten im Web-Code; Build-Tools über `package-lock.json` + `npm ci`; Dependabot; `npm audit` in CI; SBOM (CycloneDX 1.6) + SHA-256-Prüfsummen + Build-Provenance-Attestation (SLSA) je Release. |
| A04 Cryptographic Failures | Keine Geheimnisse im Produkt. Electron-Fuse `enableCookieEncryption`. Netzwerkverbindungen nutzen HTTPS (GitHub Releases, GitHub Pages, YouTube). |
| A05 Injection | XSS-Senken eliminiert und per Gate verboten (S1), CSV/XML-Escaping (S6, S7), kein `eval`/`new Function`. |
| A06 Insecure Design | Datenminimierung (keine Marker in Share-Links), Einwilligung vor YouTube, Mikrofon erst auf Nutzeraktion, lokale Datenlöschung per Knopf. |
| A07 Authentication Failures | Nicht anwendbar (keine Konten). |
| A08 Software or Data Integrity Failures | ASAR-Integritätsprüfung + `onlyLoadAppFromAsar` (Desktop), signierbare Builds (macOS/Windows/Android), Prüfsummen, Attestation. Updates werden ausschließlich über HTTPS vom fest konfigurierten GitHub-Release-Repository bezogen und nach Nutzeraktion gestartet. |
| A09 Logging & Alerting Failures | Client-only ohne Telemetrie (bewusst, DSGVO). Sicherheitsmeldungen über SECURITY.md / GitHub Private Advisories. |
| A10 Mishandling of Exceptional Conditions | Größen-/Anzahlgrenzen, defensives Parsen, Fehler als Toast statt Abbruch, `try/catch` um Storage/Audio/Clipboard, Fallback ScriptProcessor wenn AudioWorklet fehlt. |

## 3. OWASP ASVS 5.0 – ausgewählte Anforderungen (Ziel: Level 1, relevante Level-2-Punkte)

Nicht anwendbar sind die Kapitel zu Authentifizierung, Sitzungen, Autorisierung serverseitiger Ressourcen, OAuth, API-Server und Datenbanken.

| ASVS-Bereich | Anforderung (sinngemäß) | Status |
|---|---|---|
| V1 Encoding & Sanitization | Kontextgerechtes Output-Encoding; keine dynamische Code-Ausführung | ✅ DOM-API, kein `innerHTML`, kein `eval` |
| V1 | Schutz vor CSV-/Formel-Injection beim Export | ✅ `csvEscape()` |
| V1 | XML-Ausgabe korrekt escaped | ✅ `xmlEscape()` |
| V2 Validation & Business Logic | Eingaben (TC, Offsets, FPS, URL-Parameter) gegen erlaubte Werte/Bereiche validiert | ✅ `parseTC`, `parseOffset`, `parseFps`, Param-Whitelist |
| V3 Web Frontend Security | CSP ohne `unsafe-inline`; `object-src 'none'`; `base-uri` | ✅ |
| V3 | `X-Content-Type-Options: nosniff`, Referrer-Policy | ✅ Desktop (Header), Web: Meta-Referrer (GitHub Pages erlaubt keine eigenen Header → Restrisiko R2) |
| V3 | `postMessage` validiert Origin und Nachrichtenstruktur | ✅ |
| V3 | Externe Links mit `rel="noopener noreferrer"` | ✅ |
| V3 | Keine Ressourcen von Drittanbietern ohne Integritätsschutz | ✅ (YouTube nur per iframe nach Einwilligung) |
| V5 File Handling | Größenlimits für hochgeladene Dateien; Dateiinhalt nie als Code interpretiert | ✅ |
| V5 | Dateinamen beim Download bereinigt | ✅ `safeFilename()` (Windows-reservierte Namen, Pfadtrenner) |
| V12 Secure Communication | Nur HTTPS für entfernte Ressourcen | ✅ |
| V13 Configuration | Keine Debug-Funktionen in Produktion; Abhängigkeiten aktuell, Inventar vorhanden | ✅ DevTools nur mit `EDL_DEV=1` im unverpackten Modus; SBOM |
| V14 Data Protection | Sensible Daten nicht in URLs; lokale Daten löschbar | ✅ Share-Links enthalten nur Einstellungen |
| V15 Secure Coding & Architecture | Dokumentierte Abhängigkeiten, minimale Rechte, Sandbox | ✅ |
| V16 Security Logging | Sicherheitsrelevante Fehler nicht stumm verschlucken | ⚠️ Fehler werden dem Nutzer angezeigt, aber nicht zentral protokolliert (bewusst, siehe A09) |

## 4. Electron-Sicherheitscheckliste

| Punkt | Umsetzung (`electron/main.js`) |
|---|---|
| Nur lokale, eigene Inhalte | `app://suite` (privilegiertes Custom-Protokoll, kein `file://`), YouTube nur als iframe |
| `contextIsolation`, `sandbox`, `nodeIntegration: false` | ✅ + `app.enableSandbox()` für alle Renderer |
| Minimaler Preload | Nur `edlNative.platform` und `clearData()` (IPC mit Absenderprüfung) |
| CSP | Header-CSP für alle Antworten |
| Navigation / neue Fenster | `will-navigate`, `will-redirect`, `setWindowOpenHandler` → nur HTTPS-Allow-List im Systembrowser |
| `<webview>` | deaktiviert + `will-attach-webview` blockiert |
| Berechtigungen | Request- und Check-Handler: nur Mikrofon (kein Video), Zwischenablage, Vollbild; HID/Serial/USB abgelehnt; macOS-Mikrofondialog |
| Netzwerk | Im Renderer erlaubt `onBeforeRequest` nur YouTube/Google-Hosts (nach Einwilligung erreichbar); der Hauptprozess fragt beim Start optional GitHub Releases ab und lädt ausschließlich fest benannte Release-Artefakte über HTTPS herunter |
| Fuses | `runAsNode`, `NODE_OPTIONS`, `--inspect` aus; ASAR-Integrität, `onlyLoadAppFromAsar`, Cookie-Verschlüsselung an; kein `file://`-Sonderrecht |
| Aktuelle Electron-Version | Electron 45 (unterstützte Linie), Dependabot-Gruppe `electron` |
| macOS Hardened Runtime | Entitlements nur JIT + Audio-Input |

## 5. NIST SSDF (SP 800-218) – Umsetzung im Projekt

| Praxis | Umsetzung |
|---|---|
| **PO.1** Sicherheitsanforderungen definieren | Dieses Dokument, DATENSCHUTZ.md, Gate-Regeln in `check-security.mjs` |
| **PO.3** Toolchains | CI (`ci.yml`), reproduzierbar via `npm ci` + Lockfile, Node 22 fixiert |
| **PO.5** Sichere Umgebungen | Workflows mit `permissions: contents: read`, `persist-credentials: false`, Secrets nur im Release-Job |
| **PS.1** Code schützen | Branch-Schutz für `main` empfohlen (siehe Empfehlungen), signierte Tags |
| **PS.2** Integrität der Releases verifizierbar | SHA256SUMS, SLSA-Build-Provenance (`attest-build-provenance`), Code-Signing vorbereitet |
| **PS.3** Releases archivieren | GitHub Releases inkl. SBOM |
| **PW.1/PW.2** Sicheres Design & Review | Bedrohungsmodell oben, Review aller Tools |
| **PW.4** Wiederverwendung geprüfter Software | Keine Laufzeit-Bibliotheken; Build-Tools aus offiziellen Quellen |
| **PW.5** Sichere Codierung | Zentrale, getestete Kernbibliothek (`edl-core.js`, `ltc-core.js`), DOM-Builder ohne HTML-Strings |
| **PW.6** Compiler/Build-Härtung | Electron-Fuses, ASAR-Integrität, Hardened Runtime |
| **PW.7/PW.8** Code prüfen & testen | 20 Unit-Tests (Timecode, DF, EDL, Formate, LTC-Encoder↔Decoder), Browser-Smoke- & E2E-Tests, statischer Security-Gate |
| **RV.1** Schwachstellen erkennen | Dependabot, `npm audit`, SECURITY.md mit Meldeweg |
| **RV.2/RV.3** Bewerten, beheben, Ursachen analysieren | Prozess in SECURITY.md (Fristen), Befundtabelle oben |

## 6. Restrisiken & Empfehlungen

| # | Restrisiko | Empfehlung |
|---|---|---|
| R1 | **Unsignierte Builds** (macOS Gatekeeper / Windows SmartScreen Warnungen; Integrität nur über Prüfsummen). | Apple Developer ID + Notarisierung und ein Windows-Code-Signing-Zertifikat (z. B. Azure Trusted Signing) als Secrets hinterlegen – die Workflows sind vorbereitet. Android-Keystore sicher verwahren. |
| R2 | GitHub Pages erlaubt keine eigenen HTTP-Header (`frame-ancestors`, `nosniff`, HSTS-Preload). | Für die Web-Version optional ein eigenes Hosting/Proxy (z. B. Cloudflare Pages) mit Header-Datei; Clickjacking-Risiko ist gering (keine zustandsändernden Server-Aktionen). |
| R3 | YouTube-Player lädt nach Einwilligung Code von Google. | Bleibt per CSP auf die Player-Seite beschränkt; Einwilligung widerrufbar. |
| R4 | Updates müssen manuell installiert werden. | Die Desktop-App prüft beim Start den neuesten GitHub-Release-Tag, zeigt installierte und neue Version an und lädt nach Nutzerklick das passende Paket herunter. Installation wird durch den jeweiligen System-Installer abgeschlossen. |
| R5 | GitHub Actions über Versions-Tags statt Commit-SHA eingebunden. | Actions auf Commit-SHAs pinnen (Dependabot aktualisiert diese weiterhin). |
| R6 | Die Electron-/Android-Builds konnten in der Prüfumgebung mangels Netzwerk nicht ausgeführt werden. | Ersten Build lokal bzw. über den Release-Workflow durchführen und die Smoke-Tests gegen `app://suite` wiederholen. |

## 7. Wie wird geprüft?

```bash
npm test                 # Kernlogik inkl. LTC-Round-Trip
npm run lint:security    # statischer Gate (XSS-Senken, CSP, Drittanbieter, Electron-Flags, Fuses)
npm run serve & node test/smoke.mjs   # alle Seiten: Konsole, CSP-Verstöße, externe Requests, Overflow
node test/e2e.mjs http://127.0.0.1:8787/ test.mp4
npm audit && npm run sbom
```
