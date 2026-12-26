import 'katex/dist/katex.min.css';
import './styles.css';
import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

import { chapters } from './content/chapters.js';
import { REGISTRY, H, ENTRY } from './chapters/index.js';
import { createRenderer } from './core/renderer.js';
import { createApple, createGhost, createSkinMaterial } from './apple/apple.js';
import { createState, resetState } from './core/state.js';
import { Tumble, TRANSITIONS } from './core/rotations.js';
import { CAMERA_MOVES } from './core/cameraMoves.js';
import { preparePalettes, PaletteMixer } from './core/palette.js';
import { clamp, seg, sstep } from './core/util.js';
import { createWhirl } from './core/whirl.js';
import { createBackdrop } from './core/backdrop.js';
import { createPointer } from './core/pointer.js';
import { createReplay } from './core/replay.js';
import { createDock } from './ui/dock.js';
import { buildPage } from './ui/page.js';
import { setupFormulas, setupCopyTex } from './ui/formulas.js';
import { buildTimeline } from './ui/timeline.js';
import { createSound } from './ui/sound.js';

gsap.registerPlugin(ScrollTrigger);

const params = new URLSearchParams(location.search);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || params.has('reduced');
const mobile = window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const N = chapters.length;
const CAM_DIST = mobile ? 7 : 5;
document.documentElement.classList.toggle('is-reduced', reduced);
document.documentElement.classList.toggle('is-mobile', mobile);

/* ------------------------------------------------------------------ document */
const main = document.querySelector('#story');
const sections = buildPage(chapters, main);
preparePalettes(chapters);
const mixer = new PaletteMixer();
mixer.set(chapters[0], chapters[0], 0);

/* ------------------------------------------------------------------ 3D */
const canvas = document.querySelector('#gl');
const R = createRenderer(canvas, { mobile });
const { scene, camera, renderer } = R;
const apple = createApple();
scene.add(apple.root);
const s = createState();
s.mobile = mobile; s.reduced = reduced;
const tumble = new Tumble();
const whirl = createWhirl({ apple, camera, size: R.size, reduced });
const router = createPointer({ camera, size: R.size, reduced, appleDistance: (nx, ny) => whirl.distance(nx, ny) });
const replay = createReplay();
const dock = createDock({ reduced });
const backdrop = createBackdrop({ chapters, mobile, reduced });
scene.add(backdrop.mesh);
const themeMeta = document.querySelector('meta[name="theme-color"]');
let themeHex = '';
const hudRoot = document.querySelector('#hud');
const sound = createSound();

/* ------------------------------------------------------------------ scroll */
let lenis = null;
if (!reduced) {
  lenis = new Lenis({ autoRaf: false, lerp: 0.085, wheelMultiplier: 0.9 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
}
gsap.ticker.lagSmoothing(0);

let tops = [], heights = [], vh = window.innerHeight, docMax = 1;
function measure() {
  vh = window.innerHeight;
  tops = sections.map((el) => el.offsetTop);
  heights = sections.map((el) => el.offsetHeight);
  heights[N - 1] = Math.max(1, heights[N - 1] - vh);
  docMax = Math.max(1, document.documentElement.scrollHeight - vh);
}
measure();

const rise = new Float32Array(N + 1);
const vis = new Float32Array(N);
function scrollModel(y) {
  let k = 0;
  for (let j = 0; j < N; j++) if (y >= tops[j] - 0.5) k = j;
  for (let j = 0; j < N; j++) rise[j] = j === 0 ? 1 : sstep(-0.5, 0.2, (y - tops[j]) / vh);
  rise[N] = 0;
  for (let j = 0; j < N; j++) vis[j] = rise[j] * (1 - rise[j + 1]);
  let pj = 0;
  for (let j = 0; j < N; j++) if (rise[j] >= 0.999) pj = j;
  return { k, pj, pf: rise[pj + 1] || 0 };
}
const localT = (j, y) => (y - tops[j]) / heights[j];

/* ------------------------------------------------------------------ layers */
const layers = new Map(); // k -> { layer, hud, loading }
/** Reduced motion: the static t for chapter k. A chapter may list heroSteps [[fromT, staticT], ...] to switch
 *  its one still image as the reader scrolls on (the finale switches from the tap to the settled orbit). */
let lastRT = -1;
function heroAt(k, rawT) {
  const c = chapters[k], st = c.heroSteps;
  if (!st) return c.heroT ?? 0.5;
  let v = st[0][1];
  for (const [from, at] of st) if (rawT >= from) v = at;
  return v;
}
const project = (() => {
  const v = new THREE.Vector3();
  return (p, out) => {
    v.copy(p).project(camera);
    out.x = (v.x * 0.5 + 0.5) * R.size.w;
    out.y = (-v.y * 0.5 + 0.5) * R.size.h;
    out.z = v.z;
    return out;
  };
})();

function makeCtx(k) {
  const hud = document.createElement('div');
  hud.className = `hud hud--${chapters[k].id}`;
  hud.setAttribute('aria-hidden', 'true');
  hudRoot.append(hud);
  return {
    THREE, apple, renderer, camera, scene, hud, k, content: chapters[k], H, oy: -k * H,
    mobile, reduced, sound, camDist: CAM_DIST, palette: mixer.lin, project, pointer: s.pointer,
    ghost: (o) => createGhost(apple, o), skinMaterial: createSkinMaterial,
    // Phase 2: scene targets (pointer router), dock controls, and replays of this chapter's own t
    input: router.scope(k),
    controls: dock.scope(k),
    replay: (a, b, o) => playMoment(k, a, b, o),
    isCurrent: () => s.k === k,
  };
}

function disposeTree(o) {
  o.traverse((n) => {
    if (n.geometry && !n.geometry.userData.shared) n.geometry.dispose();
    const m = n.material;
    if (m) for (const mm of Array.isArray(m) ? m : [m]) {
      if (mm.userData?.shared) continue;
      for (const key in mm) { const v = mm[key]; if (v && v.isTexture && !v.userData?.shared) v.dispose(); }
      if (mm.uniforms) for (const key in mm.uniforms) { const v = mm.uniforms[key]?.value; if (v && v.isTexture && !v.userData?.shared) v.dispose(); }
      mm.dispose();
    }
  });
}

function manageLayers(y) {
  for (let j = 0; j < N; j++) {
    const t = localT(j, y);
    const want = reduced ? j === s.k : t > -0.35 && t < 1.3;
    const entry = layers.get(j);
    if (want && !entry) {
      const e = { layer: null, ctx: null, loading: true };
      layers.set(j, e);
      REGISTRY[j].load().then((mod) => {
        if (layers.get(j) !== e) return;
        e.ctx = makeCtx(j);
        e.layer = mod.default.create(e.ctx);
        e.layer.group.position.y = -j * H;
        scene.add(e.layer.group);
        e.loading = false;
      });
    } else if (!want && entry && !entry.loading) {
      scene.remove(entry.layer.group);
      entry.layer.dispose?.();
      disposeTree(entry.layer.group);
      entry.ctx.hud.remove();
      entry.ctx.input.dispose();
      entry.ctx.controls.dispose();
      layers.delete(j);
    }
  }
}

/* ------------------------------------------------------------------ frame */
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _prevNdc = new THREE.Vector3(), _ndc = new THREE.Vector3(), _bdNdc = new THREE.Vector3();
const timeline = buildTimeline(chapters, sections, jumpTo);
let last = performance.now();
let ready = false;
const debugEl = params.has('debug') ? Object.assign(document.createElement('pre'), { className: 'debug' }) : null;
if (debugEl) document.body.append(debugEl);
let fpsAcc = 0, fpsN = 0, fps = 0;
let lastK = -1;
const K_BURN = chapters.findIndex((c) => c.id === 'revolution');
let lastHalo = -1;

const perfBuf = new Float32Array(4096);
let perfN = 0;
function frame() {
  const now = performance.now();
  if (perfN < perfBuf.length) perfBuf[perfN++] = now - last;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  s.time += dt; s.dt = dt;
  const y = lenis ? lenis.scroll : window.scrollY;
  s.vel = lenis ? lenis.velocity : 0;

  const { k, pj, pf } = scrollModel(y);
  s.k = k;
  const realT = clamp(localT(k, y), 0, 1);
  // a replay stops as soon as the page scrolls on its own or the chapter changes
  if (replay.playing && (k !== replay.k || Math.abs(y - replayY) > 3)) replay.cancel();
  const t = reduced ? heroAt(k, realT) : replay.resolve(k, realT);
  s.t = t;
  manageLayers(y);
  if (k !== lastK) {
    sections.forEach((el, i) => el.classList.toggle('is-current', i === k));
    dock.setCurrent(k, t);
    if (reduced) { canvas.classList.remove('is-shown'); void canvas.offsetWidth; canvas.classList.add('is-shown'); }
    lastK = k;
  } else if (reduced && t !== lastRT) {
    // a heroSteps switch inside one chapter gets the same gentle fade as a chapter change
    canvas.classList.remove('is-shown'); void canvas.offsetWidth; canvas.classList.add('is-shown');
  }
  lastRT = t;
  dock.setT(t);

  resetState(s);
  // palette
  // over the burn the page colours follow how much of the screen has charred, not the scroll line
  const burning = pj === K_BURN && pf > 0 && pf < 1;
  const fPal = burning ? sstep(0.12, 0.5, pf) : pf;
  mixer.set(chapters[pj], chapters[Math.min(N - 1, pj + 1)], fPal);
  // once the ink has turned light, a smoky halo keeps it legible over what is left of the paper
  const halo = burning ? Math.round(sstep(0.35, 0.75, fPal) * (1 - sstep(0.7, 0.95, pf)) * 20) / 20 : 0;
  if (halo !== lastHalo) { lastHalo = halo; document.documentElement.style.setProperty('--halo', String(halo)); }
  scene.background.copy(mixer.lin.bg);
  scene.fog.color.copy(mixer.lin.bg);
  backdrop.update(pj, pf, mixer.lin.bg, s.time, R.size.w / R.size.h);
  // the browser chrome follows the page colour (only written when the hex changes)
  if (themeMeta && mixer._last.bg && mixer._last.bg !== themeHex) { themeHex = mixer._last.bg; themeMeta.setAttribute('content', themeHex); }

  // defaults: fall straight down the chapter's column, camera following
  const ripe = reduced ? clamp((k - 1 + t) / 10) : clamp((k - 1 + t) / 10);
  s.apple.u.uRipeness = ripe;
  s.apple.pos.set(0, -k * H - t * H, 0);
  tumble.update(s.apple.tumble, s.time, dt, s.vel);
  s.cam.target.copy(s.apple.pos);
  s.cam.pos.copy(s.apple.pos).add(_v.set(0, 0.15, CAM_DIST));

  // chapters: neighbours update their visuals, only the active one writes apple / camera / fx
  for (const [j, e] of layers) {
    if (e.loading) continue;
    // only the current chapter drives its labels; a neighbour's would freeze where they were after a jump
    const hudOn = j === k;
    if (e.hudOn !== hudOn) { e.hudOn = hudOn; e.ctx.hud.classList.toggle('is-off', !hudOn); }
    if (j === k) continue;
    e.layer.update(reduced ? heroAt(j, localT(j, y)) : localT(j, y), s, false, vis[j]);
  }
  const act = layers.get(k);
  if (act && !act.loading) act.layer.update(t, s, true, reduced ? 1 : vis[k]);

  // entry transition (rotation + camera move), keyed in the registry
  if (!reduced) {
    const p = seg(t, 0, ENTRY);
    if (p > 0 && p < 1) {
      TRANSITIONS[REGISTRY[k].rot](_q, p);
      s.apple.tumble.premultiply(_q);
      CAMERA_MOVES[REGISTRY[k].cam](s.cam, p);
    }
  }
  if (s.apple.tumbleAmt < 1) s.apple.tumble.slerp(_q.identity(), 1 - s.apple.tumbleAmt);

  whirl.update(dt, s);
  apple.apply(s.apple, s.time);
  applyCamera();
  if (backdrop.mesh.visible) { _bdNdc.copy(s.apple.pos).project(camera); backdrop.setApple(_bdNdc.x, _bdNdc.y, dt); }
  // the chapter's own targets (bath, tower, nucleus…) come before the whirl
  const sceneOwns = router.pick(k, Math.abs(s.vel) > 0.3);
  whirl.pick(s, sceneOwns);
  applyFx();
  R.renderer.info.reset();
  R.composer.render(dt);
  R.govern(dt);
  sound.update(s.vel);
  timeline.update(pj + (pf > 0.5 ? 1 : 0), clamp(y / docMax));

  if (!ready) { ready = true; document.documentElement.classList.add('is-ready'); }
  if (debugEl) {
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
    debugEl.textContent = `fps ${fps.toFixed(0)}  dpr ${R.dpr}\nch ${k} ${chapters[k].id}  t ${t.toFixed(3)}\nlayers ${[...layers.keys()].join(',')}\ncalls ${renderer.info.render.calls} tris ${renderer.info.render.triangles}`;
  }
}

function applyCamera() {
  const c = s.cam;
  camera.position.copy(c.pos);
  camera.up.set(0, 1, 0);
  camera.lookAt(c.target);
  if (c.roll) camera.rotateZ(c.roll);
  if (camera.fov !== c.fov) { camera.fov = c.fov; camera.updateProjectionMatrix(); }
  const w = R.size.w, h = R.size.h;
  camera.setViewOffset(w, h, -c.shiftX * w, c.shiftY * h, w, h);
  camera.updateMatrixWorld();
}

function applyFx() {
  const f = s.fx;
  const L = R.look.uniforms, W = R.warp.uniforms, O = R.optics.uniforms;
  scene.fog.near = 14 * f.fog; scene.fog.far = 48 * f.fog;
  L.get('uThermal').value = f.thermal;
  L.get('uFlash').value = f.flash;
  L.get('uFlashColor').value.copy(f.flashColor);
  L.get('uGrain').value = f.grain;
  L.get('uVignette').value = f.vignette;
  L.get('uTime').value = s.time;
  L.get('uTintAmt').value = f.tintAmt;
  L.get('uTint').value.copy(f.tint);
  L.get('uNeg').value = f.neg;
  if (f.lensWorld) { project(f.lensWorld, _v); f.lens.set(_v.x / R.size.w, 1 - _v.y / R.size.h); }
  W.get('uLens').value.copy(f.lens);
  W.get('uThetaE').value = f.thetaE;
  W.get('uKeep').value = f.keep;
  W.get('uShadow').value = f.shadow;
  W.get('uShimmer').value = f.shimmer;
  W.get('uWave').value = f.wave;
  W.get('uWavePhase').value = f.wavePhase;
  W.get('uTime').value = s.time;
  R.bloom.intensity = f.bloom;
  // motion blur from the apple's screen-space velocity plus the fall itself
  _ndc.copy(s.apple.pos).project(camera);
  const vx = (_ndc.x - _prevNdc.x) * 0.5, vy = (_ndc.y - _prevNdc.y) * 0.5;
  _prevNdc.copy(_ndc);
  const fall = clamp(Math.abs(s.vel) * 0.0009, 0, 0.012);
  const bx = clamp(vx * 0.8, -0.03, 0.03), by = clamp(vy * 0.8, -0.03, 0.03) + fall * Math.sign(s.vel || 1);
  O.get('uBlur').value.set(f.blur.x + bx, f.blur.y + by);
  O.get('uCA').value = f.ca + Math.abs(s.vel) * 0.004;
}

/* ------------------------------------------------------------------ input */
window.addEventListener('pointermove', (e) => {
  s.pointer.x = e.clientX; s.pointer.y = e.clientY;
  s.pointer.nx = (e.clientX / window.innerWidth) * 2 - 1;
  s.pointer.ny = -(e.clientY / window.innerHeight) * 2 + 1;
  s.pointer.active = true;
}, { passive: true });
window.addEventListener('pointerdown', (e) => {
  s.pointer.down = true; s.pointer.tap = s.time;
  s.pointer.x = e.clientX; s.pointer.y = e.clientY;
  s.pointer.nx = (e.clientX / window.innerWidth) * 2 - 1;
  s.pointer.ny = -(e.clientY / window.innerHeight) * 2 + 1;
}, { passive: true });
window.addEventListener('pointerup', () => { s.pointer.down = false; }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { s.pointer.active = false; });

function jumpTo(k, t = 0.0) {
  const target = tops[k] + t * heights[k] + 1;
  const y = lenis ? lenis.scroll : window.scrollY;
  if (!lenis) { window.scrollTo(0, target); return; }
  const far = Math.abs(target - y) > vh * 14;
  if (!far) { lenis.scrollTo(target, { duration: 1.8, easing: (x) => 1 - Math.pow(1 - x, 4) }); return; }
  gsap.to(canvas, {
    opacity: 0, duration: 0.35, onComplete: () => {
      lenis.scrollTo(target, { immediate: true, force: true });
      gsap.to(canvas, { opacity: 1, duration: 0.6, delay: 0.1 });
    },
  });
}
// "Fall again": the finale first plays its rewind (shards back together), then the page goes back up
document.querySelector('[data-again]')?.addEventListener('click', async () => {
  const fin = layers.get(N - 1);
  if (fin && !fin.loading && fin.layer.again) await fin.layer.again();
  jumpTo(0);
});
// a modal card (the finale's discovery cards) holds the page still while it is open
window.addEventListener('fall:modal', (e) => { if (!lenis) return; if (e.detail) lenis.stop(); else lenis.start(); });

/* ------------------------------------------------------------------ replays */
let replayY = 0;
/** Replay chapter k's local t from a to b. If the reader has not scrolled that far yet, scroll to b first,
 *  so the hand-back at the end is seamless. o.from: start from the current t instead of a. */
function playMoment(k, a, b, o = {}) {
  if (reduced || !lenis) return;
  const y = lenis.scroll;
  const span = Math.abs(b - a) * heights[k] / vh;
  const duration = o.duration ?? clamp(span * 0.75, 1.6, 6);
  const go = () => { replay.play(k, a, b, { duration }); replayY = lenis.scroll; };
  // o.jump: always land on the moment (a dock control used from outside its window), even from past it
  const here = !o.jump && s.k === k && localT(k, y) >= b - 0.004;
  if (here || o.inPlace) { go(); return; }
  // not there yet: a short dip to the page colour hides the jump to the moment's end, then it plays from a
  const target = tops[k] + b * heights[k] + 1;
  const fade = [canvas, main, hudRoot];
  gsap.killTweensOf(fade);
  gsap.set(fade, { transition: 'none' }); // the canvas has a slow CSS opacity transition of its own
  gsap.to(fade, { opacity: 0, duration: 0.22, ease: 'power1.in', onComplete: () => {
    lenis.scrollTo(target, { immediate: true, force: true });
    go();
    gsap.to(fade, { opacity: 1, duration: 0.45, delay: 0.05, ease: 'power1.out', clearProps: 'opacity,transition' });
  } });
}
// any scroll input hands control straight back to the scroll
const SCROLL_KEYS = new Set([' ', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End']);
window.addEventListener('wheel', () => replay.cancel(), { passive: true });
window.addEventListener('touchmove', () => replay.cancel(), { passive: true });
window.addEventListener('keydown', (e) => { if (SCROLL_KEYS.has(e.key)) replay.cancel(); });
// the ↻ replay button after each moment note (desktop), and in the dock on phones, where the note is hidden
sections.forEach((sec, k) => {
  const c = chapters[k];
  if (!c.replay || reduced) return;
  const [a, b] = c.replay;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'moment-replay';
  btn.innerHTML = `<span aria-hidden="true">↻</span> replay<span class="visually-hidden">: ${c.moment}</span>`;
  btn.addEventListener('click', () => playMoment(k, a, b));
  sec.querySelector('.moment-note')?.append(btn);
});

/* ------------------------------------------------------------------ chapter keys */
// J / → next chapter, K / ← previous; not while typing, in a dialog or working the dock
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  const el = document.activeElement;
  if (el && el.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"], dialog, .dock')) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  let to = null;
  if (key === 'j' || key === 'ArrowRight') to = Math.min(N - 1, s.k + 1);
  else if (key === 'k' || key === 'ArrowLeft') to = Math.max(0, s.k - 1);
  if (to === null || to === s.k) return;
  e.preventDefault();
  replay.cancel();
  jumpTo(to);
});

window.addEventListener('resize', () => { R.resize(); measure(); ScrollTrigger.refresh(); });

/* ------------------------------------------------------------------ boot */
setupFormulas(main, { reduced });
setupCopyTex(main);
if (!reduced) {
  // the moment note sits at the chapter's start (and phones hide it), so the dock also carries a replay
  chapters.forEach((c, k) => {
    if (!c.replay) return;
    const sc = dock.scope(k);
    // only around the moment it replays, not over the chapter's later topics
    sc.button('Replay', () => playMoment(k, c.replay[0], c.replay[1]), { icon: '↻', last: true, generic: true, when: c.replay });
  });
}
document.fonts?.ready.then(() => { measure(); ScrollTrigger.refresh(); });
gsap.ticker.add(frame);

// QA hooks
window.__apple = {
  chapters: chapters.map((c) => c.id),
  heroT: chapters.map((c) => c.heroT ?? 0.5),
  scrollToChapter(k, t = 0) {
    const yy = tops[k] + clamp(t) * heights[k] + (t === 0 ? 1 : 0);
    if (lenis) lenis.scrollTo(yy, { immediate: true, force: true }); else window.scrollTo(0, yy);
    return yy;
  },
  /** Scroll so the palette blend from chapter j to j+1 is at f (0…1). */
  scrollToBlend(j, f) {
    let lo = tops[j + 1] - 0.5 * vh, hi = tops[j + 1] + 0.2 * vh;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (sstep(-0.5, 0.2, (mid - tops[j + 1]) / vh) < f) lo = mid; else hi = mid; }
    const yy = (lo + hi) / 2;
    if (lenis) lenis.scrollTo(yy, { immediate: true, force: true }); else window.scrollTo(0, yy);
    return yy;
  },
  /** The current palette pair and blend, and the backdrop's burn. */
  blend() { const m = scrollModel(lenis ? lenis.scroll : window.scrollY); return { pj: m.pj, pf: m.pf, burn: backdrop.burn, bd: backdrop.mesh.visible, theme: themeHex }; },
  layersReady() { return [...layers.values()].every((e) => !e.loading); },
  layer(k) { return layers.get(k)?.layer || null; },
  fx: () => R,
  state: s,
  get k() { return s.k; },
  whirl,
  router,
  dock,
  replay,
  playMoment,
  jumpTo,
  /** Frame-time stats since the last call: { n, mean, p95, max } in ms. */
  perf() {
    const a = perfBuf.slice(0, perfN).sort((x, y) => x - y);
    const r = { n: a.length, mean: a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), p95: a[Math.floor(a.length * 0.95)] || 0, max: a[a.length - 1] || 0 };
    perfN = 0;
    return r;
  },
  /** Screen position (CSS px) of a point in chapter k's group-local frame, through the live camera. */
  project(k, x, y, z) { const o = { x: 0, y: 0, z: 0 }; project(new THREE.Vector3(x, y - k * H, z), o); return o; },
  /** Call a chapter layer's QA hook: interact(k, name, ...args). */
  interact(k, name, ...args) { const l = layers.get(k)?.layer; return l?.qa?.[name]?.(...args); },
  /** The apple's projected visual centre (skin bounds, after every rotation incl. the whirl) and
   *  where the chapter put it (state.apple.pos), both in px. off = how far the whirl displaced it. */
  appleScreen() {
    const o = { x: 0, y: 0, z: 0 }, q = { x: 0, y: 0, z: 0 };
    apple.root.updateMatrixWorld(true);
    if (!apple.geo.skin.boundingBox) apple.geo.skin.computeBoundingBox();
    apple.geo.skin.boundingBox.getCenter(_v).applyMatrix4(apple.skin.matrixWorld);
    project(_v, o);
    project(s.apple.pos, q);
    return { x: o.x, y: o.y, ax: q.x, ay: q.y, off: Math.hypot(o.x - q.x, o.y - q.y), visible: apple.root.visible, opacity: s.apple.u.uOpacity };
  },
};
