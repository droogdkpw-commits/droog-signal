/* ============================================================
   DROOG.SIGNAL — main.js (точка входа)
   Инициализация сцены с фатальным фолбэком, RAF-цикл,
   Bullet Time через GSAP, чёрная дыра по зажатию ЛКМ,
   лазерный скан (8 с + кнопка), гиперпрыжок тем, скролл-камера,
   FPS-метрики, горячие клавиши.
   ============================================================ */

import * as THREE from 'three';
import { initScene } from './scene.js';
import { UIController } from './ui_controller.js';
import { SignalAudio } from './audio.js';
import { initAnalytics } from './analytics.js';
import { LightningField } from './lightning.js';
import { SignalConsole } from './console.js';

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
}

/* ---------- СЦЕНА ---------- */
let scene = null;
try {
  scene = initScene();
  window.__SIGNAL_SCENE__ = scene; // отладочный хук (и для тестов)
} catch (err) {
  console.warn('[DROOG.SIGNAL] scene init failed:', err && err.message);
  showFatal(err);
}

/* ---------- АУДИО ---------- */
const audio = new SignalAudio();

/* ---------- МОЛНИИ (v3) ---------- */
let lightning = null;
if (scene) {
  try { lightning = new LightningField(scene.scene); } catch (e) { console.warn('[DROOG.SIGNAL] lightning init failed:', e); }
}

/* ---------- UI ---------- */
let ui = null;
if (scene) {
  ui = new UIController({
    scene,
    audio,
    onAssemble: () => { scene.puzzle.assemble(); audio.impulse(90, 0.25, 0.35); },
    onImpulse: () => { scene.spawnShockwave(null); audio.impulse(140, 0.4, 0.6); lightningStorm(3); },
    onDisassemble: () => { scene.explodeAll(); audio.impulse(160, 0.5, 0.7); lightningStorm(6); },
    onMode: (m) => { scene.setMode(m); },
    onThemeChange: (name) => { audio.hyperspace(); scene.warpTransition(name); lightningStorm(5, '#ffffff'); },
    onScanToggle: () => {
      const res = scene.toggleScan();
      if (res && res.active) { audio.impulse(340, 0.5, 0.28); lightningStorm(2, res.color); }
      return res;
    },
    onLabelsToggle: (on) => { labelsOn = on; },
    onFov: (v) => { scene.setFov(v); },
  });
}

/* ---------- АНАЛИТИКА (на Pages молча отключена) ---------- */
try { initAnalytics(); } catch (e) { /* noop */ }

/* ---------- МОЛНИИ: утилиты (v3) ---------- */
function randomSpherePoint(r) {
  const u = Math.random() * 2 - 1;
  const a = Math.random() * Math.PI * 2;
  const s = Math.sqrt(Math.max(0, 1 - u * u));
  return new THREE.Vector3(s * Math.cos(a) * r, u * r * 0.7, s * Math.sin(a) * r);
}

function lightningStorm(n, color) {
  if (!lightning || !scene) return;
  for (let i = 0; i < n; i++) {
    lightning.strike(new THREE.Vector3(0, 0, 0), randomSpherePoint(1.5 + Math.random() * 2.1), color);
  }
}

/* ---------- КОНСОЛЬ: обработчик команд (v3) ---------- */
const HELP_TEXT =
  'ДОСТУПНЫЕ КОМАНДЫ\n' +
  '  assemble / a        — собрать пазл в щит\n' +
  '  impulse / i         — ударная волна\n' +
  '  disassemble / d     — радиальный взрыв (300 осколков)\n' +
  '  solid|wire|xray|overdrive — режим рендера\n' +
  '  theme <name>        — гиперпрыжок: cyberpunk | space | minimal\n' +
  '  scan                — голографический скан\n' +
  '  blackhole / bh      — чёрная дыра (1.4 c)\n' +
  '  supernova / nova    — сверхновая\n' +
  '  chaos               — ХАОС: всё сразу\n' +
  '  fov <45-120>        — угол обзора\n' +
  '  sudo make universe  — ???\n' +
  '  ls · whoami · clear · exit';

let consoleEl = null;
if (scene) {
  consoleEl = new SignalConsole({ onCommand: handleCommand });
}

function handleCommand(raw) {
  const lower = (raw || '').trim().toLowerCase();
  if (!lower) return '';
  const parts = lower.split(/\s+/);
  const cmd = parts[0];
  const arg = parts[1];

  switch (cmd) {
    case 'help': case '?': case 'h': case 'команды':
      return HELP_TEXT;
    case 'a': case 'assemble': case 'собрать':
      scene.puzzle.assemble(); audio.impulse(90, 0.25, 0.35);
      return 'Пазл стянут в монолитный щит.';
    case 'i': case 'impulse': case 'импульс':
      scene.spawnShockwave(null); audio.impulse(140, 0.4, 0.6); lightningStorm(3);
      return 'Ударная волна выпущена.';
    case 'd': case 'disassemble': case 'разобрать':
      scene.explodeAll(); audio.impulse(160, 0.5, 0.7); lightningStorm(6);
      return 'Радиальный взрыв: 300 осколков разлетелись.';
    case 'solid': case 'wire': case 'xray': case 'overdrive':
      scene.setMode(cmd);
      return 'Режим рендера: ' + cmd.toUpperCase();
    case 'theme': case 'тема':
      if (arg && ['cyberpunk', 'space', 'minimal'].includes(arg)) {
        audio.hyperspace(); scene.warpTransition(arg); lightningStorm(5, '#ffffff');
        return 'Гиперпрыжок в тему: ' + arg.toUpperCase();
      }
      return 'Использование: theme [cyberpunk | space | minimal]';
    case 'scan': case 'скан': {
      const r = scene.toggleScan();
      return r.active ? ('Скан включён · ' + r.color) : 'Скан выключен.';
    }
    case 'bh': case 'blackhole': case 'дыра':
      scene.setBlackHole(new THREE.Vector3(0, 0, 0));
      audio.startBlackHoleHum();
      setTimeout(() => {
        scene.releaseBlackHole();
        audio.stopBlackHoleHum();
        audio.impulse(160, 0.5, 0.7);
        lightningStorm(8, '#ffb300');
      }, 1400);
      return 'Сингулярность создана на 1.4 c.';
    case 'nova': case 'supernova': case 'сверхновая':
      scene.supernova(); scene.spawnShockwave(null);
      audio.impulse(220, 0.6, 0.8); lightningStorm(8, '#ffffff');
      return 'Сверхновая.';
    case 'chaos': case 'khaos': case 'хаос': case 'апокалипсис':
      scene.explodeAll(); scene.spawnShockwave(null); scene.supernova();
      audio.impulse(220, 0.6, 0.9); lightningStorm(10, '#ff2ec4');
      if (Math.random() < 0.6) { audio.hyperspace(); scene.warpTransition('space'); }
      return 'ХАОС. Всё ломается.';
    case 'fov': {
      const v = parseFloat(arg);
      if (isNaN(v) || v < 45 || v > 120) return 'Использование: fov [45-120]';
      scene.setFov(v);
      return 'FOV = ' + v + '°.';
    }
    case 'time': case 'время': {
      const v = parseFloat(arg);
      if (isNaN(v) || v < 0.05 || v > 1.5) return 'Использование: time [0.05-1.5]';
      if (ui) { ui.baseTimeScale = v; }
      return 'Скорость времени = ' + v + 'x.';
    }
    case 'sudo':
      if (lower.startsWith('sudo make universe')) {
        scene.supernova(); scene.explodeAll(); scene.spawnShockwave(null);
        audio.hyperspace(); scene.warpTransition('cyberpunk');
        audio.impulse(240, 0.7, 1.0); lightningStorm(14, '#00ff9d');
        return 'Вселенная пересобрана. Добро пожаловать в DROOG.';
      }
      if (lower.startsWith('sudo rm -rf reality')) {
        scene.setBlackHole(new THREE.Vector3(0, 0, 0));
        audio.startBlackHoleHum();
        setTimeout(() => { scene.releaseBlackHole(); audio.stopBlackHoleHum(); lightningStorm(10, '#ff5f7a'); }, 1800);
        return 'Реальность удалена. (восстановление через 1.8 c)';
      }
      return 'sudo: неизвестная директива. Попробуйте "sudo make universe".';
    case 'ls':
      return 'droog-signal/  droog-cyberui/  droog-architect/  shadowlead/  demo-sites-2026/';
    case 'whoami':
      return 'root · DROOG.DIGITAL · v3.0';
    case 'about':
      return 'DROOG.SIGNAL — интерактивная 3D-вселенная на Three.js + GLSL.';
    case 'clear': case 'cls':
      if (consoleEl) consoleEl.out.innerHTML = '';
      return '';
    case 'exit': case 'quit': case 'выход':
      if (consoleEl) consoleEl.close();
      return 'Соединение закрыто.';
    default:
      return 'Неизвестная команда: "' + cmd + '". Введите help.';
  }
}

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

/* ---------- ЧЁРНАЯ ДЫРА ПО ЗАЖАТИЮ ЛКМ ---------- */
let holding = false;
if (scene) {
  const isUI = (t) => t && t.closest && t.closest('button, a, input, select, textarea, .hud, .hdr, .ftr, .theme-btn, .showcase__btn');
  const onDown = (e) => {
    if (isUI(e.target)) return;
    if (typeof e.button === 'number' && e.button !== 0) return;
    holding = true;
    const ndcX = (e.clientX / window.innerWidth) * 2 - 1;
    const ndcY = 1 - (e.clientY / window.innerHeight) * 2;
    const world = scene.pointerToWorld(ndcX, ndcY);
    scene.setBlackHole(world);
    audio.startBlackHoleHum();
    ui && ui.setBlackHole(true);
  };
  const onUp = () => {
    if (!holding) return;
    holding = false;
    scene.releaseBlackHole();
    audio.stopBlackHoleHum();
    audio.impulse(160, 0.5, 0.7); // сверхновая
    lightningStorm(8, '#ffb300');
    ui && ui.setBlackHole(false);
  };
  window.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
}

/* ---------- ЛАЗЕРНЫЙ СКАН (переключается кнопкой/клавишей S) ---------- */

/* ---------- ГОРЯЧИЕ КЛАВИШИ ---------- */
if (scene) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key ? e.key.toLowerCase() : '';
    if (k === 'a') scene.puzzle.assemble();
    else if (k === 'i') scene.spawnShockwave(null);
    else if (k === 'd') scene.setExplode(scene.state.explodeTarget > 0.5 ? 0 : 1);
    else if (k === 's') {
      const btn = document.getElementById('btnScan');
      if (btn) btn.click();
    }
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

/* ---------- СКРОЛЛ: камера по сплайну + витрины услуг ---------- */
function setupScroll() {
  if (!scene) return;
  const onScroll = () => {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    scene.setScroll(max > 0 ? window.scrollY / max : 0);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const showcases = document.querySelectorAll('.showcase');
  if ('IntersectionObserver' in window && showcases.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) en.target.classList.add('is-in'); });
    }, { threshold: 0.25 });
    showcases.forEach((s) => io.observe(s));
  } else {
    showcases.forEach((s) => s.classList.add('is-in'));
  }
}
setupScroll();

/* ---------- 3D-ПЛАШКИ ОКОЛО СФЕРЫ (HTML: sci-fi стекло + выноска) ---------- */
let labelsOn = true;
const _pv = new THREE.Vector3();
const _pv2 = new THREE.Vector3();
const PLAQUES = [
  { title: 'CORE // PLASMA', color: '#39ff88', anchor: () => scene.artifact.localToWorld(_pv.set(0, 0.45, 0.8)) },
  { title: 'GYRO RING 01', color: '#00e5ff', anchor: () => scene.rings[1].group.localToWorld(_pv.set(2.15, 0.35, 0)) },
  { title: 'DRONE SWARM', color: '#ff2ec4', anchor: () => scene.artifact.localToWorld(_pv.set(3.3, -1.2, 0.8)) },
  { title: 'PUZZLE MATRIX', color: '#ffb300', anchor: () => _pv.set(2.3, -1.9, 0.7) },
  { title: 'SINGULARITY', color: '#7b5cff', anchor: () => scene.artifact.localToWorld(_pv.set(0, 2.55, -0.6)) },
];
const plaqueItems = [];
(function buildPlaques() {
  const layer = document.getElementById('plaqueLayer');
  if (!layer || !scene) return;
  for (const p of PLAQUES) {
    const wrap = document.createElement('div');
    wrap.className = 'plaque-item';
    const line = document.createElement('div');
    line.className = 'plaque-line';
    line.style.background = p.color;
    const dot = document.createElement('div');
    dot.className = 'plaque-dot';
    dot.style.background = p.color;
    dot.style.boxShadow = `0 0 8px ${p.color}`;
    const label = document.createElement('div');
    label.className = 'plaque';
    label.textContent = p.title;
    label.style.borderColor = p.color;
    label.style.color = p.color;
    wrap.appendChild(line);
    wrap.appendChild(dot);
    wrap.appendChild(label);
    layer.appendChild(wrap);
    plaqueItems.push({ p, wrap, line, label, w: label.offsetWidth || 132, h: label.offsetHeight || 26 });
  }
})();

function updatePlaques() {
  if (!scene || !plaqueItems.length) return;
  const w = window.innerWidth, h = window.innerHeight;
  const card = document.querySelector('.glass-card');
  const cardRect = card ? card.getBoundingClientRect() : null;
  const warpK = scene.state.warp;
  const scrollK = scene.state.scroll;
  for (const it of plaqueItems) {
    const v = it.p.anchor();
    _pv2.copy(v).project(scene.camera);
    const visible = labelsOn && _pv2.z < 1 && _pv2.z > -1 && Math.abs(_pv2.x) < 1.35 && Math.abs(_pv2.y) < 1.35 && scrollK < 0.06 && warpK < 0.3;
    if (!visible) { it.wrap.style.opacity = '0'; continue; }
    const ax = (_pv2.x * 0.5 + 0.5) * w;
    const ay = (1 - (_pv2.y * 0.5 + 0.5)) * h;
    const right = ax < w * 0.5;
    const top = ay < h * 0.5;
    const ox = (right ? 1 : -1) * (it.w / 2 + 16);
    const oy = (top ? 1 : -1) * (it.h / 2 + 13);
    const cx = ax + ox, cy = ay + oy;
    // скрываем, если плашка попадает в зону левой текстовой карточки
    if (cardRect) {
      const r = { left: cx - it.w / 2 - 4, right: cx + it.w / 2 + 4, top: cy - it.h / 2 - 4, bottom: cy + it.h / 2 + 4 };
      const overlap = !(r.right < cardRect.left || r.left > cardRect.right || r.bottom < cardRect.top || r.top > cardRect.bottom);
      if (overlap) { it.wrap.style.opacity = '0'; continue; }
    }
    it.wrap.style.opacity = '1';
    it.wrap.style.transform = `translate3d(${ax}px, ${ay}px, 0)`;
    const lx = ox * 0.92, ly = oy * 0.92;
    const len = Math.hypot(lx, ly);
    it.line.style.width = `${len}px`;
    it.line.style.transform = `rotate(${(Math.atan2(ly, lx) * 180) / Math.PI}deg)`;
    it.label.style.transform = `translate(${ox}px, ${oy}px) translate(-50%, -50%)`;
  }
}

/* ---------- ЗАГРУЗКА: скрываем сплэш ---------- */
function markReady() {
  const loader = document.getElementById('bootLoader');
  if (loader) loader.classList.add('is-hidden');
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
    const idle = now - ui.lastMoveTime;
    if (!bulletActive && ui.lastMoveTime > 0 && idle < 1200) enterBullet();
    else if (bulletActive && idle >= 1200) exitBullet();
  }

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
    if (lightning) lightning.update(dt);
    scene.render();
    updatePlaques();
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
      window.__SIGNAL_STATS__.camZ = Math.round(scene.camera.position.z * 100) / 100;
      window.__SIGNAL_STATS__.fov = Math.round(scene.camera.fov);
      window.__SIGNAL_STATS__.puzzle = scene.puzzle.state;
      window.__SIGNAL_STATS__.scan = scene.state.scanActive ? '#' + scene.state.scanColor.getHexString() : null;
      window.__SIGNAL_STATS__.scanAmount = Math.round(scene.state.scanAmount * 100) / 100;
      window.__SIGNAL_STATS__.scroll = Math.round(scene.state.scroll * 1000) / 1000;
      window.__SIGNAL_STATS__.warp = Math.round(scene.state.warp * 100) / 100;
      window.__SIGNAL_STATS__.blackHole = Math.round(scene.state.blackHolePull * 100) / 100;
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
      vortex: 2500,
      drones: 44,
      rings: 5,
    };
    markReady();
    if (ui) ui.setParticles(scene.puzzle.items.length);
    // Интро-шторм молний: первый «вау»-момент (v3)
    setTimeout(() => lightningStorm(5, '#00e5ff'), 500);
    setTimeout(() => lightningStorm(4, '#ffb300'), 1150);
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
