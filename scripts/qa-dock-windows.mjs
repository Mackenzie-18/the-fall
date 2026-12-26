// QA: each dock control shows only while its own scene is on screen. Run with the dev server up: node scripts/qa-dock-windows.mjs
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const w of [1440, 390]) {
  const p = await b.newPage({ viewport: { width: w, height: w > 500 ? 900 : 844 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://localhost:5173/'); await p.waitForFunction(() => window.__apple?.layersReady?.(), null, { timeout: 30000 });
  const probe = [['ancient',[.05,.3,.6,.8,.99]],['revolution',[.1,.3,.53,.7,.95]],['thermo',[.1,.4,.8]],['em',[.3,.58,.75,.95]],['xray',[.1,.3,.6]],['special',[.1,.5,.8,.92]],['quantum',[.05,.3,.55,.8]],['general',[.1,.4,.9]],['nuclear',[.05,.3,.75]],['cosmology',[.2,.5,.9]],['finale',[.5]]];
  for (const [id, ts] of probe) for (const t of ts) {
    await p.evaluate(([id, t]) => { const a = window.__apple; a.scrollToChapter(['ancient','revolution','thermo','em','xray','special','quantum','general','nuclear','cosmology','finale'].indexOf(id) + 1, t); }, [id, t]);
    await p.waitForTimeout(900);
    const r = await p.evaluate(() => { const d = document.querySelector('.dock'); const vis = d && !d.hidden && getComputedStyle(d).visibility !== 'hidden';
      return { vis, ctl: [...document.querySelectorAll('.dock__set:not([hidden]) > :not([hidden])')].map((e) => (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 22)), hint: document.querySelector('.dock__hint.is-on')?.textContent || '' }; });
    console.log(w, id, t, r.vis ? 'SHOWN' : 'hidden', JSON.stringify(r.ctl), r.hint);
  }
  if (w === 1440) await p.evaluate(() => window.__apple.scrollToChapter(7, 0.8)), await p.waitForTimeout(900), await p.screenshot({ path: 'qa/shots/dock-quantum-tunnel.png' });
  console.log('errors', errs);
  await p.close();
}
await b.close();
