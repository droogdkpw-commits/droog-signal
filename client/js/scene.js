/* ============================================================
   DROOG.SIGNAL — scene.js
   Сборка всей 3D-вселенной:
     • глубокий кибер-космос (см. background.js);
     • «ЯДРО СИНГУЛЯРНОСТИ»: плазменный реактор + 5 гироскопических
       колец с заклёпками и шкалами + орбитальный рой 44 дронов
       с динамическими лазерными дугами;
     • 300 осколков Bullet-Time-пазла (см. puzzle_matrix.js);
     • сферические ударные волны, вспышки, тряска камеры,
       exploded-view с голографическими метками;
     • постобработка с безопасным фолбэком (см. postprocessing.js).
   ============================================================ */

import * as THREE from 'three';
import { PlasmaMaterial } from './shader_engine.js';
import { createBackground } from './background.js';
import { PuzzleMatrix } from './puzzle_matrix.js';
import { setupPostprocessing } from './postprocessing.js';
import { VortexField, BlackHole, ScanWave } from './effects.js';

/* ---------- Палитры тем ---------- */
export const THEMES = {
  cyberpunk: {
    accent: '#00ff9d', accent2: '#ff2ec4', accent3: '#00e5ff', gold: '#ffb300',
    matrix: '#39ff88', gridA: '#00e5ff', gridB: '#ff2ec4',
    dust: ['#39ff88', '#ff2ec4', '#00e5ff'],
    nebula: ['#ff2ec4', '#00e5ff', '#39ff88', '#7b5cff'],
    bg: '#03040c', exposure: 0.95,
  },
  space: {
    accent: '#6a7bff', accent2: '#b26bff', accent3: '#4fd1ff', gold: '#ffd27a',
    matrix: '#6a7bff', gridA: '#4fd1ff', gridB: '#b26bff',
    dust: ['#6a7bff', '#b26bff', '#4fd1ff'],
    nebula: ['#6a7bff', '#b26bff', '#4fd1ff', '#2f3bb0'],
    bg: '#02030a', exposure: 0.85,
  },
  minimal: {
    accent: '#cfe6ff', accent2: '#e8eef7', accent3: '#8fb8d8', gold: '#ffffff',
    matrix: '#b9c9d8', gridA: '#8fb8d8', gridB: '#5f7a92',
    dust: ['#cfe6ff', '#8fb8d8', '#e8eef7'],
    nebula: ['#8fb8d8', '#cfe6ff', '#5f7a92', '#33414f'],
    bg: '#07090e', exposure: 0.80,
  },
};

const RING_DEFS = [
  { r: 1.55, tube: 0.048, color: 0x00ff9d, tilt: [0.35, 0.0, 0.0], spin: 0.55, axis: 'y', dir: [0.4, 1.0, 0.0] },
  { r: 1.95, tube: 0.052, color: 0x00e5ff, tilt: [1.25, 0.5, 0.0], spin: -0.40, axis: 'x', dir: [-1.0, 0.3, 0.6] },
  { r: 2.35, tube: 0.042, color: 0xff2ec4, tilt: [0.75, 1.45, 0.55], spin: 0.30, axis: 'z', dir: [0.5, -0.8, 0.9] },
  { r: 2.05, tube: 0.036, color: 0xffb300, tilt: [1.95, 0.25, 1.05], spin: 0.62, axis: 'y', dir: [0.9, 0.4, -1.0] },
  { r: 2.72, tube: 0.030, color: 0x7b5cff, tilt: [0.55, 2.05, 0.85], spin: -0.22, axis: 'x', dir: [-0.6, 1.0, 0.2] },
];

const DRONE_COUNT = 44;

/* ---------- Цикл цветов голографического сканера ---------- */
const SCAN_COLORS = ['#ff7b00', '#00ff88', '#d900ff', '#00e5ff', '#ff0044', '#ffd000'];

export function initScene() {
  /* ---------- РЕНДЕРЕР ---------- */
  const canvas = document.getElementById('scene');
  if (!canvas) throw new Error('canvas#scene не найден');

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x03040c, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);
  camera.position.set(0, 0.4, 8.6);

  /* ---------- ОКРУЖЕНИЕ (PBR-отражения) ---------- */
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x05060f);
    const envColors = [0x00ff9d, 0xff2ec4, 0x00e5ff, 0x7b5cff];
    envColors.forEach((c, i) => {
      const ang = (i / envColors.length) * Math.PI * 2;
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(16, 16),
        new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }),
      );
      m.position.set(Math.cos(ang) * 13, Math.sin(ang) * 7, Math.sin(ang) * 13);
      m.lookAt(0, 0, 0);
      envScene.add(m);
    });
    scene.environment = pmrem.fromScene(envScene, 0.02).texture;
    pmrem.dispose();
  } catch (err) {
    // Окружение — необязательный бонус: без него сцена всё равно рендерится
    console.warn('[DROOG.SIGNAL] environment map skipped:', err && err.message);
  }

  /* ---------- СВЕТ ---------- */
  scene.add(new THREE.AmbientLight(0x223047, 0.85));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
  keyLight.position.set(6, 8, 5);
  scene.add(keyLight);
  const keyLight2 = new THREE.DirectionalLight(0x00e5ff, 1.3);
  keyLight2.position.set(-7, -4, 3);
  scene.add(keyLight2);
  const pLight1 = new THREE.PointLight(0x00ff9d, 16, 34, 2);
  pLight1.position.set(-4.2, 2.2, 3.2);
  const pLight2 = new THREE.PointLight(0xff2ec4, 16, 34, 2);
  pLight2.position.set(4.2, -2.2, 3.2);
  scene.add(pLight1, pLight2);

  /* ---------- ФОН: КОСМОС ---------- */
  const background = createBackground(scene);

  /* ---------- ЯДРО СИНГУЛЯРНОСТИ ---------- */
  const artifact = new THREE.Group();
  scene.add(artifact);

  const plasmaMat = new PlasmaMaterial();
  const coreGeo = new THREE.IcosahedronGeometry(1.18, 5);
  const core = new THREE.Mesh(coreGeo, plasmaMat);
  artifact.add(core);

  // Внутреннее светящееся ядро (пульс энергии)
  const innerGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.22,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const innerGlow = new THREE.Mesh(new THREE.SphereGeometry(0.52, 24, 16), innerGlowMat);
  artifact.add(innerGlow);
  const coreLight = new THREE.PointLight(0x39ff88, 14, 40, 2);
  artifact.add(coreLight);

  // Каркас ядра для режима WIRE / X-RAY
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff, wireframe: true, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const coreWire = new THREE.Mesh(coreGeo, wireMat);
  coreWire.scale.setScalar(1.03);
  coreWire.visible = false;
  artifact.add(coreWire);

  // Защитные лепестки, раскрывающиеся при наведении / exploded view
  const petalGroup = new THREE.Group();
  artifact.add(petalGroup);
  const petalMat = new THREE.MeshPhysicalMaterial({
    color: 0x00e5ff, metalness: 0.95, roughness: 0.24, clearcoat: 0.85,
    emissive: 0x00e5ff, emissiveIntensity: 0.6, side: THREE.DoubleSide,
  });
  const petals = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.02, 0.07), petalMat);
    mesh.rotation.order = 'YXZ';
    petalGroup.add(mesh);
    petals.push({ mesh, a });
  }

  /* ---------- 5 ГИРОСКОПИЧЕСКИХ КОЛЕЦ ---------- */
  const ringGroup = new THREE.Group();
  artifact.add(ringGroup);
  const rings = [];
  const ringMats = [];
  const rivetDummy = new THREE.Object3D();

  RING_DEFS.forEach((d, i) => {
    const group = new THREE.Group();
    group.rotation.set(d.tilt[0], d.tilt[1], d.tilt[2]);

    const mat = new THREE.MeshPhysicalMaterial({
      color: d.color,
      metalness: 0.95,
      roughness: 0.2,
      clearcoat: 0.9,
      clearcoatRoughness: 0.15,
      emissive: d.color,
      emissiveIntensity: 0.55,
      envMapIntensity: 1.4,
    });
    ringMats.push(mat);

    const torus = new THREE.Mesh(new THREE.TorusGeometry(d.r, d.tube, 18, 200), mat);
    group.add(torus);

    // Заклёпки
    const rivetGeo = new THREE.SphereGeometry(d.tube * 0.85, 8, 8);
    const rivetMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, metalness: 1.0, roughness: 0.25,
      emissive: d.color, emissiveIntensity: 1.5,
    });
    const RIVETS = 28;
    const rivets = new THREE.InstancedMesh(rivetGeo, rivetMat, RIVETS);
    for (let k = 0; k < RIVETS; k++) {
      const a = (k / RIVETS) * Math.PI * 2;
      rivetDummy.position.set(Math.cos(a) * (d.r + d.tube * 0.55), Math.sin(a) * (d.r + d.tube * 0.55), 0);
      rivetDummy.rotation.set(0, 0, 0);
      rivetDummy.scale.setScalar(1);
      rivetDummy.updateMatrix();
      rivets.setMatrixAt(k, rivetDummy.matrix);
    }
    rivets.instanceMatrix.needsUpdate = true;
    group.add(rivets);

    // Шкала телеметрии (тики наружу)
    const tickGeo = new THREE.BoxGeometry(d.tube * 0.5, d.tube * 3.0, d.tube * 0.5);
    const tickMat = new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: 0.85 });
    const TICKS = 36;
    const ticks = new THREE.InstancedMesh(tickGeo, tickMat, TICKS);
    for (let k = 0; k < TICKS; k++) {
      const a = (k / TICKS) * Math.PI * 2;
      rivetDummy.position.set(Math.cos(a) * (d.r + d.tube * 2.2), Math.sin(a) * (d.r + d.tube * 2.2), 0);
      rivetDummy.rotation.set(0, 0, a - Math.PI / 2);
      rivetDummy.scale.setScalar(k % 3 === 0 ? 1.5 : 1.0);
      rivetDummy.updateMatrix();
      ticks.setMatrixAt(k, rivetDummy.matrix);
    }
    ticks.instanceMatrix.needsUpdate = true;
    group.add(ticks);

    ringGroup.add(group);
    rings.push({
      group, torus, mat, ticks, rivets,
      spin: d.spin, axis: d.axis,
      baseRot: new THREE.Euler(d.tilt[0], d.tilt[1], d.tilt[2]),
      dir: new THREE.Vector3(d.dir[0], d.dir[1], d.dir[2]).normalize(),
    });
  });

  /* ---------- ОРБИТАЛЬНЫЙ РОЙ ДРОНОВ ---------- */
  const droneGroup = new THREE.Group();
  artifact.add(droneGroup);
  const droneGeo = new THREE.IcosahedronGeometry(0.11, 0);
  const droneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, metalness: 0.95, roughness: 0.25,
    emissive: 0x00e5ff, emissiveIntensity: 1.1,
  });
  const droneMesh = new THREE.InstancedMesh(droneGeo, droneMat, DRONE_COUNT);
  droneMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const droneDummy = new THREE.Object3D();
  const drones = [];
  const dronePalette = [0x00ff9d, 0xff2ec4, 0x00e5ff, 0xffb300, 0x7b5cff];
  const tmpColor = new THREE.Color();
  for (let i = 0; i < DRONE_COUNT; i++) {
    const radius = 2.5 + Math.random() * 1.9;
    drones.push({
      ang: Math.random() * Math.PI * 2,
      speed: (0.35 + Math.random() * 0.9) * (Math.random() < 0.5 ? -1 : 1),
      radius,
      tilt: (Math.random() - 0.5) * 2.2,
      yOffset: (Math.random() - 0.5) * 1.6,
      spinX: Math.random() * Math.PI,
      spinY: Math.random() * Math.PI,
      spinSpeed: 0.6 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
      pos: new THREE.Vector3(),
    });
    tmpColor.setHex(dronePalette[i % dronePalette.length]);
    droneMesh.setColorAt(i, tmpColor);
  }
  if (droneMesh.instanceColor) droneMesh.instanceColor.needsUpdate = true;
  droneGroup.add(droneMesh);

  // Лазерные дуги: ядро → дрон, с бегущим импульсом
  const arcGeo = new THREE.BufferGeometry();
  const arcPos = new Float32Array(DRONE_COUNT * 2 * 3);
  const arcT = new Float32Array(DRONE_COUNT * 2);
  const arcPhase = new Float32Array(DRONE_COUNT * 2);
  for (let i = 0; i < DRONE_COUNT; i++) {
    arcT[i * 2 + 0] = 0;
    arcT[i * 2 + 1] = 1;
    const ph = Math.random() * Math.PI * 2;
    arcPhase[i * 2 + 0] = ph;
    arcPhase[i * 2 + 1] = ph;
  }
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPos, 3).setUsage(THREE.DynamicDrawUsage));
  arcGeo.setAttribute('aT', new THREE.BufferAttribute(arcT, 1));
  arcGeo.setAttribute('aPhase', new THREE.BufferAttribute(arcPhase, 1));

  const arcMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#00e5ff') },
    },
    vertexShader: /* glsl */ `
      attribute float aT;
      attribute float aPhase;
      uniform float uTime;
      varying float vGlow;
      void main() {
        float pulse = pow(0.5 + 0.5 * sin(aT * 9.0 - uTime * 5.0 + aPhase * 6.2831), 6.0);
        vGlow = 0.10 + pulse;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vGlow;
      void main() {
        gl_FragColor = vec4(uColor * vGlow, vGlow * 0.9);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const arcLines = new THREE.LineSegments(arcGeo, arcMat);
  arcLines.frustumCulled = false;
  droneGroup.add(arcLines);

  /* ---------- ПАЗЛ (300 ОСКОЛКОВ) ---------- */
  const puzzle = new PuzzleMatrix();
  puzzle.camera = camera;
  scene.add(puzzle.group);

  /* ---------- GPU-ЭФФЕКТЫ: вихрь, чёрная дыра, скан ---------- */
  const vortex = new VortexField(scene);
  const blackHole = new BlackHole(scene);
  const scan = new ScanWave(scene);

  /* ---------- СПЛАЙН-ТРАЕКТОРИЯ КАМЕРЫ ДЛЯ СКРОЛЛА ---------- */
  const scrollCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.4, 8.6),
    new THREE.Vector3(1.4, 0.7, 6.2),
    new THREE.Vector3(0, 0.0, 3.2),
    new THREE.Vector3(0, 0.0, 0.7),
  ]);
  const scrollLookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -2),
  ]);

  /* ---------- ЭКСПЛОЗИЯ / УДАРНЫЕ ВОЛНЫ / ВСПЫШКИ ---------- */
  const shockGroup = new THREE.Group();
  scene.add(shockGroup);
  const shockwaves = [];
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.0, 72, 1), mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    shockGroup.add(mesh);
    shockwaves.push({ mesh, life: 0, max: 1.6, scale: 1, color: 0xffffff });
  }

  const flashSprite = (() => {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = c.height = s;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(200,255,240,0.35)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(30, 30, 1);
    sp.position.set(0, 0, 1);
    scene.add(sp);
    return sp;
  })();

  /* ---------- ПОСТОБРАБОТКА ---------- */
  const post = setupPostprocessing(renderer, scene, camera);

  /* ---------- СОСТОЯНИЕ ---------- */
  const state = {
    explode: 0,
    explodeTarget: 0,
    shake: 0,
    flash: 0,
    time: 0,
    slowTime: 0,
    mode: 'solid',
    theme: THEMES.cyberpunk,
    coreIntensity: 1,
    audioBass: 0,
    ringPulse: 0,
    ringBoost: 0,
    hover: 0,
    modeFactor: 1,
    warp: 0,
    scroll: 0,
    scrollTarget: 0,
    blackHolePull: 0,
    scanActive: false,
    scanAmount: 0,
    scanColor: new THREE.Color('#00ff88'),
    scanIndex: 0,
    scanTs: 1,
    baseFov: 55,
  };
  const BASE_FOV = 55;
  const arcTime = { value: 0 };
  const _lookTarget = new THREE.Vector3();
  const _cursorWorld = new THREE.Vector3();
  const bloomProxy = { s: 0.5, r: 0.42 };

  /* ---------- API ---------- */
  const api = {
    renderer, scene, camera, artifact, core, coreWire, plasmaMat,
    rings, droneMesh, puzzle, post, background, state,
    vortex, blackHole, scan, scrollCurve,

    /* --- тема --- */
    setTheme(name) {
      const t = THEMES[name] || THEMES.cyberpunk;
      state.theme = t;
      plasmaMat.setPalette([t.accent3, t.accent2, t.accent, t.gold]);
      pLight1.color.set(t.accent);
      pLight2.color.set(t.accent2);
      keyLight2.color.set(t.accent3);
      coreLight.color.set(t.accent);
      arcMat.uniforms.uColor.value.set(t.accent3);
      wireMat.color.set(t.accent3);
      petalMat.color.set(t.accent3);
      petalMat.emissive.set(t.accent3);
      ringMats.forEach((m, i) => {
        const cols = [t.accent, t.accent3, t.accent2, t.gold, '#7b5cff'];
        m.color.set(cols[i % cols.length]);
        m.emissive.set(cols[i % cols.length]);
      });
      droneMesh.material.emissive.set(t.accent3);
      puzzle.setThemeColors(t);
      background.setThemeColors(t);
      renderer.setClearColor(t.bg || '#03040c', 1);
      renderer.toneMappingExposure = t.exposure || 0.95;
    },

    /* --- режим рендера --- */
    setMode(mode) {
      state.mode = mode;
      const wire = mode === 'wire';
      const xray = mode === 'xray';
      const overdrive = mode === 'overdrive';

      puzzle.setMode(mode);

      core.visible = !wire;
      coreWire.visible = wire || xray;
      coreWire.material.opacity = wire ? 0.75 : 0.35;
      innerGlow.visible = !wire;
      innerGlow.material.opacity = xray ? 0.10 : 0.22;
      coreLight.visible = !wire;
      state.modeFactor = wire ? 0.18 : (xray ? 0.5 : 1.0);
      petalMat.transparent = xray;
      petalMat.opacity = xray ? 0.45 : 1;

      ringMats.forEach((m) => {
        m.wireframe = wire;
        m.transparent = xray;
        m.opacity = xray ? 0.4 : 1;
        m.emissiveIntensity = overdrive ? 1.4 : (xray ? 0.9 : 0.55);
        m.metalness = wire ? 0.3 : 0.95;
      });
      rings.forEach((r) => {
        r.rivets.visible = !wire;
        r.ticks.visible = !wire;
      });
      droneMesh.material.wireframe = wire;
      droneMesh.material.transparent = xray;
      droneMesh.material.opacity = xray ? 0.45 : 1;
      arcLines.visible = !wire;

      background.setOpacity(wire ? 1.0 : (xray ? 0.75 : 1.0));

      // Блум: overdrive — максимум; плавный переход power3.inOut
      const targetStrength = overdrive ? 1.05 : (xray ? 0.6 : 0.5);
      const targetRadius = overdrive ? 0.55 : 0.42;
      const gsapLib = window.gsap;
      if (gsapLib && post.setBloomStrength) {
        gsapLib.killTweensOf(bloomProxy);
        gsapLib.to(bloomProxy, { s: targetStrength, duration: 0.7, ease: 'power3.inOut', overwrite: true, onUpdate: () => post.setBloomStrength(bloomProxy.s) });
        gsapLib.to(bloomProxy, { r: targetRadius, duration: 0.7, ease: 'power3.inOut', overwrite: true, onUpdate: () => post.setBloomRadius(bloomProxy.r) });
      } else {
        if (post.setBloomStrength) post.setBloomStrength(targetStrength);
        if (post.setBloomRadius) post.setBloomRadius(targetRadius);
      }
      state.overdrive = overdrive;
      renderer.toneMappingExposure = (state.theme.exposure || 0.95) * (overdrive ? 0.88 : 1);
    },

    setExplode(k) { state.explodeTarget = k; },

    /* --- ударная волна --- */
    spawnShockwave(origin) {
      const wave = shockwaves.find((w) => !w.mesh.visible) || shockwaves[0];
      const p = origin ? origin.clone() : new THREE.Vector3(0, 0, 0);
      wave.mesh.position.copy(p);
      wave.mesh.visible = true;
      wave.life = 0;
      wave.max = 1.5 + Math.random() * 0.5;
      wave.scale = 0.4;
      wave.color = new THREE.Color(state.theme.accent2);
      wave.mesh.material.color.set(state.theme.accent2);
      wave.mesh.material.opacity = 0.9;
      state.shake = 0.5;
      state.flash = 0.9;
      state.ringPulse = 1.0;
      // Разбрасываем дронов/пазл импульсом
      puzzle.impulse();
    },

    addShake(k) { state.shake = Math.min(1.6, state.shake + k); },

    /* --- FOV --- */
    setFov(f) {
      camera.fov = f;
      state.baseFov = f;
      camera.updateProjectionMatrix();
    },

    /* --- сверхновая: вспышка + блум + тряска --- */
    supernova() {
      state.flash = 1.0;
      state.shake = Math.min(1.8, state.shake + 0.9);
      state.ringPulse = 1.0;
      if (post.setBloomStrength) post.setBloomStrength(1.7);
      if (post.setBloomRadius) post.setBloomRadius(0.8);
      setTimeout(() => {
        if (post.setBloomStrength) post.setBloomStrength(state.overdrive ? 1.05 : 0.5);
        if (post.setBloomRadius) post.setBloomRadius(state.overdrive ? 0.55 : 0.42);
      }, 460);
    },

    /* --- гиперпрыжок при смене темы --- */
    warpTransition(nextTheme) {
      const gsapLib = window.gsap;
      state.warp = 1;
      this.supernova();
      if (post.setRadialBlur) post.setRadialBlur(0.6);
      if (post.setChroma) post.setChroma(0.014);
      background.setWarp(1);

      const swap = () => { if (nextTheme) this.setTheme(nextTheme); };
      const done = () => {
        state.warp = 0;
        if (post.setRadialBlur) post.setRadialBlur(0);
        if (post.setChroma) post.setChroma(0.0018);
        background.setWarp(0);
      };

      if (gsapLib) {
        try {
          gsapLib.killTweensOf(camera);
          const tl = gsapLib.timeline();
          tl.to(camera, { fov: 118, duration: 0.34, ease: 'power2.in', onUpdate: () => camera.updateProjectionMatrix() })
            .add(swap, 0.28)
            .to(camera, { fov: state.baseFov, duration: 0.52, ease: 'power3.out', onUpdate: () => camera.updateProjectionMatrix(), onComplete: done }, 0.34);
        } catch (e) {
          this.setFov(118); swap(); setTimeout(() => { this.setFov(state.baseFov); done(); }, 340);
        }
      } else {
        this.setFov(118); swap(); setTimeout(() => { this.setFov(state.baseFov); done(); }, 340);
      }
    },

    /* --- чёрная дыра по зажатию ЛКМ --- */
    setBlackHole(p) {
      if (!blackHole.active) blackHole.show(p || new THREE.Vector3(0, 0, 0));
      else blackHole.position.copy(p || blackHole.position);
      state.blackHolePull = 1.0;
    },

    releaseBlackHole() {
      if (!blackHole.active) return;
      blackHole.hide();
      state.blackHolePull = 0;
      // Сверхновая: разлёт всего + замедление времени
      this.supernova();
      puzzle.impulse();
      if (post.setLens) post.setLens(0);
    },

    /* --- лазерный скан пространства (одна волна) --- */
    triggerScan() {
      scan.trigger(new THREE.Vector3(0, 0, 0), state.theme.accent3 || '#00e5ff');
      state.ringPulse = Math.max(state.ringPulse, 0.4);
    },

    /* --- ГОЛОГРАФИЧЕСКИЙ СКАН: переключаемый слоумо-режим --- */
    toggleScan() {
      const gsapLib = window.gsap;
      if (state.scanActive) {
        state.scanActive = false;
        if (gsapLib) {
          gsapLib.killTweensOf(state);
          gsapLib.to(state, { scanAmount: 0, duration: 0.7, ease: 'power3.inOut', overwrite: true });
        } else {
          state.scanAmount = 0;
        }
        return { active: false, color: null };
      }
      state.scanActive = true;
      const hex = SCAN_COLORS[state.scanIndex % SCAN_COLORS.length];
      state.scanIndex += 1;
      state.scanColor.set(hex);
      if (gsapLib) {
        gsapLib.killTweensOf(state);
        gsapLib.to(state, { scanAmount: 1, duration: 0.6, ease: 'power3.inOut', overwrite: true });
      } else {
        state.scanAmount = 1;
      }
      scan.trigger(new THREE.Vector3(0, 0, 0), hex);
      state.ringPulse = Math.max(state.ringPulse, 0.6);
      state.lastScanWave = state.time - 2.4;
      return { active: true, color: hex };
    },

    /* --- РАЗОБРАТЬ: мощный радиальный взрыв + упругое раскрытие ядра --- */
    explodeAll() {
      const wave = shockwaves.find((w) => !w.mesh.visible) || shockwaves[0];
      wave.mesh.position.set(0, 0, 0);
      wave.mesh.visible = true;
      wave.life = 0;
      wave.max = 1.7;
      wave.mesh.material.color.set('#ffffff');
      wave.mesh.material.opacity = 0.95;
      state.shake = 1.3;
      state.flash = 1.0;
      state.ringPulse = 1.2;
      // взрыв пазла: все 300 осколков радиально вглубь пространства
      puzzle.disassemble();
      // кольца и дроны: максимальный радиус с упругой инерцией (GSAP elastic/back)
      const gsapLib = window.gsap;
      const boost = { v: 0 };
      if (gsapLib) {
        gsapLib.killTweensOf(boost);
        gsapLib.to(boost, {
          v: 1, duration: 0.65, ease: 'elastic.out(1, 0.45)',
          onUpdate: () => { state.ringBoost = boost.v; },
        });
        gsapLib.to(boost, {
          v: 0, duration: 1.5, delay: 0.8, ease: 'back.out(1.6)',
          onUpdate: () => { state.ringBoost = boost.v; },
        });
      } else {
        state.ringBoost = 1;
        setTimeout(() => { state.ringBoost = 0; }, 700);
      }
    },

    setScroll(p) {
      state.scrollTarget = Math.max(0, Math.min(1, p));
    },

    /** Экранные NDC-координаты → точка на плоскости z = 0. */
    pointerToWorld(nx, ny) {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(nx, ny), camera);
      const out = new THREE.Vector3();
      const hit = rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), out);
      return hit ? out : new THREE.Vector3(0, 0, 0);
    },

    /* --- обновление --- */
    update(dt, pointer, time, timeScale = 1) {
      state.time = time;

      // Сканер: кинематографическое слоумо (мир замедляется в ~12 раз)
      state.scanTs += ((state.scanActive ? 0.08 : 1) - state.scanTs) * Math.min(1, dt * 3);
      const sd = dt * state.scanTs;
      state.slowTime += sd;
      const t = state.slowTime; // «мировое» время — замедляется при скане

      // Плавное сглаживание скролла
      state.scroll += (state.scrollTarget - state.scroll) * Math.min(1, dt * 4);

      // Мировой курсор (для вихря/чёрной дыры/пазла)
      _cursorWorld.copy(this.pointerToWorld(pointer.x, pointer.y));
      if (blackHole.active) blackHole.position.copy(_cursorWorld);

      // GPU-эффекты
      vortex.update(t, _cursorWorld, state.blackHolePull, state.warp, state.scanColor, state.scanAmount);
      blackHole.update(t, camera, sd, state.blackHolePull);
      scan.update(t, dt);
      puzzle.setBlackHole(_cursorWorld, state.blackHolePull);
      background.setWarp(state.warp);

      // Гравитационная линза чёрной дыры в постобработке
      if (post.setLens) {
        if (blackHole.active) {
          post.setLens(0.85 * state.blackHolePull, pointer.x * 0.5 + 0.5, pointer.y * 0.5 + 0.5);
        } else {
          post.setLens(0);
        }
      }

      // Плавное сглаживание explode
      state.explode += (state.explodeTarget - state.explode) * Math.min(1, dt * 3);
      const ex = state.explode;

      // Наведение на ядро: разгон + «раскрытие» колец
      const centerDist = Math.hypot(pointer.x, pointer.y);
      const hover = Math.max(0, Math.min(1, 1 - centerDist / 0.62));
      state.hover += (hover - state.hover) * Math.min(1, dt * 5);

      // Затухание импульса колец после ударной волны
      state.ringPulse *= Math.max(0, 1 - dt * 1.8);
      const ringEx = ex + state.ringPulse * 0.9 + state.ringBoost;

      // Пульсация ядра: бас аудио + «дыхание» + наведение
      const bass = state.audioBass;
      const pulse = 1.0 + Math.sin(t * 2.2) * 0.06 + bass * 0.55 + state.hover * 0.25;
      state.coreIntensity = pulse;
      plasmaMat.update(t, pulse * (state.modeFactor || 1));
      plasmaMat.setHover(state.hover);
      core.scale.setScalar((1.0 + ex * 0.15 + state.ringBoost * 0.14 + Math.sin(t * 2.2) * 0.025) * (1 + state.hover * 0.06));
      innerGlow.scale.setScalar(0.42 + Math.sin(t * 3.1) * 0.1 + bass * 0.25);
      coreLight.intensity = 14 + Math.sin(t * 3.0) * 5 + bass * 26;
      coreWire.scale.setScalar(1.03 + ex * 0.2);

      // Защитные лепестки: раскрываются при наведении и в exploded view
      const petalOpen = state.hover * 0.9 + ex * 0.7;
      petals.forEach((p) => {
        const rr = 1.22 + petalOpen * 0.72;
        p.mesh.position.set(Math.cos(p.a) * rr, Math.sin(p.a * 2.0) * 0.16, Math.sin(p.a) * rr);
        p.mesh.rotation.set(-petalOpen * 1.0, Math.PI / 2 - p.a, p.a * 0.35);
      });

      // Реакция артефакта на курсор (пружинное демпфирование)
      artifact.rotation.y += (pointer.x * 0.75 - artifact.rotation.y) * (1 - Math.exp(-dt * 3.4));
      artifact.rotation.x += (pointer.y * 0.4 - artifact.rotation.x) * (1 - Math.exp(-dt * 3.4));

      // Кольца: независимое вращение в разных плоскостях
      const speedK = (state.overdrive ? 2.6 : 1.0) * (1 + state.hover * 0.9);
      rings.forEach((r, i) => {
        const spin = r.spin * speedK;
        if (r.axis === 'x') r.group.rotation.x += sd * spin;
        else if (r.axis === 'y') r.group.rotation.y += sd * spin;
        else r.group.rotation.z += sd * spin;
        // «Дыхание» наклона
        r.group.rotation.z += Math.sin(t * 0.6 + i) * sd * 0.05;

        // Exploded view: раздвигаем кольца вдоль их осей
        r.group.position.copy(r.dir).multiplyScalar(ringEx * (0.9 + i * 0.55));
      });

      // Дроны: сложные орбиты + лазерные дуги
      const orbitK = state.overdrive ? 1.9 : 1.0;
      for (let i = 0; i < DRONE_COUNT; i++) {
        const d = drones[i];
        d.ang += sd * d.speed * orbitK;
        const rad = d.radius * (1 + ex * 0.9 + state.ringBoost * 1.6);
        const cosT = Math.cos(d.tilt), sinT = Math.sin(d.tilt);
        const x = Math.cos(d.ang) * rad;
        const zz = Math.sin(d.ang) * rad;
        const y = Math.sin(d.ang) * rad * sinT * 0.5 + d.yOffset;
        const z = zz * cosT;
        d.pos.set(x, y, z);

        // Гравитационное притяжение чёрной дыры + спиральное закручивание
        if (blackHole.active && state.blackHolePull > 0.01) {
          const bx = blackHole.position.x - d.pos.x;
          const by = blackHole.position.y - d.pos.y;
          const bz = blackHole.position.z - d.pos.z;
          const bd2 = bx * bx + by * by + bz * bz;
          const bf = 1 / (1 + bd2 * 0.3);
          const bk = state.blackHolePull * bf * Math.min(1, sd * 8);
          d.pos.x += bx * bk * 6 - bz * bf * state.blackHolePull * Math.min(1, sd * 8) * 3;
          d.pos.z += bz * bk * 6 + bx * bf * state.blackHolePull * Math.min(1, sd * 8) * 3;
          d.pos.y += by * bk * 6;
        }

        d.spinX += sd * d.spinSpeed * orbitK;
        d.spinY += sd * d.spinSpeed * 0.7 * orbitK;
        droneDummy.position.copy(d.pos);
        droneDummy.rotation.set(d.spinX, d.spinY, 0);
        droneDummy.scale.setScalar(1);
        droneDummy.updateMatrix();
        droneMesh.setMatrixAt(i, droneDummy.matrix);

        // дуга: ядро → дрон
        const base = i * 6;
        arcPos[base + 0] = 0; arcPos[base + 1] = 0; arcPos[base + 2] = 0;
        arcPos[base + 3] = d.pos.x; arcPos[base + 4] = d.pos.y; arcPos[base + 5] = d.pos.z;
      }
      droneMesh.instanceMatrix.needsUpdate = true;
      arcGeo.attributes.position.needsUpdate = true;
      arcMat.uniforms.uTime.value = t;

      // Пазл (слоумо сканера умножается на bullet-time)
      puzzle.timeScale = timeScale * state.scanTs;
      puzzle.update(sd, t, pointer);

      // Ударные волны
      for (let i = 0; i < shockwaves.length; i++) {
        const w = shockwaves[i];
        if (!w.mesh.visible) continue;
        w.life += dt;
        const k = w.life / w.max;
        if (k >= 1) { w.mesh.visible = false; w.mesh.material.opacity = 0; continue; }
        // волна «смотрит» на камеру и расширяется
        w.mesh.quaternion.copy(camera.quaternion);
        const s = 0.4 + k * 20.0;
        w.mesh.scale.set(s, s, 1);
        w.mesh.material.opacity = (1 - k) * 0.5;
        w.mesh.rotation.z += dt * 0.6;
      }

      // Вспышка
      if (state.flash > 0.001) {
        state.flash *= Math.max(0, 1 - dt * 2.4);
        flashSprite.material.opacity = state.flash * 0.26;
        flashSprite.scale.setScalar(26 + (1 - state.flash) * 16);
      } else {
        flashSprite.material.opacity = 0;
      }

      // Камера: параллакс + скролл-сплайн + тряска (пружинное демпфирование)
      state.shake *= Math.max(0, 1 - dt * 3.0);
      const shake = state.shake;
      const sp = state.scroll;
      const idleX = pointer.x * 1.15 + (Math.random() - 0.5) * shake * 0.5;
      const idleY = 0.4 - pointer.y * 0.8 + (Math.random() - 0.5) * shake * 0.5;
      const idleZ = 8.6 - ex * 0.8;
      let camX = idleX;
      let camY = idleY;
      let camZ = idleZ;
      _lookTarget.set(0, 0, 0);
      if (sp > 0.001) {
        const p = scrollCurve.getPoint(sp);
        const lp = scrollLookCurve.getPoint(sp);
        camX = idleX * (1 - sp) + p.x * sp;
        camY = idleY * (1 - sp) + p.y * sp;
        camZ = idleZ * (1 - sp) + p.z * sp;
        _lookTarget.set(lp.x, lp.y, lp.z);
      }
      camera.position.x += (camX - camera.position.x) * (1 - Math.exp(-dt * 5.5));
      camera.position.y += (camY - camera.position.y) * (1 - Math.exp(-dt * 5.5));
      camera.position.z += (camZ - camera.position.z) * (1 - Math.exp(-dt * 3.2));
      camera.lookAt(_lookTarget);

      // Фон
      background.update(sd, t, pointer, { x: pointer.x * 8, z: pointer.y * 8 });

      // OVERDRIVE: радужная смена спектра ядра
      if (state.overdrive) {
        const hue = (t * 0.06) % 1;
        tmpColor.setHSL(hue, 1.0, 0.55);
        plasmaMat.uniforms.uColorA.value.copy(tmpColor);
        tmpColor.setHSL((hue + 0.33) % 1, 1.0, 0.55);
        plasmaMat.uniforms.uColorB.value.copy(tmpColor);
        tmpColor.setHSL((hue + 0.66) % 1, 1.0, 0.55);
        plasmaMat.uniforms.uColorC.value.copy(tmpColor);
      }

      // ГОЛОГРАФИЧЕСКАЯ ОКРАСКА СКАНЕРА: ядро, свет, частицы, пост, пазл
      const scAmt = state.scanAmount;
      if (scAmt > 0.004) {
        const sc = state.scanColor;
        const th = state.theme;
        const bases = [th.accent3, th.accent2, th.accent, th.gold];
        const names = ['uColorA', 'uColorB', 'uColorC', 'uColorD'];
        names.forEach((n, i) => {
          tmpColor.set(bases[i]).lerp(sc, scAmt * 0.85);
          plasmaMat.uniforms[n].value.copy(tmpColor);
        });
        tmpColor.set(th.accent3).lerp(sc, scAmt);
        arcMat.uniforms.uColor.value.copy(tmpColor);
        tmpColor.set(th.accent).lerp(sc, scAmt);
        coreLight.color.copy(tmpColor);
        tmpColor.set(th.accent3).lerp(sc, scAmt);
        wireMat.color.copy(tmpColor);
        petalMat.emissive.copy(tmpColor);
        tmpColor.set('#ffffff').lerp(sc, scAmt * 0.8);
        innerGlowMat.color.copy(tmpColor);
        tmpColor.set(th.accent).lerp(sc, scAmt * 0.6);
        pLight1.color.copy(tmpColor);
        tmpColor.set(th.accent2).lerp(sc, scAmt * 0.6);
        pLight2.color.copy(tmpColor);
        background.setScanTint(sc, scAmt * 0.8);
        puzzle.setScanTint(sc, scAmt * 0.9);
        post.setScanTint(scAmt, sc.r, sc.g, sc.b);
        // периодические волны сканера
        if (state.scanActive && state.time - (state.lastScanWave || 0) > 2.6) {
          state.lastScanWave = state.time;
          scan.trigger(new THREE.Vector3(0, 0, 0), '#' + sc.getHexString());
        }
      } else {
        post.setScanTint(0);
        background.setScanTint(null, 0);
        puzzle.setScanTint(null, 0);
      }
    },

    render() { post.render(); },

    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      post.setSize(w, h);
    },
  };

  // Начальная тема
  api.setTheme('cyberpunk');
  return api;
}
