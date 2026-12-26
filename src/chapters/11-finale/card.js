// The finale's accessible half: ten real <button>s pinned over the orbiting shards (Tab order is era
// order), and the discovery card, a proper modal dialog with a focus trap. All text comes from
// src/content/chapters.js; portraits load only when a card opens, credited from credits.json.
import { gsap } from 'gsap';

let creditsP = null;
function credits() {
  creditsP ??= fetch(`${import.meta.env.BASE_URL}portraits/credits.json`)
    .then((r) => (r.ok ? r.json() : []))
    .then((list) => new Map(list.map((c) => [c.id, c])))
    .catch(() => new Map());
  return creditsP;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LIGHT = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 > 0.55;
};

/**
 * @param host  the finale <section> (accessible, unlike the aria-hidden HUD)
 * @param eras  chapters 1..10 (content objects)
 * @param o     { onPick(i|-1), onOpen(i, tl, card), onClose(tl), reduced }
 */
export function createCards(host, eras, o) {
  const N = eras.length;
  const layer = document.createElement('div');
  layer.className = o.reduced ? 'shards shards--reduced' : 'shards';
  layer.setAttribute('role', 'group');
  layer.setAttribute('aria-label', 'Ten pieces of the apple, one for each era. Open one to meet its discoverers.');
  const btns = eras.map((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'shard-btn';
    b.dataset.noWhirl = '';
    b.dataset.shard = i;
    const n = c.discoveries?.length ?? 0;
    b.setAttribute('aria-label', `${c.title}, ${c.years}: meet ${n} discoverer${n === 1 ? '' : 's'}`);
    b.style.setProperty('--shard', c.palette.accent);
    b.tabIndex = -1;
    b.addEventListener('focus', () => o.onPick(i));
    b.addEventListener('blur', () => { if (openI < 0) o.onPick(-1); });
    b.addEventListener('click', () => open(i));
    if (o.reduced) {
      // no scene pointer under reduced motion: the buttons themselves take the pointer
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && openI < 0) o.onPick(i); });
      b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && openI < 0 && document.activeElement !== b) o.onPick(-1); });
    }
    layer.appendChild(b);
    return { b, x: -1e4, y: -1e4, on: false };
  });
  host.appendChild(layer);

  // ── the dialog ──
  const dlg = document.createElement('div');
  dlg.className = 'era-card';
  dlg.hidden = true;
  dlg.setAttribute('role', 'dialog');
  dlg.setAttribute('aria-modal', 'true');
  dlg.setAttribute('aria-labelledby', 'era-card-title');
  dlg.dataset.noWhirl = '';
  dlg.innerHTML = `
    <div class="era-card__scrim" data-close></div>
    <div class="era-card__panel" data-lenis-prevent>
      <button type="button" class="era-card__x" data-close aria-label="Close">×</button>
      <p class="era-card__years"></p>
      <h2 class="era-card__title" id="era-card-title"></h2>
      <ul class="era-card__people"></ul>
    </div>`;
  document.body.appendChild(dlg);
  const panel = dlg.querySelector('.era-card__panel');
  const list = dlg.querySelector('.era-card__people');
  const scrim = dlg.querySelector('.era-card__scrim');
  dlg.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...dlg.querySelectorAll('button, a[href]')].filter((el) => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  let openI = -1, tl = null, enabled = false;

  async function fill(i) {
    const c = eras[i], p = c.palette;
    dlg.style.setProperty('--era-bg', p.bg);
    dlg.style.setProperty('--era-ink', p.ink);
    dlg.style.setProperty('--era-accent', p.accent);
    dlg.style.setProperty('--era-muted', p.muted);
    dlg.classList.toggle('era-card--paper', LIGHT(p.bg));
    dlg.querySelector('.era-card__years').textContent = c.years;
    dlg.querySelector('.era-card__title').textContent = c.title;
    const cr = await credits();
    list.innerHTML = (c.discoveries || []).map((d) => {
      const ids = d.portrait == null ? [] : [].concat(d.portrait);
      const frames = ids.length
        ? ids.map((id) => {
          const k = cr.get(id);
          const alt = k ? `Portrait of ${k.name} (${k.author})` : `Portrait of ${d.name}`;
          return `<span class="seed"><img src="${import.meta.env.BASE_URL}portraits/${id}.webp" alt="${esc(alt)}" width="120" height="120" decoding="async"></span>`;
        }).join('')
        : `<span class="seed seed--mono" aria-hidden="true"><span>${esc(d.name.slice(0, 4))}</span></span>`;
      const credit = ids.map((id) => {
        const k = cr.get(id);
        if (!k) return '';
        const lic = k.licenceUrl ? `<a href="${esc(k.licenceUrl)}" target="_blank" rel="noopener">${esc(k.licence)}</a>` : esc(k.licence);
        return `<span><a href="${esc(k.source)}" target="_blank" rel="noopener">${esc(k.name)}</a>: ${esc(k.author)}, ${lic}</span>`;
      }).filter(Boolean).join(' · ');
      return `<li class="person">
        <div class="person__frames${ids.length > 1 ? ' person__frames--pair' : ''}">${frames}</div>
        <div class="person__body">
          <h3 class="person__name">${esc(d.name)}</h3>
          <p class="person__meta"><span>${esc(d.life)}</span><span>${esc(d.year)}</span></p>
          <p class="person__what">${esc(d.what)}</p>
          <p class="person__text">${esc(d.text)}</p>
          ${credit ? `<p class="person__credit">${credit}</p>` : ''}
        </div>
      </li>`;
    }).join('');
  }

  async function open(i) {
    if (openI >= 0 || !enabled) return;
    openI = i;
    o.onPick(i);
    await fill(i);
    if (openI !== i) return;
    dlg.hidden = false;
    document.documentElement.classList.add('has-modal');
    window.dispatchEvent(new CustomEvent('fall:modal', { detail: true }));
    tl?.kill();
    tl = gsap.timeline();
    o.onOpen(i, tl);
    const seeds = list.querySelectorAll('.person');
    if (o.reduced) {
      tl.fromTo([scrim, panel], { opacity: 0 }, { opacity: 1, duration: 0.35, ease: 'power1.out' }, 0);
    } else {
      tl.fromTo(scrim, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power2.out' }, 0.1);
      // the card unfolds sideways from the split line as the halves hinge open
      tl.fromTo(panel, { opacity: 0, scaleX: 0.04, scaleY: 0.86 }, { opacity: 1, scaleX: 1, scaleY: 1, duration: 0.75, ease: 'expo.out' }, 0.5);
      tl.fromTo(seeds, { opacity: 0, y: 14, scale: 0.92 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'power3.out', stagger: 0.07 }, 0.78);
    }
    panel.scrollTop = 0;
    tl.call(() => dlg.querySelector('.era-card__x').focus({ preventScroll: true }), null, o.reduced ? 0.05 : 0.6);
  }

  function close(instant = false) {
    if (openI < 0) return;
    const i = openI;
    // closed from here on: the shard buttons come back while the panel folds away
    openI = -1;
    tl?.kill();
    const done = () => {
      dlg.hidden = true;
      list.innerHTML = '';
      document.documentElement.classList.remove('has-modal');
      window.dispatchEvent(new CustomEvent('fall:modal', { detail: false }));
    };
    if (instant) { o.onClose(null); done(); o.onPick(-1); return; }
    tl = gsap.timeline({ onComplete: done });
    tl.to([panel, scrim], { opacity: 0, duration: 0.28, ease: 'power2.in' }, 0);
    if (!o.reduced) tl.to(panel, { scaleX: 0.04, duration: 0.3, ease: 'power3.in' }, 0);
    o.onClose(tl);
    // focus goes back to the shard's button, which plucks it again
    const s = btns[i];
    if (enabled) { s.on = true; s.b.style.visibility = ''; s.b.focus({ preventScroll: true }); } else o.onPick(-1);
  }

  return {
    get openIndex() { return openI; },
    open, close,
    /** Show or hide the buttons (only once the orbit is live). */
    enable(on) {
      if (on === enabled) return;
      enabled = on;
      layer.classList.toggle('is-live', on);
      for (const s of btns) s.b.tabIndex = on ? 0 : -1;
      if (!on && btns.some((s) => s.b === document.activeElement)) document.activeElement.blur();
    },
    /** Pin button i over its shard (screen px); written only when it moves by more than half a pixel. */
    place(i, x, y, size, visible) {
      const s = btns[i];
      if (visible !== s.on) { s.on = visible; s.b.style.visibility = visible ? '' : 'hidden'; }
      if (!visible || (Math.abs(x - s.x) < 0.5 && Math.abs(y - s.y) < 0.5)) return;
      s.x = x; s.y = y;
      s.b.style.transform = `translate3d(${(x - size / 2).toFixed(1)}px, ${(y - size / 2).toFixed(1)}px, 0)`;
      s.b.style.width = s.b.style.height = `${size | 0}px`;
    },
    dispose() {
      close(true);
      tl?.kill();
      layer.remove();
      dlg.remove();
    },
  };
}
