/*!
 * EDL Tool Suite – core library (timecode, EDL parse/build, file helpers)
 * Pure functions, no DOM access. Works in browsers, Electron, Capacitor and Node (tests).
 * License: GPL-3.0
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.EDL = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Resolve marker colours (single source of truth for the suite)       */
  /* ------------------------------------------------------------------ */
  const COLORS = Object.freeze([
    ['ResolveColorBlue', '#007FE3'],
    ['ResolveColorCyan', '#01B7BA'],
    ['ResolveColorGreen', '#4EC057'],
    ['ResolveColorYellow', '#F3D241'],
    ['ResolveColorRed', '#ED3023'],
    ['ResolveColorPink', '#F199B0'],
    ['ResolveColorPurple', '#9B59B6'],
    ['ResolveColorFuchsia', '#FF44C8'],
    ['ResolveColorRose', '#F78DA7'],
    ['ResolveColorLavender', '#C299FF'],
    ['ResolveColorSky', '#8AD3FF'],
    ['ResolveColorMint', '#B9E269'],
    ['ResolveColorLemon', '#FFF176'],
    ['ResolveColorSand', '#D6C199'],
    ['ResolveColorCocoa', '#6E5143'],
    ['ResolveColorCream', '#F5EBE1']
  ]);
  const COLOR_MAP = Object.freeze(Object.fromEntries(COLORS));
  const DEFAULT_COLOR = 'ResolveColorBlue';

  const isColor = (name) => Object.prototype.hasOwnProperty.call(COLOR_MAP, name);
  const colorHex = (name) => COLOR_MAP[name] || COLOR_MAP[DEFAULT_COLOR];
  const colorLabel = (name) => String(name || '').replace(/^ResolveColor/, '');

  // Avid-style locator colours ("* LOC:") → Resolve
  const AVID_COLORS = {
    red: 'ResolveColorRed', green: 'ResolveColorGreen', blue: 'ResolveColorBlue',
    cyan: 'ResolveColorCyan', magenta: 'ResolveColorFuchsia', yellow: 'ResolveColorYellow',
    black: 'ResolveColorCocoa', white: 'ResolveColorCream'
  };

  /* ------------------------------------------------------------------ */
  /* Frame rates & timecode                                              */
  /* ------------------------------------------------------------------ */
  const FPS_OPTIONS = Object.freeze([23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60]);

  /** Normalises user input like "29.97", 29.97, "30000/1001" to a number. */
  function parseFps(value, fallback = 25) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 240) return value;
    const s = String(value ?? '').trim();
    const frac = s.match(/^(\d+)\s*\/\s*(\d+)$/);
    let n = frac ? Number(frac[1]) / Number(frac[2]) : Number(s.replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0 || n > 240) return fallback;
    // snap NTSC rates
    for (const k of [23.976, 29.97, 47.952, 59.94, 119.88]) if (Math.abs(n - k) < 0.01) return k;
    return n;
  }
  /** Frames counted per timecode second (integer). */
  const nominalFps = (fps) => Math.round(parseFps(fps));
  /** Real frames per wall-clock second. */
  function realFps(fps) {
    const f = parseFps(fps);
    const nom = Math.round(f);
    return Math.abs(f - nom) > 0.001 ? (nom * 1000) / 1001 : f;
  }
  const isNtscRate = (fps) => Math.abs(parseFps(fps) - Math.round(parseFps(fps))) > 0.001;
  const canDropFrame = (fps) => isNtscRate(fps) && (nominalFps(fps) === 30 || nominalFps(fps) === 60);

  const pad2 = (n) => String(n).padStart(2, '0');
  const TC_RE = /^\s*(\d{1,2})[:;.](\d{1,2})[:;.](\d{1,2})[:;.](\d{1,3})\s*$/;
  const TC_FIND_RE = /\d{1,2}[:;]\d{2}[:;]\d{2}[:;.]\d{2,3}/g;

  /**
   * Parses "HH:MM:SS:FF" (also ; or . separators). Returns null if invalid for the given fps.
   */
  function parseTC(str, fps = 25) {
    const m = TC_RE.exec(String(str ?? ''));
    if (!m) return null;
    const [h, mi, s, f] = m.slice(1, 5).map(Number);
    const nom = nominalFps(fps);
    if (h > 23 || mi > 59 || s > 59 || f >= nom) return null;
    return { h, m: mi, s, f, drop: /;/.test(str) };
  }
  const isValidTC = (str, fps) => parseTC(str, fps) !== null;

  function dropParams(fps) {
    const nom = nominalFps(fps);
    const drop = nom === 60 ? 4 : 2;
    return { nom, drop, perMin: nom * 60 - drop, per10: nom * 600 - drop * 9 };
  }

  /** Timecode string → absolute frame count (frames since 00:00:00:00). */
  function tcToFrames(str, fps = 25, dropFrame = false) {
    const tc = typeof str === 'object' && str ? str : parseTC(str, fps);
    if (!tc) return NaN;
    const nom = nominalFps(fps);
    let frames = ((tc.h * 60 + tc.m) * 60 + tc.s) * nom + tc.f;
    if (dropFrame && canDropFrame(fps)) {
      const { drop } = dropParams(fps);
      const totalMin = tc.h * 60 + tc.m;
      frames -= drop * (totalMin - Math.floor(totalMin / 10));
    }
    return frames;
  }

  /** Absolute frame count → timecode string. Wraps at 24h by default. */
  function framesToTC(frames, fps = 25, opts = {}) {
    const { dropFrame = false, wrap = true } = opts;
    const nom = nominalFps(fps);
    let n = Math.floor(Number(frames) || 0);
    const df = dropFrame && canDropFrame(fps);
    const perDay = df ? dropParams(fps).per10 * 6 * 24 : nom * 86400;
    if (wrap) n = ((n % perDay) + perDay) % perDay;
    else n = Math.max(0, n);
    if (df) {
      const { drop, perMin, per10 } = dropParams(fps);
      const d = Math.floor(n / per10);
      const m = n % per10;
      n += drop * 9 * d + (m > drop ? drop * Math.floor((m - drop) / perMin) : 0);
    }
    const f = n % nom;
    const totalS = Math.floor(n / nom);
    const s = totalS % 60;
    const mi = Math.floor(totalS / 60) % 60;
    const h = Math.floor(totalS / 3600);
    return `${pad2(h)}:${pad2(mi)}:${pad2(s)}${df ? ';' : ':'}${pad2(f)}`;
  }

  /** Normalises any valid TC to canonical "HH:MM:SS:FF" (or null). */
  function normalizeTC(str, fps = 25, dropFrame = false) {
    const f = tcToFrames(str, fps, dropFrame);
    return Number.isFinite(f) ? framesToTC(f, fps, { dropFrame }) : null;
  }

  /** Media time in seconds → frame index (floor, robust against float error). */
  const secondsToFrames = (sec, fps) => Math.floor(Math.max(0, Number(sec) || 0) * realFps(fps) + 1e-6);
  const framesToSeconds = (frames, fps) => (Number(frames) || 0) / realFps(fps);
  const secondsToTC = (sec, fps, opts) => framesToTC(secondsToFrames(sec, fps), fps, opts);
  const tcToSeconds = (str, fps, dropFrame) => framesToSeconds(tcToFrames(str, fps, dropFrame), fps);

  /**
   * Time-of-day timecode for a JS Date, used by the live marker tool.
   * tz: 'local' | number (hours offset from UTC, may be fractional)
   */
  function clockToTC(date, fps = 25, tz = 'local', latencyMs = 0) {
    const t = new Date(date.getTime() + (Number(latencyMs) || 0));
    let msOfDay;
    if (tz === 'local') {
      msOfDay = ((t.getHours() * 60 + t.getMinutes()) * 60 + t.getSeconds()) * 1000 + t.getMilliseconds();
    } else {
      const off = Number(tz) || 0;
      msOfDay = ((t.getUTCHours() * 60 + t.getUTCMinutes()) * 60 + t.getUTCSeconds()) * 1000 + t.getUTCMilliseconds();
      msOfDay += Math.round(off * 3600000);
    }
    msOfDay = ((msOfDay % 86400000) + 86400000) % 86400000;
    const nom = nominalFps(fps);
    const sec = Math.floor(msOfDay / 1000);
    const frame = Math.min(nom - 1, Math.floor(((msOfDay % 1000) / 1000) * nom));
    return framesToTC(sec * nom + frame, fps);
  }

  /** Adds a signed frame offset to a TC. */
  function shiftTC(str, deltaFrames, fps = 25, opts = {}) {
    const f = tcToFrames(str, fps, opts.dropFrame);
    if (!Number.isFinite(f)) return str;
    return framesToTC(f + deltaFrames, fps, opts);
  }

  /** Parses an offset like "-00:00:01:12" or "+10" (frames) into signed frames. */
  function parseOffset(str, fps = 25) {
    const s = String(str ?? '').trim();
    if (!s) return 0;
    const sign = s.startsWith('-') ? -1 : 1;
    const body = s.replace(/^[+-]/, '');
    if (/^\d+$/.test(body)) return sign * Number(body);
    const parts = body.split(/[:;.]/).map((p) => Number(p));
    if (parts.some((p) => !Number.isFinite(p) || p < 0)) return NaN;
    while (parts.length < 4) parts.unshift(0);
    const [h, m, sec, f] = parts.slice(-4);
    const nom = nominalFps(fps);
    if (f >= nom || m > 59 || sec > 59) return NaN;
    return sign * (((h * 60 + m) * 60 + sec) * nom + f);
  }

  /** Re-times a TC from one frame rate to another, preserving real time. */
  function convertTC(str, fromFps, toFps) {
    const secs = tcToSeconds(str, fromFps);
    if (!Number.isFinite(secs)) return str;
    return framesToTC(Math.round(secs * realFps(toFps)), toFps);
  }

  /* ------------------------------------------------------------------ */
  /* Text sanitising                                                     */
  /* ------------------------------------------------------------------ */
  const MAX_TEXT = 500;
  /** Marker text must stay on one line and must not contain the EDL field separator "|". */
  function cleanMarkerText(text) {
    return String(text ?? '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\|/g, '/')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, MAX_TEXT);
  }
  function cleanTitle(text) {
    return cleanMarkerText(text).slice(0, 120);
  }

  /** Cross-platform safe file name (Windows reserved names, umlauts, length). */
  function safeFilename(name, fallback = 'export') {
    let s = String(name ?? '')
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
      .replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss')
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9._ -]+/g, '_')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^[._-]+|[._-]+$/g, '')
      .slice(0, 120);
    if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) s = '_' + s;
    return s || fallback;
  }

  function timestamp(d = new Date()) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}-${pad2(d.getMinutes())}-${pad2(d.getSeconds())}`;
  }

  /* ------------------------------------------------------------------ */
  /* EDL parsing                                                         */
  /* ------------------------------------------------------------------ */
  const TC = String.raw`(\d{1,2}[:;]\d{2}[:;]\d{2}[:;.]\d{2,3})`;
  const EVENT_RE = new RegExp(
    String.raw`^\s*(\d{1,6})\s+(\S+)\s+(\S+)\s+(C|D|W\d{3}|K\s*[BO]?|\S+)(?:\s+(\d{1,4}))?\s+` + TC + String.raw`\s+` + TC + String.raw`\s+` + TC + String.raw`\s+` + TC + String.raw`\s*$`
  );
  const LOC_RE = new RegExp(String.raw`^\s*\*\s*LOC:\s*` + TC + String.raw`\s+(\w+)?\s*(.*)$`, 'i');

  function parseMarkerFields(line) {
    const out = {};
    const c = line.match(/\|C:\s*(\S+)/);
    if (c) out.color = c[1];
    const m = line.match(/\|M:(.*?)(?=\s+\|[A-Z]:|$)/);
    if (m) out.name = m[1].trim();
    const d = line.match(/\|D:\s*(\d+)/);
    if (d) out.duration = Math.max(1, Number(d[1]));
    return out;
  }

  /**
   * Parses CMX3600 / DaVinci Resolve marker EDLs.
   * Returns { title, dropFrame, markers: [{ tc, recOut, srcIn, srcOut, reel, track, trans, color, name, duration, notes }] }
   * Unknown lines are kept as notes on the current event, so nothing is silently lost.
   */
  function parseEDL(text, opts = {}) {
    const { maxEvents = 20000 } = opts;
    const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
    const result = { title: '', dropFrame: false, markers: [], warnings: [] };
    let current = null;

    const push = (ev) => {
      if (result.markers.length >= maxEvents) {
        if (!result.truncated) result.warnings.push(`truncated at ${maxEvents} events`);
        result.truncated = true;
        return;
      }
      result.markers.push(ev);
    };

    for (const raw of lines) {
      const line = raw.replace(/\s+$/, '');
      if (!line.trim()) continue;

      const t = line.match(/^\s*TITLE:\s*(.*)$/i);
      if (t) { result.title = cleanTitle(t[1]); continue; }

      const fcm = line.match(/^\s*FCM:\s*(.*)$/i);
      if (fcm) {
        const isDrop = /^\s*DROP/i.test(fcm[1]);
        if (!current) result.dropFrame = isDrop;
        continue;
      }

      const ev = line.match(EVENT_RE);
      if (ev) {
        current = {
          num: Number(ev[1]), reel: ev[2], track: ev[3], trans: ev[4].replace(/\s+/g, ''),
          transDur: ev[5] ? Number(ev[5]) : null,
          srcIn: ev[6], srcOut: ev[7], tc: ev[8], recOut: ev[9],
          color: DEFAULT_COLOR, name: '', duration: 1, notes: []
        };
        push(current);
        continue;
      }

      const loc = line.match(LOC_RE);
      if (loc) {
        const colorWord = (loc[2] || '').toLowerCase();
        const color = AVID_COLORS[colorWord] || DEFAULT_COLOR;
        const name = AVID_COLORS[colorWord] ? loc[3] : `${loc[2] || ''} ${loc[3] || ''}`;
        if (current && !current.name && current.tc === loc[1]) {
          current.color = color; current.name = cleanMarkerText(name);
        } else {
          current = {
            num: result.markers.length + 1, reel: '001', track: 'V', trans: 'C', transDur: null,
            srcIn: loc[1], srcOut: loc[1], tc: loc[1], recOut: loc[1],
            color, name: cleanMarkerText(name), duration: 1, notes: []
          };
          push(current);
        }
        continue;
      }

      if (/\|[CMD]:/.test(line)) {
        if (!current) continue;
        const f = parseMarkerFields(line);
        if (f.color) current.color = isColor(f.color) ? f.color : DEFAULT_COLOR;
        if (f.name !== undefined) current.name = cleanMarkerText(f.name);
        if (f.duration) current.duration = f.duration;
        continue;
      }

      if (current && /^\s*\*/.test(line)) {
        const clip = line.match(/^\s*\*\s*FROM CLIP NAME:\s*(.*)$/i);
        if (clip && !current.clip) current.clip = cleanMarkerText(clip[1]);
        if (current.notes.length < 20) current.notes.push(line.trim().slice(0, 300));
        continue;
      }
    }

    // Plain CMX edit lists without |M: → use clip name as label
    for (const m of result.markers) if (!m.name && m.clip) m.name = m.clip;
    if (result.markers.some((m) => /;/.test(m.tc))) result.dropFrame = true;
    return result;
  }

  /* ------------------------------------------------------------------ */
  /* EDL building                                                        */
  /* ------------------------------------------------------------------ */
  /**
   * Builds a DaVinci-Resolve compatible marker EDL.
   * Format proven in the field: four identical TCs per event, then " |C:… |M:… |D:n".
   */
  function buildEDL({ title = 'EDL', markers = [], dropFrame = false, fps = 25, keepNotes = true } = {}) {
    const out = [];
    out.push(`TITLE: ${cleanTitle(title) || 'EDL'}`);
    out.push(`FCM: ${dropFrame ? 'DROP FRAME' : 'NON-DROP FRAME'}`);
    out.push('');
    let n = 0;
    for (const m of markers) {
      const tc = normalizeTC(m.tc, fps, dropFrame);
      if (!tc) continue;
      n += 1;
      const num = String(n).padStart(3, '0');
      const reel = String(m.reel || '001').replace(/\s+/g, '').slice(0, 32) || '001';
      const track = String(m.track || 'V').replace(/\s+/g, '').slice(0, 8) || 'V';
      const trans = String(m.trans || 'C').replace(/\s+/g, '').slice(0, 8) || 'C';
      const srcIn = normalizeTC(m.srcIn, fps, dropFrame) || tc;
      const srcOut = normalizeTC(m.srcOut, fps, dropFrame) || srcIn;
      const recOut = normalizeTC(m.recOut, fps, dropFrame) || tc;
      out.push(`${num}  ${reel.padEnd(8)} ${track.padEnd(5)} ${trans.padEnd(8)} ${srcIn} ${srcOut} ${tc} ${recOut}  `);
      if (keepNotes && Array.isArray(m.notes)) for (const note of m.notes) out.push(String(note).replace(/[\r\n]+/g, ' '));
      const color = isColor(m.color) ? m.color : DEFAULT_COLOR;
      const dur = Math.max(1, Math.floor(Number(m.duration) || 1));
      out.push(` |C:${color} |M:${cleanMarkerText(m.name)} |D:${dur}`);
      out.push('');
    }
    return out.join('\n');
  }

  /** Sorts markers by record TC (stable). */
  function sortMarkers(markers, fps = 25, dropFrame = false) {
    return markers
      .map((m, i) => ({ m, i, f: tcToFrames(m.tc, fps, dropFrame) }))
      .sort((a, b) => (a.f - b.f) || (a.i - b.i))
      .map((x) => x.m);
  }

  /* ------------------------------------------------------------------ */
  /* Label formats (Audition / Audacity / Ardour / FCPXML)              */
  /* ------------------------------------------------------------------ */
  function csvEscape(s) {
    const v = String(s ?? '');
    // CSV/formula injection protection (OWASP): prefix dangerous leading chars
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return `"${safe.replace(/"/g, '""')}"`;
  }
  function splitCsvLine(line, sep = ',') {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') q = false;
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === sep) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }
  /** Parses "1:02.345", "62.345", "00:01:02.345" (Audition time formats) to seconds. */
  function parseClockTime(s) {
    const v = String(s ?? '').trim().replace(',', '.');
    if (/^\d+(\.\d+)?$/.test(v)) return Number(v);
    const parts = v.split(':').map(Number);
    if (parts.some((p) => !Number.isFinite(p))) return NaN;
    return parts.reduce((acc, p) => acc * 60 + p, 0);
  }

  function markersToAudition(markers, fps) {
    const rows = ['Name\tStart\tDuration\tTime Format\tType\tDescription'];
    for (const m of markers) {
      const sec = tcToSeconds(m.tc, fps);
      if (!Number.isFinite(sec)) continue;
      const dur = (Math.max(1, m.duration || 1) / realFps(fps));
      rows.push([cleanMarkerText(m.name).replace(/\t/g, ' '), formatClock(sec), formatClock(dur), 'decimal', 'Cue', colorLabel(m.color)].join('\t'));
    }
    return rows.join('\r\n') + '\r\n';
  }
  function formatClock(sec) {
    const s = Math.max(0, sec);
    const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const r = s - h * 3600 - m * 60;
    const rs = r.toFixed(3).padStart(6, '0');
    return h > 0 ? `${h}:${pad2(m)}:${rs}` : `${m}:${rs}`;
  }
  function markersToCsv(markers, fps) {
    const rows = ['Start (sec),End (sec),Timecode,Color,Label'];
    for (const m of markers) {
      const sec = tcToSeconds(m.tc, fps);
      if (!Number.isFinite(sec)) continue;
      const end = sec + Math.max(1, m.duration || 1) / realFps(fps);
      rows.push([sec.toFixed(3), end.toFixed(3), m.tc, colorLabel(m.color), csvEscape(cleanMarkerText(m.name))].join(','));
    }
    return rows.join('\r\n') + '\r\n';
  }
  function markersToAudacity(markers, fps) {
    return markers.map((m) => {
      const sec = tcToSeconds(m.tc, fps);
      if (!Number.isFinite(sec)) return null;
      return `${sec.toFixed(6)}\t${sec.toFixed(6)}\t${cleanMarkerText(m.name).replace(/\t/g, ' ')}`;
    }).filter(Boolean).join('\n') + '\n';
  }

  /** Parses Audacity label TXT, Audition marker CSV (tab or comma) and the suite's own CSV. */
  function parseLabels(text, fps = 25) {
    const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).filter((l) => l.trim());
    if (!lines.length) return [];
    const head = lines[0];
    const markers = [];
    const mk = (sec, name, color) => {
      if (!Number.isFinite(sec) || sec < 0) return;
      markers.push({ tc: secondsToTC(sec, fps), name: cleanMarkerText(name) || 'Marker', color: color || DEFAULT_COLOR, duration: 1 });
    };
    // Audition: "Name\tStart\tDuration\tTime Format\tType\tDescription"
    if (/^name\tstart/i.test(head)) {
      for (const l of lines.slice(1)) { const c = l.split('\t'); mk(parseClockTime(c[1]), c[0], colorFromLabel(c[5])); }
      return markers;
    }
    // CSV with header
    if (/start/i.test(head) && head.includes(',')) {
      const cols = splitCsvLine(head).map((c) => c.trim().toLowerCase());
      const iStart = cols.findIndex((c) => c.startsWith('start'));
      const iLabel = cols.findIndex((c) => c === 'label' || c === 'name');
      const iColor = cols.findIndex((c) => c === 'color');
      for (const l of lines.slice(1)) {
        const c = splitCsvLine(l);
        const label = (c[iLabel >= 0 ? iLabel : c.length - 1] || '').replace(/^'(?=[=+\-@])/, '');
        mk(parseClockTime(c[iStart]), label, iColor >= 0 ? colorFromLabel(c[iColor]) : null);
      }
      return markers;
    }
    // Audacity: start \t end \t label (spectral lines start with "\")
    for (const l of lines) {
      if (/^\\/.test(l)) continue;
      const c = l.split('\t');
      mk(parseClockTime(c[0]), c.slice(2).join(' ') || c[1] || '', null);
    }
    return markers;
  }
  function colorFromLabel(label) {
    const s = String(label || '').trim();
    if (!s) return null;
    const full = s.startsWith('ResolveColor') ? s : 'ResolveColor' + s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
    return isColor(full) ? full : null;
  }

  const xmlEscape = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

  /** FCPXML 1.9 with markers on a gap clip (importable in Final Cut Pro / Resolve). */
  function markersToFcpxml(markers, fps, { title = 'EDL Markers', relative = true } = {}) {
    const rf = realFps(fps); const nom = nominalFps(fps);
    const frameDur = isNtscRate(fps) ? `1001/${nom * 1000}s` : `1/${nom}s`;
    const toRational = (frames) => (isNtscRate(fps) ? `${frames * 1001}/${nom * 1000}s` : `${frames}/${nom}s`);
    const frames = markers.map((m) => tcToFrames(m.tc, fps)).filter(Number.isFinite);
    const base = relative && frames.length ? Math.min(...frames) : 0;
    const last = frames.length ? Math.max(...frames) - base : 0;
    const total = last + Math.round(rf * 5);
    const lines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE fcpxml>',
      '<fcpxml version="1.9">',
      '  <resources>',
      `    <format id="r1" name="FFVideoFormat1080p${String(fps).replace('.', '')}" frameDuration="${frameDur}" width="1920" height="1080"/>`,
      '  </resources>',
      '  <library>',
      `    <event name="${xmlEscape(title)}">`,
      `      <project name="${xmlEscape(title)}">`,
      `        <sequence format="r1" duration="${toRational(total)}" tcStart="${toRational(base)}" tcFormat="NDF">`,
      '          <spine>',
      `            <gap name="Markers" offset="${toRational(base)}" start="${toRational(base)}" duration="${toRational(total)}">`
    ];
    for (const m of markers) {
      const f = tcToFrames(m.tc, fps);
      if (!Number.isFinite(f)) continue;
      lines.push(`              <marker start="${toRational(f)}" duration="${frameDur}" value="${xmlEscape(cleanMarkerText(m.name) || 'Marker')}"/>`);
    }
    lines.push('            </gap>', '          </spine>', '        </sequence>', '      </project>', '    </event>', '  </library>', '</fcpxml>', '');
    return lines.join('\n');
  }

  /* Ardour session markers ------------------------------------------------ */
  const ARDOUR_TICKS = 282240000; // superclock ticks per second (Ardour ≥ 7)

  /** Uses DOMParser when available (browser), otherwise a conservative regex. */
  function parseArdourMarkers(xml, fps = 25, { includeRanges = false } = {}) {
    const out = { session: 'Ardour', markers: [] };
    const src = String(xml ?? '');
    const sess = src.match(/<Session\b[^>]*\bname="([^"]*)"/);
    if (sess) out.session = decodeXmlAttr(sess[1]);
    const re = /<Location\b([^>]*)\/?>/g;
    let m;
    while ((m = re.exec(src))) {
      const attrs = {};
      m[1].replace(/(\w+)="([^"]*)"/g, (_, k, v) => { attrs[k] = decodeXmlAttr(v); return ''; });
      const flags = String(attrs.flags || '');
      if (/IsSessionRange|IsAutoPunch|IsAutoLoop|IsSkip|IsClockOrigin/i.test(flags)) continue;
      const isRange = !/IsMark/i.test(flags);
      if (isRange && !includeRanges) continue;
      const start = parseArdourPos(attrs.start);
      if (!Number.isFinite(start)) continue;
      out.markers.push({
        tc: secondsToTC(start, fps),
        name: cleanMarkerText(attrs.name || 'Marker') + (isRange ? ' [Range]' : ''),
        color: isRange ? 'ResolveColorPurple' : DEFAULT_COLOR,
        duration: 1
      });
    }
    return out;
  }
  function parseArdourPos(v) {
    const s = String(v ?? '');
    if (/^a-?\d+$/i.test(s)) return Number(s.slice(1)) / ARDOUR_TICKS; // audio time (superclock)
    if (/^\d+$/.test(s)) return Number(s) / 48000; // legacy sample position (assume 48k)
    return NaN;
  }
  function decodeXmlAttr(s) {
    return String(s).replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (all, e) => {
      const map = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
      if (map[e.toLowerCase()]) return map[e.toLowerCase()];
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    });
  }

  /** Inserts markers into an Ardour session XML (keeps existing ones, skips duplicates). */
  function addMarkersToArdour(xml, markers, fps = 25, { locked = false, cue = false } = {}) {
    let src = String(xml ?? '');
    if (!/<Session\b/.test(src)) throw new Error('not an Ardour session');
    const nl = src.includes('\r\n') ? '\r\n' : '\n';
    const ids = []; const existing = new Set();
    src.replace(/<Location\b([^>]*)\/?>/g, (all, attrs) => {
      const id = attrs.match(/\bid="(\d+)"/); if (id) ids.push(Number(id[1]));
      const name = attrs.match(/\bname="([^"]*)"/); const start = attrs.match(/\bstart="([^"]*)"/);
      if (name && start) existing.add(decodeXmlAttr(name[1]) + '|' + start[1]);
      return all;
    });
    let maxId = 0;
    src.replace(/\bid="(\d+)"/g, (all, id) => { maxId = Math.max(maxId, Number(id)); return all; });
    const ctr = src.match(/<Session\b[^>]*\bid-counter="(\d+)"/);
    let next = Math.max(1000, maxId, ctr ? Number(ctr[1]) : 0) + 1;
    const added = [];
    for (const m of markers) {
      const sec = tcToSeconds(m.tc, fps);
      if (!Number.isFinite(sec)) continue;
      const pos = 'a' + Math.round(sec * ARDOUR_TICKS);
      const name = cleanMarkerText(m.name) || 'Marker';
      if (existing.has(name + '|' + pos)) continue;
      existing.add(name + '|' + pos);
      added.push(`    <Location id="${next++}" name="${xmlEscape(name)}" start="${pos}" end="${pos}" flags="IsMark" locked="${locked ? 1 : 0}" timestamp="0" cue="${cue ? 1 : 0}"/>`);
    }
    if (!added.length) return { xml: src, added: 0 };
    if (/<Locations\s*\/>/.test(src)) src = src.replace(/<Locations\s*\/>/, `<Locations>${nl}${added.join(nl)}${nl}  </Locations>`);
    else if (/<\/Locations>/.test(src)) src = src.replace(/<\/Locations>/, `${added.join(nl)}${nl}  </Locations>`);
    else src = src.replace(/(<Session\b[^>]*>)/, `$1${nl}  <Locations>${nl}${added.join(nl)}${nl}  </Locations>`);
    // keep Ardour's global object-id counter ahead of the ids we just used
    if (ctr) src = src.replace(/(<Session\b[^>]*\bid-counter=")(\d+)(")/, (all, a, b, c) => `${a}${next}${c}`);
    return { xml: src, added: added.length };
  }

  /* ------------------------------------------------------------------ */
  /* Minimal ZIP writer (STORE, no compression) – replaces the JSZip CDN */
  /* ------------------------------------------------------------------ */
  let CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        CRC_TABLE[n] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }
  /** files: [{ name, data: string|Uint8Array }] → Uint8Array (zip) */
  function makeZip(files, date = new Date()) {
    const enc = new TextEncoder();
    const dosTime = ((date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)) & 0xffff;
    const dosDate = (((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()) & 0xffff;
    const chunks = []; const central = []; let offset = 0;
    const used = new Set();
    for (const f of files) {
      let name = String(f.name || 'file').replace(/[\\/]+/g, '_');
      while (used.has(name)) name = name.replace(/(\.[^.]*)?$/, (ext) => '_' + (ext || ''));
      used.add(name);
      const nameBytes = enc.encode(name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
      local.setUint16(8, 0, true); local.setUint16(10, dosTime, true); local.setUint16(12, dosDate, true);
      local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
      local.setUint16(26, nameBytes.length, true); local.setUint16(28, 0, true);
      chunks.push(new Uint8Array(local.buffer), nameBytes, data);
      const cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true);
      cd.setUint16(10, 0, true); cd.setUint16(12, dosTime, true); cd.setUint16(14, dosDate, true);
      cd.setUint32(16, crc, true); cd.setUint32(20, data.length, true); cd.setUint32(24, data.length, true);
      cd.setUint16(28, nameBytes.length, true); cd.setUint32(42, offset, true);
      central.push(new Uint8Array(cd.buffer), nameBytes);
      offset += 30 + nameBytes.length + data.length;
    }
    const cdSize = central.reduce((a, c) => a + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    const all = [...chunks, ...central, new Uint8Array(end.buffer)];
    const total = all.reduce((a, c) => a + c.length, 0);
    const outBytes = new Uint8Array(total); let p = 0;
    for (const c of all) { outBytes.set(c, p); p += c.length; }
    return outBytes;
  }

  return Object.freeze({
    COLORS, COLOR_MAP, DEFAULT_COLOR, isColor, colorHex, colorLabel,
    FPS_OPTIONS, parseFps, nominalFps, realFps, isNtscRate, canDropFrame,
    parseTC, isValidTC, tcToFrames, framesToTC, normalizeTC, secondsToFrames, framesToSeconds,
    secondsToTC, tcToSeconds, clockToTC, shiftTC, parseOffset, convertTC, TC_FIND_RE,
    cleanMarkerText, cleanTitle, safeFilename, timestamp,
    parseEDL, buildEDL, sortMarkers,
    markersToAudition, markersToCsv, markersToAudacity, parseLabels, markersToFcpxml,
    parseArdourMarkers, addMarkersToArdour, xmlEscape, csvEscape,
    crc32, makeZip
  });
});
