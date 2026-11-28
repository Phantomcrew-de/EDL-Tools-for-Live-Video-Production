/* EDL Editor – merges the former "Offset Editor" and "Color Replace" tools */
(function () {
  'use strict';
  const { $, h, clear, t, toast, confirm, swatchButton, colorPalette, download, Suite, readTextFile, isTyping, debounce } = UI;
  const E = EDL;

  UI.addStrings({
    de: {
      'ed.title': 'EDL-Editor', 'ed.sub': 'Timecodes verschieben, Framerate umrechnen, Markerfarben tauschen und Einträge bearbeiten.',
      'ed.undo': 'Rückgängig', 'ed.newEmpty': 'Leere EDL', 'ed.drop': 'EDL-Datei öffnen oder hierher ziehen',
      'ed.dropHint': '.edl (CMX3600 / DaVinci Resolve Marker) – die Datei verlässt dein Gerät nicht.',
      'ed.edlTitle': 'Titel', 'ed.fps': 'Framerate der EDL', 'ed.format': 'Format', 'ed.df': 'Drop-Frame (29,97/59,94)', 'ed.file': 'Datei',
      'ed.offset': 'Offset', 'ed.offsetHint': '± HH:MM:SS:FF oder Frames (z. B. -12). Gilt für die Auswahl – oder für alle, wenn nichts ausgewählt ist.',
      'ed.wrap': 'Bei 24 h umbrechen', 'ed.applyOffset': 'Offset anwenden',
      'ed.convert': 'Framerate umrechnen', 'ed.convertHint': 'Behält die Echtzeit-Position bei (z. B. 25 → 23,976 fps).', 'ed.applyConvert': 'Umrechnen',
      'ed.colors': 'Farben', 'ed.colorsHint': 'Farbe anklicken, um alle Marker dieser Farbe umzufärben.',
      'ed.entries': 'Einträge', 'ed.selColor': 'Farbe für Auswahl', 'ed.selDelete': 'Auswahl löschen', 'ed.sort': 'Nach TC sortieren', 'ed.addRow': '+ Eintrag',
      'ed.colColor': 'Farbe', 'ed.colTc': 'Timecode', 'ed.colText': 'Text', 'ed.close': 'Datei schließen', 'ed.save': 'EDL herunterladen',
      'ed.loaded': '{n} Einträge geladen', 'ed.empty': 'Keine Marker in dieser Datei gefunden.', 'ed.badOffset': 'Offset ungültig',
      'ed.offsetDone': 'Offset auf {n} Einträge angewendet', 'ed.convertDone': 'Auf {fps} fps umgerechnet', 'ed.recolored': '{n} Marker umgefärbt',
      'ed.selected': '{n} ausgewählt', 'ed.confirmClose': 'Ungespeicherte Änderungen verwerfen?', 'ed.confirmCloseWs': 'Datei in allen Tabs schließen? Vorher speichern, wenn du die Änderungen behalten willst.', 'ed.invalidTc': 'Ungültiger Timecode',
      'ed.confirmDelete': '{n} Einträge löschen?', 'ed.warnings': 'Hinweis: {w}', 'ed.dfOff': 'Drop-Frame ist nur bei 29,97/59,94 fps möglich.'
    },
    en: {
      'ed.title': 'EDL editor', 'ed.sub': 'Shift timecodes, convert frame rates, swap marker colours and edit entries.',
      'ed.undo': 'Undo', 'ed.newEmpty': 'Empty EDL', 'ed.drop': 'Open an EDL file or drop it here',
      'ed.dropHint': '.edl (CMX3600 / DaVinci Resolve markers) – the file never leaves your device.',
      'ed.edlTitle': 'Title', 'ed.fps': 'EDL frame rate', 'ed.format': 'Format', 'ed.df': 'Drop frame (29.97/59.94)', 'ed.file': 'File',
      'ed.offset': 'Offset', 'ed.offsetHint': '± HH:MM:SS:FF or frames (e.g. -12). Applies to the selection – or to all entries if nothing is selected.',
      'ed.wrap': 'Wrap at 24 h', 'ed.applyOffset': 'Apply offset',
      'ed.convert': 'Convert frame rate', 'ed.convertHint': 'Keeps the real-time position (e.g. 25 → 23.976 fps).', 'ed.applyConvert': 'Convert',
      'ed.colors': 'Colours', 'ed.colorsHint': 'Click a colour to recolour all markers of that colour.',
      'ed.entries': 'Entries', 'ed.selColor': 'Colour for selection', 'ed.selDelete': 'Delete selection', 'ed.sort': 'Sort by TC', 'ed.addRow': '+ Entry',
      'ed.colColor': 'Colour', 'ed.colTc': 'Timecode', 'ed.colText': 'Text', 'ed.close': 'Close file', 'ed.save': 'Download EDL',
      'ed.loaded': '{n} entries loaded', 'ed.empty': 'No markers found in this file.', 'ed.badOffset': 'Invalid offset',
      'ed.offsetDone': 'Offset applied to {n} entries', 'ed.convertDone': 'Converted to {fps} fps', 'ed.recolored': '{n} markers recoloured',
      'ed.selected': '{n} selected', 'ed.confirmClose': 'Discard unsaved changes?', 'ed.confirmCloseWs': 'Close the file in all tabs? Save it first if you want to keep the changes.', 'ed.invalidTc': 'Invalid timecode',
      'ed.confirmDelete': 'Delete {n} entries?', 'ed.warnings': 'Note: {w}', 'ed.dfOff': 'Drop frame is only possible at 29.97/59.94 fps.'
    }
  });

  const els = {
    drop: $('#drop'), file: $('#file'), openCard: $('#open-card'), ws: $('#workspace'),
    title: $('#title'), fps: $('#fps'), df: $('#df'), fileInfo: $('#file-info'),
    offset: $('#offset'), wrap: $('#wrap'), toFps: $('#to-fps'), chips: $('#color-chips'),
    rows: $('#rows'), count: $('#count'), selAll: $('#sel-all'), selInfo: $('#sel-info'),
    selColor: $('#sel-color'), selDelete: $('#sel-delete'), undo: $('#undo')
  };

  let doc = null;           // { title, fileName, markers: [...] }
  let dirty = false;
  const history = [];
  const selected = new Set();

  const fps = () => E.parseFps(els.fps.value, 25);
  const df = () => els.df.checked && E.canDropFrame(fps());

  /* ---------------- history ---------------- */
  function snapshot() {
    history.push(JSON.stringify({ doc, fps: els.fps.value, df: els.df.checked }));
    if (history.length > 40) history.shift();
    els.undo.disabled = false;
  }
  function undo() {
    const s = history.pop();
    if (!s) return;
    const st = JSON.parse(s);
    doc = st.doc; els.fps.value = st.fps; els.df.checked = st.df;
    selected.clear(); render();
    els.undo.disabled = !history.length;
    changed();
  }
  /** Every change updates the file bar of the suite; other tabs load it only via "Continue in". */
  const publish = debounce(() => {
    if (doc) Suite.publish({ name: doc.fileName, title: doc.title, fps: fps(), dropFrame: df(), markers: doc.markers, liveProject: doc.liveProject });
  }, 150);
  function changed() { dirty = true; publish(); }

  /* ---------------- open / close ---------------- */
  function openText(text, fileName) {
    const parsed = E.parseEDL(text);
    if (!parsed.markers.length) { toast(t('ed.empty'), 'error'); return; }
    doc = { title: parsed.title || fileName.replace(/\.edl$/i, ''), fileName: fileName || 'edit.edl', markers: parsed.markers.map((m) => ({ ...m, id: Suite.newId() })) };
    els.df.checked = parsed.dropFrame;
    guessFps(parsed.markers);
    history.length = 0; els.undo.disabled = true; selected.clear(); dirty = false;
    els.openCard.hidden = true; els.ws.hidden = false;
    render();
    toast(t('ed.loaded', { n: parsed.markers.length }), 'ok');
    if (parsed.warnings.length) toast(t('ed.warnings', { w: parsed.warnings.join(', ') }));
    publish();
  }
  /** Loads the file handed over via "Continue in". */
  function fromWorkspace(d) {
    if (!d) { doc = null; dirty = false; selected.clear(); history.length = 0; els.undo.disabled = true; els.ws.hidden = true; els.openCard.hidden = false; return; }
    const sameFile = doc && doc.fileName === d.name;
    doc = { title: d.title, fileName: d.name, liveProject: d.liveProject, markers: d.markers.map((m) => ({ ...m, notes: (m.notes || []).slice() })) };
    els.fps.value = String(d.fps); if (!els.fps.value) els.fps.value = '25';
    els.df.checked = d.dropFrame;
    const ids = new Set(doc.markers.map((m) => m.id));
    for (const id of [...selected]) if (!ids.has(id)) selected.delete(id);
    if (!sameFile) { history.length = 0; els.undo.disabled = true; selected.clear(); }
    els.openCard.hidden = true; els.ws.hidden = false;
    render();
  }
  /** Picks the smallest common rate that makes every frame field valid (keeps user choice if valid). */
  function guessFps(markers) {
    const maxFrame = markers.reduce((mx, m) => Math.max(mx, Number(String(m.tc).slice(-2)) || 0), 0);
    if (maxFrame < E.nominalFps(fps())) return;
    for (const f of [25, 30, 50, 60]) if (maxFrame < f) { els.fps.value = String(f); return; }
  }
  async function closeDoc() {
    if (dirty && !(await confirm(t('ed.confirmClose'), { danger: true }))) return;
    fromWorkspace(null);
  }

  /* ---------------- rendering ---------------- */
  function render() {
    if (!doc) return;
    els.title.value = doc.title;
    els.fileInfo.textContent = doc.fileName;
    els.count.textContent = String(doc.markers.length);
    renderChips();
    renderRows();
    renderSelection();
  }
  function renderChips() {
    clear(els.chips);
    const counts = new Map();
    for (const m of doc.markers) counts.set(m.color, (counts.get(m.color) || 0) + 1);
    for (const [color, n] of counts) {
      const chip = h('button.editor-chip', { type: 'button', title: E.colorLabel(color), style: { '--mc': E.colorHex(color) } },
        h('span.editor-chip-dot'), `${E.colorLabel(color)} · ${n}`);
      chip.addEventListener('click', () => colorPalette(chip, color, (to) => recolor((m) => m.color === color, to)));
      els.chips.appendChild(chip);
    }
  }
  function renderRows() {
    clear(els.rows);
    for (const m of doc.markers) {
      const check = h('input', { type: 'checkbox', checked: selected.has(m.id), 'aria-label': 'Select' });
      check.addEventListener('change', () => { check.checked ? selected.add(m.id) : selected.delete(m.id); tr.classList.toggle('is-selected', check.checked); renderSelection(); });
      const tc = h('input.input.input--mono', { type: 'text', value: m.tc, spellcheck: 'false', 'aria-label': 'Timecode' });
      tc.addEventListener('change', () => {
        const n = E.normalizeTC(tc.value, fps(), df());
        if (!n) { tc.setAttribute('aria-invalid', 'true'); toast(t('ed.invalidTc'), 'error'); return; }
        snapshot(); tc.removeAttribute('aria-invalid'); tc.value = n;
        const delta = E.tcToFrames(n, fps(), df()) - E.tcToFrames(m.tc, fps(), df());
        shiftMarker(m, delta, false); changed();
      });
      const text = h('input.input', { type: 'text', value: m.name, maxlength: 500, 'aria-label': 'Text' });
      text.addEventListener('change', () => { snapshot(); m.name = E.cleanMarkerText(text.value); text.value = m.name; changed(); });
      const del = h('button.btn.btn--sm.btn--icon.btn--ghost', { type: 'button', 'aria-label': t('common.delete'), title: t('common.delete') }, '✕');
      del.addEventListener('click', () => { snapshot(); doc.markers = doc.markers.filter((x) => x !== m); selected.delete(m.id); changed(); render(); });
      const tr = h('tr', { class: selected.has(m.id) ? 'is-selected' : '' },
        h('td.col-check', check),
        h('td.col-color', swatchButton(m.color, (c) => { snapshot(); m.color = c; changed(); renderChips(); })),
        h('td.col-tc', tc), h('td', text), h('td.col-act', del));
      els.rows.appendChild(tr);
    }
  }
  function renderSelection() {
    const n = selected.size;
    els.selInfo.textContent = n ? t('ed.selected', { n }) : '';
    els.selColor.disabled = !n; els.selDelete.disabled = !n;
    els.selAll.checked = n > 0 && n === doc.markers.length;
    els.selAll.indeterminate = n > 0 && n < doc.markers.length;
  }

  /* ---------------- operations ---------------- */
  const targets = () => (selected.size ? doc.markers.filter((m) => selected.has(m.id)) : doc.markers);
  function shiftMarker(m, delta, wrap) {
    const opt = { dropFrame: df(), wrap };
    for (const k of ['tc', 'recOut', 'srcIn', 'srcOut']) if (m[k]) m[k] = E.shiftTC(m[k], delta, fps(), opt);
  }
  function applyOffset() {
    const delta = E.parseOffset(els.offset.value, fps());
    if (!Number.isFinite(delta)) { els.offset.setAttribute('aria-invalid', 'true'); toast(t('ed.badOffset'), 'error'); return; }
    els.offset.removeAttribute('aria-invalid');
    if (!delta) return;
    snapshot();
    const list = targets();
    list.forEach((m) => shiftMarker(m, delta, els.wrap.checked));
    changed(); renderRows();
    toast(t('ed.offsetDone', { n: list.length }), 'ok');
  }
  function applyConvert() {
    const from = fps(); const to = E.parseFps(els.toFps.value, from);
    if (from === to) return;
    snapshot();
    for (const m of doc.markers) for (const k of ['tc', 'recOut', 'srcIn', 'srcOut']) if (m[k]) m[k] = E.convertTC(m[k], from, to);
    els.fps.value = String(to);
    if (!E.canDropFrame(to)) els.df.checked = false;
    changed(); render();
    toast(t('ed.convertDone', { fps: to }), 'ok');
  }
  function recolor(pred, to) {
    snapshot();
    let n = 0;
    for (const m of doc.markers) if (pred(m)) { m.color = to; n++; }
    changed(); render();
    toast(t('ed.recolored', { n }), 'ok');
  }
  function sortRows() { snapshot(); doc.markers = E.sortMarkers(doc.markers, fps(), df()); changed(); render(); }
  function addRow() {
    snapshot();
    const last = doc.markers[doc.markers.length - 1];
    const tc = last ? E.shiftTC(last.tc, E.nominalFps(fps()), fps(), { dropFrame: df() }) : '01:00:00:00';
    const id = Suite.newId();
    doc.markers.push({ id, tc, recOut: tc, srcIn: tc, srcOut: tc, name: 'Marker', color: E.DEFAULT_COLOR, duration: 1, notes: [] });
    changed(); render();
    const inputs = els.rows.querySelectorAll('tr:last-child input[type="text"]');
    if (inputs[1]) { inputs[1].focus(); inputs[1].select(); }
  }

  function buildEdl() {
    if (!doc) return null;
    const edl = E.buildEDL({ title: doc.title, markers: doc.markers, fps: fps(), dropFrame: df() });
    return { edl, name: E.safeFilename(doc.fileName.replace(/\.edl$/i, ''), 'edit') + '_edited.edl' };
  }

  /* ---------------- init ---------------- */
  function init() {
    UI.fillSelect(els.fps, UI.fpsOptions(), 25);
    UI.fillSelect(els.toFps, UI.fpsOptions(), 25);
    UI.fileTarget(els.drop, els.file, async (files) => {
      try { openText(await readTextFile(files[0]), files[0].name); } catch (_) { /* toast shown */ }
    });
    $('#new-empty').addEventListener('click', () => openText('TITLE: New\nFCM: NON-DROP FRAME\n\n001  001      V     C        01:00:00:00 01:00:00:00 01:00:00:00 01:00:00:00\n |C:ResolveColorBlue |M:Marker |D:1\n', 'new.edl'));
    els.title.addEventListener('change', () => { if (!doc) return; snapshot(); doc.title = E.cleanTitle(els.title.value); changed(); });
    els.fps.addEventListener('change', () => { if (!E.canDropFrame(fps()) && els.df.checked) els.df.checked = false; if (doc) { renderRows(); changed(); } });
    els.df.addEventListener('change', () => { if (els.df.checked && !E.canDropFrame(fps())) { els.df.checked = false; toast(t('ed.dfOff')); } changed(); });
    $('#apply-offset').addEventListener('click', applyOffset);
    els.offset.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyOffset(); });
    $('#apply-convert').addEventListener('click', applyConvert);
    $('#sort').addEventListener('click', sortRows);
    $('#add-row').addEventListener('click', addRow);
    els.selAll.addEventListener('change', () => {
      selected.clear();
      if (els.selAll.checked) doc.markers.forEach((m) => selected.add(m.id));
      renderRows(); renderSelection();
    });
    els.selColor.addEventListener('click', () => colorPalette(els.selColor, E.DEFAULT_COLOR, (c) => recolor((m) => selected.has(m.id), c)));
    els.selDelete.addEventListener('click', async () => {
      const n = selected.size;
      if (!n || !(await confirm(t('ed.confirmDelete', { n }), { danger: true, okLabel: t('common.delete') }))) return;
      snapshot(); doc.markers = doc.markers.filter((m) => !selected.has(m.id)); selected.clear(); changed(); render();
    });
    els.undo.addEventListener('click', undo);
    $('#close').addEventListener('click', closeDoc);
    $('#save').addEventListener('click', async () => { const r = buildEdl(); if (r && (await download(r.edl, r.name))) dirty = false; });

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isTyping(e)) { e.preventDefault(); undo(); }
    });
    // inside the suite the last edited file is kept in the file bar – only warn when used standalone
    window.addEventListener('beforeunload', (e) => { if (dirty && !Suite.embedded) { e.preventDefault(); e.returnValue = ''; } });

    Suite.onWorkspace((d) => fromWorkspace(d));
    UI.onLang(() => { if (doc) render(); });
    UI.bindLangButtons();
    UI.applyI18n();
  }
  init();
})();
