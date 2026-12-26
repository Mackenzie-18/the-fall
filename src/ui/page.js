// Builds the real, readable HTML for every chapter from content/chapters.js.
// WebGL is decoration on top of this document.
import katex from 'katex';
import { KATEX_MACROS } from '../content/chapters.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function renderTex(el, tex, display = true) {
  katex.render(tex, el, {
    displayMode: display, throwOnError: false, output: 'htmlAndMathml', strict: false,
    trust: (ctx) => ctx.command === '\\htmlData', macros: { ...KATEX_MACROS },
  });
}

/** The TeX as a reader would type it: \\sym{key}{X} (our hover-caption wrapper) becomes X. */
export function plainTex(tex) {
  let out = '', i = 0;
  const group = (j) => { // tex[j] === '{' → [inner, index after the closing brace]
    let d = 0;
    for (let e = j; e < tex.length; e++) {
      if (tex[e] === '\\') { e++; continue; }
      if (tex[e] === '{') d++;
      else if (tex[e] === '}' && --d === 0) return [tex.slice(j + 1, e), e + 1];
    }
    return [tex.slice(j + 1), tex.length];
  };
  while (i < tex.length) {
    if (tex.startsWith('\\sym{', i)) {
      const [, after] = group(i + 4);
      const [inner, end] = group(after);
      out += plainTex(inner);
      i = end;
    } else out += tex[i++];
  }
  return out;
}

function formulaCard(f, id) {
  const card = document.createElement('figure');
  card.className = 'formula';
  card.id = id;
  const caption = document.createElement('figcaption');
  caption.className = 'formula__name';
  caption.textContent = f.name;
  const math = document.createElement('div');
  math.className = 'formula__math';
  renderTex(math, f.tex);
  math.querySelectorAll('[data-s]').forEach((n) => {
    const cap = f.symbols?.[n.dataset.s];
    if (cap) n.dataset.cap = cap;
  });
  const details = document.createElement('details');
  details.className = 'formula__symbols';
  details.innerHTML = `<summary>What the symbols mean</summary><dl>${Object.entries(f.symbols || {})
    .map(([k, v]) => `<div><dt>${esc(symbolLabel(math, k))}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  card.dataset.tex = plainTex(f.tex);
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'formula__copy';
  copy.innerHTML = `Copy TeX<span class="visually-hidden">: ${esc(f.name)}</span>`;
  card.append(caption, math, details, copy);
  return card;
}

function symbolLabel(math, key) {
  const n = math.querySelector(`[data-s="${key}"]`);
  return n ? n.textContent.trim() : key;
}

export function buildPage(chapters, root) {
  const sections = [];
  chapters.forEach((c, k) => {
    const sec = document.createElement('section');
    sec.className = `chapter chapter--${c.kind || 'era'}`;
    sec.id = c.id;
    sec.dataset.k = k;
    sec.style.setProperty('--len', c.len);
    sec.setAttribute('aria-labelledby', `${c.id}-title`);

    if (c.kind === 'intro') {
      sec.innerHTML = `
        <div class="intro">
          <p class="eyebrow">A scroll-driven history of physics</p>
          <h1 id="${c.id}-title" class="intro__title">The journey of the apple</h1>
          <p class="intro__lede">One green apple falls from the top of this page to the bottom. On the way down it passes through every era of physics, and ripens as it goes.</p>
          <p class="intro__hint" aria-hidden="true"><span class="intro__hint-line"></span>Scroll to let it fall</p>
        </div>`;
    } else if (c.kind === 'finale') {
      sec.innerHTML = `
        <header class="chapter__head">
          <p class="eyebrow"><span class="eyebrow__num">${String(c.num).padStart(2, '0')}</span> ${esc(c.years)}</p>
          <h2 id="${c.id}-title" class="chapter__title">${esc(c.title)}</h2>
          ${c.text.map((p) => `<p class="chapter__text">${esc(p)}</p>`).join('')}
        </header>
        <div class="finale" data-finale>
          <div class="finale__formulas"></div>
          <ol class="finale__laws">${c.closing.laws.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
          <p class="finale__line">${esc(c.closing.line)}</p>
          <button class="btn btn--again" type="button" data-again>Fall again</button>
          <p class="finale__credits">Each piece of the apple opens onto an era’s discoverers. <a href="${import.meta.env.BASE_URL}credits.html">Image credits</a></p>
        </div>`;
      const fBox = sec.querySelector('.finale__formulas');
      c.closing.formulas.forEach((f, i) => fBox.append(formulaCard(f, `${c.id}-f${i}`)));
    } else {
      sec.innerHTML = `
        <header class="chapter__head">
          <p class="eyebrow"><span class="eyebrow__num">${String(c.num).padStart(2, '0')}</span> ${esc(c.years)}</p>
          <h2 id="${c.id}-title" class="chapter__title">${esc(c.title)}</h2>
          <p class="chapter__people"><span class="visually-hidden">Key people: </span>${c.people.map(esc).join(' · ')}</p>
          ${c.text.map((p) => `<p class="chapter__text">${esc(p)}</p>`).join('')}
        </header>`;
      (c.groups || []).forEach((g, gi) => {
        const box = document.createElement('div');
        box.className = 'formula-group';
        box.style.top = `${g.at * 100}%`;
        box.style.setProperty('--span', g.span ?? 0.25);
        const stack = document.createElement('div');
        stack.className = 'formula-group__stack';
        g.formulas.forEach((f, fi) => stack.append(formulaCard(f, `${c.id}-f${gi}-${fi}`)));
        if (g.feynman) stack.append(feynmanSvg());
        box.append(stack);
        sec.append(box);
      });
    }
    const hud = document.createElement('div');
    hud.className = 'moment-note';
    if (c.moment) hud.innerHTML = `<span class="visually-hidden">Animation: </span>${esc(c.moment)}`;
    sec.prepend(hud);
    root.append(sec);
    sections.push(sec);
  });
  return sections;
}

// e⁻ e⁺ → γ γ, s-channel-free (t-channel) annihilation diagram, drawn as original SVG.
function feynmanSvg() {
  const wrap = document.createElement('figure');
  wrap.className = 'feynman';
  wrap.innerHTML = `
  <svg viewBox="0 0 240 130" role="img" aria-labelledby="fey-t">
    <title id="fey-t">Feynman diagram: an electron and a positron annihilate into two photons, joined by a virtual electron line.</title>
    <defs><marker id="arr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="currentColor"/></marker></defs>
    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
      <path d="M20 20 L110 35" marker-end="url(#arr)"/><path d="M110 35 L110 95"/><path d="M20 110 L110 95" marker-start="url(#arr)"/>
      <path class="wavy" d="M110 35 q8 -10 16 0 t16 0 t16 0 t16 0 t16 0 t16 0"/>
      <path class="wavy" d="M110 95 q8 -10 16 0 t16 0 t16 0 t16 0 t16 0 t16 0"/>
    </g>
    <g fill="currentColor" font-size="12" font-family="var(--font-mono)">
      <text x="6" y="18">e⁻</text><text x="6" y="122">e⁺</text><text x="214" y="30">γ</text><text x="214" y="90">γ</text>
    </g>
  </svg>`;
  return wrap;
}
