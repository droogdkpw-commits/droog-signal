/* ============================================================
   DROOG.SIGNAL — postprocessing.js
   Постобработка: UnrealBloom (свечение неона) + хроматическая
   аберрация (лёгкое RGB-расщепление по краям). Комментарии на русском.
   ============================================================ */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/* Хроматическая аберрация: сдвиг R/B каналов к краям кадра */
const ChromaticAberrationShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAmount: { value: 0.0015 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAmount;
    varying vec2 vUv;
    void main() {
      vec2 d = (vUv - 0.5);
      float r = length(d);
      vec2 off = d * r * uAmount;
      float cr = texture2D(tDiffuse, vUv + off).r;
      float cg = texture2D(tDiffuse, vUv).g;
      float cb = texture2D(tDiffuse, vUv - off).b;
      gl_FragColor = vec4(cr, cg, cb, 1.0);
    }
  `,
};

/** Создаёт постобработку и возвращает { composer, bloomPass, render }. */
export function setupPostprocessing(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.85,   // сила свечения
    0.5,    // радиус
    0.85,   // порог
  );
  composer.addPass(bloomPass);

  const chromaPass = new ShaderPass(ChromaticAberrationShader);
  composer.addPass(chromaPass);

  return {
    composer,
    bloomPass,
    setSize(w, h) { composer.setSize(w, h); },
    render() { composer.render(); },
  };
}
