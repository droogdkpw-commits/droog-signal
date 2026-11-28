/* ============================================================
   DROOG.SIGNAL — background.js
   Глубокий кибер-космос:
     • 3D-матричный дождь (1800 глифов + 320 вертикальных нитей);
     • 3200+ микрочастиц пыли/искр с вихрем у курсора;
     • объёмные туманности (аддитивные glow-спрайты);
     • пульсирующая кибер-сетка пола и потолка с прогибом под курсор.
   ============================================================ */

import * as THREE from 'three';
import {
  NebulaMaterial,
  MatrixRainMaterial,
  MatrixThreadMaterial,
  GridMaterial,
  makeGlyphAtlas,
} from './shader_engine.js';

const MATRIX_COUNT = 1800;
const THREAD_COUNT = 320;
const DUST_COUNT = 3200;

/* Радиальный glow-спрайт для туманностей */
function makeGlowTexture() {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = s;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.35)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

export function createBackground(scene) {
  const group = new THREE.Group();
  group.name = 'background';
  scene.add(group);

  /* ---------- МАТРИЧНЫЙ ДОЖДЬ ---------- */
  const atlas = makeGlyphAtlas();
  const matrixMat = new MatrixRainMaterial(atlas);

  const mPos = new Float32Array(MATRIX_COUNT * 3);
  const mSpeed = new Float32Array(MATRIX_COUNT);
  const mOffset = new Float32Array(MATRIX_COUNT);
  const mGlyph = new Float32Array(MATRIX_COUNT);
  const mBright = new Float32Array(MATRIX_COUNT);

  for (let i = 0; i < MATRIX_COUNT; i++) {
    mPos[i * 3 + 0] = (Math.random() - 0.5) * 70;
    mPos[i * 3 + 1] = 0;
    mPos[i * 3 + 2] = -52 + Math.random() * 60;
    mSpeed[i] = 2.0 + Math.random() * 8.0;
    mOffset[i] = Math.random() * 30.0;
    mGlyph[i] = Math.floor(Math.random() * 64);
    mBright[i] = 0.35 + Math.random() * 0.75;
  }
  const mGeo = new THREE.BufferGeometry();
  mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  mGeo.setAttribute('aSpeed', new THREE.BufferAttribute(mSpeed, 1));
  mGeo.setAttribute('aOffset', new THREE.BufferAttribute(mOffset, 1));
  mGeo.setAttribute('aGlyph', new THREE.BufferAttribute(mGlyph, 1));
  mGeo.setAttribute('aBright', new THREE.BufferAttribute(mBright, 1));
  const matrix = new THREE.Points(mGeo, matrixMat);
  matrix.frustumCulled = false;
  group.add(matrix);

  /* ---------- НЕОНОВЫЕ НИТИ ---------- */
  const threadMat = new MatrixThreadMaterial();
  const tPos = new Float32Array(THREAD_COUNT * 2 * 3);
  const tSpeed = new Float32Array(THREAD_COUNT * 2);
  const tOffset = new Float32Array(THREAD_COUNT * 2);
  const tLen = new Float32Array(THREAD_COUNT * 2);
  for (let i = 0; i < THREAD_COUNT; i++) {
    const x = (Math.random() - 0.5) * 70;
    const z = -52 + Math.random() * 60;
    const speed = 3.0 + Math.random() * 8.0;
    const offset = Math.random() * 30.0;
    const len = 1.2 + Math.random() * 4.2;
    for (let v = 0; v < 2; v++) {
      const k = i * 2 + v;
      tPos[k * 3 + 0] = x;
      tPos[k * 3 + 1] = v; // флаг: 0 = верх, 1 = низ
      tPos[k * 3 + 2] = z;
      tSpeed[k] = speed;
      tOffset[k] = offset;
      tLen[k] = len;
    }
  }
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
  tGeo.setAttribute('aSpeed', new THREE.BufferAttribute(tSpeed, 1));
  tGeo.setAttribute('aOffset', new THREE.BufferAttribute(tOffset, 1));
  tGeo.setAttribute('aLen', new THREE.BufferAttribute(tLen, 1));
  const threads = new THREE.LineSegments(tGeo, threadMat);
  threads.frustumCulled = false;
  group.add(threads);

  /* ---------- ПЫЛЬ / ИСКРЫ ---------- */
  const dustMat = new NebulaMaterial();
  const dPos = new Float32Array(DUST_COUNT * 3);
  const dScale = new Float32Array(DUST_COUNT);
  const dRandom = new Float32Array(DUST_COUNT * 3);
  const dColor = new Float32Array(DUST_COUNT * 3);
  const dustPalette = [
    new THREE.Color('#39ff88'),
    new THREE.Color('#ff2ec4'),
    new THREE.Color('#00e5ff'),
  ];
  const tmpCol = new THREE.Color();
  for (let i = 0; i < DUST_COUNT; i++) {
    const r = 2.5 + Math.pow(Math.random(), 0.65) * 24.0;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    dPos[i * 3 + 0] = r * Math.sin(ph) * Math.cos(th);
    dPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th) * 0.62;
    dPos[i * 3 + 2] = r * Math.cos(ph) * 0.9 - 6.0;
    dScale[i] = 0.4 + Math.random() * 1.8;
    dRandom[i * 3 + 0] = Math.random();
    dRandom[i * 3 + 1] = Math.random();
    dRandom[i * 3 + 2] = Math.random();
    tmpCol.copy(dustPalette[(Math.random() * dustPalette.length) | 0]);
    dColor[i * 3 + 0] = tmpCol.r;
    dColor[i * 3 + 1] = tmpCol.g;
    dColor[i * 3 + 2] = tmpCol.b;
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dGeo.setAttribute('aScale', new THREE.BufferAttribute(dScale, 1));
  dGeo.setAttribute('aRandom', new THREE.BufferAttribute(dRandom, 3));
  dGeo.setAttribute('aColor', new THREE.BufferAttribute(dColor, 3));
  const dust = new THREE.Points(dGeo, dustMat);
  dust.frustumCulled = false;
  group.add(dust);

  /* ---------- ОБЪЁМНЫЕ ТУМАННОСТИ ---------- */
  const glowTex = makeGlowTexture();
  const nebulaSprites = [];
  const spriteDefs = [
    { color: '#ff2ec4', pos: [-16, 6, -34], scale: 34, opacity: 0.075 },
    { color: '#00e5ff', pos: [18, -6, -28], scale: 30, opacity: 0.065 },
    { color: '#39ff88', pos: [0, 12, -44], scale: 42, opacity: 0.05 },
    { color: '#7b5cff', pos: [-6, -12, -20], scale: 26, opacity: 0.055 },
  ];
  spriteDefs.forEach((d) => {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: new THREE.Color(d.color),
      transparent: true,
      opacity: d.opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(d.pos[0], d.pos[1], d.pos[2]);
    sp.scale.setScalar(d.scale);
    sp.userData.base = d.scale;
    sp.userData.baseOpacity = d.opacity;
    sp.userData.phase = Math.random() * Math.PI * 2;
    group.add(sp);
    nebulaSprites.push(sp);
  });

  /* ---------- КИБЕР-СЕТКА ---------- */
  const gridFloorMat = new GridMaterial('#00e5ff', '#ff2ec4');
  const gridCeilMat = new GridMaterial('#39ff88', '#00e5ff');
  const gridGeo = new THREE.PlaneGeometry(180, 180, 64, 64);
  const floor = new THREE.Mesh(gridGeo, gridFloorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.4;
  floor.frustumCulled = false;
  const ceiling = new THREE.Mesh(gridGeo, gridCeilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 4.9;
  ceiling.frustumCulled = false;
  group.add(floor, ceiling);

  /* ---------- СОСТОЯНИЕ ---------- */
  const state = { time: 0 };
  const baseColors = {
    matrix: new THREE.Color('#39ff88'),
    floorA: new THREE.Color('#00e5ff'),
    floorB: new THREE.Color('#ff2ec4'),
    ceilA: new THREE.Color('#39ff88'),
    ceilB: new THREE.Color('#00e5ff'),
  };
  let scanTint = null;

  const api = {
    group,
    atlas,
    setThemeColors(theme) {
      // theme: { matrix, gridA, gridB, dust: [c1,c2,c3], nebula: [c1,c2,c3] }
      if (theme.matrix) {
        baseColors.matrix.set(theme.matrix);
        matrixMat.uniforms.uColor.value.copy(baseColors.matrix);
        threadMat.uniforms.uColor.value.copy(baseColors.matrix);
      }
      if (theme.gridA && theme.gridB) {
        baseColors.floorA.set(theme.gridA);
        baseColors.floorB.set(theme.gridB);
        baseColors.ceilA.set(theme.gridB);
        baseColors.ceilB.set(theme.gridA);
        gridFloorMat.setPalette(theme.gridA, theme.gridB);
        gridCeilMat.setPalette(theme.gridB, theme.gridA);
      }
      if (Array.isArray(theme.dust) && theme.dust.length) {
        const attr = dGeo.getAttribute('aColor');
        const pal = theme.dust.map((c) => new THREE.Color(c));
        for (let i = 0; i < DUST_COUNT; i++) {
          tmpCol.copy(pal[(Math.random() * pal.length) | 0]);
          attr.setXYZ(i, tmpCol.r, tmpCol.g, tmpCol.b);
        }
        attr.needsUpdate = true;
      }
      if (Array.isArray(theme.nebula) && theme.nebula.length) {
        nebulaSprites.forEach((sp, i) => {
          sp.material.color.set(theme.nebula[i % theme.nebula.length]);
        });
      }
    },
    /** Голографическая окраска сканера (0..1). */
    setScanTint(color, amt) {
      scanTint = { color: color ? color.clone() : null, amt: amt || 0 };
    },
    setOpacity(k) {
      matrixMat.uniforms.uOpacity.value = 0.85 * k;
      threadMat.uniforms.uOpacity.value = 0.55 * k;
      gridFloorMat.uniforms.uOpacity.value = 0.50 * k;
      gridCeilMat.uniforms.uOpacity.value = 0.38 * k;
      dustMat.uniforms.uOpacity.value = 0.55 * k;
      nebulaSprites.forEach((sp) => {
        sp.material.opacity = sp.userData.baseOpacity * k;
      });
    },
    setWarp(k) {
      matrixMat.setWarp(k);
      threadMat.setWarp(k);
      dustMat.setWarp(k);
    },
    update(dt, time, pointer, cursorXZ) {
      state.time = time;
      matrixMat.update(time, pointer);
      threadMat.update(time, pointer);
      dustMat.update(time, pointer);
      gridFloorMat.update(time, cursorXZ);
      gridCeilMat.update(time, cursorXZ);

      // Окраска сканера
      if (scanTint && scanTint.amt > 0.004 && scanTint.color) {
        const s = scanTint;
        matrixMat.uniforms.uColor.value.copy(baseColors.matrix).lerp(s.color, s.amt);
        threadMat.uniforms.uColor.value.copy(baseColors.matrix).lerp(s.color, s.amt);
        gridFloorMat.uniforms.uColorA.value.copy(baseColors.floorA).lerp(s.color, s.amt);
        gridFloorMat.uniforms.uColorB.value.copy(baseColors.floorB).lerp(s.color, s.amt);
        gridCeilMat.uniforms.uColorA.value.copy(baseColors.ceilA).lerp(s.color, s.amt);
        gridCeilMat.uniforms.uColorB.value.copy(baseColors.ceilB).lerp(s.color, s.amt);
        dustMat.setTint(s.color, s.amt);
      } else {
        dustMat.setTint(null, 0);
      }

      // Дыхание туманностей
      nebulaSprites.forEach((sp, i) => {
        const ph = sp.userData.phase;
        const k = 1.0 + Math.sin(time * 0.35 + ph) * 0.12;
        sp.scale.setScalar(sp.userData.base * k);
        sp.position.y += Math.sin(time * 0.2 + i) * dt * 0.15;
        sp.material.rotation += dt * 0.02;
      });
    },
  };

  return api;
}
