import * as THREE from './vendor/three.module.min.js';

/**
 * LEGO® Shop DE — Top-Down 1×1 Brick Mode (HTML-in-Canvas)
 * ----------------------------------------------------------------------------
 * - Authentic LEGO.com DE homepage content (without age-gate or cookie notices)
 *   split into 7 contiguous full-width `drawable` bands inside
 *   `<canvas content="drawable" layoutsubtree>`.
 * - Renders the live DOM onto a top-down grid of instanced 3D 1×1 LEGO bricks
 *   resting on a classic green studded LEGO baseplate with top & bottom gaps.
 * - Scroll continuously constructs new rows from the sides (center-first, then
 *   outer bricks snapping vertically down onto green baseplate studs) and
 *   deconstructs top rows line-by-line (outer bricks peeling away first).
 * - Prioritizes typography readability via planar undistorted top-face UVs and
 *   contrast-aware adaptive stud shading so every letter & price stays crisp.
 */

// ============================================================================
// 1. OFFICIAL LEGO.COM DE PRODUCT CATALOG (FEATURED & POPULAR)
// ============================================================================

const FEATURED_SETS = [
  { id: '21375', title: 'Godzilla', img: './assets/blta9d7cd76196c6074-21375_Prod.png', age: '18+', pieces: 5363, rating: 3.8, price: 399.99, badge: 'New', cta: 'Add to Bag', tags: ['18+', 'New'] },
  { id: '72306', title: 'PlayStation™', img: './assets/blt5831cca8505c1f87-72306_Prod.png', age: '18+', pieces: 1911, rating: 4.7, price: 159.99, badge: 'New', cta: 'Add to Bag', tags: ['18+', 'New'] },
  { id: '11387', title: 'Holiday House', img: './assets/11387_Prod.png', age: '18+', pieces: 1354, rating: 3.6, price: 109.99, badge: 'New', cta: 'Add to Bag', tags: ['18+', 'New', 'Holiday', 'Christmas'] },
  { id: '21373', title: 'Downton Abbey', img: './assets/21373_Prod.png', age: '18+', pieces: 4711, rating: 4.5, price: 299.99, badge: 'New', cta: 'Add to Bag', tags: ['18+', 'New'] },
  { id: '21369', title: 'The X-Files', img: './assets/blt84e1e3aa7909b62f-21369_Prod.png', age: '18+', pieces: 1478, rating: 4.3, price: 199.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['18+', 'Exclusives'] },
  { id: '10360', title: 'Shuttle Carrier Aircraft', img: './assets/10360_Prod.png', age: '18+', pieces: 2417, rating: 4.3, price: 229.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['18+', 'Exclusives'] },
  { id: '10356', title: 'Star Trek: U.S.S. Enterprise NCC-1701-D™', img: './assets/10356_Prod_en-gb.png', age: '18+', pieces: 3600, rating: 4.5, price: 379.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['18+', 'Exclusives'] },
  { id: '76476', title: "The Ministry of Magic™ – Collectors' Edition", img: './assets/76476_Prod.png', age: '18+', pieces: 3491, rating: 3.5, price: 429.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['18+', 'Exclusives', 'Harry Potter'] },
  { id: '21361', title: 'Gremlins™: Gizmo', img: './assets/21361_Prod.png', age: '18+', pieces: 1125, rating: 4.8, price: 99.99, badge: '', cta: 'Add to Bag', tags: ['18+'] },
  { id: '40806', title: 'Gingerbread AT-AT™ Walker', img: './assets/40806_Prod.png', age: '10+', pieces: 697, rating: 4.6, price: 59.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['9+', 'Exclusives', 'Holiday', 'Christmas'] },
  { id: '40719', title: 'Traditional Chess Set', img: './assets/40719.png', age: '9+', pieces: 743, rating: 4.7, price: 74.99, badge: '', cta: 'Add to Bag', tags: ['9+'] },
  { id: '43296', title: 'Stitch & Scrump', img: './assets/blt8b5c9faf4553b10e-43296_Prod.png', age: '9+', pieces: 713, rating: 4.6, price: 69.99, badge: '', cta: 'Add to Bag', tags: ['9+'] },
  { id: '10352', title: 'The Simpsons™: Krusty Burger', img: './assets/10352_Prod.png', age: '18+', pieces: 1635, rating: 4.2, price: 199.99, badge: 'Exclusives', cta: 'Back order', note: 'Will be shipped by 16 December 2026', tags: ['18+', 'Exclusives'] },
  { id: '10361', title: 'Holiday Express Train', img: './assets/10361_WEB_PRI_NOBG.png', age: '18+', pieces: 956, rating: 3.1, price: 119.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['18+', 'Exclusives', 'Holiday', 'Christmas'] },
  { id: '40926', title: 'SEGA® Mega Drive™ Console', img: './assets/blt443c77033df96caf-40926_Prod.png', age: '12+', pieces: 480, rating: 3.8, price: 39.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['9+', 'Exclusives'] },
  { id: '21356', title: 'River Steamboat', img: './assets/21356_Prod_en-gb.png', age: '18+', pieces: 4090, rating: 4.7, price: 263.99, oldPrice: 329.99, badge: 'Clearance', cta: 'Add to Bag', tags: ['18+', 'Clearance'] },
  { id: '71861', title: 'The Old Town 15th Anniversary', img: './assets/blt64c48d12e5273db0-71861_Prod.png', age: '14+', pieces: 4851, rating: 4.8, price: 299.99, badge: 'Exclusives', cta: 'Back order', tags: ['Exclusives'] },
  { id: '40874', title: "Santa's Holiday Countdown", img: './assets/blt6caf97af32ad6473-40874_Prod.png', age: '10+', pieces: 873, rating: 3.9, price: 59.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['9+', 'Exclusives', 'Holiday', 'Christmas'] },
  { id: '75639', title: 'The Going Merry Pirate Ship', img: './assets/75639_Prod_en-gb.png', age: '10+', pieces: 1376, rating: 4.4, price: 129.99, badge: '', cta: 'Back order', tags: ['9+'] },
  { id: '42242', title: 'Mercedes-Benz Unimog U 5023 with Crane', img: './assets/blt1f0950849c012eee-42242_Prod.png', age: '11+', pieces: 1189, rating: 4.8, price: 119.99, badge: '', cta: 'Add to Bag', tags: ['9+'] }
];

const POPULAR_SETS = [
  { id: '11387', title: 'Holiday House', img: './assets/11387_Prod.png', age: '18+', pieces: 1354, rating: 3.6, price: 109.99, badge: 'New', cta: 'Add to Bag', tags: ['18+', 'New', 'Holiday', 'Christmas'] },
  { id: '21356', title: 'River Steamboat', img: './assets/21356_Prod_en-gb.png', age: '18+', pieces: 4090, rating: 4.7, price: 263.99, oldPrice: 329.99, badge: 'Clearance', cta: 'Add to Bag', tags: ['18+', 'Clearance'] },
  { id: '71861', title: 'The Old Town 15th Anniversary', img: './assets/blt64c48d12e5273db0-71861_Prod.png', age: '14+', pieces: 4851, rating: 4.8, price: 299.99, badge: 'Exclusives', cta: 'Back order', tags: ['Exclusives'] },
  { id: '43057', title: 'F1® Race Week Calendar 2027', img: './assets/blt9afc706ab57ba15b-43057_Prod_en-gb.png', age: '10+', pieces: 1006, rating: 4.8, price: 89.99, badge: 'New', cta: 'Pre-order', tags: ['9+', 'New'] },
  { id: '21330', title: 'LEGO® Ideas Home Alone', img: './assets/21330_prod.png', age: '18+', pieces: 3955, rating: 4.7, price: 299.99, badge: 'Exclusives', cta: 'Back order', tags: ['18+', 'Exclusives', 'Holiday', 'Christmas'] },
  { id: '76269', title: 'Avengers Tower', img: './assets/76269.png', age: '18+', pieces: 5201, rating: 4.7, price: 499.99, badge: 'Exclusives', cta: 'Back order', tags: ['18+', 'Exclusives'] },
  { id: '21373', title: 'Downton Abbey', img: './assets/21373_Prod.png', age: '18+', pieces: 4711, rating: 4.5, price: 299.99, badge: 'New', cta: 'Add to Bag', tags: ['18+', 'New'] },
  { id: '10294', title: 'LEGO® Titanic', img: './assets/10294_Prod.png', age: '18+', pieces: 9090, rating: 4.7, price: 679.99, badge: 'Exclusives', cta: 'Back order', tags: ['18+', 'Exclusives'] },
  { id: '11371', title: 'Shopping Street', img: './assets/11371_Prod_en-gb.png', age: '18+', pieces: 3456, rating: 3.9, price: 249.99, badge: 'Exclusives', cta: 'Back order', tags: ['18+', 'Exclusives'] },
  { id: '11374', title: 'Arcade Pinball Machine', img: './assets/blte7ecfac1aa09d7c5-11374_Prod_en-gb.png', age: '18+', pieces: 2274, rating: 4.7, price: 209.99, badge: 'Exclusives', cta: 'Back order', tags: ['18+', 'Exclusives'] },
  { id: '21375', title: 'Godzilla', img: './assets/blta9d7cd76196c6074-21375_Prod.png', age: '18+', pieces: 5363, rating: 3.8, price: 399.99, badge: 'New', cta: 'Add to Bag', tags: ['18+', 'New'] },
  { id: '11512', title: 'Hanging Golden Pothos', img: './assets/bltc8cac287dd2bee85-11512_Prod_en-gb.png', age: '18+', pieces: 372, rating: 3.4, price: 59.99, badge: '', cta: 'Back order', tags: ['18+', 'Botanicals'] },
  { id: '10326', title: 'Natural History Museum', img: './assets/10326.png', age: '18+', pieces: 4014, rating: 4.7, price: 299.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['18+', 'Exclusives'] },
  { id: '10370', title: 'Poinsettia', img: './assets/10370_Prod.png', age: '18+', pieces: 608, rating: 4.5, price: 49.99, badge: 'New', cta: 'Add to Bag', tags: ['18+', 'New', 'Botanicals', 'Holiday', 'Christmas'] },
  { id: '75457', title: 'Executor Super Star Destroyer™', img: './assets/blta6d4a31cdd14d65d-75457_Prod_en-gb.png', age: '18+', pieces: 6130, rating: 4.0, price: 749.99, badge: 'New', cta: 'Add to Bag', tags: ['18+', 'New'] },
  { id: '10307', title: 'Eiffel tower', img: './assets/10307.png', age: '18+', pieces: 10001, rating: 4.1, price: 629.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['18+', 'Exclusives'] },
  { id: '40975', title: 'Mini Hogwarts™ Castle', img: './assets/blt4f8bf42325dcbdfa-40975_Prod_en-gb.png', age: '10+', pieces: 700, rating: 4.9, price: 39.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['9+', 'Exclusives', 'Harry Potter'] },
  { id: '10361', title: 'Holiday Express Train', img: './assets/10361_WEB_PRI_NOBG.png', age: '18+', pieces: 956, rating: 3.1, price: 119.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['18+', 'Exclusives', 'Holiday', 'Christmas'] },
  { id: '10365', title: "Captain Jack Sparrow's Pirate Ship", img: './assets/10365_Prod_en-gb.png', age: '18+', pieces: 2862, rating: 4.7, price: 349.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['18+', 'Exclusives'] },
  { id: '10318', title: 'Concorde', img: './assets/10318.png', age: '18+', pieces: 2083, rating: 4.7, price: 199.99, badge: 'Exclusives', cta: 'Add to Bag', tags: ['18+', 'Exclusives'] }
];

const ALL_SETS_MAP = new Map();
[...FEATURED_SETS, ...POPULAR_SETS].forEach((s) => {
  if (!ALL_SETS_MAP.has(s.id)) ALL_SETS_MAP.set(s.id, s);
});

function formatEur(amount) {
  return `${amount.toFixed(2).replace('.', ',')} €`;
}

// ============================================================================
// 2. DOM REFERENCES & CONFIGURATION CONSTANTS
// ============================================================================

const stageViewport = document.getElementById('stage-viewport');
const canvas = document.getElementById('lego-canvas');
const scrollSpacer = document.getElementById('scroll-spacer');
const allBandElements = Array.from(document.querySelectorAll('.lego-band'));

const hicModeText = document.getElementById('hic-mode-text');
const reliefToggleBtn = document.getElementById('relief-toggle-btn');
const reliefLabel = document.getElementById('relief-label');
const soundToggleBtn = document.getElementById('sound-toggle-btn');
const soundLabel = document.getElementById('sound-label');
const buildProgressReadout = document.getElementById('build-progress-readout');
const legoToast = document.getElementById('lego-toast');

const headerBagCount = document.getElementById('header-bag-count');
const hudBagCount = document.getElementById('hud-bag-count');
const headerWishlistCount = document.getElementById('header-wishlist-count');
const productCarouselGrid = document.getElementById('product-carousel-grid');
const carouselPageLabel = document.getElementById('carousel-page-label');
const carouselFilterNote = document.getElementById('carousel-filter-note');
const clearFilterBtn = document.getElementById('clear-filter-btn');

const BRICK_PX = 24;          // 1x1 LEGO brick grid pitch in CSS px
const BRICK_HEIGHT_WORLD = 1.05; // Classic chunky 1x1 LEGO brick proportion
const CAMERA_FOV_DEG = 30;
const CARDS_PER_PAGE = 4;

const RELIEF_PRESETS = [
  { name: 'Balanced', value: 1.0 },
  { name: 'Bold', value: 1.55 },
  { name: 'Subtle', value: 0.55 }
];

let reliefIdx = 0;
let soundEnabled = false;
let toastTimer = null;

function showToast(msg) {
  if (!legoToast) return;
  legoToast.textContent = msg;
  legoToast.removeAttribute('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    legoToast.setAttribute('hidden', '');
  }, 2600);
}

// ============================================================================
// 3. SUBTLE PROCEDURAL ABS PLASTIC LEGO BRICK CLICK AUDIO (OPTIONAL)
// ============================================================================

let audioCtx = null;
let lastClickMs = 0;

function getAudioCtx() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playLegoBrickClick(pitchBias = 0) {
  if (!soundEnabled) return;
  const nowMs = performance.now();
  if (nowMs - lastClickMs < 42) return;
  lastClickMs = nowMs;

  const ctx = getAudioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = 'triangle';
  const baseFreq = 1280 + pitchBias * 240 + (Math.random() - 0.5) * 180;
  osc.frequency.setValueAtTime(baseFreq, t);
  osc.frequency.exponentialRampToValueAtTime(340, t + 0.022);

  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(2100, t);
  filter.Q.setValueAtTime(1.8, t);

  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(0.055, t + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.032);
}

// ============================================================================
// 4. THREE.JS RENDERER, CAMERA & NATIVE HTML-IN-CANVAS FEATURE DETECTION
// ============================================================================

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x007a29, 1);

const gl = renderer.getContext();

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
  if (hicModeText) {
    hicModeText.textContent = '1×1 LEGO Brick Mode • Canvas Sync';
  }
} else if (hicModeText) {
  hicModeText.textContent = '1×1 LEGO Brick Mode • Native HTML-in-Canvas';
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x007a29);

const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, 16 / 9, 0.5, 300);

let viewportCssW = Math.max(320, stageViewport.clientWidth || window.innerWidth);
let viewportCssH = Math.max(320, stageViewport.clientHeight || window.innerHeight);
let gapPx = 36;
let transitionPx = 144;
let camZ = 68;
let numCols = Math.ceil(viewportCssW / BRICK_PX);

function computeViewportParams(cssW, cssH) {
  viewportCssW = Math.max(320, Math.round(cssW));
  viewportCssH = Math.max(320, Math.round(cssH));
  gapPx = viewportCssH < 620 ? 28 : 36;
  transitionPx = Math.min(156, Math.max(96, Math.round((viewportCssH * 0.17) / BRICK_PX) * BRICK_PX));
  numCols = Math.ceil(viewportCssW / BRICK_PX);
  document.documentElement.style.setProperty('--gap-px', `${gapPx}px`);

  const visibleWorldH = viewportCssH / BRICK_PX;
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV_DEG * 0.5));
  camZ = (visibleWorldH * 0.5) / tanHalfFov;

  camera.aspect = viewportCssW / viewportCssH;
  camera.position.set(0, 0, camZ);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

function applyCanvasPixelSize(cssW, cssH, devW, devH) {
  const safeCssW = Math.max(320, Math.round(cssW));
  const safeCssH = Math.max(320, Math.round(cssH));
  const safeDevW = Math.max(320, Math.round(devW));
  const safeDevH = Math.max(320, Math.round(devH));

  const effectiveDpr = Math.min(2, safeDevW / safeCssW);
  renderer.setPixelRatio(effectiveDpr);
  renderer.setSize(safeCssW, safeCssH, false);
  computeViewportParams(safeCssW, safeCssH);
}

// ============================================================================
// 5. CLASSIC GREEN LEGO STUDDED BASEPLATE (LOCKED TO 1x1 BRICK GRID)
// ============================================================================

const BASEPLATE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vWorldXY;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldXY = wp.xy;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BASEPLATE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform vec2 uViewWorld;       // (viewportCssW / BRICK_PX, viewportCssH / BRICK_PX)
  uniform float uPerspectiveFix; // (camZ + BRICK_HEIGHT_WORLD) / camZ
  uniform float uScrollRows;     // smoothScrollY / BRICK_PX
  uniform float uGapRows;        // gapPx / BRICK_PX
  uniform float uTransRows;      // transitionPx / BRICK_PX
  uniform float uTopGate;
  uniform float uBottomGate;
  uniform vec2 uPointerWorld;
  uniform float uPointerActive;

  varying vec2 vWorldXY;

  void main() {
    // Project baseplate XY back onto Z=0 grid pitch so green studs align dead-center under every 1x1 brick
    vec2 gridWorld = vWorldXY / uPerspectiveFix;

    // Document-locked brick coordinates
    float colF = gridWorld.x + uViewWorld.x * 0.5;
    float screenRowF = uViewWorld.y * 0.5 - gridWorld.y;
    float docRowF = screenRowF - uGapRows + uScrollRows;

    vec2 cellUv = vec2(fract(colF), fract(docRowF)) - 0.5; // [-0.5, 0.5]^2
    float r = length(cellUv);

    // Classic LEGO Bright Green Baseplate palette (#00852B / #009B38)
    vec3 baseGreen = vec3(0.012, 0.515, 0.178);
    vec3 litGreen  = vec3(0.060, 0.655, 0.245);
    vec3 darkGreen = vec3(0.004, 0.295, 0.095);

    // Subtle tile grid seam between 1x1 studs
    float edgeDist = max(abs(cellUv.x), abs(cellUv.y));
    float seamMask = smoothstep(0.455, 0.495, edgeDist);
    float bevelTopLeft = smoothstep(0.44, 0.485, -cellUv.x) + smoothstep(0.44, 0.485, -cellUv.y);
    float bevelBotRight = smoothstep(0.44, 0.485, cellUv.x) + smoothstep(0.44, 0.485, cellUv.y);

    vec3 col = baseGreen;
    col = mix(col, darkGreen, seamMask * 0.46);
    col += vec3(0.04, 0.08, 0.04) * clamp(bevelTopLeft, 0.0, 1.0) * (1.0 - seamMask) * 0.45;
    col -= vec3(0.02, 0.07, 0.03) * clamp(bevelBotRight, 0.0, 1.0) * (1.0 - seamMask) * 0.45;

    // Top-down 3D cylindrical LEGO stud (exact 0.305 radius proportion)
    vec2 lightDir = normalize(vec2(-0.62, -0.78)); // Upper-left key light in screen-down coords
    float studR = 0.302;
    float aa = 0.022;

    // Soft cast shadow on baseplate floor to bottom-right of each stud
    vec2 shadowUv = cellUv - vec2(0.068, 0.082);
    float shadowCircle = 1.0 - smoothstep(studR - 0.03, studR + 0.065, length(shadowUv));
    col = mix(col, darkGreen * 0.72, shadowCircle * 0.56);

    // Stud body & chamfered crown
    float studOuter = 1.0 - smoothstep(studR - aa, studR + aa, r);
    float studInner = 1.0 - smoothstep(studR - 0.055 - aa, studR - 0.055 + aa, r);
    float studRim = clamp(studOuter - studInner, 0.0, 1.0);

    vec2 radialDir = r > 0.001 ? cellUv / r : vec2(0.0);
    float rimDot = dot(radialDir, lightDir);

    // Stud top surface with subtle ABS plastic gloss
    vec3 studTopCol = mix(baseGreen * 1.06, litGreen, 0.38 + 0.25 * clamp(-cellUv.x - cellUv.y, -0.5, 0.5));
    // Subtle concentric crown gleam mimicking embossed stud top
    float innerRing = exp(-pow((r - 0.175) / 0.035, 2.0));
    studTopCol += vec3(0.03, 0.055, 0.03) * innerRing * (0.4 + 0.6 * max(0.0, rimDot));

    // Rim shading (bright specular top-left shoulder, dark bottom-right cylinder wall)
    vec3 rimCol = mix(darkGreen * 0.92, litGreen * 1.24, rimDot * 0.5 + 0.5);
    float specRim = pow(max(0.0, rimDot), 7.0) * 0.36;
    rimCol += vec3(0.62, 0.86, 0.68) * specRim;

    // Combine stud over floor
    col = mix(col, studTopCol, studOuter);
    col = mix(col, rimCol, studRim * 0.92);

    // Crisp outer contact outline around stud foot
    float studFoot = exp(-pow((r - studR) / 0.018, 2.0));
    col = mix(col, darkGreen * 0.65, studFoot * 0.34);

    // Subtle pointer sheen on exposed green baseplate studs
    if (uPointerActive > 0.01) {
      float pd = length(gridWorld - uPointerWorld);
      float glow = exp(-pd * pd * 0.055) * uPointerActive;
      col += vec3(0.04, 0.09, 0.045) * glow * (0.5 + 0.5 * studOuter);
    }

    // Gentle vignette near top/bottom edges for rich studio lighting depth
    float vy = abs(gridWorld.y / max(1.0, uViewWorld.y * 0.5));
    float vig = 1.0 - 0.14 * smoothstep(0.65, 1.05, vy);
    col *= vig;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const baseplateGeo = new THREE.PlaneGeometry(1, 1);
const baseplateMat = new THREE.ShaderMaterial({
  depthWrite: true,
  depthTest: true,
  uniforms: {
    uViewWorld: { value: new THREE.Vector2(60, 38) },
    uPerspectiveFix: { value: 1.006 },
    uScrollRows: { value: 0.0 },
    uGapRows: { value: 3.0 },
    uTransRows: { value: 6.0 },
    uTopGate: { value: 0.0 },
    uBottomGate: { value: 1.0 },
    uPointerWorld: { value: new THREE.Vector2(0, 0) },
    uPointerActive: { value: 0.0 }
  },
  vertexShader: BASEPLATE_VERTEX_SHADER,
  fragmentShader: BASEPLATE_FRAGMENT_SHADER
});

const baseplateMesh = new THREE.Mesh(baseplateGeo, baseplateMat);
baseplateMesh.position.set(0, 0, -BRICK_HEIGHT_WORLD);
baseplateMesh.renderOrder = 0;
scene.add(baseplateMesh);

function updateBaseplateScale() {
  const perspectiveFix = (camZ + BRICK_HEIGHT_WORLD) / camZ;
  const viewW = viewportCssW / BRICK_PX;
  const viewH = viewportCssH / BRICK_PX;
  baseplateMesh.scale.set(viewW * perspectiveFix * 1.08, viewH * perspectiveFix * 1.08, 1);
  baseplateMat.uniforms.uViewWorld.value.set(viewW, viewH);
  baseplateMat.uniforms.uPerspectiveFix.value = perspectiveFix;
  baseplateMat.uniforms.uGapRows.value = gapPx / BRICK_PX;
  baseplateMat.uniforms.uTransRows.value = transitionPx / BRICK_PX;
}

// ============================================================================
// 6. 3D TOP-DOWN 1x1 LEGO BRICK TEMPLATE GEOMETRY (BEVELED BODY + STUD)
// ============================================================================

/**
 * Builds a single 1x1 LEGO brick centered at (0,0) in XY:
 *   - z in [-BRICK_HEIGHT_WORLD, 0.0] for the molded body
 *   - z in [0.0, +0.16] for the raised 16-segment cylindrical top stud
 * Vertex attribute `aPartType`:
 *   0.0 = flat top face & micro-bevel skirt (planar HTML texture)
 *   1.0 = 4 vertical ABS plastic side walls (solid sampled brick color)
 *   2.0 = cylindrical stud wall (planar HTML + plastic rim)
 *   3.0 = circular stud top cap (planar HTML, collapses gently when snapped for 0px text parallax)
 */
function createLego1x1BrickGeometry() {
  const positions = [];
  const normals = [];
  const partTypes = [];

  const pushTri = (p0, p1, p2, n0, n1, n2, part) => {
    positions.push(...p0, ...p1, ...p2);
    normals.push(...n0, ...n1, ...n2);
    partTypes.push(part, part, part);
  };

  const pushQuad = (a, b, c, d, na, nb, nc, nd, part) => {
    pushTri(a, b, c, na, nb, nc, part);
    pushTri(a, c, d, na, nc, nd, part);
  };

  const outer = 0.501;
  const inner = 0.466;
  const zTop = 0.0;
  const zBevel = -0.026;
  const zBot = -BRICK_HEIGHT_WORLD;
  const up = [0, 0, 1];

  // 1. Flat top face (inner square at z = 0)
  pushQuad(
    [-inner, -inner, zTop],
    [inner, -inner, zTop],
    [inner, inner, zTop],
    [-inner, inner, zTop],
    up, up, up, up,
    0.0
  );

  // 2. Four chamfered top bevel strips (inner -> outer, zTop -> zBevel)
  const bevelN = (nx, ny) => {
    const len = Math.hypot(nx, ny, 0.85);
    return [nx / len, ny / len, 0.85 / len];
  };
  // Top (+Y)
  const nN = bevelN(0, 0.55);
  pushQuad([-inner, inner, zTop], [inner, inner, zTop], [outer, outer, zBevel], [-outer, outer, zBevel], nN, nN, nN, nN, 0.0);
  // Bottom (-Y)
  const nS = bevelN(0, -0.55);
  pushQuad([-outer, -outer, zBevel], [outer, -outer, zBevel], [inner, -inner, zTop], [-inner, -inner, zTop], nS, nS, nS, nS, 0.0);
  // Right (+X)
  const nE = bevelN(0.55, 0);
  pushQuad([inner, -inner, zTop], [outer, -outer, zBevel], [outer, outer, zBevel], [inner, inner, zTop], nE, nE, nE, nE, 0.0);
  // Left (-X)
  const nW = bevelN(-0.55, 0);
  pushQuad([-outer, -outer, zBevel], [-inner, -inner, zTop], [-inner, inner, zTop], [-outer, outer, zBevel], nW, nW, nW, nW, 0.0);

  // 3. Four solid ABS plastic side walls (zBevel -> zBot) + solid molded underside cap
  pushQuad([-outer, outer, zBevel], [outer, outer, zBevel], [outer, outer, zBot], [-outer, outer, zBot], [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0], 1.0);
  pushQuad([-outer, -outer, zBot], [outer, -outer, zBot], [outer, -outer, zBevel], [-outer, -outer, zBevel], [0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0], 1.0);
  pushQuad([outer, -outer, zBevel], [outer, -outer, zBot], [outer, outer, zBot], [outer, outer, zBevel], [1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0], 1.0);
  pushQuad([-outer, -outer, zBot], [-outer, -outer, zBevel], [-outer, outer, zBevel], [-outer, outer, zBot], [-1, 0, 0], [-1, 0, 0], [-1, 0, 0], [-1, 0, 0], 1.0);

  // Underside face (aPartType = 1.3 -> renders authentic hollow LEGO bottom socket when tumbling >90 deg!)
  const down = [0, 0, -1];
  pushQuad(
    [-outer, -outer, zBot],
    [-outer, outer, zBot],
    [outer, outer, zBot],
    [outer, -outer, zBot],
    down, down, down, down,
    1.3
  );

  // 4. Cylindrical raised top LEGO stud (12 radial segments; crisp analytic circle in fragment shader)
  const segs = 12;
  const rBase = 0.305;
  const rTop = 0.285;
  const zStudTop = 0.215;

  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    // Stud side wall
    pushQuad(
      [c0 * rBase, s0 * rBase, zTop],
      [c1 * rBase, s1 * rBase, zTop],
      [c1 * rTop, s1 * rTop, zStudTop],
      [c0 * rTop, s0 * rTop, zStudTop],
      [c0, s0, 0.15],
      [c1, s1, 0.15],
      [c1, s1, 0.15],
      [c0, s0, 0.15],
      2.0
    );

    // Stud top cap triangle fan
    pushTri(
      [0, 0, zStudTop],
      [c0 * rTop, s0 * rTop, zStudTop],
      [c1 * rTop, s1 * rTop, zStudTop],
      up, up, up,
      3.0
    );
  }

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aPartType', new THREE.Float32BufferAttribute(partTypes, 1));
  return geo;
}

const baseBrickTemplate = createLego1x1BrickGeometry();

// ============================================================================
// 7. LEGO 1x1 BRICK VERTEX & FRAGMENT SHADERS (CONSTRUCTION + READABILITY)
// ============================================================================

const LEGO_FLIGHT_CHUNK = /* glsl */ `
  struct BrickMotion {
    vec3 offset;
    vec3 rot;
    float p;
    float fly;
    float alpha;
  };

  mat3 eulerXYZ(vec3 r) {
    float cx = cos(r.x), sx = sin(r.x);
    float cy = cos(r.y), sy = sin(r.y);
    float cz = cos(r.z), sz = sin(r.z);
    mat3 mx = mat3(1.0, 0.0, 0.0,  0.0, cx, -sx,  0.0, sx, cx);
    mat3 my = mat3(cy, 0.0, sy,    0.0, 1.0, 0.0, -sy, 0.0, cy);
    mat3 mz = mat3(cz, -sz, 0.0,   sz, cz, 0.0,   0.0, 0.0, 1.0);
    return mz * my * mx;
  }

  BrickMotion evaluateBrickMotion(float col, float docRow, float hashA, float hashB) {
    BrickMotion bm;
    float screenY = uGapPx + (docRow + 0.5) * uBrickPx - uScrollY;

    float uX = (col + 0.5) / max(1.0, uNumCols);
    float edgeDist = abs(uX - 0.5) * 2.0; // 0 at center, 1 at left/right edges
    float side = (uX + (hashB - 0.5) * 0.075 < 0.5) ? -1.0 : 1.0;

    // Bottom construction zone: [uViewportH - uGapPx - uTransPx, uViewportH - uGapPx]
    // Center bricks land slightly ahead of outer bricks so flying bricks stream in cleanly from both sides
    float rawBottom = (screenY - (uViewportH - uGapPx - uTransPx)) / max(1.0, uTransPx);
    float staggerB = edgeDist * 0.42 + hashA * 0.08;
    float shiftedB = (rawBottom - (0.50 - staggerB)) / 0.50;
    float pBottom = rawBottom > 1.0 ? 1.0 : clamp(shiftedB, 0.0, 1.0) * uBottomGate;

    // Top deconstruction zone: [uGapPx, uGapPx + uTransPx]
    // Outer bricks peel off first to the sides, followed smoothly line-by-line by inner bricks
    float rawTop = (uGapPx + uTransPx - screenY) / max(1.0, uTransPx);
    float staggerT = edgeDist * 0.42 + hashA * 0.08;
    float shiftedT = (rawTop - (0.50 - staggerT)) / 0.50;
    float pTop = rawTop > 1.0 ? 1.0 : clamp(shiftedT, 0.0, 1.0) * uTopGate;

    float isTop = step(pBottom, pTop);
    float p = max(pTop, pBottom);

    // Two-stage 3D LEGO snap & tumble flight:
    //   p in [0.00, 0.11] -> crisp vertical snap-drop directly onto green baseplate stud
    //   p in [0.11, 1.00] -> sweeping 3D arc with bold multi-axis tumbling rotation from left/right sides!
    float dropFrac = smoothstep(0.0, 0.11, p);
    float f = clamp((p - 0.11) / 0.89, 0.0, 1.0);
    float fly = pow(f, 1.38);

    // Early-ramping rotation curve so bricks visibly tumble in 3D right over the green baseplate
    float spin = pow(clamp((p - 0.05) / 0.95, 0.0, 1.0), 0.72);
    float spinDirX = hashA > 0.5 ? 1.0 : -1.0;
    float spinDirZ = hashB > 0.5 ? 1.0 : -1.0;

    float travelCols = uNumCols * 0.54 + 7.0 + hashA * 8.5;
    float dx = side * fly * travelCols;
    float dy = (isTop > 0.5 ? 1.0 : -1.0) * fly * (0.30 + hashB * 0.42);
    // High 3D parabolic arc toward the top-down camera so bricks swoop in with rich 3D parallax
    float dz = 0.65 * dropFrac + sin(f * 3.14159265) * (4.6 + hashB * 2.8) + fly * 2.4;

    bm.offset = vec3(dx, dy, dz);
    bm.rot = vec3(
      spinDirX * spin * (1.25 + hashB * 1.15),
      -side * spin * (1.55 + hashA * 1.25),
      spinDirZ * spin * (0.75 + hashB * 0.95)
    );
    bm.p = p;
    bm.fly = fly;
    bm.alpha = 1.0 - smoothstep(0.90, 0.995, p);
    return bm;
  }
`;

const BRICK_VERTEX_SHADER = /* glsl */ `
  attribute float aPartType;
  attribute vec4 aBrickData; // (col, localRow, hashA, hashB)

  uniform float uBandRowStart;
  uniform float uBandCssW;
  uniform float uBandCssH;
  uniform float uViewportW;
  uniform float uViewportH;
  uniform float uBrickPx;
  uniform float uGapPx;
  uniform float uTransPx;
  uniform float uScrollY;
  uniform float uNumCols;
  uniform float uTopGate;
  uniform float uBottomGate;
  uniform vec2 uPointerWorld;
  uniform float uPointerActive;
  uniform float uPointerDown;

  varying vec2 vDocUv;
  varying vec2 vBrickCenterUv;
  varying vec2 vCellUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vPartType;
  varying float vFly;
  varying float vP;
  varying float vAlpha;
  varying float vPress;
  varying vec2 vPressSlope;

  ${LEGO_FLIGHT_CHUNK}

  void main() {
    float col = aBrickData.x;
    float localRow = aBrickData.y;
    float hashA = aBrickData.z;
    float hashB = aBrickData.w;
    float docRow = uBandRowStart + localRow;

    BrickMotion bm = evaluateBrickMotion(col, docRow, hashA, hashB);

    // Cull bricks completely outside viewport margins cheaply
    if (bm.alpha <= 0.002) {
      vAlpha = 0.0;
      vPress = 0.0;
      vPressSlope = vec2(0.0);
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    // Keep stud physically crisp & low-parallax when snapped (zero text shear!),
    // expanding to full chunky 3D molded height as the brick lifts & tumbles through the air.
    vec3 localPos = position;
    if (aPartType >= 1.5) {
      float studScale = mix(0.20, 1.18, smoothstep(0.0, 0.22, bm.p));
      localPos.z *= studScale;
    }

    // Planar UV mapped from exact snapped brick position -> 0px text distortion!
    float pxX = (col + 0.5 + localPos.x) * uBrickPx;
    float pxY = (localRow + 0.5 - localPos.y) * uBrickPx;
    vDocUv = vec2(pxX / max(1.0, uBandCssW), pxY / max(1.0, uBandCssH));
    vBrickCenterUv = vec2(
      ((col + 0.5) * uBrickPx) / max(1.0, uBandCssW),
      ((localRow + 0.5) * uBrickPx) / max(1.0, uBandCssH)
    );
    vCellUv = localPos.xy;
    vPartType = aPartType;
    vFly = bm.fly;
    vP = bm.p;
    vAlpha = bm.alpha;

    // Snapped world center (Z = 0 plane aligns 1:1 with CSS pixels)
    float viewCols = uViewportW / uBrickPx;
    float viewRows = uViewportH / uBrickPx;
    float snappedScreenY = uGapPx + (docRow + 0.5) * uBrickPx - uScrollY;
    vec3 snappedCenter = vec3(
      -viewCols * 0.5 + col + 0.5,
      viewRows * 0.5 - snappedScreenY / uBrickPx,
      0.0
    );

    // Tactile localized circular cursor indent (deepest right under cursor, spreading smoothly in a small circle)
    vec2 fromCursor = snappedCenter.xy - uPointerWorld;
    float distCursor = length(fromCursor);
    float snappedMask = 1.0 - smoothstep(0.0, 0.08, bm.p);
    float pressAmp = mix(1.0, 1.45, uPointerDown);
    float rawIndent = exp(-(distCursor * distCursor) / 3.4) * smoothstep(4.2, 1.35, distCursor);
    float press = rawIndent * uPointerActive * snappedMask;
    vPress = press * pressAmp;

    // Very subtle inward micro-tilt on the surrounding dimple rim (center brick presses straight down)
    vec2 radialOut = distCursor > 0.02 ? (fromCursor / distCursor) : vec2(0.0);
    float rimSlope = distCursor * exp(-(distCursor * distCursor) / 2.8) * smoothstep(4.2, 1.35, distCursor) * uPointerActive * snappedMask * pressAmp;
    vPressSlope = radialOut * rimSlope;

    vec3 indentRot = vec3(
      radialOut.y * rimSlope * 0.068,
      -radialOut.x * rimSlope * 0.068,
      0.0
    );

    // Pivot 3D rotation around the brick's center of mass for realistic tumbling
    vec3 pivot = vec3(0.0, 0.0, -0.50);
    mat3 rotMat = eulerXYZ(bm.rot + indentRot);
    vec3 rotatedPos = rotMat * (localPos - pivot) + pivot;
    vNormal = normalize(rotMat * normal);

    vec3 indentOffset = vec3(0.0, 0.0, -press * 0.38 * pressAmp);
    vec3 worldPos = snappedCenter + bm.offset + indentOffset + rotatedPos;
    vWorldPos = worldPos;
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const BRICK_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uBandTex;
  uniform vec2 uTexelSize;       // (1 / bandCssW, 1 / bandCssH)
  uniform float uReliefStrength; // 0.55 Subtle | 1.0 Balanced | 1.55 Bold
  uniform vec2 uPointerWorld;
  uniform float uPointerActive;

  varying vec2 vDocUv;
  varying vec2 vBrickCenterUv;
  varying vec2 vCellUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vPartType;
  varying float vFly;
  varying float vP;
  varying float vAlpha;
  varying float vPress;
  varying vec2 vPressSlope;

  float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  void main() {
    if (vAlpha <= 0.005) discard;

    vec2 uv = clamp(vDocUv, vec2(0.0005), vec2(0.9995));
    vec2 centerUv = clamp(vBrickCenterUv, vec2(0.001), vec2(0.999));

    vec3 keyLight = normalize(vec3(-0.42, 0.55, 0.88));
    vec3 rimLight = normalize(vec3(0.55, -0.45, 0.65));
    vec3 n = normalize(vNormal);

    // --- 3D ABS PLASTIC SIDE WALLS & HOLLOW UNDERSIDE (visible when bricks tumble or indent!) ---
    if (vPartType > 0.5 && vPartType < 1.5) {
      // Sample 5-tap average inside this 1x1 brick so sides match the brick's authentic ABS color
      vec2 stepUv = uTexelSize * 5.0;
      vec3 sideBase = texture2D(uBandTex, centerUv).rgb * 0.40;
      sideBase += texture2D(uBandTex, clamp(centerUv + vec2( stepUv.x, 0.0), 0.001, 0.999)).rgb * 0.15;
      sideBase += texture2D(uBandTex, clamp(centerUv + vec2(-stepUv.x, 0.0), 0.001, 0.999)).rgb * 0.15;
      sideBase += texture2D(uBandTex, clamp(centerUv + vec2(0.0,  stepUv.y), 0.001, 0.999)).rgb * 0.15;
      sideBase += texture2D(uBandTex, clamp(centerUv + vec2(0.0, -stepUv.y), 0.001, 0.999)).rgb * 0.15;

      float ndl = max(0.0, dot(n, keyLight));
      float ndlRim = max(0.0, dot(n, rimLight));
      vec3 sideCol = sideBase * (0.44 + 0.56 * ndl + 0.14 * ndlRim);

      // Molded hollow underside socket detail if brick tumbles past 90 degrees (aPartType == 1.3)
      if (vPartType > 1.15) {
        float boxDist = max(abs(vCellUv.x), abs(vCellUv.y));
        float innerCavity = 1.0 - smoothstep(0.32, 0.37, boxDist);
        float centerHole = 1.0 - smoothstep(0.16, 0.20, length(vCellUv));
        sideCol *= 1.0 - innerCavity * 0.36;
        sideCol *= 1.0 - centerHole * 0.25;
      }

      // Glossy molded ABS specular sheen along angled faces
      vec3 viewDir = vec3(0.0, 0.0, 1.0);
      vec3 halfVec = normalize(keyLight + viewDir);
      float spec = pow(max(0.0, dot(n, halfVec)), 26.0) * 0.28;
      sideCol += vec3(spec);
      gl_FragColor = vec4(clamp(sideCol, 0.0, 1.0), vAlpha);
      return;
    }

    // --- TOP FACE & STUD CAP (LIVE HTML-IN-CANVAS PAGE) ---
    vec3 pageCol = texture2D(uBandTex, uv).rgb;
    float baseLum = luma(pageCol);

    // Local typography / fine-detail edge detector:
    // Keeps every letter, price, and badge razor-sharp while rendering authentic
    // glossy 1x1 LEGO brick seams & circular studs across backgrounds, cards, and photos!
    vec2 d = uTexelSize * 1.65;
    float lL = luma(texture2D(uBandTex, clamp(uv - vec2(d.x, 0.0), 0.0005, 0.9995)).rgb);
    float lR = luma(texture2D(uBandTex, clamp(uv + vec2(d.x, 0.0), 0.0005, 0.9995)).rgb);
    float lU = luma(texture2D(uBandTex, clamp(uv - vec2(0.0, d.y), 0.0005, 0.9995)).rgb);
    float lD = luma(texture2D(uBandTex, clamp(uv + vec2(0.0, d.y), 0.0005, 0.9995)).rgb);
    float localContrast = abs(lR - lL) + abs(lD - lU) + abs(baseLum - 0.25 * (lL + lR + lU + lD)) * 2.2;

    // When snapped flat, strongly protect sharp letter strokes from seam/stud darkening;
    // when lifted into flight, restore full 3D plastic shading!
    float textProtect = mix(1.0, 0.18, smoothstep(0.055, 0.24, localContrast));
    float seamProtect = mix(1.0, 0.12, smoothstep(0.045, 0.20, localContrast));
    float relief = uReliefStrength * mix(textProtect, 1.35, smoothstep(0.02, 0.28, vP));
    float seamRelief = uReliefStrength * mix(seamProtect, 1.35, smoothstep(0.02, 0.28, vP));

    // Top-down 1x1 brick analytic stud & micro-bevel shading in brick-local space (vCellUv in [-0.5, 0.5]^2)
    vec2 cUv = vCellUv;
    float r = length(cUv);
    float edgeMax = max(abs(cUv.x), abs(cUv.y));
    vec2 light2D = normalize(vec2(-0.62, 0.78)); // Upper-left in +Y-up brick space

    // 1. Subtle 1x1 inter-brick micro-bevel & hairline seam
    float outerSeam = smoothstep(0.456, 0.495, edgeMax);
    float innerBevel = smoothstep(0.426, 0.470, edgeMax) * (1.0 - outerSeam);
    float bevelSign = clamp((-cUv.x + cUv.y) * 1.4, -1.0, 1.0);

    // 2. Classic top-down 1x1 LEGO circular stud (exact 0.302 radius proportion)
    float studR = 0.302;
    float studOuter = 1.0 - smoothstep(studR - 0.022, studR + 0.022, r);
    float studRimRing = exp(-pow((r - studR) / 0.024, 2.0));
    float studInnerCrown = exp(-pow((r - 0.245) / 0.028, 2.0));

    vec2 radDir = r > 0.001 ? cUv / r : vec2(0.0);
    float studDot = dot(radDir, light2D);

    // Soft cast crescent shadow on brick deck to bottom-right of stud
    vec2 studShadowUv = cUv - vec2(0.054, -0.064);
    float studDropShadow = (1.0 - smoothstep(studR - 0.025, studR + 0.058, length(studShadowUv))) * (1.0 - studOuter * 0.92);

    float darkSurfaceBoost = mix(1.58, 0.90, smoothstep(0.15, 0.85, baseLum));
    float lightSurfaceShadow = mix(0.65, 1.02, smoothstep(0.12, 0.85, baseLum));
    float whiteSeamSoften = mix(1.0, 0.56, smoothstep(0.76, 0.96, baseLum));

    vec3 col = pageCol;

    // Apply hairline 1x1 tile groove & edge bevel (softened over pure white & text strokes)
    col *= 1.0 - outerSeam * (0.125 * seamRelief * lightSurfaceShadow * whiteSeamSoften);
    col += vec3(0.072 * relief * darkSurfaceBoost) * innerBevel * max(0.0, bevelSign);
    col -= vec3(0.052 * seamRelief * lightSurfaceShadow * whiteSeamSoften) * innerBevel * max(0.0, -bevelSign);

    // Apply stud drop shadow on the 1x1 plate deck
    col *= 1.0 - studDropShadow * (0.095 * relief * lightSurfaceShadow);

    // Apply crisp circular stud rim lighting (top-left ABS highlight + bottom-right rim contour)
    float rimHighlight = max(0.0, studDot) * studRimRing;
    float rimShadow = max(0.0, -studDot) * studRimRing;
    col += vec3(0.115 * relief * darkSurfaceBoost) * rimHighlight;
    col -= vec3(0.088 * relief * lightSurfaceShadow) * rimShadow;

    // Gentle glossy specular sheen along top-left stud shoulder
    float studSpec = pow(max(0.0, studDot), 6.0) * studInnerCrown * (0.09 * relief * darkSurfaceBoost);
    col += vec3(studSpec);

    // Subtle lift of stud cap brightness for clean top-down depth cue
    col += vec3(0.020 * relief * darkSurfaceBoost) * studOuter * (0.45 + 0.55 * clamp((-cUv.x + cUv.y), -0.5, 0.5));

    // Rich 3D directional lighting on stud cylinder walls & tilted top faces during 3D flight
    if (vP > 0.01) {
      float ndl = max(0.0, dot(n, keyLight));
      float ndlRim = max(0.0, dot(n, rimLight));
      float isStudWall = (vPartType > 1.5 && vPartType < 2.5) ? 1.0 : 0.0;
      float flightLight = mix(0.62 + 0.44 * ndl + 0.10 * ndlRim, 0.48 + 0.58 * ndl + 0.14 * ndlRim, isStudWall);
      col *= mix(1.0, flightLight, smoothstep(0.0, 0.25, vP));

      vec3 halfVec = normalize(keyLight + vec3(0.0, 0.0, 1.0));
      float flightSpec = pow(max(0.0, dot(n, halfVec)), 28.0) * mix(0.24, 0.34, isStudWall) * smoothstep(0.04, 0.28, vP);
      col += vec3(flightSpec);
    }

    // Tactile circular cursor press/indent shading (recessed neighbor shadow + subtle dimple depth)
    if (vPress > 0.004 && vP < 0.06) {
      float pressClamped = clamp(vPress, 0.0, 1.45);
      // Gentle physical recess darkening (stronger on flat surfaces, attenuated on text glyphs)
      float indentTextSafe = mix(1.0, 0.42, smoothstep(0.06, 0.25, localContrast));
      col *= 1.0 - pressClamped * (0.075 * indentTextSafe * lightSurfaceShadow);

      // Neighbor-cast upper-left pocket shadow on the recessed brick perimeter
      float topLeftPocket = smoothstep(0.32, 0.495, -cUv.x) + smoothstep(0.32, 0.495, cUv.y);
      float botRightLip = smoothstep(0.35, 0.495, cUv.x) + smoothstep(0.35, 0.495, -cUv.y);
      col *= 1.0 - clamp(topLeftPocket, 0.0, 1.0) * pressClamped * (0.145 * indentTextSafe * lightSurfaceShadow);
      col += vec3(0.045 * darkSurfaceBoost) * clamp(botRightLip, 0.0, 1.0) * pressClamped * indentTextSafe;

      // Subtle directional lighting cue along the gentle dimple rim slope
      float slopeDot = dot(vPressSlope, light2D);
      col += vec3(slopeDot * 0.068 * indentTextSafe * darkSurfaceBoost);
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), vAlpha);
  }
`;

// ============================================================================
// 8. FLYING BRICK DROP SHADOW PASS ON GREEN BASEPLATE
// ============================================================================

const SHADOW_VERTEX_SHADER = /* glsl */ `
  attribute vec4 aBrickData;

  uniform float uBandRowStart;
  uniform float uViewportW;
  uniform float uViewportH;
  uniform float uBrickPx;
  uniform float uGapPx;
  uniform float uTransPx;
  uniform float uScrollY;
  uniform float uNumCols;
  uniform float uTopGate;
  uniform float uBottomGate;
  uniform float uBaseplateZ;

  varying float vShadowAlpha;

  ${LEGO_FLIGHT_CHUNK}

  void main() {
    float col = aBrickData.x;
    float localRow = aBrickData.y;
    float hashA = aBrickData.z;
    float hashB = aBrickData.w;
    float docRow = uBandRowStart + localRow;

    BrickMotion bm = evaluateBrickMotion(col, docRow, hashA, hashB);

    // Only draw projected shadows for bricks lifted above the green baseplate
    if (bm.p <= 0.01 || bm.alpha <= 0.005) {
      vShadowAlpha = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    float viewCols = uViewportW / uBrickPx;
    float viewRows = uViewportH / uBrickPx;
    float snappedScreenY = uGapPx + (docRow + 0.5) * uBrickPx - uScrollY;
    vec3 snappedCenter = vec3(
      -viewCols * 0.5 + col + 0.5,
      viewRows * 0.5 - snappedScreenY / uBrickPx,
      0.0
    );

    float lift = max(0.0, bm.offset.z);
    vec2 shadowShift = vec2(0.18, -0.22) * min(lift + 0.55, 5.2);
    float spread = 1.0 + min(lift, 5.0) * 0.07;

    vec3 worldPos = vec3(
      snappedCenter.x + bm.offset.x + shadowShift.x + position.x * spread,
      snappedCenter.y + bm.offset.y + shadowShift.y + position.y * spread,
      uBaseplateZ + 0.008
    );

    vShadowAlpha = bm.alpha * smoothstep(0.01, 0.14, bm.p) * (0.36 / (1.0 + lift * 0.11));
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const SHADOW_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying float vShadowAlpha;
  void main() {
    if (vShadowAlpha <= 0.004) discard;
    gl_FragColor = vec4(0.0, 0.16, 0.05, vShadowAlpha);
  }
`;

const shadowPlaneTemplate = new THREE.InstancedBufferGeometry();
const planeGeo = new THREE.PlaneGeometry(0.96, 0.96);
shadowPlaneTemplate.setAttribute('position', planeGeo.attributes.position);
shadowPlaneTemplate.setIndex(planeGeo.index);

// ============================================================================
// 9. NATIVE HTML-IN-CANVAS TEXTURE UPLOAD + IMAGE-ACCURATE FALLBACK RASTERIZER
// ============================================================================

function createPlaceholderTexture() {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

function getElementImageSize(targetCanvas, element) {
  if (typeof targetCanvas.captureElementImage === 'function') {
    try {
      const img = targetCanvas.captureElementImage(element);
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
  const w = Math.ceil((element.offsetWidth || viewportCssW) * dpr);
  const h = Math.ceil((element.offsetHeight || 600) * dpr);
  return w > 0 && h > 0 ? { width: w, height: h } : null;
}

function uploadBandToNativeGLTexture(slot) {
  const size = getElementImageSize(canvas, slot.element);
  if (!size) return false;
  const { width, height } = size;

  renderer.state.activeTexture(gl.TEXTURE0 + 7);
  renderer.state.bindTexture(gl.TEXTURE_2D, slot.nativeGLTex);

  if (slot.texWidth !== width || slot.texHeight !== height) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    slot.texWidth = width;
    slot.texHeight = height;
  }

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, slot.element, { width, height });

  const texProps = renderer.properties.get(slot.threeTex);
  texProps.__webglTexture = slot.nativeGLTex;
  texProps.__webglInit = true;

  renderer.state.bindTexture(gl.TEXTURE_2D, null);
  return true;
}

/**
 * High-fidelity Canvas2D fallback rasterizer used ONLY when native HTML-in-Canvas
 * (`texElementSubImage2D`) is unavailable. Reads exact CSS layout rectangles and
 * computed styles from the live DOM band and draws loaded <img> assets + text
 * at exact hit-target positions.
 */
function renderFallbackBandTexture(slot) {
  const el = slot.element;
  const cw = Math.max(320, Math.round(slot.cssW));
  const ch = Math.max(96, Math.round(slot.cssH));
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const pw = Math.round(cw * dpr);
  const ph = Math.round(ch * dpr);

  if (!slot.fallbackCanvas) {
    slot.fallbackCanvas = document.createElement('canvas');
    slot.fallbackTex = new THREE.CanvasTexture(slot.fallbackCanvas);
    slot.fallbackTex.flipY = false;
    slot.fallbackTex.colorSpace = THREE.SRGBColorSpace;
    slot.fallbackTex.minFilter = THREE.LinearFilter;
    slot.fallbackTex.magFilter = THREE.LinearFilter;
  }
  if (slot.fallbackCanvas.width !== pw || slot.fallbackCanvas.height !== ph) {
    slot.fallbackCanvas.width = pw;
    slot.fallbackCanvas.height = ph;
  }

  const ctx = slot.fallbackCanvas.getContext('2d');
  ctx.save();
  ctx.scale(dpr, dpr);

  const pRect = el.getBoundingClientRect();
  const rootStyle = getComputedStyle(el);
  ctx.fillStyle = rootStyle.backgroundColor || '#ffffff';
  ctx.fillRect(0, 0, cw, ch);

  const boxOf = (node) => {
    const r = node.getBoundingClientRect();
    return {
      x: r.left - pRect.left,
      y: r.top - pRect.top,
      w: r.width,
      h: r.height
    };
  };

  const drawRoundedRect = (x, y, w, h, radius) => {
    const r = Math.min(radius, w * 0.5, h * 0.5);
    ctx.beginPath();
    if (r > 0.5) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  };

  // 1. Background containers & cards in DOM order
  const surfaceSelectors = [
    '.promo-utility-bar',
    '.lego-site-header',
    '.lego-shipping-strip',
    '.hero-stage',
    '.quicklinks-yellow-zone',
    '.perfect-set-zone',
    '.insiders-banner-wrap',
    '.seo-welcome-zone',
    '.hero-code-chip',
    '.hero-tier-card',
    '.promo-utility-badge',
    '.lego-search-box',
    '.lego-action-pill',
    '.lego-icon-action',
    '.lego-bag-btn',
    '.lego-nav-christmas',
    '.tab-pill-group',
    '.tab-pill.is-active',
    '.filter-note',
    '.clear-filter-btn',
    '.carousel-arrow-btn',
    '.product-card',
    '.product-badge',
    '.wishlist-heart-btn',
    '.product-img-btn',
    '.product-cta-btn',
    '.category-img-wrap',
    '.choice-card',
    '.moment-card',
    '.discover-card',
    '.insiders-perk-card',
    '.footer-region-pill',
    '.newsletter-input',
    '.newsletter-submit-btn',
    '.social-dot',
    '.section-meta-tag',
    '.lego-btn'
  ].join(', ');

  el.querySelectorAll(surfaceSelectors).forEach((node) => {
    if (node.closest('[hidden]') || node.hasAttribute('hidden')) return;
    const cs = getComputedStyle(node);
    if (cs.visibility === 'hidden' || cs.display === 'none') return;
    const b = boxOf(node);
    if (b.w <= 0 || b.h <= 0) return;

    const rad = parseFloat(cs.borderTopLeftRadius) || 0;
    const bg = cs.backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
      ctx.fillStyle = bg;
      drawRoundedRect(b.x, b.y, b.w, b.h, rad);
      ctx.fill();
    }
    const bw = parseFloat(cs.borderTopWidth) || 0;
    if (bw > 0 && cs.borderTopColor && cs.borderTopColor !== 'rgba(0, 0, 0, 0)') {
      ctx.strokeStyle = cs.borderTopColor;
      ctx.lineWidth = bw;
      drawRoundedRect(b.x + bw * 0.5, b.y + bw * 0.5, b.w - bw, b.h - bw, rad);
      ctx.stroke();
    }
  });

  // Yellow diagonal divider inside Band 1
  const divider = el.querySelector('.yellow-brick-divider');
  if (divider) {
    const b = boxOf(divider);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#ffd502';
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x + b.w, b.y);
    ctx.lineTo(b.x, b.y + b.h);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Loaded images (preserving object-fit cover/contain & rounded corners)
  el.querySelectorAll('img').forEach((img) => {
    if (!img.complete || img.naturalWidth === 0) return;
    if (img.closest('[hidden]')) return;
    const b = boxOf(img);
    if (b.w <= 1 || b.h <= 1) return;
    const cs = getComputedStyle(img);
    const fit = cs.objectFit || 'fill';
    const rad = parseFloat(cs.borderTopLeftRadius) || 0;

    ctx.save();
    if (cs.opacity && parseFloat(cs.opacity) < 1) {
      ctx.globalAlpha = parseFloat(cs.opacity);
    }
    if (rad > 0.5) {
      drawRoundedRect(b.x, b.y, b.w, b.h, rad);
      ctx.clip();
    } else {
      ctx.beginPath();
      ctx.rect(b.x, b.y, b.w, b.h);
      ctx.clip();
    }

    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (fit === 'contain') {
      const s = Math.min(b.w / iw, b.h / ih);
      const dw = iw * s;
      const dh = ih * s;
      ctx.drawImage(img, b.x + (b.w - dw) * 0.5, b.y + (b.h - dh) * 0.5, dw, dh);
    } else if (fit === 'cover') {
      const s = Math.max(b.w / iw, b.h / ih);
      const dw = iw * s;
      const dh = ih * s;
      ctx.drawImage(img, b.x + (b.w - dw) * 0.5, b.y + (b.h - dh) * 0.5, dw, dh);
    } else {
      ctx.drawImage(img, b.x, b.y, b.w, b.h);
    }
    ctx.restore();
  });

  // 3. Crisp text via live DOM text nodes (uses exact Range rects so line-wrapping is 100% browser-accurate!)
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let tNode = walker.nextNode();
  while (tNode) {
    const raw = tNode.nodeValue;
    if (raw && raw.trim().length > 0) {
      const parent = tNode.parentElement;
      if (parent && !parent.closest('[hidden]')) {
        const cs = getComputedStyle(parent);
        if (cs.visibility !== 'hidden' && cs.display !== 'none') {
          range.selectNodeContents(tNode);
          const rects = range.getClientRects();
          if (rects.length > 0) {
            const fontSize = parseFloat(cs.fontSize) || 14;
            const fontWeight = cs.fontWeight || '500';
            ctx.fillStyle = cs.color || '#141414';
            ctx.font = `${fontWeight} ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'left';

            if (rects.length === 1) {
              const r = rects[0];
              const txt = raw.replace(/\s+/g, ' ').trim();
              ctx.fillText(txt, r.left - pRect.left, r.top - pRect.top + r.height * 0.52);
            } else {
              // Multi-line wrapped text node: word-wrap cleanly inside parent box
              const pb = boxOf(parent);
              const lineH = parseFloat(cs.lineHeight) || fontSize * 1.35;
              const words = raw.replace(/\s+/g, ' ').trim().split(' ');
              let line = '';
              let cy = rects[0].top - pRect.top + rects[0].height * 0.52;
              const startX = pb.x;
              const maxW = Math.max(40, pb.w + 4);
              for (const w of words) {
                const test = line ? `${line} ${w}` : w;
                if (ctx.measureText(test).width > maxW && line) {
                  ctx.fillText(line, startX, cy);
                  line = w;
                  cy += lineH;
                } else {
                  line = test;
                }
              }
              if (line) ctx.fillText(line, startX, cy);
            }
          }
        }
      }
    }
    tNode = walker.nextNode();
  }

  // Input placeholders / values inside bands
  el.querySelectorAll('input').forEach((inp) => {
    const b = boxOf(inp);
    const val = inp.value || inp.placeholder || '';
    if (!val) return;
    ctx.fillStyle = inp.value ? '#141414' : '#777777';
    ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(val, b.x + 10, b.y + b.h * 0.52, b.w - 16);
  });

  ctx.restore();
  slot.texWidth = pw;
  slot.texHeight = ph;
  slot.fallbackTex.needsUpdate = true;
  slot.materialUniform.value = slot.fallbackTex;
}

// ============================================================================
// 10. BAND RECORDS & INSTANCED 1x1 BRICK MESH BUILDER
// ============================================================================

function deterministicHash(col, row, seedOffset) {
  const x = Math.sin(col * 127.1 + row * 311.7 + seedOffset * 74.7) * 43758.5453123;
  return x - Math.floor(x);
}

const bandRecords = allBandElements.map((bandEl, idx) => {
  const threeTex = new THREE.Texture();
  const placeholderTex = createPlaceholderTexture();

  const brickMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    depthTest: true,
    uniforms: {
      uBandTex: { value: supportsNativeHIC ? threeTex : placeholderTex },
      uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
      uBandRowStart: { value: 0.0 },
      uBandCssW: { value: 1280.0 },
      uBandCssH: { value: 720.0 },
      uViewportW: { value: 1280.0 },
      uViewportH: { value: 800.0 },
      uBrickPx: { value: BRICK_PX },
      uGapPx: { value: 36.0 },
      uTransPx: { value: 144.0 },
      uScrollY: { value: 0.0 },
      uNumCols: { value: 54.0 },
      uTopGate: { value: 0.0 },
      uBottomGate: { value: 1.0 },
      uReliefStrength: { value: RELIEF_PRESETS[0].value },
      uPointerWorld: { value: new THREE.Vector2(0, 0) },
      uPointerActive: { value: 0.0 },
      uPointerDown: { value: 0.0 }
    },
    vertexShader: BRICK_VERTEX_SHADER,
    fragmentShader: BRICK_FRAGMENT_SHADER
  });

  const shadowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    uniforms: {
      uBandRowStart: { value: 0.0 },
      uViewportW: { value: 1280.0 },
      uViewportH: { value: 800.0 },
      uBrickPx: { value: BRICK_PX },
      uGapPx: { value: 36.0 },
      uTransPx: { value: 144.0 },
      uScrollY: { value: 0.0 },
      uNumCols: { value: 54.0 },
      uTopGate: { value: 0.0 },
      uBottomGate: { value: 1.0 },
      uBaseplateZ: { value: -BRICK_HEIGHT_WORLD }
    },
    vertexShader: SHADOW_VERTEX_SHADER,
    fragmentShader: SHADOW_FRAGMENT_SHADER
  });

  const brickGeo = baseBrickTemplate.clone();
  const shadowGeo = shadowPlaneTemplate.clone();

  const brickMesh = new THREE.Mesh(brickGeo, brickMat);
  brickMesh.frustumCulled = false;
  brickMesh.renderOrder = 2;
  scene.add(brickMesh);

  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.frustumCulled = false;
  shadowMesh.renderOrder = 1;
  scene.add(shadowMesh);

  return {
    index: idx,
    element: bandEl,
    brickMesh,
    shadowMesh,
    brickGeo,
    shadowGeo,
    brickMat,
    shadowMat,
    docTopPx: 0,
    docBottomPx: 0,
    rowStart: 0,
    rowCount: 0,
    builtCols: 0,
    builtRows: 0,
    lastSyncVisible: null,
    lastSyncTopY: NaN,
    slot: {
      element: bandEl,
      nativeGLTex: supportsNativeHIC ? gl.createTexture() : null,
      threeTex,
      materialUniform: brickMat.uniforms.uBandTex,
      texWidth: 0,
      texHeight: 0,
      cssW: 1280,
      cssH: 720,
      dirty: true,
      fallbackCanvas: null,
      fallbackTex: null
    }
  };
});

let totalDocPx = 5000;
let maxScrollPx = 4200;

function rebuildBandInstances(rec, cols, rows) {
  if (rec.builtCols === cols && rec.builtRows === rows) return;
  rec.builtCols = cols;
  rec.builtRows = rows;

  const count = cols * rows;
  const data = new Float32Array(count * 4);
  let ptr = 0;
  for (let r = 0; r < rows; r++) {
    const absRow = rec.rowStart + r;
    for (let c = 0; c < cols; c++) {
      data[ptr++] = c;
      data[ptr++] = r;
      data[ptr++] = deterministicHash(c, absRow, 1.37);
      data[ptr++] = deterministicHash(c, absRow, 9.83);
    }
  }

  const attr = new THREE.InstancedBufferAttribute(data, 4);
  rec.brickGeo.setAttribute('aBrickData', attr);
  rec.brickGeo.instanceCount = count;

  rec.shadowGeo.setAttribute('aBrickData', attr);
  rec.shadowGeo.instanceCount = count;
}

function measureAndLayoutBands() {
  let cursorPx = 0;
  bandRecords.forEach((rec) => {
    const el = rec.element;
    el.style.width = `${viewportCssW}px`;
    el.style.height = 'auto';
    const rawH = Math.max(BRICK_PX * 8, el.scrollHeight || el.offsetHeight || 480);
    // Snap every band's height to an exact integer multiple of BRICK_PX so zero seams exist between bands!
    const snappedH = Math.ceil(rawH / BRICK_PX) * BRICK_PX;
    el.style.height = `${snappedH}px`;

    const rowCount = Math.round(snappedH / BRICK_PX);
    rec.docTopPx = cursorPx;
    rec.docBottomPx = cursorPx + snappedH;
    rec.rowStart = Math.round(cursorPx / BRICK_PX);
    rec.rowCount = rowCount;

    rec.slot.cssW = viewportCssW;
    rec.slot.cssH = snappedH;
    rec.slot.dirty = true;

    rec.brickMat.uniforms.uBandRowStart.value = rec.rowStart;
    rec.brickMat.uniforms.uBandCssW.value = viewportCssW;
    rec.brickMat.uniforms.uBandCssH.value = snappedH;
    rec.brickMat.uniforms.uTexelSize.value.set(1 / viewportCssW, 1 / snappedH);
    rec.shadowMat.uniforms.uBandRowStart.value = rec.rowStart;

    rebuildBandInstances(rec, numCols, rowCount);
    cursorPx += snappedH;
  });

  totalDocPx = cursorPx;
  const visibleContentH = Math.max(BRICK_PX * 6, viewportCssH - 2 * gapPx);
  maxScrollPx = Math.max(0, totalDocPx - visibleContentH);
  if (scrollSpacer) {
    scrollSpacer.style.height = `${Math.ceil(viewportCssH + maxScrollPx)}px`;
  }
  updateBaseplateScale();
}

// ============================================================================
// 11. HTML-IN-CANVAS HIT-TESTING GEOMETRY SYNC (DPR-SAFE CSS-PIXEL MATRIX)
// ============================================================================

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

function syncBandHitGeometry(rec, screenTopY, isVisible) {
  const el = rec.element;
  if (!isVisible) {
    if (rec.lastSyncVisible !== false) {
      parkElementOffscreen(el);
      rec.lastSyncVisible = false;
      rec.lastSyncTopY = NaN;
    }
    return;
  }

  if (rec.lastSyncVisible !== true) {
    el.removeAttribute('inert');
    el.style.pointerEvents = 'auto';
    rec.lastSyncVisible = true;
  }

  if (Number.isFinite(rec.lastSyncTopY) && Math.abs(rec.lastSyncTopY - screenTopY) < 0.05) {
    return;
  }
  rec.lastSyncTopY = screenTopY;

  // Exact 1:1 CSS-pixel affine translation matching the Z=0 constructed LEGO plane
  const m = new DOMMatrix();
  m.a = 1;
  m.b = 0;
  m.c = 0;
  m.d = 1;
  m.e = 0;
  m.f = screenTopY;

  if (supportsNativeHIC && typeof canvas.updateElementGeometry === 'function') {
    if (el.style.transform) el.style.transform = '';
    try {
      canvas.updateElementGeometry(el, { canvasTransform: m });
    } catch (_err) {
      // Ignore
    }
  } else {
    el.style.transform = m.toString();
  }
}

// ============================================================================
// 12. INTERACTIVE LEGO.COM STOREFRONT LOGIC (CAROUSEL, BAG, WISHLIST, SEARCH)
// ============================================================================

let activeTab = 'featured';
let activeFilter = null; // { label, predicate }
let carouselPage = 0;

const shoppingBag = new Map(); // id -> { set, qty }
const wishlistIds = new Set();
const recentlyAddedIds = new Set();

function markBandDirty(bandIdx = -1) {
  if (bandIdx >= 0 && bandRecords[bandIdx]) {
    bandRecords[bandIdx].slot.dirty = true;
  } else {
    bandRecords.forEach((r) => {
      r.slot.dirty = true;
    });
  }
  if (typeof canvas.requestPaint === 'function') {
    try {
      canvas.requestPaint();
    } catch (_err) {
      // Ignore
    }
  }
}

function getFilteredSets() {
  const baseList = activeTab === 'popular' ? POPULAR_SETS : FEATURED_SETS;
  if (!activeFilter) return baseList;
  const combined = [...FEATURED_SETS, ...POPULAR_SETS];
  const unique = [];
  const seen = new Set();
  for (const s of combined) {
    if (!seen.has(s.id) && activeFilter.predicate(s)) {
      seen.add(s.id);
      unique.push(s);
    }
  }
  return unique;
}

function renderProductCarousel() {
  if (!productCarouselGrid) return;
  const list = getFilteredSets();
  const totalPages = Math.max(1, Math.ceil(list.length / CARDS_PER_PAGE));
  carouselPage = ((carouselPage % totalPages) + totalPages) % totalPages;

  const start = carouselPage * CARDS_PER_PAGE;
  const slice = list.slice(start, start + CARDS_PER_PAGE);

  if (carouselPageLabel) {
    if (list.length === 0) {
      carouselPageLabel.textContent = '0 sets found';
    } else {
      carouselPageLabel.textContent = `${start + 1}–${Math.min(list.length, start + CARDS_PER_PAGE)} of ${list.length}`;
    }
  }

  if (carouselFilterNote && clearFilterBtn) {
    if (activeFilter) {
      carouselFilterNote.textContent = `Filter: ${activeFilter.label} (${list.length})`;
      carouselFilterNote.removeAttribute('hidden');
      clearFilterBtn.removeAttribute('hidden');
    } else {
      carouselFilterNote.setAttribute('hidden', '');
      clearFilterBtn.setAttribute('hidden', '');
    }
  }

  productCarouselGrid.textContent = '';

  if (slice.length === 0) {
    const empty = document.createElement('p');
    empty.style.gridColumn = '1 / -1';
    empty.style.padding = '36px 0';
    empty.style.fontWeight = '700';
    empty.textContent = 'No LEGO® sets matched that search. Click "Clear filter" to browse all sets.';
    productCarouselGrid.appendChild(empty);
    markBandDirty(1);
    return;
  }

  slice.forEach((set) => {
    const card = document.createElement('article');
    card.className = 'product-card';

    // Top badge + wishlist heart
    const topRow = document.createElement('div');
    topRow.className = 'product-card-top';

    const badge = document.createElement('span');
    if (set.badge) {
      const cls = set.badge.toLowerCase();
      badge.className = `product-badge badge-${cls}`;
      badge.textContent = set.badge;
    } else {
      badge.className = 'product-badge badge-empty';
      badge.textContent = 'Set';
    }
    topRow.appendChild(badge);

    const heartBtn = document.createElement('button');
    heartBtn.type = 'button';
    const wished = wishlistIds.has(set.id);
    heartBtn.className = wished ? 'wishlist-heart-btn is-wished' : 'wishlist-heart-btn';
    heartBtn.setAttribute('aria-label', wished ? `Remove ${set.title} from Wish List` : `Add ${set.title} to Wish List`);
    heartBtn.textContent = wished ? '♥' : '♡';
    heartBtn.addEventListener('click', () => toggleWishlist(set.id));
    topRow.appendChild(heartBtn);
    card.appendChild(topRow);

    // Product image
    const imgBtn = document.createElement('button');
    imgBtn.type = 'button';
    imgBtn.className = 'product-img-btn';
    imgBtn.setAttribute('aria-label', `View details for ${set.title}`);
    const img = document.createElement('img');
    img.src = set.img;
    img.alt = set.title;
    img.addEventListener('load', () => markBandDirty(1));
    imgBtn.appendChild(img);
    imgBtn.addEventListener('click', () => openProductDialog(set));
    card.appendChild(imgBtn);

    // Specs (Age, Pieces, Rating)
    const specs = document.createElement('div');
    specs.className = 'product-specs-row';
    const ageSpan = document.createElement('span');
    ageSpan.textContent = set.age;
    const pcsSpan = document.createElement('span');
    pcsSpan.textContent = `${set.pieces.toLocaleString('en-US')} pcs`;
    const ratingSpan = document.createElement('span');
    ratingSpan.className = 'product-rating';
    const starSpan = document.createElement('span');
    starSpan.className = 'star';
    starSpan.textContent = '★ ';
    ratingSpan.appendChild(starSpan);
    ratingSpan.appendChild(document.createTextNode(set.rating.toFixed(1)));
    specs.append(ageSpan, pcsSpan, ratingSpan);
    card.appendChild(specs);

    // Title
    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'product-title-btn';
    titleBtn.textContent = set.title;
    titleBtn.addEventListener('click', () => openProductDialog(set));
    card.appendChild(titleBtn);

    // Price row
    const priceRow = document.createElement('div');
    priceRow.className = 'product-price-row';
    const priceEl = document.createElement('span');
    priceEl.className = set.oldPrice ? 'product-price is-sale' : 'product-price';
    priceEl.textContent = formatEur(set.price);
    priceRow.appendChild(priceEl);
    if (set.oldPrice) {
      const oldEl = document.createElement('span');
      oldEl.className = 'product-old-price';
      oldEl.textContent = formatEur(set.oldPrice);
      priceRow.appendChild(oldEl);
    }
    card.appendChild(priceRow);

    // CTA button
    const ctaBtn = document.createElement('button');
    ctaBtn.type = 'button';
    const isAdded = recentlyAddedIds.has(set.id);
    const ctaKind = set.cta === 'Back order' ? 'cta-backorder' : set.cta === 'Pre-order' ? 'cta-preorder' : '';
    ctaBtn.className = `product-cta-btn ${ctaKind} ${isAdded ? 'is-added' : ''}`.trim();
    ctaBtn.textContent = isAdded ? 'Added to Bag ✓' : set.cta;
    ctaBtn.addEventListener('click', () => addToBag(set));
    card.appendChild(ctaBtn);

    productCarouselGrid.appendChild(card);
  });

  markBandDirty(1);
}

function updateBagCounters() {
  let totalQty = 0;
  shoppingBag.forEach((entry) => {
    totalQty += entry.qty;
  });
  if (headerBagCount) headerBagCount.textContent = String(totalQty);
  if (hudBagCount) hudBagCount.textContent = String(totalQty);
  if (headerWishlistCount) headerWishlistCount.textContent = String(wishlistIds.size);
  markBandDirty(0);
}

function addToBag(set) {
  const existing = shoppingBag.get(set.id);
  if (existing) {
    existing.qty += 1;
  } else {
    shoppingBag.set(set.id, { set, qty: 1 });
  }
  recentlyAddedIds.add(set.id);
  updateBagCounters();
  renderProductCarousel();
  playLegoBrickClick(0.6);
  showToast(`Added "${set.title}" (#${set.id}) to My Bag!`);
  setTimeout(() => {
    recentlyAddedIds.delete(set.id);
    renderProductCarousel();
  }, 1400);
}

function toggleWishlist(id) {
  const set = ALL_SETS_MAP.get(id);
  if (!set) return;
  if (wishlistIds.has(id)) {
    wishlistIds.delete(id);
    showToast(`Removed "${set.title}" from Wish List`);
  } else {
    wishlistIds.add(id);
    showToast(`Saved "${set.title}" to Wish List ♥`);
  }
  playLegoBrickClick(0.2);
  updateBagCounters();
  renderProductCarousel();
}

function scrollToBand(bandIdx) {
  const rec = bandRecords[bandIdx];
  if (!rec) return;
  const targetY = Math.max(0, Math.min(maxScrollPx, rec.docTopPx));
  window.scrollTo({ top: targetY, behavior: 'smooth' });
}

function applyCategoryFilter(filterKey) {
  if (filterKey === 'popular') {
    activeTab = 'popular';
    activeFilter = null;
    syncTabButtons();
  } else if (filterKey === 'all' || filterKey === 'All sets') {
    activeFilter = null;
  } else if (filterKey === 'under120') {
    activeFilter = { label: 'Under 120 €', predicate: (s) => s.price < 120 };
  } else if (filterKey === 'Christmas Gifts' || filterKey === 'Christmas' || filterKey === 'Holiday') {
    activeFilter = { label: 'Holiday & Christmas', predicate: (s) => s.tags.includes('Holiday') || s.tags.includes('Christmas') };
  } else if (filterKey === 'Stocking fillers') {
    activeFilter = { label: 'Stocking fillers (< 80 €)', predicate: (s) => s.price < 80 };
  } else {
    activeFilter = {
      label: filterKey,
      predicate: (s) =>
        s.tags.includes(filterKey) ||
        s.age === filterKey ||
        s.badge === filterKey ||
        s.title.toLowerCase().includes(filterKey.toLowerCase())
    };
  }
  carouselPage = 0;
  renderProductCarousel();
  scrollToBand(1);
}

function syncTabButtons() {
  document.querySelectorAll('.tab-pill').forEach((btn) => {
    const active = btn.dataset.tab === activeTab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
}

// Wire carousel tabs & arrows
document.querySelectorAll('.tab-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeTab = btn.dataset.tab === 'popular' ? 'popular' : 'featured';
    activeFilter = null;
    carouselPage = 0;
    syncTabButtons();
    renderProductCarousel();
    playLegoBrickClick(0.1);
  });
});

document.getElementById('carousel-prev-btn')?.addEventListener('click', () => {
  carouselPage -= 1;
  renderProductCarousel();
  playLegoBrickClick(-0.2);
});

document.getElementById('carousel-next-btn')?.addEventListener('click', () => {
  carouselPage += 1;
  renderProductCarousel();
  playLegoBrickClick(0.2);
});

clearFilterBtn?.addEventListener('click', () => {
  activeFilter = null;
  carouselPage = 0;
  const searchInp = document.getElementById('lego-search-input');
  if (searchInp) searchInp.value = '';
  renderProductCarousel();
  markBandDirty(0);
});

// Wire Search form inside Band 0
const searchForm = document.getElementById('lego-search-form');
const searchInput = document.getElementById('lego-search-input');
searchForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const q = (searchInput?.value || '').trim();
  if (!q) {
    activeFilter = null;
  } else {
    const ql = q.toLowerCase();
    activeFilter = {
      label: `"${q}"`,
      predicate: (s) =>
        s.title.toLowerCase().includes(ql) ||
        s.id.includes(ql) ||
        s.tags.some((t) => t.toLowerCase().includes(ql))
    };
  }
  carouselPage = 0;
  renderProductCarousel();
  scrollToBand(1);
});

searchInput?.addEventListener('input', () => {
  markBandDirty(0);
});

// Wire Promo bar dismiss
document.getElementById('promo-dismiss-btn')?.addEventListener('click', () => {
  const bar = document.getElementById('promo-utility-bar');
  if (bar) {
    bar.setAttribute('hidden', '');
    measureAndLayoutBands();
    markBandDirty();
  }
});

// Wire band scroll buttons, quicklinks, category jumps & toast links
document.querySelectorAll('[data-scroll-band]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    const filterTag = btn.dataset.filterTag;
    if (filterTag) {
      applyCategoryFilter(filterTag);
      return;
    }
    scrollToBand(Number(btn.dataset.scrollBand || 0));
  });
});

document.querySelectorAll('[data-quick-action]').forEach((btn) => {
  btn.addEventListener('click', () => {
    applyCategoryFilter(btn.dataset.quickAction || 'all');
  });
});

document.querySelectorAll('[data-category-jump]').forEach((btn) => {
  btn.addEventListener('click', () => {
    applyCategoryFilter(btn.dataset.categoryJump || 'all');
  });
});

document.querySelectorAll('[data-info-toast]').forEach((btn) => {
  btn.addEventListener('click', () => {
    showToast(btn.dataset.infoToast || 'Official LEGO® Shop DE');
  });
});

// Wire Footer Newsletter form inside Band 6
const newsletterForm = document.getElementById('footer-newsletter-form');
const newsletterInput = document.getElementById('footer-email-input');
const newsletterStatus = document.getElementById('footer-newsletter-status');
newsletterInput?.addEventListener('input', () => markBandDirty(6));
newsletterForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const email = (newsletterInput?.value || '').trim();
  if (!email) return;
  if (newsletterStatus) {
    newsletterStatus.textContent = `✓ Subscribed ${email} to LEGO® digital updates!`;
    newsletterStatus.removeAttribute('hidden');
  }
  if (newsletterInput) newsletterInput.value = '';
  measureAndLayoutBands();
  markBandDirty(6);
  showToast('Subscribed to LEGO® digital marketing emails!');
});

// ============================================================================
// 13. DIALOGS (MY BAG, WISH LIST, PRODUCT QUICK-VIEW, INSIDERS SIGN UP)
// ============================================================================

const bagDialog = document.getElementById('bag-dialog');
const bagItemsList = document.getElementById('bag-items-list');
const bagSubtotalEl = document.getElementById('bag-subtotal');
const bagDiscountRow = document.getElementById('bag-discount-row');
const bagDiscountEl = document.getElementById('bag-discount');
const bagTotalEl = document.getElementById('bag-total');

const wishlistDialog = document.getElementById('wishlist-dialog');
const wishlistItemsList = document.getElementById('wishlist-items-list');

const productDialog = document.getElementById('product-dialog');
const productDialogTitle = document.getElementById('product-dialog-title');
const productDialogBody = document.getElementById('product-dialog-body');

const signupDialog = document.getElementById('signup-dialog');
const signupForm = document.getElementById('signup-dialog-form');
const signupStatus = document.getElementById('signup-dialog-status');

function renderBagDialog() {
  if (!bagItemsList) return;
  bagItemsList.textContent = '';

  if (shoppingBag.size === 0) {
    const empty = document.createElement('p');
    empty.className = 'bag-empty';
    empty.textContent = 'Your LEGO® Bag is currently empty. Add sets from "Find the perfect set" to test code SAVEMORE26!';
    bagItemsList.appendChild(empty);
  }

  let subtotal = 0;
  shoppingBag.forEach(({ set, qty }) => {
    subtotal += set.price * qty;
    const row = document.createElement('div');
    row.className = 'bag-item-row';

    const img = document.createElement('img');
    img.src = set.img;
    img.alt = set.title;

    const info = document.createElement('div');
    info.className = 'bag-item-info';
    const title = document.createElement('strong');
    title.textContent = `${set.title} (#${set.id})`;
    const meta = document.createElement('span');
    meta.textContent = `Qty ${qty} × ${formatEur(set.price)} • ${set.pieces.toLocaleString('en-US')} pcs`;
    info.append(title, meta);

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'lego-btn lego-btn-secondary';
    rmBtn.textContent = 'Remove';
    rmBtn.addEventListener('click', () => {
      shoppingBag.delete(set.id);
      updateBagCounters();
      renderBagDialog();
    });

    row.append(img, info, rmBtn);
    bagItemsList.appendChild(row);
  });

  const discount = subtotal >= 300 ? 50 : subtotal >= 200 ? 30 : 0;
  const total = Math.max(0, subtotal - discount);

  if (bagSubtotalEl) bagSubtotalEl.textContent = formatEur(subtotal);
  if (bagDiscountRow && bagDiscountEl) {
    if (discount > 0) {
      bagDiscountRow.removeAttribute('hidden');
      bagDiscountEl.textContent = `−${formatEur(discount)}`;
    } else {
      bagDiscountRow.setAttribute('hidden', '');
    }
  }
  if (bagTotalEl) bagTotalEl.textContent = formatEur(total);
}

function renderWishlistDialog() {
  if (!wishlistItemsList) return;
  wishlistItemsList.textContent = '';

  if (wishlistIds.size === 0) {
    const empty = document.createElement('p');
    empty.className = 'bag-empty';
    empty.textContent = 'Your Wish List is empty. Click the ♡ button on any LEGO® set to save it here.';
    wishlistItemsList.appendChild(empty);
    return;
  }

  wishlistIds.forEach((id) => {
    const set = ALL_SETS_MAP.get(id);
    if (!set) return;
    const row = document.createElement('div');
    row.className = 'bag-item-row';

    const img = document.createElement('img');
    img.src = set.img;
    img.alt = set.title;

    const info = document.createElement('div');
    info.className = 'bag-item-info';
    const title = document.createElement('strong');
    title.textContent = set.title;
    const meta = document.createElement('span');
    meta.textContent = `#${set.id} • ${set.age} • ${formatEur(set.price)}`;
    info.append(title, meta);

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'lego-btn lego-btn-orange';
    addBtn.textContent = 'Add to Bag';
    addBtn.addEventListener('click', () => {
      addToBag(set);
      wishlistDialog?.close();
    });

    row.append(img, info, addBtn);
    wishlistItemsList.appendChild(row);
  });
}

function openProductDialog(set) {
  if (!productDialog || !productDialogTitle || !productDialogBody) return;
  productDialogTitle.textContent = `${set.title} (#${set.id})`;
  productDialogBody.textContent = '';

  const img = document.createElement('img');
  img.src = set.img;
  img.alt = set.title;
  img.className = 'product-detail-img';

  const copy = document.createElement('div');
  copy.className = 'product-detail-copy';

  const specs = document.createElement('p');
  specs.style.fontWeight = '700';
  specs.textContent = `Age ${set.age} • ${set.pieces.toLocaleString('en-US')} pieces • ★ ${set.rating.toFixed(1)}`;
  copy.appendChild(specs);

  const price = document.createElement('p');
  price.style.fontSize = '1.35rem';
  price.style.fontWeight = '900';
  price.textContent = formatEur(set.price);
  copy.appendChild(price);

  if (set.note) {
    const note = document.createElement('p');
    note.style.fontSize = '0.86rem';
    note.style.color = '#006db7';
    note.textContent = set.note;
    copy.appendChild(note);
  }

  const actions = document.createElement('div');
  actions.className = 'dialog-actions';
  actions.style.justifyContent = 'flex-start';

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'lego-btn lego-btn-orange';
  addBtn.textContent = set.cta;
  addBtn.addEventListener('click', () => {
    addToBag(set);
    productDialog.close();
  });

  const wishBtn = document.createElement('button');
  wishBtn.type = 'button';
  wishBtn.className = 'lego-btn lego-btn-secondary';
  wishBtn.textContent = wishlistIds.has(set.id) ? 'Saved ♥' : 'Save ♡';
  wishBtn.addEventListener('click', () => {
    toggleWishlist(set.id);
    wishBtn.textContent = wishlistIds.has(set.id) ? 'Saved ♥' : 'Save ♡';
  });

  actions.append(addBtn, wishBtn);
  copy.appendChild(actions);
  productDialogBody.append(img, copy);
  productDialog.showModal();
}

document.querySelectorAll('[data-open-dialog]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const which = btn.dataset.openDialog;
    if (which === 'bag') {
      renderBagDialog();
      bagDialog?.showModal();
    } else if (which === 'wishlist') {
      renderWishlistDialog();
      wishlistDialog?.showModal();
    } else if (which === 'signup') {
      if (signupStatus) signupStatus.setAttribute('hidden', '');
      signupDialog?.showModal();
    }
  });
});

document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
  btn.addEventListener('click', () => {
    btn.closest('dialog')?.close();
  });
});

document.getElementById('bag-clear-btn')?.addEventListener('click', () => {
  shoppingBag.clear();
  updateBagCounters();
  renderBagDialog();
});

document.getElementById('bag-checkout-btn')?.addEventListener('click', () => {
  if (shoppingBag.size === 0) {
    showToast('Add a LEGO® set to your bag first!');
    return;
  }
  bagDialog?.close();
  showToast('Demo Checkout Ready — SAVEMORE26 applied!');
});

signupForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(signupForm);
  const name = String(fd.get('builder_name') || 'Builder').trim();
  if (signupStatus) {
    signupStatus.textContent = `✓ Welcome to LEGO® Insiders, ${name}! (Demo preview)`;
    signupStatus.removeAttribute('hidden');
  }
  playLegoBrickClick(0.5);
});

// HUD Controls on the Top Green Baseplate
reliefToggleBtn?.addEventListener('click', () => {
  reliefIdx = (reliefIdx + 1) % RELIEF_PRESETS.length;
  const preset = RELIEF_PRESETS[reliefIdx];
  if (reliefLabel) reliefLabel.textContent = preset.name;
  bandRecords.forEach((rec) => {
    rec.brickMat.uniforms.uReliefStrength.value = preset.value;
  });
  playLegoBrickClick(0.3);
});

soundToggleBtn?.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundToggleBtn.setAttribute('aria-pressed', String(soundEnabled));
  if (soundLabel) soundLabel.textContent = soundEnabled ? 'On' : 'Off';
  if (soundEnabled) playLegoBrickClick(0.4);
});

// Repaint on focus/selection/image load inside drawable bands
allBandElements.forEach((bandEl, idx) => {
  ['focusin', 'focusout', 'click'].forEach((evt) => {
    bandEl.addEventListener(evt, () => markBandDirty(idx));
  });
  bandEl.querySelectorAll('img').forEach((img) => {
    if (!img.complete) {
      img.addEventListener('load', () => {
        measureAndLayoutBands();
        markBandDirty(idx);
      });
    }
  });
});

document.addEventListener('selectionchange', () => markBandDirty());

// ============================================================================
// 14. POINTER TRACKING, RESIZE OBSERVER & CONTINUOUS SCROLL ENGINE
// ============================================================================

const pointerWorld = new THREE.Vector2(0, 0);
const targetPointerWorld = new THREE.Vector2(0, 0);
let targetPointerActive = 0.0;
let smoothPointerActive = 0.0;
let targetPointerDown = 0.0;
let smoothPointerDown = 0.0;

window.addEventListener(
  'pointermove',
  (e) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const vx = (e.clientX - rect.left - rect.width * 0.5) / BRICK_PX;
    const vy = (rect.height * 0.5 - (e.clientY - rect.top)) / BRICK_PX;
    targetPointerWorld.set(vx, vy);
    if (targetPointerActive < 0.01) {
      pointerWorld.copy(targetPointerWorld);
    }
    targetPointerActive = 1.0;
  },
  { passive: true }
);

window.addEventListener(
  'pointerdown',
  () => {
    targetPointerDown = 1.0;
  },
  { passive: true }
);

window.addEventListener(
  'pointerup',
  () => {
    targetPointerDown = 0.0;
  },
  { passive: true }
);

window.addEventListener(
  'pointerleave',
  () => {
    targetPointerActive = 0.0;
    targetPointerDown = 0.0;
  },
  { passive: true }
);

let targetScrollY = 0;
let smoothScrollY = 0;
let lastAudioRow = 0;

function syncScrollTarget() {
  targetScrollY = THREE.MathUtils.clamp(window.scrollY || 0, 0, Math.max(0, maxScrollPx));
}

window.addEventListener('scroll', syncScrollTarget, { passive: true });

// Initial catalog build & sizing
renderProductCarousel();
applyCanvasPixelSize(
  viewportCssW,
  viewportCssH,
  Math.round(viewportCssW * (window.devicePixelRatio || 1)),
  Math.round(viewportCssH * (window.devicePixelRatio || 1))
);
measureAndLayoutBands();
syncScrollTarget();
smoothScrollY = targetScrollY;

// ResizeObserver using devicePixelContentBoxSize for razor-sharp HTML-in-Canvas text
const canvasResizeObserver = new ResizeObserver(([entry]) => {
  if (!entry) return;
  const cssW = entry.contentRect.width || stageViewport.clientWidth || window.innerWidth;
  const cssH = entry.contentRect.height || stageViewport.clientHeight || window.innerHeight;
  const dpc = entry.devicePixelContentBoxSize;
  const devW = dpc ? dpc[0].inlineSize : Math.round(cssW * (window.devicePixelRatio || 1));
  const devH = dpc ? dpc[0].blockSize : Math.round(cssH * (window.devicePixelRatio || 1));
  applyCanvasPixelSize(cssW, cssH, devW, devH);
  measureAndLayoutBands();
  syncScrollTarget();
  markBandDirty();
});

const supportsDevicePixelContentBox =
  typeof ResizeObserverEntry !== 'undefined' &&
  'devicePixelContentBoxSize' in ResizeObserverEntry.prototype;

canvasResizeObserver.observe(
  canvas,
  supportsDevicePixelContentBox ? { box: 'device-pixel-content-box' } : {}
);

// Re-measure cleanly once fonts finish loading
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    measureAndLayoutBands();
    markBandDirty();
  });
}

// ============================================================================
// 15. MAIN RENDER & HTML-IN-CANVAS PAINT LOOP
// ============================================================================

let lastReadoutRow = -1;
let lastFrameMs = performance.now();

function updateSceneAndSyncDOM(changedElementsSet = null) {
  const nowMs = performance.now();
  const dt = Math.min(0.12, Math.max(0.004, (nowMs - lastFrameMs) * 0.001));
  lastFrameMs = nowMs;

  // Frame-rate independent smooth scroll tracking (snappy on 30Hz, 60Hz, and 120Hz displays)
  const scrollDelta = targetScrollY - smoothScrollY;
  const smoothFactor = 1.0 - Math.exp(-15.0 * dt);
  smoothScrollY += scrollDelta * smoothFactor;
  if (Math.abs(scrollDelta) < 0.3) {
    smoothScrollY = targetScrollY;
  }

  // Trigger optional crisp plastic LEGO brick click as rows cross construction boundary
  const currentRow = Math.floor(smoothScrollY / BRICK_PX);
  if (currentRow !== lastAudioRow) {
    if (Math.abs(scrollDelta) > 2) {
      playLegoBrickClick(currentRow > lastAudioRow ? 0.15 : -0.15);
    }
    lastAudioRow = currentRow;
  }

  const ptrLerp = 1.0 - Math.exp(-26.0 * dt);
  pointerWorld.lerp(targetPointerWorld, ptrLerp);
  smoothPointerActive += (targetPointerActive - smoothPointerActive) * (1.0 - Math.exp(-18.0 * dt));
  smoothPointerDown += (targetPointerDown - smoothPointerDown) * (1.0 - Math.exp(-24.0 * dt));

  // Smooth edge gates:
  //   At scrollY == 0, top of LEGO.com starts cleanly constructed right below the top green baseplate.
  //   As soon as you scroll down, topGate opens and rows peel away line-by-line!
  //   Symmetrically, bottomGate closes smoothly at the very bottom so the footer finishes building!
  const topGate = THREE.MathUtils.smoothstep(smoothScrollY, 0, 110);
  const bottomGate = THREE.MathUtils.smoothstep(maxScrollPx - smoothScrollY, 0, 110);

  // Update green baseplate uniforms (grid scrolls in lockstep with page rows!)
  baseplateMat.uniforms.uScrollRows.value = smoothScrollY / BRICK_PX;
  baseplateMat.uniforms.uTopGate.value = topGate;
  baseplateMat.uniforms.uBottomGate.value = bottomGate;
  baseplateMat.uniforms.uPointerWorld.value.copy(pointerWorld);
  baseplateMat.uniforms.uPointerActive.value = smoothPointerActive;

  // Update bottom readout pill
  const totalRows = Math.max(1, Math.round(totalDocPx / BRICK_PX));
  const builtTopRow = Math.min(totalRows, Math.max(1, Math.round(smoothScrollY / BRICK_PX) + 1));
  if (builtTopRow !== lastReadoutRow && buildProgressReadout) {
    lastReadoutRow = builtTopRow;
    const pct = maxScrollPx > 0 ? Math.round((smoothScrollY / maxScrollPx) * 100) : 0;
    buildProgressReadout.textContent =
      pct === 0
        ? `Baseplate ready • Scroll down to construct 1×1 LEGO rows (${totalRows} rows)`
        : pct >= 99
          ? `Build complete • Row ${totalRows} / ${totalRows} (Scroll up to rebuild top)`
          : `Building row ${builtTopRow} / ${totalRows} • ${pct}% scrolled`;
  }

  const preloadMarginPx = 360;

  bandRecords.forEach((rec) => {
    const slot = rec.slot;
    const screenTopY = gapPx + rec.docTopPx - smoothScrollY;
    const screenBotY = gapPx + rec.docBottomPx - smoothScrollY;

    const isVisible = screenBotY > -BRICK_PX && screenTopY < viewportCssH + BRICK_PX;
    const shouldWarmUpload = screenBotY > -preloadMarginPx && screenTopY < viewportCssH + preloadMarginPx;

    if (changedElementsSet && changedElementsSet.has(slot.element)) {
      slot.dirty = true;
    }

    if (shouldWarmUpload && (slot.dirty || slot.texWidth === 0)) {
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

    rec.brickMesh.visible = isVisible;
    rec.shadowMesh.visible = isVisible;

    if (isVisible) {
      const bu = rec.brickMat.uniforms;
      bu.uViewportW.value = viewportCssW;
      bu.uViewportH.value = viewportCssH;
      bu.uGapPx.value = gapPx;
      bu.uTransPx.value = transitionPx;
      bu.uScrollY.value = smoothScrollY;
      bu.uNumCols.value = numCols;
      bu.uTopGate.value = topGate;
      bu.uBottomGate.value = bottomGate;
      bu.uPointerWorld.value.copy(pointerWorld);
      bu.uPointerActive.value = smoothPointerActive;
      bu.uPointerDown.value = smoothPointerDown;

      const su = rec.shadowMat.uniforms;
      su.uViewportW.value = viewportCssW;
      su.uViewportH.value = viewportCssH;
      su.uGapPx.value = gapPx;
      su.uTransPx.value = transitionPx;
      su.uScrollY.value = smoothScrollY;
      su.uNumCols.value = numCols;
      su.uTopGate.value = topGate;
      su.uBottomGate.value = bottomGate;
    }

    // Keep live hit-testing aligned 1:1 with the constructed Z=0 plane
    syncBandHitGeometry(rec, screenTopY, isVisible);
  });

  renderer.render(scene, camera);
}

let paintedThisFrame = false;

canvas.onpaint = (event) => {
  paintedThisFrame = true;
  const changedSet =
    event && Array.isArray(event.changedElements) ? new Set(event.changedElements) : null;
  updateSceneAndSyncDOM(changedSet);
};

let lastDpr = window.devicePixelRatio || 1;

function tick() {
  const curDpr = window.devicePixelRatio || 1;
  if (Math.abs(curDpr - lastDpr) > 0.01) {
    lastDpr = curDpr;
    applyCanvasPixelSize(
      viewportCssW,
      viewportCssH,
      Math.round(viewportCssW * curDpr),
      Math.round(viewportCssH * curDpr)
    );
    markBandDirty();
  }
  paintedThisFrame = false;
  if (supportsNativeHIC && typeof canvas.requestPaint === 'function') {
    try {
      canvas.requestPaint();
    } catch (_err) {
      // Fall back to direct render
    }
  }
  if (!paintedThisFrame) {
    updateSceneAndSyncDOM(null);
  }
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
