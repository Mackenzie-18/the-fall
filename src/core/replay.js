// Replay ("time override"): plays one chapter's local t from a to b on a GSAP tween, so the chapter's
// own authored animation, sounds and camera run again exactly as scrolled. Any scroll input cancels it;
// it then hands back to the scroll's t over 0.3 s, as it does when it finishes.
import { gsap } from 'gsap';

export function createReplay() {
  const st = { k: -1, t: 0, w: 0 };      // w: 1 while playing, eased to 0 on hand-back
  let tween = null, fade = null, done = null;

  function handBack(dur) {
    tween?.kill(); tween = null;
    fade?.kill();
    fade = gsap.to(st, { w: 0, duration: dur, ease: 'power1.out', onComplete: () => { st.k = -1; fade = null; } });
    const cb = done; done = null; cb?.();
  }

  return {
    /** A replay is running (not counting the 0.3 s hand-back). */
    get playing() { return !!tween; },
    get k() { return tween ? st.k : -1; },
    get t() { return st.t; },

    /** Play chapter k from a to b. duration in s (default from the span and the chapter's scroll length). */
    play(k, a, b, { duration = 3, onDone } = {}) {
      tween?.kill(); fade?.kill();
      st.k = k; st.t = a; st.w = 1;
      done = onDone || null;
      tween = gsap.to(st, { t: b, duration, ease: 'power2.inOut', onComplete: () => { tween = null; handBack(0.3); } });
    },
    cancel() { if (tween) handBack(0.3); },

    /** The t chapter k should use this frame: the replay's while it runs, blending back to the scroll's. */
    resolve(k, tScroll) {
      if (st.k !== k || st.w <= 0) return tScroll;
      return tScroll + (st.t - tScroll) * st.w;
    },
  };
}
