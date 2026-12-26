// Chapter 10, Cosmology. Signature moment: the apple universe.
// 1. The apple's pale specks light up and drift out as galaxies.
// 2. Hubble: space stretches. The apple inflates and carries the galaxies apart; every galaxy's
//    distance grows by the same factor, so speed is proportional to distance (v = H₀d), and a
//    Hubble diagram fills in.
// 3. The skin becomes a map of the cosmic microwave background (contrast hugely boosted).
// 4. Rewind: the scale factor a runs from 1 down to 10⁻¹⁰. The readout shows the real age and
//    temperature (T = 2.725 K / a) from a flat ΛCDM model with radiation, integrated at start-up:
//    the afterglow is released at a ≈ 1/1100 (≈ 380,000 years), the first nuclei at ≈ 3 minutes.
//    Everything meets at one hot, dense point; then the film runs forward again.
// Try it: a sideways drag (or the Expansion slider) takes over the chapter's clock. In the expansion
// (T_EXP0 → T_EXP1) right stretches space further and the two marked galaxies read "d = 1.62 d₀ · v = H·d";
// from the afterglow on, the drag scrubs the rewind (T_RW0 → just short of T_BANG), and left runs the film
// back towards the Big Bang with the age, a and temperature readout following. The reader's clock holds
// until the next scroll, then eases back to the scrolled one.
import { seg, sstep, ease, clamp, lerp, win, rng, gauss, TAU } from '../../core/util.js';
import { camFrame, camFollow, createTags, cue } from '../common.js';

const Y_C = -8;
const T_IN = 0.12, T_SET = 0.18;
const T_EXP0 = 0.3, T_EXP1 = 0.5;
const T_CMB0 = 0.52, T_CMB1 = 0.6;
const T_RW0 = 0.645, T_RW1 = 0.8, T_BANG = 0.81;
const T_FWD = 0.835, T_FALL = 0.88;
const A_END = 2.2;                 // how far the galaxies' scale factor grows on screen
const S_END = 2.2;                 // how far the apple inflates
const LN_A_MIN = Math.log(1e-10);  // rewind ends at a = 10⁻¹⁰ (about 0.2 s after the start)
const TE_MAX = T_BANG - 0.005;     // the reader's rewind stops at the hot, dense point, before the flash
const SEG_E = 0, SEG_R = 1;        // the two spans the reader can scrub: expansion, rewind
const U_MAX = 10000;               // slider steps (fine enough that its readout matches the HUD's)

// ── flat ΛCDM with radiation (Planck-like): age as a function of scale factor ──
const H0 = 67.7 / 3.0857e19;       // s⁻¹
const OM = 0.31, OR = 9.1e-5, OL = 1 - OM - OR;
const T0 = 2.725;
const YEAR = 3.156e7;
function buildAgeTable() {
  const lo = -28, step = 0.01, n = Math.round(-lo / step) + 1;
  const tab = new Float64Array(n);
  const Ha = (a) => H0 * Math.sqrt(OR / a ** 4 + OM / a ** 3 + OL);
  let a = Math.exp(lo);
  tab[0] = (a * a) / (2 * H0 * Math.sqrt(OR));      // radiation era, analytic
  let prev = 1 / Ha(a);
  for (let i = 1; i < n; i++) {
    a = Math.exp(lo + i * step);
    const cur = 1 / Ha(a);
    tab[i] = tab[i - 1] + 0.5 * (prev + cur) * step;  // dt = d(ln a) / H
    prev = cur;
  }
  return { tab, lo, step, n };
}
const AGE = buildAgeTable();
const ageAt = (lnA) => {
  const x = (lnA - AGE.lo) / AGE.step, i = Math.max(0, Math.min(AGE.n - 2, Math.floor(x))), f = x - i;
  return AGE.tab[i] * (1 - f) + AGE.tab[i + 1] * f;
};

const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const sup = (n) => String(n).split('').map((c) => SUP[c]).join('');
const group3 = (n) => Math.round(n).toLocaleString('en-US');
function fmtAge(sec) {
  const y = sec / YEAR;
  if (y >= 1e9) return `${(y / 1e9).toFixed(1)} billion years`;
  if (y >= 1e6) return `${group3(y / 1e6)} million years`;
  if (y >= 1e4) return `${group3(Math.round(y / 1e3) * 1e3)} years`;
  if (y >= 1) return `${group3(y)} years`;
  if (sec >= 86400) return `${group3(sec / 86400)} days`;
  if (sec >= 3600) return `${(sec / 3600).toFixed(1)} hours`;
  if (sec >= 60) return `${(sec / 60).toFixed(1)} minutes`;
  return `${sec.toFixed(sec < 1 ? 2 : 1)} seconds`;
}
function fmtTemp(T) {
  if (T < T0 / 0.995) return '2.725 K';           // today, as fmtA shows a = 1 (toFixed(2) would give 2.72–2.74)
  if (T < 1e4) return `${T < 100 ? T.toFixed(T < 10 ? 2 : 1) : group3(T)} K`;
  const e = Math.floor(Math.log10(T));
  return `${(T / 10 ** e).toFixed(1)} × 10${sup(e)} K`;
}
function fmtA(a) {
  if (a > 0.995) return '1';
  if (a >= 1e-6) return `1 / ${group3(1 / a)}`;
  const e = Math.floor(Math.log10(a));
  return `${(a / 10 ** e).toFixed(1)} × 10${sup(e)}`;
}
function era(a) {
  if (a > 0.05) return 'galaxies and stars';
  if (a > 1 / 1100) return 'the dark ages: gas, no stars yet';
  if (a > 4e-9) return 'glowing plasma: too hot for atoms';
  if (a > 1e-9) return 'the first nuclei form';
  return 'hotter than any star';
}

const GAL_VERT = /* glsl */`
  attribute vec3 aEnd; attribute vec3 aDir; attribute vec4 aSeed;
  uniform vec3 uC; uniform float uA, uS, uBirth0, uBirthW, uT, uPx, uRed;
  varying vec4 vSeed; varying float vB, vRed;
  void main(){
    float b = clamp((uT - (uBirth0 + aSeed.x * 0.08)) / uBirthW, 0.0, 1.0);
    b = b * b * (3.0 - 2.0 * b);
    vec3 p = uC + mix(aDir * 0.55 * uS, aEnd * uA, b);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uPx * (0.2 + 0.8 * b) * (0.55 + aSeed.w) / -mv.z;
    vSeed = aSeed; vB = b;
    vRed = uRed * clamp(length(aEnd) * uA / 9.0, 0.0, 1.0);
  }`;
const GAL_FRAG = /* glsl */`
  uniform float uOp;
  varying vec4 vSeed; varying float vB, vRed;
  void main(){
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float c = cos(vSeed.z * 6.2832), s = sin(vSeed.z * 6.2832);
    q = mat2(c, -s, s, c) * q;
    q.y /= mix(0.35, 1.0, fract(vSeed.z * 7.13));
    float r = length(q);
    if (r > 1.0) discard;
    float th = atan(q.y, q.x);
    float spiral = step(0.3, vSeed.y);
    float arms = 0.5 + 0.5 * cos(2.0 * (th - log(r + 0.04) * 2.4));
    float disc = exp(-r * 3.2) * (0.25 + 0.75 * arms * arms * smoothstep(0.05, 0.25, r));
    float ell = exp(-r * r * 9.0);
    float core = exp(-r * r * 70.0);
    float I = mix(ell, disc, spiral) + core * 1.3;
    I *= smoothstep(1.0, 0.7, r);
    vec3 armC = vec3(0.62, 0.78, 1.0), coreC = vec3(1.0, 0.86, 0.6);
    vec3 col = mix(armC, coreC, clamp(core * 2.0 + (1.0 - spiral) * 0.7, 0.0, 1.0));
    col = mix(col, vec3(1.0, 0.36, 0.22) * (0.5 + 0.5 * dot(col, vec3(0.33))), vRed);
    gl_FragColor = vec4(col * I * uOp * (0.35 + 0.65 * vB), 1.0);
  }`;

export default {
  create(ctx) {
    const { THREE, mobile, oy } = ctx;
    const group = new THREE.Group();
    const disposables = [];
    const keep = (...xs) => { disposables.push(...xs); return xs[0]; };
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
    const R = rng(1010);

    // ── galaxies: born on the skin, carried apart by the stretching of space ──
    const NG = mobile ? 520 : 1100;
    const gGeo = keep(new THREE.BufferGeometry());
    const end = new Float32Array(NG * 3), dir = new Float32Array(NG * 3), seed = new Float32Array(NG * 4);
    const v = new THREE.Vector3();
    for (let i = 0; i < NG; i++) {
      v.set(gauss(R), gauss(R), gauss(R)).normalize();
      dir.set([v.x, v.y * 0.75, v.z], i * 3);
      const d = 0.95 + 3.4 * Math.cbrt(R());           // uniform in volume, outside the apple
      end.set([v.x * d, v.y * d * 0.8, v.z * d], i * 3);
      seed.set([R(), R(), R(), R() * R() * 0.9 + 0.1], i * 4);
    }
    // two marked galaxies on one line of sight from the apple: one at d, one at 2d
    const MARK = [new THREE.Vector3(-0.72, 0.62, 0.3).normalize(), null];
    MARK[1] = MARK[0].clone();
    end.set([MARK[0].x * 1.25, MARK[0].y * 1.25, MARK[0].z * 1.25], 0);
    end.set([MARK[1].x * 2.5, MARK[1].y * 2.5, MARK[1].z * 2.5], 3);
    seed.set([0.2, 0.9, 0.15, 0.95], 0); seed.set([0.35, 0.9, 0.6, 0.95], 4);
    gGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NG * 3), 3));
    gGeo.setAttribute('aEnd', new THREE.BufferAttribute(end, 3));
    gGeo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    gGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    gGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, Y_C, 0), 40);
    const gMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uC: { value: new THREE.Vector3(0, Y_C, 0) }, uA: { value: 1 }, uS: { value: 1 },
        uBirth0: { value: 0.195 }, uBirthW: { value: 0.07 }, uT: { value: 0 },
        uPx: { value: (mobile ? 170 : 200) * dpr }, uRed: { value: 0 }, uOp: { value: 0 },
      },
      vertexShader: GAL_VERT, fragmentShader: GAL_FRAG,
    }));
    const gal = new THREE.Points(gGeo, gMat);
    gal.frustumCulled = false;
    group.add(gal);

    // ── a far starfield for depth ──
    const NS = mobile ? 500 : 1000;
    const sPos = new Float32Array(NS * 3);
    for (let i = 0; i < NS; i++) {
      v.set(gauss(R), gauss(R), gauss(R)).normalize().multiplyScalar(40 + 30 * R());
      sPos.set([v.x, v.y + Y_C, v.z], i * 3);
    }
    const sGeo = keep(new THREE.BufferGeometry());
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    const sMat = keep(new THREE.PointsMaterial({ size: 1.6 * dpr, sizeAttenuation: false, color: 0xcfc4ff, transparent: true, opacity: 0, depthWrite: false }));
    const stars = new THREE.Points(sGeo, sMat);
    stars.frustumCulled = false;
    group.add(stars);

    // ── HUD: the Hubble diagram ──
    const PTS = 16;
    const hub = [];
    for (let i = 0; i < PTS; i++) {
      const d = 0.08 + 0.88 * (i + R() * 0.8) / PTS;
      hub.push({ x: 6 + d * 88, y: 54 - clamp(d * (1 + gauss(R) * 0.13), 0, 1.02) * 48 });
    }
    const hd = document.createElement('div');
    hd.className = 'scope scope--hubble';
    hd.setAttribute('aria-hidden', 'true');
    hd.innerHTML = `<span class="scope__title">hubble diagram &nbsp;<i>v = H₀d</i></span>
      <svg viewBox="0 0 100 60" preserveAspectRatio="none">
        <line class="scope__zero" x1="6" y1="54" x2="98" y2="54"/><line class="scope__zero" x1="6" y1="54" x2="6" y2="2"/>
        <path class="scope__trace" pathLength="1" d="M6 54 L95 6"/>
        ${hub.map((p) => `<circle class="scope__dot" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="1.6" opacity="0"/>`).join('')}
      </svg>
      <span class="scope__foot"><b>distance →</b><b>↑ speed away</b></span>`;
    hd.style.opacity = '0';
    ctx.hud.append(hd);
    const hDots = hd.querySelectorAll('circle'), hTrace = hd.querySelector('.scope__trace');
    let lastHd = -1, lastDots = -1, lastTrace = -1;

    // ── HUD: the rewind readout ──
    const rw = document.createElement('div');
    rw.className = 'scope scope--rewind';
    rw.setAttribute('aria-hidden', 'true');
    rw.innerHTML = `<span class="scope__title">rewinding the universe</span>
      <dl class="ledger is-live">
        <dt class="is-on">age</dt><dd class="is-on rw-age"></dd>
        <dt class="is-on">size, a</dt><dd class="is-on rw-a"></dd>
        <dt class="is-on ledger__hi">temperature</dt><dd class="is-on ledger__hi rw-T"></dd>
      </dl>
      <span class="scope__foot"><b class="rw-era"></b></span>`;
    rw.style.opacity = '0';
    ctx.hud.append(rw);
    const rwAge = rw.querySelector('.rw-age'), rwA = rw.querySelector('.rw-a'), rwT = rw.querySelector('.rw-T'), rwEra = rw.querySelector('.rw-era');
    let lastRw = -1, lastLn = 1e9;

    const tags = createTags(ctx);
    const tSpeck = tags.add('its pale specks begin to shine…', 'tag tag--pill');
    const tBirth = tags.add('…and drift out as galaxies', 'tag tag--pill');
    const tSpace = tags.add('the apple stands in for space itself: it stretches and carries the galaxies apart', 'tag tag--pill tag--wrap');
    const tD1 = tags.add('distance d, speed v', 'tag tag--pill');
    const tD2 = tags.add('distance 2d, speed 2v', 'tag tag--pill');
    const tNoC = tags.add('every galaxy sees all the others rushing away: there is no centre', 'tag tag--pill tag--wrap');
    const tCMB = tags.add('its skin becomes the afterglow of the Big Bang: 2.725 K in every direction', 'tag tag--pill tag--wrap');
    const tSpots = tags.add('real hot and cold spots differ by 1 part in 100,000; contrast boosted', 'tag tag--note tag--wrap');
    const tBack = tags.add('now run the film backwards', 'tag tag--pill');
    const tRec = tags.add('the afterglow is set free here', 'tag tag--pill');
    const tPoint = tags.add('everything meets at one hot, dense point', 'tag tag--pill');
    const tFwd = tags.add('13.8 billion years later: one ripe apple', 'tag tag--pill');

    const cBirth = cue(0.2, () => ctx.sound.play('chime'));
    const cExp = cue(T_EXP0 + 0.01, () => ctx.sound.play('whoosh'));
    const cBack = cue(T_RW0 + 0.005, () => ctx.sound.play('whoosh'));
    const cBang = cue(T_BANG, () => ctx.sound.play('zap'));
    const cFwd = cue(T_FWD + 0.01, () => ctx.sound.play('chime'));

    const wp = new THREE.Vector3(), tgt = new THREE.Vector3(), off = new THREE.Vector3();
    const glowLo = new THREE.Color('#FF7A2A'), glowHi = new THREE.Color('#CFE0FF'), gc = new THREE.Color();

    // ── Try it: scrub the expansion ──
    // u ∈ [0, 1] is "how big": 0 the smallest the span shows, 1 the largest. sc.te is the reader's clock;
    // sc.w how far it has taken over from the scroll (eases 0 ↔ 1).
    const sc = { w: 0, want: 0, te: 0, shown: 0, seg: SEG_E, tSet: -1, u0: 0, src: '' };
    let curT = 0, isActive = false, now = 0, jumpUntil = 0, lastU = -1, lastD = -2, curA = 1;
    const segOf = (t) => (t < T_CMB0 ? SEG_E : SEG_R);
    const inWin = () => isActive && curT > T_EXP0 - 0.02 && curT < T_BANG + 0.02;
    const teOf = (g, u) => (g === SEG_E ? lerp(T_EXP0, T_EXP1, clamp(u)) : lerp(TE_MAX, T_RW0, clamp(u)));
    const uOf = (g, te) => (g === SEG_E ? seg(te, T_EXP0, T_EXP1) : 1 - seg(te, T_RW0, TE_MAX));
    const lnAOf = (te) => ease.inOutSine(seg(te, T_RW0, T_RW1)) * LN_A_MIN;
    const fmtD = (A) => `d = ${A.toFixed(2)} d₀ · v = H·d`;
    const fmtU = (v) => {
      const g = segOf(curT), u = v / U_MAX;
      if (g === SEG_E) return fmtD(1 + (A_END - 1) * ease.inOut(u));
      const lnA = lnAOf(teOf(SEG_R, u));
      return mobile ? `a = ${fmtA(Math.exp(lnA))}` : `a = ${fmtA(Math.exp(lnA))} · ${fmtAge(ageAt(lnA))}`;
    };
    let slider = null;
    const setU = (u, src) => {
      if (!inWin()) {
        // outside both spans: land on the nearer one first (before the chapter's span: the expansion)
        if (isActive && now > jumpUntil) {
          jumpUntil = now + 1.5;
          if (curT < T_EXP0) ctx.replay(0.3, 0.4, { duration: 0.4, jump: true });
          else ctx.replay(0.62, 0.66, { duration: 0.4, jump: true });
        }
        return;
      }
      if (sc.w < 0.01) sc.shown = curT;
      sc.seg = segOf(curT); sc.te = teOf(sc.seg, u); sc.want = 1; sc.tSet = curT; sc.src = src;
      if (src !== 'slider') slider?.set(Math.round(clamp(u) * U_MAX));
      ctx.controls.used();
    };
    // a catch plane through the apple, turned to the camera every frame, for the sideways drag
    const catcher = new THREE.Mesh(keep(new THREE.PlaneGeometry(400, 400)), keep(new THREE.MeshBasicMaterial({ visible: false })));
    catcher.position.set(0, Y_C, 0);
    group.add(catcher);
    const camW = new THREE.Vector3();
    ctx.input.target({
      objects: [catcher], field: true, drag: true, cursor: 'ew-resize', enabled: inWin,
      onDown: () => { const g = segOf(curT); sc.u0 = uOf(g, lerp(curT, sc.shown, sc.w)); },
      onDrag: (i) => { if (Math.abs(i.dx) > Math.abs(i.dy)) setU(sc.u0 + i.dx / (window.innerWidth * 0.7), 'pointer'); },
    });
    const W_EXP = [T_EXP0 - 0.02, T_BANG + 0.02];
    ctx.controls.hint('Drag sideways to stretch space or rewind it', W_EXP);
    slider = ctx.controls.slider({
      label: 'Expansion', min: 0, max: U_MAX, step: 1, value: 0, format: fmtU, when: W_EXP,
      onInput: (v) => setU(v / U_MAX, 'slider'),
    });

    const yOf = (t) => (t < T_IN ? -t * ctx.H : t < T_FALL ? lerp(-T_IN * ctx.H, Y_C, ease.out(seg(t, T_IN, T_SET))) : lerp(Y_C, -ctx.H, ease.in(seg(t, T_FALL, 1))));

    return {
      group,
      qa: {
        setU: (u) => setU(u, 'slider'),
        state: () => ({
          t: curT, te: lerp(curT, sc.shown, sc.w), w: sc.w, want: sc.want, seg: sc.seg, A: curA,
          slider: slider?.value, out: slider?.el?.querySelector('output')?.textContent,
          d1: tD1.el.textContent, d2: tD2.el.textContent, d1Op: tD1.o,
          age: rwAge.textContent, a: rwA.textContent, T: rwT.textContent, ro: lastRw,
        }),
      },
      update(tScroll, s, active, vis) {
        // the reader's clock: holds until the scroll moves, then eases back to it
        curT = tScroll; isActive = active; now = s.time;
        if (sc.want && (!inWin() || Math.abs(tScroll - sc.tSet) > 0.002)) sc.want = 0;
        sc.w += (sc.want - sc.w) * (1 - Math.exp(-s.dt * (sc.want ? 8 : 2.5)));
        if (!sc.want && sc.w < 0.002) sc.w = 0;
        sc.shown += (sc.te - sc.shown) * (1 - Math.exp(-s.dt * 10));
        const t = sc.w > 0 ? lerp(tScroll, sc.shown, sc.w) : tScroll;
        const y = yOf(t);
        const E = ease.inOut(seg(t, T_EXP0, T_EXP1));
        const rwP = ease.inOutSine(seg(t, T_RW0, T_RW1));
        const lnA = rwP * LN_A_MIN, a = Math.exp(lnA);
        const fwd = ease.outBack(seg(t, T_FWD, T_FWD + 0.035));

        // apple scale through the chapter
        let S = 1 + (S_END - 1) * E;
        if (t > T_RW0) S = S_END * Math.pow(a, 0.15);
        if (t > T_BANG) S = lerp(0.07, 1, fwd);

        // galaxies
        let A = 1 + (A_END - 1) * E;
        if (t > T_RW0) A = A_END * Math.pow(a, 0.35);
        curA = A;
        const gOp = vis * sstep(0.19, 0.22, t) * (1 - 0.85 * win(t, T_CMB0 - 0.01, T_CMB0 + 0.04, T_RW0, T_RW0 + 0.04)) * sstep(0.03, 0.12, a) * (1 - sstep(T_BANG - 0.03, T_BANG, t));
        const gu = gMat.uniforms;
        gu.uC.value.set(0, y, 0); gu.uA.value = A; gu.uS.value = S; gu.uT.value = t;
        gu.uRed.value = sstep(T_EXP0 + 0.05, T_EXP1, t) * (1 - sstep(T_CMB0, T_CMB1, t)) * 0.85;
        gu.uOp.value = gOp;
        gal.visible = gOp > 0.003;
        sMat.opacity = 0.7 * vis * sstep(0.1, 0.2, t) * (1 - sstep(T_FALL, 0.95, t));
        stars.visible = sMat.opacity > 0.01;

        if (!active) return;

        // the slider follows the clock, whoever drives it
        const uNow = Math.round(uOf(segOf(tScroll), t) * U_MAX);
        if (uNow !== lastU) { slider?.set(uNow); lastU = uNow; }
        catcher.lookAt(camW.copy(s.cam.pos));

        // ── the apple ──
        const ap = s.apple;
        ap.pos.set(0, y + oy, 0);
        ap.scale = S;
        const speck = sstep(0.125, 0.18, t) * (1 - 0.7 * sstep(0.24, 0.3, t)) * (1 - sstep(T_CMB0, T_CMB0 + 0.03, t));
        ap.u.uGalaxy = speck;
        ap.u.uSpeckle = 1 + 0.6 * speck;
        const cmb = sstep(T_CMB0, T_CMB1, t);
        // before a ≈ 1/1100 the universe is an opaque glowing plasma: the skin turns to a flat glow
        const plasma = t > T_RW0 ? sstep(Math.log(1 / 500), Math.log(1 / 2500), lnA) : 0;
        const settle = 1 - sstep(T_BANG + 0.008, T_FWD + 0.012, t);
        ap.u.uCMB = cmb * (1 - plasma) * (t < T_BANG ? 1 : 0);
        const hot = t < T_BANG ? plasma : settle;
        const hotness = clamp((lnA - Math.log(1 / 1100)) / (LN_A_MIN - Math.log(1 / 1100)));
        gc.copy(glowLo).lerp(glowHi, t < T_BANG ? hotness : 1 - seg(t, T_BANG, T_FWD + 0.012));
        ap.u.uFlat = hot;
        ap.u.uFlatColor.copy(gc);
        ap.u.uGlow = hot * (1.2 + 3.5 * hotness);
        ap.u.uGlowColor.copy(gc);
        ap.tumbleAmt = t > T_CMB0 && t < T_RW0 ? 0.45 : 1;
        if (t > T_BANG - 0.004 && t < T_BANG + 0.012) ap.visible = false;

        s.fx.bloom = 0.75 + 0.4 * speck + 1.2 * hot * (0.4 + hotness);
        s.fx.flash = Math.pow(Math.max(0, 1 - Math.abs(t - T_BANG) / 0.01), 2) * 0.55;
        s.fx.flashColor.setRGB(1, 0.96, 0.9);
        s.fx.ca = 0.05 + 0.15 * Math.max(0, 1 - Math.abs(t - T_BANG) / 0.02);

        cBirth(t); cExp(t); cBack(t); cBang(t); cFwd(t);

        // ── camera ──
        camFollow(s, ctx);
        const w = sstep(T_IN - 0.02, T_SET, t) * (1 - sstep(T_FALL, 0.96, t));
        const dB = mobile ? 8.2 : 5.6, dE = mobile ? 24 : 17, dC = mobile ? 14 : 5.8, dR = mobile ? 5.2 : 3.4;
        let d = lerp(dB, dE, ease.inOutSine(seg(t, T_EXP0 - 0.02, T_EXP1)));
        d = lerp(d, dC, ease.inOutSine(seg(t, T_CMB0 - 0.02, T_CMB1)));
        d = lerp(d, dR, ease.inOutSine(seg(t, T_RW0, T_RW1)));
        d = lerp(d, ctx.camDist, ease.inOutSine(seg(t, T_BANG, T_FALL)));
        const yaw = 0.42 * E - 0.3 * ease.inOutSine(seg(t, T_CMB0, T_RW0)) + 0.25 * rwP;
        off.set(Math.sin(yaw) * d, 0.12 * d, Math.cos(yaw) * d);
        tgt.set(mobile ? 0 : 0.11 * d, y + oy + (mobile ? 0.02 * d : 0), 0);
        camFrame(s, tgt, off, w);

        // ── Hubble diagram ──
        const ho = Math.round(win(t, T_EXP0 + 0.02, T_EXP0 + 0.05, T_CMB0 - 0.01, T_CMB0 + 0.02) * 100) / 100;
        if (ho !== lastHd) { hd.style.opacity = String(ho); lastHd = ho; }
        if (ho > 0) {
          const nd = Math.round(seg(t, T_EXP0 + 0.04, T_EXP1 - 0.04) * PTS);
          if (nd !== lastDots) { for (let i = 0; i < PTS; i++) hDots[i].setAttribute('opacity', i < nd ? '1' : '0'); lastDots = nd; }
          const tr = Math.round(seg(t, T_EXP1 - 0.05, T_EXP1 + 0.005) * 100) / 100;
          if (tr !== lastTrace) { hTrace.style.strokeDashoffset = String(1 - tr); lastTrace = tr; }
        }

        // ── rewind readout ──
        // (while the reader scrubs the rewind the readout stays up, even at "today")
        const ro = Math.round(Math.max(win(t, T_RW0 - 0.01, T_RW0 + 0.015, T_BANG + 0.01, T_BANG + 0.03), sc.seg === SEG_R ? sc.w : 0) * 100) / 100;
        if (ro !== lastRw) { rw.style.opacity = String(ro); lastRw = ro; }
        if (ro > 0) {
          const k = Math.round(lnA * 2000);   // (fine steps: the slider shows the same age)
          if (k !== lastLn) {
            rwAge.textContent = fmtAge(ageAt(lnA));
            rwA.textContent = fmtA(a);
            rwT.textContent = fmtTemp(T0 / a);
            rwEra.textContent = t > T_BANG - 0.005 ? 'the beginning' : era(a);
            lastLn = k;
          }
        }

        // ── tags ──
        const R0 = 0.62 * S;
        wp.set(0, y + oy, 0);
        tSpeck.show(wp, win(t, 0.13, 0.145, 0.185, 0.195), 0, mobile ? -82 : -110);
        tBirth.show(wp, win(t, 0.2, 0.215, 0.27, 0.285), 0, mobile ? 92 : 120);
        tSpace.show(wp, win(t, 0.3, 0.315, 0.35, 0.36), 0, mobile ? 120 : 150);
        // while the reader holds the expansion, the two labels read live: d grows with the stretch, v = H·d
        const live = sc.seg === SEG_E ? sc.w * sstep(T_EXP0 - 0.02, T_EXP0, t) * (1 - sstep(T_EXP1, T_CMB0, t)) : 0;
        const dKey = live > 0.02 ? Math.round(A * 100) : -1;
        if (dKey !== lastD) {
          if (dKey < 0) { tD1.el.textContent = 'distance d, speed v'; tD2.el.textContent = 'distance 2d, speed 2v'; }
          else { tD1.el.textContent = fmtD(dKey / 100); tD2.el.textContent = fmtD(dKey / 50); }
          lastD = dKey;
        }
        // (phones keep them hidden, as before: the slider's own readout carries the live d there)
        const dOp = Math.max(win(t, 0.37, 0.385, 0.43, 0.445), live) * (mobile ? 0 : 1);
        for (let i = 0; i < 2; i++) {
          const m = MARK[i], dd = (i ? 2.5 : 1.25) * A;
          wp.set(m.x * dd, y + oy + m.y * dd * 0.8, m.z * dd);
          (i ? tD2 : tD1).show(wp, dOp, 0, -24);
        }
        wp.set(0, y + oy, 0);
        tNoC.show(wp, win(t, 0.445, 0.46, 0.5, 0.515), 0, mobile ? 125 : 165);
        tCMB.show(wp, win(t, T_CMB1 - 0.03, T_CMB1 - 0.015, 0.615, 0.625), 0, -(R0 * (mobile ? 93 : 235) + 34));
        tSpots.show(wp, win(t, T_CMB1 - 0.03, T_CMB1 - 0.015, 0.625, 0.635), 0, R0 * (mobile ? 93 : 200) + 30);
        tBack.show(wp, win(t, 0.64, 0.65, 0.67, 0.68), 0, mobile ? -110 : -150);
        const rec = t > T_RW0 && t < T_RW1 ? clamp(1 - Math.abs(lnA - Math.log(1 / 1100)) / 1.6) : 0;
        tRec.show(wp, sstep(0, 0.3, rec), 0, mobile ? -70 : -90);
        tPoint.show(wp, win(t, 0.785, 0.795, T_BANG - 0.004, T_BANG + 0.004), 0, mobile ? -60 : -70);
        tFwd.show(wp, win(t, T_FWD + 0.02, T_FWD + 0.03, T_FALL - 0.005, T_FALL + 0.01), 0, mobile ? -150 : -230);
      },
      dispose() {
        tags.dispose();
        hd.remove(); rw.remove();
        for (const x of disposables) x.dispose?.();
      },
    };
  },
};
