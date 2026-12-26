// Phase 1 check: brush the apple in three chapters and confirm it spun, stayed put and came to rest.
// 1440: a mouse sweep across the apple. 390: a touch flick (CDP touch events).
// Screenshots: qa/shots/phase1/<w>-<chapter>-{before,0.2s,3s}.png
// Usage: node scripts/qa-whirl.mjs [--url http://localhost:5173/] [--widths 1440,390]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
let url = opt('url', null);
const widths = opt('widths', '1440,390').split(',').map(Number);
const CASES = [['ancient', 0.4], ['thermo', 0.45], ['cosmology', 0.2]];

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
const rows = [];
const dir = 'qa/shots/phase1';
await mkdir(dir, { recursive: true });
try {
  for (const w of widths) {
    const mobile = w < 700;
    const ctx = await browser.newContext({
      viewport: { width: w, height: mobile ? 844 : 900 }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile,
    });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`[${w}] console: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`[${w}] pageerror: ${e.message}`));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__apple && document.documentElement.classList.contains('is-ready'), null, { timeout: 30000 });
    const ids = await page.evaluate(() => window.__apple.chapters);
    const cdp = mobile ? await ctx.newCDPSession(page) : null;

    for (const [id, t] of CASES) {
      const k = ids.indexOf(id);
      await page.evaluate(([k, t]) => window.__apple.scrollToChapter(k, t), [k, t]);
      await page.waitForFunction(() => window.__apple.layersReady(), null, { timeout: 20000 });
      await page.mouse.move(4, 4);
      await page.waitForTimeout(3500); // let any earlier spin settle and the scene come to rest
      const name = `${dir}/${w}-${id}`;
      const p0 = await page.evaluate(() => window.__apple.appleScreen());
      await page.screenshot({ path: `${name}-before.png` });
      const imp0 = await page.evaluate(() => window.__apple.whirl.impulses);

      // sweep (or flick) horizontally through the apple's centre with a slight downward slant, ~1100 px/s
      const x0 = p0.x - (mobile ? 140 : 260), x1 = p0.x + (mobile ? 140 : 260), steps = 24;
      if (!mobile) {
        await page.mouse.move(x0, p0.y - 20);
        for (let i = 1; i <= steps; i++) {
          await page.mouse.move(x0 + (x1 - x0) * i / steps, p0.y - 20 + 40 * i / steps);
          await page.waitForTimeout(16);
        }
      } else {
        const pt = (x, y) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0, p0.y - 10) });
        for (let i = 1; i <= steps; i++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + (x1 - x0) * i / steps, p0.y - 10 + 20 * i / steps) });
          await page.waitForTimeout(12);
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      const tSweep = Date.now();
      await page.waitForTimeout(200);
      const a = await page.evaluate(() => ({ w: window.__apple.whirl.omega, ang: window.__apple.whirl.angle, imp: window.__apple.whirl.impulses, p: window.__apple.appleScreen(), grab: document.documentElement.classList.contains('is-grab') }));
      await page.screenshot({ path: `${name}-0.2s.png` });
      await page.mouse.move(4, 4);
      await page.waitForTimeout(Math.max(0, 3000 - (Date.now() - tSweep)));
      const b = await page.evaluate(() => ({ w: window.__apple.whirl.omega, ang: window.__apple.whirl.angle, p: window.__apple.appleScreen() }));
      await page.screenshot({ path: `${name}-3s.png` });

      // displacement caused by the spin = change in (visual centre − authored position); the
      // floating apple in Ancient also drifts on its own, which is reported separately
      const d1 = Math.abs(a.p.off - p0.off), d2 = Math.abs(b.p.off - p0.off);
      const drift = Math.hypot(b.p.ax - p0.ax, b.p.ay - p0.ay);
      rows.push(`[${w}] ${id.padEnd(10)} impulses +${a.imp - imp0}  ω@0.2s ${a.w.toFixed(2)} rad/s (${(a.w / (2 * Math.PI)).toFixed(2)} turns/s)  ω@3s ${b.w.toFixed(3)}  offset@3s ${(b.ang * 180 / Math.PI).toFixed(1)}°  whirl moved it ${d1.toFixed(2)} / ${d2.toFixed(2)} px (authored drift ${drift.toFixed(1)} px)`);
      if (a.imp - imp0 < 1) problems.push(`[${w}] ${id}: no spin impulse`);
      if (a.w < 1) problems.push(`[${w}] ${id}: spin too slow at 0.2 s (${a.w.toFixed(2)})`);
      if (a.w > 4 * Math.PI + 1e-3) problems.push(`[${w}] ${id}: spin above the 2 turns/s cap`);
      if (b.w > 0.1) problems.push(`[${w}] ${id}: still spinning at 3 s (${b.w.toFixed(2)})`);
      if (d1 > 1 || d2 > 1) problems.push(`[${w}] ${id}: the apple moved on screen (${d1.toFixed(2)} / ${d2.toFixed(2)} px)`);
    }
    await ctx.close();
  }
  // Quantum superposition: the cursor is the observer there, so brushing the apple must not spin it
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__apple && document.documentElement.classList.contains('is-ready'), null, { timeout: 30000 });
    const k = (await page.evaluate(() => window.__apple.chapters)).indexOf('quantum');
    await page.evaluate((k) => window.__apple.scrollToChapter(k, 0.55), k);
    await page.waitForFunction(() => window.__apple.layersReady(), null, { timeout: 20000 });
    await page.waitForTimeout(1200);
    const p = await page.evaluate(() => window.__apple.appleScreen());
    for (let i = 0; i <= 24; i++) { await page.mouse.move(p.x - 260 + 520 * i / 24, p.y); await page.waitForTimeout(16); }
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({ w: window.__apple.whirl.omega, imp: window.__apple.whirl.impulses }));
    await page.screenshot({ path: `${dir}/1440-quantum-observer.png` });
    rows.push(`[1440] quantum superposition: impulses ${r.imp}  ω ${r.w.toFixed(3)}`);
    if (r.imp || r.w) problems.push('[1440] quantum: the apple spun while the cursor is the observer');
    await ctx.close();
  }
  // reduced motion: no whirl
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__apple && document.documentElement.classList.contains('is-ready'), null, { timeout: 30000 });
  const k = (await page.evaluate(() => window.__apple.chapters)).indexOf('thermo');
  await page.evaluate((k) => window.__apple.scrollToChapter(k, 0.45), k);
  await page.waitForFunction(() => window.__apple.layersReady(), null, { timeout: 20000 });
  await page.waitForTimeout(1200);
  const p = await page.evaluate(() => window.__apple.appleScreen());
  for (let i = 0; i <= 24; i++) { await page.mouse.move(p.x - 260 + 520 * i / 24, p.y); await page.waitForTimeout(16); }
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({ w: window.__apple.whirl.omega, imp: window.__apple.whirl.impulses }));
  rows.push(`[reduced] thermo impulses ${r.imp}  ω ${r.w.toFixed(3)}`);
  if (r.imp || r.w) problems.push('[reduced] the apple spun under reduced motion');
  await ctx.close();
} finally {
  await browser.close();
  server?.kill();
}
console.log(rows.join('\n'));
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; } else console.log('qa-whirl: OK');
