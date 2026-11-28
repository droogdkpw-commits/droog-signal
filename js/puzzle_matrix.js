/* ============================================================
   DROOG.SIGNAL — puzzle_matrix.js
   Интерактивный 3D-пазл «Bullet Time»:
     • 300 объёмных осколков (100 гексов + 100 треугольников +
       100 кристаллов) на InstancedMesh с полупрозрачным стеклом
       (MeshPhysicalMaterial) и неоновой обводкой (wireframe-оверлей);
     • падение сверху с разной скоростью/вращением;
     • замедление времени (timeScale → 0.015) при движении мыши:
       осколки зависают, ближайшие 40 выстраиваются в мандалу-щит
       вокруг курсора, расходятся 3D-рябь/искажения;
     • сборка в монолитный щит вокруг ядра и импульсный взрыв.
   ============================================================ */

import * as THREE from 'three';
import {
  makeTriangleGeometry,
  makeHexGeometry,
  makeCrystalGeometry,
} from './shader_engine.js';

const FALL_TOP = 9.0;
const FALL_BOTTOM = -7.0;
const FALL_AREA = 22.0;
const MANDALA_COUNT = 50;
const RIPPLE_POOL = 24;

export class PuzzleMatrix {
  constructor() {
    this.timeScale = 1;
    this.mode = 'solid';
    this.assembled = false;
    this.impulseForce = 0;
    this.group = new THREE.Group();
    this.camera = null;

    this.items = [];
    this.types = [];
    this._ripples = [];

    const defs = [
      { name: 'hex', count: 100, geo: makeHexGeometry(0.34) },
      { name: 'tri', count: 100, geo: makeTriangleGeometry(0.34) },
      { name: 'crystal', count: 100, geo: makeCrystalGeometry(0.30) },
    ];
    const palette = ['#00ff9d', '#ff2ec4', '#00e5ff', '#ffb300', '#7b5cff'];
    this.palette = palette;

    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3(1, 1, 1);
    this._c = new THREE.Color();
    this._cursor = new THREE.Vector3();
    this._raycaster = new THREE.Raycaster();
    this._plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._rayPoint = new THREE.Vector3();
    this._pointerNDC = new THREE.Vector2();

    defs.forEach((d, typeIdx) => {
      const glass = new THREE.MeshPhysicalMaterial({
        color: 0x2a2f3a,          // тёмное дымчатое стекло
        metalness: 0.9,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        iridescence: 1.0,         // радужное преломление граней
        iridescenceIOR: 1.6,
        iridescenceThicknessRange: [80, 700],
        emissive: 0x00e5ff,
        emissiveIntensity: 0.12,
        envMapIntensity: 2.4,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
      });
      const mainMesh = new THREE.InstancedMesh(d.geo, glass, d.count);
      mainMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mainMesh.frustumCulled = false;

      // Неоновая обводка
      const outlineGeo = d.geo.clone();
      outlineGeo.scale(1.1, 1.1, 1.1);
      const outlineMat = new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        wireframe: true,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const outlineMesh = new THREE.InstancedMesh(outlineGeo, outlineMat, d.count);
      outlineMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      outlineMesh.frustumCulled = false;

      this.group.add(mainMesh, outlineMesh);
      this.types.push({ name: d.name, glass, outlineMat, mainMesh, outlineMesh });

      for (let i = 0; i < d.count; i++) {
        const scale = 0.7 + Math.random() * 0.85;
        const item = {
          type: typeIdx,
          inst: i,
          main: mainMesh,
          outline: outlineMesh,
          pos: new THREE.Vector3(
            (Math.random() - 0.5) * FALL_AREA,
            FALL_TOP + Math.random() * 16,
            (Math.random() - 0.5) * 10 - 2.5,
          ),
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 0.3,
            -(0.55 + Math.random() * 1.7),
            0,
          ),
          rot: new THREE.Euler(
            Math.random() * Math.PI,
            Math.random() * Math.PI,
            Math.random() * Math.PI,
          ),
          spin: new THREE.Vector3(
            (Math.random() - 0.5) * 2.4,
            (Math.random() - 0.5) * 2.4,
            (Math.random() - 0.5) * 2.4,
          ),
          scale,
          phase: Math.random() * Math.PI * 2,
          target: null,
          mandala: false,
          color: new THREE.Color(palette[(Math.random() * palette.length) | 0]),
        };
        mainMesh.setColorAt(i, item.color);
        this.items.push(item);
      }
      if (mainMesh.instanceColor) mainMesh.instanceColor.needsUpdate = true;
    });

    // Рябь / искажения пространства
    for (let i = 0; i < RIPPLE_POOL; i++) {
      const g = new THREE.RingGeometry(0.9, 1.0, 64, 1);
      const m = new THREE.MeshBasicMaterial({
        color: 0x00ff9d,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(g, m);
      ring.visible = false;
      ring.frustumCulled = false;
      this.group.add(ring);
      this._ripples.push({ mesh: ring, life: 0, max: 1.2 });
    }

    this._lastRipple = 0;
    this._armorAngle = 0;
    this._mandalaBuffer = [];
    this._bhCursor = null;
    this._bhPull = 0;
    this._velX = 0;
    this._velY = 0;
    this._pointerPrev = { x: 0, y: 0 };
  }

  /* ---------- чёрная дыра: гравитационный коллапс ---------- */
  setBlackHole(cursor, pull) {
    this._bhCursor = cursor;
    this._bhPull = pull;
  }

  /* ---------- тема ---------- */
  setThemeColors(theme) {
    const accent = theme.accent || '#00ff9d';
    const accent3 = theme.accent3 || '#00e5ff';
    const pal = [theme.accent, theme.accent2, theme.accent3, theme.gold, '#7b5cff'].filter(Boolean);
    this.palette = pal;
    this.types.forEach((t) => {
      t.glass.emissive.set(accent3);
      t.outlineMat.color.set(accent);
    });
    this._ripples.forEach((r) => r.mesh.material.color.set(accent));
  }

  /* ---------- режим рендера ---------- */
  setMode(mode) {
    this.mode = mode;
    const wire = mode === 'wire';
    const xray = mode === 'xray';
    const overdrive = mode === 'overdrive';
    this.types.forEach((t) => {
      t.mainMesh.visible = !wire;
      t.glass.opacity = xray ? 0.18 : (overdrive ? 0.62 : 0.5);
      t.glass.emissiveIntensity = overdrive ? 0.9 : (xray ? 0.4 : 0.12);
      t.glass.wireframe = false;
      t.outlineMat.opacity = wire ? 0.95 : (xray ? 0.75 : 0.5);
      t.outlineMat.color.set(overdrive ? 0xffffff : (xray ? 0x7b5cff : 0x00e5ff));
    });
  }

  /* ---------- сборка в монолитный щит ---------- */
  assemble() {
    this.assembled = true;
    this.impulseForce = 0;
    const total = this.items.length;
    const golden = Math.PI * (3 - Math.sqrt(5));
    this.items.forEach((it, i) => {
      const y = 1 - (i / Math.max(1, total - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const phi = i * golden;
      const R = 2.45 + (i % 4) * 0.16;
      it.target = new THREE.Vector3(Math.cos(phi) * r * R, y * R, Math.sin(phi) * r * R);
      it.mandala = false;
    });
    this._spawnRipple(new THREE.Vector3(0, 0, 0), 0x00e5ff, 1.8);
  }

  /* ---------- разборка ---------- */
  disassemble() {
    this.assembled = false;
    this.impulseForce = 1.2;
  }

  /* ---------- импульсный взрыв ---------- */
  impulse() {
    this.assembled = false;
    this.impulseForce = 2.2;
    this.items.forEach((it) => {
      const dir = it.pos.clone();
      if (dir.lengthSq() < 1e-4) dir.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
      dir.normalize();
      it.vel.copy(dir).multiplyScalar(3 + Math.random() * 5);
      it.spin.multiplyScalar(2.8);
    });
    this._spawnRipple(new THREE.Vector3(0, 0, 0), 0xff2ec4, 2.0);
  }

  /* ---------- вспомогательное ---------- */
  _spawnRipple(pos, color, scale = 1) {
    const slot = this._ripples.find((r) => !r.mesh.visible);
    if (!slot) return;
    slot.mesh.visible = true;
    slot.mesh.position.copy(pos);
    slot.mesh.material.color.set(color);
    slot.mesh.material.opacity = 0.55;
    slot.life = 0;
    slot.max = 1.1 + Math.random() * 0.5;
    slot.baseScale = scale;
    slot.mesh.scale.setScalar(0.3 * scale);
  }

  _cursorWorld(camera) {
    if (!camera) return this._cursor.set(0, 0, 0);
    this._pointerNDC.set(this._pointer ? this._pointer.x : 0, this._pointer ? this._pointer.y : 0);
    this._raycaster.setFromCamera(this._pointerNDC, camera);
    const hit = this._raycaster.ray.intersectPlane(this._plane, this._rayPoint);
    if (hit) this._cursor.copy(hit);
    else this._cursor.set(0, 0, 0);
    return this._cursor;
  }

  /* ---------- главный апдейт ---------- */
  update(dt, time, pointer) {
    this._pointer = pointer;
    this._velX = pointer.x - this._pointerPrev.x;
    this._velY = pointer.y - this._pointerPrev.y;
    this._pointerPrev.x = pointer.x;
    this._pointerPrev.y = pointer.y;

    const ts = Math.max(0.0, this.timeScale);
    const slow = ts < 0.16;
    const cursor = this._cursorWorld(this.camera);
    const t = time;

    // Позиции «мандалы» вокруг курсора
    this._armorAngle += dt * (slow ? 1.7 : 0.5);

    // Находим ближайшие осколки к курсору для мандалы
    if (slow) {
      const cand = [];
      for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i];
        if (it.assembled) continue;
        const d = it.pos.distanceToSquared(cursor);
        cand.push({ i, d });
      }
      cand.sort((a, b) => a.d - b.d);
      this._mandalaBuffer.length = 0;
      for (let k = 0; k < Math.min(MANDALA_COUNT, cand.length); k++) {
        this._mandalaBuffer.push(cand[k].i);
      }
    }

    let mandalaIndex = 0;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];

      // --- сборка в щит ---
      if (this.assembled && it.target) {
        // медленное вращение щита вокруг ядра
        const ang = this._armorAngle;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const tx = it.target.x * ca + it.target.z * sa;
        const tz = -it.target.x * sa + it.target.z * ca;
        this._v.set(tx, it.target.y, tz);
        it.pos.lerp(this._v, Math.min(1, dt * 4.5));
        it.rot.x += dt * it.spin.x * 0.5;
        it.rot.y += dt * it.spin.y * 0.5;
        it.rot.z += dt * it.spin.z * 0.5;
        it.mandala = false;
      } else if (slow && this._mandalaBuffer.includes(i)) {
        // --- мандала у курсора, вытянута вдоль направления движения ---
        const k = this._mandalaBuffer.indexOf(i);
        const moveAng = Math.atan2(this._velY, this._velX);
        const ca = Math.cos(moveAng), sa = Math.sin(moveAng);
        const a = (k / MANDALA_COUNT) * Math.PI * 2 + this._armorAngle * 1.3;
        const ring = 1.0 + (k % 4) * 0.22;
        const ex = Math.cos(a) * ring * 1.55;
        const ey = Math.sin(a) * ring * 0.7;
        const mx = cursor.x + ex * ca - ey * sa;
        const my = cursor.y + ex * sa + ey * ca;
        const mz = cursor.z + 0.15 + Math.sin(a * 2.0) * 0.25;
        this._v.set(mx, my, mz);
        it.pos.lerp(this._v, Math.min(1, dt * 6.0));
        it.rot.x += dt * 1.4;
        it.rot.y += dt * 1.1;
        it.rot.z += dt * 0.8;
        it.mandala = true;
        mandalaIndex++;
      } else {
        // --- свободное падение ---
        it.mandala = false;
        if (this.impulseForce > 0.001) {
          it.pos.addScaledVector(it.vel, dt);
          this.impulseForce *= Math.max(0, 1 - dt * 1.05);
          it.rot.x += dt * it.spin.x * 1.6;
          it.rot.y += dt * it.spin.y * 1.6;
          it.rot.z += dt * it.spin.z * 1.6;
        } else {
          it.pos.y += it.vel.y * ts * dt;
          it.pos.x += it.vel.x * ts * dt + Math.sin(t * 0.6 + it.phase) * 0.004;
          const spinK = slow ? 0.03 : 1.0;
          it.rot.x += dt * it.spin.x * spinK;
          it.rot.y += dt * it.spin.y * spinK;
          it.rot.z += dt * it.spin.z * spinK;
        }
        // зацикливание сверху
        if (it.pos.y < FALL_BOTTOM) {
          it.pos.y = FALL_TOP + Math.random() * 10;
          it.pos.x = (Math.random() - 0.5) * FALL_AREA;
          it.pos.z = (Math.random() - 0.5) * 12 - 2;
        }
      }

      // Гравитационный коллапс чёрной дыры: спиральная воронка
      if (this._bhPull > 0.01 && this._bhCursor) {
        const bx = this._bhCursor.x - it.pos.x;
        const by = this._bhCursor.y - it.pos.y;
        const bz = this._bhCursor.z - it.pos.z;
        const bd2 = bx * bx + by * by + bz * bz;
        const bf = 1 / (1 + bd2 * 0.25);
        const bk = this._bhPull * bf * Math.min(1, dt * 9);
        it.pos.x += bx * bk * 6 - bz * bf * this._bhPull * Math.min(1, dt * 9) * 3;
        it.pos.z += bz * bk * 6 + bx * bf * this._bhPull * Math.min(1, dt * 9) * 3;
        it.pos.y += by * bk * 6;
      }

      // --- запись матриц ---
      this._q.setFromEuler(it.rot);
      this._s.setScalar(it.scale);
      this._m.compose(it.pos, this._q, this._s);
      it.main.setMatrixAt(it.inst, this._m);
      it.outline.setMatrixAt(it.inst, this._m);
    }

    // Обновляем буферы инстансов
    this.types.forEach((t) => {
      t.mainMesh.instanceMatrix.needsUpdate = true;
      t.outlineMesh.instanceMatrix.needsUpdate = true;
    });

    // Рябь вокруг курсора в Bullet Time
    if (slow && t - this._lastRipple > 0.07) {
      this._lastRipple = t;
      const col = this.palette[(Math.random() * this.palette.length) | 0];
      this._spawnRipple(cursor, new THREE.Color(col).getHex(), 0.7);
    }

    // Апдейт ряби
    for (let i = 0; i < this._ripples.length; i++) {
      const r = this._ripples[i];
      if (!r.mesh.visible) continue;
      r.life += dt;
      const k = r.life / r.max;
      if (k >= 1) { r.mesh.visible = false; r.mesh.material.opacity = 0; continue; }
      const s = (0.3 + k * 3.2) * (r.baseScale || 1);
      r.mesh.scale.setScalar(s);
      r.mesh.material.opacity = 0.55 * (1 - k);
    }
  }
}
