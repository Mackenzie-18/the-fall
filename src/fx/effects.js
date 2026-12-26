// Custom postprocessing effects (pmndrs). Never disabled: each branches early on uActive,
// because a disabled final pass breaks render-to-screen.
import * as THREE from 'three';
import { Effect, EffectAttribute, BlendFunction } from 'postprocessing';
import { INFERNO } from './glsl.js';

/** Gravitational lensing (point lens), heat shimmer and gravitational-wave strain. */
export class WarpEffect extends Effect {
  constructor() {
    super('WarpEffect', /* glsl */`
      uniform float uActive, uThetaE, uAspect, uShimmer, uTime, uWave, uWavePhase, uShadow, uKeep;
      uniform vec2 uLens;
      void mainUv(inout vec2 uv){
        if (uActive < 0.5) return;
        if (uThetaE > 0.0001) {
          vec2 d = uv - uLens; d.x *= uAspect;
          float r2 = max(dot(d, d), 1e-6);
          vec2 b = d - (uThetaE * uThetaE) * d / r2;   // lens equation: beta = theta - thetaE^2 theta/|theta|^2
          b.x /= uAspect;
          // uKeep: leave the lensing body itself undistorted (it is in front of what it lenses)
          float keep = uKeep > 0.0 ? 1.0 - smoothstep(uKeep * 0.92, uKeep * 1.04, sqrt(r2)) : 0.0;
          uv = mix(uLens + b, uv, keep);
        }
        if (uWave > 0.0001) {
          vec2 d = uv - 0.5; d.x *= uAspect;
          float r = length(d);
          float h = uWave * sin(r * 28.0 - uWavePhase) / (1.0 + r * 4.0);
          // plus polarisation: stretch x, squeeze y, alternating
          uv = 0.5 + vec2(d.x * (1.0 + h) / uAspect, d.y * (1.0 - h));
        }
        if (uShimmer > 0.0001) {
          uv.x += uShimmer * 0.004 * sin(uv.y * 90.0 + uTime * 5.0) * sin(uv.x * 23.0 + uTime * 2.3);
          uv.y += uShimmer * 0.003 * sin(uv.x * 70.0 - uTime * 4.0);
        }
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        outputColor = inputColor;
        if (uActive < 0.5 || uShadow <= 0.0) return;
        vec2 d = vUv - uLens; d.x *= uAspect;
        float r = length(d);
        float rq = (r - uShadow * 1.04) / (uShadow * 0.035); float ring = exp(-rq * rq);
        outputColor.rgb = mix(outputColor.rgb, vec3(0.0), smoothstep(uShadow, uShadow * 0.97, r));
        outputColor.rgb += vec3(1.0, 0.8, 0.5) * ring * 1.6;
      }`, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ['uActive', new THREE.Uniform(1)], ['uThetaE', new THREE.Uniform(0)], ['uAspect', new THREE.Uniform(1)],
        ['uShimmer', new THREE.Uniform(0)], ['uTime', new THREE.Uniform(0)], ['uWave', new THREE.Uniform(0)],
        ['uWavePhase', new THREE.Uniform(0)], ['uShadow', new THREE.Uniform(0)], ['uKeep', new THREE.Uniform(0)], ['uLens', new THREE.Uniform(new THREE.Vector2(0.5, 0.5))],
      ]),
    });
  }
}

/** Thermal camera, film grain, vignette, flash, tint, X-ray negative. */
export class LookEffect extends Effect {
  constructor() {
    super('LookEffect', /* glsl */`
      uniform float uThermal, uFlash, uGrain, uVignette, uTime, uTintAmt, uNeg;
      uniform vec3 uFlashColor, uTint;
      ${INFERNO}
      float lhash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 c = inputColor.rgb;
        if (uThermal > 0.001) {
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          vec3 th = inferno(pow(clamp(l * 1.25, 0.0, 1.0), 0.8));
          c = mix(c, th, uThermal);
        }
        if (uNeg > 0.001) {
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(c, vec3(0.86, 0.96, 1.0) * (1.0 - l), uNeg);
        }
        c = mix(c, c * uTint, uTintAmt);
        float d = length((uv - 0.5) * vec2(1.0, 0.8));
        c *= 1.0 - uVignette * smoothstep(0.35, 0.9, d);
        c += (lhash(uv * 1300.0 + fract(uTime * 7.31) * 91.0) - 0.5) * uGrain;
        c = mix(c, uFlashColor, clamp(uFlash, 0.0, 1.0));
        outputColor = vec4(c, inputColor.a);
      }`, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ['uThermal', new THREE.Uniform(0)], ['uFlash', new THREE.Uniform(0)], ['uGrain', new THREE.Uniform(0.035)],
        ['uVignette', new THREE.Uniform(0.35)], ['uTime', new THREE.Uniform(0)], ['uTintAmt', new THREE.Uniform(0)],
        ['uNeg', new THREE.Uniform(0)], ['uFlashColor', new THREE.Uniform(new THREE.Color(1, 1, 1))], ['uTint', new THREE.Uniform(new THREE.Color(1, 1, 1))],
      ]),
    });
  }
}

/** Chromatic aberration + directional motion blur. Needs neighbouring texels, so its own pass. */
export class OpticsEffect extends Effect {
  constructor() {
    super('OpticsEffect', /* glsl */`
      uniform float uActive, uCA;
      uniform vec2 uBlur;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        if (uActive < 0.5) { outputColor = inputColor; return; }
        vec2 dir = uv - 0.5;
        vec2 ca = dir * uCA * 0.012;
        vec3 acc = vec3(0.0);
        float bl = length(uBlur);
        if (bl > 0.0005) {
          for (int i = 0; i < 8; i++) {
            float t = (float(i) / 7.0 - 0.5);
            vec2 o = uBlur * t;
            acc.r += texture2D(inputBuffer, uv + o + ca).r;
            acc.g += texture2D(inputBuffer, uv + o).g;
            acc.b += texture2D(inputBuffer, uv + o - ca).b;
          }
          acc /= 8.0;
        } else {
          acc = vec3(texture2D(inputBuffer, uv + ca).r, inputColor.g, texture2D(inputBuffer, uv - ca).b);
        }
        outputColor = vec4(acc, inputColor.a);
      }`, {
      attributes: EffectAttribute.CONVOLUTION,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([['uActive', new THREE.Uniform(1)], ['uCA', new THREE.Uniform(0.15)], ['uBlur', new THREE.Uniform(new THREE.Vector2())]]),
    });
  }
}
