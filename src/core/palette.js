// Palette cross-blending in OKLab, so mid-blends never go muddy. Writes CSS custom properties
// and keeps matching THREE.Colors (linear) for shader uniforms.
import * as THREE from 'three';

const KEYS = ['bg', 'ink', 'muted', 'accent', 'accent2', 'glow'];

function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function linToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function oklabToLin([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

export function preparePalettes(chapters) {
  for (const c of chapters) {
    c._lab = {};
    for (const k of KEYS) c._lab[k] = linToOklab(hexToRgb(c.palette[k]).map(toLin));
  }
}

export class PaletteMixer {
  constructor(root = document.documentElement) {
    this.root = root;
    this.lin = {}; // THREE.Color, linear, for shaders
    for (const k of KEYS) this.lin[k] = new THREE.Color();
    this._last = {};
    this._lab = [0, 0, 0];
  }
  /** Blend palette a → b by f and publish. */
  set(a, b, f) {
    for (const k of KEYS) {
      const A = a._lab[k], B = b._lab[k];
      for (let i = 0; i < 3; i++) this._lab[i] = A[i] + (B[i] - A[i]) * f;
      const lin = oklabToLin(this._lab).map((v) => Math.min(1, Math.max(0, v)));
      this.lin[k].setRGB(lin[0], lin[1], lin[2], THREE.LinearSRGBColorSpace);
      const css = '#' + lin.map((v) => Math.round(toSrgb(v) * 255).toString(16).padStart(2, '0')).join('');
      if (this._last[k] !== css) { this.root.style.setProperty('--' + k, css); this._last[k] = css; }
    }
  }
}
