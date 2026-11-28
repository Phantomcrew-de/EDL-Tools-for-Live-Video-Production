#!/usr/bin/env node
/**
 * Browser smoke test: loads every page, fails on console errors, page errors and CSP violations.
 *   node test/smoke.mjs [baseUrl] [--shots dir]
 * Requires Playwright (npx playwright install chromium).
 */
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://127.0.0.1:8787/';
const shotsIdx = process.argv.indexOf('--shots');
const shots = shotsIdx > 0 ? process.argv[shotsIdx + 1] : null;
const pages = (process.env.PAGES || 'index.html,app.html,download.html,privacy.html,tools/live.html,tools/player.html,tools/editor.html,tools/convert.html,tools/ltc.html,tools/help.html').split(',');

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
let failed = 0;
for (const p of pages) {
  for (const vp of [{ name: 'desktop', width: 1366, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: 'de-DE', permissions: ['microphone'] });
    const page = await ctx.newPage();
    const problems = [];
    page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
    page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
    page.on('requestfailed', (r) => { if (!r.url().startsWith('blob:')) problems.push('requestfailed: ' + r.url()); });
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => console.error('CSP violation: ' + e.violatedDirective + ' ' + e.blockedURI));
    });
    const external = [];
    page.on('request', (r) => { const u = new URL(r.url()); if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !/^(blob|data):/.test(r.url())) external.push(r.url()); });
    await page.goto(base + p, { waitUntil: 'load' });
    await page.waitForTimeout(900);
    if (external.length) problems.push('external requests without consent: ' + external.join(', '));
    const hOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (hOverflow > 2) problems.push(`horizontal overflow ${hOverflow}px`);
    if (shots) await page.screenshot({ path: `${shots}/${p.replace(/\//g, '_').replace('.html', '')}_${vp.name}.png`, fullPage: true });
    if (problems.length) { failed++; console.log(`✗ ${p} [${vp.name}]\n   ` + problems.join('\n   ')); }
    else console.log(`✓ ${p} [${vp.name}]`);
    await ctx.close();
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
