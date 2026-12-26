// Chapter 7, Quantum Mechanics. Signature moment: the quantum apple.
// 1. Double slit: the apple dissolves into quanta that arrive at a screen one at a time. Each lands
//    at one random spot, yet together they build two-slit fringes, I ∝ cos²(πdx/λL)·sinc²(πax/λL).
// 2. Superposition: it re-forms as five ghost apples weighted by |ψ|². Hover to look, click or tap to
//    measure; scrolling on measures anyway. The others vanish.
// 3. Tunnelling: it meets a barrier it cannot climb. Most of the wave reflects; e^(−2κL) leaks
//    through, and this time the apple is found on the far side.
// Try it: click or tap a slit (or use the dock's "Slits" toggle) to slide a shutter over it. The hits
// cross-fade to a second set, sampled in advance from the one-slit pattern sinc²(πa(x − xₛ)/λL) centred
// behind the open slit, and the fan becomes a single source. Click again to reopen both.
import { seg, sstep, ease, clamp, lerp, win, rng } from '../../core/util.js';
import { camFrame, camFollow, createTags, cue } from '../common.js';

const Y_A = -7, Y_B = -9, Y_D = -12, Y_G = -16, Y_T = -24, SLAB = 0.5;

export default {
  create(ctx) {
    const { THREE, mobile, oy } = ctx;
    const group = new THREE.Group();
    const disposables = [];
    const keep = (...xs) => { disposables.push(...xs); return xs[0]; };
    const cyan = new THREE.Color('#18F0FF'), pink = new THREE.Color('#FF2BD6');

    // ── 1. double slit ──
    const W = mobile ? 1.35 : 2.6;          // half-width of the screen
    const DSL = mobile ? 0.42 : 0.6;        // slit separation d
    const ASL = DSL * 0.2;                  // slit width a
    const L = Y_B - Y_D;                    // slit-to-screen distance
    const FR = mobile ? 0.27 : 0.4;         // fringe spacing λL/d on screen
    const LAM = FR * DSL / L;               // λ
    const DEPTH = 0.7;                      // half-depth of the screen strip

    const barMat = keep(new THREE.MeshStandardMaterial({ color: '#0D1420', metalness: 0.7, roughness: 0.35, emissive: '#0A3A44', emissiveIntensity: 0.4 }));
    const barrier = new THREE.Group();
    const BH = 0.14, BW = W + 0.4;
    const inner = DSL - ASL, outerW = BW - (DSL + ASL) / 2;
    const bMid = new THREE.Mesh(keep(new THREE.BoxGeometry(inner, BH, DEPTH * 2)), barMat);
    const bSideGeo = keep(new THREE.BoxGeometry(outerW, BH, DEPTH * 2));
    const bL = new THREE.Mesh(bSideGeo, barMat), bR = new THREE.Mesh(bSideGeo, barMat);
    bL.position.x = -((DSL + ASL) / 2 + outerW / 2); bR.position.x = -bL.position.x;
    barrier.add(bMid, bL, bR);
    // glowing slit edges
    const SX = [-DSL / 2, DSL / 2];
    const edgeMats = [], shutters = [], slitHits = [];
    const hidden = keep(new THREE.MeshBasicMaterial({ visible: false }));
    const shGeo = keep(new THREE.BoxGeometry(ASL * 1.8, 0.05, DEPTH * 2.04));
    const shEdgeGeo = keep(new THREE.EdgesGeometry(shGeo));
    const hitBoxGeo = keep(new THREE.BoxGeometry(DSL * 0.5, 0.7, DEPTH * 2));
    for (const sx of SX) {
      const pts = [];
      for (const e of [-ASL / 2, ASL / 2]) pts.push(sx + e, BH / 2 + 0.002, -DEPTH, sx + e, BH / 2 + 0.002, DEPTH);
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const m = keep(new THREE.LineBasicMaterial({ color: cyan, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      edgeMats.push(m); barrier.add(new THREE.LineSegments(g, m));
      // the shutter that slides over this slit from its outer side
      const shm = keep(new THREE.MeshStandardMaterial({ color: '#1A0F22', metalness: 0.6, roughness: 0.3, emissive: pink, emissiveIntensity: 0.35, transparent: true, opacity: 0 }));
      const sh = new THREE.Mesh(shGeo, shm);
      const she = new THREE.LineSegments(shEdgeGeo, keep(new THREE.LineBasicMaterial({ color: pink, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
      sh.add(she); sh.visible = false; sh.position.y = BH / 2 + 0.03;
      shutters.push(sh); barrier.add(sh);
      // a generous invisible box to click or tap
      const hb = new THREE.Mesh(hitBoxGeo, hidden); hb.position.x = sx;
      slitHits.push(hb); barrier.add(hb);
    }
    barrier.position.y = Y_B;
    group.add(barrier);

    // the screen: a dark strip, seen from slightly above
    const scrMat = keep(new THREE.MeshBasicMaterial({ color: '#05080C', transparent: true, opacity: 0.85, depthWrite: false }));
    const screen = new THREE.Mesh(keep(new THREE.PlaneGeometry(W * 2, DEPTH * 2)), scrMat);
    screen.rotation.x = -Math.PI / 2; screen.position.y = Y_D - 0.01;
    group.add(screen);
    const rimGeo = keep(new THREE.EdgesGeometry(screen.geometry));
    const rimMat = keep(new THREE.LineBasicMaterial({ color: cyan, transparent: true, opacity: 0.35, depthWrite: false }));
    const rim = new THREE.LineSegments(rimGeo, rimMat); rim.rotation.x = -Math.PI / 2; rim.position.y = Y_D;
    group.add(rim);

    // hits: sampled from the two-slit pattern
    const NH = mobile ? 1500 : 2800;
    const BINS = 1024;
    const sincSq = (b) => { const v = Math.abs(b) < 1e-6 ? 1 : Math.sin(b) / b; return v * v; };
    // two slits: I ∝ cos²(πdx/λL)·sinc²(πax/λL); one slit at xₛ: I ∝ sinc²(πa(x − xₛ)/λL)
    const I2 = (x) => Math.cos(Math.PI * DSL * x / (LAM * L)) ** 2 * sincSq(Math.PI * ASL * x / (LAM * L));
    const I1 = (xs) => (x) => sincSq(Math.PI * ASL * (x - xs) / (LAM * L));
    const hitIdx = new Float32Array(NH);
    for (let i = 0; i < NH; i++) hitIdx[i] = i;
    function sample(I, seed) {
      const cdf = new Float32Array(BINS);
      let acc = 0;
      for (let i = 0; i < BINS; i++) { acc += I(-W + (2 * W * (i + 0.5)) / BINS); cdf[i] = acc; }
      const R = rng(seed), pos = new Float32Array(NH * 3);
      for (let i = 0; i < NH; i++) {
        const u = R() * acc;
        let lo = 0, hi = BINS - 1;
        while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < u) lo = m + 1; else hi = m; }
        pos[i * 3] = -W + (2 * W * (lo + R())) / BINS; pos[i * 3 + 1] = Y_D + 0.005; pos[i * 3 + 2] = (R() * 2 - 1) * DEPTH * 0.92;
      }
      return pos;
    }
    const hitPos = sample(I2, 1927);
    // index 0: the left slit closed (the right one open), 1: the right one closed
    const onePos = [sample(I1(SX[1]), 1928), sample(I1(SX[0]), 1929)];
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
    const mkHits = (pos) => {
      const geo = keep(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aIdx', new THREE.BufferAttribute(hitIdx, 1));
      const pts = new THREE.Points(geo, hitMat.clone());
      keep(pts.material);
      pts.frustumCulled = false;
      return pts;
    };
    const hitMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uN: { value: 0 }, uPx: { value: (mobile ? 30 : 40) * dpr }, uOp: { value: 1 }, uColor: { value: cyan.clone() } },
      vertexShader: `attribute float aIdx; uniform float uN, uPx; varying float vFlash, vOn;
        void main(){ vOn = step(aIdx, uN - 1.0); float age = uN - aIdx; vFlash = exp(-age / 6.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = vOn * uPx * (1.0 + 2.5 * vFlash) / -mv.z; }`,
      fragmentShader: `uniform float uOp; uniform vec3 uColor; varying float vFlash, vOn;
        void main(){ if (vOn < 0.5) discard; vec2 c = gl_PointCoord - 0.5; float r = length(c) * 2.0;
          float a = exp(-r * r * 5.0) * (0.55 + 1.4 * vFlash); gl_FragColor = vec4(mix(uColor, vec3(1.0), vFlash) * a * uOp, 1.0); }`,
    }));
    const hits = mkHits(hitPos);
    const hitsOne = onePos.map(mkHits);
    group.add(hits, ...hitsOne);

    // quanta in flight
    const NF = 6;
    const flyPos = new Float32Array(NF * 3), flyA = new Float32Array(NF);
    const flyGeo = keep(new THREE.BufferGeometry());
    flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
    flyGeo.setAttribute('aA', new THREE.BufferAttribute(flyA, 1));
    const flyMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uPx: { value: (mobile ? 90 : 120) * dpr } },
      vertexShader: `attribute float aA; uniform float uPx; varying float vA;
        void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * step(0.01, aA) / -mv.z; }`,
      fragmentShader: `varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float r = length(c) * 2.0;
          float a = exp(-r * r * 6.0) * vA; gl_FragColor = vec4(vec3(0.75, 1.0, 1.0) * a, 1.0); }`,
    }));
    const fly = new THREE.Points(flyGeo, flyMat);
    fly.frustumCulled = false;
    group.add(fly);

    // the wave between slits and screen: a two-source interference fan
    const waveMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uK: { value: (2 * Math.PI) / LAM }, uD: { value: DSL }, uL: { value: L }, uT: { value: 0 }, uOp: { value: 0 }, uColor: { value: cyan.clone() }, uOne: { value: 0 }, uXs: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uK, uD, uL, uT, uOp, uOne, uXs; uniform vec3 uColor; varying vec2 vP;
        void main(){
          vec2 p = vP - vec2(0.0, uL * 0.5);
          float r1 = length(p - vec2(-uD * 0.5, 0.0)) + 0.02, r2 = length(p - vec2(uD * 0.5, 0.0)) + 0.02;
          float rs = length(p - vec2(uXs, 0.0)) + 0.02;                  // one slit open: a single source
          float fan = 0.5 + 0.5 * cos(uK * (r1 - r2));                 // time-averaged interference
          fan = mix(fan * fan, 0.42, uOne);
          float ph = uK * mix(0.5 * (r1 + r2), rs, uOne) - uT * 9.0;
          float aa = clamp(1.0 - fwidth(ph) * 0.35, 0.0, 1.0);          // fade ripples where they would alias
          float ring = 0.65 + 0.35 * cos(ph) * aa;
          float fall = 1.0 / (0.6 + 0.9 * mix(r1 + r2, 2.0 * rs, uOne));
          float edge = smoothstep(0.0, 0.25, -p.y) * (1.0 - smoothstep(uL - 0.2, uL, -p.y));
          float a = fan * ring * fall * edge * uOp;
          gl_FragColor = vec4(uColor * a, 1.0);
        }`,
    }));
    const wave = new THREE.Mesh(keep(new THREE.PlaneGeometry(W * 2, L)), waveMat);
    wave.position.y = (Y_B + Y_D) / 2;
    group.add(wave);

    // ── 2. superposition ──
    const NG = 5, SP = mobile ? 0.44 : 1.0, GS = mobile ? 0.58 : 0.82;
    const AMP = [0.38, 0.7, 0.95, 0.7, 0.38];
    const ghosts = [];
    for (let i = 0; i < NG; i++) {
      const g = ctx.ghost({ stem: true });
      g.userData.u.uDissolveColor.value.copy(cyan).convertSRGBToLinear();
      g.userData.u.uGlowColor.value.copy(cyan);
      g.userData.setOpacity(0);
      g.scale.setScalar(GS);
      ghosts.push(g); group.add(g);
    }
    // |ψ|² under the ghosts
    const NB = 120, bellPts = new Float32Array(NB * 3);
    for (let i = 0; i < NB; i++) {
      const x = (i / (NB - 1) * 2 - 1) * SP * 2.7;
      bellPts[i * 3] = x; bellPts[i * 3 + 1] = Math.exp(-((x / SP) ** 2) / 2.2) * (mobile ? 0.5 : 0.62); bellPts[i * 3 + 2] = 0;
    }
    const bellGeo = keep(new THREE.BufferGeometry()); bellGeo.setAttribute('position', new THREE.BufferAttribute(bellPts, 3));
    const bellMat = keep(new THREE.LineBasicMaterial({ color: cyan, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    const bell = new THREE.Line(bellGeo, bellMat);
    bell.position.y = Y_G - (mobile ? 1.05 : 1.25);
    group.add(bell);
    const baseGeo = keep(new THREE.BufferGeometry()); baseGeo.setAttribute('position', new THREE.Float32BufferAttribute([-SP * 2.7, 0, 0, SP * 2.7, 0, 0], 3));
    const base = new THREE.Line(baseGeo, bellMat); base.position.y = bell.position.y;
    group.add(base);
    // the "measured here" ring
    const ringMat = keep(new THREE.MeshBasicMaterial({ color: pink, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const mRing = new THREE.Mesh(keep(new THREE.RingGeometry(0.62, 0.66, 64)), ringMat);
    group.add(mRing);

    // ── 3. tunnelling barrier ──
    const SW = mobile ? 2.4 : 3.6;
    const slabMat = keep(new THREE.MeshPhysicalMaterial({ color: '#2A0A30', emissive: pink, emissiveIntensity: 0.18, metalness: 0, roughness: 0.2, transparent: true, opacity: 0.55, depthWrite: false }));
    const slab = new THREE.Mesh(keep(new THREE.BoxGeometry(SW, SLAB, 1.6)), slabMat);
    slab.position.y = Y_T;
    group.add(slab);
    const slabEdges = new THREE.LineSegments(keep(new THREE.EdgesGeometry(slab.geometry)), keep(new THREE.LineBasicMaterial({ color: pink, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })));
    slab.add(slabEdges);
    const reflGhost = ctx.ghost({ stem: true });
    reflGhost.userData.setOpacity(0);
    group.add(reflGhost);

    // ψ(x) scope
    const scope = document.createElement('div');
    scope.className = 'scope scope--psi';
    scope.setAttribute('aria-hidden', 'true');
    const X0 = 96, X1 = 136, k = 0.26, kap = 0.075;
    let d = '';
    for (let x = 0; x <= 240; x += 2) {
      let y;
      if (x < X0) y = 22 * Math.cos(k * (x - X0)) + 8 * Math.sin(k * (x - X0)) * 0.6;
      else if (x <= X1) y = 22 * Math.exp(-kap * (x - X0));
      else y = 22 * Math.exp(-kap * (X1 - X0)) * Math.cos(k * (x - X1));
      d += `${x === 0 ? 'M' : 'L'}${x} ${(50 - y).toFixed(1)} `;
    }
    scope.innerHTML = `<span class="scope__title">wavefunction at the barrier &nbsp;<i>ψ(x)</i></span>
      <svg viewBox="-4 0 248 100" preserveAspectRatio="none"><rect x="${X0}" y="4" width="${X1 - X0}" height="92" class="scope__wall"/><line x1="0" y1="50" x2="240" y2="50" class="scope__zero"/><path d="${d}" pathLength="1" class="scope__trace"/></svg>
      <span class="scope__foot"><b>incoming + reflected</b><b>decays inside</b><b>leaks through</b></span>`;
    scope.style.opacity = '0';
    ctx.hud.append(scope);
    const trace = scope.querySelector('.scope__trace');
    let lastScope = -1, lastDash = -1;

    // ── tags ──
    const tags = createTags(ctx);
    const tOne = tags.add('one quantum at a time', 'tag tag--pill');
    const tCount = tags.add('', 'tag tag--num');
    const tRandom = tags.add('each lands at random…', 'tag tag--pill');
    const FRINGE2 = '…but together they draw two-slit fringes: each went through both slits, as a wave';
    const FRINGE1 = 'one slit closed: no second path to interfere with, so the fringes vanish';
    const tFringe = tags.add(FRINGE2, 'tag tag--pill tag--wrap');
    const tSuper = tags.add('superposition: in all of these places at once', 'tag tag--pill tag--wrap');
    const tHint = tags.add(mobile ? 'tap an apple to measure it' : 'hover to look · click to measure', 'tag tag--note');
    const tMeas = tags.add('measured: one answer, at random, weighted by |ψ|²', 'tag tag--pill tag--wrap');
    const tWall = tags.add('a wall it does not have the energy to climb', 'tag tag--pill tag--wrap');
    const tRefl = tags.add('most of the wave reflects', 'tag tag--pill');
    const tThru = tags.add('a little leaks through, and this time the apple is found on the far side', 'tag tag--pill tag--wrap');

    const cDis = cue(0.17, () => ctx.sound.play('whoosh'));
    const cForm = cue(0.44, () => ctx.sound.play('chime'));
    const cMeas = cue(0.6, () => { if (pick < 0) ctx.sound.play('zap'); });
    const cHit = cue(0.765, () => ctx.sound.play('thud'));
    const cThru = cue(0.8, () => ctx.sound.play('chime'));

    const wp = new THREE.Vector3(), tgt = new THREE.Vector3(), off = new THREE.Vector3(), scr = { x: 0, y: 0, z: 0 };
    const tA = new THREE.Vector3(), oA = new THREE.Vector3(), tB = new THREE.Vector3(), oB = new THREE.Vector3(), tC = new THREE.Vector3(), oC = new THREE.Vector3();
    const origDis = ctx.apple.u.uDissolveColor.value.clone(), cyanLin = cyan.clone().convertSRGBToLinear();
    const gx = new Float32Array(NG);
    for (let i = 0; i < NG; i++) gx[i] = (i - 2) * SP;
    const AUTO = 1;
    let pick = -1, pickT = 0, lastTap = ctx.pointer.tap, lastN = 0, hover = -1;

    function chosen() { return pick >= 0 ? pick : AUTO; }

    // ── try it: close one slit ──
    let closed = -1, curT = 0, isActive = false, toggle = null, fringeOne = false;
    const sh = [0, 0];                    // each shutter, 0 open … 1 shut
    let wD = 1, wOne = [0, 0], openX = 0;
    const slitsOn = () => isActive && !ctx.reduced && curT > 0.12 && curT < 0.47;
    function setClosed(i) {
      closed = i;
      toggle?.set(i < 0);
      ctx.controls.used();
      // out of the slits' window: go back and build the screen again
      if (isActive && !(curT > 0.1 && curT < 0.47)) ctx.replay(0.2, 0.44, { duration: 3, jump: true });
    }
    // a click on either slit shuts it; with one shut, a click on either reopens both
    SX.forEach((_, i) => ctx.input.target({ objects: [slitHits[i]], enabled: slitsOn, onTap: () => setClosed(closed < 0 ? i : -1) }));
    const W_SLITS = [0.12, 0.47];  // the double slit only: not the superposition or tunnelling that follow
    ctx.controls.hint(mobile ? 'Tap a slit to close it' : 'Click a slit to close it', W_SLITS);
    toggle = ctx.controls.toggle({ label: 'Slits', states: ['both open', 'one closed'], value: true, onChange: (open) => setClosed(open ? -1 : 0), when: W_SLITS });

    return {
      group,
      qa: {
        click: (i) => setClosed(closed < 0 ? i : -1),
        state: () => ({ closed, sh: [...sh], wD, wOne: [...wOne], openX, toggle: toggle?.value, fringe: tFringe.el?.textContent ?? '', waveOne: waveMat.uniforms.uOne.value, waveXs: waveMat.uniforms.uXs.value, N: hits.material.uniforms.uN.value, t: curT, shutX: shutters.map((m) => m.position.x), SX, DSL }),
        /** Each hit set against its own formula: correlation of a 40-bin histogram with the expected counts, and its mean x. */
        stats() {
          const NBk = 40, out = {};
          const one = (pos, I) => {
            const h = new Float64Array(NBk), e = new Float64Array(NBk);
            let mean = 0;
            for (let i = 0; i < NH; i++) { const x = pos[i * 3]; mean += x; h[Math.min(NBk - 1, Math.floor((x + W) / (2 * W) * NBk))]++; }
            for (let b = 0; b < NBk; b++) for (let j = 0; j < 20; j++) e[b] += I(-W + 2 * W * (b + (j + 0.5) / 20) / NBk);
            const m = (a) => a.reduce((p, v) => p + v, 0) / NBk, mh = m(h), me = m(e);
            let sxy = 0, sxx = 0, syy = 0;
            for (let b = 0; b < NBk; b++) { sxy += (h[b] - mh) * (e[b] - me); sxx += (h[b] - mh) ** 2; syy += (e[b] - me) ** 2; }
            return { r: sxy / Math.sqrt(sxx * syy), mean: mean / NH, r2: 0 };
          };
          out.double = one(hitPos, I2);
          out.leftShut = one(onePos[0], I1(SX[1]));
          out.rightShut = one(onePos[1], I1(SX[0]));
          // the one-slit hits are not the two-slit pattern
          out.leftShut.r2 = one(onePos[0], I2).r;
          out.W = W; out.FR = FR; out.LAM = LAM; out.L = L; out.ASL = ASL;
          return out;
        },
      },
      update(t, s, active, vis) {
        const time = s.time;
        // ── visibility of the three set pieces ──
        curT = t; isActive = active;
        const slitOn = win(t, 0.1, 0.15, 0.47, 0.52) * vis;
        barrier.visible = screen.visible = rim.visible = slitOn > 0.01;
        rimMat.opacity = 0.35 * slitOn; scrMat.opacity = 0.85 * slitOn;
        // the shutters ease toward their state; the hit sets and the fan follow them
        const kk = Math.min(1, s.dt / 0.55);   // a steady 0.55 s slide, eased below
        for (let i = 0; i < 2; i++) {
          sh[i] = closed === i ? Math.min(1, sh[i] + kk) : Math.max(0, sh[i] - kk);
          const e = ease.inOut(sh[i]), m = shutters[i];
          m.visible = sh[i] > 0.002 && slitOn > 0.01;
          m.position.x = SX[i] + Math.sign(SX[i]) * 0.4 * (1 - e);
          m.material.opacity = Math.min(1, sh[i] * 3) * slitOn; m.children[0].material.opacity = 0.9 * Math.min(1, sh[i] * 3) * slitOn;
          edgeMats[i].opacity = slitOn * (1 - 0.85 * e);
        }
        wOne[0] = ease.inOut(sh[0]); wOne[1] = ease.inOut(sh[1]);
        wD = 1 - Math.max(wOne[0], wOne[1]);
        openX = wOne[0] >= wOne[1] ? SX[1] : SX[0];
        const Nf = NH * Math.pow(seg(t, 0.215, 0.43), 2.6);
        const N = Math.floor(Nf);
        hits.visible = slitOn > 0.01 && wD > 0.002;
        hits.material.uniforms.uN.value = N; hits.material.uniforms.uOp.value = slitOn * wD;
        for (let i = 0; i < 2; i++) {
          const hm = hitsOne[i];
          hm.visible = slitOn > 0.01 && wOne[i] > 0.002;
          hm.material.uniforms.uN.value = N; hm.material.uniforms.uOp.value = slitOn * wOne[i];
        }
        const flyPos0 = wD >= 0.5 ? hitPos : onePos[wOne[0] >= wOne[1] ? 0 : 1], flyX = wD >= 0.5 ? 0 : openX;
        // quanta in flight: the next few, fading as they pass the slits (we can't say which slit)
        fly.visible = slitOn > 0.01 && t > 0.2 && t < 0.44;
        if (fly.visible) {
          for (let j = 0; j < NF; j++) {
            const i = N + j; if (i >= NH) { flyA[j] = 0; continue; }
            const p = 1 - (i - Nf) / NF;
            if (p <= 0 || p > 1) { flyA[j] = 0; continue; }
            if (p < 0.6) {
              const q = p / 0.6;
              flyPos[j * 3] = flyX * q; flyPos[j * 3 + 1] = lerp(Y_A - 0.45, Y_B + 0.05, q); flyPos[j * 3 + 2] = 0;
              flyA[j] = Math.min(1, q * 4) * slitOn;
            } else {
              const q = (p - 0.6) / 0.4;
              flyPos[j * 3] = lerp(flyX, flyPos0[i * 3], q); flyPos[j * 3 + 1] = lerp(Y_B - 0.05, Y_D, q); flyPos[j * 3 + 2] = flyPos0[i * 3 + 2] * q;
              flyA[j] = 0.35 * slitOn;
            }
          }
          flyGeo.attributes.position.needsUpdate = true; flyGeo.attributes.aA.needsUpdate = true;
        }
        const waveO = win(t, 0.31, 0.34, 0.42, 0.45) * vis;
        wave.visible = waveO > 0.01;
        waveMat.uniforms.uOp.value = 0.55 * waveO; waveMat.uniforms.uT.value = time;
        waveMat.uniforms.uOne.value = 1 - wD; waveMat.uniforms.uXs.value = openX;
        const one = wD < 0.5;
        if (one !== fringeOne) { fringeOne = one; tFringe.text(one ? FRINGE1 : FRINGE2); }

        // ── superposition ──
        if (t < 0.45) { pick = -1; }
        if (ctx.pointer.tap !== lastTap) {
          lastTap = ctx.pointer.tap;
          if (active && pick < 0 && t > 0.47 && t < 0.6 && hover >= 0) { pick = hover; pickT = time; ctx.sound.play('zap'); }
        }
        const supOn = win(t, 0.42, 0.46, 0.66, 0.7) * vis;
        if (active && supOn > 0.02) s.noWhirl = true;   // the cursor is the observer here
        const form = 1 - sstep(0.43, 0.47, t);                 // dissolve → formed
        const cScroll = sstep(0.585, 0.615, t);
        const cUser = pick >= 0 ? clamp((time - pickT) / 0.45) : 0;
        const coll = Math.max(cScroll, ease.out(cUser));
        const ch = chosen();
        // after collapse the real apple takes the chosen place; it re-centres by .69
        const recentre = ease.inOut(seg(t, 0.64, 0.69));
        hover = -1;
        if (active && supOn > 0.5 && coll < 0.01 && ctx.pointer.active && !ctx.reduced) {
          let best = mobile ? 70 : 110;
          for (let i = 0; i < NG; i++) {
            wp.set(gx[i], Y_G + oy, 0); ctx.project(wp, scr);
            const dd = Math.hypot(scr.x - ctx.pointer.x, scr.y - ctx.pointer.y);
            if (dd < best) { best = dd; hover = i; }
          }
        }
        for (let i = 0; i < NG; i++) {
          const g = ghosts[i];
          const isCh = i === ch;
          let o = supOn * (AMP[i] * (1 - coll) + (isCh ? coll : 0));
          if (isCh && coll >= 0.999) o = 0;                   // the real apple takes over here
          g.userData.setOpacity(o);
          g.userData.u.uRipeness.value = s.apple.u.uRipeness;
          g.userData.u.uDissolve.value = form;
          g.userData.u.uGlow.value = (hover === i ? 0.7 : 0.18 + 0.12 * Math.sin(time * 3 + i)) * (1 - coll);
          const jig = 0.03 * (1 - coll);
          g.position.set(gx[i] + Math.sin(time * 2.1 + i * 1.7) * jig, Y_G + Math.sin(time * 1.6 + i) * jig, Math.cos(time * 1.3 + i * 2.3) * jig);
          g.rotation.set(0.2 + 0.1 * Math.sin(time * 0.7 + i), -0.5 + i * 0.4 + time * 0.1, 0.1 * Math.cos(time * 0.9 + i));
        }
        const bellO = supOn * (1 - coll) * 0.8;
        bell.visible = base.visible = bellO > 0.01; bellMat.opacity = bellO;
        const rr = coll > 0 && coll < 1 ? coll : 0;
        mRing.visible = rr > 0 && supOn > 0.01;
        if (mRing.visible) { mRing.position.set(gx[ch], Y_G, 0.02); mRing.scale.setScalar(0.6 + 1.6 * rr); ringMat.opacity = (1 - rr) * 0.9; }

        // ── tunnelling ──
        const tunOn = win(t, 0.66, 0.71, 0.9, 0.96) * vis;
        slab.visible = tunOn > 0.01;
        slabMat.opacity = 0.55 * tunOn; slabEdges.material.opacity = 0.7 * tunOn; slabMat.emissiveIntensity = 0.18 + 0.4 * win(t, 0.75, 0.765, 0.78, 0.82);
        const split = seg(t, 0.765, 0.84), BOUNCE = mobile ? 0.6 : 1.1;
        const rO = split > 0 && split < 1 ? (1 - ease.out(split)) * 0.8 * tunOn : 0;
        reflGhost.userData.setOpacity(rO);
        if (rO > 0) {
          reflGhost.position.set(0, Y_T + SLAB / 2 + 0.55 + BOUNCE * ease.out(split), 0);
          reflGhost.rotation.set(0.3, time * 0.3, -0.2);
          reflGhost.userData.u.uRipeness.value = s.apple.u.uRipeness;
        }

        if (!active) return;

        // ── the apple ──
        const a = s.apple;
        a.u.uDissolve = 0;
        ctx.apple.u.uDissolveColor.value.copy(t < 0.5 ? cyanLin : origDis);
        if (t < 0.12) { /* default fall */ }
        else if (t < 0.215) {
          a.pos.set(0, lerp(-0.12 * ctx.H, Y_A, ease.out(seg(t, 0.12, 0.17))) + oy, 0);
          a.u.uDissolve = ease.inOut(seg(t, 0.17, 0.21));
          a.tumbleAmt = 0.2;
          a.visible = a.u.uDissolve < 0.995;
        } else if (coll < 0.999) {
          a.visible = false;
          a.pos.set(0, Y_G + oy, 0);
        } else if (t < 0.69) {
          a.visible = true;
          a.pos.set(lerp(gx[ch], 0, recentre), Y_G + oy, 0);
          a.tumbleAmt = 0.25;
        } else if (t < 0.765) {
          const k2 = ease.in(seg(t, 0.69, 0.765));
          a.pos.set(0, lerp(Y_G, Y_T + SLAB / 2 + 0.55, k2) + oy, 0);
          a.tumbleAmt = 0.3;
        } else if (t < 0.88) {
          // found on the far side: fades in below the barrier as the reflected part leaves
          const k3 = seg(t, 0.765, 0.84);
          a.pos.set(0, Y_T - SLAB / 2 - 0.6 - 0.25 * seg(t, 0.84, 0.88) + oy, 0);
          a.u.uOpacity = k3 < 1 ? lerp(0.12, 1, ease.inOut(sstep(0.35, 1, k3))) : 1;
          a.u.uGlow = 0.6 * (1 - k3); a.u.uGlowColor.copy(pink);
          a.tumbleAmt = 0.25;
        } else {
          a.pos.set(0, lerp(Y_T - SLAB / 2 - 0.85, -ctx.H, ease.in(seg(t, 0.88, 1))) + oy, 0);
        }
        s.fx.flash = Math.max(t > 0.585 && t < 0.62 && pick < 0 ? 0.35 * win(t, 0.585, 0.595, 0.6, 0.62) : 0, pick >= 0 ? 0.35 * Math.max(0, 1 - cUser * 3) : 0);
        s.fx.flashColor.setRGB(1, 0.6, 0.95);
        s.fx.bloom = 0.7 + 0.35 * slitOn + 0.3 * supOn;

        cDis(t); cForm(t); cMeas(t); cHit(t); cThru(t);
        if (N !== lastN) { if (N > lastN && N <= 14 && t > 0.2) ctx.sound.play('tick'); lastN = N; }

        // ── camera ──
        camFollow(s, ctx);
        const wA = sstep(0.12, 0.18, t), toB = ease.inOut(seg(t, 0.42, 0.48)), toC = ease.inOut(seg(t, 0.68, 0.75)), away = sstep(0.88, 0.96, t);
        tA.set(mobile ? 0 : 0.35, (Y_B + Y_D) / 2 + 0.6 + oy - (mobile ? 1.6 : 0), 0); oA.set(0, mobile ? 4 : 3, mobile ? 17 : 11);
        tB.set(mobile ? 0 : 0.4, Y_G + oy - (mobile ? 0.55 : 0.1), 0); oB.set(0, 0.35, mobile ? 9.6 : 9.2);
        tC.set(0, Y_T + oy + (mobile ? 0.5 : 0.15), 0); oC.set(mobile ? 1.6 : 3.2, 0.9, mobile ? 11 : 8.6);
        tgt.copy(tA).lerp(tB, toB).lerp(tC, toC); off.copy(oA).lerp(oB, toB).lerp(oC, toC);
        camFrame(s, tgt, off, wA * (1 - away));

        // ── HUD ──
        const so = Math.round(win(t, 0.71, 0.74, 0.86, 0.89) * 100) / 100;
        if (so !== lastScope) { scope.style.opacity = String(so); lastScope = so; }
        if (so > 0) {
          const dsh = Math.round((1 - ease.inOut(seg(t, 0.73, 0.8))) * 200) / 200;
          if (dsh !== lastDash) { trace.style.strokeDashoffset = String(dsh); lastDash = dsh; }
        }

        // ── tags ──
        const oneO = win(t, 0.215, 0.23, 0.27, 0.29);
        wp.set(0, Y_A - 0.5 + oy, 0); tOne.show(wp, oneO, mobile ? 70 : 90, 0);
        const cntO = win(t, 0.215, 0.23, 0.42, 0.45);
        if (cntO > 0) tCount.text(`${N.toLocaleString('en')} ${N === 1 ? 'hit' : 'hits'}`);
        wp.set(0, Y_D + oy, mobile ? -DEPTH : DEPTH); tCount.show(wp, cntO, 0, mobile ? -16 : 22);
        wp.set(0, Y_D + oy, DEPTH);
        tRandom.show(wp, win(t, 0.24, 0.26, 0.3, 0.32), 0, mobile ? 24 : 60);
        tFringe.show(wp, win(t, 0.34, 0.36, 0.43, 0.45), 0, mobile ? 30 : 64);
        wp.set(0, Y_G + oy, 0);
        tSuper.show(wp, win(t, 0.47, 0.49, 0.57, 0.585) * (pick >= 0 ? 0 : 1), 0, mobile ? -78 : -96);
        wp.set(0, bell.position.y + oy, 0);
        tHint.show(wp, win(t, 0.49, 0.51, 0.57, 0.585) * (pick >= 0 || ctx.reduced ? 0 : 1), 0, 18);
        wp.set(mobile ? 0 : gx[ch] * (1 - recentre), Y_G + oy, 0);
        tMeas.show(wp, Math.max(win(t, 0.615, 0.625, 0.65, 0.665), pick >= 0 && t < 0.62 ? sstep(0.3, 0.6, cUser) : 0), 0, mobile ? -84 : -112);
        wp.set(mobile ? 0 : -SW / 2, Y_T + oy, 0.8);
        tWall.show(wp, win(t, 0.71, 0.73, 0.76, 0.775), mobile ? 0 : -20, mobile ? 70 : 60);
        wp.set(0, Y_T + SLAB / 2 + 0.55 + BOUNCE * ease.out(split) + oy, 0);
        tRefl.show(wp, mobile ? 0 : win(t, 0.775, 0.785, 0.81, 0.825), mobile ? 0 : 90, mobile ? -70 : 0);
        wp.set(0, Y_T - SLAB / 2 - 0.6 + oy, 0);
        tThru.show(wp, win(t, 0.815, 0.83, 0.87, 0.885), 0, mobile ? 64 : 80);
      },
      dispose() {
        ctx.apple.u.uDissolveColor.value.copy(origDis);
        tags.dispose();
        scope.remove();
        for (const g of ghosts) g.userData.mat.dispose();
        reflGhost.userData.mat.dispose();
        for (const x of disposables) x.dispose?.();
      },
    };
  },
};
