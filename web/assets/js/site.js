/* Landing, download and privacy pages */
(function () {
  'use strict';
  const { $, $$, clear, t, store, toast, confirm, copyText, Platform } = UI;

  // Inside the native apps the landing page is skipped
  if (Platform.isNative && /(^|\/)(index\.html)?$/.test(location.pathname)) { location.replace('app.html'); return; }

  UI.addStrings({
    de: {
      'site.navApp': 'Web-App', 'site.navDownload': 'Download', 'site.title': 'EDL Tool Suite',
      'site.sub': 'Fünf schlanke Werkzeuge für Live-Marker, Video-Reviews, EDL-Bearbeitung und Timecode – optimiert für DaVinci Resolve, ATEM und deine Produktionen.',
      'site.launch': 'Web-App starten', 'site.download': 'Apps herunterladen', 'site.platforms': 'Browser · macOS · Windows · Linux (AppImage) · Android',
      'site.live': 'Marker während der Produktion mit framegenauem Tageszeit-Timecode setzen – per Button oder Taste – und sofort als Resolve-EDL exportieren.',
      'site.player': 'Lokale Clips oder YouTube abspielen, Kommentare an jedem Frame setzen und als Marker-EDL für den Schnitt exportieren.',
      'site.editor': 'Timecode-Versätze korrigieren, Framerates umrechnen, Markerfarben tauschen und Einträge bearbeiten – mit Rückgängig.',
      'site.convert': 'Marker zwischen Resolve, Audition, Audacity, Final Cut Pro, Ardour und CSV austauschen – auch mehrere Dateien auf einmal.',
      'site.ltc': 'SMPTE-LTC aus der Uhrzeit erzeugen, Timecode über den Audio-Eingang lesen und zwei Quellen auf die Millisekunde vergleichen.',
      'site.why': 'Warum die Suite?',
      'site.f1': 'Läuft komplett lokal – kein Konto, kein Server, kein Tracking.',
      'site.f2': 'Offline nutzbar als Web-App (PWA) oder Desktop-/Android-App.',
      'site.f3': 'Resolve-Markerfarben (|C:) und Kommentare (|M:) – direkt importierbar.',
      'site.f4': 'Einheitliche Oberfläche für Desktop, Tablet und Smartphone.',
      'site.f5': 'Open Source (GPL-3.0) – mit SBOM und Sicherheits-Dokumentation.',
      'site.support': 'Gefällt dir die Suite? Unterstütze die Weiterentwicklung oder bleib per Newsletter auf dem Laufenden.',
      'site.newsletter': 'Newsletter', 'site.extNote': 'Externe Links öffnen Angebote von Drittanbietern in einem neuen Tab.',
      'site.imprint': 'Impressum', 'site.trademark': 'DaVinci Resolve ist eine Marke von Blackmagic Design. Kein offizielles Produkt.',
      'dl.navPlatforms': 'Plattformen', 'dl.allReleases': 'Alle Versionen', 'dl.eyebrow': 'Version 1.0.6 · kostenlos · Open Source',
      'dl.title': 'Die EDL Tool Suite als App.', 'dl.sub': 'Alle fünf Werkzeuge in einem Fenster – offline, ohne Browser-Tabs und mit eingebettetem Chromium. Mit „Weiter in“ nimmst du deine Datei per Klick in das nächste Werkzeug mit.',
      'dl.chooseTitle': 'Plattform wählen', 'dl.chooseSub': 'macOS · Windows · Linux · Android', 'dl.downloadFor': 'Download für {os}',
      'dl.otherPlatforms': 'Andere Plattformen', 'dl.orWeb': 'Lieber ohne Installation?', 'dl.openWeb': 'Web-App im Browser öffnen →',
      'dl.t1': 'Offline nutzbar', 'dl.t2': 'Kein Konto, kein Tracking', 'dl.t3': 'Prüfsummen & SBOM je Release',
      'dl.platformsTitle': 'Für jedes System', 'dl.platformsSub': 'Wähle dein Betriebssystem. Alle Apps enthalten dieselben Werkzeuge und speichern deine Daten nur lokal.',
      'dl.yourSystem': 'Dein System', 'dl.macReq': 'macOS 12 Monterey oder neuer', 'dl.mac1': 'DMG öffnen', 'dl.mac2': 'App in „Programme“ ziehen', 'dl.mac3': 'Beim ersten Start: Rechtsklick → „Öffnen“',
      'dl.winReq': 'Windows 10 und 11', 'dl.winX64': 'Intel / AMD · Installer', 'dl.winArm': 'Snapdragon · Installer',
      'dl.win1': 'Setup starten', 'dl.win2': 'Bei SmartScreen: „Weitere Informationen“ → „Trotzdem ausführen“', 'dl.win3': 'Installationsort wählen – fertig',
      'dl.linuxReq': 'AppImage – läuft auf den meisten Distributionen', 'dl.linux1': 'Datei herunterladen', 'dl.linux2': 'Ausführbar machen:', 'dl.linux3': 'Doppelklick oder im Terminal starten',
      'dl.androidReq': 'Android 7.0 oder neuer · Tablet & Smartphone', 'dl.apkSub': 'Universal · direkt installierbar',
      'dl.android1': 'APK herunterladen und öffnen', 'dl.android2': 'Installation aus dieser Quelle einmalig erlauben', 'dl.android3': 'App starten – Mikrofon nur für den LTC-Reader',
      'dl.ios': 'iPhone und iPad: Web-App in Safari öffnen und über „Teilen → Zum Home-Bildschirm“ installieren.',
      'dl.inside': 'Das steckt drin', 'dl.insideSub': 'Mit „Weiter in“ nimmst du deine Datei per Klick ins nächste Werkzeug mit – Marker live setzen, im Player kommentieren, im Editor korrigieren, für Audio-Programme exportieren.',
      'dl.flowLive': 'Marker während der Show', 'dl.flowPlayer': 'Review & Kommentare', 'dl.flowEditor': 'Offset, Framerate, Farben', 'dl.flowConvert': 'Audition, Audacity, FCP, Ardour', 'dl.flowLtc': 'Timecode erzeugen & messen',
      'dl.trustTitle': 'Sicher & nachvollziehbar', 'dl.verify': 'Integrität prüfen', 'dl.verifyText': 'Jedes Release enthält SHA-256-Prüfsummen (SHA256SUMS.txt) und eine Build-Herkunftsbestätigung von GitHub.',
      'dl.sbom': 'Software-Stückliste', 'dl.sbomText': 'Alle Bestandteile als CycloneDX-SBOM. Die Web-App selbst kommt ohne Fremdbibliotheken aus.', 'dl.sbomLink': 'SBOM ansehen',
      'dl.build': 'Selbst bauen', 'dl.buildText': 'Ein Skript pro Rechner – es prüft die Voraussetzungen und baut alles automatisch:',
      'dl.faq': 'Häufige Fragen',
      'dl.q1': 'Warum warnt mein System beim ersten Öffnen?', 'dl.a1': 'Ohne kostenpflichtiges Entwickler-Zertifikat sind die Builds nicht signiert. macOS und Windows zeigen dann einen Hinweis. Die Echtheit lässt sich über die SHA-256-Prüfsummen prüfen.',
      'dl.q2': 'Wie bekomme ich Updates?', 'dl.a2': 'Die Desktop-App prüft beim Start online auf eine neue Version und zeigt nur dann einen Hinweis. Offline funktioniert die App weiter wie gewohnt. Du kannst Updates herunterladen, später erinnern lassen oder eine Version überspringen.',
      'dl.q3': 'Wo werden meine Projekte gespeichert?', 'dl.a3': 'Ausschließlich lokal auf deinem Gerät. Unter „Hilfe → Alle lokalen Daten löschen“ entfernst du alles mit einem Klick.',
      'dl.q4': 'Was ist der Unterschied zur Web-App?', 'dl.a4': 'Funktional keiner. Die App läuft in einem eigenen Fenster, startet ohne Browser, funktioniert dauerhaft offline und hat einen eigenen, abgeschotteten Speicher.',
      'pv.revoked': 'Einwilligung widerrufen.', 'pv.granted': 'Status: dauerhaft erlaubt', 'pv.none': 'Status: nicht erteilt',
      'pv.confirmWipe': 'Alle lokal gespeicherten Projekte, Marker, Presets, Einstellungen und Einwilligungen löschen?', 'pv.wiped': 'Alle lokalen Daten wurden gelöscht.'
    },
    en: {
      'site.navApp': 'Web app', 'site.navDownload': 'Download', 'site.title': 'EDL Tool Suite',
      'site.sub': 'Five lightweight tools for live markers, video reviews, EDL editing and timecode – optimised for DaVinci Resolve, ATEM and your productions.',
      'site.launch': 'Launch web app', 'site.download': 'Download apps', 'site.platforms': 'Browser · macOS · Windows · Linux (AppImage) · Android',
      'site.live': 'Set markers during production with frame-accurate time-of-day timecode – by button or key – and export them instantly as a Resolve EDL.',
      'site.player': 'Play local clips or YouTube, place comments at any frame and export them as a marker EDL for editing.',
      'site.editor': 'Fix timecode offsets, convert frame rates, swap marker colours and edit entries – with undo.',
      'site.convert': 'Exchange markers between Resolve, Audition, Audacity, Final Cut Pro, Ardour and CSV – even many files at once.',
      'site.ltc': 'Generate SMPTE LTC from the clock, read timecode from an audio input and compare two sources to the millisecond.',
      'site.why': 'Why this suite?',
      'site.f1': 'Runs completely locally – no account, no server, no tracking.',
      'site.f2': 'Works offline as a web app (PWA) or desktop/Android app.',
      'site.f3': 'Resolve marker colours (|C:) and comments (|M:) – ready to import.',
      'site.f4': 'One consistent interface for desktop, tablet and phone.',
      'site.f5': 'Open source (GPL-3.0) – with SBOM and security documentation.',
      'site.support': 'Like the suite? Support further development or stay up to date with the newsletter.',
      'site.newsletter': 'Newsletter', 'site.extNote': 'External links open third-party services in a new tab.',
      'site.imprint': 'Imprint', 'site.trademark': 'DaVinci Resolve is a trademark of Blackmagic Design. Not an official product.',
      'dl.navPlatforms': 'Platforms', 'dl.allReleases': 'All versions', 'dl.eyebrow': 'Version 1.0.6 · free · open source',
      'dl.title': 'The EDL Tool Suite as an app.', 'dl.sub': 'All five tools in one window – offline, without browser tabs, with embedded Chromium. “Continue in” takes your file to the next tool with one click.',
      'dl.chooseTitle': 'Choose platform', 'dl.chooseSub': 'macOS · Windows · Linux · Android', 'dl.downloadFor': 'Download for {os}',
      'dl.otherPlatforms': 'Other platforms', 'dl.orWeb': 'Rather not install anything?', 'dl.openWeb': 'Open the web app in your browser →',
      'dl.t1': 'Works offline', 'dl.t2': 'No account, no tracking', 'dl.t3': 'Checksums & SBOM per release',
      'dl.platformsTitle': 'For every system', 'dl.platformsSub': 'Choose your operating system. All apps contain the same tools and store your data locally only.',
      'dl.yourSystem': 'Your system', 'dl.macReq': 'macOS 12 Monterey or later', 'dl.mac1': 'Open the DMG', 'dl.mac2': 'Drag the app into “Applications”', 'dl.mac3': 'First launch: right-click → “Open”',
      'dl.winReq': 'Windows 10 and 11', 'dl.winX64': 'Intel / AMD · installer', 'dl.winArm': 'Snapdragon · installer',
      'dl.win1': 'Run the setup', 'dl.win2': 'On SmartScreen: “More info” → “Run anyway”', 'dl.win3': 'Choose a location – done',
      'dl.linuxReq': 'AppImage – runs on most distributions', 'dl.linux1': 'Download the file', 'dl.linux2': 'Make it executable:', 'dl.linux3': 'Double-click or start it from a terminal',
      'dl.androidReq': 'Android 7.0 or later · tablet & phone', 'dl.apkSub': 'Universal · install directly',
      'dl.android1': 'Download and open the APK', 'dl.android2': 'Allow installs from this source once', 'dl.android3': 'Start the app – microphone only for the LTC reader',
      'dl.ios': 'iPhone and iPad: open the web app in Safari and install it via “Share → Add to Home Screen”.',
      'dl.inside': 'What’s inside', 'dl.insideSub': '“Continue in” takes your file to the next tool with one click – set markers live, comment in the player, fix them in the editor, export for audio programs.',
      'dl.flowLive': 'Markers during the show', 'dl.flowPlayer': 'Review & comments', 'dl.flowEditor': 'Offset, frame rate, colours', 'dl.flowConvert': 'Audition, Audacity, FCP, Ardour', 'dl.flowLtc': 'Generate & measure timecode',
      'dl.trustTitle': 'Secure & verifiable', 'dl.verify': 'Verify integrity', 'dl.verifyText': 'Every release ships SHA-256 checksums (SHA256SUMS.txt) and a build provenance attestation from GitHub.',
      'dl.sbom': 'Software bill of materials', 'dl.sbomText': 'Every component as a CycloneDX SBOM. The web app itself uses no third-party libraries.', 'dl.sbomLink': 'View SBOM',
      'dl.build': 'Build it yourself', 'dl.buildText': 'One script per machine – it checks the prerequisites and builds everything automatically:',
      'dl.faq': 'FAQ',
      'dl.q1': 'Why does my system warn me on first launch?', 'dl.a1': 'Without a paid developer certificate the builds are unsigned, so macOS and Windows show a notice. Authenticity can be verified with the SHA-256 checksums.',
      'dl.q2': 'How do I get updates?', 'dl.a2': 'The desktop app checks online at startup and only shows a notice when a newer version is available. The app continues to work offline. You can download the update, be reminded later or skip that version.',
      'dl.q3': 'Where are my projects stored?', 'dl.a3': 'Only locally on your device. “Help → Delete all local data” removes everything with one click.',
      'dl.q4': 'What is the difference to the web app?', 'dl.a4': 'Functionally none. The app runs in its own window, starts without a browser, works offline permanently and has its own isolated storage.',
      'pv.revoked': 'Consent withdrawn.', 'pv.granted': 'Status: always allowed', 'pv.none': 'Status: not given',
      'pv.confirmWipe': 'Delete all locally stored projects, markers, presets, settings and consents?', 'pv.wiped': 'All local data has been deleted.'
    }
  });

  /* ---------------- download page ---------------- */
  const REPO = 'https://github.com/Phantomcrew-de/EDL-Tools-for-Live-Video-Production';
  const fileUrl = (name) => `${REPO}/releases/latest/download/${encodeURIComponent(name)}`;
  for (const a of $$('a[data-file]')) { a.href = fileUrl(a.dataset.file); a.rel = 'noopener noreferrer'; }

  const PLATFORMS = {
    mac: { os: 'macOS', card: 'p-mac', file: 'EDL-Tool-Suite-macOS-arm64.dmg', sub: 'Apple Silicon · .dmg', alt: { file: 'EDL-Tool-Suite-macOS-x64.dmg', sub: 'Intel · .dmg' } },
    win: { os: 'Windows', card: 'p-win', file: 'EDL-Tool-Suite-Windows-x64-Setup.exe', sub: 'x64 · Installer', alt: { file: 'EDL-Tool-Suite-Windows-arm64-Setup.exe', sub: 'ARM64 · Installer' } },
    linux: { os: 'Linux', card: 'p-linux', file: 'EDL-Tool-Suite-Linux-x86_64.AppImage', sub: 'x86_64 · AppImage', alt: { file: 'EDL-Tool-Suite-Linux-arm64.AppImage', sub: 'ARM64 · AppImage' } },
    android: { os: 'Android', card: 'p-android', file: 'EDL-Tool-Suite-Android.apk', sub: 'APK' }
  };
  function detectOs() {
    const ua = navigator.userAgent || '';
    const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    if (/android/i.test(ua)) return { key: 'android' };
    if (/iphone|ipad|ipod/i.test(ua)) return null;
    if (/mac/i.test(plat) || /Mac OS X/.test(ua)) return navigator.maxTouchPoints > 1 ? null : { key: 'mac' }; // iPadOS reports "Mac"
    if (/win/i.test(plat) || /Windows/.test(ua)) return { key: 'win', arm: /arm|aarch64/i.test(ua) };
    if (/linux|x11/i.test(plat) || /Linux/.test(ua)) return { key: 'linux', arm: /aarch64|arm/i.test(ua) };
    return null;
  }
  let detected = null;
  function renderReco() {
    const btn = $('#reco-btn');
    if (!btn) return;
    for (const c of $$('.dl-card')) c.classList.remove('is-current');
    if (!detected) return;
    const p = PLATFORMS[detected.key];
    const pick = detected.arm && p.alt ? p.alt : p;
    btn.href = fileUrl(pick.file);
    btn.rel = 'noopener noreferrer';
    btn.classList.add('is-ready');
    $('#reco-title').textContent = t('dl.downloadFor', { os: p.os });
    $('#reco-sub').textContent = pick.sub;
    const icon = $(`#${p.card} .dl-os-icon svg`);
    if (icon) clear($('#reco-icon')).appendChild(icon.cloneNode(true));
    $(`#${p.card}`).classList.add('is-current');
    $('.dl-platforms').classList.add('has-current');
    // the recommended file becomes the primary button of its card
    if (pick !== p) for (const a of $$(`#${p.card} .dl-file`)) a.classList.toggle('dl-file--primary', a.dataset.file === pick.file);
  }
  async function refineArch() {
    // Chromium exposes the CPU architecture → pick Intel vs. Apple Silicon / ARM builds precisely
    try {
      if (!detected || !navigator.userAgentData || !navigator.userAgentData.getHighEntropyValues) return;
      const { architecture } = await navigator.userAgentData.getHighEntropyValues(['architecture']);
      if (detected.key === 'mac' && architecture === 'x86') detected.arm = true; // "alt" = Intel build on macOS
      else if (detected.key !== 'mac' && architecture) detected.arm = architecture === 'arm';
      renderReco();
    } catch (_) { /* ignore */ }
  }
  for (const b of $$('[data-copy]')) b.addEventListener('click', async () => {
    const pre = b.parentElement.querySelector('pre');
    if (pre && (await copyText(pre.textContent.trim()))) toast(t('common.copied'), 'ok');
  });

  /* ---------------- privacy page ---------------- */
  function renderConsent() {
    for (const el of $$('[data-consent-state]')) el.textContent = store.get('consent.youtube') === 'granted' ? t('pv.granted') : t('pv.none');
  }
  for (const b of $$('[data-revoke="youtube"]')) b.addEventListener('click', () => { store.remove('consent.youtube'); renderConsent(); toast(t('pv.revoked'), 'ok'); });
  for (const b of $$('[data-wipe]')) b.addEventListener('click', async () => {
    if (!(await confirm(t('pv.confirmWipe'), { danger: true, okLabel: t('common.delete') }))) return;
    store.wipe();
    try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (_) { /* ignore */ }
    renderConsent(); toast(t('pv.wiped'), 'ok');
  });

  detected = detectOs(); renderReco(); refineArch(); renderConsent();
  UI.onLang(() => { renderReco(); renderConsent(); });
  UI.bindLangButtons();
  UI.applyI18n();
})();
