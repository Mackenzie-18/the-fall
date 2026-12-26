// Chapter registry: module loader + the transition (apple rotation and camera move) played
// on entering each chapter. Modules load lazily, just before they are needed.
export const REGISTRY = [
  { id: 'intro', load: () => import('./00-intro/index.js'), rot: 'none', cam: 'none' },
  { id: 'ancient', load: () => import('./01-ancient/index.js'), rot: 'barrel', cam: 'crane' },
  { id: 'revolution', load: () => import('./02-revolution/index.js'), rot: 'precession', cam: 'craneUp' },
  { id: 'thermo', load: () => import('./03-thermo/index.js'), rot: 'spiral', cam: 'orbit' },
  { id: 'em', load: () => import('./04-em/index.js'), rot: 'somersault', cam: 'pushIn' },
  { id: 'xray', load: () => import('./05-xray/index.js'), rot: 'corkscrew', cam: 'whip' },
  { id: 'special', load: () => import('./06-special/index.js'), rot: 'flatspin', cam: 'dollyZoom' },
  { id: 'quantum', load: () => import('./07-quantum/index.js'), rot: 'slingshot', cam: 'plunge' },
  { id: 'general', load: () => import('./08-general/index.js'), rot: 'flutter', cam: 'zoomOut' },
  { id: 'nuclear', load: () => import('./09-nuclear/index.js'), rot: 'outward', cam: 'crash' },
  { id: 'cosmology', load: () => import('./10-cosmology/index.js'), rot: 'diagonal', cam: 'pullOut' },
  { id: 'finale', load: () => import('./11-finale/index.js'), rot: 'settle', cam: 'none' },
];

/** Vertical distance between chapter origins in world units. */
export const H = 40;
/** Fraction of a chapter used by its entry transition. */
export const ENTRY = 0.1;
