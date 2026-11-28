/* Showcase-Startseite – Original-Verhalten (Karten, Smartphone-Viewer, Sprache), CSP-konform ausgelagert */
(function () {
  'use strict';

  // In den Apps (Android/Capacitor) direkt zur Suite
  if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) {
    location.replace('app.html');
    return;
  }
  // Besuchszähler früherer Versionen entfernen (wurde nur für das automatische Newsletter-Pop-up genutzt)
  try { localStorage.removeItem('visitCount'); localStorage.removeItem('newsletterModalShownCount'); } catch (_) { /* ignore */ }

  /* ---------------- Karten & Smartphone-Viewer (wie bisher) ---------------- */
  const cards = document.querySelectorAll('.card');
  const grid = document.querySelector('.tool-grid');
  const viewer = document.getElementById('viewer');
  const carousel = viewer.querySelector('.carousel');
  const closeBtn = document.getElementById('closeViewer');
  let parallaxStart = 0;

  function isMobile() {
    return window.matchMedia('(max-width: 768px)').matches;
  }

  function updateParallax() {
    if (viewer.classList.contains('fixed') && viewer.style.display !== 'none') {
      const offset = -(window.scrollY - parallaxStart) * 0.25;
      viewer.style.transform = 'translateY(' + offset + 'px)';
    }
  }
  window.addEventListener('scroll', updateParallax, { passive: true });

  window.addEventListener('resize', () => {
    if (viewer.classList.contains('active')) {
      if (isMobile()) {
        viewer.classList.remove('fixed');
      } else {
        viewer.classList.add('fixed');
        parallaxStart = window.scrollY;
        viewer.style.transform = 'translateY(0)';
      }
    }
  });

  function openViewer(card, index) {
    grid.classList.add('active-layout');
    cards.forEach((c) => c.classList.remove('active'));
    card.classList.add('active');

    const toolId = /^tool[1-4]$/.test(card.dataset.tool) ? card.dataset.tool : 'tool' + (index + 1);
    while (carousel.firstChild) carousel.removeChild(carousel.firstChild);
    for (let i = 1; i <= 3; i++) {
      const img = document.createElement('img');
      img.src = `screens/${toolId}_${i}.jpg`;
      img.alt = '';
      carousel.appendChild(img);
    }

    if (viewer.parentNode) viewer.parentNode.removeChild(viewer);
    card.insertAdjacentElement('afterend', viewer);

    if (isMobile()) {
      viewer.classList.remove('fixed');
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      viewer.classList.add('fixed');
      parallaxStart = window.scrollY;
      viewer.style.transform = 'translateY(0)';
    }

    viewer.style.display = 'block';
    viewer.classList.remove('animate-out');
    void viewer.offsetWidth; // Animation neu starten
    viewer.classList.add('active', 'animate-in');
  }

  cards.forEach((card, index) => {
    card.addEventListener('click', () => openViewer(card, index));
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openViewer(card, index); } });
  });

  closeBtn.addEventListener('click', (e) => {
    viewer.style.transform = 'translateY(0)';
    e.stopPropagation();
    viewer.classList.remove('animate-in');
    viewer.classList.add('animate-out');
    cards.forEach((c) => c.classList.remove('active'));
    grid.classList.remove('active-layout');
    setTimeout(() => {
      viewer.classList.remove('active', 'animate-out');
      viewer.style.display = 'none';
    }, 500);
  });

  viewer.addEventListener('animationend', (e) => {
    if (e.animationName === 'slideInUp') viewer.classList.remove('animate-in');
    else if (e.animationName === 'slideOutDown') viewer.classList.remove('animate-out');
  });

  /* ---------------- Sprache (wie bisher + neue Buttons) ---------------- */
  const translations = {
    de: {
      title: 'EDL Tool Suite',
      subtitle: 'Vier schlanke Web-Apps für Live-Marker, Reviews und schnelle EDL Bearbeitung, optimiert für DaVinci Resolve und deine Produktionen',
      tools: [
        { name: 'EDL Live', desc: 'Setze Marker während der Live-Produktion mit präzisem Frame-Timing und exportiere sie sofort als Resolve-kompatible EDL' },
        { name: 'EDL Player', desc: 'Spiele Clips ab, füge an jeder Stelle Kommentare hinzu und exportiere deine Anmerkungen als Marker-EDL für den Schnitt' },
        { name: 'EDL Offset', desc: 'Korrigiere Timecode-Versätze in bestehenden EDLs – perfekt nach Re-Encodes oder Frame-Rate-Änderungen' },
        { name: 'EDL Color', desc: 'Gib deinen Markern einheitliche Farben oder neue Farbcodes – alles per Klick, inklusive Vorschau' }
      ],
      highlightsTitle: 'Highlights des Juni-Updates',
      highlights: [
        'Komplett vereint in einer Suite mit einheitlichem Look & Feel',
        'Mobile-optimierte Oberfläche – ideal für Tablet & Smartphone',
        'Unterstützt Resolve-Markerfarben (|C:) & Kommentare (|M:)',
        'Direkte Bearbeitung von Kommentaren und Timecodes im Browser',
        'Integrierte Hilfe-Overlays für einen schnellen Einstieg',
        'Open Source & kostenlos auf GitHub verfügbar'
      ],
      ctaLaunch: '🚀 EDL Suite starten',
      ctaDownload: '⬇️ App herunterladen',
      ctaGithub: '⭐️ GitHub Repo',
      ctaPlatforms: 'Auch als App für macOS, Windows, Linux & Android',
      newsletter: '✉️ Newsletter',
      nlText: 'Die Anmeldung erfolgt über ein Formular von CleverReach. Beim Laden werden Daten (u. a. deine IP-Adresse) an CleverReach übertragen.',
      nlLoad: 'Formular laden', nlTab: 'In neuem Tab öffnen', close: 'Schließen',
      privacy: 'Datenschutz', imprint: 'Impressum'
    },
    en: {
      title: 'EDL Tool Suite',
      subtitle: 'Four lightweight web apps for live markers, video reviews and fast EDL editing, optimized for DaVinci Resolve and your productions',
      tools: [
        { name: 'EDL Live', desc: 'Set markers during live production with precise frame timing and instantly export them as Resolve-compatible EDL' },
        { name: 'EDL Player', desc: 'Play clips, add comments anywhere and export your notes as marker EDLs for editing' },
        { name: 'EDL Offset', desc: 'Fix timecode offsets in existing EDLs – perfect after re-encodes or frame rate changes' },
        { name: 'EDL Color', desc: 'Apply consistent colors or new color codes to your markers – all with a click, including preview' }
      ],
      highlightsTitle: 'Highlights of the June Update',
      highlights: [
        'Unified in one suite with consistent look & feel',
        'Mobile-optimized UI – ideal for tablet & smartphone',
        'Supports Resolve marker colors (|C:) & comments (|M:)',
        'Edit comments and timecodes directly in the browser',
        'Integrated help overlays for a quick start',
        'Open source & free on GitHub'
      ],
      ctaLaunch: '🚀 Launch EDL Suite',
      ctaDownload: '⬇️ Download app',
      ctaGithub: '⭐️ GitHub Repo',
      ctaPlatforms: 'Also available as an app for macOS, Windows, Linux & Android',
      newsletter: '✉️ Newsletter',
      nlText: 'Sign-up uses a form by CleverReach. Loading it transfers data (incl. your IP address) to CleverReach.',
      nlLoad: 'Load form', nlTab: 'Open in new tab', close: 'Close',
      privacy: 'Privacy', imprint: 'Imprint'
    }
  };

  const setText = (sel, text) => { const el = document.querySelector(sel); if (el) el.textContent = text; };

  function setLanguage(lang) {
    if (!translations[lang]) return;
    const t = translations[lang];
    setText('header h1', t.title);
    setText('header p', t.subtitle);
    document.querySelectorAll('.tool-grid .card').forEach((card, i) => {
      card.querySelector('h3').textContent = t.tools[i].name;
      card.querySelector('p').textContent = t.tools[i].desc;
    });
    setText('.features h2', t.highlightsTitle);
    document.querySelectorAll('.feature-list li').forEach((li, i) => { li.textContent = t.highlights[i]; });
    setText('#ctaLaunch', t.ctaLaunch);
    setText('#ctaDownload', t.ctaDownload);
    setText('#ctaGithub', t.ctaGithub);
    setText('#ctaPlatforms', t.ctaPlatforms);
    setText('#newsletterOpen', t.newsletter);
    setText('#nlText', t.nlText);
    setText('#newsletterLoad', t.nlLoad);
    setText('#newsletterTab', t.nlTab);
    setText('#footPrivacy', t.privacy);
    setText('#footImprint', t.imprint);
    closeBtn.setAttribute('aria-label', t.close);
    document.documentElement.lang = lang;
    document.querySelectorAll('#language-switcher button').forEach((btn) => {
      btn.style.opacity = btn.dataset.lang === lang ? '1' : '0.4';
    });
    try {
      const url = new URL(window.location);
      url.searchParams.set('lang', lang);
      history.replaceState(null, '', url);
    } catch (_) { /* file:// */ }
  }

  function savedSuiteLang() {
    try { return JSON.parse(localStorage.getItem('edl.lang') || 'null'); } catch (_) { return null; }
  }

  const supported = Object.keys(translations);
  const urlLang = new URLSearchParams(window.location.search).get('lang');
  let lang = supported.includes(urlLang) ? urlLang : null;
  if (!lang && supported.includes(savedSuiteLang())) lang = savedSuiteLang();
  if (!lang) {
    const navLang = (navigator.language || 'de').slice(0, 2).toLowerCase();
    lang = supported.includes(navLang) ? navLang : 'de';
  }
  setLanguage(lang);
  document.querySelectorAll('#language-switcher button').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLanguage(btn.dataset.lang);
      try { localStorage.setItem('edl.lang', JSON.stringify(btn.dataset.lang)); } catch (_) { /* ignore */ }
    });
  });

  /* ---------------- Newsletter (Zwei-Klick statt automatischem Pop-up) ---------------- */
  const modal = document.getElementById('newsletterModal');
  const content = modal.querySelector('.modal-content');
  const consent = document.getElementById('newsletterConsent');
  const FORM_URL = 'https://seu2.cleverreach.com/f/380847-413132/';

  function showModal() {
    content.classList.add('consent');
    modal.classList.add('open');
    document.getElementById('newsletterLoad').focus();
  }
  function hideModal() {
    modal.classList.remove('open');
    const frame = modal.querySelector('iframe');
    if (frame) frame.remove();
    consent.hidden = false;
    content.classList.add('consent');
  }
  document.getElementById('newsletterOpen').addEventListener('click', showModal);
  document.getElementById('newsletterClose').addEventListener('click', hideModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) hideModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('open')) hideModal(); });
  document.getElementById('newsletterLoad').addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.src = FORM_URL;
    frame.title = 'Newsletter';
    frame.referrerPolicy = 'no-referrer';
    consent.hidden = true;
    content.classList.remove('consent');
    content.appendChild(frame);
  });
})();
