// Chapter 1, Ancient foundations. Signature moment: Eureka.
// The apple drops into a marble basin, plunges, bobs and floats about three quarters under.
// The water it pushes aside spills down a spout into a jar: the spilled water weighs what the apple weighs.
// Then it drifts over the far rim, lands on the long arm of a lever and lifts a boulder four times its weight.
// Try it: click the bath to drop the apple in again; drag the fulcrum to change the ratio of the arms
// (N = d₁/d₂ from 1 to 9, the beam's length fixed), and the stone it can lift is N times its weight.
import { seg, sstep, ease, clamp, lerp, rng, win, TAU } from '../../core/util.js';
import { camFrame, camFollow, createTags, cue, ring } from '../common.js';

// Layout (group-local, y down the chapter). The apple's profile is about 0.585 wide and 0.41 tall.
const RIM = -11.9;            // top of the basin rim
const W0 = RIM - 0.17;        // water before the apple
const W1 = RIM - 0.035;       // water brimming (spills from here on)
const R_IN = 1.34;            // water radius
const FLOAT = 0.15;           // apple centre sits this far under the line, about 75% submerged
const T_IMPACT = 0.2;
const T_LIP = 0.5, T_DROP = 0.55, T_LAND = 0.64, T_ROLL = 0.86, T_OFF = 0.91;
const PIV = { x: 0.35, y: -24 }; // lever pivot (at the default 4 : 1)
const D1 = 2.8, D2 = 0.7;        // lever arms: 4 to 1 by default
const BEAM = D1 + D2;            // d₁ + d₂ stays fixed when the fulcrum moves
const MID = PIV.x + (D1 - D2) / 2; // the plank's centre, fixed in the world
const PX_MIN = MID - BEAM / 2 * 0.8, PX_MAX = MID; // fulcrum travel: N = 9 … 1
const TH0 = 0.6, TH1 = -0.15;    // lever angle: long arm up, then down on its stop
const STONE_H = 0.4;             // the short arm rests this far below the pivot
const SPOUT = { x: 0.8, z: 0.6 }; // spout faces front-right; the apple leaves over the back-right rim

const WATER_VERT = /* glsl */ `
uniform float uImp, uTime, uBob; uniform vec2 uApple;
varying vec3 vW; varying float vR;
float h(vec2 p){
  float r = length(p);
  float w = 0.004 * sin(p.x * 6.0 + uTime * 1.3) * sin(p.y * 5.0 - uTime);
  if (uImp > 0.0) {
    float front = 0.55 + uImp * 1.5;
    w += 0.07 * exp(-uImp * 1.1) * sin(16.0 * (r - front)) * exp(-9.0 * (r - front) * (r - front));
    float back = 0.55 + uImp * 0.8;
    w += 0.04 * exp(-uImp * 1.4) * sin(22.0 * (r - back)) * exp(-16.0 * (r - back) * (r - back));
  }
  float ra = length(p - uApple);
  w += uBob * 0.025 * sin(20.0 * ra - uTime * 6.0) * exp(-ra * 1.8) * smoothstep(0.5, 0.62, ra);
  return w * smoothstep(${R_IN.toFixed(2)}, ${(R_IN - 0.12).toFixed(2)}, r);
}
void main(){
  vec3 p = position;
  p.y += h(p.xz);
  vR = length(p.xz);
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const WATER_FRAG = /* glsl */ `
uniform vec3 uDeep, uSky; uniform float uFade;
varying vec3 vW; varying float vR;
void main(){
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)) + vec3(0.0, 1e-7, 0.0));
  if (n.y < 0.0) n = -n;
  vec3 v = normalize(cameraPosition - vW);
  float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 L = normalize(vec3(3.0, 4.0, 5.0));
  float spec = pow(max(dot(reflect(-L, n), v), 0.0), 90.0);
  float caustic = 0.5 + 0.5 * sin(vW.x * 9.0 + vW.z * 7.0) * sin(vW.z * 8.0 - vW.x * 5.0);
  vec3 col = mix(uDeep, uSky, 0.08 + 0.5 * fr) + caustic * 0.035;
  float edge = smoothstep(${R_IN.toFixed(2)}, ${(R_IN - 0.06).toFixed(2)}, vR);
  gl_FragColor = vec4(col + spec * 1.6, (0.66 + 0.3 * fr) * uFade * edge);
}`;

export default {
  create(ctx) {
    const { THREE, apple, mobile } = ctx;
    const group = new THREE.Group();
    const rand = rng(11);
    const disposables = [];
    const own = (x) => (disposables.push(x), x);
    const S = ctx.camDist / 5; // camera framing scale (mobile sits further back)

    // ── Materials ────────────────────────────────────────────────────────────
    const marble = own(new THREE.MeshPhysicalMaterial({ color: '#E4DBCB', roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.3 }));
    const stoneMat = own(new THREE.MeshStandardMaterial({ color: '#A89C88', roughness: 0.95, flatShading: true }));
    const boulderMat = own(new THREE.MeshStandardMaterial({ color: '#7D7262', roughness: 0.9, flatShading: true }));
    const wood = own(new THREE.MeshStandardMaterial({ color: '#8A5A34', roughness: 0.75 }));
    const glass = own(new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1 }));
    const waterSolid = own(new THREE.MeshStandardMaterial({ color: '#5FA7B5', roughness: 0.15, transparent: true, opacity: 0.75 }));
    const drops = own(new THREE.MeshStandardMaterial({ color: '#BFE3EA', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 }));

    // ── Basin on a pedestal ─────────────────────────────────────────────────
    const prof = [[0, -1.15], [1.1, -1.15], [1.42, -0.75], [1.56, -0.15], [1.6, 0.0], [1.52, 0.035], [1.38, 0.01], [1.34, -0.1], [1.27, -0.7], [1.0, -1.0], [0.01, -1.02]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const basin = new THREE.Mesh(own(new THREE.LatheGeometry(prof, 72)), marble);
    basin.position.y = RIM;
    const pedestal = new THREE.Mesh(own(new THREE.CylinderGeometry(0.5, 0.72, 1.7, 40)), marble);
    pedestal.position.y = RIM - 1.15 - 0.85;
    const foot = new THREE.Mesh(own(new THREE.CylinderGeometry(0.95, 1.0, 0.18, 40)), marble);
    foot.position.y = RIM - 1.15 - 1.7 - 0.09;
    group.add(basin, pedestal, foot);

    // Spout and jar (back-right), the jar on a small ledge bracketed to the pedestal.
    const spout = new THREE.Mesh(own(new THREE.BoxGeometry(0.42, 0.05, 0.2)), marble);
    spout.position.set(SPOUT.x * 1.62, RIM - 0.07, SPOUT.z * 1.62);
    spout.rotation.set(0, Math.atan2(-SPOUT.z, SPOUT.x), -0.28);
    const JAR = { x: SPOUT.x * 2.02, z: SPOUT.z * 2.02, base: RIM - 1.45, h: 0.62, r: 0.27 };
    const jar = new THREE.Mesh(own(new THREE.CylinderGeometry(JAR.r, JAR.r * 0.92, JAR.h, 32, 1, true)), glass);
    jar.position.set(JAR.x, JAR.base + JAR.h / 2, JAR.z);
    const jarFill = new THREE.Mesh(own(new THREE.CylinderGeometry(JAR.r * 0.94, JAR.r * 0.88, 1, 32)), waterSolid);
    jarFill.position.set(JAR.x, JAR.base, JAR.z);
    const ledge = new THREE.Mesh(own(new THREE.BoxGeometry(0.75, 0.08, 0.75)), marble);
    ledge.position.set(JAR.x, JAR.base - 0.04, JAR.z);
    ledge.rotation.y = -Math.atan2(SPOUT.z, SPOUT.x);
    const arm = new THREE.Mesh(own(new THREE.BoxGeometry(1.5, 0.06, 0.14)), marble);
    arm.position.set(SPOUT.x * 1.25, JAR.base - 0.11, SPOUT.z * 1.25);
    arm.rotation.y = -Math.atan2(SPOUT.z, SPOUT.x);
    group.add(spout, jar, jarFill, ledge, arm);

    // Water surface: a ring mesh so the shader has radial resolution for ripples.
    const wGeo = own(new THREE.RingGeometry(0.001, R_IN, 96, mobile ? 20 : 32));
    wGeo.rotateX(-Math.PI / 2);
    const wU = {
      uImp: { value: -1 }, uTime: { value: 0 }, uBob: { value: 0 }, uApple: { value: new THREE.Vector2() },
      uDeep: { value: new THREE.Color('#2A93A3') }, uSky: { value: new THREE.Color() }, uFade: { value: 1 },
    };
    const water = new THREE.Mesh(wGeo, own(new THREE.ShaderMaterial({
      vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, uniforms: wU, transparent: true, depthWrite: false,
    })));
    water.renderOrder = 2;
    group.add(water);

    // Droplets: splash crown + overflow stream, one instanced mesh.
    const NS = mobile ? 26 : 46, NO = mobile ? 14 : 24, ND = NS + NO;
    const dropMesh = new THREE.InstancedMesh(own(new THREE.SphereGeometry(1, 8, 6)), drops, ND);
    dropMesh.frustumCulled = false;
    group.add(dropMesh);
    const splash = [];
    for (let i = 0; i < NS; i++) {
      const a = (i / NS) * TAU + rand() * 0.3, sp = 0.9 + rand() * 1.6;
      splash.push({ x: Math.cos(a) * 0.45, z: Math.sin(a) * 0.45, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 2.0 + rand() * 2.4, s: 0.012 + rand() * 0.018 });
    }
    const stream = [];
    for (let i = 0; i < NO; i++) stream.push({ ph: i / NO, j: (rand() - 0.5) * 0.04, s: 0.022 + rand() * 0.02 });

    // Force arrows on the floating apple: buoyancy up (accent), weight down (ink).
    const shaft = own(new THREE.CylinderGeometry(0.022, 0.022, 1, 10)); shaft.translate(0, 0.5, 0);
    const head = own(new THREE.ConeGeometry(0.075, 0.18, 14)); head.translate(0, 0.09, 0);
    const mkArrow = (mat) => {
      const g = new THREE.Group();
      const s = new THREE.Mesh(shaft, mat), c = new THREE.Mesh(head, mat);
      g.add(s, c); g.userData = { s, c };
      return g;
    };
    const upMat = own(new THREE.MeshBasicMaterial({ color: ctx.palette.accent.clone(), transparent: true, depthTest: false }));
    const dnMat = own(new THREE.MeshBasicMaterial({ color: '#26221E', transparent: true, depthTest: false }));
    const arrUp = mkArrow(upMat), arrDn = mkArrow(dnMat);
    arrUp.renderOrder = arrDn.renderOrder = 5;
    arrDn.rotation.z = Math.PI;
    group.add(arrUp, arrDn);
    const setArrow = (g, len, op) => {
      g.visible = op > 0.01 && len > 0.02;
      g.userData.s.scale.y = len; g.userData.c.position.y = len;
      g.userData.s.material.opacity = op;
    };

    // ── Lever on a stone plinth ─────────────────────────────────────────────
    const plinth = new THREE.Mesh(own(new THREE.BoxGeometry(3.2, 0.34, 1.3)), stoneMat);
    plinth.position.set(PIV.x - 0.1, PIV.y - 0.45 - 0.17, 0);
    const tri = new THREE.Shape([new THREE.Vector2(-0.3, -0.45), new THREE.Vector2(0.3, -0.45), new THREE.Vector2(0, 0)]);
    const fulGeo = own(new THREE.ExtrudeGeometry(tri, { depth: 0.5, bevelEnabled: false }));
    fulGeo.translate(0, 0, -0.25);
    const fulcrum = new THREE.Mesh(fulGeo, marble);
    fulcrum.position.set(PIV.x, PIV.y, 0);
    const pivot = new THREE.Group();
    pivot.position.set(PIV.x, PIV.y, 0);
    const plank = new THREE.Mesh(own(new THREE.BoxGeometry(D1 + D2 + 0.2, 0.09, 0.42)), wood);
    plank.position.set((D1 - D2) / 2, 0.045, 0);
    // a rough boulder: a noisy icosahedron
    const bGeo = own(new THREE.IcosahedronGeometry(0.5, 1));
    { const p = bGeo.attributes.position, v = new THREE.Vector3(); const r2 = rng(5);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(0.86 + r2() * 0.22); v.y *= 0.78; p.setXYZ(i, v.x, v.y, v.z); }
      bGeo.computeVertexNormals(); }
    const boulder = new THREE.Mesh(bGeo, boulderMat);
    boulder.position.set(-D2 + 0.14, 0.09 + 0.37, 0);
    pivot.add(plank, boulder);
    group.add(plinth, fulcrum, pivot);
    // an invisible, larger grab box around the fulcrum (the wedge itself is small on a phone)
    const grab = new THREE.Mesh(own(new THREE.BoxGeometry(mobile ? 1.3 : 0.95, 0.95, 0.9)), own(new THREE.MeshBasicMaterial({ visible: false })));
    grab.position.y = -0.2;
    fulcrum.add(grab);

    // Dimension lines for d₁ and d₂, drawn under the plank in the pivot's frame.
    const dimMat = own(new THREE.LineDashedMaterial({ color: ctx.palette.ink.clone(), dashSize: 0.06, gapSize: 0.045, transparent: true }));
    const dimGeo = own(new THREE.BufferGeometry());
    dimGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24), 3));
    dimGeo.setAttribute('lineDistance', new THREE.Float32BufferAttribute(new Float32Array(8), 1));
    const dims = new THREE.LineSegments(dimGeo, dimMat);
    const setDims = (d1, d2) => {
      const a = dimGeo.attributes.position;
      a.setXYZ(0, 0, -0.12, 0.3); a.setXYZ(1, d1, -0.12, 0.3);
      a.setXYZ(2, 0, -0.12, 0.3); a.setXYZ(3, -d2, -0.12, 0.3);
      a.setXYZ(4, d1, -0.04, 0.3); a.setXYZ(5, d1, -0.2, 0.3);
      a.setXYZ(6, -d2, -0.04, 0.3); a.setXYZ(7, -d2, -0.2, 0.3);
      a.needsUpdate = true;
      // dash distances along each segment, written in place (no new arrays while the fulcrum slides)
      const L = dimGeo.attributes.lineDistance;
      L.setX(1, d1); L.setX(3, d2); L.setX(5, 0.16); L.setX(7, 0.16);
      L.needsUpdate = true;
      dimGeo.computeBoundingSphere();
    };
    pivot.add(dims);

    // ── Background: compass constructions, as in a geometer's notebook ──────
    const conPts = [];
    const circle = (cx, cy, r, from = 0, to = TAU) => {
      const n = 96;
      for (let i = 0; i < n; i++) {
        const a0 = from + (to - from) * (i / n), a1 = from + (to - from) * ((i + 1) / n);
        conPts.push(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, 0, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, 0);
      }
    };
    const line = (x0, y0, x1, y1) => conPts.push(x0, y0, 0, x1, y1, 0);
    // vesica piscis over the basin, a tangent construction over the lever
    circle(-1.2, -11.2, 3.4); circle(2.2, -11.2, 3.4); line(-4.6, -11.2, 5.6, -11.2); line(0.5, -14.2, 0.5, -8.2);
    circle(1.5, -22.4, 4.6, 0.2, 2.9); circle(0.35, -24, 2.8); line(-5, -24, 7.5, -24); line(0.35, -27, 0.35, -19.5);
    circle(4.8, -17, 1.6); line(3.2, -17, 6.4, -17);
    const conGeo = own(new THREE.BufferGeometry());
    conGeo.setAttribute('position', new THREE.Float32BufferAttribute(conPts, 3));
    const conMat = own(new THREE.LineBasicMaterial({ color: ctx.palette.accent.clone(), transparent: true, opacity: 0.22, depthWrite: false }));
    const constr = new THREE.LineSegments(conGeo, conMat);
    constr.position.z = -3.5;
    group.add(constr);

    // ── HUD ─────────────────────────────────────────────────────────────────
    const tags = createTags(ctx);
    const tEureka = tags.add('εὕρηκα', 'tag tag--word');
    const tFb = tags.add('F<sub>b</sub> buoyancy');
    const tMg = tags.add('mg weight');
    const tJar = tags.add('spilled water = the apple’s weight');
    const tD1 = tags.add('d<sub>1</sub> = 4 × d<sub>2</sub>');
    const tD2 = tags.add('d<sub>2</sub>');
    const tStone = tags.add('stone: 4 × the apple’s weight');
    // the lever's state: N = d₁/d₂ eases toward the chosen whole number nt
    const lv = { n: 4, nt: 4, d1: D1, d2: D2, px: PIV.x, th0: TH0 };

    // ── Scratch objects, allocated once ────────────────────────────────────
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p3 = new THREE.Vector3();
    const v = new THREE.Vector3(), tgt = new THREE.Vector3(), off = new THREE.Vector3(), wp = new THREE.Vector3();
    const zAxis = new THREE.Vector3(0, 0, 1), xAxis = new THREE.Vector3(1, 0, 0), yAxis = new THREE.Vector3(0, 1, 0);
    const landLocal = new THREE.Vector3(D1 - 0.3, 0.09 + 0.41, 0); // apple centre on the long arm, pivot frame

    // lever angle: slams down on its stop, bounces twice, settles
    const leverAngle = (t) => {
      const p = seg(t, T_LAND, T_LAND + 0.11);
      if (p <= 0) return lv.th0;
      return TH1 + (lv.th0 - TH1) * Math.exp(-3.2 * p) * Math.abs(Math.cos(Math.PI * 2.5 * p)) * (1 - p * p * p);
    };
    const onLever = (theta, x, out) => out.set(x, landLocal.y, 0).applyAxisAngle(zAxis, theta).add(p3.set(lv.px, PIV.y, 0));
    const lipPos = new THREE.Vector3(2.05, RIM + 0.5, -0.75);
    const landPos = new THREE.Vector3();

    // Move the fulcrum: d₁ + d₂ stays fixed and so does the plank in the world; the wedge slides under it.
    // At rest the short arm sits on the plinth, so a long short arm starts flatter.
    const setLever = (n) => {
      lv.n = n;
      lv.d2 = BEAM / (n + 1); lv.d1 = BEAM - lv.d2;
      lv.px = MID - (lv.d1 - lv.d2) / 2;
      lv.th0 = Math.min(TH0, Math.asin(Math.min(1, STONE_H / lv.d2)));
      fulcrum.position.x = pivot.position.x = lv.px;
      plank.position.x = (lv.d1 - lv.d2) / 2;
      const sb = Math.cbrt(n / 4); // the stone weighs N × the apple, so its size goes as ∛N
      boulder.scale.setScalar(sb);
      boulder.position.set(-lv.d2 + 0.1, 0.09 + 0.37 * sb, 0);
      landLocal.x = lv.d1 - 0.3;
      setDims(lv.d1, lv.d2);
      onLever(lv.th0, landLocal.x, landPos);
    };
    setLever(4);
    const nFromPx = (px) => { const h = MID - px; return (BEAM / 2 + h) / (BEAM / 2 - h); };
    const label = (n) => {
      tD1.text(`d<sub>1</sub> = ${n} × d<sub>2</sub>`);
      tStone.text(`stone: ${n} × the apple’s weight`);
    };

    const splashCue = cue(T_IMPACT, () => ctx.sound.play('splash'));
    const thudCue = cue(T_LAND, () => ctx.sound.play('thud'));
    const chimeCue = cue(0.3, () => ctx.sound.play('chime'));

    // Where the apple is, for any t. Writes into out (group-local) and returns the bob energy.
    const applePath = (t, time, out) => {
      if (t < T_IMPACT) { out.set(0, lerp(0, W0 + 0.4, t / T_IMPACT), 0); return 0; }
      const level = lerp(W0, W1, sstep(T_IMPACT, 0.3, t));
      if (t < T_LIP) {
        const tau = (t - T_IMPACT) * 26;
        const bob = ring(tau, 0.4 + FLOAT, 1.0, TAU / 1.25);
        const drift = sstep(0.42, T_LIP, t);
        out.set(0.06 * Math.sin(time * 0.7) + drift * 0.62, level - FLOAT + bob + 0.015 * Math.sin(time * 1.6), 0.04 * Math.cos(time * 0.5) - drift * 0.4);
        return Math.min(1, Math.abs(bob) * 3) + 0.25;
      }
      if (t < T_DROP) { // nudged over the lip by the overflow
        const p = ease.inOut(seg(t, T_LIP, T_DROP));
        out.set(lerp(0.62, lipPos.x, p), lerp(W1 - FLOAT, lipPos.y, Math.sin(p * Math.PI * 0.5)), lerp(-0.4, lipPos.z, p));
        return 0.3;
      }
      if (t < T_LAND) { // ballistic fall to the lever's raised arm
        const p = seg(t, T_DROP, T_LAND);
        out.set(lerp(lipPos.x, landPos.x, p), lerp(lipPos.y, landPos.y, p * p), lerp(lipPos.z, 0, p));
        return 0;
      }
      const theta = leverAngle(t);
      if (t < T_ROLL) return (onLever(theta, landLocal.x, out), 0);
      if (t < T_OFF) { // rolls to the end and off
        const p = ease.in(seg(t, T_ROLL, T_OFF));
        onLever(theta, lerp(landLocal.x, lv.d1 + 0.55, p), out);
        out.y -= p * p * 0.25;
        return 0;
      }
      const p = seg(t, T_OFF, 1);
      onLever(theta, lv.d1 + 0.55, v);
      v.y -= 0.25;
      out.set(lerp(v.x, 0, ease.inOut(p)), lerp(v.y, -ctx.H, p * p), 0);
      return 0;
    };
    const ap = new THREE.Vector3();

    // ── Try it ──────────────────────────────────────────────────────────────
    let curT = 0, isActive = false;
    const bathOn = () => isActive && curT > 0.1 && curT < 0.56;
    const leverOn = () => isActive && curT > T_DROP && curT < 0.97;
    const dropAgain = () => {
      // from the plunge to where the reader is (at least to the "εὕρηκα"), then back to the scroll
      if (bathOn()) ctx.replay(0.12, clamp(curT, 0.3, 0.5), { inPlace: true });
      else ctx.replay(0.12, 0.5);
    };
    let slider = null;
    const pick = (n) => {
      n = Math.round(clamp(n, 1, 9));
      if (n === lv.nt) return;
      lv.nt = n; label(n); slider?.set(n);
      ctx.controls.used();
    };
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
    let grabDx = 0;
    ctx.input.target({ objects: [basin, water], enabled: bathOn, onTap: dropAgain });
    ctx.input.target({
      objects: [fulcrum, grab], enabled: leverOn, cursor: 'ew-resize', dragCursor: 'grabbing', drag: true,
      onDown: (e) => { grabDx = e.point.x - lv.px; },
      onDrag: () => { if (ctx.input.onPlane(plane, hit)) pick(nFromPx(clamp(hit.x - grabDx, PX_MIN, PX_MAX))); },
    });
    const W_BATH = [0.1, 0.56], W_LEVER = [T_DROP, 0.97];
    ctx.controls.hint(mobile ? 'Tap the bath to drop it again' : 'Click the bath to drop it again', W_BATH);
    ctx.controls.hint('Drag the fulcrum along the lever', W_LEVER);
    ctx.controls.button('Drop again', dropAgain, { icon: '↻', replaces: 'replay', when: W_BATH });
    slider = ctx.controls.slider({
      label: 'Fulcrum', min: 1, max: 9, step: 1, value: 4, when: W_LEVER,
      format: (n) => `d₁ = ${n} × d₂`, onInput: (n) => pick(n),
    });

    return {
      group,
      qa: {
        setN: (n) => pick(n),
        state: () => ({ n: lv.n, nt: lv.nt, d1: lv.d1, d2: lv.d2, px: lv.px, ratio: lv.d1 / lv.d2, stone: boulder.scale.x, th0: lv.th0, tag: tD1.el.textContent }),
        dropAgain,
      },
      update(t, s, active, vis) {
        const time = s.time;
        curT = t; isActive = active;
        if (lv.n !== lv.nt) setLever(Math.abs(lv.nt - lv.n) < 0.01 ? lv.nt : lerp(lv.n, lv.nt, 1 - Math.exp(-s.dt * 12)));
        const oy = ctx.oy;
        const level = lerp(W0, W1, sstep(T_IMPACT, 0.3, t));
        const bobE = applePath(t, time, ap);

        // water
        water.position.y = level;
        wU.uTime.value = time;
        wU.uImp.value = t > T_IMPACT ? (t - T_IMPACT) * 22 : -1;
        wU.uBob.value = t > T_IMPACT && t < T_DROP ? bobE : 0;
        wU.uApple.value.set(ap.x, ap.z);
        wU.uSky.value.copy(ctx.palette.bg);
        wU.uFade.value = clamp(vis * 1.5);

        // droplets
        const spill = sstep(0.27, 0.31, t) * (1 - sstep(0.47, 0.53, t));
        const tauS = (t - T_IMPACT) * 7;
        for (let i = 0; i < NS; i++) {
          const d = splash[i];
          const y = level + d.vy * tauS - 4.9 * tauS * tauS;
          const x = d.x + d.vx * tauS, z = d.z + d.vz * tauS;
          const inBasin = x * x + z * z < R_IN * R_IN;
          const alive = tauS > 0 && !(inBasin && y < level - 0.02 && tauS > 0.1) && y > RIM - 3;
          const vy = d.vy - 9.8 * tauS, sp = Math.hypot(d.vx, vy, d.vz);
          sc.set(d.s, d.s * (1 + sp * 0.9), d.s).multiplyScalar(alive ? 1 : 0);
          q.setFromUnitVectors(yAxis, v.set(d.vx / sp, vy / sp, d.vz / sp));
          m4.compose(p3.set(x, y, z), q, sc);
          dropMesh.setMatrixAt(i, m4);
        }
        // overflow stream from the spout lip into the jar
        const sx = SPOUT.x * 1.86, sz = SPOUT.z * 1.86, sy = RIM - 0.13;
        const jarTop = JAR.base + 0.05 + 0.42 * sstep(0.28, 0.48, t);
        for (let i = 0; i < NO; i++) {
          const d = stream[i];
          const ph = (time * 1.4 + d.ph) % 1;
          const k = ph;
          const x = lerp(sx, JAR.x, Math.min(1, k * 1.6)) + d.j, z = lerp(sz, JAR.z, Math.min(1, k * 1.6)) + d.j;
          const y = sy - k * k * (sy - jarTop);
          sc.set(d.s, d.s * (1 + k * 2.2), d.s).multiplyScalar(spill);
          m4.compose(p3.set(x, y, z), q.identity(), sc);
          dropMesh.setMatrixAt(NS + i, m4);
        }
        dropMesh.instanceMatrix.needsUpdate = true;
        const fill = 0.05 + 0.42 * sstep(0.28, 0.48, t);
        jarFill.scale.y = fill;
        jarFill.position.y = JAR.base + fill / 2;

        // lever
        const theta = leverAngle(t);
        pivot.rotation.z = theta;
        dimMat.opacity = win(t, 0.66, 0.72, 0.9, 0.96) * 0.75;
        dims.visible = dimMat.opacity > 0.01;

        // force arrows: buoyancy follows the submerged depth, weight stays put
        const arrowsOn = win(t, 0.34, 0.38, 0.47, 0.5);
        const depth = clamp((level - (ap.y - 0.44)) / 0.85);
        const fb = clamp(depth / ((FLOAT + 0.44) / 0.85), 0, 1.6);
        arrUp.position.set(ap.x, ap.y + 0.42, ap.z);
        arrDn.position.set(ap.x, ap.y - 0.44, ap.z);
        setArrow(arrUp, 0.75 * fb, arrowsOn);
        setArrow(arrDn, 0.75, arrowsOn);
        upMat.color.copy(ctx.palette.accent);

        constr.material.opacity = 0.22 * vis;

        if (!active) { tags.hideAll(); return; }

        // ── the apple ──
        const a = s.apple;
        a.pos.copy(ap); a.pos.y += oy;
        s.fx.bloom = 0.4;
        if (t >= T_IMPACT && t < T_DROP) {
          // floating: calm, rocking with the bob instead of tumbling
          a.tumbleAmt = 1 - sstep(T_IMPACT, T_IMPACT + 0.04, t) * 0.85;
          a.quat.setFromAxisAngle(xAxis, 0.12 * Math.sin(time * 1.1) * bobE).multiply(q.setFromAxisAngle(zAxis, 0.1 * Math.sin(time * 0.8 + 1)));
          a.leafFlutter = -0.3 * win(t, T_IMPACT, 0.22, 0.26, 0.3);
        } else if (t >= T_LAND && t < T_OFF) {
          a.tumbleAmt = 0.15;
          const rollDist = (lv.d1 + 0.55 - landLocal.x) * ease.in(seg(t, T_ROLL, T_OFF));
          a.quat.setFromAxisAngle(zAxis, theta * 0.5 - rollDist / 0.5);
        } else if (t >= T_DROP && t < T_LAND) {
          a.tumbleAmt = 0.15 + 0.6 * bumpy(seg(t, T_DROP, T_LAND));
        }
        // impact squash on landing and on the plunge
        const sq = Math.max(win(t, T_IMPACT - 0.004, T_IMPACT, T_IMPACT + 0.004, T_IMPACT + 0.018) * 0.16, win(t, T_LAND - 0.003, T_LAND, T_LAND + 0.004, T_LAND + 0.02) * 0.2);
        if (sq > 0) { a.squash = 1 - sq; a.stretchAxis.set(0, 1, 0); }

        // ── camera: follow → basin → (track the fall) → lever → follow ──
        camFollow(s, ctx);
        const toBasin = sstep(0.12, 0.21, t);
        const away = sstep(T_ROLL + 0.03, 0.98, t);
        // during the drop the shot travels with the apple, so it never leaves the frame
        const fl = t < T_DROP ? 0 : t < T_LAND ? clamp((lipPos.y - ap.y) / (lipPos.y - landPos.y)) : 1;
        tgt.set(lerp(0.3, PIV.x + (mobile ? 1.2 : 0.9), fl), lerp(W1 - 0.1, PIV.y + 0.45, fl) + oy, 0);
        off.set(lerp(0.0, -0.2, fl), lerp(2.3, 1.1, fl), lerp(6.4, 7.4, fl)).multiplyScalar(S);
        if (mobile) { off.y += 0.6; off.z *= lerp(1, 1.58, fl); off.y += 0.8 * fl; } // portrait: the whole lever must fit across
        camFrame(s, tgt, off, toBasin * (1 - away));

        // ── HUD ──
        const eu = win(t, 0.25, 0.28, 0.33, 0.36);
        tEureka.show(wp.set(ap.x - 0.1, level + 1.0 + eu * 0.2 + oy, ap.z), eu);
        tFb.show(wp.set(ap.x, ap.y + 0.42 + 0.75 * fb + 0.22 + oy, ap.z), arrowsOn, 0, 0);
        tMg.show(wp.set(ap.x, ap.y - 0.44 - 0.75 - 0.15 + oy, ap.z), arrowsOn);
        const jarOn = win(t, 0.36, 0.4, 0.48, 0.52);
        tJar.show(wp.set(JAR.x + 0.1, JAR.base - 0.45 + oy, JAR.z), jarOn);
        const lev = win(t, 0.68, 0.73, 0.88, 0.93);
        onLever(theta, lv.d1 * 0.5, wp); wp.y += oy - 0.45; tD1.show(wp, lev);
        onLever(theta, -lv.d2 * 0.5, wp); wp.y += oy - 0.62; tD2.show(wp, lev);
        boulder.getWorldPosition(wp); wp.y += 0.75; tStone.show(wp, win(t, 0.71, 0.76, 0.88, 0.93));

        splashCue(t); thudCue(t); chimeCue(t);
      },
      dispose() {
        tags.dispose();
        for (const d of disposables) d.dispose?.();
      },
    };
  },
};

// a quick rise-and-fall used for the tumble while airborne
function bumpy(p) { return Math.sin(Math.PI * p); }
