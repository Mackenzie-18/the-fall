// Geometry for the finale's shards: a slice of the apple's plain lathe between two angles, hollowed out.
// Group 0 is the outer skin (drawn with the real skin shader, which warps it into the apple's shape on the
// GPU, see WEDGE_GLSL in apple.js). Group 1 is everything broken: the hollow inside and the two cut faces.
// Angles follow atan2(z, x). The surfaces share no vertices, so each keeps its own smooth normals.
import * as THREE from 'three';
import { appleProfile } from '../../apple/apple.js';

const CY = -0.06;                 // centre of the hollow
const HOLLOW_R = 0.48, HOLLOW_Y = 0.6;

/**
 * @param {number} a0 start angle, @param {number} a1 end angle (radians)
 * @param {number} steps angular steps across the skin
 * @param {object} perVertex optional { aAng, aAccent: Color, aGlow } baked as plain attributes (for one-off meshes);
 *   omit for an InstancedMesh, which gets them as instanced attributes instead.
 */
export function wedgeGeometry(a0, a1, steps = 8, perVertex = null) {
  const prof = appleProfile(48);
  const inner = prof.map((p) => new THREE.Vector2(p.x * HOLLOW_R, CY + (p.y - CY) * HOLLOW_Y));
  const pos = [], idxSkin = [], idxBroken = [];
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _w = new THREE.Vector3();
  const vtx = (x, y, z) => { pos.push(x, y, z); return pos.length / 3 - 1; };
  const at = (i, o) => o.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  // push a triangle wound so its face normal agrees with `want` (computed from the centroid)
  function tri(list, i, j, k, wantFn) {
    at(i, _a); at(j, _b); at(k, _c);
    _n.subVectors(_b, _a).cross(_w.subVectors(_c, _a));
    const cx = (_a.x + _b.x + _c.x) / 3, cy = (_a.y + _b.y + _c.y) / 3, cz = (_a.z + _b.z + _c.z) / 3;
    wantFn(cx, cy, cz, _w);
    if (_n.dot(_w) >= 0) list.push(i, j, k); else list.push(i, k, j);
  }
  const outward = (x, y, z, o) => o.set(x, y - CY, z);
  const inward = (x, y, z, o) => o.set(-x, -(y - CY), -z);

  // a surface of revolution between a0 and a1 for a profile
  function sheet(pr, list, want) {
    const base = pos.length / 3, cols = steps + 1;
    for (let j = 0; j < pr.length; j++) {
      for (let m = 0; m <= steps; m++) {
        const a = a0 + ((a1 - a0) * m) / steps;
        vtx(pr[j].x * Math.cos(a), pr[j].y, pr[j].x * Math.sin(a));
      }
    }
    for (let j = 0; j < pr.length - 1; j++) {
      for (let m = 0; m < steps; m++) {
        const p = base + j * cols + m, q = p + cols;
        tri(list, p, q, p + 1, want);
        tri(list, q, q + 1, p + 1, want);
      }
    }
  }
  sheet(prof, idxSkin, outward);
  sheet(inner, idxBroken, inward);

  // the two flat cut faces: the band between the outer and the hollow profile in each plane
  for (const [a, sgn] of [[a0, -1], [a1, 1]]) {
    const c = Math.cos(a), s = Math.sin(a);
    const nx = -s * sgn, nz = c * sgn;           // ± the angular direction
    const want = (x, y, z, o) => o.set(nx, 0, nz);
    const base = pos.length / 3;
    for (let j = 0; j < prof.length; j++) {
      vtx(prof[j].x * c, prof[j].y, prof[j].x * s);
      vtx(inner[j].x * c, inner[j].y, inner[j].x * s);
    }
    for (let j = 0; j < prof.length - 1; j++) {
      const o0 = base + j * 2, i0 = o0 + 1, o1 = o0 + 2, i1 = o0 + 3;
      tri(idxBroken, o0, o1, i0, want);
      tri(idxBroken, i0, o1, i1, want);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex([...idxSkin, ...idxBroken]);
  g.addGroup(0, idxSkin.length, 0);
  g.addGroup(idxSkin.length, idxBroken.length, 1);
  g.computeVertexNormals();
  if (perVertex) {
    const n = pos.length / 3;
    g.setAttribute('aAng', new THREE.Float32BufferAttribute(new Float32Array(n).fill(perVertex.aAng), 1));
    const acc = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) perVertex.aAccent.toArray(acc, i * 3);
    g.setAttribute('aAccent', new THREE.Float32BufferAttribute(acc, 3));
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Float32Array(n).fill(perVertex.aGlow ?? 0), 1));
  }
  g.computeBoundingSphere();
  return g;
}

/** The broken faces: pale flesh lit from inside in the era's accent (aAccent), brighter with aGlow. */
export function createFaceMaterial(WEDGE_GLSL, WEDGE_BEGIN) {
  const m = new THREE.MeshStandardMaterial({ color: '#F3E9BF', roughness: 0.62, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${WEDGE_GLSL}\nattribute vec3 aAccent; attribute float aGlow; varying vec3 vAcc; varying float vGl;`)
      .replace('#include <begin_vertex>', `${WEDGE_BEGIN}\nvAcc = aAccent; vGl = aGlow;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAcc; varying float vGl;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
diffuseColor.rgb = mix(diffuseColor.rgb, vAcc, 0.1 + 0.2 * vGl);
totalEmissiveRadiance += mix(vec3(0.95, 0.78, 0.45), vAcc, 0.35) * 0.12 + vAcc * 1.3 * vGl;`);
  };
  m.customProgramCacheKey = () => 'apple-wedge-face-v2';
  return m;
}
