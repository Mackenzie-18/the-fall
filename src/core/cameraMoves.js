// Entry camera moves, one per transition, keyed from the chapter registry.
// Each takes the camera state already aimed by the chapter and offsets it; identity at p = 0 and 1.
import * as THREE from 'three';
import { ease, TAU } from './util.js';

const _off = new THREE.Vector3();
const _ax = new THREE.Vector3(0, 1, 0);

function scaleDist(cam, k) {
  _off.subVectors(cam.pos, cam.target).multiplyScalar(k);
  cam.pos.addVectors(cam.target, _off);
}

export const CAMERA_MOVES = {
  none: () => {},
  // camera rises over the apple and comes back down behind it
  crane: (cam, p) => { const b = Math.sin(Math.PI * p); cam.pos.y += 3.2 * b; cam.pos.z += 1.2 * b; },
  // start low looking up the tower, rise with it
  craneUp: (cam, p) => { const b = Math.sin(Math.PI * p); cam.pos.y -= 2.6 * b; scaleDist(cam, 1 + 0.6 * b); },
  // full orbit around the apple
  orbit: (cam, p) => { _off.subVectors(cam.pos, cam.target).applyAxisAngle(_ax, TAU * ease.inOut(p)); cam.pos.addVectors(cam.target, _off); },
  // push in, through a field line
  pushIn: (cam, p) => { scaleDist(cam, 1 - 0.72 * Math.sin(Math.PI * p)); cam.roll += 0.15 * Math.sin(TAU * p); },
  // whip-pan: a fast yaw away and back
  whip: (cam, p) => { const w = Math.sin(Math.PI * ease.inOut(p)); cam.target.x += 9 * w; cam.target.y -= 1.5 * w; },
  // dolly-zoom (vertigo): fov opens while the camera pushes in, keeping the apple the same size
  dollyZoom: (cam, p) => {
    const b = Math.sin(Math.PI * p), f0 = cam.fov, f1 = f0 + 48 * b;
    scaleDist(cam, Math.tan((f0 * Math.PI) / 360) / Math.tan((f1 * Math.PI) / 360));
    cam.fov = f1;
  },
  // plunge into the skin
  plunge: (cam, p) => { scaleDist(cam, 1 - 0.78 * Math.sin(Math.PI * p)); },
  // zoom out through an atom
  zoomOut: (cam, p) => { scaleDist(cam, 1 + 4.5 * Math.sin(Math.PI * p)); },
  // crash zoom with a Dutch tilt
  crash: (cam, p) => { const b = Math.sin(Math.PI * p); scaleDist(cam, 1 - 0.55 * b); cam.roll += 0.42 * b; },
  // pull far out
  pullOut: (cam, p) => { scaleDist(cam, 1 + 7 * Math.sin(Math.PI * p)); },
};
