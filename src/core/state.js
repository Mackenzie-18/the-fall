// The per-frame state object. Allocated once; reset() restores defaults every frame so
// chapter overrides never leak (ripeness is handed back automatically).
import * as THREE from 'three';

export function createState() {
  const s = {
    time: 0, dt: 0, vel: 0, k: 0, t: 0, mobile: false, reduced: false, aspect: 1,
    noWhirl: false, // a chapter that owns the pointer this frame (Quantum's observer, drags) sets this
    pointer: { x: 0, y: 0, nx: 0, ny: 0, active: false, down: false, tap: 0 },
    apple: {
      pos: new THREE.Vector3(), quat: new THREE.Quaternion(), tumble: new THREE.Quaternion(),
      tumbleAmt: 1, scale: 1, stretchAxis: new THREE.Vector3(0, 1, 0), stretch: 1, squash: 1, across: 1,
      visible: true, xray: 0, interior: false, stem: true, leafFlutter: 0,
      u: {
        uRipeness: 0, uSpeckle: 1, uDissolve: 0, uScanY: 1e5, uGlow: 0, uGlowColor: new THREE.Color(1, 1, 1),
        uDoppler: 0, uOpacity: 1, uGalaxy: 0, uCMB: 0, uFlat: 0, uFlatColor: new THREE.Color(1, 1, 1), uCrack: 0,
      },
    },
    cam: {
      pos: new THREE.Vector3(), target: new THREE.Vector3(), fov: 36, roll: 0, shiftX: 0, shiftY: 0,
    },
    fx: {
      thermal: 0, flash: 0, flashColor: new THREE.Color(1, 1, 1), grain: 0.018, vignette: 0.3,
      tintAmt: 0, tint: new THREE.Color(1, 1, 1), neg: 0, ca: 0.05, blur: new THREE.Vector2(),
      lens: new THREE.Vector2(0.5, 0.5), thetaE: 0, keep: 0, shadow: 0, shimmer: 0, wave: 0, wavePhase: 0, bloom: 0.7,
      lensWorld: null, fog: 1,
    },
  };
  return s;
}

export function resetState(s) {
  s.noWhirl = false;
  const a = s.apple;
  a.quat.identity(); a.tumbleAmt = 1; a.scale = 1; a.stretchAxis.set(0, 1, 0); a.stretch = 1; a.squash = 1; a.across = 1;
  a.visible = true; a.xray = 0; a.interior = false; a.stem = true; a.leafFlutter = 0;
  const u = a.u;
  u.uSpeckle = 1; u.uDissolve = 0; u.uScanY = 1e5; u.uGlow = 0; u.uGlowColor.setRGB(1, 1, 1);
  u.uDoppler = 0; u.uOpacity = 1; u.uGalaxy = 0; u.uCMB = 0; u.uFlat = 0; u.uCrack = 0;
  const c = s.cam;
  c.fov = 36; c.roll = 0; c.shiftX = s.mobile ? 0 : 0.15; c.shiftY = s.mobile ? 0.17 : 0;
  const f = s.fx;
  f.thermal = 0; f.flash = 0; f.flashColor.setRGB(1, 1, 1); f.grain = 0.018; f.vignette = 0.3; f.tintAmt = 0; f.tint.setRGB(1, 1, 1);
  f.neg = 0; f.ca = 0.05; f.blur.set(0, 0); f.thetaE = 0; f.keep = 0; f.shadow = 0; f.shimmer = 0; f.wave = 0; f.bloom = 0.7; f.lensWorld = null; f.fog = 1;
}
