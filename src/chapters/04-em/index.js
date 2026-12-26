// Chapter 4, Electricity, Magnetism and Light. Signature moment: Lenz braking.
// The apple, now a magnet, falls through a copper coil. The changing flux drives a current
// (glowing charges running round the turns), and that current pushes back: the apple slows
// while a ghost of it, with no coil, drops straight past. The EMF trace on the scope is
// computed from the same flux, ε = −dΦ/dt, so it shows the real two-lobed signal.
// Then the apple radiates (E and B in phase, at right angles, travelling at c), and finally it
// falls through the fan of colours a prism makes, ray-traced with Snell's law.
//
// Try it: "Coil: open" breaks the circuit and replays the fall. An EMF is still induced (the scope
// shows it, larger and quicker, with the closed-circuit trace dashed for comparison), but with no
// current there is nothing to push back: the apple falls freely, level with the ghost. At the prism,
// the cursor (a sideways drag on touch) or the "Prism angle" slider tilts the glass up to ±8° and the
// Snell trace reruns live. The fan barely moves, because the prism sits near minimum deviation.
import { seg, sstep, ease, clamp, lerp, win, TAU } from '../../core/util.js';
import { camFrame, camFollow, createTags, cue } from '../common.js';

// ── the coil and the magnetic drag, precomputed ──
const YC = -10.8, COIL_R = 0.72, COIL_HALF = 1.2, TURNS = 9;
const T0 = 0.2, T1 = 0.44;                 // scroll window of the fall through the coil (τ: 0 → 1)
const Y0 = -T0 * 40, V0 = 40 * (T1 - T0);  // enters at the default fall speed
const G = 6, Y_END = -13.4;

/** Flux of a vertical dipole at height y through all the turns: Σ R² / (R² + z²)^{3/2}. */
function flux(y) {
  let f = 0;
  for (let i = 0; i < TURNS; i++) {
    const yl = YC - COIL_HALF + (2 * COIL_HALF * i) / (TURNS - 1);
    const z = y - yl;
    f += (COIL_R * COIL_R) / (COIL_R * COIL_R + z * z) ** 1.5;
  }
  return f;
}
const dFlux = (y) => (flux(y + 1e-3) - flux(y - 1e-3)) / 2e-3;

/** Fall with drag c·(dΦ/dy)²·v (the induced current's force). Returns y and v sampled over τ ∈ [0, 1]. */
function simulate(c, n, ys, vs) {
  let y = Y0, v = V0;
  const sub = 20, dt = 1 / (n - 1) / sub;
  ys[0] = y; vs[0] = v;
  for (let i = 1; i < n; i++) {
    for (let k = 0; k < sub; k++) {
      const d = dFlux(y);
      v += (G - c * d * d * v) * dt;
      y -= v * dt;
    }
    ys[i] = y; vs[i] = v;
  }
  return y;
}

// ── the prism ──
const A_PRISM = Math.PI / 3, SIDE = 1.8;
/** Refractive index, Cauchy form; the dispersion term is about 7× crown glass so the fan is visible. */
const nOf = (lam) => 1.505 + 0.028 * (1 / (lam * lam) - 1 / (0.55 * 0.55)); // λ in µm
/** Wavelength (µm) to linear-ish RGB, after Bruton. */
function lamRGB(lam, out) {
  const w = lam * 1000;
  let r = 0, g = 0, b = 0;
  if (w < 440) { r = (440 - w) / 60; b = 1; }
  else if (w < 490) { g = (w - 440) / 50; b = 1; }
  else if (w < 510) { g = 1; b = (510 - w) / 20; }
  else if (w < 580) { r = (w - 510) / 70; g = 1; }
  else if (w < 645) { r = 1; g = (645 - w) / 65; }
  else r = 1;
  const f = w < 420 ? 0.3 + 0.7 * (w - 380) / 40 : w > 680 ? 0.3 + 0.7 * (750 - w) / 70 : 1;
  return out.setRGB(r * f, g * f, b * f);
}
/** Vector form of Snell's law in 2D. d, n unit; n points against d. Returns false on total internal reflection. */
function refract(d, n, eta, out) {
  const cosi = -(d.x * n.x + d.y * n.y);
  const k = 1 - eta * eta * (1 - cosi * cosi);
  if (k < 0) return false;
  const c = eta * cosi - Math.sqrt(k);
  out.set(eta * d.x + c * n.x, eta * d.y + c * n.y).normalize();
  return true;
}
/** Ray p + t·d against segment a–b; returns t or -1. */
function hit(p, d, a, b) {
  const ex = b.x - a.x, ey = b.y - a.y;
  const den = d.x * ey - d.y * ex;
  if (Math.abs(den) < 1e-9) return -1;
  const t = ((a.x - p.x) * ey - (a.y - p.y) * ex) / den;
  const u = ((a.x - p.x) * d.y - (a.y - p.y) * d.x) / den;
  return u >= 0 && u <= 1 && t > 0 ? t : -1;
}

export default {
  create(ctx) {
    const { THREE, mobile } = ctx;
    const group = new THREE.Group();
    const disposables = [];
    const own = (x) => (disposables.push(x), x);
    const oy = ctx.oy;
    const V2 = THREE.Vector2;

    // ── fall through the coil: tune the drag so the apple leaves the coil at Y_END when τ = 1 ──
    const NS = 241;
    const ys = new Float32Array(NS), vs = new Float32Array(NS), emf = new Float32Array(NS);
    {
      let lo = 0, hi = 50;
      for (let i = 0; i < 40; i++) { const c = (lo + hi) / 2; if (simulate(c, NS, ys, vs) < Y_END) lo = c; else hi = c; }
      simulate((lo + hi) / 2, NS, ys, vs);
    }
    let emfMax = 0;
    for (let i = 0; i < NS; i++) { emf[i] = dFlux(ys[i]) * vs[i]; emfMax = Math.max(emfMax, Math.abs(emf[i])); } // ε = −dΦ/dt = (dΦ/dy)·v when y falls at speed v
    const sample = (arr, tau) => { const f = clamp(tau) * (NS - 1), i = Math.min(NS - 2, Math.floor(f)); return lerp(arr[i], arr[i + 1], f - i); };
    const phi0 = flux(Y0);
    // circuit open: no current, so no braking: free fall (the ghost's path), with its own, larger EMF
    const yFree = (tau) => Y0 - V0 * tau - 0.5 * G * tau * tau;
    const Y_FREE_END = yFree(1);
    const emfOpen = new Float32Array(NS);
    let emfOpenMax = 0;
    for (let i = 0; i < NS; i++) { const tau = i / (NS - 1); emfOpen[i] = dFlux(yFree(tau)) * (V0 + G * tau); emfOpenMax = Math.max(emfOpenMax, Math.abs(emfOpen[i])); }

    // copper coil: a helix tube
    class Helix extends THREE.Curve {
      getPoint(u, out = new THREE.Vector3()) {
        const a = u * TURNS * TAU;
        return out.set(Math.cos(a) * COIL_R, YC + COIL_HALF - u * 2 * COIL_HALF, Math.sin(a) * COIL_R);
      }
    }
    const helix = new Helix();
    const copper = own(new THREE.MeshStandardMaterial({ color: '#C47A45', metalness: 0.85, roughness: 0.32, emissive: '#000000' }));
    const coil = new THREE.Mesh(own(new THREE.TubeGeometry(helix, 600, 0.045, 10, false)), copper);
    group.add(coil);
    // two leads to the scope
    const leadMat = own(new THREE.LineBasicMaterial({ color: '#8E6A4C', transparent: true, opacity: 0.8 }));
    // the upper lead has a knife switch: the blade lifts when the circuit is opened
    const LY = YC + COIL_HALF + 0.15, SW0 = COIL_R + 1.35, SW1 = COIL_R + 1.8;
    const lead = new THREE.Line(own(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(COIL_R, YC + COIL_HALF, 0), new THREE.Vector3(COIL_R + 0.9, LY, 0), new THREE.Vector3(SW0, LY, 0),
    ])), leadMat);
    const leadB = new THREE.Line(own(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(SW1, LY, 0), new THREE.Vector3(COIL_R + 2.4, LY, 0)])), leadMat);
    const blade = new THREE.Line(own(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(SW1 - SW0, 0, 0)])), leadMat);
    blade.position.set(SW0, LY, 0);
    const lead2 = new THREE.Line(own(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(COIL_R, YC - COIL_HALF, 0), new THREE.Vector3(COIL_R + 0.9, YC - COIL_HALF - 0.15, 0), new THREE.Vector3(COIL_R + 2.4, YC - COIL_HALF - 0.15, 0),
    ])), leadMat);
    if (!mobile) group.add(lead, leadB, blade, lead2);

    // the current: charges running along the wire, moved by the flux itself (q ∝ −ΔΦ)
    const NQ = mobile ? 140 : 220;
    const qPos = new Float32Array(NQ * 3);
    const qGeo = own(new THREE.BufferGeometry());
    qGeo.setAttribute('position', new THREE.BufferAttribute(qPos, 3));
    const qMat = own(new THREE.PointsMaterial({ color: '#7FC4FF', size: mobile ? 0.11 : 0.085, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    const charges = new THREE.Points(qGeo, qMat);
    charges.frustumCulled = false;
    group.add(charges);

    // dipole field lines that travel with the apple: r = L sin²θ, in three planes
    const fieldGroup = new THREE.Group();
    group.add(fieldGroup);
    const fieldMat = own(new THREE.LineBasicMaterial({ color: '#6FA8FF', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    {
      const pts = [];
      for (const Lr of [0.75, 1.1, 1.6, 2.3]) {
        for (let side = -1; side <= 1; side += 2) {
          for (let i = 0; i < 64; i++) {
            const th0 = 0.18 + (i / 64) * (Math.PI - 0.36), th1 = 0.18 + ((i + 1) / 64) * (Math.PI - 0.36);
            const r0 = Lr * Math.sin(th0) ** 2, r1 = Lr * Math.sin(th1) ** 2;
            pts.push(side * r0 * Math.sin(th0), r0 * Math.cos(th0), 0, side * r1 * Math.sin(th1), r1 * Math.cos(th1), 0);
          }
        }
      }
      const g = own(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      for (let k = 0; k < 3; k++) { const l = new THREE.LineSegments(g, fieldMat); l.rotation.y = (k * Math.PI) / 3; fieldGroup.add(l); }
    }

    // the ghost: the same apple with no coil, in free fall
    const ghost = ctx.ghost({ stem: true });
    ghost.userData.setOpacity(0);
    const GX = mobile ? -1.55 : -1.9;
    group.add(ghost);

    // ── the wave: E (blue) and B (violet), in phase, at right angles ──
    const NW = mobile ? 161 : 241, XW = mobile ? 5 : 7.5;
    const ePos = new Float32Array(NW * 3), bPos = new Float32Array(NW * 3);
    const NST = Math.floor(NW / 4) + 1;
    const sPos = new Float32Array(NST * 12);
    const mkLine = (arr, color, Ctor) => {
      const g = own(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const m = own(new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }));
      const l = new Ctor(g, m); l.frustumCulled = false; return l;
    };
    const eLine = mkLine(ePos, '#6FA8FF', THREE.Line), bLine = mkLine(bPos, '#B98CFF', THREE.Line), sticks = mkLine(sPos, '#8EA6FF', THREE.LineSegments);
    const axisLine = mkLine(new Float32Array([-XW, 0, 0, XW, 0, 0]), '#8E9BD0', THREE.Line);
    const wave = new THREE.Group();
    wave.add(eLine, bLine, sticks, axisLine);
    group.add(wave);

    // ── the prism ──
    const Y_PR = -26.6, X_PR = mobile ? -0.55 : 0.3;
    const hS = SIDE * Math.sqrt(3) / 2;
    const P_L = new V2(X_PR - SIDE / 2, Y_PR - hS / 3), P_R = new V2(X_PR + SIDE / 2, Y_PR - hS / 3), P_T = new V2(X_PR, Y_PR + (2 * hS) / 3);
    const triShape = new THREE.Shape([P_L, P_R, P_T]);
    const glass = own(new THREE.MeshPhysicalMaterial({ color: '#BFD4FF', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }));
    const prismGeo = own(new THREE.ExtrudeGeometry(triShape, { depth: 1.2, bevelEnabled: false }));
    prismGeo.translate(-X_PR, -Y_PR, -0.6); // about its centroid (X_PR, Y_PR), so it can tilt in place
    const prism = new THREE.Mesh(prismGeo, glass);
    const edgeMat = own(new THREE.LineBasicMaterial({ color: '#DCE6FF', transparent: true, opacity: 0 }));
    const edges = new THREE.LineSegments(own(new THREE.EdgesGeometry(prismGeo)), edgeMat);
    const pivot = new THREE.Group();
    pivot.position.set(X_PR, Y_PR, 0);
    pivot.add(prism, edges);
    group.add(pivot);

    // trace the rays: white beam in at θ₁ ≈ 50° on the left face, out through the right face
    const nLeft = new V2();
    nLeft.set(P_T.y - P_L.y, -(P_T.x - P_L.x)).normalize().negate(); // outward normal of the left face
    if (nLeft.x > 0) nLeft.negate();
    const nRight = new V2(P_R.y - P_T.y, -(P_R.x - P_T.x)).normalize();
    if (nRight.x < 0) nRight.negate();
    const entry = new V2().lerpVectors(P_L, P_T, 0.42);
    const inward = nLeft.clone().negate();
    const th1 = (50 * Math.PI) / 180;
    // incident direction: rotate the inward normal by +θ₁ (beam rising from the lower left)
    const dIn = new V2(inward.x * Math.cos(th1) - inward.y * Math.sin(th1), inward.x * Math.sin(th1) + inward.y * Math.cos(th1));
    if (dIn.y < 0) dIn.set(inward.x * Math.cos(-th1) - inward.y * Math.sin(-th1), inward.x * Math.sin(-th1) + inward.y * Math.cos(-th1));
    const BEAM_LEN = 6;
    const src = entry.clone().addScaledVector(dIn, -BEAM_LEN);

    const NR = 28, FAN = mobile ? 7 : 9, MID = NR >> 1;
    const lam = new Float32Array(NR), nIdx = new Float32Array(NR), ex = [], dOut = [], inner = [];
    const rayCol = [];
    for (let i = 0; i < NR; i++) {
      const L = 0.4 + (0.3 * i) / (NR - 1); // violet → red
      lam[i] = L; nIdx[i] = nOf(L);
      ex.push(new V2()); dOut.push(new V2()); inner.push(new V2());
      rayCol.push(lamRGB(L, new THREE.Color()));
    }
    // the trace, rerun live when the prism tilts: its corners turned about the centroid by the tilt
    // (counter-clockwise positive, so θ₁ = 50° − tilt), the fixed beam's entry point found on the
    // turned left face, then Snell's law at both faces. No allocations: everything below is reused.
    const C = new V2(X_PR, Y_PR), qL = new V2(), qR = new V2(), qT = new V2(), nL = new V2(), nR = new V2(), nRin = new V2();
    const ent = new V2(), xs = new V2(), ds = new V2(), di = new V2();
    let beamLen = BEAM_LEN;
    const turn = (p, out, c, s) => { const x = p.x - C.x, y = p.y - C.y; return out.set(C.x + x * c - y * s, C.y + x * s + y * c); };
    function corners(deg) {
      const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
      turn(P_L, qL, c, s); turn(P_R, qR, c, s); turn(P_T, qT, c, s);
      nL.set(qT.y - qL.y, -(qT.x - qL.x)).normalize(); if (nL.x > 0) nL.negate();   // outward, left face
      nR.set(qR.y - qT.y, -(qR.x - qT.x)).normalize(); if (nR.x < 0) nR.negate();   // outward, right face
      nRin.copy(nR).negate();
      const tb = hit(src, dIn, qL, qT);
      if (tb < 0) return false;
      ent.copy(src).addScaledVector(dIn, tb);
      return true;
    }
    /** One ray of refractive index n through the turned prism: exit point X, exit direction dO. */
    function ray(n, X, dO, dI) {
      if (!refract(dIn, nL, 1 / n, dI)) return false;
      const th = hit(ent, dI, qT, qR);
      if (th < 0) return false;
      X.copy(ent).addScaledVector(dI, th);
      return refract(dI, nRin, n, dO);
    }
    /** Deviation of the middle (green) ray, in degrees, at a tilt. */
    function deviation(deg) {
      if (!corners(deg) || !ray(nIdx[MID], xs, ds, di)) return NaN;
      return (Math.acos(clamp(dIn.x * ds.x + dIn.y * ds.y, -1, 1)) * 180) / Math.PI;
    }
    const D_MIN = ((2 * Math.asin(nIdx[MID] * Math.sin(A_PRISM / 2)) - A_PRISM) * 180) / Math.PI; // n = sin((A + D_min)/2) / sin(A/2)
    // fan mesh: a quad between each pair of neighbouring rays, coloured per vertex
    const fanPos = new Float32Array((NR - 1) * 6 * 3), fanCol = new Float32Array((NR - 1) * 6 * 3);
    const innerPos = new Float32Array((NR - 1) * 6 * 3), innerCol = new Float32Array((NR - 1) * 6 * 3);
    {
      let p = 0;
      const putC = (arr, c) => { arr[p] = c.r; arr[p + 1] = c.g; arr[p + 2] = c.b; p += 3; };
      for (let i = 0; i < NR - 1; i++) { const a = rayCol[i], b = rayCol[i + 1]; putC(fanCol, a); putC(fanCol, b); putC(fanCol, b); putC(fanCol, a); putC(fanCol, b); putC(fanCol, a); }
      p = 0;
      for (let i = 0; i < NR - 1; i++) { const a = rayCol[i], b = rayCol[i + 1]; putC(innerCol, a); putC(innerCol, a); putC(innerCol, b); putC(innerCol, a); putC(innerCol, a); putC(innerCol, a); }
    }
    const fa = new V2(), fb = new V2();
    let pp = 0;
    const putP = (arr, v) => { arr[pp] = v.x; arr[pp + 1] = v.y; arr[pp + 2] = 0; pp += 3; };
    function traceRays(deg) {
      if (!corners(deg)) return false;
      for (let i = 0; i < NR; i++) if (ray(nIdx[i], xs, ds, di)) { ex[i].copy(xs); dOut[i].copy(ds); inner[i].copy(di); }
      entry.copy(ent);
      beamLen = ent.distanceTo(src);
      pp = 0;
      for (let i = 0; i < NR - 1; i++) {
        fa.copy(ex[i]).addScaledVector(dOut[i], FAN); fb.copy(ex[i + 1]).addScaledVector(dOut[i + 1], FAN);
        putP(fanPos, ex[i]); putP(fanPos, ex[i + 1]); putP(fanPos, fb);
        putP(fanPos, ex[i]); putP(fanPos, fb); putP(fanPos, fa);
      }
      pp = 0;
      for (let i = 0; i < NR - 1; i++) { putP(innerPos, entry); putP(innerPos, ex[i]); putP(innerPos, ex[i + 1]); putP(innerPos, entry); putP(innerPos, entry); putP(innerPos, entry); }
      return true;
    }
    traceRays(0);
    const fanGeo = own(new THREE.BufferGeometry());
    fanGeo.setAttribute('position', new THREE.BufferAttribute(fanPos, 3));
    fanGeo.setAttribute('color', new THREE.BufferAttribute(fanCol, 3));
    const fanMat = own(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const fan = new THREE.Mesh(fanGeo, fanMat);
    fan.frustumCulled = false;
    const innerGeo = own(new THREE.BufferGeometry());
    innerGeo.setAttribute('position', new THREE.BufferAttribute(innerPos, 3));
    innerGeo.setAttribute('color', new THREE.BufferAttribute(innerCol, 3));
    const innerFan = new THREE.Mesh(innerGeo, fanMat);
    // the white beam: a thin quad, grown with scroll
    const beamGeo = own(new THREE.PlaneGeometry(1, 0.07));
    beamGeo.translate(0.5, 0, 0);
    const beamMat = own(new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(src.x, src.y, 0.01);
    beam.rotation.z = Math.atan2(dIn.y, dIn.x);
    group.add(beam, innerFan, fan);

    // where the apple crosses the fan: a vertical path at X_A, and the height of each ray there
    const X_A = ex[MID].x + dOut[MID].x * FAN * (mobile ? 0.36 : 0.5);
    const bandY = new Float32Array(NR);
    let bandTop = 0, bandBot = 0;
    function bands() {
      for (let i = 0; i < NR; i++) bandY[i] = ex[i].y + (dOut[i].y * (X_A - ex[i].x)) / dOut[i].x;
      bandTop = Math.max(bandY[0], bandY[NR - 1]); bandBot = Math.min(bandY[0], bandY[NR - 1]);
    }
    bands();
    const Y_FAN_IN = bandTop + 0.75, Y_FAN_OUT = bandBot - 0.75; // the apple's path is set for the untilted prism

    // ── apple path keyframes outside the coil ──
    const Y_W = -16.2;

    // ── HUD: scope with the EMF trace ──
    const tags = createTags(ctx);
    const scope = document.createElement('div');
    scope.className = 'scope';
    scope.setAttribute('aria-hidden', 'true');
    // the trace as an SVG path; the open circuit's is drawn on its own scale, with the closed one dashed on that scale
    const pathOf = (arr, max) => { let d = ''; for (let i = 0; i < NS; i += 2) d += `${i ? 'L' : 'M'}${((i / (NS - 1)) * 240).toFixed(1)} ${(50 - (arr[i] / max) * 38).toFixed(1)}`; return d; };
    const dClosed = pathOf(emf, emfMax), dOpen = pathOf(emfOpen, emfOpenMax), dRef = pathOf(emf, emfOpenMax);
    scope.innerHTML = `<span class="scope__title"><span class="scope__name">induced EMF</span> &nbsp;<i>ε = −dΦ/dt</i></span>
      <svg viewBox="-4 0 248 100" preserveAspectRatio="none"><line x1="0" y1="50" x2="240" y2="50" class="scope__zero"/><path d="${dRef}" class="scope__ref" style="opacity:0"/><path d="${dClosed}" pathLength="1" class="scope__trace"/><circle r="3.2" class="scope__dot" cx="0" cy="50"/></svg>
      <span class="scope__foot"><b>magnet enters</b><b class="scope__mode" hidden><i></i>closed circuit</b><b>leaves</b></span>`;
    scope.style.opacity = '0';
    ctx.hud.append(scope);
    const trace = scope.querySelector('.scope__trace');
    const sdot = scope.querySelector('.scope__dot');
    const sref = scope.querySelector('.scope__ref'), smode = scope.querySelector('.scope__mode'), sname = scope.querySelector('.scope__name');
    let lastP = -1, lastScope = -1, scopeOpen = false;

    const tN = tags.add('N', 'tag tag--pole'), tS = tags.add('S', 'tag tag--pole tag--pole-s');
    const tGhost = tags.add('the same apple, no coil', 'tag tag--pill');
    const tLenz = tags.add('the current pushes back: the apple slows', 'tag tag--pill tag--wrap');
    const tCur = tags.add('induced current', 'tag');
    const tE = tags.add('<b>E</b> electric', 'tag tag--wave');
    const tB = tags.add('<b>B</b> magnetic', 'tag tag--wave tag--wave-b');
    const tC = tags.add('both travel at c = 299 792 458 m/s', 'tag tag--pill tag--wrap');
    const tWhite = tags.add('white light', 'tag');
    const tBend = tags.add('violet bends most, red least', 'tag tag--pill tag--wrap');
    const tExag = tags.add('colour spread exaggerated ~7×', 'tag tag--note');
    const tOpen = tags.add('circuit open: an EMF, but no current, so nothing pushes back', 'tag tag--pill tag--wrap');
    const tDev = tags.add('', 'tag tag--pill tag--wrap');

    const cIn = cue(0.235, () => ctx.sound.play('zap'));
    const cOut = cue(0.4, () => ctx.sound.play('zap'));
    const cWave = cue(0.49, () => ctx.sound.play('whoosh'));
    const cPrism = cue(0.665, () => ctx.sound.play('chime'));

    const wp = new THREE.Vector3(), tgt = new THREE.Vector3(), off = new THREE.Vector3();
    const tA = new THREE.Vector3(), oA = new THREE.Vector3(), tB2 = new THREE.Vector3(), oB = new THREE.Vector3(), tC2 = new THREE.Vector3(), oC = new THREE.Vector3();
    const glowC = new THREE.Color();
    const q3 = new THREE.Vector3();

    /** The apple's local y over the whole chapter. */
    function appleY(t, ow = 0) {
      if (t < T0) return -t * ctx.H;
      if (t < T1) { const tau = (t - T0) / (T1 - T0); return lerp(sample(ys, tau), yFree(tau), ow); } // ow: circuit open
      if (t < 0.5) return lerp(lerp(Y_END, Y_FREE_END, ow), Y_W, ease.out(seg(t, T1, 0.5)));
      if (t < 0.6) return Y_W - 0.6 * seg(t, 0.5, 0.6);
      if (t < 0.7) return lerp(Y_W - 0.6, Y_FAN_IN, ease.inOut(seg(t, 0.6, 0.7)));
      if (t < 0.88) return lerp(Y_FAN_IN, Y_FAN_OUT, ease.inOutSine(seg(t, 0.7, 0.88)));
      return lerp(Y_FAN_OUT, -ctx.H, ease.in(seg(t, 0.88, 1)));
    }
    const appleX = (t) => lerp(0, X_A, ease.inOut(seg(t, 0.6, 0.7))) * (1 - ease.inOut(seg(t, 0.88, 0.97)));

    // ── try it: the coil switch and the prism tilt ──
    const T_PR0 = 0.66, T_PR1 = 0.9, TILT = 8;
    const cm = { open: false, w: 0 };       // circuit open, and its eased weight
    const pr = { deg: 0, w: 0, want: 0, src: '', seen: 0, was: false, traced: 0 }; // tilt (degrees, CCW +) and its weight
    const qs = { y: 0, gy: 0, yb: 0, qOn: 0, lenz: 0, openTag: 0, cur: 0, dev: 0 };
    let curT = 0, isActive = false, now = 0, jumpUntil = 0, lastTr = NaN;
    const prismOn = () => isActive && curT > T_PR0 && curT < T_PR1;
    const fmtTilt = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(Number.isInteger(v) ? 0 : 1)}°`;
    const tiltFromX = (x) => -TILT * (2 * clamp(x / window.innerWidth) - 1); // cursor right: the glass turns clockwise
    let slider = null, toggle = null;
    const setTilt = (deg, src) => { pr.deg = clamp(deg, -TILT, TILT); pr.src = src; pr.want = 1; if (src !== 'slider') slider?.set(Math.round(pr.deg * 2) / 2); ctx.controls.used(); };
    const setOpen = (open) => { cm.open = open; toggle?.set(!open); ctx.controls.used(); ctx.replay(0.16, 0.45, { duration: 3.2, jump: true }); };
    const catcher = new THREE.Mesh(own(new THREE.PlaneGeometry(60, 60)), own(new THREE.MeshBasicMaterial({ visible: false })));
    catcher.position.set(X_PR, Y_PR, -6);
    group.add(catcher);
    ctx.input.target({
      objects: [catcher], field: true, drag: true, cursor: 'ew-resize',
      enabled: () => prismOn() && ctx.input.state.type !== 'mouse',
      onDrag: (i) => { if (Math.abs(i.dx) > Math.abs(i.dy)) setTilt(tiltFromX(i.x), 'pointer'); },
    });
    const W_COIL = [0.13, 0.48], W_PRISM = [T_PR0 - 0.02, T_PR1];
    ctx.controls.hint('Open the coil to see what changes', W_COIL);
    ctx.controls.hint(mobile ? 'Drag sideways to tilt the prism' : 'Move the cursor to tilt the prism', W_PRISM);
    toggle = ctx.controls.toggle({ label: 'Coil', states: ['closed', 'open'], value: true, onChange: (closed) => setOpen(!closed), when: W_COIL });
    slider = ctx.controls.slider({
      label: 'Prism angle', min: -TILT, max: TILT, step: 0.5, value: 0, when: W_PRISM,
      format: (v) => `${fmtTilt(v)} · D ${deviation(v).toFixed(1)}°`,
      onInput: (v) => { setTilt(v, 'slider'); if (!prismOn() && isActive && now > jumpUntil) { jumpUntil = now + 2.5; ctx.replay(0.74, 0.78, { duration: 0.5, jump: true }); } },
    });
    const devOf = (i) => (Math.acos(clamp(dIn.x * dOut[i].x + dIn.y * dOut[i].y, -1, 1)) * 180) / Math.PI;

    return {
      group,
      qa: {
        setOpen: (open) => setOpen(open),
        setTilt: (deg) => setTilt(deg, 'slider'),
        state: () => ({
          open: cm.open, w: cm.w, ...qs, toggle: toggle?.value, blade: blade.rotation.z, scopeOpen, scopeName: sname.textContent,
          peakRatio: emfOpenMax / emfMax, tilt: pr.deg * pr.w, tw: pr.w, src: pr.src, rot: (pivot.rotation.z * 180) / Math.PI,
          nMid: nIdx[MID], dMin: D_MIN, beamLen, ex0: [ex[0].x, ex[0].y], tag: tDev.el.textContent, slider: slider?.value,
        }),
      },
      update(t, s, active, vis) {
        const time = s.time;
        curT = t; isActive = active; now = time;
        // the reader's choices last while they stay in the chapter; a fresh pass tells the original story
        if (!active && (cm.open || cm.w > 0 || pr.w > 0)) { cm.open = false; cm.w = 0; toggle?.set(true); pr.w = 0; pr.want = 0; pr.src = ''; }
        cm.w += ((cm.open ? 1 : 0) - cm.w) * (1 - Math.exp(-s.dt * 8));
        if (Math.abs(cm.w - (cm.open ? 1 : 0)) < 0.002) cm.w = cm.open ? 1 : 0;
        const ow = cm.w;
        const tau = clamp((t - T0) / (T1 - T0));
        const y = appleY(t, ow), x = appleX(t), yC = ow > 0 ? appleY(t, 0) : y;
        const inCoil = t >= T0 && t <= T1;
        const e = (inCoil ? sample(emf, tau) / emfMax : 0) * (1 - ow); // the current's share: none with the circuit open

        // coil and current
        const coilOn = 1 - sstep(0.46, 0.52, t);
        coil.visible = coilOn > 0.01 && vis > 0.01;
        copper.emissive.setRGB(0.05 * Math.abs(e), 0.25 * Math.abs(e), 0.6 * Math.abs(e));
        const qOn = clamp(Math.abs(e) * 1.6) * vis * coilOn;
        charges.visible = qOn > 0.01;
        qMat.opacity = qOn;
        if (charges.visible) {
          const phase = (flux(t < T0 ? -t * ctx.H : y) - phi0) * 0.06; // charge moved ∝ −ΔΦ: reverses when the flux starts falling
          for (let i = 0; i < NQ; i++) {
            let u = (i / NQ + phase) % 1; if (u < 0) u += 1;
            helix.getPoint(u, q3);
            qPos[i * 3] = q3.x * 1.0; qPos[i * 3 + 1] = q3.y; qPos[i * 3 + 2] = q3.z;
          }
          qGeo.attributes.position.needsUpdate = true;
        }
        const fieldOn = sstep(0.15, 0.21, t) * (1 - sstep(0.45, 0.5, t)) * vis;
        fieldGroup.visible = fieldOn > 0.01;
        fieldMat.opacity = 0.38 * fieldOn;
        fieldGroup.position.set(x, y, 0);

        // ghost in free fall from the same start
        const gy = Y0 - V0 * tau - 0.5 * G * tau * tau;
        ghost.position.set(GX, gy, 0);
        ghost.userData.setOpacity(inCoil ? 0.32 * sstep(0, 0.04, tau) * (1 - sstep(0.75, 0.95, tau)) * vis : 0);
        ghost.userData.u.uRipeness.value = s.apple.u.uRipeness;
        blade.rotation.z = 0.6 * ow;
        qs.y = y; qs.gy = gy; qs.yb = yC; qs.qOn = qOn;

        // wave
        const wOn = win(t, 0.47, 0.52, 0.6, 0.64) * vis;
        wave.visible = wOn > 0.01;
        if (wave.visible) {
          wave.position.set(0, Y_W - 0.6 * seg(t, 0.5, 0.6), 0);
          const front = XW * 1.05 * sstep(0.47, 0.57, t);
          const A = mobile ? 0.55 : 0.7, k = TAU / (mobile ? 1.6 : 2.2), w = 2.6;
          let si = 0;
          for (let i = 0; i < NW; i++) {
            const xx = -XW + (2 * XW * i) / (NW - 1), ax = Math.abs(xx);
            const env = clamp((front - ax) / 0.8) * clamp(ax / 0.35);
            const ph = Math.sin(k * ax - w * time) * A * env;
            const sgn = xx < 0 ? -1 : 1;             // E × B must point along the direction of travel
            ePos[i * 3] = xx; ePos[i * 3 + 1] = ph; ePos[i * 3 + 2] = 0;
            bPos[i * 3] = xx; bPos[i * 3 + 1] = 0; bPos[i * 3 + 2] = sgn * ph;
            if (i % 4 === 0 && si < NST) {
              const o = si * 12;
              sPos[o] = xx; sPos[o + 1] = 0; sPos[o + 2] = 0; sPos[o + 3] = xx; sPos[o + 4] = ph; sPos[o + 5] = 0;
              sPos[o + 6] = xx; sPos[o + 7] = 0; sPos[o + 8] = 0; sPos[o + 9] = xx; sPos[o + 10] = 0; sPos[o + 11] = sgn * ph;
              si++;
            }
          }
          eLine.geometry.attributes.position.needsUpdate = true;
          bLine.geometry.attributes.position.needsUpdate = true;
          sticks.geometry.attributes.position.needsUpdate = true;
          eLine.material.opacity = wOn; bLine.material.opacity = wOn; sticks.material.opacity = 0.35 * wOn; axisLine.material.opacity = 0.35 * wOn;
        }

        // prism tilt: the cursor (a sideways drag on touch, or the slider) turns the glass; the trace reruns
        const ps = ctx.input.state;
        const inPr = prismOn();
        if (!pr.was) pr.seen = ps.lastMove;   // a cursor resting since before the window opened is not a gesture
        pr.was = inPr;
        if (inPr && ps.type === 'mouse' && ps.on && !ps.blocked && ps.lastMove > pr.seen) { pr.seen = ps.lastMove; setTilt(tiltFromX(ps.x), 'pointer'); }
        if (pr.src === 'pointer' && ps.type === 'mouse' && (!ps.on || ps.blocked)) pr.want = 0;
        if (!inPr && !(pr.src === 'slider' && now < jumpUntil)) pr.want = 0; // a slider used away from the prism waits out its jump
        pr.w += (pr.want - pr.w) * (1 - Math.exp(-s.dt * 6));
        if (pr.want === 0 && pr.w < 0.002) { pr.w = 0; if (pr.src) slider?.set(0); pr.src = ''; }
        if (pr.want === 1 && pr.w > 0.998) pr.w = 1;
        const tilt = pr.deg * pr.w;
        if (tilt !== pr.traced && (Math.abs(tilt - pr.traced) > 0.005 || tilt === 0)) {
          if (traceRays(tilt)) { bands(); fanGeo.attributes.position.needsUpdate = true; innerGeo.attributes.position.needsUpdate = true; }
          pr.traced = tilt;
        }
        pivot.rotation.z = (tilt * Math.PI) / 180;

        // prism
        const prOn = win(t, 0.6, 0.65, 0.92, 0.97) * vis;
        prism.visible = edges.visible = prOn > 0.01;
        glass.opacity = 0.16 * prOn; edgeMat.opacity = 0.75 * prOn;
        const beamGrow = ease.out(seg(t, 0.64, 0.68));
        beam.visible = beamGrow > 0.001 && prOn > 0.01;
        beam.scale.x = beamLen * beamGrow;
        beamMat.opacity = prOn;
        const fanGrow = sstep(0.675, 0.71, t);
        fan.visible = innerFan.visible = fanGrow > 0.01 && prOn > 0.01;
        fanMat.opacity = 0.62 * fanGrow * prOn;

        if (!active) return;

        // ── apple ──
        const a = s.apple;
        a.pos.set(x, y + oy, 0);
        if (t > 0.2 && t < 0.46) a.tumbleAmt = 0.25;           // a magnet keeps its axis: little tumbling
        if (wave.visible) a.pos.y += Math.sin(-2.6 * time) * 0.05 * wOn; // the source: an oscillating charge
        // inside the fan, the apple takes the colour of the band it is in
        let gl = 0;
        if (fan.visible) {
          const yy = y;
          let best = 0;
          for (let i = 0; i < NR; i++) if (Math.abs(bandY[i] - yy) < Math.abs(bandY[best] - yy)) best = i;
          const inFan = clamp(1 - (yy - bandTop) / 0.5) * clamp(1 - (bandBot - yy) / 0.5);
          gl = inFan * fanGrow;
          glowC.copy(rayCol[best]);
        }
        const gc = Math.abs(e);
        if (gl > 0) { a.u.uGlow = 0.5 * gl; a.u.uGlowColor.copy(glowC); }
        else if (gc > 0) { a.u.uGlow = 0.35 * gc; a.u.uGlowColor.setRGB(0.3, 0.55, 1); }
        s.fx.bloom = 0.7 + 0.35 * gc + 0.4 * fanGrow * prOn;

        cIn(t); cOut(t); cWave(t); cPrism(t);

        // ── camera: coil → wave in three-quarter view → the prism and its fan ──
        camFollow(s, ctx);
        const wA = sstep(0.14, 0.2, t), toB = ease.inOutSine(sstep(0.44, 0.52, t)), toC = ease.inOutSine(sstep(0.6, 0.68, t)), away = sstep(0.9, 0.98, t);
        // framed on the braked path: an open-circuit apple drops out of shot with the ghost
        tA.set(mobile ? -0.4 : 0.2, lerp(yC, YC, 0.55) + oy, 0); oA.set(0, 0.35, mobile ? 10.5 : 7.2);
        tB2.set(0, y + oy, 0); oB.set(mobile ? 1.6 : 2.2, mobile ? 4.2 : 3.6, mobile ? 11 : 7.6);
        tC2.set((X_PR + X_A) / 2 + (mobile ? -0.1 : 0.4), (Y_PR + (Y_FAN_IN + Y_FAN_OUT) / 2) / 2 + oy + (mobile ? -0.6 : 0), 0);
        oC.set(0, 0.2, mobile ? 17 : 9.6);
        tgt.copy(tA).lerp(tB2, toB).lerp(tC2, toC);
        off.copy(oA).lerp(oB, toB).lerp(oC, toC);
        camFrame(s, tgt, off, wA * (1 - away));

        // ── HUD ──
        const so = Math.round(win(t, 0.2, 0.24, 0.45, 0.5) * 100) / 100;
        if (so !== lastScope) { scope.style.opacity = String(so); lastScope = so; }
        if (so > 0) {
          const op = ow > 0.5;
          if (op !== scopeOpen) {
            scopeOpen = op; lastP = -1;
            trace.setAttribute('d', op ? dOpen : dClosed);
            sref.style.opacity = op ? '0.55' : '0';
            smode.hidden = !op;
            sname.textContent = op ? 'open-circuit EMF' : 'induced EMF';
          }
          const p = Math.round(tau * 400) / 400;
          if (p !== lastP) {
            trace.style.strokeDashoffset = String(1 - p);
            sdot.setAttribute('cx', (p * 240).toFixed(1));
            sdot.setAttribute('cy', (50 - (op ? sample(emfOpen, p) / emfOpenMax : sample(emf, p) / emfMax) * 38).toFixed(1));
            lastP = p;
          }
        }
        const fo = win(t, 0.17, 0.21, 0.43, 0.47);
        wp.set(x, y - 0.62 + oy, 0); tN.show(wp, fo, 0, 0);
        wp.set(x, y + 0.66 + oy, 0); tS.show(wp, fo, 0, 0);
        wp.set(GX, gy + oy, 0); tGhost.show(wp, inCoil ? win(tau, 0.02, 0.08, 0.35, 0.5) : 0, mobile ? 0 : -40, -50);
        wp.set(mobile ? 0 : COIL_R + 0.3, YC - COIL_HALF - 0.4 + oy, 0); qs.lenz = win(t, 0.3, 0.33, 0.41, 0.44) * (1 - ow); tLenz.show(wp, qs.lenz, mobile ? 0 : 90, mobile ? 30 : 0);
        // the open-circuit note sits by the coil itself (over it on a phone), clear of the scope and the cards
        if (mobile) wp.set(0, YC + 0.3 + oy, 0.8); else wp.set(-COIL_R - 0.2, YC + COIL_HALF - 0.3 + oy, 0);
        qs.openTag = win(t, 0.24, 0.27, 0.41, 0.44) * ow; tOpen.show(wp, qs.openTag, mobile ? 0 : -190, 0);
        qs.cur = clamp(Math.abs(e) * 2) * win(t, 0.22, 0.25, 0.42, 0.45);
        wp.set(COIL_R + 0.1, YC + 0.2 + oy, 0.4); tCur.show(wp, qs.cur, 58, 0);
        const wy = Y_W - 0.6 * seg(t, 0.5, 0.6) + oy, wt = win(t, 0.52, 0.55, 0.6, 0.63);
        wp.set(mobile ? 1.0 : -2.6, wy + 0.95, 0); tE.show(wp, wt);
        wp.set(mobile ? 0.9 : -2.2, wy, mobile ? 0.9 : 1.0); tB.show(wp, wt, mobile ? -20 : 0, 12);
        wp.set(0, wy - (mobile ? 1.6 : 1.3), 0); tC.show(wp, win(t, 0.53, 0.56, 0.6, 0.63));
        wp.set(src.x + dIn.x * 2, src.y + dIn.y * 2 + oy, 0); tWhite.show(wp, win(t, 0.66, 0.68, 0.86, 0.9), 0, -18);
        wp.set(X_A + 0.2, bandTop + 0.2 + oy, 0); tBend.show(wp, win(t, 0.71, 0.74, 0.86, 0.9), mobile ? -110 : 120, mobile ? -70 : -10);
        wp.set(X_PR, P_L.y - 0.4 + oy, 0); tExag.show(wp, win(t, 0.71, 0.74, 0.86, 0.9), mobile ? 40 : 0, mobile ? 30 : 6); // phone: below the white-light label
        // the tilt readout: the deviation of green light barely changes near its minimum
        qs.dev = devOf(MID);
        const tr = Math.round(tilt * 2) / 2; // the tag reads the half-degree step, traced at exactly that tilt
        if (tr !== lastTr) { tDev.text(mobile ? `tilt ${fmtTilt(tr)} · D ${deviation(tr).toFixed(1)}°, min ${D_MIN.toFixed(1)}°` : `tilt ${fmtTilt(tr)} · deviation ${deviation(tr).toFixed(1)}°, minimum ${D_MIN.toFixed(1)}°`); lastTr = tr; }
        wp.set(X_PR, P_T.y + 0.45 + oy, 0); tDev.show(wp, clamp(pr.w * 1.5) * prOn, 0, -8);
      },
      dispose() {
        tags.dispose();
        scope.remove();
        ghost.userData.mat.dispose();
        for (const x of disposables) x.dispose?.();
      },
    };
  },
};
