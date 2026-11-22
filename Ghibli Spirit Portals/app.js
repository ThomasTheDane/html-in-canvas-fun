import * as THREE from './vendor/three.module.min.js';

/**
 * Ghibli Spirit Portals — 精霊の扉
 * Japanese Art-Book & Studio Ghibli Exhibition built with HTML-in-Canvas + Three.js WebGL2
 *
 * Signature Experience:
 * 1. Monumental Japanese & Latin display typography rendered live into WebGL2 via
 *    <canvas layoutsubtree content="drawable"> and gl.texElementSubImage2D().
 * 2. Exact Glyph-Outline Shimmering Portals: native ::selection chroma-key (#ff00ff
 *    with transparent background) lets the fragment shader open ONLY the selected
 *    letters into deep parallax-shifting starry spirit windows framed by undulating
 *    multi-ring shimmering portal outlines—while transforming the entire room from
 *    sunlit handmade washi paper into enchanted Studio Ghibli twilight.
 * 3. Spilling 3D Studio Ghibli Spirits with Cursor Bump Physics:
 *    - Act I  (Spirited Away): Fuzzy Soot Sprites (Susuwatari) carrying glowing
 *      pastel konpeito star candies, scurrying along the floor and giant text lines.
 *    - Act II (The Boy and the Heron): Plump luminous Warawara drifting weightlessly
 *      across the golden-hour sky-sea like marshmallow cloud souls.
 *    - Act III (Princess Mononoke): Glowing jade Kodama hopping across ledges and
 *      pausing to perform their iconic rattling head-tilt.
 */

// ============================================================================
// 1. DOM REFERENCES, REALM CONFIGURATION & MOTION PREFERENCES
// ============================================================================

const stageShell = document.getElementById('stage-shell');
const canvas = document.getElementById('portal-canvas');
const spiritTallyEl = document.getElementById('spirit-tally');
const btnClear = document.getElementById('btn-clear');
const btnPause = document.getElementById('btn-pause');
const portalHintEl = document.getElementById('portal-hint');
const hicBadgeEl = document.getElementById('hic-badge');

const tabButtons = Array.from(document.querySelectorAll('.realm-tab'));
const tablistEl = document.querySelector('.realm-tabs');
const panelElements = Array.from(document.querySelectorAll('.spread-stage'));

const CAM_Z = 14.0;
const CAM_FOV = 36;
const MAX_CREATURES = 36;
const MAX_PARTICLES = 150;
const TOP_BAR_SAFE = 60;
const FOOTER_SAFE = 40;

const REALM_ORDER = ['soot', 'warawara', 'kodama'];

const REALM_CONFIG = {
  soot: {
    id: 'soot',
    index: 0,
    dayBgTop: new THREE.Color('#f6f0e3'),
    dayBgBot: new THREE.Color('#eae0cb'),
    dayWashA: new THREE.Color('#e8c7a1'),
    dayWashB: new THREE.Color('#d8d2bf'),
    nightBgTop: new THREE.Color('#0c0e1b'),
    nightBgBot: new THREE.Color('#1a1224'),
    nightGlowA: new THREE.Color('#f5983d'),
    nightGlowB: new THREE.Color('#ffd98a'),
    nightHorizon: new THREE.Color('#4a2232'),
    portalVoidA: new THREE.Color('#170d29'),
    portalVoidB: new THREE.Color('#3b1f4c'),
    portalRimA: new THREE.Color('#ffd073'),
    portalRimB: new THREE.Color('#ff96b8'),
    portalRimC: new THREE.Color('#9ee8ff'),
    nightTextInk: new THREE.Color('#faf0de'),
    nightMutedInk: new THREE.Color('#e3d4be'),
    nightVermilion: new THREE.Color('#f89070'),
    moteColors: ['#ffd37a', '#ffad85', '#ff9bc4', '#fff0bf'],
    hintResting:
      'Select big letters to open a bathhouse lantern portal · Sweep your cursor to bump the soot sprites',
    hintPortal:
      'Lantern portal open! Soot sprites are pouring out—sweep your cursor across them to make them scatter!'
  },
  warawara: {
    id: 'warawara',
    index: 1,
    dayBgTop: new THREE.Color('#eff5f6'),
    dayBgBot: new THREE.Color('#e1ebf0'),
    dayWashA: new THREE.Color('#cfe4f0'),
    dayWashB: new THREE.Color('#f5e5cc'),
    nightBgTop: new THREE.Color('#0b1a33'),
    nightBgBot: new THREE.Color('#193657'),
    nightGlowA: new THREE.Color('#74d2ff'),
    nightGlowB: new THREE.Color('#ffe2a8'),
    nightHorizon: new THREE.Color('#d49a68'),
    portalVoidA: new THREE.Color('#0c2240'),
    portalVoidB: new THREE.Color('#1f4c73'),
    portalRimA: new THREE.Color('#b6ecff'),
    portalRimB: new THREE.Color('#ffe7a8'),
    portalRimC: new THREE.Color('#ffffff'),
    nightTextInk: new THREE.Color('#f2f9fd'),
    nightMutedInk: new THREE.Color('#cfe3f0'),
    nightVermilion: new THREE.Color('#f69d88'),
    moteColors: ['#fff6d6', '#b8ecff', '#ffffff', '#ffdcb8'],
    hintResting:
      'Drag across the words to part the sky-sea · Floaty Warawara will rise and bounce off your cursor',
    hintPortal:
      'Sky-sea portal open! Watch plump Warawara drift across the twilight—boop them gently with your cursor!'
  },
  kodama: {
    id: 'kodama',
    index: 2,
    dayBgTop: new THREE.Color('#eef3e8'),
    dayBgBot: new THREE.Color('#dfe8d7'),
    dayWashA: new THREE.Color('#c8dec4'),
    dayWashB: new THREE.Color('#e6e2c5'),
    nightBgTop: new THREE.Color('#081714'),
    nightBgBot: new THREE.Color('#112c24'),
    nightGlowA: new THREE.Color('#64e6b0'),
    nightGlowB: new THREE.Color('#d2ffdf'),
    nightHorizon: new THREE.Color('#1e4d3c'),
    portalVoidA: new THREE.Color('#081f19'),
    portalVoidB: new THREE.Color('#16473b'),
    portalRimA: new THREE.Color('#9efad0'),
    portalRimB: new THREE.Color('#d6ffe8'),
    portalRimC: new THREE.Color('#8ad8ff'),
    nightTextInk: new THREE.Color('#eefaf3'),
    nightMutedInk: new THREE.Color('#c6e3d1'),
    nightVermilion: new THREE.Color('#f4987b'),
    moteColors: ['#a4ffd4', '#e3ffea', '#99e6ff', '#fff2ba'],
    hintResting:
      'Highlight the cedar letters to summon emerald twilight · Bump the Kodama to hear them rattle',
    hintPortal:
      'Forest portal open! Glowing Kodama are awakening—sweep your cursor near them for startled head-rattles!'
  }
};

const KONPEITO_PALETTE = [
  '#ff9ac4', // sakura pink
  '#ffe375', // honey lemon
  '#84dbff', // ramune sky
  '#8cecb8', // melon mint
  '#d2b0ff', // wisteria lilac
  '#ffb37a'  // warm tangerine
];

const prefersReducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isReducedMotion = prefersReducedMotionQuery.matches;
let isMotionPaused = false;
let activeRealmId = 'soot';

// ============================================================================
// 2. WEBGL2 & HTML-IN-CANVAS CAPABILITY DETECTION
// ============================================================================

const gl = canvas.getContext('webgl2', {
  alpha: true,
  antialias: true,
  premultipliedAlpha: true,
  powerPreference: 'high-performance'
});

const supportsNativeHIC =
  Boolean(gl) &&
  ('content' in HTMLCanvasElement.prototype ||
    'layoutSubtree' in HTMLCanvasElement.prototype ||
    typeof canvas.updateElementGeometry === 'function') &&
  typeof gl.texElementSubImage2D === 'function' &&
  (typeof canvas.getElementImageDefaultSize === 'function' ||
    typeof canvas.captureElementImage === 'function');

// Shipped Chrome 157+ (`content="drawable"`) uses `canvas.updateElementGeometry()`
// directly for hit-testing while `el.style.transform` would double-offset rects AND
// clip `texElementSubImage2D()`. Keep `el.style.transform = ''` on Chrome 157+.
const usesSpecUpdateElementGeometry =
  supportsNativeHIC &&
  'content' in HTMLCanvasElement.prototype &&
  typeof canvas.updateElementGeometry === 'function';

let fallbackLayer = null;

if (supportsNativeHIC) {
  document.body.classList.add('is-native-hic');
  if (hicBadgeEl) {
    hicBadgeEl.textContent = 'HTML-in-Canvas · Glyph-Outline WebGL Portal';
  }
} else {
  stageShell.classList.add('is-fallback-mode');
  fallbackLayer = document.createElement('div');
  fallbackLayer.className = 'hic-fallback-layer';
  stageShell.insertBefore(fallbackLayer, canvas);
  panelElements.forEach((panel) => {
    fallbackLayer.appendChild(panel);
  });
  if (hicBadgeEl) {
    hicBadgeEl.textContent = '3D Spirit Overlay · Standard DOM Mode';
  }
}

function getElementImageSize(targetCanvas, element) {
  if (typeof targetCanvas.getElementImageDefaultSize === 'function') {
    try {
      const size = targetCanvas.getElementImageDefaultSize(element);
      if (size && size.width > 0 && size.height > 0) {
        return { width: Math.ceil(size.width), height: Math.ceil(size.height) };
      }
    } catch (_err) {
      // Fall through to captureElementImage
    }
  }

  if (typeof targetCanvas.captureElementImage === 'function') {
    let img;
    try {
      img = targetCanvas.captureElementImage(element);
    } catch (_err) {
      if (typeof targetCanvas.requestPaint === 'function') {
        targetCanvas.requestPaint();
      }
      return null;
    }
    const width = Math.ceil(img.width);
    const height = Math.ceil(img.height);
    if (typeof img.close === 'function') {
      img.close();
    }
    return width > 0 && height > 0 ? { width, height } : null;
  }

  return null;
}

function allocateElementTexture(glCtx, texture, state, width, height) {
  glCtx.bindTexture(glCtx.TEXTURE_2D, texture);
  if (state.width === width && state.height === height) return;

  glCtx.texImage2D(
    glCtx.TEXTURE_2D,
    0,
    glCtx.RGBA8,
    width,
    height,
    0,
    glCtx.RGBA,
    glCtx.UNSIGNED_BYTE,
    null
  );
  glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_MIN_FILTER, glCtx.LINEAR);
  glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_MAG_FILTER, glCtx.LINEAR);
  glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_WRAP_S, glCtx.CLAMP_TO_EDGE);
  glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_WRAP_T, glCtx.CLAMP_TO_EDGE);
  state.width = width;
  state.height = height;
}

function uploadElementWebGL(glCtx, targetCanvas, texture, element, state) {
  const size = getElementImageSize(targetCanvas, element);
  if (!size) return false;
  allocateElementTexture(glCtx, texture, state, size.width, size.height);
  glCtx.pixelStorei(glCtx.UNPACK_FLIP_Y_WEBGL, false);
  glCtx.texElementSubImage2D(glCtx.TEXTURE_2D, 0, 0, 0, element, {
    width: size.width,
    height: size.height
  });
  return true;
}

function computeCanvasTransform(element, tlScreen, trScreen, blScreen) {
  const width = Math.max(1, element.offsetWidth || 960);
  const height = Math.max(1, element.offsetHeight || 560);
  const m = new DOMMatrix();
  m.a = (trScreen.x - tlScreen.x) / width;
  m.b = (trScreen.y - tlScreen.y) / width;
  m.c = (blScreen.x - tlScreen.x) / height;
  m.d = (blScreen.y - tlScreen.y) / height;
  m.e = tlScreen.x;
  m.f = tlScreen.y;
  return m;
}

// ============================================================================
// 3. THREE.JS RENDERER, CAMERA & STUDIO GHIBLI LIGHTING RIG
// ============================================================================

const renderer = new THREE.WebGLRenderer({
  canvas,
  context: gl || undefined,
  alpha: true,
  antialias: true,
  premultipliedAlpha: true
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();

let viewportW = Math.max(1, canvas.clientWidth || window.innerWidth);
let viewportH = Math.max(1, canvas.clientHeight || window.innerHeight);
let scaleX = window.devicePixelRatio || 1;
let scaleY = window.devicePixelRatio || 1;

const camera = new THREE.PerspectiveCamera(CAM_FOV, viewportW / viewportH, 0.1, 80);
camera.position.set(0, 0, CAM_Z);
camera.lookAt(0, 0, 0);

let frustumHeight = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(CAM_FOV * 0.5));
let worldPerPx = frustumHeight / viewportH;

function updateProjectionMetrics() {
  viewportW = Math.max(1, canvas.clientWidth || window.innerWidth);
  viewportH = Math.max(1, canvas.clientHeight || window.innerHeight);
  camera.aspect = viewportW / viewportH;
  camera.updateProjectionMatrix();
  frustumHeight = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(CAM_FOV * 0.5));
  worldPerPx = frustumHeight / viewportH;
}

function cssToWorld(px, py, z = 0) {
  return new THREE.Vector3(
    (px - viewportW * 0.5) * worldPerPx,
    (viewportH * 0.5 - py) * worldPerPx,
    z
  );
}

const _projTmp = new THREE.Vector3();
function projectWorldToCSS(worldVec) {
  _projTmp.copy(worldVec).project(camera);
  return {
    x: (_projTmp.x + 1.0) * 0.5 * viewportW,
    y: (1.0 - _projTmp.y) * 0.5 * viewportH
  };
}

// Warm Studio Ghibli lighting rig (dynamically shifts when twilight portal opens!)
const hemiLight = new THREE.HemisphereLight(0xfffaf0, 0xd9cbb8, 1.35);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.05);
keyLight.position.set(5.0, 9.0, 12.0);
scene.add(keyLight);

const rimLightA = new THREE.DirectionalLight(0xffcb80, 0.9);
rimLightA.position.set(-7.5, 4.5, 6.5);
scene.add(rimLightA);

const rimLightB = new THREE.DirectionalLight(0x9ed8ff, 0.65);
rimLightB.position.set(7.5, -3.5, 7.5);
scene.add(rimLightB);

// ============================================================================
// 4. WHOLE-ROOM WASHI PAPER -> GHIBLI TWILIGHT BACKDROP SHADER
// ============================================================================

const backdropUniforms = {
  uTime: { value: 0 },
  uResolution: { value: new THREE.Vector2(viewportW, viewportH) },
  uPortalOpen: { value: 0 },
  uPortalCenter: { value: new THREE.Vector2(0.5, 0.52) },
  uPointer: { value: new THREE.Vector2(0.5, 0.5) },
  uDayTop: { value: REALM_CONFIG.soot.dayBgTop.clone() },
  uDayBot: { value: REALM_CONFIG.soot.dayBgBot.clone() },
  uDayWashA: { value: REALM_CONFIG.soot.dayWashA.clone() },
  uDayWashB: { value: REALM_CONFIG.soot.dayWashB.clone() },
  uNightTop: { value: REALM_CONFIG.soot.nightBgTop.clone() },
  uNightBot: { value: REALM_CONFIG.soot.nightBgBot.clone() },
  uNightGlowA: { value: REALM_CONFIG.soot.nightGlowA.clone() },
  uNightGlowB: { value: REALM_CONFIG.soot.nightGlowB.clone() },
  uNightHorizon: { value: REALM_CONFIG.soot.nightHorizon.clone() }
};

const BACKDROP_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BACKDROP_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uResolution;
  uniform float uPortalOpen;
  uniform vec2 uPortalCenter;
  uniform vec2 uPointer;
  uniform vec3 uDayTop;
  uniform vec3 uDayBot;
  uniform vec3 uDayWashA;
  uniform vec3 uDayWashB;
  uniform vec3 uNightTop;
  uniform vec3 uNightBot;
  uniform vec3 uNightGlowA;
  uniform vec3 uNightGlowB;
  uniform vec3 uNightHorizon;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.02 + vec2(17.3, 9.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / max(1.0, uResolution.y);
    vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
    vec2 portalP = vec2((uPortalCenter.x - 0.5) * aspect, uPortalCenter.y - 0.5);

    // ------------------------------------------------------------------
    // A. HANDMADE JAPANESE WASHI PAPER DAYLIGHT STATE
    // ------------------------------------------------------------------
    vec3 dayCol = mix(uDayBot, uDayTop, smoothstep(0.0, 1.0, uv.y));

    // Delicate painted Ghibli watercolor corner washes
    float wash1 = fbm(p * 2.1 + vec2(uTime * 0.015, -uTime * 0.01));
    float wash2 = fbm(p * 3.0 - vec2(uTime * 0.012, uTime * 0.014) + 5.2);
    float cornerA = smoothstep(0.95, 0.08, length(p - vec2(-0.55 * aspect, 0.34)));
    float cornerB = smoothstep(1.05, 0.12, length(p - vec2(0.56 * aspect, -0.28)));
    dayCol = mix(dayCol, uDayWashA, cornerA * wash1 * 0.36);
    dayCol = mix(dayCol, uDayWashB, cornerB * wash2 * 0.32);

    // Subtle sunlit komorebi beam across the paper
    float sunBeam = exp(-pow((p.x * 0.65 - p.y * 0.95 - 0.15 + sin(uTime * 0.12) * 0.06) * 2.4, 2.0));
    dayCol += vec3(0.032, 0.026, 0.015) * sunBeam * (0.55 + 0.45 * wash1);

    // Authentic handmade Kozo washi fiber texture
    float grainFine = vnoise(uv * uResolution * 0.24);
    float fiberH = vnoise(vec2(uv.x * 38.0, uv.y * 230.0));
    float fiberV = vnoise(vec2(uv.x * 210.0, uv.y * 42.0));
    float washiFiber = (fiberH * 0.5 + fiberV * 0.5 - 0.5) * 0.028 + (grainFine - 0.5) * 0.018;
    dayCol += vec3(washiFiber, washiFiber * 0.96, washiFiber * 0.88);

    // Very gentle warm paper vignette at outer margins
    float edgeVig = smoothstep(0.45, 1.25, length(p));
    dayCol *= (1.0 - edgeVig * 0.06);

    // ------------------------------------------------------------------
    // B. ENCHANTED GHIBLI SPIRIT TWILIGHT STATE (WHEN LETTERS SELECTED!)
    // ------------------------------------------------------------------
    vec3 nightCol = mix(uNightBot, uNightTop, smoothstep(0.0, 1.0, uv.y));

    // Painterly lower twilight horizon wash (warm bathhouse embers / golden Lower World horizon!)
    float horizonBand = smoothstep(0.46, 0.0, uv.y);
    nightCol = mix(nightCol, uNightHorizon, horizonBand * 0.34);

    // Swirling painterly spirit mist / twilight clouds
    vec2 par = (uPointer - 0.5) * 0.03;
    float mistA = fbm((p + par) * 2.6 + vec2(uTime * 0.045, -uTime * 0.022));
    float mistB = fbm((p - par * 0.6) * 4.4 - vec2(uTime * 0.032, uTime * 0.038) + 9.4);
    nightCol += mix(uNightGlowA, uNightGlowB, mistB) * mistA * 0.11;

    // Radiant focused lantern / sky-sea bloom emanating directly from the open text portal!
    float dPortal = length(p - portalP);
    float pulse = 0.93 + 0.07 * sin(uTime * 2.1);
    float coreBloom = exp(-dPortal * dPortal * 4.2) * pulse;
    float wideBloom = exp(-dPortal * dPortal * 1.45);
    float ribbon = smoothstep(0.34, 0.82, mistA) * wideBloom;

    nightCol += uNightGlowA * (wideBloom * 0.25 + ribbon * 0.14);
    nightCol += uNightGlowB * (coreBloom * 0.28);

    // Delicate crisp twinkling twilight stars across the outer room
    vec2 starGrid = floor((uv + par * 0.3) * vec2(74.0 * aspect, 74.0));
    vec2 starLocal = fract((uv + par * 0.3) * vec2(74.0 * aspect, 74.0)) - 0.5;
    float sRnd = hash21(starGrid);
    if (sRnd > 0.955) {
      float twinkle = 0.45 + 0.55 * sin(uTime * (1.8 + fract(sRnd * 73.1) * 3.2) + sRnd * 91.0);
      float starDot = smoothstep(0.24, 0.02, length(starLocal)) * twinkle;
      nightCol += mix(vec3(1.0, 0.96, 0.88), uNightGlowB, 0.45) * starDot * 0.78;
    }

    // Gentle deep corner vignette for dramatic Studio Ghibli cel framing
    nightCol *= (1.0 - smoothstep(0.45, 1.35, length(p)) * 0.22);

    // Subtle paper grain retained even in twilight so it feels like a painted Studio Ghibli cel!
    nightCol += vec3(washiFiber * 0.3);

    // Smooth radial bloom wave as the room transforms when text is highlighted
    float revealEdge = clamp(uPortalOpen * 1.45 - dPortal * 0.42, 0.0, 1.0);
    float roomBlend = smoothstep(0.0, 1.0, mix(uPortalOpen, revealEdge, 0.55));
    vec3 finalCol = mix(dayCol, nightCol, roomBlend);

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

const backdropMat = new THREE.ShaderMaterial({
  uniforms: backdropUniforms,
  vertexShader: BACKDROP_VERTEX_SHADER,
  fragmentShader: BACKDROP_FRAGMENT_SHADER,
  depthWrite: false,
  depthTest: false
});

const backdropMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backdropMat);
backdropMesh.position.set(0, 0, -5.5);
backdropMesh.renderOrder = -100;
backdropMesh.visible = supportsNativeHIC;
scene.add(backdropMesh);

// ============================================================================
// 5. AMBIENT FLOATING SPIRIT MOTES (LANTERN EMBERS / SKY STARDUST / FIREFLIES)
// ============================================================================

function createSoftGlowSpriteTexture(innerColor = '#ffffff', midColor = 'rgba(255,244,214,0.45)') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, innerColor);
  g.addColorStop(0.32, midColor);
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const softGlowTex = createSoftGlowSpriteTexture('#ffffff', 'rgba(255, 245, 220, 0.42)');
const ambientMotes = [];
const ambientMoteGroup = new THREE.Group();
scene.add(ambientMoteGroup);

for (let i = 0; i < 32; i++) {
  const mat = new THREE.SpriteMaterial({
    map: softGlowTex,
    color: new THREE.Color(REALM_CONFIG.soot.moteColors[i % 4]),
    transparent: true,
    opacity: 0.25,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = -40;
  sprite.userData = {
    xNorm: Math.random(),
    yNorm: Math.random(),
    z: -3.2 + Math.random() * 2.0,
    vy: 0.015 + Math.random() * 0.032,
    swayAmp: 0.015 + Math.random() * 0.035,
    swayFreq: 0.45 + Math.random() * 0.85,
    phase: Math.random() * Math.PI * 2,
    baseScale: 0.12 + Math.random() * 0.22,
    colorIdx: i % 4
  };
  ambientMoteGroup.add(sprite);
  ambientMotes.push(sprite);
}

// ============================================================================
// 6. SIGNATURE EXACT LETTER-OUTLINE SHIMMERING PORTAL SHADER (HTML-IN-CANVAS)
// ============================================================================

const SPREAD_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SPREAD_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uHtmlTex;
  uniform float uHasTexture;
  uniform vec2 uTexSize;
  uniform float uDpr;
  uniform float uTime;
  uniform float uPortalOpen;
  uniform float uSelectionActive;
  uniform vec2 uPointer;
  uniform vec3 uPortalVoidA;
  uniform vec3 uPortalVoidB;
  uniform vec3 uPortalRimA;
  uniform vec3 uPortalRimB;
  uniform vec3 uPortalRimC;
  uniform vec3 uNightTextInk;
  uniform vec3 uNightMutedInk;
  uniform vec3 uNightVermilion;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.05 + vec2(11.7, 5.3);
      a *= 0.5;
    }
    return v;
  }

  // Exact sub-pixel alpha mask of ONLY natively selected glyphs (#ff00ff chroma-key)
  float sampleSelMask(vec2 uv) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
    vec4 t = texture2D(uHtmlTex, uv);
    if (t.a < 0.01) return 0.0;
    vec3 straight = clamp(t.rgb / max(t.a, 0.005), 0.0, 1.0);
    float mag = clamp((min(straight.r, straight.b) - straight.g - 0.14) * 2.4, 0.0, 1.0);
    return mag * t.a;
  }

  // Straight-alpha Porter-Duff "src OVER dst" (prevents dark double-premultiplication on thin text strokes!)
  vec4 blendOver(vec4 dst, vec3 srcCol, float srcAlpha) {
    float a = clamp(srcAlpha, 0.0, 1.0);
    float outA = a + dst.a * (1.0 - a);
    vec3 outC = outA > 0.0005
      ? (srcCol * a + dst.rgb * dst.a * (1.0 - a)) / outA
      : vec3(0.0);
    return vec4(outC, outA);
  }

  void main() {
    if (uHasTexture < 0.5) {
      discard;
    }

    vec2 htmlUv = vec2(vUv.x, 1.0 - vUv.y);
    vec4 tex = texture2D(uHtmlTex, htmlUv);
    vec3 straightRgb = tex.a > 0.005 ? clamp(tex.rgb / tex.a, 0.0, 1.0) : vec3(0.0);

    // Exact chroma-key detection for selected glyphs
    float magScore = clamp((min(straightRgb.r, straightRgb.b) - straightRgb.g - 0.14) * 2.4, 0.0, 1.0);
    float selMask = magScore * tex.a;

    // ------------------------------------------------------------------
    // 1. UNSELECTED TYPOGRAPHY & VERMILION CHOP SEALS
    // ------------------------------------------------------------------
    float nonSelAlpha = tex.a * (1.0 - magScore);
    float isVermilion = clamp((straightRgb.r - max(straightRgb.g, straightRgb.b) - 0.12) * 3.4, 0.0, 1.0);
    float lum = dot(straightRgb, vec3(0.299, 0.587, 0.114));
    // Distinguish bold display ink (dark) from whisper/folio ink (slightly lighter)
    float isMuted = smoothstep(0.18, 0.42, lum);
    vec3 nightInk = mix(uNightTextInk, uNightMutedInk, isMuted);
    nightInk = mix(nightInk, uNightVermilion, isVermilion);

    vec3 textColor = mix(straightRgb, nightInk, smoothstep(0.0, 1.0, uPortalOpen));

    // Fast path when no selection portal is open
    if (uSelectionActive < 0.005 && selMask < 0.005) {
      if (nonSelAlpha < 0.008) discard;
      gl_FragColor = vec4(textColor, nonSelAlpha);
      return;
    }

    // ------------------------------------------------------------------
    // 2. MULTI-RING EXACT LETTER-OUTLINE MORPHOLOGICAL SAMPLING
    // ------------------------------------------------------------------
    vec2 cssPx = vec2(max(1.0, uDpr)) / max(uTexSize, vec2(1.0));

    float ringTight = 0.0;
    float ringMid = 0.0;
    float ringWide = 0.0;
    float innerMin = selMask;

    // Ring 1: Tight undulating portal contour hugging EVERY letter curve (16 angles, ~2.8 CSS px)
    const int N_TIGHT = 16;
    for (int i = 0; i < N_TIGHT; i++) {
      float ang = float(i) * 0.39269908 + uTime * 0.4;
      float wobble = 2.6 + 0.65 * sin(ang * 3.0 + uTime * 4.2 + vUv.x * 24.0);
      vec2 off = vec2(cos(ang), sin(ang)) * cssPx * wobble;
      ringTight = max(ringTight, sampleSelMask(htmlUv + off));
    }

    // Ring 2: Smooth shimmering ribbon halo (~6.6 CSS px, 16 angles)
    const int N_MID = 16;
    for (int i = 0; i < N_MID; i++) {
      float ang = float(i) * 0.39269908 - uTime * 0.22;
      float r = 6.6 + 0.9 * cos(ang * 4.0 - uTime * 3.1);
      vec2 off = vec2(cos(ang), sin(ang)) * cssPx * r;
      ringMid += sampleSelMask(htmlUv + off);
    }
    ringMid = clamp(ringMid / 5.4, 0.0, 1.0);

    // Ring 3: Silky wide bloom spilling onto the twilight room (~14.2 CSS px, 12 angles)
    const int N_WIDE = 12;
    for (int i = 0; i < N_WIDE; i++) {
      float ang = float(i) * 0.52359877 + 0.26;
      vec2 off = vec2(cos(ang), sin(ang)) * cssPx * 14.2;
      ringWide += sampleSelMask(htmlUv + off);
    }
    ringWide = clamp(ringWide / 5.2, 0.0, 1.0);

    // Inner bevel check (detect interior rim of each selected letter stroke!)
    if (selMask > 0.05) {
      vec2 inOff = cssPx * 2.25;
      innerMin = min(innerMin, sampleSelMask(htmlUv + vec2(inOff.x, 0.0)));
      innerMin = min(innerMin, sampleSelMask(htmlUv - vec2(inOff.x, 0.0)));
      innerMin = min(innerMin, sampleSelMask(htmlUv + vec2(0.0, inOff.y)));
      innerMin = min(innerMin, sampleSelMask(htmlUv - vec2(0.0, inOff.y)));
    }
    float innerRim = clamp(selMask - innerMin, 0.0, 1.0);

    // ------------------------------------------------------------------
    // 3. INSIDE EACH SELECTED LETTER: PARALLAX STARRY SPIRIT PORTAL!
    // ------------------------------------------------------------------
    vec2 parUv = vUv + (uPointer - 0.5) * 0.045;
    float swirlA = fbm(parUv * 9.5 + vec2(uTime * 0.32, -uTime * 0.24));
    float swirlB = fbm(parUv * 18.0 - vec2(uTime * 0.45, uTime * 0.28) + swirlA * 1.4);
    vec3 portalInterior = mix(uPortalVoidA, uPortalVoidB, smoothstep(0.22, 0.82, swirlA));
    portalInterior += mix(uPortalRimA, uPortalRimB, swirlB) * pow(swirlB, 2.2) * 0.65;

    // Crisp multi-layer twinkling stars inside the open letters
    vec2 sCell1 = floor(parUv * vec2(110.0, 62.0));
    vec2 sLoc1 = fract(parUv * vec2(110.0, 62.0)) - 0.5;
    float r1 = hash21(sCell1);
    float star1 = smoothstep(0.26, 0.02, length(sLoc1)) * step(0.83, r1) *
                  (0.45 + 0.55 * sin(uTime * 5.2 + r1 * 80.0));

    vec2 sCell2 = floor((parUv * 1.65 + vec2(0.0, uTime * 0.025)) * vec2(90.0, 52.0));
    vec2 sLoc2 = fract((parUv * 1.65 + vec2(0.0, uTime * 0.025)) * vec2(90.0, 52.0)) - 0.5;
    float r2 = hash21(sCell2);
    float star2 = smoothstep(0.22, 0.01, length(sLoc2)) * step(0.87, r2) *
                  (0.5 + 0.5 * cos(uTime * 4.1 + r2 * 64.0));

    portalInterior += vec3(1.0, 0.98, 0.93) * (star1 * 1.15 + star2 * 0.88);
    // Luminous bevel rim hugging the inner cut edge of each letter
    float shimmerWave = 0.5 + 0.5 * sin(vUv.x * 36.0 + vUv.y * 22.0 - uTime * 4.6);
    vec3 rimGrad = mix(uPortalRimA, mix(uPortalRimB, uPortalRimC, 0.5 + 0.5 * cos(vUv.y * 28.0 + uTime * 3.4)), shimmerWave);
    portalInterior = mix(portalInterior, mix(rimGrad, vec3(1.0), 0.55), clamp(innerRim * 1.15, 0.0, 0.92));

    // ------------------------------------------------------------------
    // 4. OUTSIDE EACH SELECTED LETTER: CUTE SHIMMERING PORTAL OUTLINE!
    // ------------------------------------------------------------------
    float outerContour = clamp(ringTight - selMask * 0.85, 0.0, 1.0);
    float outerHalo = clamp(ringMid - selMask * 0.92, 0.0, 1.0);
    float outerBloom = clamp(ringWide - selMask, 0.0, 1.0);

    // Dancing cute star-glint sparkles running right along the letter perimeter!
    float glintNoise = vnoise(vUv * vec2(95.0, 54.0) + vec2(uTime * 1.6, -uTime * 1.2));
    float glintSpark = pow(glintNoise, 6.2) * (0.65 + 0.35 * sin(uTime * 9.0 + vUv.x * 70.0));
    float contourSparkle = glintSpark * (outerContour * 1.45 + outerHalo * 0.95);

    vec3 contourColor = mix(rimGrad, vec3(1.0, 0.99, 0.95), 0.38 + 0.25 * shimmerWave);
    vec3 haloColor = mix(uPortalRimA, uPortalRimB, 0.5 + 0.5 * sin(vUv.x * 20.0 - uTime * 2.5));

    // Straight-alpha Porter-Duff compositing: Glow -> Unselected Text -> Rim -> Portal Interior
    vec4 acc = vec4(0.0);

    // Layer A: Outer soft magical bloom & halo
    float glowAlpha = clamp(outerBloom * 0.34 + outerHalo * 0.56, 0.0, 0.76);
    if (glowAlpha > 0.004) {
      vec3 gCol = mix(haloColor, contourColor, outerHalo);
      acc = blendOver(acc, gCol, glowAlpha);
    }

    // Layer B: Unselected typography & seals (crisp, zero dark edge fringe!)
    if (nonSelAlpha > 0.005) {
      acc = blendOver(acc, textColor, nonSelAlpha);
    }

    // Layer C: Crisp luminous shimmering portal outline hugging exact glyph curves
    float rimAlpha = clamp(outerContour * 0.95 + contourSparkle * 0.95, 0.0, 1.0);
    if (rimAlpha > 0.005) {
      vec3 rCol = contourColor + vec3(1.0, 0.98, 0.92) * contourSparkle * 1.2;
      acc = blendOver(acc, rCol, rimAlpha);
    }

    // Layer D: Deep starry Spirit-Realm portal filling the exact letter interior!
    if (selMask > 0.005) {
      acc = blendOver(acc, portalInterior, selMask);
    }

    if (acc.a < 0.006) {
      discard;
    }

    gl_FragColor = vec4(acc.rgb, clamp(acc.a, 0.0, 1.0));
  }
`;

const sharedSpreadGeo = new THREE.PlaneGeometry(1, 1, 1, 1);

const panelRecords = panelElements.map((el) => {
  const realmId = el.dataset.realmPanel || 'soot';
  const cfg = REALM_CONFIG[realmId] || REALM_CONFIG.soot;

  const nativeGLTexture = supportsNativeHIC ? gl.createTexture() : null;
  const nativeThreeTexture = new THREE.Texture();
  nativeThreeTexture.minFilter = THREE.LinearFilter;
  nativeThreeTexture.magFilter = THREE.LinearFilter;
  nativeThreeTexture.generateMipmaps = false;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uHtmlTex: { value: nativeThreeTexture },
      uHasTexture: { value: 0.0 },
      uTexSize: { value: new THREE.Vector2(1024, 620) },
      uDpr: { value: scaleX },
      uTime: { value: 0.0 },
      uPortalOpen: { value: 0.0 },
      uSelectionActive: { value: 0.0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      uPortalVoidA: { value: cfg.portalVoidA.clone() },
      uPortalVoidB: { value: cfg.portalVoidB.clone() },
      uPortalRimA: { value: cfg.portalRimA.clone() },
      uPortalRimB: { value: cfg.portalRimB.clone() },
      uPortalRimC: { value: cfg.portalRimC.clone() },
      uNightTextInk: { value: cfg.nightTextInk.clone() },
      uNightMutedInk: { value: cfg.nightMutedInk.clone() },
      uNightVermilion: { value: cfg.nightVermilion.clone() }
    },
    vertexShader: SPREAD_VERTEX_SHADER,
    fragmentShader: SPREAD_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true
  });

  const mesh = new THREE.Mesh(sharedSpreadGeo, material);
  mesh.renderOrder = 0;
  mesh.visible = false;
  scene.add(mesh);

  return {
    realmId,
    el,
    mesh,
    material,
    nativeGLTexture,
    nativeThreeTexture,
    textureState: { width: 0, height: 0 },
    hasUploaded: false,
    dirty: true,
    screenX: 0,
    screenY: 0,
    width: 960,
    height: 580,
    ledges: [],
    lastTransform: null
  };
});

function getActivePanelRecord() {
  return panelRecords.find((p) => p.realmId === activeRealmId) || panelRecords[0];
}

// ============================================================================
// 7. PROCEDURAL STUDIO GHIBLI CREATURE FACTORIES (SOOT / WARAWARA / KODAMA)
// ============================================================================

// Shared geometries for sleek 60fps performance
const sharedSootCoreGeo = new THREE.SphereGeometry(0.36, 18, 14);
const sharedSootSpikeGeo = new THREE.ConeGeometry(0.088, 0.25, 6);
const sharedSootEyeWhiteGeo = new THREE.CircleGeometry(0.132, 20);
const sharedSootPupilGeo = new THREE.CircleGeometry(0.044, 14);
const sharedSootSparkGeo = new THREE.CircleGeometry(0.015, 10);
const sharedStickLegGeo = new THREE.CylinderGeometry(0.017, 0.015, 0.27, 6);
const sharedStickArmGeo = new THREE.CylinderGeometry(0.015, 0.014, 0.25, 6);
const sharedKonpeitoCoreGeo = new THREE.IcosahedronGeometry(0.145, 0);
const sharedKonpeitoNubGeo = new THREE.SphereGeometry(0.062, 8, 6);

// Precompute 28 Fibonacci-sphere directions for fuzzy sootball silhouette
const SOOT_TUFT_DIRS = [];
{
  const count = 28;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const dir = new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r).normalize();
    // Leave a tiny clear pocket on front face so oversized googly eyes read crisply
    if (dir.z > 0.72 && Math.abs(dir.y - 0.06) < 0.36) continue;
    SOOT_TUFT_DIRS.push(dir);
  }
}

// Precompute 10 konpeito sugar nub directions
const KONPEITO_DIRS = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(0, 0, -1),
  new THREE.Vector3(0.7, 0.7, 0.2).normalize(),
  new THREE.Vector3(-0.7, 0.7, -0.2).normalize(),
  new THREE.Vector3(0.65, -0.65, 0.4).normalize(),
  new THREE.Vector3(-0.65, -0.65, -0.4).normalize()
];

const sootBodyMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color('#211c26'),
  emissive: new THREE.Color('#14101c'),
  emissiveIntensity: 0.35,
  roughness: 0.94,
  metalness: 0.02
});

const sootTuftMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color('#19151e'),
  emissive: new THREE.Color('#1b1626'),
  emissiveIntensity: 0.38,
  roughness: 0.96,
  metalness: 0.0
});

const sootEyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xfffef8 });
const sootPupilMat = new THREE.MeshBasicMaterial({ color: 0x100e14 });
const sootSparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const sootLimbMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color('#26212c'),
  roughness: 0.9
});

const konpeitoMats = KONPEITO_PALETTE.map(
  (hex) =>
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      emissive: new THREE.Color(hex),
      emissiveIntensity: 0.32,
      roughness: 0.34,
      metalness: 0.04
    })
);

function createKonpeitoMesh(colorIndex) {
  const g = new THREE.Group();
  const mat = konpeitoMats[colorIndex % konpeitoMats.length];
  const core = new THREE.Mesh(sharedKonpeitoCoreGeo, mat);
  g.add(core);
  KONPEITO_DIRS.forEach((dir) => {
    const nub = new THREE.Mesh(sharedKonpeitoNubGeo, mat);
    nub.position.copy(dir).multiplyScalar(0.13);
    g.add(nub);
  });
  return g;
}

function buildSootSpriteRig(hasCandy) {
  const root = new THREE.Group();
  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  // Subtle soft twilight rim halo behind sootball so silhouette always reads charmingly
  const rimHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softGlowTex,
      color: new THREE.Color('#ffdba0'),
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  rimHalo.scale.set(1.25, 1.25, 1);
  rimHalo.position.set(0, 0.02, -0.22);
  rimHalo.renderOrder = 15;
  bodyRig.add(rimHalo);

  // Fuzzy soot body core + 24+ sculpted spiky soot tufts
  const core = new THREE.Mesh(sharedSootCoreGeo, sootBodyMat);
  bodyRig.add(core);

  const upAxis = new THREE.Vector3(0, 1, 0);
  SOOT_TUFT_DIRS.forEach((dir, idx) => {
    const spike = new THREE.Mesh(sharedSootSpikeGeo, sootTuftMat);
    const lenScale = 0.88 + ((idx * 37) % 10) * 0.038;
    spike.scale.set(1.0, lenScale, 1.0);
    spike.position.copy(dir).multiplyScalar(0.35);
    spike.quaternion.setFromUnitVectors(upAxis, dir);
    bodyRig.add(spike);
  });

  // Oversized expressive porcelain-white googly eyes (slightly asymmetric for hand-drawn charm!)
  const leftEyeGroup = new THREE.Group();
  leftEyeGroup.position.set(-0.145, 0.055, 0.345);
  leftEyeGroup.rotation.y = -0.18;
  const leftWhite = new THREE.Mesh(sharedSootEyeWhiteGeo, sootEyeWhiteMat);
  leftWhite.scale.setScalar(1.04);
  leftEyeGroup.add(leftWhite);

  const leftPupilGroup = new THREE.Group();
  leftPupilGroup.position.set(0.01, 0, 0.012);
  const leftPupil = new THREE.Mesh(sharedSootPupilGeo, sootPupilMat);
  const leftSpark = new THREE.Mesh(sharedSootSparkGeo, sootSparkMat);
  leftSpark.position.set(-0.016, 0.018, 0.005);
  leftPupilGroup.add(leftPupil, leftSpark);
  leftEyeGroup.add(leftPupilGroup);
  bodyRig.add(leftEyeGroup);

  const rightEyeGroup = new THREE.Group();
  rightEyeGroup.position.set(0.145, 0.068, 0.345);
  rightEyeGroup.rotation.y = 0.18;
  const rightWhite = new THREE.Mesh(sharedSootEyeWhiteGeo, sootEyeWhiteMat);
  rightWhite.scale.setScalar(0.95);
  rightEyeGroup.add(rightWhite);

  const rightPupilGroup = new THREE.Group();
  rightPupilGroup.position.set(-0.01, 0, 0.012);
  const rightPupil = new THREE.Mesh(sharedSootPupilGeo, sootPupilMat);
  const rightSpark = new THREE.Mesh(sharedSootSparkGeo, sootSparkMat);
  rightSpark.position.set(-0.015, 0.018, 0.005);
  rightPupilGroup.add(rightPupil, rightSpark);
  rightEyeGroup.add(rightPupilGroup);
  bodyRig.add(rightEyeGroup);

  // Cute spindly stick legs
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.13, -0.32, 0.03);
  const leftLeg = new THREE.Mesh(sharedStickLegGeo, sootLimbMat);
  leftLeg.position.y = -0.12;
  leftLegPivot.add(leftLeg);
  bodyRig.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.13, -0.32, 0.03);
  const rightLeg = new THREE.Mesh(sharedStickLegGeo, sootLimbMat);
  rightLeg.position.y = -0.12;
  rightLegPivot.add(rightLeg);
  bodyRig.add(rightLegPivot);

  // Optional held Konpeito star candy + raised stick arms!
  let candyGroup = null;
  let leftArmPivot = null;
  let rightArmPivot = null;

  if (hasCandy) {
    leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.26, 0.18, 0.02);
    leftArmPivot.rotation.z = -0.45;
    const leftArm = new THREE.Mesh(sharedStickArmGeo, sootLimbMat);
    leftArm.position.y = 0.12;
    leftArmPivot.add(leftArm);
    bodyRig.add(leftArmPivot);

    rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.26, 0.18, 0.02);
    rightArmPivot.rotation.z = 0.45;
    const rightArm = new THREE.Mesh(sharedStickArmGeo, sootLimbMat);
    rightArm.position.y = 0.12;
    rightArmPivot.add(rightArm);
    bodyRig.add(rightArmPivot);

    candyGroup = createKonpeitoMesh(Math.floor(Math.random() * KONPEITO_PALETTE.length));
    candyGroup.position.set(0, 0.56, 0.02);
    bodyRig.add(candyGroup);
  }

  return {
    root,
    bodyRig,
    rimHalo,
    leftPupilGroup,
    rightPupilGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    candyGroup
  };
}

// ----------------------------------------------------------------------------
// WARAWARA (わらわら — The Boy and the Heron)
// Plump marshmallow pear-drop body, stubby limbs, minimalist Miyazaki face
// ----------------------------------------------------------------------------

function createWarawaraBodyGeometry() {
  // Smooth organic marshmallow pear-drop profile
  const pts = [
    new THREE.Vector2(0.0, -0.37),
    new THREE.Vector2(0.18, -0.36),
    new THREE.Vector2(0.35, -0.29),
    new THREE.Vector2(0.43, -0.16),
    new THREE.Vector2(0.44, -0.02),
    new THREE.Vector2(0.40, 0.14),
    new THREE.Vector2(0.34, 0.29),
    new THREE.Vector2(0.24, 0.41),
    new THREE.Vector2(0.11, 0.47),
    new THREE.Vector2(0.0, 0.49)
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  return geo;
}

const sharedWaraBodyGeo = createWarawaraBodyGeometry();
const sharedWaraNubGeo = new THREE.SphereGeometry(0.11, 14, 10);
const sharedWaraFacePlaneGeo = new THREE.PlaneGeometry(0.44, 0.36, 8, 8);
// Gently curve face plane so it hugs the marshmallow belly smoothly with zero z-fighting
{
  const pos = sharedWaraFacePlaneGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const bend = -(x * x * 0.85 + y * y * 0.32);
    pos.setZ(i, bend);
  }
  sharedWaraFacePlaneGeo.computeVertexNormals();
}

const waraBodyMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color('#fffcf4'),
  emissive: new THREE.Color('#f7e8d4'),
  emissiveIntensity: 0.21,
  roughness: 0.48,
  metalness: 0.0
});

const waraFaceTextures = {};

function createWarawaraFaceTexture(mood) {
  if (waraFaceTextures[mood]) return waraFaceTextures[mood];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const ink = '#1e222e';
  const eyeY = 114;
  const lx = 80;
  const rx = 176;

  // Soft warm rosy peach cheeks
  const drawBlush = (cx, cy, r, alpha) => {
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, `rgba(255, 148, 152, ${alpha})`);
    g.addColorStop(1, 'rgba(255, 148, 152, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(lx - 24, eyeY + 28, 32, mood === 'booped' ? 0.68 : 0.48);
  drawBlush(rx + 24, eyeY + 28, 32, mood === 'booped' ? 0.68 : 0.48);

  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (mood === 'serene') {
    // Crisp expressive Miyazaki dark dot eyes with bright catchlight
    [lx, rx].forEach((ex) => {
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 14, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 4.5, eyeY - 5, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ink;
    });
    // Cute gentle smiling mouth
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.arc(128, eyeY + 22, 19, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  } else if (mood === 'happy') {
    // Joyful curved ^ ^ floating eyes
    ctx.lineWidth = 10;
    [lx, rx].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, eyeY + 10, 17, 1.15 * Math.PI, 1.85 * Math.PI);
      ctx.stroke();
    });
    // Cute gentle happy smile
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.arc(128, eyeY + 20, 17, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
  } else if (mood === 'booped') {
    // Surprised wide eyes & round 'o' mouth when bumped by cursor!
    ctx.lineWidth = 8.5;
    [lx, rx].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, eyeY, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, eyeY, 6.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.beginPath();
    ctx.ellipse(128, eyeY + 38, 14, 17, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Soft peaceful blink
    ctx.lineWidth = 8.5;
    [lx, rx].forEach((ex) => {
      ctx.beginPath();
      ctx.moveTo(ex - 15, eyeY + 2);
      ctx.quadraticCurveTo(ex, eyeY + 10, ex + 15, eyeY + 2);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.arc(128, eyeY + 22, 17, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  waraFaceTextures[mood] = tex;
  return tex;
}

['serene', 'happy', 'booped', 'blink'].forEach(createWarawaraFaceTexture);

function buildWarawaraRig() {
  const root = new THREE.Group();
  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  // Soft celestial halo behind the Warawara
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softGlowTex,
      color: new THREE.Color('#dff4ff'),
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  halo.scale.set(1.55, 1.55, 1);
  halo.position.set(0, 0.04, -0.25);
  halo.renderOrder = 15;
  bodyRig.add(halo);

  const bodyMesh = new THREE.Mesh(sharedWaraBodyGeo, waraBodyMat);
  bodyRig.add(bodyMesh);

  // Tiny marshmallow stubby arms
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.37, 0.04, 0.05);
  const leftArm = new THREE.Mesh(sharedWaraNubGeo, waraBodyMat);
  leftArm.scale.set(1.15, 0.78, 0.85);
  leftArm.position.x = -0.05;
  leftArmPivot.add(leftArm);
  bodyRig.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.37, 0.04, 0.05);
  const rightArm = new THREE.Mesh(sharedWaraNubGeo, waraBodyMat);
  rightArm.scale.set(1.15, 0.78, 0.85);
  rightArm.position.x = 0.05;
  rightArmPivot.add(rightArm);
  bodyRig.add(rightArmPivot);

  // Tiny stubby dangling feet
  const leftFootPivot = new THREE.Group();
  leftFootPivot.position.set(-0.15, -0.34, 0.04);
  const leftFoot = new THREE.Mesh(sharedWaraNubGeo, waraBodyMat);
  leftFoot.scale.set(0.85, 0.96, 0.92);
  leftFoot.position.y = -0.05;
  leftFootPivot.add(leftFoot);
  bodyRig.add(leftFootPivot);

  const rightFootPivot = new THREE.Group();
  rightFootPivot.position.set(0.15, -0.34, 0.04);
  const rightFoot = new THREE.Mesh(sharedWaraNubGeo, waraBodyMat);
  rightFoot.scale.set(0.85, 0.96, 0.92);
  rightFoot.position.y = -0.05;
  rightFootPivot.add(rightFoot);
  bodyRig.add(rightFootPivot);

  // Curved face decal conforming cleanly to the pear-shaped upper marshmallow slope
  const faceMat = new THREE.MeshBasicMaterial({
    map: waraFaceTextures.serene,
    transparent: true,
    depthWrite: false
  });
  const faceMesh = new THREE.Mesh(sharedWaraFacePlaneGeo, faceMat);
  faceMesh.position.set(0, 0.12, 0.438);
  faceMesh.rotation.x = -0.24;
  faceMesh.renderOrder = 2;
  bodyRig.add(faceMesh);

  return {
    root,
    bodyRig,
    halo,
    faceMat,
    leftArmPivot,
    rightArmPivot,
    leftFootPivot,
    rightFootPivot
  };
}

// ----------------------------------------------------------------------------
// KODAMA (木霊 — Princess Mononoke)
// Glowing pale-jade slender torso + oversized tilted oval head + rattling wobble
// ----------------------------------------------------------------------------

function createKodamaTorsoGeometry() {
  const pts = [
    new THREE.Vector2(0.0, -0.32),
    new THREE.Vector2(0.14, -0.30),
    new THREE.Vector2(0.21, -0.18),
    new THREE.Vector2(0.22, -0.02),
    new THREE.Vector2(0.16, 0.14),
    new THREE.Vector2(0.09, 0.24),
    new THREE.Vector2(0.0, 0.26)
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

const sharedKodamaTorsoGeo = createKodamaTorsoGeometry();
const sharedKodamaHeadGeo = new THREE.SphereGeometry(0.32, 22, 18);
const sharedKodamaLimbGeo = new THREE.CapsuleGeometry(0.052, 0.13, 6, 10);
const sharedKodamaFaceGeo = new THREE.PlaneGeometry(0.42, 0.38, 6, 6);
{
  const pos = sharedKodamaFaceGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, -(x * x * 1.45 + y * y * 1.1));
  }
  sharedKodamaFaceGeo.computeVertexNormals();
}

const kodamaMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color('#eefaf1'),
  emissive: new THREE.Color('#86e8b8'),
  emissiveIntensity: 0.34,
  roughness: 0.36,
  metalness: 0.0
});

const kodamaFaceTextures = {};
function createKodamaFaceTexture(rattling) {
  const key = rattling ? 'rattle' : 'calm';
  if (kodamaFaceTextures[key]) return kodamaFaceTextures[key];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.fillStyle = '#15201c';
  // Iconic asymmetrical hollow Kodama eyes!
  const scale = rattling ? 1.18 : 1.0;
  ctx.beginPath();
  ctx.ellipse(86, 108, 17 * scale, 21 * scale, -0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(168, 122, 14 * scale, 15 * scale, 0.08, 0, Math.PI * 2);
  ctx.fill();

  // Tiny hollow round mouth
  ctx.beginPath();
  ctx.ellipse(126, 166, 12 * scale, 14 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  kodamaFaceTextures[key] = tex;
  return tex;
}
createKodamaFaceTexture(false);
createKodamaFaceTexture(true);

function buildKodamaRig() {
  const root = new THREE.Group();
  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softGlowTex,
      color: new THREE.Color('#9effcf'),
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  halo.scale.set(1.45, 1.65, 1);
  halo.position.set(0, 0.16, -0.22);
  halo.renderOrder = 15;
  bodyRig.add(halo);

  const torso = new THREE.Mesh(sharedKodamaTorsoGeo, kodamaMat);
  bodyRig.add(torso);

  // Oversized asymmetric tilted head on a dedicated pivot for rattle animation!
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.36, 0.02);
  const headMesh = new THREE.Mesh(sharedKodamaHeadGeo, kodamaMat);
  headMesh.scale.set(1.08, 0.94, 0.92);
  headPivot.add(headMesh);

  const faceMat = new THREE.MeshBasicMaterial({
    map: kodamaFaceTextures.calm,
    transparent: true,
    depthWrite: false
  });
  const faceMesh = new THREE.Mesh(sharedKodamaFaceGeo, faceMat);
  faceMesh.position.set(0, 0.0, 0.305);
  faceMesh.renderOrder = 2;
  headPivot.add(faceMesh);
  bodyRig.add(headPivot);

  // Tiny arms & legs
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.21, 0.06, 0.03);
  leftArmPivot.rotation.z = 0.42;
  const leftArm = new THREE.Mesh(sharedKodamaLimbGeo, kodamaMat);
  leftArm.position.y = -0.06;
  leftArmPivot.add(leftArm);
  bodyRig.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.21, 0.06, 0.03);
  rightArmPivot.rotation.z = -0.42;
  const rightArm = new THREE.Mesh(sharedKodamaLimbGeo, kodamaMat);
  rightArm.position.y = -0.06;
  rightArmPivot.add(rightArm);
  bodyRig.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.09, -0.30, 0.02);
  const leftLeg = new THREE.Mesh(sharedKodamaLimbGeo, kodamaMat);
  leftLeg.position.y = -0.07;
  leftLegPivot.add(leftLeg);
  bodyRig.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.09, -0.30, 0.02);
  const rightLeg = new THREE.Mesh(sharedKodamaLimbGeo, kodamaMat);
  rightLeg.position.y = -0.07;
  rightLegPivot.add(rightLeg);
  bodyRig.add(rightLegPivot);

  return {
    root,
    bodyRig,
    headPivot,
    halo,
    faceMat,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot
  };
}

// ============================================================================
// 8. SPARKLE, SOOT-PUFF & STARDUST PARTICLE SYSTEM
// ============================================================================

const particleGroup = new THREE.Group();
scene.add(particleGroup);

const sharedSparkleGeo = new THREE.OctahedronGeometry(0.065, 0);
const sharedPuffGeo = new THREE.SphereGeometry(0.075, 8, 6);
const activeParticles = [];

function spawnBurstParticles(cssX, cssY, z, type, count = 7) {
  if (isReducedMotion) return;
  for (let i = 0; i < count; i++) {
    if (activeParticles.length >= MAX_PARTICLES) {
      const oldest = activeParticles.shift();
      particleGroup.remove(oldest.mesh);
      oldest.mesh.material.dispose();
    }

    let geo = sharedSparkleGeo;
    let colorHex = '#ffe28a';
    let speedMul = 1.0;
    let gravity = 280;

    if (type === 'soot-puff') {
      geo = sharedPuffGeo;
      colorHex = i % 3 === 0 ? '#ffd073' : '#2a2433';
      speedMul = 0.85;
      gravity = 120;
    } else if (type === 'soot-portal') {
      colorHex = KONPEITO_PALETTE[i % KONPEITO_PALETTE.length];
      speedMul = 1.15;
      gravity = 190;
    } else if (type === 'warawara-spark') {
      colorHex = i % 2 === 0 ? '#fff4cc' : '#a8e6ff';
      speedMul = 0.8;
      gravity = -55; // Gentle upward stardust!
    } else if (type === 'kodama-spark') {
      colorHex = i % 2 === 0 ? '#9efad0' : '#e6fff0';
      speedMul = 0.9;
      gravity = -35;
    }

    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.95,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 25;
    particleGroup.add(mesh);

    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
    const spd = (95 + Math.random() * 175) * speedMul;
    activeParticles.push({
      mesh,
      x: cssX,
      y: cssY,
      z: z + (Math.random() - 0.5) * 0.25,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - (gravity > 0 ? 55 : 25),
      vz: (Math.random() - 0.3) * 1.4,
      gravity,
      age: 0,
      life: 0.45 + Math.random() * 0.4,
      baseScale: 0.65 + Math.random() * 0.85,
      rotSpeed: (Math.random() - 0.5) * 9.0
    });
  }
}

function updateParticles(dt) {
  for (let i = activeParticles.length - 1; i >= 0; i--) {
    const p = activeParticles[i];
    p.age += dt;
    if (p.age >= p.life) {
      particleGroup.remove(p.mesh);
      p.mesh.material.dispose();
      activeParticles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.vx *= Math.pow(0.92, dt * 60);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    const t = p.age / p.life;
    const scale = p.baseScale * (1.0 - t * 0.85);
    p.mesh.position.copy(cssToWorld(p.x, p.y, p.z));
    p.mesh.scale.setScalar(Math.max(0.01, scale));
    p.mesh.rotation.z += p.rotSpeed * dt;
    p.mesh.rotation.y += p.rotSpeed * 0.7 * dt;
    p.mesh.material.opacity = (1.0 - t) * 0.92;
  }
}

// ============================================================================
// 9. CREATURE PHYSICS, AI BEHAVIORS & TACTILE CURSOR BUMPING
// ============================================================================

const creatureGroup = new THREE.Group();
scene.add(creatureGroup);

const creatures = [];

function updateSpiritTally() {
  if (!spiritTallyEl) return;
  const activeCount = creatures.filter((c) => !c.retiring).length;
  spiritTallyEl.textContent = `${activeCount} ${activeCount === 1 ? 'spirit' : 'spirits'}`;
}

function spawnSpiritFromLetter(realmId, cssX, cssY) {
  // Recycle oldest spirit cleanly if at cap so portal stays lively forever
  const activeList = creatures.filter((c) => !c.retiring);
  if (activeList.length >= MAX_CREATURES) {
    const oldest = activeList[0];
    oldest.retiring = true;
    oldest.retireAge = 0;
  }

  let rig;
  let baseScale = 0.62;
  let radiusPx = 30;

  if (realmId === 'soot') {
    const hasCandy = Math.random() < 0.62;
    rig = buildSootSpriteRig(hasCandy);
    baseScale = 0.56 + Math.random() * 0.22;
    radiusPx = Math.round(30 * (baseScale / 0.64));
  } else if (realmId === 'warawara') {
    rig = buildWarawaraRig();
    baseScale = 0.58 + Math.random() * 0.28;
    radiusPx = Math.round(34 * (baseScale / 0.68));
  } else {
    rig = buildKodamaRig();
    baseScale = 0.56 + Math.random() * 0.2;
    radiusPx = Math.round(30 * (baseScale / 0.64));
  }

  // Emerge from slightly behind the letter plane (z < 0) and pop forward into the room!
  const targetZ = 0.62 + Math.random() * 0.95;
  rig.root.scale.setScalar(0.06);
  creatureGroup.add(rig.root);

  const launchDir = Math.random() < 0.5 ? -1 : 1;
  const isFloaty = realmId === 'warawara';

  const creature = {
    realmId,
    rig,
    x: cssX + (Math.random() - 0.5) * 14,
    y: cssY + (Math.random() - 0.5) * 10,
    z: -0.32,
    targetZ,
    vx: launchDir * (65 + Math.random() * 145),
    vy: isFloaty ? -(70 + Math.random() * 125) : -(160 + Math.random() * 170),
    baseScale,
    radiusPx,
    age: 0,
    emergeDur: 0.34,
    phase: Math.random() * Math.PI * 2,
    facing: launchDir,
    // Grounding & ledge climbing (for Soot Sprites & Kodama)
    grounded: false,
    prefersLedge: !isFloaty && Math.random() < 0.34,
    scurrySpeed: 72 + Math.random() * 78,
    pauseTimer: 0,
    hopCooldown: 0.8 + Math.random() * 2.2,
    // Warawara drift currents
    driftFreqX: 0.45 + Math.random() * 0.55,
    driftFreqY: 0.38 + Math.random() * 0.5,
    targetFloatY: TOP_BAR_SAFE + 60 + Math.random() * Math.max(180, viewportH - TOP_BAR_SAFE - FOOTER_SAFE - 130),
    // Cursor bump & reaction states
    bumpCooldown: 0.28,
    startledTimer: 0,
    jellyPhase: 0,
    jellyAmp: 0,
    spinVelZ: (Math.random() - 0.5) * 5.0,
    rotZ: 0,
    // Kodama rattle state
    rattleTimer: 0,
    rattleCooldown: 1.4 + Math.random() * 3.0,
    headTilt: (Math.random() < 0.5 ? -1 : 1) * (0.12 + Math.random() * 0.14),
    // Blinking
    blinkTimer: 1.8 + Math.random() * 3.2,
    isBlinking: false,
    // Retiring / clear gust
    retiring: false,
    retireAge: 0,
    retireDur: 0.42
  };

  creatures.push(creature);
  updateSpiritTally();

  const burstType =
    realmId === 'soot'
      ? 'soot-portal'
      : realmId === 'warawara'
      ? 'warawara-spark'
      : 'kodama-spark';
  spawnBurstParticles(cssX, cssY, 0.3, burstType, 6);
}

function clearAllSpiritsWithGust() {
  if (creatures.length === 0) return;
  creatures.forEach((c) => {
    if (!c.retiring) {
      c.retiring = true;
      c.retireAge = 0;
      c.retireDur = 0.38 + Math.random() * 0.22;
      c.vx += (Math.random() - 0.3) * 260;
      c.vy -= 220 + Math.random() * 180;
      c.spinVelZ = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 5);
      const sparkType =
        c.realmId === 'soot'
          ? 'soot-portal'
          : c.realmId === 'warawara'
          ? 'warawara-spark'
          : 'kodama-spark';
      spawnBurstParticles(c.x, c.y, c.z, sparkType, 4);
    }
  });
  updateSpiritTally();
}

// Pointer tracking for cursor bump physics
let pointerCssX = -999;
let pointerCssY = -999;
let prevPointerX = -999;
let prevPointerY = -999;
let pointerVx = 0;
let pointerVy = 0;
let pointerSpeed = 0;
let pointerActive = false;
let pointerSmoothNormX = 0.5;
let pointerSmoothNormY = 0.5;

window.addEventListener(
  'pointermove',
  (ev) => {
    pointerActive = true;
    pointerCssX = ev.clientX;
    pointerCssY = ev.clientY;
  },
  { passive: true }
);

window.addEventListener(
  'pointerleave',
  () => {
    pointerActive = false;
  },
  { passive: true }
);

function updateCreatures(dt, timeSec, portalOpenAmount) {
  // Compute smooth cursor velocity (px/s)
  if (pointerActive && prevPointerX > -500 && dt > 0.0005) {
    const instVx = THREE.MathUtils.clamp((pointerCssX - prevPointerX) / dt, -1400, 1400);
    const instVy = THREE.MathUtils.clamp((pointerCssY - prevPointerY) / dt, -1400, 1400);
    pointerVx += (instVx - pointerVx) * Math.min(1, dt * 18);
    pointerVy += (instVy - pointerVy) * Math.min(1, dt * 18);
  } else {
    pointerVx *= 0.85;
    pointerVy *= 0.85;
  }
  prevPointerX = pointerCssX;
  prevPointerY = pointerCssY;
  pointerSpeed = Math.hypot(pointerVx, pointerVy);

  const floorY = viewportH - FOOTER_SAFE - 58;
  const ceilingY = TOP_BAR_SAFE + 48;
  const activePanel = getActivePanelRecord();
  const ledges = activePanel ? activePanel.ledges : [];

  // Gentle creature-to-creature soft separation so crowds stay lively & readable
  for (let i = 0; i < creatures.length; i++) {
    const a = creatures[i];
    if (a.retiring) continue;
    for (let j = i + 1; j < creatures.length; j++) {
      const b = creatures[j];
      if (b.retiring) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = (a.radiusPx + b.radiusPx) * 0.82;
      const distSq = dx * dx + dy * dy;
      if (distSq > 0.01 && distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        const overlap = (minDist - dist) / minDist;
        const nx = dx / dist;
        const ny = dy / dist;
        const push = overlap * 165 * dt;
        a.vx -= nx * push;
        b.vx += nx * push;
        if (a.realmId === 'warawara' || !a.grounded) a.vy -= ny * push * 0.7;
        if (b.realmId === 'warawara' || !b.grounded) b.vy += ny * push * 0.7;
      }
    }
  }

  for (let i = creatures.length - 1; i >= 0; i--) {
    const c = creatures[i];
    c.age += dt;
    if (c.bumpCooldown > 0) c.bumpCooldown -= dt;
    if (c.startledTimer > 0) c.startledTimer -= dt;
    if (c.jellyAmp > 0.002) {
      c.jellyPhase += dt * 17.0;
      c.jellyAmp *= Math.pow(0.87, dt * 60);
    }

    // Handle retiring (Clear button / realm switch breeze)
    if (c.retiring) {
      c.retireAge += dt;
      if (c.retireAge >= c.retireDur) {
        creatureGroup.remove(c.rig.root);
        creatures.splice(i, 1);
        updateSpiritTally();
        continue;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy -= 180 * dt;
      c.rotZ += c.spinVelZ * dt;
      const fade = 1.0 - c.retireAge / c.retireDur;
      c.rig.root.position.copy(cssToWorld(c.x, c.y, c.z));
      c.rig.root.scale.setScalar(Math.max(0.01, c.baseScale * fade));
      c.rig.bodyRig.rotation.z = c.rotZ;
      continue;
    }

    // Smooth 3D pop-out from inside the glowing letter portal (z: -0.32 -> targetZ)
    const emergeT = Math.min(1, c.age / c.emergeDur);
    // Cute elastic overshoot pop-in
    const popScale =
      emergeT < 1
        ? 0.08 + 0.92 * (1 + Math.sin(emergeT * Math.PI * 1.15) * 0.22 * (1 - emergeT) - Math.pow(1 - emergeT, 3))
        : 1.0;
    c.z = THREE.MathUtils.lerp(-0.32, c.targetZ, Math.min(1, emergeT * 1.35));

    // ------------------------------------------------------------------
    // TACTILE CURSOR BUMP PHYSICS (ALL 3 REALM SPECIES!)
    // ------------------------------------------------------------------
    if (pointerActive && c.bumpCooldown <= 0 && emergeT > 0.45) {
      const dx = c.x - pointerCssX;
      const dy = c.y - pointerCssY;
      const dist = Math.hypot(dx, dy);
      const bumpRadius = c.radiusPx + 26 + Math.min(26, pointerSpeed * 0.025);

      if (dist < bumpRadius) {
        const nx = dist > 1 ? dx / dist : Math.random() < 0.5 ? -1 : 1;
        const ny = dist > 1 ? dy / dist : -1;
        const speedBoost = THREE.MathUtils.clamp(pointerSpeed * 0.52, 160, 560);

        if (c.realmId === 'warawara') {
          // Buoyant squishy marshmallow boop!
          c.vx += nx * (150 + speedBoost * 0.45) + pointerVx * 0.36;
          c.vy += ny * (135 + speedBoost * 0.38) + pointerVy * 0.32 - 65;
          c.vx = THREE.MathUtils.clamp(c.vx, -520, 520);
          c.vy = THREE.MathUtils.clamp(c.vy, -460, 460);
          c.jellyAmp = 0.28;
          c.jellyPhase = 0;
          c.spinVelZ = (nx >= 0 ? -1 : 1) * (3.2 + Math.random() * 2.5);
          c.startledTimer = 0.95;
          spawnBurstParticles(c.x, c.y, c.z + 0.1, 'warawara-spark', 6);
        } else if (c.realmId === 'soot') {
          // Comical soot-sprite scatter tumble + soot puff!
          c.grounded = false;
          c.vx = nx * (190 + speedBoost * 0.55) + pointerVx * 0.4;
          c.vy = -(245 + Math.min(220, speedBoost * 0.45));
          c.vx = THREE.MathUtils.clamp(c.vx, -620, 620);
          c.spinVelZ = (c.vx >= 0 ? -1 : 1) * (7.5 + Math.random() * 5.0);
          c.jellyAmp = 0.22;
          c.jellyPhase = 0;
          c.startledTimer = 1.05;
          spawnBurstParticles(c.x, c.y, c.z + 0.1, 'soot-puff', 7);
        } else {
          // Kodama startled hop + frantic head rattle!
          c.grounded = false;
          c.vx = nx * (170 + speedBoost * 0.48) + pointerVx * 0.35;
          c.vy = -(220 + Math.min(180, speedBoost * 0.38));
          c.vx = THREE.MathUtils.clamp(c.vx, -540, 540);
          c.rattleTimer = 1.1;
          c.startledTimer = 1.1;
          c.jellyAmp = 0.2;
          c.jellyPhase = 0;
          spawnBurstParticles(c.x, c.y, c.z + 0.1, 'kodama-spark', 6);
        }
        c.bumpCooldown = 0.22;
      }
    }

    // ------------------------------------------------------------------
    // SPECIES-SPECIFIC MOVEMENT & PERSONALITY
    // ------------------------------------------------------------------
    if (c.realmId === 'warawara') {
      // Weightless buoyant floating across the whole sky-sea!
      const breezeX = Math.sin(timeSec * c.driftFreqX + c.phase) * 38;
      const breezeY = Math.cos(timeSec * c.driftFreqY + c.phase * 1.3) * 28;
      const gentleRise = (c.targetFloatY - c.y) * 0.42;

      c.vx += (breezeX - c.vx * 0.55) * dt * 1.4;
      c.vy += (breezeY + gentleRise - c.vy * 0.55) * dt * 1.4;

      c.x += c.vx * dt;
      c.y += c.vy * dt;

      // Soft squishy bounces off viewport edges
      const marginX = c.radiusPx + 18;
      if (c.x < marginX) {
        c.x = marginX;
        c.vx = Math.abs(c.vx) * 0.72 + 28;
        c.jellyAmp = Math.max(c.jellyAmp, 0.12);
      } else if (c.x > viewportW - marginX) {
        c.x = viewportW - marginX;
        c.vx = -Math.abs(c.vx) * 0.72 - 28;
        c.jellyAmp = Math.max(c.jellyAmp, 0.12);
      }
      if (c.y < ceilingY + 12) {
        c.y = ceilingY + 12;
        c.vy = Math.abs(c.vy) * 0.65 + 18;
      } else if (c.y > floorY - 22) {
        c.y = floorY - 22;
        c.vy = -Math.abs(c.vy) * 0.65 - 24;
      }

      // Gently return upright after cursor spin
      c.rotZ += c.spinVelZ * dt;
      c.spinVelZ *= Math.pow(0.92, dt * 60);
      const targetTilt = THREE.MathUtils.clamp(-c.vx * 0.0014, -0.26, 0.26);
      c.rotZ += (targetTilt - c.rotZ) * Math.min(1, dt * 4.5);

      // Periodic blinking & joyful face expressions
      c.blinkTimer -= dt;
      if (c.blinkTimer <= 0) {
        c.isBlinking = !c.isBlinking;
        c.blinkTimer = c.isBlinking ? 0.14 : 2.2 + Math.random() * 3.0;
      }
      const wantedMood =
        c.startledTimer > 0
          ? 'booped'
          : c.isBlinking
          ? 'blink'
          : c.vy < -26
          ? 'happy'
          : 'serene';
      if (c.rig.faceMat.map !== waraFaceTextures[wantedMood]) {
        c.rig.faceMat.map = waraFaceTextures[wantedMood];
        c.rig.faceMat.needsUpdate = true;
      }

      // Cute floating stubby arms & kicking feet
      const wave = Math.sin(timeSec * 4.2 + c.phase);
      c.rig.leftArmPivot.rotation.z = 0.25 + wave * 0.28 + (c.startledTimer > 0 ? 0.6 : 0);
      c.rig.rightArmPivot.rotation.z = -0.25 - wave * 0.28 - (c.startledTimer > 0 ? 0.6 : 0);
      c.rig.leftFootPivot.rotation.x = Math.sin(timeSec * 5.2 + c.phase) * 0.35;
      c.rig.rightFootPivot.rotation.x = -Math.sin(timeSec * 5.2 + c.phase) * 0.35;
      c.rig.halo.material.opacity = 0.24 + portalOpenAmount * 0.28;

      // Subtle marshmallow breathing puff + squishy cursor-boop jelly wobble
      const breath = 1.0 + Math.sin(timeSec * 2.2 + c.phase) * 0.045;
      const jelly = Math.sin(c.jellyPhase) * c.jellyAmp;
      const s = c.baseScale * popScale * breath;
      c.rig.root.scale.set(s * (1 + jelly), s * (1 - jelly * 0.85), s * (1 + jelly * 0.4));
      c.rig.bodyRig.rotation.set(
        Math.sin(timeSec * 1.5 + c.phase) * 0.08,
        THREE.MathUtils.clamp(c.vx * 0.0018, -0.35, 0.35),
        c.rotZ
      );
    } else {
      // ------------------------------------------------------------------
      // CRAWLING / SCURRYING / HOPPING CREATURES (SOOT SPRITES & KODAMA)
      // ------------------------------------------------------------------
      const prevY = c.y;
      if (!c.grounded) {
        c.vy += 880 * dt; // Crisp playful Ghibli cartoon gravity
        c.vx *= Math.pow(0.988, dt * 60);
      } else {
        // Scurrying & playful little pauses/hops
        if (c.pauseTimer > 0) {
          c.pauseTimer -= dt;
          c.vx *= Math.pow(0.82, dt * 60);
        } else {
          const desiredVx = c.facing * c.scurrySpeed * (c.startledTimer > 0 ? 1.55 : 1.0);
          c.vx += (desiredVx - c.vx) * Math.min(1, dt * 8.0);
          if (Math.random() < dt * 0.22) {
            c.pauseTimer = 0.45 + Math.random() * 0.85;
            if (Math.random() < 0.42) c.facing *= -1;
          }
        }

        // Occasional joyful little hop
        c.hopCooldown -= dt;
        if (c.hopCooldown <= 0 && c.pauseTimer <= 0) {
          c.grounded = false;
          c.vy = -(185 + Math.random() * 115);
          c.hopCooldown = 1.8 + Math.random() * 3.4;
          if (Math.random() < 0.35) c.facing *= -1;
        }
      }

      c.x += c.vx * dt;
      c.y += c.vy * dt;

      // Side wall bounce so buddies never wander offscreen
      const marginX = c.radiusPx + 14;
      if (c.x < marginX) {
        c.x = marginX;
        c.vx = Math.abs(c.vx) * 0.7 + 45;
        c.facing = 1;
      } else if (c.x > viewportW - marginX) {
        c.x = viewportW - marginX;
        c.vx = -Math.abs(c.vx) * 0.7 - 45;
        c.facing = -1;
      }
      if (c.y < ceilingY) {
        c.y = ceilingY;
        c.vy = Math.abs(c.vy) * 0.45;
      }

      // Check landing on text baseline ledges (for ledge-preferring buddies!)
      let landedSurfaceY = null;
      if (c.prefersLedge && c.vy >= 0 && c.startledTimer <= 0) {
        for (let l = 0; l < ledges.length; l++) {
          const ledge = ledges[l];
          if (c.x >= ledge.left && c.x <= ledge.right) {
            const standY = ledge.y - c.radiusPx * 0.72;
            if (prevY <= standY + 12 && c.y >= standY) {
              landedSurfaceY = standY;
              break;
            }
          }
        }
      }

      // If walking on a text ledge and walked past its edge, drop gracefully!
      if (c.grounded && c.y < floorY - 8) {
        let stillSupported = false;
        for (let l = 0; l < ledges.length; l++) {
          const ledge = ledges[l];
          const standY = ledge.y - c.radiusPx * 0.72;
          if (c.x >= ledge.left && c.x <= ledge.right && Math.abs(c.y - standY) < 10) {
            stillSupported = true;
            c.y = standY;
            break;
          }
        }
        if (!stillSupported) {
          c.grounded = false;
        }
      }

      // Main viewport floor landing
      if (landedSurfaceY === null && c.y >= floorY) {
        landedSurfaceY = floorY;
      }

      if (landedSurfaceY !== null) {
        const impactVy = c.vy;
        c.y = landedSurfaceY;
        if (impactVy > 220) {
          c.vy = -impactVy * 0.28;
          c.grounded = false;
          c.jellyAmp = 0.2;
          c.jellyPhase = 0;
          if (c.realmId === 'soot') {
            spawnBurstParticles(c.x, c.y + 10, c.z, 'soot-puff', 3);
          }
        } else {
          c.vy = 0;
          c.grounded = true;
          if (impactVy > 90) {
            c.jellyAmp = 0.14;
            c.jellyPhase = 0;
          }
        }
      }

      // Spin recovery when grounded
      if (!c.grounded) {
        c.rotZ += c.spinVelZ * dt;
        c.spinVelZ *= Math.pow(0.95, dt * 60);
      } else {
        c.spinVelZ = 0;
        const waddle = Math.abs(c.vx) > 12 ? Math.sin(timeSec * 16 + c.phase) * 0.08 : 0;
        c.rotZ += (waddle - c.rotZ) * Math.min(1, dt * 14);
      }

      const jelly = Math.sin(c.jellyPhase) * c.jellyAmp;
      const s = c.baseScale * popScale;
      c.rig.root.scale.set(s * (1 + jelly), s * (1 - jelly * 0.9), s * (1 + jelly * 0.35));

      if (c.realmId === 'soot') {
        // Soot Sprite: frantic leg patter + pupils tracking cursor + panic pinpoint eyes!
        const speedNorm = Math.min(1, Math.abs(c.vx) / 70);
        const legCycle = c.grounded ? Math.sin(timeSec * 22 + c.phase) * 0.65 * speedNorm : Math.sin(timeSec * 28 + c.phase) * 0.85;
        c.rig.leftLegPivot.rotation.x = legCycle;
        c.rig.rightLegPivot.rotation.x = -legCycle;

        if (c.rig.candyGroup) {
          c.rig.candyGroup.rotation.y += dt * 1.4;
          c.rig.candyGroup.position.y = 0.55 + Math.abs(Math.sin(timeSec * 11 + c.phase)) * 0.04 * speedNorm;
        }

        // Googly pupils follow cursor gently & shrink to comical panic dots when bumped!
        const lookDx = pointerActive ? THREE.MathUtils.clamp((pointerCssX - c.x) / 260, -1, 1) : c.facing * 0.25;
        const lookDy = pointerActive ? THREE.MathUtils.clamp((c.y - pointerCssY) / 260, -1, 1) : 0.08;
        c.rig.leftPupilGroup.position.set(0.01 + lookDx * 0.048, lookDy * 0.048, 0.012);
        c.rig.rightPupilGroup.position.set(-0.01 + lookDx * 0.048, lookDy * 0.048, 0.012);
        const pupilScale = c.startledTimer > 0 ? 0.56 : 1.0;
        c.rig.leftPupilGroup.scale.setScalar(pupilScale);
        c.rig.rightPupilGroup.scale.setScalar(pupilScale);

        c.rig.rimHalo.material.opacity = 0.06 + portalOpenAmount * 0.28;
        c.rig.bodyRig.rotation.set(0, THREE.MathUtils.clamp(c.vx * 0.0022, -0.35, 0.35), c.rotZ);
      } else {
        // Kodama: curious head tilt + iconic rapid rattling head wobble!
        c.rattleCooldown -= dt;
        if (c.rattleCooldown <= 0 && c.grounded && c.rattleTimer <= 0) {
          c.rattleTimer = 0.85;
          c.rattleCooldown = 2.8 + Math.random() * 4.2;
          c.pauseTimer = Math.max(c.pauseTimer, 0.9);
          c.headTilt = (Math.random() < 0.5 ? -1 : 1) * (0.48 + Math.random() * 0.22);
        }

        let headRotZ = c.headTilt * 0.45;
        let headRotY = 0;
        if (c.rattleTimer > 0) {
          c.rattleTimer -= dt;
          headRotZ = c.headTilt + Math.sin(timeSec * 46 + c.phase) * 0.28;
          headRotY = Math.cos(timeSec * 42 + c.phase) * 0.24;
          if (c.rig.faceMat.map !== kodamaFaceTextures.rattle) {
            c.rig.faceMat.map = kodamaFaceTextures.rattle;
            c.rig.faceMat.needsUpdate = true;
          }
        } else if (c.rig.faceMat.map !== kodamaFaceTextures.calm) {
          c.rig.faceMat.map = kodamaFaceTextures.calm;
          c.rig.faceMat.needsUpdate = true;
        }

        c.rig.headPivot.rotation.set(0, headRotY, headRotZ);

        const speedNorm = Math.min(1, Math.abs(c.vx) / 60);
        const stride = Math.sin(timeSec * 14 + c.phase) * 0.55 * speedNorm;
        c.rig.leftLegPivot.rotation.x = stride;
        c.rig.rightLegPivot.rotation.x = -stride;
        c.rig.leftArmPivot.rotation.x = -stride * 0.6;
        c.rig.rightArmPivot.rotation.x = stride * 0.6;
        c.rig.halo.material.opacity = 0.16 + portalOpenAmount * 0.34;
        c.rig.bodyRig.rotation.set(0, THREE.MathUtils.clamp(c.vx * 0.0024, -0.35, 0.35), c.rotZ);
      }
    }

    c.rig.root.position.copy(cssToWorld(c.x, c.y, c.z));
  }
}

// ============================================================================
// 10. PER-CHARACTER SELECTION PORTAL TRACKING & CREATURE SPILLING
// ============================================================================

let hasActivePortal = false;
let selectedLetterPoints = [];
let portalCenterTarget = new THREE.Vector2(0.5, 0.52);
let portalCenterSmooth = new THREE.Vector2(0.5, 0.52);
let portalOpenSmooth = 0.0;
let lastSelectionKey = '';
let lastDragSpawnMs = 0;
let portalTrickleAccum = 0;
let portalSparkleAccum = 0;

function extractSelectionLetterPoints(selection, panelEl) {
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }

  const range = selection.getRangeAt(0);
  const text = selection.toString().trim();
  if (!text) return null;

  // Verify selection touches the active spread panel
  if (!panelEl.contains(range.commonAncestorContainer) && !range.intersectsNode(panelEl)) {
    return null;
  }

  // Collect exact individual character rects via TreeWalker for accurate letter-by-letter pouring
  const charPoints = [];
  const walker = document.createTreeWalker(
    range.commonAncestorContainer.nodeType === Node.TEXT_NODE
      ? range.commonAncestorContainer.parentNode
      : range.commonAncestorContainer,
    NodeFilter.SHOW_TEXT
  );

  const charRange = document.createRange();
  let node = walker.nextNode();
  const candidates = [];

  while (node) {
    if (panelEl.contains(node) && range.intersectsNode(node)) {
      const str = node.nodeValue || '';
      const startOff = node === range.startContainer ? range.startOffset : 0;
      const endOff = node === range.endContainer ? range.endOffset : str.length;
      for (let idx = startOff; idx < endOff; idx++) {
        if (!/\s/.test(str[idx])) {
          candidates.push({ node, idx });
        }
      }
    }
    node = walker.nextNode();
  }

  // Sample up to 32 evenly spaced characters so even selecting the whole page is instant (< 1ms)
  const step = Math.max(1, Math.ceil(candidates.length / 32));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < candidates.length; i += step) {
    const c = candidates[i];
    try {
      charRange.setStart(c.node, c.idx);
      charRange.setEnd(c.node, c.idx + 1);
      const rect = charRange.getBoundingClientRect();
      if (rect.width > 1 && rect.height > 1) {
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.52;
        charPoints.push({ x: cx, y: cy, w: rect.width, h: rect.height });
        minX = Math.min(minX, rect.left);
        minY = Math.min(minY, rect.top);
        maxX = Math.max(maxX, rect.right);
        maxY = Math.max(maxY, rect.bottom);
      }
    } catch (_err) {
      // Ignore transient range edge errors
    }
  }

  // Fallback to range.getClientRects() if individual char scan yielded nothing
  if (charPoints.length === 0) {
    const rects = Array.from(range.getClientRects()).filter((r) => r.width > 2 && r.height > 2);
    rects.forEach((r) => {
      charPoints.push({
        x: r.left + r.width * 0.5,
        y: r.top + r.height * 0.52,
        w: r.width,
        h: r.height
      });
      minX = Math.min(minX, r.left);
      minY = Math.min(minY, r.top);
      maxX = Math.max(maxX, r.right);
      maxY = Math.max(maxY, r.bottom);
    });
  }

  if (charPoints.length === 0) return null;

  return {
    text,
    points: charPoints,
    centerX: (minX + maxX) * 0.5,
    centerY: (minY + maxY) * 0.5
  };
}

function spillFromPortalPoints(points, count) {
  if (!points || points.length === 0) return;
  for (let i = 0; i < count; i++) {
    const pt = points[Math.floor(Math.random() * points.length)];
    spawnSpiritFromLetter(activeRealmId, pt.x, pt.y);
  }
}

function handleSelectionUpdate(isReleaseBurst = false) {
  const activePanel = getActivePanelRecord();
  if (!activePanel) return;

  const sel = window.getSelection();
  const data = extractSelectionLetterPoints(sel, activePanel.el);

  // Always request an immediate HIC repaint so #ff00ff glyph masks update instantaneously!
  activePanel.dirty = true;
  if (supportsNativeHIC && typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }

  if (!data) {
    hasActivePortal = false;
    selectedLetterPoints = [];
    lastSelectionKey = '';
    document.body.classList.remove('portal-active');
    if (portalHintEl) {
      portalHintEl.textContent = REALM_CONFIG[activeRealmId].hintResting;
    }
    return;
  }

  hasActivePortal = true;
  selectedLetterPoints = data.points;
  portalCenterTarget.set(
    THREE.MathUtils.clamp(data.centerX / Math.max(1, viewportW), 0.08, 0.92),
    THREE.MathUtils.clamp(1.0 - data.centerY / Math.max(1, viewportH), 0.08, 0.92)
  );

  document.body.classList.add('portal-active');
  if (portalHintEl) {
    portalHintEl.textContent = REALM_CONFIG[activeRealmId].hintPortal;
  }

  const now = performance.now();
  const selKey = `${activeRealmId}:${data.text.length}:${data.text.slice(0, 12)}`;

  if (isReleaseBurst) {
    // Joyful cascade bursting directly out of the newly highlighted letters!
    const burstCount = Math.min(7, Math.max(4, Math.ceil(data.points.length * 0.65)));
    spillFromPortalPoints(data.points, burstCount);
    lastDragSpawnMs = now;
    lastSelectionKey = selKey;
  } else if (selKey !== lastSelectionKey && now - lastDragSpawnMs > 105) {
    // Immediate live spilling as user drags across big letters!
    const newestPt = data.points[data.points.length - 1];
    spawnSpiritFromLetter(activeRealmId, newestPt.x, newestPt.y);
    if (data.points.length > 3 && Math.random() < 0.45) {
      const randPt = data.points[Math.floor(Math.random() * data.points.length)];
      spawnSpiritFromLetter(activeRealmId, randPt.x, randPt.y);
    }
    lastDragSpawnMs = now;
    lastSelectionKey = selKey;
  }
}

document.addEventListener('selectionchange', () => {
  handleSelectionUpdate(false);
});

window.addEventListener('pointerup', () => {
  // Let browser finalize selection on mouseup/double-click before release cascade
  requestAnimationFrame(() => {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
      handleSelectionUpdate(true);
    }
  });
});

// ============================================================================
// 11. ACCESSIBLE REALM TABS, CLEAR & PAUSE CONTROLS
// ============================================================================

function activateRealm(targetRealmId, { focusTab = false } = {}) {
  if (!REALM_CONFIG[targetRealmId]) return;
  const changed = targetRealmId !== activeRealmId;
  activeRealmId = targetRealmId;
  document.body.dataset.realm = targetRealmId;

  // Clear selection smoothly when switching exhibition rooms
  const sel = window.getSelection();
  if (sel && !sel.isCollapsed) {
    sel.removeAllRanges();
  }
  hasActivePortal = false;
  selectedLetterPoints = [];
  lastSelectionKey = '';
  document.body.classList.remove('portal-active');

  if (changed) {
    clearAllSpiritsWithGust();
  }

  // Update tab buttons (aria-selected + focusgroupstart)
  tabButtons.forEach((btn) => {
    const isSelected = btn.dataset.realmTarget === targetRealmId;
    btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    if (isSelected) {
      btn.setAttribute('focusgroupstart', '');
      if (focusTab) btn.focus();
    } else {
      btn.removeAttribute('focusgroupstart');
    }
  });

  // Update tabpanels (hidden="until-found" for inactive panels)
  panelRecords.forEach((rec) => {
    const isCurrent = rec.realmId === targetRealmId;
    if (isCurrent) {
      rec.el.removeAttribute('hidden');
      rec.dirty = true;
      rec.lastTransform = null;
    } else {
      rec.el.setAttribute('hidden', 'until-found');
      rec.mesh.visible = false;
    }
  });

  if (portalHintEl) {
    portalHintEl.textContent = REALM_CONFIG[targetRealmId].hintResting;
  }

  // Retint ambient drifting motes for the new realm
  const palette = REALM_CONFIG[targetRealmId].moteColors;
  ambientMotes.forEach((m) => {
    m.material.color.set(palette[m.userData.colorIdx % palette.length]);
  });

  recomputeActivePanelLayout();
  if (supportsNativeHIC && typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
}

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    activateRealm(btn.dataset.realmTarget);
  });
});

// Reveal hidden panel automatically if user uses browser Find-in-Page (`Ctrl+F`)
panelRecords.forEach((rec) => {
  rec.el.addEventListener('beforematch', () => {
    activateRealm(rec.realmId);
  });
});

// Progressive keyboard fallback for arrow navigation when `focusgroup` isn't supported yet
if (tablistEl && !('focusGroup' in HTMLElement.prototype)) {
  tablistEl.addEventListener('keydown', (ev) => {
    const idx = tabButtons.indexOf(document.activeElement);
    if (idx === -1) return;
    let nextIdx = -1;
    if (ev.key === 'ArrowRight') nextIdx = (idx + 1) % tabButtons.length;
    else if (ev.key === 'ArrowLeft') nextIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
    else if (ev.key === 'Home') nextIdx = 0;
    else if (ev.key === 'End') nextIdx = tabButtons.length - 1;
    if (nextIdx !== -1) {
      ev.preventDefault();
      activateRealm(tabButtons[nextIdx].dataset.realmTarget, { focusTab: true });
    }
  });
}

if (btnClear) {
  btnClear.addEventListener('click', () => {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) {
      sel.removeAllRanges();
    }
    hasActivePortal = false;
    selectedLetterPoints = [];
    lastSelectionKey = '';
    document.body.classList.remove('portal-active');
    if (portalHintEl) {
      portalHintEl.textContent = REALM_CONFIG[activeRealmId].hintResting;
    }
    clearAllSpiritsWithGust();
    const activePanel = getActivePanelRecord();
    if (activePanel) activePanel.dirty = true;
    if (supportsNativeHIC && typeof canvas.requestPaint === 'function') {
      canvas.requestPaint();
    }
  });
}

if (btnPause) {
  btnPause.addEventListener('click', () => {
    isMotionPaused = !isMotionPaused;
    btnPause.textContent = isMotionPaused ? 'Play' : 'Pause';
  });
}

prefersReducedMotionQuery.addEventListener('change', (ev) => {
  isReducedMotion = ev.matches;
});

// ============================================================================
// 12. LAYOUT CENTERING, LEDGE EXTRACTION & RESIZE OBSERVER
// ============================================================================

function recomputeActivePanelLayout() {
  const panel = getActivePanelRecord();
  if (!panel) return;

  panel.width = Math.max(300, panel.el.offsetWidth || Math.min(1160, Math.round(viewportW * 0.94)));
  panel.height = Math.max(300, panel.el.offsetHeight || Math.min(620, Math.round(viewportH * 0.74)));

  panel.screenX = Math.round((viewportW - panel.width) * 0.5);
  const availH = viewportH - TOP_BAR_SAFE - FOOTER_SAFE;
  panel.screenY = Math.max(TOP_BAR_SAFE - 6, Math.round(TOP_BAR_SAFE + (availH - panel.height) * 0.44));

  // Extract walkable horizontal ledges along the folio hairline and giant display lines!
  const ledges = [];
  const panelRect = panel.el.getBoundingClientRect();
  const baseLeft = panelRect.width > 10 ? panelRect.left : panel.screenX;
  const baseTop = panelRect.height > 10 ? panelRect.top : panel.screenY;

  const folioRow = panel.el.querySelector('.spread-folio-row');
  if (folioRow) {
    const r = folioRow.getBoundingClientRect();
    const relLeft = r.left - baseLeft;
    const relTop = r.bottom - baseTop;
    if (r.width > 80) {
      ledges.push({
        left: panel.screenX + relLeft + 16,
        right: panel.screenX + relLeft + r.width - 16,
        y: panel.screenY + relTop
      });
    }
  }

  panel.el.querySelectorAll('.display-line').forEach((lineEl) => {
    const r = lineEl.getBoundingClientRect();
    const relLeft = r.left - baseLeft;
    const relBot = r.bottom - baseTop;
    if (r.width > 80) {
      ledges.push({
        left: panel.screenX + relLeft + 12,
        right: panel.screenX + relLeft + r.width - 12,
        y: panel.screenY + relBot - 4
      });
    }
  });

  panel.ledges = ledges;
  panel.lastTransform = null;
}

function syncCanvasBackingSize(entry) {
  const cssW = Math.max(1, entry ? entry.contentRect.width : canvas.clientWidth || window.innerWidth);
  const cssH = Math.max(1, entry ? entry.contentRect.height : canvas.clientHeight || window.innerHeight);

  if (entry && entry.devicePixelContentBoxSize && entry.devicePixelContentBoxSize[0]) {
    canvas.width = Math.max(1, entry.devicePixelContentBoxSize[0].inlineSize);
    canvas.height = Math.max(1, entry.devicePixelContentBoxSize[0].blockSize);
  } else {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
  }

  scaleX = canvas.width / cssW;
  scaleY = canvas.height / cssH;
  renderer.setViewport(0, 0, canvas.width, canvas.height);

  updateProjectionMetrics();

  backdropUniforms.uResolution.value.set(viewportW, viewportH);

  // Size backdrop plane generously to cover full frustum at z = -5.5
  const bgDist = CAM_Z - backdropMesh.position.z;
  const bgH = 2 * bgDist * Math.tan(THREE.MathUtils.degToRad(CAM_FOV * 0.5)) * 1.06;
  const bgW = bgH * (viewportW / viewportH);
  backdropMesh.scale.set(bgW, bgH, 1);

  panelRecords.forEach((p) => {
    p.dirty = true;
    p.material.uniforms.uDpr.value = scaleX;
  });

  recomputeActivePanelLayout();

  if (supportsNativeHIC && typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
}

const resizeObserver = new ResizeObserver(([entry]) => {
  syncCanvasBackingSize(entry);
});

const supportsDpcBox =
  typeof ResizeObserverEntry !== 'undefined' &&
  'devicePixelContentBoxSize' in ResizeObserverEntry.prototype;

resizeObserver.observe(canvas, supportsDpcBox ? { box: 'device-pixel-content-box' } : {});
syncCanvasBackingSize(null);

// ============================================================================
// 13. MAIN RENDER, HTML-IN-CANVAS PAINT & DOM GEOMETRY SYNC LOOP
// ============================================================================

let lastFrameMs = performance.now();
let paintedThisFrame = false;

const _cTL = new THREE.Vector3();
const _cTR = new THREE.Vector3();
const _cBL = new THREE.Vector3();

function bindNativeTextureToPanel(panel) {
  const texProps = renderer.properties.get(panel.nativeThreeTexture);
  texProps.__webglTexture = panel.nativeGLTexture;
  texProps.__webglInit = true;
  panel.material.uniforms.uHtmlTex.value = panel.nativeThreeTexture;
  panel.material.uniforms.uHasTexture.value = 1.0;
  panel.material.uniforms.uTexSize.value.set(
    Math.max(1, panel.textureState.width),
    Math.max(1, panel.textureState.height)
  );
  panel.hasUploaded = true;
}

function renderFrame(nowMs, changedElementsSet = null) {
  const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
  lastFrameMs = nowMs;
  const dt = isMotionPaused ? 0 : rawDt;
  const timeSec = nowMs * 0.001;

  // Smoothly interpolate whole-room palette toward active realm
  const cfg = REALM_CONFIG[activeRealmId];
  const colorLerp = Math.min(1, rawDt * 4.2);
  backdropUniforms.uDayTop.value.lerp(cfg.dayBgTop, colorLerp);
  backdropUniforms.uDayBot.value.lerp(cfg.dayBgBot, colorLerp);
  backdropUniforms.uDayWashA.value.lerp(cfg.dayWashA, colorLerp);
  backdropUniforms.uDayWashB.value.lerp(cfg.dayWashB, colorLerp);
  backdropUniforms.uNightTop.value.lerp(cfg.nightBgTop, colorLerp);
  backdropUniforms.uNightBot.value.lerp(cfg.nightBgBot, colorLerp);
  backdropUniforms.uNightGlowA.value.lerp(cfg.nightGlowA, colorLerp);
  backdropUniforms.uNightGlowB.value.lerp(cfg.nightGlowB, colorLerp);
  backdropUniforms.uNightHorizon.value.lerp(cfg.nightHorizon, colorLerp);

  // Smoothly open/close whole-room twilight transformation when letters are selected
  const portalTarget = hasActivePortal ? 1.0 : 0.0;
  const openRate = hasActivePortal ? 4.4 : 2.8;
  portalOpenSmooth += (portalTarget - portalOpenSmooth) * Math.min(1, rawDt * openRate);
  portalCenterSmooth.lerp(portalCenterTarget, Math.min(1, rawDt * 6.0));

  const targetPtrX = pointerActive ? THREE.MathUtils.clamp(pointerCssX / viewportW, 0, 1) : 0.5;
  const targetPtrY = pointerActive ? THREE.MathUtils.clamp(1.0 - pointerCssY / viewportH, 0, 1) : 0.5;
  pointerSmoothNormX += (targetPtrX - pointerSmoothNormX) * Math.min(1, rawDt * 7.0);
  pointerSmoothNormY += (targetPtrY - pointerSmoothNormY) * Math.min(1, rawDt * 7.0);

  backdropUniforms.uTime.value = timeSec;
  backdropUniforms.uPortalOpen.value = portalOpenSmooth;
  backdropUniforms.uPortalCenter.value.copy(portalCenterSmooth);
  backdropUniforms.uPointer.value.set(pointerSmoothNormX, pointerSmoothNormY);

  // Dynamically tune 3D studio lights so creatures glow magically in twilight!
  rimLightA.color.lerp(cfg.nightGlowA, colorLerp);
  rimLightB.color.lerp(cfg.nightGlowB, colorLerp);
  rimLightA.intensity = 0.65 + portalOpenSmooth * 1.15;
  rimLightB.intensity = 0.55 + portalOpenSmooth * 0.9;
  hemiLight.intensity = 1.4 - portalOpenSmooth * 0.22;

  // Ambient floating spirit motes (gently brighten when portal opens)
  const spanX = viewportW * worldPerPx * 1.15;
  const spanY = viewportH * worldPerPx * 1.15;
  ambientMotes.forEach((sprite) => {
    const d = sprite.userData;
    if (!isMotionPaused && !isReducedMotion) {
      d.yNorm += d.vy * dt * (1 + portalOpenSmooth * 0.8);
      if (d.yNorm > 1.15) {
        d.yNorm = -0.15;
        d.xNorm = Math.random();
      }
    }
    const xOff = Math.sin(timeSec * d.swayFreq + d.phase) * d.swayAmp;
    sprite.position.set(
      (d.xNorm + xOff - 0.5) * spanX,
      (d.yNorm - 0.5) * spanY,
      d.z
    );
    const pulse = 0.72 + 0.28 * Math.sin(timeSec * 2.4 + d.phase);
    const s = d.baseScale * (0.85 + portalOpenSmooth * 0.55) * pulse;
    sprite.scale.set(s, s, 1);
    sprite.material.opacity = (0.14 + portalOpenSmooth * 0.58) * pulse;
  });

  // Active typography spread panel: texture upload, portal shader & DOM geometry sync
  const activePanel = getActivePanelRecord();
  if (activePanel) {
    // Re-measure if font load or resize changed element dimensions
    const curW = activePanel.el.offsetWidth;
    const curH = activePanel.el.offsetHeight;
    if (curW > 100 && curH > 100 && (Math.abs(curW - activePanel.width) > 2 || Math.abs(curH - activePanel.height) > 2)) {
      recomputeActivePanelLayout();
      activePanel.dirty = true;
    }

    if (supportsNativeHIC) {
      activePanel.mesh.visible = true;
      const worldW = activePanel.width * worldPerPx;
      const worldH = activePanel.height * worldPerPx;
      const centerWorld = cssToWorld(
        activePanel.screenX + activePanel.width * 0.5,
        activePanel.screenY + activePanel.height * 0.5,
        0
      );

      activePanel.mesh.position.copy(centerWorld);
      activePanel.mesh.scale.set(worldW, worldH, 1);
      activePanel.mesh.updateWorldMatrix(true, false);

      activePanel.material.uniforms.uTime.value = timeSec;
      activePanel.material.uniforms.uPortalOpen.value = portalOpenSmooth;
      activePanel.material.uniforms.uSelectionActive.value = hasActivePortal ? 1.0 : portalOpenSmooth;
      activePanel.material.uniforms.uPointer.value.set(pointerSmoothNormX, pointerSmoothNormY);

      if (usesSpecUpdateElementGeometry && activePanel.el.style.transform) {
        activePanel.el.style.transform = '';
      }

      const needsUpload =
        !activePanel.hasUploaded ||
        activePanel.dirty ||
        (changedElementsSet && changedElementsSet.has(activePanel.el));

      if (needsUpload) {
        try {
          if (
            uploadElementWebGL(
              gl,
              canvas,
              activePanel.nativeGLTexture,
              activePanel.el,
              activePanel.textureState
            )
          ) {
            bindNativeTextureToPanel(activePanel);
            activePanel.dirty = false;
          }
          renderer.state.bindTexture(gl.TEXTURE_2D, null);
        } catch (_err) {
          // Will retry on next paint event
        }
      }

      // Change-gated DOM hit-testing sync so mouse-drag text selection stays silky smooth!
      _cTL.set(-0.5, 0.5, 0).applyMatrix4(activePanel.mesh.matrixWorld);
      _cTR.set(0.5, 0.5, 0).applyMatrix4(activePanel.mesh.matrixWorld);
      _cBL.set(-0.5, -0.5, 0).applyMatrix4(activePanel.mesh.matrixWorld);

      const sTL = projectWorldToCSS(_cTL);
      const sTR = projectWorldToCSS(_cTR);
      const sBL = projectWorldToCSS(_cBL);
      const canvasTransform = computeCanvasTransform(activePanel.el, sTL, sTR, sBL);

      const prevT = activePanel.lastTransform;
      const transformChanged =
        !prevT ||
        Math.abs(canvasTransform.a - prevT.a) > 1e-4 ||
        Math.abs(canvasTransform.b - prevT.b) > 1e-4 ||
        Math.abs(canvasTransform.c - prevT.c) > 1e-4 ||
        Math.abs(canvasTransform.d - prevT.d) > 1e-4 ||
        Math.abs(canvasTransform.e - prevT.e) > 0.04 ||
        Math.abs(canvasTransform.f - prevT.f) > 0.04;

      if (transformChanged) {
        activePanel.lastTransform = {
          a: canvasTransform.a,
          b: canvasTransform.b,
          c: canvasTransform.c,
          d: canvasTransform.d,
          e: canvasTransform.e,
          f: canvasTransform.f
        };

        if (usesSpecUpdateElementGeometry) {
          try {
            canvas.updateElementGeometry(activePanel.el, { canvasTransform });
          } catch (_err) {
            // Ignore transient paint-cycle errors
          }
        } else {
          if (typeof canvas.updateElementGeometry === 'function') {
            try {
              canvas.updateElementGeometry(activePanel.el, { canvasTransform });
            } catch (_err) {
              // Legacy fallback
            }
          }
          activePanel.el.style.transform = canvasTransform.toString();
        }
      }
    } else {
      // Standard DOM fallback mode
      activePanel.el.style.transform = `translate3d(${activePanel.screenX}px, ${activePanel.screenY}px, 0)`;
    }
  }

  // Gentle continuous spirit trickle & delicate fairy sparkles while a letter portal stays open!
  if (!isMotionPaused && hasActivePortal && selectedLetterPoints.length > 0) {
    const activeCount = creatures.filter((c) => !c.retiring).length;
    if (activeCount < MAX_CREATURES) {
      portalTrickleAccum += dt;
      if (portalTrickleAccum >= 0.72) {
        portalTrickleAccum = 0;
        spillFromPortalPoints(selectedLetterPoints, 1);
      }
    }
    portalSparkleAccum += dt;
    if (portalSparkleAccum >= 0.16) {
      portalSparkleAccum = 0;
      const pt = selectedLetterPoints[Math.floor(Math.random() * selectedLetterPoints.length)];
      const sparkType =
        activeRealmId === 'soot'
          ? 'soot-portal'
          : activeRealmId === 'warawara'
          ? 'warawara-spark'
          : 'kodama-spark';
      spawnBurstParticles(
        pt.x + (Math.random() - 0.5) * Math.max(16, pt.w * 0.8),
        pt.y + (Math.random() - 0.5) * Math.max(18, pt.h * 0.65),
        0.22,
        sparkType,
        1
      );
    }
  } else {
    portalTrickleAccum = 0;
    portalSparkleAccum = 0;
  }

  if (!isMotionPaused) {
    updateCreatures(dt, timeSec, portalOpenSmooth);
    updateParticles(dt);
  }

  renderer.render(scene, camera);
}

// Listen for HTML-in-Canvas paint notifications (fires on selection, focus, resize, font load!)
if (supportsNativeHIC) {
  canvas.addEventListener('paint', (ev) => {
    const changedSet =
      ev && ev.changedElements ? new Set(Array.from(ev.changedElements)) : null;
    paintedThisFrame = true;
    renderFrame(performance.now(), changedSet);
  });

  if (typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
}

// Re-sync layout and texture cleanly once fonts settle
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    recomputeActivePanelLayout();
    panelRecords.forEach((p) => {
      p.dirty = true;
    });
    if (supportsNativeHIC && typeof canvas.requestPaint === 'function') {
      canvas.requestPaint();
    }
  });
}

// Continuous 60fps animation loop
function animationLoop(nowMs) {
  if (!paintedThisFrame) {
    renderFrame(nowMs, null);
  }
  paintedThisFrame = false;
  requestAnimationFrame(animationLoop);
}

// Initialize Act I cleanly
activateRealm('soot');
requestAnimationFrame(animationLoop);
