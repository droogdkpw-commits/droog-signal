/* ============================================================
   DROOG.SIGNAL — main.js (точка входа)
   Собирает сцену, шейдеры и UI, запускает RAF-цикл с замером FPS.
   ============================================================ */

import { initScene } from './scene.js';
import { ShaderEngine } from './shader_engine.js';
import { UIController } from './ui_controller.js';
import { initAnalytics } from './analytics.js';

// 1. Шейдерный движок (материал частиц)
const shaderEngine = new ShaderEngine();

// 2. Сцена Three.js
const scene = initScene(shaderEngine.material);

// 3. UI (темы, курсор, анимации)
const ui = new UIController(shaderEngine, { scene });

// 4. Аналитика (анонимная)
initAnalytics();

// 5. Курсорная логика + RAF-цикл
let clock = { last: performance.now(), frames: 0, fps: 0, acc: 0, elapsed: 0 };

function loop(now) {
  const dt = Math.min((now - clock.last) / 1000, 0.1);
  clock.last = now;
  clock.elapsed += dt;
  clock.frames++;
  clock.acc += dt;
  if (clock.acc >= 0.5) {
    clock.fps = Math.round(clock.frames / clock.acc);
    clock.frames = 0; clock.acc = 0;
    ui.setFps(clock.fps);
  }

  // Обновляем шейдеры и сцену
  shaderEngine.update(clock.elapsed);
  scene.update(dt, ui.pointer, clock.elapsed);
  scene.render();

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// 6. Ресайз
window.addEventListener('resize', () => {
  scene.resize(window.innerWidth, window.innerHeight);
  shaderEngine.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);
});
