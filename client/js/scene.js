/* ============================================================
   DROOG.SIGNAL — scene.js
   Создаёт Three.js-сцену: поле частиц (небула), центральный
   реактивный 3D-объект и параллакс. Объект реагирует на курсор.
   ============================================================ */

import * as THREE from 'three';

const PARTICLE_COUNT = 2600;
const SPHERE_RADIUS = 11;

/**
 * Инициализирует сцену и возвращает API для обновления/рендера.
 * @param {THREE.ShaderMaterial} particleMaterial — материал из ShaderEngine
 */
export function initScene(particleMaterial) {
  // ---------- Рендерер ----------
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  // ---------- Сцена и камера ----------
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0, 9);

  // ---------- Частицы ----------
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const colors = new Float32Array(PARTICLE_COUNT * 3);
  const scales = new Float32Array(PARTICLE_COUNT);
  const randoms = new Float32Array(PARTICLE_COUNT * 3);

  // Палитра темы по умолчанию (cyberpunk)
  const palette = [new THREE.Color('#00ff9d'), new THREE.Color('#ff2ec4'), new THREE.Color('#00e5ff')];
  const tmp = new THREE.Color();

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    // Сферическое распределение с плотностью ближе к «ядру» для эффекта туманности
    const r = SPHERE_RADIUS * Math.cbrt(Math.random());
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.7; // приплюснуто по вертикали
    positions[i * 3 + 2] = r * Math.cos(phi);

    // Случайный цвет из палитры
    tmp.copy(palette[Math.floor(Math.random() * palette.length)]);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;

    scales[i] = 0.5 + Math.random() * 1.5;
    randoms[i * 3] = Math.random(); randoms[i * 3 + 1] = Math.random(); randoms[i * 3 + 2] = Math.random();
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geo.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 3));

  const particles = new THREE.Points(geo, particleMaterial);
  scene.add(particles);

  // ---------- Центральный 3D-объект (реагирует на курсор) ----------
  const group = new THREE.Group();

  // Проволочный икосаэдр — «каркас»
  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.6, 1),
    new THREE.MeshBasicMaterial({ color: '#00ff9d', wireframe: true, transparent: true, opacity: 0.5 })
  );
  // Внутреннее ядро — светящийся
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.85, 2),
    new THREE.MeshBasicMaterial({ color: '#ff2ec4', transparent: true, opacity: 0.85 })
  );
  // Кольцо вокруг
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.4, 0.02, 16, 120),
    new THREE.MeshBasicMaterial({ color: '#00e5ff', transparent: true, opacity: 0.7 })
  );
  ring.rotation.x = Math.PI / 2.6;

  group.add(shell, core, ring);
  group.position.set(0, 0, -1.5);
  scene.add(group);

  // ---------- API ----------
  const api = {
    renderer, scene, camera, particles, group, shell, core, ring,

    /** Обновляет палитру объекта и (опционально) перекрашивает частицы. */
    setThemeColors(a, b, c) {
      shell.material.color.set(a);
      core.material.color.set(b);
      ring.material.color.set(c);
    },

    /** Обновление каждого кадра: реакция на курсор + вращение. */
    update(dt, pointer, time) {
      // Плавный поворот объекта за курсором
      const targetY = pointer.x * 0.9;
      const targetX = pointer.y * 0.5;
      group.rotation.y += (targetY - group.rotation.y) * 0.06;
      group.rotation.x += (targetX - group.rotation.x) * 0.06;
      // Лёгкое «парение»
      group.position.y = Math.sin(time * 0.8) * 0.25;

      // Медленное вращение частиц вокруг оси
      particles.rotation.y = time * 0.02;
      particles.rotation.x = Math.sin(time * 0.12) * 0.1;

      // Параллакс камеры за курсором
      camera.position.x += (pointer.x * 1.1 - camera.position.x) * 0.05;
      camera.position.y += (-pointer.y * 0.7 - camera.position.y) * 0.05;
      camera.lookAt(0, 0, 0);
    },

    /** Обновляет размер при изменении окна. */
    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    },

    render() { renderer.render(scene, camera); },
  };

  return api;
}
