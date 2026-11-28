/* ============================================================
   DROOG.SIGNAL — effects.js
   Новые GPU-эффекты «god-tier» уровня:
     • VortexField  — 2500+ энергетических искр по силовым линиям
                      магнитного поля (curl-like flow) со шлейфами;
     • BlackHole    — сингулярность по зажатию ЛКМ: горизонт событий
                      + горячий аккреционный диск + гравитационный pull;
     • ScanWave     — объёмная голографическая сфера-сканер.
   ============================================================ */

import * as THREE from 'three';
import {
  VortexParticleMaterial,
  BlackHoleDiskMaterial,
  ScanWaveMaterial,
} from './shader_engine.js';

const VORTEX_COUNT = 2500;

export class VortexField {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'vortex';
    scene.add(this.group);

    this.material = new VortexParticleMaterial();

    const pos = new Float32Array(VORTEX_COUNT * 2 * 3);
    const seed = new Float32Array(VORTEX_COUNT * 2 * 3);
    const speed = new Float32Array(VORTEX_COUNT * 2);
    const radius = new Float32Array(VORTEX_COUNT * 2);
    const tail = new Float32Array(VORTEX_COUNT * 2);
    const color = new Float32Array(VORTEX_COUNT * 2 * 3);

    const palette = [
      new THREE.Color('#00e5ff'),
      new THREE.Color('#39ff88'),
      new THREE.Color('#ff2ec4'),
      new THREE.Color('#ffb300'),
    ];
    const c = new THREE.Color();

    for (let i = 0; i < VORTEX_COUNT; i++) {
      const sx = Math.random();
      const sy = Math.random();
      const sz = Math.random();
      const sp = 0.5 + Math.random() * 1.4;
      const rd = 1.6 + Math.random() * 3.8;
      c.copy(palette[(Math.random() * palette.length) | 0]);
      for (let v = 0; v < 2; v++) {
        const k = i * 2 + v;
        pos[k * 3 + 0] = (Math.random() - 0.5) * 6;
        pos[k * 3 + 1] = (Math.random() - 0.5) * 3;
        pos[k * 3 + 2] = (Math.random() - 0.5) * 6;
        seed[k * 3 + 0] = sx;
        seed[k * 3 + 1] = sy;
        seed[k * 3 + 2] = sz;
        speed[k] = sp;
        radius[k] = rd;
        tail[k] = v;
        color[k * 3 + 0] = c.r;
        color[k * 3 + 1] = c.g;
        color[k * 3 + 2] = c.b;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
    geo.setAttribute('aRadius', new THREE.BufferAttribute(radius, 1));
    geo.setAttribute('aTail', new THREE.BufferAttribute(tail, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3));

    this.lines = new THREE.LineSegments(geo, this.material);
    this.lines.frustumCulled = false;
    this.group.add(this.lines);
  }

  update(t, cursor, pull, warp, tint, tintAmt) {
    this.material.update(t, cursor, pull, warp, tint, tintAmt);
  }
}

export class BlackHole {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'blackhole';
    scene.add(this.group);

    this.core = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 32, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000 }),
    );

    this.diskMat = new BlackHoleDiskMaterial();
    this.disk = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.82, 80, 1), this.diskMat);

    this.group.add(this.core, this.disk);
    this.group.visible = false;

    this.active = false;
    this.pull = 0;
    this.position = new THREE.Vector3();
  }

  show(p) {
    this.group.visible = true;
    this.active = true;
    this.position.copy(p);
    this.group.position.copy(p);
  }

  hide() {
    this.group.visible = false;
    this.active = false;
    this.pull = 0;
  }

  update(t, camera, dt, targetPull) {
    if (!this.active) return;
    this.pull += (targetPull - this.pull) * Math.min(1, dt * 7);
    this.diskMat.update(t);
    // Аккреционный диск всегда смотрит на камеру и вращается
    this.disk.quaternion.copy(camera.quaternion);
    this.disk.rotation.z += dt * 2.6;
    const s = 1.0 + this.pull * 0.65 + Math.sin(t * 4.2) * 0.05;
    this.group.scale.setScalar(s);
  }
}

export class ScanWave {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'scanwave';
    scene.add(this.group);

    this.waves = [];
    for (let i = 0; i < 4; i++) {
      const mat = new ScanWaveMaterial('#00e5ff');
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.waves.push({ mesh, mat, life: 0, max: 1.6 });
    }
    this._v = new THREE.Vector3();
  }

  trigger(origin, color) {
    const w = this.waves.find((x) => !x.mesh.visible) || this.waves[0];
    w.mesh.visible = true;
    w.mesh.position.copy(origin || this._v.set(0, 0, 0));
    if (color) w.mat.uniforms.uColor.value.set(color);
    w.life = 0;
    w.max = 1.5 + Math.random() * 0.4;
  }

  update(t, dt) {
    for (let i = 0; i < this.waves.length; i++) {
      const w = this.waves[i];
      if (!w.mesh.visible) continue;
      w.life += dt;
      const k = w.life / w.max;
      if (k >= 1) { w.mesh.visible = false; continue; }
      const s = 0.3 + k * 16.0;
      w.mesh.scale.setScalar(s);
      w.mat.update(t, (1 - k) * 0.6);
    }
  }
}
