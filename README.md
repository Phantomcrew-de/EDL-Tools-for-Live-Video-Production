# 🎬 EDL Tool Suite – for live video production & DaVinci Resolve

<img src="web/assets/icons/icon-256.png" alt="" align="right" width="110">

Five lightweight tools for timecode markers, video review, EDL editing and SMPTE LTC – as a **web app**, as **desktop apps** (macOS, Windows, Linux AppImage – Electron with embedded Chromium) and as an **Android app**. Everything runs locally: no account, no server, no tracking.

[**▶ Launch web app**](https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/app.html) · [**⬇ Download apps**](https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/download.html) · [Privacy](web/privacy.html) · [Security](SECURITY.md)

| Tool | What it does |
|---|---|
| 🎛️ **EDL Live** | Set markers during a live production (e.g. ATEM ISO) with frame-accurate time-of-day timecode – by button or keys 1–9/0 – custom buttons & presets, export as Resolve marker EDL. |
| 🎬 **EDL Player** | Review local media or YouTube (consent-gated, youtube-nocookie), comment at any frame, start-TC offset, export/import EDL. |
| 🛠️ **EDL Editor** | Shift timecodes, convert frame rates (incl. 23.976/29.97 DF), recolour markers, edit/sort/delete, undo. |
| 🔄 **Converter** | Resolve EDL ⇄ Adobe Audition markers, Audacity labels, CSV, Final Cut Pro XML, Ardour sessions – batch to ZIP. |
| 📡 **LTC** | SMPTE LTC generator (clock or free-run, user bits, DF), reader with auto frame-rate detection, A/B offset meter. |

**Working file bar:** the bar below the tabs always shows the file you edited last. *Continue in Player / Editor / Converter* loads exactly that file into the chosen tab – other tabs are never changed without that click.

Import into DaVinci Resolve: right-click the timeline in the Media Pool → *Timelines → Import → Timeline Markers from EDL…*

## Repository layout

```
web/                 the complete app (used by the website, Electron and Android)
  app.html           suite shell with tabs (+ download banner on the web)
  index.html         landing page · download.html · privacy.html
  tools/             live · player · editor · convert · ltc · help
  assets/js/         edl-core.js (timecode/EDL/formats) · ltc-core.js (LTC enc/dec) · ui.js · tool-*.js
electron/            hardened Electron main process + preload
scripts/             dev server, SW/SBOM generators, security gate, Android & release helpers
test/                unit tests (node:test), browser smoke + e2e tests (Playwright)
docs/                BUILD.md · SECURITY-REVIEW.md · DATENSCHUTZ.md
sbom/                CycloneDX SBOM
```

## Quick start

```bash
npm install
npm test
npm run serve        # web version at http://127.0.0.1:8787/
npm start            # desktop app
```

**One-click builds:** on a Mac double-click `Build-macOS.command` (→ macOS .dmg + Linux AppImage), on Windows `Build-Windows.cmd` (→ Windows installers + Android APK). See [docs/BUILD.md](docs/BUILD.md).

## Security & privacy

Strict CSP without inline code, no third-party scripts, sandboxed Electron with flipped fuses, origin-checked messaging, consent before YouTube, microphone only on demand, one-click deletion of local data. Reviewed against OWASP Top 10:2025, OWASP ASVS 5.0, NIST SSDF and GDPR Art. 25/32 – see [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md) and [docs/DATENSCHUTZ.md](docs/DATENSCHUTZ.md). Releases include SHA-256 checksums, a CycloneDX SBOM and build provenance.

## License

Code: GPL-3.0 (see [LICENSE](LICENSE)). The Phantomcrew logo is **not** covered by the GPL – see [web/assets/img/LOGO-LICENSE.txt](web/assets/img/LOGO-LICENSE.txt).
Unofficial project, not affiliated with Blackmagic Design. “DaVinci Resolve” and “ATEM” are trademarks of Blackmagic Design Pty Ltd.

Made with ❤️ by Julius – [phantomcrew.de](https://phantomcrew.de/) · [☕ Buy me a coffee](https://www.buymeacoffee.com/phantomcrew)
