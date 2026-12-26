// Chapter 5, X-rays and Diffraction. Signature moment: the apple gets X-rayed.
// A ring scanner stops the apple and sweeps down through it: above the scan line the skin
// gives way to a radiograph (denser tissue absorbs more, I = I₀e^{−μx}, so seeds read brightest).
// The film frame flashes and advances. Then the apple becomes the detector of a θ–2θ
// diffractometer: as the angle sweeps, the reflections from six atomic planes add up only when
// 2d sin θ = nλ, and the apple lights at exactly those angles. Last, a film behind the apple shows
// a crystal's Laue spots, which rearrange into the X that a helix makes (a stylised nod to the 1952
// helix photographs, drawn from layer lines, not copied from any photograph).
//
// Try it: during the scan the beam follows the cursor's height (a tap on touch, or the "Scanner"
// slider), clamped to the apple. A scroll, or the cursor leaving the scene, hands the beam back to
// the scroll over 0.4 s.
import { seg, sstep, ease, clamp, lerp, win, rng, TAU } from '../../core/util.js';
import { camFrame, camFollow, createTags, cue } from '../common.js';

const Y_S = -7.2;                 // where the scanner holds the apple
const Y_C = -12.2;                // top atomic plane of the crystal
const Y_P = -18.6;                // apple in front of the diffraction film
const NPL = 6;                    // atomic planes
const LAM_D = 0.84;               // λ / d
const TH0 = (6 * Math.PI) / 180, TH1 = (64 * Math.PI) / 180;
const TB0 = 0.5, TB1 = 0.64;      // diffractometer sweep window

/** Intensity reflected by NPL planes at glancing angle θ, normalised to 1 at the Bragg peaks. */
function braggI(th) {
  const phi = (TAU * 2 * Math.sin(th)) / LAM_D;
  const s = Math.sin(phi / 2);
  if (Math.abs(s) < 1e-5) return 1;
  const n = Math.sin((NPL * phi) / 2);
  return (n * n) / (NPL * NPL * s * s);
}

export default {
  create(ctx) {
    const { THREE, mobile, oy } = ctx;
    const group = new THREE.Group();
    const disposables = [];
    const keep = (...xs) => { disposables.push(...xs); return xs[0]; };
    const cyan = new THREE.Color('#9FE8FF');

    // ── the ring scanner ──
    const scanner = new THREE.Group();
    const ringMat = keep(new THREE.MeshStandardMaterial({ color: '#1a2630', metalness: 0.8, roughness: 0.35, emissive: '#0b2a38', transparent: true }));
    const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.98, 0.07, 18, 96)), ringMat);
    ring.rotation.x = Math.PI / 2;
    const lipMat = keep(new THREE.MeshBasicMaterial({ color: cyan, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const lip = new THREE.Mesh(keep(new THREE.TorusGeometry(0.9, 0.012, 8, 128)), lipMat);
    lip.rotation.x = Math.PI / 2;
    const sheetMat = keep(new THREE.MeshBasicMaterial({ color: cyan, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const sheet = new THREE.Mesh(keep(new THREE.CircleGeometry(0.9, 64)), sheetMat);
    sheet.rotation.x = -Math.PI / 2;
    scanner.add(ring, lip, sheet);
    group.add(scanner);

    // ── the crystal: six planes of atoms, three deep ──
    const D3 = mobile ? 0.27 : 0.38, NX = mobile ? 7 : 11, NZ = 3;
    const atomGeo = keep(new THREE.IcosahedronGeometry(0.055, 2));
    const atomMat = keep(new THREE.MeshStandardMaterial({ color: '#cfefff', emissive: '#2a6f8f', emissiveIntensity: 0.35, roughness: 0.4, transparent: true }));
    const atoms = new THREE.InstancedMesh(atomGeo, atomMat, NPL * NX * NZ);
    const m4 = new THREE.Matrix4();
    let ai = 0;
    for (let k = 0; k < NPL; k++) for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
      m4.makeTranslation((i - (NX - 1) / 2) * D3, Y_C - k * D3, (j - 1) * D3);
      atoms.setMatrixAt(ai++, m4);
    }
    const planePts = [];
    const half = ((NX - 1) / 2) * D3 + 0.2;
    for (let k = 0; k < NPL; k++) planePts.push(-half, Y_C - k * D3, 0, half, Y_C - k * D3, 0);
    const planeGeo = keep(new THREE.BufferGeometry());
    planeGeo.setAttribute('position', new THREE.Float32BufferAttribute(planePts, 3));
    const planeMat = keep(new THREE.LineDashedMaterial({ color: '#3C6E8F', dashSize: 0.06, gapSize: 0.06, transparent: true }));
    const planes = new THREE.LineSegments(planeGeo, planeMat);
    planes.computeLineDistances();
    group.add(atoms, planes);

    // rays: incident to each of the top four planes, and the reflections
    const NR = 4;
    const inPos = new Float32Array(NR * 6), outPos = new Float32Array(NR * 6), outCol = new Float32Array(NR * 6);
    const inGeo = keep(new THREE.BufferGeometry()); inGeo.setAttribute('position', new THREE.BufferAttribute(inPos, 3));
    const outGeo = keep(new THREE.BufferGeometry());
    outGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
    outGeo.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
    const inMat = keep(new THREE.LineBasicMaterial({ color: cyan, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const outMat = keep(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const inRays = new THREE.LineSegments(inGeo, inMat), outRays = new THREE.LineSegments(outGeo, outMat);
    inRays.frustumCulled = outRays.frustumCulled = false;
    group.add(inRays, outRays);

    // the X-ray tube on its arm
    const tube = new THREE.Group();
    const tubeMat = keep(new THREE.MeshStandardMaterial({ color: '#2a3640', metalness: 0.7, roughness: 0.35 }));
    const body = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.16, 0.16, 0.62, 28)), tubeMat);
    body.rotation.z = Math.PI / 2;
    const portMat = keep(new THREE.MeshBasicMaterial({ color: cyan }));
    const port = new THREE.Mesh(keep(new THREE.SphereGeometry(0.06, 16, 12)), portMat);
    port.position.x = 0.33;
    tube.add(body, port);
    group.add(tube);

    // ── the film: Laue spots that rearrange into a helix's X ──
    const FR = mobile ? 2.1 : 2.7, FZ = -2.6;
    const film = new THREE.Group();
    film.position.set(0, Y_P, FZ);
    const filmMat = keep(new THREE.MeshBasicMaterial({ color: '#0a1218', transparent: true, depthWrite: false }));
    const filmDisc = new THREE.Mesh(keep(new THREE.CircleGeometry(FR, 96)), filmMat);
    const rimMat = keep(new THREE.MeshBasicMaterial({ color: '#3C6E8F', transparent: true, depthWrite: false }));
    const rim = new THREE.Mesh(keep(new THREE.RingGeometry(FR, FR + 0.02, 128)), rimMat);
    film.add(filmDisc, rim);

    const NP = 240;
    const pA = new Float32Array(NP * 3), pB = new Float32Array(NP * 3), sA = new Float32Array(NP), sB = new Float32Array(NP);
    const r = rng(1895);
    // Laue: four-fold spots on reciprocal-lattice directions, pulled inward like a gnomonic projection
    let n = 0;
    for (let h = -5; h <= 5 && n < NP; h++) for (let k = -5; k <= 5 && n < NP; k++) {
      if (!h && !k) continue;
      const q = Math.hypot(h, k);
      if (q > 5.4) continue;
      const rr = (FR * 0.92 * q) / (q + 1.6) / 1.0;
      const a = Math.atan2(k, h);
      pA[n * 3] = Math.cos(a) * rr; pA[n * 3 + 1] = Math.sin(a) * rr;
      const sym = ((h * h * 7 + k * k * 7 + Math.abs(h * k) * 3) % 5) / 5; // the same for all symmetric partners
      sA[n] = (0.35 + 0.65 * (1 - sym)) * (1.2 - q / 6);
      n++;
    }
    for (; n < NP; n++) { pA[n * 3] = 0; pA[n * 3 + 1] = 0; sA[n] = 0; }
    // the helix X: on layer line m the scattering peaks at a radius ∝ |m| (first maximum of J_m),
    // so the spots form a cross; the fourth layer line is missing, as for a double helix
    const LL = FR / 11;
    n = 0;
    for (let m = -9; m <= 9; m++) {
      if (!m || Math.abs(m) === 4) continue;
      const xr = Math.abs(m) * LL * 0.78;
      for (const side of [-1, 1]) for (let j = 0; j < 4; j++) {
        pB[n * 3] = side * (xr + (j - 1.5) * LL * 0.16);
        pB[n * 3 + 1] = m * LL;
        sB[n] = (1 - Math.abs(m) / 11) * (0.75 + 0.25 * Math.cos(j)) * (Math.abs(m) <= 3 ? 1.1 : 0.85);
        n++;
      }
    }
    // the strong meridional arcs top and bottom (the base-pair spacing)
    for (const side of [-1, 1]) for (let j = 0; j < 14; j++) {
      const a = (j / 13 - 0.5) * 0.7;
      pB[n * 3] = Math.sin(a) * FR * 0.9; pB[n * 3 + 1] = side * Math.cos(a) * FR * 0.9;
      sB[n] = 1.1 - Math.abs(a); n++;
    }
    // diffuse halo
    for (; n < NP; n++) {
      const a = r() * TAU, rr = (0.25 + 0.6 * r()) * FR;
      pB[n * 3] = Math.cos(a) * rr; pB[n * 3 + 1] = Math.sin(a) * rr; sB[n] = 0.12 * r();
    }
    const spotGeo = keep(new THREE.BufferGeometry());
    spotGeo.setAttribute('position', new THREE.BufferAttribute(pA, 3));
    spotGeo.setAttribute('aB', new THREE.BufferAttribute(pB, 3));
    spotGeo.setAttribute('aSA', new THREE.BufferAttribute(sA, 1));
    spotGeo.setAttribute('aSB', new THREE.BufferAttribute(sB, 1));
    const spotMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uMix: { value: 0 }, uOp: { value: 0 }, uPx: { value: (mobile ? 190 : 260) * Math.min(devicePixelRatio, 2) }, uColor: { value: new THREE.Color('#BDF2FF') } },
      vertexShader: /* glsl */`
        attribute vec3 aB; attribute float aSA, aSB; uniform float uMix, uPx; varying float vS;
        void main(){
          float m = smoothstep(0.0, 1.0, uMix);
          vec3 p = mix(position, aB, m);
          vS = mix(aSA, aSB, m);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uPx * (0.35 + 0.65 * vS) / -mv.z;
        }`,
      fragmentShader: /* glsl */`
        uniform float uOp; uniform vec3 uColor; varying float vS;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float g = exp(-dot(c, c) * 22.0);
          gl_FragColor = vec4(uColor * g * vS * uOp, 1.0);
        }`,
    }));
    const spots = new THREE.Points(spotGeo, spotMat);
    spots.position.z = 0.01;
    film.add(spots);
    group.add(film);

    // ── HUD: the radiograph frame and the diffractometer readout ──
    const tags = createTags(ctx);
    const rad = document.createElement('div');
    rad.className = 'radiograph';
    rad.setAttribute('aria-hidden', 'true');
    rad.innerHTML = `<div class="radiograph__strip">
        <div class="radiograph__frame"><i></i><i></i><i></i><i></i><span class="radiograph__id">SPECIMEN: MALUS DOMESTICA · 1895</span><span class="radiograph__no">01</span><span class="radiograph__r">R</span></div>
        <div class="radiograph__frame"><i></i><i></i><i></i><i></i><span class="radiograph__id">SPECIMEN: MALUS DOMESTICA · 1895</span><span class="radiograph__no">02</span><span class="radiograph__r">R</span></div>
      </div>`;
    rad.style.opacity = '0';
    ctx.hud.append(rad);
    const strip = rad.querySelector('.radiograph__strip');
    let lastRad = -1, lastStrip = -1, lastRx = -1, lastRy = -1;

    const NS = 200;
    let d = '';
    for (let i = 0; i < NS; i++) {
      const th = lerp(TH0, TH1, i / (NS - 1));
      d += `${i ? 'L' : 'M'}${((i / (NS - 1)) * 240).toFixed(1)} ${(88 - braggI(th) * 78).toFixed(1)}`;
    }
    const xOf = (th) => ((th - TH0) / (TH1 - TH0)) * 240;
    const th1 = Math.asin(LAM_D / 2), th2 = Math.asin(LAM_D);
    const scope = document.createElement('div');
    scope.className = 'scope scope--bragg';
    scope.setAttribute('aria-hidden', 'true');
    scope.innerHTML = `<span class="scope__title">reflected intensity &nbsp;<i>θ = <b class="scope__th">6.0</b>°</i></span>
      <svg viewBox="-4 0 248 100" preserveAspectRatio="none"><line x1="0" y1="88" x2="240" y2="88" class="scope__zero"/>
      <line x1="${xOf(th1).toFixed(1)}" y1="4" x2="${xOf(th1).toFixed(1)}" y2="88" class="scope__mark"/><line x1="${xOf(th2).toFixed(1)}" y1="4" x2="${xOf(th2).toFixed(1)}" y2="88" class="scope__mark"/>
      <path d="${d}" pathLength="1" class="scope__trace"/><circle r="3.2" class="scope__dot" cx="0" cy="88"/></svg>
      <span class="scope__foot"><b>n = 1 &nbsp;at ${((th1 * 180) / Math.PI).toFixed(1)}°</b><b>n = 2 &nbsp;at ${((th2 * 180) / Math.PI).toFixed(1)}°</b></span>`;
    scope.style.opacity = '0';
    ctx.hud.append(scope);
    const trace = scope.querySelector('.scope__trace'), sdot = scope.querySelector('.scope__dot'), thEl = scope.querySelector('.scope__th');
    let lastP = -1, lastScope = -1;

    const tSeed = tags.add('seeds are densest: they absorb most and show brightest', 'tag tag--pill tag--wrap');
    const tFlesh = tags.add('the flesh is mostly water: X-rays pass through', 'tag tag--pill tag--wrap');
    const tCore = tags.add('air in the core: darkest', 'tag');
    const tTube = tags.add('X-ray tube', 'tag');
    const tDet = tags.add('the apple is the detector', 'tag');
    const tPlanes = tags.add('atomic planes, spacing <i>d</i>', 'tag');
    const tStep = tags.add('', 'tag tag--pill tag--wrap');
    const tLaue = tags.add('a crystal’s symmetry, written in spots', 'tag tag--pill tag--wrap');
    const tHelix = tags.add('a helix scatters X-rays into an X', 'tag tag--pill tag--wrap');
    const tNod = tags.add('stylised, after the 1952 helix photographs of Franklin and Gosling', 'tag tag--note');

    const cScan = cue(0.205, () => ctx.sound.play('whoosh'));
    const cFlash = cue(0.375, () => ctx.sound.play('zap'));
    const cAdv = cue(0.395, () => ctx.sound.play('click'));
    const cPk1 = cue(TB0 + (TB1 - TB0) * ((th1 - TH0) / (TH1 - TH0)), () => ctx.sound.play('tick'));
    const cPk2 = cue(TB0 + (TB1 - TB0) * ((th2 - TH0) / (TH1 - TH0)), () => ctx.sound.play('tick'));
    const cFilm = cue(0.7, () => ctx.sound.play('chime'));

    const wp = new THREE.Vector3(), tgt = new THREE.Vector3(), off = new THREE.Vector3();
    const tA = new THREE.Vector3(), oA = new THREE.Vector3(), tB = new THREE.Vector3(), oB = new THREE.Vector3(), tC = new THREE.Vector3(), oC = new THREE.Vector3();
    const det = new THREE.Vector3(), src = new THREE.Vector3(), scr = { x: 0, y: 0, z: 0 };
    const glowC = new THREE.Color('#9FE8FF');

    const R_DET = mobile ? 1.35 : 2.75;
    const theta = (t) => lerp(TH0, TH1, ease.inOutSine(seg(t, TB0, TB1)));
    /** Detector (apple) and tube positions on the goniometer arms, local coordinates. */
    function arms(th) {
      det.set(Math.cos(th) * R_DET, Y_C + Math.sin(th) * R_DET, 0);
      src.set(-Math.cos(th) * R_DET, Y_C + Math.sin(th) * R_DET, 0);
    }
    function applePos(t, out) {
      if (t < 0.12) return out.set(0, -t * ctx.H, 0);
      if (t < 0.2) return out.set(0, lerp(-0.12 * ctx.H, Y_S, ease.out(seg(t, 0.12, 0.2))), 0);
      if (t < 0.45) return out.set(0, Y_S, 0);
      arms(theta(t));
      if (t < 0.51) { const k = ease.inOut(seg(t, 0.45, 0.51)); return out.set(lerp(0, det.x, k), lerp(Y_S, det.y, k), 0); }
      if (t < 0.65) return out.copy(det);
      if (t < 0.71) { const k = ease.inOut(seg(t, 0.65, 0.71)); return out.set(lerp(det.x, PX, k), lerp(det.y, Y_P + PY, k), 0); }
      if (t < 0.88) return out.set(PX, Y_P + PY - 0.25 * seg(t, 0.71, 0.88), 0);
      const k = ease.in(seg(t, 0.88, 1));
      return out.set(PX * (1 - k), lerp(Y_P + PY - 0.25, -ctx.H, k), 0);
    }
    const ap = new THREE.Vector3();
    const PX = mobile ? -0.55 : -0.95, PY = mobile ? 0.75 : 0.85; // off the film's centre, so the cross shows

    // ── try it: the beam follows the cursor's height (a tap on touch, or the slider) ──
    const T_SC0 = 0.2, T_SC1 = 0.44, EXT = 0.62, HAND = 0.4; // scan window; the apple's half-height; hand-back time (s)
    const sc = { f: 0, w: 0, want: 0, src: '', seen: 0, was: false, px: -1, py: -1, tHold: 0 }; // f: fraction scanned from the top
    const qs = { scanY: 0, scrollY: 0, W: 0, seed: 0, flesh: 0 };
    let curT = 0, isActive = false, now = 0, jumpUntil = 0, slider = null;
    const scanOn = () => isActive && curT > T_SC0 && curT < T_SC1;
    const yT = { x: 0, y: 0, z: 0 }, yB = { x: 0, y: 0, z: 0 };
    /** Fraction scanned for a screen height: the beam sits level with the cursor, clamped to the apple. */
    const fFromY = (cy) => {
      wp.set(0, Y_S + EXT + oy, 0); ctx.project(wp, yT);
      wp.set(0, Y_S - EXT + oy, 0); ctx.project(wp, yB);
      return clamp((cy - yT.y) / Math.max(1, yB.y - yT.y));
    };
    const setScan = (f, src) => {
      sc.f = clamp(f); sc.src = src; sc.want = 1; sc.tHold = curT;
      if (src !== 'slider') slider?.set(Math.round(sc.f * 100));
      ctx.controls.used();
    };
    const catcher = new THREE.Mesh(keep(new THREE.PlaneGeometry(60, 60)), keep(new THREE.MeshBasicMaterial({ visible: false })));
    catcher.position.set(0, Y_S, -6);
    group.add(catcher);
    ctx.input.target({
      objects: [catcher], field: true, cursor: 'ns-resize',
      enabled: () => scanOn(),
      onTap: (i) => setScan(fFromY(i.y), 'tap'),
    });
    ctx.controls.hint(mobile ? 'Tap the apple at any height to scan down to it' : 'Move the cursor up and down to scan the apple', [T_SC0, T_SC1]);
    slider = ctx.controls.slider({
      label: 'Scanner', min: 0, max: 100, step: 5, value: 0, when: [T_SC0, T_SC1],
      format: (v) => `${Math.round(v)} % scanned`,
      onInput: (v) => {
        setScan(v / 100, 'slider');
        if (!scanOn() && isActive && now > jumpUntil) { jumpUntil = now + 2.5; ctx.replay(0.33, 0.35, { duration: 0.5, jump: true }); }
      },
    });

    return {
      group,
      qa: {
        setScan: (f) => setScan(f, 'slider'),
        fFromY: (y) => fFromY(y),
        state: () => ({ f: sc.f, w: sc.w, want: sc.want, src: sc.src, ...qs, ringY: scanner.position.y, slider: slider?.value, ext: EXT, ys: Y_S }),
      },
      update(t, s, active, vis) {
        const time = s.time;
        applePos(t, ap);
        curT = t; now = time;
        if (active !== isActive && !active) { sc.want = 0; sc.w = 0; sc.src = ''; slider?.set(0); }
        isActive = active;

        // who drives the beam: the cursor once it moves in the window; a scroll or leaving the scene hands it back
        const ps = ctx.input.state, inSc = scanOn();
        if (!sc.was) sc.seen = ps.lastMove;   // a cursor resting since before the window opened is not a gesture
        sc.was = inSc;
        if (inSc && ps.type === 'mouse' && ps.on && !ps.blocked && ps.lastMove > sc.seen) {
          sc.seen = ps.lastMove;
          // the synthetic move a browser sends after a scroll repeats the same point: not a gesture
          if (Math.abs(ps.x - sc.px) + Math.abs(ps.y - sc.py) > 1) { sc.px = ps.x; sc.py = ps.y; setScan(fFromY(ps.y), 'pointer'); }
        }
        const jumping = sc.src === 'slider' && now < jumpUntil;
        if (jumping) sc.tHold = t;
        if (sc.src === 'pointer' && ps.type === 'mouse' && (!ps.on || ps.blocked)) sc.want = 0;
        if (!inSc && !jumping) sc.want = 0;
        if (Math.abs(t - sc.tHold) > 0.003 && !jumping) sc.want = 0; // the scroll takes the beam back
        const stepW = (s.dt || 0) / HAND;
        sc.w = sc.want ? Math.min(1, sc.w + stepW) : Math.max(0, sc.w - stepW);
        if (!sc.want && sc.w === 0 && sc.src) { sc.src = ''; slider?.set(0); }
        const W = sc.w * sc.w * (3 - 2 * sc.w);

        // scanner
        const scOn = win(t, 0.13, 0.19, 0.44, 0.5) * vis;
        scanner.visible = scOn > 0.01;
        const sweepDown = ease.inOutSine(seg(t, 0.21, 0.31)), sweepUp = ease.inOutSine(seg(t, 0.43, 0.48));
        const scrollScan = Y_S + 0.62 - 1.24 * sweepDown + 1.24 * sweepUp;
        const scanLocal = lerp(scrollScan, Y_S + EXT - 2 * EXT * sc.f, W); // the ring follows the beam
        qs.scrollY = scrollScan; qs.scanY = scanLocal; qs.W = W;
        if (scanner.visible) {
          scanner.position.set(0, lerp(Y_S + 0.62, scanLocal, sstep(0.19, 0.21, t)), 0);
          scanner.scale.setScalar(0.6 + 0.4 * ease.outBack(seg(t, 0.13, 0.2)));
          ringMat.opacity = scOn;
          const sweeping = (t > 0.205 && t < 0.315) || (t > 0.425 && t < 0.485) || W > 0.05;
          lipMat.opacity = scOn * (sweeping ? 0.95 : 0.4 + 0.15 * Math.sin(time * 3));
          sheetMat.opacity = scOn * (sweeping ? 0.16 : 0.04);
        }

        // crystal, rays and tube
        const crOn = win(t, 0.44, 0.5, 0.64, 0.7) * vis;
        atoms.visible = planes.visible = crOn > 0.01;
        atomMat.opacity = crOn; planeMat.opacity = 0.6 * crOn;
        const th = theta(t);
        const I = braggI(th);
        arms(th);
        const rayOn = win(t, TB0 - 0.01, TB0 + 0.01, TB1, TB1 + 0.03) * vis;
        inRays.visible = outRays.visible = tube.visible = rayOn > 0.01 || crOn > 0.01;
        tube.position.copy(src);
        tube.rotation.z = -th;
        tube.scale.setScalar(Math.max(0.001, crOn));
        if (inRays.visible) {
          const c = Math.cos(th), sn = Math.sin(th);
          for (let k = 0; k < NR; k++) {
            const px = 0, py = Y_C - k * D3, o = k * 6;
            const L = R_DET - 0.35 + k * D3 * sn; // stop the incident rays at the tube's port
            inPos[o] = px - c * L; inPos[o + 1] = py + sn * L; inPos[o + 2] = 0;
            inPos[o + 3] = px; inPos[o + 4] = py; inPos[o + 5] = 0;
            outPos[o] = px; outPos[o + 1] = py; outPos[o + 2] = 0;
            outPos[o + 3] = px + c * (R_DET - 0.45 + k * D3 * sn); outPos[o + 4] = py + sn * (R_DET - 0.45 + k * D3 * sn); outPos[o + 5] = 0;
            const b = (0.12 + 0.88 * I) * (1 - k * 0.14);
            for (let v = 0; v < 2; v++) { outCol[o + v * 3] = cyan.r * b; outCol[o + v * 3 + 1] = cyan.g * b; outCol[o + v * 3 + 2] = cyan.b * b; }
          }
          inGeo.attributes.position.needsUpdate = true;
          outGeo.attributes.position.needsUpdate = true;
          outGeo.attributes.color.needsUpdate = true;
          inMat.opacity = 0.55 * rayOn; outMat.opacity = rayOn;
        }

        // film
        const fOn = win(t, 0.64, 0.7, 0.88, 0.94) * vis;
        film.visible = fOn > 0.01;
        filmMat.opacity = 0.9 * fOn; rimMat.opacity = 0.7 * fOn;
        spotMat.uniforms.uOp.value = fOn * sstep(0.68, 0.72, t) * (0.9 + 0.1 * Math.sin(time * 2));
        spotMat.uniforms.uMix.value = seg(t, 0.75, 0.8);
        film.position.y = Y_P - 0.25 * seg(t, 0.71, 0.88);

        if (!active) return;

        // ── apple ──
        const a = s.apple;
        a.pos.set(ap.x, ap.y + oy, 0);
        if (t > 0.19 && t < 0.45) { a.tumbleAmt = 0.15; a.pos.y += Math.sin(time * 1.3) * 0.015; }
        if (t >= 0.45 && t < 0.71) a.tumbleAmt = 0.35;
        if (scOn > 0.01 && t > 0.2) {
          a.xray = 1;
          a.u.uScanY = scanLocal + oy;
        }
        // flash: the exposure
        const fl = t > 0.375 && t < 0.4 ? Math.exp(-(t - 0.375) * 420) : 0;
        s.fx.flash = fl * 0.85;
        s.fx.flashColor.setRGB(0.8, 0.95, 1);
        // the detector glows only when the reflections add up
        if (rayOn > 0.01) { a.u.uGlow = 1.1 * I * rayOn; a.u.uGlowColor.copy(glowC); }
        s.fx.bloom = 0.7 + 0.5 * I * rayOn + 0.3 * fOn;
        s.fx.vignette = 0.3 + 0.25 * scOn;

        cScan(t); cFlash(t); cAdv(t); cPk1(t); cPk2(t); cFilm(t);

        // ── camera: scanner close-up → the diffractometer → the film behind the apple ──
        camFollow(s, ctx);
        const wA = sstep(0.12, 0.19, t), toB = ease.inOutSine(sstep(0.44, 0.51, t)), toC = ease.inOutSine(sstep(0.64, 0.71, t)), away = sstep(0.88, 0.97, t);
        tA.set(0, Y_S + oy - (mobile ? 0.35 : 0), 0); oA.set(mobile ? 0.25 : 0.6, mobile ? 0.6 : 0.45, mobile ? 5.4 : 3.9);
        tB.set(mobile ? 0 : 0.45, Y_C + oy + (mobile ? 0.15 : 0.55), 0); oB.set(0, 0.4, mobile ? 14.4 : 11);
        tC.set(0, Y_P - 0.1 + oy - (mobile ? 0.6 : 0), FZ * 0.4); oC.set(mobile ? 0.6 : 1.2, mobile ? 0.3 : 0.4, mobile ? 10.4 : 8.6);
        tgt.copy(tA).lerp(tB, toB).lerp(tC, toC);
        off.copy(oA).lerp(oB, toB).lerp(oC, toC);
        camFrame(s, tgt, off, wA * (1 - away));

        // ── HUD ──
        const ro = Math.round(win(t, 0.3, 0.33, 0.43, 0.46) * 100) / 100;
        if (ro !== lastRad) { rad.style.opacity = String(ro); lastRad = ro; }
        if (ro > 0) {
          wp.set(ap.x, Y_S + oy, 0);
          ctx.project(wp, scr);
          const rx = Math.round(scr.x), ry = Math.round(scr.y);
          if (rx !== lastRx || ry !== lastRy) { rad.style.transform = `translate3d(${rx}px, ${ry}px, 0)`; lastRx = rx; lastRy = ry; }
          const st = Math.round(ease.inOut(seg(t, 0.395, 0.425)) * 1000) / 1000;
          if (st !== lastStrip) { strip.style.transform = `translateX(calc(${-st} * (100% + 24px) / 2))`; strip.style.setProperty('--adv', String(st)); lastStrip = st; }
        }
        const so = Math.round(win(t, 0.49, 0.52, 0.65, 0.68) * 100) / 100;
        if (so !== lastScope) { scope.style.opacity = String(so); lastScope = so; }
        if (so > 0) {
          const p = Math.round(((th - TH0) / (TH1 - TH0)) * 400) / 400;
          if (p !== lastP) {
            trace.style.strokeDashoffset = String(1 - p);
            sdot.setAttribute('cx', (p * 240).toFixed(1));
            sdot.setAttribute('cy', (88 - I * 78).toFixed(1));
            thEl.textContent = ((th * 180) / Math.PI).toFixed(1);
            lastP = p;
          }
        }

        const ly = Y_S + oy;
        // when the beam is the reader's, a tag shows only once the beam has passed what it names
        const revSeed = lerp(1, sstep(Y_S + 0.15, Y_S - 0.05, scanLocal), W);
        const revFlesh = lerp(1, sstep(Y_S + EXT, Y_S + EXT - 0.3, scanLocal), W);
        if (mobile) {
          qs.seed = win(t, 0.24, 0.27, 0.3, 0.32) * revSeed; qs.flesh = win(t, 0.32, 0.34, 0.41, 0.43) * revFlesh;
          wp.set(0, ly + 0.95, 0); tSeed.show(wp, qs.seed);
          wp.set(0, ly + 0.95, 0); tFlesh.show(wp, qs.flesh);
          tCore.hide();
        } else {
          qs.seed = win(t, 0.25, 0.28, 0.41, 0.44) * revSeed; qs.flesh = win(t, 0.27, 0.3, 0.41, 0.44) * revFlesh;
          wp.set(-0.5, ly - 0.2, 0); tSeed.show(wp, qs.seed, -310, 0);
          wp.set(-0.5, ly + 0.3, 0); tFlesh.show(wp, qs.flesh, -310, 0);
          wp.set(0, ly + 0.35, 0); tCore.show(wp, win(t, 0.29, 0.32, 0.41, 0.44) * revSeed, 0, -150);
        }
        const ao = win(t, 0.5, 0.53, 0.6, 0.63);
        wp.set(src.x, src.y + oy, 0); tTube.show(wp, ao, 0, -34);
        wp.set(det.x, det.y + oy, 0); tDet.show(wp, ao * (mobile ? 0 : 1), 0, -64);
        wp.set(half, Y_C - 1.5 * D3 + oy, 0); tPlanes.show(wp, win(t, 0.48, 0.51, 0.6, 0.63) * (mobile ? 0 : 1), 100, 0);
        const so2 = win(t, 0.52, 0.54, 0.63, 0.66);
        tStep.text(I > 0.5 ? (th < 1 ? 'in step: 2<i>d</i> sin θ = λ, the reflections add up' : 'in step again: 2<i>d</i> sin θ = 2λ') : 'out of step: the reflections cancel');
        wp.set(0, Y_C - NPL * D3 - 0.25 + oy, 0); tStep.show(wp, so2, 0, 10);
        const fy = film.position.y + oy;
        wp.set(0, fy - FR * (mobile ? 0.35 : 1), FZ); tLaue.show(wp, win(t, 0.7, 0.72, 0.75, 0.77), 0, mobile ? 0 : 26);
        wp.set(0, fy - FR * (mobile ? 0.35 : 1), FZ); tHelix.show(wp, win(t, 0.79, 0.81, 0.87, 0.9), 0, mobile ? 0 : 26);
        wp.set(0, fy + FR, FZ); tNod.show(wp, win(t, 0.8, 0.82, 0.87, 0.9), 0, -14);
      },
      dispose() {
        tags.dispose();
        rad.remove();
        scope.remove();
        atoms.dispose();
        for (const x of disposables) x.dispose?.();
      },
    };
  },
};
