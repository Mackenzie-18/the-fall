// Phase 2B check: the shared controls (copy TeX, chapter keys, replay, dock) and each chapter's interaction.
// Screenshots: qa/shots/phase2b/<w>-<chapter>-{before,after}.png
// Usage: node scripts/qa-interact.mjs [--url http://localhost:5173/] [--widths 1440,390] [--only ancient,em] [--skip-shared]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
let url = opt('url', null);
const widths = opt('widths', '1440,390').split(',').map(Number);
const only = opt('only', '') ? opt('only', '').split(',') : null;
const skipShared = args.includes('--skip-shared');

let server = null;
if (!url) {
  server = spawn('npx', ['vite', '--port', '5199', '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('vite did not start')), 30000);
    server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(to); res(); } });
  });
  url = 'http://localhost:5199/';
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const problems = [];
const notes = [];
const dir = 'qa/shots/phase2b';
await mkdir(dir, { recursive: true });
const fail = (w, msg) => problems.push(`[${w}] ${msg}`);

/** Each chapter's check: drive its scene gesture and its dock control, and read back the result. */
const { CHAPTERS } = await import('./qa-interact-chapters.mjs').catch(() => ({ CHAPTERS: {} }));

try {
  for (const w of widths) {
    const mobile = w < 700;
    const ctx = await browser.newContext({
      viewport: { width: w, height: mobile ? 844 : 900 }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile,
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') fail(w, `console: ${m.text()}`); });
    page.on('pageerror', (e) => fail(w, `pageerror: ${e.message}`));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__apple && document.documentElement.classList.contains('is-ready'), null, { timeout: 30000 });
    const ids = await page.evaluate(() => window.__apple.chapters);
    const go = async (id, t) => {
      const k = ids.indexOf(id);
      await page.evaluate(([k, t]) => window.__apple.scrollToChapter(k, t), [k, t]);
      await page.waitForFunction(() => window.__apple.layersReady(), null, { timeout: 20000 });
      await page.waitForTimeout(600);
      return k;
    };
    const K = () => page.evaluate(() => window.__apple.k);

    if (!skipShared) {
      // copy TeX: the button copies plain LaTeX (no \sym wrappers) and says so
      await go('ancient', 0.3);
      const card = page.locator('#ancient .formula').first();
      if (!mobile) {
        await card.hover();
        await card.locator('.formula__copy').click();
        await page.waitForTimeout(150);
        const clip = await page.evaluate(() => navigator.clipboard.readText());
        const toast = await page.locator('.toast').textContent();
        if (!/F_b\s*=\s*\\rho/.test(clip) || /\\sym|htmlData/.test(clip)) fail(w, `copy TeX gave "${clip}"`);
        if (toast !== 'Copied LaTeX') fail(w, `toast said "${toast}"`);
        notes.push(`[${w}] copy TeX → ${clip}`);
        // clicking the math does the same
        await page.evaluate(() => navigator.clipboard.writeText(''));
        await card.locator('.formula__math').click();
        await page.waitForTimeout(150);
        const clip2 = await page.evaluate(() => navigator.clipboard.readText());
        if (clip2 !== clip) fail(w, `math click copied "${clip2}"`);
      }

      // chapter keys: J → next, ← → previous; ignored while a dock control has focus
      await go('ancient', 0.3);
      await page.evaluate(() => document.activeElement?.blur());
      const k0 = await K();
      await page.keyboard.press('j');
      await page.waitForTimeout(2400);
      const k1 = await K();
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(2400);
      const k2 = await K();
      if (k1 !== k0 + 1 || k2 !== k0) fail(w, `chapter keys: ${k0} → J ${k1} → ← ${k2}`);
      notes.push(`[${w}] keys: ${k0} → ${k1} → ${k2}`);

      // replay: past the moment, the ↻ button (dock on phones) replays [a, b] and hands back to the scroll
      // (just past the bath moment, still in its part: the dock's Drop again shows only there)
      await go('ancient', 0.53);
      const a = 0.12, b = 0.5; // ancient's replay window in chapters.js
      if (!mobile) {
        // the note sits near the top of the chapter: scroll it into view as a reader would, let the scroll settle, then click
        const btn = page.locator('#ancient .moment-replay');
        await btn.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await page.waitForTimeout(1200);
        await btn.click();
      }
      // (Ancient's own "Drop again" stands in for the dock's generic Replay and plays the same window)
      else await page.locator('.dock__set:not([hidden]) .dock__btn:not([hidden])', { hasText: 'Drop again' }).click();
      await page.waitForTimeout(500);
      const r1 = await page.evaluate(() => ({ playing: window.__apple.replay.playing, t: window.__apple.state.t }));
      await page.screenshot({ path: `${dir}/${w}-replay-mid.png` });
      // a wheel tick cancels it
      if (!mobile) await page.mouse.wheel(0, 40); else await page.evaluate(() => window.dispatchEvent(new Event('touchmove')));
      await page.waitForTimeout(500);
      const r2 = await page.evaluate(() => ({ playing: window.__apple.replay.playing, t: window.__apple.state.t }));
      if (!r1.playing || r1.t > b || r1.t < a - 0.01) fail(w, `replay did not run (${JSON.stringify(r1)})`);
      if (r2.playing) fail(w, 'replay was not cancelled by scrolling');
      notes.push(`[${w}] replay: t ${r1.t.toFixed(3)} while playing, cancelled → t ${r2.t.toFixed(3)}`);
    }

    // chapters
    for (const [id, check] of Object.entries(CHAPTERS)) {
      if (only && !only.includes(id)) continue;
      try {
        await check({ page, w, mobile, ids, go, fail: (m) => fail(w, `${id}: ${m}`), note: (m) => notes.push(`[${w}] ${id}: ${m}`), shot: (n) => page.screenshot({ path: `${dir}/${w}-${id}-${n}.png` }) });
      } catch (e) { fail(w, `${id}: threw ${e.message}`); }
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server?.kill();
}
for (const n of notes) console.log(n);
if (problems.length) { console.log(`qa-interact: ${problems.length} problem(s)`); for (const p of problems) console.log('  ✗', p); process.exit(1); }
console.log('qa-interact: OK');
