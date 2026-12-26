// The backdrop: one full-screen quad drawn first (renderOrder −1000), owned by core.
//
// Its base is the blended palette background, so the chapter cross-blend is exactly what it was.
// On top of that it adds a few per-chapter styles, each weighted by that chapter's share of the
// current palette blend, so a style fades in and out on the same scroll curve as the colours:
//   X-ray    a radiograph lightbox: a soft cyan-white panel glow behind the apple, film-edge marks
//   Special  a deep blue-violet vertical gradient with slow nebula haze
//   Quantum  faint drifting cyan and magenta two-source interference bands
//   Nuclear  faint bubble-chamber tracks: charged particles curling tighter as they lose energy
//   Thermo   a low ember glow and a few rising sparks
// and one bridge: over the Revolution → Thermo boundary the parchment burns in from the screen
// edges (scorch, char, a glowing ember rim, then the dark ember background), with the front's
// position equal to the blend weight, so it scrubs both ways.
// When no style is active the quad is hidden and the clear colour does the job.
import * as THREE from 'three';
import { NOISE, FULLSCREEN_VERT } from '../fx/glsl.js';

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uBg, uA, uB;
uniform float uBurn, uBurnOn, uWt, uTime, uAspect;
uniform vec4 uW;               // x-ray, special, quantum, nuclear
uniform vec2 uApple;           // the apple on screen, uv (y up)
varying vec2 vUv;
${NOISE}
#define TAU 6.28318530718
float fbmN(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < OCT; i++){ s += a * snoise(p); p *= 2.03; a *= 0.5; } return s; }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h11(float x){ return fract(sin(x * 91.3458) * 47453.5453); }

// rising sparks, two layers of jittered cells
float sparks(vec2 p, float t){
  float acc = 0.0;
  for (int L = 0; L < 2; L++){
    float fl = float(L);
    float sc = mix(9.0, 16.0, fl), sp = mix(0.22, 0.34, fl);
    vec2 q = vec2(p.x * sc + 0.5 * sin(p.y * 4.0 + t * 0.8 + fl * 2.0), p.y * sc - t * sp * sc);
    vec2 id = floor(q), f = fract(q) - 0.5;
    float r = h21(id + fl * 37.0);
    if (r < 0.32){
      vec2 o = vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5;
      float d = length(f - o * 0.6);
      float tw = 0.55 + 0.45 * sin(t * (9.0 + 9.0 * r) + r * 60.0);
      acc += smoothstep(0.075, 0.0, d) * tw * (1.0 - fl * 0.35);
    }
  }
  return acc;
}

// distance to one bubble-chamber track: a log spiral r = R0·e^{−bθ}, θ ∈ [0, θmax], about c,
// starting at angle a0 and turning with sign sg. Returns a dotted, fading line intensity.
float track(vec2 p, vec2 c, float R0, float b, float a0, float sg, float thMax, float seed){
  vec2 d = p - c;
  float r = length(d);
  if (r < 1e-4 || r > R0 * 1.05) return 0.0;
  float phi = sg * (atan(d.y, d.x) - a0);
  phi = mod(phi, TAU);
  float thStar = log(R0 / r) / b;
  float n = floor((thStar - phi) / TAU + 0.5);
  float th = phi + TAU * max(n, 0.0);
  if (th > thMax) return 0.0;
  float rs = R0 * exp(-b * th);
  float dist = abs(r - rs);
  float w = 0.0022 + 0.0016 * exp(-th * 0.25);
  float line = smoothstep(w, 0.0, dist);
  // bubbles: denser and bigger as the particle slows
  float s = th * rs * 210.0 + seed * 13.0;
  float bub = step(0.38, h11(floor(s) + seed)) ;
  return line * (0.35 + 0.65 * bub);
}

vec3 nuclear(vec2 p, float t){
  float acc = 0.0;
  for (int i = 0; i < NTRACK; i++){
    float fi = float(i);
    float per = 9.0 + 5.0 * h11(fi + 0.3);
    float ph = t / per + h11(fi + 4.1);
    float cyc = floor(ph), u = fract(ph);
    float life = smoothstep(0.0, 0.03, u) * pow(1.0 - u, 1.6);   // the chamber flashes, then the track fades
    float sd = fi * 17.0 + cyc * 3.7;
    vec2 start = (vec2(h11(sd + 1.0), h11(sd + 2.0)) - 0.5) * vec2(uAspect, 1.0) * 1.1;
    float R0 = mix(0.22, 0.75, h11(sd + 3.0));
    float b = mix(0.09, 0.26, h11(sd + 4.0));
    float a0 = TAU * h11(sd + 5.0);
    float sg = h11(sd + 6.0) > 0.5 ? 1.0 : -1.0;
    vec2 c = start - R0 * vec2(cos(a0), sin(a0));
    float th = mix(5.0, 14.0, h11(sd + 7.0));
    float tr = track(p, c, R0, b, a0, sg, th, sd);
    // every other track is an electron–positron pair: the partner curls the other way from the same vertex
    if (mod(fi, 2.0) < 0.5){
      vec2 c2 = 2.0 * start - c;
      tr = max(tr, track(p, c2, R0 * 0.8, b * 1.15, a0 + 3.14159265, -sg, th, sd + 9.0));
    }
    acc += tr * life;
  }
  return vec3(0.55, 1.0, 0.62) * acc;
}

void main(){
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * vec2(uAspect, 1.0);     // height units, centred
  float t = uTime;
  vec3 col = uBg;

  // ── Revolution → Thermo: the parchment burns from the edges ──
  if (uBurnOn > 0.5){
    float rect = max(abs(p.x) / (0.5 * uAspect), abs(p.y) / 0.5);
    float rad = length(p / vec2(0.5 * uAspect, 0.5)) * 0.7071;
    float c = mix(rect, rad, 0.35) + 0.17 * fbmN(vec3(p * 2.3, 0.7)) + 0.05 * snoise(vec3(p * 9.0, 1.3));
    float th = mix(1.2, -0.25, uBurn);
    float sd = c - th;                              // > 0: burned
    vec3 scorch = vec3(0.17, 0.075, 0.025);
    vec3 charc = vec3(0.012, 0.007, 0.004);
    vec3 paper = mix(uA, scorch, smoothstep(-0.08, 0.0, sd) * 0.9);
    paper = mix(paper, uA * 0.75, smoothstep(-0.16, -0.08, sd) * (1.0 - smoothstep(-0.08, -0.02, sd)) * 0.3);
    vec3 burnt = mix(charc, uB, smoothstep(0.03, 0.22, sd));
    float flick = 0.65 + 0.35 * snoise(vec3(p * 14.0, t * 1.7));
    burnt += vec3(1.5, 0.42, 0.08) * exp(-max(sd, 0.0) * 26.0) * flick * smoothstep(0.0, 0.006, sd);
    col = mix(paper, burnt, smoothstep(-0.003, 0.003, sd));
    col += vec3(3.2, 1.25, 0.32) * smoothstep(0.012, 0.0, abs(sd - 0.002)) * flick;    // the hot rim
    col += vec3(2.2, 0.8, 0.2) * sparks(p, t) * smoothstep(0.0, 0.06, sd) * (0.35 + 0.65 * exp(-sd * 5.0));
  }

  // ── Thermo: a low ember glow and a few sparks ──
  if (uWt > 0.001){
    float glow = smoothstep(0.75, -0.1, uv.y) * (0.75 + 0.25 * snoise(vec3(p.x * 1.5, t * 0.15, 2.0)));
    col += uWt * (vec3(0.07, 0.018, 0.004) * glow + vec3(1.6, 0.55, 0.14) * sparks(p * 1.1 + 3.0, t * 0.8) * 0.28 * smoothstep(0.9, 0.0, uv.y));
  }

  // ── X-ray: a radiograph lightbox behind the apple ──
  if (uW.x > 0.001){
    vec2 a = (uv - uApple) * vec2(uAspect, 1.0);
    vec2 hs = vec2(0.26, 0.35);
    float rr = 0.025;
    vec2 q = abs(a) - hs + rr;
    float sdb = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rr;
    float fill = smoothstep(0.006, -0.03, sdb);
    float centre = smoothstep(0.0, -0.3, sdb);
    float tubes = 0.9 + 0.1 * cos(a.x * TAU / 0.13);                     // the tubes behind the diffuser
    vec3 lb = vec3(0.52, 0.84, 1.0);
    vec3 box = lb * (fill * (0.028 + 0.03 * centre) * tubes + exp(-max(sdb, 0.0) * 11.0) * 0.014);
    // film-edge marks: sprocket dashes down both long edges, and corner brackets
    float ex = abs(abs(a.x) - (hs.x - 0.024));
    float dash = smoothstep(0.0045, 0.0025, ex) * step(0.5, fract(a.y / 0.034)) * step(abs(a.y), hs.y - 0.03);
    vec2 cq = abs(a) - (hs - 0.012);
    float brk = (smoothstep(0.0022, 0.0, abs(cq.x)) * step(-0.05, cq.y) * step(cq.y, 0.0)
               + smoothstep(0.0022, 0.0, abs(cq.y)) * step(-0.05, cq.x) * step(cq.x, 0.0));
    box += lb * (dash * 0.05 + brk * 0.07) * fill;
    col += uW.x * box;
  }

  // ── Special: a deep blue-violet gradient with nebula haze ──
  if (uW.y > 0.001){
    vec3 g = uBg * mix(0.55, 1.75, smoothstep(-0.05, 1.05, uv.y)) + vec3(0.006, 0.0, 0.012) * smoothstep(0.6, 0.0, uv.y);
    float n1 = fbmN(vec3(p * 1.25 + vec2(t * 0.006, 0.0), t * 0.008));
    float n2 = fbmN(vec3(p * 2.3 - vec2(0.0, t * 0.004), 4.0 + t * 0.006));
    vec3 neb = vec3(0.05, 0.16, 0.6) * smoothstep(0.05, 0.85, n1) * 0.11
             + vec3(0.28, 0.06, 0.62) * smoothstep(0.1, 0.9, n2) * 0.1;
    col += uW.y * (g - uBg + neb);
  }

  // ── Quantum: drifting cyan and magenta interference haze ──
  if (uW.z > 0.001){
    vec2 s1 = vec2(-0.9 * uAspect + 0.25 * sin(t * 0.045), 0.75 + 0.1 * cos(t * 0.03));
    vec2 s2 = s1 + vec2(0.16 + 0.03 * sin(t * 0.07), 0.05);
    vec2 m1 = vec2(0.9 * uAspect + 0.2 * cos(t * 0.038), -0.8 + 0.1 * sin(t * 0.05));
    vec2 m2 = m1 + vec2(-0.05, 0.14 + 0.03 * cos(t * 0.06));
    float bc = 0.5 + 0.5 * cos((length(p - s1) - length(p - s2)) * 70.0 + t * 0.35);
    float bm = 0.5 + 0.5 * cos((length(p - m1) - length(p - m2)) * 64.0 - t * 0.3);
    float haze = smoothstep(-0.35, 0.75, fbmN(vec3(p * 1.1, t * 0.02)));
    col += uW.z * haze * (vec3(0.02, 0.5, 0.6) * bc * bc * 0.05 + vec3(0.55, 0.03, 0.4) * bm * bm * 0.042);
  }

  // ── Nuclear: bubble-chamber tracks ──
  if (uW.w > 0.001){
    col += uW.w * nuclear(p, t) * 0.085;
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

const STYLE = ['xray', 'special', 'quantum', 'nuclear'];

export function createBackdrop({ chapters, mobile, reduced }) {
  const index = (id) => chapters.findIndex((c) => c.id === id);
  const styleK = STYLE.map(index);
  const kThermo = index('thermo'), kRev = index('revolution');
  const lin = (hex) => new THREE.Color(hex);   // THREE.Color(hex) converts sRGB → linear working space
  const mat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: FRAG,
    defines: { OCT: mobile ? 2 : 4, NTRACK: mobile ? 5 : 8 },
    uniforms: {
      uBg: { value: new THREE.Color() },
      uA: { value: lin(chapters[kRev].palette.bg) },
      uB: { value: lin(chapters[kThermo].palette.bg) },
      uBurn: { value: 0 }, uBurnOn: { value: 0 }, uWt: { value: 0 },
      uW: { value: new THREE.Vector4() },
      uTime: { value: 0 }, uAspect: { value: 1 },
      uApple: { value: new THREE.Vector2(0.5, 0.5) },
    },
    depthWrite: false, depthTest: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.name = 'backdrop';
  mesh.visible = false;
  const U = mat.uniforms;
  const wOf = (k, pj, pf) => (k === pj ? 1 - pf : 0) + (k === pj + 1 ? pf : 0);
  const apple = new THREE.Vector2(0.5, 0.5);
  let primed = false;

  return {
    mesh,
    get burn() { return U.uBurn.value; },
    /** Per frame, after the palette mix. pj/pf: the palette blend; bg: the blended colour (linear). */
    update(pj, pf, bg, time, aspect) {
      U.uBg.value.copy(bg);
      U.uTime.value = reduced ? 12 : time;
      U.uAspect.value = aspect;
      const w = U.uW.value;
      w.set(wOf(styleK[0], pj, pf), wOf(styleK[1], pj, pf), wOf(styleK[2], pj, pf), wOf(styleK[3], pj, pf));
      U.uWt.value = wOf(kThermo, pj, pf);
      const burning = pj === kRev && pf > 0.0005 && pf < 0.9995;
      U.uBurnOn.value = burning ? 1 : 0;
      U.uBurn.value = pj === kRev ? pf : pj > kRev ? 1 : 0;
      mesh.visible = burning || U.uWt.value > 0.001 || w.x + w.y + w.z + w.w > 0.001;
    },
    /** The apple's projected position (NDC), smoothed, for the lightbox. */
    setApple(nx, ny, dt) {
      const ux = nx * 0.5 + 0.5, uy = ny * 0.5 + 0.5;
      if (!Number.isFinite(ux) || !Number.isFinite(uy)) return;
      if (!primed) { apple.set(ux, uy); primed = true; }
      const k = 1 - Math.exp(-4 * dt);
      apple.x += (Math.min(1.2, Math.max(-0.2, ux)) - apple.x) * k;
      apple.y += (Math.min(1.2, Math.max(-0.2, uy)) - apple.y) * k;
      U.uApple.value.copy(apple);
    },
  };
}
