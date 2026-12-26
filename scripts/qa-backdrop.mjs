// Phase 2A check: screenshots across each restyled boundary, the Revolution → Thermo burn at
// 0/25/50/75/100 %, and the Special chapter's sky, trails and spacetime diagram.
// Also asserts theme-color follows the blended background and nothing logs an error.
// Writes qa/shots/phase2/<w>-*.png. Usage: node scripts/qa-backdrop.mjs [--url …] [--widths 1440,390]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
let url = opt('url', null);
const widths = opt('widths', '1440,390').split(',').map(Number);
const only = opt('only', null);

let server = null;
if (!url) {
  server = spawn('npx', ['vite', '--port', '5199', '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('vite did not start')), 30000);
    server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(to); res(); } });
  });
  url = 'http://localhost:5199/';
}

// [name, kind, a, b]: blend shots are (pair j → j+1 at f); chapter shots are (k, t)
const SHOTS = [];
const pairs = [['em', 'xray'], ['xray', 'special'], ['special', 'quantum'], ['quantum', 'general'], ['general', 'nuclear'], ['nuclear', 'cosmology']];
for (const [a, b] of pairs) for (const f of [0, 0.5, 1]) SHOTS.push([`blend-${a}-${b}-${Math.round(f * 100)}`, 'blend', a, f]);
for (const f of [0, 0.25, 0.5, 0.75, 1]) SHOTS.push([`burn-${Math.round(f * 100)}`, 'blend', 'revolution', f]);
for (const t of [0.5, 0.62]) SHOTS.push([`xray-${t}`, 'chapter', 'xray', t]);
for (const t of [0.12, 0.3, 0.33, 0.39, 0.5, 0.62]) SHOTS.push([`special-${t}`, 'chapter', 'special', t]);
for (const t of [0.4]) SHOTS.push([`quantum-${t}`, 'chapter', 'quantum', t]);
for (const t of [0.3, 0.6]) SHOTS.push([`nuclear-${t}`, 'chapter', 'nuclear', t]);
for (const t of [0.5]) SHOTS.push([`thermo-${t}`, 'chapter', 'thermo', t]);

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const problems = [];
const dir = 'qa/shots/phase2';
await mkdir(dir, { recursive: true });
try {
  for (const w of widths) {
    const mobile = w < 700;
    const ctx = await browser.newContext({ viewport: { width: w, height: mobile ? 844 : 900 }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`[${w}] console: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`[${w}] pageerror: ${e.message}`));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__apple && document.documentElement.classList.contains('is-ready'), null, { timeout: 30000 });
    const ids = await page.evaluate(() => window.__apple.chapters);
    for (const [name, kind, id, v] of SHOTS) {
      if (only && !name.includes(only)) continue;
      const k = ids.indexOf(id);
      if (kind === 'blend') await page.evaluate(([k, f]) => window.__apple.scrollToBlend(k, f), [k, v]);
      else await page.evaluate(([k, t]) => window.__apple.scrollToChapter(k, t), [k, v]);
      await page.waitForFunction(() => window.__apple.layersReady(), null, { timeout: 20000 });
      await page.waitForTimeout(kind === 'blend' ? 700 : 1300);
      const b = await page.evaluate(() => {
        const bl = window.__apple.blend();
        const css = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
        const meta = document.querySelector('meta[name="theme-color"]').getAttribute('content');
        return { ...bl, css, meta };
      });
      if (b.meta.toLowerCase() !== b.css.toLowerCase()) problems.push(`[${w}] ${name}: theme-color ${b.meta} ≠ --bg ${b.css}`);
      if (kind === 'blend' && id === 'revolution' && Math.abs(b.burn - v) > 0.02) problems.push(`[${w}] ${name}: burn ${b.burn.toFixed(3)} ≠ ${v}`);
      await page.screenshot({ path: `${dir}/${w}-${name}.png` });
      console.log(`${w} ${name.padEnd(28)} pj ${b.pj} pf ${b.pf.toFixed(2)} burn ${b.burn.toFixed(2)} backdrop ${b.bd ? 'on ' : 'off'} theme ${b.meta}`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  if (server) server.kill();
}
if (problems.length) { console.error(problems.join('\n')); console.error('qa-backdrop: FAIL'); process.exit(1); }
console.log('qa-backdrop: OK');
