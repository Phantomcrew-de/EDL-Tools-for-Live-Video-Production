/* EDL Live – time-of-day marker tool for live productions */
(function () {
  'use strict';
  const { $, h, clear, t, store, toast, ask, confirm, swatchButton, download, copyText, Suite, isTyping } = UI;
  const E = EDL;

  UI.addStrings({
    de: {
      'live.title': 'Live-Marker', 'live.sub': 'Marker während der Produktion setzen und als Resolve-EDL exportieren.',
      'live.ltc': 'LTC-Generator', 'live.ltcHint': 'Öffnet den LTC-Generator mit denselben Zeiteinstellungen',
      'live.share': 'Link teilen', 'live.shareHint': 'Link mit Projekt- und Zeiteinstellungen kopieren/teilen (ohne Marker)',
      'live.project': 'Projekt', 'live.projectPh': 'Projekttitel eingeben', 'live.saved': 'Gespeicherte Projekte',
      'live.new': 'Neu', 'live.deleteProject': 'Projekt löschen', 'live.autosave': 'Wird automatisch auf diesem Gerät gespeichert.',
      'live.tz': 'Zeitzone', 'live.tzLocal': 'Systemzeit', 'live.fps': 'Framerate', 'live.latency': 'Latenz (ms)',
      'live.buttons': 'Marker-Buttons', 'live.preset': 'Preset', 'live.savePreset': 'Als Preset speichern', 'live.deletePreset': 'Preset entfernen',
      'live.edit': 'Layout bearbeiten', 'live.addCustom': '+ Eigener Button', 'live.resetLayout': 'Layout zurücksetzen', 'live.size': 'Größe',
      'live.hotkeys': 'Tastatur: 1–9 und 0 lösen die ersten zehn Buttons aus.',
      'live.list': 'Marker-Liste', 'live.clear': 'Alle löschen', 'live.download': 'EDL herunterladen',
      'live.storage': 'Projekte, Buttons und Presets bleiben nur auf diesem Gerät.', 'live.editWs': 'Im Editor bearbeiten', 'live.wsOther': 'Geöffnete Datei: „{name}“. Neue Marker werden nur in diesem Live-Projekt gespeichert.', 'live.wsClaim': 'Dieses Projekt öffnen',
      'live.empty': 'Noch keine Marker – Button drücken oder Taste 1–9.',
      'live.noProject': '— Projekt wählen —', 'live.untitled': 'Unbenannt',
      'live.promptComment': 'Kommentar', 'live.promptText': 'Zusatztext',
      'live.presetName': 'Name für das Preset', 'live.onlyCustom': 'Nur eigene Presets können entfernt werden.',
      'live.confirmDeleteProject': 'Projekt „{name}“ löschen?', 'live.confirmClear': 'Alle {n} Marker dieses Projekts löschen?',
      'live.confirmDeletePreset': 'Preset „{name}“ entfernen?', 'live.noMarkers': 'Keine Marker vorhanden.',
      'live.customTitle': 'Eigener Button', 'live.cTemplate': 'Vorlage', 'live.cNone': '— leer —', 'live.cLabel': 'Beschriftung',
      'live.cComment': 'Marker-Text', 'live.cCommentPh': 'z. B. Applaus {text}', 'live.cCommentHint': '{text} fragt beim Klick nach einem Zusatztext.',
      'live.cEmoji': 'Emoji', 'live.cColor': 'Farbe', 'live.linkCopied': 'Link kopiert ✓', 'live.invalidTc': 'Ungültiger Timecode',
      'live.markers': '{n} Marker', 'live.left': 'nach links', 'live.right': 'nach rechts', 'live.remove': 'entfernen',
      'preset.default': 'Standard – alle Marker', 'preset.musicVideo': 'Musikvideo', 'preset.talkshow': 'Talkshow / Interview', 'preset.event': 'Live-Event / Bühne',
      'foot.privacy': 'Datenschutz', 'foot.apps': 'Apps'
    },
    en: {
      'live.title': 'Live markers', 'live.sub': 'Set markers during production and export them as a Resolve EDL.',
      'live.ltc': 'LTC generator', 'live.ltcHint': 'Opens the LTC generator with the same time settings',
      'live.share': 'Share link', 'live.shareHint': 'Copy/share a link with project and time settings (no markers)',
      'live.project': 'Project', 'live.projectPh': 'Enter a project title', 'live.saved': 'Saved projects',
      'live.new': 'New', 'live.deleteProject': 'Delete project', 'live.autosave': 'Saved automatically on this device.',
      'live.tz': 'Time zone', 'live.tzLocal': 'System time', 'live.fps': 'Frame rate', 'live.latency': 'Latency (ms)',
      'live.buttons': 'Marker buttons', 'live.preset': 'Preset', 'live.savePreset': 'Save as preset', 'live.deletePreset': 'Remove preset',
      'live.edit': 'Edit layout', 'live.addCustom': '+ Custom button', 'live.resetLayout': 'Reset layout', 'live.size': 'Size',
      'live.hotkeys': 'Keyboard: 1–9 and 0 trigger the first ten buttons.',
      'live.list': 'Marker list', 'live.clear': 'Delete all', 'live.download': 'Download EDL',
      'live.storage': 'Projects, buttons and presets stay on this device only.', 'live.editWs': 'Edit in editor', 'live.wsOther': 'Open file: “{name}”. New markers are only stored in this live project.', 'live.wsClaim': 'Open this project',
      'live.empty': 'No markers yet – press a button or key 1–9.',
      'live.noProject': '— choose project —', 'live.untitled': 'Untitled',
      'live.promptComment': 'Comment', 'live.promptText': 'Additional text',
      'live.presetName': 'Name for this preset', 'live.onlyCustom': 'Only custom presets can be removed.',
      'live.confirmDeleteProject': 'Delete project “{name}”?', 'live.confirmClear': 'Delete all {n} markers of this project?',
      'live.confirmDeletePreset': 'Remove preset “{name}”?', 'live.noMarkers': 'No markers yet.',
      'live.customTitle': 'Custom button', 'live.cTemplate': 'Template', 'live.cNone': '— empty —', 'live.cLabel': 'Label',
      'live.cComment': 'Marker text', 'live.cCommentPh': 'e.g. Applause {text}', 'live.cCommentHint': '{text} asks for additional text on click.',
      'live.cEmoji': 'Emoji', 'live.cColor': 'Colour', 'live.linkCopied': 'Link copied ✓', 'live.invalidTc': 'Invalid timecode',
      'live.markers': '{n} markers', 'live.left': 'move left', 'live.right': 'move right', 'live.remove': 'remove',
      'preset.default': 'Default – all markers', 'preset.musicVideo': 'Music video', 'preset.talkshow': 'Talk show / interview', 'preset.event': 'Live event / stage',
      'foot.privacy': 'Privacy', 'foot.apps': 'Apps'
    }
  });

  /* ---------------- built-in markers & presets ---------------- */
  const MARKERS = {
    comment: { emoji: '✍️', color: 'ResolveColorBlue', label: { de: 'Kommentar', en: 'Comment' }, text: null },
    start: { emoji: '▶️', color: 'ResolveColorYellow', label: { de: 'Start', en: 'Start' }, text: { de: 'Start', en: 'Start' } },
    cut: { emoji: '✂️', color: 'ResolveColorPink', label: { de: 'Schnitt', en: 'Cut' }, text: { de: 'Schnitt', en: 'Cut' } },
    continue: { emoji: '⏩', color: 'ResolveColorCyan', label: { de: 'Weiter', en: 'Continue' }, text: { de: 'Weiter', en: 'Continue' } },
    again: { emoji: '🔁', color: 'ResolveColorSand', label: { de: 'Nochmal', en: 'Again' }, text: { de: 'Nochmal', en: 'Again' } },
    outtake: { emoji: '🤣', color: 'ResolveColorFuchsia', label: { de: 'Outtake', en: 'Outtake' }, text: { de: 'Outtake', en: 'Outtake' } },
    end: { emoji: '✋', color: 'ResolveColorRed', label: { de: 'Ende', en: 'End' }, text: { de: 'Ende', en: 'End' } },
    check: { emoji: '🚨', color: 'ResolveColorCocoa', label: { de: 'Fehler', en: 'Error' }, text: { de: 'Diesen Teil auf Fehler prüfen', en: 'Check this part for an error' } },
    slomo: { emoji: '🐢', color: 'ResolveColorSky', label: { de: 'Tempo', en: 'Speed' }, text: { de: 'Zeitlupe oder Zeitraffer', en: 'Slow motion or timelapse' } },
    transition: { emoji: '🔥', color: 'ResolveColorPurple', label: { de: 'Übergang', en: 'Transition' }, text: { de: 'Übergang', en: 'Transition' } },
    vfx: { emoji: '💥', color: 'ResolveColorMint', label: { de: 'Effekt', en: 'Effect' }, text: { de: 'VFX oder SFX/Musik', en: 'Visual effects or SFX/music' } },
    besttake: { emoji: '⭐', color: 'ResolveColorLavender', label: { de: 'Bester Take', en: 'Best take' }, text: { de: 'Bester Take', en: 'Best take' } },
    sync: { emoji: '🎬', color: 'ResolveColorGreen', label: { de: 'Sync', en: 'Sync' }, text: { de: 'Syncpunkt', en: 'Sync point' }, beep: true }
  };
  const ALL = Object.keys(MARKERS);
  const BUILTIN_PRESETS = {
    default: { fps: 25, latency: 0, scale: 1, layout: ALL },
    musicVideo: { fps: 25, latency: 0, scale: 1, layout: ['start', 'sync', 'cut', 'transition', 'vfx', 'besttake', 'again', 'end', 'comment'] },
    talkshow: { fps: 25, latency: 0, scale: 1, layout: ['start', 'sync', 'cut', 'continue', 'again', 'check', 'outtake', 'end', 'comment'] },
    event: { fps: 50, latency: 0, scale: 1, layout: ['start', 'sync', 'cut', 'slomo', 'transition', 'besttake', 'end', 'comment'] }
  };
  const FPS_LIVE = [24, 25, 30, 48, 50, 60];
  const EMOJIS = ['⭐', '🎬', '🎥', '🎤', '🎧', '📸', '🎙️', '🎛️', '🎹', '🎵', '🚨', '🔥', '💥', '👏', '💡', '📝'];

  /* ---------------- state ---------------- */
  const state = {
    project: '', markers: [], layout: ALL.slice(), scale: 1, edit: false, preset: 'default',
    custom: store.get('live.customButtons', []),
    customPresets: store.get('live.customPresets', {})
  };
  const projectKey = (name) => 'live.p.' + encodeURIComponent(name);

  /* ---------------- migrate data of old versions (≤ 1.x / nightly) ---------------- */
  (function migrateLegacy() {
    if (store.get('live.migrated')) return;
    try {
      for (const k of Object.keys(localStorage)) {
        if (!k.startsWith('edlProject_')) continue;
        const name = k.slice('edlProject_'.length);
        const arr = JSON.parse(localStorage.getItem(k) || '[]');
        if (Array.isArray(arr) && !store.get(projectKey(name))) {
          store.set(projectKey(name), {
            markers: arr.filter((x) => x && x.timecode).map((x) => ({
              id: String(x.id || Math.random()), tc: String(x.timecode), name: E.cleanMarkerText(x.comment), color: E.isColor(x.color) ? x.color : E.DEFAULT_COLOR
            })),
            updated: Date.now()
          });
        }
        localStorage.removeItem(k);
      }
      const oldBtns = JSON.parse(localStorage.getItem('edlCustomButtons') || 'null');
      if (Array.isArray(oldBtns) && !state.custom.length) {
        state.custom = oldBtns.map((b) => ({ id: String(b.id), label: E.cleanMarkerText(b.label).slice(0, 40), comment: E.cleanMarkerText(b.comment), emoji: String(b.emoji || '⭐').slice(0, 8), color: E.isColor(b.color) ? b.color : E.DEFAULT_COLOR }));
        store.set('live.customButtons', state.custom);
      }
      localStorage.removeItem('edlCustomButtons');
      const oldPresets = JSON.parse(localStorage.getItem('edlCustomPresets') || 'null');
      if (oldPresets && typeof oldPresets === 'object') {
        for (const [name, p] of Object.entries(oldPresets)) {
          state.customPresets[name] = { fps: Number(p.framerate) || 25, latency: Number(p.latency) || 0, scale: Number(p.buttonScale) || 1, layout: (p.layout || []).map((e) => (e.kind === 'custom' ? 'custom:' + e.id : e.id)) };
        }
        store.set('live.customPresets', state.customPresets);
      }
      localStorage.removeItem('edlCustomPresets');
    } catch (_) { /* ignore broken legacy data */ }
    store.set('live.migrated', true);
  })();

  /* ---------------- DOM ---------------- */
  const els = {
    timer: $('#timer'), tcInfo: $('#tc-info'), countInfo: $('#count-info'),
    title: $('#project-title'), projects: $('#project-select'),
    tz: $('#tz'), fps: $('#fps'), latency: $('#latency'),
    preset: $('#preset'), grid: $('#marker-grid'), list: $('#marker-list'),
    editBtn: $('#btn-edit'), editBar: $('#edit-bar'), size: $('#size'),
    dialog: $('#custom-dialog')
  };

  /* ---------------- settings ---------------- */
  function fillStatic() {
    UI.fillSelect(els.tz, [{ value: 'local', label: t('live.tzLocal') }]
      .concat(Array.from({ length: 27 }, (_, i) => i - 12).map((o) => ({ value: String(o), label: o === 0 ? 'UTC' : `UTC${o > 0 ? '+' : ''}${o}` }))), els.tz.value || 'local');
    UI.fillSelect(els.fps, FPS_LIVE.map((f) => ({ value: f, label: `${f} fps` })), els.fps.value || 25);
    const cur = els.preset.value || state.preset;
    UI.clear(els.preset);
    for (const k of Object.keys(BUILTIN_PRESETS)) els.preset.appendChild(h('option', { value: k }, t('preset.' + k)));
    for (const k of Object.keys(state.customPresets)) els.preset.appendChild(h('option', { value: 'custom:' + k }, '★ ' + k));
    els.preset.value = cur;
    if (!els.preset.value) els.preset.value = 'default';
  }
  const settings = () => ({
    tz: els.tz.value === 'local' ? 'local' : Number(els.tz.value),
    fps: Number(els.fps.value) || 25,
    latency: Math.max(-10000, Math.min(10000, Number(els.latency.value) || 0))
  });
  function saveSettings() {
    store.set('live.settings', { tz: els.tz.value, fps: els.fps.value, latency: els.latency.value, preset: els.preset.value, layout: state.layout, scale: state.scale, project: state.project });
    updateUrl();
  }

  /* ---------------- clock ---------------- */
  let lastTc = '';
  function tick() {
    const s = settings();
    const tc = E.clockToTC(new Date(), s.fps, s.tz, s.latency);
    if (tc !== lastTc) { els.timer.textContent = tc; lastTc = tc; }
    requestAnimationFrame(tick);
  }
  const nowTC = () => { const s = settings(); return E.clockToTC(new Date(), s.fps, s.tz, s.latency); };

  /* ---------------- projects ---------------- */
  function listProjects() {
    return store.keys('live.p.').map((k) => decodeURIComponent(k.slice('live.p.'.length))).sort((a, b) => a.localeCompare(b));
  }
  function renderProjects() {
    clear(els.projects);
    els.projects.appendChild(h('option', { value: '' }, t('live.noProject')));
    for (const name of listProjects()) els.projects.appendChild(h('option', { value: name }, name));
    els.projects.value = listProjects().includes(state.project) ? state.project : '';
  }
  function persistProject() {
    const name = state.project || t('live.untitled');
    if (!state.project) { state.project = name; els.title.value = name; }
    store.set(projectKey(name), { markers: state.markers, updated: Date.now() });
    renderProjects();
    saveSettings();
    syncWorkspace();
  }

  /* ---------------- suite file bar ----------------
   * Every change of the live project updates the suite's file bar. Other tabs only
   * load it when you click "Continue in …" (or "Edit in editor" below). */
  function syncWorkspace() {
    if (!Suite.embedded || !state.project || !state.markers.length) return;
    Suite.publish({ name: state.project + '.edl', title: state.project, fps: settings().fps, markers: state.markers, liveProject: state.project });
  }

  function loadProject(name) {
    const data = store.get(projectKey(name), null);
    state.project = name;
    els.title.value = name;
    state.markers = data && Array.isArray(data.markers) ? data.markers : [];
    renderList();
    renderProjects();
    saveSettings();
  }

  /* ---------------- markers ---------------- */
  function addMarker(name, color, tc = nowTC()) {
    const m = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), tc, name: E.cleanMarkerText(name), color: E.isColor(color) ? color : E.DEFAULT_COLOR };
    state.markers.push(m);
    persistProject();
    renderList(m.id);
  }
  let beep = null;
  function playBeep() {
    try { beep = beep || new Audio('../assets/sfx/beep.mp3'); beep.currentTime = 0; beep.play().catch(() => {}); } catch (_) { /* no audio */ }
  }
  async function trigger(entry) {
    const tc = nowTC(); // capture before any dialog opens
    if (entry.startsWith('custom:')) {
      const b = state.custom.find((x) => 'custom:' + x.id === entry);
      if (!b) return;
      let text = b.comment || b.label;
      if (text.includes('{text}')) {
        const extra = await ask(t('live.promptText'), { text: `${tc} · ${b.label}` });
        if (extra === null) return;
        text = text.replace(/\{text\}/g, extra);
      }
      return addMarker(text, b.color, tc);
    }
    const cfg = MARKERS[entry];
    if (!cfg) return;
    if (cfg.beep) playBeep();
    if (!cfg.text) {
      const c = await ask(t('live.promptComment'), { text: tc });
      if (c === null || !c.trim()) return;
      return addMarker(c, cfg.color, tc);
    }
    addMarker(cfg.text[UI.getLang()] || cfg.text.en, cfg.color, tc);
  }

  function renderList(newId) {
    const fps = settings().fps;
    clear(els.list);
    const sorted = state.markers.slice().reverse();
    els.countInfo.textContent = t('live.markers', { n: state.markers.length });
    if (!sorted.length) { els.list.appendChild(h('li.empty', t('live.empty'))); return; }
    for (const m of sorted) {
      const tcInput = h('input.input.input--mono.mrow-tc', { type: 'text', value: m.tc, 'aria-label': 'Timecode', spellcheck: 'false', inputmode: 'numeric' });
      tcInput.addEventListener('change', () => {
        const norm = E.normalizeTC(tcInput.value, fps);
        if (!norm) { tcInput.setAttribute('aria-invalid', 'true'); toast(t('live.invalidTc'), 'error'); return; }
        tcInput.removeAttribute('aria-invalid'); tcInput.value = norm; m.tc = norm; persistProject();
      });
      const text = h('input.input.mrow-text', { type: 'text', value: m.name, maxlength: 500, 'aria-label': 'Marker' });
      text.addEventListener('change', () => { m.name = E.cleanMarkerText(text.value); persistProject(); });
      const del = h('button.btn.btn--ghost.btn--icon.btn--sm', { type: 'button', 'aria-label': t('common.delete'), title: t('common.delete') }, '✕');
      del.addEventListener('click', () => { state.markers = state.markers.filter((x) => x !== m); persistProject(); renderList(); });
      const row = h('li.mrow', swatchButton(m.color, (c) => { m.color = c; persistProject(); }), tcInput, text, h('div.mrow-actions', del));
      if (m.id === newId) row.classList.add('mrow-new');
      els.list.appendChild(row);
    }
  }

  /* ---------------- marker buttons ---------------- */
  function entryInfo(entry) {
    if (entry.startsWith('custom:')) {
      const b = state.custom.find((x) => 'custom:' + x.id === entry);
      return b ? { emoji: b.emoji || '⭐', label: b.label, color: b.color } : null;
    }
    const c = MARKERS[entry];
    return c ? { emoji: c.emoji, label: c.label[UI.getLang()] || c.label.en, color: c.color } : null;
  }
  function renderGrid() {
    clear(els.grid);
    els.grid.style.setProperty('--mb-scale', String(state.scale));
    let hotkey = 0;
    state.layout.forEach((entry, idx) => {
      const info = entryInfo(entry);
      if (!info) return;
      hotkey += 1;
      const btn = h('button.marker-btn', { type: 'button', style: { '--mc': E.colorHex(info.color) } },
        h('span.marker-btn-emoji', { 'aria-hidden': 'true' }, info.emoji),
        h('span.marker-btn-label', info.label),
        hotkey <= 10 ? h('kbd.marker-btn-key', String(hotkey % 10)) : null);
      btn.addEventListener('click', () => { if (!state.edit) trigger(entry); });
      const slot = h('div.marker-slot', btn);
      if (state.edit) {
        btn.setAttribute('aria-disabled', 'true');
        slot.appendChild(h('div.marker-slot-ctl',
          h('button.btn.btn--sm.btn--ghost', { type: 'button', 'aria-label': t('live.left'), onclick: () => move(idx, -1) }, '←'),
          h('button.btn.btn--sm.btn--ghost', { type: 'button', 'aria-label': t('live.right'), onclick: () => move(idx, 1) }, '→'),
          h('button.btn.btn--sm.btn--danger', { type: 'button', 'aria-label': t('live.remove'), onclick: () => removeEntry(idx) }, '✕')));
      }
      els.grid.appendChild(slot);
    });
  }
  function move(i, d) {
    const j = i + d; if (j < 0 || j >= state.layout.length) return;
    [state.layout[i], state.layout[j]] = [state.layout[j], state.layout[i]];
    renderGrid(); saveSettings();
  }
  function removeEntry(i) { state.layout.splice(i, 1); renderGrid(); saveSettings(); }

  function applyPreset(value, { keepLayout = false } = {}) {
    const p = value.startsWith('custom:') ? state.customPresets[value.slice(7)] : BUILTIN_PRESETS[value];
    if (!p) return;
    els.preset.value = value;
    if (FPS_LIVE.includes(Number(p.fps))) els.fps.value = String(p.fps);
    els.latency.value = String(Number(p.latency) || 0);
    state.scale = Number(p.scale) || 1;
    els.size.value = String(Math.round(state.scale * 100));
    if (!keepLayout) state.layout = (p.layout || ALL).filter((e) => entryInfo(e));
    renderGrid(); saveSettings(); updateInfo();
  }

  /* ---------------- custom button dialog ---------------- */
  let dlgColor = E.DEFAULT_COLOR;
  function openCustomDialog() {
    const tpl = $('#c-template');
    clear(tpl);
    tpl.appendChild(h('option', { value: '' }, t('live.cNone')));
    for (const k of ALL) tpl.appendChild(h('option', { value: k }, `${MARKERS[k].emoji} ${MARKERS[k].label[UI.getLang()]}`));
    $('#c-label').value = ''; $('#c-comment').value = ''; $('#c-emoji').value = '⭐';
    setDlgColor(E.DEFAULT_COLOR);
    const dl = $('#emoji-list'); clear(dl); EMOJIS.forEach((e) => dl.appendChild(h('option', { value: e })));
    els.dialog.showModal();
    $('#c-label').focus();
  }
  function setDlgColor(c) {
    dlgColor = c;
    const wrap = $('#c-colors'); clear(wrap);
    for (const [name, hex] of E.COLORS) {
      wrap.appendChild(h('button.swatch', { type: 'button', title: E.colorLabel(name), 'aria-label': E.colorLabel(name), 'aria-pressed': String(name === dlgColor), style: { background: hex }, onclick: () => setDlgColor(name) }));
    }
  }
  $('#c-template').addEventListener('change', (e) => {
    const c = MARKERS[e.target.value]; if (!c) return;
    $('#c-label').value = c.label[UI.getLang()];
    $('#c-comment').value = c.text ? c.text[UI.getLang()] : '{text}';
    $('#c-emoji').value = c.emoji;
    setDlgColor(c.color);
  });
  $('#c-cancel').addEventListener('click', () => els.dialog.close());
  $('#custom-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const label = E.cleanMarkerText($('#c-label').value).slice(0, 40);
    if (!label) { $('#c-label').focus(); return; }
    const b = { id: 'c' + Date.now().toString(36), label, comment: E.cleanMarkerText($('#c-comment').value) || label, emoji: Array.from($('#c-emoji').value.trim()).slice(0, 4).join('') || '⭐', color: dlgColor };
    state.custom.push(b);
    store.set('live.customButtons', state.custom);
    state.layout.push('custom:' + b.id);
    renderGrid(); saveSettings();
    els.dialog.close();
  });

  /* ---------------- export ---------------- */
  function buildEdl() {
    if (!state.markers.length) { toast(t('live.noMarkers'), 'error'); return null; }
    const fps = settings().fps;
    const title = state.project || t('live.untitled');
    const edl = E.buildEDL({ title: `${title} | EDL Tool Suite`, markers: E.sortMarkers(state.markers, fps), fps });
    return { edl, name: `${E.timestamp()}_${E.safeFilename(title)}.edl` };
  }

  /* ---------------- URL (settings only – never marker data) ---------------- */
  function updateUrl() {
    const p = new URLSearchParams();
    p.set('tz', els.tz.value); p.set('fps', els.fps.value); p.set('latency', els.latency.value || '0');
    if (state.project) p.set('title', state.project);
    if (els.preset.value && els.preset.value !== 'default') p.set('preset', els.preset.value);
    try { history.replaceState(null, '', `${location.pathname}?${p}${location.hash}`); } catch (_) { /* file:// */ }
  }
  function readUrl() {
    const p = new URLSearchParams(location.search);
    const out = {};
    const tz = p.get('tz') || (p.get('utc') ? String(Number(String(p.get('utc')).replace(/^UTC/i, '') || 0)) : null);
    if (tz === 'local' || (tz !== null && /^-?\d{1,2}$/.test(tz) && Math.abs(Number(tz)) <= 14)) out.tz = tz;
    const fps = Number(p.get('fps') || p.get('fr'));
    if (FPS_LIVE.includes(fps)) out.fps = String(fps);
    const lat = Number(p.get('latency'));
    if (p.get('latency') !== null && Number.isFinite(lat)) out.latency = String(Math.max(-10000, Math.min(10000, lat)));
    const title = p.get('title');
    if (title) out.title = E.cleanTitle(title);
    const preset = p.get('preset');
    if (preset) out.preset = preset;
    return out;
  }

  function ltcParams() {
    const s = settings();
    const p = new URLSearchParams({ mode: 'gen', fps: String(s.fps), tz: String(els.tz.value), ms: String(s.latency), ub: 'date', sync: 's0.25', out: 'both' });
    return p.toString();
  }

  function updateInfo() { els.tcInfo.textContent = `${settings().fps} fps · ${els.tz.value === 'local' ? t('live.tzLocal') : els.tz.selectedOptions[0]?.textContent || ''}`; }

  /* ---------------- wiring ---------------- */
  function init() {
    fillStatic();
    const saved = store.get('live.settings', {});
    const url = readUrl();
    els.tz.value = url.tz || saved.tz || 'local';
    if (!els.tz.value) els.tz.value = 'local';
    if (Array.isArray(saved.layout)) state.layout = saved.layout.filter((e) => entryInfo(e));
    if (!state.layout.length) state.layout = ALL.slice();
    state.scale = Number(saved.scale) || 1;
    const presetVal = url.preset || saved.preset || 'default';
    els.preset.value = presetVal; if (!els.preset.value) els.preset.value = 'default';
    if (url.preset) applyPreset(els.preset.value);
    els.fps.value = url.fps || saved.fps || els.fps.value || '25';
    els.latency.value = url.latency ?? saved.latency ?? '0';
    els.size.value = String(Math.round(state.scale * 100));
    const project = url.title || saved.project || '';
    if (project) loadProject(project); else { renderProjects(); renderList(); }

    renderGrid(); updateInfo(); updateUrl();
    requestAnimationFrame(tick);

    els.tz.addEventListener('change', () => { saveSettings(); updateInfo(); });
    els.fps.addEventListener('change', () => { saveSettings(); updateInfo(); syncWorkspace(); });
    els.latency.addEventListener('change', saveSettings);
    els.title.addEventListener('change', () => {
      const name = E.cleanTitle(els.title.value);
      els.title.value = name;
      if (!name || name === state.project) return;
      const old = state.project;
      if (old && store.get(projectKey(name)) == null && state.markers.length) {
        store.set(projectKey(name), { markers: state.markers, updated: Date.now() }); // rename keeps markers
        store.remove(projectKey(old));
        state.project = name; renderProjects(); saveSettings();
      } else loadProject(name);
      syncWorkspace();
    });
    els.projects.addEventListener('change', () => { if (els.projects.value) { loadProject(els.projects.value); syncWorkspace(); } });
    $('#btn-new').addEventListener('click', () => { state.project = ''; state.markers = []; els.title.value = ''; renderProjects(); renderList(); saveSettings(); els.title.focus(); });
    $('#btn-delete-project').addEventListener('click', async () => {
      if (!state.project) return;
      if (!(await confirm(t('live.confirmDeleteProject', { name: state.project }), { danger: true, okLabel: t('common.delete') }))) return;
      store.remove(projectKey(state.project));
      state.project = ''; state.markers = []; els.title.value = '';
      renderProjects(); renderList(); saveSettings();
    });
    $('#btn-clear').addEventListener('click', async () => {
      if (!state.markers.length) return;
      if (!(await confirm(t('live.confirmClear', { n: state.markers.length }), { danger: true, okLabel: t('common.delete') }))) return;
      state.markers = []; persistProject(); renderList();
    });

    els.preset.addEventListener('change', () => applyPreset(els.preset.value));
    $('#btn-save-preset').addEventListener('click', async () => {
      const name = E.cleanTitle((await ask(t('live.presetName'))) || '').slice(0, 40);
      if (!name) return;
      state.customPresets[name] = { fps: settings().fps, latency: settings().latency, scale: state.scale, layout: state.layout.slice() };
      store.set('live.customPresets', state.customPresets);
      fillStatic(); els.preset.value = 'custom:' + name; saveSettings();
    });
    $('#btn-delete-preset').addEventListener('click', async () => {
      const v = els.preset.value;
      if (!v.startsWith('custom:')) { toast(t('live.onlyCustom')); return; }
      const name = v.slice(7);
      if (!(await confirm(t('live.confirmDeletePreset', { name }), { danger: true }))) return;
      delete state.customPresets[name];
      store.set('live.customPresets', state.customPresets);
      fillStatic(); applyPreset('default');
    });
    els.editBtn.addEventListener('click', () => {
      state.edit = !state.edit;
      els.editBtn.setAttribute('aria-pressed', String(state.edit));
      els.editBar.hidden = !state.edit;
      renderGrid();
    });
    $('#btn-add-custom').addEventListener('click', openCustomDialog);
    $('#btn-reset-layout').addEventListener('click', () => { state.layout = ALL.slice(); renderGrid(); saveSettings(); });
    els.size.addEventListener('input', () => { state.scale = Number(els.size.value) / 100; els.grid.style.setProperty('--mb-scale', String(state.scale)); });
    els.size.addEventListener('change', saveSettings);

    $('#btn-download').addEventListener('click', () => { const p = buildEdl(); if (p) download(p.edl, p.name); });
    const editBtn = $('#btn-edit-ws');
    editBtn.hidden = !Suite.embedded;
    editBtn.addEventListener('click', () => {
      if (!state.markers.length) { toast(t('live.noMarkers'), 'error'); return; }
      syncWorkspace();
      Suite.continueIn('editor');
    });

    $('#btn-share').addEventListener('click', async () => {
      updateUrl();
      const url = location.href.split('#')[0];
      if (navigator.share && !UI.Platform.isNative) {
        try { await navigator.share({ title: document.title, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
      }
      if (await copyText(url)) toast(t('live.linkCopied'), 'ok');
    });
    $('#btn-ltc').addEventListener('click', () => {
      if (Suite.embedded) parent.postMessage({ type: 'edl:open', tool: 'ltc', params: ltcParams() }, Suite.targetOrigin());
      else location.href = 'ltc.html?' + ltcParams();
    });

    document.addEventListener('keydown', (e) => {
      if (state.edit || isTyping(e) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
      if (!/^[0-9]$/.test(e.key)) return;
      const idx = e.key === '0' ? 9 : Number(e.key) - 1;
      const entries = state.layout.filter((x) => entryInfo(x));
      if (entries[idx]) { e.preventDefault(); trigger(entries[idx]); }
    });

    UI.onLang(() => { fillStatic(); renderGrid(); renderList(); updateInfo(); });
    UI.bindLangButtons();
    UI.applyI18n();
  }

  init();
})();
