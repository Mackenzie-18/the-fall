// Intro: the green apple hangs from a branch on pale paper, sways, snaps off and falls.
import { seg, ease, clamp, rng } from '../../core/util.js';

export default {
  create(ctx) {
    const { THREE, apple } = ctx;
    const group = new THREE.Group();
    const rand = rng(7);

    // Branch: a curved, tapering tube crossing above the apple, with a twig down to the stem.
    const bark = new THREE.MeshStandardMaterial({ color: '#4A3424', roughness: 0.92 });
    const main = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.6, 1.25, -0.4), new THREE.Vector3(-0.6, 0.86, -0.1), new THREE.Vector3(0.1, 0.8, 0),
      new THREE.Vector3(1.8, 1.05, 0.2), new THREE.Vector3(3.6, 1.7, 0.1), new THREE.Vector3(6, 2.6, -0.3),
    ]);
    const tube = new THREE.TubeGeometry(main, 120, 0.075, 10, false);
    // taper toward the right end
    const pos = tube.attributes.position, n = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ring = Math.floor(i / 11) / 120;
      main.getPointAt(Math.min(1, ring), p);
      n.fromBufferAttribute(pos, i).sub(p).multiplyScalar(0.45 + ring * 1.0);
      pos.setXYZ(i, p.x + n.x, p.y + n.y, p.z + n.z);
    }
    tube.computeVertexNormals();
    group.add(new THREE.Mesh(tube, bark));
    const twigCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.1, 0.8, 0), new THREE.Vector3(0.075, 0.63, 0.012), new THREE.Vector3(0.05, 0.46, 0.022)]);
    const twig = new THREE.Mesh(new THREE.TubeGeometry(twigCurve, 12, 0.018, 6, false), bark);
    group.add(twig);

    // Leaves along the branch, sharing the apple's leaf geometry.
    const leafMat = new THREE.MeshPhysicalMaterial({ color: '#557F2E', roughness: 0.6, sheen: 0.4, side: THREE.DoubleSide });
    const leaves = new THREE.InstancedMesh(apple.geo.leaf, leafMat, 14);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
    const leafBase = [];
    for (let i = 0; i < 14; i++) {
      const u = 0.18 + (i / 14) * 0.8;
      const at = main.getPointAt(u);
      e.set(rand() * 2 - 1, rand() * 6.28, (rand() > 0.5 ? 1 : -1) * (0.8 + rand() * 0.9));
      const s = 1.6 + rand() * 1.4;
      leafBase.push({ at, e: e.clone(), s, ph: rand() * 6.28 });
    }
    group.add(leaves);

    // Drifting pollen motes for depth.
    const N = ctx.mobile ? 60 : 140;
    const mg = new THREE.BufferGeometry();
    const mp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { mp[i * 3] = (rand() - 0.5) * 14; mp[i * 3 + 1] = -rand() * 12 + 3; mp[i * 3 + 2] = (rand() - 0.5) * 8 - 2; }
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    const motes = new THREE.Points(mg, new THREE.PointsMaterial({ color: '#A89A6E', size: 0.025, transparent: true, opacity: 0.6, depthWrite: false }));
    group.add(motes);

    const _z = new THREE.Vector3(0, 0, 1), _off = new THREE.Vector3(), _tip = new THREE.Vector3(0.05, 0.47, 0.022);
    let snapped = false;
    return {
      group,
      update(t, s, active) {
        const time = s.time;
        for (let i = 0; i < leafBase.length; i++) {
          const L = leafBase[i];
          e.copy(L.e); e.z += Math.sin(time * 1.3 + L.ph) * 0.08; e.x += Math.sin(time * 0.9 + L.ph) * 0.05;
          q.setFromEuler(e); sc.setScalar(L.s);
          m.compose(L.at, q, sc); leaves.setMatrixAt(i, m);
        }
        leaves.instanceMatrix.needsUpdate = true;
        motes.rotation.y = time * 0.02;
        motes.position.y = Math.sin(time * 0.3) * 0.1;
        if (!active) return;

        const detach = s.reduced ? 1 : 0.28;
        const f = seg(t, detach, 1);
        const hang = 1 - clamp(f * 8);
        // pendulum sway about the twig while hanging; tug before the snap
        const tug = ease.in(seg(t, 0.12, detach));
        const sway = Math.sin(time * 1.1) * 0.05 * hang + tug * 0.06 * Math.sin(time * 9);
        const a = s.apple;
        // pivot about the stem tip so the apple swings from the twig
        a.quat.setFromAxisAngle(_z, -sway * 1.2);
        _off.copy(_tip).applyQuaternion(a.quat);
        a.pos.copy(_tip).sub(_off);
        a.pos.y += -ease.in(f) * ctx.H - tug * 0.03 + ctx.oy;
        a.tumbleAmt = clamp(f * 4);
        twig.rotation.z = f > 0 ? 0.25 * Math.sin(Math.min(1, f * 20) * 6) * (1 - Math.min(1, f * 6)) : 0;

        // camera holds still while the apple hangs, then starts to follow the fall
        const follow = ease.inOut(clamp(f * 3));
        s.cam.target.set(0, 0, 0);
        s.cam.target.y = THREE.MathUtils.lerp(ctx.oy + 0.05, a.pos.y, follow);
        s.cam.pos.copy(s.cam.target).add(_off.set(0, 0.2, ctx.camDist));

        if (!snapped && f > 0) { snapped = true; ctx.sound.play('click'); }
        if (f <= 0) snapped = false;
      },
      dispose() { mg.dispose(); },
    };
  },
};
