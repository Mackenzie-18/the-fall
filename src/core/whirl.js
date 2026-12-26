// Whirl: brush the apple with the pointer and it spins, like a globe flicked on its stand.
//
// The spin lives in its own group (apple.whirl) between the stretch and the chapter orientation,
// so it is a world-frame rotation layered on top of the tumble and the transition rotations,
// and never touches position, scale or the scroll fall.
//
// Entering the apple with a moving pointer adds angular velocity about ẑ_cam × v (a horizontal
// swipe spins it about the vertical axis, a diagonal one tilts that axis). Faster swipes spin it
// faster, capped at 2 turns/s. Friction: ω *= exp(-1.6·dt). Once nearly still, the leftover
// offset eases back to identity so later scenes keep their authored orientation.
import * as THREE from 'three';
import { appleProfile } from '../apple/apple.js';

const MAX_W = 4 * Math.PI;      // 2 turns per second
const DECAY = 1.6;              // ω *= exp(-DECAY·dt)
const GAIN = 0.6;               // surface speed under the pointer, as a share of the pointer speed
const V_MIN = 120;              // px/s: slower than this is a rest, not a swipe
const SNAP = 0.12;              // rad/s: below this the spin stops (even a capped spin rests within 3 s)
const EASE_START = 0.7;         // rad/s: below this the offset starts easing home
const EASE_RATE = 3.2;          // 1/s
const WINDOW = 0.09;            // s of pointer history used for the velocity

// DOM that owns the pointer: text, formulas, controls. The apple is only grabbable through empty space.
export const BLOCK = 'p, h1, h2, h3, figure, .formula, a, button, input, select, textarea, summary, details, label, dl, [role="button"], [role="slider"], [role="dialog"], .timeline, .sound, .dock, .moment-note, .feynman, [data-no-whirl]';

export function createWhirl({ apple, camera, size, reduced }) {
  const group = apple.whirl;
  const omega = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const hits = [];

  // Low-poly hit proxy of the skin (~500 tris), a child of body so it inherits every stretch,
  // squash, tumble and whirl. Never drawn.
  const proxyGeo = new THREE.LatheGeometry(appleProfile(14), 18);
  proxyGeo.userData.shared = true;
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  proxyMat.userData.shared = true;
  const proxy = new THREE.Mesh(proxyGeo, proxyMat);
  proxy.name = 'whirl-proxy';
  apple.body.add(proxy);
  const targets = [proxy, apple.stem, apple.leaf];

  // pointer history (ring buffer, no allocations)
  const HN = 12;
  const hx = new Float32Array(HN), hy = new Float32Array(HN), ht = new Float64Array(HN);
  let hi = 0, hn = 0;
  let px = 0, py = 0, over = false, touching = false, blocked = false, isTouch = false;
  let inside = false, fired = false, lastHit = false;
  let grabClass = false, lastS = null;
  const ndc = new THREE.Vector2();
  const _v = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
  const _dq = new THREE.Quaternion(), _id = new THREE.Quaternion();
  const _c = new THREE.Vector3(), _e = new THREE.Vector3();
  const vel = { x: 0, y: 0, speed: 0 };
  let impulses = 0;

  function sample(e) {
    px = e.clientX; py = e.clientY;
    hx[hi] = px; hy[hi] = py; ht[hi] = e.timeStamp / 1000;
    hi = (hi + 1) % HN; hn = Math.min(HN, hn + 1);
    blocked = !!(e.target && e.target.closest && e.target.closest(BLOCK));
  }
  function velocity(now) {
    vel.x = vel.y = vel.speed = 0;
    if (hn < 2) return vel;
    const iNew = (hi - 1 + HN) % HN;
    if (now - ht[iNew] > 0.12) return vel;      // the pointer has stopped
    let iOld = iNew;
    for (let n = 1; n < hn; n++) {
      const j = (iNew - n + HN) % HN;
      if (ht[iNew] - ht[j] > WINDOW) break;
      iOld = j;
    }
    const dt = ht[iNew] - ht[iOld];
    if (dt < 0.008) return vel;
    vel.x = (hx[iNew] - hx[iOld]) / dt; vel.y = (hy[iNew] - hy[iOld]) / dt;
    vel.speed = Math.hypot(vel.x, vel.y);
    return vel;
  }

  if (!reduced) {
    window.addEventListener('pointermove', (e) => {
      isTouch = e.pointerType === 'touch';
      if (isTouch && !touching) return;
      over = true; sample(e);
    }, { passive: true });
    window.addEventListener('pointerdown', (e) => {
      isTouch = e.pointerType === 'touch';
      if (isTouch) { touching = true; hn = 0; inside = false; fired = false; }
      over = true; sample(e);
    }, { passive: true });
    const end = (e) => { if (e.pointerType === 'touch') { touching = false; over = false; inside = false; } };
    window.addEventListener('pointerup', end, { passive: true });
    window.addEventListener('pointercancel', end, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { over = false; inside = false; });
  }

  /** Screen-space radius of the apple's body, in px (for converting swipe speed to spin). */
  function screenRadius() {
    apple.body.getWorldPosition(_c);
    apple.body.getWorldScale(_e);
    const ws = Math.max(0.05, _e.x, _e.y, _e.z);
    _e.copy(_c).project(camera);
    const cx = _e.x, cy = _e.y;
    camera.matrixWorld.extractBasis(_x, _y, _z);
    _e.copy(_c).addScaledVector(_y, 0.42 * ws).project(camera);
    return Math.max(12, Math.hypot((_e.x - cx) * size.w * 0.5, (_e.y - cy) * size.h * 0.5));
  }

  function setGrab(on) {
    if (on === grabClass) return;
    grabClass = on;
    document.documentElement.classList.toggle('is-grab', on);
  }

  return {
    get omega() { return omega.length(); },
    get angle() { return 2 * Math.acos(Math.min(1, Math.abs(group.quaternion.w))); },
    get impulses() { return impulses; },
    get hovering() { return lastHit; },
    proxy,

    /** Distance along the pointer ray to the apple at (nx, ny), or Infinity when the apple is not there
     *  or could not spin (hidden, faded, dissolved, reduced motion). The router uses it so the apple
     *  occludes the scene targets behind it: the apple itself always belongs to the whirl. */
    distance(nx, ny) {
      const a = lastS?.apple;
      if (reduced || !a || lastS.noWhirl || !a.visible || a.u.uOpacity <= 0.3 || a.u.uDissolve >= 0.5) return Infinity;
      apple.root.updateMatrixWorld(true);
      ndc.set(nx, ny);
      raycaster.setFromCamera(ndc, camera);
      let best = Infinity;
      for (let i = 0; i < targets.length; i++) {
        const o = targets[i];
        if (i > 0 && !o.visible) continue;
        hits.length = 0;
        o.raycast(raycaster, hits);
        if (hits.length && hits[0].distance < best) best = hits[0].distance;
      }
      return best;
    },

    /** Integrate the spin. Call before apple.apply. */
    update(dt, s) {
      const off = reduced || s.noWhirl;
      if (off) omega.multiplyScalar(Math.exp(-8 * dt));
      const w = omega.length();
      if (w > 1e-6) {
        _v.copy(omega).multiplyScalar(1 / w);
        _dq.setFromAxisAngle(_v, w * dt);
        group.quaternion.premultiply(_dq).normalize();
        omega.multiplyScalar(Math.exp(-DECAY * dt));
        if (omega.lengthSq() < SNAP * SNAP) omega.set(0, 0, 0);
      }
      // ease the leftover offset home once the spin is slow (or the whirl is switched off)
      const wNow = omega.length();
      if (group.quaternion.w < 0.999999 || group.quaternion.w > 1.000001) {
        const k = off ? 1 : 1 - THREE.MathUtils.smoothstep(wNow, 0.15, EASE_START);
        if (k > 0) group.quaternion.slerp(_id, 1 - Math.exp(-EASE_RATE * k * dt));
      }
    },

    /** Hit-test the pointer and add a spin impulse on entry. Call after apple.apply and the camera.
     *  sceneOwns: a chapter's own target has the pointer (the router's priority), so the whirl yields. */
    pick(s, sceneOwns = false) {
      lastS = s;
      const a = s.apple;
      const can = !reduced && !s.noWhirl && !sceneOwns && over && !blocked && a.visible && a.u.uOpacity > 0.3 && a.u.uDissolve < 0.5
        && (!isTouch || touching);
      let hit = false;
      if (can) {
        apple.root.updateMatrixWorld(true);
        ndc.set((px / size.w) * 2 - 1, -(py / size.h) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        hits.length = 0;
        for (let i = 0; i < targets.length; i++) {
          const o = targets[i];
          if (i > 0 && !o.visible) continue;
          o.raycast(raycaster, hits);
          if (hits.length) break;
        }
        hit = hits.length > 0;
      }
      lastHit = hit;
      setGrab(hit && !isTouch);
      if (!hit) { inside = false; fired = false; return; }
      inside = true;
      if (fired) return;
      const v = velocity(performance.now() / 1000);
      if (v.speed < V_MIN) return;
      // on touch a vertical swipe is a scroll, not a flick: only sideways flicks spin the apple
      if (isTouch && Math.abs(v.x) < Math.abs(v.y)) return;
      fired = true; impulses++;
      // axis = ẑ_cam × v_world (screen y points down, so flip it)
      camera.matrixWorld.extractBasis(_x, _y, _z);
      _v.copy(_x).multiplyScalar(v.x).addScaledVector(_y, -v.y);   // swipe direction in world, px/s
      _c.crossVectors(_z, _v).normalize();
      const r = screenRadius();
      const dw = Math.min(MAX_W, GAIN * v.speed / r);
      omega.addScaledVector(_c, dw);
      const wl = omega.length();
      if (wl > MAX_W) omega.multiplyScalar(MAX_W / wl);
    },
  };
}
