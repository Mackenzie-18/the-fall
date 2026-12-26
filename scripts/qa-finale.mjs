// Phase 3 check: the finale's crack, burst and orbit, plucking, the era cards and the keyboard run.
// Screenshots: qa/shots/phase3/<w>-<name>.png
// Usage: node scripts/qa-finale.mjs [--url http://localhost:5173/] [--widths 1440,390] [--reduced]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
let url = opt('url', null);
const widths = opt('widths', '1440,390').split(',').map(Number);
const reduced = args.includes('--reduced');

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
const problems = [], notes = [];
const dir = `qa/shots/phase3${reduced ? '-reduced' : ''}`;
await mkdir(dir, { recursive: true });

try {
  for (const w of widths) {
    const mobile = w < 700;
    const fail = (m) => problems.push(`[${w}] ${m}`);
    const ctx = await browser.newContext({
      viewport: { width: w, height: mobile ? 844 : 900 }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile,
      reducedMotion: reduced ? 'reduce' : 'no-preference',
    });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') fail(`console: ${m.text()}`); });
    page.on('pageerror', (e) => fail(`pageerror: ${e.message}`));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__apple && document.documentElement.classList.contains('is-ready'), null, { timeout: 30000 });
    const ids = await page.evaluate(() => window.__apple.chapters);
    const K = ids.indexOf('finale');
    const shot = (n) => page.screenshot({ path: `${dir}/${w}-${n}.png` });
    const qa = (name, ...a) => page.evaluate(([k, name, a]) => window.__apple.interact(k, name, ...a), [K, name, a]);
    // u is the finale's beat clock: u = 1.5·t
    const goU = async (u, wait = 700) => {
      await page.evaluate(([k, t]) => window.__apple.scrollToChapter(k, t), [K, u / 1.5]);
      await page.waitForFunction(() => window.__apple.layersReady(), null, { timeout: 20000 });
      await page.waitForTimeout(wait);
    };

    if (!reduced) {
      // the double bounce settles upright: the apple's orientation at rest is the identity
      await goU(0.75);
      const rest = await page.evaluate(() => { const a = window.__apple.state.apple; return { q: a.quat.toArray(), y: a.pos.y }; });
      const wr = await qa('wedgeRest');
      if (Math.abs(Math.abs(rest.q[3]) - 1) > 1e-3) fail(`resting apple not upright: quat ${rest.q.map((v) => v.toFixed(3))}`);
      if (Math.abs(rest.y - wr.y) > 1e-3) fail(`apple rests at y ${rest.y}, wedges assume ${wr.y}`);
      await shot('a-rest');
      for (const [u, n] of [[0.9, 'b-crack-start'], [0.97, 'c-crack'], [1.01, 'd-burst'], [1.06, 'e-burst-out'], [1.12, 'f-to-orbit']]) { await goU(u); await shot(n); }
    }
    await goU(1.3, 1200);
    let st = await qa('state');
    if (!st.live) fail(`orbit not live at u 1.3: ${JSON.stringify(st)}`);
    await shot('g-orbit');
    await goU(1.5, 900);
    await shot('h-orbit-text');

    // the shard buttons are tabbable and in era order
    const labels = await page.$$eval('.shard-btn', (b) => b.map((x) => [x.tabIndex, x.getAttribute('aria-label')]));
    if (labels.length !== 10 || labels.some(([t]) => t !== 0)) fail(`shard buttons: ${JSON.stringify(labels)}`);
    notes.push(`[${w}] first shard: ${labels[0]?.[1]}`);

    // pluck by hover (desktop) or a first tap (touch)
    await page.waitForTimeout(300);
    const pos = await page.$$eval('.shard-btn', (b) => b.map((x) => { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, vis: getComputedStyle(x).visibility }; }));
    const i0 = pos.findIndex((p) => p.vis !== 'hidden' && p.x > 40 && p.x < w - 40 && p.y > 60 && p.y < (mobile ? 500 : 860));
    if (i0 < 0) fail('no shard on screen to pluck');
    else {
      const p = pos[i0];
      if (mobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.move(p.x, p.y, { steps: 4 });
      await page.waitForTimeout(700);
      st = await qa('state');
      notes.push(`[${w}] pluck at shard ${i0}: pick ${st.pick}`);
      await shot('i-plucked');
      if (st.pick < 0) { fail(`pointer pluck did nothing (shard ${i0} at ${p.x | 0},${p.y | 0}): ${JSON.stringify(st)}`); await qa('pluck', i0); await page.waitForTimeout(300); st = await qa("state"); if (st.pick < 0) { fail("qa pluck did nothing too"); continue; } }
      // a click (or the second tap) opens it
      const p2 = (await page.$$eval('.shard-btn', (b) => b.map((x) => { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })))[st.pick];
      // (reduced motion: the buttons take the tap themselves, so the first tap already opened it)
      if (st.open >= 0) notes.push(`[${w}] first tap opened the card directly`);
      else if (mobile) await page.touchscreen.tap(p2.x, p2.y); else await page.mouse.click(p2.x, p2.y);
      await page.waitForTimeout(reduced ? 200 : 650);
      await shot('j-opening');
      await page.waitForTimeout(1200);
      st = await qa('state');
      if (st.open < 0) fail('pointer open did nothing');
      await shot('k-open');
      const dlg = await page.evaluate(() => {
        const d = document.querySelector('.era-card');
        return { hidden: d.hidden, title: d.querySelector('.era-card__title').textContent, n: d.querySelectorAll('.person').length, imgs: [...d.querySelectorAll('.seed img')].map((i) => i.complete && i.naturalWidth), alts: [...d.querySelectorAll('.seed img')].map((i) => i.alt), focus: document.activeElement?.className };
      });
      notes.push(`[${w}] card: ${dlg.title}, ${dlg.n} people, imgs ${dlg.imgs}, focus ${dlg.focus}`);
      if (dlg.hidden || !dlg.n) fail(`card did not open: ${JSON.stringify(dlg)}`);
      if (dlg.imgs.some((v) => !v)) fail(`portrait failed to load: ${JSON.stringify(dlg)}`);
      // Esc closes
      await page.keyboard.press('Escape');
      await page.waitForTimeout(1200);
      st = await qa('state');
      if (st.open >= 0 || st.halves) fail(`Esc did not close: ${JSON.stringify(st)}`);
    }

    // keyboard run (desktop): Tab to the shards in order, Enter opens, Tab cycles, Esc returns focus
    if (!mobile) {
      await page.mouse.move(5, 5);
      await page.evaluate(() => { document.activeElement?.blur(); document.querySelector('[data-again]').focus(); });
      // the Fall again button sits before the shard layer in the finale section
      const order = [];
      for (let i = 0; i < 10; i++) { await page.keyboard.press('Tab'); order.push(await page.evaluate(() => document.activeElement?.dataset?.shard ?? document.activeElement?.tagName)); }
      notes.push(`[${w}] tab order after Fall again: ${order.join(',')}`);
      await page.evaluate(() => document.querySelector('.shard-btn[data-shard="3"]').focus());
      await page.waitForTimeout(800);
      st = await qa('state');
      if (st.pick !== 3) fail(`focus did not pluck shard 3 (pick ${st.pick})`);
      await shot('l-focus-pluck');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(1600);
      st = await qa('state');
      if (st.open !== 3) fail(`Enter did not open shard 3 (open ${st.open})`);
      const seen = [];
      for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => !!document.activeElement?.closest('.era-card'))); }
      if (seen.some((v) => !v)) fail(`focus escaped the card: ${seen}`);
      await shot('m-card-em');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(1200);
      const back = await page.evaluate(() => document.activeElement?.dataset?.shard);
      if (back !== '3') fail(`focus did not return to shard 3 (got ${back})`);
      // a click outside the panel closes too
      await page.keyboard.press('Enter');
      await page.waitForTimeout(1500);
      await page.mouse.click(8, 450);
      await page.waitForTimeout(1200);
      st = await qa('state');
      if (st.open >= 0) fail('click outside did not close');
    }

    // Fall again: the rewind closes the apple, then the page goes back to the top
    if (!reduced) {
      await goU(1.5, 600);
      await page.click('[data-again]');
      await page.waitForTimeout(800);
      st = await qa('state');
      notes.push(`[${w}] rewind mid: u ${st.u?.toFixed(3)}`);
      await shot('n-rewind');
      await page.waitForTimeout(2600);
      const y = await page.evaluate(() => window.scrollY);
      if (y > 50) fail(`Fall again left the page at y ${y}`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server?.kill();
}
console.log(notes.join('\n'));
if (problems.length) { console.log(`\n${problems.length} problem(s):\n${problems.join('\n')}`); process.exitCode = 1; } else console.log('\nfinale: all checks passed');
