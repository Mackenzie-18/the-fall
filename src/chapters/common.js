// Shared helpers for chapter layers: camera blending, HUD tags anchored to 3D points,
// full-screen backdrops, and one-shot cue tracking for sound effects.
import * as THREE from 'three';
import { FULLSCREEN_VERT } from '../fx/glsl.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();

/** Point the camera at the apple from the default follow offset (used after a chapter moves the apple). */
export function camFollow(s, ctx) {
  s.cam.target.copy(s.apple.pos);
  s.cam.pos.copy(s.apple.pos).add(_a.set(0, 0.15, ctx.camDist));
}

/** Blend the current camera toward a framed shot: target (world) and offset from it. w in [0,1]. */
export function camFrame(s, target, offset, w) {
  if (w <= 0) return;
  _a.copy(target);
  _b.copy(target).add(offset);
  s.cam.target.lerp(_a, w);
  s.cam.pos.lerp(_b, w);
}

/** DOM labels pinned to world positions. Writes styles only when they change. */
export function createTags(ctx) {
  const out = { x: 0, y: 0, z: 0 };
  const all = [];
  return {
    add(html, cls = 'tag tag--pill') {
      const el = document.createElement('div');
      el.className = cls;
      el.innerHTML = html;
      el.style.opacity = '0';
      ctx.hud.append(el);
      const tag = {
        el, x: -1, y: -1, o: 0, w: -1,
        /** world: Vector3 in world space; op: opacity; dx/dy: pixel nudge */
        show(world, op = 1, dx = 0, dy = 0) {
          if (op < 0.01) { if (tag.o !== 0) { el.style.opacity = '0'; tag.o = 0; } return; }
          ctx.project(world, out);
          if (out.z > 1) { if (tag.o !== 0) { el.style.opacity = '0'; tag.o = 0; } return; }
          if (tag.w <= 0) tag.w = el.offsetWidth;
          const half = tag.w / 2 + 10, vw = window.innerWidth - 26;
          const x = Math.round(half * 2 < vw ? Math.min(vw - half, Math.max(half, out.x + dx)) : vw / 2), y = Math.round(out.y + dy);
          if (x !== tag.x || y !== tag.y) { el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`; tag.x = x; tag.y = y; }
          const o = Math.round(op * 100) / 100;
          if (o !== tag.o) { el.style.opacity = String(o); tag.o = o; }
        },
        hide() { if (tag.o !== 0) { el.style.opacity = '0'; tag.o = 0; } },
        text(html) { if (el.innerHTML !== html) { el.innerHTML = html; tag.w = -1; } },
      };
      all.push(tag);
      return tag;
    },
    hideAll() { for (const t of all) t.hide(); },
    dispose() { for (const t of all) t.el.remove(); all.length = 0; },
  };
}

/** Full-screen backdrop drawn first, over the clear colour. frag must set gl_FragColor (linear, with alpha). */
export function createBackdrop(frag, uniforms = {}) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: frag,
    uniforms: { uFade: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uScroll: { value: 0 }, ...uniforms },
    depthWrite: false, depthTest: false, transparent: false, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    extensions: {},
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.userData.u = mat.uniforms;
  return mesh;
}

/** Fires a callback once each time a value crosses a threshold upward (scroll can go both ways). */
export function cue(threshold, fn) {
  let armed = true;
  return (x) => {
    if (armed && x >= threshold) { armed = false; fn(); }
    else if (!armed && x < threshold - 0.004) armed = true;
  };
}

/** Exponentially damped oscillation that starts at a and settles at 0. */
export const ring = (tau, a, decay, freq) => (tau <= 0 ? a : a * Math.exp(-tau / decay) * Math.cos(tau * freq));
