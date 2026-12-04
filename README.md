# 🎬 EDL Tools for ATEM Live Video Production & DaVinci Resolve



<p>
  <img src="web/assets/icons/icon-256.png" alt="Logo" align="left" width="120"/>
The <strong>EDL Tool Suite</strong> bundles five lightweight tools for timecode-based editing, video review and SMPTE LTC, made for live productions and DaVinci Resolve postproduction. Use it in the browser, as a desktop app (macOS, Windows, Linux) or as an Android app. Everything runs locally: no account, no server, no tracking.
</p>

<br>

[![Try App](https://img.shields.io/badge/Try%20App-%234CAF50?style=for-the-badge&logo=rocket)](https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/app.html)
[![Download](https://img.shields.io/badge/Download%20Apps-%23e5484d?style=for-the-badge&logo=github)](https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/download.html)
[![Release](https://img.shields.io/github/v/release/Phantomcrew-de/EDL-Tools-for-Live-Video-Production?style=for-the-badge&label=Version)](https://github.com/Phantomcrew-de/EDL-Tools-for-Live-Video-Production/releases/latest)

<p align="center">
  <img src="docs/screenshots/live.png" width="760px" alt="EDL Tool Suite – EDL Live with the working file bar">
</p>

---

## 🛠️ Tools Included

### 1. **EDL Live – Marker Tool for Live Production**
[Open: EDL Live](https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/app.html#live)

A timecode tracker for live productions (e.g. ATEM ISO multicam shoots). Mark important moments (Start, Cut, Outtake, …) with frame-accurate time-of-day timecode and export an `.edl` for DaVinci Resolve.

#### 📷 Screenshot
<table>
  <tr>
    <td align="center">
      <img src="docs/screenshots/mobile-live.png" width="230px" alt="EDL Live on a phone"><br>
      <strong>EDL Live on a phone</strong>
    </td>
  </tr>
</table>

#### ✨ Features

* Real-time timecode, 23.976–120 fps incl. 29.97 / 59.94 drop frame
* Time zone, system time and latency correction
* Marker buttons with live production tags, custom buttons & presets
* Keyboard shortcuts 1–9 / 0
* Projects saved locally in the browser / app
* Export EDL compatible with Resolve ("Timeline Markers from EDL")

---

### 2. **EDL Player – Video Commenting Tool for Resolve**
[Open: EDL Player](https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/app.html#player)

A video player for reviewing media and adding comments at exact timecodes – for editors and directors reviewing takes together.

#### 📷 Screenshot
<table>
  <tr>
    <td align="center">
      <img src="docs/screenshots/player.png" width="640px" alt="EDL Player"><br>
      <strong>EDL Player</strong>
    </td>
  </tr>
</table>

#### ✨ Features

* Multiple local video files or YouTube (videos, playlists, lives, shorts – loaded only after consent, via youtube-nocookie)
* Add, edit, jump to and delete time-stamped comments
* Selectable frame rate and start timecode
* Import `.edl` files from EDL Live, export annotated `.edl` with Resolve-compatible metadata
* Shortcuts: M (marker), Space (play/pause), ←/→

---

### 3. **EDL Editor – Offset, Frame Rate & Colors**
[Open: EDL Editor](https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/app.html#editor)

Combines the former *Offset Editor* and *Color Replacer* in one tool.

#### 📷 Screenshot
<table>
  <tr>
    <td align="center">
      <img src="docs/screenshots/editor.png" width="640px" alt="EDL Editor"><br>
      <strong>EDL Editor</strong>
    </td>
  </tr>
</table>

#### ✨ Features

* Shift timecodes (selection or all markers)
* Convert frame rates (incl. 23.976 / 29.97 DF)
* Recolor markers, edit, sort and delete entries
* Undo (Ctrl/⌘ + Z)

---

### 4. **Converter**
[Open: Converter](https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/app.html#convert)

#### 📷 Screenshot
<table>
  <tr>
    <td align="center">
      <img src="docs/screenshots/converter.png" width="640px" alt="Converter"><br>
      <strong>Converter</strong>
    </td>
  </tr>
</table>

#### ✨ Features

* Resolve EDL ⇄ Adobe Audition markers, Audacity labels, CSV
* EDL → Final Cut Pro XML, EDL ⇄ Ardour sessions
* Several files at once → ZIP

---

### 5. **LTC – SMPTE Timecode Generator & Reader**
[Open: LTC](https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/app.html#ltc)

#### 📷 Screenshot
<table>
  <tr>
    <td align="center">
      <img src="docs/screenshots/ltc.png" width="640px" alt="LTC generator"><br>
      <strong>LTC generator</strong>
    </td>
  </tr>
</table>

#### ✨ Features

* Generator: clock or free-run, user bits, drop frame, up to 60 fps (frame pairs)
* Reader with automatic frame rate detection
* A/B offset meter to compare two timecode sources
* Microphone access only when you start the reader – audio is analysed locally

---

## 🔗 Working File Bar

The bar below the tabs shows the file you edited last. **Continue in Player / Editor / Converter** loads exactly that file into the chosen tab – other tabs are never changed without that click. Open files by click or drag & drop, save them as EDL.

---

## 🧩 Use Cases

* Live event direction (e.g., theater, conferences, concerts)
* Syncing postproduction notes with video material
* Collaborative feedback on rough cuts
* Timecode checks on set with LTC
* Nonlinear editing workflows in Resolve, Audition, Audacity, Final Cut and Ardour

---

## 📝 How to Use

1. Open the [web app](https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/app.html) or install an [app](https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/download.html).
2. Mark or annotate moments.
3. Export the EDL file.
4. In **DaVinci Resolve**:

   * Right-click on a timeline in the Media Pool → `Timelines` → `Import` → `Timeline Markers from EDL…`

---

## 📦 Requirements

| Version | Runs on |
|---|---|
| 🌐 Web | A modern browser (Chrome, Edge, Firefox, Safari) – no server, everything runs client-side |
| 🍎 macOS | macOS 12+ · Apple Silicon & Intel (`.dmg`) |
| 🪟 Windows | Windows 10/11 · x64 & ARM64 (installer) |
| 🐧 Linux | AppImage · x86_64 & arm64 |
| 🤖 Android | Android 7.0+ (`.apk`) |

<p align="center">
  <a href="https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/download.html"><img src="docs/screenshots/download.png" width="640px" alt="Download page"></a>
</p>

Downloads, checksums and installation notes: **[download page](https://phantomcrew-de.github.io/EDL-Tools-for-Live-Video-Production/download.html)** · [all releases](https://github.com/Phantomcrew-de/EDL-Tools-for-Live-Video-Production/releases)

---

## 📁 File Structure

```
📁 EDL-Tools-for-Live-Video-Production
├── 📁 web                    the complete app (website, desktop & Android)
│   ├── 📄 index.html         landing page
│   ├── 📄 app.html           suite with tabs
│   ├── 📄 download.html      download page
│   ├── 📄 privacy.html       privacy policy
│   ├── 📁 tools              live · player · editor · convert · ltc · help
│   ├── 📁 assets             css · js (edl-core, ltc-core, ui, tools) · icons · sfx
│   └── 📁 screens            screenshots
├── 📁 electron               desktop app (hardened main process + preload)
├── 📁 scripts                build, release, security & upload helpers
├── 📁 server                 .htaccess / nginx config for self-hosting
├── 📁 test                   unit, smoke & end-to-end tests
├── 📁 docs                   BUILD · SECURITY-REVIEW · DATENSCHUTZ · screenshots
├── 🍎 Build-macOS.command     build macOS + Linux
├── 🪟 Build-Windows.cmd       build Windows + Android
├── 🚀 Publish-GitHub.command  push & release on GitHub
├── 🧹 GitHub-Aufraeumen.command  clean up branches, protect main
├── 🌐 Pages-Reparieren.command   redeploy GitHub Pages
├── ⬆️ Upload-FTP.command      upload the web version via SFTP/FTPS
├── 📄 CHANGELOG.md · SECURITY.md · LICENSE
└── 📄 README.md
```

---

## 🧑‍💻 Build It Yourself

```bash
npm install
npm test
npm run serve        # web version at http://127.0.0.1:8787/
npm start            # desktop app
npm run build:web    # web package for your own server
```

One-click builds: on a Mac double-click `Build-macOS.command`, on Windows `Build-Windows.cmd`. Details in [docs/BUILD.md](docs/BUILD.md).

---

## 🔒 Security & Privacy

* No third-party scripts, fonts or CDNs; strict Content Security Policy
* YouTube and newsletter load only after a click (two-click consent)
* Sandboxed Electron app, microphone only on demand, one-click deletion of local data
* Desktop app checks GitHub Releases at startup and offers download, remind later or skip this version
* Reviewed against OWASP Top 10, OWASP ASVS, NIST SSDF and GDPR Art. 25 / 32 – see [SECURITY-REVIEW](docs/SECURITY-REVIEW.md) and [DATENSCHUTZ](docs/DATENSCHUTZ.md)
* Every release ships with SHA-256 checksums and a CycloneDX SBOM

Found a vulnerability? Please report it privately – see [SECURITY.md](SECURITY.md).

---

**Changelog 2.x → 1.0.3 (EDL Tool Suite)**

* 🧰 **One suite:** all tools in one app with tabs, one design, DE/EN everywhere.
* 💻 **Apps:** macOS, Windows, Linux AppImage and Android – plus the web version.
* 🔗 **Working file bar:** continue editing the same EDL in Player, Editor or Converter.
* 🛠️ **EDL Editor:** offset editor and color replacer merged; frame rate conversion and undo.
* 🔄 **Converter:** Audition, Audacity, CSV, Final Cut Pro XML, Ardour – batch to ZIP.
* 📡 **LTC:** generator & reader now part of the suite, drop frame and high frame rates.
* 🐞 **Fixes:** invalid frame numbers in Live, fixed 30 fps in the Player, wrong comments after deleting in the Offset Editor, LTC timing at 29.97/23.976 fps and more.
* 🔒 **Security & privacy:** consent for YouTube, optional GitHub release checks in the desktop app, security review and SBOM.

> Full list: [CHANGELOG.md](CHANGELOG.md)

---

## 📄 License
Licensed under the GNU General Public License v3.0 (GPL-3.0) — free to use, modify, and distribute under the same terms. The Phantomcrew logo is not covered by the GPL (see [LOGO-LICENSE](web/assets/img/LOGO-LICENSE.txt)).
This is an unofficial project and has no affiliation with Blackmagic Design.
“DaVinci Resolve” and “ATEM” are registered trademarks of Blackmagic Design Pty Ltd.

---

## 🤝 Author

Made with ❤️ by Julius – [phantomcrew.de](https://phantomcrew.de/)
<br><br><a href="https://www.buymeacoffee.com/phantomcrew" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-blue.png" alt="Buy Me A Coffee" style="height: 60px !important;width: 217px !important;" ></a>
