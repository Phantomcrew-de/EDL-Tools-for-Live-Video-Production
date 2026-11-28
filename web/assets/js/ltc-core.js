/*!
 * EDL Tool Suite – SMPTE LTC encoder / decoder (ST 12-1)
 * Classic script: usable in the main thread (<script>), inside an AudioWorklet
 * (imported as a side-effect module) and in Node (tests).
 * License: GPL-3.0
 */
(function (root) {
  'use strict';

  const SYNC = [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1];

  /* ---------------- frame-rate helpers ---------------- */
  function snapFps(f) {
    const n = Number(f);
    for (const k of [23.976, 29.97, 47.952, 59.94, 119.88]) if (Math.abs(n - k) < 0.01) return k;
    return n;
  }
  function realRate(fps) {
    const f = snapFps(fps); const nom = Math.round(f);
    return Math.abs(f - nom) > 0.001 ? nom * 1000 / 1001 : f;
  }
  /** LTC carries at most 30 frames/s: 48/50/60/120 fps are sent as frame pairs (ST 12-1). */
  function baseFps(fps) {
    let f = snapFps(fps) || 25;
    let div = 1;
    while (Math.round(f) > 30) { f = snapFps(f / 2); div *= 2; }
    return { fps: f, nominal: Math.round(f), real: realRate(f), divider: div };
  }
  function canDrop(fps) { const b = baseFps(fps); return b.nominal === 30 && Math.abs(b.fps - 30) > 0.001; }

  /* ---------------- frame number <-> h:m:s:f ---------------- */
  function framesPerDay(nom, df) { return df ? (nom * 600 - 18) * 6 * 24 : nom * 86400; }
  function framesToParts(n, nom, df) {
    const perDay = framesPerDay(nom, df);
    n = ((Math.floor(n) % perDay) + perDay) % perDay;
    if (df) {
      const per10 = nom * 600 - 18; const perMin = nom * 60 - 2;
      const d = Math.floor(n / per10); const m = n % per10;
      n += 18 * d + (m > 2 ? 2 * Math.floor((m - 2) / perMin) : 0);
    }
    const f = n % nom; const ts = Math.floor(n / nom);
    return { h: Math.floor(ts / 3600), m: Math.floor(ts / 60) % 60, s: ts % 60, f };
  }
  function partsToFrames(p, nom, df) {
    let n = ((p.h * 60 + p.m) * 60 + p.s) * nom + p.f;
    if (df) { const tm = p.h * 60 + p.m; n -= 2 * (tm - Math.floor(tm / 10)); }
    return n;
  }
  const pad = (v) => String(v).padStart(2, '0');
  function partsToString(p, df) { return `${pad(p.h)}:${pad(p.m)}:${pad(p.s)}${df ? ';' : ':'}${pad(p.f)}`; }

  /* ---------------- bit layout ---------------- */
  const UB = [[4, 5, 6, 7], [12, 13, 14, 15], [20, 21, 22, 23], [28, 29, 30, 31], [36, 37, 38, 39], [44, 45, 46, 47], [52, 53, 54, 55], [60, 61, 62, 63]];
  function flagIdx(nom) {
    // 25-frame family: 27=BGF0, 43=BGF2, 59=polarity ; 24/30: 27=polarity, 43=BGF0, 59=BGF2 ; 58=BGF1 always
    return nom === 25 ? { bgf0: 27, bgf1: 58, bgf2: 43, pol: 59 } : { bgf0: 43, bgf1: 58, bgf2: 59, pol: 27 };
  }
  function setNibble(bits, idx, v) { for (let i = 0; i < 4; i++) bits[idx[i]] = (v >> i) & 1; }
  function getNibble(bits, idx) { let v = 0; for (let i = 0; i < 4; i++) v |= (bits[idx[i]] & 1) << i; return v; }
  function setBcd(bits, value, units, tens) {
    const u = value % 10; const t = Math.floor(value / 10);
    for (let i = 0; i < units.length; i++) bits[units[i]] = (u >> i) & 1;
    for (let i = 0; i < tens.length; i++) bits[tens[i]] = (t >> i) & 1;
  }
  function getBcd(bits, units, tens) {
    let u = 0; let t = 0;
    for (let i = 0; i < units.length; i++) u |= (bits[units[i]] & 1) << i;
    for (let i = 0; i < tens.length; i++) t |= (bits[tens[i]] & 1) << i;
    return t * 10 + u;
  }

  /** Time-zone code (15-minute steps, two's complement in 6 bits) – mirrored by the decoder. */
  function tzEncode(hours) { return Math.round(hours * 4) & 0x3f; }
  function tzDecode(code) { const v = code & 0x3f; return (v & 0x20 ? v - 0x40 : v) / 4; }

  /**
   * Builds the 80 bits of one LTC frame.
   * opts: { nom, df, cf, clockFlag, ub: { mode:'off'|'date'|'sceneTake'|'custom', hex, scene, take, date:{d,m,y}, tz } }
   */
  function buildFrameBits(parts, opts) {
    const bits = new Uint8Array(80);
    const nom = opts.nom;
    setBcd(bits, parts.f, [0, 1, 2, 3], [8, 9]);
    setBcd(bits, parts.s, [16, 17, 18, 19], [24, 25, 26]);
    setBcd(bits, parts.m, [32, 33, 34, 35], [40, 41, 42]);
    setBcd(bits, parts.h, [48, 49, 50, 51], [56, 57]);
    bits[10] = opts.df ? 1 : 0;
    bits[11] = opts.cf ? 1 : 0;
    const fi = flagIdx(nom);
    const ub = opts.ub || { mode: 'off' };
    if (ub.mode === 'custom') {
      const hex = String(ub.hex || '').toUpperCase().replace(/[^0-9A-F]/g, '').padEnd(8, '0').slice(0, 8);
      for (let i = 0; i < 8; i++) setNibble(bits, UB[i], parseInt(hex[i], 16) || 0);
    } else if (ub.mode === 'sceneTake') {
      const sc = Math.max(0, Math.min(999, ub.scene | 0)); const tk = Math.max(0, Math.min(999, ub.take | 0));
      [Math.floor(sc / 100), Math.floor(sc / 10) % 10, sc % 10, Math.floor(tk / 100), Math.floor(tk / 10) % 10, tk % 10]
        .forEach((v, i) => setNibble(bits, UB[i], v));
    } else if (ub.mode === 'date' && ub.date) {
      const { d, m, y } = ub.date;
      [d % 10, Math.floor(d / 10), m % 10, Math.floor(m / 10), y % 10, Math.floor(y / 10) % 10].forEach((v, i) => setNibble(bits, UB[i], v));
      const tz = tzEncode(ub.tz || 0);
      setNibble(bits, UB[6], tz & 0x0f);
      setNibble(bits, UB[7], (tz >> 4) & 0x03);
      bits[fi.bgf2] = 1; // SMPTE 309M: date + time zone
    }
    bits[fi.bgf1] = opts.clockFlag ? 1 : 0;
    for (let i = 0; i < 16; i++) bits[64 + i] = SYNC[i];
    // polarity correction: total number of zeros in the frame must be even
    bits[fi.pol] = 0;
    let zeros = 0; for (let i = 0; i < 80; i++) if (!bits[i]) zeros++;
    if (zeros % 2) bits[fi.pol] = 1;
    return bits;
  }

  /* ================================================================== */
  /* Encoder                                                             */
  /* ================================================================== */
  class Encoder {
    constructor(sampleRate) {
      this.sampleRate = sampleRate;
      this.level = 0.5;            // ~ -6 dBFS peak
      this.lvl = 1;                // current polarity
      this.smooth = 0;             // rise-time shaping (~25 µs)
      this.bitPos = 0;
      this.bitIndex = 0;
      this.midDone = false;
      this.running = false;
      this.frame = 0;
      this.framesSinceSync = 0;
      this.configure({});
    }

    configure(c) {
      this.cfg = Object.assign({
        fps: 25, df: false, cf: false, source: 'clock', tz: 'local', tzHours: 0, msOffset: 0,
        sync: 's1', ub: { mode: 'off' }, startTC: null, level: 0.5
      }, this.cfg || {}, c);
      const b = baseFps(this.cfg.fps);
      this.base = b;
      this.df = !!this.cfg.df && canDrop(this.cfg.fps);
      this.inc = (b.real * 80) / this.sampleRate;
      this.level = Math.max(0.05, Math.min(1, Number(this.cfg.level) || 0.5));
      this.syncEvery = { frame: 1, 's0.25': Math.max(1, Math.round(b.real / 4)), 's0.5': Math.max(1, Math.round(b.real / 2)), s1: Math.max(1, Math.round(b.real)), off: Infinity }[this.cfg.sync] ?? Math.round(b.real);
    }

    /** UTC offset in minutes for "now" (local zone incl. DST when tz === 'local'). */
    offsetMinutes(nowMs) {
      if (this.cfg.tz === 'local') return -new Date(nowMs).getTimezoneOffset();
      return Math.round((Number(this.cfg.tzHours) || 0) * 60);
    }

    clockFrame(nowMs) {
      const off = this.offsetMinutes(nowMs) * 60000 + (Number(this.cfg.msOffset) || 0);
      let ms = (nowMs + off) % 86400000; if (ms < 0) ms += 86400000;
      const nom = this.base.nominal;
      if (this.df || Math.abs(this.base.real - nom) < 0.001) return Math.floor((ms / 1000) * this.base.real + 1e-6);
      // NTSC rate without drop-frame: label wall-clock seconds, drop surplus frames at resync
      return Math.floor(ms / 1000) * nom + Math.min(nom - 1, Math.floor(((ms % 1000) / 1000) * nom));
    }

    dateFor(nowMs) {
      const d = new Date(nowMs + this.offsetMinutes(nowMs) * 60000 + (Number(this.cfg.msOffset) || 0));
      return { d: d.getUTCDate(), m: d.getUTCMonth() + 1, y: d.getUTCFullYear() % 100 };
    }

    start(nowMs) {
      if (this.cfg.source === 'clock' || !this.cfg.startTC) this.frame = this.clockFrame(nowMs);
      else this.frame = partsToFrames(this.cfg.startTC, this.base.nominal, this.df);
      this.framesSinceSync = 0;
      this.bitIndex = 0; this.bitPos = 0; this.midDone = false;
      this.loadFrame(nowMs);
      this.running = true;
    }
    stop() { this.running = false; }

    loadFrame(nowMs) {
      this.parts = framesToParts(this.frame, this.base.nominal, this.df);
      const ub = Object.assign({}, this.cfg.ub);
      if (ub.mode === 'date') {
        ub.date = this.dateFor(nowMs);
        ub.tz = this.offsetMinutes(nowMs) / 60;
      }
      this.bits = buildFrameBits(this.parts, {
        nom: this.base.nominal, df: this.df, cf: !!this.cfg.cf, clockFlag: this.cfg.source === 'clock', ub
      });
    }

    nextFrame(nowMs) {
      this.frame += 1;
      if (this.cfg.source === 'clock' && ++this.framesSinceSync >= this.syncEvery) {
        this.framesSinceSync = 0;
        const target = this.clockFrame(nowMs);
        const perDay = framesPerDay(this.base.nominal, this.df);
        let diff = ((target - this.frame) % perDay + perDay) % perDay;
        if (diff > perDay / 2) diff -= perDay;
        if (diff !== 0) this.frame = target;
      }
      this.loadFrame(nowMs);
    }

    get timecode() { return this.parts ? partsToString(this.parts, this.df) : '--:--:--:--'; }

    /**
     * Renders samples. out: Float32Array for the LTC signal (mono). blockStartMs: wall-clock
     * time of the first sample (used for clock sync at frame boundaries).
     */
    render(out, blockStartMs) {
      const n = out.length;
      if (!this.running) { out.fill(0); this.smooth = 0; return; }
      const msPerSample = 1000 / this.sampleRate;
      for (let i = 0; i < n; i++) {
        const bit = this.bits[this.bitIndex];
        this.bitPos += this.inc;
        if (bit && !this.midDone && this.bitPos >= 0.5) { this.lvl = -this.lvl; this.midDone = true; }
        if (this.bitPos >= 1) {
          this.bitPos -= 1; this.lvl = -this.lvl; this.midDone = false;
          if (++this.bitIndex >= 80) { this.bitIndex = 0; this.nextFrame(blockStartMs + i * msPerSample); }
        }
        this.smooth += (this.lvl * this.level - this.smooth) * 0.55;
        out[i] = this.smooth;
      }
    }
  }

  /* ================================================================== */
  /* Decoder                                                             */
  /* ================================================================== */
  class Decoder {
    constructor(sampleRate) {
      this.sampleRate = sampleRate;
      this.reset();
    }
    reset() {
      this.peak = 0;
      this.state = 0;
      this.since = 0;
      this.bitLen = this.sampleRate / 2000; // initial guess: 25 fps
      this.pendingShort = false;
      this.shift = new Uint8Array(80);
      this.bitCount = 0;
      this.sampleClock = 0;
      this.frameTimes = [];
      this.lastFrame = null;
      this.framesDecoded = 0;
      this.signal = 0;
    }

    /** Feeds mono samples. Calls onFrame(frame) for every decoded frame. */
    process(buf, onFrame) {
      const sr = this.sampleRate;
      const decay = Math.exp(-1 / (sr * 0.25));
      for (let i = 0; i < buf.length; i++) {
        const x = buf[i];
        const ax = x < 0 ? -x : x;
        this.peak = ax > this.peak ? ax : this.peak * decay;
        this.signal = this.peak;
        const thr = Math.max(0.004, this.peak * 0.25);
        this.since++;
        let flip = 0;
        if (this.state <= 0 && x > thr) flip = 1;
        else if (this.state >= 0 && x < -thr) flip = -1;
        if (!flip) continue;
        const interval = this.since;
        this.since = 0;
        const first = this.state === 0;
        this.state = flip;
        if (first) continue;
        this.edge(interval, this.sampleClock + i, onFrame);
      }
      this.sampleClock += buf.length;
    }

    edge(interval, sampleIndex, onFrame) {
      const L = this.bitLen;
      if (interval > L * 2.2 || interval < L * 0.25) { // garbage or silence → resync
        this.pendingShort = false;
        return;
      }
      if (interval < L * 0.75) {
        if (this.pendingShort) {
          this.pendingShort = false;
          this.bitLen = L * 0.92 + (interval + this.lastShort) * 0.08;
          this.pushBit(1, sampleIndex, onFrame);
        } else { this.pendingShort = true; this.lastShort = interval; }
      } else {
        this.pendingShort = false;
        this.bitLen = L * 0.92 + interval * 0.08;
        this.pushBit(0, sampleIndex, onFrame);
      }
      // keep lock range sane (≈ 22 – 32 fps base rate at any sample rate)
      const min = this.sampleRate / (32.5 * 80); const max = this.sampleRate / (22 * 80);
      if (this.bitLen < min) this.bitLen = min; else if (this.bitLen > max) this.bitLen = max;
    }

    pushBit(bit, sampleIndex, onFrame) {
      this.shift.copyWithin(0, 1);
      this.shift[79] = bit;
      this.bitCount++;
      if (this.bitCount < 80) return;
      for (let i = 0; i < 16; i++) if (this.shift[64 + i] !== SYNC[i]) return;
      const fr = this.decodeFrame(this.shift);
      if (!fr) return;
      fr.sampleIndex = sampleIndex;
      fr.time = sampleIndex / this.sampleRate;
      this.trackRate(fr.time);
      fr.fps = this.fps;
      this.lastFrame = fr;
      this.framesDecoded++;
      if (onFrame) onFrame(fr);
    }

    decodeFrame(bits) {
      const f = getBcd(bits, [0, 1, 2, 3], [8, 9]);
      const s = getBcd(bits, [16, 17, 18, 19], [24, 25, 26]);
      const m = getBcd(bits, [32, 33, 34, 35], [40, 41, 42]);
      const h = getBcd(bits, [48, 49, 50, 51], [56, 57]);
      if (f > 29 || s > 59 || m > 59 || h > 23) return null;
      const df = !!bits[10];
      const ub = UB.map((idx) => getNibble(bits, idx));
      // flags depend on the frame family; guess from measured rate (25 vs 24/30)
      const nom = this.fps ? Math.round(this.fps) : 25;
      const fi = flagIdx(nom === 25 ? 25 : 30);
      const bgf0 = bits[fi.bgf0]; const bgf1 = bits[fi.bgf1]; const bgf2 = bits[fi.bgf2];
      const fr = { h, m, s, f, df, cf: !!bits[11], ub, bgf0, bgf1, bgf2 };
      fr.tc = partsToString(fr, df);
      fr.ubHex = ub.map((v) => v.toString(16).toUpperCase()).join('');
      if (bgf2 && !bgf0) {
        const d = ub[1] * 10 + ub[0]; const mo = ub[3] * 10 + ub[2]; const y = ub[5] * 10 + ub[4];
        if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) fr.date = { d, m: mo, y: 2000 + y, tz: tzDecode(ub[6] | ((ub[7] & 3) << 4)) };
      }
      return fr;
    }

    trackRate(t) {
      const ft = this.frameTimes;
      ft.push(t);
      while (ft.length > 2 && t - ft[0] > 3) ft.shift();
      if (ft.length >= 10) {
        const measured = (ft.length - 1) / (t - ft[0]);
        let best = null;
        for (const k of [23.976, 24, 25, 29.97, 30]) {
          const d = Math.abs(realRate(k) - measured);
          if (!best || d < best.d) best = { k, d };
        }
        this.measuredFps = measured;
        this.fps = best.d < 0.6 ? best.k : Math.round(measured * 100) / 100;
      }
    }

    /** Frame number (within day) of the last decoded frame. */
    static frameNumber(fr, fps) {
      const b = baseFps(fps || 25);
      return partsToFrames(fr, b.nominal, fr.df && b.nominal === 30);
    }
  }

  const api = { Encoder, Decoder, baseFps, realRate, canDrop, framesToParts, partsToFrames, partsToString, buildFrameBits, tzEncode, tzDecode, framesPerDay };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LTC = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
