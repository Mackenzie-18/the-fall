// The finale orbit's fit: the shards never meet each other or the core (3D, measured over a stretch of
// orbit), never leave the screen and never run under the closing text, the nav or the sound button;
// a plucked shard stays modest, its era tag stays on screen, the card opens, and the frame rate holds.
// Screenshots: qa/shots/orbit/<w>-<name>.png
// Usage: node scripts/qa-orbit.mjs [--url http://localhost:5173/] [--widths 1440,390] [--seconds 14] [--step 0.02]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
let url = opt('url', null);
const widths = opt('widths', '1440,390').split(',').map(Number);
const seconds = Number(opt('seconds', 14));
const step = Number(opt('step', 0.02));   // the going-back sweep's step in u

let server = null;
if (!url) {
  server = spawn('npx', ['vite', '--port', '5199', '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('vite did not start')), 30000);
    server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(to); res(); } });
  });
  url = 'http://localhost:5199/';
}

const MIN_GAP = 0.04;      // world units between any two shards, and between a shard and the core
const MARGIN = 8;          // px a shard keeps from the screen edge and from text
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const problems = [], notes = [];
const dir = 'qa/shots/orbit';
await mkdir(dir, { recursive: true });

const hit = (a, b, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m;
const fmt = (b) => `${b.x0 | 0},${b.y0 | 0}–${b.x1 | 0},${b.y1 | 0}`;

try {
  for (const w of widths) {
    const mobile = w < 700, H = mobile ? 844 : 900;
    const fail = (m) => problems.push(`[${w}] ${m}`);
    const ctx = await browser.newContext({ viewport: { width: w, height: H }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') fail(`console: ${m.text()}`); });
    page.on('pageerror', (e) => fail(`pageerror: ${e.message}`));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__apple && document.documentElement.classList.contains('is-ready'), null, { timeout: 30000 });
    const K = (await page.evaluate(() => window.__apple.chapters)).indexOf('finale');
    const qa = (name, ...a) => page.evaluate(([k, name, a]) => window.__apple.interact(k, name, ...a), [K, name, a]);
    const shot = (n) => page.screenshot({ path: `${dir}/${w}-${n}.png` });
    const goU = async (u, wait = 900) => {
      await page.evaluate(([k, t]) => window.__apple.scrollToChapter(k, t), [K, u / 1.5]);
      await page.waitForFunction(() => window.__apple.layersReady(), null, { timeout: 20000 });
      await page.waitForTimeout(wait);
    };
    // what the shards must stay clear of: the closing text blocks, the era nav's visible labels and dots, the sound button
    const obstacles = () => page.evaluate(() => {
      const out = [];
      const add = (el, name) => {
        if (!el) return;
        const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        if (r.width < 1 || r.height < 1 || cs.visibility === 'hidden' || +cs.opacity < 0.05) return;
        if (r.bottom < 0 || r.top > innerHeight) return;
        out.push({ name, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
      };
      const f = document.querySelector('[data-finale]');
      f?.querySelectorAll('.finale__formulas > *').forEach((e, i) => add(e, `formula ${i}`));
      add(f?.querySelector('.finale__laws'), 'laws');
      add(f?.querySelector('.finale__line'), 'closing line');
      add(f?.querySelector('[data-again]'), 'Fall again');
      add(f?.querySelector('.finale__credits'), 'credits');
      document.querySelectorAll('nav[aria-label="Eras"] a').forEach((a) => a.querySelectorAll('*').forEach((e) => add(e, `nav ${a.getAttribute('href')}`)));
      add(document.querySelector('button.sound'), 'sound');
      return out;
    });

    // ── the settled orbit: sample its motion for a while ──
    for (const u of [1.32, 1.5]) {
      await goU(u, 1500);
      const st = await qa('state');
      if (!st.live) { fail(`orbit not live at u ${u}`); continue; }
      await shot(`orbit-u${u}`);
      const obs = await obstacles();
      let minPair = Infinity, pair = null, minCore = Infinity, coreI = -1, n = 0, minScr = Infinity, scrPair = null;
      const all = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      const clashes = new Map(), clipped = new Set();
      let sizes = [];
      const steps = Math.round(seconds / 0.5);
      for (let k = 0; k < steps; k++) {
        const p = await qa('probe');
        n++;
        if (p.minPair < minPair) { minPair = p.minPair; pair = p.pair; }
        if (p.minCore < minCore) { minCore = p.minCore; coreI = p.coreI; }
        if (p.minScr < minScr) { minScr = p.minScr; scrPair = p.scrPair; }
        for (const b of [...p.boxes.filter(Boolean), { ...p.core, i: 'core' }]) {
          all.x0 = Math.min(all.x0, b.x0); all.y0 = Math.min(all.y0, b.y0); all.x1 = Math.max(all.x1, b.x1); all.y1 = Math.max(all.y1, b.y1);
          if (b.x0 < MARGIN || b.y0 < MARGIN || b.x1 > w - MARGIN || b.y1 > H - MARGIN) clipped.add(`${b.i} ${fmt(b)}`);
          for (const o of obs) if (hit(b, o, MARGIN)) clashes.set(`${b.i}×${o.name}`, `${fmt(b)} vs ${fmt(o)}`);
        }
        if (k === 0) sizes = p.boxes.filter(Boolean).map((b) => Math.max(b.x1 - b.x0, b.y1 - b.y0));
        await page.waitForTimeout(500);
      }
      const p0 = await qa('probe');
      sizes.sort((a, b) => a - b);
      notes.push(`[${w}] u ${u}: shard scale ${p0.S}, ring R ${p0.R}, core ×${p0.coreScale.toFixed(2)}; ${n} samples over ${seconds}s; closest shards ${minPair.toFixed(3)} (${pair}), shard–core ${minCore.toFixed(3)} (shard ${coreI}); closest on screen ${minScr.toFixed(1)}px (${scrPair}); orbit on screen ${fmt(all)}; shard size on screen ${sizes[0] | 0}–${sizes[sizes.length - 1] | 0}px (median ${sizes[sizes.length >> 1] | 0})`);
      if (minPair < MIN_GAP) fail(`u ${u}: shards ${pair} come within ${minPair.toFixed(3)}`);
      if (minCore < MIN_GAP) fail(`u ${u}: shard ${coreI} comes within ${minCore.toFixed(3)} of the core`);
      for (const c of clipped) fail(`u ${u}: clipped at the screen edge: ${c}`);
      for (const [k, v] of clashes) fail(`u ${u}: overlaps ${k}: ${v}`);
    }

    // ── frame rate in the orbit ──
    await page.evaluate(() => window.__apple.perf());
    await page.waitForTimeout(5000);
    const perf = await page.evaluate(() => window.__apple.perf());
    notes.push(`[${w}] orbit frames: mean ${perf.mean.toFixed(1)} ms, p95 ${perf.p95.toFixed(1)} ms, max ${perf.max.toFixed(1)} ms (${perf.n} frames)`);
    if (perf.mean > 18.5 || perf.p95 > 25) fail(`frame rate: mean ${perf.mean.toFixed(1)} ms, p95 ${perf.p95.toFixed(1)} ms`);

    // ── pluck: hover (touch: first tap) on the near side of the settled ring, with the closing text shown ──
    await goU(1.5, 1500);
    const before = await qa('probe');
    const btns = await page.$$eval('.shard-btn', (b) => b.map((x) => { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, s: r.width, vis: getComputedStyle(x).visibility }; }));
    // the front-most visible shard nearest the middle of the orbit's screen area
    const cx = (before.core.x0 + before.core.x1) / 2, cy = (before.core.y0 + before.core.y1) / 2;
    const cand = btns.map((b, i) => ({ ...b, i, d: Math.hypot(b.x - cx, b.y - cy) })).filter((b) => b.vis !== 'hidden' && before.boxes[b.i]);
    cand.sort((a, b) => (b.y - a.y) || a.d - b.d);   // lowest on screen: the near side of the ring
    const tgt = cand[0];
    notes.push(`[${w}] buttons ${Math.min(...btns.map((b) => b.s)) | 0}–${Math.max(...btns.map((b) => b.s)) | 0}px; plucking shard ${tgt.i}`);
    if (mobile) await page.touchscreen.tap(tgt.x, tgt.y); else await page.mouse.move(tgt.x, tgt.y, { steps: 6 });
    await page.waitForTimeout(1600);
    let st = await qa('state');
    if (st.pick !== tgt.i) { fail(`pointer pluck picked ${st.pick}, wanted ${tgt.i}`); await qa('pluck', tgt.i); await page.waitForTimeout(1500); st = await qa('state'); }
    const after = await qa('probe');
    await shot('plucked');
    const b0 = before.boxes[tgt.i], b1 = after.boxes[tgt.i];
    const grow = Math.max(b1.x1 - b1.x0, b1.y1 - b1.y0) / Math.max(b0.x1 - b0.x0, b0.y1 - b0.y0);
    const tag = await page.evaluate(() => { const t = document.querySelector('.tag--shard'); const r = t.getBoundingClientRect(); return { text: t.textContent, op: +getComputedStyle(t).opacity, fs: getComputedStyle(t).fontSize, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; });
    notes.push(`[${w}] plucked: on-screen size ×${grow.toFixed(2)} (${fmt(b0)} → ${fmt(b1)}); tag "${tag.text}" ${tag.fs} at ${fmt(tag)}`);
    if (grow > 1.45) fail(`plucked shard grows ×${grow.toFixed(2)} on screen`);
    if (b1.x0 < 0 || b1.y0 < 0 || b1.x1 > w || b1.y1 > H) fail(`plucked shard leaves the screen: ${fmt(b1)}`);
    if (tag.op < 0.5) fail('era tag not shown on pluck');
    if (tag.x0 < 0 || tag.y0 < 0 || tag.x1 > w || tag.y1 > H) fail(`era tag off screen: ${fmt(tag)}`);
    if (hit(tag, b1, -4)) notes.push(`[${w}] (tag touches the plucked shard's box)`);
    for (const o of await obstacles()) {
      if (hit(b1, o, 4)) fail(`plucked shard overlaps ${o.name}: ${fmt(b1)} vs ${fmt(o)}`);
      if (hit(tag, o, 4)) fail(`era tag overlaps ${o.name}: ${fmt(tag)} vs ${fmt(o)}`);
    }

    // ── open the card: click (touch: second tap) ──
    if (mobile) await page.touchscreen.tap(tgt.x, tgt.y); else await page.mouse.click(tgt.x, tgt.y);
    await page.waitForTimeout(650);
    await shot('opening');
    await page.waitForTimeout(1300);
    st = await qa('state');
    const card = await page.evaluate(() => { const d = document.querySelector('.era-card'); const r = d.querySelector('.era-card__panel').getBoundingClientRect(); return { hidden: d.hidden, n: d.querySelectorAll('.person').length, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; });
    await shot('open');
    notes.push(`[${w}] card: open ${st.open}, halves ${st.halves}, ${card.n} people, panel ${fmt(card)}`);
    if (st.open !== tgt.i || card.hidden || !card.n) fail(`card did not open: ${JSON.stringify({ st, card })}`);
    if (card.x0 < 0 || card.x1 > w || card.y0 < 0) fail(`card panel off screen: ${fmt(card)}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1300);
    st = await qa('state');
    if (st.open >= 0 || st.halves) fail('Esc did not close');

    // ── the explosion and the reassembly: shards shrink back as they rejoin ──
    const seq = [];
    for (let u = 1.24; u > 1.0; u -= step) {
      u = Math.round(u * 1000) / 1000;
      await goU(u, 450);
      const p = await qa('probe');
      const sz = p.boxes.filter(Boolean).map((b) => Math.max(b.x1 - b.x0, b.y1 - b.y0));
      seq.push(`${u}: ${(sz.reduce((a, b) => a + b, 0) / Math.max(1, sz.length)) | 0}px, ${p.minPair.toFixed(2)}, ${p.minCore.toFixed(2)}`);
      // (from u 1.04 the shards are apart; before that they are still the whole apple)
      if (u >= 1.04 && p.minPair < 0.02) fail(`u ${u}: shards ${p.pair} touch on the way (${p.minPair.toFixed(3)})`);
      if (u >= 1.04 && p.minCore < 0.02) fail(`u ${u}: shard ${p.coreI} touches the core on the way (${p.minCore.toFixed(3)})`);
      if (Math.abs(u - 1.06) < 1e-6) await shot('burst-out');
      if (Math.abs(u - 1.14) < 1e-6) await shot('to-orbit');
    }
    notes.push(`[${w}] going back (mean shard size, closest shards, closest to core): ${seq.join(' · ')}`);
    await goU(0.86, 600);
    st = await qa('state');
    if (st.live) fail('still live after scrolling back to the whole apple');
    // Fall again from the orbit
    await goU(1.5, 1000);
    await page.click('[data-again]');
    await page.waitForTimeout(2600);
    const y = await page.evaluate(() => scrollY);
    notes.push(`[${w}] Fall again → scrollY ${y | 0}`);
    if (y > 2000) fail(`Fall again did not return to the top (scrollY ${y | 0})`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server?.kill();
}
console.log(notes.join('\n'));
if (problems.length) { console.log(`\n${problems.length} problem(s):\n${problems.join('\n')}`); process.exitCode = 1; } else console.log('\norbit: all checks passed');
