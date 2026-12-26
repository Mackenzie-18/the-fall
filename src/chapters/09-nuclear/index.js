// Chapter 9, Nuclear and Particle Physics. Signature moment: fission and the Higgs.
// 1. Rutherford: the apple turns into an atom, mostly empty. α particles stream through it; most
//    pass straight on, a few swing hard or bounce back off a tiny heavy nucleus (real Coulomb orbits).
// 2. Fission: a neutron strikes the apple-nucleus. It wobbles, pinches and splits into two smaller
//    apples (barium and krypton, sized by mass number) plus three neutrons, which split three more
//    nuclei, then nine. A readout does the mass-defect sum with real masses.
// 3. Higgs field: a lattice of field points fills space. A photon crosses it untouched; an electron
//    stirs it a little; the apple wades through, the field clinging to it like honey (an analogy).
//
// Try it: click (tap) the nucleus, or press "Fire a neutron" in the dock. Either one replays the
// fission window, so a fresh neutron flies in and the whole chain runs again: 1 + 3 + 9 = 13 fissions.
// From outside the fission window the page lands on it first. The dock keeps a running total
// ("fissions 26 · 4.51 GeV") of every fission played forwards while the chapter is current, with the
// readout's own energy per fission (the mass defect × 931.494 MeV/u), so the two always agree.
import { seg, sstep, ease, clamp, lerp, win, rng, TAU } from '../../core/util.js';
import { camFrame, camFollow, createTags, cue } from '../common.js';

const Y_R = -7, Y_F = -13.5, Y_HT = -22, Y_HB = -34;

export default {
  create(ctx) {
    const { THREE, mobile, oy } = ctx;
    const group = new THREE.Group();
    const disposables = [];
    const keep = (...xs) => { disposables.push(...xs); return xs[0]; };
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
    const green = new THREE.Color('#7CFF4F'), amber = new THREE.Color('#FFB020');
    const dummy = new THREE.Object3D();

    // ── 1. Rutherford scattering ──
    // Repulsive Coulomb force per unit mass k/r², speed 1 far away; head-on closest approach D.
    const A_SCALE = mobile ? 2.1 : 2.6, X0 = mobile ? 3.4 : 5.2, D = 0.075, K = D / 2;
    const NTR = mobile ? 44 : 64, R = rng(1911);
    const special = [0.012, -0.028, 0.055, -0.09];       // a few close passes, so backscatter is seen
    const tracks = [];
    let vcount = 0;
    for (let i = 0; i < NTR; i++) {
      const b = i < special.length ? special[i] : (R() * 2 - 1) * A_SCALE * 0.62;
      const start = i < special.length ? [3.2, 6.0, 8.4, 4.6][i] : R() * 9;
      let x = -X0, y = b, vx = 1, vy = 0, tt = 0;
      const pts = [x, y], ts = [0];
      let since = 0;
      while (Math.abs(x) <= X0 + 0.01 && Math.abs(y) <= X0 && tt < 40) {
        const r2 = x * x + y * y, r = Math.sqrt(r2);
        const dt = clamp(0.004 * r2 / (D * D), 0.0004, 0.01);
        const f = K / (r2 * r);
        vx += f * x * dt; vy += f * y * dt; x += vx * dt; y += vy * dt; tt += dt; since += dt;
        if (since >= 0.06) { pts.push(x, y); ts.push(tt); since = 0; }
      }
      pts.push(x, y); ts.push(tt);
      const defl = Math.abs(Math.atan2(vy, vx));
      tracks.push({ pts, ts, start, defl, n: ts.length });
      vcount += (ts.length - 1) * 2;
    }
    const trPos = new Float32Array(vcount * 3), trT = new Float32Array(vcount), trS = new Float32Array(vcount), trD = new Float32Array(vcount);
    let o = 0;
    for (const tr of tracks) {
      for (let j = 0; j < tr.n - 1; j++) {
        for (const k of [j, j + 1]) {
          trPos[o * 3] = tr.pts[k * 2]; trPos[o * 3 + 1] = tr.pts[k * 2 + 1]; trPos[o * 3 + 2] = 0;
          trT[o] = tr.ts[k]; trS[o] = tr.start; trD[o] = clamp(tr.defl / 1.2); o++;
        }
      }
    }
    const trGeo = keep(new THREE.BufferGeometry());
    trGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3));
    trGeo.setAttribute('aT', new THREE.BufferAttribute(trT, 1));
    trGeo.setAttribute('aS', new THREE.BufferAttribute(trS, 1));
    trGeo.setAttribute('aD', new THREE.BufferAttribute(trD, 1));
    const trMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { uNow: { value: 0 }, uOp: { value: 0 }, uA: { value: green.clone() }, uB: { value: amber.clone() } },
      vertexShader: `attribute float aT, aS, aD; uniform float uNow; varying float vAge, vD;
        void main(){ vAge = (uNow - aS) - aT; vD = aD; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uOp; uniform vec3 uA, uB; varying float vAge, vD;
        void main(){ if (vAge < 0.0) discard;
          float a = exp(-vAge * 0.9) + 0.07 + 0.5 * smoothstep(0.15, 0.6, vD);   // swung tracks stay drawn
          gl_FragColor = vec4(mix(uA, uB, smoothstep(0.1, 0.5, vD)) * a * uOp, 1.0); }`,
    }));
    const trLines = new THREE.LineSegments(trGeo, trMat);
    trLines.position.y = Y_R; trLines.frustumCulled = false; trLines.renderOrder = 5;
    group.add(trLines);
    // α heads
    const hdPos = new Float32Array(NTR * 3), hdA = new Float32Array(NTR);
    const hdGeo = keep(new THREE.BufferGeometry());
    hdGeo.setAttribute('position', new THREE.BufferAttribute(hdPos, 3));
    hdGeo.setAttribute('aA', new THREE.BufferAttribute(hdA, 1));
    const hdMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { uOp: { value: 0 }, uPx: { value: 9 * dpr } },
      vertexShader: 'attribute float aA; uniform float uPx; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uPx * aA; }',
      fragmentShader: 'uniform float uOp; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-r * r * 3.5) * vA * uOp; gl_FragColor = vec4(vec3(0.85, 1.0, 0.7) * a, 1.0); }',
    }));
    const heads = new THREE.Points(hdGeo, hdMat);
    heads.position.y = Y_R; heads.frustumCulled = false; heads.renderOrder = 6;
    group.add(heads);
    // the nucleus: a hot point at the atom's centre
    const nucMat = keep(new THREE.MeshBasicMaterial({ color: amber.clone().multiplyScalar(2.2), transparent: true, depthTest: false }));
    const nucleus = new THREE.Mesh(keep(new THREE.SphereGeometry(0.06, 20, 14)), nucMat);
    nucleus.position.y = Y_R; nucleus.renderOrder = 7;
    group.add(nucleus);
    const T_SPAN = 21;

    // ── 2. fission chain ──
    // Generation 0 is the apple. Generations 1 and 2 are other U-235 nuclei, drawn as nucleon clusters.
    const SPREAD = mobile ? 0.5 : 0.85, GEN_DY = mobile ? 1.55 : 2.3;
    const nuclei = [];
    const T0 = 0.405, T_GEN = 0.055;
    nuclei.push({ x: 0, y: Y_F, gen: 0, ts: T0, parent: -1 });
    for (let i = 0; i < 3; i++) nuclei.push({ x: (i - 1) * 2.7 * SPREAD, y: Y_F - GEN_DY, gen: 1, ts: T0 + T_GEN + (i - 1) * 0.006, parent: 0 });
    for (let p = 1; p <= 3; p++) for (let i = 0; i < 3; i++) {
      nuclei.push({ x: nuclei[p].x + (i - 1) * 0.92 * SPREAD, y: Y_F - 2 * GEN_DY - Math.abs(i - 1) * 0.25, gen: 2, ts: T0 + 2 * T_GEN + ((p * 3 + i) % 5 - 2) * 0.004, parent: p });
    }
    const RN = rng(235);
    for (const n of nuclei) { const a = RN() * TAU; n.ax = Math.cos(a); n.ay = Math.sin(a) * 0.6; n.az = Math.sin(a) * 0.4; }
    const NUC = 34, cl = [], CS = mobile ? 0.62 : 1;   // nucleon offsets in a ball, first 20 go with the heavy fragment
    for (let i = 0; i < NUC; i++) {
      const y = 1 - (2 * (i + 0.5)) / NUC, r = Math.sqrt(1 - y * y), th = i * 2.39996;
      const rr = 0.29 * CS * Math.cbrt((i + 1) / NUC);
      cl.push([Math.cos(th) * r * rr, y * rr, Math.sin(th) * r * rr, i % 2]);
    }
    const NCL = nuclei.length - 1;
    const nucGeo = keep(new THREE.SphereGeometry(0.09, 14, 10));
    const nucMatI = keep(new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05, emissive: new THREE.Color('#1b3010'), transparent: true }));
    const inst = new THREE.InstancedMesh(nucGeo, nucMatI, NCL * NUC);
    const cP = new THREE.Color('#FF9A3C'), cN = new THREE.Color('#9FB59A');
    for (let i = 0; i < NCL * NUC; i++) inst.setColorAt(i, cl[i % NUC][3] ? cP : cN);
    inst.instanceColor.needsUpdate = true;
    inst.frustumCulled = false;
    group.add(inst);
    // neutrons: 3 out of each fission, plus the first one in
    const NNEU = nuclei.length * 3 + 1;
    const neuMat = keep(new THREE.MeshStandardMaterial({ color: '#E8F2E4', emissive: new THREE.Color('#6a8a60'), roughness: 0.3 }));
    const neutrons = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.1, 14, 10)), neuMat, NNEU);
    neutrons.frustumCulled = false;
    group.add(neutrons);
    // flashes
    const flMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {},
      vertexShader: 'attribute float aF; varying float vF; varying vec2 vU; void main(){ vF = aF; vU = uv * 2.0 - 1.0; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vF; varying vec2 vU; void main(){ float r = length(vU); float q = (r - 0.5 - 0.4 * (1.0 - vF)) * 9.0; float ring = exp(-q * q); float core = exp(-r * r * 9.0) * vF; gl_FragColor = vec4(vec3(1.0, 0.85, 0.45) * (ring * 0.9 + core * 1.6) * vF, 1.0); }',
    }));
    const flGeo = keep(new THREE.PlaneGeometry(2.6, 2.6));
    const flA = new Float32Array(nuclei.length);
    flGeo.setAttribute('aF', new THREE.InstancedBufferAttribute(flA, 1));
    const flashes = new THREE.InstancedMesh(flGeo, flMat, nuclei.length);
    flashes.frustumCulled = false;
    group.add(flashes);
    // the two fragments of the apple: barium-141 and krypton-92, each sized by (A/236)^(1/3)
    const fragBa = ctx.ghost({ stem: true }), fragKr = ctx.ghost({ stem: false });
    group.add(fragBa, fragKr);
    fragBa.userData.setOpacity(0); fragKr.userData.setOpacity(0);
    const S_BA = Math.cbrt(141 / 236), S_KR = Math.cbrt(92 / 236);

    // readout: real masses (u). U-235 + n → Ba-141 + Kr-92 + 3n
    const M_U = 235.04393, M_N = 1.008665, M_BA = 140.914411, M_KR = 91.926156;
    const before = M_U + M_N, after = M_BA + M_KR + 3 * M_N, dm = before - after, MEV = dm * 931.494;
    const ro = document.createElement('div');
    ro.className = 'scope scope--fission';
    ro.setAttribute('aria-hidden', 'true');
    ro.innerHTML = `<span class="scope__title">mass defect &nbsp;<i>²³⁵U + n → ¹⁴¹Ba + ⁹²Kr + 3n</i></span>
      <dl class="ledger">
        <dt>before</dt><dd>${before.toFixed(3)} u</dd>
        <dt>after</dt><dd>${after.toFixed(3)} u</dd>
        <dt class="ledger__hi">missing Δm</dt><dd class="ledger__hi">${dm.toFixed(3)} u</dd>
        <dt>E = Δm c²</dt><dd>≈ ${Math.round(MEV)} MeV</dd>
      </dl>
      <span class="scope__foot"><b class="ledger__count">fissions 0</b><b class="ledger__energy">0 MeV</b></span>`;
    ro.style.opacity = '0';
    ctx.hud.append(ro);
    const rows = ro.querySelectorAll('dt, dd');
    const roCount = ro.querySelector('.ledger__count'), roE = ro.querySelector('.ledger__energy');
    let lastRo = -1, lastRows = -1, lastFis = -1;
    const fmtE = (e) => (e > 1000 ? `${(e / 1000).toFixed(2)} GeV` : `${Math.round(e)} MeV`);

    // ── 3. Higgs field ──
    const FX = mobile ? 2.6 : 5.4, NX = mobile ? 20 : 34, NY = mobile ? 52 : 60, NZ = mobile ? 4 : 5;
    const NF = NX * NY * NZ, fPos = new Float32Array(NF * 3), fH = new Float32Array(NF), RF = rng(2012);
    let fi = 0;
    for (let ix = 0; ix < NX; ix++) for (let iy = 0; iy < NY; iy++) for (let iz = 0; iz < NZ; iz++) {
      fPos[fi * 3] = -FX + (2 * FX * (ix + 0.5 + (RF() - 0.5) * 0.5)) / NX;
      fPos[fi * 3 + 1] = Y_HB + ((Y_HT - Y_HB) * (iy + 0.5 + (RF() - 0.5) * 0.5)) / NY;
      fPos[fi * 3 + 2] = -1.6 + (3.2 * (iz + 0.5 + (RF() - 0.5) * 0.5)) / NZ;
      fH[fi] = RF(); fi++;
    }
    const fGeo = keep(new THREE.BufferGeometry());
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    fGeo.setAttribute('aH', new THREE.BufferAttribute(fH, 1));
    const fMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uM: { value: [new THREE.Vector3(0, 99, 0), new THREE.Vector3(0, 99, 0), new THREE.Vector3(0, 99, 0)] },
        uK: { value: [0, 0, 0] }, uT: { value: 0 }, uOp: { value: 0 }, uPx: { value: 4.2 * dpr },
        uC: { value: green.clone() }, uHot: { value: new THREE.Color('#EFFFD8') },
      },
      vertexShader: `uniform vec3 uM[3]; uniform float uK[3]; uniform float uT, uPx; attribute float aH; varying float vG, vH;
        void main(){
          vec3 p = position; float g = 0.0;
          for (int i = 0; i < 3; i++) {
            // a teardrop: the field gathers round the mover and clings behind it (above, where it came from)
            vec3 d = uM[i] - p; d.y = d.y < 0.0 ? d.y * 0.4 : d.y;
            float w = uK[i] * exp(-dot(d, d) / 1.1);
            p += (uM[i] - p) * w * 0.42; g += w;
          }
          p += 0.035 * vec3(sin(uT * 1.3 + aH * 40.0), cos(uT * 1.1 + aH * 31.0), 0.0);
          vG = clamp(g, 0.0, 1.0); vH = aH;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uPx * (0.7 + 0.6 * aH + 1.4 * vG) * (8.0 / -mv.z);
        }`,
      fragmentShader: `uniform float uOp; uniform vec3 uC, uHot; varying float vG, vH;
        void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-r * r * 4.0) * (0.42 + 0.4 * vH + 1.2 * vG) * uOp;
          gl_FragColor = vec4(mix(uC, uHot, vG) * a, 1.0); }`,
    }));
    const field = new THREE.Points(fGeo, fMat);
    field.frustumCulled = false;
    group.add(field);
    // the photon (a streak) and the electron (a small sphere)
    const phMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFE59A').multiplyScalar(2.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const photon = new THREE.Mesh(keep(new THREE.SphereGeometry(0.07, 12, 8)), phMat);
    photon.scale.set(1, 9, 1);
    group.add(photon);
    const elMat = keep(new THREE.MeshStandardMaterial({ color: '#BFE6FF', emissive: new THREE.Color('#3a7bb0'), emissiveIntensity: 1.2, roughness: 0.3, transparent: true }));
    const electron = new THREE.Mesh(keep(new THREE.SphereGeometry(0.13, 20, 14)), elMat);
    group.add(electron);
    const LANE = mobile ? 1.05 : 2.2;

    // ── tags ──
    const tags = createTags(ctx);
    const tAlpha = tags.add('alpha (α) particles →', 'tag tag--pill');
    const tEmpty = tags.add('most fly straight through: the atom is almost all empty space', 'tag tag--pill tag--wrap');
    const tBack = tags.add('a few swing round or bounce back off a tiny, heavy nucleus', 'tag tag--pill tag--wrap');
    const tNucS = tags.add('nucleus drawn ~1,000× too big', 'tag tag--note');
    const tNeu = tags.add('a slow neutron', 'tag tag--pill');
    const tSplit = tags.add('it splits: barium + krypton + 3 neutrons', 'tag tag--pill tag--wrap');
    const tLess = tags.add('the pieces weigh a little less than the whole', 'tag tag--pill tag--wrap');
    const tChain = tags.add('each neutron splits another nucleus: a chain reaction', 'tag tag--pill tag--wrap');
    const tField = tags.add('the Higgs field fills all of space', 'tag tag--pill');
    const tPh = tags.add('a photon ignores it: no mass, light speed', 'tag tag--pill tag--wrap');
    const tEl = tags.add('an electron feels it a little', 'tag tag--pill tag--wrap');
    const tHoney = tags.add('the apple’s particles feel it strongly: like wading through honey (an analogy for mass)', 'tag tag--pill tag--wrap');

    const cHit = cue(0.395, () => ctx.sound.play('thud'));
    const cSplit = cue(T0, () => ctx.sound.play('zap'));
    const cG1 = cue(T0 + T_GEN, () => ctx.sound.play('click'));
    const cG2 = cue(T0 + 2 * T_GEN, () => ctx.sound.play('chime'));
    const cHig = cue(0.64, () => ctx.sound.play('whoosh'));

    const wp = new THREE.Vector3(), tgt = new THREE.Vector3(), off = new THREE.Vector3(), v3 = new THREE.Vector3();
    const tA = new THREE.Vector3(), oA = new THREE.Vector3(), tB0 = new THREE.Vector3(), oB0 = new THREE.Vector3(), tB = new THREE.Vector3(), oB = new THREE.Vector3(), tC = new THREE.Vector3(), oC = new THREE.Vector3();
    const n0in = new THREE.Vector3(mobile ? -2.4 : -4.2, Y_F + (mobile ? 2 : 2.6), 0.4);
    const fragPos = (sgn, scale, u, out) => out.set(sgn * (mobile ? 1.0 : 1.75) * ease.outQuart(u) * (sgn > 0 ? 1 : 1.25), Y_F + 0.25 * ease.outQuart(u), 0);

    // ── Try it ──────────────────────────────────────────────────────────────
    // Click targets: the Rutherford nucleus (instance 0) and the 13 nuclei of the chain, as invisible
    // spheres a little bigger than what is drawn, so a tap on a phone lands.
    const F_A = 0.35, F_END = 0.535;                       // the neutron's start; just after the 9th split
    const hitGeo = keep(new THREE.SphereGeometry(1, 12, 8));
    const hitMat = keep(new THREE.MeshBasicMaterial({ visible: false }));
    const hits = new THREE.InstancedMesh(hitGeo, hitMat, nuclei.length + 1);
    dummy.position.set(0, Y_R, 0); dummy.scale.setScalar(0.55); dummy.updateMatrix(); hits.setMatrixAt(0, dummy.matrix);
    nuclei.forEach((N, i) => { dummy.position.set(N.x, N.y, 0); dummy.scale.setScalar(N.gen ? 0.55 * CS : 1.1); dummy.updateMatrix(); hits.setMatrixAt(i + 1, dummy.matrix); });
    hits.instanceMatrix.needsUpdate = true;
    hits.computeBoundingSphere();
    group.add(hits);
    let curT = 0, isActive = false, wasActive = false, prevT = -1, total = 0, fires = 0;
    const hitOn = () => isActive && ((curT > 0.08 && curT < 0.31) || (curT > 0.34 && curT < 0.6));
    const fire = () => {
      fires++;
      // inside the window: land on its end if the reader is short of it, else replay in place up to where they are
      if (isActive && curT > 0.33 && curT < 0.6) ctx.replay(F_A, clamp(curT, F_END, 0.6), { duration: 3.2 });
      else ctx.replay(F_A, F_END, { duration: 3.2, jump: true });
      ctx.controls.used();
    };
    ctx.input.target({ objects: [hits], enabled: hitOn, onTap: fire });
    const W_FIRE = [0.08, 0.6];   // Rutherford's nucleus and the chain reaction, not the Higgs field after them
    ctx.controls.hint(mobile ? 'Tap the nucleus' : 'Click the nucleus', W_FIRE);
    ctx.controls.button('Fire a neutron', fire, { icon: '→', replaces: 'replay', when: W_FIRE });
    const counter = ctx.controls.counter({ label: 'Fissions so far and the energy they released', when: W_FIRE });
    const paintCount = () => counter.set(`fissions ${total} · ${fmtE(total * MEV)}`);
    paintCount();

    return {
      group,
      qa: {
        fire,
        /** Screen point of the Rutherford nucleus (i = 0) or chain nucleus i (1–13) — group-local coordinates. */
        hitAt: (i) => (i === 0 ? { x: 0, y: Y_R, z: 0 } : { x: nuclei[i - 1].x, y: nuclei[i - 1].y, z: 0 }),
        state: () => ({
          t: curT, total, fires, energy: total * MEV, mev: MEV, text: counter.el?.textContent ?? null,
          ledger: `${roCount.textContent} · ${roE.textContent}`, hitOn: hitOn(), n: nuclei.length,
        }),
      },
      update(t, s, active, vis) {
        const time = s.time;
        // the running total: every nucleus whose split time t passes going forwards while the chapter is current
        curT = t; isActive = active;
        // (a step under 0.1: a scroll or a replay, not a jump that skipped the chain unseen)
        if ((active || wasActive) && prevT >= 0 && t > prevT && t - prevT < 0.1) {
          let n = 0; for (const N of nuclei) if (N.ts > prevT && N.ts <= t) n++;
          if (n) { total += n; paintCount(); }
        }
        prevT = t; wasActive = active;
        // ── Rutherford ──
        const now = seg(t, 0.08, 0.3) * T_SPAN;
        const rOn = win(t, 0.07, 0.1, 0.3, 0.34) * vis;
        trLines.visible = heads.visible = rOn > 0.01;
        nucleus.visible = rOn > 0.01;
        trMat.uniforms.uNow.value = now; trMat.uniforms.uOp.value = rOn; hdMat.uniforms.uOp.value = rOn;
        nucMat.opacity = rOn;
        if (heads.visible) {
          for (let i = 0; i < NTR; i++) {
            const tr = tracks[i], tl = now - tr.start;
            let a = 0, x = -X0, y = 0;
            if (tl > 0 && tl < tr.ts[tr.n - 1]) {
              let j = 0; while (j < tr.n - 2 && tr.ts[j + 1] < tl) j++;
              const f = clamp((tl - tr.ts[j]) / Math.max(1e-6, tr.ts[j + 1] - tr.ts[j]));
              x = lerp(tr.pts[j * 2], tr.pts[j * 2 + 2], f); y = lerp(tr.pts[j * 2 + 1], tr.pts[j * 2 + 3], f); a = 1;
            }
            hdPos[i * 3] = x; hdPos[i * 3 + 1] = y; hdPos[i * 3 + 2] = 0; hdA[i] = a;
          }
          hdGeo.attributes.position.needsUpdate = true; hdGeo.attributes.aA.needsUpdate = true;
        }

        // ── fission ──
        const fOn = win(t, 0.33, 0.37, 0.58, 0.62) * vis;
        inst.visible = neutrons.visible = flashes.visible = fOn > 0.01;
        nucMatI.opacity = fOn;
        if (inst.visible) {
          let ni = 0, k = 0;
          for (let n = 1; n < nuclei.length; n++) {
            const N = nuclei[n], u = (t - N.ts) / 0.05;
            const wob = u < 0 ? 0.08 * Math.sin(time * 9 + n) * sstep(-0.6, 0, u) : 0;
            const sep = u > 0 ? ease.outQuart(clamp(u / 1.6)) : 0;
            const fade = u > 0 ? 1 - sstep(1.2, 2.4, u) : 1;
            for (let i = 0; i < NUC; i++) {
              const c = cl[i], heavy = i < 20, sg = heavy ? 1 : -1.3;
              const d = sep * 0.75 * sg;
              dummy.position.set(N.x + c[0] * (1 + wob) + N.ax * d, N.y + c[1] * (1 - wob) + N.ay * d, c[2] + N.az * d);
              dummy.scale.setScalar(fade * fOn * CS);
              dummy.updateMatrix(); inst.setMatrixAt(k++, dummy.matrix);
            }
          }
          inst.instanceMatrix.needsUpdate = true;
          // neutrons: index 0 is the incoming one; then 3 per fission
          const putN = (x, y, z, sc) => { dummy.position.set(x, y, z); dummy.scale.setScalar(sc); dummy.updateMatrix(); neutrons.setMatrixAt(ni++, dummy.matrix); };
          const u0 = seg(t, 0.355, 0.395);
          putN(lerp(n0in.x, 0, u0), lerp(n0in.y, Y_F, u0), lerp(n0in.z, 0, u0), u0 > 0 && u0 < 1 ? fOn : 0);
          for (let n = 0; n < nuclei.length; n++) {
            const N = nuclei[n];
            for (let c = 0; c < 3; c++) {
              const child = N.gen < 2 ? nuclei[1 + (N.gen === 0 ? c : 3 + (n - 1) * 3 + c)] : null;
              let x, y, z = 0, sc = 0;
              if (child) {
                const u = clamp((t - N.ts) / (child.ts - N.ts));
                x = lerp(N.x, child.x, u); y = lerp(N.y, child.y, u); sc = u > 0 && u < 1 ? fOn : 0;
              } else {
                const u = clamp((t - N.ts) / 0.08), ang = (n * 1.7 + c * 2.1);
                x = N.x + Math.cos(ang) * u * 2.4; y = N.y + Math.sin(ang) * u * 2.4; z = 0.3; sc = u > 0 && u < 1 ? fOn * (1 - u) : 0;
              }
              putN(x, y, z, sc);
            }
          }
          neutrons.instanceMatrix.needsUpdate = true;
          for (let n = 0; n < nuclei.length; n++) {
            const u = (t - nuclei[n].ts) / 0.035;
            flA[n] = u > 0 && u < 1 ? (1 - u) * fOn : 0;
            dummy.position.set(nuclei[n].x, nuclei[n].y, 0.5); dummy.scale.setScalar(n === 0 ? 0.8 : 0.42); dummy.updateMatrix();
            flashes.setMatrixAt(n, dummy.matrix);
          }
          flashes.instanceMatrix.needsUpdate = true; flGeo.attributes.aF.needsUpdate = true;
        }

        // ── Higgs field ──
        const hOn = win(t, 0.58, 0.63, 0.85, 0.9) * vis;
        field.visible = hOn > 0.01;
        fMat.uniforms.uOp.value = hOn; fMat.uniforms.uT.value = time;
        const yPh = lerp(Y_HT + 2, Y_HB - 2, seg(t, 0.655, 0.69));
        photon.visible = hOn > 0.01 && t > 0.655 && t < 0.69;
        photon.position.set(-LANE, yPh, 0.3);
        const yEl = lerp(Y_HT + 1.5, Y_HB - 1, ease.inOutSine(seg(t, 0.66, 0.8)));
        electron.visible = hOn > 0.01 && t > 0.655 && t < 0.81;
        electron.position.set(LANE, yEl, 0.3);
        elMat.opacity = hOn;
        if (field.visible) {
          const M = fMat.uniforms.uM.value, Kc = fMat.uniforms.uK.value;
          M[0].set(-LANE, yPh, 0.3); Kc[0] = 0;
          M[1].set(LANE, yEl, 0.3); Kc[1] = electron.visible ? 0.3 : 0;
        }

        if (!active) return;
        const a = s.apple;

        // ── apple ──
        if (t < 0.07) { /* default fall */ }
        else if (t < 0.34) {
          const k = ease.out(seg(t, 0.07, 0.12));
          a.pos.set(0, lerp(-0.07 * ctx.H, Y_R, k) + oy, 0);
          const big = sstep(0.08, 0.13, t) * (1 - sstep(0.29, 0.34, t));
          a.scale = lerp(1, A_SCALE, big);
          a.u.uOpacity = 1 - 0.84 * big;
          a.u.uGlow = 0.25 * big;
          a.tumbleAmt = 0.15;
          a.stem = big < 0.5;
        } else if (t < 0.62) {
          const k = ease.inOut(seg(t, 0.32, 0.37));
          a.pos.set(0, lerp(Y_R, Y_F, k) + oy, 0);
          a.tumbleAmt = 0.2 * (1 - sstep(0.37, 0.39, t));
          // the neutron lands: it wobbles, pinches into a waist, and splits
          const w = seg(t, 0.395, T0);
          if (w > 0) {
            a.stretchAxis.set(1, 0, 0);
            a.squash = 1 + 0.18 * Math.sin(w * 22) * (1 - w) + 0.55 * w * w;
          }
          a.visible = t < T0;
          // the fragments
          const fu = seg(t, T0, T0 + 0.07);
          fragBa.userData.setOpacity(t >= T0 && t < 0.62 ? 1 - sstep(0.6, 0.62, t) : 0);
          fragKr.userData.setOpacity(t >= T0 ? (1 - sstep(0.54, 0.58, t)) : 0);
          fragPos(1, S_BA, fu, fragBa.position); fragBa.scale.setScalar(S_BA);
          fragPos(-1, S_KR, fu, fragKr.position); fragKr.scale.setScalar(S_KR);
          fragBa.rotation.set(0.3 + time * 0.2, time * 0.35, 0.2); fragKr.rotation.set(-0.2, -time * 0.4, time * 0.25);
          fragBa.userData.u.uRipeness.value = fragKr.userData.u.uRipeness.value = a.u.uRipeness;
          const glo = Math.max(0, 1 - (t - T0) / 0.04);
          fragBa.userData.u.uGlow.value = fragKr.userData.u.uGlow.value = 0.45 * glo * (t >= T0 ? 1 : 0);
          // the heavy fragment glides back to the centre and becomes the apple again
          if (t > 0.55) {
            const g = ease.inOut(seg(t, 0.55, 0.62));
            fragBa.position.x = lerp(fragBa.position.x, 0, g); fragBa.position.y = lerp(fragBa.position.y, Y_F - 1.2, g);
            fragBa.scale.setScalar(lerp(S_BA, 1, g));
            if (t > 0.6) { a.visible = true; a.pos.set(fragBa.position.x, fragBa.position.y + oy, 0); a.scale = fragBa.scale.x; a.u.uOpacity = sstep(0.6, 0.615, t); }
          }
        } else {
          fragBa.userData.setOpacity(0); fragKr.userData.setOpacity(0);
          // wading through the field, slowly, then out of it and on down
          const y0 = Y_F - 1.2, yIn = Y_HT + 0.6, yOut = Y_HB + 2.5;
          let y;
          if (t < 0.66) y = lerp(y0, yIn, ease.inOut(seg(t, 0.62, 0.66)));
          else if (t < 0.86) y = lerp(yIn, yOut, seg(t, 0.66, 0.86));
          else y = lerp(yOut, -ctx.H, ease.in(seg(t, 0.86, 1)));
          a.pos.set(0, y + oy, 0);
          a.tumbleAmt = 0.08 + 0.4 * sstep(0.86, 0.92, t);
          a.u.uGlow = 0.2 * win(t, 0.66, 0.7, 0.82, 0.86);
          const M = fMat.uniforms.uM.value, Kc = fMat.uniforms.uK.value;
          M[2].set(0, y, 0); Kc[2] = 1.0 * win(t, 0.64, 0.68, 0.84, 0.88);
        }
        if (t < 0.62) { fMat.uniforms.uK.value[2] = 0; }

        // ── fx ──
        const flash = Math.max(0, 1 - Math.abs(t - T0) / 0.008);
        s.fx.flash = 0.5 * flash; s.fx.flashColor.setRGB(1, 0.85, 0.5);
        s.fx.bloom = 0.7 + 0.25 * fOn * sstep(T0, T0 + 0.01, t) + 0.2 * hOn;
        s.fx.ca = 0.4 * flash;
        cHit(t); cSplit(t); cG1(t); cG2(t); cHig(t);

        // ── camera ──
        camFollow(s, ctx);
        const wIn = sstep(0.07, 0.13, t), toB0 = ease.inOut(seg(t, 0.31, 0.37)), toB = ease.inOut(seg(t, 0.41, 0.47)), toC = ease.inOut(seg(t, 0.58, 0.65)), away = sstep(0.87, 0.95, t);
        tA.set(mobile ? 0 : 0.5, Y_R + oy - (mobile ? 0.7 : 0), 0); oA.set(0, 0.2, mobile ? 15.5 : 10.5);
        tB0.set(mobile ? 0 : 0.5, Y_F + oy + (mobile ? 0.7 : -0.1), 0); oB0.set(0, 0.6, mobile ? 10 : 7.5);
        // (phones: the chain sits a little lower, so the fragments clear the mass-defect readout)
        tB.set(mobile ? 0 : 1.2, Y_F - GEN_DY + oy + (mobile ? 0.4 : -0.1), 0); oB.set(0, 1.6, mobile ? 21 : 17.5);
        tC.set(mobile ? 0 : 0.5, a.pos.y - (mobile ? 1.7 : 0.2), 0); oC.set(0, 0.4, mobile ? 13 : 10);
        tgt.copy(tA).lerp(tB0, toB0).lerp(tB, toB).lerp(tC, toC); off.copy(oA).lerp(oB0, toB0).lerp(oB, toB).lerp(oC, toC);
        camFrame(s, tgt, off, wIn * (1 - away));

        // ── HUD ──
        const rv = Math.round(win(t, 0.405, 0.42, 0.57, 0.6) * 100) / 100;
        if (rv !== lastRo) { ro.style.opacity = String(rv); lastRo = rv; }
        if (rv > 0) {
          const nr = Math.round(clamp((t - 0.41) / 0.025, 0, 4) * 2);
          if (nr !== lastRows) { rows.forEach((el, i) => el.classList.toggle('is-on', i < nr)); lastRows = nr; }
          let fis = 0; for (const N of nuclei) if (t >= N.ts) fis++;
          if (fis !== lastFis) {
            roCount.textContent = `fissions ${fis}`;
            roE.textContent = fmtE(fis * MEV);
            lastFis = fis;
          }
        }

        // ── tags ──
        wp.set(-X0 * (mobile ? 0.45 : 0.82), Y_R + A_SCALE * (mobile ? 0.95 : 0.7) + oy, 0);
        tAlpha.show(wp, win(t, 0.1, 0.12, 0.26, 0.29), 0, 0);
        wp.set(0, Y_R + oy, 0);
        tEmpty.show(wp, win(t, 0.14, 0.16, 0.2, 0.215), 0, mobile ? -122 : -190);
        tBack.show(wp, win(t, 0.215, 0.23, 0.275, 0.29), 0, mobile ? -122 : -190);
        tNucS.show(wp, win(t, 0.22, 0.235, 0.275, 0.29), 0, mobile ? 122 : 190);
        tNeu.show(v3.set(lerp(n0in.x, 0, seg(t, 0.355, 0.395)), lerp(n0in.y, Y_F, seg(t, 0.355, 0.395)) + oy, 0), win(t, 0.36, 0.37, 0.385, 0.395), 0, -34);
        wp.set(0, Y_F + oy, 0);
        tSplit.show(wp, win(t, 0.41, 0.42, 0.44, 0.45), 0, mobile ? 115 : -110);
        tLess.show(wp, win(t, 0.45, 0.46, 0.49, 0.5), 0, mobile ? 45 : -110);
        wp.set(0, Y_F - 2 * GEN_DY + oy, 0);
        tChain.show(wp, win(t, 0.5, 0.51, 0.55, 0.565), 0, mobile ? 55 : 80);
        wp.set(0, Y_HT - 1 + oy, 0);
        tField.show(wp, win(t, 0.62, 0.635, 0.655, 0.665), 0, mobile ? 40 : -130);
        wp.set(mobile ? 0 : -LANE, Y_HT - 4 + oy, 0);
        tPh.show(wp, win(t, 0.665, 0.675, 0.7, 0.71), mobile ? 0 : -40, mobile ? -60 : -60);
        wp.copy(electron.position); wp.y += oy;
        tEl.show(wp, win(t, 0.71, 0.72, 0.74, 0.75), mobile ? -50 : 40, mobile ? -60 : -60);
        wp.copy(a.pos);
        tHoney.show(wp, win(t, 0.75, 0.765, 0.82, 0.84), 0, mobile ? 110 : -140);
      },
      dispose() {
        tags.dispose();
        ro.remove();
        inst.dispose(); neutrons.dispose(); flashes.dispose(); hits.dispose();
        fragBa.userData.mat.dispose(); fragKr.userData.mat.dispose();
        for (const x of disposables) x.dispose?.();
      },
    };
  },
};
