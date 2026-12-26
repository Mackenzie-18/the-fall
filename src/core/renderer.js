// Exactly one WebGLRenderer and one composer for the whole site.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { WarpEffect, LookEffect, OpticsEffect } from '../fx/effects.js';

export function createRenderer(canvas, { mobile }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: true });
  const maxDpr = mobile ? 1.5 : 2;
  let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F2EEE4');
  scene.fog = new THREE.Fog(scene.background.clone(), 14, 48);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 400);

  // A backdrop scene drawn first (full-screen chapter backgrounds), so fog and depth stay simple.
  const hemi = new THREE.HemisphereLight('#ffffff', '#6b5a48', 0.9);
  const key = new THREE.DirectionalLight('#fff3e0', 2.4);
  key.position.set(3, 4, 5);
  const rim = new THREE.DirectionalLight('#cfe3ff', 1.6);
  rim.position.set(-4, 2, -3);
  const lights = new THREE.Group();
  lights.add(hemi, key, key.target, rim);
  scene.add(lights);

  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: mobile ? 2 : 4 });
  const renderPass = new RenderPass(scene, camera);
  const warp = new WarpEffect();
  const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.88, luminanceSmoothing: 0.18, intensity: 0.7, radius: 0.7, levels: mobile ? 5 : 8 });
  if (mobile) bloom.resolution.scale = 0.5;
  const tone = new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL });
  const look = new LookEffect();
  const optics = new OpticsEffect();
  composer.addPass(renderPass);
  composer.addPass(new EffectPass(camera, warp));
  composer.addPass(new EffectPass(camera, bloom, tone, look));
  composer.addPass(new EffectPass(camera, optics));
  if (mobile) { warp.uniforms.get('uActive').value = 1; optics.uniforms.get('uActive').value = 0; }

  const size = { w: 1, h: 1 };
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    size.w = w; size.h = h;
    renderer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    warp.uniforms.get('uAspect').value = w / h;
  }
  resize();

  // Adaptive governor: if frames stay slow, step the pixel ratio down (never below 1).
  let slow = 0;
  function govern(dt) {
    if (dt > 0.021) slow++; else slow = Math.max(0, slow - 2);
    if (slow > 90 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); slow = 0; resize(); }
  }

  return { renderer, scene, camera, composer, lights, key, rim, hemi, warp, bloom, look, optics, size, resize, govern, mobile, get dpr() { return dpr; } };
}
