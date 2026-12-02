/* ============================================================
   DROOG.SIGNAL — shader_engine.js
   Все кастомные GLSL-материалы сцены:
     • PlasmaMaterial      — кипящее жидкое ядро (3D-искажение вершин);
     • NebulaMaterial      — 3200+ микрочастиц пыли с вихрем у курсора;
     • MatrixRainMaterial  — 3D-матричный дождь глифов (атлас, parallax);
     • MatrixThreadMaterial— вертикальные неоновые нити дождя;
     • GridMaterial        — бесконечная кибер-сетка пола/потолка
                             с бегущими импульсами и прогибом под курсор.
   Все шейдеры написаны на GLSL ES 1.00 (совместимо с WebGL1/2).
   ============================================================ */

import * as THREE from 'three';

/* ---------- Классический simplex-шум 3D (Эш) ---------- */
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
    vec4 p = permute(permute(permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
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

/* ============================================================
   ПЛАЗМА — кипящее жидкое ядро сингулярности
   ============================================================ */

const PLASMA_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uAmp;
  uniform float uIntensity;
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vView;
  ${NOISE_GLSL}
  void main() {
    vec3 pos = position;
    // Три октавы шума: крупные волны + мелкое кипение металла
    float n1 = snoise(pos * 1.55 + vec3(uTime * 0.38, 0.0, 0.0));
    float n2 = snoise(pos * 3.10 - vec3(0.0, uTime * 0.55, uTime * 0.2));
    float n3 = snoise(pos * 6.40 + vec3(uTime * 0.9, uTime * 0.4, 0.0));
    float d = n1 * 0.62 + n2 * 0.30 + n3 * 0.12;
    pos += normal * d * uAmp * (0.9 + uIntensity * 0.7);
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vPos = pos;
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const PLASMA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3  uColorA;
  uniform vec3  uColorB;
  uniform vec3  uColorC;
  uniform vec3  uColorD;
  uniform float uIntensity;
  uniform float uHover;
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vView;
  ${NOISE_GLSL}
  void main() {
    float n  = snoise(vPos * 2.10 + vec3(uTime * 0.45, 0.0, 0.0));
    float n2 = snoise(vPos * 4.60 - vec3(uTime * 0.70, uTime * 0.15, 0.0));
    float n3 = snoise(vPos * 1.05 + vec3(uTime * 0.20));

    vec3 col = mix(uColorA, uColorB, smoothstep(-0.8, 0.8, n));
    col = mix(col, uColorC, smoothstep(0.15, 1.0, n2));
    col = mix(col, uColorD, smoothstep(0.55, 1.0, n3 * 0.5 + 0.5) * 0.65);

    // «Жидкий хром»: прожилки, вспыхивающие по поверхности
    float veins = smoothstep(0.72, 0.98, abs(snoise(vPos * 8.0 + vec3(uTime * 1.1))));
    col += uColorC * veins * 0.35;

    // Френель — яркий неоновый обод
    float fres = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 2.6);
    col += uColorB * fres * (0.55 + uIntensity * 0.45);
    col += uColorD * fres * 0.12;

    // Наведение: «смена спектра» — ядро уходит в пурпур/золото
    col = mix(col, uColorB, uHover * 0.30);
    col += uColorD * uHover * 0.10;

    col *= (0.16 + uIntensity * 0.24);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Материал плазменного ядра сингулярности. */
export class PlasmaMaterial extends THREE.ShaderMaterial {
  constructor() {
    super({
      vertexShader: PLASMA_VERT,
      fragmentShader: PLASMA_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uAmp: { value: 0.24 },
        uIntensity: { value: 1.0 },
        uHover: { value: 0 },
        uColorA: { value: new THREE.Color('#00ffd5') },
        uColorB: { value: new THREE.Color('#ff2ec4') },
        uColorC: { value: new THREE.Color('#39ff88') },
        uColorD: { value: new THREE.Color('#ffc14d') },
      },
    });
  }
  setPalette([a, b, c, d]) {
    this.uniforms.uColorA.value.set(a);
    this.uniforms.uColorB.value.set(b);
    this.uniforms.uColorC.value.set(c);
    this.uniforms.uColorD.value.set(d);
  }
  update(t, intensity = 1) {
    this.uniforms.uTime.value = t;
    this.uniforms.uIntensity.value = intensity;
  }
  setHover(k) { this.uniforms.uHover.value = k; }
}

/* ============================================================
   НЕБУЛА / ПЫЛЬ — 3200+ микрочастиц с вихрем у курсора
   ============================================================ */

const NEBULA_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform float uWarp;
  uniform vec2  uPointer;
  attribute float aScale;
  attribute vec3  aRandom;
  attribute vec3  aColor;
  varying vec3 vColor;
  varying float vAlpha;
  ${NOISE_GLSL}
  void main() {
    vec3 pos = position;
    // Slow 3D turbulence
    float n = snoise(pos * 0.30 + vec3(uTime * 0.07));
    pos += aRandom * n * 1.4;

    // Vortex swirl: чем дальше от центра — тем сильнее закручивание
    float ang = (0.05 + aRandom.x * 0.12) * uTime;
    float s = sin(ang), c = cos(ang);
    pos.xz = mat2(c, -s, s, c) * pos.xz;

    // Параллакс от курсора
    pos.x += uPointer.x * 0.7 * (0.4 + aRandom.y);
    pos.y += uPointer.y * 0.5 * (0.4 + aRandom.z);

    // Гиперпрыжок: радиальное растяжение звёзд в световые полосы
    float rr = length(pos);
    if (rr > 0.001) pos += normalize(pos) * uWarp * rr * 1.6;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;

    float tw = 0.5 + 0.5 * snoise(pos * 1.4 + vec3(uTime * 0.35));
    gl_PointSize = uSize * aScale * uPixelRatio * (10.0 / max(2.0, -mv.z)) * (0.6 + 0.4 * tw);
    vColor = aColor;
    vAlpha = (0.18 + 0.6 * tw) * (1.0 + uWarp * 0.6);
  }
`;

const NEBULA_FRAG = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uTint;
  uniform float uTintAmt;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d);
    if (r > 0.5) discard;
    float a = pow(smoothstep(0.5, 0.0, r), 2.0);
    vec3 col = mix(vColor, vColor * uTint * 2.2, uTintAmt);
    gl_FragColor = vec4(col, a * vAlpha * uOpacity);
  }
`;

/** Материал фоновой пыли/небулы (на Points). */
export class NebulaMaterial extends THREE.ShaderMaterial {
  constructor() {
    super({
      vertexShader: NEBULA_VERT,
      fragmentShader: NEBULA_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uSize: { value: 5.5 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uOpacity: { value: 0.55 },
        uWarp: { value: 0 },
        uTint: { value: new THREE.Color('#ffffff') },
        uTintAmt: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  update(t, pointer) {
    this.uniforms.uTime.value = t;
    if (pointer) this.uniforms.uPointer.value.set(pointer.x, pointer.y);
  }
  setWarp(k) { this.uniforms.uWarp.value = k; }
  setTint(color, amt) {
    if (color) this.uniforms.uTint.value.copy(color);
    this.uniforms.uTintAmt.value = amt;
  }
}

/* ============================================================
   МАТРИЧНЫЙ ДОЖДЬ — 3D-глифы с атласом
   ============================================================ */

const MATRIX_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uTop;
  uniform float uHeight;
  uniform float uSize;
  uniform float uWarp;
  uniform vec2  uPointer;
  attribute float aSpeed;
  attribute float aOffset;
  attribute float aGlyph;
  attribute float aBright;
  varying float vGlyph;
  varying float vAlpha;
  void main() {
    float fall = mod(uTime * aSpeed + aOffset, uHeight);
    vec3 p = position;
    p.y = uTop - fall;

    // Параллакс по глубине: дальние слои двигаются медленнее/слабее
    float depthK = clamp((p.z + 52.0) / 60.0, 0.0, 1.0);
    p.x += uPointer.x * (0.6 + depthK * 4.0);
    p.y += uPointer.y * 0.8 * depthK;

    // Гиперпрыжок: радиальное вытягивание глифов в полосы
    float rr = length(p);
    if (rr > 0.001) p += normalize(p) * uWarp * rr * 0.8;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    gl_PointSize = uSize * (0.6 + aBright) * uPixelRatio * (240.0 / max(7.0, -mv.z));
    vGlyph = aGlyph;
    vAlpha = (0.16 + aBright * 0.5) * (0.30 + depthK * 0.75);
  }
`;

const MATRIX_FRAG = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vGlyph;
  varying float vAlpha;
  void main() {
    float idx = floor(vGlyph + 0.5);
    float cols = 8.0;
    vec2 cell = vec2(mod(idx, cols), floor(idx / cols));
    vec2 uv = vec2((cell.x + gl_PointCoord.x) / cols, 1.0 - (cell.y + gl_PointCoord.y) / cols);
    float a = texture2D(uAtlas, uv).a;
    if (a < 0.06) discard;
    gl_FragColor = vec4(uColor, a * vAlpha * uOpacity);
  }
`;

/** Материал 3D-матричного дождя (Points + атлас глифов). */
export class MatrixRainMaterial extends THREE.ShaderMaterial {
  constructor(atlas) {
    super({
      vertexShader: MATRIX_VERT,
      fragmentShader: MATRIX_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uTop: { value: 15.0 },
        uHeight: { value: 30.0 },
        uSize: { value: 0.62 },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uAtlas: { value: atlas },
        uColor: { value: new THREE.Color('#39ff88') },
        uOpacity: { value: 0.85 },
        uWarp: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  update(t, pointer) {
    this.uniforms.uTime.value = t;
    if (pointer) this.uniforms.uPointer.value.set(pointer.x, pointer.y);
  }
  setWarp(k) { this.uniforms.uWarp.value = k; }
}

const MATRIX_THREAD_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uTop;
  uniform float uHeight;
  uniform float uWarp;
  uniform vec2  uPointer;
  attribute float aSpeed;
  attribute float aOffset;
  attribute float aLen;
  varying float vAlpha;
  void main() {
    float fall = mod(uTime * aSpeed + aOffset, uHeight);
    vec3 p = position;
    p.y = uTop - fall - position.y * aLen;
    float depthK = clamp((p.z + 52.0) / 60.0, 0.0, 1.0);
    p.x += uPointer.x * (0.6 + depthK * 4.0);
    p.y += uPointer.y * 0.8 * depthK;
    float rr = length(p);
    if (rr > 0.001) p += normalize(p) * uWarp * rr * 0.8;
    vAlpha = (1.0 - position.y) * (0.06 + 0.26 * depthK);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const MATRIX_THREAD_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    gl_FragColor = vec4(uColor, vAlpha * uOpacity);
  }
`;

/** Материал вертикальных неоновых нитей дождя (LineSegments). */
export class MatrixThreadMaterial extends THREE.ShaderMaterial {
  constructor() {
    super({
      vertexShader: MATRIX_THREAD_VERT,
      fragmentShader: MATRIX_THREAD_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uTop: { value: 15.0 },
        uHeight: { value: 30.0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uColor: { value: new THREE.Color('#00e5ff') },
        uOpacity: { value: 0.55 },
        uWarp: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  update(t, pointer) {
    this.uniforms.uTime.value = t;
    if (pointer) this.uniforms.uPointer.value.set(pointer.x, pointer.y);
  }
  setWarp(k) { this.uniforms.uWarp.value = k; }
}

/* ============================================================
   КИБЕР-СЕТКА — пол/потолок с бегущими импульсами
   ============================================================ */

const GRID_VERT = /* glsl */ `
  uniform vec2 uCursor;
  varying vec2 vWorld;
  void main() {
    vec3 p = position;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vec2 wxz = wp.xz;
    float d = length(wxz - uCursor);
    // «Прогиб» под курсором: локальная ось Z после поворота меша = вертикаль
    p.z += -exp(-d * d * 0.018) * 1.8;
    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorld = world.xz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const GRID_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec2  uCursor;
  uniform vec3  uColorA;
  uniform vec3  uColorB;
  uniform float uOpacity;
  varying vec2 vWorld;

  float gridLine(vec2 p, float spacing, float w) {
    vec2 q = abs(fract(p / spacing - 0.5) - 0.5) * spacing;
    return 1.0 - smoothstep(0.0, w, min(q.x, q.y));
  }

  void main() {
    vec2 p = vWorld;
    float dist = length(p);
    float fade = smoothstep(78.0, 5.0, dist);

    float fine  = gridLine(p, 2.0, 0.055) * 0.55;
    float major = gridLine(p, 10.0, 0.12) * 0.95;
    float lines = max(fine, major);

    // Бегущие энергетические импульсы вдоль диагоналей
    float wave = sin((p.x + p.y) * 0.30 - uTime * 2.1);
    float pulse = pow(smoothstep(0.5, 1.0, wave * 0.5 + 0.5), 4.0);

    // Реакция на курсор: локальное свечение + рябь
    float d = length(p - uCursor);
    float near = exp(-d * d * 0.012);
    float ripple = smoothstep(0.0, 1.0, sin(d * 1.3 - uTime * 3.6) * 0.5 + 0.5);

    vec3 col = mix(uColorA, uColorB, major) * 0.9;
    col += uColorB * pulse * lines * 1.35;
    col += uColorA * near * (0.28 + ripple * 0.5);

    float a = (lines * 0.42 + pulse * lines * 0.5 + near * 0.24) * fade * uOpacity;
    gl_FragColor = vec4(col, a);
  }
`;

/** Материал неоновой кибер-сетки (плоскость пола/потолка). */
export class GridMaterial extends THREE.ShaderMaterial {
  constructor(colorA = '#00e5ff', colorB = '#ff2ec4') {
    super({
      vertexShader: GRID_VERT,
      fragmentShader: GRID_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uCursor: { value: new THREE.Vector2(0, 0) },
        uColorA: { value: new THREE.Color(colorA) },
        uColorB: { value: new THREE.Color(colorB) },
        uOpacity: { value: 0.5 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
  }
  update(t, cursorXZ) {
    this.uniforms.uTime.value = t;
    if (cursorXZ) this.uniforms.uCursor.value.set(cursorXZ.x, cursorXZ.z ?? cursorXZ.y);
  }
  setPalette(a, b) {
    this.uniforms.uColorA.value.set(a);
    this.uniforms.uColorB.value.set(b);
  }
}

/* ============================================================
   ГЕОМЕТРИЯ ОСКОЛКОВ ПАЗЛА
   ============================================================ */

/** Треугольная пластина. */
export function makeTriangleGeometry(r = 0.42) {
  return new THREE.CircleGeometry(r, 3);
}
/** Гексагональная пластина. */
export function makeHexGeometry(r = 0.42) {
  return new THREE.CircleGeometry(r, 6);
}
/** Кристаллическая пластина (сплюснутый октаэдр). */
export function makeCrystalGeometry(r = 0.42) {
  const g = new THREE.OctahedronGeometry(r, 0);
  g.scale(1.0, 0.32, 1.0);
  return g;
}

/* ============================================================
   АТЛАС ГЛИФОВ ДЛЯ МАТРИЧНОГО ДОЖДЯ (8×8 клеток)
   ============================================================ */

export function makeGlyphAtlas() {
  const size = 512;
  const cols = 8;
  const cell = size / cols;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const glyphs =
    'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン' +
    '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ<>[]{}/\\|=+*#$%&@!?';
  for (let i = 0; i < cols * cols; i++) {
    const x = (i % cols) * cell;
    const y = Math.floor(i / cols) * cell;
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.floor(cell * 0.76)}px "JetBrains Mono", "MS Gothic", "Consolas", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyphs[i % glyphs.length], x + cell / 2, y + cell / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/* ============================================================
   ВИХРЬ ЭНЕРГЕТИЧЕСКИХ ИСКР (GPU) — 2500+ частиц по силовым
   линиям магнитного поля (curl-like toroidal flow) со шлейфами.
   ============================================================ */

const VORTEX_VERT = /* glsl */ `
  uniform float uTime;
  uniform vec3  uCursor;
  uniform float uPull;   // 0..1 — сила чёрной дыры
  uniform float uWarp;   // 0..1 — гиперпрыжок
  attribute vec3  aSeed;
  attribute float aSpeed;
  attribute float aRadius;
  attribute float aTail; // 0 = голова, 1 = хвост
  attribute vec3  aColor;
  varying vec3 vColor;
  varying float vAlpha;
  ${NOISE_GLSL}
  void main() {
    // Тороидальное магнитное поле вокруг ядра + poloidal-колебания
    float ang = aSeed.x * 6.2831 + uTime * aSpeed;
    float rad = aRadius + snoise(aSeed * 2.0 + vec3(uTime * 0.2)) * 0.35;
    vec3 pos = vec3(
      cos(ang) * rad,
      sin(ang * 1.7 + aSeed.z * 6.2831) * 0.85,
      sin(ang) * rad
    );
    pos *= 1.0 + 0.15 * sin(uTime * 0.6 + aSeed.y * 6.2831);

    // Хвост тянется против тангенциальной скорости
    vec3 tangent = normalize(vec3(-sin(ang), cos(ang * 1.7) * 0.4, cos(ang)));
    pos -= tangent * aTail * (0.06 + aSpeed * 0.10);

    // Чёрная дыра: гравитационное притяжение + спиральное закручивание
    vec3 toC = uCursor - pos;
    float dist = length(toC);
    float fall = 1.0 / (1.0 + dist * dist * 0.22);
    vec3 radial = normalize(toC + vec3(0.0001));
    vec3 swirl = normalize(vec3(-toC.z, toC.x, toC.y));
    pos += (radial + swirl * 0.85) * fall * uPull * 3.4;

    // Гиперпрыжок
    float rr = length(pos);
    if (rr > 0.001) pos += normalize(pos) * uWarp * rr * 1.2;

    // Цвет по «температуре» (скорость) и расстоянию до ядра
    vColor = mix(aColor, vec3(1.0), clamp(aSpeed * 0.7, 0.0, 1.0));
    vColor = mix(vColor, vec3(0.9, 0.35, 1.0), clamp((aSpeed - 0.55) * 2.0, 0.0, 1.0));
    vAlpha = (1.0 - aTail * 0.6) * (0.35 + aSpeed * 0.6);

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const VORTEX_FRAG = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uTint;
  uniform float uTintAmt;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 col = mix(vColor, vColor * uTint * 2.4, uTintAmt);
    gl_FragColor = vec4(col, vAlpha * uOpacity);
  }
`;

/** Плотный рой искр на LineSegments (голова+хвост у каждой частицы). */
export class VortexParticleMaterial extends THREE.ShaderMaterial {
  constructor() {
    super({
      vertexShader: VORTEX_VERT,
      fragmentShader: VORTEX_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uCursor: { value: new THREE.Vector3(0, 0, 0) },
        uPull: { value: 0 },
        uWarp: { value: 0 },
        uOpacity: { value: 0.7 },
        uTint: { value: new THREE.Color('#ffffff') },
        uTintAmt: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  update(t, cursor, pull, warp, tint, tintAmt) {
    this.uniforms.uTime.value = t;
    if (cursor) this.uniforms.uCursor.value.copy(cursor);
    this.uniforms.uPull.value = pull || 0;
    this.uniforms.uWarp.value = warp || 0;
    if (tint) this.uniforms.uTint.value.copy(tint);
    this.uniforms.uTintAmt.value = tintAmt || 0;
  }
}

/* ============================================================
   АККРЕЦИОННЫЙ ДИСК ЧЁРНОЙ ДЫРЫ
   ============================================================ */

const DISK_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const DISK_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float ang = atan(p.y, p.x);

    float swirl = sin(ang * 5.0 - uTime * 4.0 + r * 14.0);
    float band = sin(ang * 12.0 - uTime * 7.0 + r * 20.0);
    float doppler = 0.6 + 0.4 * cos(ang - uTime * 1.5);
    float photon = 1.0 - smoothstep(0.10, 0.34, r);
    float temp = 1.0 - smoothstep(0.0, 0.8, r);

    vec3 col = mix(uColorA, uColorB, r);
    col += vec3(1.0, 0.8, 0.4) * pow(smoothstep(0.4, 1.0, swirl * 0.5 + 0.5), 2.0) * temp * 1.6 * doppler;
    col += vec3(1.0, 0.95, 0.75) * photon * 1.8;
    col += vec3(1.0, 0.6, 0.3) * band * 0.25;

    float a = smoothstep(0.0, 0.06, r) * (1.0 - smoothstep(0.86, 1.0, r));
    gl_FragColor = vec4(col, a * 0.95);
  }
`;

/** Горячий аккреционный диск (RingGeometry, биллбордится к камере). */
export class BlackHoleDiskMaterial extends THREE.ShaderMaterial {
  constructor() {
    super({
      vertexShader: DISK_VERT,
      fragmentShader: DISK_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color('#ff7a2c') },
        uColorB: { value: new THREE.Color('#ff2ec4') },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
  }
  update(t) { this.uniforms.uTime.value = t; }
}

/* ============================================================
   ГОЛОГРАФИЧЕСКИЙ СКАН-СФЕРА (френелевская оболочка)
   ============================================================ */

const SCAN_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const SCAN_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float fres = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 3.0);
    float scan = 0.55 + 0.45 * sin(vNormal.y * 22.0 - uTime * 8.0);
    float a = fres * scan * uOpacity;
    gl_FragColor = vec4(uColor, a);
  }
`;

/** Объёмная сканирующая сфера-оболочка. */
export class ScanWaveMaterial extends THREE.ShaderMaterial {
  constructor(color = '#00e5ff') {
    super({
      vertexShader: SCAN_VERT,
      fragmentShader: SCAN_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: 1.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  update(t, opacity = 1) {
    this.uniforms.uTime.value = t;
    this.uniforms.uOpacity.value = opacity;
  }
}

/* ============================================================
   ПОСТОБРАБОТКА: РАДИАЛЬНОЕ РАЗМЫТИЕ + ГРАВИТАЦИОННАЯ ЛИНЗА
   (fullscreen-quad шейдеры для ShaderPass)
   ============================================================ */

export const RadialBlurShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAmount: { value: 0.0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAmount;
    uniform vec2 uCenter;
    varying vec2 vUv;
    void main() {
      vec2 dir = vUv - uCenter;
      vec3 col = vec3(0.0);
      float samples = 10.0;
      for (int i = 0; i < 10; i++) {
        float f = (float(i) / (samples - 1.0)) * 2.0 - 1.0;
        vec2 off = dir * f * uAmount;
        col += texture2D(tDiffuse, vUv + off).rgb;
      }
      col /= samples;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export const GravLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uStrength: { value: 0.0 },
    uRadius: { value: 0.35 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uCenter;
    uniform float uStrength;
    uniform float uRadius;
    varying vec2 vUv;
    void main() {
      vec2 d = vUv - uCenter;
      float r = length(d);
      float fall = 1.0 - smoothstep(0.0, uRadius, r);
      vec2 off = d * uStrength * fall;
      vec3 col = texture2D(tDiffuse, vUv + off).rgb;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export const ScanTintShader = {
  uniforms: {
    tDiffuse: { value: null },
    uColor: { value: new THREE.Color('#00ff88') },
    uAmount: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uColor;
    uniform float uAmount;
    varying vec2 vUv;
    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, col * uColor * 1.9, uAmount * 0.72);
      col = mix(col, uColor * l * 1.7, uAmount * 0.28);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
