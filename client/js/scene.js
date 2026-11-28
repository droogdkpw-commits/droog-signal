/* ============================================================
   DROOG.SIGNAL — scene.js
   Собирает всю 3D-сцену: фон-небулу, многослойный артефакт
   (плазменное ядро + гироскопические PBR-кольца + микромодули +
   энергетические дуги), пазл на InstancedMesh и постобработку.
   ============================================================ */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PlasmaMaterial, NebulaMaterial } from './shader_engine.js';
import { PuzzleMatrix } from './puzzle_matrix.js';
import { setupPostprocessing } from './postprocessing.js';

export function initScene() {
  // ---------- рендерер / сцена / камера ----------
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 120);
  camera.position.set(0, 0, 9);

  // окружение для PBR-отражений (металл колец)
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  // ---------- свет ----------
  scene.add(new THREE.AmbientLight(0x1a2030, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(5, 6, 4);
  scene.add(key);
  const p1 = new THREE.PointLight(0x00ff9d, 40, 30);
  p1.position.set(-4, 2, 3);
  const p2 = new THREE.PointLight(0xff2ec4, 40, 30);
  p2.position.set(4, -2, 3);
  scene.add(p1, p2);

  // ---------- фон: небула ----------
  const nebulaMat = new NebulaMaterial();
  const N = 2600;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const scl = new Float32Array(N);
  const rnd = new Float32Array(N * 3);
  const pal = [new THREE.Color('#00ff9d'), new THREE.Color('#ff2ec4'), new THREE.Color('#00e5ff')];
  const tmp = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const r = 11 * Math.cbrt(Math.random());
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th) * 0.7;
    pos[i * 3 + 2] = r * Math.cos(ph);
    tmp.copy(pal[(Math.random() * pal.length) | 0]);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    scl[i] = 0.5 + Math.random() * 1.5;
    rnd[i * 3] = Math.random(); rnd[i * 3 + 1] = Math.random(); rnd[i * 3 + 2] = Math.random();
  }
  const nGeo = new THREE.BufferGeometry();
  nGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  nGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  nGeo.setAttribute('aScale', new THREE.BufferAttribute(scl, 1));
  nGeo.setAttribute('aRandom', new THREE.BufferAttribute(rnd, 3));
  const nebula = new THREE.Points(nGeo, nebulaMat);
  scene.add(nebula);

  // ---------- артефакт ----------
  const group = new THREE.Group();
  scene.add(group);

  // ядро-плазма
  const plasmaMat = new PlasmaMaterial();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 4), plasmaMat);
  group.add(core);

  // гироскопические кольца (PBR)
  const ringMats = [];
  const rings = [];
  const ringDefs = [
    { r: 1.65, tube: 0.05, color: 0x00ff9d, tilt: 0.4, spin: 0.35 },
    { r: 2.05, tube: 0.04, color: 0x00e5ff, tilt: 1.1, spin: -0.28 },
    { r: 2.45, tube: 0.035, color: 0xff2ec4, tilt: 1.6, spin: 0.22 },
    { r: 1.85, tube: 0.03, color: 0xffb300, tilt: 2.1, spin: 0.4 },
  ];
  const ringGroup = new THREE.Group();
  group.add(ringGroup);
  ringDefs.forEach((d, i) => {
    const m = new THREE.MeshPhysicalMaterial({
      color: d.color, metalness: 1.0, roughness: 0.22, clearcoat: 0.6,
      emissive: d.color, emissiveIntensity: 0.35,
    });
    ringMats.push(m);
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(d.r, d.tube, 16, 160), m);
    mesh.rotation.set(d.tilt, 0, i * 0.5);
    mesh.userData = { base: new THREE.Vector3(0, 0, 0), tilt: d.tilt, spin: d.spin };
    ringGroup.add(mesh);
    rings.push(mesh);
  });

  // микромодули + дуги
  const moduleGroup = new THREE.Group();
  group.add(moduleGroup);
  const MODULES = 12;
  const modules = [];
  const moduleGeo = new THREE.OctahedronGeometry(0.12, 0);
  for (let i = 0; i < MODULES; i++) {
    const m = new THREE.Mesh(moduleGeo, new THREE.MeshStandardMaterial({
      color: 0x00ff9d, metalness: 0.9, roughness: 0.3, emissive: 0x00ff9d, emissiveIntensity: 0.6,
    }));
    moduleGroup.add(m);
    modules.push({ mesh: m, ang: (i / MODULES) * Math.PI * 2, radius: 2.6 + (i % 3) * 0.25, y: (i % 4 - 1.5) * 0.6 });
  }
  // дуги-связи (от ядра к модулям)
  const arcGroup = new THREE.Group();
  group.add(arcGroup);
  const arcMat = new THREE.LineBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending });
  const arcs = [];
  modules.forEach((mod) => {
    const g = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(Math.cos(mod.ang) * mod.radius, mod.y, Math.sin(mod.ang) * mod.radius),
    ]);
    const line = new THREE.Line(g, arcMat);
    arcGroup.add(line);
    arcs.push({ line, mod });
  });

  // ---------- пазл ----------
  const puzzle = new PuzzleMatrix();
  const [triMesh, hexMesh] = puzzle.meshes;
  // привязываем состояние к мешам
  puzzle.bind(0, 90, triMesh);
  puzzle.bind(90, 130, hexMesh);
  scene.add(triMesh, hexMesh);
  puzzle.ripplesPool.forEach((r) => scene.add(r));

  // ---------- постобработка ----------
  const post = setupPostprocessing(renderer, scene, camera);

  // ---------- состояние ----------
  const cursor = new THREE.Vector3(0, 0, 0);
  let explode = 0;

  // ---------- API ----------
  return {
    renderer, scene, camera, group, ringGroup, moduleGroup, arcGroup, core, rings, modules, puzzle, plasmaMat, nebulaMat, post,

    setThemeColors(a, b, c) {
      plasmaMat.setPalette([a, b, c]);
      p1.color.set(a); p2.color.set(b);
      arcMat.color.set(c);
      ringMats.forEach((m, i) => {
        const cols = [a, c, b, '#ffb300'];
        m.color.set(cols[i]); m.emissive.set(cols[i]);
      });
    },

    setMode(mode) {
      puzzle.setMode(mode);
      const wire = mode === 'wireframe';
      core.material.wireframe = wire;
      ringMats.forEach((m) => { m.wireframe = wire; });
      moduleGroup.children.forEach((mm) => { mm.material.wireframe = wire; mm.material.opacity = mode === 'xray' ? 0.4 : 1; mm.material.transparent = mode === 'xray'; });
      if (mode === 'xray') { core.material.transparent = true; core.material.opacity = 0.45; }
      else { core.material.transparent = false; core.material.opacity = 1; }
    },

    setExplode(k) { explode = k; },

    update(dt, pointer, time) {
      plasmaMat.update(time);
      nebulaMat.update(time);

      // курсор-реакция артефакта
      const targetY = pointer.x * 0.9;
      const targetX = pointer.y * 0.5;
      group.rotation.y += (targetY - group.rotation.y) * 0.05;
      group.rotation.x += (targetX - group.rotation.x) * 0.05;
      core.rotation.y += dt * 0.2;
      core.rotation.x += dt * 0.12;

      // кольца вращаются
      rings.forEach((r, i) => {
        r.rotation.z += dt * r.userData.spin;
        r.rotation.y += dt * r.userData.spin * 0.5;
        // exploded view: раздвигаем кольца
        const off = explode * (0.6 + i * 0.55);
        r.position.set(0, 0, off);
      });
      // модули орбитируют
      modules.forEach((mod) => {
        mod.ang += dt * 0.5;
        const baseR = mod.radius + explode * 1.2;
        mod.mesh.position.set(Math.cos(mod.ang) * baseR, mod.y, Math.sin(mod.ang) * baseR);
        mod.mesh.rotation.x += dt; mod.mesh.rotation.y += dt;
      });
      // дуги тянутся к модулям
      arcs.forEach((a) => {
        const pos = a.mod.mesh.position;
        a.line.geometry.dispose();
        a.line.geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), pos.clone()]);
      });

      // пазл обновляется отдельным вызовом updatePuzzle() (нужен timeScale)

      // параллакс камеры
      camera.position.x += (pointer.x * 1.1 - camera.position.x) * 0.04;
      camera.position.y += (-pointer.y * 0.7 - camera.position.y) * 0.04;
      camera.lookAt(0, 0, 0);
    },

    updatePuzzle(dt, timeScale, pointer, time) {
      cursor.set(pointer.x * 4, pointer.y * 2.5 + 1, 0);
      this.puzzle.update(dt, timeScale, cursor, time);
    },

    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      post.setSize(w, h);
    },

    render() { post.render(); },
  };
}
