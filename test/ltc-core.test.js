'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const LTC = require('../web/assets/js/ltc-core.js');

function roundTrip({ fps, df = false, sr = 48000, seconds = 1.2, ub = { mode: 'off' }, start = { h: 10, m: 9, s: 59, f: 0 }, noise = 0, invert = false }) {
  const enc = new LTC.Encoder(sr);
  enc.configure({ fps, df, source: 'free', startTC: start, ub });
  enc.start(Date.UTC(2026, 10, 28, 12));
  const dec = new LTC.Decoder(sr);
  const frames = [];
  const block = new Float32Array(128);
  const total = Math.ceil((seconds * sr) / 128);
  let rnd = 1;
  for (let b = 0; b < total; b++) {
    enc.render(block, Date.UTC(2026, 10, 28, 12) + (b * 128 * 1000) / sr);
    if (noise || invert) for (let i = 0; i < block.length; i++) {
      rnd = (rnd * 16807) % 2147483647;
      block[i] = (invert ? -block[i] : block[i]) + ((rnd / 2147483647) - 0.5) * noise;
    }
    dec.process(block, (f) => frames.push(f));
  }
  return { frames, dec };
}

for (const fps of [23.976, 24, 25, 29.97, 30]) {
  test(`encoder → decoder round-trip @ ${fps} fps`, () => {
    const { frames, dec } = roundTrip({ fps, seconds: 1.5 });
    assert.ok(frames.length >= Math.floor(fps) - 3, `decoded ${frames.length} frames`);
    // consecutive frames must increase by exactly one
    const nom = Math.round(fps);
    for (let i = 1; i < frames.length; i++) {
      const a = LTC.partsToFrames(frames[i - 1], nom, false);
      const b = LTC.partsToFrames(frames[i], nom, false);
      assert.equal(b - a, 1, `${frames[i - 1].tc} -> ${frames[i].tc}`);
    }
    assert.equal(dec.fps, fps, `rate detection (${dec.measuredFps})`);
  });
}

test('drop-frame flag and numbering @ 29.97 DF across minute boundary', () => {
  const { frames } = roundTrip({ fps: 29.97, df: true, start: { h: 0, m: 0, s: 59, f: 20 }, seconds: 1 });
  assert.ok(frames.every((f) => f.df));
  const tcs = frames.map((f) => f.tc);
  assert.ok(tcs.includes('00:00:59;29'));
  assert.ok(tcs.includes('00:01:00;02'), 'frames 00 and 01 are dropped');
  assert.ok(!tcs.includes('00:01:00;00'));
});

test('50 fps is carried as 25 fps frame pairs', () => {
  assert.deepEqual(LTC.baseFps(50).nominal, 25);
  assert.deepEqual(LTC.baseFps(59.94).fps, 29.97);
  const { frames } = roundTrip({ fps: 50, seconds: 0.6 });
  assert.ok(frames.length > 10);
});

test('user bits: date + time zone, scene/take, custom hex', () => {
  const d = roundTrip({ fps: 25, ub: { mode: 'date' }, seconds: 0.3 }).frames.pop();
  assert.ok(d.date, 'date decoded');
  assert.equal(d.date.y, 2026);
  const st = roundTrip({ fps: 25, ub: { mode: 'sceneTake', scene: 12, take: 3 }, seconds: 0.3 }).frames.pop();
  assert.equal(st.ubHex, '01200300');
  const hx = roundTrip({ fps: 30, ub: { mode: 'custom', hex: 'C0FFEE12' }, seconds: 0.3 }).frames.pop();
  assert.equal(hx.ubHex, 'C0FFEE12');
  assert.equal(LTC.tzDecode(LTC.tzEncode(-5.5)), -5.5);
});

test('decoder tolerates noise and inverted polarity', () => {
  const { frames } = roundTrip({ fps: 25, noise: 0.15, invert: true, seconds: 1 });
  assert.ok(frames.length >= 20, `decoded ${frames.length}`);
});

test('polarity bit keeps an even number of zeros', () => {
  for (const nom of [24, 25, 30]) {
    const bits = LTC.buildFrameBits({ h: 12, m: 34, s: 56, f: 7 }, { nom, ub: { mode: 'custom', hex: '12345678' } });
    let zeros = 0; for (const b of bits) if (!b) zeros++;
    assert.equal(zeros % 2, 0);
  }
});
