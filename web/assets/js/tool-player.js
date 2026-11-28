/* EDL Player – review local media or YouTube, place comments, export marker EDL */
(function () {
  'use strict';
  const { $, h, clear, t, store, toast, confirm, swatchButton, download, Suite, isTyping, readTextFile } = UI;
  const E = EDL;

  UI.addStrings({
    de: {
      'pl.title': 'Review-Player', 'pl.sub': 'Video abspielen, Kommentare an Timecodes setzen, als Marker-EDL exportieren.',
      'pl.yt': 'YouTube-Link', 'pl.add': 'Hinzufügen', 'pl.files': 'Lokale Medien', 'pl.filesBtn': 'Video/Audio öffnen …',
      'pl.source': 'Quelle', 'pl.noSource': '— keine Quelle —', 'pl.fps': 'Framerate', 'pl.startTc': 'Start-TC',
      'pl.startTcHint': 'Timecode des ersten Frames (z. B. 01:00:00:00 bei Resolve-Timelines oder die Aufnahmezeit bei ATEM-ISO-Dateien)',
      'pl.empty': 'Datei öffnen, YouTube-Link einfügen oder EDL hierher ziehen.',
      'pl.consentTitle': 'YouTube-Video laden?',
      'pl.consentText': 'Beim Laden werden Daten (u. a. deine IP-Adresse) an Google/YouTube übertragen. Es wird der datenschutzfreundlichere Modus youtube-nocookie.com verwendet.',
      'pl.consentOnce': 'Einmal laden', 'pl.consentAlways': 'Immer erlauben',
      'pl.autopause': 'Beim Tippen pausieren', 'pl.commentPh': 'Kommentar eingeben … (Enter)', 'pl.addMarker': 'Marker setzen',
      'pl.keys': 'Tasten: M = Kommentar, Leertaste = Play/Pause, ←/→ = 1 Frame (lokale Dateien).',
      'pl.fileWarn': 'YouTube funktioniert nicht, wenn die Seite als Datei (file://) geöffnet ist – bitte die Web-Version oder die App nutzen.',
      'pl.markers': 'Marker', 'pl.import': 'EDL importieren', 'pl.clear': 'Alle löschen', 'pl.export': 'EDL exportieren',
      'pl.noMarkers': 'Noch keine Marker für diese Quelle.', 'pl.needSource': 'Bitte zuerst eine Quelle öffnen.',
      'pl.badUrl': 'Kein gültiger YouTube-Link.', 'pl.plFail': 'Playlist konnte nicht geladen werden.',
      'pl.ytError': 'YouTube-Fehler {code}', 'pl.imported': '{n} Marker importiert', 'pl.pending': '{n} Marker werden der nächsten Quelle zugeordnet.',
      'pl.confirmClear': 'Alle {n} Marker löschen?', 'pl.goto': 'Hierhin springen', 'pl.invalidTc': 'Ungültiger Timecode',
      'pl.beforeStart': 'Marker liegen vor dem Start-TC – Start-TC prüfen.', 'pl.unbind': 'Datei lösen – zurück zu den Markern dieser Quelle'
    },
    en: {
      'pl.title': 'Review player', 'pl.sub': 'Play video, place comments at timecodes, export as marker EDL.',
      'pl.yt': 'YouTube link', 'pl.add': 'Add', 'pl.files': 'Local media', 'pl.filesBtn': 'Open video/audio …',
      'pl.source': 'Source', 'pl.noSource': '— no source —', 'pl.fps': 'Frame rate', 'pl.startTc': 'Start TC',
      'pl.startTcHint': 'Timecode of the first frame (e.g. 01:00:00:00 for Resolve timelines or the record time of ATEM ISO files)',
      'pl.empty': 'Open a file, paste a YouTube link or drop an EDL here.',
      'pl.consentTitle': 'Load YouTube video?',
      'pl.consentText': 'Loading transfers data (incl. your IP address) to Google/YouTube. The more privacy-friendly youtube-nocookie.com mode is used.',
      'pl.consentOnce': 'Load once', 'pl.consentAlways': 'Always allow',
      'pl.autopause': 'Pause while typing', 'pl.commentPh': 'Type a comment … (Enter)', 'pl.addMarker': 'Add marker',
      'pl.keys': 'Keys: M = comment, Space = play/pause, ←/→ = 1 frame (local files).',
      'pl.fileWarn': 'YouTube does not work when the page is opened as a file (file://) – please use the web version or the app.',
      'pl.markers': 'Markers', 'pl.import': 'Import EDL', 'pl.clear': 'Delete all', 'pl.export': 'Export EDL',
      'pl.noMarkers': 'No markers for this source yet.', 'pl.needSource': 'Please open a source first.',
      'pl.badUrl': 'Not a valid YouTube link.', 'pl.plFail': 'Could not load the playlist.',
      'pl.ytError': 'YouTube error {code}', 'pl.imported': '{n} markers imported', 'pl.pending': '{n} markers will be assigned to the next source.',
      'pl.confirmClear': 'Delete all {n} markers?', 'pl.goto': 'Jump here', 'pl.invalidTc': 'Invalid timecode',
      'pl.beforeStart': 'Markers lie before the start TC – check the start TC.', 'pl.unbind': 'Detach file – back to this source’s markers'
    }
  });

  const els = {
    url: $('#yt-url'), addUrl: $('#yt-add'), fileBtn: $('#file-btn'), fileInput: $('#file-input'), source: $('#source'),
    fps: $('#fps'), start: $('#start-tc'), stage: $('#stage'), ytHost: $('#yt-host'), video: $('#video'), empty: $('#empty'),
    consent: $('#consent'), tc: $('#tc'), autopause: $('#autopause'), form: $('#add-form'), comment: $('#comment'),
    list: $('#list'), count: $('#count'), fileWarn: $('#file-warning')
  };

  /* ---------------- state ---------------- */
  const sources = []; // { type:'yt'|'file', key, id, title, playlist, url, markers:[{t,name,color}] }
  let current = -1;
  let newColor = store.get('player.color', E.DEFAULT_COLOR);
  let pending = [];
  let yt = null; let ytReady = false; let ytApiLoading = null;
  let sessionConsent = false;

  const fps = () => E.parseFps(els.fps.value, 25);
  const startFrames = () => { const f = E.tcToFrames(els.start.value, fps()); return Number.isFinite(f) ? f : 0; };
  const toTC = (sec) => E.framesToTC(E.secondsToFrames(sec, fps()) + startFrames(), fps());
  const toSec = (tc) => { const f = E.tcToFrames(tc, fps()); return Number.isFinite(f) ? (f - startFrames()) / E.realFps(fps()) : NaN; };
  const src = () => sources[current] || null;

  /* ---------------- persistence ---------------- */
  const keyOf = (s) => 'player.m.' + s.key;
  function loadMarkers(s) {
    const saved = store.get(keyOf(s), null);
    if (Array.isArray(saved)) s.markers = saved.filter((m) => m && Number.isFinite(m.t));
    // legacy (v2.0) storage: times as 30 fps timecode strings
    const legacyKey = s.type === 'yt' ? 'edl-comments-video-' + s.id : 'edl-comments-file-' + s.title;
    try {
      const raw = localStorage.getItem(legacyKey);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && !s.markers.length) {
          s.markers = arr.map((c) => ({ t: E.tcToSeconds(c.time, 30), name: E.cleanMarkerText(c.comment), color: E.isColor(c.color) ? c.color : E.DEFAULT_COLOR })).filter((m) => Number.isFinite(m.t));
          saveMarkers(s);
        }
        localStorage.removeItem(legacyKey);
      }
    } catch (_) { /* ignore */ }
  }
  function saveMarkers(s = src()) { if (s) store.set(keyOf(s), s.markers); }

  /* ---------------- playback abstraction ---------------- */
  const media = {
    time() {
      const s = src(); if (!s) return 0;
      if (s.type === 'file') return els.video.currentTime || 0;
      try { return yt && ytReady ? yt.getCurrentTime() || 0 : 0; } catch (_) { return 0; }
    },
    seek(sec) {
      const s = src(); if (!s) return;
      const v = Math.max(0, sec);
      if (s.type === 'file') els.video.currentTime = v;
      else if (yt && ytReady) yt.seekTo(v, true);
    },
    pause() {
      const s = src(); if (!s) return;
      if (s.type === 'file') els.video.pause();
      else if (yt && ytReady) try { yt.pauseVideo(); } catch (_) { /* ignore */ }
    },
    play() {
      const s = src(); if (!s) return;
      if (s.type === 'file') els.video.play().catch(() => {});
      else if (yt && ytReady) try { yt.playVideo(); } catch (_) { /* ignore */ }
    },
    playing() {
      const s = src(); if (!s) return false;
      if (s.type === 'file') return !els.video.paused;
      try { return yt && ytReady && yt.getPlayerState() === 1; } catch (_) { return false; }
    }
  };

  /* ---------------- YouTube (consent-gated) ---------------- */
  function parseYouTube(input) {
    let u;
    try { u = new URL(String(input).trim()); } catch (_) { return null; }
    if (!/^https?:$/.test(u.protocol)) return null;
    const host = u.hostname.replace(/^(www|m|music)\./, '');
    if (!['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) return null;
    const clean = (v) => String(v || '').replace(/[^A-Za-z0-9_-]/g, '');
    const list = clean(u.searchParams.get('list'));
    let v = clean(u.searchParams.get('v'));
    if (host === 'youtu.be') v = clean(u.pathname.slice(1));
    const parts = u.pathname.split('/').filter(Boolean);
    if (!v && ['live', 'shorts', 'embed', 'v'].includes(parts[0])) v = clean(parts[1]);
    if (v && !/^[A-Za-z0-9_-]{11}$/.test(v)) v = '';
    if (!v && !list) return null;
    const tParam = u.searchParams.get('t') || u.searchParams.get('start');
    return { v: v || null, list: list || null, t: tParam ? parseYtTime(tParam) : 0 };
  }
  function parseYtTime(s) {
    const m = String(s).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
    return m ? (Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0)) : 0;
  }
  const hasConsent = () => sessionConsent || store.get('consent.youtube') === 'granted';

  function requireConsent() {
    if (hasConsent()) return Promise.resolve(true);
    els.empty.hidden = true; els.consent.hidden = false;
    return new Promise((resolve) => {
      const done = (always) => {
        sessionConsent = true;
        if (always) store.set('consent.youtube', 'granted');
        els.consent.hidden = true;
        resolve(true);
      };
      $('#consent-once').onclick = () => done(false);
      $('#consent-always').onclick = () => done(true);
    });
  }
  function loadYouTubeApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (ytApiLoading) return ytApiLoading;
    ytApiLoading = new Promise((resolve, reject) => {
      window.onYouTubeIframeAPIReady = () => resolve();
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.referrerPolicy = 'strict-origin-when-cross-origin';
      s.onerror = () => { ytApiLoading = null; reject(new Error('YouTube API')); };
      document.head.appendChild(s);
    });
    return ytApiLoading;
  }
  async function ensurePlayer() {
    if (yt) return;
    await loadYouTubeApi();
    await new Promise((resolve) => {
      const vars = { rel: 0, modestbranding: 1, iv_load_policy: 3, playsinline: 1, enablejsapi: 1 };
      if (/^https?:$/.test(location.protocol)) vars.origin = location.origin;
      const host = h('div'); clear(els.ytHost).appendChild(host);
      yt = new YT.Player(host, {
        host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', playerVars: vars,
        events: {
          onReady: () => { ytReady = true; resolve(); },
          onStateChange: (e) => {
            const s = src();
            if (s && s.type === 'yt' && (e.data === 5 || e.data === 1)) {
              try { const d = yt.getVideoData(); if (d && d.title && s.title !== d.title) { s.title = d.title; renderSources(); } } catch (_) { /* ignore */ }
            }
          },
          onError: (e) => toast(t('pl.ytError', { code: e && e.data }), 'error')
        }
      });
    });
  }

  async function addYouTube(input, { silent = false } = {}) {
    const info = typeof input === 'string' ? parseYouTube(input) : input;
    if (!info) { if (!silent) toast(t('pl.badUrl'), 'error'); return; }
    if (location.protocol === 'file:') els.fileWarn.hidden = false;
    if (!(await requireConsent())) return;
    try { await ensurePlayer(); } catch (_) { toast(t('pl.ytError', { code: 'API' }), 'error'); return; }
    if (info.list) {
      try {
        yt.cuePlaylist({ listType: 'playlist', list: info.list, index: 0 });
        let ids = [];
        for (let i = 0; i < 30 && !ids.length; i++) { await new Promise((r) => setTimeout(r, 150)); ids = (yt.getPlaylist && yt.getPlaylist()) || []; }
        if (!ids.length) { if (info.v) addSource({ type: 'yt', id: info.v, playlist: null }); else toast(t('pl.plFail'), 'error'); return; }
        const first = sources.length;
        ids.forEach((id) => addSource({ type: 'yt', id, playlist: info.list }, false));
        const pick = info.v ? sources.findIndex((s, i) => i >= first && s.id === info.v) : first;
        select(pick >= 0 ? pick : first, info.t);
      } catch (_) { toast(t('pl.plFail'), 'error'); }
    } else addSource({ type: 'yt', id: info.v, playlist: null }, true, info.t);
  }

  /* ---------------- sources ---------------- */
  function addSource(def, activate = true, at = 0) {
    const key = def.type === 'yt' ? 'yt:' + def.id : 'file:' + def.title + ':' + def.size;
    let idx = sources.findIndex((s) => s.key === key);
    if (idx < 0) {
      const s = { ...def, key, title: def.title || 'YouTube ' + def.id, markers: [] };
      loadMarkers(s);
      if (pending.length && !s.markers.length) { s.markers = pending; pending = []; saveMarkers(s); }
      sources.push(s);
      idx = sources.length - 1;
    } else if (def.url) { // re-opened same file: refresh blob URL
      if (sources[idx].url) URL.revokeObjectURL(sources[idx].url);
      sources[idx].url = def.url;
    }
    renderSources();
    if (activate) select(idx, at);
    return idx;
  }
  function renderSources() {
    clear(els.source);
    if (!sources.length) els.source.appendChild(h('option', { value: '-1' }, t('pl.noSource')));
    sources.forEach((s, i) => els.source.appendChild(h('option', { value: String(i) }, (s.type === 'yt' ? '▶ ' : '📁 ') + s.title)));
    els.source.value = String(current);
  }
  function select(idx, at = 0) {
    if (!sources[idx]) return;
    current = idx;
    const s = src();
    els.empty.hidden = true;
    if (s.type === 'file') {
      els.ytHost.hidden = true;
      if (yt && ytReady) try { yt.pauseVideo(); } catch (_) { /* ignore */ }
      els.video.hidden = false;
      if (els.video.src !== s.url) els.video.src = s.url;
      if (at) els.video.currentTime = at;
    } else {
      els.video.pause(); els.video.hidden = true;
      els.ytHost.hidden = false;
      if (yt && ytReady) yt.cueVideoById({ videoId: s.id, startSeconds: at || 0 });
    }
    renderSources(); renderList(); updateUrl();
  }

  function updateUrl() {
    const p = new URLSearchParams(location.search);
    ['v', 'list', 't'].forEach((k) => p.delete(k));
    const s = src();
    if (s && s.type === 'yt') { p.set('v', s.id); if (s.playlist) p.set('list', s.playlist); }
    p.set('fps', String(fps()));
    if (startFrames()) p.set('start', els.start.value); else p.delete('start');
    try { history.replaceState(null, '', `${location.pathname}?${p}`); } catch (_) { /* file:// */ }
    if (Suite.embedded) parent.postMessage({ type: 'edl:params', tool: 'player', params: p.toString() }, Suite.targetOrigin());
  }

  /* ---------------- markers ----------------
   * Normally the list belongs to the current media source (stored per source).
   * After "Continue in Player" the list is the handed-over file: timecodes are canonical, media
   * time is derived via frame rate + start TC, and every change is published to all tabs. */
  let activeRow = -1;
  let wsDoc = null;
  let wsList = null;
  const bound = () => Array.isArray(wsList);
  const items = () => (bound() ? wsList : (src() ? src().markers : null));
  const tcOf = (m) => m.tc || toTC(m.t);

  function deriveFromWs() {
    wsList = wsDoc ? wsDoc.markers.map((m) => ({ id: m.id, tc: m.tc, t: toSec(m.tc), name: m.name, color: m.color, base: m })) : null;
  }
  function publishWs() {
    if (!Suite.embedded) return;
    const list = items();
    if (!list) return;
    const s = src();
    const name = wsDoc ? wsDoc.name : `${(s && s.title) || 'Review'}.edl`;
    const markers = list.slice().sort((a, b) => a.t - b.t).map((m) => {
      const tc = tcOf(m);
      const base = m.base && m.base.tc === tc ? m.base : { duration: 1 };
      return { ...base, id: m.id || Suite.newId(), tc, name: m.name, color: m.color };
    });
    const ok = Suite.publish({
      name, title: wsDoc ? wsDoc.title : name.replace(/\.[^.]+$/, ''), fps: fps(),
      dropFrame: wsDoc ? wsDoc.dropFrame : false, markers, liveProject: wsDoc ? wsDoc.liveProject : undefined
    });
    if (ok && bound()) { wsDoc = Suite.doc; deriveFromWs(); } // a loaded file stays loaded; per-source lists stay per source
  }
  /** Saves after every change: per media source and – inside the suite – into the workspace. */
  function persist() {
    const s = src();
    if (Suite.embedded) publishWs();
    if (s && bound()) s.markers = wsList.filter((m) => m.t >= 0).map((m) => ({ id: m.id, t: m.t, name: m.name, color: m.color }));
    if (s) saveMarkers(s);
    renderWsBadge();
  }
  function renderWsBadge() {
    const b = $('#ws-name');
    if (!b) return;
    b.hidden = !bound();
    if (wsDoc) { clear(b).append('📄 ' + wsDoc.name + ' ', h('span', { 'aria-hidden': 'true' }, '✕')); b.title = t('pl.unbind'); }
  }
  /** Back to the per-source marker list of the current media. */
  function unbind() { wsDoc = null; wsList = null; renderList(); }

  function renderList() {
    clear(els.list);
    const s = src();
    const arr = items() || [];
    els.count.textContent = String(arr.length);
    renderWsBadge();
    if (!arr.length) { els.list.appendChild(h('li.empty', s || bound() ? t('pl.noMarkers') : t('pl.empty'))); return; }
    arr.sort((a, b) => a.t - b.t);
    arr.forEach((m, i) => {
      const tcIn = h('input.input.input--mono.mrow-tc', { type: 'text', value: tcOf(m), spellcheck: 'false', 'aria-label': 'Timecode' });
      tcIn.addEventListener('change', () => {
        const norm = E.normalizeTC(tcIn.value, fps());
        const sec = norm ? toSec(norm) : NaN;
        if (!Number.isFinite(sec) || (!bound() && sec < 0)) { tcIn.setAttribute('aria-invalid', 'true'); toast(t('pl.invalidTc'), 'error'); return; }
        m.t = sec; m.tc = norm; persist(); renderList();
      });
      const text = h('input.input.mrow-text', { type: 'text', value: m.name, maxlength: 500, 'aria-label': 'Marker' });
      text.addEventListener('input', () => { if (els.autopause.checked) media.pause(); });
      text.addEventListener('change', () => { m.name = E.cleanMarkerText(text.value); persist(); });
      const go = h('button.btn.btn--sm.btn--icon', { type: 'button', title: t('pl.goto'), 'aria-label': t('pl.goto'), disabled: m.t < 0 || !s, onclick: () => { media.seek(m.t); if (els.autopause.checked) media.pause(); } }, '⏵');
      const del = h('button.btn.btn--sm.btn--icon.btn--ghost', { type: 'button', title: t('common.delete'), 'aria-label': t('common.delete'), onclick: () => { arr.splice(arr.indexOf(m), 1); persist(); renderList(); } }, '✕');
      const row = h('li.mrow', { dataset: { i: String(i) }, class: m.t < 0 ? 'is-outside' : '' }, swatchButton(m.color, (c) => { m.color = c; persist(); }), tcIn, text, h('div.mrow-actions', go, del));
      els.list.appendChild(row);
    });
    activeRow = -1;
  }
  function addMarker() {
    const s = src();
    if (!s) { toast(t('pl.needSource'), 'error'); return; }
    const text = E.cleanMarkerText(els.comment.value);
    if (!text) return;
    items().push({ id: Suite.newId(), t: media.time(), name: text, color: newColor });
    persist(); renderList();
    els.comment.value = '';
    if (els.autopause.checked) media.play();
  }

  /* ---------------- EDL in/out ---------------- */
  function importEdl(text) {
    const parsed = E.parseEDL(text);
    const list = parsed.markers.map((m) => ({ id: Suite.newId(), tc: E.normalizeTC(m.tc, fps()), t: toSec(m.tc), name: m.name || 'Marker', color: m.color })).filter((m) => m.tc && Number.isFinite(m.t));
    if (list.some((m) => m.t < 0)) toast(t('pl.beforeStart'), 'error');
    const s = src();
    if (!s && !Suite.embedded) { pending = pending.concat(list.filter((m) => m.t >= 0)); toast(t('pl.pending', { n: pending.length })); return; }
    if (!bound() && !s) wsList = [];
    items().push(...(bound() ? list : list.filter((m) => m.t >= 0)));
    persist(); renderList();
    toast(t('pl.imported', { n: list.length }), 'ok');
  }
  function buildEdl() {
    const arr = items();
    if (!arr || !arr.length) { toast(t('pl.noMarkers'), 'error'); return null; }
    const title = wsDoc ? wsDoc.title : src().title;
    const markers = arr.slice().sort((a, b) => a.t - b.t).map((m) => ({ tc: tcOf(m), name: m.name, color: m.color }));
    return { edl: E.buildEDL({ title, markers, fps: fps() }), name: `${E.safeFilename(title, 'review')}.edl` };
  }

  /* ---------------- render loop ---------------- */
  function loop() {
    const s = src();
    if (s) {
      const now = media.time();
      els.tc.textContent = toTC(now);
      // highlight the marker that was passed last
      const arr = items() || [];
      let idx = -1;
      for (let i = 0; i < arr.length; i++) if (arr[i].t <= now + 1e-3) idx = i;
      if (idx !== activeRow) {
        const rows = els.list.children;
        if (rows[activeRow]) rows[activeRow].classList.remove('is-active');
        if (rows[idx]) rows[idx].classList.add('is-active');
        activeRow = idx;
      }
    }
    requestAnimationFrame(loop);
  }

  /* ---------------- init ---------------- */
  function init() {
    UI.fillSelect(els.fps, UI.fpsOptions(), 25);
    const p = new URLSearchParams(location.search);
    const savedFps = store.get('player.fps', 25);
    els.fps.value = String(E.parseFps(p.get('fps') || savedFps, 25));
    if (!els.fps.value) els.fps.value = '25';
    const st = p.get('start');
    if (st && E.isValidTC(st, fps())) els.start.value = E.normalizeTC(st, fps());
    renderSources(); renderList();
    $('#new-color-slot').appendChild(swatchButton(newColor, (c) => { newColor = c; store.set('player.color', c); }, 'Colour for new markers'));

    els.addUrl.addEventListener('click', () => { const v = els.url.value; els.url.value = ''; addYouTube(v); });
    els.url.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); els.addUrl.click(); } });
    UI.fileTarget(els.fileBtn, els.fileInput, (files) => openFiles(files));
    // drag & drop media or EDL anywhere on the stage
    els.stage.addEventListener('dragover', (e) => e.preventDefault());
    els.stage.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files.length) openFiles(Array.from(e.dataTransfer.files)); });
    els.source.addEventListener('change', () => select(Number(els.source.value)));
    els.fps.addEventListener('change', () => {
      store.set('player.fps', fps());
      if (bound()) { deriveFromWs(); publishWs(); } // the file's frame rate is relabelled, like in the editor
      renderList(); updateUrl();
    });
    els.start.addEventListener('change', () => {
      const n = E.normalizeTC(els.start.value, fps());
      if (!n) { els.start.setAttribute('aria-invalid', 'true'); toast(t('pl.invalidTc'), 'error'); return; }
      els.start.removeAttribute('aria-invalid'); els.start.value = n;
      if (bound()) deriveFromWs(); // timecodes stay, only the mapping to media time changes
      renderList(); updateUrl();
    });
    els.form.addEventListener('submit', (e) => { e.preventDefault(); addMarker(); });
    els.comment.addEventListener('input', () => { if (els.autopause.checked && els.comment.value) media.pause(); });
    UI.fileTarget($('#edl-import'), $('#edl-input'), async (files) => { try { importEdl(await readTextFile(files[0])); } catch (_) { /* toast shown */ } });
    $('#export').addEventListener('click', () => { const r = buildEdl(); if (r) download(r.edl, r.name); });
    $('#clear').addEventListener('click', async () => {
      const arr = items(); if (!arr || !arr.length) return;
      if (!(await confirm(t('pl.confirmClear', { n: arr.length }), { danger: true, okLabel: t('common.delete') }))) return;
      arr.length = 0; persist(); renderList();
    });

    document.addEventListener('keydown', (e) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
      const s = src(); if (!s) return;
      if (e.key === 'm' || e.key === 'M') { e.preventDefault(); if (els.autopause.checked) media.pause(); els.comment.focus(); }
      else if (e.key === ' ') { e.preventDefault(); media.playing() ? media.pause() : media.play(); }
      else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && s.type === 'file') {
        e.preventDefault(); media.pause();
        els.video.currentTime = Math.max(0, els.video.currentTime + (e.key === 'ArrowLeft' ? -1 : 1) / E.realFps(fps()));
      }
    });

    const wsBadge = $('#ws-name');
    wsBadge.addEventListener('click', unbind);
    Suite.onWorkspace((d) => {
      wsDoc = d;
      if (d && E.FPS_OPTIONS.includes(d.fps) && fps() !== d.fps) { els.fps.value = String(d.fps); store.set('player.fps', d.fps); }
      deriveFromWs();
      renderList();
    });
    UI.onLang(() => { renderSources(); renderList(); });
    UI.bindLangButtons();
    UI.applyI18n();
    requestAnimationFrame(loop);

    // deep link ?v=…&list=… (only loads after consent)
    const v = p.get('v'); const list = p.get('list');
    if ((v && /^[A-Za-z0-9_-]{11}$/.test(v)) || (list && /^[A-Za-z0-9_-]{10,64}$/.test(list))) {
      addYouTube({ v: v || null, list: list || null, t: parseYtTime(p.get('t') || '') }, { silent: true });
    }
  }

  async function openFiles(files) {
    for (const f of files) {
      if (/\.edl$/i.test(f.name) || f.type === 'text/plain') {
        try { importEdl(await readTextFile(f)); } catch (_) { /* toast shown */ }
        continue;
      }
      if (!/^(video|audio)\//.test(f.type) && !/\.(mp4|mov|m4v|webm|mkv|mp3|wav|m4a|aac|ogg|flac)$/i.test(f.name)) continue;
      addSource({ type: 'file', title: f.name, size: f.size, url: URL.createObjectURL(f) });
    }
  }

  window.addEventListener('beforeunload', () => { for (const s of sources) if (s.url) URL.revokeObjectURL(s.url); });
  init();
})();
