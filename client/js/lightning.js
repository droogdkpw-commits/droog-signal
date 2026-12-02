/* ============================================================
   DROOG.SIGNAL — lightning.js (v3)
   Электрические разряды: рваные молнии между ядром и дронами/
   кольцами, с фликером и аддитивным свечением.
   ============================================================ */

import * as THREE from 'three';

const MAX_SEG = 16;
const POOL = 9;
const PALETTE = [0x00e5ff, 0x39ff88, 0xff2ec4, 0x7b5cff, 0xffb300, 0xffffff];

export class LightningField {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'lightning';
    scene.add(this.group);

    this.pool = [];
    for (let i = 0; i < POOL; i++) {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array((MAX_SEG + 1) * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
      const mat = new THREE.LineBasicMaterial({
        color: PALETTE[i % PALETTE.length],
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      line.visible = false;
      this.group.add(line);
      this.pool.push({
        line,
        mat,
        life: 0,
        max: 0.3,
        a: new THREE.Vector3(),
        b: new THREE.Vector3(),
        base: [],
        color: PALETTE[i % PALETTE.length],
      });
    }

    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
  }

  /** Выпустить молнию из from в to (world). color — hex int или строка. */
  strike(from, to, color) {
    const p = this.pool.find((x) => !x.line.visible) || this.pool[0];
    p.a.copy(from || this._tmpA.set(0, 0, 0));
    p.b.copy(to || this._tmpB.set(1.2, 0.6, 0));
    if (color) p.mat.color.set(color);
    p.life = 0;
    p.max = 0.22 + Math.random() * 0.22;
    p.line.visible = true;
    p.base.length = 0;
    for (let i = 0; i <= MAX_SEG; i++) {
      const k = i / MAX_SEG;
      p.base.push([
        p.a.x + (p.b.x - p.a.x) * k,
        p.a.y + (p.b.y - p.a.y) * k,
        p.a.z + (p.b.z - p.a.z) * k,
      ]);
    }
  }

  /** Шквал молний: from → набор точек (относительно центра). */
  storm(origin, points, color) {
    if (!points || !points.length) return;
    points.forEach((pt) => {
      if (Math.random() < 0.75) this.strike(origin, pt, color);
    });
  }

  update(dt) {
    for (const p of this.pool) {
      if (!p.line.visible) continue;
      p.life += dt;
      if (p.life >= p.max) {
        p.line.visible = false;
        p.mat.opacity = 0;
        continue;
      }
      const k = p.life / p.max;
      p.mat.opacity = (1 - k) * 0.95;

      const arr = p.line.geometry.attributes.position.array;
      for (let i = 0; i < p.base.length; i++) {
        const along = p.base.length > 1 ? i / (p.base.length - 1) : 0;
        const jitter = (1 - Math.abs(along - 0.5) * 2) * 0.34;
        arr[i * 3 + 0] = p.base[i][0] + (Math.random() - 0.5) * jitter;
        arr[i * 3 + 1] = p.base[i][1] + (Math.random() - 0.5) * jitter;
        arr[i * 3 + 2] = p.base[i][2] + (Math.random() - 0.5) * jitter;
      }
      p.line.geometry.attributes.position.needsUpdate = true;
    }
  }
}
