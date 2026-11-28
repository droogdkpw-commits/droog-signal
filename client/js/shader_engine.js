/* ============================================================
   DROOG.SIGNAL — shader_engine.js
   Все кастомные GLSL-материалы: плазма (ядро), небула (фон),
   а также геометрия осколков пазла. Комментарии на русском.
   ============================================================ */

import * as THREE from 'three';

/* Классический simplex-шум 3D (Эш) — используется в ядре и небуле */
export const NOISE_GLSL = /* glsl */ `
  vec3 mod289(vec3 x){return x - floor(x * (1.0/289.0)) * 289.0;}
  vec4 mod289(vec4 x){return x - floor(x * (1.0/289.0)) * 289.0;}
  vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
  vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}
  float snoise(vec3 v){
    const vec2 C = vec2(1.0/6.0, 1.0/3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0))
      + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0)*2.0 + 1.0;
    vec4 s1 = floor(b1)*2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }
`;

/* ---------- ПЛАЗМА: кипящее жидкое ядро с искажением вершин ---------- */
const PLASMA_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uAmp;
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vView;
  ${NOISE_GLSL}
  void main() {
    vec3 pos = position;
    // Двухоктавный шум смещает вершины по нормали — «кипение» металла
    float n  = snoise(pos * 1.7 + uTime * 0.35);
    float n2 = snoise(pos * 3.3 - uTime * 0.55);
    pos += normal * (n * 0.65 + n2 * 0.35) * uAmp;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vPos = pos;
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const PLASMA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vView;
  ${NOISE_GLSL}
  void main() {
    float n  = snoise(vPos * 2.0 + uTime * 0.4);
    float n2 = snoise(vPos * 4.6 - uTime * 0.6);
    vec3 col = mix(uColorA, uColorB, smoothstep(-0.7, 0.7, n));
    col = mix(col, uColorC, smoothstep(0.1, 1.0, n2));
    // Френель — яркое свечение по краям
    float fres = pow(1.0 - max(dot(normalize(vNormal), vView), 0.0), 2.6);
    col += uColorB * fres * 1.8;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Материал плазменного ядра. */
export class PlasmaMaterial extends THREE.ShaderMaterial {
  constructor() {
    super({
      vertexShader: PLASMA_VERT,
      fragmentShader: PLASMA_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uAmp: { value: 0.22 },
        uColorA: { value: new THREE.Color('#00ff9d') },
        uColorB: { value: new THREE.Color('#ff2ec4') },
        uColorC: { value: new THREE.Color('#00e5ff') },
      },
    });
  }
  setPalette([a, b, c]) {
    this.uniforms.uColorA.value.set(a);
    this.uniforms.uColorB.value.set(b);
    this.uniforms.uColorC.value.set(c);
  }
  update(t) { this.uniforms.uTime.value = t; }
}

/* ---------- НЕБУЛА: фон из мерцающих частиц ---------- */
const NEBULA_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  attribute float aScale;
  attribute vec3 aRandom;
  varying vec3 vColor;
  varying float vAlpha;
  ${NOISE_GLSL}
  void main() {
    vec3 pos = position;
    pos += aRandom * 1.5 * snoise(position * 0.8 + vec3(uTime*0.2)) * 0.35;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.6 + 0.4 * snoise(position * 2.0 + uTime * 0.5);
    gl_PointSize = uSize * aScale * uPixelRatio * (12.0 / -mv.z) * tw;
    vColor = color;
    vAlpha = 0.3 + 0.7 * tw;
  }
`;
const NEBULA_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = pow(smoothstep(0.5, 0.0, d), 2.0);
    gl_FragColor = vec4(vColor, a * vAlpha);
  }
`;

/** Материал фоновой небулы (на Points). */
export class NebulaMaterial extends THREE.ShaderMaterial {
  constructor() {
    super({
      vertexShader: NEBULA_VERT,
      fragmentShader: NEBULA_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uSize: { value: 26.0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  update(t) { this.uniforms.uTime.value = t; }
}

/* ---------- Осколки пазла: плоские пластины ---------- */
/** Треугольная пластина. */
export function makeTriangleGeometry(r = 0.42) {
  return new THREE.CircleGeometry(r, 3);
}
/** Гексагональная пластина. */
export function makeHexGeometry(r = 0.42) {
  return new THREE.CircleGeometry(r, 6);
}
