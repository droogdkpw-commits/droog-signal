/* ============================================================
   DROOG.SIGNAL — main.js (точка входа)
   Собирает сцену, HUD и постобработку, ведёт RAF-цикл с
   «Bullet Time» (замедление при движении курсора) и ScrollTrigger.
   ============================================================ */

import { initScene } from './scene.js';
import { UIController } from './ui_controller.js';
import { initAnalytics } from './analytics.js';

const scene = initScene();
let timeScale = 1; // текущая (плавно анимируемая) скорость времени
const SLOW = 0.02;

const ui = new UIController({
  scene,
  onAssemble: () => scene.puzzle.assemble(),
  onImpulse: () => scene.puzzle.impulse(),
  onDisassemble: () => scene.puzzle.disassemble(),
  onMode: (m) => scene.setMode(m),
});

initAnalytics();

// GSAP-твин скорости времени
function setTimeScale(t) {
  if (window.gsap) gsap.to({ v: timeScale }, { v: t, duration: 0.8, ease: 'power2.out', onUpdate() { timeScale = this.targets()[0].v; } });
  else timeScale = t;
}

// ScrollTrigger: облёт камеры + exploded view
if (window.gsap && window.ScrollTrigger) {
  gsap.registerPlugin(ScrollTrigger);
  gsap.to(scene.camera.position, {
    x: 3.2, y: 0.6, z: 6.5,
    scrollTrigger: { trigger: 'body', start: 'top top', end: 'bottom bottom', scrub: 1 },
    onUpdate() { scene.camera.lookAt(0, 0, 0); },
  });
  gsap.to({ k: 0 }, {
    k: 1,
    scrollTrigger: { trigger: 'body', start: 'top top', end: 'bottom bottom', scrub: 1 },
    onUpdate() { scene.setExplode(this.targets()[0].k); },
  });
}

// RAF-цикл
let last = performance.now(), frames = 0, acc = 0, fps = 60, elapsed = 0;
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now; elapsed += dt;

  // Bullet Time: при движении — замедляем, при покое — разгоняемся
  const idle = now - ui.lastMoveTime;
  const target = idle > 1500 ? ui.baseTimeScale : SLOW;
  timeScale += (target - timeScale) * Math.min(1, dt * 6);

  scene.update(dt, ui.pointer, elapsed);
  scene.updatePuzzle(dt, timeScale, ui.pointer, elapsed);
  scene.render();

  frames++; acc += dt;
  if (acc >= 0.5) { fps = Math.round(frames / acc); frames = 0; acc = 0; ui.setFps(fps); }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

window.addEventListener('resize', () => scene.resize(window.innerWidth, window.innerHeight));
ui.setParticles(220);
