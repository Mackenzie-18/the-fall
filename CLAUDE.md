# The journey of the apple

An original, scroll-driven 3D story. One green apple falls from the top of the page to the bottom.
On the way it passes through the history of physics, one era per chapter, and ripens from green to red.
It ends by landing on Isaac Newton's head at Woolsthorpe in 1666.
The apple is the main character. In every chapter it performs one **signature moment** that shows the idea.
These moments matter most, so they get the most effort.

## Stack (pinned majors; check Context7 before using any API)

- **Vite** (v8) + **vanilla JS** (ES modules). No framework and no TypeScript.
- **three** (r187): exactly **one** `WebGLRenderer` and one full-page fixed `<canvas>` for the whole site.
- **gsap** (3.15) + **ScrollTrigger**: every animation is scrubbed to scroll. Use timelines, not `setTimeout`.
- **lenis** (1.3): smooth scroll. Its `raf` is driven from `gsap.ticker`, and it calls `ScrollTrigger.update` on scroll.
- **katex** (0.19): every formula. Render with `katex.render` into real DOM. Never put formulas in canvas text.
- **postprocessing** (pmndrs, 6.x): `EffectComposer` with bloom, chromatic aberration and a custom directional motion-blur `Effect`.
- **playwright**: scripted screenshot and QA runs (`npm run shoot`).
- Skills to follow: `taste-skill:design-taste-frontend` (the frontend-design skill), and the `threejs-*` skills (fundamentals, geometry, materials, shaders, postprocessing, performance).
  GSAP has no installed skill. Use Context7 (`/greensock/gsap` or similar) for GSAP and ScrollTrigger docs.

## Commands

- `npm run dev`: dev server
- `npm run build`, `npm run preview`
- `npm run shoot`: runs Playwright at 1440×900 and 390×844, scrolls the whole page, and writes screenshots to `qa/shots/` for each chapter's start, middle and end of its signature moment. It also asserts that every `.katex` node rendered without a `.katex-error`.

## Architecture rules

- `src/core/`: the renderer, the composer, the camera rig, the scroll master (Lenis + ScrollTrigger), and the layer manager.
- `src/apple/`: the apple model (lathe skin, stem, leaf, core, 5 seed pockets + seeds, stem channel) and its material and uniforms.
- `src/chapters/NN-name/`: one folder per chapter. Each has `index.js`, which exports `{ id, title, years, palette, length, create(ctx) → layer }`.
  A layer is `{ group, update(t, dt, state), dispose() }`, where `t` is the chapter's local progress from 0 to 1.
- `src/content/chapters.js`: **the single source of truth** for all text: titles, years, discoverers, explanation, formulas (TeX), and symbol captions.
  Both the HTML and the timeline read from it.
- The layer manager keeps only the current chapter and its neighbours (±1) alive. It creates the next layer before it is needed and disposes it afterwards: geometry, materials, textures and render targets.
- The apple is a singleton owned by `core`. Chapters do not clone the base apple. They override **uniforms** (`uRipeness`, `uXray`, `uScanY`, `uDissolve`, `uStretch`, `uSquash`, `uGlow`, `uOpacity`, `uDoppler`…) through `state.apple`.
  When an effect needs extra apples (twins, ghosts, lensed images, chain reaction), use instanced or shared-geometry copies.
- Ripeness is a function of total scroll progress: `#7BB23A` → yellow-green → blush → `#B3141C`. Any chapter may override it and must hand it back afterwards (the twin paradox does this).
- The apple never spins linearly. It tumbles slowly on three axes from summed incommensurate sines plus damped noise. Each chapter transition plays a distinct physical rotation (barrel roll, gyroscopic precession, spiral…).
- Palettes: every chapter defines CSS custom properties and matching shader uniforms. They are cross-blended over each boundary using the scroll progress. There are no hard cuts.
- Each chapter transition uses a different camera move. Camera moves are keyed in the chapter config, not in ad-hoc code.

## Content rules

- **Every formula must be physically correct.** Check symbols, signs, factors and units before committing.
  Formulas live only in `src/content/chapters.js`, each with a `symbols` map for the hover captions.
- All text and formulas are real HTML that a screen reader can read. WebGL is decoration on top of that HTML.
- Everything is original. Newton is an original stylised illustration or silhouette, not a photo.
  Photo 51 appears only as an original stylised X-pattern, not a copy of the photograph. Use no third-party imagery or fonts that we have no right to.
- The one exception is the discoverers' portraits in the finale cards: public-domain or freely licensed (CC0, CC BY, CC BY-SA) images from Wikimedia Commons, each credited in `public/portraits/credits.json` and `public/credits.html`. A photo under copyright is never used.
- Sound is muted by default. It is generated with WebAudio, so there are no audio files.

## Performance & accessibility

- `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`. On mobile, the cap is 1.5 and the effects are lighter: no chromatic aberration or motion blur, fewer particles, and a lower bloom resolution.
- Target 60fps on a MacBook Air. No allocations inside `update()`. Reuse vectors and colours.
- `prefers-reduced-motion`: there is no scrubbed motion. Each chapter shows a static render of its signature moment at that chapter's `heroT`, with the content and gentle fades only.
- Responsive down to 390px wide.

## Process

Build in this order, and only after the plan is approved:
1. Apple + scroll + ripening.
2. Chapter system + colour blending + timeline.
3. Chapters 1–10, one at a time, with each signature moment finished before moving on.
4. The finale.

After each step, run the dev server and `npm run shoot` at 1440px and 390px. Look at the screenshots and fix anything broken, flat or janky before continuing.
