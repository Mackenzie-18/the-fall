# The journey of the apple

A scroll-driven 3D story about the history of physics. One green apple falls from the top of the page to the bottom. On the way down it passes through ten eras of physics, one chapter each, and ripens from green to red. At the end it lands on young Isaac Newton's head at Woolsthorpe in 1666.

Each chapter has one animated scene (its "signature moment") and real formulas. Hover a symbol in a formula to see what it means.

**Live site:** https://mackenzie-18.github.io/the-fall/

Made together by Mackenzie Fernandes and Agastya Gupta. It was first published at [AG-Silva-V/history-of-physics](https://github.com/AG-Silva-V/history-of-physics).

## Where you can interact

The page is driven by scrolling. In ten places you can also play with the scene. When a chapter has controls, a small **"Try it"** dock appears at the bottom of the screen with a one-line hint. Everything in the dock also works from the keyboard: Tab to a control, arrow keys for sliders, Enter or Space for buttons.

### Everywhere on the page

| What | How |
|---|---|
| Whirl the apple | Swipe the cursor across the apple (on a phone, flick it sideways). It spins in the direction you swiped, then slows and settles back into its tumble. |
| Formula captions | Hover or tap a symbol in any formula to see what it stands for. |
| Timeline | The dots on the right jump to any era. |
| Sound | The sound button at the top right (it reads **Sound off** / **Sound on** on wider screens). Sound is muted at first and is generated in the browser. |

### Chapter by chapter

| # | Years on the timeline | Topic | Signature moment | In the scene | In the "Try it" dock | What it shows |
|---|---|---|---|---|---|---|
| 1 | c. 300 BCE – 1500 (300 BCE) | Ancient foundations | Eureka: the apple in Archimedes' bath | Click the bath. Drag the lever's fulcrum. | **Drop again** button. **Fulcrum** slider (1 to 9). | The splash and spill replay. Moving the fulcrum changes the lever's arm ratio d₁/d₂ = N; the stone it balances grows to N times the apple's weight (F₁d₁ = F₂d₂). |
| 2 | 1543 – 1640 (1589) | The Scientific Revolution | Galileo's tower, then a Kepler orbit | Click the tower. Point at the orbit. | **Drop again** button. **Point on orbit** slider (0–360°). | The fall replays with strobe gaps of 1 : 3 : 5 : 7. On the ellipse a tag shows the speed at that point; at e = 0.6 the closest point is 4× faster than the farthest. |
| 3 | 1824 – 1900 (1824) | Heat and Thermodynamics | Thermal vision | Move the cursor left and right (on a phone, drag sideways). | **Temperature** slider (250–600 K). | Molecules jiggle faster as the temperature rises (speed ∝ √T). The thermal colours and the K / °C readout follow. |
| 4 | 1785 – 1887 (1831) | Electricity, Magnetism and Light | Induction through a coil, then a prism | Move the cursor to tilt the prism (on a phone, drag sideways). | **Coil: closed / open** toggle. **Prism angle** slider (±8°). | With the coil open, no current flows, so the falling magnet isn't braked. Tilting the prism reruns Snell's law, so the rainbow's angles update live. |
| 5 | 1895 – 1953 (1895) | X-rays and Diffraction | The apple gets X-rayed | Move the cursor up and down over the apple (on a phone, tap a height). | **Scanner** slider. | You drive the scanner beam yourself and see the core and seeds inside. |
| 6 | 1905 | Special Relativity | The twin apples | – | **Speed** slider (0.50c to 0.999c). | γ, the traveller's clock, the years at home, length contraction, the Doppler factor and how much each twin ripens all update live. |
| 7 | 1900 – 1927 (1913) | Quantum Mechanics | The quantum apple: the double slit | Click a slit to close it. | **Slits: both open / one closed** toggle. | The two-slit fringes melt into one broad single-slit band, and come back when you reopen it. |
| 8 | 1915 – 2015 (1919) | General Relativity and Gravity | The black hole and gravitational lensing | Move the cursor to move the mass (on a phone, tap). | **Move the mass** pad (arrow keys, Home centres it). | The space-time well and the lens follow the mass. Off-centre, the Einstein ring breaks into two arcs, as real lensing does. |
| 9 | 1911 – 2012 (1938) | Nuclear and Particle Physics | Fission and the Higgs | Click the nucleus. | **Fire a neutron** button and a running counter. | Each shot replays a chain reaction (1 + 3 + 9 = 13 fissions); the counter adds up the fissions and the energy released. |
| 10 | 1929 – today (1965) | Cosmology | The apple universe | Drag sideways. | **Expansion** slider. | Scrubs the expansion forwards, or back towards the Big Bang. The scale factor, age and temperature follow, and galaxy labels show v = H·d live. |
| 11 | 1666 | Woolsthorpe Manor (finale) | The fall: the apple hits Newton | See below. | **Fall again** button. | – |

### The finale (1666)

After the apple taps Newton, it bounces, cracks along gold seams and bursts into **ten shards**, one for each era. The shards orbit a glowing core.

- **Hover a shard** (or tap it once on a phone): it eases out towards you, grows slightly and shows the era's name and years.
- **Click it** (or tap it again): it splits open into a card about that era's discoverers, with their portraits, dates and what they found. Close it with ×, Esc or a click outside.
- **Keyboard:** Tab moves through the shards in era order, Enter or Space opens one, and focus returns to the shard when the card closes.
- **Fall again:** the shards fly back together, the apple becomes whole and the page returns to the top.

### Reduced motion

If your system asks for reduced motion, nothing is scrubbed by scrolling. Each chapter shows a still of its signature moment and the text fades in. The **Speed** slider in Special Relativity still works, and the finale cards open with a simple fade.

## Run it locally

```bash
npm install
npm run dev       # dev server
npm run build     # production build in dist/
npm run shoot     # Playwright screenshots at 1440 and 390 wide, plus a formula check
```

Built with Vite, three.js, GSAP ScrollTrigger, Lenis, KaTeX and postprocessing, in plain JavaScript.

## Credits

All scenes and illustrations are original. The discoverers' portraits in the finale cards are public-domain or freely licensed images from Wikimedia Commons. Each one is credited in `public/portraits/credits.json` and on the site's [image credits page](public/credits.html).
