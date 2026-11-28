/* ============================================================
   DROOG.SIGNAL — puzzle_matrix.js
   «Bullet Time»-пазл: поток 3D-осколков на InstancedMesh.
   Реализует падение, замедление времени, магнетизм к курсору,
   сборку в щит/логотип и импульсный взрыв. Комментарии на русском.
   ============================================================ */

import * as THREE from 'three';
import { makeTriangleGeometry, makeHexGeometry } from './shader_engine.js';

const TRI_COUNT = 90;
const HEX_COUNT = 130;
const FALL_AREA = 16;   // ширина зоны падения
const FALL_BOTTOM = -6; // нижняя граница (перезапуск наверх)

/**
 * Класс управляет двумя InstancedMesh (треугольники + гексагоны).
 */
export class PuzzleMatrix {
  constructor() {
    this.timeScale = 1;          // глобальное замедление (1 = норм, 0.02 = матрица)
    this.mode = 'solid';         // wireframe | solid | xray
    this.assembled = false;      // пазл собран в щит
    this.impulseForce = 0;       // накопленный импульс взрыва

    // ---- геометрия и материалы ----
    const triGeo = makeTriangleGeometry();
    const hexGeo = makeHexGeometry();
    this.triMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
    this.hexMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
    this.triMesh = new THREE.InstancedMesh(triGeo, this.triMat, TRI_COUNT);
    this.hexMesh = new THREE.InstancedMesh(hexGeo, this.hexMat, HEX_COUNT);

    // ---- состояние каждого осколка ----
    this.state = [];
    const cols = ['#00ff9d', '#ff2ec4', '#00e5ff', '#ffb300'];
    this._make(TRI_COUNT, triGeo, cols);
    this._make(HEX_COUNT, hexGeo, cols);

    // служебные объекты
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._v = new THREE.Vector3();
    this._c = new THREE.Color();

    // волны-рябь (следы «пуль») — набор расширяющихся колец
    this.ripples = [];
    this._ripplePool = [];
    for (let i = 0; i < 24; i++) {
      const g = new THREE.RingGeometry(0.9, 1.0, 40);
      const m = new THREE.MeshBasicMaterial({
        color: 0x00ff9d, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const ring = new THREE.Mesh(g, m);
      ring.visible = false;
      this._ripplePool.push(ring);
    }
  }

  _make(n, geo, cols) {
    for (let i = 0; i < n; i++) {
      const col = new THREE.Color(cols[i % cols.length]);
      this.state.push({
        mesh: null, inst: 0, // заполняется ниже
        pos: new THREE.Vector3(
          (Math.random() - 0.5) * FALL_AREA,
          6 + Math.random() * 12,
          (Math.random() - 0.5) * 4
        ),
        vel: new THREE.Vector3(0, -(0.5 + Math.random() * 1.2), 0),
        rot: new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI),
        spin: new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2),
        color: col,
        target: null,      // цель при сборке
        radius: 0.42 + Math.random() * 0.25,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  /** Привязывает состояние к конкретному InstancedMesh. */
  bind(offset, count, mesh) {
    for (let i = 0; i < count; i++) {
      this.state[offset + i].mesh = mesh;
      this.state[offset + i].inst = i;
      mesh.setColorAt(i, this.state[offset + i].color);
    }
    mesh.instanceColor.needsUpdate = true;
  }

  /** Возвращает оба меша (для добавления в сцену). */
  get meshes() { return [this.triMesh, this.hexMesh]; }

  get ripplesPool() { return this._ripplePool; }

  /** Сборка осколков в щит (круговая формация). */
  assemble() {
    this.assembled = true;
    const total = this.state.length;
    this.state.forEach((s, i) => {
      const ang = (i / total) * Math.PI * 2;
      const ring = 0.4 + 0.9 * Math.floor(i / 32);
      s.target = new THREE.Vector3(Math.cos(ang) * ring, Math.sin(ang) * ring, 0);
    });
  }

  /** Разборка: осколки разлетаются со случайным импульсом. */
  disassemble() {
    this.assembled = false;
    this.impulseForce = 1.0;
  }

  /** Взрывная волна. */
  impulse() {
    this.impulseForce = 1.6;
    this.state.forEach((s) => {
      const dir = s.pos.clone().normalize();
      if (dir.lengthSq() < 1e-4) dir.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      s.vel.copy(dir).multiplyScalar(2 + Math.random() * 3);
      s.spin.multiplyScalar(2.5);
    });
    this._spawnRipple(this._v.set(0, 0, 0), 0x00e5ff);
  }

  /** Рябь-«след пули» в точке p. */
  _spawnRipple(p, color) {
    const r = this._ripplePool.find((x) => !x.visible);
    if (!r) return;
    r.visible = true;
    r.position.copy(p);
    r.material.color.set(color || 0x00ff9d);
    r.material.opacity = 0.5;
    r.scale.setScalar(0.3);
    this.ripples.push({ mesh: r, life: 0 });
  }

  /** Главный апдейт (dt — реальный, timeScale — глобальное замедление). */
  update(dt, timeScale, cursor, time) {
    this.timeScale = timeScale;
    const ts = timeScale;
    const slow = ts < 0.12; // режим «Матрицы»

    this.state.forEach((s) => {
      if (this.assembled && s.target) {
        // плавно летим к цели и висим
        s.pos.lerp(s.target, Math.min(1, dt * 5));
        s.rot.x += dt * s.spin.x * 0.4;
        s.rot.y += dt * s.spin.y * 0.4;
      } else {
        // падение + импульс
        s.vel.y -= 0.0; // постоянное падение уже в vel
        if (this.impulseForce > 0.001) {
          s.pos.addScaledVector(s.vel, dt);
          this.impulseForce *= Math.max(0, 1 - dt * 1.2);
        } else {
          s.pos.y += s.vel.y * ts * dt;
          s.pos.x += Math.sin(time * 0.5 + s.phase) * 0.002;
        }
        // вращение (в замедлении — медленно)
        const spinFactor = slow ? 0.15 : 1.0;
        s.rot.x += dt * s.spin.x * spinFactor;
        s.rot.y += dt * s.spin.y * spinFactor;
        s.rot.z += dt * s.spin.z * spinFactor;

        // магнетизм к курсору в «Матрице»
        if (slow) {
          const d = s.pos.distanceTo(cursor);
          if (d < 3.0) {
            const pull = (1 - d / 3.0) * 4.0 * dt;
            s.pos.lerp(cursor, pull);
            // выпускаем рябь у близких осколков
            if (Math.random() < 0.03) this._spawnRipple(s.pos, 0x00ff9d);
          }
        }

        // перезапуск сверху
        if (s.pos.y < FALL_BOTTOM) {
          s.pos.y = 6 + Math.random() * 8;
          s.pos.x = (Math.random() - 0.5) * FALL_AREA;
        }
      }
    });

    // рябь: расширение + затухание
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life += dt;
      const k = r.life / 1.4;
      r.mesh.scale.setScalar(0.3 + k * 4.0);
      r.mesh.material.opacity = 0.5 * (1 - k);
      if (k >= 1) { r.mesh.visible = false; this.ripples.splice(i, 1); }
    }

    this._writeMatrices();
  }

  /** Записывает позиции/повороты в instanceMatrix. */
  _writeMatrices() {
    this.state.forEach((s) => {
      if (!s.mesh) return;
      this._q.setFromEuler(s.rot);
      this._m.compose(s.pos, this._q, this._v.setScalar(1));
      s.mesh.setMatrixAt(s.inst, this._m);
    });
    this.triMesh.instanceMatrix.needsUpdate = true;
    this.hexMesh.instanceMatrix.needsUpdate = true;
  }

  /** Переключение режима отображения. */
  setMode(mode) {
    this.mode = mode;
    const wire = mode === 'wireframe';
    this.triMat.wireframe = wire;
    this.hexMat.wireframe = wire;
    if (mode === 'xray') { this.triMat.opacity = 0.35; this.hexMat.opacity = 0.35; }
    else { this.triMat.opacity = 0.95; this.hexMat.opacity = 0.95; }
  }
}
