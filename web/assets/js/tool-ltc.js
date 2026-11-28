/* LTC tool – generator, reader and A/B compare (AudioWorklet with ScriptProcessor fallback) */
(function () {
  'use strict';
  const { $, $$, h, clear, t, store, toast } = UI;
  const E = EDL;
  const L = LTC;

  UI.addStrings({
    de: {
      'ltc.title': 'SMPTE-LTC', 'ltc.sub': 'Linear Timecode als Audiosignal erzeugen, einlesen und zwei Quellen vergleichen.',
      'ltc.gen': 'Generator', 'ltc.read': 'Reader', 'ltc.cmp': 'Vergleich A/B',
      'ltc.start': 'Start', 'ltc.stop': 'Stopp', 'ltc.resync': 'Neu synchronisieren', 'ltc.running': 'läuft', 'ltc.stopped': 'gestoppt',
      'ltc.level': 'Pegel', 'ltc.fps': 'Framerate', 'ltc.flags': 'Flags', 'ltc.source': 'Quelle', 'ltc.srcClock': 'Uhrzeit (Time of Day)',
      'ltc.srcFree': 'Frei laufend ab Start-TC', 'ltc.startTc': 'Start-TC', 'ltc.tz': 'Zeitzone', 'ltc.tzLocal': 'Systemzeit', 'ltc.ms': 'Offset (ms)',
      'ltc.sync': 'Uhr-Nachführung', 'ltc.syncFrame': 'jeder Frame', 'ltc.syncOff': 'aus (frei)', 'ltc.out': 'Ausgang',
      'ltc.out1': 'Kanal 1 (links)', 'ltc.out2': 'Kanal 2 (rechts)', 'ltc.out12': 'Kanal 1 + 2', 'ltc.out12i': '1 + 2 invertiert (symmetrisch)',
      'ltc.ub': 'User Bits', 'ltc.ubOff': 'aus', 'ltc.ubDate': 'Datum + Zeitzone', 'ltc.ubScene': 'Szene / Take', 'ltc.ubCustom': 'Eigene (8 Hex)',
      'ltc.scene': 'Szene', 'ltc.take': 'Take',
      'ltc.genNote': 'Ausgang per Kabel (Kopfhörer/Line-Out) an Kamera, Recorder oder ATEM anschließen. Bluetooth-Kopfhörer sind ungeeignet (Latenz). Systemlautstärke voll aufdrehen und den Pegel hier anpassen.',
      'ltc.hfrNote': '48/50/59,94/60 fps werden nach SMPTE ST 12 als 24/25/29,97/30-fps-LTC (Frame-Paare) übertragen.',
      'ltc.detected': 'Erkannt', 'ltc.system': 'Systemzeit', 'ltc.offset': 'Abweichung zur Systemzeit (Ø 2 s)',
      'ltc.offsetNote': 'Die Abweichung enthält die Eingangslatenz des Audio-Interfaces (meist 3–20 ms).',
      'ltc.micNote': 'Für das Einlesen wird Zugriff auf einen Audio-Eingang benötigt. Das Signal wird nur lokal ausgewertet und nirgendwohin übertragen.',
      'ltc.input': 'Audio-Eingang', 'ltc.loadDevices': 'Geräte laden', 'ltc.channel': 'Kanal', 'ltc.chSum': 'L + R', 'ltc.chL': 'nur links', 'ltc.chR': 'nur rechts', 'ltc.chDiff': 'L − R (symmetrisch)',
      'ltc.diff': 'Differenz A − B', 'ltc.cmpNote': 'Beide Signale werden sample-genau auf derselben Audio-Uhr verglichen. Bei zwei verschiedenen Interfaces kommt deren Latenzunterschied hinzu.',
      'ltc.waiting': 'Warte auf LTC-Signal …', 'ltc.locked': 'LTC erkannt', 'ltc.noSignal': 'Kein Signal', 'ltc.micDenied': 'Zugriff auf den Audio-Eingang wurde verweigert.',
      'ltc.noDevices': 'Keine Audio-Eingänge gefunden.', 'ltc.defaultDevice': 'Standard-Eingang', 'ltc.badStart': 'Start-TC ungültig',
      'ltc.audioBlocked': 'Audio ist blockiert – bitte erneut auf Start tippen.', 'ltc.frames': '{n} Frames', 'ltc.dfOnly': 'Drop-Frame nur bei 29,97/59,94 fps'
    },
    en: {
      'ltc.title': 'SMPTE LTC', 'ltc.sub': 'Generate linear timecode as an audio signal, read it and compare two sources.',
      'ltc.gen': 'Generator', 'ltc.read': 'Reader', 'ltc.cmp': 'Compare A/B',
      'ltc.start': 'Start', 'ltc.stop': 'Stop', 'ltc.resync': 'Resync', 'ltc.running': 'running', 'ltc.stopped': 'stopped',
      'ltc.level': 'Level', 'ltc.fps': 'Frame rate', 'ltc.flags': 'Flags', 'ltc.source': 'Source', 'ltc.srcClock': 'Clock (time of day)',
      'ltc.srcFree': 'Free-run from start TC', 'ltc.startTc': 'Start TC', 'ltc.tz': 'Time zone', 'ltc.tzLocal': 'System time', 'ltc.ms': 'Offset (ms)',
      'ltc.sync': 'Clock tracking', 'ltc.syncFrame': 'every frame', 'ltc.syncOff': 'off (free)', 'ltc.out': 'Output',
      'ltc.out1': 'Channel 1 (left)', 'ltc.out2': 'Channel 2 (right)', 'ltc.out12': 'Channels 1 + 2', 'ltc.out12i': '1 + 2 inverted (balanced)',
      'ltc.ub': 'User bits', 'ltc.ubOff': 'off', 'ltc.ubDate': 'Date + time zone', 'ltc.ubScene': 'Scene / take', 'ltc.ubCustom': 'Custom (8 hex)',
      'ltc.scene': 'Scene', 'ltc.take': 'Take',
      'ltc.genNote': 'Connect the output by cable (headphone/line out) to the camera, recorder or ATEM. Bluetooth headphones are unsuitable (latency). Turn the system volume all the way up and adjust the level here.',
      'ltc.hfrNote': '48/50/59.94/60 fps are transmitted as 24/25/29.97/30 fps LTC (frame pairs) according to SMPTE ST 12.',
      'ltc.detected': 'Detected', 'ltc.system': 'System time', 'ltc.offset': 'Offset to system time (avg. 2 s)',
      'ltc.offsetNote': 'The offset includes the input latency of the audio interface (usually 3–20 ms).',
      'ltc.micNote': 'Reading requires access to an audio input. The signal is only analysed locally and never transmitted.',
      'ltc.input': 'Audio input', 'ltc.loadDevices': 'Load devices', 'ltc.channel': 'Channel', 'ltc.chSum': 'L + R', 'ltc.chL': 'left only', 'ltc.chR': 'right only', 'ltc.chDiff': 'L − R (balanced)',
      'ltc.diff': 'Difference A − B', 'ltc.cmpNote': 'Both signals are compared sample-accurately on the same audio clock. With two different interfaces their latency difference is added.',
      'ltc.waiting': 'Waiting for LTC signal …', 'ltc.locked': 'LTC detected', 'ltc.noSignal': 'No signal', 'ltc.micDenied': 'Access to the audio input was denied.',
      'ltc.noDevices': 'No audio inputs found.', 'ltc.defaultDevice': 'Default input', 'ltc.badStart': 'Invalid start TC',
      'ltc.audioBlocked': 'Audio is blocked – please tap Start again.', 'ltc.frames': '{n} frames', 'ltc.dfOnly': 'Drop frame only at 29.97/59.94 fps'
    }
  });

  const FPS = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60];

  /* ------------------------------------------------------------------ */
  /* Audio context with worklet (fallback: ScriptProcessor)               */
  /* ------------------------------------------------------------------ */
  let ctx = null; let worklet = false;
  async function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC({ latencyHint: 'interactive' });
      try { await ctx.audioWorklet.addModule('../assets/js/ltc-worklet.js'); worklet = true; }
      catch (e) { worklet = false; console.warn('AudioWorklet unavailable, using ScriptProcessor', e); }
    }
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (_) { /* gesture needed */ } }
    if (ctx.state !== 'running') toast(t('ltc.audioBlocked'), 'error');
    return ctx;
  }

  /* ------------------------------------------------------------------ */
  /* Mode switching                                                      */
  /* ------------------------------------------------------------------ */
  function setMode(mode) {
    for (const b of $$('[data-mode]')) b.setAttribute('aria-selected', String(b.dataset.mode === mode));
    $('#panel-gen').hidden = mode !== 'gen';
    $('#panel-read').hidden = mode !== 'read';
    $('#panel-cmp').hidden = mode !== 'cmp';
    store.set('ltc.mode', mode);
  }

  /* ------------------------------------------------------------------ */
  /* Generator                                                           */
  /* ------------------------------------------------------------------ */
  const g = { node: null, enc: null, running: false };
  const gEl = (id) => $('#g-' + id);

  function genConfig() {
    const fps = E.parseFps(gEl('fps').value, 25);
    const start = E.parseTC(gEl('start').value, L.baseFps(fps).nominal);
    const tzVal = gEl('tz').value;
    return {
      fps, df: gEl('df').checked && L.canDrop(fps), cf: gEl('cf').checked,
      source: gEl('source').value, startTC: start, tz: tzVal === 'local' ? 'local' : 'fixed', tzHours: tzVal === 'local' ? 0 : Number(tzVal),
      msOffset: Number(gEl('ms').value) || 0, sync: gEl('sync').value, out: gEl('out').value,
      level: Math.pow(10, Number($('#gen-level').value) / 20),
      ub: { mode: gEl('ub').value, hex: gEl('ub-hex').value, scene: Number(gEl('scene').value) || 0, take: Number(gEl('take').value) || 0 }
    };
  }
  function syncUbFields() {
    const mode = gEl('ub').value;
    $('#g-ub-hex-f').hidden = mode !== 'custom';
    $('#g-scene-f').hidden = mode !== 'sceneTake';
    $('#g-take-f').hidden = mode !== 'sceneTake';
    const df = gEl('df');
    df.disabled = !L.canDrop(E.parseFps(gEl('fps').value, 25));
    if (df.disabled) df.checked = false;
    gEl('start').disabled = gEl('source').value !== 'free';
  }
  function saveGen() {
    const c = { fps: gEl('fps').value, df: gEl('df').checked, cf: gEl('cf').checked, source: gEl('source').value, start: gEl('start').value, tz: gEl('tz').value, ms: gEl('ms').value, sync: gEl('sync').value, out: gEl('out').value, ub: gEl('ub').value, hex: gEl('ub-hex').value, scene: gEl('scene').value, take: gEl('take').value, level: $('#gen-level').value };
    store.set('ltc.gen', c);
    const p = new URLSearchParams({ mode: 'gen', fps: c.fps, tz: c.tz, ms: c.ms, ub: c.ub, sync: c.sync, out: c.out, df: c.df ? '1' : '0', src: c.source });
    try { history.replaceState(null, '', `${location.pathname}?${p}`); } catch (_) { /* file:// */ }
  }
  function pushConfig() {
    syncUbFields(); saveGen();
    const cfg = genConfig();
    $('#gen-level-val').textContent = `${$('#gen-level').value} dBFS`;
    if (g.node) g.node.port.postMessage({ type: 'config', config: cfg });
    if (g.enc) { g.enc.configure(cfg); g.out = cfg.out; }
  }
  async function genStart() {
    const cfg = genConfig();
    if (cfg.source === 'free' && !cfg.startTC) { toast(t('ltc.badStart'), 'error'); return; }
    const ac = await audio();
    if (!g.node && !g.proc) {
      if (worklet) {
        g.node = new AudioWorkletNode(ac, 'ltc-generator', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
        g.node.port.onmessage = (e) => { if (e.data && e.data.type === 'tc') $('#gen-tc').textContent = e.data.tc; };
        g.node.connect(ac.destination);
      } else {
        g.enc = new L.Encoder(ac.sampleRate);
        g.proc = ac.createScriptProcessor(1024, 0, 2);
        const mono = new Float32Array(1024);
        g.proc.onaudioprocess = (ev) => {
          const outL = ev.outputBuffer.getChannelData(0); const outR = ev.outputBuffer.getChannelData(1);
          g.enc.render(mono, Date.now());
          for (let i = 0; i < mono.length; i++) {
            const s = mono[i];
            outL[i] = g.out === 'ch2' ? 0 : s;
            outR[i] = g.out === 'ch1' ? 0 : g.out === 'bothInv' ? -s : s;
          }
        };
        g.proc.connect(ac.destination);
        const tick = () => { if (g.enc) { $('#gen-tc').textContent = g.enc.timecode; requestAnimationFrame(tick); } };
        requestAnimationFrame(tick);
      }
    }
    if (g.node) g.node.port.postMessage({ type: 'start', config: cfg });
    if (g.enc) { g.enc.configure(cfg); g.out = cfg.out; g.enc.start(Date.now()); }
    g.running = true; genStatus();
  }
  function genStop() {
    if (g.node) g.node.port.postMessage({ type: 'stop' });
    if (g.enc) g.enc.stop();
    g.running = false; genStatus();
  }
  function genStatus() {
    const s = $('#gen-status');
    s.className = 'badge ' + (g.running ? 'badge--ok' : '');
    clear(s).append(h('span.dot'), ' ', t(g.running ? 'ltc.running' : 'ltc.stopped'));
    $('#gen-start').disabled = g.running; $('#gen-stop').disabled = !g.running;
  }

  /* ------------------------------------------------------------------ */
  /* Reader engine (used by reader and compare)                          */
  /* ------------------------------------------------------------------ */
  async function listDevices(selects) {
    try {
      const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
      tmp.getTracks().forEach((tr) => tr.stop());
    } catch (e) { toast(t('ltc.micDenied'), 'error'); return false; }
    const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
    for (const sel of selects) {
      const keep = sel.value;
      clear(sel);
      if (!devs.length) sel.appendChild(h('option', { value: '' }, t('ltc.noDevices')));
      devs.forEach((d, i) => sel.appendChild(h('option', { value: d.deviceId }, d.label || `${t('ltc.input')} ${i + 1}`)));
      if (keep && devs.some((d) => d.deviceId === keep)) sel.value = keep;
    }
    return true;
  }

  async function openInput(deviceId, channel, onFrame, onLevel) {
    const ac = await audio();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } }
    });
    const src = ac.createMediaStreamSource(stream);
    const sink = ac.createGain(); sink.gain.value = 0; sink.connect(ac.destination);
    let node; let proc;
    if (worklet) {
      node = new AudioWorkletNode(ac, 'ltc-reader', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 2, channelCountMode: 'explicit', processorOptions: { channel } });
      node.port.onmessage = (e) => {
        const m = e.data || {};
        if (m.type === 'frame') onFrame(m.frame, m.wallMs);
        else if (m.type === 'level') onLevel(m.peak, m.fps);
      };
      src.connect(node); node.connect(sink);
    } else {
      const dec = new L.Decoder(ac.sampleRate);
      proc = ac.createScriptProcessor(1024, 2, 1);
      const mono = new Float32Array(1024);
      let lastLevel = 0;
      proc.onaudioprocess = (ev) => {
        const a = ev.inputBuffer.getChannelData(0); const b = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : a;
        for (let i = 0; i < a.length; i++) mono[i] = channel === 'L' ? a[i] : channel === 'R' ? b[i] : channel === 'diff' ? (a[i] - b[i]) * 0.5 : (a[i] + b[i]) * 0.5;
        const start = dec.sampleClock; const now = Date.now();
        dec.process(mono, (fr) => onFrame(fr, now - ((start + mono.length - fr.sampleIndex) / ac.sampleRate) * 1000));
        if (now - lastLevel > 100) { lastLevel = now; onLevel(dec.signal, dec.fps || null); }
      };
      src.connect(proc); proc.connect(sink);
    }
    return {
      setChannel(c) { channel = c; if (node) node.port.postMessage({ type: 'channel', channel: c }); },
      close() {
        try { src.disconnect(); } catch (_) { /* ignore */ }
        if (node) { node.port.onmessage = null; node.disconnect(); }
        if (proc) { proc.onaudioprocess = null; proc.disconnect(); }
        sink.disconnect();
        stream.getTracks().forEach((tr) => tr.stop());
      }
    };
  }

  /** Seconds of day represented by a decoded frame (start of that frame). */
  function frameSeconds(fr) {
    const fps = fr.fps || 25; const b = L.baseFps(fps);
    if (fr.df && b.nominal === 30) return L.partsToFrames(fr, 30, true) / b.real;
    return fr.h * 3600 + fr.m * 60 + fr.s + fr.f / b.nominal;
  }
  /** Robust mean (median ± 3·MAD). */
  function robustMean(values) {
    if (!values.length) return null;
    const s = values.slice().sort((a, b) => a - b);
    const med = s[Math.floor(s.length / 2)];
    const mad = s.map((v) => Math.abs(v - med)).sort((a, b) => a - b)[Math.floor(s.length / 2)];
    const keep = mad ? values.filter((v) => Math.abs(v - med) <= 3 * mad) : values;
    return keep.reduce((a, v) => a + v, 0) / keep.length;
  }
  const fold = (sec) => (sec > 43200 ? sec - 86400 : sec < -43200 ? sec + 86400 : sec);
  const fmtMs = (ms) => (ms == null || !Number.isFinite(ms) ? '–' : `${ms >= 0 ? '+' : ''}${ms.toFixed(1)} ms`);
  function meter(el, peak) {
    const db = peak > 0 ? 20 * Math.log10(peak) : -90;
    el.style.width = `${Math.max(0, Math.min(100, ((db + 60) / 60) * 100))}%`;
    el.classList.toggle('is-hot', db > -3);
  }
  function fpsLabel(fps, fr) {
    if (!fps) return '–';
    return `${fps} fps${fr && fr.df ? ' DF' : ''}`;
  }

  /* ---------------- Reader ---------------- */
  const r = { input: null, samples: [], last: null, lastAt: 0 };
  async function readStart() {
    try {
      $('#r-start').disabled = true;
      r.samples = []; r.last = null;
      $('#r-status').textContent = t('ltc.waiting');
      r.input = await openInput($('#r-dev').value, $('#r-ch').value, (fr, wallMs) => {
        r.last = fr; r.lastAt = performance.now();
        const now = new Date(wallMs);
        const sys = ((now.getHours() * 60 + now.getMinutes()) * 60 + now.getSeconds()) + now.getMilliseconds() / 1000;
        const frameDur = 1 / L.baseFps(fr.fps || 25).real;
        r.samples.push({ at: wallMs, v: fold(frameSeconds(fr) - (sys - frameDur)) * 1000 });
        while (r.samples.length && wallMs - r.samples[0].at > 2000) r.samples.shift();
      }, (peak, fps) => { meter($('#r-meter'), peak); r.fps = fps; });
      $('#r-stop').disabled = false;
      $('#r-permission').hidden = true;
      store.set('ltc.read', { dev: $('#r-dev').value, ch: $('#r-ch').value });
    } catch (e) {
      $('#r-start').disabled = false;
      toast(e && e.name === 'NotAllowedError' ? t('ltc.micDenied') : String(e.message || e), 'error');
    }
  }
  function readStop() {
    if (r.input) r.input.close();
    r.input = null;
    $('#r-start').disabled = false; $('#r-stop').disabled = true;
    $('#r-status').textContent = '';
    meter($('#r-meter'), 0);
  }
  function readLoop() {
    if (r.input) {
      const fresh = r.last && performance.now() - r.lastAt < 400;
      $('#r-tc').textContent = fresh ? r.last.tc : '--:--:--:--';
      $('#r-tc').classList.toggle('is-stale', !fresh);
      $('#r-status').textContent = fresh ? t('ltc.locked') : t('ltc.waiting');
      $('#r-fps').textContent = fresh ? fpsLabel(r.fps || r.last.fps, r.last) : '–';
      $('#r-offset').textContent = fresh ? fmtMs(robustMean(r.samples.map((s) => s.v))) : '–';
      if (fresh) {
        const d = r.last.date;
        $('#r-ub').textContent = r.last.ubHex + (d ? `  ·  ${String(d.d).padStart(2, '0')}.${String(d.m).padStart(2, '0')}.${d.y}  UTC${d.tz >= 0 ? '+' : ''}${d.tz}` : '');
      }
    }
    const now = new Date();
    $('#r-sys').textContent = E.clockToTC(now, 25, 'local').slice(0, 8) + '.' + String(now.getMilliseconds()).padStart(3, '0');
    requestAnimationFrame(readLoop);
  }

  /* ---------------- Compare ---------------- */
  const c = { A: null, B: null, last: { A: null, B: null }, diffs: [] };
  async function cmpStart() {
    try {
      $('#c-start').disabled = true; c.diffs = [];
      const handler = (side) => (fr, wallMs) => {
        const frameDur = 1 / L.baseFps(fr.fps || 25).real;
        c.last[side] = { fr, tcSec: frameSeconds(fr), wall: wallMs - frameDur * 1000, seen: performance.now() };
        const a = c.last.A; const b = c.last.B;
        if (a && b && Math.abs(a.wall - b.wall) < 1000) {
          // project both to the same instant (the later frame end)
          const tRef = Math.max(a.wall, b.wall);
          const ta = a.tcSec + (tRef - a.wall) / 1000; const tb = b.tcSec + (tRef - b.wall) / 1000;
          c.diffs.push({ at: tRef, v: fold(ta - tb) * 1000 });
          while (c.diffs.length && tRef - c.diffs[0].at > 2000) c.diffs.shift();
        }
      };
      c.A = await openInput($('#a-dev').value, $('#a-ch').value, handler('A'), (p) => meter($('#a-meter'), p));
      c.B = await openInput($('#b-dev').value, $('#b-ch').value, handler('B'), (p) => meter($('#b-meter'), p));
      $('#c-stop').disabled = false;
      store.set('ltc.cmp', { a: $('#a-dev').value, b: $('#b-dev').value, ac: $('#a-ch').value, bc: $('#b-ch').value });
    } catch (e) {
      cmpStop();
      toast(e && e.name === 'NotAllowedError' ? t('ltc.micDenied') : String(e.message || e), 'error');
    }
  }
  function cmpStop() {
    for (const k of ['A', 'B']) { if (c[k]) c[k].close(); c[k] = null; c.last[k] = null; }
    $('#c-start').disabled = false; $('#c-stop').disabled = true;
    meter($('#a-meter'), 0); meter($('#b-meter'), 0);
  }
  function cmpLoop() {
    const now = performance.now();
    for (const k of ['A', 'B']) {
      const l = c.last[k]; const fresh = l && now - l.seen < 400;
      $(`#${k.toLowerCase()}-tc`).textContent = fresh ? l.fr.tc : '--:--:--:--';
    }
    const fresh = c.last.A && c.last.B && now - c.last.A.seen < 400 && now - c.last.B.seen < 400;
    const ms = fresh ? robustMean(c.diffs.map((d) => d.v)) : null;
    $('#ab-ms').textContent = fmtMs(ms);
    const fps = (c.last.A && c.last.A.fr.fps) || 25;
    $('#ab-frames').textContent = ms == null ? '–' : t('ltc.frames', { n: ((ms / 1000) * L.baseFps(fps).real).toFixed(2) });
    requestAnimationFrame(cmpLoop);
  }

  /* ------------------------------------------------------------------ */
  /* Init                                                                */
  /* ------------------------------------------------------------------ */
  function init() {
    UI.fillSelect(gEl('fps'), FPS.map((f) => ({ value: f, label: `${f} fps` })), 25);
    const tzOpts = () => [{ value: 'local', label: t('ltc.tzLocal') }].concat(Array.from({ length: 27 }, (_, i) => i - 12).map((o) => ({ value: String(o), label: o === 0 ? 'UTC' : `UTC${o > 0 ? '+' : ''}${o}` })));
    UI.fillSelect(gEl('tz'), tzOpts(), 'local');

    // restore: URL params (e.g. from EDL Live) override saved settings
    const saved = store.get('ltc.gen', {});
    const p = new URLSearchParams(location.search);
    const pick = (key, urlKey = key) => p.get(urlKey) ?? saved[key];
    const set = (id, v) => { if (v == null) return; const el = gEl(id); if (el.type === 'checkbox') el.checked = v === true || v === '1'; else { const old = el.value; el.value = String(v); if (el.tagName === 'SELECT' && !el.value) el.value = old; } };
    const urlFps = p.get('fps') ? String(E.parseFps(p.get('fps'), 25)) : null;
    set('fps', urlFps || saved.fps); set('df', p.get('df') ?? saved.df); set('cf', saved.cf);
    set('source', pick('source', 'src')); set('start', saved.start);
    const tzUrl = p.get('tz') ?? (p.get('utc') != null ? String(Number(p.get('utc'))) : null);
    set('tz', tzUrl ?? saved.tz); set('ms', pick('ms')); set('sync', pick('sync')); set('out', pick('out'));
    set('ub', pick('ub')); set('ub-hex', saved.hex); set('scene', saved.scene); set('take', saved.take);
    if (saved.level != null) $('#gen-level').value = saved.level;
    syncUbFields();
    $('#gen-level-val').textContent = `${$('#gen-level').value} dBFS`;

    for (const id of ['fps', 'df', 'cf', 'source', 'start', 'tz', 'ms', 'sync', 'out', 'ub', 'ub-hex', 'scene', 'take']) gEl(id).addEventListener('change', pushConfig);
    gEl('ub-hex').addEventListener('input', () => { gEl('ub-hex').value = gEl('ub-hex').value.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 8); });
    $('#gen-level').addEventListener('input', pushConfig);
    $('#gen-start').addEventListener('click', genStart);
    $('#gen-stop').addEventListener('click', genStop);
    $('#gen-resync').addEventListener('click', () => { if (g.node) g.node.port.postMessage({ type: 'resync' }); if (g.enc) g.enc.start(Date.now()); });
    genStatus();

    const rs = store.get('ltc.read', {});
    UI.fillSelect($('#r-dev'), [{ value: '', label: t('ltc.defaultDevice') }]);
    for (const id of ['#a-dev', '#b-dev']) UI.fillSelect($(id), [{ value: '', label: t('ltc.defaultDevice') }]);
    if (rs.ch) $('#r-ch').value = rs.ch;
    $('#r-devs').addEventListener('click', () => listDevices([$('#r-dev')]));
    $('#c-devs').addEventListener('click', () => listDevices([$('#a-dev'), $('#b-dev')]));
    $('#r-ch').addEventListener('change', () => r.input && r.input.setChannel($('#r-ch').value));
    $('#a-ch').addEventListener('change', () => c.A && c.A.setChannel($('#a-ch').value));
    $('#b-ch').addEventListener('change', () => c.B && c.B.setChannel($('#b-ch').value));
    $('#r-start').addEventListener('click', readStart);
    $('#r-stop').addEventListener('click', readStop);
    $('#c-start').addEventListener('click', cmpStart);
    $('#c-stop').addEventListener('click', cmpStop);

    for (const b of $$('[data-mode]')) b.addEventListener('click', () => setMode(b.dataset.mode));
    const m = p.get('mode');
    setMode(['gen', 'read', 'cmp'].includes(m) ? m : store.get('ltc.mode', 'gen'));

    UI.onLang(() => { const v = gEl('tz').value; UI.fillSelect(gEl('tz'), tzOpts(), v); genStatus(); });
    UI.bindLangButtons();
    UI.applyI18n();
    requestAnimationFrame(readLoop);
    requestAnimationFrame(cmpLoop);
    window.addEventListener('pagehide', () => { readStop(); cmpStop(); if (ctx) ctx.close(); });
  }
  init();
})();
