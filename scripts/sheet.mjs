// Builds contact sheets (qa/shots/sheet-<w>-<mark>.png) from the shoot output, using Chrome.
import { chromium } from 'playwright';
import { readdir, readFile } from 'node:fs/promises';
const mark = process.argv[2] || 'hero';
const browser = await chromium.launch({ channel: 'chrome' });
for (const w of ['1440', '390']) {
  const dir = `qa/shots/${w}`;
  let files; try { files = (await readdir(dir)).filter((f) => f.endsWith(`-${mark}.png`) || (f.startsWith(mark) && f.endsWith('.png'))).sort(); } catch { continue; }
  const cols = mark.includes('-') ? 4 : 6;
  const tw = w === '1440' ? (cols === 4 ? 520 : 380) : 170;
  const imgs = await Promise.all(files.map(async (f) => `<figure><img src="data:image/png;base64,${(await readFile(`${dir}/${f}`)).toString('base64')}"><figcaption>${f}</figcaption></figure>`));
  const page = await browser.newPage({ viewport: { width: tw * cols + 70, height: 400 } });
  await page.setContent(`<style>body{margin:8px;font:11px monospace;display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:6px}figure{margin:0}img{width:100%;display:block}</style>${imgs.join('')}`);
  await page.screenshot({ path: `qa/shots/sheet-${w}-${mark.replace(/-$/, '')}.png`, fullPage: true });
  await page.close();
}
await browser.close();
