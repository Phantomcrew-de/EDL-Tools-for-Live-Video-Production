'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../web/assets/js/edl-core.js');

test('timecode parse / frames round-trip (NDF)', () => {
  for (const fps of [24, 25, 30, 50, 60]) {
    for (const n of [0, 1, fps - 1, fps, 3599 * fps, 86400 * fps - 1]) {
      const tc = E.framesToTC(n, fps);
      assert.equal(E.tcToFrames(tc, fps), n, `${fps} ${n} ${tc}`);
    }
  }
  assert.equal(E.parseTC('10:00:00:25', 25), null, 'frame 25 invalid at 25 fps');
  assert.equal(E.parseTC('24:00:00:00', 25), null);
  assert.ok(E.parseTC('01:02:03:04', 25));
});

test('drop-frame 29.97 conversions match SMPTE reference points', () => {
  const fps = 29.97;
  assert.equal(E.framesToTC(1800, fps, { dropFrame: true }), '00:01:00;02');
  assert.equal(E.framesToTC(17982, fps, { dropFrame: true }), '00:10:00;00');
  assert.equal(E.tcToFrames('00:01:00;02', fps, true), 1800);
  assert.equal(E.tcToFrames('01:00:00;00', fps, true), 107892);
  for (let n = 0; n < 200000; n += 997) {
    assert.equal(E.tcToFrames(E.framesToTC(n, fps, { dropFrame: true }), fps, true), n);
  }
});

test('clockToTC never produces frame == fps (old rounding bug)', () => {
  const d = new Date(Date.UTC(2026, 0, 1, 12, 0, 0, 999));
  assert.equal(E.clockToTC(d, 25, 0), '12:00:00:24');
  assert.equal(E.clockToTC(d, 25, 1), '13:00:00:24');
  assert.equal(E.clockToTC(d, 25, -13), '23:00:00:24');
});

test('offset parsing and shifting with 24h wrap', () => {
  assert.equal(E.parseOffset('-00:00:01:00', 25), -25);
  assert.equal(E.parseOffset('+10', 25), 10);
  assert.ok(Number.isNaN(E.parseOffset('00:00:00:30', 25)));
  assert.equal(E.shiftTC('00:00:00:10', -20, 25), '23:59:59:15');
  assert.equal(E.shiftTC('00:00:00:10', -20, 25, { wrap: false }), '00:00:00:00');
});

test('EDL build → parse round-trip keeps colours, text and order', () => {
  const markers = [
    { tc: '10:00:00:00', color: 'ResolveColorRed', name: 'Start' },
    { tc: '10:00:05:12', color: 'ResolveColorGreen', name: 'Pipe | inside\nnewline' },
    { tc: 'garbage', color: 'ResolveColorBlue', name: 'dropped' }
  ];
  const text = E.buildEDL({ title: 'Test "Show"', markers, fps: 25 });
  assert.match(text, /^TITLE: Test "Show"\nFCM: NON-DROP FRAME\n\n001  001      V     C        10:00:00:00 10:00:00:00 10:00:00:00 10:00:00:00  \n \|C:ResolveColorRed \|M:Start \|D:1/);
  const p = E.parseEDL(text);
  assert.equal(p.title, 'Test "Show"');
  assert.equal(p.markers.length, 2);
  assert.equal(p.markers[1].name, 'Pipe / inside newline');
  assert.equal(p.markers[1].color, 'ResolveColorGreen');
});

test('parses real Resolve export, Avid LOC lines and unknown colours', () => {
  const resolve = [
    'TITLE: Timeline 1', 'FCM: NON-DROP FRAME', '',
    '001  001      V     C        01:00:03:10 01:00:03:11 01:00:03:10 01:00:03:11  ',
    ' |C:ResolveColorBlue |M:Marker 1 |D:1', '',
    '002  001      V     C        01:00:07:00 01:00:07:01 01:00:07:00 01:00:07:01  ',
    '* FROM CLIP NAME: A001.mov',
    ' |C:ResolveColorEvil<script> |M:Second |D:25', '',
    '* LOC: 01:00:09:00 RED     avid locator'
  ].join('\r\n');
  const p = E.parseEDL(resolve);
  assert.equal(p.markers.length, 3);
  assert.equal(p.markers[0].recOut, '01:00:03:11');
  assert.equal(p.markers[1].color, 'ResolveColorBlue', 'unknown colour falls back');
  assert.equal(p.markers[1].duration, 25);
  assert.deepEqual(p.markers[1].notes, ['* FROM CLIP NAME: A001.mov']);
  assert.equal(p.markers[2].color, 'ResolveColorRed');
  assert.equal(p.markers[2].name, 'avid locator');
});

test('label formats round-trip', () => {
  const m = [{ tc: '00:00:10:00', name: '=cmd|evil', color: 'ResolveColorRed' }, { tc: '00:01:00:12', name: 'B, "quoted"', color: 'ResolveColorBlue' }];
  const csv = E.markersToCsv(m, 25);
  assert.match(csv, /"'=cmd\/evil"/, 'CSV formula injection neutralised');
  const back = E.parseLabels(csv, 25);
  assert.equal(back.length, 2);
  assert.equal(back[0].tc, '00:00:10:00');
  assert.equal(back[0].color, 'ResolveColorRed');
  assert.equal(back[1].name, 'B, "quoted"');
  const aud = E.parseLabels(E.markersToAudacity(m, 25), 25);
  assert.equal(aud[1].tc, '00:01:00:12');
  const adt = E.parseLabels(E.markersToAudition(m, 25), 25);
  assert.equal(adt[1].tc, '00:01:00:12');
  const xml = E.markersToFcpxml(m, 25);
  assert.match(xml, /value="B, &quot;quoted&quot;"/);
});

test('Ardour import/export keeps id counter ahead and escapes names', () => {
  const session = '<?xml version="1.0"?>\n<Session name="Gig" id-counter="5000">\n  <Locations>\n    <Location id="12" name="session" start="a0" end="a99" flags="IsSessionRange"/>\n  </Locations>\n</Session>\n';
  const { xml, added } = E.addMarkersToArdour(session, [{ tc: '00:00:01:00', name: 'A <b>&' }], 25);
  assert.equal(added, 1);
  assert.match(xml, /name="A &lt;b&gt;&amp;" start="a282240000"/);
  assert.match(xml, /id-counter="5002"/);
  const back = E.parseArdourMarkers(xml, 25);
  assert.equal(back.session, 'Gig');
  assert.deepEqual(back.markers.map((x) => [x.tc, x.name]), [['00:00:01:00', 'A <b>&']]);
});

test('zip writer produces a valid archive structure', () => {
  const z = E.makeZip([{ name: 'a.txt', data: 'hello' }, { name: 'a.txt', data: 'x' }]);
  const dv = new DataView(z.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50);
  assert.equal(dv.getUint32(z.length - 22, true), 0x06054b50);
  assert.equal(dv.getUint16(z.length - 22 + 10, true), 2);
  assert.equal(E.crc32(new TextEncoder().encode('hello')), 0x3610a686);
});

test('safe filenames', () => {
  assert.equal(E.safeFilename('Über Show: Teil 1/2'), 'Ueber_Show_Teil_1_2');
  assert.equal(E.safeFilename('con'), '_con');
  assert.equal(E.safeFilename('../../etc/passwd'), 'etc_passwd');
  assert.equal(E.safeFilename(''), 'export');
});
