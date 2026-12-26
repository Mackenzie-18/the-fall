// Control dock: a small fixed bar of real controls (<button>, <input type=range>, toggles) for the
// current chapter, outside the aria-hidden HUD, so every scene gesture also works by keyboard and tap.
// Layers add controls through ctx.controls when they are created and remove them on dispose().
// Each control (and each hint) has a window in the chapter's own t (o.when = [a, b]): it shows only while
// the scene it drives is on screen, and the dock fades out when nothing is in its window.
// A hint chip in the chapter's accent colour sits above the bar until that part is first used.
import { gsap } from 'gsap';

let uid = 0;

export function createDock({ reduced }) {
  const root = document.createElement('aside');
  root.className = 'dock';
  root.setAttribute('aria-label', 'Try it: controls for this chapter');
  root.hidden = true;
  const hint = document.createElement('p');
  hint.className = 'dock__hint';
  hint.setAttribute('aria-hidden', 'true');
  const bar = document.createElement('div');
  bar.className = 'dock__bar';
  root.append(hint, bar);
  document.body.append(root);

  const sets = new Map();   // k -> { el, items: [{ el, a, b, on }], hints: [{ text, a, b, used }] }
  let cur = -1, shown = -1, t = 0, live = false, hintNow = null;
  const html = document.documentElement;
  const setH = () => html.style.setProperty('--dock-h', `${live ? root.offsetHeight : 0}px`);
  const ro = new ResizeObserver(setH);
  ro.observe(root);
  const inWin = (o) => t >= o.a && t <= o.b;

  /** Show or hide the whole dock; fades unless reduced motion. */
  function setLive(on) {
    if (on === live) return;
    live = on;
    html.classList.toggle('has-dock', on);
    gsap.killTweensOf(root);
    if (on) {
      root.hidden = false; setH();
      if (reduced) gsap.set(root, { autoAlpha: 1 });
      else gsap.fromTo(root, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35, ease: 'power2.out' });
    } else if (reduced) { root.hidden = true; setH(); }
    else gsap.to(root, { autoAlpha: 0, duration: 0.22, ease: 'power1.in', onComplete: () => { root.hidden = true; setH(); } });
  }
  function paint() {
    const set = sets.get(cur);
    if (shown !== cur) {
      for (const [k, s] of sets) s.el.hidden = k !== cur;
      shown = cur;
    }
    let n = 0;
    if (set) for (const it of set.items) {
      const vis = it.on && inWin(it);
      if (it.el.hidden === vis) it.el.hidden = !vis;
      if (vis) n++;
    }
    setLive(n > 0);
    let h = null;
    if (set && n > 0) for (const o of set.hints) if (inWin(o)) { h = o; break; }
    if (h !== hintNow) { hintNow = h; if (h) hint.textContent = h.text; }
    const hOn = !!h && !h.used;
    if (hOn !== hint.classList.contains('is-on')) hint.classList.toggle('is-on', hOn);
  }

  function scope(k) {
    if (!sets.has(k)) {
      const el = document.createElement('div');
      el.className = 'dock__set';
      // a layer made after its chapter became current (reduced motion makes only the current one; a
      // long jump can land before the layer) shows its set straight away
      el.hidden = k !== cur;
      el.dataset.k = k;
      bar.append(el);
      sets.set(k, { el, items: [], hints: [] });
    }
    const set = sets.get(k);
    const own = [], ownHints = [];
    // marks the part on screen now as used: its hint chip goes
    const used = () => { for (const o of set.hints) if (inWin(o)) o.used = true; if (cur === k) paint(); };
    const off = (o) => reduced && !o?.allowReduced;
    const item = (el) => set.items.find((it) => it.el === el);
    const wrap = (el, when = [0, 1]) => {
      const it = { el, a: when[0], b: when[1], on: !el.hidden };
      own.push(it);
      set.items.push(it);
      el.hidden = true;
      set.el.append(el);
      if (cur === k) paint();
      return {
        el,
        show(on) { if (it.on === on) return; it.on = on; if (cur === k) paint(); },
      };
    };
    const noop = { el: null, show() {}, set() {}, get value() { return 0; } };

    return {
      used,
      /** A hint chip for the part of the chapter in when = [a, b] (default: all of it). */
      hint(text, when = [0, 1]) {
        const o = { text, a: when[0], b: when[1], used: false };
        set.hints.push(o); ownHints.push(o);
        if (cur === k) paint();
      },

      button(label, onClick, o) {
        if (off(o)) return noop;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'dock__btn';
        if (o?.last) b.style.order = '9';
        // the generic ↻ Replay steps aside while a chapter has its own replay control ("Drop again", "Fire a neutron")
        if (o?.generic) { b.dataset.generic = 'replay'; b.hidden = set.el.querySelector('[data-replaces]') != null; }
        if (o?.replaces) { b.dataset.replaces = 'replay'; for (const g of set.el.querySelectorAll('[data-generic]')) item(g).on = false; }
        b.innerHTML = o?.icon ? `<span aria-hidden="true">${o.icon}</span> ${label}` : label;
        b.addEventListener('click', () => { used(); onClick(); });
        return wrap(b, o?.when);
      },

      slider({ label, min, max, step = 'any', value, format = (v) => String(v), onInput, allowReduced, when }) {
        if (off({ allowReduced })) return noop;
        const id = `dock-${++uid}`;
        const box = document.createElement('div');
        box.className = 'dock__slider';
        box.innerHTML = `<label class="dock__label" for="${id}">${label}</label><input id="${id}" type="range" min="${min}" max="${max}" step="${step}"><output class="dock__out" for="${id}"></output>`;
        const input = box.querySelector('input'), out = box.querySelector('output');
        const show = (v) => { const txt = format(v); out.textContent = txt; input.setAttribute('aria-valuetext', txt); };
        input.value = value; show(+input.value);
        input.addEventListener('input', () => { used(); const v = +input.value; show(v); onInput(v); });
        const w = wrap(box, when);
        // (Object.assign would read a getter once and copy the number, so value is defined as a live property)
        Object.defineProperty(w, 'value', { get: () => +input.value });
        return Object.assign(w, {
          input,
          /** Set from the scene (no onInput). */
          set(v) { if (document.activeElement === input) return; input.value = v; show(+input.value); },
          label(v) { show(v); },
        });
      },

      toggle({ label, states, value = true, onChange, allowReduced, when }) {
        if (off({ allowReduced })) return noop;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'dock__toggle';
        let on = value;
        const draw = () => { b.setAttribute('aria-pressed', String(on)); b.innerHTML = `${label}: <b>${on ? states[0] : states[1]}</b>`; };
        draw();
        b.addEventListener('click', () => { used(); on = !on; draw(); onChange(on); });
        return Object.defineProperty(Object.assign(wrap(b, when), { set(v) { on = !!v; draw(); } }), 'value', { get: () => on });
      },

      /** A 2D pad: drag the dot, or focus it and use the arrow keys (Home centres). x, y in −1…1. */
      pad({ label, onMove, describe = (x, y) => `${x.toFixed(2)}, ${y.toFixed(2)}`, when }) {
        if (off()) return noop;
        const box = document.createElement('div');
        box.className = 'dock__pad';
        const id = `dock-${++uid}`;
        box.innerHTML = `<span class="dock__label" id="${id}">${label}</span><button type="button" class="dock__padbox" aria-labelledby="${id}" aria-describedby="${id}-d"><i class="dock__paddot"></i></button><span class="visually-hidden" id="${id}-d">Arrow keys move it, Home centres it.</span><output class="visually-hidden" aria-live="polite"></output>`;
        const padEl = box.querySelector('.dock__padbox'), dot = box.querySelector('.dock__paddot'), out = box.querySelector('output');
        const p = { x: 0, y: 0 };
        const draw = () => { dot.style.transform = `translate(${p.x * 13}px, ${-p.y * 13}px)`; };
        const move = (x, y, announce) => {
          const r = Math.hypot(x, y); if (r > 1) { x /= r; y /= r; }
          p.x = x; p.y = y; draw(); onMove(x, y);
          if (announce) out.textContent = describe(x, y);
        };
        padEl.addEventListener('keydown', (e) => {
          const d = 0.12, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key];
          if (m) { e.preventDefault(); used(); move(p.x + m[0], p.y + m[1], true); }
          else if (e.key === 'Home') { e.preventDefault(); used(); move(0, 0, true); }
        });
        let dragging = false;
        const fromEvent = (e) => { const r = padEl.getBoundingClientRect(); move(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1), false); };
        padEl.addEventListener('pointerdown', (e) => { dragging = true; padEl.setPointerCapture(e.pointerId); used(); fromEvent(e); });
        padEl.addEventListener('pointermove', (e) => { if (dragging) fromEvent(e); });
        padEl.addEventListener('pointerup', () => { dragging = false; out.textContent = describe(p.x, p.y); });
        return Object.defineProperty(Object.assign(wrap(box, when), { set(x, y) { p.x = x; p.y = y; draw(); } }), 'value', { get: () => p });
      },

      counter({ label = '', when } = {}) {
        if (off()) return noop;
        const o = document.createElement('output');
        o.className = 'dock__count';
        o.setAttribute('aria-live', 'polite');
        o.setAttribute('aria-label', label);
        return Object.assign(wrap(o, when), { set(text) { if (o.textContent !== text) o.textContent = text; } });
      },

      dispose() {
        for (const it of own) { it.el.remove(); set.items.splice(set.items.indexOf(it), 1); }
        for (const o of ownHints) set.hints.splice(set.hints.indexOf(o), 1);
        own.length = 0; ownHints.length = 0;
        if (!set.el.querySelector('[data-replaces]')) for (const g of set.el.querySelectorAll('[data-generic]')) item(g).on = true;
        if (!set.el.children.length) { set.el.remove(); sets.delete(k); if (shown === k) shown = -1; }
        if (cur === k) paint();
      },
    };
  }

  return {
    root,
    scope,
    /** Called when the current chapter changes: cross-fade to its controls. */
    setCurrent(k, tNow = 0) {
      if (k === cur) return;
      cur = k; t = tNow;
      if (!live || reduced) { paint(); return; }
      gsap.killTweensOf(bar);
      gsap.to(bar, { autoAlpha: 0, duration: 0.16, ease: 'power1.in', onComplete: () => { paint(); gsap.to(bar, { autoAlpha: 1, duration: 0.28, ease: 'power1.out' }); } });
    },
    /** Every frame: the current chapter's local t, which decides which controls are in their window. */
    setT(tNow) {
      if (tNow === t) return;
      t = tNow;
      paint();
    },
    /** For QA: the labels of the current chapter's visible controls. */
    labels() {
      const set = sets.get(cur);
      return set ? [...set.el.children].filter((c) => !c.hidden).map((c) => c.textContent.trim()) : [];
    },
  };
}
