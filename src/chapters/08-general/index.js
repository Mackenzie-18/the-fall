// Chapter 8, General Relativity. Signature moment: the black hole.
// 1. Curvature: the apple settles into a well in a grid of spacetime; a marble circles it, going
//    as straight as it can through curved space.
// 2. Lensing: a galaxy behind the apple slides into line and its light bends into an Einstein ring.
// 3. Black hole: the apple swings close past a horizon. Tides stretch it along the radius
//    (spaghettification); seen from afar its light reddens and its motion all but freezes.
// 4. A gravitational wave from a distant merger ripples through, then the apple, which never
//    crossed the horizon, climbs back out.
//
// Try it: move the mass. The cursor (a tap on touch, or the "Move the mass" pad by keyboard) shifts
// the mass inside a disc of radius 1.2: the well and the marble's orbit move with the apple, the apple
// acting as a lens slides off the line to the galaxy so the Einstein ring breaks into two arcs
// (the same lens map, beta = theta - thetaE^2 theta/|theta|^2, now about the shifted lens), and the
// black hole with its disc and the screen-space lens moves too. A scroll, or the cursor leaving the
// scene, hands the mass back over 0.4 s.
import { seg, sstep, ease, clamp, lerp, win, rng, TAU } from '../../core/util.js';
import { camFrame, camFollow, createTags, cue } from '../common.js';

const Y_W = -7, Y_H = -22, R_BH = 1;

export default {
  create(ctx) {
    const { THREE, mobile, oy } = ctx;
    const group = new THREE.Group();
    const disposables = [];
    const keep = (...xs) => { disposables.push(...xs); return xs[0]; };
    const gold = new THREE.Color('#FFC861'), violet = new THREE.Color('#7E78FF');
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);

    // ── 1. the spacetime grid ──
    const GH = 9, NL = mobile ? 29 : 41, NP = 120, A_W = 0.85;
    const Y_GRID = Y_W + 0.9, DEPTH = 2.1;
    const gpts = [];
    for (let i = 0; i < NL; i++) {
      const c = -GH + (2 * GH * i) / (NL - 1);
      for (let j = 0; j < NP - 1; j++) {
        const a = -GH + (2 * GH * j) / (NP - 1), b = -GH + (2 * GH * (j + 1)) / (NP - 1);
        gpts.push(a, 0, c, b, 0, c, c, 0, a, c, 0, b);
      }
    }
    const gridGeo = keep(new THREE.BufferGeometry());
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gpts, 3));
    const gridMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uDepth: { value: 0 }, uA: { value: A_W }, uOp: { value: 0 }, uColor: { value: violet.clone() }, uHot: { value: gold.clone() }, uOff: { value: new THREE.Vector2() } },
      vertexShader: `uniform float uDepth, uA; uniform vec2 uOff; varying float vR, vW;
        void main(){ vec3 p = position; vR = length(p.xz); float r = length(p.xz - uOff);
          vW = uA / sqrt(r * r + uA * uA); p.y -= uDepth * vW;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uOp; uniform vec3 uColor, uHot; varying float vR, vW;
        void main(){ float a = (1.0 - smoothstep(4.5, 9.0, vR)) * uOp * (0.35 + 0.65 * vW);
          gl_FragColor = vec4(mix(uColor, uHot, vW * vW) * a, 1.0); }`,
    }));
    const grid = new THREE.LineSegments(gridGeo, gridMat);
    grid.position.y = Y_GRID;
    grid.frustumCulled = false;
    group.add(grid);
    const sheetY = (r, dep) => Y_GRID - DEPTH * dep * A_W / Math.sqrt(r * r + A_W * A_W);

    // the marble and its trail
    const marbleMat = keep(new THREE.MeshStandardMaterial({ color: '#DDE2FF', emissive: violet, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.2, transparent: true }));
    const marble = new THREE.Mesh(keep(new THREE.SphereGeometry(0.12, 24, 16)), marbleMat);
    group.add(marble);
    const NT = 90, trailPos = new Float32Array(NT * 3), trailA = new Float32Array(NT);
    for (let i = 0; i < NT; i++) trailA[i] = 1 - i / NT;
    const trailGeo = keep(new THREE.BufferGeometry());
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    trailGeo.setAttribute('aA', new THREE.BufferAttribute(trailA, 1));
    const trailMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uOp: { value: 0 }, uColor: { value: new THREE.Color('#C9C6FF') } },
      vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uOp; uniform vec3 uColor; varying float vA; void main(){ gl_FragColor = vec4(uColor * vA * vA * uOp, 1.0); }',
    }));
    const trail = new THREE.Line(trailGeo, trailMat);
    trail.frustumCulled = false;
    group.add(trail);
    const R_ORB = 2.3;

    // ── 2. sky + lensed galaxy ──
    const NS = mobile ? 900 : 1600, R = rng(1919);
    const starPos = new Float32Array(NS * 3), starSz = new Float32Array(NS);
    for (let i = 0; i < NS; i++) {
      starPos[i * 3] = (R() * 2 - 1) * 40; starPos[i * 3 + 1] = (R() * 2 - 1) * 40; starPos[i * 3 + 2] = -34 - R() * 10;
      starSz[i] = 0.4 + Math.pow(R(), 6) * 2.6;
    }
    const starGeo = keep(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aS', new THREE.BufferAttribute(starSz, 1));
    const starMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uOp: { value: 0 }, uPx: { value: 3.2 * dpr } },
      vertexShader: 'attribute float aS; uniform float uPx; varying float vS; void main(){ vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uPx * aS; }',
      fragmentShader: 'uniform float uOp; varying float vS; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-r * r * 4.0) * uOp * min(1.0, vS); gl_FragColor = vec4(vec3(0.85, 0.88, 1.0) * a, 1.0); }',
    }));
    const stars = new THREE.Points(starGeo, starMat);
    stars.frustumCulled = false;
    group.add(stars);
    stars.position.y = Y_W;

    // The background sky behind the apple, lensed in its own shader so the apple (in front) is not.
    // Each point theta on the patch shows the source at beta = theta - thetaE^2 theta/|theta|^2.
    const GAL_HALF = 14;
    const galMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uOp: { value: 0 }, uT: { value: 0 }, uThE: { value: 0 }, uSrc: { value: new THREE.Vector2() }, uL: { value: new THREE.Vector2() }, uSize: { value: 2.4 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = (uv * 2.0 - 1.0) * ' + GAL_HALF.toFixed(1) + '; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uOp, uT, uThE, uSize; uniform vec2 uSrc, uL; varying vec2 vU;
        float gal(vec2 q){
          vec2 p = q / uSize; p = mat2(0.8, -0.6, 0.6, 0.8) * p; p.y *= 1.7;
          float r = length(p); float th = atan(p.y, p.x);
          float arms = 0.5 + 0.5 * cos(2.0 * th - 6.0 * log(r + 0.05) + uT * 0.15);
          float disc = exp(-r * 3.0) * (0.35 + 0.9 * arms * smoothstep(0.05, 0.25, r));
          return (disc + exp(-r * r * 60.0) * 1.4) * (1.0 - smoothstep(0.8, 1.0, r));
        }
        void main(){
          // about the lens at uL (moved by the reader): beta = theta - thetaE^2 (theta - L)/|theta - L|^2
          vec2 th = vU - uL; float r2 = max(dot(th, th), 1e-4);
          vec2 beta = th - uThE * uThE * th / r2 + uL;
          float g = gal(beta - uSrc);
          // conserve surface brightness; fade the patch's edge
          float edge = 1.0 - smoothstep(0.7, 1.0, length(vU) / ${GAL_HALF.toFixed(1)});
          vec3 col = mix(vec3(0.55, 0.62, 1.0), vec3(1.0, 0.86, 0.62), clamp(g * 0.8, 0.0, 1.0));
          gl_FragColor = vec4(col * g * uOp * edge, 1.0);
        }`,
    }));
    const galaxy = new THREE.Mesh(keep(new THREE.PlaneGeometry(GAL_HALF * 2, GAL_HALF * 2)), galMat);
    group.add(galaxy);

    // ── 3. black hole: an accretion disc (the shadow and lensing are a screen-space effect) ──
    const diskMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uOp: { value: 0 }, uIn: { value: 2.6 * R_BH }, uOut: { value: 7 * R_BH } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uT, uOp, uIn, uOut; varying vec2 vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){
          float r = length(vP); float x = (r - uIn) / (uOut - uIn);
          if (x < 0.0 || x > 1.0) discard;
          float th = atan(vP.y, vP.x);
          float om = 1.6 * pow(uIn / r, 1.5);                    // Keplerian: inner parts turn faster
          float a = th + uT * om;
          float streak = n(vec2(a * 6.0 / 3.14159, r * 3.0)) * 0.6 + n(vec2(a * 17.0 / 3.14159, r * 9.0)) * 0.4;
          float prof = smoothstep(0.0, 0.06, x) * pow(1.0 - x, 1.6);
          float dop = 1.0 + 0.75 * cos(th - 3.14159);              // the approaching side (left) is brighter
          vec3 hot = vec3(1.0, 0.93, 0.78), warm = vec3(1.0, 0.55, 0.16), cool = vec3(0.6, 0.12, 0.05);
          vec3 col = mix(hot, warm, smoothstep(0.0, 0.35, x)); col = mix(col, cool, smoothstep(0.35, 1.0, x));
          gl_FragColor = vec4(col * prof * (0.45 + 0.9 * streak) * dop * 1.5 * uOp, 1.0);
        }`,
    }));
    const disk = new THREE.Mesh(keep(new THREE.RingGeometry(2.6 * R_BH, 7 * R_BH, 160, 1)), diskMat);
    disk.rotation.x = -1.08;          // ~62° from face-on: the near side passes below the shadow
    group.add(disk);
    
    // the flyby: a hyperbola round the hole, periapsis to the right
    const ECC = 1.25, RP = 2.6 * R_BH, PP = RP * (1 + ECC), PHI0 = 118 * Math.PI / 180;
    const bhW = new THREE.Vector3(0, Y_H + oy, 0);   // the hole's world position (moves with the mass)
    function orbit(phi, out) {
      const r = PP / (1 + ECC * Math.cos(phi));
      return out.set(r * Math.cos(phi), Y_H + r * Math.sin(phi), 0);
    }
    function phiAt(t) {
      if (t < 0.66) { const u = seg(t, 0.48, 0.66); return PHI0 - (PHI0 - 0.16) * (1 - Math.pow(1 - u, 3)); }
      if (t < 0.74) return 0.16 - 0.32 * seg(t, 0.66, 0.74);       // creeping: frozen, as seen from afar
      return -0.16 - (PHI0 - 0.16) * ease.in(seg(t, 0.74, 0.86));
    }

    // strain scope
    const scope = document.createElement('div');
    scope.className = 'scope scope--gw';
    scope.setAttribute('aria-hidden', 'true');
    let d = '', tc = 0.78;
    let ph = 0;
    for (let i = 0; i <= 240; i++) {
      const x = i / 240;
      let y;
      if (x < tc) { const tau = tc - x + 0.004; const f = 2.2 * Math.pow(tau, -3 / 8); ph += f * (1 / 240) * TAU * 2.2; y = 0.12 * Math.pow(f / 2.2, 2.0) * Math.cos(ph); }
      else { const k2 = x - tc; ph += 9.5 * (1 / 240) * TAU * 2.2; y = 0.12 * Math.pow(9.5 / 2.2, 2.0) * Math.exp(-k2 * 38) * Math.cos(ph); }
      y = clamp(y, -0.92, 0.92);
      d += `${i === 0 ? 'M' : 'L'}${i} ${(50 - 44 * y).toFixed(1)} `;
    }
    scope.innerHTML = `<span class="scope__title">strain from a merger far away &nbsp;<i>h(t)</i></span>
      <svg viewBox="-4 0 248 100" preserveAspectRatio="none"><line x1="0" y1="50" x2="240" y2="50" class="scope__zero"/><path d="${d}" pathLength="1" class="scope__trace"/></svg>
      <span class="scope__foot"><b>inspiral</b><b>merger</b><b>ringdown</b></span>`;
    scope.style.opacity = '0';
    ctx.hud.append(scope);
    const trace = scope.querySelector('.scope__trace');
    let lastScope = -1, lastDash = -1;

    // ── tags ──
    const tags = createTags(ctx);
    const tCurve = tags.add('mass curves spacetime', 'tag tag--pill');
    const tMarble = tags.add('the marble goes as straight as it can; the space it moves through is curved', 'tag tag--pill tag--wrap');
    const tLens = tags.add('light from a galaxy behind bends round the apple…', 'tag tag--pill tag--wrap');
    const RING1 = '…into an Einstein ring', RING2 = '…off the line of sight, the ring breaks into two arcs';
    const tRing = tags.add(RING1, 'tag tag--pill tag--wrap');
    const tScale = tags.add('an apple’s real ring would be about 10¹² times smaller', 'tag tag--note');
    const tBH = tags.add('a black hole: a horizon nothing can climb back out of', 'tag tag--pill tag--wrap');
    const tSpag = tags.add('tides stretch it along the radius: spaghettification', 'tag tag--pill tag--wrap');
    const tFrozen = tags.add('from far away its clock seems to stop and its light reddens', 'tag tag--pill tag--wrap');
    const tWave = tags.add('a gravitational wave: space itself stretching and squeezing', 'tag tag--pill tag--wrap');
    const tOut = tags.add('it never crossed the horizon, so it can still climb out', 'tag tag--pill tag--wrap');

    const cSettle = cue(0.17, () => ctx.sound.play('thud'));
    const cRing = cue(0.39, () => ctx.sound.play('chime'));
    const cBH = cue(0.49, () => ctx.sound.play('whoosh'));
    const cWave = cue(0.66, () => ctx.sound.play('zap'));
    const cOut = cue(0.76, () => ctx.sound.play('whoosh'));

    const wp = new THREE.Vector3(), wq = new THREE.Vector3(), tgt = new THREE.Vector3(), off = new THREE.Vector3();
    const tA = new THREE.Vector3(), oA = new THREE.Vector3(), tB = new THREE.Vector3(), oB = new THREE.Vector3(), tC = new THREE.Vector3(), oC = new THREE.Vector3();
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), dir = new THREE.Vector3(), aBase = new THREE.Vector3(), lv = new THREE.Vector3();
    const qInv = new THREE.Quaternion();
    const scrA = { x: 0, y: 0, z: 0 }, scrB = { x: 0, y: 0, z: 0 };
    const projR = (center, r) => {           // projected radius as a fraction of screen height
      ctx.project(center, scrA); wq.copy(center); wq.y += r; ctx.project(wq, scrB);
      return Math.abs(scrA.y - scrB.y) / window.innerHeight;
    };

    // ── try it: move the mass ──
    const R_MOVE = 1.2, HAND = 0.4;
    const mv = { x: 0, y: 0, want: 0, w: 0, src: '', seen: 0, was: false, px: -1, py: -1, tHold: 0 };
    const offW = new THREE.Vector3();          // the offset applied this frame, world units
    const qs = { W: 0, ph: 0, sinkL: 0, rel: 0, kk: 1 };
    let curT = 0, isActive = false, now = 0, jumpUntil = 0, pad = null, ringTwo = false, sinkW = 0, lastA = null;
    // one live window per phase: curvature, lensing, black hole (zero at each phase change)
    const liveWin = (t) => win(t, 0.15, 0.17, 0.29, 0.3) + win(t, 0.33, 0.345, 0.425, 0.44) + win(t, 0.49, 0.51, 0.83, 0.85);
    const phaseOf = (t) => (t < 0.315 ? 0 : t < 0.47 ? 1 : 2);
    const moveOn = () => isActive && liveWin(curT) > 0;
    const setMove = (x, y, src) => {
      const r = Math.hypot(x, y); if (r > 1) { x /= r; y /= r; }
      mv.x = x; mv.y = y; mv.src = src; mv.want = 1; mv.tHold = curT;
      if (src !== 'pad') pad?.set(x, y);
      ctx.controls.used();
    };
    // the pointer, on the plane the mass moves in: the sheet (x, z) for the well, the picture plane (x, y) after
    const planeH = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), planeV = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hitP = new THREE.Vector3();
    const fromPointer = (src) => {
      const ph = phaseOf(curT);
      if (ph === 0) {
        planeH.constant = -sinkW;
        if (!ctx.input.onPlane(planeH, hitP)) return;
        setMove(hitP.x / R_MOVE, -hitP.z / R_MOVE, src);
      } else {
        if (!ctx.input.onPlane(planeV, hitP)) return;
        setMove(hitP.x / R_MOVE, (hitP.y - (ph === 1 ? Y_W : Y_H) - oy) / R_MOVE, src);
      }
    };
    const catcher = new THREE.Mesh(keep(new THREE.PlaneGeometry(90, 90)), keep(new THREE.MeshBasicMaterial({ visible: false })));
    catcher.position.set(0, Y_W - 6, -8);
    group.add(catcher);
    ctx.input.target({
      objects: [catcher], field: true, cursor: 'crosshair',
      enabled: () => moveOn(),
      onTap: () => fromPointer('tap'),
    });
    const W_MASS = [0.15, 0.85];   // the well, the lens and the black hole: one live phase after another
    ctx.controls.hint(mobile ? 'Tap to move the mass' : 'Move the cursor to move the mass', W_MASS);
    pad = ctx.controls.pad({
      label: 'Move the mass', when: W_MASS,
      describe: (x, y) => `mass ${(Math.hypot(x, y) * R_MOVE).toFixed(1)} units off centre`,
      onMove: (x, y) => {
        setMove(x, y, 'pad');
        // away from the three phases: go to the lens, where the move shows best
        if (!moveOn() && isActive && now > jumpUntil) { jumpUntil = now + 3.5; ctx.replay(0.36, 0.4, { duration: 1.2, jump: true }); }
      },
    });

    // QA: the lensed galaxy sampled on the CPU with the shader's own lens map and profile
    const galCPU = (qx, qy, size, T) => {
      let px = qx / size, py = qy / size;
      const rx = 0.8 * px + 0.6 * py, ry = -0.6 * px + 0.8 * py; px = rx; py = ry * 1.7;
      const r = Math.hypot(px, py), th = Math.atan2(py, px);
      const arms = 0.5 + 0.5 * Math.cos(2 * th - 6 * Math.log(r + 0.05) + T * 0.15);
      const disc = Math.exp(-r * 3) * (0.35 + 0.9 * arms * sstep(0.05, 0.25, r));
      return (disc + Math.exp(-r * r * 60) * 1.4) * (1 - sstep(0.8, 1, r));
    };
    const lensed = (thx, thy) => {
      const U = galMat.uniforms, E = U.uThE.value, L = U.uL.value, S = U.uSrc.value;
      const dx = thx - L.x, dy = thy - L.y, r2 = Math.max(dx * dx + dy * dy, 1e-4);
      return galCPU(dx - E * E * dx / r2 + L.x - S.x, dy - E * E * dy / r2 + L.y - S.y, U.uSize.value, U.uT.value);
    };
    function ringStats() {
      const U = galMat.uniforms, E = U.uThE.value, L = U.uL.value, S = U.uSrc.value;
      const N = 180, prof = new Float32Array(N);
      let mx = 0;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU, c = Math.cos(a), sn = Math.sin(a);
        let best = 0;
        for (let j = 0; j < 60; j++) { const r = E * (0.2 + (1.6 * j) / 59); best = Math.max(best, lensed(L.x + r * c, L.y + r * sn)); }
        prof[i] = best; mx = Math.max(mx, best);
      }
      const on = Array.from(prof, (v) => v > 0.3 * mx);
      const cover = on.filter(Boolean).length / N;
      // runs of lit angles round the circle
      let start = on.findIndex((v) => !v), segs = [];
      if (start < 0) segs = [{ c: 0, n: N }];
      else for (let i = 0, run = null; i <= N; i++) {
        const j = (start + i) % N;
        if (on[j] && i < N) { if (!run) run = { a: j, n: 0 }; run.n++; }
        else if (run) { segs.push({ c: ((run.a + (run.n - 1) / 2) % N) * 360 / N, n: run.n }); run = null; }
      }
      // the images of the source centre: along the line lens → source, at r± = (b ± sqrt(b² + 4θE²))/2
      const bx = S.x - L.x, by = S.y - L.y, b = Math.hypot(bx, by);
      const out = { cover, segs, E, b, rel: b / E };
      if (b > 1e-3) {
        const ux = bx / b, uy = by / b, peak = (sgn) => {
          let best = 0, at = 0;
          for (let j = 0; j < 400; j++) { const r = E * (0.05 + (2.2 * j) / 399), v = lensed(L.x + sgn * r * ux, L.y + sgn * r * uy); if (v > best) { best = v; at = r; } }
          return at;
        };
        out.rPlus = peak(1); out.rMinus = peak(-1);
        out.wantPlus = (b + Math.sqrt(b * b + 4 * E * E)) / 2; out.wantMinus = (Math.sqrt(b * b + 4 * E * E) - b) / 2;
      }
      return out;
    }

    return {
      group,
      qa: {
        move: (x, y) => setMove(x, y, 'pad'),
        ring: () => ringStats(),
        state: () => {
          const U = gridMat.uniforms;
          return {
            x: mv.x, y: mv.y, w: mv.w, want: mv.want, src: mv.src, ...qs, t: curT, R: R_MOVE,
            off: offW.toArray(), uOff: U.uOff.value.toArray(), marble: marble.position.toArray(),
            apple: lastA ? lastA.pos.toArray() : null, bh: bhW.toArray(), disk: disk.position.toArray(),
            L: galMat.uniforms.uL.value.toArray(), thE: galMat.uniforms.uThE.value, ringTwo, ringText: tRing.el.textContent,
            pad: pad?.value ? { x: pad.value.x, y: pad.value.y } : null, oy, Y_W, Y_H,
          };
        },
      },
      update(t, s, active, vis) {
        const time = s.time;
        curT = t; now = time; lastA = s.apple;
        if (active !== isActive && !active) { mv.want = 0; mv.w = 0; mv.src = ''; pad?.set(0, 0); }
        isActive = active;

        // who moves the mass: the cursor once it moves in a window; a scroll or leaving the scene hands it back
        const ps = ctx.input.state, on = moveOn();
        if (!mv.was) mv.seen = ps.lastMove;   // a cursor resting since before the window opened is not a gesture
        mv.was = on;
        if (on && ps.type === 'mouse' && ps.on && !ps.blocked && ps.lastMove > mv.seen) {
          mv.seen = ps.lastMove;
          if (Math.abs(ps.x - mv.px) + Math.abs(ps.y - mv.py) > 1) { mv.px = ps.x; mv.py = ps.y; fromPointer('pointer'); }
        }
        const jumping = mv.src === 'pad' && now < jumpUntil;
        if (jumping) mv.tHold = t;
        if (mv.src === 'pointer' && ps.type === 'mouse' && (!ps.on || ps.blocked)) mv.want = 0;
        if (!on && !jumping) mv.want = 0;
        if (Math.abs(t - mv.tHold) > 0.004 && !jumping) mv.want = 0;   // the scroll takes the mass back
        const stepW = (s.dt || 0) / HAND;
        mv.w = mv.want ? Math.min(1, mv.w + stepW) : Math.max(0, mv.w - stepW);
        if (!mv.want && mv.w === 0 && mv.src) { mv.src = ''; pad?.set(0, 0); }
        const W = mv.w * mv.w * (3 - 2 * mv.w) * Math.min(1, liveWin(t));
        const phase = phaseOf(t);
        if (phase === 0) offW.set(mv.x * R_MOVE * W, 0, -mv.y * R_MOVE * W);
        else offW.set(mv.x * R_MOVE * W, mv.y * R_MOVE * W, 0);
        qs.W = W; qs.ph = phase;
        const cx = phase === 0 ? offW.x : 0, cz = phase === 0 ? offW.z : 0;
        gridMat.uniforms.uOff.value.set(cx, cz);
        bhW.set(0, Y_H + oy, 0);
        if (phase === 2) bhW.add(offW);
        disk.position.set(bhW.x, bhW.y - oy, 0);

        // ── grid ──
        const dep = ease.inOut(seg(t, 0.12, 0.24));
        const gridOn = win(t, 0.09, 0.14, 0.29, 0.34) * vis;
        grid.visible = gridOn > 0.01;
        gridMat.uniforms.uOp.value = 0.85 * gridOn; gridMat.uniforms.uDepth.value = DEPTH * dep;
        const mOn = win(t, 0.19, 0.23, 0.29, 0.33) * vis;
        marble.visible = trail.visible = mOn > 0.01;
        if (marble.visible) {
          const w0 = 2.2, ang = (t - 0.19) * 60 * w0 / TAU;   // scrubbed by scroll
          const rr = R_ORB * (1 + 0.06 * Math.cos(ang * 1.0));
          marble.position.set(cx + rr * Math.cos(ang), sheetY(rr, dep) + 0.13, cz + rr * Math.sin(ang));
          marbleMat.opacity = mOn;
          for (let i = 0; i < NT; i++) {
            const a2 = ang - i * 0.05, r2 = R_ORB * (1 + 0.06 * Math.cos(a2));
            trailPos[i * 3] = cx + r2 * Math.cos(a2); trailPos[i * 3 + 1] = sheetY(r2, dep) + 0.13; trailPos[i * 3 + 2] = cz + r2 * Math.sin(a2);
          }
          trailGeo.attributes.position.needsUpdate = true;
          trailMat.uniforms.uOp.value = mOn * 0.9;
        }

        // ── sky + galaxy ──
        const skyOn = win(t, 0.3, 0.35, 0.86, 0.92) * vis;
        stars.visible = skyOn > 0.01; starMat.uniforms.uOp.value = skyOn;
        stars.position.y = lerp(Y_W, Y_H, sstep(0.42, 0.5, t));
        const galOn = win(t, 0.3, 0.34, 0.44, 0.47) * vis;
        galaxy.visible = galOn > 0.01; galMat.uniforms.uOp.value = galOn; galMat.uniforms.uT.value = time;

        // ── black hole ──
        const bhOn = win(t, 0.43, 0.49, 0.86, 0.9) * vis;
        disk.visible = bhOn > 0.01;
        diskMat.uniforms.uOp.value = bhOn; diskMat.uniforms.uT.value = time * 0.6 + t * 40;

        if (!active) return;

        // ── apple ──
        const a = s.apple;
        const sink = Y_GRID - DEPTH * dep + 0.55;
        qs.sinkL = sink; sinkW = sink + oy;
        if (t < 0.1) { /* default fall */ }
        else if (t < 0.44) {
          const k = ease.out(seg(t, 0.1, 0.17));
          a.pos.set(0, lerp(-0.1 * ctx.H, t < 0.3 ? sink : lerp(sink, Y_W, ease.inOut(seg(t, 0.3, 0.36))), k) + oy, 0).add(offW);
          a.tumbleAmt = 0.25;
        } else {
          orbit(phiAt(t), p0);
          if (phase === 2) p0.add(offW);      // the flyby is about the hole, wherever it has been moved
          if (t < 0.48) { p0.lerp(p1.set(0, Y_W, 0), 1 - ease.inOut(seg(t, 0.44, 0.48))); }
          if (t > 0.86) { p1.set(0, -ctx.H, 0); p0.lerp(p1, ease.in(seg(t, 0.86, 1))); }
          a.pos.copy(p0); a.pos.y += oy;
          // tides and redshift grow towards periapsis
          dir.subVectors(a.pos, bhW); const r = dir.length(); dir.multiplyScalar(1 / r);
          const near = clamp((7 - r) / (7 - RP)) * win(t, 0.5, 0.56, 0.8, 0.86);
          a.stretchAxis.copy(dir);
          a.squash = 1 + 1.25 * near * near;
          a.u.uDoppler = -0.95 * near;
          a.u.uOpacity = 1 - 0.45 * near * sstep(0.62, 0.68, t) * (1 - sstep(0.72, 0.78, t));
          a.tumbleAmt = 0.25 * (1 - near);
        }

        // ── fx ──
        if (bhOn > 0.01 && t > 0.44) {
          s.fx.lensWorld = bhW;
          const kR = projR(bhW, R_BH);
          s.fx.shadow = kR * 1.55 * bhOn;
          s.fx.thetaE = kR * 1.6 * bhOn;
        }
        const wv = win(t, 0.64, 0.665, 0.715, 0.74);
        s.fx.wave = (mobile ? 0.03 : 0.024) * wv;
        s.fx.wavePhase = t * 900;
        s.fx.bloom = 0.7 + 0.3 * bhOn + 0.2 * galOn;

        cSettle(t); cRing(t); cBH(t); cWave(t); cOut(t);

        // ── camera ──
        camFollow(s, ctx);
        const wIn = sstep(0.1, 0.16, t), toB = ease.inOut(seg(t, 0.28, 0.35)), toC = ease.inOut(seg(t, 0.43, 0.5)), away = sstep(0.86, 0.95, t);
        tA.set(mobile ? 0 : 0.6, Y_GRID - 1.1 + oy - (mobile ? 1.3 : 0), 0); oA.set(0, mobile ? 6.5 : 4.6, mobile ? 13 : 9.2);
        tB.set(mobile ? 0 : 0.35, Y_W + oy - (mobile ? 0.6 : 0), 0); oB.set(0, 0.15, mobile ? 11 : 9);
        tC.set(mobile ? 1.15 : 1.4, Y_H + oy - (mobile ? 2.1 : 0.2), 0); oC.set(0, 1.2, mobile ? 27 : 16);
        tgt.copy(tA).lerp(tB, toB).lerp(tC, toC); off.copy(oA).lerp(oB, toB).lerp(oC, toC);
        camFrame(s, tgt, off, wIn * (1 - away));
        s.cam.roll = 0.05 * toC * (1 - away);

        // the galaxy sits on the line of sight through the apple; it slides into line
        if (galaxy.visible) {
          aBase.copy(a.pos); if (phase === 1) aBase.sub(offW);
          dir.subVectors(aBase, s.cam.pos).normalize();
          galaxy.position.copy(aBase).addScaledVector(dir, 30);
          galaxy.position.y -= oy;
          galaxy.lookAt(s.cam.pos);
          // the apple's ring, scaled from its projected size: apple radius x (distance ratio) x 2
          const dist = s.cam.pos.distanceTo(aBase), kk = (dist + 30) / dist;
          // the moved lens, seen on the galaxy's plane: its offset in the plane's axes, scaled out to that distance
          qInv.copy(galaxy.quaternion).invert();
          if (phase === 1) lv.copy(offW).applyQuaternion(qInv); else lv.set(0, 0, 0);
          galMat.uniforms.uL.value.set(lv.x * kk, lv.y * kk);
          qs.kk = kk;
          galMat.uniforms.uThE.value = 0.62 * kk * (mobile ? 1.55 : 1.9) * ease.inOut(seg(t, 0.32, 0.37));
          const mis = 1 - ease.inOut(seg(t, 0.33, 0.395));
          galMat.uniforms.uSrc.value.set(5.5 * mis, 2.6 * mis);
          galMat.uniforms.uSize.value = mobile ? 2.2 : 2.6;
          const U = galMat.uniforms;
          qs.rel = Math.hypot(U.uSrc.value.x - U.uL.value.x, U.uSrc.value.y - U.uL.value.y) / Math.max(1e-3, U.uThE.value);
          const two = qs.rel > 0.15;
          if (two !== ringTwo) { ringTwo = two; tRing.text(two ? RING2 : RING1); }
        }

        // ── HUD ──
        const so = Math.round(win(t, 0.63, 0.65, 0.74, 0.77) * 100) / 100;
        if (so !== lastScope) { scope.style.opacity = String(so); lastScope = so; }
        if (so > 0) {
          const dsh = Math.round((1 - seg(t, 0.64, 0.73)) * 300) / 300;
          if (dsh !== lastDash) { trace.style.strokeDashoffset = String(dsh); lastDash = dsh; }
        }

        // ── tags ──
        wp.set(0, sink + oy, 0);
        tCurve.show(wp, win(t, 0.15, 0.17, 0.22, 0.24), mobile ? 0 : 130, mobile ? -70 : -40);
        wp.set(R_ORB, sheetY(R_ORB, dep) + oy, R_ORB * 0.6);
        tMarble.show(wp, win(t, 0.23, 0.25, 0.3, 0.32), mobile ? -60 : 40, mobile ? 70 : 60);
        wp.copy(a.pos);
        tLens.show(wp, win(t, 0.33, 0.345, 0.375, 0.385), 0, mobile ? -120 : -150);
        tRing.show(wp, win(t, 0.39, 0.4, 0.43, 0.445), 0, mobile ? -120 : -150);
        tScale.show(wp, win(t, 0.39, 0.4, 0.43, 0.445), 0, mobile ? 118 : 150);
        wp.copy(bhW);
        tBH.show(wp, win(t, 0.49, 0.51, 0.55, 0.57), mobile ? 42 : 0, mobile ? 120 : 150);
        if (mobile) { wp.copy(bhW); } else wp.copy(a.pos);
        const side = mobile ? 42 : 0, up = mobile ? 0 : -95;
        const upM = mobile ? 118 : 0;
        tSpag.show(wp, win(t, 0.56, 0.575, 0.61, 0.625), side, up + upM);
        tFrozen.show(wp, win(t, 0.625, 0.635, 0.66, 0.67), side, up + upM);
        wp.copy(bhW);
        tWave.show(wp, win(t, 0.67, 0.68, 0.72, 0.735), mobile ? 42 : 0, mobile ? 120 : -150);
        if (mobile) wp.copy(bhW); else wp.copy(a.pos);
        tOut.show(wp, win(t, 0.75, 0.765, 0.81, 0.83), side, up + upM);
      },
      dispose() {
        tags.dispose();
        scope.remove();
        for (const x of disposables) x.dispose?.();
      },
    };
  },
};
