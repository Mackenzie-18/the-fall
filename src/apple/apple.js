// The apple: one singleton, owned by core. Lathe skin with stem, leaf and a hidden interior
// (core, five seed pockets, ten seeds, stem channel, calyx tube). Chapters never touch the
// meshes directly; they write overrides into state.apple and core applies them here.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE } from '../fx/glsl.js';

export const RIPE = ['#7BB23A', '#A9C23F', '#D8873A', '#B3141C'];

/* ------------------------------------------------------------------ geometry */

const PROFILE = [
  [0.0, -0.355], [0.05, -0.385], [0.12, -0.418], [0.22, -0.435], [0.34, -0.405],
  [0.45, -0.33], [0.53, -0.215], [0.575, -0.08], [0.585, 0.04], [0.57, 0.15],
  [0.53, 0.25], [0.46, 0.33], [0.36, 0.385], [0.25, 0.39], [0.15, 0.355],
  [0.08, 0.3], [0.035, 0.255], [0.0, 0.235],
];

export function appleProfile(n = 72) {
  const curve = new THREE.SplineCurve(PROFILE.map(([x, y]) => new THREE.Vector2(x, y)));
  return curve.getSpacedPoints(n);
}

function skinGeometry(segments = 96) {
  let g = new THREE.LatheGeometry(appleProfile(80), segments);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const r = Math.hypot(v.x, v.z);
    if (r < 1e-5) continue;
    const a = Math.atan2(v.z, v.x);
    const lower = THREE.MathUtils.smoothstep(-v.y, 0.05, 0.38);
    // five calyx lobes towards the bottom, a slight lean, and a soft shoulder
    let k = 1 + 0.045 * Math.cos(5 * a + 0.3) * lower;
    k *= 1 + 0.035 * Math.sin(a + 0.7) * (0.6 + v.y);
    k *= 1 + 0.012 * Math.cos(3 * a - 1.1);
    v.x *= k; v.z *= k;
    v.y += 0.018 * Math.cos(5 * a + 0.3) * lower * (v.y < 0 ? -1 : 0);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function stemGeometry() {
  const c = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0.005, 0.3, 0.004),
    new THREE.Vector3(0.022, 0.4, 0.012), new THREE.Vector3(0.05, 0.47, 0.022),
  ]);
  const g = new THREE.TubeGeometry(c, 16, 0.019, 8, false);
  // taper the tip and flare the base
  const p = g.attributes.position;
  const v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = Math.min(1, Math.max(0, (v.y - 0.2) / 0.27));
    c.getPointAt(t, q);
    const s = 1.25 - 0.45 * t;
    v.sub(q).multiplyScalar(s).add(q);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function leafGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.07, 0.05, 0.12, 0.17, 0.0, 0.34);
  s.bezierCurveTo(-0.12, 0.17, -0.07, 0.05, 0, 0);
  const g = new THREE.ShapeGeometry(s, 16);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    // fold along the midrib and curl the tip back
    p.setZ(i, Math.abs(x) * 0.55 - y * y * 0.9);
  }
  g.computeVertexNormals();
  return g;
}

function interiorGeometries() {
  const coreProfile = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const y = -0.24 + t * 0.44;
    coreProfile.push(new THREE.Vector2(0.03 + 0.12 * Math.sin(Math.PI * t) ** 1.2, y));
  }
  const core = new THREE.LatheGeometry(coreProfile, 40);
  const pocket = new THREE.SphereGeometry(1, 20, 14);
  pocket.scale(0.045, 0.1, 0.03);
  const seed = new THREE.SphereGeometry(1, 16, 12);
  const sp = seed.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const y = sp.getY(i);
    const k = 1 - 0.55 * Math.max(0, y); // teardrop: pointed towards the top
    sp.setXYZ(i, sp.getX(i) * k * 0.022, y * 0.042, sp.getZ(i) * k * 0.014);
  }
  seed.computeVertexNormals();
  const channel = new THREE.CylinderGeometry(0.012, 0.02, 0.2, 10, 1, true);
  channel.translate(0, 0.15, 0);
  const calyx = new THREE.CylinderGeometry(0.03, 0.012, 0.13, 10, 1, true);
  calyx.translate(0, -0.3, 0);
  return { core, pocket, seed, channel, calyx };
}

/* ------------------------------------------------------------------ materials */

const lin = (hex) => new THREE.Color(hex);

export function skinUniforms() {
  return {
    uRipeness: { value: 0 },
    uRipeA: { value: lin(RIPE[0]) }, uRipeB: { value: lin(RIPE[1]) },
    uRipeC: { value: lin(RIPE[2]) }, uRipeD: { value: lin(RIPE[3]) },
    uSpeckle: { value: 1 },
    uDissolve: { value: 0 }, uDissolveColor: { value: lin('#FFB25A') },
    uScanY: { value: 1e5 },
    uGlow: { value: 0 }, uGlowColor: { value: lin('#ffffff') },
    uDoppler: { value: 0 },
    uOpacity: { value: 1 },
    uGalaxy: { value: 0 },
    uCMB: { value: 0 },
    uFlat: { value: 0 }, uFlatColor: { value: lin('#ffffff') },
    uCrack: { value: 0 },
    uTime: { value: 0 },
  };
}

/** The skin's shape warp (calyx lobes, lean, shoulder) as GLSL, identical to skinGeometry()'s loop.
 *  Wedges (the finale's shards) are cut from the plain lathe and warped on the GPU, so their skin lines up
 *  exactly with the whole apple's. Rotation convention: rotA(p, t) adds t to atan(p.z, p.x). */
export const WEDGE_GLSL = /* glsl */ `
attribute float aAng;
vec3 rotA(vec3 p, float t) { float c = cos(t), s = sin(t); return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z); }
vec3 appleWarp(vec3 v) {
  float r = length(v.xz);
  if (r < 1e-5) return v;
  float a = atan(v.z, v.x);
  float lower = smoothstep(0.05, 0.38, -v.y);
  float k = 1.0 + 0.045 * cos(5.0 * a + 0.3) * lower;
  k *= 1.0 + 0.035 * sin(a + 0.7) * (0.6 + v.y);
  k *= 1.0 + 0.012 * cos(3.0 * a - 1.1);
  vec3 o = vec3(v.x * k, v.y, v.z * k);
  o.y += 0.018 * cos(5.0 * a + 0.3) * lower * (v.y < 0.0 ? -1.0 : 0.0);
  return o;
}`;
/** begin_vertex for a wedge: wedge-local → apple space (by aAng) → warp → back. Sets vec3 wAP (apple space). */
export const WEDGE_BEGIN = /* glsl */ `
vec3 wAP = appleWarp(rotA(position, aAng));
vec3 transformed = rotA(wAP, -aAng);`;

/** Skin material factory: each call has its own uniforms but shares one GPU program.
 *  opts.wedge: the shader warps a plain-lathe wedge (attribute aAng) into the apple's shape. */
export function createSkinMaterial(opts = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.46, metalness: 0,
    sheen: 0.35, sheenRoughness: 0.55, sheenColor: new THREE.Color('#fff4d8'),
    clearcoat: 0.28, clearcoatRoughness: 0.38,
    side: opts.side ?? THREE.FrontSide,
    ...opts.params,
  });
  const u = skinUniforms();
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAPos;\nvarying vec3 vAWorld;' + (opts.wedge ? WEDGE_GLSL : ''))
      .replace('#include <project_vertex>', `#include <project_vertex>\nvAPos = ${opts.wedge ? 'wAP' : 'position'};\nvAWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    if (opts.wedge) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', WEDGE_BEGIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vAPos; varying vec3 vAWorld;
uniform float uRipeness, uSpeckle, uDissolve, uScanY, uGlow, uDoppler, uOpacity, uGalaxy, uCMB, uFlat, uCrack, uTime;
uniform vec3 uRipeA, uRipeB, uRipeC, uRipeD, uDissolveColor, uGlowColor, uFlatColor;
${NOISE}
vec3 ripeRamp(float r){
  r = clamp(r, 0.0, 1.0);
  vec3 c = mix(uRipeA, uRipeB, smoothstep(0.0, 0.35, r));
  c = mix(c, uRipeC, smoothstep(0.35, 0.65, r));
  return mix(c, uRipeD, smoothstep(0.65, 1.0, r));
}
vec3 cmbMap(float v){
  vec3 a = vec3(0.02,0.05,0.35), b = vec3(0.1,0.55,0.95), c = vec3(0.95,0.9,0.4), d = vec3(0.9,0.2,0.05);
  v = clamp(v*0.5+0.5, 0.0, 1.0);
  return v < 0.33 ? mix(a,b,v/0.33) : v < 0.66 ? mix(b,c,(v-0.33)/0.33) : mix(c,d,(v-0.66)/0.34);
}
float gSpeck; float gEdge;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (vAWorld.y > uScanY) discard;
float dn = fbm3(vAPos * 4.2) * 0.5 + 0.5;
if (uDissolve > 0.0 && dn < uDissolve * 1.15 - 0.05) discard;
gEdge = uDissolve > 0.0 ? 1.0 - smoothstep(0.0, 0.07, dn - (uDissolve * 1.15 - 0.05)) : 0.0;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 n = normalize(vAPos + vec3(0.0, 0.0001, 0.0));
  vec2 xz = normalize(vAPos.xz + 1e-5);
  float side = dot(xz, normalize(vec2(0.75, 0.66))) * 0.5 + 0.5;
  float streak = snoise(vec3(xz * 6.0, vAPos.y * 0.9)) * 0.5 + 0.5;
  float blush = clamp(side * 0.75 + streak * 0.45 - 0.2, 0.0, 1.0);
  float nearStem = smoothstep(0.12, 0.33, vAPos.y) * smoothstep(0.32, 0.1, length(vAPos.xz));
  float mottle = fbm3(vAPos * 6.0) * 0.08;
  float r = uRipeness + (blush - 0.45) * 0.5 * smoothstep(0.08, 0.55, uRipeness) * (1.0 - smoothstep(0.85, 1.0, uRipeness) * 0.6) - nearStem * 0.22 + mottle;
  vec3 skin = ripeRamp(r);
  // lenticels: pale specks that show more as the apple ripens
  vec2 w = worley(vAPos * 30.0);
  gSpeck = (1.0 - smoothstep(0.06, 0.15, w.x)) * step(0.35, w.y);
  float sp = gSpeck * mix(0.18, 0.75, uRipeness) * uSpeckle;
  skin = mix(skin, mix(vec3(0.85, 0.86, 0.6), vec3(0.95, 0.78, 0.45), uRipeness), sp);
  skin = mix(skin, cmbMap(fbm3(vAPos * 7.0 + 3.0) * 1.6), uCMB);
  skin = mix(skin, uFlatColor, uFlat);
  diffuseColor.rgb = skin;
  diffuseColor.a *= uOpacity;
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += uGlowColor * uGlow;
totalEmissiveRadiance += uDissolveColor * gEdge * 3.0;
{
  float tw = 0.6 + 0.4 * sin(uTime * 2.0 + vAPos.x * 40.0 + vAPos.y * 31.0);
  vec3 gc = mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.75, 0.5), fract(vAPos.z * 17.0));
  totalEmissiveRadiance += gc * gSpeck * uGalaxy * 2.6 * tw;
}
// finale: gold seams along the ten meridians the apple will break on, growing up from the calyx
if (uCrack > 0.0) {
  vec3 p = vAPos;
  float seg = 0.6283185;                                  // 36°
  float a = atan(p.z, p.x) - 0.3141593 + snoise(p * 7.0) * 0.05 + snoise(p * 19.0) * 0.015;
  float d = abs(a - seg * floor(a / seg + 0.5)) * length(p.xz);   // arc distance to the nearest seam
  float reach = acos(clamp(dot(normalize(p + vec3(0.0, 1e-4, 0.0)), vec3(0.0, -1.0, 0.0)), -1.0, 1.0)) / 3.1415927;
  float front = uCrack * 1.3 - reach + snoise(p * 5.0) * 0.05;
  float w = mix(0.003, 0.012, smoothstep(0.0, 0.45, front));
  float line = (1.0 - smoothstep(w * 0.35, w, d)) * smoothstep(0.0, 0.05, front);
  float br = (1.0 - smoothstep(0.0, 0.012, abs(snoise(p * 11.0 + 4.0)))) * (1.0 - smoothstep(0.015, 0.06, d)) * smoothstep(0.12, 0.45, front);
  float c = max(line, br * 0.55);
  totalEmissiveRadiance += vec3(1.0, 0.72, 0.3) * c * 4.0;
  diffuseColor.rgb *= 1.0 - 0.6 * c;
}`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
{
  float l = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
  vec3 blue = l * vec3(0.35, 0.65, 1.8);
  vec3 red = l * vec3(1.9, 0.45, 0.25);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, blue, clamp(uDoppler, 0.0, 1.0));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, red, clamp(-uDoppler, 0.0, 1.0));
}`);
  };
  m.customProgramCacheKey = () => (opts.wedge ? 'apple-skin-v2-wedge' : 'apple-skin-v2');
  return m;
}

/** X-ray look: transmission ~ exp(-mu * path); denser tissue reads brighter, like film. */
export function createXrayMaterial(mu, tint = '#CFF4FF') {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uMu: { value: mu }, uTint: { value: lin(tint) }, uAmt: { value: 0 }, uScanY: { value: 1e5 } },
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV; varying float vWY;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWY = wp.y;
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform float uMu, uAmt, uScanY; uniform vec3 uTint;
      varying vec3 vN; varying vec3 vV; varying float vWY;
      void main(){
        if (vWY < uScanY) discard;
        float path = 0.06 / max(abs(dot(normalize(vN), normalize(vV))), 0.08);
        float a = 1.0 - exp(-uMu * path);
        gl_FragColor = vec4(uTint * a * uAmt, 1.0);
      }`,
  });
}

/* ------------------------------------------------------------------ the apple */

export function createApple() {
  const geo = { skin: skinGeometry(), stem: stemGeometry(), leaf: leafGeometry(), ...interiorGeometries() };
  for (const k in geo) geo[k].userData.shared = true;

  const skinMat = createSkinMaterial();
  const stemMat = new THREE.MeshStandardMaterial({ color: '#5A3B22', roughness: 0.8 });
  const leafMat = new THREE.MeshPhysicalMaterial({ color: '#4E8A2E', roughness: 0.55, sheen: 0.3, side: THREE.DoubleSide });
  const fleshMat = new THREE.MeshStandardMaterial({ color: '#F3E9BF', roughness: 0.75 });
  const coreMat = new THREE.MeshStandardMaterial({ color: '#E6D59A', roughness: 0.8, transparent: true, opacity: 0.9 });
  const pocketMat = new THREE.MeshStandardMaterial({ color: '#D9C88E', roughness: 0.6, side: THREE.DoubleSide });
  const seedMat = new THREE.MeshPhysicalMaterial({ color: '#3B2414', roughness: 0.3, clearcoat: 0.6 });
  const channelMat = new THREE.MeshStandardMaterial({ color: '#C8B57A', roughness: 0.8, side: THREE.DoubleSide });

  const root = new THREE.Group(); root.name = 'apple';
  const stretch = new THREE.Group();
  const unstretch = new THREE.Group();
  const whirl = new THREE.Group();  // pointer spin, world frame, layered on everything below (core/whirl.js)
  const orient = new THREE.Group(); // chapter-given orientation (e.g. fission halves aligned)
  const tumble = new THREE.Group();
  root.add(stretch); stretch.add(unstretch); unstretch.add(whirl); whirl.add(orient); orient.add(tumble);

  const body = new THREE.Group();
  tumble.add(body);
  const skin = new THREE.Mesh(geo.skin, skinMat); skin.name = 'skin';
  const stem = new THREE.Mesh(geo.stem, stemMat);
  const leaf = new THREE.Mesh(geo.leaf, leafMat);
  leaf.position.set(0.03, 0.4, 0.012);
  leaf.rotation.set(0.3, 0.6, -1.05);
  body.add(skin, stem, leaf);

  // Interior: hidden until a chapter reveals it (X-ray, fission cut).
  const interior = new THREE.Group(); interior.visible = false; interior.name = 'interior';
  const coreMesh = new THREE.Mesh(geo.core, coreMat);
  interior.add(coreMesh);
  const pockets = [], seeds = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const pk = new THREE.Mesh(geo.pocket, pocketMat);
    pk.position.set(Math.cos(a) * 0.085, 0.0, Math.sin(a) * 0.085);
    pk.rotation.y = -a;
    interior.add(pk); pockets.push(pk);
    for (let j = 0; j < 2; j++) {
      const sd = new THREE.Mesh(geo.seed, seedMat);
      sd.position.set(Math.cos(a + (j - 0.5) * 0.22) * 0.088, (j - 0.5) * 0.06, Math.sin(a + (j - 0.5) * 0.22) * 0.088);
      sd.rotation.set(0, -a, (j - 0.5) * 0.4);
      interior.add(sd); seeds.push(sd);
    }
  }
  interior.add(new THREE.Mesh(geo.channel, channelMat), new THREE.Mesh(geo.calyx, channelMat));
  body.add(interior);

  // X-ray twin: same geometry, additive film-like materials, drawn on top.
  const xray = new THREE.Group(); xray.visible = false; xray.name = 'xray';
  const xm = {
    skin: createXrayMaterial(1.2, '#BFEFFF'),
    flesh: createXrayMaterial(0.35, '#7FB8D0'),
    core: createXrayMaterial(2.6, '#E6FBFF'),
    seed: createXrayMaterial(9.0, '#FFFFFF'),
    channel: createXrayMaterial(-1.2, '#000000'),
  };
  const xs = new THREE.Mesh(geo.skin, xm.skin);
  const xf = new THREE.Mesh(geo.skin, xm.flesh); xf.scale.setScalar(0.92);
  const xc = new THREE.Mesh(geo.core, xm.core);
  xray.add(xs, xf, xc, new THREE.Mesh(geo.stem, xm.core));
  for (const pk of pockets) { const m = new THREE.Mesh(geo.pocket, xm.core); m.position.copy(pk.position); m.rotation.copy(pk.rotation); xray.add(m); }
  for (const sd of seeds) { const m = new THREE.Mesh(geo.seed, xm.seed); m.position.copy(sd.position); m.rotation.copy(sd.rotation); xray.add(m); }
  const xch = new THREE.Mesh(geo.channel, createXrayMaterial(1.5, '#8AB6C8'));
  xray.add(xch);
  xray.renderOrder = 10;
  xray.traverse((o) => { o.renderOrder = 10; });
  body.add(xray);

  const u = skinMat.userData.u;
  const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0);

  const api = {
    root, body, skin, stem, leaf, interior, xray, xm, geo, u, tumble, orient, whirl,
    materials: { skin: skinMat, stem: stemMat, leaf: leafMat, flesh: fleshMat, core: coreMat, seed: seedMat, pocket: pocketMat },
    /** Apply one frame of overrides (state.apple). */
    apply(a, time) {
      root.position.copy(a.pos);
      root.visible = a.visible;
      // stretch along an arbitrary axis: M = R S R^-1
      _q.setFromUnitVectors(_y, a.stretchAxis);
      stretch.quaternion.copy(_q);
      const s = a.scale;
      const along = a.stretch * a.squash;
      const across = 1 / Math.sqrt(Math.max(0.05, a.squash)) * a.across;
      stretch.scale.set(s * across, s * along, s * across);
      _qi.copy(_q).invert();
      unstretch.quaternion.copy(_qi);
      orient.quaternion.copy(a.quat);
      tumble.quaternion.copy(a.tumble);
      for (const k in a.u) if (u[k]) {
        const v = a.u[k];
        if (typeof v === 'number') u[k].value = v; else u[k].value.copy(v);
      }
      u.uTime.value = time;
      const transparent = a.u.uOpacity < 0.999;
      if (skinMat.transparent !== transparent) { skinMat.transparent = transparent; skinMat.depthWrite = !transparent; skinMat.needsUpdate = true; }
      const xr = a.xray;
      xray.visible = xr > 0.001;
      if (xray.visible) {
        for (const k in xm) { xm[k].uniforms.uAmt.value = xr; xm[k].uniforms.uScanY.value = a.u.uScanY < 1e4 ? a.u.uScanY : -1e5; }
        xch.material.uniforms.uAmt.value = xr; xch.material.uniforms.uScanY.value = xm.skin.uniforms.uScanY.value;
      }
      interior.visible = a.interior;
      stem.visible = leaf.visible = a.stem;
      leaf.rotation.z = -1.05 + Math.sin(time * 1.7) * 0.06 + a.leafFlutter;
    },
  };
  return api;
}

/** A lightweight copy for ghosts, twins and lensed images: shared geometry, own skin uniforms. */
export function createGhost(apple, { stem = true } = {}) {
  const mat = createSkinMaterial();
  const g = new THREE.Group();
  const inner = new THREE.Group();
  g.add(inner);
  inner.add(new THREE.Mesh(apple.geo.skin, mat));
  if (stem) {
    inner.add(new THREE.Mesh(apple.geo.stem, apple.materials.stem));
    const lf = new THREE.Mesh(apple.geo.leaf, apple.materials.leaf);
    lf.position.set(0.03, 0.4, 0.012); lf.rotation.set(0.3, 0.6, -1.05);
    inner.add(lf);
  }
  g.userData.u = mat.userData.u;
  g.userData.inner = inner;
  g.userData.mat = mat;
  g.userData.setOpacity = (o) => {
    mat.userData.u.uOpacity.value = o;
    const t = o < 0.999;
    if (mat.transparent !== t) { mat.transparent = t; mat.depthWrite = !t; mat.needsUpdate = true; }
    g.visible = o > 0.002;
  };
  return g;
}
