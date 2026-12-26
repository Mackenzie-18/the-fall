# The Fall: upgrade plan (three phases)

Every existing scene, its timing, text and formulas stay as they are. The new work sits on top of them.
I build one phase at a time and finish that phase's checks before starting the next.

---

## 0. Shared machinery (built the first time a phase needs it)

| Piece | Where | What it does |
|---|---|---|
| **Pointer router** | `src/core/pointer.js` | One set of window listeners, with a fixed priority: an open dialog, then a DOM control (button, input, link, formula), then a chapter's own scene hit (bath, tower, fulcrum, shard…), then the whirl. It tracks pointer velocity from real pointer moves only, so an apple that scrolls under a still cursor never counts as a swipe. It sets the cursor style (`grab`, `pointer`, `ew-resize`). It raycasts at most once a frame, and only when the pointer has moved. |
| **Touch** | `styles.css` | `touch-action: pan-y pinch-zoom` on the page. Vertical swipes scroll natively. Horizontal flicks and drags reach us as pointer events. Nothing ever calls `preventDefault` on a vertical gesture. |
| **Time override ("replay")** | `src/core/replay.js` | Plays a chapter's local `t` from `a` to `b` on a GSAP timeline (power2.inOut). It reuses each chapter's authored animation, sounds and camera as they are. Any scroll input cancels it and blends back to the scroll `t` over 0.3 s. |
| **Control dock + hint chip** | `src/ui/dock.js` | A small fixed bar at the bottom: real `<button>`, `<input type=range>` and toggle elements, outside the `aria-hidden` HUD. It shows the current chapter's controls and cross-fades them at chapter boundaries. Layers register controls through `ctx.controls` when they are created and remove them on `dispose()`. The hint chip is in the chapter's accent colour and fades after first use. Every scene gesture has a matching dock control, so everything also works by keyboard (Tab, arrows, Enter) and by tap. |
| **QA** | `scripts/` | `npm run shoot` keeps working. It gains `--phase1`, `--phase2 [chapter]` and `--phase3` modes that write before and after pairs to `qa/shots/phaseN/`. Test hooks are added to `window.__apple`: `appleScreen()`, `whirl`, `interact(k, name, …)` and `perf()`. |

---

## Phase 1: whirl the apple on hover

- **Where the spin lives.** A new `whirl` Group sits between `unstretch` and `orient` in the apple hierarchy: `root → stretch → unstretch → whirl → orient → tumble → body`.
  - Its frame is the world frame, so it layers on top of the tumble and the transition rotations and never replaces them.
  - Position, scale and the scroll fall are not touched.
  - In Special, the apple stays contracted along the direction of travel while it spins inside that squash, which is the physically right behaviour.
- **Hit test.** A ray goes against a low-poly proxy of the skin (about 600 triangles, a child of `body`, so it inherits every stretch and squash), plus the real stem and leaf meshes. It is skipped when the apple is faded out (`uOpacity` < 0.3), dissolved, or hidden.
- **Spin impulse.** The impulse fires when the pointer enters the apple. It uses the pointer velocity `v` over the last ~80 ms.
  - The axis is `ẑ_cam × v̂`, turned into world space. A horizontal swipe spins the apple about the vertical axis; a diagonal swipe tilts the axis.
  - The added speed is `|Δω| = k·|v|`, and the total is capped at 4π rad/s (2 turns a second).
  - Entering again while it spins adds to the spin as a vector.
- **Integration.** Each frame: `q ← exp(ω·dt) ⊗ q`, then `ω *= exp(−1.6·dt)`, so it is near rest after about 2–3 s. No allocations.
  - Once |ω| drops below 0.25 rad/s, the leftover offset eases back to identity over about 1.2 s.
  - *Design call:* without that ease-back, scenes that depend on orientation (the fission halves, the x-ray, the stem-up landing) would stay wrong.
- **Touch.** A horizontal flick across the apple gives the same impulse.
- **Cursor.** It shows `grab` over the apple.
- **Off** under reduced motion, while a dialog is open, while a chapter drag is in progress, and in the Quantum superposition window. There the ghosts own the pointer for the observer interaction.
- **Formula captions and DOM controls win** because of the router's priority. Wheel scrolling never triggers the whirl.

**Check:** a Playwright run at 1440 and 390, in Ancient (floating in the bath), Thermo (on the plate) and Cosmology (before expansion). The pointer sweeps across the apple's projected centre. Screenshots are taken at +0.2 s and +3 s, and the script asserts:
- |ω| > 1 rad/s at 0.2 s;
- the apple's screen position moved by no more than 1 px;
- |ω| < 0.05 at 3 s.

---

## Phase 2, Part A: backgrounds and theme

1. **Backdrop layer (one shader, one draw call).** `src/core/backdrop.js` is a full-screen quad at renderOrder −1000.
   - Its base is the blended palette background, so the cross-blend still works exactly as it does today.
   - On top of the base it adds per-style terms, weighted by each chapter's share of the current palette blend, so styles fade with the same scroll curve as the colours.
2. **New, distinct dark tints.** Final hex values get tuned on screen; the palette data and the backdrop uniforms share them.
   - **X-ray** `#05070A → ~#07111B`: cool blue-black, a radiograph lightbox with a soft cyan-white panel glow behind the apple and faint film-edge marks.
   - **Special** `#04040A → ~#080A26`: a deep blue-violet vertical gradient with slow nebula haze from fbm noise.
   - **Quantum** `#050508 → ~#040406`: near black with faint drifting cyan `#18F0FF` and magenta `#FF2BD6` interference bands.
   - **Nuclear** `#060805 → ~#04100A`: green-black with faint, slow bubble-chamber tracks (spirals that curl tighter as they lose energy, drawn analytically).
3. **Special Relativity scene additions,** in `06-special` and its own layer:
   - **Star field with relativistic aberration**, about 1,500 points:
     - `cos θ' = (cos θ + β)/(1 + β cos θ)`, so the stars bunch towards the direction of travel;
     - each star is coloured by its Doppler factor `D = 1/(γ(1 − β cos θ'))`: blue ahead, red behind;
     - β is the traveller's speed at that moment, so the sky is "the traveller's sky", and it is calm at home.
   - **Long light trails** in `#3BA0FF`, `#F2B33D` and `#8B3DFF`: instanced additive streaks while the traveller moves, with the bloom raised and the existing directional motion blur (`s.fx.blur`) along the direction of travel.
   - **A faint Minkowski diagram behind the twins:** a 45° light cone, the home worldline (straight up) and the traveller's bent worldline, plus a grid whose x spacing contracts by 1/γ as the traveller speeds up.
4. **Revolution → Thermo bridge.** During that boundary's blend, the backdrop shader burns the parchment from the screen edges inward.
   - A noise-edged front moves in, with brown scorch, then black char, then a thin glowing ember rim, then the dark ember background with rising sparks.
   - The front's position is the blend weight, so it scrubs both ways.
5. **theme-color.** `<meta name="theme-color">` is set to the blended background each frame, written only when the rounded hex value changes.

## Phase 2, Part B: one interaction per chapter

Shared rules: a hint chip in the chapter's accent colour; tap and keyboard through the dock; vertical scrolling is never blocked; everything is off under reduced motion except Special's slider; no conflict with the whirl.

| Chapter | Scene gesture | Dock / keyboard | How it works |
|---|---|---|---|
| **Ancient** | Click the bath. Drag the fulcrum along the lever. | "Drop again" button. "Fulcrum" slider (arrow keys). | The bath runs a replay of `t` from 0.12 to the current `t`: the splash, the spill and the jar replay with their sounds. Dragging the fulcrum slides the beam over it with the total length fixed. d₁/d₂ = N runs from 1 to 9. The tags read "d₁ = N × d₂" and "stone: N × the apple's weight", so F₁d₁ = F₂d₂ holds by construction. The stone's size scales with ∛N, since mass goes as volume. |
| **Revolution** | Click the tower. Hover the Kepler ellipse. | "Drop again". "Point on orbit" slider. | The tower replays `t` from T_REST to T_GROUND + 0.03: the strobe ghosts 1 : 3 : 5 : 7 and the ticks. Hovering places a marker on the nearest point of the ellipse and a tag "speed here: 2.4× its slowest". By vis-viva, v ∝ √(2/r − 1/a), so with e = 0.6 the perihelion speed is exactly 4× the aphelion speed. |
| **Thermo** | Cursor x (or a horizontal drag on touch) sets T from 250 to 600 K. | "Temperature" slider. | The molecules' jiggle speed scales as √T (v_rms ∝ √T). The thermal-camera colours and the "K · °C" readout follow it, with °C = K − 273.15. The reversible scroll-driven drift is untouched. |
| **EM** | Moving the cursor tilts the prism by up to ±8°. | "Coil: closed / open" toggle. "Prism angle" slider. | The toggle replays the coil window. With the circuit open the apple falls freely next to its ghost. An EMF still appears on the scope, but no current flows, so there is no braking and no glowing charges. That is the physically right "off". The prism tilt reruns the existing Snell's-law ray trace, so the refraction angles and the spread update live. |
| **X-ray** | The cursor's y moves the scanner beam (`uScanY`) while it is over the scene. | "Scanner" slider. | Only during the scan window. The beam is clamped to the apple's extent, and the ring follows it. When the pointer leaves, the beam eases back to scroll control over 0.4 s. |
| **Special** | none | **Speed slider** from 0.50c to 0.999c, default 0.99c, on a log scale in (1 − β) so 0.9 to 0.999 gets room. It works under reduced motion. | γ, the traveller's clock rate (1/γ), the elapsed years, the contraction L₀/γ, the ripening (the traveller ages 1/γ as much), the aberration and the trail colours all update live. **Physics choice:** the traveller's own clock records a fixed 2.0-year round trip, so home time = 2.0·γ. At 0.99c that gives 14.2 and 2.0, so today's text still matches. The readout adds the turnaround distance (βc·γ·1 yr) and the true Doppler factor √((1+β)/(1−β)). |
| **Quantum** | Click a slit. (The cursor-as-observer is kept as it is.) | "Close one slit" toggle. | A second, precomputed set of hit positions is sampled from the single-slit pattern sinc²(πax/λL). The two-slit hits fade out as the one-slit hits fade in, so the fringes melt into one broad band. A shutter slides over one slit, and the two-source wave fan becomes a single-source fan. Reopening reverses it all. |
| **General** | The cursor moves the lensing mass inside a limited disc (radius ≈ 1.2 units; tap to move it on touch). | "Move the mass" pad (arrow keys). | The offset is added to the grid well (curvature phase), to the apple-as-lens (lensing phase) and to `fx.lensWorld` with the black hole (BH phase). The well, the ring and the screen-space lens follow the mass. **Physics note:** when the mass moves off the line to the background galaxy, the Einstein ring breaks into two arcs (β = θ − θ_E²θ/\|θ\|²). That is what real lensing does, so I'll show it rather than move a perfect ring. |
| **Nuclear** | Click the nucleus. | "Fire a neutron" button, plus a live counter (aria-live). | The click replays the fission window: 1 + 3 + 9 = 13 fissions. A running total in the dock reads "fissions 26 · 4.5 GeV", using the chapter's existing mass-defect energy per fission, so the counter and the readout agree. |
| **Cosmology** | A horizontal drag scrubs the expansion forwards or back towards the Big Bang. | "Expansion" slider. | The drag offsets the chapter's own clock within the expansion and rewind span (T_EXP0 → T_BANG), so every authored visual and readout (scale factor, age, temperature) follows. The Hubble labels become live: "d = 1.62 d₀ · v = H·d". The offset holds until you scroll, then eases away. |

**Global**
- **Copy a formula:** click a formula to copy its LaTeX, and a "Copied LaTeX" toast appears (aria-live).
  - A small "Copy TeX" button in each formula card does the same from the keyboard. I'm not making the math itself a button, because a button role hides KaTeX's MathML from screen readers.
- **Chapter keys:** J / K and → / ← jump to the next or previous chapter through the existing `jumpTo`. They are ignored while focus is in an input, a dialog or the dock.
- **Replay a moment:** a "↻ replay" button after each moment note. It scrolls to the end of that chapter's moment if needed, then replays `[from, to]`, which is stored as `replay` in each chapter's config.

**Phase 2 check:**
- Part A first: screenshots across each boundary (X-ray, Special, Quantum and Nuclear in and out, and the burn at 0, 25, 50, 75 and 100 %).
- Then each chapter in Part B gets before and after screenshots at 1440 and 390, plus a scripted keyboard run.
- I check that every boundary blend is smooth, then measure frame times in the in-app browser on this Mac's GPU. Headless Playwright renders WebGL on the CPU, so its fps figures mean nothing.

---

## Phase 3: finale explosion and discovery orbit

**Timing.** The finale grows from 5 to 7 screens. Every existing beat keeps its exact scroll distance: the stars, the canopy, the tap, the Moon and "one law". The new beats get the extra two screens.

1. The tap is kept as it is. The apple drops to the grass and now **bounces twice** (heights 0.9, then 0.3), then settles. After the Moon beat there is a short pause.
2. **Cracks.** A new skin uniform, `uCrack`, grows glowing gold seams from the impact point along the 10 meridians the apple will break on, with noise branches.
3. **Burst.** The singleton apple fades out (`uOpacity`) and **one InstancedMesh of 10 identical 36° wedges** takes its place.
   - The wedges are lathe slices with the inner part hollowed out.
   - The geometry has two groups: the outer skin uses the real skin shader at full ripeness, so it is red with its speckles; the two broken faces glow in each era's accent through a per-instance `aAccent` attribute.
   - The stem and leaf drop onto the grass.
   - There is a flash (`s.fx.flash`), then `sound.play('thud')`, then `'chime'` 0.25 s later.
4. **Glowing core.** Shared-geometry copies of the core and five seeds, with an emissive gold material and a slow pulse, hover above the grass.
   - The shards ease into orbits on 10 tilted, overlapping planes, with slightly different periods (11–17 s) and their own slow spins.
   - A burst blend `k(t)` mixes each shard between its wedge pose and its orbit pose, so scrolling back reverses the burst.
5. **Layout.** On desktop the orbit is framed in the right ~60 % of the screen, and the closing formulas, Newton's laws and the final line move into a left column. At 390px the orbit sits in the upper half and the text runs below it.
6. **"Fall again"** plays a 1.6 s timeline: the shards fly back to their wedge poses, the cracks close, the apple fades back in whole, then `jumpTo(0)`.

**Interaction**
- **Pluck.** Raycasting the InstancedMesh gives an `instanceId`. Hovering a shard eases it out of its orbit towards the camera at 1.3× scale with a brighter face glow, and shows a label with the era name and years. The other shards slow to 30 %. Leaving puts it back smoothly.
- **Keyboard.** There are 10 visually hidden `<button>` elements pinned over the shards' projected positions (Tab order follows era order). Focus plucks a shard, and Enter or Space opens it.
- **Open (about 1.2 s, expo.out / power3, nothing bouncy):**
  - the shard flies to the centre;
  - two half-wedge meshes, created on open and disposed on close, hinge apart about the core edge like a cut apple, showing glowing inner faces;
  - the card unfolds from the split line;
  - the seed frames, one per person, pop in with a 70 ms stagger.
- **The card** is a proper `role="dialog" aria-modal="true"` with a focus trap. ×, Esc or a click outside closes it, and focus returns to its shard button.
  - Card style is chosen from the palette's lightness: parchment for Ancient and Revolution, dark glass tinted with the era's background for Thermo onwards.
  - It works on touch: tap plucks, a second tap opens.
- **Reduced motion:** the orbit is frozen and plucking only brightens the shard; the card simply fades in.
- **Performance:**
  - 10 instance matrices plus 10 button positions a frame (style is written only on a change of more than 0.5px), well under 1 ms;
  - portraits load only when a card opens;
  - everything is disposed when the finale layer leaves.

**Content.** All card text goes in `src/content/chapters.js` as `discoveries: [{ name, life, year, what, text, portrait }]`, still the single source of truth.

**Check:** screenshots at 1440 and 390 of the crack, the burst, the settled orbit, a plucked shard, and a card mid-opening and fully open. Then a keyboard run: Tab through the shards, Enter to open, Tab cycles inside the card, Esc closes and focus returns.

---

## Fact check: card content (dates checked against Wikipedia's lead text today)

All life dates are confirmed. Where the spec's wording needs care, I'll write it as follows. **Please look at these flags:**

| Era | Entry | What I'll write | Flag |
|---|---|---|---|
| 1 | Archimedes c. 287 – c. 212 BC | Buoyancy (*On Floating Bodies*) and the law of the lever (*On the Equilibrium of Planes*), 3rd century BC. | The bath story comes from Vitruvius, about 200 years later. I'll say "the story goes". |
| 1 | Aristotle 384–322 BC | The first systematic theory of motion, in *Physics*. | Fine. |
| 1 | Ptolemy c. 100 – c. 170 AD | Earth-centred model with epicycles (*Almagest*, c. 150 AD), used for about 1,400 years. | Fine. |
| 2 | Copernicus 1473–1543 | Sun-centred model, *De revolutionibus*, 1543. | Fine. |
| 2 | Kepler 1571–1630 | Laws 1 and 2 in 1609 (*Astronomia nova*), law 3 in 1619. | Fine. |
| 2 | Galileo 1564–1642 | Free fall and inertia (inclined planes c. 1604; *Two New Sciences*, 1638); telescope 1609–10. | **The Pisa tower drop is probably a legend.** The chapter's scene uses the tower as an image; the card will say so. |
| 3 | Carnot 1796–1832 | 1824, *Reflections*: the best possible engine depends only on its two temperatures. | Fine. |
| 3 | Joule 1818–1889 | Mechanical equivalent of heat; paddle wheel 1845 (refined to 1850). | Fine. |
| 3 | Clausius 1822–1888 | Second law 1850; named entropy 1865. | Fine. |
| 3 | Boltzmann 1844–1906 | Statistical entropy, 1877. | **He never wrote "S = k ln W".** Planck put it in that form (1900–01), and it is carved on Boltzmann's grave. I'll say exactly that. |
| 4 | Coulomb 1736–1806 | Inverse-square law for charges, torsion balance, 1785. | Fine. |
| 4 | Young 1773–1829 | Interference of light, 1801–1803. | **"Double slit, 1801" is loose.** The interference papers are from 1801–03, and two slits are described in his 1807 lectures. I'll write "1801–1803". |
| 4 | Faraday 1791–1867 | Induction, 29 August 1831. | Fine. |
| 4 | Maxwell 1831–1879 | 1865: light is an electromagnetic wave. | Fine. |
| 4 | Hertz 1857–1894 | Made and detected radio waves, 1886–1888. | 1887 is the usual single date; I'll use "1887" with "1886–88" in the text. |
| 5 | Röntgen 1845–1923 | X-rays, 8 November 1895; the first physics Nobel, 1901. | Fine. |
| 5 | von Laue 1879–1960 | Crystals diffract X-rays, 1912 (experiment by Friedrich and Knipping). | Fine. |
| 5 | W. H. Bragg 1862–1942 & W. L. Bragg 1890–1971 | Bragg's law, 1913; father and son shared the 1915 Nobel. | Fine. |
| 5 | Compton 1892–1962 | X-rays scatter off electrons like particles, 1923. | Fine. |
| 5 | Rosalind Franklin 1920–1958 | X-ray images of DNA; Photo 51, May 1952. | **Photo 51 was taken by her student Raymond Gosling under her direction.** I'll credit both. |
| 6 | Lorentz 1853–1928 | Lorentz transformations in their full form, 1904. | Fine (earlier versions go back to 1892). |
| 6 | Einstein 1879–1955 | Special relativity, June 1905; E = mc², September 1905. | Fine. |
| 6 | Minkowski 1864–1909 | Spacetime, the lecture "Raum und Zeit", 1908. | Fine. |
| 7 | Planck 1858–1947 | Energy quanta, December 1900. | Fine. |
| 7 | Bohr 1885–1962 | Atom model, 1913. | Fine. |
| 7 | de Broglie 1892–1987 | Matter waves, 1924. | Fine. |
| 7 | Schrödinger 1887–1961 | Wave equation, 1926. | Fine. |
| 7 | Heisenberg 1901–1976 | Uncertainty principle, 1927 (matrix mechanics 1925). | Fine. |
| 7 | Dirac 1902–1984 | Relativistic electron equation, 1928. | **Antimatter was predicted from it in 1931, and the positron was found in 1932.** I'll write "1928; antimatter predicted 1931". |
| 8 | Einstein | General relativity, November 1915. | Fine. |
| 8 | Eddington 1882–1944 | 1919 eclipse: starlight bends by the predicted amount (with Dyson; Príncipe and Sobral). | Fine. |
| 8 | LIGO: Weiss 1932–2025, Thorne b. 1940, Barish b. 1936 | First gravitational waves, 14 Sept 2015, announced Feb 2016; Nobel 2017. | Rainer Weiss died on 25 Aug 2025, so his dates read 1932–2025. |
| 9 | Marie Curie 1867–1934 | With Pierre: polonium and radium, 1898; coined "radioactivity". | **Becquerel discovered radioactivity (1896).** I won't credit Curie with it. |
| 9 | Rutherford 1871–1937 | The nucleus, 1911 (from the Geiger–Marsden experiment). | Fine. |
| 9 | Meitner 1878–1968, with Frisch 1904–1979 | Explained fission (published Feb 1939). Hahn and Strassmann did the experiment (Dec 1938). | I'll also note that Hahn alone received the 1944 chemistry Nobel. |
| 9 | Fermi 1901–1954 | First reactor, Chicago Pile-1, 2 Dec 1942. | Fine. |
| 9 | Feynman 1918–1988 | QED and Feynman diagrams, 1948 (published 1949). | Fine. |
| 9 | Higgs 1929–2024 | Mass mechanism, 1964. Boson announced at CERN on 4 July 2012. | **The mechanism was found independently in 1964 by Englert & Brout and by Guralnik, Hagen & Kibble.** I'll name them. |
| 10 | Lemaître 1894–1966 | Expanding universe, 1927; "primeval atom", 1931. | I'll note the law is now called the Hubble–Lemaître law (IAU, 2018). |
| 10 | Hubble 1889–1953 | Velocity–distance relation, 1929. | Fine. |
| 10 | Penzias 1933–2024 & Wilson b. 1936 | Cosmic microwave background, found 1964, published 1965. | Fine. |

---

## Portraits

I looked up each article's lead image on Wikimedia Commons:

- **Public domain** (36): Archimedes (Fetti's imagined portrait, 1620), Aristotle (Roman bust), Ptolemy (imagined, c. 1476), Copernicus, Kepler, Galileo, Carnot, Joule, Clausius, Boltzmann, Coulomb, Faraday, Maxwell, Hertz, Röntgen, von Laue, both Braggs, Compton, Lorentz, Einstein, Minkowski, Planck, Bohr, de Broglie, Schrödinger, Dirac, Eddington, Curie, Rutherford, Meitner, Fermi, Feynman (the Los Alamos badge photo, US Army; his Nobel photo is not on Commons, so I won't use it), Lemaître, Hubble, Barish.
- **Free licence, attribution required** (8): Young (CC BY-SA 4.0), Franklin (CC BY-SA 4.0, MRC LMB), Heisenberg (CC BY-SA 3.0 DE, Bundesarchiv), Thorne (CC BY-SA 4.0), Weiss (CC BY 2.0), Higgs (CC BY 2.0), Penzias (CC BY 3.0 DE), Wilson (CC BY-SA 4.0).
- **Named in text only, no frame:** Frisch, Hahn, Strassmann, Englert, Brout, Guralnik, Hagen, Kibble, Dyson and Gosling. I didn't check portraits for them; the cards stay focused on the spec's people.
- **Monogram:** LIGO, a collaboration of over 1,000 people. Weiss, Thorne and Barish are named on the card, and all three have free photos, so I could show three small frames instead if you prefer.

**Pipeline:** `scripts/portraits.mjs` (run once; it is not part of the build) does the following:
- downloads each file from Commons;
- checks the licence again through the API and refuses anything that is not PD, CC0, CC BY or CC BY-SA;
- crops to a 240px square, weighted to the top, and converts to WebP with `magick`/`cwebp`;
- writes `public/portraits/*.webp`, `credits.json`, and a static `public/credits.html` listing the source URL, author and licence for each image. The CC BY-SA resizes are marked as shared under the same licence.

The page gets a small footer with an "Image credits" link. I'll add one line to `CLAUDE.md` saying that credited, freely licensed portraits are allowed and photos under copyright never are.

---

## Final check

- Full scroll at 1440 and 390 with a screenshot of each chapter.
- The whirl, every interaction and the finale tried together.
- Console clean; every `.katex` node renders without error.
- Frame times measured in the in-app browser.
- Then a short summary, including anything I couldn't do.

## Limits you should know about now

- **60 fps:** I can measure on this Mac's GPU. I can't test on a MacBook Air.
- **Touch:** I'll test with Chromium's touch emulation, not a real phone.
- **Doppler colours:** above about 0.3c, visible light is shifted out of view (infrared or ultraviolet). The colours on screen are a guide. The readout gives the true Doppler factor, and a small note says so, like the existing "motion shown slowed down".
- **Commits:** I won't commit unless you ask.
