import { existsSync } from 'node:fs';
// One-off: fetch the discovery-card portraits from Wikimedia Commons. Not part of the build.
//
// For each person it finds the English Wikipedia article's lead image (or the file named below),
// re-checks the licence through the Commons API and refuses anything that is not public domain,
// CC0, CC BY or CC BY-SA. Accepted files are cropped to a 240 px square (weighted to the top, where
// the face is) and written as WebP to public/portraits/, with public/portraits/credits.json and a
// static public/credits.html listing source, author and licence.
//
// Usage: node scripts/portraits.mjs --raw <empty download dir> [--list]
//   --list  only print each file and its licence; download nothing.
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const args = process.argv.slice(2);
const listOnly = args.includes('--list');
const rawDir = args[args.indexOf('--raw') + 1];
if (!listOnly && (!rawDir || args.indexOf('--raw') < 0)) { console.error('give --raw <empty download dir>'); process.exit(2); }
const OUT = 'public/portraits';
const UA = 'the-fall-portraits/1.0 (one-off script)';

// id → article (or an explicit Commons file when the lead image is not the one we want)
export const PEOPLE = [
  ['archimedes', 'Archimedes'], ['aristotle', 'Aristotle'], ['ptolemy', 'Ptolemy'],
  ['copernicus', 'Nicolaus Copernicus'], ['kepler', 'Johannes Kepler'], ['galileo', 'Galileo Galilei'],
  ['carnot', 'Nicolas Léonard Sadi Carnot'], ['joule', 'James Prescott Joule'], ['clausius', 'Rudolf Clausius'], ['boltzmann', 'Ludwig Boltzmann'],
  ['coulomb', 'Charles-Augustin de Coulomb'], ['young', 'Thomas Young (scientist)'], ['faraday', 'Michael Faraday'], ['maxwell', 'James Clerk Maxwell'], ['hertz', 'Heinrich Hertz'],
  ['roentgen', 'Wilhelm Röntgen'], ['laue', 'Max von Laue'], ['bragg-wh', 'William Henry Bragg'], ['bragg-wl', 'Lawrence Bragg'], ['compton', 'Arthur Compton'], ['franklin', 'Rosalind Franklin'],
  ['lorentz', 'Hendrik Lorentz'], ['einstein', 'Albert Einstein'], ['minkowski', 'Hermann Minkowski'],
  ['planck', 'Max Planck'], ['bohr', 'Niels Bohr'], ['debroglie', 'Louis de Broglie'], ['schrodinger', 'Erwin Schrödinger'], ['heisenberg', 'Werner Heisenberg'], ['dirac', 'Paul Dirac'],
  ['eddington', 'Arthur Eddington'],
  ['curie', 'Marie Curie'], ['rutherford', 'Ernest Rutherford'], ['meitner', 'Lise Meitner'], ['fermi', 'Enrico Fermi'], ['feynman', 'Richard Feynman'], ['higgs', 'Peter Higgs'],
  ['lemaitre', 'Georges Lemaître'], ['hubble', 'Edwin Hubble'], ['penzias', 'Arno Allan Penzias'], ['wilson', 'Robert Woodrow Wilson'],
];
// explicit files (set after checking --list output)
const FILES = { feynman: 'File:Richard Feynman Los Alamos ID badge (cropped).jpg' };

const OK = (lic) => {
  const l = lic.toLowerCase().replace(/\s+/g, ' ').trim();
  if (/^(public domain|pd\b|pd-|pdm|cc0)/.test(l)) return 'pd';
  if (/^cc by(-sa)? \d/.test(l)) return l.includes('-sa') ? 'by-sa' : 'by';
  return null;
};
const strip = (html = '') => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, ' ').trim();

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
/** GET with a polite back-off on 429 / 5xx. */
async function get(u) {
  for (let n = 0; ; n++) {
    let r;
    try { r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }); }
    catch (e) { if (n < 4) { await sleep(3000 * 2 ** n); continue; } throw e; }
    if (r.ok) return r;
    if ((r.status === 429 || r.status >= 500) && n < 6) { await sleep(Number(r.headers.get('retry-after')) * 1000 || 4000 * 2 ** n); continue; }
    throw new Error(`${r.status} ${u}`);
  }
}
async function api(base, params) {
  const u = new URL(base);
  for (const [k, v] of Object.entries({ format: 'json', formatversion: '2', ...params })) u.searchParams.set(k, v);
  return (await get(u)).json();
}

/** Lead images for every article in one request. */
async function leadFiles(articles) {
  const j = await api('https://en.wikipedia.org/w/api.php', { action: 'query', titles: articles.join('|'), prop: 'pageimages', piprop: 'name', redirects: '1' });
  const back = new Map(articles.map((a) => [a, a]));
  for (const r of j.query.normalized || []) back.set(r.to, back.get(r.from) ?? r.from);
  for (const r of j.query.redirects || []) back.set(r.to, back.get(r.from) ?? r.from);
  const out = {};
  for (const p of j.query.pages) if (p.pageimage) out[back.get(p.title) ?? p.title] = `File:${p.pageimage}`;
  return out;
}

/** Commons metadata for every file in one request. */
async function infos(files) {
  const j = await api('https://commons.wikimedia.org/w/api.php', {
    action: 'query', titles: files.join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata|size', iiurlwidth: '480',
  });
  const back = new Map(files.map((f) => [f, f]));
  for (const r of j.query.normalized || []) back.set(r.to, r.from);
  const out = {};
  for (const p of j.query.pages) {
    if (!p.imageinfo) continue;
    const ii = p.imageinfo[0], m = ii.extmetadata || {};
    out[back.get(p.title) ?? p.title] = {
      file: p.title, page: ii.descriptionurl, thumb: ii.thumburl, w: ii.width, h: ii.height,
      licence: strip(m.LicenseShortName?.value), licenceUrl: m.LicenseUrl?.value || '',
      author: strip(m.Artist?.value) || 'Unknown', credit: strip(m.Credit?.value),
    };
  }
  return out;
}

const credits = [];
const refused = [];
if (!listOnly) { await mkdir(OUT, { recursive: true }); await mkdir(rawDir, { recursive: true }); }
const leads = await leadFiles(PEOPLE.filter(([id]) => !FILES[id]).map(([, a]) => a));
const fileOf = Object.fromEntries(PEOPLE.map(([id, a]) => [id, FILES[id] || leads[a]]));
const meta = await infos(Object.values(fileOf).filter(Boolean));
for (const [id, article] of PEOPLE) {
  const file = fileOf[id];
  if (!file) { refused.push(`${id}: no lead image`); continue; }
  const i = meta[file];
  if (!i) { refused.push(`${id}: ${file} not on Commons`); continue; }
  const kind = OK(i.licence);
  console.log(`${kind ? 'ok ' : 'NO '} ${id.padEnd(12)} ${i.licence.padEnd(22)} ${file}  · ${i.author.slice(0, 60)}`);
  if (!kind) { refused.push(`${id}: ${i.licence} (${file})`); continue; }
  if (listOnly) continue;
  const out = path.join(OUT, `${id}.webp`);
  credits.push({ id, name: article, file: i.file.replace(/^File:/, ''), source: i.page, author: i.author, licence: i.licence, licenceUrl: i.licenceUrl, kind });
  if (existsSync(out)) continue; // already fetched on an earlier run
  const r = await get(i.thumb);
  const raw = path.join(rawDir, `${id}${path.extname(new URL(i.thumb).pathname) || '.jpg'}`);
  await writeFile(raw, Buffer.from(await r.arrayBuffer()));
  // square crop weighted to the top third (faces sit high in portraits), 240 px, WebP
  execFileSync('magick', [raw + '[0]', '-auto-orient', '-colorspace', 'sRGB', '-resize', '240x240^', '-gravity', 'north', '-crop', '240x240+0+0', '+repage', '-strip', '-quality', '82', out]);
  await sleep(1200); // be gentle with the image servers
}

if (!listOnly) {
  await writeFile(path.join(OUT, 'credits.json'), JSON.stringify(credits, null, 2) + '\n');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rows = credits.map((c) => `      <li><img src="portraits/${c.id}.webp" alt="" width="56" height="56" loading="lazy"><div><strong>${esc(c.name)}</strong><br>
        <a href="${esc(c.source)}">${esc(c.file)}</a> · ${esc(c.author)} · ${c.licenceUrl ? `<a href="${esc(c.licenceUrl)}">${esc(c.licence)}</a>` : esc(c.licence)}${c.kind === 'by-sa' ? ' · resized copy shared under the same licence' : ''}${c.kind !== 'pd' ? ' · cropped and resized' : ''}</div></li>`).join('\n');
  await writeFile('public/credits.html', `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Image credits · The journey of the apple</title>
  <style>
    body { margin: 0; padding: 48px 24px 80px; background: #2A1A14; color: #FFF1DE; font: 15px/1.55 system-ui, sans-serif; }
    main { max-width: 760px; margin: 0 auto; }
    h1 { font-size: 30px; margin: 0 0 8px; font-weight: 600; }
    p { color: #D9B48C; }
    ul { list-style: none; padding: 0; display: grid; gap: 14px; }
    li { display: grid; grid-template-columns: 56px 1fr; gap: 14px; align-items: start; }
    img { border-radius: 50%; display: block; }
    a { color: #F4D27A; word-break: break-word; }
  </style>
</head>
<body>
  <main>
    <h1>Image credits</h1>
    <p>Every portrait on the discovery cards comes from Wikimedia Commons and is in the public domain or under a free Creative Commons licence. Each was cropped to a square and resized. The LIGO card uses a monogram, not a photo. Everything else on the page is original. <a href="./">Back to the page</a></p>
    <ul>
${rows}
    </ul>
  </main>
</body>
</html>
`);
  console.log(`wrote ${credits.length} portraits`);
}
if (refused.length) { console.log('refused:\n  ' + refused.join('\n  ')); }
