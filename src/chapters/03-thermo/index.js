// Chapter 3, Heat and Thermodynamics. Signature moment: thermal vision.
// The apple lands on a hot plate seen through a thermal camera, with a Carnot cycle running
// behind it. The camera pushes into the skin: the apple is a cloud of molecules jiggling harder
// as it heats. Released, they drift into the room and the entropy meter climbs. Then time is
// pulled back: every velocity reverses, each molecule retraces its path, and the apple re-forms.
//
// Positions are analytic in scroll (fold(home + v·d, L), a triangle wave per axis), so the
// drift is exactly reversible when the reader scrolls back, the way the equations are.
//
// Try it: the cursor's x (a sideways drag on touch, or the Temperature slider) sets T from 250 to 600 K.
// The jiggle rate goes as √T against the scrolled temperature (v_rms ∝ √T), and the false colours and
// the K · °C readout follow. The scroll-driven drift is not touched.
import { seg, sstep, ease, clamp, lerp, win, rng, gauss } from '../../core/util.js';
import { camFrame, camFollow, createTags, cue } from '../common.js';

const R_APPLE = 0.435;
const PLATE_TOP = -9.0;
const Y_REST = PLATE_TOP + R_APPLE;
const T_LAND = -Y_REST / 40;          // where the default fall meets the plate (H = 40)
const T_LEAVE = 0.9;
const D_MAX = 7.5;                    // how far each molecule travels along its velocity

// Carnot cycle (ideal monatomic gas, γ = 5/3): isotherm T_h from V1 to V2, adiabat to V3,
// isotherm T_c back to V4, adiabat to V1. P = T/V on the isotherms, PV^γ constant on the adiabats.
const GAMMA = 5 / 3, TH = 1, TC = 0.6, V1 = 1, V2 = 2;
const RATIO = (TH / TC) ** (1 / (GAMMA - 1));
const V3 = V2 * RATIO, V4 = V1 * RATIO;

// the reader's temperature control
const K_MIN = 250, K_MAX = 600, K_ROOM = 293, K_HOT = 353;
const T_TRY0 = 0.2, T_TRY1 = 0.62;    // from the thermal view to the end of the jiggle

/** Triangle-wave fold of x into [-L, L]: free flight between two mirror walls. */
function fold(x, L) {
  const p = 4 * L;
  let u = (x + L) % p;
  if (u < 0) u += p;
  return u < 2 * L ? u - L : 3 * L - u;
}

export default {
  create(ctx) {
    const { THREE, mobile } = ctx;
    const group = new THREE.Group();
    const disposables = [];
    const own = (x) => (disposables.push(x), x);
    const oy = ctx.oy;
    const pal = ctx.palette;

    // ── the hot plate: cast iron, three glowing coils ──
    const ironMat = own(new THREE.MeshStandardMaterial({ color: '#2B2421', roughness: 0.55, metalness: 0.6 }));
    const plate = new THREE.Mesh(own(new THREE.CylinderGeometry(1.15, 1.22, 0.2, 64)), ironMat);
    plate.position.y = PLATE_TOP - 0.1;
    const foot = new THREE.Mesh(own(new THREE.CylinderGeometry(0.5, 0.75, 0.9, 40)), ironMat);
    foot.position.y = PLATE_TOP - 0.65;
    group.add(plate, foot);
    const coilMat = own(new THREE.MeshBasicMaterial({ color: '#FF6A1E' }));
    const coilBase = new THREE.Color('#FF6A1E');
    for (const r of [0.34, 0.62, 0.9]) {
      const c = new THREE.Mesh(own(new THREE.TorusGeometry(r, 0.035, 8, 72)), coilMat);
      c.rotation.x = Math.PI / 2;
      c.position.y = PLATE_TOP + 0.01;
      group.add(c);
    }

    // heat shimmer rising off the plate
    const NS = mobile ? 50 : 100;
    const shimmerPos = new Float32Array(NS * 3);
    const shimmerSeed = new Float32Array(NS * 4);
    { const r = rng(31); for (let i = 0; i < NS * 4; i++) shimmerSeed[i] = r(); }
    const shimmerGeo = own(new THREE.BufferGeometry());
    shimmerGeo.setAttribute('position', new THREE.BufferAttribute(shimmerPos, 3));
    const shimmerMat = own(new THREE.PointsMaterial({ color: '#FF8A3D', size: 0.05, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    const shimmer = new THREE.Points(shimmerGeo, shimmerMat);
    shimmer.frustumCulled = false;
    group.add(shimmer);

    // ── the Carnot cycle on a P–V diagram, behind the plate ──
    const pv = new THREE.Group();
    const PVW = mobile ? 2.1 : 2.5, PVH = mobile ? 1.35 : 1.8;
    if (mobile) pv.position.set(-1.05, Y_REST + 1.35, -1.2);
    else pv.position.set(1.75, Y_REST - 0.55, -1.4);
    group.add(pv);
    const pvX = (V) => ((V - V1) / (V3 - V1)) * PVW;
    const pvY = (P) => ((P - 0.1) / (1.0 - 0.1)) * PVH;
    const loop = [];
    const legs = [
      (u) => { const V = lerp(V1, V2, u); return [V, TH / V]; },
      (u) => { const V = lerp(V2, V3, u); return [V, (TH / V2) * (V2 / V) ** GAMMA]; },
      (u) => { const V = lerp(V3, V4, u); return [V, TC / V]; },
      (u) => { const V = lerp(V4, V1, u); return [V, (TC / V4) * (V4 / V) ** GAMMA]; },
    ];
    const SEG = 40;
    for (const leg of legs) for (let i = 0; i < SEG; i++) { const [V, P] = leg(i / SEG); loop.push(new THREE.Vector2(pvX(V), pvY(P))); }
    const loopLen = [0];
    for (let i = 1; i <= loop.length; i++) loopLen.push(loopLen[i - 1] + loop[i % loop.length].distanceTo(loop[i - 1]));
    const lineMat = own(new THREE.LineBasicMaterial({ color: '#FFE6C8', transparent: true, opacity: 0 }));
    const loopLine = new THREE.LineLoop(own(new THREE.BufferGeometry().setFromPoints(loop.map((p) => new THREE.Vector3(p.x, p.y, 0)))), lineMat);
    const fillMat = own(new THREE.MeshBasicMaterial({ color: '#E8692A', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    const fill = new THREE.Mesh(own(new THREE.ShapeGeometry(new THREE.Shape(loop))), fillMat);
    const axisMat = own(new THREE.LineBasicMaterial({ color: '#C79A80', transparent: true, opacity: 0 }));
    const axes = new THREE.Line(own(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.15, PVH + 0.25, 0), new THREE.Vector3(-0.15, -0.15, 0), new THREE.Vector3(PVW + 0.3, -0.15, 0),
    ])), axisMat);
    const dotMat = own(new THREE.MeshBasicMaterial({ color: '#FFF2DA', transparent: true, opacity: 0 }));
    const dot = new THREE.Mesh(own(new THREE.SphereGeometry(0.055, 16, 12)), dotMat);
    pv.add(fill, loopLine, axes, dot);

    // ── the molecules ──
    const N = mobile ? 380 : 760;
    const molGeo = own(new THREE.IcosahedronGeometry(mobile ? 0.017 : 0.0125, 1));
    const molMat = own(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
    const mols = new THREE.InstancedMesh(molGeo, molMat, N);
    mols.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mols.frustumCulled = false;
    mols.position.y = Y_REST;
    group.add(mols);
    const home = new Float32Array(N * 3), vel = new Float32Array(N * 3), jig = new Float32Array(N * 6), spd = new Float32Array(N);
    {
      const r = rng(7);
      for (let i = 0; i < N; i++) {
        // inside the apple: a slightly flattened ball with a dimple at the top
        let x, y, z;
        do { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; } while (x * x + y * y + z * z > 1 || (y > 0.7 && x * x + z * z < 0.06));
        home[i * 3] = x * 0.47; home[i * 3 + 1] = y * 0.42; home[i * 3 + 2] = z * 0.47;
        // Maxwell–Boltzmann: each velocity component is Gaussian
        const vx = gauss(r), vy = gauss(r), vz = gauss(r);
        vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
        spd[i] = Math.sqrt(vx * vx + vy * vy + vz * vz);
        for (let j = 0; j < 3; j++) { jig[i * 6 + j] = 8 + r() * 9; jig[i * 6 + 3 + j] = r() * 6.283; }
      }
    }
    const L = mobile ? [1.45, 2.7, 1.1] : [3.3, 2.1, 1.4];
    // coarse-grained entropy: occupancy of a grid of cells over the room
    const GX = 6, GY = 4, GZ = 3, NC = GX * GY * GZ;
    const cells = new Uint16Array(NC);

    const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), qI = new THREE.Quaternion();
    const col = new THREE.Color(), hot = new THREE.Color();
    const glowCol = new THREE.Color('#FF7A2E');
    for (let i = 0; i < N; i++) mols.setColorAt(i, col.setRGB(1, 1, 1));

    // ── HUD: thermal viewfinder, entropy meter, tags ──
    const tags = createTags(ctx);
    const finder = document.createElement('div');
    finder.className = 'thermal-hud';
    finder.setAttribute('aria-hidden', 'true');
    finder.innerHTML = `<i class="thermal-hud__c thermal-hud__c--tl"></i><i class="thermal-hud__c thermal-hud__c--tr"></i><i class="thermal-hud__c thermal-hud__c--bl"></i><i class="thermal-hud__c thermal-hud__c--br"></i>
      <span class="thermal-hud__mode">IR · 8–14 µm · thermal</span>
      <span class="thermal-hud__spot" style="opacity:0"><span class="tag__cross"></span> <b>293 K · 20 °C</b></span>
      <span class="thermal-hud__scale"><b>cold</b><i></i><b>hot</b></span>`;
    finder.style.opacity = '0';
    ctx.hud.append(finder);
    const spot = finder.querySelector('.thermal-hud__spot'), spotV = spot.querySelector('b');
    let lastSpot = -1, lastSpotK = -1, lastSliderK = -1;
    const meter = document.createElement('div');
    meter.className = 'entropy-meter';
    meter.innerHTML = '<span class="entropy-meter__label">Entropy <span class="entropy-meter__v">0.00</span></span><span class="entropy-meter__bar"><i></i></span><span class="entropy-meter__arrow">time →</span>';
    meter.style.opacity = '0';
    ctx.hud.append(meter);
    const meterFill = meter.querySelector('.entropy-meter__bar i');
    const meterV = meter.querySelector('.entropy-meter__v');
    const meterArrow = meter.querySelector('.entropy-meter__arrow');
    let lastS = -1, lastArrow = '', lastFinder = -1, lastMeter = -1;

    // ── Try it ──
    // tc.k is the reader's temperature; tc.w how much it has taken over from the scroll (eases 0 ↔ 1)
    const tc = { k: K_ROOM, w: 0, want: 0, src: '', phase: 0, seen: 0, was: false, rate: 1 };
    let curT = 0, isActive = false, now = 0, jumpUntil = 0, lastK = -1, scrollK = K_ROOM;
    const inWin = () => isActive && curT > T_TRY0 && curT < T_TRY1;
    const kFromX = (x) => Math.round(K_MIN + (K_MAX - K_MIN) * clamp(x / window.innerWidth));
    const fmtK = (k) => { const c = Math.round(k - 273.15); return `${k} K · ${c < 0 ? '−' : ''}${Math.abs(c)} °C`; };
    let slider = null;
    const setK = (k, src) => {
      tc.k = clamp(k, K_MIN, K_MAX); tc.src = src; tc.want = 1;
      if (src !== 'slider') slider?.set(tc.k);
      ctx.controls.used();
    };
    // a scene-wide catch plane behind everything, only for the sideways drag on touch (the mouse needs no target)
    const catcher = new THREE.Mesh(own(new THREE.PlaneGeometry(60, 60)), own(new THREE.MeshBasicMaterial({ visible: false })));
    catcher.position.set(0, Y_REST, -6);
    group.add(catcher);
    ctx.input.target({
      objects: [catcher], field: true, drag: true, cursor: 'ew-resize',
      enabled: () => inWin() && ctx.input.state.type !== 'mouse',
      onDrag: (i) => { if (Math.abs(i.dx) > Math.abs(i.dy)) setK(kFromX(i.x), 'pointer'); },
    });
    ctx.controls.hint(mobile ? 'Drag sideways to set the temperature' : 'Move the cursor left and right to set the temperature', [T_TRY0, T_TRY1]);
    slider = ctx.controls.slider({
      label: 'Temperature', min: K_MIN, max: K_MAX, step: 1, value: K_ROOM, when: [T_TRY0, T_TRY1],
      format: fmtK,
      onInput: (k) => {
        setK(k, 'slider');
        if (!inWin() && isActive && now > jumpUntil) { jumpUntil = now + 1.5; ctx.replay(0.47, 0.5, { duration: 0.4, jump: true }); }
      },
    });

    const tSpot = tags.add('<span class="tag__cross"></span> 293 K · 20 °C', 'tag tag--thermal');
    const tPlate = tags.add('plate ≈ 520 K', 'tag tag--thermal');
    const tTh = tags.add('T<sub>h</sub> isotherm', 'tag');
    const tTc = tags.add('T<sub>c</sub> isotherm', 'tag');
    const tW = tags.add('W', 'tag tag--area');
    const tP = tags.add('P', 'tag'), tV = tags.add('V', 'tag');
    const tJiggle = tags.add('hotter means faster: every molecule jiggles harder', 'tag tag--pill tag--wrap');
    const tSpread = tags.add('nothing pushes them out: there are far more ways to be spread', 'tag tag--pill tag--wrap');
    const tBack = tags.add('reverse every velocity and they retrace their paths', 'tag tag--pill tag--wrap');
    const tOdds = tags.add('for an apple’s 10<sup>25</sup> molecules, the chance of that by accident is below 1 in 10<sup>10<sup>25</sup></sup>', 'tag tag--pill tag--wrap');

    // ── cues ──
    const cLand = cue(T_LAND, () => ctx.sound.play('thud'));
    const cGo = cue(0.61, () => ctx.sound.play('whoosh'));
    const cBack = cue(0.8, () => ctx.sound.play('whoosh'));
    const cHome = cue(0.875, () => ctx.sound.play('chime'));

    const ac = new THREE.Vector3(), wp = new THREE.Vector3(), tgt = new THREE.Vector3(), off = new THREE.Vector3();
    const tA = new THREE.Vector3(), oA = new THREE.Vector3(), tB = new THREE.Vector3(), oB = new THREE.Vector3();
    const tC = new THREE.Vector3(), oC = new THREE.Vector3(), tD = new THREE.Vector3(), oD = new THREE.Vector3();

    /** Travel along each velocity: out (0.6→0.78), a breath, then pulled back (0.8→0.875). */
    function drift(t) {
      if (t < 0.6) return 0;
      if (t < 0.8) return D_MAX * ease.out(seg(t, 0.6, 0.78)) + 0.35 * seg(t, 0.78, 0.8);
      return (D_MAX + 0.35) * (1 - ease.inOut(seg(t, 0.8, 0.875)));
    }

    return {
      group,
      qa: {
        setK: (k) => setK(k, 'slider'),
        state: () => ({ k: tc.k, w: tc.w, src: tc.src, scrollK, shownK: lastK, rate: tc.rate, tag: tSpot.el.textContent, spot: spot.textContent, spotOp: lastSpot, slider: slider?.value }),
      },
      update(t, s, active, vis) {
        const time = s.time;
        curT = t; isActive = active; now = time;
        // the mouse: its x sets T whenever it moves over the scene in the window; leaving hands back to the scroll
        const ps = ctx.input.state;
        // only moves made after entering the window count: a cursor resting there since before is not a gesture
        const inside = inWin();
        if (!tc.was) tc.seen = ps.lastMove;
        tc.was = inside;
        if (inside && ps.type === 'mouse' && ps.on && !ps.blocked && ps.lastMove > tc.seen) { tc.seen = ps.lastMove; setK(kFromX(ps.x), 'pointer'); }
        if (tc.src === 'pointer' && ps.type === 'mouse' && (!ps.on || ps.blocked)) tc.want = 0;
        if (!inside) tc.want = 0;
        tc.w += (tc.want - tc.w) * (1 - Math.exp(-s.dt * 6));
        if (tc.want === 0 && tc.w < 0.002) { tc.w = 0; tc.src = ''; }
        if (tc.want === 1 && tc.w > 0.998) tc.w = 1;
        const thermal = sstep(0.12, 0.2, t) * (1 - sstep(0.86, 0.92, t));
        const heat = sstep(0.22, 0.42, t) * (1 - sstep(0.88, 0.94, t));
        const d = drift(t);
        const back = t >= 0.8 && t < 0.88;

        // plate
        coilMat.color.copy(coilBase).multiplyScalar(0.6 + 2.2 * sstep(0.15, 0.3, t) * (1 - sstep(0.9, 0.97, t)));
        const shimOn = sstep(0.16, 0.26, t) * (1 - sstep(0.58, 0.66, t)) * vis;
        shimmer.visible = shimOn > 0.01;
        shimmerMat.opacity = 0.7 * shimOn;
        if (shimmer.visible) {
          for (let i = 0; i < NS; i++) {
            const a = shimmerSeed[i * 4] * 6.283, r = 0.15 + shimmerSeed[i * 4 + 1] * 0.9;
            const h = (shimmerSeed[i * 4 + 2] + time * (0.18 + shimmerSeed[i * 4 + 3] * 0.2)) % 1;
            shimmerPos[i * 3] = Math.cos(a) * r * (1 - 0.4 * h) + Math.sin(time * 2 + i) * 0.05 * h;
            shimmerPos[i * 3 + 1] = PLATE_TOP + 0.05 + h * 1.9;
            shimmerPos[i * 3 + 2] = Math.sin(a) * r * (1 - 0.4 * h);
          }
          shimmerGeo.attributes.position.needsUpdate = true;
        }

        // Carnot cycle: draws in, the state point runs round it twice while the apple heats
        const pvOn = win(t, 0.17, 0.24, 0.4, 0.46) * vis;
        pv.visible = pvOn > 0.01;
        lineMat.opacity = 0.9 * pvOn; axisMat.opacity = 0.6 * pvOn; fillMat.opacity = 0.16 * pvOn; dotMat.opacity = pvOn;
        if (pv.visible) {
          const u = ((seg(t, 0.22, 0.44) * 2) % 1) * loopLen[loop.length];
          let i = 1; while (i < loop.length && loopLen[i] < u) i++;
          const a = loop[i - 1], b = loop[i % loop.length], f = (u - loopLen[i - 1]) / Math.max(1e-6, loopLen[i] - loopLen[i - 1]);
          dot.position.set(lerp(a.x, b.x, f), lerp(a.y, b.y, f), 0.01);
        }

        // molecules
        const mop = sstep(0.41, 0.46, t) * (1 - sstep(0.88, 0.92, t)) * vis;
        mols.visible = mop > 0.01;
        molMat.opacity = mop;
        let S = 0;
        // the scrolled temperature in kelvin, and the reader's, blended by how far they have taken over
        scrollK = K_ROOM + (K_HOT - K_ROOM) * sstep(0.24, 0.42, t);
        const kNow = lerp(scrollK, tc.k, tc.w);
        const rate = Math.sqrt(kNow / scrollK);       // v_rms ∝ √T, relative to the scrolled state
        tc.rate = rate;
        if (mols.visible) {
          const T = 0.35 + heat;                       // relative temperature
          const amp = 0.004 + 0.022 * heat * (1 - sstep(0.6, 0.66, t));
          const w = Math.sqrt(T) * rate;               // rms speed grows as √T (rate: the reader's T, also as √T)
          tc.phase += s.dt * w;                        // integrate, so a change of rate never jumps the phase
          hot.copy(pal.accent).multiplyScalar(1.6);
          cells.fill(0);
          for (let i = 0; i < N; i++) {
            const i3 = i * 3, i6 = i * 6;
            const ph = tc.phase;
            let x = home[i3] + amp * Math.sin(jig[i6] * ph + jig[i6 + 3]);
            let y = home[i3 + 1] + amp * Math.sin(jig[i6 + 1] * ph + jig[i6 + 4]);
            let z = home[i3 + 2] + amp * Math.sin(jig[i6 + 2] * ph + jig[i6 + 5]);
            if (d > 0) { x = fold(x + vel[i3] * d, L[0]); y = fold(y + vel[i3 + 1] * d, L[1]); z = fold(z + vel[i3 + 2] * d, L[2]); }
            pos.set(x, y, z);
            m4.compose(pos, qI, one);
            mols.setMatrixAt(i, m4);
            const b = clamp(0.22 + 0.3 * spd[i] * w);
            col.setRGB(b, b, b).lerp(hot, (1 - thermal) * 0.85);
            mols.setColorAt(i, col);
            const cx = Math.min(GX - 1, Math.max(0, Math.floor(((x / L[0]) * 0.5 + 0.5) * GX)));
            const cy = Math.min(GY - 1, Math.max(0, Math.floor(((y / L[1]) * 0.5 + 0.5) * GY)));
            const cz = Math.min(GZ - 1, Math.max(0, Math.floor(((z / L[2]) * 0.5 + 0.5) * GZ)));
            cells[(cz * GY + cy) * GX + cx]++;
          }
          mols.instanceMatrix.needsUpdate = true;
          mols.instanceColor.needsUpdate = true;
          for (let c = 0; c < NC; c++) if (cells[c]) { const p = cells[c] / N; S -= p * Math.log(p); }
          S /= Math.log(NC);
        }

        if (!active) return;

        // ── apple: lands on the plate, heats, becomes the cloud, re-forms, drops ──
        const a = s.apple;
        let y = Math.max(-t * ctx.H, Y_REST);
        if (t > T_LEAVE) y = lerp(Y_REST, -ctx.H, ease.in(seg(t, T_LEAVE, 1)));
        a.pos.set(0, y + oy, 0);
        ac.set(0, Y_REST + oy, 0);
        if (t > T_LAND - 0.01 && t < T_LEAVE) a.tumbleAmt = 0.08;
        const sq = win(t, T_LAND - 0.002, T_LAND, T_LAND + 0.003, T_LAND + 0.016) * 0.16;
        if (sq > 0) { a.squash = 1 - sq; a.stretchAxis.set(0, 1, 0); }
        const op = t < 0.66 ? 1 - sstep(0.42, 0.47, t) : sstep(0.86, 0.9, t);
        a.u.uOpacity = op;
        a.visible = op > 0.01;
        a.stem = a.visible;
        // glow follows the temperature: the scrolled heat, or the reader's kelvin on the same scale (293 → 0, 353 → 1)
        a.u.uGlow = 0.55 * lerp(heat, clamp((kNow - K_ROOM) / (K_HOT - K_ROOM), 0, 1.7), tc.w) * op;
        a.u.uGlowColor.copy(glowCol);

        s.fx.thermal = thermal;
        s.fx.bloom = lerp(0.7, 1.05, thermal);
        s.fx.vignette = lerp(0.3, 0.55, thermal);

        cLand(t); cGo(t); cBack(t); cHome(t);

        // ── camera: thermal establishing → into the skin → pulled back over the room → home ──
        camFollow(s, ctx);
        const wIn = sstep(0.12, 0.2, t), away = sstep(0.92, 0.98, t);
        tA.copy(ac).add(wp.set(mobile ? 0 : 1.2, mobile ? 1.0 : 0.3, 0)); oA.set(0, 0.9, mobile ? 10.5 : 7.6);
        tB.copy(ac); oB.set(0.05, 0.08, mobile ? 3.0 : 1.75);
        tC.copy(ac); if (mobile) tC.y -= 0.9; oC.set(0, 0.7, mobile ? 17.5 : 10.5);
        tD.copy(ac); oD.set(0, 0.3, mobile ? 6 : 4.2);
        const uB = ease.inOutSine(sstep(0.38, 0.47, t));
        const uC = ease.inOutSine(sstep(0.6, 0.72, t));
        const uD = ease.inOutSine(sstep(0.8, 0.9, t));
        tgt.copy(tA).lerp(tB, uB).lerp(tC, uC).lerp(tD, uD);
        off.copy(oA).lerp(oB, uB).lerp(oC, uC).lerp(oD, uD);
        camFrame(s, tgt, off, wIn * (1 - away));

        // ── HUD ──
        const fo = Math.round(thermal * 100) / 100;
        if (fo !== lastFinder) { finder.style.opacity = String(fo); lastFinder = fo; }
        const K = Math.round(kNow);
        if (K !== lastK) { tSpot.text(`<span class="tag__cross"></span> ${fmtK(K)}`); lastK = K; }
        const spotOn = win(t, 0.2, 0.24, 0.39, 0.43);
        tSpot.show(ac, spotOn, mobile ? 0 : 92, mobile ? -60 : -24);
        // once the apple is a cloud the tag would sit in it: the viewfinder carries the reader's reading instead
        const sp = Math.round(tc.w * (1 - spotOn) * 100) / 100;
        if (sp !== lastSpot) { spot.style.opacity = String(sp); lastSpot = sp; }
        if (sp > 0 && K !== lastSpotK) { spotV.textContent = fmtK(K); lastSpotK = K; }
        // the slider shows the scrolled temperature until the reader takes it
        if (!tc.src) { const sk = Math.round(scrollK); if (sk !== lastSliderK) { slider?.set(sk); lastSliderK = sk; } } else lastSliderK = -1;
        wp.set(mobile ? 0.75 : 0.95, PLATE_TOP - 0.1 + oy, 0.9); tPlate.show(wp, win(t, 0.2, 0.25, 0.39, 0.43), mobile ? 0 : 60, mobile ? 30 : 18);
        const pvT = win(t, 0.22, 0.27, 0.39, 0.44);
        pv.updateMatrixWorld();
        wp.set(pvX(1.5), pvY(TH / 1.5), 0); pv.localToWorld(wp); wp.y += oy; tTh.show(wp, pvT, 34, -16);
        wp.set(pvX(3.2), pvY(TC / 3.2), 0); pv.localToWorld(wp); wp.y += oy; tTc.show(wp, pvT, 34, 14);
        wp.set(pvX(2.35), pvY(0.36), 0); pv.localToWorld(wp); wp.y += oy; tW.show(wp, pvT * 0.9);
        wp.set(-0.15, PVH + 0.3, 0); pv.localToWorld(wp); wp.y += oy; tP.show(wp, pvT, 0, -6);
        wp.set(PVW + 0.38, -0.15, 0); pv.localToWorld(wp); wp.y += oy; tV.show(wp, pvT, 8, 0);
        wp.copy(ac); wp.y += 0.5; tJiggle.show(wp, win(t, 0.47, 0.5, 0.57, 0.6), 0, mobile ? 46 : -10); // phone: below the viewfinder lines
        wp.copy(ac); wp.y += mobile ? 0.15 : 1.7; tSpread.show(wp, win(t, 0.68, 0.71, 0.77, 0.8));
        wp.copy(ac); wp.y += mobile ? 0.15 : 1.0; tBack.show(wp, win(t, 0.805, 0.82, 0.84, 0.852));
        wp.copy(ac); wp.y += mobile ? 1.05 : 0.72; tOdds.show(wp, win(t, 0.83, 0.85, 0.89, 0.91));

        const mo = Math.round(win(t, 0.6, 0.64, 0.83, 0.86) * 100) / 100;
        if (mo !== lastMeter) { meter.style.opacity = String(mo); lastMeter = mo; }
        if (mo > 0) {
          const sv = Math.round(S * 100) / 100;
          if (sv !== lastS) { meterFill.style.transform = `scaleX(${sv})`; meterV.textContent = sv.toFixed(2); lastS = sv; }
          const arrow = back ? '← time, reversed' : 'time →';
          if (arrow !== lastArrow) { meterArrow.textContent = arrow; meter.classList.toggle('is-back', back); lastArrow = arrow; }
        }
      },
      dispose() {
        tags.dispose();
        finder.remove(); meter.remove();
        mols.dispose();
        for (const x of disposables) x.dispose?.();
      },
    };
  },
};
