/* ============================================================
   DROOG.SIGNAL — postprocessing.js
   Безопасная постобработка:
     • RenderPass → UnrealBloomPass (неоновое свечение) →
       ScanTint (голографическая окраска сканера) →
       GravitationalLens (линза чёрной дыры) →
       ChromaticAberration (RGB-расщепление) →
       RadialBlur (гиперпрыжок) → OutputPass (ACES + sRGB);
     • ВСЁ обёрнуто в try/catch. Если addons не загрузились
       (CDN/importmap/шейдеры) — сцена рендерится стандартным
       renderer.render(scene, camera), без чёрного экрана.
   ============================================================ */

import * as THREE from 'three';
import { RadialBlurShader, GravLensShader, ScanTintShader } from './shader_engine.js';

/* Хроматическая аберрация: сдвиг R/B каналов к краям кадра */
const ChromaticAberrationShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAmount: { value: 0.0018 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAmount;
    varying vec2 vUv;
    void main() {
      vec2 d = vUv - 0.5;
      float r = length(d);
      vec2 off = d * r * uAmount;
      float cr = texture2D(tDiffuse, vUv + off).r;
      float cg = texture2D(tDiffuse, vUv).g;
      float cb = texture2D(tDiffuse, vUv - off).b;
      gl_FragColor = vec4(cr, cg, cb, 1.0);
    }
  `,
};

/**
 * Возвращает контроллер постобработки СРАЗУ (fallback = renderer.render),
 * а через async-инициализацию поднимает EffectComposer, если всё ок.
 */
export function setupPostprocessing(renderer, scene, camera) {
  let composer = null;
  let bloomPass = null;
  // ВАЖНО: ShaderPass клонирует uniforms — сеттеры работают с uniform-ами пасса
  let chromaUniforms = null;
  let lensUniforms = null;
  let radialUniforms = null;
  let scanTintUniforms = null;
  let healthy = true;

  const api = {
    mode: 'fallback',
    composer: null,
    bloomPass: null,

    setSize(w, h) {
      try {
        if (composer) composer.setSize(w, h);
      } catch (e) {
        healthy = false;
      }
    },

    setBloomStrength(v) {
      if (bloomPass) bloomPass.strength = v;
    },
    setBloomRadius(v) {
      if (bloomPass) bloomPass.radius = v;
    },
    setBloomThreshold(v) {
      if (bloomPass) bloomPass.threshold = v;
    },

    /** Радиальное размытие (гиперпрыжок) 0..~0.6 */
    setRadialBlur(amount) {
      if (radialUniforms) radialUniforms.uAmount.value = Math.max(0, amount || 0);
    },
    /** Хроматическая аберрация (по умолчанию 0.0018) */
    setChroma(amount) {
      if (chromaUniforms) chromaUniforms.uAmount.value = amount;
    },
    /** Гравитационная линза чёрной дыры: strength 0..1, center в UV */
    setLens(strength, u, v) {
      if (!lensUniforms) return;
      lensUniforms.uStrength.value = Math.max(0, strength || 0);
      if (typeof u === 'number') lensUniforms.uCenter.value.set(u, v);
    },
    /** Голографическая окраска сканера: amount 0..1, цвет */
    setScanTint(amount, r, g, b) {
      if (!scanTintUniforms) return;
      scanTintUniforms.uAmount.value = Math.max(0, amount || 0);
      if (typeof r === 'number') scanTintUniforms.uColor.value.setRGB(r, g, b);
    },

    render() {
      if (healthy && composer) {
        try {
          composer.render();
          return;
        } catch (err) {
          // Мгновенный фолбэк на стандартный рендер — никогда не оставляем пустой экран
          healthy = false;
          console.warn('[DROOG.SIGNAL] composer failed, fallback to renderer.render:', err && err.message);
          composer = null;
          api.composer = null;
          api.mode = 'fallback';
        }
      }
      renderer.render(scene, camera);
    },
  };

  // Асинхронная загрузка addons из CDN (через importmap) + дымовой рендер в try/catch
  (async () => {
    try {
      let mods = null;
      let lastErr = null;
      // 2 попытки: кратковременные сбои CDN не должны отключать Bloom
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          mods = await Promise.all([
            import('three/addons/postprocessing/EffectComposer.js'),
            import('three/addons/postprocessing/RenderPass.js'),
            import('three/addons/postprocessing/UnrealBloomPass.js'),
            import('three/addons/postprocessing/ShaderPass.js'),
            import('three/addons/postprocessing/OutputPass.js'),
          ]);
          break;
        } catch (e) {
          lastErr = e;
          if (attempt === 0) await new Promise((r) => setTimeout(r, 1200));
        }
      }
      if (!mods) throw lastErr;

      const [effectComposerMod, renderPassMod, bloomMod, shaderPassMod, outputMod] = mods;

      const EffectComposer = effectComposerMod.EffectComposer;
      const RenderPass = renderPassMod.RenderPass;
      const UnrealBloomPass = bloomMod.UnrealBloomPass;
      const ShaderPass = shaderPassMod.ShaderPass;
      const OutputPass = outputMod.OutputPass;

      const c = new EffectComposer(renderer);
      c.addPass(new RenderPass(scene, camera));

      const bloom = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.5, // сила свечения
        0.42, // радиус
        0.9, // порог
      );
      c.addPass(bloom);

      // Голографическая окраска сканера
      const scanTint = new ShaderPass(ScanTintShader);
      scanTintUniforms = scanTint.uniforms;
      safeAdd(c, scanTint);

      // Линза чёрной дыры
      const lens = new ShaderPass(GravLensShader);
      lensUniforms = lens.uniforms;
      safeAdd(c, lens);

      const chroma = new ShaderPass(ChromaticAberrationShader);
      chromaUniforms = chroma.uniforms;
      safeAdd(c, chroma);

      const radial = new ShaderPass(RadialBlurShader);
      radialUniforms = radial.uniforms;
      safeAdd(c, radial);

      const output = new OutputPass();
      c.addPass(output);

      // Дымовой тест: если шейдеры/RT не скомпилировались — уходим в fallback
      c.render();

      composer = c;
      bloomPass = bloom;
      api.mode = 'composer';
      api.composer = c;
      api.bloomPass = bloom;
    } catch (err) {
      healthy = false;
      composer = null;
      bloomPass = null;
      api.mode = 'fallback';
      // Не считаем фатальным: стандартный рендер полностью рабочий
      console.warn('[DROOG.SIGNAL] postprocessing disabled, using renderer.render:', err && err.message);
    }
  })();

  return api;
}

function safeAdd(composer, pass) {
  try {
    composer.addPass(pass);
  } catch (e) {
    /* необязательный пасс */
  }
}
