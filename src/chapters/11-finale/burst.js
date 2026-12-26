// The finale's last beat. The resting apple splits along ten gold seams into ten hollow 36° wedges,
// one per era. The stem and leaf drop to the grass, the glowing core and its five seeds rise, and the
// wedges settle into one ring around it, in era order, tilted so it reads as an ellipse from the camera. Every pose is a function of the scroll (u), so
// scrolling back closes the apple again; only the orbit angles run on time.
// A wedge can be plucked (it swims toward the camera, brighter) and opened: it flies to the middle
// of the screen and its two halves hinge apart while the era card unfolds from the split.
import { gsap } from 'gsap';
import { WEDGE_GLSL, WEDGE_BEGIN } from '../../apple/apple.js';
import { seg, ease, lerp, rng, TAU } from '../../core/util.js';
import { wedgeGeometry, createFaceMaterial } from './wedge.js';

const N = 10;
const HALF = Math.PI / N;            // 18°: each wedge spans ±HALF around its own angle
const HINGE = 1.32;                  // how far each half swings open (rad)

/**
 * @param ctx   the chapter context
 * @param group the chapter group (local space)
 * @param o     { rest: Vector3 apple centre at rest (local), centre: Vector3 orbit centre (local), ground, accents: Color[] }
 */
export function createBurst(ctx, group, o) {
  const { THREE, apple, mobile, reduced } = ctx;
  const disposables = [];
  const rand = rng(36);

  // ── the ten wedges: one InstancedMesh, skin (group 0) + broken faces (group 1) ──
  const geo = wedgeGeometry(-HALF, HALF, 8);
  // the wedge's pivot is the apple's axis, which lies outside the hollow shell: buttons and tags
  // anchor on the middle of its bounding box instead
  geo.computeBoundingBox();
  const mid = geo.boundingBox.getCenter(new THREE.Vector3());
  const aAng = new Float32Array(N), aAcc = new Float32Array(N * 3), aGlow = new Float32Array(N);
  for (let i = 0; i < N; i++) { aAng[i] = i * 2 * HALF; o.accents[i].toArray(aAcc, i * 3); }
  geo.setAttribute('aAng', new THREE.InstancedBufferAttribute(aAng, 1));
  geo.setAttribute('aAccent', new THREE.InstancedBufferAttribute(aAcc, 3));
  const glowAttr = new THREE.InstancedBufferAttribute(aGlow, 1);
  glowAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aGlow', glowAttr);
  const skinMat = ctx.skinMaterial({ wedge: true });
  const su = skinMat.userData.u;
  su.uRipeness.value = 1;
  const faceMat = createFaceMaterial(WEDGE_GLSL, WEDGE_BEGIN);
  const wedges = new THREE.InstancedMesh(geo, [skinMat, faceMat], N);
  wedges.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wedges.frustumCulled = false;
  wedges.visible = false;
  wedges.name = 'wedges';
  disposables.push(geo, skinMat, faceMat);
  group.add(wedges);
  // the pick target: a wedge is a thin curved shell, so a ray between its skin and its cut faces
  // misses it. One invisible ball per shard (never drawn: material.visible is false) takes the pointer.
  const bs = geo.boundingBox.getSize(new THREE.Vector3());
  const HIT_R = 0.5 * Math.max(bs.x, bs.y, bs.z) * 0.8;   // at scale 1; it scales with the shard
  const SHARD_R = 0.5 * bs.length();                       // its farthest point from its middle, at scale 1
  const hitGeo = new THREE.SphereGeometry(HIT_R, 10, 8);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hits = new THREE.InstancedMesh(hitGeo, hitMat, N);
  hits.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  hits.frustumCulled = false;
  hits.visible = false;
  hits.name = 'shard-hits';
  disposables.push(hitGeo, hitMat);
  group.add(hits);

  // ── the core and five seeds (shared apple geometry, own glowing materials) ──
  const coreMat = new THREE.MeshStandardMaterial({ color: '#E6D59A', roughness: 0.7, emissive: new THREE.Color('#F4C66A'), emissiveIntensity: 0.8 });
  const seedMat = new THREE.MeshStandardMaterial({ color: '#3B2414', roughness: 0.35, emissive: new THREE.Color('#F4D27A'), emissiveIntensity: 1.3 });
  disposables.push(coreMat, seedMat);
  const core = new THREE.Group();
  core.name = 'burst-core';
  core.visible = false;
  core.add(new THREE.Mesh(apple.geo.core, coreMat));
  // the core's reach from its own middle at scale 1 (any turn), and a seed's, for the shards' flight
  const _bb = new THREE.Box3(), _bs = new THREE.Vector3();
  if (!apple.geo.core.boundingBox) apple.geo.core.computeBoundingBox();
  const CORE_R = 0.5 * apple.geo.core.boundingBox.getSize(_bs).length();
  const CORE_CY = apple.geo.core.boundingBox.getCenter(_bs).y;    // a lathe: its middle is on its axis
  if (!apple.geo.seed.boundingBox) apple.geo.seed.computeBoundingBox();
  _bb.copy(apple.geo.seed.boundingBox);
  const SEED_R = _bb.getCenter(_bs).length() + 0.5 * _bb.getSize(_bs).length();
  const seeds = [];
  for (let i = 0; i < 5; i++) {
    const sd = new THREE.Mesh(apple.geo.seed, seedMat);
    core.add(sd); seeds.push(sd);
  }
  group.add(core);

  // ── stem and leaf, which drop to the grass (shared geometry and materials) ──
  const sl = new THREE.Group();
  sl.visible = false;
  const stem = new THREE.Mesh(apple.geo.stem, apple.materials.stem);
  const leaf = new THREE.Mesh(apple.geo.leaf, apple.materials.leaf);
  leaf.position.set(0.03, 0.4, 0.012);
  leaf.rotation.set(0.3, 0.6, -1.05);
  sl.add(stem, leaf);
  group.add(sl);

  // ── the ring: one plane, built each frame from the camera so its ellipse always faces the viewer;
  // equal spacing (era order clockwise from the right), a slow common turn, and a tumble per wedge ──
  // shards twice the first size on desktop (1.6× on a phone), the core 1.5×; the ring is wide enough,
  // and the two interleaved planes far enough apart, that no two shards or a shard and the core meet
  // (scripts/qa-orbit.mjs measures it)
  const P = mobile
    ? { R: 2.85, S: 1.68, H: 0.3, core: 3.3, open: 2.1, pullIn: 0.3 }
    : { R: 3.9, S: 2.5, H: 0.45, core: 3.9, open: 2.6, pullIn: 0 };
  const R = P.R, S_ORB = P.S, S_OPEN = P.open;
  const PLUCK = 0.15, PLUCK_PULL = 0.03;                     // a plucked shard grows to 1.15× and comes a little forward
  const RING_TILT = 0.45, RING_ROLL = -0.12, RING_W = TAU / 90;   // ~26° from face-on, so neighbours stay apart on screen too; one turn in 90 s
  let ringPhase = 0;
  const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _a1 = new THREE.Vector3(), _a2 = new THREE.Vector3(), _n = new THREE.Vector3();
  // in orbit each shard points out from the core like a petal (its long axis, the apple's, along the
  // radius) and turns slowly about that axis, showing skin, then glowing face: its narrow side is
  // always the one toward its neighbours, so the ring can stay compact without any two meeting
  const spinRate = new Float32Array(N), wob = new Float32Array(N);
  const theta = new Float32Array(N), spin = new Float32Array(N);
  const _cp = new THREE.Vector3(), _d = new THREE.Vector3();
  const _mB = new THREE.Matrix4(), _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _qS = new THREE.Quaternion(), _zA = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < N; i++) {
    spinRate[i] = (0.16 + rand() * 0.14) * (rand() < 0.5 ? -1 : 1);
    wob[i] = rand() * TAU;
    theta[i] = -(i / N) * TAU;          // clockwise on screen from the right-hand end
    spin[i] = rand() * TAU;
  }
  const qRest = [], dirOut = [], tangent = [];
  for (let i = 0; i < N; i++) {
    const a = aAng[i];
    // three's rotation about +y turns x toward -z: an angle of -a moves wedge-local +x to atan2(z, x) = a
    qRest.push(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a));
    dirOut.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
    tangent.push(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)));
  }

  // pluck: one wedge at a time; pl[] eases toward it so leaving is smooth
  const pl = new Float32Array(N);
  let pick = -1;
  // open: the wedge flying to the centre (p) and its halves hinging apart (h)
  const op = { i: -1, p: 0, h: 0 };
  const cPos = new THREE.Vector3(), cQuat = new THREE.Quaternion();
  let halves = null;

  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _p2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
  const _s = new THREE.Vector3(), _v = new THREE.Vector3(), _cam = new THREE.Vector3();
  const _x = new THREE.Vector3(1, 0, 0), _y = new THREE.Vector3(0, 1, 0);
  const worldPos = Array.from({ length: N }, () => new THREE.Vector3());
  const radius = new Float32Array(N);   // each shard's pick radius in world units (buttons and tags size from it)
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), _qI = new THREE.Quaternion();
  let lastE2 = -1;

  function halfMesh(a0, a1, i) {
    const g = wedgeGeometry(a0, a1, 4, { aAng: aAng[i], aAccent: o.accents[i], aGlow: 1 });
    const m = new THREE.Mesh(g, [skinMat, faceMat]);
    m.frustumCulled = false;
    group.add(m);
    return m;
  }
  function dropHalves() {
    if (!halves) return;
    for (const m of halves) { group.remove(m); m.geometry.dispose(); }
    halves = null;
  }

  const api = {
    mesh: hits,
    /** true once the wedges are in orbit and can be picked */
    live: false,
    worldPos,
    radius,
    get pick() { return pick; },
    get openIndex() { return op.i; },
    setPick(i) { pick = i; },

    update(u, s, vis) {
      const on = u >= 1 && vis > 0.01;
      wedges.visible = hits.visible = core.visible = sl.visible = on;
      if (!on) { api.live = false; return; }
      const dt = s.dt, time = s.time;
      const e1 = ease.outExpo(seg(u, 1, 1.1));
      const e2 = ease.inOutSine(seg(u, 1.04, 1.22));
      // where the core is this frame, and how far a shard's middle must keep from it
      const er = ease.inOutSine(seg(u, 1.0, 1.2));
      const coreSc = lerp(1, P.core, ease.inOutSine(seg(u, 1.07, 1.22)));   // it grows once the shards are clear
      _cp.lerpVectors(o.rest, o.centre, er);
      const rsNow = lerp(0.088, 0.3, er), seedSc = lerp(1, 1.7, er);
      const coreReach = coreSc * Math.max(CORE_R, Math.hypot(rsNow, Math.abs(CORE_CY)) + SEED_R * seedSc);
      api.live = e2 > 0.96;

      // skin seams stay faintly lit along the cuts
      su.uCrack.value = 1 - 0.55 * e2;
      su.uTime.value = time;

      // pluck easing; the others slow to 30 %, the plucked one to 15 %
      const k = 1 - Math.exp(-dt * 7);
      let maxPl = 0;
      for (let i = 0; i < N; i++) {
        pl[i] += ((i === pick || i === op.i ? 1 : 0) - pl[i]) * k;
        if (pl[i] > maxPl) maxPl = pl[i];
      }
      // the camera as last rendered (s.cam is still being placed by the chapter this frame)
      _cam.copy(ctx.camera.position).sub(group.position);

      // ring basis: a1 across the screen, a2 up the screen and away into depth
      _f.copy(o.centre).sub(_cam).normalize();
      _r.crossVectors(_f, _y).normalize();
      _u.crossVectors(_r, _f);
      _a1.copy(_r).multiplyScalar(Math.cos(RING_ROLL)).addScaledVector(_u, Math.sin(RING_ROLL));
      _a2.crossVectors(_f, _a1).negate();                       // the screen-up partner of a1
      _a2.multiplyScalar(Math.cos(RING_TILT)).addScaledVector(_f, Math.sin(RING_TILT));
      _n.crossVectors(_a1, _a2).normalize();                    // the ring's normal
      // the ring turns only while the shards are on it. In flight each shard aims at its home slot,
      // so the paths out and back are always the same ones (and were checked clear of each other);
      // coming back the ring unwinds to home over the last stretch, as part of the scroll
      if (!reduced && e2 > 0.96) {
        ringPhase += dt * RING_W * (1 - 0.85 * maxPl);
        if (ringPhase > Math.PI) ringPhase -= TAU;
      }
      const wq = seg(e2, 0.7, 0.96), phase = ringPhase * wq * wq * (3 - 2 * wq);

      let glowDirty = false;
      for (let i = 0; i < N; i++) {
        if (!reduced) spin[i] += dt * spinRate[i] * (1 - 0.7 * maxPl - 0.2 * pl[i]);
        const th = theta[i] - phase;
        // burst pose: straight out from the axis, lifted, tipped outward
        _p.copy(o.rest).addScaledVector(dirOut[i], 1.5 * e1);
        _p.y += 0.7 * e1;
        _q.setFromAxisAngle(tangent[i], -0.9 * e1).multiply(qRest[i]);
        // orbit pose
        _p2.copy(o.centre).addScaledVector(_a1, Math.cos(th) * R).addScaledVector(_a2, Math.sin(th) * R);
        _p2.addScaledVector(_f, (i & 1 ? -1 : 1) * P.H);       // alternate shards nearer and farther: apart in depth, not on screen
        if (!reduced) _p2.addScaledVector(_u, 0.06 * S_ORB * Math.sin(time * 0.5 + i * 1.9));
        _by.copy(_a1).multiplyScalar(Math.cos(th)).addScaledVector(_a2, Math.sin(th));   // out along the radius
        _bx.crossVectors(_by, _n);
        _q2.setFromRotationMatrix(_mB.makeBasis(_bx, _by, _n));
        _q2.multiply(_qS.setFromAxisAngle(_zA, 0.1 * Math.sin(time * 0.35 + wob[i])));     // a slight lean in the ring
        _q2.multiply(_qS.setFromAxisAngle(_y, spin[i]));                                   // the turn about its own length
        _p.lerp(_p2, e2);
        // on the way out neighbours fan apart in depth too (alternate ones to either side of the ring),
        // so two crossing paths never brush
        // and swing a little wide of the straight line, so none cuts across the middle
        const fan = Math.sin(Math.PI * e2);
        _p.addScaledVector(_n, (i & 1 ? -0.6 : 0.6) * fan);
        _p.addScaledVector(dirOut[i], 0.7 * fan);
        // it keeps its burst attitude until it is well clear, then turns to point out of the ring
        const qr = seg(e2, 0.25, 1);
        _q.slerp(_q2, qr * qr * (3 - 2 * qr));
        // grows only once it is well out, so it never meets the rising core or its neighbours on the way
        const gr = seg(e2, 0.35, 1);
        let sc = lerp(1, S_ORB, gr * gr * (3 - 2 * gr));
        // in orbit a shard turns about its own middle, not its pivot (the apple's axis, outside the
        // shell): the ring point is where it is seen, and a still pointer stays on it
        _v.copy(mid).applyQuaternion(_q);
        _p.addScaledVector(_v, -sc * e2);
        if (e2 > 0 && e2 < 1) {
          // on the way out a shard's path can cross the core's: it steps around it instead of through
          _d.copy(_p).addScaledVector(_v, sc).sub(_cp);
          _d.y -= CORE_CY * coreSc;
          const need = coreReach + SHARD_R * sc + 0.1, dl = _d.length();
          if (dl < need) _p.addScaledVector(_d, (need - dl) / Math.max(1e-4, dl));
        }
        if (!reduced && pl[i] > 0) {
          // come forward along the line of sight through that middle, growing about it
          _p.addScaledVector(_v, sc);
          _p.lerp(_cam, PLUCK_PULL * pl[i] * e2);
          // on a phone the ring sits right above the text, so a plucked shard also leans in towards the core
          if (P.pullIn) _p.addScaledVector(_by, -P.pullIn * pl[i] * e2);
          sc *= 1 + PLUCK * pl[i] * e2;
          _p.addScaledVector(_v, -sc);
        }
        if (i === op.i && op.p > 0) {
          _p.lerp(cPos, op.p);
          _q.slerp(cQuat, op.p);
          sc = lerp(sc, S_OPEN, op.p);
        }
        worldPos[i].copy(mid).multiplyScalar(sc).applyQuaternion(_q).add(_p).add(group.position);
        if (i === op.i && halves) wedges.setMatrixAt(i, zero);
        else wedges.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(sc)));
        if (i === op.i) hits.setMatrixAt(i, zero);
        else { _p2.copy(worldPos[i]).sub(group.position); hits.setMatrixAt(i, _m.compose(_p2, _qI, _s.setScalar(sc * (1 + 0.15 * pl[i])))); }
        radius[i] = HIT_R * sc; // a plucked shard holds the pointer while it comes forward
        const g = Math.min(1, pl[i] * (0.6 + 0.4 * e2));
        if (Math.abs(aGlow[i] - g) > 0.002) { aGlow[i] = g; glowDirty = true; }
      }
      wedges.instanceMatrix.needsUpdate = true;
      hits.instanceMatrix.needsUpdate = true;
      if (glowDirty) glowAttr.needsUpdate = true;
      // raycasts test the instances' bounding sphere: refresh it while they can be picked
      if (api.live || lastE2 !== e2) { wedges.computeBoundingSphere(); hits.computeBoundingSphere(); }
      lastE2 = e2;

      // open: the two halves hinge apart around the wedge's spine (the apple's axis)
      if (halves) {
        const a = HINGE * op.h;
        _s.setScalar(S_OPEN);
        halves[0].position.copy(cPos); halves[1].position.copy(cPos);
        halves[0].quaternion.copy(cQuat).multiply(_q.setFromAxisAngle(_y, a));
        halves[1].quaternion.copy(cQuat).multiply(_q.setFromAxisAngle(_y, -a));
        halves[0].scale.copy(_s); halves[1].scale.copy(_s);
      }

      // core and seeds rise to the centre of the orbits
      core.position.copy(_cp);
      core.scale.setScalar(coreSc);
      core.rotation.y = reduced ? 0.6 : time * 0.22;
      core.rotation.z = 0.12 * er;
      const pulse = reduced ? 1 : 0.85 + 0.15 * Math.sin(time * 1.6);
      coreMat.emissiveIntensity = (0.35 + 0.7 * er) * pulse;
      seedMat.emissiveIntensity = (0.6 + 1.1 * er) * pulse;
      const rs = rsNow;
      for (let j = 0; j < 5; j++) {
        const a = (j / 5) * TAU + (reduced ? 0 : time * 0.15 * er);
        seeds[j].position.set(Math.cos(a) * rs, Math.sin(j * 1.7 + (reduced ? 0 : time * 0.8)) * 0.03 * er, Math.sin(a) * rs);
        seeds[j].rotation.set(0, -a, 0.3 * er);
        seeds[j].scale.setScalar(lerp(1, 1.7, er));
      }

      // stem and leaf: a small hop, then down onto the grass, lying flat
      const ed = seg(u, 1.0, 1.12);
      sl.position.set(o.rest.x + 0.55 * ed, lerp(o.rest.y, o.ground + 0.04, ed * ed) + 0.8 * Math.sin(Math.PI * ed), lerp(o.rest.z, 0.95, ed));
      sl.rotation.set(0.3 * ed, 0, -1.5 * ease.out(ed));
    },

    /** Add the open motion to a gsap timeline (3D only; the card adds its own tweens). */
    open(i, tl, camera) {
      op.i = i;
      // the middle of the screen: the ray through the centre of the viewport (the camera may be shifted)
      _v.set(0, 0, 0.5).unproject(camera).sub(camera.position).normalize();
      cPos.copy(camera.position).addScaledVector(_v, mobile ? 6.5 : 5.2).sub(group.position);
      // skin toward the viewer, spine at the back, so the halves open like a book
      cQuat.setFromUnitVectors(_x, _v.negate());
      tl.to(op, { p: 1, duration: 0.6, ease: 'expo.out' }, 0);
      tl.call(() => { if (!halves && op.i === i) halves = [halfMesh(-HALF, 0, i), halfMesh(0, HALF, i)]; }, null, 0.42);
      tl.to(op, { h: 1, duration: 0.75, ease: 'power3.out' }, 0.45);
    },
    /** Close: halves shut, the wedge goes back to its orbit. */
    close(tl) {
      tl.to(op, { h: 0, duration: 0.32, ease: 'power2.in' }, 0);
      tl.call(dropHalves, null, 0.32);
      tl.to(op, { p: 0, duration: 0.5, ease: 'power3.inOut' }, 0.3);
      tl.call(() => { op.i = -1; }, null, 0.8);
    },
    /** Snap shut without animation (layer leaving, scroll back). */
    reset() { gsap.killTweensOf(op); dropHalves(); op.i = -1; op.p = 0; op.h = 0; },
    /** QA: the closest approach of any two shards and of a shard to the core (world units), and each one's screen box. */
    probe(project) {
      const pos = geo.attributes.position, step = Math.max(1, Math.floor(pos.count / 180));
      const pts = [], boxes = [], q = { x: 0, y: 0, z: 0 };
      group.updateMatrixWorld();
      const coreBox = new THREE.Box3().setFromObject(core, true);
      let minCore = Infinity, coreI = -1;
      for (let i = 0; i < N; i++) {
        wedges.getMatrixAt(i, _m);
        const a = [], b = { i, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        if (_m.determinant() === 0) { pts.push(a); boxes.push(null); continue; }
        _m.premultiply(group.matrixWorld);
        for (let v = 0; v < pos.count; v += step) {
          const w = new THREE.Vector3().fromBufferAttribute(pos, v).applyMatrix4(_m);
          a.push(w);
          const dc = coreBox.distanceToPoint(w);
          if (dc < minCore) { minCore = dc; coreI = i; }
          project(w, q);
          b.x0 = Math.min(b.x0, q.x); b.x1 = Math.max(b.x1, q.x); b.y0 = Math.min(b.y0, q.y); b.y1 = Math.max(b.y1, q.y);
        }
        pts.push(a); boxes.push(b);
      }
      let minPair = Infinity, pair = null, minScr = Infinity, scrPair = null;
      const scr = pts.map((a) => a.map((w) => { project(w, q); return [q.x, q.y]; }));
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        for (const p of pts[i]) for (const r of pts[j]) { const d = p.distanceToSquared(r); if (d < minPair) { minPair = d; pair = [i, j]; } }
        for (const p of scr[i]) for (const r of scr[j]) { const d = (p[0] - r[0]) ** 2 + (p[1] - r[1]) ** 2; if (d < minScr) { minScr = d; scrPair = [i, j]; } }
      }
      const cb = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      for (let c = 0; c < 8; c++) {
        project(_v.set(c & 1 ? coreBox.max.x : coreBox.min.x, c & 2 ? coreBox.max.y : coreBox.min.y, c & 4 ? coreBox.max.z : coreBox.min.z), q);
        cb.x0 = Math.min(cb.x0, q.x); cb.x1 = Math.max(cb.x1, q.x); cb.y0 = Math.min(cb.y0, q.y); cb.y1 = Math.max(cb.y1, q.y);
      }
      return { minPair: Math.sqrt(minPair), pair, minScr: Math.sqrt(minScr), scrPair, minCore, coreI, boxes, core: cb, S: S_ORB, R, coreScale: core.scale.x };
    },
    state() { return { live: api.live, pick, open: op.i, p: op.p, h: op.h, halves: !!halves, pl: Array.from(pl, (v) => +v.toFixed(3)) }; },
    dispose() {
      api.reset();
      wedges.dispose(); hits.dispose();
      for (const x of disposables) x.dispose?.();
    },
  };
  return api;
}
