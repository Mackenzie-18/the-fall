// Pointer router: one place that decides who gets the pointer, in a fixed order:
//   1. an open dialog, 2. a DOM control (button, input, link, formula, text),
//   3. the current chapter's own scene targets (bath, tower, fulcrum, nucleus…), 4. the whirl.
// Two exceptions keep the whirl alive inside every interactive window: the apple occludes object
// targets behind it (where the apple is under the pointer, it is the apple's), and full-screen
// catchers marked `field: true` share the pointer: a sideways flick through the apple both drives
// the chapter's control and spins the apple.
//
// Chapters register targets through ctx.input.target({...}); the router raycasts them at most once a
// frame (when the pointer moved, the page is scrolling, or a pointer went down) and sets the cursor.
// Velocity and drags come from real pointer moves only, so an apple that scrolls under a still
// cursor never counts as a swipe. Nothing here calls preventDefault: vertical swipes always scroll.
import * as THREE from 'three';
import { BLOCK } from './whirl.js';

const TAP_PX = 9, TAP_S = 0.5;

export function createPointer({ camera, size, reduced, appleDistance = null }) {
  const sets = new Map();             // k -> Set(target)
  const raycaster = new THREE.Raycaster();
  const hits = [];
  const ndc = new THREE.Vector2();
  const point = new THREE.Vector3();

  /** Live pointer state, readable by chapters (ctx.input.state). */
  const st = {
    x: 0, y: 0, nx: 0, ny: 0, type: 'mouse', on: false, blocked: false, down: false,
    dragging: false, dx: 0, dy: 0, lastMove: 0,
  };
  let moved = true, sinceCast = 99, curK = -1;
  let hover = null, hoverObj = null, hoverInst = -1, drag = null, cursor = '';

  // instanceId: which instance of an InstancedMesh is under the pointer (-1 for a plain mesh)
  const info = { x: 0, y: 0, nx: 0, ny: 0, dx: 0, dy: 0, type: 'mouse', point, object: null, instanceId: -1 };
  function fill(e, inst = e ? hoverInst : -1) {
    info.x = st.x; info.y = st.y; info.nx = st.nx; info.ny = st.ny; info.dx = st.dx; info.dy = st.dy; info.type = st.type;
    info.object = e || hoverObj;
    info.instanceId = inst;
    return info;
  }
  function at(e) {
    st.x = e.clientX; st.y = e.clientY;
    st.nx = (e.clientX / size.w) * 2 - 1; st.ny = -(e.clientY / size.h) * 2 + 1;
    st.type = e.pointerType || 'mouse';
    st.blocked = !!(e.target && e.target.closest && (e.target.closest(BLOCK) || document.querySelector('dialog[open]')));
    st.lastMove = e.timeStamp / 1000;
  }
  function setCursor(c) {
    if (c === cursor) return;
    cursor = c;
    if (c) document.documentElement.dataset.cursor = c; else delete document.documentElement.dataset.cursor;
  }
  function endDrag(tap) {
    if (!drag) return;
    const d = drag; drag = null;
    st.dragging = false;
    document.documentElement.classList.remove('is-dragging');
    if (tap) d.t.onTap?.(fill(d.obj, d.inst));
    d.t.onDragEnd?.(fill(d.obj, d.inst));
  }

  if (!reduced) {
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' && !st.down) return;
      at(e); st.on = true; moved = true;
      if (drag) {
        st.dx = st.x - drag.x0; st.dy = st.y - drag.y0;
        if (Math.hypot(st.dx, st.dy) > TAP_PX) drag.moved = true;
        if (drag.moved) drag.t.onDrag?.(fill(drag.obj, drag.inst));
      }
    }, { passive: true });
    window.addEventListener('pointerdown', (e) => {
      at(e); st.on = true; st.down = true; moved = true; st.dx = st.dy = 0;
      if (e.button > 0 || st.blocked) return;
      // hit-test now (with last frame's camera) so even an instant click lands
      const prev = hover, prevInst = hoverInst;
      cast(curK); moved = false; sinceCast = 0;
      if (prev !== hover || prevInst !== hoverInst) { prev?.onHover?.(false, fill(null)); hover?.onHover?.(true, fill(hoverObj)); }
      if (!hover) return;
      drag = { t: hover, obj: hoverObj, inst: hoverInst, x0: st.x, y0: st.y, time: e.timeStamp / 1000, moved: false };
      st.dragging = true;
      if (hover.drag) document.documentElement.classList.add('is-dragging');
      hover.onDown?.(fill(hoverObj));
    }, { passive: true });
    const up = (e) => {
      st.down = false;
      if (e.pointerType === 'touch') st.on = false;
      if (!drag) return;
      const quick = e.timeStamp / 1000 - drag.time < TAP_S;
      endDrag(e.type === 'pointerup' && !drag.moved && quick);
    };
    window.addEventListener('pointerup', up, { passive: true });
    window.addEventListener('pointercancel', up, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { st.on = false; });
  }

  function cast(k) {
    hover = null; hoverObj = null; hoverInst = -1;
    const set = sets.get(k);
    if (!set || !set.size || !st.on || st.blocked) return;
    ndc.set(st.nx, st.ny);
    raycaster.setFromCamera(ndc, camera);
    let best = Infinity;
    for (const t of set) {
      if (t.enabled && !t.enabled()) continue;
      for (const o of t.objects) {
        if (!o.visible) continue;
        hits.length = 0;
        o.raycast(raycaster, hits);
        if (hits.length && hits[0].distance < best) { best = hits[0].distance; hover = t; hoverObj = o; hoverInst = hits[0].instanceId ?? -1; point.copy(hits[0].point); }
      }
    }
    // an object target behind the apple belongs to the apple (fields share the pointer anyway)
    if (hover && !hover.field && appleDistance && appleDistance(st.nx, st.ny) < best) { hover = null; hoverObj = null; hoverInst = -1; }
  }

  return {
    state: st,
    /** True when a scene target has the pointer (hover or drag): the whirl must yield. */
    // (a tap-only target lets go once the pointer has moved past a tap: that touch is a flick or a scroll)
    get owns() { return drag ? !drag.t.field && (!!drag.t.drag || !drag.moved) : !!(hover && !hover.field); },
    get hovering() { return hover; },

    /** Scope for one chapter. Targets: { objects, cursor, enabled(), onTap, onDown, onDrag, onDragEnd, onHover,
     *  field } (field: a full-screen catcher that shares the pointer with the whirl) */
    scope(k) {
      if (!sets.has(k)) sets.set(k, new Set());
      const set = sets.get(k);
      return {
        state: st,
        target(t) {
          t.objects = t.objects || [];
          set.add(t);
          return () => set.delete(t);
        },
        /** Where the pointer ray meets a world plane (e.g. new THREE.Plane(normal, -d)); null if parallel. */
        onPlane(plane, out) {
          ndc.set(st.nx, st.ny);
          raycaster.setFromCamera(ndc, camera);
          return raycaster.ray.intersectPlane(plane, out);
        },
        dispose() { sets.delete(k); if (drag && set.has(drag.t)) endDrag(false); },
      };
    },

    /** Once a frame, after the camera is placed. */
    pick(k, scrolling) {
      sinceCast++;
      if (k !== curK) { curK = k; if (drag) endDrag(false); }
      const want = moved || (scrolling && sinceCast > 1) || sinceCast > 12;
      if (!drag && want) {
        const prev = hover, prevInst = hoverInst;
        cast(k);
        moved = false; sinceCast = 0;
        if (prev !== hover || prevInst !== hoverInst) { prev?.onHover?.(false, fill(null)); hover?.onHover?.(true, fill(hoverObj)); }
      }
      const t = drag ? drag.t : hover;
      setCursor(t ? (drag && t.dragCursor) || t.cursor || 'pointer' : '');
      return this.owns;
    },
  };
}
