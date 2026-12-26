// Single source of truth for every word and formula on the page.
// Formula TeX uses the \sym{key}{tex} macro: it tags a symbol so hovering it shows symbols[key].
// Every formula was checked for signs, factors and units before it went in here.

export const chapters = [
  {
    id: 'intro',
    kind: 'intro',
    title: 'The journey of the apple',
    years: 'Woolsthorpe, any year',
    timeline: 'Start',
    len: 1.4,
    heroT: 0.3,
    palette: { bg: '#F2EEE4', ink: '#1C1B18', muted: '#5E5A50', accent: '#5E8F2A', accent2: '#B3141C', glow: '#9BCB57' },
  },
  {
    id: 'ancient',
    num: 1,
    title: 'Ancient foundations',
    years: 'c. 300 BCE – 1500',
    timeline: '300 BCE',
    people: ['Archimedes', 'Aristotle', 'Ptolemy'],
    discoveries: [
      {"name": "Archimedes", "life": "c. 287 – c. 212 BC", "year": "3rd century BC", "what": "Buoyancy and the lever", "text": "In On Floating Bodies he showed that a body in a fluid is pushed up by the weight of the fluid it displaces. In On the Equilibrium of Planes he proved the law of the lever. The bath and the cry of “Eureka!” come from a story Vitruvius told about two centuries later.", "portrait": "archimedes"},
      {"name": "Aristotle", "life": "384 – 322 BC", "year": "4th century BC", "what": "A theory of motion", "text": "His Physics gave the first systematic account of motion: heavy things seek the centre of the world, and a moving body needs something to keep it moving. It was wrong in important ways, and it set the questions for two thousand years.", "portrait": "aristotle"},
      {"name": "Ptolemy", "life": "c. 100 – c. 170 AD", "year": "c. 150 AD", "what": "The Earth-centred cosmos", "text": "The Almagest put the Earth at the centre and moved each planet on a circle riding on another circle (an epicycle). It predicted their positions well enough to be used for about 1,400 years.", "portrait": "ptolemy"},
    ],
    moment: 'Eureka',
    text: [
      'Push something into water and the water pushes back. Archimedes saw that the upward push equals the weight of the water the object shoves aside, so anything lighter than its own volume of water floats.',
      'He also worked out the lever. A small force far from the pivot balances a big force close to it, which is how a lever lets one person lift a stone.',
    ],
    len: 6,
    heroT: 0.42,
    replay: [0.12, 0.5],  // the signature moment, for the ↻ replay button
    palette: { bg: '#EFE3C6', ink: '#26221E', muted: '#6B5B47', accent: '#B5562F', accent2: '#26221E', glow: '#D9774A' },
    groups: [
      {
        at: 0.33, span: 0.3,
        formulas: [
          {
            name: 'Buoyancy',
            tex: '\\sym{Fb}{F_b} = \\sym{rho}{\\rho}\\,\\sym{V}{V}\\,\\sym{g}{g}',
            symbols: { Fb: 'Buoyant force: the upward push of the fluid', rho: 'Density of the fluid (not of the apple)', V: 'Volume of fluid displaced', g: 'Gravitational acceleration, 9.81 m/s²' },
          },
        ],
      },
      {
        at: 0.64, span: 0.32,
        formulas: [
          {
            name: 'Law of the lever',
            tex: '\\sym{F1}{F_1}\\,\\sym{d1}{d_1} = \\sym{F2}{F_2}\\,\\sym{d2}{d_2}',
            symbols: { F1: 'Force on the long arm (the apple)', d1: 'Distance from the pivot to F₁', F2: 'Force on the short arm (the stone)', d2: 'Distance from the pivot to F₂' },
          },
        ],
      },
    ],
  },
  {
    id: 'revolution',
    num: 2,
    title: 'The Scientific Revolution',
    years: '1543 – 1640',
    timeline: '1589',
    people: ['Copernicus', 'Kepler', 'Galileo'],
    discoveries: [
      {"name": "Nicolaus Copernicus", "life": "1473 – 1543", "year": "1543", "what": "The Sun at the centre", "text": "De revolutionibus, printed in the year he died, moved the Sun to the centre and made the Earth one planet among several.", "portrait": "copernicus"},
      {"name": "Johannes Kepler", "life": "1571 – 1630", "year": "1609 · 1619", "what": "The laws of planetary motion", "text": "From Tycho Brahe’s observations of Mars he found that orbits are ellipses that sweep out equal areas in equal times (Astronomia nova, 1609). His third law, T² ∝ a³, followed in 1619.", "portrait": "kepler"},
      {"name": "Galileo Galilei", "life": "1564 – 1642", "year": "c. 1604 · 1638", "what": "Free fall and inertia", "text": "Rolling balls down inclined planes (around 1604), he found that the distance fallen grows with the square of the time, and published it in Two New Sciences (1638). He turned a telescope on the sky in 1609–10. The drop from the Leaning Tower of Pisa is probably a legend.", "portrait": "galileo"},
    ],
    moment: 'Galileo’s tower',
    text: [
      'Copernicus put the Sun at the centre. Kepler found that planets move on ellipses, faster when they are near the Sun, so the line to the Sun sweeps equal areas in equal times.',
      'Galileo showed that, without air resistance, a heavy ball and a light one fall together, and the distance fallen grows with the square of the time.',
    ],
    len: 7,
    heroT: 0.41,
    replay: [0.24, 0.45],  // the signature moment, for the ↻ replay button
    palette: { bg: '#E9D9A6', ink: '#1B2A4A', muted: '#4A5470', accent: '#C9A24B', accent2: '#1B2A4A', glow: '#F0CB6A' },
    groups: [
      {
        at: 0.2, span: 0.36,
        formulas: [
          {
            name: 'Free fall: distance',
            tex: '\\sym{d}{d} = \\tfrac{1}{2}\\,\\sym{g}{g}\\,\\sym{t}{t}^{2}',
            symbols: { d: 'Distance fallen from rest', g: 'Gravitational acceleration, 9.81 m/s²', t: 'Time since release' },
          },
          {
            name: 'Free fall: speed',
            tex: '\\sym{v}{v} = \\sym{g}{g}\\,\\sym{t}{t}',
            symbols: { v: 'Speed after falling for time t', g: 'Gravitational acceleration', t: 'Time since release' },
          },
        ],
      },
      {
        at: 0.58, span: 0.38,
        formulas: [
          {
            name: 'Kepler’s second law: equal areas',
            tex: '\\frac{d\\sym{A}{A}}{d\\sym{t}{t}} = \\frac{\\sym{L}{L}}{2\\sym{m}{m}} = \\text{constant}',
            symbols: { A: 'Area swept by the line from the Sun to the planet', t: 'Time', L: 'Orbital angular momentum of the planet', m: 'Mass of the planet' },
          },
          {
            name: 'Kepler’s third law',
            tex: '\\sym{T}{T}^{2} \\propto \\sym{a}{a}^{3}',
            symbols: { T: 'Orbital period: one trip round the Sun (T² = 4π²a³ / GM)', a: 'Semi-major axis: half the long width of the ellipse' },
          },
        ],
      },
    ],
  },
  {
    id: 'thermo',
    num: 3,
    title: 'Heat and Thermodynamics',
    years: '1824 – 1900',
    timeline: '1824',
    people: ['Carnot', 'Joule', 'Clausius', 'Boltzmann'],
    discoveries: [
      {"name": "Sadi Carnot", "life": "1796 – 1832", "year": "1824", "what": "The limit of every engine", "text": "In Reflections on the Motive Power of Fire he showed that the best possible heat engine depends only on the temperatures of its hot and cold sides.", "portrait": "carnot"},
      {"name": "James Prescott Joule", "life": "1818 – 1889", "year": "1845", "what": "Heat is energy", "text": "His paddle-wheel experiment (1845, refined by 1850) measured how much work makes a given amount of heat: the mechanical equivalent of heat.", "portrait": "joule"},
      {"name": "Rudolf Clausius", "life": "1822 – 1888", "year": "1850 · 1865", "what": "The second law and entropy", "text": "In 1850 he stated the second law: heat does not flow by itself from cold to hot. In 1865 he named entropy and wrote that the entropy of the universe tends to a maximum.", "portrait": "clausius"},
      {"name": "Ludwig Boltzmann", "life": "1844 – 1906", "year": "1877", "what": "Entropy counts arrangements", "text": "In 1877 he tied entropy to the number of microscopic arrangements a system can have. Max Planck later wrote it as S = k ln W (1900–01), the formula carved on Boltzmann’s grave in Vienna.", "portrait": "boltzmann"},
    ],
    moment: 'Thermal vision',
    text: [
      'Heat is the jiggling of molecules; temperature measures how hard they jiggle. Energy is never created or lost, only moved around as heat and work.',
      'Left alone, things drift towards disorder. Entropy counts the ways the molecules could be arranged, and it almost never goes down, which is why time seems to run one way.',
    ],
    len: 6,
    heroT: 0.45,
    replay: [0.17, 0.46],  // the signature moment, for the ↻ replay button
    palette: { bg: '#1A1210', ink: '#F7E6D6', muted: '#C79A80', accent: '#E8692A', accent2: '#A8201A', glow: '#FF8A3D' },
    groups: [
      {
        at: 0.3, span: 0.3,
        formulas: [
          {
            name: 'First law',
            tex: '\\Delta \\sym{U}{U} = \\sym{Q}{Q} - \\sym{W}{W}',
            symbols: { U: 'Internal energy of the system', Q: 'Heat added to the system', W: 'Work done by the system' },
          },
          {
            name: 'Ideal gas law',
            tex: '\\sym{P}{P}\\sym{V}{V} = \\sym{n}{n}\\sym{R}{R}\\sym{T}{T}',
            symbols: { P: 'Pressure', V: 'Volume', n: 'Amount of gas in moles', R: 'Gas constant, 8.314 J/(mol·K)', T: 'Absolute temperature, in kelvin' },
          },
        ],
      },
      {
        at: 0.62, span: 0.34,
        formulas: [
          {
            name: 'Boltzmann entropy',
            tex: '\\sym{S}{S} = \\sym{kB}{k_B}\\ln \\sym{W}{W}',
            symbols: { S: 'Entropy', kB: 'Boltzmann constant, 1.381 × 10⁻²³ J/K', W: 'Number of microscopic arrangements (microstates)' },
          },
          {
            name: 'Carnot efficiency',
            tex: '\\sym{eta}{\\eta} = 1 - \\frac{\\sym{Tc}{T_c}}{\\sym{Th}{T_h}}',
            symbols: { eta: 'Best possible efficiency of a heat engine', Tc: 'Temperature of the cold reservoir (kelvin)', Th: 'Temperature of the hot reservoir (kelvin)' },
          },
        ],
      },
    ],
  },
  {
    id: 'em',
    num: 4,
    title: 'Electricity, Magnetism and Light',
    years: '1785 – 1887',
    timeline: '1831',
    people: ['Coulomb', 'Faraday', 'Maxwell', 'Hertz', 'Young'],
    discoveries: [
      {"name": "Charles-Augustin de Coulomb", "life": "1736 – 1806", "year": "1785", "what": "The inverse-square law for charge", "text": "With a torsion balance he measured the force between two charges and found that it falls off as 1/r², the same shape as gravity.", "portrait": "coulomb"},
      {"name": "Thomas Young", "life": "1773 – 1829", "year": "1801 – 1803", "what": "Light interferes", "text": "His papers of 1801–1803 showed that light makes interference fringes, as waves do. His 1807 lectures describe light passing through two slits.", "portrait": "young"},
      {"name": "Michael Faraday", "life": "1791 – 1867", "year": "1831", "what": "Induction", "text": "On 29 August 1831 he found that a changing magnetic field drives a current around a coil of wire: the principle of every generator and transformer.", "portrait": "faraday"},
      {"name": "James Clerk Maxwell", "life": "1831 – 1879", "year": "1865", "what": "Light is electromagnetic", "text": "His equations for electric and magnetic fields predicted waves that travel at the speed of light, and in 1865 he concluded that light is one of them.", "portrait": "maxwell"},
      {"name": "Heinrich Hertz", "life": "1857 – 1894", "year": "1887", "what": "Radio waves", "text": "Between 1886 and 1888 he made and detected electromagnetic waves in his laboratory, confirming Maxwell. They were radio waves.", "portrait": "hertz"},
    ],
    moment: 'Induction and the prism',
    text: [
      'A moving magnet makes a current in a coil of wire, and that current pushes back against the magnet. Maxwell tied electricity and magnetism into four equations.',
      'Those equations predict waves that travel at the speed of light. Light is an electromagnetic wave, and glass bends each colour by a slightly different amount.',
    ],
    len: 6,
    heroT: 0.36,
    replay: [0.13, 0.47],  // the signature moment, for the ↻ replay button
    palette: { bg: '#070B1E', ink: '#E8EEFF', muted: '#8E9BD0', accent: '#2D7BFF', accent2: '#7A3CFF', glow: '#6FA8FF' },
    groups: [
      {
        at: 0.22, span: 0.34,
        formulas: [
          {
            name: 'Coulomb’s law',
            tex: '\\sym{F}{F} = \\sym{k}{k}\\,\\frac{\\sym{q1}{q_1}\\sym{q2}{q_2}}{\\sym{r}{r}^{2}}',
            symbols: { F: 'Force between two charges', k: 'Coulomb constant, 1/(4πε₀) ≈ 8.99 × 10⁹ N·m²/C²', q1: 'First charge', q2: 'Second charge', r: 'Distance between the charges' },
          },
          {
            name: 'Faraday’s law',
            tex: '\\sym{emf}{\\mathcal{E}} = -\\frac{d\\sym{Phi}{\\Phi_B}}{d\\sym{t}{t}}',
            symbols: { emf: 'Induced voltage (EMF) around the coil', Phi: 'Magnetic flux through the coil', t: 'Time. The minus sign is Lenz’s law: the current opposes the change' },
          },
        ],
      },
      {
        at: 0.5, span: 0.26,
        formulas: [
          {
            name: 'Maxwell’s equations',
            tex: '\\begin{aligned}\\nabla\\cdot\\sym{E}{\\mathbf{E}} &= \\frac{\\sym{rho}{\\rho}}{\\sym{eps}{\\varepsilon_0}} \\\\ \\nabla\\cdot\\sym{B}{\\mathbf{B}} &= 0 \\\\ \\nabla\\times\\sym{E}{\\mathbf{E}} &= -\\frac{\\partial\\sym{B}{\\mathbf{B}}}{\\partial \\sym{t}{t}} \\\\ \\nabla\\times\\sym{B}{\\mathbf{B}} &= \\sym{mu}{\\mu_0}\\sym{J}{\\mathbf{J}} + \\sym{mu}{\\mu_0}\\sym{eps}{\\varepsilon_0}\\frac{\\partial\\sym{E}{\\mathbf{E}}}{\\partial \\sym{t}{t}}\\end{aligned}',
            symbols: { E: 'Electric field', B: 'Magnetic field', rho: 'Electric charge density', eps: 'Permittivity of free space', mu: 'Permeability of free space', J: 'Electric current density', t: 'Time' },
          },
        ],
      },
      {
        at: 0.74, span: 0.24,
        formulas: [
          {
            name: 'Speed of light',
            tex: '\\sym{c}{c} = \\frac{1}{\\sqrt{\\sym{mu}{\\mu_0}\\,\\sym{eps}{\\varepsilon_0}}}',
            symbols: { c: 'Speed of light, 299 792 458 m/s', mu: 'Permeability of free space', eps: 'Permittivity of free space' },
          },
          {
            name: 'Snell’s law',
            tex: '\\sym{n1}{n_1}\\sin\\sym{th1}{\\theta_1} = \\sym{n2}{n_2}\\sin\\sym{th2}{\\theta_2}',
            symbols: { n1: 'Refractive index of the first medium (air ≈ 1.00)', th1: 'Angle of incidence, from the normal', n2: 'Refractive index of the second medium (glass ≈ 1.5)', th2: 'Angle of refraction, from the normal' },
          },
        ],
      },
    ],
  },
  {
    id: 'xray',
    num: 5,
    title: 'X-rays and Diffraction',
    years: '1895 – 1953',
    timeline: '1895',
    people: ['Röntgen', 'von Laue', 'W. H. & W. L. Bragg', 'Compton', 'Rosalind Franklin'],
    discoveries: [
      {"name": "Wilhelm Röntgen", "life": "1845 – 1923", "year": "1895", "what": "X-rays", "text": "On 8 November 1895 he saw a screen glowing across the room from a covered discharge tube. He called the rays X-rays, and in 1901 he received the first Nobel Prize in Physics.", "portrait": "roentgen"},
      {"name": "Max von Laue", "life": "1879 – 1960", "year": "1912", "what": "Crystals diffract X-rays", "text": "His idea, tested by Walter Friedrich and Paul Knipping in 1912, showed that X-rays are waves and that a crystal is a regular lattice of atoms.", "portrait": "laue"},
      {"name": "William Henry & Lawrence Bragg", "life": "1862 – 1942 · 1890 – 1971", "year": "1913", "what": "Bragg’s law", "text": "Father and son worked out nλ = 2d sin θ in 1913, which turns a diffraction pattern into the spacing between atoms. They shared the 1915 Nobel Prize in Physics.", "portrait": ["bragg-wh", "bragg-wl"]},
      {"name": "Arthur Compton", "life": "1892 – 1962", "year": "1923", "what": "Light kicks electrons", "text": "In 1923 he found that X-rays scattered by electrons lose energy exactly as if particles had collided: light carries momentum in quanta.", "portrait": "compton"},
      {"name": "Rosalind Franklin", "life": "1920 – 1958", "year": "1952", "what": "Photo 51", "text": "Her X-ray diffraction images of DNA showed that it is a helix. Photo 51 was taken in May 1952 by her student Raymond Gosling, under her direction.", "portrait": "franklin"},
    ],
    moment: 'The apple gets X-rayed',
    text: [
      'Röntgen found rays that pass through flesh but not bone. Denser material absorbs more of them, so it shows up brighter on the film.',
      'X-rays are light with a wavelength about the size of an atom. Fired into a crystal, they reflect off layers of atoms and form spots that reveal the structure, which is how the shape of DNA was found.',
    ],
    len: 5.5,
    heroT: 0.5,
    replay: [0.12, 0.33],  // the signature moment, for the ↻ replay button
    palette: { bg: '#07111B', ink: '#DDF6FF', muted: '#7FA3B8', accent: '#9FE8FF', accent2: '#3C6E8F', glow: '#BDF2FF' },
    groups: [
      {
        at: 0.26, span: 0.36,
        formulas: [
          {
            name: 'Attenuation',
            tex: '\\sym{I}{I} = \\sym{I0}{I_0}\\,e^{-\\sym{mu}{\\mu}\\sym{x}{x}}',
            symbols: { I: 'Intensity that gets through', I0: 'Intensity going in', mu: 'Attenuation coefficient: higher for denser material', x: 'Thickness travelled through' },
          },
          {
            name: 'Photon energy',
            tex: '\\sym{E}{E} = \\frac{\\sym{h}{h}\\sym{c}{c}}{\\sym{lambda}{\\lambda}}',
            symbols: { E: 'Energy of one photon', h: 'Planck constant, 6.626 × 10⁻³⁴ J·s', c: 'Speed of light', lambda: 'Wavelength' },
          },
        ],
      },
      {
        at: 0.62, span: 0.34,
        formulas: [
          {
            name: 'Bragg’s law',
            tex: '\\sym{n}{n}\\sym{lambda}{\\lambda} = 2\\sym{d}{d}\\sin\\sym{theta}{\\theta}',
            symbols: { n: 'Order of the reflection (1, 2, 3…)', lambda: 'X-ray wavelength', d: 'Spacing between atomic planes', theta: 'Glancing angle between the beam and the planes' },
          },
          {
            name: 'Compton shift',
            tex: '\\sym{lp}{\\lambda\'} - \\sym{lambda}{\\lambda} = \\frac{\\sym{h}{h}}{\\sym{me}{m_e}\\sym{c}{c}}\\,(1 - \\cos\\sym{theta}{\\theta})',
            symbols: { lp: 'Wavelength after scattering', lambda: 'Wavelength before scattering', h: 'Planck constant', me: 'Electron mass (h/mₑc ≈ 2.43 pm)', c: 'Speed of light', theta: 'Scattering angle of the photon' },
          },
        ],
      },
    ],
  },
  {
    id: 'special',
    num: 6,
    title: 'Special Relativity',
    years: '1905',
    timeline: '1905',
    people: ['Einstein', 'Lorentz', 'Minkowski'],
    discoveries: [
      {"name": "Hendrik Lorentz", "life": "1853 – 1928", "year": "1904", "what": "The Lorentz transformations", "text": "In 1904 he gave the transformations between moving frames their full form, building on his work since 1892. Einstein showed what they mean.", "portrait": "lorentz"},
      {"name": "Albert Einstein", "life": "1879 – 1955", "year": "1905", "what": "Special relativity", "text": "June 1905: the speed of light is the same for every observer, so time and length depend on motion. September 1905: E = mc².", "portrait": "einstein"},
      {"name": "Hermann Minkowski", "life": "1864 – 1909", "year": "1908", "what": "Spacetime", "text": "In his 1908 lecture “Raum und Zeit” (Space and Time) he joined space and time into one four-dimensional spacetime.", "portrait": "minkowski"},
    ],
    moment: 'The twin apples',
    text: [
      'The speed of light is the same for everyone, so space and time have to give way instead. A fast-moving clock ticks slowly and a fast-moving object is shorter along its motion.',
      'Mass is a form of energy. Near light speed these effects are huge: a twin who travels ages less than the one who stays at home.',
    ],
    len: 6,
    heroT: 0.62,
    replay: [0.18, 0.84],  // the signature moment, for the ↻ replay button
    palette: { bg: '#080A26', ink: '#EEF0FF', muted: '#8C8FB8', accent: '#3BA0FF', accent2: '#F2B33D', glow: '#8B3DFF' },
    groups: [
      {
        at: 0.2, span: 0.34,
        formulas: [
          {
            name: 'Mass–energy',
            tex: '\\sym{E}{E} = \\sym{m}{m}\\sym{c}{c}^{2}',
            symbols: { E: 'Rest energy', m: 'Rest mass', c: 'Speed of light' },
          },
          {
            name: 'Lorentz factor',
            tex: '\\sym{gamma}{\\gamma} = \\frac{1}{\\sqrt{1 - \\sym{v}{v}^{2}/\\sym{c}{c}^{2}}}',
            symbols: { gamma: 'Lorentz factor: 7.09 at v = 0.99c', v: 'Relative speed', c: 'Speed of light' },
          },
        ],
      },
      {
        at: 0.52, span: 0.44,
        formulas: [
          {
            name: 'Time dilation',
            tex: '\\Delta \\sym{t}{t} = \\sym{gamma}{\\gamma}\\,\\Delta \\sym{t0}{t_0}',
            symbols: { t: 'Time measured by the stay-at-home observer', gamma: 'Lorentz factor', t0: 'Proper time on the moving clock' },
          },
          {
            name: 'Length contraction',
            tex: '\\sym{L}{L} = \\sym{L0}{L_0}/\\sym{gamma}{\\gamma}',
            symbols: { L: 'Length measured while it moves past', L0: 'Length at rest (proper length)', gamma: 'Lorentz factor' },
          },
          {
            name: 'Relativistic Doppler',
            tex: '\\frac{\\sym{fo}{f_{\\text{obs}}}}{\\sym{fs}{f_{\\text{src}}}} = \\sqrt{\\frac{1+\\sym{beta}{\\beta}}{1-\\sym{beta}{\\beta}}}',
            symbols: { fo: 'Observed frequency', fs: 'Frequency emitted by the source', beta: 'β = v/c, positive when the source approaches (blue shift)' },
          },
        ],
      },
    ],
  },
  {
    id: 'quantum',
    num: 7,
    title: 'Quantum Mechanics',
    years: '1900 – 1927',
    timeline: '1913',
    people: ['Planck', 'Bohr', 'de Broglie', 'Heisenberg', 'Schrödinger', 'Dirac'],
    discoveries: [
      {"name": "Max Planck", "life": "1858 – 1947", "year": "1900", "what": "Energy comes in quanta", "text": "In December 1900, to explain the light that hot bodies give off, he assumed that energy is emitted in lumps, E = hf.", "portrait": "planck"},
      {"name": "Niels Bohr", "life": "1885 – 1962", "year": "1913", "what": "The quantum atom", "text": "His 1913 model let electrons sit only on certain orbits and jump between them, which explained the lines in hydrogen’s spectrum.", "portrait": "bohr"},
      {"name": "Louis de Broglie", "life": "1892 – 1987", "year": "1924", "what": "Matter waves", "text": "In his 1924 thesis he proposed that electrons, like light, are also waves, with wavelength λ = h/p.", "portrait": "debroglie"},
      {"name": "Erwin Schrödinger", "life": "1887 – 1961", "year": "1926", "what": "The wave equation", "text": "His 1926 equation tells how the wave function of a quantum system changes in time.", "portrait": "schrodinger"},
      {"name": "Werner Heisenberg", "life": "1901 – 1976", "year": "1927", "what": "Uncertainty", "text": "After founding matrix mechanics in 1925, he showed in 1927 that position and momentum cannot both be known exactly: Δx Δp ≥ ħ/2.", "portrait": "heisenberg"},
      {"name": "Paul Dirac", "life": "1902 – 1984", "year": "1928", "what": "The relativistic electron", "text": "His 1928 equation joined quantum mechanics and special relativity for the electron. From it he predicted antimatter in 1931, and the positron was found in 1932.", "portrait": "dirac"},
    ],
    moment: 'The quantum apple',
    text: [
      'At the smallest scales, energy comes in lumps and every particle is also a wave. Until it is measured, a particle is a spread of possibilities that can go through two slits at once.',
      'You cannot pin down position and momentum together. A particle can even tunnel through a wall it does not have the energy to climb.',
    ],
    len: 6.5,
    heroT: 0.4,
    replay: [0.15, 0.44],  // the signature moment, for the ↻ replay button
    palette: { bg: '#040406', ink: '#E9FDFF', muted: '#8AA9B3', accent: '#18F0FF', accent2: '#FF2BD6', glow: '#18F0FF' },
    groups: [
      {
        at: 0.2, span: 0.3,
        formulas: [
          {
            name: 'Planck relation',
            tex: '\\sym{E}{E} = \\sym{h}{h}\\sym{nu}{\\nu}',
            symbols: { E: 'Energy of one quantum', h: 'Planck constant', nu: 'Frequency' },
          },
          {
            name: 'de Broglie wavelength',
            tex: '\\sym{lambda}{\\lambda} = \\frac{\\sym{h}{h}}{\\sym{p}{p}}',
            symbols: { lambda: 'Wavelength of the matter wave', h: 'Planck constant', p: 'Momentum' },
          },
          {
            name: 'Uncertainty principle',
            tex: '\\Delta \\sym{x}{x}\\,\\Delta \\sym{p}{p} \\ge \\frac{\\sym{hbar}{\\hbar}}{2}',
            symbols: { x: 'Position', p: 'Momentum', hbar: 'Reduced Planck constant, h/2π' },
          },
        ],
      },
      {
        at: 0.52, span: 0.24,
        formulas: [
          {
            name: 'Schrödinger equation',
            tex: 'i\\sym{hbar}{\\hbar}\\frac{\\partial \\sym{psi}{\\psi}}{\\partial \\sym{t}{t}} = \\sym{H}{\\hat{H}}\\sym{psi}{\\psi}',
            symbols: { hbar: 'Reduced Planck constant', psi: 'Wavefunction: |ψ|² is the probability density', t: 'Time', H: 'Hamiltonian: the total-energy operator' },
          },
          {
            name: 'Hydrogen energy levels',
            tex: '\\sym{En}{E_n} = -\\frac{13.6\\,\\text{eV}}{\\sym{n}{n}^{2}}',
            symbols: { En: 'Energy of level n in a hydrogen atom', n: 'Principal quantum number (1, 2, 3…)' },
          },
        ],
      },
      {
        at: 0.78, span: 0.2,
        formulas: [
          {
            name: 'Tunnelling (thick barrier)',
            tex: '\\sym{T}{T} \\approx e^{-2\\sym{kappa}{\\kappa}\\sym{L}{L}}',
            symbols: { T: 'Probability of getting through', kappa: 'Decay rate inside the barrier, √(2m(V−E))/ħ', L: 'Barrier thickness' },
          },
        ],
      },
    ],
  },
  {
    id: 'general',
    num: 8,
    title: 'General Relativity and Gravity',
    years: '1915 – 2015',
    timeline: '1919',
    people: ['Einstein', 'Eddington', 'LIGO'],
    discoveries: [
      {"name": "Albert Einstein", "life": "1879 – 1955", "year": "1915", "what": "General relativity", "text": "In November 1915 he completed the field equations: gravity is the curvature of spacetime by mass and energy.", "portrait": "einstein"},
      {"name": "Arthur Eddington", "life": "1882 – 1944", "year": "1919", "what": "Starlight bends", "text": "With Frank Dyson he organised the 1919 eclipse expeditions to Príncipe and Sobral, which measured starlight bending by the amount general relativity predicts.", "portrait": "eddington"},
      {"name": "LIGO", "life": "Rainer Weiss 1932 – 2025 · Kip Thorne b. 1940 · Barry Barish b. 1936", "year": "2015", "what": "Gravitational waves", "text": "On 14 September 2015 the two LIGO detectors caught ripples in spacetime from two black holes merging about 1.3 billion light-years away. It was announced in February 2016, and Weiss, Thorne and Barish shared the 2017 Nobel Prize in Physics.", "portrait": null},
    ],
    moment: 'The black hole',
    text: [
      'Gravity is not a pull but a bend. Mass curves spacetime, and things follow the straightest path they can through the curve, light included.',
      'Pack enough mass into a small enough space and not even light escapes. When two black holes merge, ripples in spacetime itself spread across the universe.',
    ],
    len: 6.5,
    heroT: 0.4,
    replay: [0.46, 0.86],  // the signature moment, for the ↻ replay button
    palette: { bg: '#0C0A26', ink: '#F4F3FF', muted: '#9C98CF', accent: '#FFC861', accent2: '#7E78FF', glow: '#FFD98A' },
    groups: [
      {
        at: 0.2, span: 0.4,
        formulas: [
          {
            name: 'Einstein field equations',
            tex: '\\sym{G}{G_{\\mu\\nu}} + \\sym{Lambda}{\\Lambda}\\,\\sym{g}{g_{\\mu\\nu}} = \\frac{8\\pi \\sym{GN}{G}}{\\sym{c}{c}^{4}}\\,\\sym{T}{T_{\\mu\\nu}}',
            symbols: { G: 'Einstein tensor: how spacetime curves', Lambda: 'Cosmological constant', g: 'Metric: distances and times in spacetime', GN: 'Newton’s gravitational constant', c: 'Speed of light', T: 'Stress–energy tensor: the matter and energy present' },
          },
          {
            name: 'Einstein radius',
            tex: '\\sym{thE}{\\theta_E} = \\sqrt{\\frac{4\\sym{GN}{G}\\sym{M}{M}}{\\sym{c}{c}^{2}}\\,\\frac{\\sym{Dls}{D_{LS}}}{\\sym{Dl}{D_L}\\,\\sym{Ds}{D_S}}}',
            symbols: { thE: 'Angular radius of the Einstein ring', GN: 'Gravitational constant', M: 'Mass of the lens', c: 'Speed of light', Dls: 'Distance from lens to source', Dl: 'Distance to the lens', Ds: 'Distance to the source' },
          },
        ],
      },
      {
        at: 0.62, span: 0.34,
        formulas: [
          {
            name: 'Schwarzschild radius',
            tex: '\\sym{rs}{r_s} = \\frac{2\\sym{GN}{G}\\sym{M}{M}}{\\sym{c}{c}^{2}}',
            symbols: { rs: 'Radius of the event horizon', GN: 'Gravitational constant', M: 'Mass of the black hole', c: 'Speed of light' },
          },
        ],
      },
    ],
  },
  {
    id: 'nuclear',
    num: 9,
    title: 'Nuclear and Particle Physics',
    years: '1911 – 2012',
    timeline: '1938',
    people: ['Rutherford', 'Curie', 'Fermi', 'Meitner', 'Feynman', 'Higgs'],
    discoveries: [
      {"name": "Marie Curie", "life": "1867 – 1934", "year": "1898", "what": "Polonium and radium", "text": "Following Henri Becquerel’s discovery of radioactivity in 1896, she and Pierre Curie found two new elements in 1898, and she coined the word “radioactivity”. She won Nobel Prizes in both physics and chemistry.", "portrait": "curie"},
      {"name": "Ernest Rutherford", "life": "1871 – 1937", "year": "1911", "what": "The nucleus", "text": "In Geiger and Marsden’s experiment some alpha particles bounced straight back off gold foil. In 1911 he explained why: nearly all of an atom’s mass sits in a tiny nucleus.", "portrait": "rutherford"},
      {"name": "Lise Meitner, with Otto Frisch", "life": "1878 – 1968 · Frisch 1904 – 1979", "year": "1939", "what": "Fission explained", "text": "Otto Hahn and Fritz Strassmann split uranium in December 1938. Meitner and her nephew Otto Frisch explained it as fission and published in February 1939. Hahn alone received the 1944 Nobel Prize in Chemistry.", "portrait": "meitner"},
      {"name": "Enrico Fermi", "life": "1901 – 1954", "year": "1942", "what": "The first reactor", "text": "On 2 December 1942 his Chicago Pile-1 ran the first self-sustaining nuclear chain reaction.", "portrait": "fermi"},
      {"name": "Richard Feynman", "life": "1918 – 1988", "year": "1948", "what": "QED and Feynman diagrams", "text": "His diagrams (1948, published 1949) turned the calculations of quantum electrodynamics into pictures of particles exchanging photons.", "portrait": "feynman"},
      {"name": "Peter Higgs", "life": "1929 – 2024", "year": "1964 · 2012", "what": "The Higgs mechanism", "text": "In 1964 he, and independently François Englert and Robert Brout, and Gerald Guralnik, Carl Hagen and Tom Kibble, showed how particles can gain mass. The boson it predicts was announced at CERN on 4 July 2012.", "portrait": "higgs"},
    ],
    moment: 'Fission and the Higgs',
    text: [
      'Almost all of an atom’s mass sits in a tiny nucleus. Split a heavy nucleus and the pieces weigh a little less than the whole; the missing mass comes out as energy.',
      'Particles get their mass from the Higgs field, which fills all of space. Some particles feel it strongly and slow down, as if they were wading through honey.',
    ],
    len: 7,
    heroT: 0.42,
    replay: [0.3, 0.42],  // the signature moment, for the ↻ replay button
    palette: { bg: '#04100A', ink: '#F2FFF0', muted: '#9DB39A', accent: '#7CFF4F', accent2: '#FFB020', glow: '#9CFF6F' },
    groups: [
      {
        at: 0.22, span: 0.34,
        formulas: [
          {
            name: 'Mass defect',
            tex: '\\sym{E}{E} = \\Delta \\sym{m}{m}\\,\\sym{c}{c}^{2}',
            symbols: { E: 'Energy released', m: 'Mass lost: the whole minus the sum of its pieces', c: 'Speed of light' },
          },
          {
            name: 'Radioactive decay',
            tex: '\\sym{N}{N}(\\sym{t}{t}) = \\sym{N0}{N_0}\\,e^{-\\sym{lambda}{\\lambda} \\sym{t}{t}}',
            symbols: { N: 'Nuclei not yet decayed', t: 'Time', N0: 'Nuclei at the start', lambda: 'Decay constant (half-life = ln 2 / λ)' },
          },
        ],
      },
      {
        at: 0.58, span: 0.38,
        feynman: true,
        formulas: [
          {
            name: 'Electron–positron annihilation',
            tex: '\\sym{em}{e^-} + \\sym{ep}{e^+} \\to \\sym{g}{\\gamma} + \\sym{g}{\\gamma}',
            symbols: { em: 'Electron', ep: 'Positron: the electron’s antiparticle', g: 'Photon. Two are needed to conserve momentum' },
          },
          {
            name: 'The Higgs boson',
            tex: '\\sym{mH}{m_H} \\approx 125\\ \\text{GeV}/\\sym{c}{c}^{2}',
            symbols: { mH: 'Higgs boson mass, found at CERN in 2012', c: 'Speed of light' },
          },
        ],
      },
    ],
  },
  {
    id: 'cosmology',
    num: 10,
    title: 'Cosmology',
    years: '1929 – today',
    timeline: '1965',
    people: ['Hubble', 'Lemaître', 'Penzias & Wilson'],
    discoveries: [
      {"name": "Georges Lemaître", "life": "1894 – 1966", "year": "1927 · 1931", "what": "The expanding universe", "text": "In 1927 he derived an expanding universe from general relativity, with the speed–distance relation now called the Hubble–Lemaître law (so named by the IAU in 2018). In 1931 he proposed the “primeval atom”.", "portrait": "lemaitre"},
      {"name": "Edwin Hubble", "life": "1889 – 1953", "year": "1929", "what": "Galaxies recede", "text": "His 1929 measurements showed that more distant galaxies move away faster, v = H₀d.", "portrait": "hubble"},
      {"name": "Arno Penzias & Robert Wilson", "life": "1933 – 2024 · b. 1936", "year": "1964 – 65", "what": "The cosmic microwave background", "text": "A faint hiss in their horn antenna, found in 1964 and published in 1965, turned out to be the afterglow of the Big Bang, measured today at 2.725 K.", "portrait": ["penzias", "wilson"]},
    ],
    moment: 'The apple universe',
    text: [
      'Every distant galaxy is moving away from us, and the farther away it is, the faster it goes. Space itself is stretching, like the skin of an inflating balloon.',
      'Run the film backwards and everything meets at one hot, dense point. The afterglow of that beginning still fills the sky at 2.7 degrees above absolute zero.',
    ],
    len: 6,
    heroT: 0.45,
    replay: [0.28, 0.86],  // the signature moment, for the ↻ replay button
    palette: { bg: '#0B0716', ink: '#F5EEFF', muted: '#A99BC4', accent: '#1FB5A8', accent2: '#F08A3C', glow: '#B27BFF' },
    groups: [
      {
        at: 0.22, span: 0.36,
        formulas: [
          {
            name: 'Hubble’s law',
            tex: '\\sym{v}{v} = \\sym{H0}{H_0}\\,\\sym{d}{d}',
            symbols: { v: 'Speed at which a galaxy recedes', H0: 'Hubble constant, about 70 km/s per megaparsec', d: 'Distance to the galaxy' },
          },
          {
            name: 'Friedmann equation',
            tex: '\\left(\\frac{\\sym{adot}{\\dot a}}{\\sym{a}{a}}\\right)^{2} = \\frac{8\\pi \\sym{G}{G}}{3}\\,\\sym{rho}{\\rho} - \\frac{\\sym{k}{k}\\sym{c}{c}^{2}}{\\sym{a}{a}^{2}}',
            symbols: { adot: 'Rate of change of the scale factor', a: 'Scale factor: the size of the universe relative to today', G: 'Gravitational constant', rho: 'Density of matter and energy', k: 'Curvature of space (−1, 0 or +1)', c: 'Speed of light' },
          },
        ],
      },
      {
        at: 0.6, span: 0.36,
        formulas: [
          {
            name: 'Cosmic microwave background',
            tex: '\\sym{T}{T_{\\text{CMB}}} = 2.725\\ \\text{K}',
            symbols: { T: 'Temperature of the afterglow of the Big Bang, measured today' },
          },
        ],
      },
    ],
  },
  {
    id: 'finale',
    kind: 'finale',
    num: 11,
    title: '1666, Woolsthorpe Manor',
    years: '1666',
    timeline: '1666',
    people: ['Isaac Newton'],
    moment: 'The fall',
    text: [
      'A summer evening in Lincolnshire. A young man home from Cambridge, sheltering from the plague, sits under an apple tree. As the story goes, an apple falls.',
    ],
    len: 7,
    // the last section scrolls (len - 1) screens, so the finale's beats sit at u = 1.5·t: the tap is u 0.53
    heroT: 0.353,
    // reduced motion: once the reader is near the closing text, the static render switches to the settled orbit
    heroSteps: [[0, 0.353], [0.72, 0.92]],
    palette: { bg: '#2A1A14', ink: '#FFF1DE', muted: '#D9B48C', accent: '#F4D27A', accent2: '#4E7A3A', glow: '#F29A4A' },
    groups: [],
    closing: {
      formulas: [
        {
          name: 'Universal gravitation',
          tex: '\\sym{F}{F} = \\sym{G}{G}\\,\\frac{\\sym{m1}{m_1}\\sym{m2}{m_2}}{\\sym{r}{r}^{2}}',
          symbols: { F: 'Gravitational force between two masses', G: 'Gravitational constant, 6.674 × 10⁻¹¹ N·m²/kg²', m1: 'First mass (the apple)', m2: 'Second mass (the Earth)', r: 'Distance between their centres' },
        },
        {
          name: 'Second law',
          tex: '\\sym{F}{\\mathbf{F}} = \\sym{m}{m}\\,\\sym{a}{\\mathbf{a}}',
          symbols: { F: 'Net force', m: 'Mass', a: 'Acceleration' },
        },
      ],
      laws: [
        'First law: a body keeps still, or keeps moving in a straight line, until a net force acts on it.',
        'Second law: the net force equals mass times acceleration, F = ma.',
        'Third law: every force has an equal and opposite partner force.',
      ],
      line: 'Every theory since has been an attempt to understand why it fell.',
    },
  },
];

/** KaTeX macro that tags a symbol for hover captions. */
export const KATEX_MACROS = { '\\sym': '\\htmlData{s=#1}{#2}' };
