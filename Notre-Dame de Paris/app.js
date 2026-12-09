import * as THREE from './vendor/three.module.min.js';
import { SHARDS_ATLAS } from './assets/shards-data.js';

/**
 * Notre-Dame de Paris — Living Stained Glass & HTML-in-Canvas
 * -----------------------------------------------------------
 * - Extrudes 2,040 watertight lead-came-segmented SVG glass shards across 4 Notre-Dame
 *   artifact triptych windows (West Facade, Crown of Thorns Reliquary, Grand Organ &
 *   Bourdon Emmanuel, Gothic Spire & Chimera) into 3D beveled cathedral glass in Three.js.
 * - Renders live interactive HTML-in-Canvas (`drawable`) visitor guides, schedules,
 *   interactive tabs, and accessible forms directly onto the glass shards via
 *   `gl.texElementSubImage2D()`, synchronized via `canvas.updateElementGeometry()`.
 * - Shards sink and tilt organically under the cursor (with smart Reading Calm dampening
 *   over text/forms), ripple acoustically on cathedral bell/organ resonance, and shatter
 *   outward to opposite sides on scroll as the next window recombines seamlessly.
 */

const canvas = document.getElementById('stained-glass-canvas');
const stageViewport = document.getElementById('stage-viewport');
const hudWindowTitle = document.getElementById('hud-window-title');
const hicModePill = document.getElementById('hic-mode-pill');
const svgInspectLink = document.getElementById('svg-inspect-link');
const kineticModeBtn = document.getElementById('kinetic-mode-btn');
const footerPhaseLabel = document.getElementById('footer-phase-label');
const footerShardReadout = document.getElementById('footer-shard-readout');
const scrollTrackFill = document.getElementById('scroll-track-fill');

const windowNavBtns = Array.from(document.querySelectorAll('.window-nav-btn'));
const allDrawablePanels = Array.from(document.querySelectorAll('.hic-glass-panel'));

// ============================================================================
// 1. WINDOW METADATA & WORLD GEOMETRY CONSTANTS
// ============================================================================

const IMAGE_W = 1840;
const IMAGE_H = 1040;
const WORLD_W = 18.4;
const WORLD_H = 10.4;
const HALF_THICK = 0.055; // 3D extruded cathedral glass slab half-thickness
const PANEL_CSS_W = 460;
const PANEL_CSS_H = 680;

// World-space rectangles for Left & Right HTML-in-Canvas UI panels.
// Positioned cleanly over the left & right mosaic wings (ratio 4.60 / 6.80 = 460 / 680)
// so the central Notre-Dame stained glass artifacts shine completely unobstructed!
const LEFT_UI_RECT = {
  xMin: -8.35,
  xMax: -3.75,
  yMin: -3.50,
  yMax: 3.30
};

const RIGHT_UI_RECT = {
  xMin: 3.75,
  xMax: 8.35,
  yMin: -3.50,
  yMax: 3.30
};

const WINDOWS_META = [
  {
    index: 0,
    key: 'facade',
    hudTitle: 'I. Visit & Practical Information — West Façade & Rose',
    textureUrl: './assets/window-facade.jpg',
    svgUrl: './assets/facade-shards.svg',
    shardCount: SHARDS_ATLAS.facade.shardCount,
    accentHex: '#f6c453',
    sunColor: new THREE.Color(0xffe5ae),
    rimColor: new THREE.Color(0xf5bf4f)
  },
  {
    index: 1,
    key: 'relics',
    hudTitle: 'II. Pray, Masses & Relics — Holy Crown of Thorns',
    textureUrl: './assets/window-relics.jpg',
    svgUrl: './assets/relics-shards.svg',
    shardCount: SHARDS_ATLAS.relics.shardCount,
    accentHex: '#fb7185',
    sunColor: new THREE.Color(0xffd7ba),
    rimColor: new THREE.Color(0xf43f5e)
  },
  {
    index: 2,
    key: 'organ',
    hudTitle: 'III. Liturgy, Music & Treasury — Grand Organ & Emmanuel',
    textureUrl: './assets/window-organ.jpg',
    svgUrl: './assets/organ-shards.svg',
    shardCount: SHARDS_ATLAS.organ.shardCount,
    accentHex: '#4cc3ff',
    sunColor: new THREE.Color(0xdcf3ff),
    rimColor: new THREE.Color(0x38bdf8)
  },
  {
    index: 3,
    key: 'architecture',
    hudTitle: 'IV. Understand & Support — Gothic Spire & 2024 Rebirth',
    textureUrl: './assets/window-architecture.jpg',
    svgUrl: './assets/architecture-shards.svg',
    shardCount: SHARDS_ATLAS.architecture.shardCount,
    accentHex: '#3cd8a4',
    sunColor: new THREE.Color(0xfff0c2),
    rimColor: new THREE.Color(0x34d399)
  }
];

const MAX_WINDOW_INDEX = WINDOWS_META.length - 1;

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

// Mandatory feature detection per modern-web-guidance (HTML-in-Canvas)
const supportsNativeHIC =
  ('content' in HTMLCanvasElement.prototype ||
    'layoutSubtree' in HTMLCanvasElement.prototype ||
    typeof canvas.updateElementGeometry === 'function') &&
  typeof gl?.texElementSubImage2D === 'function';

if (!supportsNativeHIC) {
  // Fallback strategy: place live DOM panels in an invisible hit-test & accessibility layer
  // aligned via CSS transform while WebGL renders their high-DPI textures onto the 3D shards.
  const fallbackLayer = document.createElement('div');
  fallbackLayer.id = 'hic-fallback-layer';
  fallbackLayer.className = 'hic-fallback-layer';
  stageViewport.insertBefore(fallbackLayer, canvas.nextSibling);
  allDrawablePanels.forEach((panel) => {
    fallbackLayer.appendChild(panel);
  });
  if (hicModePill) {
    hicModePill.textContent = '3D Glass Texture Sync';
  }
} else if (hicModePill) {
  hicModePill.textContent = 'Native HTML-in-Canvas Active';
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070e);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 120);

function updateCameraFraming(cssW = window.innerWidth, cssH = window.innerHeight) {
  const w = Math.max(1, cssW);
  const h = Math.max(1, cssH);
  const aspect = w / h;
  camera.aspect = aspect;

  // Guarantee both panels (x in [-8.65..8.65], y in [-4.55..4.55]) always fit comfortably inside
  // the viewport without clipping, while keeping 16:9 screens full-bleed across the 18.4x10.4 window.
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  const zForHeight = 4.95 / tanHalfFov;
  const zForWidth = 8.75 / (tanHalfFov * Math.max(0.5, aspect));
  camera.position.set(0, 0, Math.max(zForHeight, zForWidth));
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

// Mandatory ResizeObserver with devicePixelContentBoxSize (initialized outside onpaint!)
let lastCanvasCssW = window.innerWidth;
let lastCanvasCssH = window.innerHeight;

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
  window.innerWidth,
  window.innerHeight,
  Math.round(window.innerWidth * (window.devicePixelRatio || 1)),
  Math.round(window.innerHeight * (window.devicePixelRatio || 1))
);

// Atmospheric floating sanctuary dust motes behind & in front of the stained glass
function createCathedralDust() {
  const count = 230;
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
      uTint: { value: new THREE.Color(0xffe5ae) }
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y += mod(uTime * 0.16 + aSeed, 14.0) - 7.0;
        p.x += sin(uTime * 0.42 + aSeed * 1.7) * 0.32;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(24.0 / max(1.0, -mv.z), 1.5, 4.8);
        vAlpha = 0.2 + 0.2 * sin(uTime * 1.5 + aSeed * 3.1);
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
  const partTypes = []; // 0.0 = front/back glass face, 1.0 = 3D beveled side wall, 2.0 = front seam bevel lip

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
    // Left-starting shards fly across to the RIGHT (+1), right-starting shards fly to the LEFT (-1)
    const outDirX = cx < splitBias ? 1.0 : -1.0;

    // 1. Front & Back Glass Faces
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

      // Front face (+Z, CCW)
      pushVertex(p0.x, p0.y, HALF_THICK, 0, 0, 1, u0, v0, cx, cy, randPhase, speedMul, rotAngle, outDirX, 0.0);
      pushVertex(p1.x, p1.y, HALF_THICK, 0, 0, 1, u1, v1, cx, cy, randPhase, speedMul, rotAngle, outDirX, 0.0);
      pushVertex(p2.x, p2.y, HALF_THICK, 0, 0, 1, u2, v2, cx, cy, randPhase, speedMul, rotAngle, outDirX, 0.0);

      // Back face (-Z)
      pushVertex(p0.x, p0.y, -HALF_THICK, 0, 0, -1, u0, v0, cx, cy, randPhase, speedMul, rotAngle, outDirX, 0.0);
      pushVertex(p2.x, p2.y, -HALF_THICK, 0, 0, -1, u2, v2, cx, cy, randPhase, speedMul, rotAngle, outDirX, 0.0);
      pushVertex(p1.x, p1.y, -HALF_THICK, 0, 0, -1, u1, v1, cx, cy, randPhase, speedMul, rotAngle, outDirX, 0.0);
    }

    // 2. Extruded 3D Beveled Side Wall + Front Bevel Highlight Ribbon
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
// 4. STAINED GLASS + LIVE HTML-IN-CANVAS SHADERS
// ============================================================================

const SHARD_VERTEX_SHADER = /* glsl */ `
  attribute vec2 aShardCenter;
  attribute vec4 aShardSeed;
  attribute float aPartType;

  uniform vec4 uLeftRect;
  uniform vec4 uRightRect;
  uniform float uExplosion;
  uniform float uTime;
  uniform float uRippleTime;
  uniform vec2 uRippleOrigin;
  uniform vec2 uPointerWorld;
  uniform vec2 uPointerTrail;
  uniform float uPointerActive;
  uniform float uUiTiltScale; // Refined tactile motion over text panels vs full 1.0 over center art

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

    // 1. Concentric 3D Acoustic / Light Ripple Wave across every glass shard
    if (uRippleTime > 0.001 && uRippleTime < 3.6) {
      float distToOrigin = length(aShardCenter - uRippleOrigin);
      float waveFront = uRippleTime * 11.2;
      float band = exp(-pow((distToOrigin - waveFront) * 0.72, 2.0));
      float env = exp(-uRippleTime * 1.1);
      float osc = sin((distToOrigin - waveFront) * 2.55);
      float zPulse = osc * band * env * 0.44;
      localPos.z += zPulse;

      vec2 radialDir = normalize(aShardCenter - uRippleOrigin + vec2(0.0001));
      float tiltAngle = cos((distToOrigin - waveFront) * 2.55) * band * env * 0.26;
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

    // 3. Per-Shard Cursor Weight Sinking & Turning Away from Screen
    // Central Notre-Dame artwork & outer borders move at 100% lush amplitude;
    // shards carrying live text/forms use uUiTiltScale so text stays razor-sharp & readable!
    bool inLeftUi =
      aShardCenter.x >= uLeftRect.x - 0.15 &&
      aShardCenter.x <= uLeftRect.y + 0.15 &&
      aShardCenter.y >= uLeftRect.z - 0.15 &&
      aShardCenter.y <= uLeftRect.w + 0.15;
    bool inRightUi =
      aShardCenter.x >= uRightRect.x - 0.15 &&
      aShardCenter.x <= uRightRect.y + 0.15 &&
      aShardCenter.y >= uRightRect.z - 0.15 &&
      aShardCenter.y <= uRightRect.w + 0.15;
    float panelFactor = (inLeftUi || inRightUi) ? uUiTiltScale : 1.0;

    vec2 toCursorFast = uPointerWorld - aShardCenter;
    vec2 toCursorTrail = uPointerTrail - aShardCenter;
    float distFast = length(toCursorFast);
    float distTrail = length(toCursorTrail);

    float fastWeight = exp(-distFast * distFast * 1.55);
    float trailWeight = exp(-distTrail * distTrail * 0.95) * 0.42;
    float rawPress = clamp(max(fastWeight, trailWeight * 1.35), 0.0, 1.0) * uPointerActive * (1.0 - smoothstep(0.0, 0.35, localE));
    float shardPress = rawPress * panelFactor;
    vMouseSink = rawPress * mix(0.45, 1.0, panelFactor);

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
  uniform sampler2D uHtmlLeftTex;
  uniform sampler2D uHtmlRightTex;

  uniform vec4 uLeftRect;
  uniform vec4 uRightRect;

  uniform vec3 uSunColor;
  uniform vec3 uRimColor;
  uniform vec3 uSunDir;
  uniform vec2 uPointerWorld;
  uniform float uRefractionStrength;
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
    return vec2(n1 + 0.4 * n2, n2 - 0.4 * n1) * 0.002 * uRefractionStrength;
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

    float sinkShade = 1.0 - vMouseSink * 0.14;
    vec3 transmittedGlass = glassTexel * (0.95 + 0.34 * centerSun + 0.26 * lanternGlow) * sinkShade * mix(vec3(1.0), uSunColor, 0.28);
    vec3 baseColor = mix(transmittedGlass, glassTexel * 0.65 + vec3(0.03, 0.035, 0.05), isLeadCame * 0.72);

    // Extruded 3D side wall bevel
    if (vPartType > 0.5 && vPartType < 1.5) {
      float edgeFresnel = pow(1.0 - abs(dot(N, V)), 1.6);
      baseColor = mix(vec3(0.05, 0.06, 0.09), glassTexel * 1.35 + uRimColor * (0.45 + 0.45 * vMouseSink), 0.42 + 0.48 * edgeFresnel);
    }

    bool overUiSurface = false;

    // Composite live HTML-in-Canvas UI textures cleanly onto front glass faces
    if (vPartType < 0.5 || vPartType > 1.5) {
      if (
        vRestWorldXY.x >= uLeftRect.x &&
        vRestWorldXY.x <= uLeftRect.y &&
        vRestWorldXY.y >= uLeftRect.z &&
        vRestWorldXY.y <= uLeftRect.w
      ) {
        vec2 uiUv = vec2(
          (vRestWorldXY.x - uLeftRect.x) / (uLeftRect.y - uLeftRect.x),
          (uLeftRect.w - vRestWorldXY.y) / (uLeftRect.w - uLeftRect.z)
        );
        vec3 frostedGlass =
          0.25 * texture2D(uGlassTex, clamp(rippleUv + vec2(0.005, 0.005), 0.001, 0.999)).rgb +
          0.25 * texture2D(uGlassTex, clamp(rippleUv + vec2(-0.005, 0.005), 0.001, 0.999)).rgb +
          0.25 * texture2D(uGlassTex, clamp(rippleUv + vec2(0.005, -0.005), 0.001, 0.999)).rgb +
          0.25 * texture2D(uGlassTex, clamp(rippleUv + vec2(-0.005, -0.005), 0.001, 0.999)).rgb;

        vec4 htmlTexel = texture2D(uHtmlLeftTex, uiUv);
        if (htmlTexel.a > 0.02) {
          overUiSurface = true;
          vec3 underGlass = mix(baseColor, frostedGlass * 0.95, smoothstep(0.05, 0.6, htmlTexel.a));
          baseColor = mix(underGlass, htmlTexel.rgb, htmlTexel.a);
        }
      }

      if (
        vRestWorldXY.x >= uRightRect.x &&
        vRestWorldXY.x <= uRightRect.y &&
        vRestWorldXY.y >= uRightRect.z &&
        vRestWorldXY.y <= uRightRect.w
      ) {
        vec2 uiUv = vec2(
          (vRestWorldXY.x - uRightRect.x) / (uRightRect.y - uRightRect.x),
          (uRightRect.w - vRestWorldXY.y) / (uRightRect.w - uRightRect.z)
        );
        vec3 frostedGlass =
          0.25 * texture2D(uGlassTex, clamp(rippleUv + vec2(0.005, 0.005), 0.001, 0.999)).rgb +
          0.25 * texture2D(uGlassTex, clamp(rippleUv + vec2(-0.005, 0.005), 0.001, 0.999)).rgb +
          0.25 * texture2D(uGlassTex, clamp(rippleUv + vec2(0.005, -0.005), 0.001, 0.999)).rgb +
          0.25 * texture2D(uGlassTex, clamp(rippleUv + vec2(-0.005, -0.005), 0.001, 0.999)).rgb;

        vec4 htmlTexel = texture2D(uHtmlRightTex, uiUv);
        if (htmlTexel.a > 0.02) {
          overUiSurface = true;
          vec3 underGlass = mix(baseColor, frostedGlass * 0.95, smoothstep(0.05, 0.6, htmlTexel.a));
          baseColor = mix(underGlass, htmlTexel.rgb, htmlTexel.a);
        }
      }
    }

    // Specular cathedral light glints (subtly softened over UI text for crisp reading!)
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 38.0);
    float bevelBoost = vPartType > 0.5
      ? (0.36 + 0.95 * smoothstep(0.0, 0.22, vLocalExplode) + 0.65 * vMouseSink)
      : (overUiSurface ? (0.05 + 0.14 * vMouseSink) : (0.16 + 0.34 * vMouseSink));
    baseColor += uSunColor * spec * bevelBoost;

    // Optional Lead-Came SVG Seam Wireframe Overlay ("◈ Lead Seams" button)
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
        return {
          width: Math.ceil(size.width),
          height: Math.ceil(size.height)
        };
      }
    } catch (_err) {
      // Fall through
    }
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.ceil((element.offsetWidth || PANEL_CSS_W) * dpr);
  const h = Math.ceil((element.offsetHeight || PANEL_CSS_H) * dpr);
  return w > 0 && h > 0 ? { width: w, height: h } : null;
}

function uploadElementToNativeGLTexture(panelSlot) {
  const size = getElementImageSize(canvas, panelSlot.element);
  if (!size) return false;
  const { width, height } = size;

  renderer.state.activeTexture(gl.TEXTURE0 + 7);
  renderer.state.bindTexture(gl.TEXTURE_2D, panelSlot.nativeGLTex);

  // Allocate mutable RGBA8 texture storage once or when element size changes
  if (panelSlot.texWidth !== width || panelSlot.texHeight !== height) {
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
    panelSlot.texWidth = width;
    panelSlot.texHeight = height;
  }

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, panelSlot.element, { width, height });

  const texProps = renderer.properties.get(panelSlot.threeTex);
  texProps.__webglTexture = panelSlot.nativeGLTex;
  texProps.__webglInit = true;

  renderer.state.bindTexture(gl.TEXTURE_2D, null);
  return true;
}

/**
 * Layout-accurate Canvas2D fallback renderer used ONLY when native HTML-in-Canvas
 * (`texElementSubImage2D`) is not enabled in the browser. Reads real CSS layout boxes
 * directly from the live DOM panel so every tab, schedule row, input, radio pill, and
 * button paints at the exact coordinates of its interactive hit-target!
 */
function renderFallbackPanelTexture(panelSlot, accentHex) {
  const el = panelSlot.element;
  const dpr = 2;
  const cw = PANEL_CSS_W;
  const ch = PANEL_CSS_H;

  if (!panelSlot.fallbackCanvas) {
    panelSlot.fallbackCanvas = document.createElement('canvas');
    panelSlot.fallbackCanvas.width = cw * dpr;
    panelSlot.fallbackCanvas.height = ch * dpr;
    panelSlot.fallbackTex = new THREE.CanvasTexture(panelSlot.fallbackCanvas);
    panelSlot.fallbackTex.flipY = false;
    panelSlot.fallbackTex.colorSpace = THREE.SRGBColorSpace;
  }

  const ctx = panelSlot.fallbackCanvas.getContext('2d');
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cw, ch);

  const pRect = el.getBoundingClientRect();
  const sx = pRect.width > 10 ? pRect.width / cw : 1;
  const sy = pRect.height > 10 ? pRect.height / ch : 1;

  const localBox = (node) => {
    const r = node.getBoundingClientRect();
    return {
      x: (r.left - pRect.left) / sx,
      y: (r.top - pRect.top) / sy,
      w: r.width / sx,
      h: r.height / sy
    };
  };

  const drawWrappedText = (text, x, y, maxW, lineH, maxLines = 6, align = 'left') => {
    const words = (text || '').replace(/\s+/g, ' ').trim().split(' ');
    let line = '';
    let curY = y;
    let lines = 0;
    ctx.textAlign = align;
    for (const w of words) {
      if (!w) continue;
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, curY);
        lines++;
        if (lines >= maxLines) return curY;
        line = w;
        curY += lineH;
      } else {
        line = test;
      }
    }
    if (line && lines < maxLines) {
      ctx.fillText(line, x, curY);
      curY += lineH;
    }
    return curY;
  };

  // Card obsidian glass surface
  const bgGrad = ctx.createLinearGradient(0, 0, cw, ch);
  bgGrad.addColorStop(0, 'rgba(8, 12, 23, 0.90)');
  bgGrad.addColorStop(0.52, 'rgba(13, 19, 34, 0.86)');
  bgGrad.addColorStop(1, 'rgba(8, 11, 21, 0.91)');
  ctx.fillStyle = bgGrad;
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(1, 1, cw - 2, ch - 2, 16);
  ctx.fill();
  ctx.stroke();

  // Header bar & badges
  const badge = el.querySelector('.shard-badge');
  if (badge) {
    const b = localBox(badge);
    ctx.fillStyle = `${accentHex}30`;
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 99);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accentHex;
    ctx.font = '700 10.5px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge.textContent.trim(), b.x + b.w / 2, b.y + b.h / 2 + 0.5);
  }

  const code = el.querySelector('.catalog-code');
  if (code) {
    const b = localBox(code);
    ctx.fillStyle = '#c8d2e5';
    ctx.font = '600 10.5px -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(code.textContent.trim(), b.x + b.w, b.y + b.h / 2);
  }

  ctx.textBaseline = 'alphabetic';

  // Display / Form Title & Subtitle
  const titleEl = el.querySelector('.panel-display-title, .panel-form-title');
  if (titleEl) {
    const b = localBox(titleEl);
    ctx.fillStyle = '#ffffff';
    ctx.font = titleEl.classList.contains('panel-display-title')
      ? '700 26px Georgia, serif'
      : '700 21px Georgia, serif';
    drawWrappedText(titleEl.textContent, b.x, b.y + 23, b.w + 4, 28, 2, 'left');
  }

  const subEl = el.querySelector('.panel-subtitle, .form-note');
  if (subEl) {
    const b = localBox(subEl);
    ctx.fillStyle = subEl.classList.contains('panel-subtitle') ? accentHex : '#c8d2e5';
    ctx.font = subEl.classList.contains('panel-subtitle')
      ? '600 13px -apple-system, sans-serif'
      : '400 12.5px -apple-system, sans-serif';
    drawWrappedText(subEl.textContent, b.x, b.y + 13, b.w + 2, 17.5, 3, 'left');
  }

  // Interactive Tabs (Left panels)
  const tabsWrap = el.querySelector('.panel-tabs');
  if (tabsWrap) {
    const tb = localBox(tabsWrap);
    ctx.fillStyle = 'rgba(6, 9, 18, 0.8)';
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(tb.x, tb.y, tb.w, tb.h, 10);
    ctx.fill();
    ctx.stroke();

    tabsWrap.querySelectorAll('.panel-tab').forEach((tab) => {
      const b = localBox(tab);
      const active = tab.classList.contains('is-active');
      if (active) {
        ctx.fillStyle = `${accentHex}34`;
        ctx.strokeStyle = accentHex;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 7);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = active ? '#ffffff' : '#c8d2e5';
      ctx.font = '600 12px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tab.textContent.trim(), b.x + b.w / 2, b.y + b.h / 2 + 0.5);
    });
    ctx.textBaseline = 'alphabetic';
  }

  // Render active tab pane contents (Left panels)
  const activePane = el.querySelector('.tab-pane:not([hidden])');
  if (activePane) {
    activePane.querySelectorAll('.notice-callout').forEach((node) => {
      const b = localBox(node);
      ctx.fillStyle = `${accentHex}22`;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 9);
      ctx.fill();
      ctx.fillStyle = accentHex;
      ctx.fillRect(b.x, b.y, 3, b.h);
      ctx.fillStyle = '#fcfaf4';
      ctx.font = '500 12.2px -apple-system, sans-serif';
      drawWrappedText(node.textContent, b.x + 12, b.y + 18, b.w - 22, 17, 4, 'left');
    });

    activePane.querySelectorAll('.section-label').forEach((node) => {
      const b = localBox(node);
      ctx.fillStyle = accentHex;
      ctx.font = '700 10.5px -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(node.textContent.trim().toUpperCase(), b.x, b.y + 11);
    });

    activePane.querySelectorAll('.schedule-row').forEach((row) => {
      const b = localBox(row);
      const hi = row.classList.contains('is-highlight');
      ctx.fillStyle = hi ? `${accentHex}30` : 'rgba(6, 10, 20, 0.75)';
      ctx.strokeStyle = hi ? `${accentHex}88` : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 8);
      ctx.fill();
      ctx.stroke();

      const day = row.querySelector('.sched-day')?.textContent?.trim() || '';
      const time = row.querySelector('.sched-time')?.textContent?.trim() || '';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#c8d2e5';
      ctx.font = '500 12.2px -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(day, b.x + 11, b.y + b.h / 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 12.4px -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(time, b.x + b.w - 11, b.y + b.h / 2);
      ctx.textBaseline = 'alphabetic';
    });

    activePane.querySelectorAll('.compact-facts').forEach((box) => {
      const b = localBox(box);
      ctx.fillStyle = 'rgba(6, 10, 20, 0.72)';
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 10);
      ctx.fill();
      ctx.stroke();
      box.querySelectorAll('.fact-line').forEach((line) => {
        const lb = localBox(line);
        ctx.fillStyle = '#eef2fa';
        ctx.font = '400 12px -apple-system, sans-serif';
        drawWrappedText(line.textContent, lb.x, lb.y + 13, lb.w, 16.5, 3, 'left');
      });
    });

    activePane.querySelectorAll('.panel-lead, .micro-note, .spaced-note').forEach((p) => {
      const b = localBox(p);
      if (p.classList.contains('spaced-note')) {
        ctx.fillStyle = 'rgba(6, 10, 20, 0.72)';
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 10);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = p.classList.contains('micro-note') ? '#c8d2e5' : '#eef2fa';
      ctx.font = p.classList.contains('micro-note')
        ? '400 11.2px -apple-system, sans-serif'
        : '400 13px -apple-system, sans-serif';
      const padX = p.classList.contains('spaced-note') ? 12 : 0;
      const padY = p.classList.contains('spaced-note') ? 20 : 14;
      drawWrappedText(p.textContent, b.x + padX, b.y + padY, b.w - padX * 2, 18, 5, 'left');
    });

    activePane.querySelectorAll('.guide-item').forEach((item) => {
      const b = localBox(item);
      ctx.fillStyle = 'rgba(6, 10, 20, 0.76)';
      ctx.strokeStyle = 'rgba(255,255,255,0.13)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 10);
      ctx.fill();
      ctx.stroke();
      const strong = item.querySelector('strong');
      const note = item.querySelector('.info-note');
      if (strong) {
        ctx.fillStyle = accentHex;
        ctx.font = '700 12.6px -apple-system, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(strong.textContent.trim(), b.x + 12, b.y + 20);
      }
      if (note) {
        ctx.fillStyle = '#eef2fa';
        ctx.font = '400 12px -apple-system, sans-serif';
        drawWrappedText(note.textContent, b.x + 12, b.y + 38, b.w - 24, 17, 5, 'left');
      }
    });

    activePane.querySelectorAll('.metric-chip').forEach((chip) => {
      const b = localBox(chip);
      ctx.fillStyle = 'rgba(6, 10, 20, 0.78)';
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 10);
      ctx.fill();
      ctx.stroke();
      const lbl = chip.querySelector('.metric-label')?.textContent?.trim() || '';
      const val = chip.querySelector('.metric-value')?.textContent?.trim() || '';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#c8d2e5';
      ctx.font = '600 10px -apple-system, sans-serif';
      ctx.fillText(lbl.toUpperCase(), b.x + 11, b.y + 19);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13.5px -apple-system, sans-serif';
      ctx.fillText(val, b.x + 11, b.y + 39);
    });

    activePane.querySelectorAll('.timeline-row').forEach((row) => {
      const b = localBox(row);
      const hi = row.classList.contains('is-highlight');
      ctx.fillStyle = hi ? `${accentHex}30` : 'rgba(6, 10, 20, 0.76)';
      ctx.strokeStyle = hi ? accentHex : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 9);
      ctx.fill();
      ctx.stroke();
      const yr = row.querySelector('.tl-year')?.textContent?.trim() || '';
      const desc = row.querySelector('.tl-desc')?.textContent?.trim() || '';
      ctx.fillStyle = accentHex;
      ctx.font = '700 12px -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(yr, b.x + 10, b.y + 19);
      ctx.fillStyle = '#eef2fa';
      ctx.font = '400 12px -apple-system, sans-serif';
      drawWrappedText(desc, b.x + 82, b.y + 18, b.w - 92, 16, 3, 'left');
    });
  }

  // Acoustic buttons (Window III right panel)
  el.querySelectorAll('.btn-acoustic').forEach((btn) => {
    const b = localBox(btn);
    ctx.fillStyle = 'rgba(10, 34, 58, 0.85)';
    ctx.strokeStyle = `${accentHex}aa`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e6f6ff';
    ctx.font = '700 12px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(btn.textContent.trim(), b.x + b.w / 2, b.y + b.h / 2 + 0.5);
    ctx.textBaseline = 'alphabetic';
  });

  // Form controls (Right panels)
  el.querySelectorAll('.field-group label, .pill-fieldset legend').forEach((lbl) => {
    const b = localBox(lbl);
    ctx.fillStyle = '#f4f7fc';
    ctx.font = '600 11.8px -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(lbl.textContent.trim(), b.x, b.y + 12);
  });

  el.querySelectorAll('.field-hint').forEach((hint) => {
    const b = localBox(hint);
    ctx.fillStyle = '#b7c4db';
    ctx.font = '400 10.8px -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(hint.textContent.trim(), b.x, b.y + 11);
  });

  el.querySelectorAll('input[type="text"], input[type="email"], select, textarea').forEach((ctrl) => {
    const b = localBox(ctrl);
    const focused = document.activeElement === ctrl;
    const isInvalid = ctrl.matches(':user-invalid');
    ctx.fillStyle = isInvalid ? 'rgba(132, 22, 34, 0.72)' : 'rgba(6, 9, 18, 0.9)';
    ctx.strokeStyle = focused ? accentHex : isInvalid ? '#ff7b82' : 'rgba(226,232,240,0.38)';
    ctx.lineWidth = focused ? 2 : 1.1;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.stroke();

    let textVal = '';
    if (ctrl.tagName === 'SELECT') {
      textVal = ctrl.options[ctrl.selectedIndex]?.text || '';
    } else {
      textVal = ctrl.value || ctrl.getAttribute('placeholder') || '';
    }
    ctx.fillStyle = ctrl.value || ctrl.tagName === 'SELECT' ? '#ffffff' : 'rgba(200,210,229,0.55)';
    ctx.font = '400 13px -apple-system, sans-serif';
    ctx.textAlign = 'left';
    const maxChars = Math.max(12, Math.floor((b.w - 22) / 7.2));
    drawWrappedText(textVal.slice(0, maxChars * 2), b.x + 11, b.y + 23, b.w - 22, 17, ctrl.tagName === 'TEXTAREA' ? 2 : 1, 'left');
  });

  el.querySelectorAll('.error-msg').forEach((errEl) => {
    if (window.getComputedStyle(errEl).display === 'none') return;
    const b = localBox(errEl);
    ctx.fillStyle = '#ffa3a8';
    ctx.font = '600 10.6px -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(errEl.textContent.trim(), b.x, b.y + 11);
  });

  el.querySelectorAll('.radio-pill-item').forEach((item) => {
    const input = item.querySelector('input');
    const lbl = item.querySelector('.radio-pill-label');
    if (!lbl) return;
    const b = localBox(lbl);
    const checked = Boolean(input?.checked);
    ctx.fillStyle = checked ? `${accentHex}34` : 'rgba(8, 12, 23, 0.85)';
    ctx.strokeStyle = checked ? accentHex : 'rgba(226,232,240,0.3)';
    ctx.lineWidth = checked ? 1.5 : 1;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = checked ? '#ffffff' : '#c8d2e5';
    ctx.font = '600 11.8px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lbl.textContent.trim(), b.x + b.w / 2, b.y + b.h / 2 + 0.5);
    ctx.textBaseline = 'alphabetic';
  });

  // Action & Submit Buttons
  el.querySelectorAll('.btn-glass-action, .btn-glass-primary, .btn-glass-secondary').forEach((btn) => {
    const b = localBox(btn);
    const isPrimary = btn.classList.contains('btn-glass-primary');
    const isToggled = btn.classList.contains('is-toggled');
    ctx.fillStyle = isPrimary || isToggled ? accentHex : 'rgba(16, 23, 42, 0.9)';
    ctx.strokeStyle = isPrimary || isToggled ? '#ffffff66' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isPrimary || isToggled ? '#070a12' : '#fcfaf4';
    ctx.font = isPrimary ? '700 12.6px -apple-system, sans-serif' : '600 11.8px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(btn.textContent.trim(), b.x + b.w / 2, b.y + b.h / 2 + 0.5);
    ctx.textBaseline = 'alphabetic';
  });

  // Form status banner
  const statusEl = el.querySelector('.form-status-banner');
  if (statusEl) {
    const b = localBox(statusEl);
    const isOk = statusEl.classList.contains('is-success');
    const isWarn = statusEl.classList.contains('is-warn');
    ctx.fillStyle = isOk
      ? 'rgba(10, 62, 46, 0.82)'
      : isWarn
        ? 'rgba(102, 20, 30, 0.82)'
        : 'rgba(6, 10, 20, 0.86)';
    ctx.strokeStyle = isOk
      ? 'rgba(60, 216, 164, 0.75)'
      : isWarn
        ? 'rgba(255, 123, 130, 0.75)'
        : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isOk ? '#d6fce9' : isWarn ? '#ffe4e8' : '#e2eeff';
    ctx.font = '500 11.5px -apple-system, sans-serif';
    drawWrappedText(statusEl.textContent, b.x + 11, b.y + 18, b.w - 22, 16, 3, 'left');
  }

  ctx.restore();
  panelSlot.texWidth = cw * dpr;
  panelSlot.texHeight = ch * dpr;
  panelSlot.fallbackTex.needsUpdate = true;
  panelSlot.materialUniform.value = panelSlot.fallbackTex;
}

// ============================================================================
// 6. INSTANTIATE ALL 4 NOTRE-DAME STAINED GLASS WINDOWS IN THREE.JS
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
    requestCanvasRepaint();
  });
  glassTex.colorSpace = THREE.SRGBColorSpace;
  glassTex.minFilter = THREE.LinearMipmapLinearFilter;
  glassTex.magFilter = THREE.LinearFilter;
  glassTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const leftEl = document.getElementById(`hic-left-${idx}`);
  const rightEl = document.getElementById(`hic-right-${idx}`);

  const leftThreeTex = new THREE.Texture();
  const rightThreeTex = new THREE.Texture();

  const shaderMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    uniforms: {
      uGlassTex: { value: glassTex },
      uHtmlLeftTex: { value: supportsNativeHIC ? leftThreeTex : createPlaceholderTexture() },
      uHtmlRightTex: { value: supportsNativeHIC ? rightThreeTex : createPlaceholderTexture() },
      uLeftRect: {
        value: new THREE.Vector4(
          LEFT_UI_RECT.xMin,
          LEFT_UI_RECT.xMax,
          LEFT_UI_RECT.yMin,
          LEFT_UI_RECT.yMax
        )
      },
      uRightRect: {
        value: new THREE.Vector4(
          RIGHT_UI_RECT.xMin,
          RIGHT_UI_RECT.xMax,
          RIGHT_UI_RECT.yMin,
          RIGHT_UI_RECT.yMax
        )
      },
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
      uRefractionStrength: { value: 1.0 },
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

  const leftSlot = {
    side: 'left',
    element: leftEl,
    nativeGLTex: supportsNativeHIC ? gl.createTexture() : null,
    threeTex: leftThreeTex,
    materialUniform: shaderMaterial.uniforms.uHtmlLeftTex,
    texWidth: 0,
    texHeight: 0,
    dirty: true
  };

  const rightSlot = {
    side: 'right',
    element: rightEl,
    nativeGLTex: supportsNativeHIC ? gl.createTexture() : null,
    threeTex: rightThreeTex,
    materialUniform: shaderMaterial.uniforms.uHtmlRightTex,
    texWidth: 0,
    texHeight: 0,
    dirty: true
  };

  return {
    meta,
    index: idx,
    mesh,
    shaderMaterial,
    leftSlot,
    rightSlot,
    rippleStartMs: -1e6,
    wireframeActive: false,
    targetWireframe: 0.0,
    sunPresetIndex: 0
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
  const width = Math.max(1, element.offsetWidth || PANEL_CSS_W);
  const height = Math.max(1, element.offsetHeight || PANEL_CSS_H);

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
      // Ignore if not registered
    }
    element.style.transform = '';
  } else {
    element.style.transform = 'translate3d(-9999px, -9999px, 0)';
  }
  element.style.pointerEvents = 'none';
  element.setAttribute('inert', '');
}

function syncPanelHitGeometry(mesh, element, worldRect, isInteractive) {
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

  _tlVec.set(worldRect.xMin, worldRect.yMax, HALF_THICK).applyMatrix4(mesh.matrixWorld);
  _trVec.set(worldRect.xMax, worldRect.yMax, HALF_THICK).applyMatrix4(mesh.matrixWorld);
  _blVec.set(worldRect.xMin, worldRect.yMin, HALF_THICK).applyMatrix4(mesh.matrixWorld);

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
// 8. CATHEDRAL ACOUSTIC SYNTHESIS (BOURDON EMMANUEL & GRAND ORGAN)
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
  master.gain.exponentialRampToValueAtTime(0.22, now + 0.025);
  master.gain.exponentialRampToValueAtTime(0.0008, now + 4.2);
  master.connect(actx.destination);

  // Authentic church bell overtone series centered on Emmanuel's F#3 (185 Hz)
  const partials = [
    { freq: 92.5, amp: 0.45, dur: 4.2 },   // Hum tone (F#2)
    { freq: 185.0, amp: 1.0, dur: 3.6 },   // Prime (F#3)
    { freq: 220.0, amp: 0.55, dur: 2.8 },  // Minor third (A3)
    { freq: 277.2, amp: 0.35, dur: 2.2 },  // Fifth (C#4)
    { freq: 370.0, amp: 0.45, dur: 1.9 },  // Nominal octave (F#4)
    { freq: 554.4, amp: 0.16, dur: 1.1 }   // Twelfth shimmer
  ];

  partials.forEach((p) => {
    const osc = actx.createOscillator();
    const g = actx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(p.freq, now);
    g.gain.setValueAtTime(p.amp * 0.25, now);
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
  master.gain.linearRampToValueAtTime(0.16, now + 0.35);
  master.gain.setValueAtTime(0.14, now + 1.7);
  master.gain.exponentialRampToValueAtTime(0.0006, now + 3.4);

  const filter = actx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1650, now);
  filter.connect(master);
  master.connect(actx.destination);

  // Majestic D-major cathedral pipe organ swell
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
    osc.stop(now + 3.5);
  });
}

// ============================================================================
// 9. INTERACTIVE TABS, FORMS, CONTROLS, POINTER & SCROLL HANDLERS
// ============================================================================

let forceAllPanelUploads = true;
let fullKineticPanels = false;
let focusedTextInput = false;
let candlesLitCount = 1248;

function requestCanvasRepaint(winIdx = -1) {
  if (winIdx >= 0 && windowRecords[winIdx]) {
    windowRecords[winIdx].leftSlot.dirty = true;
    windowRecords[winIdx].rightSlot.dirty = true;
  } else {
    forceAllPanelUploads = true;
  }
  if (typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
}

function triggerShardRipple(winIdx, originX = 0, originY = 0) {
  const rec = windowRecords[winIdx];
  if (!rec) return;
  rec.rippleStartMs = performance.now();
  rec.shaderMaterial.uniforms.uRippleOrigin.value.set(originX, originY);
}

// Observe canvas resizing with devicePixelContentBoxSize outside onpaint!
const canvasResizeObserver = new ResizeObserver(([entry]) => {
  if (!entry) return;
  const cssW = entry.contentRect.width || window.innerWidth;
  const cssH = entry.contentRect.height || window.innerHeight;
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

// HUD Reading Calm / Full Kinetic toggle
if (kineticModeBtn) {
  kineticModeBtn.addEventListener('click', () => {
    fullKineticPanels = !fullKineticPanels;
    kineticModeBtn.setAttribute('aria-pressed', String(fullKineticPanels));
    kineticModeBtn.textContent = fullKineticPanels ? '✦ Full Kinetic' : '✦ Reading Calm';
  });
}

// Interactive Tabs inside Left HTML-in-Canvas Panels
document.querySelectorAll('.panel-tab').forEach((tabBtn) => {
  tabBtn.addEventListener('click', () => {
    const group = tabBtn.dataset.tabGroup;
    const targetId = tabBtn.dataset.tabTarget;
    const panel = tabBtn.closest('.hic-glass-panel');
    const winIdx = Number(panel?.dataset.window || 0);

    document.querySelectorAll(`.panel-tab[data-tab-group="${group}"]`).forEach((btn) => {
      const active = btn === tabBtn;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    document.querySelectorAll(`.tab-pane[data-tab-pane="${group}"]`).forEach((pane) => {
      const show = pane.id === targetId;
      pane.classList.toggle('is-active', show);
      if (show) {
        pane.removeAttribute('hidden');
      } else {
        pane.setAttribute('hidden', '');
      }
    });

    triggerShardRipple(winIdx, -6.0, 1.2);
    requestCanvasRepaint(winIdx);
  });
});

// Action Buttons inside Left Panels
const SUN_PRESETS = [
  { dir: [0.28, 0.44, 0.85], mult: [1.0, 1.0, 1.0] },
  { dir: [-0.55, 0.36, 0.75], mult: [1.15, 0.92, 0.74] },
  { dir: [0.02, -0.28, 0.96], mult: [0.82, 1.0, 1.18] }
];

document.querySelectorAll('.btn-glass-action').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.dataset.jumpWindow !== undefined) {
      scrollToWindowIndex(Number(btn.dataset.jumpWindow));
      return;
    }

    const action = btn.dataset.action;
    const winIdx = Number(btn.dataset.window || 0);
    const rec = windowRecords[winIdx];
    if (!rec) return;

    if (action === 'ripple') {
      triggerShardRipple(winIdx, 0, 0.2);
    } else if (action === 'bell') {
      playBourdonEmmanuelBell();
      triggerShardRipple(winIdx, 0, -2.4);
      const status2 = document.getElementById('form-status-2');
      if (status2) {
        status2.classList.remove('is-warn');
        status2.classList.add('is-success');
        status2.textContent = '🔔 Bourdon Emmanuel (1686 • F♯ • 13 tonnes) resonating across the cathedral glass!';
      }
      requestCanvasRepaint(winIdx);
    } else if (action === 'wireframe') {
      rec.wireframeActive = !rec.wireframeActive;
      rec.targetWireframe = rec.wireframeActive ? 1.0 : 0.0;
      btn.classList.toggle('is-toggled', rec.wireframeActive);
      requestCanvasRepaint(winIdx);
    } else if (action === 'sunlight') {
      rec.sunPresetIndex = (rec.sunPresetIndex + 1) % SUN_PRESETS.length;
      const preset = SUN_PRESETS[rec.sunPresetIndex];
      rec.shaderMaterial.uniforms.uSunDir.value.set(...preset.dir).normalize();
      rec.shaderMaterial.uniforms.uSunColor.value
        .copy(rec.meta.sunColor)
        .multiply(new THREE.Color(...preset.mult));
      triggerShardRipple(winIdx, 0, 1.5);
      requestCanvasRepaint(winIdx);
    }
  });
});

// Acoustic Soundboard Buttons (Window III Right Panel)
document.querySelectorAll('.btn-acoustic').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sound = btn.dataset.sound;
    const winIdx = Number(btn.dataset.window || 2);
    const status2 = document.getElementById('form-status-2');
    if (sound === 'organ') {
      playGrandOrganChord();
      triggerShardRipple(winIdx, 0, 1.6);
      if (status2) {
        status2.classList.remove('is-warn');
        status2.classList.add('is-success');
        status2.textContent = '🎹 Grand Organ (7,952 pipes) swelling in D major through the cerulean rose window!';
      }
    } else {
      playBourdonEmmanuelBell();
      triggerShardRipple(winIdx, 0, -2.4);
      if (status2) {
        status2.classList.remove('is-warn');
        status2.classList.add('is-success');
        status2.textContent = '🔔 Bourdon Emmanuel (1686 • F♯) tolling across all 510 beveled glass shards!';
      }
    }
    requestCanvasRepaint(winIdx);
  });
});

// Scroll & Jump Navigation
function scrollToWindowIndex(index) {
  const clamped = Math.max(0, Math.min(MAX_WINDOW_INDEX, index));
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const targetY = (clamped / MAX_WINDOW_INDEX) * maxScroll;
  window.scrollTo({ top: targetY, behavior: 'smooth' });
}

windowNavBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    scrollToWindowIndex(Number(btn.dataset.windowIndex || 0));
  });
});

document.querySelectorAll('[data-jump-window]').forEach((btn) => {
  if (!btn.classList.contains('btn-glass-action')) {
    btn.addEventListener('click', () => {
      scrollToWindowIndex(Number(btn.dataset.jumpWindow || 0));
    });
  }
});

// Live WebGL Shader Reactions from Form Inputs
document.querySelectorAll('input[name="visit_slot"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    if (!radio.checked) return;
    const rec = windowRecords[0];
    const presets = {
      '09:00 Morning': { dir: [-0.55, 0.35, 0.76], color: 0xffdeb0 },
      '12:30 Midday': { dir: [0.05, 0.58, 0.81], color: 0xfff5db },
      '15:30 Afternoon': { dir: [0.58, 0.28, 0.76], color: 0xffcf87 },
      '20:00 Thu Nocturne': { dir: [0.0, -0.25, 0.96], color: 0x9ecbff }
    };
    const p = presets[radio.value] || presets['09:00 Morning'];
    rec.shaderMaterial.uniforms.uSunDir.value.set(...p.dir).normalize();
    rec.shaderMaterial.uniforms.uSunColor.value.setHex(p.color);
    triggerShardRipple(0, 5.8, -0.5);
    requestCanvasRepaint(0);
  });
});

document.querySelectorAll('input[name="sanctuary_mood"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    if (!radio.checked) return;
    const rec = windowRecords[1];
    const tints = {
      vesper: 0xffd59e,
      matins: 0xbfe2ff,
      rose: 0xffb3c1
    };
    rec.shaderMaterial.uniforms.uSunColor.value.setHex(tints[radio.value] || 0xffd59e);
    triggerShardRipple(1, 0, 0.2);
    requestCanvasRepaint(1);
  });
});

const glassRefractSelect = document.getElementById('glass-refract-2');
if (glassRefractSelect) {
  glassRefractSelect.addEventListener('change', () => {
    const rec = windowRecords[2];
    const strengths = { crown: 1.0, grisaille: 0.42, antique: 2.05 };
    rec.shaderMaterial.uniforms.uRefractionStrength.value =
      strengths[glassRefractSelect.value] || 1.0;
    triggerShardRipple(2, 5.8, -0.6);
    requestCanvasRepaint(2);
  });
}

// Repaint live HTML-in-Canvas textures on DOM interaction & relax hover tilt while typing
allDrawablePanels.forEach((panel) => {
  const winIdx = Number(panel.dataset.window || 0);
  ['input', 'change', 'focusin', 'focusout'].forEach((evtName) => {
    panel.addEventListener(evtName, (evt) => {
      if (evtName === 'focusin') {
        const tag = evt.target?.tagName;
        focusedTextInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      } else if (evtName === 'focusout') {
        setTimeout(() => {
          const tag = document.activeElement?.tagName;
          focusedTextInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
        }, 0);
      }
      requestCanvasRepaint(winIdx);
    });
  });
});

// Accessible Form Submission & IME-Safe Enter Handling
document.querySelectorAll('.stained-form').forEach((form) => {
  const winIdx = Number(form.dataset.window || 0);
  const statusBanner = document.getElementById(`form-status-${winIdx}`);

  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
      // IME-safe check (modern-web-guidance: ime-safe-enter-submit)
      if (e.isComposing || e.keyCode === 229) {
        e.preventDefault();
        return;
      }
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector(':invalid');
      if (firstInvalid && typeof firstInvalid.focus === 'function') {
        firstInvalid.focus();
      }
      if (statusBanner) {
        statusBanner.classList.remove('is-success');
        statusBanner.classList.add('is-warn');
        statusBanner.textContent = '⚠ Please complete the highlighted fields above.';
      }
      requestCanvasRepaint(winIdx);
      return;
    }

    const fd = new FormData(form);
    if (statusBanner) {
      statusBanner.classList.remove('is-warn');
      statusBanner.classList.add('is-success');

      if (winIdx === 0) {
        const name = String(fd.get('visitor_name') || 'Visitor').trim().slice(0, 36);
        const day = String(fd.get('visit_day') || 'Tomorrow');
        const party = String(fd.get('party_size') || '2');
        const slot = String(fd.get('visit_slot') || '09:00 Morning');
        const code = 1000 + Math.floor(Math.random() * 8999);
        statusBanner.textContent =
          `✓ Demo Pass #ND-${code} for ${name} (${party} • ${day}, ${slot}). Scroll to watch it shatter with the glass!`;
      } else if (winIdx === 1) {
        candlesLitCount += 1;
        const counterChip = document.getElementById('candle-counter-chip');
        if (counterChip) {
          counterChip.textContent = `🕯 ${candlesLitCount.toLocaleString()} LIT TODAY`;
        }
        const name = String(fd.get('pilgrim_name') || 'Pilgrim').trim().slice(0, 36);
        const kind = String(fd.get('offering_type') || 'Votive Candle');
        statusBanner.textContent =
          `✓ ${kind} lit for ${name} — glowing now across the Crown of Thorns reliquary.`;
      } else if (winIdx === 2) {
        const name = String(fd.get('music_name') || 'Patron').trim().slice(0, 36);
        const prog = String(fd.get('program') || 'Organ Recitals');
        statusBanner.textContent =
          `✓ Registered ${name} for the ${prog} season dispatch (demo preview).`;
      } else {
        const name = String(fd.get('patron_name') || 'Patron').trim().slice(0, 36);
        const tier = String(fd.get('pledge_tier') || '€35');
        const fund = String(fd.get('fund') || 'Cathedral Preservation');
        statusBanner.textContent =
          `✓ Demo pledge of ${tier} inscribed for ${name} (${fund}). Thank you for supporting Notre-Dame!`;
      }
    }

    triggerShardRipple(winIdx, 5.8, -0.3);
    requestCanvasRepaint(winIdx);
  });

  form.addEventListener('reset', () => {
    setTimeout(() => {
      if (statusBanner) {
        statusBanner.classList.remove('is-success', 'is-warn');
        statusBanner.textContent = 'Form cleared — ready for your entry.';
      }
      requestCanvasRepaint(winIdx);
    }, 0);
  });
});

document.addEventListener('selectionchange', () => {
  requestCanvasRepaint();
});

// Pointer Tracking in World Z=0 Plane
const pointerWorld = new THREE.Vector2(0, 0);
const pointerTrail = new THREE.Vector2(0, 0);
const targetPointerWorld = new THREE.Vector2(0, 0);
let targetPointerActive = 0.0;
let smoothPointerActive = 0.0;

window.addEventListener(
  'pointermove',
  (e) => {
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = 1 - (e.clientY / Math.max(1, window.innerHeight)) * 2;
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

// Native Document Scroll Progress [0.0 .. 3.0]
let targetScrollProgress = 0.0;
let smoothScrollProgress = 0.0;

function updateTargetScrollFromWindow() {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const ratio = THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1);
  targetScrollProgress = ratio * MAX_WINDOW_INDEX;
}

window.addEventListener('scroll', updateTargetScrollFromWindow, { passive: true });
updateTargetScrollFromWindow();

// ============================================================================
// 10. 4-WINDOW SHATTER CHOREOGRAPHY & PAINT / RENDER LOOP
// ============================================================================

function evaluateWindowTransitionStates(scrollProg) {
  const states = WINDOWS_META.map(() => ({
    explosion: 1.0,
    opacity: 0.0,
    visible: false,
    isSettled: false
  }));

  const clamped = THREE.MathUtils.clamp(scrollProg, 0.0, MAX_WINDOW_INDEX);
  const seg = Math.min(MAX_WINDOW_INDEX - 1, Math.floor(clamped));
  const rawFrac = clamped - seg;

  // Generous dwell plateau [0..0.09] and [0.91..1.0] so reading & clicking feel rock-solid
  const t = THREE.MathUtils.smoothstep(rawFrac, 0.09, 0.91);
  const outExplode = THREE.MathUtils.smoothstep(t, 0.0, 0.90);
  const inExplode = 1.0 - THREE.MathUtils.smoothstep(t, 0.10, 1.0);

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

let lastHudIndex = -1;
let smoothUiTiltScale = 0.36;

function updateSceneAndSyncDOM(nowMs, changedElementsSet = null) {
  const timeSec = nowMs * 0.001;

  smoothScrollProgress += (targetScrollProgress - smoothScrollProgress) * 0.12;
  if (Math.abs(targetScrollProgress - smoothScrollProgress) < 0.0008) {
    smoothScrollProgress = targetScrollProgress;
  }

  pointerWorld.lerp(targetPointerWorld, 0.28);
  pointerTrail.lerp(targetPointerWorld, 0.075);
  smoothPointerActive += (targetPointerActive - smoothPointerActive) * 0.18;

  const targetTiltScale = fullKineticPanels ? 1.0 : focusedTextInput ? 0.12 : 0.36;
  smoothUiTiltScale += (targetTiltScale - smoothUiTiltScale) * 0.14;

  const states = evaluateWindowTransitionStates(smoothScrollProgress);
  const nearestIdx = Math.round(smoothScrollProgress);
  const activeMeta = WINDOWS_META[nearestIdx] || WINDOWS_META[0];

  if (nearestIdx !== lastHudIndex) {
    lastHudIndex = nearestIdx;
    if (hudWindowTitle) hudWindowTitle.textContent = activeMeta.hudTitle;
    if (svgInspectLink) {
      svgInspectLink.href = activeMeta.svgUrl;
      svgInspectLink.textContent = `SVG (${activeMeta.shardCount} Shards) ↗`;
    }
    windowNavBtns.forEach((btn, idx) => {
      const active = idx === nearestIdx;
      btn.classList.toggle('is-active', active);
      if (active) {
        btn.setAttribute('aria-current', 'step');
      } else {
        btn.removeAttribute('aria-current');
      }
    });
  }

  if (scrollTrackFill) {
    scrollTrackFill.style.width = `${(smoothScrollProgress / MAX_WINDOW_INDEX) * 100}%`;
  }

  const activeState = states[nearestIdx];
  const scatterPct = Math.round((activeState ? activeState.explosion : 0) * 100);
  if (footerShardReadout) {
    footerShardReadout.textContent =
      scatterPct === 0
        ? `Assembled • ${activeMeta.shardCount} Shards Locked`
        : `Transitioning • ${scatterPct}% Crossover Scatter`;
  }
  if (footerPhaseLabel) {
    footerPhaseLabel.textContent =
      scatterPct === 0
        ? `Hover the Notre-Dame glass to tilt shards, explore tabs & forms, or scroll to shatter all ${activeMeta.shardCount} shards`
        : 'Stained glass & live HTML-in-Canvas panels shattering to opposite sides as the next Notre-Dame window recombines';
  }

  dustMaterial.uniforms.uTime.value = timeSec;
  dustMaterial.uniforms.uTint.value.lerp(activeMeta.sunColor, 0.06);

  if (forceAllPanelUploads) {
    windowRecords.forEach((rec) => {
      rec.leftSlot.dirty = true;
      rec.rightSlot.dirty = true;
    });
    forceAllPanelUploads = false;
  }

  let settledRecord = null;

  windowRecords.forEach((rec, idx) => {
    const st = states[idx];
    rec.mesh.visible = st.visible;

    for (const slot of [rec.leftSlot, rec.rightSlot]) {
      if (changedElementsSet && changedElementsSet.has(slot.element)) {
        slot.dirty = true;
      }
      // Pre-upload initial textures so incoming shattering windows already show live UI
      if (!st.visible && slot.texWidth === 0 && slot.dirty) {
        if (supportsNativeHIC) {
          try {
            if (uploadElementToNativeGLTexture(slot)) {
              slot.dirty = false;
            }
          } catch (_err) {
            // Retry on next paint
          }
        } else {
          renderFallbackPanelTexture(slot, rec.meta.accentHex);
          slot.dirty = false;
        }
      }
    }

    if (!st.visible) {
      parkElementOffscreen(rec.leftSlot.element);
      parkElementOffscreen(rec.rightSlot.element);
      return;
    }

    const curWf = rec.shaderMaterial.uniforms.uWireframeMix.value;
    rec.shaderMaterial.uniforms.uWireframeMix.value += (rec.targetWireframe - curWf) * 0.14;

    rec.shaderMaterial.uniforms.uExplosion.value = st.explosion;
    rec.shaderMaterial.uniforms.uOpacity.value = st.opacity;
    rec.shaderMaterial.uniforms.uTime.value = timeSec;
    rec.shaderMaterial.uniforms.uRippleTime.value = Math.max(0, (nowMs - rec.rippleStartMs) * 0.001);
    rec.shaderMaterial.uniforms.uPointerWorld.value.copy(pointerWorld);
    rec.shaderMaterial.uniforms.uPointerTrail.value.copy(pointerTrail);
    rec.shaderMaterial.uniforms.uPointerActive.value = smoothPointerActive;
    rec.shaderMaterial.uniforms.uUiTiltScale.value = smoothUiTiltScale;

    for (const slot of [rec.leftSlot, rec.rightSlot]) {
      const needsUpload = slot.dirty || slot.texWidth === 0;
      if (needsUpload) {
        if (supportsNativeHIC) {
          try {
            if (uploadElementToNativeGLTexture(slot)) {
              slot.dirty = false;
            }
          } catch (_err) {
            // Retry on next paint cycle
          }
        } else {
          renderFallbackPanelTexture(slot, rec.meta.accentHex);
          slot.dirty = false;
        }
      }
    }

    if (st.isSettled) {
      settledRecord = rec;
    } else {
      parkElementOffscreen(rec.leftSlot.element);
      parkElementOffscreen(rec.rightSlot.element);
    }
  });

  if (settledRecord) {
    syncPanelHitGeometry(settledRecord.mesh, settledRecord.leftSlot.element, LEFT_UI_RECT, true);
    syncPanelHitGeometry(settledRecord.mesh, settledRecord.rightSlot.element, RIGHT_UI_RECT, true);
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
