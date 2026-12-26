// Chapter 6, Special Relativity. Signature moment: the twin apples.
// The apple splits in two. One twin stays home; the other (the apple we follow) leaves at 0.99c,
// squashed along its motion to L₀/γ and red-shifted as it recedes, then comes back blue-shifted.
// Clocks on the split readout run at different rates: 14.2 years pass at home and 2.0 aboard
// (γ = 7.09), so the home twin comes out much riper than the traveller.
// Behind them: the traveller's sky (the whole sky flattened onto the screen; stars crowd towards
// the direction of travel by aberration and are coloured by their Doppler factor), long light
// trails while the traveller moves, and a faint spacetime diagram of the trip.
//
// Try it: the "Speed" slider sets β from 0.50c to 0.999c on a log scale in (1 − β), also under
// reduced motion. γ, the clocks (2.0 years aboard, 2.0·γ at home), the squash to L₀/γ, the ripening,
// the sky's aberration, the Doppler colours and the diagram's worldline all follow it; the readout
// adds the turnaround distance βγ light-years (1 year aboard each way) and the Doppler factor
// √((1+β)/(1−β)).
import { seg, sstep, ease, clamp, lerp, win, rng, TAU } from '../../core/util.js';
import { camFrame, camFollow, createTags, cue } from '../common.js';

const BETA = 0.99;                                  // the authored speed (and the slider's default)
const TAU_TRIP = 2.0;                               // proper time aboard (years); home sees TAU_TRIP·γ
// the slider: position p in 0…100 → 1 − β = 0.5·0.002^(p/100), rounded to 2 significant figures
// (p 0 → 0.50c, p 63 → 0.99c, p 100 → 0.999c)
const P_DEF = 63;
const betaOf = (p) => { const m = 0.5 * Math.pow(0.002, clamp(p, 0, 100) / 100), e = Math.pow(10, Math.floor(Math.log10(m)) - 1); return 1 - Math.round(m / e) * e; };
const fmtB = (b) => { let x = b.toFixed(4).replace(/0+$/, ''); if (x.split('.')[1].length < 2) x = b.toFixed(2); return x; };
const DOP0 = Math.log(Math.sqrt((1 + BETA) / (1 - BETA)));   // the Doppler colour strength is authored for 0.99c
const Y_H = -8.4;
const T_SPLIT = 0.2, T_GO = 0.27, T_FAR = 0.37, T_BACK = 0.45, T_HOMEY = 0.55;
const DX = 9;                                       // how far off-screen the traveller goes
const T_TURN = (T_GO + T_HOMEY) / 2;                // halfway in home time: the turnaround on the diagram

// ── the traveller's sky ──
// Each star keeps a rest direction d. Moving at β along ±x, a star at angle θ from the motion is
// seen at θ' with cos θ' = (cos θ + β)/(1 + β cos θ), with Doppler factor D = 1/(γ(1 − β cos θ')).
// The whole sky is drawn flattened (longitude about the view axis across, latitude up), so the
// crowding ahead and the thinning behind both stay on screen.
const SKY_VERT = /* glsl */ `
attribute float aMag;
attribute float aSeed;
uniform float uB, uDir, uOp, uTime, uPx;
varying vec3 vCol;
varying float vA;
const float PI = 3.14159265;
void main(){
  vec3 d = normalize(position);
  vec3 ax = vec3(uDir, 0.0, 0.0);
  float c = dot(d, ax);
  float cp = (c + uB) / (1.0 + uB * c);
  vec3 perp = d - c * ax;
  float pl = length(perp);
  vec3 pn = pl > 1e-5 ? perp / pl : vec3(0.0, 1.0, 0.0);
  vec3 dp = cp * ax + sqrt(max(0.0, 1.0 - cp * cp)) * pn;
  float g = inversesqrt(max(1e-4, 1.0 - uB * uB));
  float D = 1.0 / (g * (1.0 - uB * cp));
  float lon = atan(dp.x, -dp.z), lat = asin(clamp(dp.y, -1.0, 1.0));
  gl_Position = vec4(lon / (0.62 * PI), lat / (0.5 * PI), 0.9998, 1.0);
  float lg = clamp(log2(D) / 2.4, -1.0, 1.0);
  vec3 white = vec3(0.9, 0.92, 1.0), warm = vec3(1.0, 0.24, 0.16), cool = vec3(0.22, 0.48, 1.0);
  vCol = lg < 0.0 ? mix(white, warm, -lg) : mix(white, cool, lg);
  float tw = 0.82 + 0.18 * sin(uTime * (1.1 + 2.2 * aSeed) + aSeed * 40.0);
  vA = uOp * (0.22 + 1.2 * aMag) * tw * clamp(D * D, 0.05, 6.0);   // brightness follows D, as a guide
  gl_PointSize = uPx * (1.2 + 2.6 * aMag) * clamp(sqrt(D), 0.7, 2.0);
}`;
const SKY_FRAG = /* glsl */ `
varying vec3 vCol;
varying float vA;
void main(){
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r);
  gl_FragColor = vec4(vCol * vA * a * a, 1.0);
}`;

// ── light trails: streaks of the world rushing past while the traveller moves ──
const TRAIL_VERT = /* glsl */ `
attribute vec4 aT;     // phase, depth z, height y, speed
attribute vec2 aC;     // colour index, length
uniform float uAcc, uLen, uSpan, uCx, uCy, uM;
uniform vec3 uC0, uC1, uC2;
varying vec2 vUv;
varying vec3 vCol;
void main(){
  float along = position.x + 0.5;                                  // 0 tail … 1 head
  float xh = uCx + uSpan * (fract(aT.x - uAcc * aT.w) - 0.5) * uM;  // the head, streaming against the motion
  float len = uLen * aC.y;
  vec3 p = vec3(xh - uM * len * (1.0 - along), uCy + aT.z + position.y * (0.016 + 0.01 * aC.y), aT.y);
  vUv = vec2(along, position.y + 0.5);
  vCol = aC.x < 0.5 ? uC0 : aC.x < 1.5 ? uC1 : uC2;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
}`;
const TRAIL_FRAG = /* glsl */ `
uniform float uOp;
varying vec2 vUv;
varying vec3 vCol;
void main(){
  float u = clamp(vUv.x, 0.0, 1.0);   // MSAA can extrapolate uv past the edge; pow of a negative is NaN
  float a = pow(u, 2.4) * max(0.0, 1.0 - abs(vUv.y - 0.5) * 2.0);
  gl_FragColor = vec4(vCol * a * uOp * (0.6 + 1.4 * pow(u, 12.0)), 1.0);
}`;

// ── the spacetime diagram: ribbons in diagram units (x across, ct up) ──
const MK_VERT = /* glsl */ `
attribute vec2 aBase;
attribute vec2 aOff;
attribute vec4 aCol;
attribute float aKind;     // 0 grid, 1 light cone, 2 home, 3 traveller
uniform float uXs, uTv;
varying vec4 vCol;
varying float vKind, vCt, vX;
void main(){
  vec2 b = aBase;
  if (aKind < 0.5) b.x *= uXs;
  if (aKind > 2.5) b.x *= uTv;     // the traveller's worldline, drawn for 0.99c, at the slider's β
  vec2 p = b + aOff;
  vCol = aCol; vKind = aKind; vCt = b.y; vX = b.x;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 0.0, 1.0);
}`;
const MK_FRAG = /* glsl */ `
uniform float uOp, uNow, uW;
varying vec4 vCol;
varying float vKind, vCt, vX;
void main(){
  if (abs(vX) > uW) discard;
  if (vKind > 1.5 && vCt > uNow) discard;
  float edge = smoothstep(uW, uW - 0.3, abs(vX));
  gl_FragColor = vec4(vCol.rgb * vCol.a * uOp * edge, 1.0);
}`;

export default {
  create(ctx) {
    const { THREE, mobile, oy } = ctx;
    const group = new THREE.Group();
    const disposables = [];
    const keep = (...xs) => { disposables.push(...xs); return xs[0]; };

    const SEP = mobile ? 0.62 : 0.78;
    const XC = mobile ? 1.05 : 1.55;                     // the stretch of the crossing we watch
    const twin = ctx.ghost({ stem: true });
    twin.userData.setOpacity(0);
    group.add(twin);

    // a short additive streak behind the traveller, coloured by the Doppler shift
    const trailMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color() }, uOp: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uColor; uniform float uOp; varying vec2 vUv;
        void main(){ float a = pow(clamp(vUv.x, 0.0, 1.0), 2.2) * max(0.0, 1.0 - abs(vUv.y - 0.5) * 2.0); gl_FragColor = vec4(uColor * a * uOp, 1.0); }`,
    }));
    const trail = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 0.5)), trailMat);
    trail.visible = false;
    group.add(trail);

    // the traveller's sky
    const NS = mobile ? 700 : 1500;
    const rnd = rng(606);
    const sDir = new Float32Array(NS * 3), sMag = new Float32Array(NS), sSeed = new Float32Array(NS);
    for (let i = 0; i < NS; i++) {
      const z = rnd() * 2 - 1, ph = rnd() * TAU, r = Math.sqrt(1 - z * z);
      sDir[i * 3] = r * Math.cos(ph); sDir[i * 3 + 1] = z; sDir[i * 3 + 2] = r * Math.sin(ph);
      sMag[i] = Math.pow(rnd(), 3.2);
      sSeed[i] = rnd();
    }
    const skyGeo = keep(new THREE.BufferGeometry());
    skyGeo.setAttribute('position', new THREE.BufferAttribute(sDir, 3));
    skyGeo.setAttribute('aMag', new THREE.BufferAttribute(sMag, 1));
    skyGeo.setAttribute('aSeed', new THREE.BufferAttribute(sSeed, 1));
    const skyMat = keep(new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uB: { value: 0 }, uDir: { value: 1 }, uOp: { value: 0 }, uTime: { value: 0 }, uPx: { value: 1 } },
    }));
    const sky = new THREE.Points(skyGeo, skyMat);
    sky.frustumCulled = false;
    sky.renderOrder = -900;
    group.add(sky);

    // light trails, one instanced draw
    const NT = mobile ? 48 : 110;
    const trGeo = keep(new THREE.InstancedBufferGeometry());
    const base = keep(new THREE.PlaneGeometry(1, 1));
    trGeo.index = base.index;
    trGeo.setAttribute('position', base.getAttribute('position'));
    trGeo.setAttribute('uv', base.getAttribute('uv'));
    const aT = new Float32Array(NT * 4), aC = new Float32Array(NT * 2);
    for (let i = 0; i < NT; i++) {
      aT[i * 4] = rnd(); aT[i * 4 + 1] = -1.2 - rnd() * 7; aT[i * 4 + 2] = (rnd() - 0.5) * 8.5; aT[i * 4 + 3] = 0.6 + rnd() * 0.9;
      aC[i * 2] = Math.floor(rnd() * 3); aC[i * 2 + 1] = 0.5 + rnd();
    }
    trGeo.setAttribute('aT', new THREE.InstancedBufferAttribute(aT, 4));
    trGeo.setAttribute('aC', new THREE.InstancedBufferAttribute(aC, 2));
    trGeo.instanceCount = NT;
    const streakMat = keep(new THREE.ShaderMaterial({
      vertexShader: TRAIL_VERT, fragmentShader: TRAIL_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uAcc: { value: 0 }, uLen: { value: 1 }, uSpan: { value: 38 }, uCx: { value: 0 }, uCy: { value: Y_H }, uM: { value: -1 }, uOp: { value: 0 },
        uC0: { value: new THREE.Color('#3BA0FF') }, uC1: { value: new THREE.Color('#F2B33D') }, uC2: { value: new THREE.Color('#8B3DFF') },
      },
    }));
    const streaks = new THREE.Mesh(trGeo, streakMat);
    streaks.frustumCulled = false;
    streaks.renderOrder = -800;
    streaks.visible = false;
    group.add(streaks);
    let acc = 0;

    // the spacetime diagram: home goes straight up the time axis; the traveller goes out and back
    // just inside the 45° light cone (at 0.99c its worldline nearly lies on it)
    const MH = 3.0, MW = 2.3, GS = 0.36;
    const mk = { base: [], off: [], col: [], kind: [], idx: [] };
    const ribbon = (x0, y0, x1, y1, w, c, a, kind) => {
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w * 0.5, ny = (dx / l) * w * 0.5;
      const n = mk.kind.length;
      for (const [bx, by, sg] of [[x0, y0, 1], [x0, y0, -1], [x1, y1, 1], [x1, y1, -1]]) {
        mk.base.push(bx, by); mk.off.push(nx * sg, ny * sg); mk.col.push(c.r, c.g, c.b, a); mk.kind.push(kind);
      }
      mk.idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    };
    const cGrid = new THREE.Color('#8C8FB8'), cCone = new THREE.Color('#8B3DFF'), kHome = new THREE.Color('#F2B33D'), kTrav = new THREE.Color('#3BA0FF');
    for (let i = -64; i <= 64; i++) ribbon(i * GS, 0, i * GS, MH, 0.007, cGrid, 0.45, 0);
    for (let j = 0; j * GS <= MH + 1e-3; j++) ribbon(-64 * GS, j * GS, 64 * GS, j * GS, 0.007, cGrid, 0.45, 0);
    ribbon(0, 0, -MH, MH, 0.014, cCone, 1, 1);
    ribbon(0, 0, MH, MH, 0.014, cCone, 1, 1);
    ribbon(0, 0, 0, MH, 0.022, kHome, 1, 2);
    ribbon(0, 0, BETA * MH / 2, MH / 2, 0.022, kTrav, 1, 3);
    ribbon(BETA * MH / 2, MH / 2, 0, MH, 0.022, kTrav, 1, 3);
    const mkGeo = keep(new THREE.BufferGeometry());
    mkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mk.kind.length * 3), 3));
    mkGeo.setAttribute('aBase', new THREE.BufferAttribute(new Float32Array(mk.base), 2));
    mkGeo.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(mk.off), 2));
    mkGeo.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(mk.col), 4));
    mkGeo.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(mk.kind), 1));
    mkGeo.setIndex(mk.idx);
    const mkMat = keep(new THREE.ShaderMaterial({
      vertexShader: MK_VERT, fragmentShader: MK_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uXs: { value: 1 }, uTv: { value: 1 }, uOp: { value: 0 }, uNow: { value: 0 }, uW: { value: MW } },
    }));
    const diagram = new THREE.Group();
    const mkMesh = new THREE.Mesh(mkGeo, mkMat);
    mkMesh.frustumCulled = false;
    mkMesh.renderOrder = -850;
    const dotGeo = keep(new THREE.CircleGeometry(0.05, 20));
    const dotHomeMat = keep(new THREE.MeshBasicMaterial({ color: kHome, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const dotTravMat = keep(new THREE.MeshBasicMaterial({ color: kTrav, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const dotHome = new THREE.Mesh(dotGeo, dotHomeMat), dotTrav = new THREE.Mesh(dotGeo, dotTravMat);
    dotHome.renderOrder = dotTrav.renderOrder = -849;
    diagram.add(mkMesh, dotHome, dotTrav);
    diagram.position.set(mobile ? 0 : -0.35, Y_H - 1.55, -3.4);
    group.add(diagram);

    // ── the split readout: two clocks ──
    const ro = document.createElement('div');
    ro.className = 'twins';
    ro.setAttribute('aria-hidden', 'true');
    const face = (cls) => `<svg viewBox="-22 -22 44 44" class="twins__clock"><circle r="19"/>${Array.from({ length: 12 }, (_, i) => `<line x1="0" y1="-15.5" x2="0" y2="-18" transform="rotate(${i * 30})"/>`).join('')}<line class="${cls}" x1="0" y1="2" x2="0" y2="-14"/></svg>`;
    ro.innerHTML = `
      <div class="twins__col"><span class="twins__who">home</span>${face('twins__hand')}<b class="twins__yr">0.0</b><span class="twins__unit">years</span><i class="twins__ripe"><i></i></i></div>
      <div class="twins__col twins__col--trav"><span class="twins__who">traveller · <span class="twins__b">0.99</span>c</span>${face('twins__hand')}<b class="twins__yr">0.0</b><span class="twins__unit">years</span><i class="twins__ripe"><i></i></i></div>
      <span class="twins__foot"><span class="twins__g"></span><small class="twins__far"></small><small class="twins__sky">behind: the traveller's whole sky, flattened. Stars crowd ahead and turn blue; colours are a guide.</small></span>`;
    ro.style.opacity = '0';
    ctx.hud.append(ro);
    const hands = ro.querySelectorAll('.twins__hand'), yrs = ro.querySelectorAll('.twins__yr'), ripes = ro.querySelectorAll('.twins__ripe > i');
    const roB = ro.querySelector('.twins__b'), roG = ro.querySelector('.twins__g'), roFar = ro.querySelector('.twins__far');
    let lastRo = -1, lastH = -1, lastHr = -1, lastTr = -1;

    const tags = createTags(ctx);
    const tHome = tags.add('home', 'tag');
    const tTrav = tags.add('traveller', 'tag');
    const tGo = tags.add('', 'tag tag--pill tag--wrap');
    const tBack = tags.add('coming back: blue-shifted', 'tag tag--pill');
    const tSlow = tags.add('motion shown slowed down', 'tag tag--note');
    const tHy = tags.add('', 'tag tag--pill');
    const tTy = tags.add(`${TAU_TRIP.toFixed(1)} years aboard`, 'tag tag--pill');
    const tSame = tags.add('only the traveller turned round, so only the traveller is younger', 'tag tag--pill tag--wrap');
    const tDiag = tags.add('spacetime diagram: time runs up, light at 45°', 'tag tag--note');

    const cSplit = cue(T_SPLIT + 0.01, () => ctx.sound.play('chime'));
    const cGo = cue(T_GO + 0.005, () => ctx.sound.play('whoosh'));
    const cBack = cue(T_BACK + 0.04, () => ctx.sound.play('whoosh'));
    const cHome = cue(T_HOMEY, () => ctx.sound.play('thud'));

    const wp = new THREE.Vector3(), tgt = new THREE.Vector3(), off = new THREE.Vector3();
    const tA = new THREE.Vector3(), oA = new THREE.Vector3(), tB = new THREE.Vector3(), oB = new THREE.Vector3();
    const red = new THREE.Color('#FF4A3A'), blue = new THREE.Color('#5A8CFF'), white = new THREE.Color('#E8ECFF');

    // ── the speed: everything that depends on β reads these ──
    let beta = BETA, gamma = 1, homeYrs = 0, dopK = 1, stretchV = 1, dopV = 0;
    let curT = 0, isActive = false, now = 0, jumpUntil = 0, slider = null;
    function applyBeta(b) {
      beta = b; gamma = 1 / Math.sqrt(1 - b * b); homeYrs = TAU_TRIP * gamma;
      const D = Math.sqrt((1 + b) / (1 - b));
      dopK = Math.log(D) / DOP0;
      const bs = fmtB(b), G = gamma.toFixed(2), Dx = D < 10 ? D.toFixed(2) : D.toFixed(1);
      roB.textContent = bs;
      roG.textContent = mobile ? `γ = ${G} \u00b7 moving clock ${gamma.toFixed(1)}× slower` : `γ = ${G} \u00b7 the moving clock runs ${gamma.toFixed(1)}× slower`;
      roFar.innerHTML = `<span>turnaround ${(b * gamma * (TAU_TRIP / 2)).toFixed(1)} light-years from home</span><span>Doppler ÷${Dx} going out, ×${Dx} coming back</span>`;
      const sq = gamma >= 5 ? `1/${Math.round(gamma)}` : `${Math.round(100 / gamma)} %`;
      tGo.text(`${bs}c: squashed to ${sq} of its length, red-shifted as it recedes`);
      tHy.text(`${homeYrs.toFixed(1)} years at home`);
      mkMat.uniforms.uTv.value = b / BETA;
      lastH = -1;
    }
    applyBeta(BETA);
    const W_TRIP = [T_SPLIT, 0.75];
    ctx.controls.hint('Change the traveller’s speed', W_TRIP);
    slider = ctx.controls.slider({
      label: 'Speed', min: 0, max: 100, step: 1, value: P_DEF, allowReduced: true, when: W_TRIP,
      format: (p) => { const b = betaOf(p); return `${fmtB(b)}c \u00b7 γ ${(1 / Math.sqrt(1 - b * b)).toFixed(2)}`; },
      onInput: (p) => {
        applyBeta(betaOf(p));
        // used from outside the trip: land on the trip so the change shows (no motion under reduced motion)
        if (isActive && !ctx.reduced && (curT < 0.23 || curT > 0.72) && now > jumpUntil) { jumpUntil = now + 2.5; ctx.replay(0.48, 0.5, { duration: 0.5, jump: true }); }
      },
    });

    /** Traveller x and speed (as a fraction of 0.99c) over the chapter. */
    const out = { x: 0, b: 0, dir: 0 };
    function traveller(t) {
      if (t < T_SPLIT) { out.x = 0; out.b = 0; out.dir = 0; return out; }
      if (t < T_GO) { out.x = SEP * ease.inOut(seg(t, T_SPLIT, T_GO - 0.02)); out.b = 0; out.dir = 0; return out; }
      if (t < T_BACK) {
        const u = seg(t, T_GO, T_FAR), f = Math.max(0, (u - 0.72) / 0.28);
        out.x = SEP + XC * u + DX * f * f; out.b = sstep(0, 0.12, u); out.dir = 1; return out;
      }
      if (t < T_HOMEY) {
        const u = seg(t, T_BACK, T_HOMEY), f = Math.max(0, (0.28 - u) / 0.28);
        out.x = SEP + XC * (1 - u) + DX * f * f; out.b = 1 - sstep(0.88, 1, u); out.dir = -1; return out;
      }
      out.x = SEP * (1 - ease.inOut(seg(t, 0.76, 0.84))); out.b = 0; out.dir = 0; return out;
    }
    const yOf = (t) => (t < 0.16 ? -t * ctx.H : t < 0.86 ? lerp(-0.16 * ctx.H, Y_H, ease.out(seg(t, 0.16, 0.21))) : lerp(Y_H, -ctx.H, ease.in(seg(t, 0.86, 1))));

    return {
      group,
      qa: {
        setP: (p) => { slider.set?.(p); applyBeta(betaOf(p)); },
        betaOf,
        state: () => ({
          beta, gamma, homeYrs, slider: slider?.value, stretch: stretchV, doppler: dopV, uTv: mkMat.uniforms.uTv.value, uB: skyMat.uniforms.uB.value,
          home: yrs[0].textContent, trav: yrs[1].textContent, who: roB.textContent, foot: roG.textContent, far: roFar.textContent,
          go: tGo.el.textContent, hy: tHy.el.textContent, ro: ro.style.opacity,
        }),
      },
      update(t, s, active, vis) {
        curT = t; isActive = active; now = s.time;
        const tr = traveller(t);
        const y = yOf(t);
        const ripe = s.apple.u.uRipeness;
        const homeAge = seg(t, T_GO, T_HOMEY);           // fraction of the trip done, in home time
        // the home twin
        const twO = clamp(sstep(T_SPLIT, T_SPLIT + 0.03, t) * (1 - sstep(0.73, 0.78, t))) * vis;
        twin.userData.setOpacity(twO);
        const twX = -SEP * ease.inOut(seg(t, T_SPLIT, T_GO - 0.02)) ;
        twin.position.set(twX, y + Math.sin(s.time * 0.9) * 0.01, 0);
        twin.rotation.set(0.15, -0.6 + s.time * 0.05, 0.05);
        twin.userData.u.uRipeness.value = Math.min(1, ripe + 0.36 * homeAge);
        twin.userData.u.uOpacity.value = twO;

        // trail
        trail.visible = tr.b > 0.02 && vis > 0.01;
        if (trail.visible) {
          const len = 2.6 * tr.b;
          trail.scale.set(len, 1, 1);
          trail.position.set(tr.x - tr.dir * (len / 2 + 0.06), y, -0.05);
          trail.rotation.z = tr.dir < 0 ? Math.PI : 0;
          trailMat.uniforms.uColor.value.copy(white).lerp(tr.dir > 0 ? red : blue, Math.min(1, 0.25 + 0.75 * dopK));
          trailMat.uniforms.uOp.value = 0.8 * tr.b * vis;
        }

        // the sky and the trails follow the traveller's speed, which dips to rest at the turnaround
        const bSky = tr.b * (1 - win(t, T_TURN - 0.035, T_TURN - 0.006, T_TURN + 0.006, T_TURN + 0.035));
        const sDirN = t < T_TURN ? 1 : -1;
        const skyU = skyMat.uniforms;
        skyU.uB.value = beta * bSky;
        skyU.uDir.value = sDirN;
        skyU.uOp.value = (0.42 + 0.3 * bSky) * vis * (1 - sstep(0.9, 1, t));
        skyU.uTime.value = ctx.reduced ? 0 : s.time;
        skyU.uPx.value = ctx.renderer.getPixelRatio();
        sky.visible = vis > 0.01;

        const stO = sstep(0.04, 0.3, bSky) * vis;
        streaks.visible = stO > 0.005;
        if (streaks.visible) {
          const su = streakMat.uniforms;
          if (!ctx.reduced) acc += (s.dt * bSky * 26) / su.uSpan.value;
          su.uAcc.value = acc;
          su.uM.value = -sDirN;
          su.uLen.value = 0.5 + 2.8 * bSky;
          su.uCx.value = s.cam.target.x;
          su.uCy.value = Y_H;
          su.uOp.value = 0.6 * stO;
        }

        // the diagram: drawn while the twins are apart, the grid squeezed by 1/γ at speed
        const dO = win(t, 0.22, 0.27, 0.72, 0.78) * vis;
        diagram.visible = dO > 0.005;
        if (diagram.visible) {
          const mu = mkMat.uniforms;
          mu.uOp.value = 0.26 * dO;
          mu.uXs.value = Math.sqrt(1 - (beta * bSky) ** 2);
          const now = homeAge * MH;
          mu.uNow.value = now;
          dotHome.position.set(0, now, 0.001);
          dotTrav.position.set(beta * Math.min(now, MH - now), now, 0.001);
          dotHomeMat.opacity = dotTravMat.opacity = 0.9 * dO;
        }

        if (!active) return;

        // ── the apple: the traveller ──
        const a = s.apple;
        a.pos.set(tr.x, y + oy, 0);
        const g = 1 / Math.sqrt(1 - (beta * tr.b) ** 2);
        a.stretchAxis.set(1, 0, 0);
        a.stretch = stretchV = 1 / g;
        if (tr.b > 0.02) a.tumbleAmt = 0.1;
        a.u.uDoppler = dopV = tr.dir * -tr.b * Math.min(1, 0.85 * dopK);   // receding → red (negative), approaching → blue; stronger with D
        // the traveller keeps the global ripeness (it ages 1/γ as much as home during the trip)
        a.u.uRipeness = Math.min(1, ripe + 0.36 * homeAge / gamma);
        s.fx.bloom = 0.7 + 0.75 * tr.b;
        s.fx.ca = 0.05 + 0.12 * tr.b;
        s.fx.blur.x += 0.003 * bSky * sDirN;                // the directional blur, along the motion

        cSplit(t); cGo(t); cBack(t); cHome(t);

        // ── camera: the pair → push in on the home twin while the traveller is away → the pair ──
        camFollow(s, ctx);
        const w = sstep(0.15, 0.21, t) * (1 - sstep(0.86, 0.95, t));
        const inOn = ease.inOutSine(win(t, 0.35, 0.39, 0.42, 0.46));
        tA.set(mobile ? 0 : 0.55, Y_H + oy + (mobile ? 0.62 - 0.5 * sstep(0.52, 0.58, t) : 0.1), 0); oA.set(0, 0.25, mobile ? 11 : 7.2);
        tB.set(-SEP * 0.5, Y_H + oy + (mobile ? 0.5 : 0.05), 0); oB.set(mobile ? 0.15 : 0.5, 0.2, mobile ? 7.4 : 4.4);
        tgt.copy(tA).lerp(tB, inOn); off.copy(oA).lerp(oB, inOn);
        if (t > 0.86) tgt.y = y + oy, tgt.x = 0;
        camFrame(s, tgt, off, w);

        // ── readout ──
        const o = Math.round(win(t, 0.21, 0.25, 0.7, 0.74) * 100) / 100;
        if (o !== lastRo) { ro.style.opacity = String(o); lastRo = o; }
        if (o > 0) {
          const hy = homeYrs * homeAge, ty = hy / gamma;
          const k = Math.round(hy * 100);
          if (k !== lastH) {
            hands[0].setAttribute('transform', `rotate(${(hy * 360).toFixed(1)})`);
            hands[1].setAttribute('transform', `rotate(${(ty * 360).toFixed(1)})`);
            yrs[0].textContent = hy.toFixed(1); yrs[1].textContent = ty.toFixed(1);
            lastH = k;
          }
          const hr = Math.round(twin.userData.u.uRipeness.value * 100), trr = Math.round(a.u.uRipeness * 100);
          if (hr !== lastHr) { ripes[0].style.transform = `scaleX(${hr / 100})`; lastHr = hr; }
          if (trr !== lastTr) { ripes[1].style.transform = `scaleX(${trr / 100})`; lastTr = trr; }
        }

        // ── tags ──
        const pairO = win(t, 0.23, 0.25, 0.27, 0.29);
        wp.set(twX, y + oy, 0); tHome.show(wp, pairO, 0, mobile ? -60 : -78);
        wp.set(tr.x, y + oy, 0); tTrav.show(wp, pairO, 0, mobile ? -60 : -78);
        const goO = win(t, 0.285, 0.295, 0.33, 0.345), backO = win(t, 0.47, 0.48, 0.515, 0.53);
        if (mobile) wp.set(0.3, y + oy - 0.95, 0); else wp.set(SEP + XC * 0.5, y + oy + 0.8, 0);
        tGo.show(wp, goO); tBack.show(wp, backO);
        // desktop: above the trip's label (below it, it ran into the clocks readout)
        if (mobile) wp.set(0.3, y + oy - 1.45, 0); else wp.set(SEP + XC * 0.5, y + oy + 0.8, 0);
        tSlow.show(wp, Math.max(goO, backO), 0, mobile ? 0 : -42);
        const cmp = win(t, 0.56, 0.59, 0.7, 0.73) * (mobile ? 0 : 1);
        wp.set(-SEP, y + oy, 0); tHy.show(wp, cmp, 0, mobile ? 62 : 80);
        wp.set(SEP, y + oy, 0); tTy.show(wp, cmp, 0, mobile ? 62 : 80);
        wp.set(0, y + oy, 0); tSame.show(wp, win(t, 0.8, 0.83, 0.88, 0.91), 0, mobile ? -80 : -100);
        wp.set(diagram.position.x - MW + 0.1, oy + diagram.position.y + MH + 0.12, diagram.position.z);
        tDiag.show(wp, mobile ? 0 : win(t, 0.3, 0.33, 0.66, 0.7) * 0.9);
      },
      dispose() {
        tags.dispose();
        ro.remove();
        twin.userData.mat.dispose();
        for (const x of disposables) x.dispose?.();
      },
    };
  },
};
