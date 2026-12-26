// Apple orientation. A never-linear tumble (summed incommensurate sines + damped scroll kick)
// and one distinct physical rotation per chapter transition. Every transition curve is the
// identity at p = 0 and p = 1, so it can be multiplied in without a jump.
import * as THREE from 'three';
import { ease, TAU, smooth } from './util.js';

const _e = new THREE.Euler();
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _axis = new THREE.Vector3();

export class Tumble {
  constructor() { this.kick = new THREE.Vector3(); this.kv = new THREE.Vector3(); this.acc = new THREE.Vector3(); }
  /** vel: scroll velocity in px/frame; adds a damped wobble. */
  update(out, time, dt, vel) {
    const k = Math.max(-1, Math.min(1, vel * 0.02));
    // damped spring on the kick
    this.kv.x += (k * 0.6 - this.kick.x) * 6 * dt - this.kv.x * 3.2 * dt;
    this.kv.z += (-k * 0.35 - this.kick.z) * 6 * dt - this.kv.z * 3.2 * dt;
    this.kick.addScaledVector(this.kv, dt * 6);
    this.acc.y += dt * (0.05 + Math.abs(k) * 0.4); // slow drift around the stem, speeds a little with scroll
    const t = time;
    _e.set(
      0.22 * Math.sin(t * 0.31) + 0.11 * Math.sin(t * 0.173 + 1.3) + this.kick.x,
      this.acc.y + 0.45 * Math.sin(t * 0.121 + 0.4) + 0.2 * Math.sin(t * 0.0731),
      0.16 * Math.sin(t * 0.247 + 2.1) + 0.09 * Math.sin(t * 0.389) + this.kick.z,
      'YXZ',
    );
    return out.setFromEuler(_e);
  }
}

const aa = (q, axis, a) => q.setFromAxisAngle(axis, a);

/** Transition rotations, p in [0,1]. Each writes into out. */
export const TRANSITIONS = {
  none: (out) => out.identity(),
  // full roll about the fall direction
  barrel: (out, p) => aa(out, Y, TAU * ease.inOut(p)).premultiply(aa(_qa, Z, 0.4 * Math.sin(Math.PI * p))),
  // the stem axis tips over and precesses once round the vertical, with nutation, while spinning
  precession: (out, p) => {
    const e = ease.inOut(p);
    const theta = 0.55 * Math.sin(Math.PI * p) + 0.08 * Math.sin(p * TAU * 6) * Math.sin(Math.PI * p);
    const phi = TAU * e;
    aa(_qa, Y, phi); aa(_qb, X, theta); aa(_qc, Y, -phi);
    out.copy(_qa).multiply(_qb).multiply(_qc);
    return out.multiply(aa(_qa, Y, 2 * TAU * e));
  },
  spiral: (out, p) => { const e = ease.inOut(p); return aa(out, Y, 2 * TAU * e).multiply(aa(_qa, X, TAU * e)); },
  somersault: (out, p) => aa(out, X, TAU * ease.inOut(p)),
  corkscrew: (out, p) => {
    const e = ease.inOut(p);
    _axis.set(Math.sin(TAU * e) * 0.5, 1, Math.cos(TAU * e) * 0.5).normalize();
    return aa(out, _axis, 2 * TAU * e);
  },
  flatspin: (out, p) => {
    const e = ease.inOut(p), w = Math.sin(Math.PI * p);
    return aa(out, Z, Math.PI / 2 * smooth(Math.min(1, p * 4)) * (1 - smooth(Math.max(0, p * 4 - 3))))
      .multiply(aa(_qa, Y, 2 * TAU * e)).premultiply(aa(_qb, X, 0.25 * w * Math.sin(p * 30)));
  },
  // slingshot: wind back, then fling forward past and settle like a spring
  slingshot: (out, p) => {
    const a = p < 0.3 ? -0.9 * smooth(p / 0.3) : -0.9 + (TAU + 0.9) * ease.spring((p - 0.3) / 0.7, 9, 0.35);
    return aa(out, X, p >= 1 ? TAU : a);
  },
  // falling leaf: rocking pendulum on two axes, decaying
  flutter: (out, p) => {
    const env = Math.sin(Math.PI * p);
    _e.set(0.9 * env * Math.sin(p * TAU * 3), TAU * ease.inOut(p), 0.6 * env * Math.cos(p * TAU * 3), 'YXZ');
    return out.setFromEuler(_e);
  },
  // outward spiral: tilt grows and then unwinds
  outward: (out, p) => {
    const e = ease.inOut(p);
    aa(_qa, Y, 3 * TAU * e);
    aa(_qb, Z, 0.9 * Math.sin(Math.PI * p) * e);
    return out.copy(_qa).multiply(_qb);
  },
  // roll about a tilted diagonal axis, like a thrown ball
  diagonal: (out, p) => { _axis.set(1, 1, 0.4).normalize(); return aa(out, _axis, 2 * TAU * ease.inOut(p)); },
  // pendulum settle: swings stem-up and comes to rest, damped
  settle: (out, p) => aa(out, X, 1.1 * Math.sin(3 * Math.PI * p) * (1 - p) * (1 - p)).multiply(aa(_qa, Z, 0.5 * Math.sin(2 * Math.PI * p) * (1 - p))),
};
