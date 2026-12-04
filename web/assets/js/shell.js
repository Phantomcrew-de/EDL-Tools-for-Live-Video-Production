/* App shell: tab routing, lazy iframes, shared workspace ("Arbeitsdatei"), download banner, PWA */
(function () {
  'use strict';
  const { $, $$, h, clear, t, store, toast, confirm, Suite, Platform, readTextFile, download } = UI;
  const E = EDL;

  UI.addStrings({
    de: {
      'shell.banner': 'Die EDL Tool Suite gibt es jetzt auch als App für macOS, Windows, Linux und Android – offline nutzbar.',
      'shell.download': 'Herunterladen', 'shell.home': 'Startseite', 'shell.bannerShort': 'Auch als App für Mac, Windows, Linux & Android.',
      'ws.none': 'Keine Datei geöffnet', 'ws.noneHint': 'EDL, Audition-/Audacity-Marker oder Ardour-Session öffnen – oder in einem Tab Marker setzen. Mit „Weiter in“ lädst du die Datei dann in einen anderen Tab.',
      'ws.open': 'Datei öffnen', 'ws.continue': 'Weiter in', 'ws.save': 'EDL speichern', 'ws.close': 'Datei schließen',
      'ws.markers': '{n} Marker', 'ws.from': 'zuletzt in {tool}', 'ws.just': 'gerade eben', 'ws.min': 'vor {n} min', 'ws.hours': 'vor {n} h',
      'ws.closed': 'Datei geschlossen.', 'ws.confirmClose': '„{name}“ aus der Leiste entfernen? Bereits geöffnete Tabs behalten ihren Inhalt.',
      'ws.opened': '„{name}“ geöffnet – {n} Marker', 'ws.empty': 'In der Datei wurden keine Marker gefunden.', 'ws.drop': 'Datei loslassen zum Öffnen',
      'ws.loadInto': 'Datei in {tool} laden und dorthin wechseln'
    },
    en: {
      'shell.banner': 'The EDL Tool Suite is now also available as an app for macOS, Windows, Linux and Android – works offline.',
      'shell.download': 'Download', 'shell.home': 'Home', 'shell.bannerShort': 'Also available as an app for Mac, Windows, Linux & Android.',
      'ws.none': 'No file open', 'ws.noneHint': 'Open an EDL, Audition/Audacity markers or an Ardour session – or set markers in a tab. “Continue in” then loads the file into another tab.',
      'ws.open': 'Open file', 'ws.continue': 'Continue in', 'ws.save': 'Save EDL', 'ws.close': 'Close file',
      'ws.markers': '{n} markers', 'ws.from': 'last edited in {tool}', 'ws.just': 'just now', 'ws.min': '{n} min ago', 'ws.hours': '{n} h ago',
      'ws.closed': 'File closed.', 'ws.confirmClose': 'Remove “{name}” from the bar? Tabs that already loaded it keep their content.',
      'ws.opened': '“{name}” opened – {n} markers', 'ws.empty': 'No markers found in this file.', 'ws.drop': 'Drop the file to open it',
      'ws.loadInto': 'Load the file into {tool} and switch there'
    }
  });

  const TOOLS = {
    live: { src: 'tools/live.html', ws: true },
    player: { src: 'tools/player.html', ws: true, allow: 'autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-write' },
    editor: { src: 'tools/editor.html', ws: true },
    convert: { src: 'tools/convert.html', ws: true },
    ltc: { src: 'tools/ltc.html', allow: 'microphone; autoplay' },
    help: { src: 'tools/help.html' }
  };
  const EDIT_TARGETS = ['player', 'editor', 'convert'];
  // links of older versions keep working
  const ALIASES = { atem: 'live', resolve: 'player', offset: 'editor', color: 'editor', colour: 'editor', converter: 'convert', readme: 'help' };
  const PARAM_KEYS = /^(v|list|t|fps|start|mode|tz|ms|ub|sync|out|df|src|title|preset|latency|utc|fr|lang)$/;

  const frames = {};       // tool -> { iframe, ready, pending (file waiting for 'ready') }
  let current = null;
  let ws = Suite.sanitizeDoc(store.get('workspace', null)); // persisted locally only
  let rev = ws ? ws.rev || 1 : 0; // revision counter of the bar's file
  let activeUpdateTag = '';

  function showUpdateDialog(info) {
    const native = window.edlNative;
    if (!native || native.platform !== 'electron' || !info || !/^v\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(info.latestTag || '') || activeUpdateTag === info.latestTag) return;
    activeUpdateTag = info.latestTag;
    const de = UI.getLang() === 'de';
    const title = h('h2.dialog-title', { id: 'update-title' }, de ? 'Neue Version verfügbar' : 'New version available');
    const summary = h('p.dialog-text', de
      ? 'Eine neue Version der EDL Tool Suite wurde gefunden.'
      : 'A new version of EDL Tool Suite is available.');
    const versions = h('p.update-versions',
      h('span', de ? 'Installierte Version: ' : 'Installed version: '),
      h('strong', String(info.currentVersion)),
      h('br'),
      h('span', de ? 'Neuer Release-Tag: ' : 'New release tag: '),
      h('strong', String(info.latestTag)));
    const repoLink = h('a.update-repo-link', {
      href: 'https://github.com/Phantomcrew-de/EDL-Tools-for-Live-Video-Production',
      target: '_blank', rel: 'noopener noreferrer'
    }, 'Phantomcrew-de/EDL-Tools-for-Live-Video-Production');
    const repo = h('p.update-links', h('span', de ? 'GitHub-Repository: ' : 'GitHub repository: '), repoLink);
    const coffee = h('a.update-bmc', {
      href: 'https://www.buymeacoffee.com/phantomcrew', target: '_blank', rel: 'noopener noreferrer'
    }, h('span.update-bmc-icon', { 'aria-hidden': 'true' }, '☕'), h('span', 'Buy me a coffee'));
    const links = h('div.update-extra', repo, coffee);
    const actions = h('div.dialog-actions.update-actions');
    const later = h('button.btn.btn--ghost', { type: 'button' }, de ? 'Nächstes Mal' : 'Remind me later');
    const skip = h('button.btn.btn--ghost', { type: 'button' }, de ? 'Überspringen' : 'Skip this version');
    const update = h('button.btn.btn--primary', { type: 'button' }, de ? 'Update herunterladen' : 'Download update');
    actions.append(later, skip, update);
    const body = h('div.dialog-body', title, summary, versions, links);
    const dlg = h('dialog.dialog.update-dialog', { 'aria-labelledby': 'update-title' }, body, actions);
    let busy = false;
    async function respond(action) {
      if (busy) return;
      busy = true;
      [later, skip, update].forEach((button) => { button.disabled = true; });
      if (action === 'update') update.textContent = de ? 'Download läuft …' : 'Downloading …';
      try {
        const result = await native.updateAction(action);
        dlg.close();
        activeUpdateTag = '';
        if (action === 'update') toast(de ? 'Update heruntergeladen und geöffnet.' : 'Update downloaded and opened.', 'info', 5000);
      } catch (error) {
        busy = false;
        [later, skip, update].forEach((button) => { button.disabled = false; });
        update.textContent = de ? 'Erneut versuchen' : 'Try again';
        toast(error && error.message ? error.message : (de ? 'Update fehlgeschlagen.' : 'Update failed.'), 'error', 6000);
      }
    }
    later.addEventListener('click', () => respond('later'));
    skip.addEventListener('click', () => respond('skip'));
    update.addEventListener('click', () => respond('update'));
    dlg.addEventListener('cancel', (event) => { event.preventDefault(); respond('later'); });
    document.body.appendChild(dlg);
    dlg.showModal();
    update.focus();
  }

  if (window.edlNative && window.edlNative.platform === 'electron') {
    window.edlNative.onUpdateAvailable(showUpdateDialog);
    window.edlNative.getUpdateInfo().then(showUpdateDialog).catch(() => {});
  }

  /* ================================================================== */
  /* Routing & iframes                                                   */
  /* ================================================================== */
  function parseHash() {
    const raw = decodeURIComponent(location.hash.replace(/^#/, ''));
    const [name, query = ''] = raw.split('?');
    const tool = TOOLS[name] ? name : ALIASES[name] || 'live';
    const params = new URLSearchParams();
    for (const [k, v] of new URLSearchParams(query)) if (PARAM_KEYS.test(k) && v.length < 200) params.set(k, v);
    return { tool, params };
  }

  function frameFor(tool, params) {
    let f = frames[tool];
    const qs = params && params.toString();
    if (!f) {
      const iframe = h('iframe.shell-frame', { title: t('tool.' + tool), src: TOOLS[tool].src + (qs ? '?' + qs : ''), allow: TOOLS[tool].allow || '', referrerpolicy: tool === 'player' ? 'strict-origin-when-cross-origin' : 'no-referrer' });
      f = frames[tool] = { iframe, ready: false, pending: false };
      $('#stage').appendChild(iframe);
    } else if (qs && params.has('mode') /* explicit navigation, e.g. LTC from Live */) {
      f.ready = false;
      f.iframe.src = TOOLS[tool].src + '?' + qs;
    }
    return f;
  }

  function show(tool, params, { push = true } = {}) {
    const f = frameFor(tool, params);
    for (const [name, fr] of Object.entries(frames)) fr.iframe.hidden = name !== tool;
    for (const b of $$('.shell-tabs [data-tool]')) {
      const on = b.dataset.tool === tool;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    current = tool;
    document.body.dataset.activeTool = tool;
    document.title = `${t('tool.' + tool)} · EDL Tool Suite`;
    store.set('shell.last', tool);
    if (push) {
      const hash = '#' + tool + (params && params.toString() ? '?' + params.toString() : '');
      if (location.hash !== hash) history.replaceState(null, '', hash);
    }
    renderBar();
    return f;
  }

  /* ================================================================== */
  /* Workspace                                                           */
  /* ================================================================== */
  /** The bar always shows the file that was edited last. Other tabs only load it on "Continue in". */
  function setWorkspace(doc, from) {
    ws = doc ? { ...doc, from: from || doc.from, updated: Date.now() } : null;
    rev += 1;
    if (ws) ws.rev = rev;
    store.set('workspace', ws);
    renderBar();
  }
  /** Explicit hand-over: switch to the tool and load the current file there. */
  function continueIn(tool) {
    if (!ws || !TOOLS[tool] || !TOOLS[tool].ws) return;
    show(tool, null);
    const f = frames[tool];
    if (f.ready) f.iframe.contentWindow.postMessage({ type: 'ws:sync', doc: ws }, Suite.targetOrigin());
    else f.pending = true;
  }

  /** Opens a file chosen in the shell (EDL / labels / Ardour) as workspace. */
  async function openFile(file) {
    let text;
    try { text = await readTextFile(file, 50 * 1024 * 1024); } catch (_) { return; }
    const fps = ws ? ws.fps : 25;
    let doc;
    if (/<Session\b/.test(text.slice(0, 4000))) {
      const r = E.parseArdourMarkers(text, fps);
      doc = { name: r.session, title: r.session, fps, markers: r.markers };
    } else if (/\.edl$/i.test(file.name) || /^\s*(TITLE:|FCM:|\d{3,6}\s+\S+\s+\S+\s+\S+\s+\d\d:)/m.test(text.slice(0, 4000))) {
      const p = E.parseEDL(text);
      const maxFrame = p.markers.reduce((mx, m) => Math.max(mx, Number(String(m.tc).slice(-2)) || 0), 0);
      const guess = [25, 30, 50, 60].find((f) => maxFrame < f) || 25;
      doc = { name: file.name, title: p.title || file.name.replace(/\.[^.]+$/, ''), fps: maxFrame < fps ? fps : guess, dropFrame: p.dropFrame, markers: p.markers };
    } else {
      doc = { name: file.name.replace(/\.[^.]+$/, '') + '.edl', title: file.name.replace(/\.[^.]+$/, ''), fps, markers: E.parseLabels(text, fps) };
    }
    doc.markers = doc.markers.map((m) => ({ ...m, id: m.id || Suite.newId() }));
    const clean = Suite.sanitizeDoc(doc);
    if (!clean || !clean.markers.length) { toast(t('ws.empty'), 'error'); return; }
    setWorkspace(clean, 'shell');
    toast(t('ws.opened', { name: clean.name, n: clean.markers.length }), 'ok');
    continueIn(EDIT_TARGETS.includes(current) ? current : 'editor'); // opening a file is an explicit request to load it
  }

  async function closeWorkspace(ask = true) {
    if (!ws) return;
    if (ask && !(await confirm(t('ws.confirmClose', { name: ws.name }), { okLabel: t('ws.close') }))) return;
    setWorkspace(null, null);
    toast(t('ws.closed'));
  }

  function relTime(ts) {
    const min = Math.round((Date.now() - ts) / 60000);
    if (min < 1) return t('ws.just');
    if (min < 60) return t('ws.min', { n: min });
    return t('ws.hours', { n: Math.round(min / 60) });
  }

  /* ---------------- file bar ---------------- */
  function renderBar() {
    const bar = $('#ws-bar');
    const info = clear($('#ws-info'));
    const jump = clear($('#ws-jump'));
    bar.classList.toggle('is-empty', !ws);
    $('#ws-save').hidden = !ws; $('#ws-close').hidden = !ws;
    if (!ws) {
      info.append(h('span.ws-icon', { 'aria-hidden': 'true' }, '📂'), h('span.ws-text', h('strong', t('ws.none')), h('span.ws-meta', t('ws.noneHint'))));
      return;
    }
    const swatches = h('span.ws-colors', { 'aria-hidden': 'true' },
      [...new Set(ws.markers.map((m) => m.color))].slice(0, 6).map((c) => h('span.ws-dot', { style: { background: E.colorHex(c) } })));
    const meta = [t('ws.markers', { n: ws.markers.length }), `${ws.fps} fps${ws.dropFrame ? ' DF' : ''}`];
    if (ws.from && TOOLS[ws.from]) meta.push(t('ws.from', { tool: t('tool.' + ws.from) }) + ' · ' + relTime(ws.updated));
    info.append(h('span.ws-icon', { 'aria-hidden': 'true' }, '📄'),
      h('span.ws-text', h('strong', { title: ws.name }, ws.name), h('span.ws-meta', swatches, meta.join(' · '))));
    jump.append(h('span.ws-label', t('ws.continue')));
    for (const tool of EDIT_TARGETS) {
      const b = h('button.ws-jump-btn', { type: 'button', title: t('ws.loadInto', { tool: t('tool.' + tool) }), onclick: () => continueIn(tool) },
        h('span', { 'aria-hidden': 'true' }, $(`[data-tool="${tool}"] .tab-ico`).textContent), ' ', t('tool.' + tool));
      jump.appendChild(b);
    }
  }
  setInterval(() => { if (ws) renderBar(); }, 60000);

  /* ================================================================== */
  /* Messages from tools (same-origin, known iframe only)                 */
  /* ================================================================== */
  window.addEventListener('message', (ev) => {
    if (!Suite.trustedOrigin(ev)) return;
    const from = Object.entries(frames).find(([, f]) => f.iframe.contentWindow === ev.source);
    if (!from) return;
    const [srcTool, srcFrame] = from;
    const d = ev.data || {};
    switch (d.type) {
      case 'edl:ready':
        srcFrame.ready = true;
        if (srcFrame.pending && ws) srcFrame.iframe.contentWindow.postMessage({ type: 'ws:sync', doc: ws }, Suite.targetOrigin());
        srcFrame.pending = false;
        break;
      case 'ws:continue':
        if (TOOLS[srcTool].ws && EDIT_TARGETS.includes(d.tool)) continueIn(d.tool);
        break;
      case 'ws:publish': {
        if (!TOOLS[srcTool].ws) return;
        const doc = Suite.sanitizeDoc(d.doc);
        if (doc) setWorkspace(doc, srcTool);
        break;
      }
      case 'edl:open':
        if (!TOOLS[d.tool]) return;
        show(d.tool, new URLSearchParams(String(d.params || '').slice(0, 1000)));
        break;
      case 'edl:params':
        if (srcTool === current && typeof d.params === 'string') {
          const p = new URLSearchParams();
          for (const [k, v] of new URLSearchParams(d.params)) if (PARAM_KEYS.test(k) && v.length < 200) p.set(k, v);
          history.replaceState(null, '', '#' + srcTool + (p.toString() ? '?' + p.toString() : ''));
        }
        break;
      default:
    }
  });

  /* ================================================================== */
  /* Wiring                                                              */
  /* ================================================================== */
  const tabs = $$('.shell-tabs [data-tool]');
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => show(b.dataset.tool, null));
    b.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      const n = tabs[(i + d + tabs.length) % tabs.length];
      n.focus(); n.click();
    });
  });
  window.addEventListener('hashchange', () => { const r = parseHash(); show(r.tool, r.params, { push: false }); });

  const fileInput = $('#ws-file');
  $('#ws-open').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => { if (fileInput.files[0]) openFile(fileInput.files[0]); fileInput.value = ''; });
  $('#ws-save').addEventListener('click', () => { if (ws) download(Suite.docToEdl(ws), E.safeFilename(ws.name.replace(/\.edl$/i, ''), 'edit') + '.edl'); });
  $('#ws-close').addEventListener('click', () => closeWorkspace(true));

  // Drag & drop a file onto the top area (tool iframes handle their own drops)
  const dropZone = $('#shell-top');
  dropZone.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); dropZone.classList.add('is-drop'); } });
  dropZone.addEventListener('dragleave', (e) => { if (!dropZone.contains(e.relatedTarget)) dropZone.classList.remove('is-drop'); });
  dropZone.addEventListener('drop', (e) => { e.preventDefault(); dropZone.classList.remove('is-drop'); if (e.dataTransfer.files[0]) openFile(e.dataTransfer.files[0]); });

  /* ---------------- download banner (web only) ---------------- */
  const banner = $('#dl-banner');
  if (!Platform.isNative && !store.get('shell.bannerClosed')) banner.hidden = false;
  $('#dl-close').addEventListener('click', () => { banner.hidden = true; store.set('shell.bannerClosed', true); });

  /* ---------------- PWA (only on https web, never inside the apps) ---------------- */
  if (!Platform.isNative && 'serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
  }

  UI.onLang(() => {
    for (const [tool, f] of Object.entries(frames)) f.iframe.title = t('tool.' + tool);
    if (current) document.title = `${t('tool.' + current)} · EDL Tool Suite`;
    renderBar();
  });
  UI.bindLangButtons();
  UI.applyI18n();

  const start = parseHash();
  if (!location.hash && store.get('shell.last')) start.tool = TOOLS[store.get('shell.last')] ? store.get('shell.last') : 'live';
  show(start.tool, start.params);
})();
