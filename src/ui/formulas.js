// Formula draw-in (symbol by symbol, scrubbed to scroll) and hover captions per symbol.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

function glyphs(math) {
  // KaTeX leaf glyph spans: element children-free spans with visible text, plus fraction rules and radicals.
  const html = math.querySelector('.katex-html');
  if (!html) return [];
  const out = [];
  html.querySelectorAll('span').forEach((s) => {
    if (s.children.length === 0 && (s.textContent.replace(/\u200b/g, '').trim() || s.classList.contains('frac-line'))) out.push(s);
    else if (s.classList.contains('hide-tail') || (s.tagName === 'SPAN' && s.querySelector(':scope > svg'))) out.push(s);
  });
  return out;
}

export function setupFormulas(root, { reduced }) {
  if (document.documentElement.classList.contains('is-mobile')) {
    // one fixed stack at a time: on while the group's span (in chapter progress) is current
    for (const box of root.querySelectorAll('.formula-group')) {
      ScrollTrigger.create({ trigger: box, start: 'top top', end: 'bottom top', toggleClass: { targets: box, className: 'is-on' } });
    }
  }
  const cards = [...root.querySelectorAll('.formula')];
  for (const card of cards) {
    const math = card.querySelector('.formula__math');
    const g = glyphs(math);
    if (reduced || !g.length) { card.classList.add('is-drawn'); continue; }
    // On mobile the stack is fixed to the bottom of the screen while its group's span is under the
    // top of the viewport (see setupPinnedGroups), so it draws in from the group's own box.
    const box = document.documentElement.classList.contains('is-mobile') ? card.closest('.formula-group') : null;
    const pinned = !!box; // finale cards are not in a group and scroll normally
    const trigger = box || card;
    const tl = gsap.timeline({
      scrollTrigger: pinned
        ? { trigger, start: 'top top', end: () => `+=${Math.min(trigger.offsetHeight * 0.4, innerHeight * 0.8)}`, scrub: 0.6 }
        : { trigger, start: 'top 92%', end: 'top 52%', scrub: 0.6 },
    });
    tl.fromTo(card, { autoAlpha: 0, y: 28 }, { autoAlpha: 1, y: 0, duration: 0.25, ease: 'power2.out' }, 0)
      .fromTo(card.querySelector('.formula__name'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, 0.05)
      .fromTo(g, { autoAlpha: 0, yPercent: 35, filter: 'blur(6px)' },
        { autoAlpha: 1, yPercent: 0, filter: 'blur(0px)', duration: 0.3, stagger: { each: 0.7 / g.length }, ease: 'power3.out' }, 0.1)
      .fromTo(math, { '--glow': 1 }, { '--glow': 0.35, duration: 0.4 }, 0.6);
  }

  // Hover / focus captions, one shared tooltip.
  const tip = document.createElement('div');
  tip.className = 'symtip';
  tip.setAttribute('aria-hidden', 'true');
  document.body.append(tip);
  let current = null;
  const show = (el) => {
    current = el;
    tip.textContent = el.dataset.cap;
    const r = el.getBoundingClientRect();
    tip.classList.add('is-on');
    const tw = tip.offsetWidth;
    const x = Math.min(window.innerWidth - tw - 12, Math.max(12, r.left + r.width / 2 - tw / 2));
    tip.style.transform = `translate(${x}px, ${r.top - tip.offsetHeight - 10}px)`;
    el.classList.add('is-hot');
  };
  const hide = () => { tip.classList.remove('is-on'); current?.classList.remove('is-hot'); current = null; };
  root.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('[data-cap]');
    if (el && el !== current) { hide(); show(el); } else if (!el && current) hide();
  });
  root.addEventListener('pointerleave', hide);
  window.addEventListener('scroll', hide, { passive: true });
  ScrollTrigger.refresh();
}

/** Click a formula (or its "Copy TeX" button) to copy its LaTeX. A status toast says so. */
export function setupCopyTex(root) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  document.body.append(toast);
  let timer = 0;
  const say = (text) => {
    toast.textContent = text;
    toast.classList.add('is-on');
    clearTimeout(timer);
    timer = setTimeout(() => toast.classList.remove('is-on'), 1600);
  };
  const copy = async (tex) => {
    try {
      await navigator.clipboard.writeText(tex);
    } catch {
      const ta = Object.assign(document.createElement('textarea'), { value: tex });
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.append(ta); ta.select();
      try { document.execCommand('copy'); } catch { say('Could not copy'); ta.remove(); return; }
      ta.remove();
    }
    say('Copied LaTeX');
  };
  document.addEventListener('click', (e) => {
    const btn = e.target.closest?.('.formula__copy');
    const math = !btn && e.target.closest?.('.formula__math');
    if (!btn && !math) return;
    // leave a deliberate text selection alone
    if (math && String(window.getSelection?.() || '').length > 0) return;
    const card = (btn || math).closest('.formula');
    if (card?.dataset.tex) copy(card.dataset.tex);
  });
  root.querySelectorAll('.formula__math').forEach((m) => { m.title = 'Click to copy the LaTeX'; });
}
