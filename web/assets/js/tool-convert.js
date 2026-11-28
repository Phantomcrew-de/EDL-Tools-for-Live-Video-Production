/* Converter – EDL ⇄ Audition / Audacity / CSV / FCPXML / Ardour (replaces 4 older single-purpose pages) */
(function () {
  'use strict';
  const { $, h, clear, t, toast, download, Suite, readTextFile } = UI;
  const E = EDL;

  UI.addStrings({
    de: {
      'cv.title': 'Konverter', 'cv.sub': 'Marker zwischen DaVinci Resolve, Adobe Audition, Audacity, Final Cut Pro und Ardour austauschen.',
      'cv.drop': 'Dateien öffnen oder hierher ziehen', 'cv.dropHint': '.edl · Audition-CSV · Audacity-TXT · CSV · Ardour-Session (.ardour) – mehrere Dateien möglich',
      'cv.target': 'Zielformat', 'cv.tEdl': 'DaVinci Resolve Marker-EDL (.edl)', 'cv.tAudition': 'Adobe Audition Marker (.csv)', 'cv.tAudacity': 'Audacity Labels (.txt)',
      'cv.tCsv': 'Tabelle / Excel (.csv)', 'cv.tFcp': 'Final Cut Pro (.fcpxml)', 'cv.tArdour': 'In Ardour-Session einfügen (.ardour)',
      'cv.fps': 'Framerate', 'cv.start': 'Start-TC (= 0 s)',
      'cv.startHint': 'Bei Resolve-Timelines meist 01:00:00:00. Zeitangaben in Audio-Programmen werden relativ zu diesem Timecode berechnet.',
      'cv.session': 'Ardour-Session', 'cv.sessionBtn': 'Session-Datei wählen …', 'cv.locked': 'Marker sperren', 'cv.cue': 'Als Cue-Marker',
      'cv.ranges': 'Ardour-Bereiche (Ranges) übernehmen', 'cv.run': 'Konvertieren & herunterladen', 'cv.preview': 'Vorschau (erste Datei)',
      'cv.noFiles': 'Bitte zuerst Dateien wählen.', 'cv.noSession': 'Bitte die Ardour-Session wählen, in die die Marker eingefügt werden sollen.',
      'cv.markers': '{n} Marker', 'cv.unknown': 'unbekanntes Format', 'cv.done': '{n} Datei(en) konvertiert', 'cv.added': '{n} neue Marker in die Session eingefügt',
      'cv.remove': 'Entfernen', 'cv.makeWs': 'Bearbeiten', 'cv.makeWsHint': 'Als Arbeitsdatei öffnen und im Editor bearbeiten', 'cv.wsKind': 'Arbeitsdatei', 'cv.badStart': 'Start-TC ungültig', 'cv.allExist': 'Alle Marker existieren bereits in der Session.'
    },
    en: {
      'cv.title': 'Converter', 'cv.sub': 'Exchange markers between DaVinci Resolve, Adobe Audition, Audacity, Final Cut Pro and Ardour.',
      'cv.drop': 'Open files or drop them here', 'cv.dropHint': '.edl · Audition CSV · Audacity TXT · CSV · Ardour session (.ardour) – multiple files allowed',
      'cv.target': 'Target format', 'cv.tEdl': 'DaVinci Resolve marker EDL (.edl)', 'cv.tAudition': 'Adobe Audition markers (.csv)', 'cv.tAudacity': 'Audacity labels (.txt)',
      'cv.tCsv': 'Spreadsheet / Excel (.csv)', 'cv.tFcp': 'Final Cut Pro (.fcpxml)', 'cv.tArdour': 'Insert into Ardour session (.ardour)',
      'cv.fps': 'Frame rate', 'cv.start': 'Start TC (= 0 s)',
      'cv.startHint': 'Usually 01:00:00:00 for Resolve timelines. Times in audio programs are calculated relative to this timecode.',
      'cv.session': 'Ardour session', 'cv.sessionBtn': 'Choose session file …', 'cv.locked': 'Lock markers', 'cv.cue': 'As cue markers',
      'cv.ranges': 'Include Ardour ranges', 'cv.run': 'Convert & download', 'cv.preview': 'Preview (first file)',
      'cv.noFiles': 'Please choose files first.', 'cv.noSession': 'Please choose the Ardour session the markers should be inserted into.',
      'cv.markers': '{n} markers', 'cv.unknown': 'unknown format', 'cv.done': '{n} file(s) converted', 'cv.added': '{n} new markers inserted into the session',
      'cv.remove': 'Remove', 'cv.makeWs': 'Edit', 'cv.makeWsHint': 'Open as working file and edit it in the editor', 'cv.wsKind': 'Working file', 'cv.badStart': 'Invalid start TC', 'cv.allExist': 'All markers already exist in the session.'
    }
  });

  const els = {
    drop: $('#drop'), files: $('#files'), list: $('#file-list'), target: $('#target'), fps: $('#fps'), start: $('#start'),
    ardourOpts: $('#ardour-opts'), session: $('#session'), sessionName: $('#session-name'), locked: $('#locked'), cue: $('#cue'),
    ranges: $('#ranges'), rangesOpt: $('#ranges-opt'), preview: $('#preview')
  };
  const inputs = []; // { name, text, kind } – plus the shared workspace file (kind 'ws') when inside the suite
  let wsInput = null;
  const allInputs = () => (wsInput ? [wsInput, ...inputs] : inputs);
  let session = null;  // { name, text }

  const fps = () => E.parseFps(els.fps.value, 25);
  const startFrames = () => { const f = E.tcToFrames(els.start.value, fps()); return Number.isFinite(f) ? f : NaN; };

  function detect(name, text) {
    if (/<Session\b/.test(text.slice(0, 4000))) return 'ardour';
    if (/\.edl$/i.test(name) || /^\s*(TITLE:|FCM:|\d{3,6}\s+\S+\s+\S+\s+\S+\s+\d\d:)/m.test(text.slice(0, 4000))) return 'edl';
    if (/\.(csv|txt)$/i.test(name)) return 'labels';
    return 'unknown';
  }

  /** Reads any supported input to markers with absolute timecodes. */
  function toMarkers(inp) {
    const f = fps(); const base = startFrames();
    const rel = (m) => ({ ...m, tc: E.framesToTC(E.tcToFrames(m.tc, f) + base, f) });
    if (inp.kind === 'ws') return { title: inp.doc.title, markers: inp.doc.markers };
    if (inp.kind === 'edl') return { title: E.parseEDL(inp.text).title || inp.name, markers: E.parseEDL(inp.text).markers };
    if (inp.kind === 'labels') return { title: inp.name.replace(/\.[^.]+$/, ''), markers: E.parseLabels(inp.text, f).map(rel) };
    if (inp.kind === 'ardour') {
      const r = E.parseArdourMarkers(inp.text, f, { includeRanges: els.ranges.checked });
      return { title: r.session, markers: r.markers.map(rel) };
    }
    return { title: inp.name, markers: [] };
  }
  /** Shifts absolute TCs so that the start TC becomes 0 s (for audio programs). */
  function relative(markers) {
    const f = fps(); const base = startFrames();
    return markers.map((m) => ({ ...m, tc: E.framesToTC(E.tcToFrames(m.tc, f) - base, f, { wrap: false }) }))
      .filter((m) => E.tcToFrames(m.tc, f) >= 0);
  }

  function convertOne(inp) {
    const { title, markers } = toMarkers(inp);
    const base = E.safeFilename(inp.name.replace(/\.[^.]+$/, ''), 'markers');
    const f = fps();
    switch (els.target.value) {
      case 'audition': return { name: `${base}_Audition.csv`, data: E.markersToAudition(relative(markers), f), mime: 'text/csv' };
      case 'audacity': return { name: `${base}_Audacity.txt`, data: E.markersToAudacity(relative(markers), f), mime: 'text/plain' };
      case 'csv': return { name: `${base}.csv`, data: E.markersToCsv(relative(markers), f), mime: 'text/csv' };
      case 'fcpxml': return { name: `${base}.fcpxml`, data: E.markersToFcpxml(markers, f, { title, relative: false }), mime: 'application/xml' };
      default: return { name: `${base}.edl`, data: E.buildEDL({ title, markers, fps: f }), mime: 'text/plain' };
    }
  }

  async function run() {
    const inputs = allInputs();
    if (!inputs.length) { toast(t('cv.noFiles'), 'error'); return; }
    if (!Number.isFinite(startFrames())) { toast(t('cv.badStart'), 'error'); return; }
    if (els.target.value === 'ardour') {
      if (!session) { toast(t('cv.noSession'), 'error'); return; }
      const all = inputs.flatMap((i) => relative(toMarkers(i).markers));
      try {
        const { xml, added } = E.addMarkersToArdour(session.text, all, fps(), { locked: els.locked.checked, cue: els.cue.checked });
        if (!added) { toast(t('cv.allExist')); return; }
        els.preview.value = xml.slice(0, 20000);
        await download(xml, session.name.replace(/\.(ardour|xml)$/i, '') + '_markers.ardour', 'application/xml');
        toast(t('cv.added', { n: added }), 'ok');
      } catch (e) { toast(String(e.message || e), 'error'); }
      return;
    }
    const outs = inputs.map(convertOne);
    els.preview.value = outs[0].data.slice(0, 20000);
    if (outs.length === 1) await download(outs[0].data, outs[0].name, outs[0].mime + ';charset=utf-8');
    else await download(new Blob([E.makeZip(outs)], { type: 'application/zip' }), `${E.timestamp()}_converted.zip`, 'application/zip');
    toast(t('cv.done', { n: outs.length }), 'ok');
  }

  function renderFiles() {
    clear(els.list);
    for (const inp of allInputs()) {
      const isWs = inp.kind === 'ws';
      const count = inp.kind === 'unknown' ? 0 : toMarkers(inp).markers.length;
      const n = inp.kind === 'unknown' ? t('cv.unknown') : t('cv.markers', { n: count });
      const actions = h('div.mrow-actions');
      if (!isWs && Suite.embedded && count) {
        actions.appendChild(h('button.btn.btn--sm', {
          type: 'button', title: t('cv.makeWsHint'),
          onclick: () => {
            const { title, markers } = toMarkers(inp);
            if (Suite.publish({ name: inp.name.replace(/\.[^.]+$/, '') + '.edl', title, fps: fps(), markers })) {
              inputs.splice(inputs.indexOf(inp), 1);
              wsInput = { name: Suite.doc.name, kind: 'ws', doc: Suite.doc };
              renderFiles();
              Suite.continueIn('editor');
            }
          }
        }, t('cv.makeWs')));
      }
      if (!isWs) actions.appendChild(h('button.btn.btn--sm.btn--icon.btn--ghost', { type: 'button', 'aria-label': t('cv.remove'), title: t('cv.remove'), onclick: () => { inputs.splice(inputs.indexOf(inp), 1); renderFiles(); } }, '✕'));
      els.list.appendChild(h('li.mrow.convert-row' + (isWs ? '.is-ws' : ''),
        h('span.convert-kind', isWs ? '📄 ' + t('cv.wsKind') : inp.kind.toUpperCase()),
        h('span.convert-name', inp.name),
        h('span.badge', n),
        actions));
    }
    if (!allInputs().length) els.list.appendChild(h('li.empty', t('cv.noFiles')));
  }
  async function addFiles(files) {
    for (const f of files) {
      try {
        const text = await readTextFile(f);
        inputs.push({ name: f.name, text, kind: detect(f.name, text) });
      } catch (_) { /* toast shown */ }
    }
    renderFiles(); syncOptions();
  }
  function syncOptions() {
    const tgt = els.target.value;
    els.ardourOpts.hidden = tgt !== 'ardour';
    els.rangesOpt.hidden = !inputs.some((i) => i.kind === 'ardour');
    $('#run').disabled = !allInputs().length;
  }

  function init() {
    UI.fillSelect(els.fps, UI.fpsOptions(), 25);
    UI.fileTarget(els.drop, els.files, async (files) => { await addFiles(files); syncOptions(); });
    UI.fileTarget($('#session-btn'), els.session, async (files) => {
      try { session = { name: files[0].name, text: await readTextFile(files[0], 50 * 1024 * 1024) }; els.sessionName.textContent = session.name; } catch (_) { /* toast */ }
    });
    els.target.addEventListener('change', syncOptions);
    els.fps.addEventListener('change', renderFiles);
    els.ranges.addEventListener('change', renderFiles);
    $('#run').addEventListener('click', run);
    Suite.onWorkspace((d) => {
      wsInput = d ? { name: d.name, kind: 'ws', doc: d } : null;
      if (d && E.FPS_OPTIONS.includes(d.fps)) els.fps.value = String(d.fps);
      renderFiles(); syncOptions();
    });
    renderFiles(); syncOptions();
    UI.onLang(renderFiles);
    UI.bindLangButtons();
    UI.applyI18n();
  }
  init();
})();
