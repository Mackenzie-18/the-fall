// Chapter 2, The Scientific Revolution. Signature moment: Galileo's tower, then Kepler's equal areas.
// The apple and an iron ball twenty times heavier wait on a plank at the top of a leaning tower.
// The plank drops; a strobe freezes both every equal time step. The gaps between the frozen copies
// grow 1 : 3 : 5 : 7 (distance goes as t²), and both hit the ground in the same instant.
// Then the apple rolls off the square, falls into orbit round a Sun at the focus of an ellipse,
// and the line from the Sun sweeps shaded wedges: equal times, equal areas, slow far out, fast close in.
// Try it: click the tower to drop both again; point at the ellipse (or use the slider) to read the speed
// there against the slowest, from vis-viva v² = GM(2/r − 1/a): with e = 0.6, perihelion is 4× aphelion.
import { seg, sstep, ease, clamp, lerp, win, TAU } from '../../core/util.js';
import { camFrame, camFollow, createTags, cue } from '../common.js';

// ── Galileo (group-local; y runs down the chapter) ──────────────────────────
const GROUND = -20;            // top of the square
const YS = -11.2;              // apple centre on the plank
const R_APPLE = 0.435;         // apple bottom below its centre
const R_BALL = 0.28;
const PLANK_Y = YS - R_APPLE;  // top face of the plank
const K = (PLANK_Y - GROUND) / 16; // four equal time steps cover 16 units of k: d = k τ²
const X_APPLE = -0.25, X_BALL = 0.55;
const TOWER_X = 2.3, LEAN = 0.07;
const T_REST = 0.25, T_RELEASE = 0.3, T_GROUND = 0.42;
const RULER_X = -1.45;

// ── Kepler ─────────────────────────────────────────────────────────────────
const A = 3, ECC = 0.6, B = A * Math.sqrt(1 - ECC * ECC), C = A * ECC;
const T_ROLL = 0.45, T_EDGE = 0.5, T_CAPTURE = 0.55, T_ORBIT_END = 0.88;
const SLAB_EDGE = -2.1;
// wedges in mean anomaly: each is a tenth of a year. Far out (slow), halfway round, close in (fast).
const WEDGES = [[Math.PI, Math.PI * 1.2], [Math.PI * 1.45, Math.PI * 1.65], [Math.PI * 1.9, Math.PI * 2.1]];

const WEDGE_VERT = /* glsl */ `
attribute float aM; attribute float aW;
varying float vM; varying float vW;
void main(){ vM = aM; vW = aW; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const WEDGE_FRAG = /* glsl */ `
uniform float uM, uFade; uniform vec3 uA, uB;
varying float vM; varying float vW;
void main(){
  if (vM > uM) discard;
  gl_FragColor = vec4(mix(uA, uB, vW), 0.42 * uFade);
}`;

/** Eccentric anomaly from mean anomaly (Kepler's equation M = E − e sin E). */
function solveE(M) {
  let E = M + ECC * Math.sin(M);
  for (let i = 0; i < 8; i++) E -= (E - ECC * Math.sin(E) - M) / (1 - ECC * Math.cos(E));
  return E;
}
/** Orbit-local position at mean anomaly M, ellipse centred on the origin, Sun at (+C, 0). */
function orbitPos(M, out) {
  const E = solveE(M);
  return out.set(A * Math.cos(E), B * Math.sin(E), 0);
}

export default {
  create(ctx) {
    const { THREE, apple, mobile } = ctx;
    const group = new THREE.Group();
    const disposables = [];
    const own = (x) => (disposables.push(x), x);
    const S = ctx.camDist / 5;
    const oy = ctx.oy;

    // ── materials ──
    const stone = own(new THREE.MeshStandardMaterial({ color: '#EDE3CC', roughness: 0.62 }));
    const shade = own(new THREE.MeshStandardMaterial({ color: '#C9BC9C', roughness: 0.85 }));
    const pave = own(new THREE.MeshStandardMaterial({ color: '#CDBB8E', roughness: 0.9 }));
    const wood = own(new THREE.MeshStandardMaterial({ color: '#7A4E2C', roughness: 0.75 }));
    const fadeMats = [stone, shade, pave, wood];
    for (const m of fadeMats) m.transparent = true;
    const iron = own(new THREE.MeshPhysicalMaterial({ color: '#2E2E33', roughness: 0.38, metalness: 0.85, clearcoat: 0.3 }));
    iron.transparent = true; fadeMats.push(iron);
    const ironGhost = own(new THREE.MeshBasicMaterial({ color: '#1B2A4A', transparent: true, opacity: 0.32, depthWrite: false }));
    const inkLine = own(new THREE.LineBasicMaterial({ color: '#1B2A4A', transparent: true, opacity: 0.55 }));

    // ── the tower: an original stylised campanile of arcaded drums, leaning ──
    const tower = new THREE.Group();
    tower.position.set(TOWER_X, GROUND, -0.4);
    tower.rotation.z = LEAN;
    group.add(tower);
    const tiers = [[1.6, 1.0], [1.25, 0.95], [1.25, 0.95], [1.25, 0.95], [1.25, 0.95], [1.25, 0.95], [1.1, 0.62]];
    const colGeo = own(new THREE.CylinderGeometry(0.045, 0.05, 1, 8));
    const NCOL = mobile ? 14 : 20;
    const cols = new THREE.InstancedMesh(colGeo, stone, tiers.length * NCOL);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), sc = new THREE.Vector3();
    let y = 0, ci = 0;
    for (const [h, r] of tiers) {
      const core = new THREE.Mesh(own(new THREE.CylinderGeometry(r - 0.14, r - 0.14, h, 40, 1, true)), shade);
      core.position.y = y + h / 2;
      const cornice = new THREE.Mesh(own(new THREE.CylinderGeometry(r + 0.1, r + 0.06, 0.12, 40)), stone);
      cornice.position.y = y + h - 0.06;
      const floor = new THREE.Mesh(own(new THREE.CylinderGeometry(r + 0.06, r + 0.1, 0.1, 40)), stone);
      floor.position.y = y + 0.05;
      tower.add(core, cornice, floor);
      for (let i = 0; i < NCOL; i++) {
        const a = (i / NCOL) * TAU;
        m4.compose(p3.set(Math.cos(a) * r, y + h / 2, Math.sin(a) * r), q.identity(), sc.set(1, h - 0.22, 1));
        cols.setMatrixAt(ci++, m4);
      }
      y += h;
    }
    const roof = new THREE.Mesh(own(new THREE.CylinderGeometry(0.66, 0.66, 0.08, 40)), stone);
    roof.position.y = y + 0.04;
    tower.add(cols, roof);
    const hidden = own(new THREE.MeshBasicMaterial({ visible: false }));
    // the click target: one invisible drum round the whole tower
    const towerHit = new THREE.Mesh(own(new THREE.CylinderGeometry(1.25, 1.25, y, 16)), hidden);
    towerHit.position.y = y / 2;
    tower.add(towerHit);

    // the plank (a trapdoor hinged at the belfry) and the square below
    const hinge = new THREE.Group();
    hinge.position.set(1.08, PLANK_Y - 0.04, 0);
    group.add(hinge);
    const plank = new THREE.Mesh(own(new THREE.BoxGeometry(2.0, 0.08, 0.7)), wood);
    plank.position.x = -1.0;
    hinge.add(plank);
    const slab = new THREE.Mesh(own(new THREE.BoxGeometry(7.6, 0.3, 4.2)), pave);
    slab.position.set(SLAB_EDGE + 3.8, GROUND - 0.15, -0.2);
    group.add(slab);

    // the iron ball
    const ballGeo = own(new THREE.SphereGeometry(R_BALL, 32, 20));
    const ball = new THREE.Mesh(ballGeo, iron);
    group.add(ball);

    // strobe ghosts: five frozen copies of each (τ = 0, 1, 2, 3, 4)
    const ghosts = [], ballGhosts = [];
    for (let n = 0; n <= 4; n++) {
      const g = ctx.ghost({ stem: true });
      g.position.set(X_APPLE, YS - K * n * n, 0);
      g.userData.setOpacity(0);
      group.add(g); ghosts.push(g);
      const b = new THREE.Mesh(ballGeo, ironGhost);
      b.position.set(X_BALL, YS + (R_BALL - R_APPLE) - K * n * n, 0);
      b.visible = false;
      group.add(b); ballGhosts.push(b);
    }
    // the ruler with a tick at every flash
    const rv = [RULER_X, PLANK_Y, 0, RULER_X, GROUND, 0];
    for (let n = 0; n <= 4; n++) { const yy = PLANK_Y - K * n * n; rv.push(RULER_X - 0.12, yy, 0, RULER_X + 0.12, yy, 0, RULER_X + 0.12, yy, 0, X_APPLE - 0.6, yy, 0); }
    const rulerGeo = own(new THREE.BufferGeometry());
    rulerGeo.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3));
    const rulerMat = own(new THREE.LineDashedMaterial({ color: '#1B2A4A', dashSize: 0.08, gapSize: 0.06, transparent: true, opacity: 0 }));
    const ruler = new THREE.LineSegments(rulerGeo, rulerMat);
    ruler.computeLineDistances();
    group.add(ruler);

    // dust puffs at the landing
    const puffGeo = own(new THREE.RingGeometry(0.2, 0.32, 40));
    puffGeo.rotateX(-Math.PI / 2);
    const puffMat = own(new THREE.MeshBasicMaterial({ color: '#D8C9A0', transparent: true, opacity: 0, depthWrite: false }));
    const puffs = [X_APPLE, X_BALL].map((x) => { const m = new THREE.Mesh(puffGeo, puffMat); m.position.set(x, GROUND + 0.01, 0); group.add(m); return m; });

    // ── Kepler: an orbit in the plane facing the camera ──
    const orbit = new THREE.Group();
    if (mobile) { orbit.position.set(0, -29.5, 0); orbit.rotation.z = Math.PI / 2; orbit.scale.x = -1; } // long axis upright, Sun below
    else { orbit.position.set(1.7, -29, 0); }
    group.add(orbit);
    const sun = new THREE.Mesh(own(new THREE.SphereGeometry(0.36, 40, 24)), own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#F7C64A').multiplyScalar(2.2) })));
    sun.position.set(C, 0, 0);
    orbit.add(sun);
    const sunHalo = new THREE.Mesh(own(new THREE.RingGeometry(0.42, 0.62, 48)), own(new THREE.MeshBasicMaterial({ color: '#F0CB6A', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })));
    sunHalo.position.copy(sun.position);
    orbit.add(sunHalo);
    const ell = [];
    for (let i = 0; i < 256; i++) { const a = (i / 256) * TAU; ell.push(A * Math.cos(a), B * Math.sin(a), 0); }
    const ellGeo = own(new THREE.BufferGeometry());
    ellGeo.setAttribute('position', new THREE.Float32BufferAttribute(ell, 3));
    const ellMat = own(new THREE.LineBasicMaterial({ color: '#1B2A4A', transparent: true, opacity: 0 }));
    orbit.add(new THREE.LineLoop(ellGeo, ellMat));
    // the hover target: an invisible band either side of the ellipse (not its inside, so the apple can still be whirled)
    const BAND = mobile ? 0.7 : 0.45, NBAND = 96;
    const bandPos = [], bandIdx = [];
    for (let i = 0; i <= NBAND; i++) {
      const a = (i / NBAND) * TAU, c = Math.cos(a), s = Math.sin(a);
      bandPos.push((A - BAND) * c, (B - BAND) * s, 0, (A + BAND) * c, (B + BAND) * s, 0);
      if (i < NBAND) { const j = i * 2; bandIdx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
    }
    const bandGeo = own(new THREE.BufferGeometry());
    bandGeo.setAttribute('position', new THREE.Float32BufferAttribute(bandPos, 3));
    bandGeo.setIndex(bandIdx);
    const band = new THREE.Mesh(bandGeo, own(new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })));
    orbit.add(band);
    // the speed marker: a bead on the ellipse with a short tangent arrow, its length ∝ speed
    const markMat = own(new THREE.MeshBasicMaterial({ color: ctx.palette.accent.clone(), transparent: true, opacity: 0, depthTest: false }));
    const mark = new THREE.Group();
    const markDot = new THREE.Mesh(own(new THREE.SphereGeometry(0.11, 16, 12)), markMat);
    const vShaft = own(new THREE.CylinderGeometry(0.025, 0.025, 1, 8)); vShaft.translate(0, 0.5, 0);
    const vHead = own(new THREE.ConeGeometry(0.075, 0.2, 12)); vHead.translate(0, 0.1, 0);
    const markArrow = new THREE.Group();
    const markShaft = new THREE.Mesh(vShaft, markMat), markHead = new THREE.Mesh(vHead, markMat);
    markArrow.add(markShaft, markHead);
    mark.add(markDot, markArrow);
    mark.renderOrder = markDot.renderOrder = markShaft.renderOrder = markHead.renderOrder = 6;
    mark.visible = false;
    orbit.add(mark);
    // faint Copernican rings round the Sun
    const rings = [];
    for (const r of [5.2, 6.6, 8.4]) for (let i = 0; i < 128; i++) {
      const a0 = (i / 128) * TAU, a1 = ((i + 1) / 128) * TAU;
      rings.push(C + r * Math.cos(a0), r * Math.sin(a0), -0.6, C + r * Math.cos(a1), r * Math.sin(a1), -0.6);
    }
    const ringGeo = own(new THREE.BufferGeometry());
    ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(rings, 3));
    const ringMat = own(new THREE.LineDashedMaterial({ color: '#C9A24B', dashSize: 0.18, gapSize: 0.14, transparent: true, opacity: 0 }));
    const ringLines = new THREE.LineSegments(ringGeo, ringMat);
    ringLines.computeLineDistances();
    orbit.add(ringLines);

    // equal-time wedges: flat triangles from the Sun, each carrying the mean anomaly at which it is swept
    const wv = [], wm = [], ww = [];
    const pa = new THREE.Vector3(), pb = new THREE.Vector3();
    WEDGES.forEach(([m0, m1], w) => {
      const N = 48;
      for (let i = 0; i < N; i++) {
        const ma = lerp(m0, m1, i / N), mb = lerp(m0, m1, (i + 1) / N);
        orbitPos(ma, pa); orbitPos(mb, pb);
        wv.push(C, 0, -0.01, pa.x, pa.y, -0.01, pb.x, pb.y, -0.01);
        for (let j = 0; j < 3; j++) { wm.push(mb); ww.push(w % 2); }
      }
    });
    const wedgeGeo = own(new THREE.BufferGeometry());
    wedgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(wv, 3));
    wedgeGeo.setAttribute('aM', new THREE.Float32BufferAttribute(wm, 1));
    wedgeGeo.setAttribute('aW', new THREE.Float32BufferAttribute(ww, 1));
    const wU = { uM: { value: 0 }, uFade: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } };
    const wedgeMat = own(new THREE.ShaderMaterial({ vertexShader: WEDGE_VERT, fragmentShader: WEDGE_FRAG, uniforms: wU, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    orbit.add(new THREE.Mesh(wedgeGeo, wedgeMat));
    // the radius line from the Sun to the apple
    const sweepGeo = own(new THREE.BufferGeometry());
    const sweepPos = new Float32Array([C, 0, 0, C, 0, 0]);
    sweepGeo.setAttribute('position', new THREE.BufferAttribute(sweepPos, 3));
    const sweepMat = own(new THREE.LineBasicMaterial({ color: '#1B2A4A', transparent: true, opacity: 0 }));
    const sweep = new THREE.Line(sweepGeo, sweepMat);
    sweep.frustumCulled = false;
    orbit.add(sweep);
    // equal-time beads: one every twentieth of a year, dropped as the apple passes
    const NB = 20;
    const beadMat = own(new THREE.MeshBasicMaterial({ color: '#1B2A4A', transparent: true, opacity: 0.8 }));
    const beads = new THREE.InstancedMesh(own(new THREE.SphereGeometry(0.045, 10, 8)), beadMat, NB);
    orbit.add(beads);
    const beadM = [];
    for (let i = 0; i < NB; i++) beadM.push(Math.PI + (i / NB) * TAU);

    // ── HUD ──
    const tags = createTags(ctx);
    const tBall = tags.add('iron ball · 20 × the apple’s mass');
    const tNums = [1, 3, 5, 7].map((n) => tags.add(String(n), 'tag tag--word tag--num'));
    const tRatio = tags.add('equal time steps → distances 1 : 3 : 5 : 7');
    const tSame = tags.add('same height, same time');
    const tSlow = tags.add('far out: slow');
    const tFast = tags.add('close in: fast');
    const tAreas = WEDGES.map((_, i) => tags.add(`A<sub>${i + 1}</sub>`, 'tag tag--word tag--area'));
    const tEqual = tags.add('A<sub>1</sub> = A<sub>2</sub> = A<sub>3</sub> · each is a tenth of a year');
    const tSun = tags.add('Sun');
    const tSpeed = tags.add('speed here: 1.0× its slowest');

    const tickCues = [0, 1, 2, 3, 4].map((n) => cue(T_RELEASE + (n / 4) * (T_GROUND - T_RELEASE) - 0.0005, () => ctx.sound.play('tick')));
    const thudCue = cue(T_GROUND, () => ctx.sound.play('thud'));
    const whooshCue = cue(T_CAPTURE - 0.01, () => ctx.sound.play('whoosh'));
    const chimeCue = cue(0.75, () => ctx.sound.play('chime'));

    // ── scratch ──
    const ap = new THREE.Vector3(), bp = new THREE.Vector3(), wp = new THREE.Vector3(), tgt = new THREE.Vector3(), off = new THREE.Vector3();
    const tA = new THREE.Vector3(), oA = new THREE.Vector3(), tB = new THREE.Vector3(), oB = new THREE.Vector3(), tC = new THREE.Vector3(), oC = new THREE.Vector3();
    const op = new THREE.Vector3(), p0 = new THREE.Vector3(), v0 = new THREE.Vector3(), p1 = new THREE.Vector3();
    const zAxis = new THREE.Vector3(0, 0, 1);
    const scr = { x: 0, y: 0, z: 0 };

    // aphelion in group space, and the direction of motion there (orbit-local (0, −1): counter-clockwise)
    orbit.updateMatrix();
    const aphGroup = orbitPos(Math.PI, new THREE.Vector3()).applyMatrix4(orbit.matrix);
    const aphVel = new THREE.Vector3(0, -1, 0).transformDirection(orbit.matrix);
    const toWorld = (v) => { orbit.updateWorldMatrix(true, false); return v.applyMatrix4(orbit.matrixWorld); };
    const toGroup = (v) => v.applyMatrix4(orbit.matrix); // orbit-local → group-local

    /** Fall time τ in strobe steps (0..4) for scroll t. */
    const tau = (t) => 4 * seg(t, T_RELEASE, T_GROUND);
    const fallM = (t) => Math.PI + TAU * seg(t, T_CAPTURE, T_ORBIT_END);

    // group-local apple path; returns the phase
    function applePath(t, out) {
      if (t < T_REST) {
        // arrive from the default fall onto the plank
        const yDef = -t * ctx.H;
        const k = ease.out(sstep(0.16, T_REST, t));
        out.set(lerp(0, X_APPLE, k), lerp(yDef, YS, k), 0);
        if (out.y < YS) out.y = YS;
        return 'arrive';
      }
      if (t < T_RELEASE) { out.set(X_APPLE, YS, 0); return 'rest'; }
      if (t < T_GROUND) { const k = tau(t); out.set(X_APPLE, YS - K * k * k, 0); return 'fall'; }
      const yG = GROUND + R_APPLE;
      if (t < T_ROLL) { out.set(X_APPLE, yG, 0); return 'ground'; }
      if (t < T_EDGE) { const k = ease.in(seg(t, T_ROLL, T_EDGE)); out.set(lerp(X_APPLE, SLAB_EDGE, k), yG, 0); return 'roll'; }
      p0.copy(aphGroup);
      if (t < T_CAPTURE) {
        // off the edge: a falling arc that meets the orbit at aphelion moving along it
        const k = seg(t, T_EDGE, T_CAPTURE);
        out.set(lerp(SLAB_EDGE, p0.x, ease.inOutSine(k)), lerp(yG, p0.y, k * k), 0);
        return 'drop';
      }
      if (t < T_ORBIT_END) { orbitPos(fallM(t), out); toGroup(out); return 'orbit'; }
      // leave from aphelion along the orbit's direction there, then fall to the next chapter
      const k = seg(t, T_ORBIT_END, 1);
      v0.copy(aphVel);
      p1.set(0, -ctx.H, 0);
      // cubic Hermite from aphelion (tangent v0) to the chapter's end (straight down)
      const h00 = 2 * k ** 3 - 3 * k ** 2 + 1, h10 = k ** 3 - 2 * k ** 2 + k, h01 = -2 * k ** 3 + 3 * k ** 2, h11 = k ** 3 - k ** 2;
      const L = 6;
      out.set(h00 * p0.x + h10 * v0.x * L + h01 * p1.x, h00 * p0.y + h10 * v0.y * L + h01 * p1.y + h11 * -L, 0);
      return 'leave';
    }

    // ── Try it ──
    // vis-viva: v² = GM (2/r − 1/a), so the speed against the slowest (at aphelion, r = a(1 + e)) is
    // √((2/r − 1/a) / (2/(a(1+e)) − 1/a)). With e = 0.6 that runs from 1× to 4× at perihelion.
    const V_APH = 2 / (A * (1 + ECC)) - 1 / A;
    const speedAtE = (E) => Math.sqrt(Math.max(0, (2 / (A * (1 - ECC * Math.cos(E))) - 1 / A) / V_APH));
    const eFromNu = (nu) => 2 * Math.atan(Math.sqrt((1 - ECC) / (1 + ECC)) * Math.tan(nu / 2));
    const nuFromE = (E) => 2 * Math.atan2(Math.sqrt(1 + ECC) * Math.sin(E / 2), Math.sqrt(1 - ECC) * Math.cos(E / 2));
    const deg = (nu) => { const d = Math.round((nu * 180) / Math.PI) % 360; return d < 0 ? d + 360 : d; };
    const mk = { E: Math.PI, on: 0, hover: false, until: 0, want: false };
    let curT = 0, isActive = false, now = 0, jumpUntil = 0; // the slider, used away from the orbit, brings the reader to it
    const towerOn = () => isActive && curT > 0.17 && curT < 0.5;
    const orbitOn = () => isActive && curT > 0.56 && curT < 0.9;
    const dropAgain = () => ctx.replay(T_REST, T_GROUND + 0.03);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3(), mp = new THREE.Vector3(), yAxis = new THREE.Vector3(0, 1, 0), tv = new THREE.Vector3();
    /** The pointer's nearest point on the ellipse (eccentric anomaly), or null when it is off the band. */
    const fromPointer = () => {
      if (!ctx.input.onPlane(plane, hit)) return null;
      orbit.worldToLocal(hit);
      const E = Math.atan2(hit.y / B, hit.x / A);
      return Math.hypot(hit.x - A * Math.cos(E), hit.y - B * Math.sin(E)) < BAND * 1.4 ? E : null;
    };
    const fmt = (E) => `${speedAtE(E).toFixed(1)}× its slowest`;
    let slider = null;
    const pinTo = (E, hold) => {
      mk.E = E; mk.until = now + hold;
      slider?.set(deg(nuFromE(E)));
      tSpeed.text(`speed here: ${fmt(E)}`);
    };
    ctx.input.target({ objects: [towerHit], enabled: towerOn, onTap: dropAgain });
    ctx.input.target({
      objects: [band], enabled: orbitOn, cursor: 'crosshair',
      onHover: (on) => { mk.hover = on; },
      onDown: () => { const E = fromPointer(); if (E !== null) { pinTo(E, 2.5); ctx.controls.used(); } },
      onDrag: () => { const E = fromPointer(); if (E !== null) pinTo(E, 2.5); },
    });
    const W_TOWER = [0.17, 0.5], W_ORBIT = [0.56, 0.9];
    ctx.controls.hint(mobile ? 'Tap the tower to drop them again' : 'Click the tower to drop them again', W_TOWER);
    ctx.controls.hint(mobile ? 'Tap the orbit to read the speed there' : 'Point at the orbit to read the speed there', W_ORBIT);
    ctx.controls.button('Drop again', dropAgain, { icon: '↻', replaces: 'replay', when: W_TOWER });
    slider = ctx.controls.slider({
      label: 'Point on orbit', min: 0, max: 360, step: 5, value: 180, when: W_ORBIT,
      format: (d) => `${d}° · ${speedAtE(eFromNu((d * Math.PI) / 180)).toFixed(1)}×`,
      onInput: (d) => { const E = eFromNu((d * Math.PI) / 180); mk.E = E; mk.until = now + 3; tSpeed.text(`speed here: ${fmt(E)}`); if (!orbitOn() && isActive && now > jumpUntil) { jumpUntil = now + 1.5; ctx.replay(0.76, 0.8, { duration: 0.5, jump: true }); } },
    });

    return {
      group,
      qa: {
        dropAgain,
        /** Group-local position of the ellipse point at true anomaly d° (0 = perihelion). */
        pointAt: (d) => { const E = eFromNu((d * Math.PI) / 180); mp.set(A * Math.cos(E), B * Math.sin(E), 0); toGroup(mp); return { x: mp.x, y: mp.y, z: mp.z }; },
        marker: () => ({ on: mk.on, visible: mark.visible, nu: deg(nuFromE(mk.E)), ratio: speedAtE(mk.E), tag: tSpeed.el.textContent }),
      },
      update(t, s, active, vis) {
        const time = s.time;
        curT = t; isActive = active; now = time;
        const ph = applePath(t, ap);
        const k = t >= T_RELEASE && t < T_GROUND ? tau(t) : t >= T_GROUND ? 4 : 0;

        // plank: drops away at release
        hinge.rotation.z = 1.25 * ease.in(seg(t, T_RELEASE - 0.004, T_RELEASE + 0.03));
        // ball: rests, falls with the apple, rests (bottoms level with the apple's)
        ball.position.set(X_BALL, YS + (R_BALL - R_APPLE) - K * k * k, 0);
        if (t >= T_GROUND) ball.position.y = GROUND + R_BALL;
        ball.visible = t < 0.55;

        // strobe: a frozen copy at each equal time step
        for (let n = 0; n <= 4; n++) {
          const on = t >= T_RELEASE ? sstep(n - 0.02, n + 0.2, k) * (1 - sstep(0.5, 0.56, t)) : 0;
          ghosts[n].userData.setOpacity(on * 0.42);
          ghosts[n].userData.u.uRipeness.value = s.apple.u.uRipeness;
          ballGhosts[n].visible = on > 0.02;
        }
        rulerMat.opacity = 0.6 * sstep(T_RELEASE, T_RELEASE + 0.02, t) * (1 - sstep(0.5, 0.56, t));
        const land = seg(t, T_GROUND, T_GROUND + 0.035);
        puffMat.opacity = t >= T_GROUND ? 0.6 * (1 - land) : 0;
        for (const pf of puffs) pf.scale.setScalar(1 + land * 3.2);

        // Kepler visuals
        const orbOn = sstep(0.5, 0.56, t) * (1 - sstep(0.88, 0.93, t)) * vis;
        // the square, tower and ball dissolve while the apple drops into the sky
        const sq0 = 1 - sstep(0.505, 0.545, t);
        for (const m of fadeMats) m.opacity = sq0;
        tower.visible = slab.visible = hinge.visible = sq0 > 0.01;
        ellMat.opacity = 0.45 * orbOn;
        ringMat.opacity = 0.35 * orbOn;
        sun.visible = sunHalo.visible = orbOn > 0.01;
        sun.scale.setScalar(0.6 + 0.4 * orbOn);
        sunHalo.scale.setScalar(1 + 0.08 * Math.sin(time * 2));
        const M = t < T_CAPTURE ? 0 : t < T_ORBIT_END ? fallM(t) : TAU * 2;
        wU.uM.value = M;
        wU.uFade.value = orbOn;
        wU.uA.value.copy(ctx.palette.accent);
        wU.uB.value.copy(ctx.palette.ink);
        let nb = 0;
        for (let i = 0; i < NB; i++) {
          if (M < beadM[i]) continue;
          orbitPos(beadM[i], op);
          m4.compose(op, q.identity(), sc.setScalar(orbOn));
          beads.setMatrixAt(nb++, m4);
        }
        beads.count = nb;
        beads.instanceMatrix.needsUpdate = true;
        // the sweeping radius (orbit-local)
        if (ph === 'orbit') {
          orbitPos(M, op);
          sweepPos[3] = op.x; sweepPos[4] = op.y; sweepPos[5] = 0;
          sweepGeo.attributes.position.needsUpdate = true;
          sweepMat.opacity = 0.7 * orbOn;
        } else sweepMat.opacity = 0;
        sweep.visible = sweepMat.opacity > 0.01;

        // the speed marker: follows the pointer on the band, or the slider for a few seconds
        if (active && mk.hover && ctx.input.state.type === 'mouse') { const E = fromPointer(); if (E !== null) pinTo(E, 0.6); }
        const sliding = slider?.input && document.activeElement === slider.input;
        const want = orbitOn() && (time < mk.until || sliding) ? 1 : 0;
        mk.on += (want - mk.on) * (1 - Math.exp(-s.dt * 10));
        if (mk.on < 0.005 && !want) mk.on = 0;
        mark.visible = mk.on > 0.01;
        if (mark.visible) {
          const E = mk.E, sp = speedAtE(E);
          mark.position.set(A * Math.cos(E), B * Math.sin(E), 0.02);
          tv.set(-A * Math.sin(E), B * Math.cos(E), 0).normalize(); // dE > 0 runs counter-clockwise, as the apple does
          markArrow.quaternion.setFromUnitVectors(yAxis, tv);
          const len = 0.22 + 0.32 * sp;
          markShaft.scale.y = len; markHead.position.y = len;
          markMat.opacity = mk.on * orbOn;
          markMat.color.copy(ctx.palette.accent);
        }

        if (!active) { tags.hideAll(); return; }

        // ── the apple ──
        const a = s.apple;
        a.pos.copy(ap); a.pos.y += oy;
        if (ph === 'rest' || ph === 'arrive') a.tumbleAmt = 1 - sstep(0.18, T_REST, t) * 0.9;
        else if (ph === 'fall') { a.tumbleAmt = 0.1; a.stretchAxis.set(0, 1, 0); a.stretch = 1 + 0.06 * (k / 4); }
        else if (ph === 'ground' || ph === 'roll') {
          a.tumbleAmt = 0.1;
          if (ph === 'roll') a.quat.setFromAxisAngle(zAxis, -(ap.x - X_APPLE) / 0.55);
        } else if (ph === 'orbit') {
          a.tumbleAmt = 0.35;
        }
        const sq = win(t, T_GROUND - 0.002, T_GROUND, T_GROUND + 0.003, T_GROUND + 0.016) * 0.2;
        if (sq > 0) { a.squash = 1 - sq; a.stretchAxis.set(0, 1, 0); }
        // strobe flash, a white blink at each step
        const fl = t >= T_RELEASE && t < T_GROUND + 0.01 ? Math.max(0, 1 - Math.abs(k - Math.round(k)) * 9) : 0;
        s.fx.flash = Math.max(s.fx.flash, fl * 0.16);
        // the Sun blooms
        s.fx.bloom = lerp(0.55, 0.95, orbOn);

        // ── camera: balcony → whole tower → the orbit → follow ──
        camFollow(s, ctx);
        const wIn = sstep(0.17, 0.25, t);
        const away = sstep(0.9, 0.99, t);
        tA.set(0.35, YS - 0.15 + oy, 0); oA.set(0.5, 0.45, 6.2).multiplyScalar(S);
        tB.set(mobile ? 0.85 : 1.3, (PLANK_Y + GROUND) / 2 + (mobile ? -0.4 : 0.7) + oy, 0); oB.set(0, 0.6, mobile ? 30 : 19.5);
        tC.copy(orbit.position); tC.y += oy; if (!mobile) tC.x -= 0.2;
        oC.set(0, mobile ? 1.0 : 1.4, mobile ? 18 : 10.5);
        const uB = sstep(T_RELEASE - 0.005, T_RELEASE + 0.05, t);
        const uC = t < T_EDGE ? 0 : t < T_CAPTURE ? clamp((GROUND + R_APPLE - ap.y) / (GROUND + R_APPLE - aphGroup.y)) : 1;
        tgt.copy(tA).lerp(tB, uB).lerp(tC, ease.inOutSine(uC));
        off.copy(oA).lerp(oB, uB).lerp(oC, ease.inOutSine(uC));
        camFrame(s, tgt, off, wIn * (1 - away));

        // ── HUD ──
        const g = win(t, 0.23, 0.26, 0.31, 0.34);
        bp.copy(ball.position); bp.y += oy + 0.85; bp.x += 0.35; tBall.show(bp, g);
        for (let n = 0; n < 4; n++) {
          const y0 = PLANK_Y - K * n * n, y1 = PLANK_Y - K * (n + 1) * (n + 1);
          const on = sstep(n + 0.9, n + 1.1, k) * (1 - sstep(0.47, 0.52, t));
          tNums[n].show(wp.set(RULER_X, (y0 + y1) / 2 + oy, 0), on, -26, 0);
        }
        tRatio.show(wp.set(mobile ? 0.85 : RULER_X + 1.3, PLANK_Y + (mobile ? 1.6 : 0.75) + oy, 0), win(t, 0.36, 0.4, 0.47, 0.51));
        tSame.show(wp.set((X_APPLE + X_BALL) / 2, GROUND - 0.55 + oy, 0), win(t, T_GROUND + 0.005, T_GROUND + 0.02, 0.46, 0.49));
        orbitPos(Math.PI, op); toWorld(op); tSlow.show(op, win(t, 0.555, 0.57, 0.62, 0.65), mobile ? 112 : 0, mobile ? 0 : -44);
        orbitPos(TAU, op); toWorld(op); tFast.show(op, win(t, 0.69, 0.7, 0.74, 0.77), 0, 44);
        WEDGES.forEach(([m0, m1], i) => {
          // label each wedge at its centroid-ish point, once it is fully swept
          orbitPos((m0 + m1) / 2, op); op.x = lerp(C, op.x, 0.62); op.y *= 0.62; toWorld(op);
          tAreas[i].show(op, sstep(m1, m1 + 0.08, M) * (1 - sstep(0.9, 0.95, t)));
        });
        if (mobile) { op.set(C, 0, 0); toWorld(op); } else { orbitPos(Math.PI * 1.5, op); toWorld(op); }
        tEqual.show(op, win(t, 0.75, 0.78, 0.88, 0.92), 0, mobile ? 46 : 56);
        wp.set(C, 0, 0); toWorld(wp); tSun.show(wp, win(t, 0.56, 0.6, 0.66, 0.7), 0, 40);
        if (mark.visible) {
          // above the bead; pulled in from the right edge so it clears the chapter rail
          wp.copy(mark.position); toWorld(wp); ctx.project(wp, scr);
          tSpeed.show(wp, mk.on * orbOn, scr.x > window.innerWidth - 300 ? -120 : 0, -34);
        } else tSpeed.hide();

        for (const c of tickCues) c(t);
        thudCue(t); whooshCue(t); chimeCue(t);
      },
      dispose() {
        tags.dispose();
        for (const d of disposables) d.dispose?.();
        cols.dispose(); beads.dispose();
      },
    };
  },
};
