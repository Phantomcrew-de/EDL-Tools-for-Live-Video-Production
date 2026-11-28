/*!
 * EDL Tool Suite – AudioWorklet processors for LTC generation and decoding.
 * Runs on the real-time audio thread → no UI jank, sample-accurate timing.
 */
import './ltc-core.js';

const { Encoder, Decoder } = globalThis.LTC;

class LtcGenerator extends AudioWorkletProcessor {
  constructor() {
    super();
    this.enc = new Encoder(sampleRate);
    this.mode = 'ch1';
    this.mono = new Float32Array(128);
    this.lastPost = 0;
    this.port.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === 'config') { this.enc.configure(m.config || {}); if (m.config && m.config.out) this.mode = m.config.out; }
      if (m.type === 'start') { this.enc.configure(m.config || {}); this.mode = (m.config && m.config.out) || this.mode; this.enc.start(Date.now()); }
      if (m.type === 'resync') this.enc.start(Date.now());
      if (m.type === 'stop') this.enc.stop();
    };
  }
  process(_inputs, outputs) {
    const out = outputs[0];
    const n = out[0].length;
    if (this.mono.length !== n) this.mono = new Float32Array(n);
    // Date.now() ≈ time this block is rendered; add output latency compensation via msOffset in UI.
    this.enc.render(this.mono, Date.now());
    const L = out[0]; const R = out[1] || null;
    for (let i = 0; i < n; i++) {
      const s = this.mono[i];
      switch (this.mode) {
        case 'ch2': L[i] = 0; if (R) R[i] = s; break;
        case 'both': L[i] = s; if (R) R[i] = s; break;
        case 'bothInv': L[i] = s; if (R) R[i] = -s; break;
        default: L[i] = s; if (R) R[i] = 0;
      }
    }
    if (currentTime - this.lastPost > 0.05) {
      this.lastPost = currentTime;
      this.port.postMessage({ type: 'tc', tc: this.enc.timecode, running: this.enc.running });
    }
    return true;
  }
}

class LtcReader extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.dec = new Decoder(sampleRate);
    this.channel = (options && options.processorOptions && options.processorOptions.channel) || 'sum';
    this.mono = new Float32Array(128);
    this.lastLevelPost = 0;
    this.port.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === 'channel') this.channel = m.channel;
      if (m.type === 'reset') this.dec.reset();
    };
  }
  process(inputs) {
    const inp = inputs[0];
    if (!inp || !inp.length) return true;
    const L = inp[0]; const R = inp[1] || inp[0];
    const n = L.length;
    if (this.mono.length !== n) this.mono = new Float32Array(n);
    const mode = this.channel;
    for (let i = 0; i < n; i++) {
      this.mono[i] = mode === 'L' ? L[i] : mode === 'R' ? R[i] : mode === 'diff' ? (L[i] - R[i]) * 0.5 : (L[i] + R[i]) * 0.5;
    }
    const blockStartSample = this.dec.sampleClock;
    const nowMs = Date.now();
    this.dec.process(this.mono, (fr) => {
      const age = (blockStartSample + n - fr.sampleIndex) / sampleRate; // seconds since frame end, within this block
      this.port.postMessage({ type: 'frame', frame: fr, wallMs: nowMs - age * 1000, audioTime: fr.sampleIndex / sampleRate });
    });
    if (currentTime - this.lastLevelPost > 0.1) {
      this.lastLevelPost = currentTime;
      this.port.postMessage({ type: 'level', peak: this.dec.signal, fps: this.dec.fps || null });
    }
    return true;
  }
}

registerProcessor('ltc-generator', LtcGenerator);
registerProcessor('ltc-reader', LtcReader);
