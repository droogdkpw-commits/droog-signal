/* ============================================================
   DROOG.SIGNAL — main.js (точка входа)
   Инициализация сцены с фатальным фолбэком, RAF-цикл,
   Bullet Time через GSAP (timeScale → 0.015), FPS-метрики,
   ударные волны по клику, горячие клавиши и пост-загрузочный HUD.
   ============================================================ */

import { initScene } from './scene.js';
import { UIController } from './ui_controller.js';
import { SignalAudio } from './audio.js';
import { initAnalytics } from './analytics.js';

/* ---------- Фатальный оверлей (не чёрный экран) ---------- */
function showFatal(err) {
  try {
    const box = document.getElementById('bootError');
    if (box) {
      box.classList.add('is-visible');
      const msg = box.querySelector('.boot-error__msg');
      if (msg) msg.textContent = (err && (err.message || String(err))) || 'Неизвестная ошибка инициализации';
    }
    const loader = document.getElementById('bootLoader');
    if (loader) loader.classList.add('is-hidden');
  } catch (e) { /* noop */ }
  // Скрипт продолжает жить: даже при фатале показываем текст, а не пустоту
}

/* ---------- СЦЕНА ---------- */
let scene = null;
try {
  scene = initScene();
} catch (err) {
  console.warn('[DROOG.SIGNAL] scene init failed:', err && err.message);
  showFatal(err);
}

/* ---------- АУДИО ---------- */
const audio = new SignalAudio();

/* ---------- UI ---------- */
let ui = null;
if (scene) {
  ui = new UIController({
    scene,
    audio,
    onAssemble: () => scene && scene.puzzle.assemble(),
    onImpulse: () => scene && scene.spawnShockwave(null),
    onDisassemble: () => { if (!scene) return; scene.setExplode(1); scene.puzzle.disassemble(); },
    onMode: (m) => {
      if (!scene) return;
      scene.setMode(m);
    },
  });
}

/* ---------- АНАЛИТИКА (на Pages молча отключена) ---------- */
try { initAnalytics(); } catch (e) { /* noop */ }

/* ---------- BULLET TIME через GSAP ---------- */
const timeState = { v: 1 };
let bulletActive = false;
let restoring = false;

function tweenTime(to, duration) {
  if (window.gsap) {
    try {
      gsap.killTweensOf(timeState);
      gsap.to(timeState, { v: to, duration, ease: 'power3.out', overwrite: true });
    } catch (e) {
      timeState.v = to;
    }
  } else {
    timeState.v = to;
  }
}

function enterBullet() {
  if (bulletActive) return;
  bulletActive = true;
  restoring = false;
  tweenTime(0.015, 0.26);
  ui && ui.setBullet(true);
}

function exitBullet() {
  if (!bulletActive) return;
  bulletActive = false;
  restoring = true;
  tweenTime(ui ? ui.baseTimeScale : 1, 1.05);
  ui && ui.setBullet(false);
}

/* ---------- УДАРНАЯ ВОЛНА ПО КЛИКУ ---------- */
if (scene) {
  window.addEventListener('pointerdown', (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('button, a, input, select, textarea, .hud, .hdr, .ftr, .theme-btn')) return;
    const ndcX = (e.clientX / window.innerWidth) * 2 - 1;
    const ndcY = 1 - (e.clientY / window.innerHeight) * 2;
    const world = scene.pointerToWorld ? scene.pointerToWorld(ndcX, ndcY) : null;
    scene.spawnShockwave(world);
  });
}

/* ---------- ГОРЯЧИЕ КЛАВИШИ ---------- */
if (scene) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key ? e.key.toLowerCase() : '';
    if (k === 'a') scene.puzzle.assemble();
    else if (k === 'i') scene.spawnShockwave(null);
    else if (k === 'd') scene.setExplode(scene.state.explodeTarget > 0.5 ? 0 : 1);
    else if (k === '1') scene.setMode('solid');
    else if (k === '2') scene.setMode('wire');
    else if (k === '3') scene.setMode('xray');
    else if (k === '4') scene.setMode('overdrive');
    else if (k === 'm') {
      const btn = document.getElementById('btnAudio');
      if (btn) btn.click();
    }
  });
}

/* ---------- ЗАГРУЗКА: скрываем сплэш ---------- */
function markReady() {
  const loader = document.getElementById('bootLoader');
  if (loader) loader.classList.add('is-hidden');
  // Гасим ложный boot-error, если сцена всё-таки стартовала (медленный CDN)
  const err = document.getElementById('bootError');
  if (err) err.classList.remove('is-visible');
  document.body.classList.add('is-ready');
  window.__SIGNAL_READY__ = true;
}

/* ---------- RAF-ЦИКЛ ---------- */
let last = performance.now();
let elapsed = 0;
let frames = 0;
let acc = 0;
let fps = 60;
let firstFrame = true;

function loop(now) {
  const dt = Math.min(Math.max((now - last) / 1000, 0.0001), 0.066);
  last = now;
  elapsed += dt;

  if (ui) {
    // Bullet Time: движение мыши тормозит время, 1.2 с покоя — возврат
    const idle = now - ui.lastMoveTime;
    if (!bulletActive && ui.lastMoveTime > 0 && idle < 1200) enterBullet();
    else if (bulletActive && idle >= 1200) exitBullet();
  }

  // Итоговый timeScale
  let ts;
  if (bulletActive || restoring) {
    ts = timeState.v;
    if (restoring && ts >= (ui ? ui.baseTimeScale : 1) - 0.002) restoring = false;
  } else {
    ts = ui ? ui.baseTimeScale : 1;
    timeState.v = ts;
  }

  if (scene && ui) {
    scene.state.audioBass = audio.getBass();
    scene.update(dt, ui.pointer, elapsed, ts);
    scene.render();
  }

  frames++;
  acc += dt;
  if (acc >= 0.5) {
    fps = Math.round(frames / acc);
    frames = 0;
    acc = 0;
    ui && ui.setFps(fps);
    if (window.__SIGNAL_STATS__ && scene) {
      window.__SIGNAL_STATS__.fps = fps;
      window.__SIGNAL_STATS__.post = scene.post.mode;
      window.__SIGNAL_STATS__.calls = scene.renderer.info.render.calls;
      window.__SIGNAL_STATS__.triangles = scene.renderer.info.render.triangles;
    }
  }

  if (firstFrame && scene) {
    firstFrame = false;
    window.__SIGNAL_STATS__ = {
      fps: 60,
      post: scene.post.mode,
      calls: scene.renderer.info.render.calls,
      triangles: scene.renderer.info.render.triangles,
      fragments: scene.puzzle.items.length,
      matrix: 1800,
      dust: 3200,
      drones: 44,
      rings: 5,
    };
    markReady();
    if (ui) ui.setParticles(scene.puzzle.items.length);
  }

  requestAnimationFrame(loop);
}

if (scene) {
  requestAnimationFrame(loop);
}

/* ---------- RESIZE ---------- */
window.addEventListener('resize', () => {
  if (scene) scene.resize(window.innerWidth, window.innerHeight);
});
