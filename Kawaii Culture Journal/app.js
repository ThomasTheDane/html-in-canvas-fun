import * as THREE from './vendor/three.module.min.js';

/**
 * Kawaii Paper World — かわいい文化ノート
 * Japanese Kawaii Culture Blog built with HTML-in-Canvas + Three.js WebGL2
 *
 * Features:
 * 1. Live HTML-in-Canvas journal sheets (<canvas layoutsubtree content="drawable">)
 *    uploaded via gl.texElementSubImage2D onto subdivided 3D washi-paper meshes
 *    with custom cursor pillow-ripples, mascot pop-out portal rings, and selection glow.
 * 2. Six procedural 3D kawaii mascots (Mochi-Neko, Shiba-Maru, Ichigo-Usagi,
 *    Matcha-Kaeru, Onigiri-Kun, Dango-Chan) with dynamic 6-state facial expressions,
 *    squash-and-stretch rigs, contact shadows, and anime emotes.
 * 3. Cursor pop-out magic (konpeito candies, sakura petals, and 3D mascots bursting
 *    from behind the HTML plane z < 0 into foreground space).
 * 4. Text-selection mascot pouring using Range.getClientRects(), letting mascots
 *    stroll along highlighted text baselines and page ledges.
 * 5. Wile E. Coyote scroll physics: when the page scrolls, walking mascots stay
 *    suspended in place, take clueless mid-air steps, look down in shock (えっ?!),
 *    flail their tiny paws, and plunge downward with cartoon stretch & dizzy landings.
 */

// ============================================================================
// 1. DOM REFERENCES & CONFIGURATION
// ============================================================================

const stageViewport = document.getElementById('stage-viewport');
const canvas = document.getElementById('kawaii-canvas');
const scrollSpacer = document.getElementById('scroll-spacer');
const sheetElements = Array.from(document.querySelectorAll('.journal-sheet'));
const chapterButtons = Array.from(document.querySelectorAll('.chapter-btn'));
const moodButtons = Array.from(document.querySelectorAll('.mood-btn'));
const mascotCardButtons = Array.from(document.querySelectorAll('.mascot-card-btn'));

const mascotCountText = document.getElementById('mascot-count-text');
const hicPipelineStatus = document.getElementById('hic-pipeline-status');
const btnToggleMotion = document.getElementById('btn-toggle-motion');
const motionIcon = document.getElementById('motion-icon');
const motionLabel = document.getElementById('motion-label');
const btnWaveBye = document.getElementById('btn-wave-bye');
const btnOpenAbout = document.getElementById('btn-open-about');
const aboutDialog = document.getElementById('about-hic-dialog');

const btnSpawnSquad = document.getElementById('btn-spawn-squad');
const btnTossKonpeito = document.getElementById('btn-toss-konpeito');
const btnBackTop = document.getElementById('btn-back-top');
const btnStampKawaii = document.getElementById('btn-stamp-kawaii');
const stampBtnLabel = document.getElementById('stamp-btn-label');
const stampCounterBadge = document.getElementById('stamp-counter-badge');
const stampSlots = Array.from(document.querySelectorAll('.stamp-slot'));

const optCursorPop = document.getElementById('opt-cursor-pop');
const optEmotes = document.getElementById('opt-emotes');
const optCoyoteDramatic = document.getElementById('opt-coyote-dramatic');

const haikuForm = document.getElementById('haiku-form');
const haikuInput = document.getElementById('haiku-input');
const haikuCharCount = document.getElementById('haiku-char-count');
const btnInspireHaiku = document.getElementById('btn-inspire-haiku');
const haikuFeedback = document.getElementById('haiku-feedback');

const TOPBAR_CLEARANCE = 82;
const SHEET_GAP = 42;
const BOTTOM_PADDING = 160;
const MAX_ACTIVE_MASCOTS = 22;
const MAX_SPARKLES = 90;
const CAM_Z = 14.0;
const CAM_FOV = 36;

const prefersReducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isReducedMotion = prefersReducedMotionQuery.matches;
let isMotionPaused = false;

const settings = {
  cursorPop: true,
  emotes: true,
  coyoteDramatic: true
};

const MOOD_THEMES = {
  sakura: {
    skyTop: new THREE.Color('#fff5f9'),
    skyMid: new THREE.Color('#fffaf2'),
    skyBot: new THREE.Color('#f4f2ff'),
    ripple: new THREE.Color('#ff8bb3'),
    selectGlow: new THREE.Color('#ff9fc2'),
    petalPalette: ['#ffb7cf', '#ffd6e5', '#ffe9b8', '#d9c7ff']
  },
  matcha: {
    skyTop: new THREE.Color('#f1fbf5'),
    skyMid: new THREE.Color('#fffcf0'),
    skyBot: new THREE.Color('#eff8f4'),
    ripple: new THREE.Color('#6bc497'),
    selectGlow: new THREE.Color('#8cd9ae'),
    petalPalette: ['#b8e8ca', '#dff5c9', '#ffe8a8', '#ffd1df']
  },
  ramune: {
    skyTop: new THREE.Color('#eef7ff'),
    skyMid: new THREE.Color('#f7f4ff'),
    skyBot: new THREE.Color('#fff4fa'),
    ripple: new THREE.Color('#6eb5f2'),
    selectGlow: new THREE.Color('#8ec8ff'),
    petalPalette: ['#b5ddff', '#d6c9ff', '#ffd1e3', '#c8f2e4']
  }
};

let currentMood = 'sakura';

const SAMPLE_HAIKUS = [
  'Soft pink mochi cat\nHops across a warm haiku—\nOops! Scroll took the floor!',
  'Sugar konpeito\nTumbles from a glowing word,\nMatcha frog says hi!',
  'Fluffy shiba smiles\nOn a cream washi margin,\nSakura drifts down.',
  'Tiny rice-ball friend\nWaves both paws at your cursor,\nSpring wind turns the page.',
  'Strawberry bunny\nPeeks straight through the sunlit ink,\nFloating in mid-air!'
];
let haikuSampleIdx = 0;

// ============================================================================
// 2. WEBGL2 CONTEXT & HTML-IN-CANVAS INITIALIZATION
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

// In Chrome 157+ (`content="drawable"`), `canvas.updateElementGeometry` directly updates
// hit-test geometry while `el.style.transform` would BOTH double-offset `getBoundingClientRect()`
// AND shift the element's pixels out of `texElementSubImage2D()`! Only apply `el.style.transform`
// on legacy Chrome 155 (`layoutSubtree` without `content`) or in non-HIC fallback mode.
const usesSpecUpdateElementGeometry =
  supportsNativeHIC &&
  'content' in HTMLCanvasElement.prototype &&
  typeof canvas.updateElementGeometry === 'function';

let fallbackLayer = null;

if (!supportsNativeHIC) {
  stageViewport.classList.add('is-fallback-mode');
  fallbackLayer = document.createElement('div');
  fallbackLayer.id = 'hic-fallback-layer';
  fallbackLayer.className = 'hic-fallback-layer';
  stageViewport.insertBefore(fallbackLayer, canvas);
  sheetElements.forEach((el) => {
    fallbackLayer.appendChild(el);
  });
  if (hicPipelineStatus) {
    hicPipelineStatus.textContent = '3D Kawaii Mascot Overlay + Live DOM Fallback Mode Active';
  }
} else if (hicPipelineStatus) {
  hicPipelineStatus.textContent = 'Native HTML-in-Canvas (texElementSubImage2D + 3D Washi Shader) Active';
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

/**
 * Computes a well-conditioned 2D affine DOMMatrix in CSS pixels mapping an element's
 * border-box (0..offsetWidth, 0..offsetHeight) onto its projected 3D quad on screen.
 */
function computeCanvasTransform(element, tlScreen, trScreen, blScreen) {
  const width = Math.max(1, element.offsetWidth || 820);
  const height = Math.max(1, element.offsetHeight || 520);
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
// 3. THREE.JS RENDERER, CAMERA & PASTEL STUDIO LIGHTING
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

// Soft warm Japanese pastel studio lighting for plush vinyl-toy mascot rendering
const hemiLight = new THREE.HemisphereLight(0xfff9fc, 0xffe4ec, 1.55);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfffaf5, 1.05);
keyLight.position.set(5.5, 9.0, 12.0);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xffd6eb, 0.65);
rimLight.position.set(-7.0, 3.0, 6.0);
scene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xd9f2ff, 0.45);
fillLight.position.set(0.0, -6.0, 8.0);
scene.add(fillLight);

// ============================================================================
// 4. PASTEL SKY BACKDROP & FLOATING SAKURA PETALS (NATIVE HIC SCENE)
// ============================================================================

const skyUniforms = {
  uTopColor: { value: MOOD_THEMES.sakura.skyTop.clone() },
  uMidColor: { value: MOOD_THEMES.sakura.skyMid.clone() },
  uBotColor: { value: MOOD_THEMES.sakura.skyBot.clone() },
  uTime: { value: 0 }
};

const skyBackdropMat = new THREE.ShaderMaterial({
  uniforms: skyUniforms,
  depthWrite: false,
  depthTest: false,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uTopColor;
    uniform vec3 uMidColor;
    uniform vec3 uBotColor;
    uniform float uTime;
    varying vec2 vUv;

    void main() {
      float y = clamp(vUv.y, 0.0, 1.0);
      vec3 col = y > 0.5
        ? mix(uMidColor, uTopColor, (y - 0.5) * 2.0)
        : mix(uBotColor, uMidColor, y * 2.0);

      // Subtle drifting pastel polka-cloud halos in the far margins
      vec2 p1 = vec2(0.12 + sin(uTime * 0.14) * 0.03, 0.78);
      vec2 p2 = vec2(0.88 + cos(uTime * 0.12) * 0.03, 0.34);
      vec2 p3 = vec2(0.16 + cos(uTime * 0.10) * 0.02, 0.22);
      float halo1 = smoothstep(0.32, 0.0, distance(vUv, p1));
      float halo2 = smoothstep(0.35, 0.0, distance(vUv, p2));
      float halo3 = smoothstep(0.28, 0.0, distance(vUv, p3));
      col = mix(col, vec3(1.0, 0.92, 0.96), halo1 * 0.42);
      col = mix(col, vec3(0.93, 0.97, 1.0), halo2 * 0.38);
      col = mix(col, vec3(1.0, 0.97, 0.88), halo3 * 0.35);

      gl_FragColor = vec4(col, 1.0);
    }
  `
});

const skyBackdropMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), skyBackdropMat);
skyBackdropMesh.position.set(0, 0, -6.0);
skyBackdropMesh.renderOrder = -100;
skyBackdropMesh.visible = supportsNativeHIC;
scene.add(skyBackdropMesh);

// Ambient drifting 3D sakura petals in the far pastel margins
function createSakuraPetalGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.09);
  shape.bezierCurveTo(0.08, -0.04, 0.10, 0.05, 0.04, 0.11);
  shape.lineTo(0, 0.075); // iconic notched sakura tip!
  shape.lineTo(-0.04, 0.11);
  shape.bezierCurveTo(-0.10, 0.05, -0.08, -0.04, 0, -0.09);
  const geo = new THREE.ShapeGeometry(shape, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, (x * x + y * y) * 1.4);
  }
  geo.computeVertexNormals();
  return geo;
}

const sharedPetalGeo = createSakuraPetalGeometry();
const ambientPetals = [];
const ambientPetalGroup = new THREE.Group();
scene.add(ambientPetalGroup);

for (let i = 0; i < 24; i++) {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(MOOD_THEMES.sakura.petalPalette[i % 4]),
    roughness: 0.65,
    metalness: 0.02,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72
  });
  const mesh = new THREE.Mesh(sharedPetalGeo, mat);
  const side = i % 2 === 0 ? -1 : 1;
  mesh.userData = {
    baseSide: side,
    marginOffset: 0.32 + Math.random() * 0.17,
    yNorm: Math.random() * 1.4 - 0.2,
    z: -2.2 + Math.random() * 1.4,
    speedY: 0.025 + Math.random() * 0.032,
    swayAmp: 0.018 + Math.random() * 0.025,
    swayFreq: 0.6 + Math.random() * 0.8,
    phase: Math.random() * Math.PI * 2,
    rotSpeedX: (Math.random() - 0.5) * 1.3,
    rotSpeedY: (Math.random() - 0.5) * 1.6,
    rotSpeedZ: (Math.random() - 0.5) * 1.1
  };
  const s = 0.85 + Math.random() * 0.85;
  mesh.scale.setScalar(s);
  ambientPetalGroup.add(mesh);
  ambientPetals.push(mesh);
}

// ============================================================================
// 5. HTML-IN-CANVAS 3D WASHI PAPER SHEET MESHES & SHADERS
// ============================================================================

const SHEET_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uCursorUv;
  uniform float uCursorActive;
  uniform vec2 uRipplePos[4];
  uniform float uRippleAge[4];
  uniform float uScrollTilt;
  varying vec2 vUv;
  varying float vBump;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // 1. Soft tactile paper-pillow bulge under cursor
    float dCursor = distance(uv, uCursorUv);
    float cursorBump = exp(-dCursor * dCursor * 34.0) * 0.055 * uCursorActive;

    // 2. Pop-out portal ripple waves when mascots emerge from the paper
    float rippleBump = 0.0;
    for (int i = 0; i < 4; i++) {
      float age = uRippleAge[i];
      if (age >= 0.0 && age < 1.2) {
        float d = distance(uv, uRipplePos[i]);
        float radius = age * 0.28;
        float ring = exp(-pow((d - radius) * 20.0, 2.0));
        float env = (1.0 - age / 1.2);
        rippleBump += ring * sin((d - radius) * 24.0) * 0.075 * env * env;
      }
    }

    // 3. Subtle stationery corner flutter during fast scrolling
    float edgeFactor = (uv.y - 0.5) * 2.0;
    pos.z += cursorBump + rippleBump + edgeFactor * edgeFactor * uScrollTilt * 0.05;
    vBump = cursorBump + abs(rippleBump);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const SHEET_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uHtmlTex;
  uniform float uHasTexture;
  uniform vec2 uCursorUv;
  uniform float uCursorActive;
  uniform vec2 uRipplePos[4];
  uniform float uRippleAge[4];
  uniform vec3 uRippleColor;
  uniform vec4 uSelectRect; // (uMin, vMin, uMax, vMax) in UV space (v=0 bottom, v=1 top)
  uniform float uSelectAlpha;
  uniform vec3 uSelectColor;
  uniform float uTime;
  varying vec2 vUv;
  varying float vBump;

  void main() {
    if (uHasTexture < 0.5) {
      discard;
    }

    vec2 htmlUv = vec2(vUv.x, 1.0 - vUv.y);
    vec4 tex = texture2D(uHtmlTex, htmlUv);
    if (tex.a < 0.02) {
      discard;
    }

    vec3 col = tex.rgb;

    // Subtle pearlescent sakura cursor glow
    float dCursor = distance(vUv, uCursorUv);
    float cursorHalo = exp(-dCursor * dCursor * 34.0) * 0.09 * uCursorActive;
    col = mix(col, mix(uRippleColor, vec3(1.0), 0.65), cursorHalo);

    // Delicate airy pastel magic portal rings when mascots pop out
    for (int i = 0; i < 4; i++) {
      float age = uRippleAge[i];
      if (age >= 0.0 && age < 0.95) {
        float d = distance(vUv, uRipplePos[i]);
        float radius = 0.012 + age * 0.16;
        float ring = smoothstep(0.014, 0.0, abs(d - radius)) * pow(1.0 - age / 0.95, 1.3);
        float softGlow = exp(-d * d * 260.0) * max(0.0, 1.0 - age * 2.6);
        vec3 pastelRing = mix(uRippleColor, vec3(1.0, 0.95, 0.98), 0.35);
        col = mix(col, pastelRing, clamp(ring * 0.42 + softGlow * 0.18, 0.0, 0.45));
      }
    }

    // Soft pastel aura around highlighted text selection
    if (uSelectAlpha > 0.01) {
      vec2 sMin = uSelectRect.xy;
      vec2 sMax = uSelectRect.zw;
      vec2 clamped = clamp(vUv, sMin, sMax);
      float distBox = distance(vUv, clamped);
      float aura = smoothstep(0.055, 0.0, distBox) * uSelectAlpha;
      float pulse = 0.82 + 0.18 * sin(uTime * 5.0 + vUv.x * 16.0);
      col = mix(col, mix(uSelectColor, vec3(1.0, 0.96, 0.85), 0.42), aura * 0.16 * pulse);
    }

    // Gentle highlight sheen on raised paper ripples
    col += vec3(0.03, 0.02, 0.03) * clamp(vBump * 6.0, 0.0, 1.0);

    gl_FragColor = vec4(col, tex.a);
  }
`;

const SHADOW_FRAGMENT_SHADER = /* glsl */ `
  varying vec2 vUv;
  uniform vec3 uShadowColor;
  void main() {
    vec2 p = abs(vUv - 0.5) * 2.0;
    vec2 q = max(p - vec2(0.89, 0.88), 0.0);
    float d = length(q);
    float alpha = smoothstep(0.11, 0.0, d) * 0.11;
    gl_FragColor = vec4(uShadowColor, alpha);
  }
`;

const sharedSheetGeo = new THREE.PlaneGeometry(1, 1, 24, 18);
const sharedShadowGeo = new THREE.PlaneGeometry(1, 1, 1, 1);

const sheetRecords = sheetElements.map((el, index) => {
  const nativeGLTexture = supportsNativeHIC ? gl.createTexture() : null;
  const nativeThreeTexture = new THREE.Texture();
  nativeThreeTexture.minFilter = THREE.LinearFilter;
  nativeThreeTexture.magFilter = THREE.LinearFilter;
  nativeThreeTexture.generateMipmaps = false;

  const ripplePositions = [
    new THREE.Vector2(-10, -10),
    new THREE.Vector2(-10, -10),
    new THREE.Vector2(-10, -10),
    new THREE.Vector2(-10, -10)
  ];
  const rippleAges = [-1, -1, -1, -1];

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uHtmlTex: { value: nativeThreeTexture },
      uHasTexture: { value: 0.0 },
      uTime: { value: 0.0 },
      uCursorUv: { value: new THREE.Vector2(0.5, 0.5) },
      uCursorActive: { value: 0.0 },
      uRipplePos: { value: ripplePositions },
      uRippleAge: { value: rippleAges },
      uRippleColor: { value: MOOD_THEMES.sakura.ripple.clone() },
      uSelectRect: { value: new THREE.Vector4(0, 0, 0, 0) },
      uSelectAlpha: { value: 0.0 },
      uSelectColor: { value: MOOD_THEMES.sakura.selectGlow.clone() },
      uScrollTilt: { value: 0.0 }
    },
    vertexShader: SHEET_VERTEX_SHADER,
    fragmentShader: SHEET_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: true,
    depthTest: true
  });

  const mesh = new THREE.Mesh(sharedSheetGeo, material);
  mesh.visible = supportsNativeHIC;
  scene.add(mesh);

  const shadowMat = new THREE.ShaderMaterial({
    uniforms: {
      uShadowColor: { value: new THREE.Color('#b06c86') }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: SHADOW_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false
  });
  const shadowMesh = new THREE.Mesh(sharedShadowGeo, shadowMat);
  shadowMesh.visible = supportsNativeHIC;
  shadowMesh.renderOrder = -10;
  scene.add(shadowMesh);

  return {
    index,
    el,
    mesh,
    shadowMesh,
    material,
    nativeGLTexture,
    nativeThreeTexture,
    textureState: { width: 0, height: 0 },
    hasUploaded: false,
    dirty: true,
    docX: 0,
    docY: 0,
    width: 820,
    height: 540,
    screenX: 0,
    screenY: 0,
    rippleCursor: 0,
    ripplePositions,
    rippleAges,
    ledges: [],
    lastTransform: null
  };
});

function markAllSheetsDirty() {
  sheetRecords.forEach((s) => {
    s.dirty = true;
  });
}

function triggerSheetRipple(sheet, cssX, cssY) {
  if (!sheet) return;
  const u = THREE.MathUtils.clamp((cssX - sheet.screenX) / Math.max(1, sheet.width), 0.02, 0.98);
  const v = THREE.MathUtils.clamp(1.0 - (cssY - sheet.screenY) / Math.max(1, sheet.height), 0.02, 0.98);
  const slot = sheet.rippleCursor % 4;
  sheet.rippleCursor++;
  sheet.ripplePositions[slot].set(u, v);
  sheet.rippleAges[slot] = 0.0;
}

// ============================================================================
// 6. HIGH-DPI PROCEDURAL KAWAII FACE & EMOTE TEXTURES
// ============================================================================

const FACE_EXPRESSIONS = ['happy', 'blink', 'excited', 'surprised', 'falling', 'dizzy'];
const faceTextureCache = new Map();

function createKawaiiFaceTexture(expression, cheekColor = '#ff8fb1', mouthStyle = 'cat') {
  const key = `${expression}:${cheekColor}:${mouthStyle}`;
  if (faceTextureCache.has(key)) return faceTextureCache.get(key);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const eyeY = 128;
  const eyeOffsetX = 48;
  const leftEyeX = 128 - eyeOffsetX;
  const rightEyeX = 128 + eyeOffsetX;
  const ink = '#36212b';

  // Soft airbrushed rosy cheek blushes
  const drawCheek = (cx, cy, rx, ry, alpha) => {
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    grad.addColorStop(0, cheekColor);
    grad.addColorStop(1, 'rgba(255, 160, 190, 0)');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const cheekAlpha = expression === 'surprised' || expression === 'falling' ? 0.55 : 0.72;
  drawCheek(leftEyeX - 18, eyeY + 26, 26, 17, cheekAlpha);
  drawCheek(rightEyeX + 18, eyeY + 26, 26, 17, cheekAlpha);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (expression === 'happy') {
    // Plump glossy dark kawaii eyes with twin specular sparkle highlights
    [leftEyeX, rightEyeX].forEach((ex) => {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 17, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      // Big top-left catchlight
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 5, eyeY - 6, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // Tiny bottom-right sparkle
      ctx.beginPath();
      ctx.arc(ex + 5, eyeY + 6, 3.0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Cute tiny mouth & species face details
    ctx.strokeStyle = ink;
    ctx.lineWidth = 6.5;
    if (mouthStyle === 'cat' || mouthStyle === 'shiba') {
      if (mouthStyle === 'shiba') {
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.ellipse(128, eyeY + 9, 8.5, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Tiny pink kitty nose + dainty side whiskers
        ctx.fillStyle = '#f279a1';
        ctx.beginPath();
        ctx.ellipse(128, eyeY + 11, 6, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(70, 42, 56, 0.55)';
        ctx.lineWidth = 3.5;
        [-1, 1].forEach((side) => {
          ctx.beginPath();
          ctx.moveTo(128 + side * 66, eyeY + 8);
          ctx.lineTo(128 + side * 88, eyeY + 4);
          ctx.moveTo(128 + side * 66, eyeY + 20);
          ctx.lineTo(128 + side * 88, eyeY + 22);
          ctx.stroke();
        });
        ctx.strokeStyle = ink;
        ctx.lineWidth = 6.5;
      }
      ctx.beginPath();
      ctx.arc(128 - 9, eyeY + 21, 9, 0.15 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(128 + 9, eyeY + 21, 9, 0.08 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (mouthStyle === 'frog') {
      ctx.beginPath();
      ctx.arc(128, eyeY + 12, 20, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(128, eyeY + 16, 12, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
    }
  } else if (expression === 'blink') {
    // Sweet smiling crescent eyes ^ ◡ ^
    ctx.strokeStyle = ink;
    ctx.lineWidth = 7.5;
    [leftEyeX, rightEyeX].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, eyeY + 8, 16, 1.15 * Math.PI, 1.85 * Math.PI);
      ctx.stroke();
    });
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.arc(128, eyeY + 18, 11, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (expression === 'excited') {
    // Sparkling anime star eyes!
    [leftEyeX, rightEyeX].forEach((ex) => {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 19, 22, 0, 0, Math.PI * 2);
      ctx.fill();

      // 4-point star catchlight inside eye
      ctx.fillStyle = '#fff9c4';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const r = k % 2 === 0 ? 11 : 4.2;
        const sx = ex + Math.cos(ang) * r;
        const sy = eyeY - 2 + Math.sin(ang) * r;
        if (k === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
    });

    // Happy open smile D-mouth
    ctx.fillStyle = '#e8688c';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(128, eyeY + 20, 14, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'surprised') {
    // CLASSIC WILE E. COYOTE REALIZATION: HUGE WHITE EYES WITH TINY DOWNWARD PUPILS + GASP O!
    [leftEyeX, rightEyeX].forEach((ex) => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY - 4, 23, 27, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny panicked pupil peeking DOWN at the vanished ground!
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(ex, eyeY + 7, 5.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 2, eyeY + 5, 2.0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Cute shocked O gasp mouth
    ctx.fillStyle = '#f07196';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.ellipse(128, eyeY + 34, 11, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Subtle pale-blue anime shock vertical lines on forehead
    ctx.strokeStyle = '#6db6f5';
    ctx.lineWidth = 4.5;
    [-22, -8, 8, 22].forEach((ox) => {
      ctx.beginPath();
      ctx.moveTo(128 + ox, eyeY - 56);
      ctx.lineTo(128 + ox, eyeY - 38);
      ctx.stroke();
    });
  } else if (expression === 'falling') {
    // Tightly scrunched > Д < panic eyes while plunging!
    ctx.strokeStyle = ink;
    ctx.lineWidth = 8;
    // Left >
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 16, eyeY - 12);
    ctx.lineTo(leftEyeX + 12, eyeY);
    ctx.lineTo(leftEyeX - 16, eyeY + 12);
    ctx.stroke();

    // Right <
    ctx.beginPath();
    ctx.moveTo(rightEyeX + 16, eyeY - 12);
    ctx.lineTo(rightEyeX - 12, eyeY);
    ctx.lineTo(rightEyeX + 16, eyeY + 12);
    ctx.stroke();

    // Tiny anime flying teardrops at outer eye corners
    ctx.fillStyle = '#73c7ff';
    ctx.beginPath();
    ctx.ellipse(leftEyeX - 28, eyeY + 2, 9, 5, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(rightEyeX + 28, eyeY + 2, 9, 5, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Wobbly open yelling mouth
    ctx.fillStyle = '#f07196';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.ellipse(128, eyeY + 30, 15, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'dizzy') {
    // Cute @ _ @ spiral eyes after squishy landing!
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5.5;
    [leftEyeX, rightEyeX].forEach((ex, sideIdx) => {
      const dir = sideIdx === 0 ? 1 : -1;
      ctx.beginPath();
      for (let t = 0; t <= 34; t++) {
        const ang = t * 0.42 * dir;
        const r = t * 0.54;
        const sx = ex + Math.cos(ang) * r;
        const sy = eyeY + Math.sin(ang) * r;
        if (t === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    });

    // Wavy dizzy mouth ~
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(112, eyeY + 28);
    ctx.bezierCurveTo(120, eyeY + 18, 136, eyeY + 38, 144, eyeY + 28);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  faceTextureCache.set(key, tex);
  return tex;
}

const emoteTextureCache = new Map();

function createEmoteTexture(type) {
  if (emoteTextureCache.has(type)) return emoteTextureCache.get(type);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 160);

  // Cute pastel rounded speech pill
  const isPanic = type === 'coyote' || type === 'fall';
  const fill = isPanic ? '#fff5f7' : '#fffdf9';
  const stroke = isPanic ? '#d6336c' : '#d47498';

  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 8;

  // Rounded pill bubble + tiny pointer tail
  const x = 22;
  const y = 16;
  const w = 212;
  const h = 104;
  const r = 46;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(144, y + h);
  ctx.lineTo(128, y + h + 24);
  ctx.lineTo(112, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (type === 'coyote') {
    // Classic Japanese surprised "えっ?!" + glossy blue sweatdrop!
    ctx.fillStyle = '#c92a5b';
    ctx.font = '900 50px "Hiragino Maru Gothic ProN", "SF Pro Rounded", sans-serif';
    ctx.fillText('えっ?!', 112, 70);

    // Cute anime blue sweatdrop on right side of bubble
    ctx.fillStyle = '#5bbcff';
    ctx.strokeStyle = '#2574b8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(192, 34);
    ctx.bezierCurveTo(212, 62, 212, 86, 192, 92);
    ctx.bezierCurveTo(172, 86, 172, 62, 192, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(187, 68, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'fall') {
    ctx.fillStyle = '#d6336c';
    ctx.font = '900 44px "Hiragino Maru Gothic ProN", "SF Pro Rounded", sans-serif';
    ctx.fillText('わぁー!!', 128, 70);
  } else if (type === 'heart') {
    ctx.fillStyle = '#e84a7f';
    ctx.font = '900 58px sans-serif';
    ctx.fillText('♥', 128, 72);
  } else if (type === 'music') {
    ctx.fillStyle = '#8b4bc7';
    ctx.font = '900 54px sans-serif';
    ctx.fillText('♪ ♫', 128, 70);
  } else if (type === 'yay') {
    ctx.fillStyle = '#b83265';
    ctx.font = '900 40px "Hiragino Maru Gothic ProN", "SF Pro Rounded", sans-serif';
    ctx.fillText('わーい!', 128, 70);
  } else if (type === 'bye') {
    ctx.fillStyle = '#2b6b4c';
    ctx.font = '900 40px "Hiragino Maru Gothic ProN", "SF Pro Rounded", sans-serif';
    ctx.fillText('またね!', 128, 70);
  } else {
    ctx.fillStyle = '#e69b19';
    ctx.font = '900 56px sans-serif';
    ctx.fillText('★ ✨', 128, 70);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  emoteTextureCache.set(type, tex);
  return tex;
}

// Soft radial pastel contact shadow texture
function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  g.addColorStop(0, 'rgba(130, 74, 102, 0.42)');
  g.addColorStop(0.55, 'rgba(148, 92, 118, 0.16)');
  g.addColorStop(1, 'rgba(148, 92, 118, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const sharedShadowTex = createContactShadowTexture();

// ============================================================================
// 7. SIX PROCEDURAL 3D KAWAII MASCOT RIG BUILDERS
// ============================================================================

const SPECIES_LIST = ['mochineko', 'shiba', 'usagi', 'kaeru', 'onigiri', 'dango'];

// Reusable shared geometries for silky-fast spawning
const geoSphere = new THREE.SphereGeometry(1, 24, 20);
const geoFacePatch = new THREE.SphereGeometry(1.018, 20, 16, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.24, Math.PI * 0.56);
const geoPaw = new THREE.SphereGeometry(0.19, 14, 12);
const geoFoot = new THREE.SphereGeometry(0.21, 14, 12);
const geoEarCone = new THREE.ConeGeometry(0.28, 0.44, 16);
const geoBunnyEar = new THREE.CapsuleGeometry(0.14, 0.48, 8, 14);
const geoStarOcta = new THREE.OctahedronGeometry(0.14, 0);
const geoContactDisc = new THREE.PlaneGeometry(1.25, 0.44);

// Rounded plush onigiri geometry (sculpted puffy rice-ball triangle!)
function createOnigiriGeometry() {
  const geo = new THREE.SphereGeometry(1, 28, 22);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Taper gently toward the top and puff out lower cheeks for classic plush onigiri
    const yNorm = (y + 1.0) * 0.5; // 0 bottom .. 1 top
    const widthScale = THREE.MathUtils.lerp(1.22, 0.56, Math.pow(yNorm, 1.18));
    x *= widthScale;
    z *= 0.78;
    // Softly flatten bottom slightly so it sits cutely
    if (y < -0.55) {
      y = -0.55 + (y + 0.55) * 0.55;
    }
    pos.setXYZ(i, x, y * 0.96, z);
  }
  geo.computeVertexNormals();
  return geo;
}
const geoOnigiri = createOnigiriGeometry();

function makePlushMat(hexColor, roughness = 0.50) {
  const baseColor = new THREE.Color(hexColor);
  return new THREE.MeshStandardMaterial({
    color: baseColor,
    emissive: baseColor.clone(),
    emissiveIntensity: 0.16,
    roughness,
    metalness: 0.02
  });
}

function createKawaiiMascotRig(species) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  // Pivot at feet so squash-and-stretch squishes naturally against the ledge!
  root.add(bodyPivot);

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.78;
  bodyPivot.add(bodyGroup);

  const speciesConfig = {
    mochineko: { body: '#fff7fa', limb: '#ffe6f0', cheek: '#ff87b5', mouth: 'cat' },
    shiba: { body: '#f7c180', limb: '#fff5e2', cheek: '#ff8e76', mouth: 'shiba' },
    usagi: { body: '#ffd6e6', limb: '#fff3f8', cheek: '#ff7ca8', mouth: 'smile' },
    kaeru: { body: '#beedc8', limb: '#9adca9', cheek: '#ff96a8', mouth: 'frog' },
    onigiri: { body: '#fffefa', limb: '#ffe6ca', cheek: '#ff8ca8', mouth: 'smile' },
    dango: { body: '#ede0ff', limb: '#ffe3f0', cheek: '#ff8ab8', mouth: 'smile' }
  };

  const cfg = speciesConfig[species] || speciesConfig.mochineko;
  const bodyMat = makePlushMat(cfg.body, 0.56);
  const limbMat = makePlushMat(cfg.limb, 0.6);

  // 1. Plump Mochi Body
  let bodyMesh;
  if (species === 'onigiri') {
    bodyMesh = new THREE.Mesh(geoOnigiri, bodyMat);
    bodyMesh.scale.set(0.74, 0.74, 0.72);
  } else {
    bodyMesh = new THREE.Mesh(geoSphere, bodyMat);
    bodyMesh.scale.set(0.78, 0.69, 0.72);
  }
  bodyGroup.add(bodyMesh);

  // 2. Curved Swappable Face Decal Mesh (front of body)
  const faceMat = new THREE.MeshBasicMaterial({
    map: createKawaiiFaceTexture('happy', cfg.cheek, cfg.mouth),
    transparent: true,
    depthWrite: false
  });
  const faceMesh = new THREE.Mesh(geoFacePatch, faceMat);
  if (species === 'onigiri') {
    faceMesh.scale.set(0.66, 0.64, 0.59);
    faceMesh.position.set(0, 0.04, 0.03);
  } else {
    faceMesh.scale.set(0.78, 0.69, 0.72);
  }
  faceMesh.rotation.y = Math.PI * 0.0; // SphereGeometry phiStart=0.18PI..0.82PI faces +Z!
  // Wait: in Three.js SphereGeometry, phi=PI/2 points along +Z? Let's verify:
  // x = -r * cos(phi) * sin(theta), z = r * sin(phi) * sin(theta) -> at phi = PI/2, x = 0, z = +r!
  // YES! phi in [0.18*PI, 0.82*PI] is centered at phi = 0.5*PI which is straight along +Z!
  bodyGroup.add(faceMesh);

  // 3. Articulated Stubby Arms & Feet
  const leftArm = new THREE.Mesh(geoPaw, limbMat);
  leftArm.scale.set(0.95, 0.8, 0.9);
  leftArm.position.set(-0.74, -0.08, 0.14);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Mesh(geoPaw, limbMat);
  rightArm.scale.set(0.95, 0.8, 0.9);
  rightArm.position.set(0.74, -0.08, 0.14);
  bodyGroup.add(rightArm);

  const leftFoot = new THREE.Mesh(geoFoot, limbMat);
  leftFoot.scale.set(0.95, 0.7, 1.2);
  leftFoot.position.set(-0.32, -0.66, 0.12);
  bodyGroup.add(leftFoot);

  const rightFoot = new THREE.Mesh(geoFoot, limbMat);
  rightFoot.scale.set(0.95, 0.7, 1.2);
  rightFoot.position.set(0.32, -0.66, 0.12);
  bodyGroup.add(rightFoot);

  // 4. Species-Specific Signature Japanese Accessories & Articulated Ears/Tails/Wings
  const extras = { ears: [], tail: null, wings: [], crown: null };

  if (species === 'mochineko') {
    const innerEarMat = makePlushMat('#ffb5cd', 0.65);
    [-1, 1].forEach((side) => {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.44, 0.55, 0.04);
      earPivot.rotation.z = -side * 0.34;
      const earOuter = new THREE.Mesh(geoEarCone, bodyMat);
      earOuter.scale.set(0.95, 0.95, 0.7);
      earPivot.add(earOuter);
      const earInner = new THREE.Mesh(geoEarCone, innerEarMat);
      earInner.scale.set(0.55, 0.62, 0.4);
      earInner.position.set(0, -0.02, 0.08);
      earPivot.add(earInner);
      bodyGroup.add(earPivot);
      extras.ears.push(earPivot);
    });

    // Cute sakura blossom beret perched on top!
    const blossom = new THREE.Group();
    blossom.position.set(0.14, 0.70, 0.14);
    blossom.rotation.set(-0.35, 0.1, -0.2);
    const petalMat = makePlushMat('#ff9fc2', 0.45);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      const pet = new THREE.Mesh(geoSphere, petalMat);
      pet.scale.set(0.11, 0.05, 0.14);
      pet.position.set(Math.cos(a) * 0.11, 0, Math.sin(a) * 0.11);
      pet.rotation.y = -a;
      blossom.add(pet);
    }
    const centerDot = new THREE.Mesh(geoSphere, makePlushMat('#ffd766', 0.35));
    centerDot.scale.setScalar(0.075);
    blossom.add(centerDot);
    bodyGroup.add(blossom);
    extras.crown = blossom;

    // Red-pink collar + tiny golden suzu bell
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.055, 10, 24),
      makePlushMat('#e04b77', 0.5)
    );
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, -0.42, 0.04);
    bodyGroup.add(collar);

    const bell = new THREE.Mesh(geoSphere, new THREE.MeshStandardMaterial({
      color: 0xffd75e,
      roughness: 0.25,
      metalness: 0.55
    }));
    bell.scale.setScalar(0.12);
    bell.position.set(0, -0.45, 0.62);
    bodyGroup.add(bell);

    // Curving kitty tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.25, -0.66);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.42, 6, 10), bodyMat);
    tail.position.set(0, 0.18, -0.14);
    tail.rotation.x = -0.65;
    tailPivot.add(tail);
    bodyGroup.add(tailPivot);
    extras.tail = tailPivot;
  } else if (species === 'shiba') {
    const creamMat = makePlushMat('#fff8ea', 0.62);
    // Cream tummy puff (tucked cleanly below mouth area so all expressions stay crisp)
    const belly = new THREE.Mesh(geoSphere, creamMat);
    belly.scale.set(0.48, 0.34, 0.36);
    belly.position.set(0, -0.32, 0.28);
    bodyGroup.add(belly);

    // Iconic cream shiba maro eyebrow dots!
    [-0.22, 0.22].forEach((bx) => {
      const brow = new THREE.Mesh(geoSphere, creamMat);
      brow.scale.set(0.085, 0.06, 0.05);
      brow.position.set(bx, 0.28, 0.66);
      bodyGroup.add(brow);
    });

    // Perky rounded shiba ears
    [-1, 1].forEach((side) => {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.46, 0.54, 0.02);
      earPivot.rotation.z = -side * 0.42;
      const ear = new THREE.Mesh(geoEarCone, bodyMat);
      ear.scale.set(0.95, 0.88, 0.65);
      earPivot.add(ear);
      const earIn = new THREE.Mesh(geoEarCone, creamMat);
      earIn.scale.set(0.55, 0.55, 0.4);
      earIn.position.set(0, -0.02, 0.08);
      earPivot.add(earIn);
      bodyGroup.add(earPivot);
      extras.ears.push(earPivot);
    });

    // Cute matcha neckerchief
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.075, 10, 24),
      makePlushMat('#4ca875', 0.65)
    );
    scarf.rotation.x = Math.PI * 0.5;
    scarf.position.set(0, -0.40, 0.03);
    bodyGroup.add(scarf);

    // Curly cinnamon-roll shiba tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.10, -0.70);
    const curlTail = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.095, 10, 16, Math.PI * 1.55), bodyMat);
    curlTail.rotation.y = Math.PI * 0.5;
    tailPivot.add(curlTail);
    bodyGroup.add(tailPivot);
    extras.tail = tailPivot;
  } else if (species === 'usagi') {
    const innerEarMat = makePlushMat('#fff4f8', 0.65);
    [-1, 1].forEach((side, idx) => {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.30, 0.64, 0.0);
      // Right ear adorably tilted slightly more floppy!
      earPivot.rotation.z = idx === 1 ? -0.45 : 0.16;
      earPivot.rotation.x = idx === 1 ? 0.24 : 0.05;
      const ear = new THREE.Mesh(geoBunnyEar, bodyMat);
      ear.position.y = 0.28;
      earPivot.add(ear);
      const earIn = new THREE.Mesh(geoBunnyEar, innerEarMat);
      earIn.scale.set(0.55, 0.72, 0.45);
      earIn.position.set(0, 0.27, 0.08);
      earPivot.add(earIn);
      bodyGroup.add(earPivot);
      extras.ears.push(earPivot);
    });

    // Little strawberry leaf beret on top
    const leafGroup = new THREE.Group();
    leafGroup.position.set(0, 0.69, 0.06);
    const leafMat = makePlushMat('#64bf7d', 0.55);
    for (let l = 0; l < 5; l++) {
      const a = (l / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(geoSphere, leafMat);
      leaf.scale.set(0.08, 0.03, 0.17);
      leaf.position.set(Math.cos(a) * 0.11, 0, Math.sin(a) * 0.11);
      leaf.rotation.y = -a + Math.PI * 0.5;
      leafGroup.add(leaf);
    }
    bodyGroup.add(leafGroup);
    extras.crown = leafGroup;

    // Fluffy cotton ball tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.28, -0.72);
    const puff = new THREE.Mesh(geoSphere, makePlushMat('#ffffff', 0.8));
    puff.scale.setScalar(0.20);
    tailPivot.add(puff);
    bodyGroup.add(tailPivot);
    extras.tail = tailPivot;
  } else if (species === 'kaeru') {
    const bellyMat = makePlushMat('#f7fbe8', 0.65);
    const belly = new THREE.Mesh(geoSphere, bellyMat);
    belly.scale.set(0.48, 0.34, 0.34);
    belly.position.set(0, -0.32, 0.28);
    bodyGroup.add(belly);

    // Cute twin round frog top bumps (stylized kawaii silhouette)
    [-0.36, 0.36].forEach((bx) => {
      const bump = new THREE.Mesh(geoSphere, bodyMat);
      bump.scale.set(0.24, 0.22, 0.22);
      bump.position.set(bx, 0.54, 0.16);
      bodyGroup.add(bump);
    });

    // Mini lotus-leaf umbrella cap + shimmering dewdrop pearl
    const lotusCap = new THREE.Group();
    lotusCap.position.set(0, 0.71, 0.0);
    lotusCap.rotation.z = 0.12;
    const leafDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.42, 0.06, 18),
      makePlushMat('#58b878', 0.48)
    );
    lotusCap.add(leafDisc);
    const dew = new THREE.Mesh(geoSphere, new THREE.MeshStandardMaterial({
      color: 0xdaf6ff,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.88
    }));
    dew.scale.setScalar(0.09);
    dew.position.set(0.12, 0.08, 0.08);
    lotusCap.add(dew);
    bodyGroup.add(lotusCap);
    extras.crown = lotusCap;
  } else if (species === 'onigiri') {
    // Crisp dark nori seaweed wrap hugging bottom half of the rice ball
    const noriMat = makePlushMat('#2d4237', 0.72);
    const nori = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.48, 0.92), noriMat);
    nori.position.set(0, -0.34, 0.02);
    bodyGroup.add(nori);

    // Cute rosy umeboshi plum jewel perched at the peak!
    const ume = new THREE.Mesh(geoSphere, makePlushMat('#eb5e7d', 0.4));
    ume.scale.set(0.18, 0.14, 0.16);
    ume.position.set(0, 0.67, 0.06);
    bodyGroup.add(ume);
    extras.crown = ume;
  } else if (species === 'dango') {
    // Cute hanami mini-dango trio / star sprout crown
    const crown = new THREE.Group();
    crown.position.set(0, 0.68, 0.02);
    const colors = ['#ffb7cf', '#fff7e0', '#b7e8c8'];
    colors.forEach((col, idx) => {
      const pearl = new THREE.Mesh(geoSphere, makePlushMat(col, 0.42));
      pearl.scale.setScalar(0.13);
      pearl.position.set((idx - 1) * 0.21, idx === 1 ? 0.08 : 0.0, 0);
      crown.add(pearl);
    });
    const topStar = new THREE.Mesh(geoStarOcta, makePlushMat('#ffd86b', 0.3));
    topStar.position.set(0, 0.26, 0);
    crown.add(topStar);
    bodyGroup.add(crown);
    extras.crown = crown;

    // Tiny angelic flutter wings on the back!
    const wingMat = makePlushMat('#ffffff', 0.5);
    [-1, 1].forEach((side) => {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * 0.62, 0.10, -0.34);
      const wing = new THREE.Mesh(geoSphere, wingMat);
      wing.scale.set(0.32, 0.19, 0.09);
      wing.position.set(side * 0.14, 0.05, 0);
      wing.rotation.z = side * 0.25;
      wingPivot.add(wing);
      bodyGroup.add(wingPivot);
      extras.wings.push(wingPivot);
    });
  }

  // 5. Orbiting Dizzy Stars Ring (shown briefly after cartoon crash-landings!)
  const dizzyGroup = new THREE.Group();
  dizzyGroup.position.set(0, 1.88, 0);
  dizzyGroup.visible = false;
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffd24d,
    emissive: 0xffb830,
    emissiveIntensity: 0.35,
    roughness: 0.25
  });
  for (let s = 0; s < 3; s++) {
    const a = (s / 3) * Math.PI * 2;
    const star = new THREE.Mesh(geoStarOcta, starMat);
    star.scale.setScalar(0.85);
    star.position.set(Math.cos(a) * 0.58, 0, Math.sin(a) * 0.36);
    dizzyGroup.add(star);
  }
  root.add(dizzyGroup);

  // 6. Floating Emote Billboard Sprite (♥, ♪, わーい!, えっ?!, わぁー!!)
  const emoteMat = new THREE.SpriteMaterial({
    map: createEmoteTexture('heart'),
    transparent: true,
    depthTest: false
  });
  const emoteSprite = new THREE.Sprite(emoteMat);
  emoteSprite.position.set(0.35, 2.08, 0.25);
  emoteSprite.scale.set(1.25, 0.78, 1);
  emoteSprite.visible = false;
  emoteSprite.renderOrder = 50;
  root.add(emoteSprite);

  // 7. Soft Pastel Contact Shadow on Paper
  const shadowMat = new THREE.MeshBasicMaterial({
    map: sharedShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85
  });
  const contactShadow = new THREE.Mesh(geoContactDisc, shadowMat);
  contactShadow.position.set(0, 0.02, -0.15);
  contactShadow.renderOrder = 5;
  root.add(contactShadow);

  return {
    root,
    bodyPivot,
    bodyGroup,
    faceMat,
    cfg,
    leftArm,
    rightArm,
    leftFoot,
    rightFoot,
    extras,
    dizzyGroup,
    emoteSprite,
    emoteMat,
    contactShadow,
    shadowMat
  };
}

// ============================================================================
// 8. 3D SPARKLE & KONPEITO CANDY BURST SYSTEM
// ============================================================================

const geoKonpeito = new THREE.IcosahedronGeometry(0.10, 0);
const sparkles = [];
const sparkleGroup = new THREE.Group();
scene.add(sparkleGroup);

function spawnKawaiiSparkles(cssX, cssY, count = 6, burstSpeed = 140, kind = 'mixed') {
  if (isMotionPaused) return;
  const palette = MOOD_THEMES[currentMood].petalPalette;

  for (let i = 0; i < count; i++) {
    if (sparkles.length >= MAX_SPARKLES) {
      const oldest = sparkles.shift();
      sparkleGroup.remove(oldest.mesh);
      oldest.mesh.material.dispose();
    }

    const usePetal = kind === 'petal' || (kind === 'mixed' && i % 2 === 0);
    const colorHex = palette[Math.floor(Math.random() * palette.length)];
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.22,
      roughness: 0.35,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95
    });
    const mesh = new THREE.Mesh(usePetal ? sharedPetalGeo : geoKonpeito, mat);
    const angle = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
    const spd = burstSpeed * (0.45 + Math.random() * 0.85);
    const baseScale = usePetal ? 0.7 + Math.random() * 0.65 : 0.6 + Math.random() * 0.65;
    mesh.scale.setScalar(baseScale);

    sparkleGroup.add(mesh);
    sparkles.push({
      mesh,
      cssX: cssX + (Math.random() - 0.5) * 14,
      cssY: cssY + (Math.random() - 0.5) * 10,
      z: -0.15 + Math.random() * 0.25,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 40,
      vz: 1.2 + Math.random() * 1.4,
      rotSpeed: new THREE.Vector3(
        (Math.random() - 0.5) * 7,
        (Math.random() - 0.5) * 7,
        (Math.random() - 0.5) * 7
      ),
      age: 0,
      life: 0.65 + Math.random() * 0.55,
      baseScale
    });
  }
}

function updateSparkles(dt) {
  for (let i = sparkles.length - 1; i >= 0; i--) {
    const sp = sparkles[i];
    sp.age += dt;
    if (sp.age >= sp.life) {
      sparkleGroup.remove(sp.mesh);
      sp.mesh.material.dispose();
      sparkles.splice(i, 1);
      continue;
    }

    sp.vy += 420 * dt;
    sp.cssX += sp.vx * dt;
    sp.cssY += sp.vy * dt;
    sp.z += sp.vz * dt;
    sp.vz *= Math.max(0, 1 - dt * 3.5);

    const wPos = cssToWorld(sp.cssX, sp.cssY, sp.z);
    sp.mesh.position.copy(wPos);
    sp.mesh.rotation.x += sp.rotSpeed.x * dt;
    sp.mesh.rotation.y += sp.rotSpeed.y * dt;
    sp.mesh.rotation.z += sp.rotSpeed.z * dt;

    const t = sp.age / sp.life;
    const scaleCurve = t < 0.2 ? t / 0.2 : 1.0 - (t - 0.2) / 0.8;
    sp.mesh.scale.setScalar(Math.max(0.01, sp.baseScale * scaleCurve));
    sp.mesh.material.opacity = Math.max(0, 1.0 - t * t);
  }
}

// ============================================================================
// 9. WALKABLE LEDGE GRAPH & LAYOUT SYNCHRONIZATION
// ============================================================================

const temporarySelectionLedges = []; // { id, docY, xMin, xMax, expiresAt }

function recomputeLayoutAndLedges() {
  let cursorDocY = TOPBAR_CLEARANCE;
  const horizontalCenter = viewportW * 0.5;

  sheetRecords.forEach((sheet) => {
    const w = Math.max(280, Math.round(sheet.el.offsetWidth || Math.min(820, viewportW - 40)));
    const h = Math.max(240, Math.round(sheet.el.offsetHeight || 520));
    sheet.width = w;
    sheet.height = h;
    sheet.docX = Math.round(horizontalCenter - w * 0.5);
    sheet.docY = cursorDocY;
    cursorDocY += h + SHEET_GAP;

    // Build relative walkable ledges inside this sheet (zero per-frame reflow!)
    const ledges = [
      {
        id: `sheet-${sheet.index}-top`,
        localXMin: 26,
        localXMax: w - 26,
        localY: 4,
        priority: 1
      },
      {
        id: `sheet-${sheet.index}-bottom`,
        localXMin: 26,
        localXMax: w - 26,
        localY: h - 3,
        priority: 1
      }
    ];

    const sheetRect = sheet.el.getBoundingClientRect();
    const anchors = sheet.el.querySelectorAll('.ledge-anchor');
    anchors.forEach((anchor, aIdx) => {
      const r = anchor.getBoundingClientRect();
      if (r.width < 48 || r.height < 12) return;
      const localXMin = Math.max(18, r.left - sheetRect.left + 8);
      const localXMax = Math.min(w - 18, r.right - sheetRect.left - 8);
      const localBottomY = r.bottom - sheetRect.top;
      if (localXMax - localXMin > 40 && localBottomY > 28 && localBottomY < h - 18) {
        ledges.push({
          id: `sheet-${sheet.index}-anchor-${aIdx}`,
          localXMin,
          localXMax,
          localY: localBottomY,
          priority: 2
        });
      }
    });

    sheet.ledges = ledges;
    sheet.dirty = true;
  });

  const totalHeight = Math.max(viewportH + 400, cursorDocY + BOTTOM_PADDING);
  if (scrollSpacer) {
    scrollSpacer.style.height = `${totalHeight}px`;
  }
}

function getAllVisibleLedges(scrollY) {
  const result = [];
  const now = performance.now();

  // Include active temporary selected-text ledges first (highest priority!)
  for (let i = temporarySelectionLedges.length - 1; i >= 0; i--) {
    const tl = temporarySelectionLedges[i];
    if (now > tl.expiresAt) {
      temporarySelectionLedges.splice(i, 1);
      continue;
    }
    const sy = tl.docY - scrollY;
    if (sy >= TOPBAR_CLEARANCE - 20 && sy <= viewportH + 40) {
      result.push({
        id: tl.id,
        docY: tl.docY,
        screenY: sy,
        xMin: tl.xMin,
        xMax: tl.xMax,
        priority: 3
      });
    }
  }

  for (const sheet of sheetRecords) {
    const syTop = sheet.docY - scrollY;
    if (syTop > viewportH + 80 || syTop + sheet.height < -80) continue;
    for (const l of sheet.ledges) {
      const sy = syTop + l.localY;
      if (sy >= TOPBAR_CLEARANCE - 10 && sy <= viewportH + 20) {
        result.push({
          id: l.id,
          docY: sheet.docY + l.localY,
          screenY: sy,
          xMin: sheet.docX + l.localXMin,
          xMax: sheet.docX + l.localXMax,
          priority: l.priority
        });
      }
    }
  }
  return result;
}

function findSheetAtCSS(cssX, cssY) {
  for (const s of sheetRecords) {
    if (
      cssX >= s.screenX &&
      cssX <= s.screenX + s.width &&
      cssY >= s.screenY &&
      cssY <= s.screenY + s.height
    ) {
      return s;
    }
  }
  return null;
}

// ============================================================================
// 10. KAWAII MASCOT AI, WALKING, POP-OUT & WILE E. COYOTE PHYSICS
// ============================================================================

const mascots = [];
const mascotGroup = new THREE.Group();
scene.add(mascotGroup);

let speciesBagIndex = 0;
function pickNextSpecies() {
  const sp = SPECIES_LIST[speciesBagIndex % SPECIES_LIST.length];
  speciesBagIndex++;
  return sp;
}

function updateMascotCounterUI() {
  if (!mascotCountText) return;
  const n = mascots.length;
  mascotCountText.textContent = n === 1 ? '1 Mascot' : `${n} Mascots`;
}

function setMascotFace(m, expr) {
  if (m.currentFace === expr) return;
  m.currentFace = expr;
  m.rig.faceMat.map = createKawaiiFaceTexture(expr, m.rig.cfg.cheek, m.rig.cfg.mouth);
  m.rig.faceMat.needsUpdate = true;
}

function showMascotEmote(m, type, duration = 1.25) {
  if (!settings.emotes && type !== 'coyote' && type !== 'fall') return;
  m.emoteType = type;
  m.emoteTimer = duration;
  m.emoteMax = duration;
  m.rig.emoteMat.map = createEmoteTexture(type);
  m.rig.emoteMat.needsUpdate = true;
  m.rig.emoteSprite.visible = true;
}

function removeMascotAt(index) {
  const m = mascots[index];
  if (!m) return;
  mascotGroup.remove(m.rig.root);
  mascots.splice(index, 1);
  updateMascotCounterUI();
}

/**
 * Spawns a cute 3D Kawaii Mascot popping straight out of the HTML-in-Canvas page!
 */
function spawnMascotPopOut({
  cssX,
  cssY,
  species = null,
  preferredLedge = null,
  vx = null,
  vy = null,
  scaleMult = 1.0,
  fromSelection = false
}) {
  if (isMotionPaused) return null;

  // Gently retire oldest walking mascot with a cute goodbye wave if at cap
  if (mascots.length >= MAX_ACTIVE_MASCOTS) {
    const oldest = mascots.find((m) => m.state === 'WALKING' || m.state === 'IDLE_WAVE');
    if (oldest) {
      oldest.state = 'RETIRING';
      oldest.stateTime = 0;
      oldest.vy = -240;
      oldest.vx = oldest.walkDir * 130;
      showMascotEmote(oldest, 'bye', 0.85);
    } else {
      removeMascotAt(0);
    }
  }

  const chosenSpecies = species || pickNextSpecies();
  const rig = createKawaiiMascotRig(chosenSpecies);
  mascotGroup.add(rig.root);

  const sheet = findSheetAtCSS(cssX, cssY);
  if (sheet) {
    triggerSheetRipple(sheet, cssX, cssY);
  }
  spawnKawaiiSparkles(cssX, cssY, fromSelection ? 5 : 7, fromSelection ? 150 : 125, 'mixed');

  const baseWorldScale = (34 * scaleMult) * worldPerPx;
  const dir = Math.random() < 0.5 ? -1 : 1;

  const mascot = {
    species: chosenSpecies,
    rig,
    state: 'POPPING',
    stateTime: 0,
    screenX: cssX,
    screenY: cssY,
    z: supportsNativeHIC ? -0.48 : 0.05, // Starts BEHIND the live HTML page in native HIC!
    vx: vx !== null ? vx : (Math.random() - 0.5) * 180,
    vy: vy !== null ? vy : -(210 + Math.random() * 140),
    vz: supportsNativeHIC ? 3.2 : 1.4,
    walkDir: dir,
    walkSpeed: 42 + Math.random() * 26,
    walkPhase: Math.random() * Math.PI * 2,
    scaleMult,
    baseWorldScale,
    squashX: 0.4,
    squashY: 0.4,
    squashZ: 0.4,
    targetSquashX: 1,
    targetSquashY: 1,
    targetSquashZ: 1,
    currentFace: 'happy',
    blinkTimer: 2.0 + Math.random() * 3.0,
    waveCooldown: 3.5 + Math.random() * 4.5,
    emoteType: null,
    emoteTimer: 0,
    emoteMax: 1,
    ledge: preferredLedge || null,
    fallStartY: 0,
    obliviousDur: 0.2,
    realizeDur: 0.55,
    coyoteStartY: 0,
    coyoteHopped: false,
    canCatchLowerLedge: Math.random() < 0.52,
    fromSelection
  };

  setMascotFace(mascot, 'excited');
  if (fromSelection && Math.random() < 0.45) {
    showMascotEmote(mascot, Math.random() < 0.5 ? 'yay' : 'star', 0.95);
  }

  mascots.push(mascot);
  updateMascotCounterUI();
  return mascot;
}

function landMascotOnLedge(m, ledge, hardLanding = false) {
  m.ledge = {
    id: ledge.id,
    docY: ledge.docY,
    xMin: ledge.xMin,
    xMax: ledge.xMax
  };
  m.screenY = ledge.screenY;
  m.screenX = THREE.MathUtils.clamp(m.screenX, ledge.xMin + 14, ledge.xMax - 14);
  m.z = 0.28;
  m.vx = 0;
  m.vy = 0;
  m.vz = 0;

  if (hardLanding) {
    m.state = 'DIZZY';
    m.stateTime = 0;
    m.squashX = 1.44;
    m.squashY = 0.56;
    m.squashZ = 1.38;
    setMascotFace(m, 'dizzy');
    m.rig.dizzyGroup.visible = true;
    m.rig.emoteSprite.visible = false;
    spawnKawaiiSparkles(m.screenX, m.screenY - 6, 6, 130, 'konpeito');
  } else {
    m.state = 'WALKING';
    m.stateTime = 0;
    m.squashX = 1.3;
    m.squashY = 0.72;
    m.squashZ = 1.24;
    setMascotFace(m, 'happy');
    m.rig.dizzyGroup.visible = false;
    spawnKawaiiSparkles(m.screenX, m.screenY - 4, 3, 75, 'konpeito');
  }
}

function updateMascots(dt, scrollY, scrollVelocity, pointerX, pointerY, timeSec) {
  const visibleLedges = getAllVisibleLedges(scrollY);
  const absScrollVel = Math.abs(scrollVelocity);

  for (let i = mascots.length - 1; i >= 0; i--) {
    const m = mascots[i];
    const rig = m.rig;
    m.stateTime += dt;
    m.baseWorldScale = 34 * m.scaleMult * worldPerPx;

    // Update emote timer
    if (m.emoteTimer > 0) {
      m.emoteTimer -= dt;
      const p = 1.0 - Math.max(0, m.emoteTimer / m.emoteMax);
      const popIn = p < 0.12 ? THREE.MathUtils.lerp(0.45, 1.12, p / 0.12) : p < 0.22 ? THREE.MathUtils.lerp(1.12, 1.0, (p - 0.12) / 0.10) : 1.0;
      const fadeOut = p > 0.82 ? 1.0 - (p - 0.82) / 0.18 : 1.0;
      rig.emoteSprite.scale.set(1.56 * popIn, 0.98 * popIn, 1);
      rig.emoteMat.opacity = Math.max(0, fadeOut);
      rig.emoteSprite.position.y = 2.18 + Math.sin(timeSec * 9.0 + i) * 0.06;
      if (m.emoteTimer <= 0) {
        rig.emoteSprite.visible = false;
      }
    }

    // Smooth elastic spring recovery for squash-and-stretch
    const springRate = Math.min(1, dt * 11.5);
    m.squashX += (m.targetSquashX - m.squashX) * springRate;
    m.squashY += (m.targetSquashY - m.squashY) * springRate;
    m.squashZ += (m.targetSquashZ - m.squashZ) * springRate;
    m.targetSquashX = 1;
    m.targetSquashY = 1;
    m.targetSquashZ = 1;

    // Reset default limb rotations gently
    let targetBodyRotX = 0;
    let targetBodyRotY = m.walkDir > 0 ? 0.28 : -0.28;
    let targetBodyRotZ = 0;
    let hopOffsetY = 0;
    let shadowAlpha = 0.0;

    // ------------------------------------------------------------------
    // STATE 1: POPPING OUT OF THE PAGE (z < 0 -> z > 0)
    // ------------------------------------------------------------------
    if (m.state === 'POPPING') {
      const prevY = m.screenY;
      m.vy += 980 * dt;
      m.screenX += m.vx * dt;
      m.screenY += m.vy * dt;
      m.z = Math.min(0.32, m.z + m.vz * dt);
      m.vz *= Math.max(0, 1 - dt * 2.4);

      // Keep inside horizontal viewport gracefully
      const margin = 34;
      if (m.screenX < margin) {
        m.screenX = margin;
        m.vx = Math.abs(m.vx) * 0.6;
      } else if (m.screenX > viewportW - margin) {
        m.screenX = viewportW - margin;
        m.vx = -Math.abs(m.vx) * 0.6;
      }

      // Juicy launch stretch
      const stretch = THREE.MathUtils.clamp(-m.vy * 0.0005, -0.14, 0.24);
      m.targetSquashY = 1 + stretch;
      m.targetSquashX = 1 - stretch * 0.45;
      m.targetSquashZ = 1 - stretch * 0.45;
      targetBodyRotY = 0;
      targetBodyRotZ = THREE.MathUtils.clamp(-m.vx * 0.0014, -0.32, 0.32);

      // Arms raised happily during pop!
      rig.leftArm.position.y = 0.16;
      rig.rightArm.position.y = 0.16;
      rig.leftFoot.rotation.x = 0.5;
      rig.rightFoot.rotation.x = -0.5;

      // Once out in front of the paper and arcing downward, land on a walkable ledge!
      if (m.vy > 0 && m.z > 0.10) {
        let bestLedge = null;

        // First check preferred ledge (e.g., highlighted text baseline!)
        if (m.ledge) {
          const prefY = m.ledge.docY - scrollY;
          if (
            m.screenX >= m.ledge.xMin - 18 &&
            m.screenX <= m.ledge.xMax + 18 &&
            prevY <= prefY + 12 &&
            m.screenY >= prefY - 6
          ) {
            bestLedge = { ...m.ledge, screenY: prefY };
          }
        }

        // Otherwise check any visible page ledge we just crossed
        if (!bestLedge) {
          let bestDist = Infinity;
          for (const l of visibleLedges) {
            if (m.screenX >= l.xMin - 10 && m.screenX <= l.xMax + 10) {
              if (prevY <= l.screenY + 14 && m.screenY >= l.screenY - 6) {
                const dist = Math.abs(m.screenY - l.screenY) - l.priority * 8;
                if (dist < bestDist) {
                  bestDist = dist;
                  bestLedge = l;
                }
              }
            }
          }
        }

        if (bestLedge) {
          landMascotOnLedge(m, bestLedge, false);
        } else if (m.screenY > viewportH + 90) {
          removeMascotAt(i);
          continue;
        }
      }
    }

    // ------------------------------------------------------------------
    // STATE 2: WALKING ALONG A PAGE LEDGE / SELECTED TEXT LINE
    // ------------------------------------------------------------------
    else if (m.state === 'WALKING' || m.state === 'IDLE_WAVE' || m.state === 'DIZZY') {
      // Check if the ground ledge scrolled away from underneath our feet!
      const currentLedgeY = m.ledge ? m.ledge.docY - scrollY : m.screenY;
      const groundDrift = Math.abs(m.screenY - currentLedgeY);

      if (groundDrift > 20) {
        // WILE E. COYOTE TRIGGER!! Stay suspended in mid-air where ground USED to be!
        m.state = 'COYOTE_OBLIVIOUS';
        m.stateTime = 0;
        m.coyoteStartY = m.screenY;
        m.coyoteHopped = false;
        m.rig.dizzyGroup.visible = false;
        const dramaticBoost = settings.coyoteDramatic ? 1.32 : 0.82;
        m.obliviousDur = (isReducedMotion ? 0.12 : 0.16 + Math.random() * 0.14) * dramaticBoost;
        m.realizeDur = (isReducedMotion ? 0.34 : 0.48 + Math.random() * 0.18) * dramaticBoost;
        m.canCatchLowerLedge = Math.random() < 0.52;
      } else {
        // Gently lock feet to ledge for tiny sub-threshold trackpad nudges
        m.screenY += (currentLedgeY - m.screenY) * Math.min(1, dt * 16);
        shadowAlpha = 0.85;

        if (m.state === 'DIZZY') {
          rig.dizzyGroup.visible = true;
          rig.dizzyGroup.rotation.y += dt * 5.2;
          targetBodyRotZ = Math.sin(m.stateTime * 16.0) * 0.16;
          targetBodyRotY = 0;
          rig.leftArm.position.y = -0.08;
          rig.rightArm.position.y = -0.08;
          if (m.stateTime >= 0.92) {
            rig.dizzyGroup.visible = false;
            m.state = 'WALKING';
            m.stateTime = 0;
            setMascotFace(m, 'happy');
            m.squashX = 1.18;
            m.squashY = 0.85;
            showMascotEmote(m, 'star', 0.9);
          }
        } else if (m.state === 'IDLE_WAVE') {
          // Cute stop-and-wave toward the reader!
          targetBodyRotY = 0;
          const waveBounce = Math.abs(Math.sin(m.stateTime * 9.0));
          hopOffsetY = waveBounce * 8;
          targetBodyRotZ = Math.sin(m.stateTime * 9.0) * 0.12;
          rig.leftArm.position.y = 0.24 + Math.sin(m.stateTime * 18.0) * 0.08;
          rig.rightArm.position.y = 0.24 + Math.cos(m.stateTime * 18.0) * 0.08;
          rig.leftFoot.position.z = 0.12;
          rig.rightFoot.position.z = 0.12;
          shadowAlpha = 0.85 - waveBounce * 0.25;

          if (m.stateTime >= 1.15) {
            m.state = 'WALKING';
            m.stateTime = 0;
            setMascotFace(m, 'happy');
          }
        } else {
          // Cute bouncy waddle walk along the ledge!
          const speedScale = isReducedMotion ? 0.55 : 1.0;
          m.screenX += m.walkDir * m.walkSpeed * speedScale * dt;
          if (m.ledge) {
            const minX = m.ledge.xMin + 16;
            const maxX = m.ledge.xMax - 16;
            if (m.screenX <= minX) {
              m.screenX = minX;
              m.walkDir = 1;
            } else if (m.screenX >= maxX) {
              m.screenX = maxX;
              m.walkDir = -1;
            }
          }

          m.walkPhase += dt * (isReducedMotion ? 5.0 : 9.6);
          const bounce = Math.abs(Math.sin(m.walkPhase));
          hopOffsetY = bounce * (isReducedMotion ? 2.5 : 6.0);
          targetBodyRotZ = Math.sin(m.walkPhase) * (isReducedMotion ? 0.05 : 0.13);
          shadowAlpha = 0.88 - bounce * 0.28;

          // Pattering tiny feet & swinging arms
          const swing = Math.sin(m.walkPhase);
          rig.leftFoot.position.z = 0.12 + swing * 0.16;
          rig.rightFoot.position.z = 0.12 - swing * 0.16;
          rig.leftFoot.position.y = -0.66 + Math.max(0, swing) * 0.08;
          rig.rightFoot.position.y = -0.66 + Math.max(0, -swing) * 0.08;
          rig.leftArm.position.y = -0.06 - swing * 0.09;
          rig.rightArm.position.y = -0.06 + swing * 0.09;

          // Curious peek toward nearby cursor!
          const dxCur = pointerX - m.screenX;
          const dyCur = pointerY - (m.screenY - 22);
          const distCur = Math.hypot(dxCur, dyCur);
          if (distCur < 95 && pointerX > 0) {
            targetBodyRotY = THREE.MathUtils.clamp(dxCur * 0.008, -0.45, 0.45);
            targetBodyRotX = THREE.MathUtils.clamp(dyCur * 0.004, -0.25, 0.25);
          }

          // Natural blinking
          m.blinkTimer -= dt;
          if (m.blinkTimer <= 0 && m.currentFace === 'happy') {
            setMascotFace(m, 'blink');
            m.blinkTimer = 0.14;
          } else if (m.blinkTimer <= 0 && m.currentFace === 'blink') {
            setMascotFace(m, 'happy');
            m.blinkTimer = 2.6 + Math.random() * 3.4;
          }

          // Occasional happy pause & wave with emote!
          m.waveCooldown -= dt;
          if (m.waveCooldown <= 0) {
            m.waveCooldown = 4.5 + Math.random() * 5.5;
            m.state = 'IDLE_WAVE';
            m.stateTime = 0;
            setMascotFace(m, 'excited');
            const pool = ['heart', 'music', 'yay', 'star'];
            showMascotEmote(m, pool[Math.floor(Math.random() * pool.length)], 1.2);
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // STATE 3: COYOTE_OBLIVIOUS — Clueless Mid-Air Waddle (Ground Just Vanished!)
    // ------------------------------------------------------------------
    else if (m.state === 'COYOTE_OBLIVIOUS') {
      // Stays suspended right in viewport space, happily taking 1-2 clueless air steps!
      m.screenX += m.walkDir * m.walkSpeed * 0.45 * dt;
      m.walkPhase += dt * 11.5;
      hopOffsetY = Math.abs(Math.sin(m.walkPhase)) * 4.5;
      targetBodyRotZ = Math.sin(m.walkPhase) * 0.11;
      rig.leftFoot.position.z = 0.12 + Math.sin(m.walkPhase) * 0.18;
      rig.rightFoot.position.z = 0.12 - Math.sin(m.walkPhase) * 0.18;
      shadowAlpha = 0.0; // No shadow—floor is GONE!

      if (m.stateTime >= m.obliviousDur) {
        m.state = 'COYOTE_REALIZE';
        m.stateTime = 0;
        m.coyoteStartY = m.screenY;
        m.coyoteHopped = false;
        setMascotFace(m, 'surprised');
        showMascotEmote(m, 'coyote', m.realizeDur + 0.18);
      }
    }

    // ------------------------------------------------------------------
    // STATE 4: COYOTE_REALIZE — FREEZE, LOOK DOWN, "えっ?!", FLAIL PAWS!
    // ------------------------------------------------------------------
    else if (m.state === 'COYOTE_REALIZE') {
      const progress = Math.min(1, m.stateTime / Math.max(0.05, m.realizeDur));
      shadowAlpha = 0.0;

      // Cute comedic upward "gulp!" startle hop right when they realize
      const gulpArc = progress < 0.35 ? Math.sin((progress / 0.35) * Math.PI) * 18 : 0;
      m.screenY = m.coyoteStartY - gulpArc;

      if (progress < 0.62) {
        // Look straight DOWN at the missing floor between their feet!
        targetBodyRotX = 0.46;
        targetBodyRotY = Math.sin(m.stateTime * 14.0) * 0.18;
      } else {
        // Classic Wile E. Coyote "uh-oh..." helpless look right at the camera!
        targetBodyRotX = 0.04;
        targetBodyRotY = 0;
      }

      // Frantic cute mid-air shiver & paw windmilling
      const flail = isReducedMotion ? 10.0 : 38.0;
      targetBodyRotZ = Math.sin(m.stateTime * flail) * (isReducedMotion ? 0.06 : 0.16);
      rig.leftArm.position.y = 0.22 + Math.sin(m.stateTime * flail) * 0.18;
      rig.rightArm.position.y = 0.22 - Math.sin(m.stateTime * flail) * 0.18;
      rig.leftFoot.position.z = 0.14 + Math.sin(m.stateTime * flail * 1.15) * 0.24;
      rig.rightFoot.position.z = 0.14 - Math.sin(m.stateTime * flail * 1.15) * 0.24;

      // Subtle panicked squash pulse + cute tiny mid-air kicking puff sparkles
      m.targetSquashX = 1.0 + Math.sin(m.stateTime * 24.0) * 0.08;
      m.targetSquashY = 1.0 - Math.sin(m.stateTime * 24.0) * 0.08;
      if (Math.random() < dt * 8.0) {
        spawnKawaiiSparkles(m.screenX + (Math.random() - 0.5) * 18, m.screenY + 4, 1, 48, 'konpeito');
      }

      if (m.stateTime >= m.realizeDur) {
        m.state = 'FALLING';
        m.stateTime = 0;
        m.fallStartY = m.screenY;
        m.vy = -85; // Tiny cartoon apex hover before dropping like a stone!
        m.vx = (Math.random() - 0.5) * 70;
        setMascotFace(m, 'falling');
        if (Math.random() < 0.55) {
          showMascotEmote(m, 'fall', 0.7);
        }
        spawnKawaiiSparkles(m.screenX, m.screenY - 10, 4, 110, 'konpeito');
      }
    }

    // ------------------------------------------------------------------
    // STATE 5: FALLING — Exaggerated Cartoon Plunge with Stretch & Catch!
    // ------------------------------------------------------------------
    else if (m.state === 'FALLING') {
      const prevY = m.screenY;
      m.vy = Math.min(1480, m.vy + 1850 * dt);
      m.screenX += m.vx * dt;
      m.screenY += m.vy * dt;
      m.z = Math.min(0.65, m.z + dt * 0.35);
      shadowAlpha = 0.0;

      // Volume-preserving vertical cartoon stretch!
      const stretchY = 1.0 + THREE.MathUtils.clamp(m.vy * 0.00032, 0, 0.36);
      const pinchXZ = 1.0 / Math.sqrt(stretchY);
      m.targetSquashY = stretchY;
      m.targetSquashX = pinchXZ;
      m.targetSquashZ = pinchXZ;

      // Flailing arms raised straight overhead + bicycling feet
      const bike = isReducedMotion ? 10 : 32;
      rig.leftArm.position.y = 0.34 + Math.sin(m.stateTime * bike) * 0.08;
      rig.rightArm.position.y = 0.34 - Math.sin(m.stateTime * bike) * 0.08;
      rig.leftFoot.position.z = 0.14 + Math.sin(m.stateTime * bike) * 0.24;
      rig.rightFoot.position.z = 0.14 - Math.sin(m.stateTime * bike) * 0.24;

      targetBodyRotY = Math.sin(m.stateTime * 7.0) * 0.35;
      targetBodyRotZ = Math.sin(m.stateTime * 11.0) * 0.28;
      targetBodyRotX = -0.18;

      // Occasional trailing panic star
      if (Math.random() < dt * 7.0) {
        spawnKawaiiSparkles(m.screenX, m.screenY - 24, 1, 55, 'konpeito');
      }

      // Chance to bounce-land onto a lower ledge once we've fallen far enough & scroll settled!
      if (
        m.canCatchLowerLedge &&
        m.vy > 220 &&
        m.screenY - m.fallStartY > 155 &&
        absScrollVel < 90
      ) {
        for (const l of visibleLedges) {
          if (
            m.screenX >= l.xMin + 8 &&
            m.screenX <= l.xMax - 8 &&
            prevY <= l.screenY + 8 &&
            m.screenY >= l.screenY - 4 &&
            l.screenY < viewportH - 36
          ) {
            landMascotOnLedge(m, l, true);
            break;
          }
        }
      }

      if (m.state === 'FALLING' && m.screenY > viewportH + 78) {
        // Cute pastel "poof!" sparkle cloud peeking up from the bottom edge!
        spawnKawaiiSparkles(
          THREE.MathUtils.clamp(m.screenX, 40, viewportW - 40),
          viewportH - 12,
          7,
          160,
          'mixed'
        );
        removeMascotAt(i);
        continue;
      }
    }

    // ------------------------------------------------------------------
    // STATE 6: RETIRING — Happy Goodbye Hop Off-Page!
    // ------------------------------------------------------------------
    else if (m.state === 'RETIRING') {
      m.vy += 880 * dt;
      m.screenX += m.vx * dt;
      m.screenY += m.vy * dt;
      m.z += dt * 0.4;
      targetBodyRotY = 0;
      targetBodyRotZ = Math.sin(m.stateTime * 12) * 0.22;
      rig.leftArm.position.y = 0.28;
      rig.rightArm.position.y = 0.28;
      if (m.screenY > viewportH + 90 || m.stateTime > 1.4) {
        removeMascotAt(i);
        continue;
      }
    }

    // Secondary lively animations on ears, tails, wings, and crowns
    const animSpeed = m.state === 'COYOTE_REALIZE' || m.state === 'FALLING' ? 28.0 : 8.5;
    rig.extras.ears.forEach((ear, eIdx) => {
      ear.rotation.x = 0.08 + Math.sin(timeSec * animSpeed + i + eIdx) * 0.14;
    });
    if (rig.extras.tail) {
      rig.extras.tail.rotation.z = Math.sin(timeSec * animSpeed * 1.15 + i) * 0.28;
    }
    rig.extras.wings.forEach((wing, wIdx) => {
      const side = wIdx === 0 ? -1 : 1;
      wing.rotation.y = side * (0.2 + Math.sin(timeSec * animSpeed * 1.6 + i) * 0.45);
    });
    if (rig.extras.crown) {
      rig.extras.crown.rotation.y = Math.sin(timeSec * 3.0 + i) * 0.18;
    }

    // Apply smooth rotations, squash-and-stretch, and world position
    const rotLerp = Math.min(1, dt * 14);
    rig.bodyGroup.rotation.x += (targetBodyRotX - rig.bodyGroup.rotation.x) * rotLerp;
    rig.bodyGroup.rotation.y += (targetBodyRotY - rig.bodyGroup.rotation.y) * rotLerp;
    rig.bodyGroup.rotation.z += (targetBodyRotZ - rig.bodyGroup.rotation.z) * rotLerp;

    rig.bodyPivot.scale.set(m.squashX, m.squashY, m.squashZ);
    rig.bodyPivot.position.y = hopOffsetY * 0.032;

    rig.contactShadow.visible = shadowAlpha > 0.02;
    rig.shadowMat.opacity = shadowAlpha;
    rig.contactShadow.scale.setScalar(1.0 - hopOffsetY * 0.025);

    const worldPos = cssToWorld(m.screenX, m.screenY, m.z);
    rig.root.position.copy(worldPos);
    rig.root.scale.setScalar(m.baseWorldScale);
  }

  // Friendly soft horizontal separation so walking mascots politely avoid clipping into each other
  const minSep = 56;
  for (let a = 0; a < mascots.length; a++) {
    const ma = mascots[a];
    if (ma.state !== 'WALKING' && ma.state !== 'IDLE_WAVE') continue;
    for (let b = a + 1; b < mascots.length; b++) {
      const mb = mascots[b];
      if (mb.state !== 'WALKING' && mb.state !== 'IDLE_WAVE') continue;
      if (Math.abs(ma.screenY - mb.screenY) > 36) continue;
      const dx = mb.screenX - ma.screenX;
      const absDx = Math.abs(dx);
      if (absDx < minSep) {
        const push = (minSep - absDx) * Math.min(0.45, dt * 7.5);
        const sign = dx >= 0 ? 1 : -1;
        ma.screenX -= sign * push;
        mb.screenX += sign * push;
        if (ma.ledge) ma.screenX = THREE.MathUtils.clamp(ma.screenX, ma.ledge.xMin + 16, ma.ledge.xMax - 16);
        if (mb.ledge) mb.screenX = THREE.MathUtils.clamp(mb.screenX, mb.ledge.xMin + 16, mb.ledge.xMax - 16);
        if (absDx < 42 && ma.walkDir === sign && mb.walkDir === -sign) {
          ma.walkDir = -sign;
          mb.walkDir = sign;
        }
      }
    }
  }
}

// ============================================================================
// 11. CURSOR POP-OUTS & TEXT SELECTION MASCOT POURING
// ============================================================================

let pointerCssX = -1000;
let pointerCssY = -1000;
let lastPointerX = -1000;
let lastPointerY = -1000;
let pointerActiveOnSheet = false;
let isPointerDown = false;
let cursorTravelSparkle = 0;
let cursorTravelMascot = 0;
let lastCursorMascotTime = 0;

function handlePointerMove(e) {
  pointerCssX = e.clientX;
  pointerCssY = e.clientY;

  const sheet = findSheetAtCSS(pointerCssX, pointerCssY);
  pointerActiveOnSheet = Boolean(sheet);

  if (lastPointerX < -500) {
    lastPointerX = pointerCssX;
    lastPointerY = pointerCssY;
    return;
  }

  const dist = Math.hypot(pointerCssX - lastPointerX, pointerCssY - lastPointerY);
  lastPointerX = pointerCssX;
  lastPointerY = pointerCssY;

  if (isMotionPaused || !settings.cursorPop || !sheet || isPointerDown) return;

  cursorTravelSparkle += dist;
  cursorTravelMascot += dist;

  // Gentle konpeito & sakura sparkles trailing cursor on paper
  if (cursorTravelSparkle >= (isReducedMotion ? 110 : 52)) {
    cursorTravelSparkle = 0;
    spawnKawaiiSparkles(pointerCssX, pointerCssY, 2, 85, 'mixed');
  }

  // Cute 3D mascot popping straight out of the page near cursor!
  const now = performance.now();
  const minCooldown = isReducedMotion ? 1400 : 620;
  const distThreshold = isReducedMotion ? 320 : 195;

  if (cursorTravelMascot >= distThreshold && now - lastCursorMascotTime >= minCooldown) {
    cursorTravelMascot = 0;
    lastCursorMascotTime = now;

    // Slight gentle lateral arc so mascot pops playfully right from cursor and lands cleanly nearby
    const offsetVx = (Math.random() < 0.5 ? -1 : 1) * (55 + Math.random() * 85);
    spawnMascotPopOut({
      cssX: pointerCssX,
      cssY: pointerCssY,
      vx: offsetVx,
      vy: -(195 + Math.random() * 115),
      scaleMult: 0.94 + Math.random() * 0.16
    });
  }
}

window.addEventListener('pointermove', handlePointerMove, { passive: true });
window.addEventListener('pointerdown', () => {
  isPointerDown = true;
}, { passive: true });
window.addEventListener('pointerup', () => {
  isPointerDown = false;
  // Trigger a celebratory finish pour if text was just selected!
  checkSelectionAndPour(true);
}, { passive: true });

// Text Selection Mascot Pouring State
let activeSelectionSheet = null;
let activeSelectionUvRect = new THREE.Vector4(0, 0, 0, 0);
let activeSelectionAlpha = 0;
let lastSelectionSignature = '';
let lastReleaseBurstSignature = '';
let lastSelectionPourTime = 0;

function checkSelectionAndPour(isReleaseBurst = false) {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
    activeSelectionSheet = null;
    lastSelectionSignature = '';
    lastReleaseBurstSignature = '';
    return;
  }

  const text = sel.toString().trim();
  if (text.length < 2) {
    activeSelectionSheet = null;
    return;
  }

  const range = sel.getRangeAt(0);
  const anchorEl =
    range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
      ? range.commonAncestorContainer
      : range.commonAncestorContainer.parentElement;
  const sheetEl = anchorEl ? anchorEl.closest('.journal-sheet') : null;
  if (!sheetEl) {
    activeSelectionSheet = null;
    return;
  }

  const sheetIdx = Number(sheetEl.dataset.sheetIndex);
  const sheet = sheetRecords[sheetIdx];
  if (!sheet) return;

  // Ensure live native ::selection highlight paints cleanly into the WebGL texture!
  sheet.dirty = true;
  if (typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }

  const rawRects = Array.from(range.getClientRects()).filter(
    (r) => r.width >= 10 && r.height >= 8 && r.bottom >= TOPBAR_CLEARANCE - 20 && r.top <= viewportH + 20
  );
  if (rawRects.length === 0) return;

  // Compute bounding UV rect for the soft golden-sakura shader aura around selected text
  let minL = Infinity;
  let minT = Infinity;
  let maxR = -Infinity;
  let maxB = -Infinity;
  rawRects.forEach((r) => {
    minL = Math.min(minL, r.left);
    minT = Math.min(minT, r.top);
    maxR = Math.max(maxR, r.right);
    maxB = Math.max(maxB, r.bottom);
  });

  const uMin = THREE.MathUtils.clamp((minL - sheet.screenX) / Math.max(1, sheet.width), 0, 1);
  const uMax = THREE.MathUtils.clamp((maxR - sheet.screenX) / Math.max(1, sheet.width), 0, 1);
  const vMax = THREE.MathUtils.clamp(1.0 - (minT - sheet.screenY) / Math.max(1, sheet.height), 0, 1);
  const vMin = THREE.MathUtils.clamp(1.0 - (maxB - sheet.screenY) / Math.max(1, sheet.height), 0, 1);
  activeSelectionSheet = sheet;
  activeSelectionUvRect.set(uMin, vMin, uMax, vMax);

  if (isMotionPaused) return;

  const now = performance.now();
  const scrollY = window.scrollY;
  const signature = `${sheetIdx}:${text.length}:${Math.round(maxR)}:${Math.round(maxB)}`;

  // Register walkable temporary ledges right along the bottom edge of selected lines!
  const expiresAt = now + 26000;
  rawRects.slice(0, 4).forEach((r, rIdx) => {
    const ledgeId = `sel-${sheetIdx}-${rIdx}-${Math.round(r.bottom + scrollY)}`;
    const existing = temporarySelectionLedges.find((l) => l.id === ledgeId);
    const xMin = Math.max(sheet.screenX + 14, r.left - 8);
    const xMax = Math.min(sheet.screenX + sheet.width - 14, r.right + 8);
    if (xMax - xMin < 36) return;
    if (existing) {
      existing.xMin = Math.min(existing.xMin, xMin);
      existing.xMax = Math.max(existing.xMax, xMax);
      existing.expiresAt = expiresAt;
    } else {
      temporarySelectionLedges.push({
        id: ledgeId,
        docY: r.bottom + scrollY,
        xMin,
        xMax,
        expiresAt
      });
    }
  });

  // Cap temporary ledges cleanly
  if (temporarySelectionLedges.length > 10) {
    temporarySelectionLedges.splice(0, temporarySelectionLedges.length - 10);
  }

  // Pour cute mascots out of the selected text!
  const cooldown = isReleaseBurst ? 90 : 280;
  const shouldPour = isReleaseBurst
    ? signature !== lastReleaseBurstSignature
    : signature !== lastSelectionSignature && now - lastSelectionPourTime >= cooldown;

  if (shouldPour) {
    if (isReleaseBurst) {
      lastReleaseBurstSignature = signature;
    } else {
      lastSelectionSignature = signature;
    }
    lastSelectionPourTime = now;

    const pourCount = isReleaseBurst
      ? Math.min(4, Math.max(2, Math.ceil(rawRects.length * 1.2)))
      : 1;

    for (let k = 0; k < pourCount; k++) {
      const targetRect = rawRects[(rawRects.length - 1 - k + rawRects.length) % rawRects.length];
      const frac = pourCount === 1 ? 0.55 : 0.14 + (k / Math.max(1, pourCount - 1)) * 0.72;
      const spawnX = targetRect.left + targetRect.width * frac;
      const spawnY = targetRect.top + targetRect.height * 0.55;

      const prefLedge = {
        id: `sel-line-${Math.round(targetRect.bottom + scrollY)}`,
        docY: targetRect.bottom + scrollY,
        xMin: Math.max(sheet.screenX + 16, targetRect.left - 18),
        xMax: Math.min(sheet.screenX + sheet.width - 16, targetRect.right + 18)
      };

      const launchOne = () => {
        spawnMascotPopOut({
          cssX: spawnX,
          cssY: spawnY,
          preferredLedge: prefLedge.xMax - prefLedge.xMin > 40 ? prefLedge : null,
          vx: (frac - 0.5) * 165 + (Math.random() - 0.5) * 40,
          vy: -(175 + Math.random() * 115),
          scaleMult: 0.88 + Math.random() * 0.12,
          fromSelection: true
        });
      };

      if (k === 0) {
        launchOne();
      } else {
        window.setTimeout(launchOne, k * 90);
      }
    }
  }
}

document.addEventListener('selectionchange', () => {
  checkSelectionAndPour(false);
});

// ============================================================================
// 12. INTERACTIVE UI CONTROLS (BUTTONS, MOODS, STAMPS, DETAILS, HAIKU)
// ============================================================================

function applyMood(moodKey) {
  if (!MOOD_THEMES[moodKey]) return;
  currentMood = moodKey;
  document.body.dataset.mood = moodKey;

  moodButtons.forEach((btn) => {
    const active = btn.dataset.moodPick === moodKey;
    btn.classList.toggle('is-selected', active);
  });

  const theme = MOOD_THEMES[moodKey];
  skyUniforms.uTopColor.value.copy(theme.skyTop);
  skyUniforms.uMidColor.value.copy(theme.skyMid);
  skyUniforms.uBotColor.value.copy(theme.skyBot);

  sheetRecords.forEach((s) => {
    s.material.uniforms.uRippleColor.value.copy(theme.ripple);
    s.material.uniforms.uSelectColor.value.copy(theme.selectGlow);
    s.dirty = true;
  });

  ambientPetals.forEach((p, idx) => {
    p.material.color.set(theme.petalPalette[idx % theme.petalPalette.length]);
  });

  if (typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
}

moodButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    applyMood(btn.dataset.moodPick);
    const rect = btn.getBoundingClientRect();
    spawnKawaiiSparkles(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, 10, 150, 'mixed');
  });
});

// Summon Mascot Parade button on Cover Sheet
if (btnSpawnSquad) {
  btnSpawnSquad.addEventListener('click', () => {
    const rect = btnSpawnSquad.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    SPECIES_LIST.forEach((sp, idx) => {
      window.setTimeout(() => {
        spawnMascotPopOut({
          cssX: cx + (idx - 2.5) * 44,
          cssY: cy,
          species: sp,
          vx: (idx - 2.5) * 58,
          vy: -(240 + Math.random() * 90),
          scaleMult: 0.96
        });
      }, idx * 95);
    });
  });
}

// Scatter Konpeito Candy button
if (btnTossKonpeito) {
  btnTossKonpeito.addEventListener('click', () => {
    const rect = btnTossKonpeito.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    spawnKawaiiSparkles(cx, cy, 24, 240, 'konpeito');
    const sheet = sheetRecords[0];
    if (sheet) triggerSheetRipple(sheet, cx, cy);
  });
}

// Clickable Mascot Field Guide Postcards on Sheet 2
mascotCardButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const sp = btn.dataset.spawnSpecies;
    const rect = btn.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.48;
    const cardLedge = {
      id: `mascot-card-${sp}`,
      docY: rect.bottom + window.scrollY,
      xMin: rect.left + 8,
      xMax: rect.right - 8
    };
    const m = spawnMascotPopOut({
      cssX: cx,
      cssY: cy,
      species: sp,
      preferredLedge: cardLedge,
      vx: (Math.random() - 0.5) * 65,
      vy: -215,
      scaleMult: 1.04
    });
    if (m) {
      showMascotEmote(m, 'yay', 1.3);
    }
    sheetRecords[2].dirty = true;
  });
});

// Native <details> accordion toggles recompute layout & repaint Sheet 3 cleanly
document.querySelectorAll('.kawaii-details').forEach((det) => {
  det.addEventListener('toggle', () => {
    recomputeLayoutAndLedges();
    markAllSheetsDirty();
    if (typeof canvas.requestPaint === 'function') {
      canvas.requestPaint();
    }
  });
});

// Kawaii Studio Checkboxes on Sheet 4
if (optCursorPop) {
  optCursorPop.addEventListener('change', () => {
    settings.cursorPop = optCursorPop.checked;
    sheetRecords[4].dirty = true;
  });
}
if (optEmotes) {
  optEmotes.addEventListener('change', () => {
    settings.emotes = optEmotes.checked;
    sheetRecords[4].dirty = true;
  });
}
if (optCoyoteDramatic) {
  optCoyoteDramatic.addEventListener('change', () => {
    settings.coyoteDramatic = optCoyoteDramatic.checked;
    sheetRecords[4].dirty = true;
  });
}

// Kawaii Stamp Card on Sheet 4
let stampCount = 0;
if (btnStampKawaii) {
  btnStampKawaii.addEventListener('click', () => {
    stampCount = (stampCount % 5) + 1;
    const stamps = ['🌸', '🍡', '🎀', '⭐', '💖'];
    stampSlots.forEach((slot, idx) => {
      const filled = idx < stampCount;
      slot.classList.toggle('is-stamped', filled);
      slot.textContent = filled ? stamps[idx] : '○';
    });
    if (stampCounterBadge) {
      stampCounterBadge.textContent = `${stampCount} / 5 Stamps`;
    }
    if (stampBtnLabel) {
      stampBtnLabel.textContent =
        stampCount === 5 ? 'Full Card! Celebrate! 🎉' : 'Stamp “Kawaii!” (+1 Mascot)';
    }

    const rect = btnStampKawaii.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.4;
    const count = stampCount === 5 ? 3 : 1;
    for (let k = 0; k < count; k++) {
      spawnMascotPopOut({
        cssX: cx + (k - (count - 1) * 0.5) * 38,
        cssY: cy,
        vx: (k - (count - 1) * 0.5) * 90,
        vy: -245,
        scaleMult: 1.0
      });
    }
    sheetRecords[4].dirty = true;
  });
}

// Haiku Guestbook Form on Sheet 5
function updateHaikuCounter() {
  if (!haikuInput || !haikuCharCount) return;
  haikuCharCount.textContent = `${haikuInput.value.length} / 180`;
  sheetRecords[5].dirty = true;
}

if (haikuInput) {
  haikuInput.addEventListener('input', updateHaikuCounter);
  updateHaikuCounter();
}

if (btnInspireHaiku && haikuInput) {
  btnInspireHaiku.addEventListener('click', () => {
    haikuSampleIdx = (haikuSampleIdx + 1) % SAMPLE_HAIKUS.length;
    haikuInput.value = SAMPLE_HAIKUS[haikuSampleIdx];
    updateHaikuCounter();
    if (haikuFeedback) {
      haikuFeedback.textContent = '✨ Fresh seasonal haiku penned on the washi page!';
    }
    const rect = btnInspireHaiku.getBoundingClientRect();
    spawnKawaiiSparkles(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, 8, 130, 'petal');
  });
}

if (haikuForm && haikuInput) {
  haikuForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = haikuInput.value.trim();
    if (val.length < 3) {
      if (haikuFeedback) {
        haikuFeedback.textContent = 'Please write a short haiku (at least 3 characters) first!';
      }
      sheetRecords[5].dirty = true;
      return;
    }

    if (haikuFeedback) {
      haikuFeedback.textContent = '🌸 Your haiku echoed across the paper—mascots are pouring out!';
    }
    const rect = haikuInput.getBoundingClientRect();
    for (let k = 0; k < 5; k++) {
      window.setTimeout(() => {
        spawnMascotPopOut({
          cssX: rect.left + rect.width * (0.18 + k * 0.16),
          cssY: rect.top + rect.height * 0.55,
          vx: (k - 2) * 52,
          vy: -(200 + Math.random() * 110),
          scaleMult: 0.94,
          fromSelection: true
        });
      }, k * 85);
    }
    sheetRecords[5].dirty = true;
  });
}

// Chapter navigation jump pills
chapterButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.sheetTarget);
    const target = sheetRecords[idx];
    if (!target) return;
    window.scrollTo({
      top: Math.max(0, target.docY - TOPBAR_CLEARANCE),
      behavior: isReducedMotion ? 'auto' : 'smooth'
    });
  });
});

if (btnBackTop) {
  btnBackTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: isReducedMotion ? 'auto' : 'smooth' });
  });
}

// Accessible Pause / Play Motion Toggle (label changes without conflicting aria-pressed)
if (btnToggleMotion) {
  btnToggleMotion.addEventListener('click', () => {
    isMotionPaused = !isMotionPaused;
    if (motionIcon) motionIcon.textContent = isMotionPaused ? '▶' : '⏸';
    if (motionLabel) motionLabel.textContent = isMotionPaused ? 'Play' : 'Pause';
  });
}

// Reset / Goodbye Wave Button
if (btnWaveBye) {
  btnWaveBye.addEventListener('click', () => {
    mascots.forEach((m) => {
      if (m.state !== 'RETIRING') {
        m.state = 'RETIRING';
        m.stateTime = 0;
        m.vy = -(190 + Math.random() * 100);
        m.vx = (Math.random() - 0.5) * 180;
        showMascotEmote(m, 'bye', 0.95);
      }
    });
  });
}

// Native <dialog closedby="any"> Info Modal
if (btnOpenAbout && aboutDialog) {
  btnOpenAbout.addEventListener('click', () => {
    if (typeof aboutDialog.showModal === 'function') {
      aboutDialog.showModal();
    }
  });
}

// Smooth scroll into view ONLY when keyboard focus moves to a genuinely offscreen control
sheetElements.forEach((el, idx) => {
  el.addEventListener('focusin', (e) => {
    if (isPointerDown) return;
    const targetEl = e.target;
    if (!targetEl || typeof targetEl.getBoundingClientRect !== 'function') return;
    const tr = targetEl.getBoundingClientRect();
    if (tr.bottom < TOPBAR_CLEARANCE + 8 || tr.top > viewportH - 24) {
      const targetDocY = tr.top + window.scrollY;
      window.scrollTo({
        top: Math.max(0, targetDocY - Math.round(viewportH * 0.32)),
        behavior: isReducedMotion ? 'auto' : 'smooth'
      });
    }
  });

  // Ensure button hover / focus states repaint promptly into HTML-in-Canvas texture
  el.addEventListener('pointerover', () => {
    sheetRecords[idx].dirty = true;
  }, { passive: true });
  el.addEventListener('click', () => {
    sheetRecords[idx].dirty = true;
  }, { passive: true });
});

prefersReducedMotionQuery.addEventListener('change', (e) => {
  isReducedMotion = e.matches;
});

// ============================================================================
// 13. RESIZE OBSERVER (CRISP 1:1 DEVICE-PIXEL GRID SIZING)
// ============================================================================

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

  // Size pastel sky backdrop plane to generously cover full frustum at z = -6
  const skyDist = CAM_Z - skyBackdropMesh.position.z;
  const skyH = 2 * skyDist * Math.tan(THREE.MathUtils.degToRad(CAM_FOV * 0.5)) * 1.05;
  const skyW = skyH * (viewportW / viewportH);
  skyBackdropMesh.scale.set(skyW, skyH, 1);

  recomputeLayoutAndLedges();
  markAllSheetsDirty();

  if (typeof canvas.requestPaint === 'function') {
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
// 14. MAIN RENDER, HTML-IN-CANVAS TEXTURE UPLOAD & DOM SYNC LOOP
// ============================================================================

let prevScrollY = window.scrollY;
let smoothScrollVel = 0;
let lastFrameMs = performance.now();
let paintedThisFrame = false;

const _cTL = new THREE.Vector3();
const _cTR = new THREE.Vector3();
const _cBL = new THREE.Vector3();

function bindNativeTextureToSheet(sheet) {
  const texProps = renderer.properties.get(sheet.nativeThreeTexture);
  texProps.__webglTexture = sheet.nativeGLTexture;
  texProps.__webglInit = true;
  sheet.material.uniforms.uHtmlTex.value = sheet.nativeThreeTexture;
  sheet.material.uniforms.uHasTexture.value = 1.0;
  sheet.hasUploaded = true;
}

function updateSceneAndSyncDOM(nowMs, changedElementsSet = null) {
  const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
  lastFrameMs = nowMs;
  const dt = isMotionPaused ? 0 : rawDt;
  const timeSec = nowMs * 0.001;

  const scrollY = window.scrollY;
  const instantScrollVel = (scrollY - prevScrollY) / Math.max(0.004, rawDt);
  smoothScrollVel += (instantScrollVel - smoothScrollVel) * Math.min(1, rawDt * 12);
  prevScrollY = scrollY;

  // Update sky & drifting background sakura petals
  skyUniforms.uTime.value = timeSec;
  if (!isMotionPaused) {
    const petalSpanX = viewportW * worldPerPx;
    const petalSpanY = viewportH * worldPerPx;
    ambientPetals.forEach((p) => {
      const d = p.userData;
      if (!isReducedMotion) {
        d.yNorm -= d.speedY * dt;
        if (d.yNorm < -0.25) d.yNorm = 1.25;
        p.rotation.x += d.rotSpeedX * dt;
        p.rotation.y += d.rotSpeedY * dt;
        p.rotation.z += d.rotSpeedZ * dt;
      }
      const xNorm = d.baseSide * (d.marginOffset + Math.sin(timeSec * d.swayFreq + d.phase) * d.swayAmp);
      p.position.set(xNorm * petalSpanX, (d.yNorm - 0.5) * petalSpanY, d.z);
    });
  }

  // Smooth selection aura alpha
  const targetSelAlpha = activeSelectionSheet ? 1.0 : 0.0;
  activeSelectionAlpha += (targetSelAlpha - activeSelectionAlpha) * Math.min(1, rawDt * 10);

  // Track which chapter is closest to top of viewport for active nav pill
  let activeChapterIdx = 0;
  let bestChapterDist = Infinity;

  // Update every journal sheet position, shader uniforms, GPU HIC texture & DOM hit-test matrix
  const clampedTilt = isReducedMotion ? 0 : THREE.MathUtils.clamp(smoothScrollVel * 0.00022, -0.35, 0.35);

  sheetRecords.forEach((sheet) => {
    sheet.screenX = sheet.docX;
    sheet.screenY = sheet.docY - scrollY;

    const isVisible =
      sheet.screenY + sheet.height > -120 && sheet.screenY < viewportH + 120;

    const distFromFocus = Math.abs(sheet.screenY - TOPBAR_CLEARANCE);
    if (distFromFocus < bestChapterDist) {
      bestChapterDist = distFromFocus;
      activeChapterIdx = sheet.index;
    }

    // Advance pop-out portal ripples
    for (let r = 0; r < 4; r++) {
      if (sheet.rippleAges[r] >= 0) {
        sheet.rippleAges[r] += dt * 1.15;
        if (sheet.rippleAges[r] > 1.25) {
          sheet.rippleAges[r] = -1;
        }
      }
    }

    if (supportsNativeHIC) {
      sheet.mesh.visible = isVisible;
      sheet.shadowMesh.visible = isVisible;

      const worldW = sheet.width * worldPerPx;
      const worldH = sheet.height * worldPerPx;
      const centerWorld = cssToWorld(
        sheet.screenX + sheet.width * 0.5,
        sheet.screenY + sheet.height * 0.5,
        0
      );

      sheet.mesh.position.copy(centerWorld);
      sheet.mesh.scale.set(worldW, worldH, 1);
      sheet.mesh.updateWorldMatrix(true, false);

      sheet.shadowMesh.position.set(centerWorld.x, centerWorld.y - 7 * worldPerPx, -0.05);
      sheet.shadowMesh.scale.set(worldW * 1.032, worldH * 1.028, 1);

      // Cursor hover UV on this sheet
      const overThisSheet =
        pointerActiveOnSheet &&
        pointerCssX >= sheet.screenX &&
        pointerCssX <= sheet.screenX + sheet.width &&
        pointerCssY >= sheet.screenY &&
        pointerCssY <= sheet.screenY + sheet.height;

      const uTarget = overThisSheet ? 1.0 : 0.0;
      sheet.material.uniforms.uCursorActive.value +=
        (uTarget - sheet.material.uniforms.uCursorActive.value) * Math.min(1, rawDt * 10);
      if (overThisSheet) {
        sheet.material.uniforms.uCursorUv.value.set(
          (pointerCssX - sheet.screenX) / Math.max(1, sheet.width),
          1.0 - (pointerCssY - sheet.screenY) / Math.max(1, sheet.height)
        );
      }

      sheet.material.uniforms.uTime.value = timeSec;
      sheet.material.uniforms.uScrollTilt.value = clampedTilt;

      if (activeSelectionSheet === sheet) {
        sheet.material.uniforms.uSelectRect.value.copy(activeSelectionUvRect);
        sheet.material.uniforms.uSelectAlpha.value = activeSelectionAlpha;
      } else {
        sheet.material.uniforms.uSelectAlpha.value *= 0.85;
      }

      // Ensure element has NO CSS transform when using shipped content="drawable" API,
      // so texElementSubImage2D captures the exact unshifted border-box at (0, 0).
      if (usesSpecUpdateElementGeometry && sheet.el.style.transform) {
        sheet.el.style.transform = '';
      }

      // Upload live HTML-in-Canvas GPU texture when dirty or changedElements includes this sheet
      const needsUpload =
        isVisible &&
        (!sheet.hasUploaded ||
          sheet.dirty ||
          (changedElementsSet && changedElementsSet.has(sheet.el)));

      if (needsUpload) {
        try {
          if (
            uploadElementWebGL(
              gl,
              canvas,
              sheet.nativeGLTexture,
              sheet.el,
              sheet.textureState
            )
          ) {
            bindNativeTextureToSheet(sheet);
            sheet.dirty = false;
          }
          renderer.state.bindTexture(gl.TEXTURE_2D, null);
        } catch (_err) {
          // Will retry on next paint event
        }
      }

      // Project exact 3D corners to CSS viewport pixels & sync DOM hit-test geometry.
      // Shipped Chrome 157+ (`content="drawable"`) uses `canvas.updateElementGeometry()`
      // directly (without `style.transform`, which would double-offset both hit-testing
      // and `texElementSubImage2D` capture). Legacy Chrome 155 (`layoutSubtree`) uses `style.transform`.
      _cTL.set(-0.5, 0.5, 0).applyMatrix4(sheet.mesh.matrixWorld);
      _cTR.set(0.5, 0.5, 0).applyMatrix4(sheet.mesh.matrixWorld);
      _cBL.set(-0.5, -0.5, 0).applyMatrix4(sheet.mesh.matrixWorld);

      const sTL = projectWorldToCSS(_cTL);
      const sTR = projectWorldToCSS(_cTR);
      const sBL = projectWorldToCSS(_cBL);

      const canvasTransform = computeCanvasTransform(sheet.el, sTL, sTR, sBL);
      const prevT = sheet.lastTransform;
      const transformChanged =
        !prevT ||
        Math.abs(canvasTransform.a - prevT.a) > 1e-4 ||
        Math.abs(canvasTransform.b - prevT.b) > 1e-4 ||
        Math.abs(canvasTransform.c - prevT.c) > 1e-4 ||
        Math.abs(canvasTransform.d - prevT.d) > 1e-4 ||
        Math.abs(canvasTransform.e - prevT.e) > 0.04 ||
        Math.abs(canvasTransform.f - prevT.f) > 0.04;

      if (transformChanged) {
        sheet.lastTransform = {
          a: canvasTransform.a,
          b: canvasTransform.b,
          c: canvasTransform.c,
          d: canvasTransform.d,
          e: canvasTransform.e,
          f: canvasTransform.f
        };

        if (usesSpecUpdateElementGeometry) {
          try {
            canvas.updateElementGeometry(sheet.el, { canvasTransform });
          } catch (_err) {
            // Ignore transient errors
          }
        } else {
          if (typeof canvas.updateElementGeometry === 'function') {
            try {
              canvas.updateElementGeometry(sheet.el, { canvasTransform });
            } catch (_err) {
              // Ignore on legacy builds
            }
          }
          sheet.el.style.transform = canvasTransform.toString();
        }
      }
    } else {
      // Fallback mode: crisp CSS transform positioning directly behind transparent 3D canvas
      sheet.el.style.transform = `translate3d(${sheet.screenX}px, ${sheet.screenY}px, 0)`;
    }
  });

  // Update active topbar chapter button
  chapterButtons.forEach((btn, idx) => {
    const isAct = idx === activeChapterIdx;
    btn.classList.toggle('is-active', isAct);
    if (isAct) {
      btn.setAttribute('aria-current', 'location');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  // Update 3D Kawaii Mascots & Sparkles
  if (!isMotionPaused) {
    updateMascots(dt, scrollY, smoothScrollVel, pointerCssX, pointerCssY, timeSec);
    updateSparkles(dt);
  }

  // Render full 3D WebGL scene
  renderer.render(scene, camera);
}

canvas.onpaint = (event) => {
  paintedThisFrame = true;
  const changedSet =
    event && Array.isArray(event.changedElements) ? new Set(event.changedElements) : null;
  updateSceneAndSyncDOM(performance.now(), changedSet);
};

function animationLoop(nowMs) {
  paintedThisFrame = false;
  if (supportsNativeHIC && typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
  if (!paintedThisFrame) {
    updateSceneAndSyncDOM(nowMs, null);
  }
  requestAnimationFrame(animationLoop);
}

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    recomputeLayoutAndLedges();
    markAllSheetsDirty();
  });
}

requestAnimationFrame(animationLoop);

// Welcome greeting: pop out 3 adorable starter mascots on Sheet 0 shortly after load!
window.setTimeout(() => {
  if (isMotionPaused || isReducedMotion) return;
  const cover = sheetRecords[0];
  if (!cover) return;
  const welcomeTrio = ['mochineko', 'shiba', 'usagi'];
  welcomeTrio.forEach((sp, idx) => {
    window.setTimeout(() => {
      const spawnX = cover.screenX + cover.width * (0.28 + idx * 0.22);
      const spawnY = Math.max(TOPBAR_CLEARANCE + 60, cover.screenY + 215);
      const m = spawnMascotPopOut({
        cssX: spawnX,
        cssY: spawnY,
        species: sp,
        vx: (idx - 1) * 58,
        vy: -230,
        scaleMult: 0.98
      });
      if (m && idx === 0) {
        showMascotEmote(m, 'yay', 1.45);
      }
    }, idx * 240);
  });
}, 420);
