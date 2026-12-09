import * as THREE from './vendor/three.module.min.js';
import { SHARDS_ATLAS } from './assets/shards-data.js';

/**
 * Notre-Dame de Paris — Official Website Revamp with HTML-in-Canvas Stained Glass
 * -------------------------------------------------------------------------------
 * - Preserves the authentic layout, color palette, sections, calendar, and editorial
 *   content of notredamedeparis.fr/en/.
 * - Renders all 4 full-width homepage bands directly onto 2,040 watertight 3D beveled
 *   Notre-Dame stained-glass shards (West Façade & Rose, Crown of Thorns Reliquary,
 *   Grand Organ & Bourdon Emmanuel, Gothic Spire & Buttresses) via HTML-in-Canvas
 *   (`gl.texElementSubImage2D` + `canvas.updateElementGeometry`).
 * - Transfers the interactive stained-glass effects from Stained Glass Odyssey:
 *   per-shard cursor tilting/sinking, concentric ripple waves, and scroll-driven
 *   crossover shattering & recombination to opposite sides.
 */

const siteChrome = document.getElementById('site-chrome');
const stageViewport = document.getElementById('stage-viewport');
const canvas = document.getElementById('stained-glass-canvas');
const hicModePill = document.getElementById('hic-mode-pill');
const kineticModeBtn = document.getElementById('kinetic-mode-btn');
const seamsToggleBtn = document.getElementById('seams-toggle-btn');
const svgInspectLink = document.getElementById('svg-inspect-link');
const footerShardReadout = document.getElementById('footer-shard-readout');

const stepPills = Array.from(document.querySelectorAll('.step-pill'));
const allBandElements = Array.from(document.querySelectorAll('.hic-page-band'));

// ============================================================================
// 1. WINDOW METADATA, BAND GEOMETRY & CHROME HEIGHT SYNC
// ============================================================================

const IMAGE_W = 1840;
const IMAGE_H = 1040;
const WORLD_W = 18.4;
const WORLD_H = 10.4;
const HALF_THICK = 0.055;

const BAND_CSS_W = 1320;
const BAND_CSS_H = 746;

// Full-width band mapped onto the 18.4 x 10.4 stained-glass plane.
// Width 17.20 / Height 9.72 = 1.7695 (exact match to 1320 / 746 = 1.7694).
const BAND_UI_RECT = {
  xMin: -8.6,
  xMax: 8.6,
  yMin: -4.86,
  yMax: 4.86
};

const WINDOWS_META = [
  {
    index: 0,
    key: 'facade',
    label: '1. Welcome',
    textureUrl: './assets/window-facade.jpg',
    svgUrl: './assets/facade-shards.svg',
    shardCount: SHARDS_ATLAS.facade.shardCount,
    accentHex: '#2e3192',
    sunColor: new THREE.Color(0xfff1d6),
    rimColor: new THREE.Color(0xf6c453),
    heroMode: 1.0
  },
  {
    index: 1,
    key: 'relics',
    label: '2. Visit',
    textureUrl: './assets/window-relics.jpg',
    svgUrl: './assets/relics-shards.svg',
    shardCount: SHARDS_ATLAS.relics.shardCount,
    accentHex: '#00aeef',
    sunColor: new THREE.Color(0xffe6d1),
    rimColor: new THREE.Color(0xf43f5e),
    heroMode: 0.0
  },
  {
    index: 2,
    key: 'organ',
    label: '3. Schedule',
    textureUrl: './assets/window-organ.jpg',
    svgUrl: './assets/organ-shards.svg',
    shardCount: SHARDS_ATLAS.organ.shardCount,
    accentHex: '#64b9d9',
    sunColor: new THREE.Color(0xe6f5ff),
    rimColor: new THREE.Color(0x38bdf8),
    heroMode: 0.0
  },
  {
    index: 3,
    key: 'architecture',
    label: '4. Shop & News',
    textureUrl: './assets/window-architecture.jpg',
    svgUrl: './assets/architecture-shards.svg',
    shardCount: SHARDS_ATLAS.architecture.shardCount,
    accentHex: '#c79a4b',
    sunColor: new THREE.Color(0xfff4d4),
    rimColor: new THREE.Color(0x34d399),
    heroMode: 0.0
  }
];

const MAX_BAND_INDEX = WINDOWS_META.length - 1;

function syncChromeHeight() {
  const h = siteChrome ? Math.ceil(siteChrome.getBoundingClientRect().height) : 96;
  document.documentElement.style.setProperty('--chrome-h', `${h}px`);
}
syncChromeHeight();

if (siteChrome && typeof ResizeObserver !== 'undefined') {
  const chromeObserver = new ResizeObserver(() => {
    syncChromeHeight();
  });
  chromeObserver.observe(siteChrome);
}

// ============================================================================
// 2. THREE.JS RENDERER, SCENE, CAMERA & HTML-IN-CANVAS FEATURE DETECTION
// ============================================================================

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false
});
renderer.outputColorSpace = THREE.SRGBColorSpace;

const gl = renderer.getContext();

// Feature detect native HTML-in-Canvas API (`texElementSubImage2D` + `updateElementGeometry`)
const supportsNativeHIC =
  ('content' in HTMLCanvasElement.prototype ||
    'layoutSubtree' in HTMLCanvasElement.prototype ||
    typeof canvas.updateElementGeometry === 'function') &&
  typeof gl?.texElementSubImage2D === 'function';

if (!supportsNativeHIC) {
  const fallbackLayer = document.createElement('div');
  fallbackLayer.id = 'hic-fallback-layer';
  fallbackLayer.className = 'hic-fallback-layer';
  stageViewport.insertBefore(fallbackLayer, canvas.nextSibling);
  allBandElements.forEach((bandEl) => {
    fallbackLayer.appendChild(bandEl);
  });
  if (hicModePill) {
    hicModePill.textContent = '3D Glass Texture Sync';
  }
} else if (hicModePill) {
  hicModePill.textContent = 'Native HTML-in-Canvas Active';
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1024);

const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 120);

function updateCameraFraming(cssW, cssH) {
  const w = Math.max(1, cssW);
  const h = Math.max(1, cssH);
  const aspect = w / h;
  camera.aspect = aspect;

  // Frame the 17.20 x 9.72 full-width homepage band cleanly with a cathedral glass border
  // while keeping the 18.4 x 10.4 window full-bleed across desktop viewports.
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  const zForHeight = 5.02 / tanHalfFov;
  const zForWidth = 8.92 / (tanHalfFov * Math.max(0.55, aspect));
  camera.position.set(0, 0, Math.max(zForHeight, zForWidth));
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

let lastCanvasCssW = stageViewport.clientWidth || window.innerWidth;
let lastCanvasCssH = stageViewport.clientHeight || Math.max(400, window.innerHeight - 96);

function applyCanvasPixelSize(cssW, cssH, devW, devH) {
  const safeCssW = Math.max(1, Math.round(cssW));
  const safeCssH = Math.max(1, Math.round(cssH));
  const safeDevW = Math.max(1, Math.round(devW));
  const safeDevH = Math.max(1, Math.round(devH));

  lastCanvasCssW = safeCssW;
  lastCanvasCssH = safeCssH;

  const effectiveDpr = Math.min(2, safeDevW / safeCssW);
  renderer.setPixelRatio(effectiveDpr);
  renderer.setSize(safeCssW, safeCssH, false);
  updateCameraFraming(safeCssW, safeCssH);
}

applyCanvasPixelSize(
  lastCanvasCssW,
  lastCanvasCssH,
  Math.round(lastCanvasCssW * (window.devicePixelRatio || 1)),
  Math.round(lastCanvasCssH * (window.devicePixelRatio || 1))
);

// Subtle backlit cathedral stained-glass ambient backdrop (prevents dark pillarboxes on ultrawide screens)
function createAmbientBackdrop() {
  const geo = new THREE.PlaneGeometry(34, 19.2);
  const placeholder = new THREE.DataTexture(new Uint8Array([11, 16, 36, 255]), 1, 1, THREE.RGBAFormat);
  placeholder.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: {
      uTexA: { value: placeholder },
      uTexB: { value: placeholder },
      uMix: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTexA;
      uniform sampler2D uTexB;
      uniform float uMix;
      varying vec2 vUv;
      vec3 sampleSoft(sampler2D tex, vec2 uv) {
        vec2 o = vec2(0.012, 0.018);
        vec3 c = texture2D(tex, uv).rgb * 0.28;
        c += texture2D(tex, clamp(uv + vec2( o.x,  o.y), 0.01, 0.99)).rgb * 0.18;
        c += texture2D(tex, clamp(uv + vec2(-o.x,  o.y), 0.01, 0.99)).rgb * 0.18;
        c += texture2D(tex, clamp(uv + vec2( o.x, -o.y), 0.01, 0.99)).rgb * 0.18;
        c += texture2D(tex, clamp(uv + vec2(-o.x, -o.y), 0.01, 0.99)).rgb * 0.18;
        return c;
      }
      void main() {
        vec3 col = mix(sampleSoft(uTexA, vUv), sampleSoft(uTexB, vUv), uMix);
        float vig = 1.0 - 0.52 * dot((vUv - 0.5) * 1.4, (vUv - 0.5) * 1.4);
        gl_FragColor = vec4(col * 0.42 * clamp(vig, 0.35, 1.0) + vec3(0.025, 0.032, 0.075), 1.0);
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0, -2.8);
  scene.add(mesh);
  return mat;
}
const ambientBackdropMat = createAmbientBackdrop();

// Subtle sunlit cathedral dust motes floating in front of & behind the stained glass
function createCathedralDust() {
  const count = 190;
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 24;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 14;
    pos[i * 3 + 2] = (Math.random() - 0.35) * 8;
    seed[i] = Math.random() * 100;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uTint: { value: new THREE.Color(0xfff1d6) }
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y += mod(uTime * 0.15 + aSeed, 14.0) - 7.0;
        p.x += sin(uTime * 0.38 + aSeed * 1.7) * 0.28;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(22.0 / max(1.0, -mv.z), 1.4, 4.4);
        vAlpha = 0.16 + 0.16 * sin(uTime * 1.4 + aSeed * 3.1);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r = length(d);
        if (r > 0.5) discard;
        float glow = smoothstep(0.5, 0.05, r);
        gl_FragColor = vec4(uTint, glow * vAlpha);
      }
    `
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  return mat;
}
const dustMaterial = createCathedralDust();

// ============================================================================
// 3. BUILD 3D EXTRUDED BEVELED GLASS SHARD GEOMETRY FROM WATERTIGHT ATLAS
// ============================================================================

function seededHash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function pxToWorldX(px) {
  return (px / IMAGE_W - 0.5) * WORLD_W;
}
function pxToWorldY(py) {
  return (0.5 - py / IMAGE_H) * WORLD_H;
}

function buildExtrudedWindowGeometry(atlasEntry, windowIdx) {
  const shards = atlasEntry.shards;
  const positions = [];
  const normals = [];
  const uvs = [];
  const centers = [];
  const seeds = [];
  const partTypes = []; // 0 = front/back glass, 1 = 3D extruded wall, 2 = front bevel lip

  const pushVertex = (x, y, z, nx, ny, nz, u, v, cx, cy, s0, s1, s2, s3, part) => {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    uvs.push(u, v);
    centers.push(cx, cy);
    seeds.push(s0, s1, s2, s3);
    partTypes.push(part);
  };

  for (let sIdx = 0; sIdx < shards.length; sIdx++) {
    const sh = shards[sIdx];
    if (!sh.p || sh.p.length < 3) continue;

    const rawOuter = sh.p.map((pt) => new THREE.Vector2(pxToWorldX(pt[0]), pxToWorldY(pt[1])));
    if (THREE.ShapeUtils.isClockWise(rawOuter)) {
      rawOuter.reverse();
    }

    const holesVec2 = [];
    if (sh.h && sh.h.length > 0) {
      for (const hPts of sh.h) {
        if (hPts.length < 3) continue;
        const hv = hPts.map((pt) => new THREE.Vector2(pxToWorldX(pt[0]), pxToWorldY(pt[1])));
        if (!THREE.ShapeUtils.isClockWise(hv)) {
          hv.reverse();
        }
        holesVec2.push(hv);
      }
    }

    const tris = THREE.ShapeUtils.triangulateShape(rawOuter, holesVec2);
    if (!tris || tris.length === 0) continue;

    const allPts = [...rawOuter];
    for (const hv of holesVec2) {
      allPts.push(...hv);
    }

    const cx = pxToWorldX(sh.c[0]);
    const cy = pxToWorldY(sh.c[1]);

    const baseSeed = windowIdx * 4099 + sIdx * 17 + 5;
    const randPhase = seededHash(baseSeed);
    const speedMul = 0.55 + seededHash(baseSeed + 1) * 0.95;
    const rotAngle = seededHash(baseSeed + 2) * Math.PI * 2;
    const splitBias = Math.sin(cy * 1.45 + randPhase * 2.2) * 0.42;
    // Left shards shatter across to the RIGHT (+1), right shards across to the LEFT (-1)
    const outDirX = cx < splitBias ? 1.0 : -1.0;

    for (let t = 0; t < tris.length; t++) {
      const [i0, i1, i2] = tris[t];
      const p0 = allPts[i0];
      const p1 = allPts[i1];
      const p2 = allPts[i2];

      const u0 = p0.x / WORLD_W + 0.5;
      const v0 = p0.y / WORLD_H + 0.5;
      const u1 = p1.x / WORLD_W + 0.5;
      const v1 = p1.y / WORLD_H + 0.5;
      const u2 = p2.x / WORLD_W + 0.5;
      const v2 = p2.y / WORLD_H + 0.5;

      // Front face (+Z)
      pushVertex(p0.x, p0.y, HALF_THICK, 0, 0, 1, u0, v0, cx, cy, randPhase, speedMul, rotAngle, outDirX, 0.0);
      pushVertex(p1.x, p1.y, HALF_THICK, 0, 0, 1, u1, v1, cx, cy, randPhase, speedMul, rotAngle, outDirX, 0.0);
      pushVertex(p2.x, p2.y, HALF_THICK, 0, 0, 1, u2, v2, cx, cy, randPhase, speedMul, rotAngle, outDirX, 0.0);

      // Back face (-Z)
      pushVertex(p0.x, p0.y, -HALF_THICK, 0, 0, -1, u0, v0, cx, cy, randPhase, speedMul, rotAngle, outDirX, 0.0);
      pushVertex(p2.x, p2.y, -HALF_THICK, 0, 0, -1, u2, v2, cx, cy, randPhase, speedMul, rotAngle, outDirX, 0.0);
      pushVertex(p1.x, p1.y, -HALF_THICK, 0, 0, -1, u1, v1, cx, cy, randPhase, speedMul, rotAngle, outDirX, 0.0);
    }

    const rings = [rawOuter, ...holesVec2];
    for (const ring of rings) {
      const rLen = ring.length;
      for (let i = 0; i < rLen; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % rLen];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1e-5;
        const nx = (dy / len) * 0.88;
        const ny = (-dx / len) * 0.88;
        const nz = 0.47;

        const ua = a.x / WORLD_W + 0.5;
        const va = a.y / WORLD_H + 0.5;
        const ub = b.x / WORLD_W + 0.5;
        const vb = b.y / WORLD_H + 0.5;

        pushVertex(a.x, a.y, HALF_THICK, nx, ny, nz, ua, va, cx, cy, randPhase, speedMul, rotAngle, outDirX, 1.0);
        pushVertex(a.x, a.y, -HALF_THICK, nx, ny, -nz, ua, va, cx, cy, randPhase, speedMul, rotAngle, outDirX, 1.0);
        pushVertex(b.x, b.y, -HALF_THICK, nx, ny, -nz, ub, vb, cx, cy, randPhase, speedMul, rotAngle, outDirX, 1.0);

        pushVertex(a.x, a.y, HALF_THICK, nx, ny, nz, ua, va, cx, cy, randPhase, speedMul, rotAngle, outDirX, 1.0);
        pushVertex(b.x, b.y, -HALF_THICK, nx, ny, -nz, ub, vb, cx, cy, randPhase, speedMul, rotAngle, outDirX, 1.0);
        pushVertex(b.x, b.y, HALF_THICK, nx, ny, nz, ub, vb, cx, cy, randPhase, speedMul, rotAngle, outDirX, 1.0);

        const inset = 0.022;
        const aiX = a.x - (dy / len) * inset;
        const aiY = a.y + (dx / len) * inset;
        const biX = b.x - (dy / len) * inset;
        const biY = b.y + (dx / len) * inset;
        const zLip = HALF_THICK + 0.0012;

        pushVertex(a.x, a.y, zLip, nx * 0.5, ny * 0.5, 0.86, ua, va, cx, cy, randPhase, speedMul, rotAngle, outDirX, 2.0);
        pushVertex(b.x, b.y, zLip, nx * 0.5, ny * 0.5, 0.86, ub, vb, cx, cy, randPhase, speedMul, rotAngle, outDirX, 2.0);
        pushVertex(biX, biY, zLip, 0, 0, 1, ub, vb, cx, cy, randPhase, speedMul, rotAngle, outDirX, 2.0);

        pushVertex(a.x, a.y, zLip, nx * 0.5, ny * 0.5, 0.86, ua, va, cx, cy, randPhase, speedMul, rotAngle, outDirX, 2.0);
        pushVertex(biX, biY, zLip, 0, 0, 1, ub, vb, cx, cy, randPhase, speedMul, rotAngle, outDirX, 2.0);
        pushVertex(aiX, aiY, zLip, 0, 0, 1, ua, va, cx, cy, randPhase, speedMul, rotAngle, outDirX, 2.0);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aShardCenter', new THREE.Float32BufferAttribute(centers, 2));
  geometry.setAttribute('aShardSeed', new THREE.Float32BufferAttribute(seeds, 4));
  geometry.setAttribute('aPartType', new THREE.Float32BufferAttribute(partTypes, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 40);
  return geometry;
}

// ============================================================================
// 4. FULL-WIDTH STAINED GLASS + LIVE HTML-IN-CANVAS SHADERS
// ============================================================================

const SHARD_VERTEX_SHADER = /* glsl */ `
  attribute vec2 aShardCenter;
  attribute vec4 aShardSeed;
  attribute float aPartType;

  uniform vec4 uBandRect;
  uniform float uHeroMode;
  uniform float uExplosion;
  uniform float uTime;
  uniform float uRippleTime;
  uniform vec2 uRippleOrigin;
  uniform vec2 uPointerWorld;
  uniform vec2 uPointerTrail;
  uniform float uPointerActive;
  uniform float uUiTiltScale;

  varying vec2 vUv;
  varying vec2 vRestWorldXY;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vPartType;
  varying float vLocalExplode;
  varying float vShardHash;
  varying float vMouseSink;

  vec3 rotateAxisAngle(vec3 v, vec3 axis, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
  }

  void main() {
    float randPhase = aShardSeed.x;
    float speedMul = aShardSeed.y;
    float rotAng = aShardSeed.z;
    float outDirX = aShardSeed.w;

    vUv = uv;
    vRestWorldXY = position.xy;
    vPartType = aPartType;
    vShardHash = randPhase;

    vec3 localPos = position;
    vec3 localNorm = normal;

    // 1. Concentric 3D Acoustic & Light Ripple Wave across every glass shard
    if (uRippleTime > 0.001 && uRippleTime < 3.6) {
      float distToOrigin = length(aShardCenter - uRippleOrigin);
      float waveFront = uRippleTime * 11.4;
      float band = exp(-pow((distToOrigin - waveFront) * 0.72, 2.0));
      float env = exp(-uRippleTime * 1.12);
      float osc = sin((distToOrigin - waveFront) * 2.55);
      localPos.z += osc * band * env * 0.44;

      vec2 radialDir = normalize(aShardCenter - uRippleOrigin + vec2(0.0001));
      float tiltAngle = cos((distToOrigin - waveFront) * 2.55) * band * env * 0.25;
      vec3 rippleAxis = normalize(vec3(-radialDir.y, radialDir.x, 0.0));
      vec3 relR = localPos - vec3(aShardCenter, 0.0);
      localPos = vec3(aShardCenter, 0.0) + rotateAxisAngle(relR, rippleAxis, tiltAngle);
      localNorm = rotateAxisAngle(localNorm, rippleAxis, tiltAngle);
    }

    // 2. Scroll-Driven Crossover Shard Shatter & Recombination
    float radialNorm = clamp(abs(aShardCenter.x) / 9.2, 0.0, 1.0);
    float stagger = (1.0 - radialNorm) * 0.11 + randPhase * 0.15;
    float localE = uExplosion <= 0.0001
      ? 0.0
      : clamp((uExplosion - stagger * 0.65) / (1.0 - 0.26 * 0.65), 0.0, 1.0);
    vLocalExplode = localE;

    // 3. Per-Shard Cursor Sinking & Tilting
    // Keep outer cathedral border & the open upper-right Hero rose window at full 1.0 amplitude
    // while white editorial cards use uUiTiltScale (calm & legible in Reading Calm, 1.0 in Full Kinetic)
    bool inBand =
      aShardCenter.x >= uBandRect.x &&
      aShardCenter.x <= uBandRect.y &&
      aShardCenter.y >= uBandRect.z &&
      aShardCenter.y <= uBandRect.w;
    bool inHeroOpenSky = uHeroMode > 0.5 && aShardCenter.y > -0.4 && aShardCenter.x > -1.3;
    float tiltFactor = (!inBand || inHeroOpenSky) ? 1.0 : uUiTiltScale;

    vec2 toCursorFast = uPointerWorld - aShardCenter;
    vec2 toCursorTrail = uPointerTrail - aShardCenter;
    float distFast = length(toCursorFast);
    float distTrail = length(toCursorTrail);

    float fastWeight = exp(-distFast * distFast * 1.45);
    float trailWeight = exp(-distTrail * distTrail * 0.92) * 0.42;
    float rawPress = clamp(max(fastWeight, trailWeight * 1.35), 0.0, 1.0) * uPointerActive * (1.0 - smoothstep(0.0, 0.35, localE));
    float shardPress = rawPress * tiltFactor;
    vMouseSink = rawPress * mix(0.45, 1.0, tiltFactor);

    if (shardPress > 0.001) {
      vec2 pressDir = toCursorFast / (distFast + 0.28);
      vec3 sinkAxis = normalize(vec3(
        -pressDir.y + 0.72 + (randPhase - 0.5) * 0.35,
        pressDir.x + (sin(rotAng) * 0.38),
        (randPhase - 0.5) * 0.18
      ));
      float sinkAngle = shardPress * (0.42 + 0.18 * speedMul);

      vec3 relPress = localPos - vec3(aShardCenter, 0.0);
      relPress = rotateAxisAngle(relPress, sinkAxis, sinkAngle);
      localNorm = rotateAxisAngle(localNorm, sinkAxis, sinkAngle);

      float sinkZ = -shardPress * (0.58 + 0.22 * randPhase);
      float sinkY = -shardPress * (0.09 + 0.04 * speedMul);
      localPos = vec3(aShardCenter, 0.0) + relPress + vec3(0.0, sinkY, sinkZ);
    }

    if (localE > 0.0) {
      float crackLift = smoothstep(0.0, 0.08, localE);
      float blastCurve = pow(localE, 1.42);
      float crossArc = sin(localE * 3.14159265);

      vec3 rel = localPos - vec3(aShardCenter, 0.0);

      float flightEase = smoothstep(0.03, 0.38, localE);
      float restRadius = length(rel.xy);
      float borderTame = 1.0 / (1.0 + max(0.0, restRadius - 0.52) * 0.85 * flightEase);
      float flightScale = mix(1.0, 0.42, flightEase) * (1.0 - 0.16 * crossArc) * borderTame;
      rel.xy *= flightScale;

      float morphEnv = crossArc * 0.55 + smoothstep(0.15, 1.0, localE) * 0.35;
      float vAng = atan(rel.y, rel.x);
      float lobeMorph =
        0.14 * sin(vAng * 3.0 + localE * 9.0 + randPhase * 6.28318) +
        0.10 * cos(vAng * 2.0 - localE * 6.5 + rotAng);
      rel.xy *= 1.0 + morphEnv * lobeMorph;

      float shearFactor = morphEnv * 0.18 * sin(localE * 5.2 + randPhase * 6.28318);
      rel.x += rel.y * shearFactor;

      float cupZ = clamp((rel.x * rel.x - rel.y * rel.y * 0.65) * 0.38, -0.06, 0.06) * sin(localE * 6.4 + randPhase * 6.28318);
      float twistZ = clamp(rel.x * rel.y * 0.45, -0.06, 0.06) * cos(localE * 5.6 + rotAng);
      rel.z *= mix(1.0, 0.85, flightEase);
      rel.z += morphEnv * (cupZ + twistZ);

      localNorm = normalize(localNorm + vec3(-cupZ * 0.35, -twistZ * 0.35, 0.0) * morphEnv);

      vec3 spinAxis1 = normalize(vec3(
        sin(rotAng) * 0.72,
        outDirX * 0.88,
        cos(rotAng) * 0.58
      ));
      float spinTheta1 = blastCurve * (5.4 + speedMul * 6.8);

      vec3 spinAxis2 = normalize(vec3(
        cos(rotAng * 1.7),
        sin(rotAng * 1.3) * 0.75,
        outDirX * 0.65
      ));
      float spinTheta2 = crossArc * (2.6 + randPhase * 2.8);

      rel = rotateAxisAngle(rel, spinAxis1, spinTheta1);
      rel = rotateAxisAngle(rel, spinAxis2, spinTheta2);
      localNorm = rotateAxisAngle(localNorm, spinAxis1, spinTheta1);
      localNorm = rotateAxisAngle(localNorm, spinAxis2, spinTheta2);

      float targetOppositeX = outDirX * (10.6 + abs(aShardCenter.x) * 0.34 + speedMul * 3.8);
      float crossDeltaX = (targetOppositeX - aShardCenter.x) * blastCurve;

      float fanY =
        (aShardCenter.y * 0.38 + (randPhase - 0.5) * 3.2) * blastCurve +
        outDirX * crossArc * (0.65 + randPhase * 0.55);

      float depthZ =
        crackLift * (0.12 + randPhase * 0.14) * (1.0 - blastCurve) +
        crossArc * (-1.05 - speedMul * 0.95 + outDirX * 0.32) +
        (randPhase - 0.58) * 1.35 * blastCurve;

      localPos = vec3(aShardCenter, 0.0) + rel + vec3(crossDeltaX, fanY, depthZ);
    }

    vec4 worldPosition = modelMatrix * vec4(localPos, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * localNorm);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const SHARD_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uGlassTex;
  uniform sampler2D uHtmlTex;
  uniform vec4 uBandRect;

  uniform vec3 uSunColor;
  uniform vec3 uRimColor;
  uniform vec3 uSunDir;
  uniform vec2 uPointerWorld;
  uniform float uWireframeMix;
  uniform float uTime;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec2 vRestWorldXY;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vPartType;
  varying float vLocalExplode;
  varying float vShardHash;
  varying float vMouseSink;

  vec2 glassRippleOffset(vec2 p, float hash) {
    float n1 = sin(p.x * 9.5 + hash * 18.0) * cos(p.y * 9.5 - hash * 12.0);
    float n2 = sin(p.x * 21.0 - p.y * 17.0 + hash * 31.0);
    return vec2(n1 + 0.4 * n2, n2 - 0.4 * n1) * 0.002;
  }

  void main() {
    float shardAlpha = uOpacity * (1.0 - smoothstep(0.86, 1.0, vLocalExplode));
    if (shardAlpha <= 0.005) discard;

    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) {
      N = -N;
    }
    vec3 V = normalize(cameraPosition - vWorldPos);

    vec2 sinkRefract = N.xy * (vMouseSink * 0.008);
    vec2 rippleUv = clamp(vUv + glassRippleOffset(vRestWorldXY, vShardHash) + sinkRefract, vec2(0.001), vec2(0.999));
    vec3 glassTexel = texture2D(uGlassTex, rippleUv).rgb;

    float lum = dot(glassTexel, vec3(0.299, 0.587, 0.114));
    float isLeadCame = 1.0 - smoothstep(0.05, 0.16, lum);

    float mouseDist = length(vWorldPos.xy - uPointerWorld);
    float lanternGlow = exp(-mouseDist * mouseDist * 0.055);
    float centerSun = exp(-dot(vWorldPos.xy * vec2(0.085, 0.105), vWorldPos.xy * vec2(0.085, 0.105)));

    float sinkShade = 1.0 - vMouseSink * 0.13;
    vec3 transmittedGlass = glassTexel * (0.98 + 0.34 * centerSun + 0.28 * lanternGlow) * sinkShade * mix(vec3(1.0), uSunColor, 0.24);
    vec3 baseColor = mix(transmittedGlass, glassTexel * 0.65 + vec3(0.03, 0.04, 0.07), isLeadCame * 0.72);

    // 3D Extruded Beveled Glass Side Wall
    bool isSideWall = vPartType > 0.5 && vPartType < 1.5;
    vec3 sideWallColor = baseColor;
    if (isSideWall) {
      float edgeFresnel = pow(1.0 - abs(dot(N, V)), 1.5);
      sideWallColor = mix(vec3(0.08, 0.10, 0.18), glassTexel * 1.35 + uRimColor * (0.45 + 0.45 * vMouseSink), 0.44 + 0.46 * edgeFresnel);
      baseColor = sideWallColor;
    }

    bool overUiSurface = false;

    // Composite full-width live HTML-in-Canvas band onto shard faces.
    // Transparent outer pixels (alpha <= 0.02) reveal 100% pure backlit Notre-Dame stained glass.
    // Over white limestone cards, resting side walls blend cleanly so body text stays razor-sharp,
    // and fracture dramatically into dark leaded glass bevels on cursor hover, scroll shatter, or Lead Seams!
    if (
      vRestWorldXY.x >= uBandRect.x &&
      vRestWorldXY.x <= uBandRect.y &&
      vRestWorldXY.y >= uBandRect.z &&
      vRestWorldXY.y <= uBandRect.w
    ) {
      vec2 uiUv = vec2(
        (vRestWorldXY.x - uBandRect.x) / (uBandRect.y - uBandRect.x),
        (uBandRect.w - vRestWorldXY.y) / (uBandRect.w - uBandRect.z)
      );
      vec4 htmlTexel = texture2D(uHtmlTex, uiUv);
      if (htmlTexel.a > 0.02) {
        overUiSurface = true;
        if (isSideWall) {
          float revealSeam = clamp(
            vMouseSink * 1.45 + smoothstep(0.0, 0.09, vLocalExplode) * 1.35 + uWireframeMix,
            0.0,
            1.0
          );
          baseColor = mix(htmlTexel.rgb * 0.99, sideWallColor, revealSeam);
        } else {
          vec3 frostedGlass =
            0.25 * texture2D(uGlassTex, clamp(rippleUv + vec2(0.005, 0.005), 0.001, 0.999)).rgb +
            0.25 * texture2D(uGlassTex, clamp(rippleUv + vec2(-0.005, 0.005), 0.001, 0.999)).rgb +
            0.25 * texture2D(uGlassTex, clamp(rippleUv + vec2(0.005, -0.005), 0.001, 0.999)).rgb +
            0.25 * texture2D(uGlassTex, clamp(rippleUv + vec2(-0.005, -0.005), 0.001, 0.999)).rgb;
          vec3 underGlass = mix(baseColor, frostedGlass * 0.96, smoothstep(0.05, 0.65, htmlTexel.a));
          baseColor = mix(underGlass, htmlTexel.rgb, htmlTexel.a);
        }
      }
    }

    // Specular cathedral light & leaded bevel edge cues (pristine at rest over cards, igniting on hover/shatter)
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 38.0);
    float bevelBoost = vPartType > 0.5
      ? (overUiSurface && vPartType > 1.5
          ? (0.012 + 0.68 * smoothstep(0.0, 0.22, vLocalExplode) + 0.46 * vMouseSink)
          : (overUiSurface && isSideWall
              ? (0.02 + 0.85 * smoothstep(0.0, 0.22, vLocalExplode) + 0.55 * vMouseSink)
              : (0.36 + 0.95 * smoothstep(0.0, 0.22, vLocalExplode) + 0.65 * vMouseSink)))
      : (overUiSurface ? (0.015 + 0.14 * vMouseSink) : (0.16 + 0.34 * vMouseSink));
    baseColor += uSunColor * spec * bevelBoost;

    // Subtle shard seam hairline when hovering over UI cards or shattering so the glass mosaic feels alive
    if (overUiSurface && vPartType > 1.5 && (vMouseSink > 0.06 || vLocalExplode > 0.01)) {
      float seamHint = clamp((vMouseSink - 0.05) * 0.32 + smoothstep(0.0, 0.15, vLocalExplode) * 0.45, 0.0, 0.45);
      baseColor = mix(baseColor, vec3(0.18, 0.20, 0.56), seamHint * 0.55);
    }

    // Optional Lead-Came SVG Seam Wireframe Overlay ("◈ Lead Seams" toggle)
    if (vPartType > 1.5 && uWireframeMix > 0.01) {
      float pulse = 0.78 + 0.22 * sin(uTime * 3.6 + vShardHash * 12.0);
      baseColor = mix(baseColor, uRimColor * 1.35 * pulse + vec3(0.22), uWireframeMix * 0.88);
    }

    gl_FragColor = vec4(baseColor, shardAlpha);
  }
`;

// ============================================================================
// 5. HTML-IN-CANVAS TEXTURE UPLOAD & LAYOUT-ACCURATE FALLBACK RASTERIZER
// ============================================================================

function getElementImageSize(targetCanvas, element) {
  if (typeof targetCanvas.captureElementImage === 'function') {
    let img = null;
    try {
      img = targetCanvas.captureElementImage(element);
      const w = Math.ceil(img.width);
      const h = Math.ceil(img.height);
      if (typeof img.close === 'function') img.close();
      if (w > 0 && h > 0) return { width: w, height: h };
    } catch (_err) {
      if (typeof targetCanvas.requestPaint === 'function') {
        targetCanvas.requestPaint();
      }
      return null;
    }
  }
  if (typeof targetCanvas.getElementImageDefaultSize === 'function') {
    try {
      const size = targetCanvas.getElementImageDefaultSize(element);
      if (size && size.width > 0 && size.height > 0) {
        return { width: Math.ceil(size.width), height: Math.ceil(size.height) };
      }
    } catch (_err) {
      // Fall through
    }
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.ceil((element.offsetWidth || BAND_CSS_W) * dpr);
  const h = Math.ceil((element.offsetHeight || BAND_CSS_H) * dpr);
  return w > 0 && h > 0 ? { width: w, height: h } : null;
}

function uploadBandToNativeGLTexture(bandSlot) {
  const size = getElementImageSize(canvas, bandSlot.element);
  if (!size) return false;
  const { width, height } = size;

  renderer.state.activeTexture(gl.TEXTURE0 + 7);
  renderer.state.bindTexture(gl.TEXTURE_2D, bandSlot.nativeGLTex);

  if (bandSlot.texWidth !== width || bandSlot.texHeight !== height) {
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    bandSlot.texWidth = width;
    bandSlot.texHeight = height;
  }

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, bandSlot.element, { width, height });

  const texProps = renderer.properties.get(bandSlot.threeTex);
  texProps.__webglTexture = bandSlot.nativeGLTex;
  texProps.__webglInit = true;

  renderer.state.bindTexture(gl.TEXTURE_2D, null);
  return true;
}

/**
 * Layout-accurate Canvas2D fallback renderer used ONLY when native HTML-in-Canvas
 * (`texElementSubImage2D`) is unavailable. Reads exact CSS layout boxes from the live
 * DOM band so every limestone card, heading, schedule tile, and button renders at the
 * exact coordinates of its interactive hit-target!
 */
function renderFallbackBandTexture(bandSlot) {
  const el = bandSlot.element;
  const dpr = 1.5;
  const cw = BAND_CSS_W;
  const ch = BAND_CSS_H;

  if (!bandSlot.fallbackCanvas) {
    bandSlot.fallbackCanvas = document.createElement('canvas');
    bandSlot.fallbackCanvas.width = Math.round(cw * dpr);
    bandSlot.fallbackCanvas.height = Math.round(ch * dpr);
    bandSlot.fallbackTex = new THREE.CanvasTexture(bandSlot.fallbackCanvas);
    bandSlot.fallbackTex.flipY = false;
    bandSlot.fallbackTex.colorSpace = THREE.SRGBColorSpace;
  }

  const ctx = bandSlot.fallbackCanvas.getContext('2d');
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cw, ch);

  const pRect = el.getBoundingClientRect();
  const sx = pRect.width > 10 ? pRect.width / cw : 1;
  const sy = pRect.height > 10 ? pRect.height / ch : 1;

  const boxOf = (node) => {
    const r = node.getBoundingClientRect();
    return {
      x: (r.left - pRect.left) / sx,
      y: (r.top - pRect.top) / sy,
      w: r.width / sx,
      h: r.height / sy
    };
  };

  const drawWrapped = (text, x, y, maxW, lineH, maxLines = 4, align = 'left') => {
    const words = (text || '').replace(/\s+/g, ' ').trim().split(' ');
    let line = '';
    let curY = y;
    let count = 0;
    ctx.textAlign = align;
    for (const w of words) {
      if (!w) continue;
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, curY);
        count++;
        if (count >= maxLines) return curY;
        line = w;
        curY += lineH;
      } else {
        line = test;
      }
    }
    if (line && count < maxLines) {
      ctx.fillText(line, x, curY);
      curY += lineH;
    }
    return curY;
  };

  // Hero scrim
  const scrim = el.querySelector('.hero-copy-scrim');
  if (scrim) {
    const b = boxOf(scrim);
    ctx.fillStyle = 'rgba(24, 30, 88, 0.86)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 20);
    ctx.fill();
    ctx.stroke();

    const h1 = scrim.querySelector('.hero-title');
    if (h1) {
      const hb = boxOf(h1);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 46px Georgia, serif';
      drawWrapped(h1.textContent, hb.x, hb.y + 44, hb.w, 50, 2);
    }
    const desc = scrim.querySelector('.hero-desc');
    if (desc) {
      const db = boxOf(desc);
      ctx.fillStyle = '#f8f6f0';
      ctx.font = '400 16px -apple-system, sans-serif';
      drawWrapped(desc.textContent, db.x, db.y + 18, db.w, 23, 3);
    }
  }

  // Notice strip
  const strip = el.querySelector('.info-notice-strip');
  if (strip) {
    const b = boxOf(strip);
    ctx.fillStyle = 'rgba(255, 250, 240, 0.95)';
    ctx.strokeStyle = 'rgba(199, 154, 75, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#af1d1a';
    ctx.fillRect(b.x, b.y + 2, 5, b.h - 4);
    const sp = strip.querySelector('span');
    if (sp) {
      const sb = boxOf(sp);
      ctx.fillStyle = '#182038';
      ctx.font = '600 14px -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(sp.textContent.trim(), sb.x, sb.y + 14);
    }
  }

  // Light pill section headings
  el.querySelectorAll('.band-h2-light').forEach((h2) => {
    const b = boxOf(h2);
    ctx.fillStyle = 'rgba(17, 21, 66, 0.86)';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 999);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(h2.textContent.trim(), b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  });

  // Limestone cards
  el.querySelectorAll('.nd-card').forEach((card) => {
    const b = boxOf(card);
    ctx.fillStyle = 'rgba(252, 250, 246, 0.94)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 16);
    ctx.fill();
    ctx.stroke();
  });

  // Footer royal blue bar
  const footer = el.querySelector('.nd-footer-card');
  if (footer) {
    const b = boxOf(footer);
    ctx.fillStyle = 'rgba(27, 31, 98, 0.96)';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 14);
    ctx.fill();
    const addr = footer.querySelector('.footer-col-addr');
    if (addr) {
      const ab = boxOf(addr);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 14px Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(addr.querySelector('strong')?.textContent || '', ab.x, ab.y + 15);
      ctx.fillStyle = '#dfe6ff';
      ctx.font = '400 12px -apple-system, sans-serif';
      ctx.fillText(addr.querySelector('span')?.textContent || '', ab.x, ab.y + 32);
    }
    footer.querySelectorAll('.f-link').forEach((lnk) => {
      const lb = boxOf(lnk);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 12px -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(lnk.textContent.trim(), lb.x, lb.y + 13);
    });
  }

  // Program service cards
  el.querySelectorAll('.program-card').forEach((card) => {
    const b = boxOf(card);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(100, 185, 217, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 13);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = card.classList.contains('is-solemn') ? '#c79a4b' : '#64b9d9';
    ctx.fillRect(b.x + 1, b.y + 1, b.w - 2, 7);
  });

  // Text elements inside cards
  el.querySelectorAll('.insert-title, .band-h2-navy, .push-title, .card-h3, .featured-news-title, .info-sub-title, .program-title, .news-title').forEach((h) => {
    const b = boxOf(h);
    ctx.fillStyle = '#2e3192';
    ctx.font = '700 18px Georgia, serif';
    drawWrapped(h.textContent, b.x, b.y + 18, b.w + 4, 21, 2);
  });

  el.querySelectorAll('.program-time, .news-date, .featured-eyebrow').forEach((t) => {
    const b = boxOf(t);
    ctx.fillStyle = t.classList.contains('featured-eyebrow') ? '#00aeef' : '#2e3192';
    ctx.font = '700 13px -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(t.textContent.trim(), b.x, b.y + 13);
  });

  el.querySelectorAll('.insert-col p, .push-desc, .card-p, .featured-excerpt, .info-sub-text, .program-meta, .shop-desc, .grace-desc, .news-desc, .schedule-sub').forEach((p) => {
    const b = boxOf(p);
    ctx.fillStyle = '#3c4660';
    ctx.font = '400 13px -apple-system, sans-serif';
    drawWrapped(p.textContent, b.x, b.y + 14, b.w + 2, 18, 4);
  });

  // Inline calendar overlay if visible
  const cal = el.querySelector('#inline-calendar:not([hidden])');
  if (cal) {
    const b = boxOf(cal);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#2e3192';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 14);
    ctx.fill();
    ctx.stroke();
    cal.querySelectorAll('.cal-day-cell').forEach((cell) => {
      const cb = boxOf(cell);
      const sel = cell.classList.contains('is-selected');
      ctx.fillStyle = sel ? '#2e3192' : cell.disabled ? '#f1f3f8' : '#eef4fc';
      ctx.beginPath();
      ctx.roundRect(cb.x, cb.y, cb.w, cb.h, 7);
      ctx.fill();
      ctx.fillStyle = sel ? '#ffffff' : cell.disabled ? '#9aa3b8' : '#182038';
      ctx.font = '600 12px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cell.textContent.trim(), cb.x + cb.w / 2, cb.y + cb.h / 2 + 0.5);
    });
    ctx.textBaseline = 'alphabetic';
  }

  // Buttons inside the band
  el.querySelectorAll('.nd-btn, .datepicker-trigger, .qdate-btn, .shop-pill, .store-badge-btn, .strip-action, .circle-nav-btn').forEach((btn) => {
    if (btn.closest('[hidden]')) return;
    const b = boxOf(btn);
    const isPrimary =
      btn.classList.contains('nd-btn-primary') ||
      btn.classList.contains('datepicker-trigger') ||
      btn.classList.contains('strip-action');
    const isBrown = btn.classList.contains('nd-btn-brown');
    const isActive = btn.classList.contains('is-active');
    ctx.fillStyle = isPrimary
      ? '#2e3192'
      : isBrown
        ? '#8c6d46'
        : isActive
          ? '#64b9d9'
          : btn.classList.contains('store-badge-btn')
            ? '#182038'
            : '#eef1f8';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 999);
    ctx.fill();
    ctx.fillStyle =
      isPrimary || isBrown || btn.classList.contains('store-badge-btn') ? '#ffffff' : '#182038';
    ctx.font = '700 12px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(btn.textContent.replace(/\s+/g, ' ').trim().slice(0, 28), b.x + b.w / 2, b.y + b.h / 2 + 0.5);
    ctx.textBaseline = 'alphabetic';
  });

  el.querySelectorAll('.nd-link-btn').forEach((lnk) => {
    const b = boxOf(lnk);
    ctx.fillStyle = '#2e3192';
    ctx.font = '700 13px -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(lnk.textContent.trim(), b.x, b.y + 13);
  });

  ctx.restore();
  bandSlot.texWidth = bandSlot.fallbackCanvas.width;
  bandSlot.texHeight = bandSlot.fallbackCanvas.height;
  bandSlot.fallbackTex.needsUpdate = true;
  bandSlot.materialUniform.value = bandSlot.fallbackTex;
}

// ============================================================================
// 6. INSTANTIATE ALL 4 NOTRE-DAME WINDOWS + BAND TEXTURES IN THREE.JS
// ============================================================================

const textureLoader = new THREE.TextureLoader();

function createPlaceholderTexture() {
  const data = new Uint8Array([0, 0, 0, 0]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

const windowRecords = WINDOWS_META.map((meta, idx) => {
  const glassTex = textureLoader.load(meta.textureUrl, () => {
    requestCanvasRepaint(idx);
  });
  glassTex.colorSpace = THREE.SRGBColorSpace;
  glassTex.minFilter = THREE.LinearMipmapLinearFilter;
  glassTex.magFilter = THREE.LinearFilter;
  glassTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const bandEl = document.getElementById(`hic-band-${idx}`);
  const bandThreeTex = new THREE.Texture();

  const shaderMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    uniforms: {
      uGlassTex: { value: glassTex },
      uHtmlTex: { value: supportsNativeHIC ? bandThreeTex : createPlaceholderTexture() },
      uBandRect: {
        value: new THREE.Vector4(
          BAND_UI_RECT.xMin,
          BAND_UI_RECT.xMax,
          BAND_UI_RECT.yMin,
          BAND_UI_RECT.yMax
        )
      },
      uHeroMode: { value: meta.heroMode },
      uExplosion: { value: idx === 0 ? 0.0 : 1.0 },
      uOpacity: { value: idx === 0 ? 1.0 : 0.0 },
      uTime: { value: 0.0 },
      uRippleTime: { value: 99.0 },
      uRippleOrigin: { value: new THREE.Vector2(0, 0) },
      uSunColor: { value: meta.sunColor.clone() },
      uRimColor: { value: meta.rimColor.clone() },
      uSunDir: { value: new THREE.Vector3(0.28, 0.44, 0.85).normalize() },
      uPointerWorld: { value: new THREE.Vector2(0, 0) },
      uPointerTrail: { value: new THREE.Vector2(0, 0) },
      uPointerActive: { value: 0.0 },
      uUiTiltScale: { value: 0.36 },
      uWireframeMix: { value: 0.0 }
    },
    vertexShader: SHARD_VERTEX_SHADER,
    fragmentShader: SHARD_FRAGMENT_SHADER
  });

  const geometry = buildExtrudedWindowGeometry(SHARDS_ATLAS[meta.key], idx);
  const mesh = new THREE.Mesh(geometry, shaderMaterial);
  mesh.frustumCulled = false;
  mesh.visible = idx === 0;
  scene.add(mesh);

  const bandSlot = {
    element: bandEl,
    nativeGLTex: supportsNativeHIC ? gl.createTexture() : null,
    threeTex: bandThreeTex,
    materialUniform: shaderMaterial.uniforms.uHtmlTex,
    texWidth: 0,
    texHeight: 0,
    dirty: true
  };

  return {
    meta,
    index: idx,
    glassTex,
    mesh,
    shaderMaterial,
    bandSlot,
    rippleStartMs: -1e6
  };
});

// ============================================================================
// 7. HTML-IN-CANVAS HIT-TESTING GEOMETRY SYNC (DPR-SAFE AFFINE MATRIX)
// ============================================================================

const _tlVec = new THREE.Vector3();
const _trVec = new THREE.Vector3();
const _blVec = new THREE.Vector3();

function projectWorldToCanvasCSS(worldVec, cw, ch) {
  worldVec.project(camera);
  return {
    x: (worldVec.x + 1.0) * 0.5 * cw,
    y: (1.0 - worldVec.y) * 0.5 * ch
  };
}

function computeAffineCanvasTransform(element, tlScreen, trScreen, blScreen) {
  const width = Math.max(1, element.offsetWidth || BAND_CSS_W);
  const height = Math.max(1, element.offsetHeight || BAND_CSS_H);

  const m = new DOMMatrix();
  m.a = (trScreen.x - tlScreen.x) / width;
  m.b = (trScreen.y - tlScreen.y) / width;
  m.c = (blScreen.x - tlScreen.x) / height;
  m.d = (blScreen.y - tlScreen.y) / height;
  m.e = tlScreen.x;
  m.f = tlScreen.y;
  return m;
}

function parkElementOffscreen(element) {
  if (!element) return;
  if (supportsNativeHIC && typeof canvas.clearElementGeometry === 'function') {
    try {
      canvas.clearElementGeometry(element);
    } catch (_err) {
      // Ignore
    }
    element.style.transform = '';
  } else {
    element.style.transform = 'translate3d(-9999px, -9999px, 0)';
  }
  element.style.pointerEvents = 'none';
  element.setAttribute('inert', '');
}

function syncBandHitGeometry(mesh, element, isInteractive) {
  if (!element) return;
  if (!isInteractive) {
    parkElementOffscreen(element);
    return;
  }

  element.removeAttribute('inert');
  element.style.pointerEvents = 'auto';

  mesh.updateWorldMatrix(true, false);
  const cw = Math.max(1, canvas.clientWidth || lastCanvasCssW);
  const ch = Math.max(1, canvas.clientHeight || lastCanvasCssH);

  _tlVec.set(BAND_UI_RECT.xMin, BAND_UI_RECT.yMax, HALF_THICK).applyMatrix4(mesh.matrixWorld);
  _trVec.set(BAND_UI_RECT.xMax, BAND_UI_RECT.yMax, HALF_THICK).applyMatrix4(mesh.matrixWorld);
  _blVec.set(BAND_UI_RECT.xMin, BAND_UI_RECT.yMin, HALF_THICK).applyMatrix4(mesh.matrixWorld);

  const sTL = projectWorldToCanvasCSS(_tlVec, cw, ch);
  const sTR = projectWorldToCanvasCSS(_trVec, cw, ch);
  const sBL = projectWorldToCanvasCSS(_blVec, cw, ch);

  const canvasTransform = computeAffineCanvasTransform(element, sTL, sTR, sBL);

  if (supportsNativeHIC && typeof canvas.updateElementGeometry === 'function') {
    element.style.transform = '';
    try {
      canvas.updateElementGeometry(element, { canvasTransform });
    } catch (_err) {
      // Ignore
    }
  } else {
    element.style.transform = canvasTransform.toString();
  }
}

// ============================================================================
// 8. CATHEDRAL ACOUSTIC SYNTHESIS (GRAND ORGAN & BOURDON EMMANUEL)
// ============================================================================

let sharedAudioCtx = null;

function getAudioContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playBourdonEmmanuelBell() {
  const actx = getAudioContext();
  if (!actx) return;
  const now = actx.currentTime;
  const master = actx.createGain();
  master.gain.setValueAtTime(0.001, now);
  master.gain.exponentialRampToValueAtTime(0.2, now + 0.025);
  master.gain.exponentialRampToValueAtTime(0.0008, now + 4.1);
  master.connect(actx.destination);

  const partials = [
    { freq: 92.5, amp: 0.45, dur: 4.1 },
    { freq: 185.0, amp: 1.0, dur: 3.5 },
    { freq: 220.0, amp: 0.55, dur: 2.7 },
    { freq: 277.2, amp: 0.35, dur: 2.1 },
    { freq: 370.0, amp: 0.45, dur: 1.8 },
    { freq: 554.4, amp: 0.16, dur: 1.1 }
  ];

  partials.forEach((p) => {
    const osc = actx.createOscillator();
    const g = actx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(p.freq, now);
    g.gain.setValueAtTime(p.amp * 0.24, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + p.dur + 0.05);
  });
}

function playGrandOrganChord() {
  const actx = getAudioContext();
  if (!actx) return;
  const now = actx.currentTime;
  const master = actx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(0.15, now + 0.35);
  master.gain.setValueAtTime(0.13, now + 1.6);
  master.gain.exponentialRampToValueAtTime(0.0006, now + 3.3);

  const filter = actx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1600, now);
  filter.connect(master);
  master.connect(actx.destination);

  const notes = [146.83, 220.0, 293.66, 369.99, 440.0, 587.33];
  notes.forEach((freq, i) => {
    const osc = actx.createOscillator();
    osc.type = i < 2 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    const g = actx.createGain();
    g.gain.setValueAtTime(i < 2 ? 0.14 : 0.19, now);
    osc.connect(g);
    g.connect(filter);
    osc.start(now);
    osc.stop(now + 3.4);
  });
}

// ============================================================================
// 9. AUTHENTIC NOTRE-DAME EDITORIAL CONTENT, SCHEDULES & INTERACTIVITY
// ============================================================================

let forceAllBandUploads = true;
let fullKineticPanels = false;
let seamsOverlayActive = false;

function requestCanvasRepaint(bandIdx = -1) {
  if (bandIdx >= 0 && windowRecords[bandIdx]) {
    windowRecords[bandIdx].bandSlot.dirty = true;
  } else {
    forceAllBandUploads = true;
  }
  if (typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
}

function triggerShardRipple(bandIdx, originX = 0, originY = 0) {
  const rec = windowRecords[bandIdx];
  if (!rec) return;
  rec.rippleStartMs = performance.now();
  rec.shaderMaterial.uniforms.uRippleOrigin.value.set(originX, originY);
}

// Observe canvas resizing with devicePixelContentBoxSize outside onpaint
const canvasResizeObserver = new ResizeObserver(([entry]) => {
  if (!entry) return;
  const cssW = entry.contentRect.width || stageViewport.clientWidth || window.innerWidth;
  const cssH = entry.contentRect.height || stageViewport.clientHeight || window.innerHeight - 96;
  const dpc = entry.devicePixelContentBoxSize;
  const devW = dpc ? dpc[0].inlineSize : Math.round(cssW * (window.devicePixelRatio || 1));
  const devH = dpc ? dpc[0].blockSize : Math.round(cssH * (window.devicePixelRatio || 1));
  applyCanvasPixelSize(cssW, cssH, devW, devH);
  updateTargetScrollFromWindow();
  requestCanvasRepaint();
});

const supportsDevicePixelContentBox =
  typeof ResizeObserverEntry !== 'undefined' &&
  'devicePixelContentBoxSize' in ResizeObserverEntry.prototype;
canvasResizeObserver.observe(
  canvas,
  supportsDevicePixelContentBox ? { box: 'device-pixel-content-box' } : {}
);

// --- A. Official Crimson Alert Bar Slider ---
const alertBar = document.getElementById('nd-alert-bar');
const alertSlides = Array.from(document.querySelectorAll('.alert-slide'));
const alertCounter = document.getElementById('alert-counter');
let alertIndex = 1; // Matches official site initial slide 2/3 (fake ticket warning)

function showAlertSlide(nextIdx) {
  if (!alertSlides.length) return;
  alertIndex = (nextIdx + alertSlides.length) % alertSlides.length;
  alertSlides.forEach((slide, i) => {
    const active = i === alertIndex;
    slide.classList.toggle('is-active', active);
    if (active) {
      slide.removeAttribute('hidden');
    } else {
      slide.setAttribute('hidden', '');
    }
  });
  if (alertCounter) {
    alertCounter.textContent = `${alertIndex + 1}/${alertSlides.length}`;
  }
}

document.getElementById('alert-prev')?.addEventListener('click', () => showAlertSlide(alertIndex - 1));
document.getElementById('alert-next')?.addEventListener('click', () => showAlertSlide(alertIndex + 1));
document.getElementById('alert-close')?.addEventListener('click', () => {
  if (alertBar) {
    alertBar.setAttribute('hidden', '');
    syncChromeHeight();
  }
});

// --- B. FR / EN Language Switcher ---
const I18N_STRINGS = {
  en: {
    hero_title: 'Notre-Dame\nde Paris',
    hero_desc: 'A place of worship open to all, freely and without charge,\nfor 860 years.',
    learn_more: 'Learn more',
    opening_hours: 'Opening hours',
    free_reservation: 'Free Reservation'
  },
  fr: {
    hero_title: 'Notre-Dame\nde Paris',
    hero_desc: 'Un lieu de culte ouvert à tous, librement et gratuitement,\ndepuis 860 ans.',
    learn_more: 'En savoir plus',
    opening_hours: 'Horaires d’ouverture',
    free_reservation: 'Réservation gratuite'
  }
};

document.querySelectorAll('.lang-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const lang = btn.dataset.lang === 'fr' ? 'fr' : 'en';
    document.documentElement.lang = lang;
    document.querySelectorAll('.lang-btn').forEach((b) => {
      const active = b.dataset.lang === lang;
      b.classList.toggle('is-active', active);
      if (active) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    const dict = I18N_STRINGS[lang];
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const key = node.dataset.i18n;
      if (!dict[key]) return;
      const lines = dict[key].split('\n');
      node.textContent = '';
      lines.forEach((line, idx) => {
        if (idx > 0) node.appendChild(document.createElement('br'));
        node.appendChild(document.createTextNode(line));
      });
    });
    triggerShardRipple(0, -3.5, 1.5);
    requestCanvasRepaint(0);
  });
});

// --- C. Interactive December 2026 Today's Schedule & Inline Calendar ---
const selectedDateLabel = document.getElementById('selected-date-label');
const scheduleSubtitle = document.getElementById('schedule-subtitle');
const schedDayNote = document.getElementById('sched-day-note');
const programCardsContainer = document.getElementById('program-cards-container');
const inlineCalendar = document.getElementById('inline-calendar');
const calDaysGrid = document.getElementById('cal-days-grid');
const datepickerToggleBtn = document.getElementById('datepicker-toggle-btn');

let selectedDecDay = 9;

function getScheduleForDecemberDay(day) {
  // Dec 24 & Dec 25 — Christmas 2026 Solemnity
  if (day === 24) {
    return {
      subtitle: 'Christmas Eve — Solemnity of the Nativity of the Lord (Vigil)',
      note: 'Christmas Vigil liturgies are expected to reach full capacity early — arrive 45 min ahead.',
      cards: [
        { time: '16:00 – 17:15', title: 'Christmas Family Mass', meta: 'Cathedral Nave • Choral Liturgy', solemn: true },
        { time: '18:00 – 19:15', title: 'Vigil Mass of Christmas', meta: 'Solemn Liturgy • Broadcast KTO', solemn: true },
        { time: '20:00 – 21:15', title: 'Evening Christmas Mass', meta: 'Maîtrise Notre-Dame Choir', solemn: true },
        { time: '23:15 – 01:15', title: 'Vigil & Midnight Mass', meta: 'Archbishop of Paris • Grand Organ', solemn: true }
      ]
    };
  }
  if (day === 25) {
    return {
      subtitle: 'Christmas Day — Solemnity of the Nativity of the Lord',
      note: 'Solemn Christmas Day celebrations accompanied by the Grand Organ & Maîtrise Notre-Dame.',
      cards: [
        { time: '08:30 – 09:30', title: 'Dawn Mass of Christmas', meta: 'Cathedral Nave • Free admission', solemn: true },
        { time: '10:00 – 11:15', title: 'Gregorian Christmas Mass', meta: 'Latin & Gregorian Chant', solemn: true },
        { time: '11:30 – 12:45', title: 'Solemn Christmas Day Mass', meta: 'Cathedral Choir & Organ • KTO TV', solemn: true },
        { time: '18:00 – 19:15', title: 'Evening Feast Mass', meta: 'Solemn Vespers at 17:15', solemn: true }
      ]
    };
  }

  const dow = new Date(2026, 11, day).getDay(); // 0 Sun .. 6 Sat
  if (dow === 0) {
    return {
      subtitle: 'Sunday Liturgical Schedule — Lord’s Day at Notre-Dame',
      note: 'Sunday Confessions from 4:00 PM to 6:00 PM. Cathedral closes at 7:30 PM.',
      cards: [
        { time: '08:30 – 09:20', title: 'Morning Sunday Mass', meta: 'Cathedral Nave • Free admission', solemn: false },
        { time: '10:00 – 11:10', title: 'Gregorian Mass', meta: 'Latin & Gregorian Chant • Choir', solemn: true },
        { time: '11:30 – 12:40', title: 'International Solemn Mass', meta: 'Grand Organ & Maîtrise • KTO', solemn: true },
        { time: '18:00 – 19:00', title: 'Diocesan Evening Mass', meta: 'Solemn Vespers at 17:15 • KTO', solemn: false }
      ]
    };
  }
  if (dow === 6) {
    return {
      subtitle: 'Saturday Schedule — First Vespers & Anticipated Sunday Mass',
      note: 'Saturday opening 8:25 AM – 7:30 PM. Confessions 10 AM – 12 PM & 2 PM – 6 PM.',
      cards: [
        { time: '08:30 – 09:10', title: 'Morning Mass', meta: 'Cathedral Nave • Free admission', solemn: false },
        { time: '12:00 – 12:40', title: 'Midday Mass', meta: 'Daily Eucharist • Nave', solemn: false },
        { time: '17:15 – 17:45', title: 'First Vespers of Sunday', meta: 'Chanted Evening Prayer • KTO', solemn: false },
        { time: '18:00 – 18:55', title: 'Anticipated Sunday Mass', meta: 'Grand Organ • Broadcast KTO', solemn: true }
      ]
    };
  }
  if (dow === 5) {
    return {
      subtitle: 'Friday Schedule — Veneration of the Holy Crown of Thorns',
      note: 'Every Friday at 3:00 PM, the Knights of the Holy Sepulchre present the Holy Crown of Thorns for veneration.',
      cards: [
        { time: '12:00 – 12:40', title: 'Midday Mass', meta: 'Cathedral Nave • Free admission', solemn: false },
        { time: '15:00 – 16:30', title: 'Crown of Thorns Veneration', meta: 'Reliquary Exhibition • Silent Prayer', solemn: true },
        { time: '17:30 – 17:55', title: 'Evening Prayer (Vespers)', meta: 'Cathedral Choir • Broadcast KTO', solemn: false },
        { time: '18:00 – 18:40', title: 'Evening Mass', meta: 'Solemn Liturgy • Broadcast KTO', solemn: false }
      ]
    };
  }
  if (dow === 4) {
    return {
      subtitle: 'Thursday Nocturne — Open until 10:00 PM with Eucharistic Adoration',
      note: 'Late evening opening until 10:00 PM (last entry 9:30 PM). Candlelit prayer in the Nave.',
      cards: [
        { time: '12:00 – 12:40', title: 'Midday Mass', meta: 'Cathedral Nave • Free admission', solemn: false },
        { time: '17:30 – 17:55', title: 'Evening Prayer (Vespers)', meta: 'Chanted Liturgy • Broadcast KTO', solemn: false },
        { time: '18:00 – 18:40', title: 'Evening Mass', meta: 'Solemn Eucharist • Broadcast KTO', solemn: false },
        { time: '18:45 – 21:30', title: 'Eucharistic Adoration', meta: 'Thursday Nocturne • Silent Nave', solemn: true }
      ]
    };
  }

  // Monday – Wednesday (matches exact official Dec 9, 2026 homepage cards)
  return {
    subtitle: 'Daily services & liturgical celebrations — click any date to view live times',
    note: 'Dedicated worship queue opens 20 min before service opposite the Last Judgment portal.',
    cards: [
      { time: '12:00 – 12:40', title: 'Midday Mass', meta: 'Cathedral Nave • Free admission', solemn: false },
      { time: '15:00 – 15:30', title: 'Rosary', meta: 'Daily Prayer • Free admission', solemn: false },
      { time: '17:30 – 17:55', title: 'Evening Prayer', meta: 'Vespers • Broadcast KTO', solemn: false },
      { time: '18:00 – 18:40', title: 'Evening Mass', meta: 'Solemn Liturgy • Broadcast KTO', solemn: false }
    ]
  };
}

function buildInlineCalendar() {
  if (!calDaysGrid) return;
  calDaysGrid.textContent = '';

  const dows = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  dows.forEach((d) => {
    const hdr = document.createElement('div');
    hdr.className = 'cal-dow';
    hdr.textContent = d;
    calDaysGrid.appendChild(hdr);
  });

  // Dec 1, 2026 is Tuesday -> 1 blank cell (Monday)
  const spacer = document.createElement('div');
  calDaysGrid.appendChild(spacer);

  for (let d = 1; d <= 31; d++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cal-day-cell';
    btn.textContent = String(d);
    if (d < 9) {
      btn.disabled = true;
    } else {
      if (d === 24 || d === 25) btn.classList.add('is-feast');
      if (d === selectedDecDay) btn.classList.add('is-selected');
      btn.addEventListener('click', () => {
        selectDecemberDay(d, true);
      });
    }
    calDaysGrid.appendChild(btn);
  }
}

function setCalendarOpen(open) {
  if (!inlineCalendar || !datepickerToggleBtn) return;
  if (open) {
    inlineCalendar.removeAttribute('hidden');
  } else {
    inlineCalendar.setAttribute('hidden', '');
  }
  datepickerToggleBtn.setAttribute('aria-expanded', String(open));
  requestCanvasRepaint(2);
}

function selectDecemberDay(day, closeCal = false) {
  selectedDecDay = Math.max(9, Math.min(31, day));
  const data = getScheduleForDecemberDay(selectedDecDay);

  if (selectedDateLabel) {
    selectedDateLabel.textContent = `December ${selectedDecDay}, 2026`;
  }
  if (scheduleSubtitle) {
    scheduleSubtitle.textContent = data.subtitle;
  }
  if (schedDayNote) {
    schedDayNote.textContent = data.note;
  }

  if (programCardsContainer) {
    programCardsContainer.textContent = '';
    data.cards.forEach((c) => {
      const art = document.createElement('article');
      art.className = c.solemn ? 'program-card is-solemn' : 'program-card';

      const stripe = document.createElement('div');
      stripe.className = 'program-stripe';
      art.appendChild(stripe);

      const timeEl = document.createElement('div');
      timeEl.className = 'program-time';
      timeEl.textContent = c.time;
      art.appendChild(timeEl);

      const titleEl = document.createElement('h3');
      titleEl.className = 'program-title';
      titleEl.textContent = c.title;
      art.appendChild(titleEl);

      const metaEl = document.createElement('p');
      metaEl.className = 'program-meta';
      metaEl.textContent = c.meta;
      art.appendChild(metaEl);

      programCardsContainer.appendChild(art);
    });
  }

  document.querySelectorAll('.qdate-btn').forEach((btn) => {
    const d = Number(btn.dataset.day);
    const active = d === selectedDecDay || (d === 24 && selectedDecDay === 25);
    btn.classList.toggle('is-active', active);
  });

  buildInlineCalendar();
  if (closeCal) setCalendarOpen(false);
  triggerShardRipple(2, 0.0, 0.4);
  requestCanvasRepaint(2);
}

buildInlineCalendar();

datepickerToggleBtn?.addEventListener('click', () => {
  const isOpen = !inlineCalendar?.hasAttribute('hidden');
  setCalendarOpen(!isOpen);
});
document.getElementById('cal-close-btn')?.addEventListener('click', () => setCalendarOpen(false));

document.querySelectorAll('.qdate-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectDecemberDay(Number(btn.dataset.day || 9), true);
  });
});

document.getElementById('sched-prev-day')?.addEventListener('click', () => {
  selectDecemberDay(selectedDecDay > 9 ? selectedDecDay - 1 : 31, false);
});
document.getElementById('sched-next-day')?.addEventListener('click', () => {
  selectDecemberDay(selectedDecDay < 31 ? selectedDecDay + 1 : 9, false);
});

// Acoustic buttons inside Band 2
document.querySelectorAll('[data-sound]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sound = btn.dataset.sound;
    const bandIdx = Number(btn.dataset.band || 2);
    if (sound === 'organ') {
      playGrandOrganChord();
      triggerShardRipple(bandIdx, 0, 1.4);
      if (schedDayNote) {
        schedDayNote.textContent = '🎹 Grand Organ (7,952 pipes • 5 manuals) resonating across the cathedral stained glass!';
      }
    } else {
      playBourdonEmmanuelBell();
      triggerShardRipple(bandIdx, 0, -2.0);
      if (schedDayNote) {
        schedDayNote.textContent = '🔔 Bourdon Emmanuel (1686 • 13 tonnes • F♯) tolling across all 510 beveled glass shards!';
      }
    }
    requestCanvasRepaint(bandIdx);
  });
});

// Glass ripple action buttons inside bands
document.querySelectorAll('[data-action="ripple"]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const bandIdx = Number(btn.dataset.band || 0);
    triggerShardRipple(bandIdx, 1.8, 1.2);
  });
});

// --- D. Dock Controls (Reading Calm / Lead Seams / Section Scroll Jump) ---
if (kineticModeBtn) {
  kineticModeBtn.addEventListener('click', () => {
    fullKineticPanels = !fullKineticPanels;
    kineticModeBtn.setAttribute('aria-pressed', String(fullKineticPanels));
    const txt = kineticModeBtn.querySelector('.dock-btn-text');
    if (txt) {
      txt.textContent = fullKineticPanels ? ' Kinetic' : ' Calm';
    } else {
      kineticModeBtn.textContent = fullKineticPanels ? '✦ Kinetic' : '✦ Calm';
    }
  });
}

if (seamsToggleBtn) {
  seamsToggleBtn.addEventListener('click', () => {
    seamsOverlayActive = !seamsOverlayActive;
    seamsToggleBtn.setAttribute('aria-pressed', String(seamsOverlayActive));
  });
}

function scrollToBandIndex(index) {
  const clamped = Math.max(0, Math.min(MAX_BAND_INDEX, index));
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const targetY = (clamped / MAX_BAND_INDEX) * maxScroll;
  window.scrollTo({ top: targetY, behavior: 'smooth' });
  if (document.activeElement && document.activeElement.closest('.nav-dropdown')) {
    document.activeElement.blur();
  }
}

document.querySelectorAll('[data-jump-band]').forEach((el) => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    scrollToBandIndex(Number(el.dataset.jumpBand || 0));
  });
});

// --- E. Editorial Reader Content Catalog (All 17 Official Site Topics) ---
const READER_CATALOG = {
  discover: {
    eyebrow: 'Understand • 860 Years of History',
    title: 'History of Notre-Dame de Paris (1163 – Reopening)',
    highlight:
      'Constructed between 1163 and 1345 under Bishop Maurice de Sully, Notre-Dame de Paris is one of the supreme masterpieces of French Gothic architecture and a living house of prayer in the heart of Île de la Cité.',
    paragraphs: [
      'Following the fire of 15 April 2019, more than 2,000 master carpenters, stonemasons, stained-glass artisans, organ builders, and conservators worked together for five years to restore the medieval oak roof truss ("The Forest"), Viollet-le-Duc’s 96-meter spire, the limestone vaults, and the iconic stained-glass windows.',
      'Reopened in December 2024, the cathedral welcomes millions of pilgrims and visitors freely and without charge every year, illuminating its newly cleaned Lutetian limestone and vibrant 13th-century rose windows.'
    ],
    bullets: [
      '1163: Cornerstone laid in the presence of Pope Alexander III and King Louis VII.',
      '1250–1260: Creation of the monumental North and South Rose Windows (13.1 m diameter).',
      '1844–1864: Historic restoration led by Eugène Viollet-le-Duc and Jean-Baptiste Lassus.',
      '2024–2026: Full liturgical reopening, restored Treasury, and return of daily services.'
    ],
    ctaLabel: 'Book Free Admission Slot',
    ctaModal: 'modal-reserve'
  },
  practical: {
    eyebrow: 'Visit • Practical Information',
    title: 'Prepare Your Visit to Notre-Dame de Paris',
    highlight:
      'Entry to Notre-Dame Cathedral is 100% free for all visitors. Warning: no third-party platform or guide is authorized to sell admission tickets.',
    paragraphs: [
      'Located at 6 Parvis Notre-Dame — Place Jean-Paul II, 75004 Paris, the cathedral is open daily with extended Thursday evening hours until 10:00 PM. Last entry is always 30 minutes before closing.',
      'Visitors with or without a free reservation are welcome. Booking a free 30-minute entry slot up to 2 days ahead significantly reduces waiting time on the forecourt.'
    ],
    bullets: [
      'Opening Hours: Mon–Fri 7:55 AM – 7:00 PM (Thu until 10:00 PM); Sat 8:25 AM – 7:30 PM; Sun 8:15 AM – 7:30 PM.',
      'Metro & RER Access: Metro Line 4 (Cité / Saint-Michel), Lines 1 & 11 (Hôtel de Ville), RER B & C (Saint-Michel Notre-Dame).',
      'Accessibility: Step-free entrance and dedicated welcome queue for visitors with reduced mobility.',
      'Safety Guidelines: Suitcases and large backpacks are not permitted inside; respectful attire is requested in this active place of worship.'
    ],
    ctaLabel: 'Make a Free Reservation',
    ctaModal: 'modal-reserve'
  },
  architecture: {
    eyebrow: 'Understand • Gothic Architecture',
    title: 'West Façade, Rose Windows, Flying Buttresses & Spire',
    highlight:
      'Spanning 130 meters in length with twin 69-meter towers and a 96-meter oak-and-lead spire, Notre-Dame pioneered the soaring flying buttress system that enabled walls of luminous stained glass.',
    paragraphs: [
      'The West Façade tells sacred history in stone across three sculpted portals — the Portal of the Virgin, the Portal of the Last Judgment, and the Portal of Saint Anne — crowned by the Gallery of Kings and the 9.6-meter West Rose Window.',
      'Along the exterior choir, slender flying buttresses carry the outward thrust of the 33-meter-high nave vaults, creating airy clerestory windows that flood the restored cream limestone with jewel-toned light.'
    ],
    bullets: [
      'Three Monumental Rose Windows: West (1225), North (1250), and South (1260).',
      'Viollet-le-Duc Spire: Rebuilt identically in 2024 from seasoned French oak and topped with a new gilded bronze rooster reliquary.',
      'Roof Frame ("The Forest"): Hand-hewn oak beams using traditional 13th-century medieval carpentry axes.'
    ],
    ctaLabel: 'Explore Today’s Schedule',
    ctaBand: 2
  },
  crown: {
    eyebrow: 'Pray • Sacred Relics',
    title: 'Veneration of the Holy Crown of Thorns',
    highlight:
      'Acquired by King Saint Louis in 1239 and preserved safely during the 2019 fire, the Holy Crown of Thorns rests in a bespoke contemporary cedar-and-bronze reliquary inside the axial chapel.',
    paragraphs: [
      'Veneration of the Holy Crown of Thorns is one of the most cherished spiritual traditions of Notre-Dame de Paris, drawing pilgrims from around the globe.',
      'During veneration services, the Knights and Dames of the Equestrian Order of the Holy Sepulchre accompany the relic for silent prayer and devotion.'
    ],
    bullets: [
      'Weekly Veneration: Every Friday at 3:00 PM in the Cathedral Nave.',
      'Lent & Good Friday: Extended veneration hours throughout Holy Week.',
      'Admission: Free for all faithful; please follow the dedicated liturgical entrance.'
    ],
    ctaLabel: 'View Friday Schedule',
    ctaBand: 2
  },
  confessions: {
    eyebrow: 'Pray • Sacrament of Reconciliation',
    title: 'Confessions at Notre-Dame de Paris',
    highlight:
      'Priests welcome visitors and pilgrims daily in the cathedral’s confessional chapels in French, English, Spanish, Italian, and additional languages depending on availability.',
    paragraphs: [
      'The Sacrament of Reconciliation is offered every day of the week without appointment. Simply follow the clear signage inside the side aisles.',
      'During major liturgical seasons such as Advent, Christmas, and Lent, additional confessors are present throughout the afternoon.'
    ],
    bullets: [
      'Monday to Saturday: 10:00 AM – 12:00 PM and 2:00 PM – 6:00 PM.',
      'Sundays & Feast Days: 4:00 PM – 6:00 PM.',
      'No reservation required; enter via the dedicated worship/sacrament welcome line.'
    ],
    ctaLabel: 'View Today’s Services',
    ctaBand: 2
  },
  music: {
    eyebrow: 'Pray & Understand • Sacred Music',
    title: 'Grand Organ, Maîtrise Choir & Bourdon Bell Emmanuel',
    highlight:
      'With 7,952 pipes across 115 stops and 5 manuals, the Grand Organ of Notre-Dame de Paris is France’s largest pipe organ, meticulously cleaned and re-voiced over four years.',
    paragraphs: [
      'In the South Tower hangs the legendary Bourdon Emmanuel, cast in 1686 and weighing 13 tonnes. Tuned to F♯, its warm bronze resonance rings across Paris on major Christian feast days and historic national moments.',
      'Musique Sacrée à Notre-Dame de Paris and the Maîtrise choir lead daily sung liturgy and offer evening sacred music concerts throughout the year.'
    ],
    bullets: [
      'Grand Organ: 7,952 pipes (Cavaillé-Coll 1868 & historic Clicquot stops), completely restored in 2024.',
      'Ten Cathedral Bells: 8 bells in the North Tower + Marie & Bourdon Emmanuel in the South Tower.',
      'Liturgical Music: Sung Vespers every evening at 5:30 PM (5:15 PM Sat/Sun) and Solemn Sunday Masses.'
    ],
    ctaLabel: 'Support Sacred Music',
    ctaModal: 'modal-donate'
  },
  treasury: {
    eyebrow: 'Visit • Cathedral Treasury',
    title: 'Visit the Treasury of Notre-Dame de Paris',
    highlight:
      'Re-envisioned in a serene jewel-box scenography within the sacristy, the Treasury exhibits reliquaries, sacred vestments, medieval manuscripts, and masterpieces of French goldsmithing.',
    paragraphs: [
      'While access to the Cathedral Nave is always 100% free, the adjacent Treasury museum features a modest entrance fee supporting conservation of the cathedral’s liturgical heritage.',
      'Highlights include the 19th-century coronation reliquaries designed by Viollet-le-Duc, chalices, monstrances, and historic robes preserved from the 2019 fire.'
    ],
    bullets: [
      'Full Rate: €12 • Reduced Rate: €6 (students, seniors, job seekers) • Free for visitors under 18.',
      'Access: Located along the south ambulatory inside the cathedral.',
      'Hours: Open daily during cathedral hours (last entry 45 min before closing).'
    ],
    ctaLabel: 'Book Free Cathedral Entry',
    ctaModal: 'modal-reserve'
  },
  'app-info': {
    eyebrow: 'Visit • Official Mobile Companion',
    title: 'Official Notre-Dame de Paris App',
    highlight:
      'Available free on the Apple App Store and Google Play — plan your visit, hold your free reservation QR pass, and listen to rich multilingual audio tours.',
    paragraphs: [
      'Designed specifically for pilgrims and visitors, the official app provides real-time opening updates, interactive floor maps of all 29 side chapels, daily liturgy texts, and curated themed tours (35 min Express, 60 min Art & Architecture, and Family Discovery).',
      'Remember to bring headphones so you can enjoy the audio commentary quietly inside the cathedral.'
    ],
    bullets: [
      'Instant Free Reservation Pass storage and forecourt crowd updates.',
      'Multilingual Audio Guides (EN, FR, ES, IT, DE, PT, ZH, JA, KO).',
      'Live Mass readings, prayer booklets, and Saint-of-the-Day reflections.'
    ],
    ctaLabel: 'Reserve Free Time Slot',
    ctaModal: 'modal-reserve'
  },
  shop: {
    eyebrow: 'Official Boutique • e-Shop',
    title: 'Notre-Dame de Paris Online Shop',
    highlight:
      'Every purchase from the official boutique directly supports the daily liturgical life, hospitality, and maintenance of Notre-Dame Cathedral.',
    paragraphs: [
      'Discover objects carefully crafted by French artisans and exclusively selected for Notre-Dame — ideal for baptisms, communions, confirmations, weddings, or meaningful keepsakes of Paris.'
    ],
    bullets: [
      'Memories: Official souvenir medals, bronze reproductions, and stained-glass inspired gifts.',
      'Rosaries & Decade Rosaries: Handcrafted olive wood, mother-of-pearl, and crystal rosaries.',
      'Christian Jewelry: Miraculous Medals, Notre-Dame crosses, and gold-plated pendants.',
      'Religious Ornaments: Statuettes of Our Lady of Paris, icons, and Advent nativity santons.',
      'Books, Guides & Audio: Official architectural guides, restoration chronicles, and Maîtrise CDs.'
    ],
    ctaLabel: 'Support the Cathedral',
    ctaModal: 'modal-donate'
  },
  'kto-live': {
    eyebrow: 'Pray • Broadcast Worldwide',
    title: 'Live Masses & Services on KTO TV',
    highlight:
      'Can’t travel to Paris? Join the liturgical prayer of Notre-Dame de Paris every day via KTO Catholic Television and the official cathedral livestream.',
    paragraphs: [
      'Every evening, Vespers (5:30 PM Paris time) and Evening Mass (6:00 PM) are broadcast live from the restored choir, along with Sunday Solemn Masses and Christmas 2026 celebrations.',
      'Check the interactive Today’s Schedule in Band 3 to see all broadcast liturgies marked “Broadcast KTO”.'
    ],
    bullets: [
      'Weekdays: 5:30 PM Evening Prayer (Vespers) & 6:00 PM Evening Mass.',
      'Saturdays: 5:15 PM First Vespers & 6:00 PM Anticipated Sunday Mass.',
      'Sundays & Solemnities: 11:30 AM International Mass & 6:00 PM Diocesan Mass.'
    ],
    ctaLabel: 'Share a Spiritual Grace',
    ctaModal: 'modal-testify'
  },
  highlights: {
    eyebrow: 'Highlights • December 2026',
    title: 'Latest News & Liturgical Highlights',
    highlight:
      'Follow the rhythm of Advent, Christmas 2026 celebrations, cultural concerts, and announcements from the Rector and Archdiocese of Paris.',
    paragraphs: [
      '26.11.28 — Blessing of the Nativity Scene: Monsignor Olivier Ribadeau Dumas blessed the Provençal nativity scene handcrafted by artisans of the Arles Santonniers’ Fair, on display throughout Advent and Epiphany.',
      '26.11.18 — #RedWeek Illumination: Notre-Dame illuminated its twin towers in deep crimson alongside monuments worldwide to honor persecuted Christians and defend religious freedom.',
      '26.11.06 — Christmas 2026 Program: Complete vigil, family, Gregorian, and Midnight Mass schedule for December 24 & 25.'
    ],
    bullets: [
      'December 7: Exceptional late opening at 11:30 AM.',
      'December 24–25: Solemnity of the Nativity of the Lord (select Dec 24 in Today’s Schedule).',
      'Every Friday at 3:00 PM: Veneration of the Holy Crown of Thorns.'
    ],
    ctaLabel: 'View Christmas Schedule',
    ctaBand: 2
  },
  'news-christmas': {
    eyebrow: 'News • 26.11.06',
    title: 'Christmas 2026 at Notre-Dame de Paris',
    highlight:
      'Christmas, Solemnity of the Nativity of the Lord — On 24 and 25 December 2026, Notre-Dame de Paris celebrates the great feast commemorating the Nativity of Jesus.',
    paragraphs: [
      'Join the parish community, the Maîtrise Notre-Dame choir, and the titular organists for an unforgettable sequence of Christmas Eve vigils and Christmas Day solemn Masses beneath the newly luminous Gothic vaults.',
      'Entry remains 100% free and open to all without paid tickets; due to high attendance, arriving 45 minutes before each liturgy is warmly recommended.'
    ],
    bullets: [
      'Dec 24 (Christmas Eve): 4:00 PM Family Mass • 6:00 PM Vigil Mass • 8:00 PM Evening Mass • 11:15 PM Vigil & Midnight Mass.',
      'Dec 25 (Christmas Day): 8:30 AM Dawn Mass • 10:00 AM Gregorian Mass • 11:30 AM Solemn Mass (KTO TV) • 5:15 PM Vespers & 6:00 PM Evening Mass.',
      'The Provençal nativity scene remains open for quiet contemplation daily through early January.'
    ],
    ctaLabel: 'View Dec 24–25 in Schedule',
    ctaBand: 2
  },
  'news-nativity': {
    eyebrow: 'News • 26.11.28',
    title: 'Blessing of the Nativity Scene at Notre-Dame de Paris',
    highlight:
      'On the eve of the first Sunday in Advent, Saturday November 28, Monsignor Olivier Ribadeau Dumas, rector and archpriest, blessed the cathedral’s nativity scene.',
    paragraphs: [
      'Created in partnership with the historic Arles Santonniers’ Fair, the handcrafted nativity display brings together traditional Provençal clay figurines representing craftsmen, shepherds, and the Holy Family.',
      'Visitors can admire the nativity scene daily along the ambulatory throughout the Advent and Christmas seasons.'
    ],
    bullets: [
      'Location: Inside the Cathedral ambulatory (free admission).',
      'Artisanship: Hand-painted terracotta santons crafted in Provence.',
      'Season: Open daily from the First Sunday of Advent through Candlemas.'
    ],
    ctaLabel: 'Plan Your Advent Visit',
    ctaModal: 'modal-reserve'
  },
  'news-redweek': {
    eyebrow: 'News • 26.11.18 • #RedWeek',
    title: 'Notre-Dame de Paris Lights Up in Red to Mark #RedWeek',
    highlight:
      'For the eleventh consecutive year, Aid to the Church in Need (ACN) organized RedWeek (15–22 November 2026), uniting cathedrals across the world in prayer for religious freedom.',
    paragraphs: [
      'As dusk fell over the Seine, Notre-Dame’s restored West Façade glowed in deep crimson light, standing in solidarity with Christians and religious minorities experiencing persecution across the globe.',
      'A special prayer vigil and Evening Mass were celebrated inside the nave and broadcast internationally.'
    ],
    bullets: [
      'Global Initiative: Over 600 churches and landmarks illuminated across 25 countries.',
      'Mission: Raising awareness of freedom of conscience and supporting communities in need.'
    ],
    ctaLabel: 'Share a Prayer Testimony',
    ctaModal: 'modal-testify'
  },
  qa: {
    eyebrow: 'Help • Frequently Asked Questions',
    title: 'Q&A — Visiting & Praying at Notre-Dame',
    highlight:
      'Quick answers to the most common visitor questions — or click “Ask Notre-Dame” in the bottom-right corner to chat anytime.',
    paragraphs: [
      'Is admission free? Yes! Entry to Notre-Dame de Paris is 100% free. Never buy tickets from unauthorized third-party websites or street sellers.',
      'Do I need a reservation? Reservations are free and optional, opening 2 days in advance to shorten your wait on the forecourt. Visitors without a reservation can always join the walk-in queue.'
    ],
    bullets: [
      'Photography: Permitted without flash or tripods, respecting silence during services.',
      'Dress Code: Modest, respectful attire appropriate for an active Catholic cathedral.',
      'Luggage: Large suitcases and bulky bags are not allowed; no cloakroom is available on-site.'
    ],
    ctaLabel: 'Book a Free Time Slot',
    ctaModal: 'modal-reserve'
  },
  partners: {
    eyebrow: 'Support & Heritage',
    title: 'Notre-Dame Foundation, Friends & Partners',
    highlight:
      'The life, cultural mission, and ongoing care of Notre-Dame de Paris are sustained by generous donors and partner institutions in France and abroad.',
    paragraphs: [
      'Fondation Notre-Dame, Friends of Notre-Dame de Paris, Musique Sacrée à Notre-Dame de Paris, and the Diocese of Paris collaborate to welcome millions of visitors freely every year, fund liturgical music, and preserve the cathedral’s sacred art.'
    ],
    bullets: [
      'Fondation Notre-Dame — Solidarity, education, and cultural heritage.',
      'Friends of Notre-Dame de Paris — International patronage for restoration & conservation.',
      'Musique Sacrée à Notre-Dame — Training young choristers and maintaining the Grand Organ.'
    ],
    ctaLabel: 'Make a Donation',
    ctaModal: 'modal-donate'
  },
  legal: {
    eyebrow: 'Legal Notice & Privacy',
    title: 'Legal Notice, Privacy & Demo Information',
    highlight:
      'Notre-Dame Cathedral of Paris — 6 Parvis Notre-Dame, Place Jean-Paul II, 75004 Paris, France.',
    paragraphs: [
      'This interactive showcase reimagines the official notredamedeparis.fr/en/ homepage using the HTML-in-Canvas Web API and 3D beveled stained-glass shaders. Forms (reservations, donations, and testimonies) run locally in your browser as interactive previews and do not transmit personal data to external servers.',
      'For real bookings and contributions, always use the official cathedral portals: notredamedeparis.fr, resa.notredamedeparis.fr, and paiement.notredamedeparis.fr.'
    ],
    bullets: [
      'Zero external tracking cookies or third-party scripts (strict Content-Security-Policy).',
      '2,040 watertight polygon glass shards extracted locally from 4 Notre-Dame artifact windows.'
    ]
  }
};

// --- F. Modern <dialog closedby="any"> Modal Management + Safari Fallback ---
const supportsNativeClosedBy =
  typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;

document.querySelectorAll('dialog.nd-dialog').forEach((dlg) => {
  if (!supportsNativeClosedBy) {
    dlg.addEventListener('click', (e) => {
      if (e.target !== dlg) return;
      const r = dlg.getBoundingClientRect();
      const inside =
        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) dlg.close();
    });
  }
});

document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
  btn.addEventListener('click', () => {
    btn.closest('dialog')?.close();
  });
});

function openModalById(id) {
  const dlg = document.getElementById(id);
  if (!dlg || typeof dlg.showModal !== 'function') return;
  if (!dlg.open) dlg.showModal();
  if (id === 'modal-search') {
    renderSearchResults('');
    document.getElementById('site-search-input')?.focus();
  }
}

document.querySelectorAll('[data-open-modal]').forEach((btn) => {
  btn.addEventListener('click', () => {
    openModalById(btn.dataset.openModal);
  });
});

// Editorial Reader Modal Population (Safe DOM Construction, zero innerHTML)
const readerDialog = document.getElementById('modal-reader');
const readerEyebrow = document.getElementById('reader-eyebrow');
const readerTitle = document.getElementById('reader-title');
const readerBody = document.getElementById('reader-body');
const readerPrimaryCta = document.getElementById('reader-primary-cta');
let activeReaderAction = null;

function openReaderTopic(key) {
  const entry = READER_CATALOG[key] || READER_CATALOG.discover;
  if (!readerDialog || !readerBody) return;

  if (readerEyebrow) readerEyebrow.textContent = entry.eyebrow;
  if (readerTitle) readerTitle.textContent = entry.title;

  readerBody.textContent = '';

  if (entry.highlight) {
    const hi = document.createElement('div');
    hi.className = 'reader-highlight';
    hi.textContent = entry.highlight;
    readerBody.appendChild(hi);
  }

  (entry.paragraphs || []).forEach((text) => {
    const p = document.createElement('p');
    p.textContent = text;
    readerBody.appendChild(p);
  });

  if (entry.bullets && entry.bullets.length) {
    const ul = document.createElement('ul');
    ul.className = 'reader-list';
    entry.bullets.forEach((line) => {
      const li = document.createElement('li');
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0 && colonIdx < 36) {
        const strong = document.createElement('strong');
        strong.textContent = line.slice(0, colonIdx + 1);
        li.appendChild(strong);
        li.appendChild(document.createTextNode(line.slice(colonIdx + 1)));
      } else {
        li.textContent = line;
      }
      ul.appendChild(li);
    });
    readerBody.appendChild(ul);
  }

  activeReaderAction = null;
  if (readerPrimaryCta) {
    if (entry.ctaLabel && (entry.ctaModal || entry.ctaBand !== undefined)) {
      readerPrimaryCta.textContent = entry.ctaLabel;
      readerPrimaryCta.removeAttribute('hidden');
      activeReaderAction = () => {
        readerDialog.close();
        if (entry.ctaModal) {
          openModalById(entry.ctaModal);
        } else if (entry.ctaBand !== undefined) {
          scrollToBandIndex(entry.ctaBand);
          if (key === 'news-christmas') selectDecemberDay(24, true);
          if (key === 'crown') selectDecemberDay(11, true);
        }
      };
    } else {
      readerPrimaryCta.setAttribute('hidden', '');
    }
  }

  if (!readerDialog.open) readerDialog.showModal();
}

readerPrimaryCta?.addEventListener('click', () => {
  if (activeReaderAction) activeReaderAction();
});

document.querySelectorAll('[data-open-reader]').forEach((btn) => {
  btn.addEventListener('click', () => {
    openReaderTopic(btn.dataset.openReader);
  });
});

// --- G. Modal Forms (IME-Safe Enter + Post-Interaction Validation) ---
function wireModalForm(formId, statusId, onSuccess) {
  const form = document.getElementById(formId);
  const statusEl = document.getElementById(statusId);
  if (!form || !statusEl) return;

  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
      if (e.isComposing || e.keyCode === 229) {
        e.preventDefault();
      }
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    form.classList.add('was-validated');
    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector(':invalid');
      if (firstInvalid && typeof firstInvalid.focus === 'function') {
        firstInvalid.focus();
      }
      statusEl.classList.add('is-warn');
      statusEl.textContent = '⚠ Please complete the highlighted fields above.';
      statusEl.removeAttribute('hidden');
      return;
    }

    const fd = new FormData(form);
    statusEl.classList.remove('is-warn');
    statusEl.textContent = onSuccess(fd);
    statusEl.removeAttribute('hidden');
    triggerShardRipple(Math.round(smoothScrollProgress), 0, 0);
  });
}

wireModalForm('reserve-form', 'reserve-status', (fd) => {
  const name = String(fd.get('visitor_name') || 'Visitor').trim().slice(0, 40);
  const day = String(fd.get('visit_day') || 'Tomorrow (Dec 10)');
  const party = String(fd.get('party_size') || '2');
  const slot = String(fd.get('visit_slot') || '09:00 Morning');
  const code = 1000 + Math.floor(Math.random() * 8999);
  return `✓ Free Demo Pass #ND-${code} confirmed for ${name} (${party} visitors • ${day} • ${slot}). Admission is always €0.`;
});

wireModalForm('donate-form', 'donate-status', (fd) => {
  const name = String(fd.get('donor_name') || 'Friend').trim().slice(0, 40);
  const tier = String(fd.get('tier') || '€35');
  const purpose = String(fd.get('purpose') || 'Support the Cathedral');
  return `✓ Thank you, ${name}! Demo pledge of ${tier} recorded for “${purpose}”.`;
});

wireModalForm('testify-form', 'testify-status', (fd) => {
  const name = String(fd.get('author_name') || 'Anonymous pilgrim').trim().slice(0, 40);
  return `✓ Thank you, ${name}. Your spiritual grace testimony has been received (demo preview).`;
});

// --- H. Site Search Modal Index ---
const SEARCH_INDEX = [
  { title: 'Opening Hours & Free Admission', desc: 'Mon–Fri 7:55 AM–7 PM (Thu 10 PM), Sat 8:25 AM, Sun 8:15 AM', action: () => scrollToBandIndex(0) },
  { title: 'Free Admission: Reserve a Time Slot', desc: 'Book a free €0 pass up to 2 days before your visit', action: () => openModalById('modal-reserve') },
  { title: 'Today’s Schedule — Masses & Services', desc: 'Interactive December 2026 schedule, Vespers, Rosary & Christmas', action: () => scrollToBandIndex(2) },
  { title: 'Christmas 2026 at Notre-Dame de Paris', desc: 'December 24 & 25 Vigil, Family, Gregorian & Midnight Masses', action: () => openReaderTopic('news-christmas') },
  { title: 'Veneration of the Holy Crown of Thorns', desc: 'Every Friday at 3:00 PM in the Cathedral Nave', action: () => openReaderTopic('crown') },
  { title: 'Confessions (Sacrament of Reconciliation)', desc: 'Mon–Sat 10 AM–12 PM & 2–6 PM; Sun 4–6 PM', action: () => openReaderTopic('confessions') },
  { title: 'Practical Information, Metro & Accessibility', desc: '6 Parvis Notre-Dame, RER B/C, Metro 4, safety & access', action: () => openReaderTopic('practical') },
  { title: 'Grand Organ, Choir & Bourdon Bell Emmanuel', desc: '7,952 pipes, 13-tonne 1686 bell, live acoustic synthesis', action: () => openReaderTopic('music') },
  { title: 'Visit the Treasury (€12 / €6)', desc: 'Reliquaries, vestments & cathedral goldsmithing', action: () => openReaderTopic('treasury') },
  { title: 'Online Shop (Boutique)', desc: 'Memories, Rosaries, Christian Jewelry, Ornaments & Books', action: () => openReaderTopic('shop') },
  { title: 'Share a Spiritual Grace (Testify)', desc: 'Share a prayer answered or moment of peace at Notre-Dame', action: () => openModalById('modal-testify') },
  { title: 'Blessing of the Nativity Scene (26.11.28)', desc: 'Provençal santons crafted by the Arles Santonniers’ Fair', action: () => openReaderTopic('news-nativity') },
  { title: '#RedWeek Illumination (26.11.18)', desc: 'Notre-Dame lit in red for global religious freedom', action: () => openReaderTopic('news-redweek') },
  { title: 'Donate to Support the Cathedral', desc: 'Offer a candle, Mass intention, or cathedral conservation gift', action: () => openModalById('modal-donate') }
];

const searchInput = document.getElementById('site-search-input');
const searchResultsEl = document.getElementById('search-results');
const searchDialog = document.getElementById('modal-search');

function renderSearchResults(query) {
  if (!searchResultsEl) return;
  const q = query.trim().toLowerCase();
  const matches = q
    ? SEARCH_INDEX.filter(
        (item) =>
          item.title.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q)
      )
    : SEARCH_INDEX.slice(0, 7);

  searchResultsEl.textContent = '';
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'dialog-lead';
    empty.textContent = `No topics matched “${query}”. Try “Christmas”, “hours”, “Confessions”, “Crown”, or “Organ”.`;
    searchResultsEl.appendChild(empty);
    return;
  }

  matches.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'search-result-item';
    const strong = document.createElement('strong');
    strong.textContent = item.title;
    const span = document.createElement('span');
    span.textContent = item.desc;
    btn.appendChild(strong);
    btn.appendChild(span);
    btn.addEventListener('click', () => {
      searchDialog?.close();
      item.action();
    });
    searchResultsEl.appendChild(btn);
  });
}

searchInput?.addEventListener('input', () => {
  renderSearchResults(searchInput.value);
});

// --- I. Bottom-Right Cathedral Q&A Assistant ---
const chatFab = document.getElementById('chat-fab');
const chatDrawer = document.getElementById('cathedral-chat-drawer');
const chatMessages = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');

function toggleChatDrawer(forceState) {
  if (!chatDrawer || !chatFab) return;
  const open = forceState !== undefined ? forceState : chatDrawer.hasAttribute('hidden');
  if (open) {
    chatDrawer.removeAttribute('hidden');
    chatFab.setAttribute('aria-expanded', 'true');
    chatInput?.focus();
  } else {
    chatDrawer.setAttribute('hidden', '');
    chatFab.setAttribute('aria-expanded', 'false');
  }
}

chatFab?.addEventListener('click', () => toggleChatDrawer());
document.getElementById('chat-close-btn')?.addEventListener('click', () => toggleChatDrawer(false));

function replyForQuestion(raw) {
  const q = raw.toLowerCase();
  if (q.includes('hour') || q.includes('open') || q.includes('close') || q.includes('time')) {
    return 'Notre-Dame is open Mon–Fri 7:55 AM – 7:00 PM (until 10:00 PM Thursday), Sat 8:25 AM – 7:30 PM, and Sun 8:15 AM – 7:30 PM. Last entry is 30 minutes before closing. On Dec 7, exceptional opening is 11:30 AM.';
  }
  if (q.includes('ticket') || q.includes('free') || q.includes('book') || q.includes('reserv')) {
    return 'Admission to Notre-Dame is 100% FREE — beware of unauthorized paid ticket websites! Free time slots open up to 2 days ahead via our Free Reservation button, or you can join the free walk-in queue.';
  }
  if (q.includes('christmas') || q.includes('24') || q.includes('25') || q.includes('noel')) {
    return 'Christmas 2026 Masses: Dec 24 at 4:00 PM (Family), 6:00 PM (Vigil), 8:00 PM, and 11:15 PM (Vigil & Midnight Mass). Dec 25 at 8:30 AM, 10:00 AM (Gregorian), 11:30 AM (Solemn/KTO), and 6:00 PM.';
  }
  if (q.includes('confess') || q.includes('reconcil')) {
    return 'Confessions are heard Mon–Sat from 10:00 AM – 12:00 PM and 2:00 PM – 6:00 PM, and Sundays/feast days from 4:00 PM – 6:00 PM — no reservation needed.';
  }
  if (q.includes('crown') || q.includes('relic') || q.includes('thorn')) {
    return 'The Holy Crown of Thorns is presented for veneration every Friday at 3:00 PM inside the Cathedral Nave.';
  }
  if (q.includes('metro') || q.includes('rer') || q.includes('address') || q.includes('where')) {
    return 'Address: 6 Parvis Notre-Dame, Place Jean-Paul II, 75004 Paris. Take Metro Line 4 (Cité / Saint-Michel) or RER B & C (Saint-Michel Notre-Dame).';
  }
  if (q.includes('treasury') || q.includes('organ') || q.includes('bell')) {
    return 'The Treasury is €12 (€6 reduced, free under 18). Visit Section 3 (Schedule) to hear our live Web Audio Grand Organ & Bourdon Emmanuel bell resonance across the stained glass!';
  }
  return 'Entry to Notre-Dame de Paris is 100% free! You can check Opening Hours in Section 1, Practical Info in Section 2, the interactive December 2026 Mass Schedule in Section 3, or Latest News & Shop in Section 4.';
}

function submitChatQuestion(text) {
  const clean = text.trim();
  if (!clean || !chatMessages) return;

  const userBubble = document.createElement('div');
  userBubble.className = 'chat-msg user';
  userBubble.textContent = clean;
  chatMessages.appendChild(userBubble);

  const botBubble = document.createElement('div');
  botBubble.className = 'chat-msg bot';
  botBubble.textContent = replyForQuestion(clean);
  chatMessages.appendChild(botBubble);

  chatMessages.scrollTop = chatMessages.scrollHeight;
}

document.querySelectorAll('.chat-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    submitChatQuestion(chip.dataset.ask || chip.textContent);
  });
});

chatInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) {
    e.preventDefault();
  }
});

chatForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!chatInput) return;
  submitChatQuestion(chatInput.value);
  chatInput.value = '';
});

// Repaint live HTML-in-Canvas textures on DOM selection or focus changes inside bands
allBandElements.forEach((bandEl, idx) => {
  ['focusin', 'focusout', 'click'].forEach((evt) => {
    bandEl.addEventListener(evt, () => {
      requestCanvasRepaint(idx);
    });
  });
});

document.addEventListener('selectionchange', () => {
  requestCanvasRepaint();
});

// ============================================================================
// 10. POINTER TRACKING (CANVAS-RELATIVE) & NATIVE SCROLL CHOREOGRAPHY
// ============================================================================

const pointerWorld = new THREE.Vector2(0, 0);
const pointerTrail = new THREE.Vector2(0, 0);
const targetPointerWorld = new THREE.Vector2(0, 0);
let targetPointerActive = 0.0;
let smoothPointerActive = 0.0;

window.addEventListener(
  'pointermove',
  (e) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    if (e.clientY < rect.top || e.clientY > rect.bottom) {
      targetPointerActive = 0.0;
      return;
    }
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * camera.position.z;
    const halfW = halfH * camera.aspect;
    targetPointerWorld.set(nx * halfW, ny * halfH);
    if (targetPointerActive < 0.01) {
      pointerWorld.copy(targetPointerWorld);
      pointerTrail.copy(targetPointerWorld);
    }
    targetPointerActive = 1.0;
  },
  { passive: true }
);

window.addEventListener(
  'pointerleave',
  () => {
    targetPointerActive = 0.0;
  },
  { passive: true }
);

let targetScrollProgress = 0.0;
let smoothScrollProgress = 0.0;

function updateTargetScrollFromWindow() {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const ratio = THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1);
  targetScrollProgress = ratio * MAX_BAND_INDEX;
}

window.addEventListener('scroll', updateTargetScrollFromWindow, { passive: true });
updateTargetScrollFromWindow();

function evaluateBandTransitionStates(scrollProg) {
  const states = WINDOWS_META.map(() => ({
    explosion: 1.0,
    opacity: 0.0,
    visible: false,
    isSettled: false
  }));

  const clamped = THREE.MathUtils.clamp(scrollProg, 0.0, MAX_BAND_INDEX);
  const seg = Math.min(MAX_BAND_INDEX - 1, Math.floor(clamped));
  const rawFrac = clamped - seg;

  // Generous dwell plateau [0..0.09] and [0.91..1.0] for effortless reading & clicking
  const t = THREE.MathUtils.smoothstep(rawFrac, 0.09, 0.91);
  const outExplode = THREE.MathUtils.smoothstep(t, 0.0, 0.9);
  const inExplode = 1.0 - THREE.MathUtils.smoothstep(t, 0.1, 1.0);

  if (outExplode < 0.999) {
    states[seg].explosion = outExplode;
    states[seg].opacity = 1.0;
    states[seg].visible = true;
    states[seg].isSettled = outExplode < 0.015;
  }

  if (inExplode < 0.999) {
    states[seg + 1].explosion = inExplode;
    states[seg + 1].opacity = 1.0;
    states[seg + 1].visible = true;
    states[seg + 1].isSettled = inExplode < 0.015;
  }

  return states;
}

let lastDockIndex = -1;
let smoothUiTiltScale = 0.36;
let smoothWireframeMix = 0.0;

function updateSceneAndSyncDOM(nowMs, changedElementsSet = null) {
  const timeSec = nowMs * 0.001;

  smoothScrollProgress += (targetScrollProgress - smoothScrollProgress) * 0.13;
  if (Math.abs(targetScrollProgress - smoothScrollProgress) < 0.0008) {
    smoothScrollProgress = targetScrollProgress;
  }

  pointerWorld.lerp(targetPointerWorld, 0.28);
  pointerTrail.lerp(targetPointerWorld, 0.075);
  smoothPointerActive += (targetPointerActive - smoothPointerActive) * 0.18;

  const targetTiltScale = fullKineticPanels ? 1.0 : 0.36;
  smoothUiTiltScale += (targetTiltScale - smoothUiTiltScale) * 0.14;

  const targetWf = seamsOverlayActive ? 1.0 : 0.0;
  smoothWireframeMix += (targetWf - smoothWireframeMix) * 0.14;

  const states = evaluateBandTransitionStates(smoothScrollProgress);
  const nearestIdx = Math.round(smoothScrollProgress);
  const activeMeta = WINDOWS_META[nearestIdx] || WINDOWS_META[0];

  if (nearestIdx !== lastDockIndex) {
    lastDockIndex = nearestIdx;
    if (svgInspectLink) {
      svgInspectLink.href = activeMeta.svgUrl;
      svgInspectLink.textContent = `SVG (${activeMeta.shardCount}) ↗`;
    }
    stepPills.forEach((pill, idx) => {
      const active = idx === nearestIdx;
      pill.classList.toggle('is-active', active);
      if (active) pill.setAttribute('aria-current', 'step');
      else pill.removeAttribute('aria-current');
    });
  }

  const activeState = states[nearestIdx];
  const scatterPct = Math.round((activeState ? activeState.explosion : 0) * 100);
  if (footerShardReadout) {
    footerShardReadout.textContent =
      scatterPct === 0
        ? `Assembled • ${activeMeta.shardCount} Shards`
        : `Shattering • ${scatterPct}% Crossover`;
  }

  dustMaterial.uniforms.uTime.value = timeSec;
  dustMaterial.uniforms.uTint.value.lerp(activeMeta.sunColor, 0.06);

  // Sync soft-blurred full-bleed ambient stained-glass backdrop across scroll transitions
  const segA = Math.min(MAX_BAND_INDEX - 1, Math.floor(THREE.MathUtils.clamp(smoothScrollProgress, 0, MAX_BAND_INDEX)));
  const segB = Math.min(MAX_BAND_INDEX, segA + 1);
  ambientBackdropMat.uniforms.uTexA.value = windowRecords[segA].glassTex;
  ambientBackdropMat.uniforms.uTexB.value = windowRecords[segB].glassTex;
  ambientBackdropMat.uniforms.uMix.value = THREE.MathUtils.clamp(smoothScrollProgress - segA, 0, 1);

  if (forceAllBandUploads) {
    windowRecords.forEach((rec) => {
      rec.bandSlot.dirty = true;
    });
    forceAllBandUploads = false;
  }

  let settledRecord = null;

  windowRecords.forEach((rec, idx) => {
    const st = states[idx];
    const slot = rec.bandSlot;
    rec.mesh.visible = st.visible;

    if (changedElementsSet && changedElementsSet.has(slot.element)) {
      slot.dirty = true;
    }

    // Pre-upload initial textures so incoming shattering bands already show crisp official UI
    if (!st.visible && slot.texWidth === 0 && slot.dirty) {
      if (supportsNativeHIC) {
        try {
          if (uploadBandToNativeGLTexture(slot)) {
            slot.dirty = false;
          }
        } catch (_err) {
          // Retry on next paint
        }
      } else {
        renderFallbackBandTexture(slot);
        slot.dirty = false;
      }
    }

    if (!st.visible) {
      parkElementOffscreen(slot.element);
      return;
    }

    rec.shaderMaterial.uniforms.uExplosion.value = st.explosion;
    rec.shaderMaterial.uniforms.uOpacity.value = st.opacity;
    rec.shaderMaterial.uniforms.uTime.value = timeSec;
    rec.shaderMaterial.uniforms.uRippleTime.value = Math.max(0, (nowMs - rec.rippleStartMs) * 0.001);
    rec.shaderMaterial.uniforms.uPointerWorld.value.copy(pointerWorld);
    rec.shaderMaterial.uniforms.uPointerTrail.value.copy(pointerTrail);
    rec.shaderMaterial.uniforms.uPointerActive.value = smoothPointerActive;
    rec.shaderMaterial.uniforms.uUiTiltScale.value = smoothUiTiltScale;
    rec.shaderMaterial.uniforms.uWireframeMix.value = smoothWireframeMix;

    if (slot.dirty || slot.texWidth === 0) {
      if (supportsNativeHIC) {
        try {
          if (uploadBandToNativeGLTexture(slot)) {
            slot.dirty = false;
          }
        } catch (_err) {
          // Retry on next paint cycle
        }
      } else {
        renderFallbackBandTexture(slot);
        slot.dirty = false;
      }
    }

    if (st.isSettled) {
      settledRecord = rec;
    } else {
      parkElementOffscreen(slot.element);
    }
  });

  if (settledRecord) {
    syncBandHitGeometry(settledRecord.mesh, settledRecord.bandSlot.element, true);
  }

  renderer.render(scene, camera);
}

let paintedThisFrame = false;

canvas.onpaint = (event) => {
  paintedThisFrame = true;
  const changedSet =
    event && Array.isArray(event.changedElements) ? new Set(event.changedElements) : null;
  updateSceneAndSyncDOM(performance.now(), changedSet);
};

function tick(nowMs) {
  paintedThisFrame = false;
  if (supportsNativeHIC && typeof canvas.requestPaint === 'function') {
    try {
      canvas.requestPaint();
    } catch (_err) {
      // Fall back to direct render
    }
  }
  if (!paintedThisFrame) {
    updateSceneAndSyncDOM(nowMs, null);
  }
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
