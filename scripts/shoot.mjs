// Scripted QA: screenshots of every chapter (start / hero / end of its signature moment)
// at 1440x900 and 390x844, plus KaTeX and console-error checks.
// Usage: npm run shoot [-- --url http://localhost:5173/ --only 0,3 --widths 1440 --reduced --ts 0.2,0.5]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const flag = (k) => args.includes(`--${k}`);
let url = opt('url', null);
const only = opt('only', null)?.split(',').map(Number);
const widths = (opt('widths', '1440,390')).split(',').map(Number);
const reduced = flag('reduced');
const ts = opt('ts', null)?.split(',').map(Number); // extra frames: --ts 0.2,0.3 (named t020, t030)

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
try {
  for (const w of widths) {
    const mobile = w < 700;
    const ctx = await browser.newContext({
      viewport: { width: w, height: mobile ? 844 : 900 }, deviceScaleFactor: mobile ? 2 : 1,
      isMobile: mobile, hasTouch: mobile, reducedMotion: reduced ? 'reduce' : 'no-preference',
    });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`[${w}] console: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`[${w}] pageerror: ${e.message}`));
    await page.goto(url + (url.includes('?') ? '&' : '?') + 'debug', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__apple && document.documentElement.classList.contains('is-ready'), null, { timeout: 30000 });
    const dir = `qa/shots/${w}${reduced ? '-reduced' : ''}`;
    await mkdir(dir, { recursive: true });

    const n = await page.evaluate(() => window.__apple.chapters.length);
    const ids = await page.evaluate(() => window.__apple.chapters);
    const hero = await page.evaluate(() => window.__apple.heroT);
    for (let k = 0; k < n; k++) {
      if (only && !only.includes(k)) continue;
      const marks = ts ? ts.map((x) => [`t${String(Math.round(x * 100)).padStart(3, '0')}`, x]) : reduced ? [['hero', hero[k]]] : [['start', 0.06], ['hero', hero[k]], ['end', 0.9]];
      for (const [name, t] of marks) {
        // approach from slightly before so per-frame velocity is plausible
        await page.evaluate(([k, t]) => window.__apple.scrollToChapter(k, Math.max(0, t - 0.01)), [k, t]);
        await page.waitForTimeout(120);
        await page.evaluate(([k, t]) => window.__apple.scrollToChapter(k, t), [k, t]);
        await page.waitForFunction(() => window.__apple.layersReady(), null, { timeout: 20000 });
        await page.waitForTimeout(reduced ? 900 : 450);
        await page.screenshot({ path: `${dir}/${String(k).padStart(2, '0')}-${ids[k]}-${name}.png` });
      }
    }
    const katex = await page.evaluate(() => ({ n: document.querySelectorAll('.katex').length, err: [...document.querySelectorAll('.katex-error')].map((e) => e.getAttribute('title') || e.textContent) }));
    if (katex.err.length) problems.push(`[${w}] katex errors: ${katex.err.join(' | ')}`);
    console.log(`[${w}] ${katex.n} formulas rendered, ${katex.err.length} errors`);
    const perf = await page.evaluate(() => document.querySelector('.debug')?.textContent);
    console.log(`[${w}] ${perf?.replace(/\n/g, ' · ')}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server?.kill();
}
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; } else console.log('shoot: OK');
