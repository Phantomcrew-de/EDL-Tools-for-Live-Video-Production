#!/usr/bin/env node
/**
 * End-to-end flows across the suite (Playwright):
 *   node test/e2e.mjs [baseUrl] [videoFile]
 */
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const base = process.argv[2] || 'http://127.0.0.1:8787/';
const video = process.argv[3] || null;
const tmp = mkdtempSync(join(tmpdir(), 'edl-e2e-'));
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'de-DE', acceptDownloads: true });
const errors = [];
ctx.on('page', (p) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
});
const page = await ctx.newPage();
const step = (name) => console.log('▸ ' + name);

async function grabDownload(frameOrPage, selector) {
  const [dl] = await Promise.all([page.waitForEvent('download'), frameOrPage.click(selector)]);
  const path = join(tmp, dl.suggestedFilename());
  await dl.saveAs(path);
  return { name: dl.suggestedFilename(), text: readFileSync(path, 'utf8') };
}

/* ---------- Live: markers via button + hotkeys, export ---------- */
step('live: set markers and export');
await page.goto(base + 'app.html#live');
const live = page.frameLocator('iframe[title="EDL Live"]');
await live.locator('#project-title').fill('Test Show <script>');
await live.locator('#project-title').press('Enter');
await live.locator('.marker-btn', { hasText: 'Start' }).click();
await live.locator('.marker-btn', { hasText: 'Schnitt' }).click();
await live.locator('body').press('8'); // 8th button = Fehler
await live.locator('.marker-btn', { hasText: 'Kommentar' }).click();
await live.locator('dialog[open] input').fill('Pipe | test');
await live.locator('dialog[open] button[type=submit]').click();
await page.waitForTimeout(200);
assert.equal(await live.locator('#marker-list .mrow').count(), 4);
const liveFrame = page.frames().find((f) => f.url().includes('tools/live.html'));
const edl = await grabDownload(liveFrame, '#btn-download');
assert.match(edl.name, /_Test_Show_script\.edl$/);
assert.match(edl.text, /\|C:ResolveColorYellow \|M:Start \|D:1/);
assert.match(edl.text, /\|M:Pipe \/ test/);
assert.equal((edl.text.match(/^\d{3}  /gm) || []).length, 4);
writeFileSync(join(tmp, 'live.edl'), edl.text);

/* ---------- Working file bar: other tabs load the file only via "Continue in" ---------- */
const fileBar = page.locator('#ws-bar');
const tabOf = (name) => page.frames().find((f) => f.url().includes(`tools/${name}.html`));
const firstTc = async (fr) => fr.locator('#rows tr').first().locator('input.input--mono').inputValue();
const ed = page.frameLocator('iframe[title="EDL Editor"]');
const jump = (tool) => fileBar.locator('.ws-jump-btn', { hasText: tool }).click();

step('file bar shows the live project');
await page.waitForTimeout(300);
assert.match(await fileBar.textContent(), /Test Show/);
assert.match(await fileBar.textContent(), /4 Marker/);

step('switching tabs does NOT load the file');
await page.locator('[data-tool=editor]').click();
await page.waitForTimeout(500);
assert.equal(await ed.locator('#open-card').isVisible(), true, 'editor stays empty without "Continue in"');

step('"Continue in Editor" loads it; edits do not flow back into Live');
await jump('Editor');
await ed.locator('#rows tr').first().waitFor();
assert.equal(await ed.locator('#rows tr').count(), 4);
const tc0 = await firstTc(ed);
await ed.locator('#offset').fill('+00:00:01:00');
await ed.locator('#apply-offset').click();
await page.waitForTimeout(400);
const tc1 = await firstTc(ed);
assert.notEqual(tc0, tc1);
assert.match(await fileBar.textContent(), /Editor/);
await page.locator('[data-tool=live]').click();
await page.waitForTimeout(300);
const liveTcs = await live.locator('#marker-list .mrow-tc').evaluateAll((els) => els.map((e) => e.value));
assert.ok(!liveTcs.includes(tc1) && liveTcs.includes(tc0), 'live project unchanged');

step('undo + recolour in editor');
await page.locator('[data-tool=editor]').click();
await ed.locator('#undo').click();
assert.equal(await firstTc(ed), tc0);
await ed.locator('.editor-chip').first().click();
await ed.locator('.palette .swatch[title="Mint"]').click();
assert.equal(await ed.locator('.editor-chip', { hasText: 'Mint' }).count(), 1);
await page.waitForTimeout(300);

if (video) {
  step('player: tab alone stays empty, "Continue in Player" loads the file');
  await page.locator('[data-tool=player]').click();
  await page.waitForTimeout(500);
  const pf = tabOf('player');
  assert.equal(await pf.locator('#list .mrow').count(), 0);
  await jump('Player');
  await page.waitForTimeout(300);
  assert.equal(await pf.locator('#list .mrow').count(), 4);
  await pf.setInputFiles('#file-input', video);
  await pf.waitForSelector('#video:not([hidden])');
  await pf.fill('#start-tc', tc0); await pf.press('#start-tc', 'Enter');
  await pf.evaluate(() => { const v = document.querySelector('#video'); v.currentTime = 2; });
  await page.waitForTimeout(300);
  await pf.fill('#comment', 'Look here');
  await pf.press('#comment', 'Enter');
  await page.waitForTimeout(400);
  assert.equal(await pf.locator('#list .mrow').count(), 5);
  assert.match(await fileBar.textContent(), /5 Marker/);
  await page.locator('[data-tool=editor]').click();
  await page.waitForTimeout(300);
  assert.equal(await ed.locator('#rows tr').count(), 4, 'editor not updated without "Continue in"');
  await jump('Editor');
  await page.waitForTimeout(300);
  assert.equal(await ed.locator('#rows tr').count(), 5);
  assert.equal(await ed.locator('#rows input[value="Look here"]').count(), 1);
}
const nExpected = video ? 5 : 4;

step('converter gets the file via "Continue in"');
await page.locator('[data-tool=convert]').click();
await page.waitForTimeout(500);
const cv = tabOf('convert');
assert.equal(await cv.locator('.convert-row.is-ws').count(), 0);
await jump('Konverter');
await page.waitForTimeout(300);
assert.equal(await cv.locator('.convert-row.is-ws').count(), 1);
await cv.selectOption('#target', 'audacity');
await cv.fill('#start', '00:00:00:00');
let out = await grabDownload(cv, '#run');
assert.match(out.name, /_Audacity\.txt$/);
assert.equal(out.text.trim().split('\n').length, nExpected);
await cv.setInputFiles('#files', join(tmp, 'live.edl'));
out = await grabDownload(cv, '#run');
assert.match(out.name, /\.zip$/);

step('file bar saves the working file as EDL');
const saved = await grabDownload(page, '#ws-save');
assert.equal((saved.text.match(/^\d{3}  /gm) || []).length, nExpected);
assert.match(saved.text, /ResolveColorMint/);

step('opening a file from the bar loads it into the current tab only');
writeFileSync(join(tmp, 'other.edl'), 'TITLE: Other\nFCM: NON-DROP FRAME\n\n001  001      V     C        01:00:00:00 01:00:00:00 01:00:00:00 01:00:00:00\n |C:ResolveColorRed |M:Other |D:1\n');
await page.setInputFiles('#ws-file', join(tmp, 'other.edl'));
await page.waitForTimeout(500);
assert.match(await fileBar.textContent(), /other\.edl/);
assert.match(await cv.locator('.convert-row.is-ws').textContent(), /other\.edl/);
assert.equal(await ed.locator('#rows tr').count(), nExpected, 'editor keeps its file');

step('removing the file from the bar leaves the tabs untouched');
await page.locator('#ws-close').click();
await page.locator('dialog[open] button[type=submit]').click();
await page.waitForTimeout(300);
assert.match(await fileBar.textContent(), /Keine Datei/);
assert.equal(await ed.locator('#rows tr').count(), nExpected);

/* ---------- LTC generator runs on the audio worklet ---------- */
step('ltc: generator starts and counts');
await page.locator('[data-tool=ltc]').click();
await page.waitForTimeout(400);
const lf = page.frames().find((f) => f.url().includes('tools/ltc.html'));
await lf.selectOption('#g-source', 'free');
await lf.fill('#g-start', '10:00:00:00'); await lf.press('#g-start', 'Enter');
await lf.click('#gen-start');
await page.waitForTimeout(1500);
const tc = await lf.textContent('#gen-tc');
assert.match(tc, /^10:00:0[1-2]:\d\d$/, 'generator TC advanced: ' + tc);

/* ---------- Language switch propagates to tools ---------- */
step('language switch EN propagates');
await page.locator('.shell-actions [data-set-lang=en]').click();
await page.waitForTimeout(300);
assert.equal(await lf.textContent('[data-i18n="ltc.title"]'), 'SMPTE LTC');

await browser.close();
if (errors.length) { console.error('Console errors:\n' + errors.join('\n')); process.exit(1); }
console.log('✓ all e2e flows passed');
