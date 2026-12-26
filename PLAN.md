# The apple: build plan

## 1. How the page works

- **Scroll skeleton:** the page is a long column of real HTML `<section>`s, one per chapter, about 68 viewport-heights in all. Each section holds the chapter's title, years, discoverers, explanation and formulas as normal DOM.
  One fixed full-screen WebGL canvas sits behind the sections. A pointer-events-free text layer sits in front of it.
- **Scroll master:** Lenis drives the scroll. One ScrollTrigger per section gives `chapterIndex` and a local `t` from 0 to 1. A global `progress` from 0 to 1 drives ripeness, the timeline and the palette blending.
  Every animation is a GSAP timeline scrubbed by `t`, so scrolling backwards plays everything in reverse exactly.
- **The fall:** the apple's world-space height drops steadily the whole way down. The camera rig follows it and frames it. Each chapter's set is built along the fall path, and depth layers stream upward past the camera to give a strong sense of falling.
- **Layers:** each chapter is a module that builds a `THREE.Group` (its background + signature moment). The manager creates chapter *n+1* while you are near the end of chapter *n*, and disposes *n−1*. At most 3 layers are alive at once.
- **Post-processing:** an `EffectComposer` with RenderPass → EffectPass(bloom, chromatic aberration, custom directional motion blur, custom per-chapter "look" effects: thermal false-colour, radiograph grain/vignette). The strength of each effect is a uniform that chapters animate.

## 2. The apple (step 1)

- **Skin:** a `LatheGeometry` built from a hand-tuned profile with an asymmetric shoulder, a dimpled top and calyx, and slight lobing from a per-vertex radial perturbation so it does not look machine-turned. Plus a curved tube stem and a leaf (an extruded shape with a midrib and a slight curl, double-sided).
- **Material:** `MeshPhysicalMaterial` (sheen, clearcoat 0.3, roughness ~0.45). Shader injection (`onBeforeCompile`) adds:
  - **ripeness colour:** a 4-stop gradient (`#7BB23A` → `#A9C23F` yellow-green → `#D8873A` blush → `#B3141C`), driven by `uRipeness` and blended with a vertical "sun-side blush" mask so it ripens unevenly, like a real apple;
  - **lenticel speckles:** cellular noise whose density and contrast grow with ripeness;
  - hooks for the later effects: `uXray`, `uScanY`, `uDissolve`, `uStretch` (axis + amount), `uSquash`, `uGlow`, `uDoppler`, `uOpacity`.
- **Interior (hidden from the start):** flesh volume, a core (a 5-lobed star cross-section built as a lathe-like extrusion), five seed pockets, ten seeds (teardrop lathes), and the stem channel. All of it is off by default. The X-ray and fission chapters reveal it.
- **Motion:** the tumble sums 3 incommensurate sines per axis plus a little damped noise, applied as a quaternion (never Euler wraps). There is also a transition rotation library: barrel roll, gyroscopic precession with nutation, spiral/corkscrew, forward somersault, flat spin with wobble, and a falling-leaf flutter. Each one is a quaternion curve with physically plausible angular acceleration.

## 3. Chapter system and colour (step 2)

- Each palette has `--bg`, `--ink`, `--accent`, `--accent-2` and `--glow` CSS variables, plus matching uniforms (fog colour, light tints, bloom tint, background shader colours).
  Over the last ~15% of one chapter and the first ~15% of the next, both are blended in OKLab, so colours mix, for example ember orange bleeding into electric blue.
- **Timeline (right edge):** a thin vertical rail with a tick for each era. It shows the current year span and era name. Clicking a tick calls `lenis.scrollTo` for that section. It is a keyboard-focusable `<nav>`.
- **Formulas:** `katex.render` writes the TeX into the HTML. The `.mord`, `.mbin`, `.mrel`… spans are staggered with GSAP so each formula draws in symbol by symbol, glowing in the chapter accent through `text-shadow` with `--glow`.
  A hover (or focus or tap) on a symbol shows a caption from the formula's `symbols` map (e.g. ρ, "fluid density"). Each caption is also in `aria-describedby`.

| # → # | Apple rotation | Camera move |
|---|---|---|
| intro → 1 | falling-leaf flutter | crane down from open sky into the papyrus study |
| 1 → 2 | barrel roll | crane up the side of the Pisa tower |
| 2 → 3 | gyroscopic precession | 180° orbit around the apple |
| 3 → 4 | spiral | push in through heat shimmer, then dolly *through* a field line |
| 4 → 5 | forward somersault | whip-pan down into the dark radiology room |
| 5 → 6 | corkscrew | dolly-zoom (vertigo) out into deep space |
| 6 → 7 | precession + nutation | plunge into the apple's skin to atomic scale |
| 7 → 8 | flat spin with wobble | zoom *out through an atom* into the cosmos |
| 8 → 9 | slingshot spin (rebound) | crash-zoom with Dutch tilt into a bubble chamber |
| 9 → 10 | slow outward spiral | pull all the way out to the observable universe |
| 10 → 11 | settles, gentle flutter | zoom back in star by star to Woolsthorpe |

## 4. Chapters: palette, background, signature moment and how it is built

**1 · Ancient foundations** (terracotta `#B5562F`, papyrus `#EFE3C6`, ink `#26221E`)
Background: a papyrus-textured plane in a procedural fibre shader. Ink-line levers and floating bodies are drawn on with `Line2` dash-offset animation, so they look sketched.
*Eureka:* the apple drops into a stone bath with a heightfield water plane and a ring-wave shader. The water level rises by the apple's submerged volume, which is computed from its true geometry, so the rise is honest. Water spills over the rim as a particle sheet.
The spilled volume is outlined in ink, with an HTML label anchored to 3D: "displaced volume = V". The apple bobs (damped oscillation) and floats, with weight and buoyancy arrows growing to equal length.
Then it rolls onto a lever and lifts a heavy stone on the far side, with ink dimension lines for d₁ and d₂ (d₁ long, d₂ short, so the forces balance).

**2 · Scientific Revolution** (parchment gold `#C9A24B`, navy ink `#1B2A4A`)
Background: a brass orrery (instanced spheres on rings, with metal PBR and engraved rings), turning heliocentrically.
*Galileo's tower:* a stylised Pisa tower (tilted stacked arcade cylinders). The apple and an iron cannonball fall side by side, with positions computed from d = ½gt², so they land on the same frame.
Strobe ghosts are taken at equal Δt, and the gap labels read 1 : 3 : 5 : 7. Then a tangential fling puts the apple into orbit on a Kepler ellipse (e ≈ 0.6).
Its position comes from solving Kepler's equation numerically, so it really speeds up at perihelion. Equal-time wedges are shaded alternately, and their equal areas are printed.

**3 · Thermodynamics** (ember `#E8692A`, furnace red `#A8201A`, soot `#141110`)
Background: a silhouetted steam engine with a piston whose rhythm is keyed to the scroll, and a heat-shimmer refraction effect.
*Thermal vision:* a post-effect swaps to an "inferno" false-colour LUT applied to a temperature buffer, and the apple warms from the outside in.
The camera zooms in until the skin dissolves into about 20k instanced molecules (GPU-animated jiggle, with amplitude ∝ √T). For entropy, the molecules diffuse into the room as a random walk, and an S counter ticks up with an arrow of time.
At the end of the chapter the molecules are pulled back together into the apple, with a wink in the caption: "you are scrolling backwards in entropy".

**4 · Electricity, Magnetism & Light** (electric blue `#2D7BFF`, violet `#7A3CFF`, spark white)
Background: animated dipole field lines (computed analytically) and a travelling EM wave with perpendicular E and B vectors.
*Induction and the prism:* the apple becomes a bar magnet, with its field lines following it. It falls through a glowing copper coil (a tube helix).
The current glow follows −dΦ/dt, so it peaks entering and leaving the coil with opposite sign (the colour flips direction). The apple's fall speed visibly dips inside the coil (Lenz braking).
Then a glass prism (a transmission material) splits a white beam into a spectrum. The rainbow fan is a projected texture that sweeps across the apple's skin, and the angles θ₁/θ₂ are drawn from Snell's law with dispersion n(λ).

**5 · X-rays & Diffraction** (radiograph black `#05070A`, X-ray cyan-white `#DDF6FF`, film blue `#3C6E8F`)
Background: a dark radiology room and a 3D crystal lattice. X-ray beams hit the lattice, and Bragg planes light up only when 2d sinθ = nλ for the current angle. A Laue spot pattern forms on a screen, with an original stylised X-shaped helix diffraction pattern as a nod to Photo 51.
*The apple gets X-rayed:* a horizontal scanner beam sweeps down, tracked by `uScanY`. Above the line, the apple switches to a custom X-ray `ShaderMaterial`: fresnel edges, translucent skin, and the interior revealed.
Brightness is computed as 1 − e^(−μx), where x is the path length estimated per pixel by rendering back and front faces of each interior part into a thickness buffer, so the core and seeds really read brighter.
A radiograph frame in DOM/SVG appears: the film label "SPECIMEN: MALUS DOMESTICA · 1895", a scale bar, an exposure readout, film grain and a vignette. When the scan completes there is a flash and a WebAudio film-advance click (muted by default, with a speaker toggle). As the apple leaves, the scan runs in reverse.

**6 · Special Relativity** (space black `#04040A`, electric blue `#3BA0FF`, molten gold `#F2B33D`, ultraviolet `#8B3DFF`)
Background: a star field whose directions go through the real relativistic aberration formula, cos θ' = (cos θ + β)/(1 + β cos θ). It is coloured by the Doppler factor and has a speed gauge for v/c and γ.
*Twin apples:* the apple splits into two twins. The home twin hovers by a ticking clock. The traveller accelerates to 0.99c (γ ≈ 7.09) with blue, gold and purple light trails.
The traveller is length-contracted along its motion by 1/γ, and its clock ticks γ× slower. Stars ahead shift blue and stars behind shift red. It turns around and comes back.
Ripeness overrides: home = global + Δ, traveller = global + Δ/γ. When they meet, the home twin is visibly redder. A split-screen readout shows each twin's elapsed time, for example 14.1 y vs 2.0 y. Then they merge.

**7 · Quantum Mechanics** (neon cyan `#18F0FF`, magenta `#FF2BD6`, black)
Background: hydrogen orbitals (1s, 2p, 3d) sampled from the real |ψ|² as point clouds, and a Bohr atom whose orbits dissolve into those clouds. There is also an outline cat that is superposed (alive/asleep cross-fading).
*The quantum apple:* the apple dissolves into a wave packet (a shader on a plane), which passes through both slits. Detection dots accumulate on a screen, sampled from the true two-slit intensity cos²(πdy/λL)·sinc², so fringes emerge dot by dot.
Several translucent ghost apples sit in superposition. **The cursor is the observer:** hovering collapses the wavefunction so one solid apple snaps to the nearest ghost, and on touch a tap does it. Each ghost also has an HTML button, so keyboard users can collapse it too.
Finally the apple tunnels through a wall: its opacity falls off as e^(−2κx) inside the barrier, and it fades in at the low transmitted amplitude on the far side.

**8 · General Relativity** (deep indigo `#140F3A`, starlight `#F4F3FF`, flare gold `#FFC861`)
Background: a spacetime mesh pulled into a funnel by the mass (vertex shader). Gravitational-wave ripples (a quadrupole pattern) spread from a merging black-hole pair.
*The black hole:* the apple rolls along the curved grid. A screen-space lensing pass deflects rays by the point-lens equation with Einstein radius θ_E, which produces two images of the apple, and at alignment an Einstein ring of apple texture.
Near the horizon the apple spaghettifies (`uStretch` along the radial axis), its colour shifts red, and its fall speed asymptotically freezes. A gravitational wave then passes through: the grid and the apple stretch in + polarisation (one axis then the other), and the apple escapes on the rebound.

**9 · Nuclear & Particle Physics** (radioactive green `#7CFF4F`, amber `#FFB020`, track white on black)
Background: bubble-chamber spiral tracks (helical decaying curves drawn on), and a Standard Model table assembling itself in DOM.
*Fission and the Higgs:* first comes Rutherford: alpha particles are fired at the apple, most pass through, and a few scatter sharply off the tiny dense core.
Then a neutron hits and the apple splits along a plane into two halves. The cut faces show the flesh, and the seeds glow as nuclei. There is an energy flash with bloom and 2–3 new neutrons, which split a cascade of ghost apples (instanced) in a chain reaction.
A readout shows the mass defect, with the sum of the halves less than the whole. Then a Higgs-field volume (a viscous glowing medium shader) slows the apple; its colour deepens and a "mass" readout grows.
The Feynman diagram (e⁻e⁺ → γγ) is an inline SVG that draws itself in. KaTeX labels are positioned on it.

**10 · Cosmology** (nebula purple `#5B2A86`, teal `#1FB5A8`, CMB orange `#F08A3C`)
Background: instanced galaxy sprites spreading out, then the camera pulls out to an observable-universe sphere.
*The apple universe:* the speckles become galaxies, and the apple inflates as a balloon with a = a(t). Each speckle's recession speed is ∝ its distance on the surface, and a few selected pairs have velocity labels. Their light reddens with the stretch.
The skin then becomes an original procedurally generated CMB-style anisotropy map (Mollweide oval, orange and blue). The expansion then rewinds to a single bright point and holds there.

**11 · Finale: 1666, Woolsthorpe** (dusk orange `#F29A4A`, leaf green `#4E7A3A`, soft gold `#F4D27A`)
From the point, the scene zooms back in star by star to a dusk orchard: a stylised tree, grass and an original silhouette illustration of Newton (vector shapes, flat-shaded) sitting against the trunk.
The fully ripe apple eases out, falls the last metres, and taps him on the head with a squash-and-stretch. Gold rings ripple out, and the closing formulas appear: F = G m₁m₂/r², F = ma, and the three laws in one line each.
Last comes the closing line, then a **Fall again** button that runs `lenis.scrollTo(0)` over about 4s and replays the story in reverse on the way up.

## 5. Formula check (verified; my corrections are in bold)

- Buoyancy F_b = ρVg, where ρ is the **fluid** density and V the **displaced** volume. Lever F₁d₁ = F₂d₂. ✔
- T² ∝ a³ ✔ (the hover caption adds T² = 4π²a³/GM). **Kepler II as a formula:** dA/dt = L/2m = const. Free fall d = ½gt², v = gt ✔
- ΔU = Q − W (W is the work *done by* the system), PV = nRT, S = k_B ln W, η_Carnot = 1 − T_c/T_h (absolute temperatures) ✔
- Coulomb, Faraday (minus sign = Lenz), all four Maxwell equations, c = 1/√(μ₀ε₀), Snell ✔
- Bragg nλ = 2d sinθ, Compton shift, E = hc/λ, I = I₀e^(−μx) ✔
- E = mc², γ, Δt = γΔt₀, L = L₀/γ ✔. The Doppler formula as written is for an **approaching** source (β > 0 approaching); the caption will say so.
- E = hν, λ = h/p, ΔxΔp ≥ ħ/2, Schrödinger, E_n = −13.6 eV/n² (**hydrogen**), T ≈ e^(−2κL) (**thick-barrier approximation**) ✔
- EFE with Λ, r_s = 2GM/c² ✔
- E = Δm c², N = N₀e^(−λt) ✔. **The Higgs is written m_H ≈ 125 GeV/c²** (it is a mass, not an energy). **The annihilation diagram is e⁻e⁺ → γγ**, because a single real photon is forbidden by momentum conservation.
- v = H₀d, Friedmann (no Λ, as given), T_CMB = 2.725 K ✔
- Newton's laws: F = Gm₁m₂/r², F = ma ✔

## 6. Reduced motion, accessibility, mobile, performance

- **Reduced motion:** Lenis is off (native scroll) and nothing is scrubbed. When a chapter enters view, its layer is rendered once at the chapter's `heroT`, the frame of its signature moment that tells the most, and shown as a still that fades in. The X-ray chapter shows the half-scanned apple; the twin chapter shows both twins with their readouts.
- All the text and KaTeX (which includes MathML for screen readers) is in the DOM. The canvas is `aria-hidden`. The timeline is a `<nav>` of links. There is a skip-to-finale link, visible focus styles, and a contrast check against each palette.
- **Mobile (≤ 768px):** pixel ratio 1.5, no chromatic aberration or motion blur, bloom at half resolution, particle and instance counts quartered, and the text panel at the bottom with the apple above it. The timeline collapses to a slim progress bar with the era name.
- **Performance:** build layers just in time and dispose them, share geometries, use instancing for everything plural, and do no per-frame allocation. An adaptive-quality governor drops the effect tier if the frame time stays above 20ms. A `?debug` overlay shows fps, draw calls and the live layer count.

## 7. QA loop (after every step)

`npm run shoot` starts the dev server and runs Playwright Chromium at **1440×900** and **390×844**. It scrolls to each chapter's start, `heroT` and end, and saves screenshots to `qa/shots/<width>/<chapter>-<start|mid|end>.png`.
It fails on any console error or any `.katex-error`. I look at every screenshot myself and fix anything broken, flat or janky before moving on. The 60fps target is checked separately in a headed run with the `?debug` overlay; headless WebGL is software-rendered, so its fps doesn't count.

## 8. Build order

1. Scaffold + apple (skin, interior, material, ripening, tumble) + Lenis/ScrollTrigger skeleton → QA
2. Chapter system: layer manager, palettes + OKLab blending, camera rig, transition rotations, timeline, KaTeX formula component with symbol captions → QA
3. Chapters 1 → 10, each with its background and its finished signature moment → QA after each
4. Finale + Fall again → full QA pass, reduced motion, and mobile

## 9. Decisions I've made (tell me if you want otherwise)

- **Chronology:** the brief's chapter order isn't strictly chronological. EM (1785) comes after Thermodynamics (1824), and X-rays (1895) come before Special Relativity (1905) and Quantum (1900). I'll keep your order, which is a good story order. The timeline will show each era's span rather than a single counter that moves only forward.
- The Newton "apple on the head" is a legend. The finale copy will say so lightly ("as the story goes"), without breaking the mood.
- There are no external image, model or audio assets: everything is procedural or SVG. This keeps it original and light.
