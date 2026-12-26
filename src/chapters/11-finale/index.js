// Finale, 1666: back down through the stars to one summer evening at Woolsthorpe. The ripe
// apple falls through the leaves of an apple tree and taps a young Newton on the head (an original
// paper-cut silhouette). Gold rings spread from the tap, he looks up at the Moon, and a dashed
// line links the two falls: the same pull, weaker by 1/r². The apple bounces twice and settles,
// cracks along ten gold seams and bursts into ten wedges, one per era, that orbit its glowing core.
// Each wedge opens into a card about that era's discoverers (card.js). Then the closing formulas (HTML).
// The last section scrolls (len - 1) = 6 screens; the beats are keyed in u = 1.5·t, so the scene up to
// "one law" keeps its exact scroll distances and the burst and the orbit get the new screens.
import { gsap } from 'gsap';
import { seg, sstep, ease, clamp, lerp, win, rng, TAU } from '../../core/util.js';
import { chapters } from '../../content/chapters.js';
import { createTags, cue, ring } from '../common.js';
import { createBurst } from './burst.js';
import { createCards } from './card.js';

const G = -44;                       // ground level (local y)
const HC = { x: -0.5, y: G + 7.6 };  // centre of Newton's head
const HEAD_R = 1.32;                 // head + hair, for the contact
const AR = 0.58;                     // apple radius
const Y_CONTACT = HC.y + Math.sqrt((HEAD_R + AR) ** 2 - HC.x ** 2);
const Y_LAND = G + AR;
const T_STARS = 0.05, T_ZOOM = 0.18, T_WIDE0 = 0.22, T_WIDE1 = 0.3, T_PUSH0 = 0.36, T_HIT = 0.5;
const T_LAND1 = 0.585, T_LAND2 = 0.62, T_LAND3 = 0.645, T_REST = 0.68, T_MOON0 = 0.64, T_MOON1 = 0.74;
const T_CRACK0 = 0.86, T_BURST = 1.0;
const X_REST = 4.6, Z_REST = 0.7;
const Y_REST = G + 0.49;             // standing upright, its base (y −0.435) on the grass
const ORBIT_C = { x: 5.4, y: G + 3.9, z: 1.4 };
const MOON = { x: 24, y: G + 34, z: -80, r: 3 };

const SKY_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vW;
uniform vec3 uTop, uMid, uLow; uniform float uHor, uNight, uOp, uTime;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  float h = (vW.y - uHor) / 70.0;
  vec3 dusk = mix(uLow, uMid, smoothstep(0.0, 0.28, h));
  dusk = mix(dusk, uTop, smoothstep(0.22, 0.8, h));
  vec3 col = mix(dusk, vec3(0.004, 0.004, 0.012), uNight);
  // fixed far stars, thinning towards the warm horizon
  vec2 g = vUv * vec2(260.0, 150.0);
  vec2 id = floor(g); vec2 f = fract(g) - 0.5;
  float r = h21(id);
  float star = step(0.986, r) * smoothstep(0.09, 0.0, length(f + (h21(id + 7.1) - 0.5) * 0.6));
  float tw = 0.65 + 0.35 * sin(uTime * (1.0 + r * 3.0) + r * 40.0);
  col += star * tw * mix(0.25, 1.0, uNight) * smoothstep(0.05, 0.45, h + uNight) * vec3(1.0, 0.95, 0.88);
  gl_FragColor = vec4(col, uOp);
}`;
const SKY_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vW;
void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const STAR_VERT = /* glsl */ `
attribute float aSize, aFade, aSeed;
uniform float uPx, uT, uTime, uOp;
varying float vA, vS;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = max(0.5, -mv.z);
  gl_PointSize = clamp(uPx * aSize / d, 1.5, 46.0);
  // each star gives way to the evening sky at its own moment: one by one
  float tw = 0.75 + 0.25 * sin(uTime * (1.3 + aSeed * 2.0) + aSeed * 30.0);
  vA = uOp * tw * (1.0 - smoothstep(aFade, aFade + 0.025, uT)) * smoothstep(0.4, 2.5, d);
  vS = aSize;
  gl_Position = projectionMatrix * mv;
}`;
const STAR_FRAG = /* glsl */ `
varying float vA, vS;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float r = length(p);
  float core = smoothstep(0.5, 0.0, r);
  float spike = (smoothstep(0.035, 0.0, abs(p.x)) + smoothstep(0.035, 0.0, abs(p.y))) * smoothstep(0.5, 0.05, r) * step(1.4, vS);
  float a = (core * core + spike * 0.55) * vA;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vec3(1.0, 0.94, 0.84) * 1.6, a);
}`;

const FLY_VERT = /* glsl */ `
attribute float aSeed;
uniform float uPx, uTime, uOp;
varying float vA;
void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.35 + aSeed * 20.0) * 0.6;
  p.y += sin(uTime * 0.5 + aSeed * 11.0) * 0.4;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(uPx / max(1.0, -mv.z), 1.5, 14.0);
  vA = uOp * pow(max(0.0, 0.5 + 0.5 * sin(uTime * (0.8 + aSeed) + aSeed * 50.0)), 3.0);
  gl_Position = projectionMatrix * mv;
}`;
const FLY_FRAG = /* glsl */ `
varying float vA;
void main() { float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r) * vA; if (a < 0.004) discard; gl_FragColor = vec4(1.6, 1.25, 0.55, a); }`;

const HALO_FRAG = /* glsl */ `
varying vec2 vUv; uniform float uOp; uniform vec3 uCol;
void main() { float r = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 2.6) * uOp; gl_FragColor = vec4(uCol * a, a); }`;

export default {
  create(ctx) {
    const { THREE, apple, oy, mobile } = ctx;
    const group = new THREE.Group();
    group.position.y = oy;
    const rand = rng(1666);
    const disposables = [];
    const V2 = (x, y) => new THREE.Vector2(x, y);

    /** A smooth closed silhouette through the points (offset by ox, oy0). */
    function shapeGeo(pts, ox = 0, oy0 = 0, smooth = true) {
      const sh = new THREE.Shape();
      sh.moveTo(pts[0][0] + ox, pts[0][1] + oy0);
      const rest = pts.slice(1).map((p) => V2(p[0] + ox, p[1] + oy0));
      if (smooth) { rest.push(V2(pts[0][0] + ox, pts[0][1] + oy0)); sh.splineThru(rest); } else rest.forEach((v) => sh.lineTo(v.x, v.y));
      sh.closePath();
      const g = new THREE.ShapeGeometry(sh, smooth ? 6 : 1);
      disposables.push(g);
      return g;
    }
    const flat = (color, extra = {}) => {
      const m = new THREE.MeshBasicMaterial({ color, fog: false, ...extra });
      disposables.push(m);
      return m;
    };
    /** Silhouette plus a thin warm rim copy behind it (lit edge from the low sun and the Moon). */
    const INK = '#120B0A', RIM = '#E59A58';
    const inkMat = flat(INK), rimMat = flat(RIM);
    function cutout(geo, parent, z, rim = 0.07) {
      const m = new THREE.Mesh(geo, inkMat); m.position.z = z; parent.add(m);
      if (rim) { const r = new THREE.Mesh(geo, rimMat); r.position.set(rim * 0.7, rim, z - 0.02); parent.add(r); }
      return m;
    }

    // ── sky (a big gradient plane far behind, kept level with the camera) ──
    const skyU = {
      uTop: { value: new THREE.Color('#15132B') }, uMid: { value: new THREE.Color('#5A2E48') }, uLow: { value: new THREE.Color('#E08A4C') },
      uHor: { value: 0 }, uNight: { value: 1 }, uOp: { value: 0 }, uTime: { value: 0 },
    };
    const skyMat = new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: skyU, transparent: true, depthWrite: false, fog: false });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(1100, 620), skyMat);
    sky.position.z = -160; sky.renderOrder = -500;
    disposables.push(skyMat, sky.geometry);
    group.add(sky);

    // ── Moon + halo ──
    const moonMat = flat('#FFF1D2', { toneMapped: false, transparent: true });
    const moon = new THREE.Mesh(new THREE.CircleGeometry(MOON.r, 48), moonMat);
    moon.position.set(MOON.x, MOON.y, MOON.z);
    const haloMat = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: HALO_FRAG, uniforms: { uOp: { value: 0 }, uCol: { value: new THREE.Color('#F7D9A8') } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(MOON.r * 9, MOON.r * 9), haloMat);
    halo.position.set(MOON.x, MOON.y, MOON.z - 0.5);
    disposables.push(moon.geometry, haloMat, halo.geometry);
    group.add(halo, moon);

    // ── landscape: far hills with the manor, mid hills, near ground ──
    const tinted = [];
    function hills(z, top, amp, wid, color, seed) {
      const r = rng(seed), pts = [];
      for (let x = -wid; x <= wid; x += wid / 18) pts.push([x, top + amp * (Math.sin(x * 0.018 + seed) * 0.6 + Math.sin(x * 0.047 + seed * 2) * 0.3 + (r() - 0.5) * 0.25)]);
      pts.push([wid, G - 80], [-wid, G - 80]);
      const m = new THREE.Mesh(shapeGeo(pts), flat(color));
      m.position.z = z;
      m.userData.day = new THREE.Color(color);
      group.add(m); tinted.push(m.material);
      return m;
    }
    hills(-95, G + 9, 5, 420, '#6A3E40', 3).material.userData.day = new THREE.Color('#6A3E40');
    hills(-45, G + 4, 3, 220, '#3C2228', 9).material.userData.day = new THREE.Color('#3C2228');
    // manor: a stone house with gables and chimneys on the far rise
    const manor = new THREE.Group();
    manor.position.set(46, G + 10.4, -94);
    const manorMat = flat('#4A2C30'); manorMat.userData.day = new THREE.Color('#4A2C30'); tinted.push(manorMat);
    const body = [[-9, 0], [-9, 5], [-7.5, 5], [-6, 8.4], [-4.5, 5], [-1.5, 5], [0, 8], [1.5, 5], [4.5, 5], [6, 8.4], [7.5, 5], [9, 5], [9, 0]];
    manor.add(new THREE.Mesh(shapeGeo(body, 0, 0, false), manorMat));
    for (const cx of [-6.4, 5.6]) manor.add(new THREE.Mesh(shapeGeo([[cx, 6], [cx, 10], [cx + 0.9, 10], [cx + 0.9, 6]], 0, 0, false), manorMat));
    const winMat = flat('#FFC56E', { toneMapped: false });
    const winGeo = new THREE.PlaneGeometry(0.9, 1.3); disposables.push(winGeo);
    for (const [wx, wy] of [[-6, 2.2], [-3, 2.2], [3, 2.2], [6, 2.2], [0, 5.6]]) { const w = new THREE.Mesh(winGeo, winMat); w.position.set(wx, wy, 0.05); manor.add(w); }
    group.add(manor);

    // near ground (in front of everything, top edge at the grass line)
    {
      const pts = [];
      for (let x = -160; x <= 160; x += 4) pts.push([x, G + 0.05 + (Math.abs(x) > 14 ? Math.sin(x * 0.07) * 0.5 + 0.4 : 0)]);
      pts.push([160, G - 90], [-160, G - 90]);
      const g = new THREE.Mesh(shapeGeo(pts, 0, 0, false), inkMat);
      g.position.z = 1.0; group.add(g);
      // grass tufts along the front edge
      const tuft = [];
      const tr = rng(21);
      for (let x = -40; x < 40; x += 0.35 + tr() * 0.5) {
        const h = 0.25 + tr() * 0.55, w = 0.08 + tr() * 0.1, lean = (tr() - 0.5) * 0.3;
        tuft.push([x - w, G], [x + lean, G + h], [x + w, G]);
      }
      tuft.push([40, G - 1], [-40, G - 1]);
      const tg = new THREE.Mesh(shapeGeo(tuft, 0, 0, false), inkMat);
      tg.position.z = 1.2; group.add(tg);
    }

    // ── the apple tree (trunk and branches are a cut-out; the leaves are real 3D leaves) ──
    const trunk = [
      [-7.6, G], [-6.1, G + 0.8], [-5.5, G + 3], [-5.4, G + 9], [-5.7, G + 14], [-6.8, G + 18], [-10, G + 21.4], [-9.6, G + 22.2],
      [-6.1, G + 19.6], [-4.9, G + 17.6], [-4.7, G + 20.5], [-4.1, G + 24.5], [-3.6, G + 24.4], [-3.9, G + 19.6], [-3.6, G + 16.9],
      [-1.1, G + 19.6], [3.4, G + 21.7], [3.8, G + 21.1], [-0.7, G + 18.3], [-3.3, G + 14.4], [-3.4, G + 8], [-3.1, G + 2.6], [-2.2, G + 0.6], [-1.5, G],
    ];
    cutout(shapeGeo(trunk), group, -1.6, 0.05);

    const CL = [[-8.5, -22.4, 3.6, 2.8], [-4.2, -19.4, 4.2, 3.0], [1.2, -21.2, 4.0, 2.7], [4.6, -23.0, 3.2, 2.3], [-2.2, -24.6, 3.6, 2.3], [-6.4, -25.6, 3.4, 2.0], [-11.5, -25, 2.4, 1.8]];
    const NL = mobile ? 520 : 1100;
    const leafMat = new THREE.MeshStandardMaterial({ color: '#1E3016', roughness: 0.8, side: THREE.DoubleSide, fog: false });
    const leaves = new THREE.InstancedMesh(apple.geo.leaf, leafMat, NL);
    disposables.push(leafMat);
    const leafBase = new Float32Array(NL * 7); // x y z rx ry rz s
    const near = [];
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
    for (let i = 0; i < NL; i++) {
      const c = CL[Math.floor(rand() * CL.length)];
      const a = rand() * TAU, rr = Math.sqrt(rand());
      const x = c[0] + Math.cos(a) * c[2] * rr, y = c[1] + Math.sin(a) * c[3] * rr, z = (rand() - 0.5) * 4 - 0.6;
      const o = i * 7;
      leafBase.set([x, y, z, rand() * TAU, rand() * TAU, rand() * TAU, 2.2 + rand() * 1.6], o);
      if (Math.abs(x) < 2.4 && z > -2.4) near.push(i);
      _e.set(leafBase[o + 3], leafBase[o + 4], leafBase[o + 5]); _q.setFromEuler(_e);
      _m.compose(_p.set(x, y, z), _q, _s.setScalar(leafBase[o + 6]));
      leaves.setMatrixAt(i, _m);
    }
    group.add(leaves);
    // apples still hanging on the tree (shared apple geometry)
    const hangMat = new THREE.MeshStandardMaterial({ color: '#7E1816', roughness: 0.5, fog: false });
    disposables.push(hangMat);
    const hang = new THREE.InstancedMesh(apple.geo.skin, hangMat, 9);
    for (let i = 0; i < 9; i++) {
      const c = CL[i % CL.length];
      const a = rand() * TAU;
      _m.compose(_p.set(c[0] + Math.cos(a) * c[2] * 0.85, c[1] - c[3] * (0.4 + rand() * 0.5), 0.8 + rand()), _q.identity(), _s.setScalar(0.75 + rand() * 0.2));
      hang.setMatrixAt(i, _m);
    }
    group.add(hang);
    // three leaves knocked loose by the falling apple
    const loose = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(apple.geo.leaf, leafMat);
      m.scale.setScalar(2.6); m.visible = false;
      loose.push({ m, ph: rand() * TAU, dx: (i - 1) * 1.6 + 0.4, at: -20.5 - i * 1.6 });
      group.add(m);
    }

    // ── Newton: an original paper-cut silhouette, seated against the trunk, reading ──
    const H0x = -1.8;
    const newton = new THREE.Group();
    newton.position.set(H0x, G, 0);
    group.add(newton);
    const bodyPts = [
      [-0.7, 0], [-0.85, 1.6], [-0.75, 3.4], [-0.5, 5.0], [-0.1, 6.0], [0.6, 6.55], [1.25, 6.5], [1.7, 6.2], [2.1, 5.5], [2.15, 4.7],
      [2.6, 4.35], [3.5, 4.45], [4.3, 4.75], [4.85, 4.5], [4.9, 3.6], [4.65, 2.2], [4.75, 0.7], [5.7, 0.35], [5.75, 0.05], [4.2, 0.0],
      [4.05, 1.4], [3.9, 2.6], [3.45, 2.95], [2.4, 2.1], [1.3, 1.1], [0.4, 0.15],
    ];
    cutout(shapeGeo(bodyPts), newton, 0, 0.07);
    // book on his knees and a pale cravat: two small lights in the silhouette
    const paleMat = flat('#CDB596');
    const book = new THREE.Mesh(shapeGeo([[2.7, 4.55], [3.95, 5.05], [4.15, 4.8], [2.85, 4.3]], 0, 0, false), paleMat);
    book.position.z = 0.04; newton.add(book);
    const cravat = new THREE.Mesh(shapeGeo([[1.35, 6.3], [1.9, 6.0], [1.85, 5.3], [1.55, 5.45]]), paleMat);
    cravat.position.z = 0.04; newton.add(cravat);
    // head (pivots at the neck), with long hair falling to the shoulders
    const NECK = [1.1, 6.5];
    const head = new THREE.Group();
    head.position.set(NECK[0], NECK[1], 0.02);
    newton.add(head);
    const headPts = [[1.3, 8.62], [1.95, 8.45], [2.25, 7.95], [2.3, 7.62], [2.58, 7.36], [2.26, 7.16], [2.33, 6.96], [2.2, 6.76], [2.12, 6.55], [1.7, 6.42], [1.2, 6.48], [0.6, 6.9], [0.3, 7.6], [0.5, 8.3]];
    const hairPts = [[1.0, 8.78], [1.6, 8.84], [2.08, 8.56], [1.92, 8.24], [1.5, 8.36], [1.08, 8.12], [0.96, 7.4], [1.02, 6.6], [0.95, 5.9], [0.6, 5.35], [0.1, 5.45], [-0.3, 6.1], [-0.35, 7.0], [-0.05, 8.1], [0.45, 8.62]];
    cutout(shapeGeo(headPts, -NECK[0], -NECK[1]), head, 0, 0.06);
    cutout(shapeGeo(hairPts, -NECK[0], -NECK[1]), head, 0.01, 0.06);

    // ── stars for the zoom (the camera flies through them) ──
    const NS = mobile ? 650 : 1400;
    const sg = new THREE.BufferGeometry();
    const sp = new Float32Array(NS * 3), ss = new Float32Array(NS), sf = new Float32Array(NS), sd = new Float32Array(NS);
    for (let i = 0; i < NS; i++) {
      const z = -40 + rand() * 70;
      const spread = 6 + Math.max(0, z) * 0.55;
      sp[i * 3] = (rand() - 0.5) * 2 * spread * 1.6; sp[i * 3 + 1] = -7 + (rand() - 0.5) * 2 * spread; sp[i * 3 + 2] = z;
      ss[i] = rand() < 0.08 ? 1.6 + rand() * 1.2 : 0.5 + rand() * 0.8;
      sf[i] = 0.13 + rand() * 0.14;
      sd[i] = rand();
    }
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sg.setAttribute('aSize', new THREE.BufferAttribute(ss, 1));
    sg.setAttribute('aFade', new THREE.BufferAttribute(sf, 1));
    sg.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
    const starMat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      uniforms: { uPx: { value: 40 * dpr }, uT: { value: 0 }, uTime: { value: 0 }, uOp: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const stars = new THREE.Points(sg, starMat);
    stars.frustumCulled = false;
    disposables.push(sg, starMat);
    group.add(stars);

    // ── fireflies around the tree ──
    const NF = mobile ? 40 : 90;
    const fg = new THREE.BufferGeometry();
    const fp = new Float32Array(NF * 3), fs = new Float32Array(NF);
    for (let i = 0; i < NF; i++) { fp[i * 3] = -12 + rand() * 26; fp[i * 3 + 1] = G + 0.6 + rand() * 10; fp[i * 3 + 2] = -3 + rand() * 4.5; fs[i] = rand(); }
    fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    fg.setAttribute('aSeed', new THREE.BufferAttribute(fs, 1));
    const flyMat = new THREE.ShaderMaterial({ vertexShader: FLY_VERT, fragmentShader: FLY_FRAG, uniforms: { uPx: { value: 70 * dpr }, uTime: { value: 0 }, uOp: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const flies = new THREE.Points(fg, flyMat);
    flies.frustumCulled = false;
    disposables.push(fg, flyMat);
    group.add(flies);

    // ── gold rings from the tap ──
    const ringGeo = new THREE.RingGeometry(0.94, 1.0, 96);
    disposables.push(ringGeo);
    const rings = [];
    for (let i = 0; i < 4; i++) {
      const mat = flat('#F4D27A', { transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const m = new THREE.Mesh(ringGeo, mat);
      m.visible = false;
      if (i < 3) m.rotation.x = -Math.PI / 2 + 0.28; // flat rings, tipped toward the camera
      rings.push(m); group.add(m);
    }
    const contact = new THREE.Vector3();
    {
      const dx = 0 - HC.x, dy = Y_CONTACT - HC.y, l = Math.hypot(dx, dy);
      contact.set(HC.x + (dx / l) * HEAD_R, HC.y + (dy / l) * HEAD_R, 0.3);
    }

    // ── the Moon link: its orbit arc and the pull toward the Earth, dashed in gold ──
    const EARTH_C = new THREE.Vector3(MOON.x * 0.2, G - 420, MOON.z);
    const moonV = new THREE.Vector3(MOON.x, MOON.y, MOON.z);
    const R_ORB = moonV.distanceTo(EARTH_C);
    const a0 = Math.atan2(moonV.y - EARTH_C.y, moonV.x - EARTH_C.x);
    const arcPts = [];
    for (let i = 0; i <= 80; i++) { const a = a0 + 0.07 - (i / 80) * 0.14; arcPts.push(new THREE.Vector3(EARTH_C.x + Math.cos(a) * R_ORB, EARTH_C.y + Math.sin(a) * R_ORB, MOON.z)); }
    const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
    const dashMat = new THREE.LineDashedMaterial({ color: '#F4D27A', dashSize: 1.1, gapSize: 0.8, transparent: true, opacity: 0, fog: false, toneMapped: false });
    const arc = new THREE.Line(arcGeo, dashMat); arc.computeLineDistances();
    const pullDir = EARTH_C.clone().sub(moonV).normalize();
    const pullGeo = new THREE.BufferGeometry().setFromPoints([moonV.clone().addScaledVector(pullDir, MOON.r + 0.6), moonV.clone().addScaledVector(pullDir, MOON.r + 9)]);
    const pull = new THREE.Line(pullGeo, dashMat); pull.computeLineDistances();
    disposables.push(arcGeo, pullGeo, dashMat);
    group.add(arc, pull);

    // ── HUD tags ──
    const tags = createTags(ctx);
    const tStars = tags.add('back down through the stars…', 'tag tag--pill');
    const tPlace = tags.add('Woolsthorpe Manor, Lincolnshire · summer 1666', mobile ? 'tag tag--pill tag--wrap' : 'tag tag--pill');
    const tNewton = tags.add('Isaac Newton, 23, home while the plague keeps Cambridge closed', 'tag tag--pill tag--wrap');
    const tTap = tags.add('tap.', 'tag tag--word');
    const tMoon = tags.add('the Moon is falling too: 60 times farther from Earth’s centre, it falls 60² = 3,600 times more gently', 'tag tag--pill tag--wrap');
    const tSame = tags.add('one law for the apple and the Moon', 'tag tag--pill');

    const tShard = tags.add('', 'tag tag--pill tag--shard');

    const cTap = cue(T_HIT, () => { ctx.sound.play('thud'); ctx.sound.play('chime'); });
    const cLand = cue(T_LAND1, () => ctx.sound.play('tick'));
    const cLand3 = cue(T_LAND3, () => ctx.sound.play('tick'));
    let chimeCall = null;
    const cBurst = cue(T_BURST, () => {
      ctx.sound.play('thud');
      chimeCall?.kill();
      chimeCall = gsap.delayedCall(0.25, () => ctx.sound.play('chime'));
    });

    // ── the burst: ten wedges, the core and seeds, the stem and leaf ──
    const eras = chapters.slice(1, 11);
    const burst = createBurst(ctx, group, {
      rest: new THREE.Vector3(X_REST, Y_REST, Z_REST),
      centre: new THREE.Vector3(ORBIT_C.x, ORBIT_C.y, ORBIT_C.z),
      ground: G + 0.05,
      accents: eras.map((c) => new THREE.Color(c.palette.accent)),
    });
    // who is plucking: the mouse (hover), the keyboard (focus) or a first tap on a touch screen
    const pk = { hover: -1, focus: -1, touch: -1 };
    let isActive = false, lastU = 0;
    const host = document.getElementById('finale') || document.body;
    const cards = createCards(host, eras, {
      reduced: ctx.reduced,
      onPick: (i) => { pk.focus = i; if (i >= 0) pk.touch = -1; },
      onOpen: (i, tl) => { pk.touch = -1; if (!ctx.reduced) burst.open(i, tl, ctx.camera); },
      onClose: (tl) => { if (tl && !ctx.reduced) burst.close(tl); else burst.reset(); },
    });
    ctx.input.target({
      objects: [burst.mesh],
      cursor: 'pointer',
      enabled: () => isActive && burst.live && cards.openIndex < 0,
      onHover: (on, info) => { pk.hover = on && info.type === 'mouse' ? info.instanceId : -1; },
      onTap: (info) => {
        const i = info.instanceId;
        if (i < 0) return;
        // touch: the first tap plucks, a second tap on the same shard opens it
        if (info.type !== 'mouse' && pk.touch !== i && pk.focus !== i) { pk.touch = i; return; }
        cards.open(i);
      },
    });
    // "Fall again": u runs back from the orbit to the whole, cracked apple before the page jumps up
    const rew = { on: false, u: 0 };
    let rewTween = null, rewSafety = null;
    function endRewind() { rew.on = false; rewTween?.kill(); rewSafety?.kill(); rewTween = rewSafety = null; }
    const proj = { x: 0, y: 0, z: 0 }, rPx = new Float32Array(10);
    let shardTag = -1;
    const cMoon = cue(T_MOON0 + 0.01, () => ctx.sound.play('chime'));

    const wp = new THREE.Vector3(), tgt = new THREE.Vector3(), off = new THREE.Vector3(), tmp = new THREE.Vector3();
    const apPos = new THREE.Vector3();
    const zAxis = new THREE.Vector3(0, 0, 1), dirN = new THREE.Vector3(), tmpQ = new THREE.Quaternion();

    // the apple's path through the chapter (local coordinates)
    function applePath(t, out) {
      let x = 0, y, roll = 0;
      if (t < T_WIDE0) y = -14 * ease.inOutSine(seg(t, 0, T_WIDE0)) * 0.9 - 1.4 * seg(t, 0, T_WIDE0);
      else if (t < T_HIT) { const p = seg(t, T_WIDE0, T_HIT); y = lerp(-14, Y_CONTACT, p * p * (0.4 + 0.6 * p)); }
      else if (t < T_LAND1) { const p = seg(t, T_HIT, T_LAND1); x = 3.0 * p; y = Y_CONTACT + 2.6 * p - (2.6 + (Y_CONTACT - Y_LAND)) * p * p; }
      else if (t < T_LAND2) { const p = seg(t, T_LAND1, T_LAND2); x = lerp(3.0, 3.9, p); y = Y_LAND + 0.9 * Math.sin(Math.PI * p); }
      else if (t < T_LAND3) { const p = seg(t, T_LAND2, T_LAND3); x = lerp(3.9, 4.3, p); y = Y_LAND + 0.3 * Math.sin(Math.PI * p); }
      else { const p = ease.out(seg(t, T_LAND3, T_REST)); x = lerp(4.3, X_REST, p); y = lerp(Y_LAND, Y_REST, p); }
      // rolling without slipping, plus the spin from the tap; the total comes to −4π at rest, so it stands upright
      if (t > T_HIT) roll = -x / AR - (4 * Math.PI - X_REST / AR) * seg(t, T_HIT, T_LAND1);
      out.set(x, y, t > T_HIT ? Z_REST * sstep(T_HIT, T_HIT + 0.02, t) : 0);
      return roll;
    }

    let lastLeafT = -1, lastDusk = -1;
    return {
      group,
      qa: {
        pluck: (i) => { pk.touch = i; },
        open: (i) => cards.open(i),
        close: () => cards.close(),
        state: () => ({ u: lastU, live: burst.live, pk: { ...pk }, active: isActive, ...burst.state(), open: cards.openIndex, shardOpen: burst.openIndex }),
        probe: () => burst.probe(ctx.project),
        wedgeRest: () => ({ x: X_REST, y: Y_REST + oy, z: Z_REST }),
      },
      /** Rewind the burst (shards back into the apple, cracks closing); resolves when it is whole again. */
      again() {
        if (!isActive || ctx.reduced || lastU < 0.9) return Promise.resolve();
        cards.close(true);
        endRewind();
        rew.on = true; rew.u = lastU;
        return new Promise((res) => {
          rewTween = gsap.to(rew, { u: 0.84, duration: 1.6, ease: 'power2.inOut', onComplete: res });
          rewSafety = gsap.delayedCall(4, endRewind);
        });
      },
      update(t0, s, active, vis) {
        if (rew.on && !active) endRewind();
        // u: the finale's beat clock (see the header); t below is u
        const t = rew.on ? rew.u : 1.5 * t0;
        const time = s.time;
        isActive = active;
        if (active) lastU = t;
        const roll = applePath(t, apPos);

        // ── sky & stars ──
        const night = 1 - sstep(0.1, 0.3, t);
        skyU.uNight.value = night;
        skyU.uOp.value = vis;
        skyU.uTime.value = time;
        skyU.uHor.value = G + 6 + oy;
        sky.position.x = s.cam.target.x;
        sky.position.y = s.cam.target.y - oy;
        starMat.uniforms.uT.value = t;
        starMat.uniforms.uTime.value = time;
        starMat.uniforms.uOp.value = vis * sstep(0.0, T_STARS, t);
        stars.visible = t < 0.32;
        const dusk = sstep(0.12, 0.3, t);
        moonMat.opacity = dusk;
        haloMat.uniforms.uOp.value = dusk * (0.55 + 0.5 * win(t, T_MOON0, T_MOON0 + 0.03, T_MOON1, 0.8));
        if (dusk !== lastDusk) {
          for (const m of tinted) m.color.copy(m.userData.day ?? m.color).multiplyScalar(0.12 + 0.88 * dusk);
          winMat.color.setRGB(1, 0.77, 0.43).multiplyScalar(dusk);
          lastDusk = dusk;
        }
        flyMat.uniforms.uTime.value = time;
        flyMat.uniforms.uOp.value = vis * sstep(0.26, 0.34, t);

        // ── leaves rustle as the apple passes through the canopy ──
        if (t > 0.24 && t < 0.5 && Math.abs(t - lastLeafT) > 0.0005) {
          lastLeafT = t;
          for (let k = 0; k < near.length; k++) {
            const i = near[k], o = i * 7;
            const dy = leafBase[o + 1] - apPos.y;
            const hit = Math.exp(-Math.abs(leafBase[o]) * 0.9) * (dy > 0 ? Math.exp(-dy * 0.35) : Math.exp(dy * 3));
            const w = hit * Math.sin(time * 9 + i) * 0.6;
            _e.set(leafBase[o + 3] + w, leafBase[o + 4], leafBase[o + 5] + w * 0.7); _q.setFromEuler(_e);
            _m.compose(_p.set(leafBase[o], leafBase[o + 1] - hit * 0.12, leafBase[o + 2]), _q, _s.setScalar(leafBase[o + 6]));
            leaves.setMatrixAt(i, _m);
          }
          leaves.instanceMatrix.needsUpdate = true;
        }
        for (let i = 0; i < loose.length; i++) {
          const L = loose[i];
          const q = t < T_HIT ? clamp((L.at - apPos.y) / 12) : 1;
          const k = t > T_HIT ? clamp(q + (t - T_HIT) * 4) : q;
          L.m.visible = k > 0 && k < 1 && vis > 0.5;
          if (L.m.visible) {
            L.m.position.set(L.dx + Math.sin(k * 9 + L.ph) * 1.2, L.at - k * (L.at - G - 0.4), 0.8 + i * 0.2);
            L.m.rotation.set(Math.sin(k * 7 + L.ph) * 1.2, k * 5 + L.ph, Math.cos(k * 6) * 0.8);
          }
        }

        // ── Newton's head: a jolt at the tap, then he looks up toward the Moon ──
        const since = t - T_HIT;
        head.rotation.z = (since > 0 ? -ring(since * 60, 0.2, 0.9, 6) * (since < 0.06 ? 1 : 0) : 0) + 0.3 * ease.inOutSine(seg(t, 0.55, 0.64)) + Math.sin(time * 0.6) * 0.01;

        // ── gold rings ──
        for (let i = 0; i < rings.length; i++) {
          const p = seg(t, T_HIT + i * 0.012, T_HIT + 0.09 + i * 0.012);
          const m = rings[i];
          m.visible = p > 0 && p < 1 && vis > 0.2;
          if (!m.visible) continue;
          const sc = 0.4 + ease.outExpo(p) * (i === 3 ? 4.5 : 3.2 + i * 1.6);
          m.scale.setScalar(sc);
          m.position.copy(contact);
          if (i === 3) m.lookAt(s.cam.pos);
          m.material.opacity = (1 - p) * (1 - p) * (i === 3 ? 0.35 : 0.6);
        }

        // ── Moon link ──
        const ml = win(t, T_MOON0, T_MOON0 + 0.03, 0.86, 0.9);
        dashMat.opacity = ml;
        arc.visible = pull.visible = ml > 0.01;
        if (arc.visible) {
          arcGeo.setDrawRange(0, Math.ceil(81 * ease.out(seg(t, T_MOON0, T_MOON0 + 0.05))));
          pullGeo.setDrawRange(0, t > T_MOON0 + 0.03 ? 2 : 0);
        }

        // ── the burst and the orbit ──
        if (t < 0.9 && cards.openIndex >= 0) cards.close(true);
        burst.setPick(cards.openIndex >= 0 ? cards.openIndex : pk.hover >= 0 ? pk.hover : pk.focus >= 0 ? pk.focus : pk.touch);
        burst.update(t, s, vis);
        const live = active && burst.live;
        cards.enable(live);
        if (!live) { pk.hover = pk.touch = -1; }
        // each shard's on-screen radius (px) from its pick radius and distance: the buttons cover it,
        // and the era tag sits just above it
        const pxPerUnit = 0.5 * innerHeight / Math.tan(0.5 * ctx.camera.fov * Math.PI / 180);
        if (live) {
          for (let i = 0; i < 10; i++) {
            ctx.project(burst.worldPos[i], proj);
            rPx[i] = burst.radius[i] * pxPerUnit / Math.max(0.1, ctx.camera.position.distanceTo(burst.worldPos[i]));
            cards.place(i, proj.x, proj.y, Math.min(220, Math.max(48, 1.9 * rPx[i])), proj.z < 1 && cards.openIndex < 0);
          }
        }
        const sh = burst.pick;
        if (live && sh >= 0 && cards.openIndex < 0) {
          if (sh !== shardTag) { shardTag = sh; tShard.text(`${eras[sh].title} · ${eras[sh].years}`); }
          tShard.show(burst.worldPos[sh], 1, 0, -Math.round(1.25 * rPx[sh] + (mobile ? 12 : 16)));
        } else tShard.hide();

        if (!active) return;

        // ── the apple ──
        const ap = s.apple;
        ap.pos.set(apPos.x, apPos.y + oy, apPos.z);
        if (t > T_HIT) {
          ap.tumbleAmt = 1 - sstep(T_HIT, T_HIT + 0.02, t);
          ap.quat.setFromAxisAngle(zAxis, roll);
        }
        // squash on the tap (along the line from the head) and on landing
        const sqTap = Math.max(0, 1 - Math.abs(t - T_HIT) / 0.008) * 0.2;
        const sqL1 = Math.max(0, 1 - Math.abs(t - T_LAND1) / 0.007) * 0.16;
        const sqL2 = Math.max(0, 1 - Math.abs(t - T_LAND2) / 0.006) * 0.08;
        const sqL3 = Math.max(0, 1 - Math.abs(t - T_LAND3) / 0.005) * 0.04;
        if (sqTap > 0) { ap.squash = 1 - sqTap; dirN.set(-HC.x, Y_CONTACT - HC.y, 0).normalize(); ap.stretchAxis.copy(dirN); }
        else if (sqL1 + sqL2 + sqL3 > 0) { ap.squash = 1 - sqL1 - sqL2 - sqL3; ap.stretchAxis.set(0, 1, 0); }
        ap.u.uGlow = 0.35 * sstep(T_REST, 0.8, t) * (0.7 + 0.3 * Math.sin(time * 1.4));
        ap.u.uGlowColor.set('#F4C66A');
        // ── the cracks: gold seams grow up from the base; the apple trembles as they spread ──
        const crack = seg(t, T_CRACK0, T_BURST);
        ap.u.uCrack = crack;
        if (crack > 0 && t < T_BURST) {
          const tr = ctx.reduced ? 0 : crack * crack * 0.018;
          ap.pos.x += Math.sin(time * 47) * tr;
          ap.pos.z += Math.sin(time * 39 + 1.3) * tr;
          ap.quat.multiply(tmpQ.setFromAxisAngle(zAxis, Math.sin(time * 31) * tr * 1.5));
          ap.u.uGlow += 0.4 * crack;
        }
        if (t > 0.8) s.noWhirl = true;
        if (t >= T_BURST) ap.visible = false;
        // the burst: a gold-white flash that the wedges come out of
        if (t >= T_BURST) {
          const f = 1 - seg(t, T_BURST, T_BURST + 0.035);
          s.fx.flash = 0.8 * f * f;
          s.fx.flashColor.setRGB(1, 0.9, 0.7);
        }
        ap.leafFlutter = Math.max(0, 1 - Math.abs(t - T_HIT) / 0.02) * 0.6;

        s.fx.fog = 5;
        s.fx.bloom = 0.6;
        s.fx.vignette = 0.42;
        cTap(t); cLand(t); cLand3(t); cMoon(t); cBurst(t);

        // ── camera ──
        // keyframes: follow → pull back among the stars → zoom in through them → wide reveal →
        // push in on the head → follow the bounce → final wide with room for the closing text
        const dFollow = ctx.camDist;
        const dStars = mobile ? 34 : 28;
        const dWide = mobile ? 70 : 50, dHead = mobile ? 12 : 8.5, dMid = mobile ? 30 : 19, dEnd = mobile ? 74 : 44;
        let d = lerp(dFollow, dStars, ease.inOutSine(seg(t, 0, T_STARS)));
        d = lerp(d, mobile ? 11 : 8, ease.inOutSine(seg(t, T_STARS, T_ZOOM)));
        const tWide = ease.inOutSine(seg(t, T_WIDE0 - 0.02, T_WIDE1));
        const tPush = ease.inOutSine(seg(t, T_PUSH0, T_HIT - 0.02));
        const tMid = ease.inOutSine(seg(t, T_HIT + 0.02, 0.6));
        const tEnd = ease.inOutSine(seg(t, 0.63, 0.76));
        // then in close on the resting apple as it cracks, and back out to frame the orbit
        const tClose = ease.inOutSine(seg(t, 0.8, 0.92));
        const tOrb = ease.inOutSine(seg(t, 1.0, 1.2));
        d = lerp(d, dWide, tWide);
        d = lerp(d, dHead, tPush);
        d = lerp(d, dMid, tMid);
        d = lerp(d, dEnd, tEnd);
        d = lerp(d, mobile ? 9.5 : 7, tClose);
        // back far enough for the whole, wider orbit of bigger shards (scripts/qa-orbit.mjs checks the fit)
        d = lerp(d, mobile ? 29 : 24, tOrb);
        // target
        tgt.set(apPos.x, apPos.y, 0);
        tmp.set(mobile ? -2 : 1.5, mobile ? -30 : -29, 0); tgt.lerp(tmp, tWide);
        tmp.set(HC.x + 0.4, lerp(apPos.y, HC.y, 0.5), 0); tgt.lerp(tmp, tPush);
        tmp.set(mobile ? 1.6 : 1.2, G + 5, 0); tgt.lerp(tmp, tMid);
        tmp.set(mobile ? 2.5 : 6, mobile ? G + 18 : G + 13.5, 0); tgt.lerp(tmp, tEnd);
        tmp.set(X_REST, Y_REST + 0.25, Z_REST); tgt.lerp(tmp, tClose);
        tmp.set(ORBIT_C.x, ORBIT_C.y, ORBIT_C.z); tgt.lerp(tmp, tOrb);
        const yaw = -0.08 * tWide + 0.12 * tPush - 0.1 * tMid + 0.04 * tEnd + 0.02 * tClose;
        const pitch = 0.15 - 0.15 * tPush + 0.04 * tEnd + 0.1 * tClose - 0.06 * tOrb;
        off.set(Math.sin(yaw) * d, pitch * d, Math.cos(yaw) * d);
        s.cam.target.set(tgt.x, tgt.y + oy, tgt.z);
        s.cam.pos.copy(s.cam.target).add(off);
        s.cam.roll = 0.02 * Math.sin(time * 0.3) * tEnd;
        // the orbit takes the right 60 % (desktop, the text is a left column) or the upper half (mobile)
        if (!mobile) s.cam.shiftX = lerp(lerp(0.15, 0, sstep(T_WIDE0, T_WIDE1, t)), 0.12, tOrb);
        else s.cam.shiftY = lerp(s.cam.shiftY, 0.265, tOrb);

        // ── tags ──
        wp.copy(ap.pos);
        tStars.show(wp, win(t, 0.04, 0.06, 0.13, 0.15), 0, mobile ? -70 : -80);
        wp.set(46, G + 20 + oy, -94);
        tPlace.show(wp, win(t, T_WIDE1 - 0.03, T_WIDE1, 0.36, 0.39), mobile ? -60 : 0, 0);
        wp.set(HC.x, HC.y + oy, 0);
        tNewton.show(wp, win(t, T_WIDE1 - 0.02, T_WIDE1 + 0.01, 0.4, 0.43), mobile ? 30 : 0, mobile ? 70 : 90);
        wp.copy(contact); wp.y += oy;
        tTap.show(wp, win(t, T_HIT, T_HIT + 0.006, 0.535, 0.55), mobile ? 110 : 230, mobile ? -150 : -200);
        wp.set(MOON.x, MOON.y + oy, MOON.z);
        tMoon.show(wp, win(t, T_MOON0 + 0.02, T_MOON0 + 0.035, 0.76, 0.78), mobile ? -90 : -40, mobile ? 120 : 110);
        wp.copy(ap.pos);
        tSame.show(wp, win(t, 0.7, 0.72, 0.8, 0.82), mobile ? -40 : 0, mobile ? -50 : -60);
      },
      dispose() {
        endRewind();
        chimeCall?.kill();
        cards.dispose();
        burst.dispose();
        tags.dispose();
        leaves.dispose(); hang.dispose();
        for (const x of disposables) x.dispose?.();
      },
    };
  },
};
