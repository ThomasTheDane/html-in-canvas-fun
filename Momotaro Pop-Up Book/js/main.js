import * as THREE from '../vendor/three.module.min.js';
import * as Art from './artwork.js';
import { buildAllPopupDioramas } from './popups.js';
import {
  detectHICCapabilities,
  createNativeTextureHandle,
  uploadElementTexture,
  computeQuadHomographyMatrix,
  computeAffineMatrix,
  syncElementTransform,
  clearElementHitGeometry,
  activateElementHitGeometry,
  setupAccessibleValidation
} from './hic-bridge.js';

/**
 * Momotarō — The Peach Boy | Interactive 3D Pop-Up Book (HTML-in-Canvas)
 * Pure full-viewport book experience with zero external HUD or floating chrome.
 */

const canvas = document.getElementById('book-canvas');
const stageEl = document.getElementById('book-stage');
const announcerEl = document.getElementById('a11y-announcer');

const prefersReducedMotion =
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ============================================================================
// 1. WEBGL2 CONTEXT & HTML-IN-CANVAS BRIDGE INITIALIZATION
// ============================================================================

const gl = canvas.getContext('webgl2', {
  alpha: false,
  antialias: true,
  powerPreference: 'high-performance'
});

const caps = detectHICCapabilities(canvas, gl);
const anisoExt = gl
  ? gl.getExtension('EXT_texture_filter_anisotropic') ||
    gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic')
  : null;

const plaqueElements = Array.from(canvas.querySelectorAll('.book-plaque'));

let fallbackLayer = null;
if (!caps.supportsNativeHIC) {
  fallbackLayer = document.createElement('div');
  fallbackLayer.className = 'hic-fallback-layer';
  stageEl.appendChild(fallbackLayer);
  plaqueElements.forEach((el) => {
    fallbackLayer.appendChild(el);
  });
}

const hicStampEl = document.getElementById('hic-tech-stamp');
if (hicStampEl) {
  hicStampEl.textContent = caps.supportsNativeHIC
    ? 'LIVE HTML-IN-CANVAS · TEXELEMENTSUBIMAGE2D'
    : 'INTERACTIVE 3D BOOK · DOM OVERLAY FALLBACK';
}

// ============================================================================
// 2. THREE.JS RENDERER, SCENE, CAMERA & WARM STUDIO LIGHTING
// ============================================================================

const renderer = new THREE.WebGLRenderer({
  canvas,
  context: gl || undefined,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.03;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0xd1c1a8, 1);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcab99f);
scene.fog = new THREE.Fog(0xcab99f, 22, 46);

const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.2, 80);
camera.position.set(0, 12.2, 10.6);
camera.lookAt(0, 0.2, 0.35);

// Warm afternoon lighting shifting per spread (dawn -> noon -> indigo moon -> ember -> lantern)
const hemiLight = new THREE.HemisphereLight(0xfff7ea, 0x998064, 1.05);
scene.add(hemiLight);

// Main key light placed behind & left/above the pop-up dioramas so crisp vertical
// cutouts cast soft forward directional shadows across the live HTML-in-Canvas pages!
const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.68);
keyLight.position.set(-4.2, 10.5, -5.8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1.5;
keyLight.shadow.camera.far = 32;
keyLight.shadow.camera.left = -9.5;
keyLight.shadow.camera.right = 9.5;
keyLight.shadow.camera.top = 8.5;
keyLight.shadow.camera.bottom = -8.5;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.normalBias = 0.025;
keyLight.shadow.radius = 2.2;
scene.add(keyLight);

// Soft reading fill light from front-above so HTML typography never loses contrast
const fillLight = new THREE.DirectionalLight(0xfff8f0, 0.68);
fillLight.position.set(3.5, 9.0, 9.5);
scene.add(fillLight);

// Subtle dramatic warm lantern / torch accent behind the fortress gate & chest
const accentPointLight = new THREE.PointLight(0xffa952, 0.0, 10.5, 1.5);
accentPointLight.position.set(0, 1.85, -1.65);
scene.add(accentPointLight);

// ============================================================================
// 3. ARCHITECTURAL SUNLIT HINOKI WOOD TABLETOP & DAPPLED SHŌJI SHADOWS
// ============================================================================

const deskTex = Art.makeDeskTexture();
deskTex.repeat.set(3.2, 3.2);
const deskGeo = new THREE.PlaneGeometry(54, 42);
deskGeo.rotateX(-Math.PI * 0.5);
const deskMat = new THREE.MeshStandardMaterial({
  map: deskTex,
  roughness: 0.92,
  metalness: 0.02
});

// Warm afternoon vignette + subtle drifting shōji shadow slant directly on table surface
const tableUniforms = {
  uTime: { value: 0 },
  uDeskTint: { value: new THREE.Color(0xffffff) }
};
deskMat.onBeforeCompile = (shader) => {
  shader.uniforms.uTime = tableUniforms.uTime;
  shader.uniforms.uDeskTint = tableUniforms.uDeskTint;
  shader.vertexShader = shader.vertexShader.replace(
    '#include <common>',
    '#include <common>\nvarying vec3 vWorldDeskPos;'
  );
  shader.vertexShader = shader.vertexShader.replace(
    '#include <begin_vertex>',
    '#include <begin_vertex>\nvWorldDeskPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
  );
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <common>',
    '#include <common>\nuniform float uTime;\nuniform vec3 uDeskTint;\nvarying vec3 vWorldDeskPos;'
  );
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <dithering_fragment>',
    `
    float distCenter = length(vWorldDeskPos.xz * vec2(0.085, 0.11));
    float vig = clamp(1.0 - smoothstep(0.55, 1.65, distCenter) * 0.36, 0.56, 1.0);
    // Subtle sunlit shōji window bands across the outer cedar margins
    float rayX = vWorldDeskPos.x * 0.42 + vWorldDeskPos.z * 0.28;
    float sway = sin(uTime * 0.25 + vWorldDeskPos.z * 0.55) * 0.14;
    float band = smoothstep(-0.2, 0.55, sin(rayX + sway));
    float sunGlow = mix(0.89, 1.06, band * 0.65);
    gl_FragColor.rgb *= uDeskTint * vig * sunGlow;
    #include <dithering_fragment>
    `
  );
};

const deskMesh = new THREE.Mesh(deskGeo, deskMat);
deskMesh.position.y = -0.02;
deskMesh.receiveShadow = true;
scene.add(deskMesh);

// ============================================================================
// 4. PHYSICAL BOOK DIMENSIONS, HARDCOVER BOARDS & STACKED LEAF RIG
// ============================================================================

const PAGE_W = 5.4;
const PAGE_H = 6.5;
const COVER_W = 5.66;
const COVER_H = 6.84;
const LEAF_STEP_H = 0.044;
const COVER_THICK = 0.09;
const LEAF_THICK = 0.036;
const TOTAL_LEAVES = 6; // Leaves 0..5 -> Cover(0) .. BackCover(5)

const bookGroup = new THREE.Group();
scene.add(bookGroup);

// Grounding cloth pad/shadow strip under book
const clothTex = Art.makeCoverClothTexture();
const clothBump = Art.makeClothBumpTexture();
const paperBump = Art.makePaperBumpTexture();
const edgeTex = Art.makePageEdgeTexture();
const endpaperTex = Art.makeEndpaperTexture();

const coverEdgeMat = new THREE.MeshStandardMaterial({
  color: 0x611711,
  roughness: 0.82,
  metalness: 0.05
});
const coverClothMat = new THREE.MeshStandardMaterial({
  map: clothTex,
  bumpMap: clothBump,
  bumpScale: 0.015,
  roughness: 0.78,
  metalness: 0.06
});
const pageEdgeMat = new THREE.MeshStandardMaterial({
  map: edgeTex,
  roughness: 0.92,
  metalness: 0.0
});
const spineSilkMat = new THREE.MeshStandardMaterial({
  color: 0x1e3044,
  bumpMap: clothBump,
  bumpScale: 0.014,
  roughness: 0.74,
  metalness: 0.12
});
const brassMat = new THREE.MeshStandardMaterial({
  color: 0xd0a44a,
  roughness: 0.34,
  metalness: 0.78
});

// Curved deep indigo-bound spine cradle spanning along z center `x = 0`
const spineRadius = 0.145;
const spineMesh = new THREE.Mesh(
  new THREE.CylinderGeometry(spineRadius, spineRadius, COVER_H, 16, 1, false, 0, Math.PI),
  spineSilkMat
);
spineMesh.rotation.x = Math.PI * 0.5;
spineMesh.rotation.y = Math.PI * 0.5;
spineMesh.position.set(0, 0.055, 0);
spineMesh.castShadow = true;
spineMesh.receiveShadow = true;
bookGroup.add(spineMesh);

// Decorative stitched silk-cord rings binding spine at top, upper-mid, lower-mid, bottom
[-2.42, -0.82, 0.82, 2.42].forEach((kz) => {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(spineRadius + 0.01, 0.018, 8, 16, Math.PI),
    brassMat
  );
  ring.rotation.y = Math.PI * 0.5;
  ring.position.set(0, 0.068, kz);
  bookGroup.add(ring);
});

// Woven crimson satin silk bookmark ribbon draping gracefully down off the bottom edge!
const ribbonGeo = new THREE.PlaneGeometry(0.32, 1.55, 2, 10);
ribbonGeo.rotateX(-Math.PI * 0.5);
ribbonGeo.translate(0, 0, 0.77);
const rPos = ribbonGeo.attributes.position;
for (let i = 0; i < rPos.count; i++) {
  const rz = rPos.getZ(i);
  const t = rz / 1.55;
  // Soft undulating floor drape + swallowtail v-notch taper feel
  rPos.setX(i, rPos.getX(i) + Math.sin(t * 2.7) * 0.14);
  rPos.setY(i, 0.02 + Math.cos(t * Math.PI) * 0.012);
}
ribbonGeo.computeVertexNormals();
const ribbonMesh = new THREE.Mesh(
  ribbonGeo,
  new THREE.MeshStandardMaterial({
    color: 0x9b241c,
    roughness: 0.48,
    metalness: 0.14,
    side: THREE.DoubleSide
  })
);
ribbonMesh.position.set(0.05, 0.005, PAGE_H * 0.5 - 0.15);
ribbonMesh.receiveShadow = true;
ribbonMesh.castShadow = true;
bookGroup.add(ribbonMesh);

// Solid cream page-block wedges giving crisp stacked laminated sheet thickness on left & right sides
const stackBlockRight = new THREE.Mesh(
  new THREE.BoxGeometry(PAGE_W - 0.02, 0.24, PAGE_H - 0.04),
  pageEdgeMat
);
stackBlockRight.position.set(PAGE_W * 0.5, 0.12, 0);
stackBlockRight.castShadow = true;
stackBlockRight.receiveShadow = true;
bookGroup.add(stackBlockRight);

const stackBlockLeft = new THREE.Mesh(
  new THREE.BoxGeometry(PAGE_W - 0.02, 0.24, PAGE_H - 0.04),
  pageEdgeMat
);
stackBlockLeft.position.set(-PAGE_W * 0.5, 0.12, 0);
stackBlockLeft.castShadow = true;
stackBlockLeft.receiveShadow = true;
bookGroup.add(stackBlockLeft);

// Build shared shader hook for live HTML-in-Canvas plaques (combines crisp PBR + real PCFSoft shadows
// cast directly by the 3D pop-up cutouts + golden ink stamp ripples + fold blueprint grid overlay!)
const globalBlueprint = { value: 0.0 };

function createHTMLPlaqueMaterial(threeTex, { isCover = false, isLeft = false } = {}) {
  const uniforms = {
    uHasTex: { value: caps.supportsNativeHIC ? 0.0 : 0.0 },
    uPulse: { value: 0.0 },
    uPulseColor: { value: new THREE.Color(0xc9422f) },
    uBlueprint: globalBlueprint,
    uGutterSide: { value: isCover ? 0.0 : isLeft ? 1.0 : -1.0 },
    uTime: tableUniforms.uTime
  };

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: threeTex,
    roughness: 0.9,
    metalness: 0.01,
    bumpMap: paperBump,
    bumpScale: 0.004,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHasTex = uniforms.uHasTex;
    shader.uniforms.uPulse = uniforms.uPulse;
    shader.uniforms.uPulseColor = uniforms.uPulseColor;
    shader.uniforms.uBlueprint = uniforms.uBlueprint;
    shader.uniforms.uGutterSide = uniforms.uGutterSide;
    shader.uniforms.uTime = uniforms.uTime;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nvarying vec2 vPlaqueUv;'
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\nvPlaqueUv = uv;'
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uHasTex;
      uniform float uPulse;
      uniform vec3 uPulseColor;
      uniform float uBlueprint;
      uniform float uGutterSide;
      uniform float uTime;
      varying vec2 vPlaqueUv;
      `
    );
    // Decode sRGB RGBA8 bytes uploaded by texElementSubImage2D into linear PBR space
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #ifdef USE_MAP
        vec4 sampledRaw = texture2D( map, vMapUv );
        vec3 fallbackSrgb = vec3(0.955, 0.922, 0.855);
        // Un-premultiply over warm cream paper backing in sRGB space before EOTF decode
        float alpha = clamp(sampledRaw.a, 0.0, 1.0);
        vec3 htmlSrgb = clamp(sampledRaw.rgb + fallbackSrgb * (1.0 - alpha), 0.0, 1.0);
        vec3 srgbFinal = mix(fallbackSrgb, htmlSrgb, uHasTex);
        // Accurate sRGB -> linear decode so sumi black ink & vermilion stays rich, never washed out!
        vec3 linearLow = srgbFinal / 12.92;
        vec3 linearHigh = pow((srgbFinal + vec3(0.055)) / 1.055, vec3(2.4));
        vec3 linearRgb = mix(linearLow, linearHigh, step(vec3(0.04045), srgbFinal));
        diffuseColor.rgb = linearRgb;
      #endif
      `
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      // Soft book-gutter crease occlusion toward center binding spine
      if (abs(uGutterSide) > 0.5) {
        float edgeDist = uGutterSide > 0.0 ? (1.0 - vPlaqueUv.x) : vPlaqueUv.x;
        float spineShade = mix(0.81, 1.0, smoothstep(0.0, 0.16, edgeDist));
        gl_FragColor.rgb *= spineShade;
      }

      // Live golden-vermilion radial ink-stamp ripple triggered when stamping forms!
      if (uPulse > 0.005) {
        float dist = distance(vPlaqueUv, vec2(0.5, 0.5));
        float waveRadius = (1.0 - uPulse) * 0.9;
        float ring = exp(-pow((dist - waveRadius) * 14.0, 2.0)) * uPulse;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uPulseColor, clamp(ring * 0.48, 0.0, 0.48));
      }

      // Subtle interactive "Fold Blueprint" overlay exposing exact live HTML-in-Canvas texture quad!
      if (uBlueprint > 0.01) {
        vec2 cell = abs(fract(vPlaqueUv * vec2(10.0, 6.0) - 0.5) - 0.5);
        float grid = 1.0 - smoothstep(0.0, 0.032, min(cell.x, cell.y));
        float borderX = smoothstep(0.018, 0.0, min(vPlaqueUv.x, 1.0 - vPlaqueUv.x));
        float borderY = smoothstep(0.028, 0.0, min(vPlaqueUv.y, 1.0 - vPlaqueUv.y));
        float edgeGlow = max(borderX, borderY);
        float diag = 1.0 - smoothstep(0.0, 0.012, abs(vPlaqueUv.x - vPlaqueUv.y));
        vec3 bpColor = vec3(0.14, 0.34, 0.56);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, bpColor, (grid * 0.28 + diag * 0.14 + edgeGlow * 0.85) * uBlueprint);
      }
      #include <dithering_fragment>
      `
    );
  };

  return { mat, uniforms };
}

/**
 * Create a curved-capable flat PlaneGeometry mapped with top-down GL UV coords (`flipY=false`)
 * directly matching `texElementSubImage2D(UNPACK_FLIP_Y_WEBGL=false)`.
 */
function createPlaqueGeometry(w, h, segX, segZ, isBackSide) {
  const geo = new THREE.PlaneGeometry(w, h, segX, segZ);
  geo.rotateX(-Math.PI * 0.5);

  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    // Flip V directly for top-down texElementSubImage2D HTML canvas buffers
    uv.setY(i, 1.0 - uv.getY(i));
  }
  uv.needsUpdate = true;

  if (isBackSide) {
    // Rotating around Z by PI maps local (+x, +y, +z) -> (-x, -y, +z),
    // so when the leaf later turns rz = +PI to the left stack, it lands face-UP right-side-up!
    geo.rotateZ(Math.PI);
  }
  return geo;
}

/**
 * Create planar scenic backdrop page mesh for left or right inner leaves.
 */
function createBackdropGeometry(w, h, isBackSide, xShift) {
  const geo = new THREE.PlaneGeometry(w, h, 14, 2);
  geo.rotateX(-Math.PI * 0.5);
  if (isBackSide) {
    geo.rotateZ(Math.PI);
  }
  geo.translate(xShift, 0, 0);
  // Save rest vertices for subtle elastic curl during page turning
  const pos = geo.attributes.position;
  geo.userData.baseX = new Float32Array(pos.count);
  geo.userData.baseY = new Float32Array(pos.count);
  geo.userData.baseZ = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    geo.userData.baseX[i] = pos.getX(i);
    geo.userData.baseY[i] = pos.getY(i);
    geo.userData.baseZ[i] = pos.getZ(i);
  }
  return geo;
}

// Registry tracking all 12 live HTML-in-Canvas drawable plaques
const plaques = [];
const plaqueById = new Map();

function registerPlaque(elId, { leafIndex, side, w, h, centerX, centerZ, yOff, isCover = false }) {
  const el = document.getElementById(elId);
  if (!el) return null;

  const isBack = side === 'back';
  const handle = caps.supportsNativeHIC ? createNativeTextureHandle(renderer, gl) : null;
  const fallbackTex = handle ? handle.threeTexture : null;
  const { mat, uniforms } = createHTMLPlaqueMaterial(fallbackTex, {
    isCover,
    isLeft: isBack && !isCover
  });

  const geo = createPlaqueGeometry(w, h, 12, 2, isBack);
  geo.translate(centerX, yOff, centerZ);
  const pos = geo.attributes.position;
  geo.userData.baseX = new Float32Array(pos.count);
  geo.userData.baseY = new Float32Array(pos.count);
  geo.userData.baseZ = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    geo.userData.baseX[i] = pos.getX(i);
    geo.userData.baseY[i] = pos.getY(i);
    geo.userData.baseZ[i] = pos.getZ(i);
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;

  const entry = {
    id: elId,
    el,
    leafIndex,
    side,
    isBack,
    isCover,
    w,
    h,
    centerX,
    centerZ,
    yOff,
    geo,
    mesh,
    mat,
    uniforms,
    handle,
    dirty: true,
    active: false,
    lastTransform: null,
    pulseVal: 0
  };
  plaques.push(entry);
  plaqueById.set(elId, entry);
  return entry;
}

// Physical hinged leaves 0..5 + edge bookmark thumb-tabs
const leaves = [];
const edgeIndexHitMeshes = [];

const EDGE_TAB_SPECS = [
  { target: 0, kanji: '表紙', num: 'I', accent: '#96261d', leaf: 0, z: -2.42 },
  { target: 1, kanji: '桃', num: '01', accent: '#c05559', leaf: 1, z: -1.62 },
  { target: 2, kanji: '道', num: '02', accent: '#2e6346', leaf: 2, z: -0.78 },
  { target: 3, kanji: '海', num: '03', accent: '#1f4466', leaf: 3, z: 0.08 },
  { target: 4, kanji: '鬼', num: '04', accent: '#8f221b', leaf: 4, z: 0.94 },
  { target: 5, kanji: '祝', num: '05', accent: '#b38324', leaf: 5, z: 1.78 },
  { target: 6, kanji: '奥', num: 'END', accent: '#5c412f', leaf: 5, z: 2.52 }
];

for (let i = 0; i < TOTAL_LEAVES; i++) {
  const isFrontCover = i === 0;
  const isBackCover = i === TOTAL_LEAVES - 1;
  const isHardcover = isFrontCover || isBackCover;
  const pivot = new THREE.Group();
  bookGroup.add(pivot);

  const leafW = isHardcover ? COVER_W : PAGE_W;
  const leafH = isHardcover ? COVER_H : PAGE_H;
  const thick = isHardcover ? COVER_THICK : LEAF_THICK;
  const halfT = thick * 0.5;

  // Rigid cardstock thickness slab (`BoxGeometry`) for front/back covers & slim slab for leaves
  const slabGeo = new THREE.BoxGeometry(leafW, thick, leafH);
  slabGeo.translate(leafW * 0.5, 0, 0);
  const slab = new THREE.Mesh(
    slabGeo,
    isHardcover
      ? [coverEdgeMat, coverEdgeMat, coverClothMat, coverClothMat, coverEdgeMat, coverEdgeMat]
      : pageEdgeMat
  );
  slab.castShadow = true;
  slab.receiveShadow = true;
  pivot.add(slab);

  // Brass protective corner bracket hardware on hardcover front/back covers
  if (isHardcover) {
    const cornerGeo = new THREE.BoxGeometry(0.42, thick + 0.018, 0.42);
    const cTop = new THREE.Mesh(cornerGeo, brassMat);
    cTop.position.set(leafW - 0.21, 0, -leafH * 0.5 + 0.21);
    const cBot = new THREE.Mesh(cornerGeo, brassMat);
    cBot.position.set(leafW - 0.21, 0, leafH * 0.5 - 0.21);
    pivot.add(cTop, cBot);
  }

  let frontBgMesh = null;
  let backBgMesh = null;
  let frontPlaque = null;
  let backPlaque = null;

  // FRONT FACE (+Y when lying right at angle 0)
  if (isFrontCover) {
    // Embossed crimson cloth board front holding recessed white paper title cartouche (`#page-cover`)
    const rimGeo = new THREE.BoxGeometry(4.06, 0.025, 4.96);
    const rimMesh = new THREE.Mesh(rimGeo, brassMat);
    rimMesh.position.set(COVER_W * 0.5 + 0.14, halfT + 0.005, 0);
    pivot.add(rimMesh);

    frontPlaque = registerPlaque('page-cover', {
      leafIndex: i,
      side: 'front',
      w: 3.92,
      h: 4.82,
      centerX: COVER_W * 0.5 + 0.14,
      centerZ: 0,
      yOff: halfT + 0.022,
      isCover: true
    });
    if (frontPlaque) pivot.add(frontPlaque.mesh);
  } else {
    // Spread `i` RIGHT backdrop card (`#page-i-right`)
    if (isBackCover) {
      const endGeoR = new THREE.PlaneGeometry(COVER_W - 0.04, COVER_H - 0.04);
      endGeoR.rotateX(-Math.PI * 0.5);
      endGeoR.translate(COVER_W * 0.5, halfT + 0.002, 0);
      const endMeshR = new THREE.Mesh(
        endGeoR,
        new THREE.MeshStandardMaterial({ map: endpaperTex, roughness: 0.88 })
      );
      endMeshR.receiveShadow = true;
      pivot.add(endMeshR);
    }
    const bgTex = Art.makeSpreadBackdrop(i, 'right');
    const bgGeo = createBackdropGeometry(PAGE_W, PAGE_H, false, PAGE_W * 0.5);
    const bgMat = new THREE.MeshStandardMaterial({
      map: bgTex,
      bumpMap: paperBump,
      bumpScale: 0.008,
      roughness: 0.92,
      metalness: 0.0
    });
    frontBgMesh = new THREE.Mesh(bgGeo, bgMat);
    frontBgMesh.position.y = halfT + (isBackCover ? 0.008 : 0.004);
    frontBgMesh.receiveShadow = true;
    pivot.add(frontBgMesh);

    frontPlaque = registerPlaque(`page-${i}-right`, {
      leafIndex: i,
      side: 'front',
      w: 4.94,
      h: 2.96,
      centerX: PAGE_W * 0.5 + 0.02,
      centerZ: 1.54,
      yOff: halfT + (isBackCover ? 0.024 : 0.02)
    });
    if (frontPlaque) pivot.add(frontPlaque.mesh);
  }

  // BACK FACE (-Y when right; +Y facing UP when turned rz = +PI onto LEFT stack!)
  if (isBackCover) {
    const rimGeo = new THREE.BoxGeometry(4.02, 0.025, 4.56);
    const rimMesh = new THREE.Mesh(rimGeo, brassMat);
    rimMesh.position.set(COVER_W * 0.5 + 0.1, -(halfT + 0.005), 0);
    pivot.add(rimMesh);

    backPlaque = registerPlaque('page-back', {
      leafIndex: i,
      side: 'back',
      w: 3.88,
      h: 4.42,
      centerX: COVER_W * 0.5 + 0.1,
      centerZ: 0,
      yOff: -(halfT + 0.022),
      isCover: true
    });
    if (backPlaque) pivot.add(backPlaque.mesh);
  } else {
    // If `i === 0` inner front endpaper margin holds fine indigo framing around Spread 1 Left
    const spreadNum = i + 1;
    const bgTex = Art.makeSpreadBackdrop(spreadNum, 'left');
    if (isFrontCover) {
      const endGeo = new THREE.PlaneGeometry(COVER_W - 0.04, COVER_H - 0.04);
      endGeo.rotateX(-Math.PI * 0.5);
      endGeo.rotateZ(Math.PI);
      endGeo.translate(COVER_W * 0.5, -(halfT + 0.002), 0);
      const endMesh = new THREE.Mesh(
        endGeo,
        new THREE.MeshStandardMaterial({ map: endpaperTex, roughness: 0.88 })
      );
      endMesh.receiveShadow = true;
      pivot.add(endMesh);
    }
    const bgGeo = createBackdropGeometry(PAGE_W, PAGE_H, true, PAGE_W * 0.5);
    const bgMat = new THREE.MeshStandardMaterial({
      map: bgTex,
      bumpMap: paperBump,
      bumpScale: 0.008,
      roughness: 0.92,
      metalness: 0.0
    });
    backBgMesh = new THREE.Mesh(bgGeo, bgMat);
    backBgMesh.position.y = -(halfT + (isFrontCover ? 0.008 : 0.004));
    backBgMesh.receiveShadow = true;
    pivot.add(backBgMesh);

    backPlaque = registerPlaque(`page-${spreadNum}-left`, {
      leafIndex: i,
      side: 'back',
      w: 4.94,
      h: 2.96,
      centerX: PAGE_W * 0.5 + 0.02,
      centerZ: 1.54,
      yOff: -(halfT + (isFrontCover ? 0.024 : 0.02))
    });
    if (backPlaque) pivot.add(backPlaque.mesh);
  }

  // Attach subtle physical bookmaker thumb-tabs tucked directly along outer board rim!
  EDGE_TAB_SPECS.filter((t) => t.leaf === i).forEach((spec) => {
    const texTop = Art.makeEdgeIndexTabTexture(spec.kanji, spec.num, spec.accent, false);
    const texBot = Art.makeEdgeIndexTabTexture(spec.kanji, spec.num, spec.accent, true);
    const tGeo = new THREE.BoxGeometry(0.46, 0.024, 0.62);
    const tSideMat = new THREE.MeshStandardMaterial({ color: 0xe6dac1, roughness: 0.88 });
    const tTopMat = new THREE.MeshStandardMaterial({ map: texTop, roughness: 0.72 });
    const tBotMat = new THREE.MeshStandardMaterial({ map: texBot, roughness: 0.72 });
    const tabMesh = new THREE.Mesh(tGeo, [tSideMat, tSideMat, tTopMat, tBotMat, tSideMat, tSideMat]);
    tabMesh.position.set(leafW + 0.14, 0, spec.z);
    tabMesh.castShadow = true;
    tabMesh.receiveShadow = true;
    tabMesh.userData = { isEdgeTab: true, targetSpread: spec.target };
    pivot.add(tabMesh);
    edgeIndexHitMeshes.push(tabMesh);
  });

  leaves.push({
    index: i,
    isHardcover,
    pivot,
    slab,
    halfT,
    frontBgMesh,
    backBgMesh,
    frontPlaque,
    backPlaque,
    angle: 0
  });
}

// Subtle elastic outward arch for inner cardstock pages during flip & flat reading crown.
// Front side arches along local +Y; back side arches along local -Y (which maps to world +Y when flipped rz=PI!).
function applyLeafFlex(leaf, curlAmt) {
  if (leaf.isHardcover) return;
  const bend = (geo, dir) => {
    if (!geo || !geo.userData.baseX) return;
    const pos = geo.attributes.position;
    const bx = geo.userData.baseX;
    const by = geo.userData.baseY;
    for (let k = 0; k < pos.count; k++) {
      const nx = THREE.MathUtils.clamp(bx[k] / PAGE_W, 0, 1);
      const arch = Math.sin(nx * Math.PI) * (0.008 + curlAmt * 0.015) * dir;
      pos.setY(k, by[k] + arch);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  };
  if (leaf.frontBgMesh) bend(leaf.frontBgMesh.geometry, 1);
  if (leaf.frontPlaque) bend(leaf.frontPlaque.geo, 1);
  if (leaf.backBgMesh) bend(leaf.backBgMesh.geometry, -1);
  if (leaf.backPlaque) bend(leaf.backPlaque.geo, -1);
}

// ============================================================================
// 5. BUILD ALL 5 PAPER-ENGINEERED 3D POP-UP DIORAMAS + FLOATING SAKURA PETALS
// ============================================================================

const { spreads, pullTabHandles, dynamicArt } = buildAllPopupDioramas(PAGE_W);
const dioramaBases = {};
for (let s = 1; s <= 5; s++) {
  const holder = new THREE.Group();
  holder.add(spreads[s].group);
  holder.visible = false;
  bookGroup.add(holder);
  dioramaBases[s] = holder;
}

// Floating soft 3D sakura petals that gently drift OVER the open finale/peach spreads
// (showcasing true 3D depth occlusion crossing right above live HTML-in-Canvas text!)
const petalShape = new THREE.Shape();
petalShape.moveTo(0, -0.07);
petalShape.bezierCurveTo(0.06, -0.03, 0.08, 0.04, 0.03, 0.09);
petalShape.lineTo(0, 0.06);
petalShape.lineTo(-0.03, 0.09);
petalShape.bezierCurveTo(-0.08, 0.04, -0.06, -0.03, 0, -0.07);
const petalGeo = new THREE.ShapeGeometry(petalShape, 5);
const petalMatA = new THREE.MeshStandardMaterial({
  color: 0xf6b9c2,
  roughness: 0.72,
  side: THREE.DoubleSide
});
const petalMatB = new THREE.MeshStandardMaterial({
  color: 0xfbe0e4,
  roughness: 0.72,
  side: THREE.DoubleSide
});
const petalGroup = new THREE.Group();
bookGroup.add(petalGroup);
const floatingPetals = [];
for (let p = 0; p < 22; p++) {
  const mesh = new THREE.Mesh(petalGeo, p % 2 === 0 ? petalMatA : petalMatB);
  mesh.castShadow = true;
  mesh.userData = {
    x0: ((p * 1.93) % 10.2) - 5.1,
    z0: ((p * 2.41) % 6.2) - 3.1,
    yBase: 0.9 + (p % 5) * 0.55,
    speed: 0.32 + (p % 4) * 0.14,
    phase: p * 0.85,
    scale: 0.9 + (p % 3) * 0.35
  };
  mesh.scale.setScalar(mesh.userData.scale);
  petalGroup.add(mesh);
  floatingPetals.push(mesh);
}

// ============================================================================
// 6. STORY STATE, PULL-TAB VALUES & INTERACTIVE FORM CONTROLLERS
// ============================================================================

const storyState = {
  heroName: 'Momotarō',
  heroBlessing: 'courage',
  monkeyName: 'Kōkichi',
  dangoFlavor: 'millet',
  dangoCount: 6,
  shipName: 'Peach Wave',
  seaCourse: 'Moonbeam Straight',
  scoutNote: 'Lantern glow spotted past the twin basalt fangs.',
  treatyVow: 'Return kindness for old pride!',
  termTreasure: true,
  termSpare: true,
  termDango: false,
  moralNote: 'Shared sweet dumplings open heavier gates than any spear.',
  readerName: 'Traveler of the Stream',
  blueprint: false,

  // Pull-tab targets & live smoothed positions [0..1]
  peachPull: 0.0,
  peachTarget: 0.0,
  dangoPull: 0.0,
  dangoTarget: 0.0,
  wavePull: 0.0,
  waveTarget: 0.0,
  moonDial: 0.32,
  moonDialTarget: 0.32,
  gatePull: 0.0,
  gateTarget: 0.0,
  chestPull: 0.0,
  chestTarget: 0.0
};

const BLESSING_LABELS = {
  courage: { label: 'Courage', kanji: '勇' },
  kindness: { label: 'Kindness', kanji: '慈' },
  cleverness: { label: 'Wit', kanji: '智' }
};

const FLAVOR_LABELS = {
  millet: 'honey millet',
  matcha: 'matcha tea',
  sesame: 'black sesame'
};

function sanitizeText(raw, fallback, maxLen) {
  const cleaned = String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function markPlaqueDirty(idOrEl) {
  if (!idOrEl) return;
  if (typeof idOrEl === 'string') {
    const p = plaqueById.get(idOrEl);
    if (p) p.dirty = true;
    return;
  }
  const article = idOrEl.closest ? idOrEl.closest('.book-plaque') : null;
  if (article) {
    const p = plaqueById.get(article.id);
    if (p) p.dirty = true;
  }
}

function markAllPlaquesDirty() {
  plaques.forEach((p) => {
    p.dirty = true;
  });
  if (caps.supportsNativeHIC && typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
}

function triggerPlaqueStampPulse(plaqueId, colorHex = 0x9c281f) {
  const p = plaqueById.get(plaqueId);
  if (!p) return;
  p.pulseVal = 1.0;
  p.uniforms.uPulseColor.value.setHex(colorHex);
}

function syncBoundTextNodes() {
  const hero = storyState.heroName;
  const monkey = storyState.monkeyName;
  const ship = storyState.shipName;
  const bless = BLESSING_LABELS[storyState.heroBlessing] || BLESSING_LABELS.courage;
  const flav = FLAVOR_LABELS[storyState.dangoFlavor] || FLAVOR_LABELS.millet;

  document.querySelectorAll('[data-bind="hero-name"]').forEach((el) => {
    el.textContent = hero;
  });
  document.querySelectorAll('[data-bind="monkey-name"]').forEach((el) => {
    el.textContent = monkey;
  });
  document.querySelectorAll('[data-bind="hero-blessing-label"]').forEach((el) => {
    el.textContent = bless.label;
  });
  document.querySelectorAll('[data-bind="ship-name"]').forEach((el) => {
    el.textContent = ship;
  });
  document.querySelectorAll('[data-bind="sea-course"]').forEach((el) => {
    el.textContent = storyState.seaCourse;
  });
  document.querySelectorAll('[data-bind="dango-count"]').forEach((el) => {
    el.textContent = String(storyState.dangoCount);
  });
  document.querySelectorAll('[data-bind="dango-flavor-label"]').forEach((el) => {
    el.textContent = flav;
  });

  const vowOut = document.getElementById('readout-chronicle-vow');
  if (vowOut) vowOut.textContent = `“${storyState.treatyVow}”`;

  const terms = [];
  if (storyState.termTreasure) terms.push('village treasures returned');
  if (storyState.termSpare) terms.push('humbled ogres spared');
  if (storyState.termDango) terms.push(`shared ${flav} dumplings`);
  const termsOut = document.getElementById('readout-chronicle-terms');
  if (termsOut) {
    termsOut.textContent = terms.length
      ? `Terms honored: ${terms.join(' · ')}.`
      : 'Terms pending signature at the fortress gate.';
  }

  const backMoral = document.getElementById('back-moral-quote');
  if (backMoral) backMoral.textContent = `“${storyState.moralNote}”`;
  const backSig = document.getElementById('back-reader-sig');
  if (backSig) backSig.textContent = storyState.readerName;

  // Update real-time painted 3D canvas props (banner, ship sail, dango palette)
  dynamicArt.updateBanner(hero, bless.kanji);
  dynamicArt.updateSail(ship, hero);
  dynamicArt.updateDangoFlavor(storyState.dangoFlavor);

  markAllPlaquesDirty();
}

// Scroll helper jumping cleanly to a specific book position `0..6`
function scrollToBookPosition(posIndex) {
  const spacer = document.querySelector('.scroll-track');
  if (!spacer) return;
  const maxScroll = Math.max(1, spacer.offsetHeight - window.innerHeight);
  const targetY = (THREE.MathUtils.clamp(posIndex, 0, 6) / 6) * maxScroll;
  window.scrollTo({
    top: targetY,
    behavior: prefersReducedMotion ? 'auto' : 'smooth'
  });
}

// Accessible form validation (`:user-invalid` + synced `aria-invalid` + polite live announcer)
const validator = setupAccessibleValidation(stageEl, announcerEl, (el) => {
  markPlaqueDirty(el);
  if (caps.supportsNativeHIC && typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
});

// Wire cover/back quick buttons
document.getElementById('btn-cover-open')?.addEventListener('click', () => scrollToBookPosition(1));
document.getElementById('btn-return-cover')?.addEventListener('click', () => scrollToBookPosition(0));

// Wire keyboard-accessible pull-tab mirror toggle buttons right inside each spread header
const btnPeach = document.getElementById('btn-toggle-peach');
btnPeach?.addEventListener('click', () => {
  storyState.peachTarget = storyState.peachTarget > 0.5 ? 0 : 1;
  updatePullTabReadouts();
});

const btnDango = document.getElementById('btn-toggle-dango');
btnDango?.addEventListener('click', () => {
  storyState.dangoTarget = storyState.dangoTarget > 0.5 ? 0 : 1;
  updatePullTabReadouts();
});

const btnWaves = document.getElementById('btn-toggle-waves');
btnWaves?.addEventListener('click', () => {
  storyState.waveTarget = storyState.waveTarget > 0.5 ? 0 : 1;
  updatePullTabReadouts();
});

const btnMoon = document.getElementById('btn-spin-moon');
btnMoon?.addEventListener('click', () => {
  storyState.moonDialTarget = (storyState.moonDialTarget + 0.34) % 1.02;
  if (storyState.moonDialTarget > 1) storyState.moonDialTarget = 0.08;
  updatePullTabReadouts();
});

const btnGate = document.getElementById('btn-toggle-gate');
btnGate?.addEventListener('click', () => {
  storyState.gateTarget = storyState.gateTarget > 0.5 ? 0 : 1;
  updatePullTabReadouts();
});

const btnChest = document.getElementById('btn-toggle-chest');
btnChest?.addEventListener('click', () => {
  storyState.chestTarget = storyState.chestTarget > 0.5 ? 0 : 1;
  updatePullTabReadouts();
});

let lastReadoutKey = '';
function updatePullTabReadouts() {
  const peachOpen = storyState.peachTarget > 0.52;
  const dogOn = storyState.dangoTarget >= 0.24;
  const monOn = storyState.dangoTarget >= 0.52;
  const pheOn = storyState.dangoTarget >= 0.78;
  const waveHi = storyState.waveTarget > 0.5;
  const moonPhase =
    storyState.moonDialTarget < 0.34
      ? 'Dawn Sky'
      : storyState.moonDialTarget < 0.68
        ? 'High Moon'
        : 'Midnight';
  const gateOpen = storyState.gateTarget > 0.5;
  const chestOpen = storyState.chestTarget > 0.5;

  const key = `${peachOpen}|${dogOn}|${monOn}|${pheOn}|${waveHi}|${moonPhase}|${gateOpen}|${chestOpen}`;
  if (key === lastReadoutKey) return;
  lastReadoutKey = key;

  if (btnPeach) {
    btnPeach.setAttribute('aria-pressed', String(peachOpen));
    btnPeach.textContent = peachOpen ? 'Close Peach ◂' : 'Split Peach ▸';
  }
  const s1Chip = document.getElementById('readout-spread1-state');
  if (s1Chip) s1Chip.textContent = peachOpen ? '誕生' : '桃';

  document.getElementById('roster-dog')?.classList.toggle('is-joined', dogOn);
  document.getElementById('roster-monkey')?.classList.toggle('is-joined', monOn);
  document.getElementById('roster-pheasant')?.classList.toggle('is-joined', pheOn);
  const count = (dogOn ? 1 : 0) + (monOn ? 1 : 0) + (pheOn ? 1 : 0);
  const dangoNote = document.getElementById('readout-dango-status');
  if (dangoNote) {
    dangoNote.textContent =
      count === 0
        ? 'Slide the right tab to share a dumpling with each friend'
        : count === 3
          ? 'All 3 companions joined the quest!'
          : `${count}/3 companions recruited along the shrine road`;
  }
  if (btnDango) {
    btnDango.setAttribute('aria-pressed', String(count === 3));
    btnDango.textContent = count === 3 ? 'Reset Dango ◂' : 'Roll Dango ▸';
  }

  if (btnWaves) {
    btnWaves.setAttribute('aria-pressed', String(waveHi));
    btnWaves.textContent = waveHi ? 'Calm Sea ▸' : '◂ Surge Waves';
  }
  const mRead = document.getElementById('readout-moon-phase');
  if (mRead) mRead.textContent = `Dial: ${moonPhase}`;

  const gateNote = document.getElementById('readout-gate-state');
  if (gateNote) {
    gateNote.textContent = gateOpen
      ? 'Crossbar unlatched! Gates flung wide open'
      : 'Iron crossbar bolted — pull top-right tab';
  }
  if (btnGate) {
    btnGate.setAttribute('aria-pressed', String(gateOpen));
    btnGate.textContent = gateOpen ? 'Shut Gate ◂' : 'Unlatch Gate ▸';
  }

  if (btnChest) {
    btnChest.setAttribute('aria-pressed', String(chestOpen));
    btnChest.textContent = chestOpen ? 'Close Lid ◂' : 'Open Chest ▸';
  }

  markAllPlaquesDirty();
}

// Form 1: Name the Peach Boy + birth charm stamp
const form1 = document.getElementById('form-spread-1');
form1?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validator.markFormChecked(form1)) return;
  const heroInput = document.getElementById('input-hero-name');
  storyState.heroName = sanitizeText(heroInput?.value, 'Momotarō', 18);
  const checked = form1.querySelector('input[name="heroBlessing"]:checked');
  storyState.heroBlessing = checked ? checked.value : 'courage';
  const statusEl = document.getElementById('status-spread-1');
  if (statusEl) {
    const info = BLESSING_LABELS[storyState.heroBlessing] || BLESSING_LABELS.courage;
    statusEl.textContent = `Sealed · ${info.kanji} ${storyState.heroName}`;
  }
  storyState.peachTarget = 1.0;
  updatePullTabReadouts();
  syncBoundTextNodes();
  triggerPlaqueStampPulse('page-1-right', 0xa62e24);
  triggerPlaqueStampPulse('page-1-left', 0xd3a24a);
  if (announcerEl) announcerEl.textContent = `Birth seal stamped for ${storyState.heroName}. Peach cracked open!`;
});

// Live range & flavor tint updates inside Spread 2
const dangoRange = document.getElementById('input-dango-count');
const dangoCountOut = document.getElementById('readout-dango-count');
dangoRange?.addEventListener('input', () => {
  storyState.dangoCount = Number(dangoRange.value) || 6;
  if (dangoCountOut) dangoCountOut.textContent = String(storyState.dangoCount);
  const st2 = document.getElementById('status-spread-2');
  if (st2) st2.textContent = `${storyState.dangoCount} warm skewers`;
  syncBoundTextNodes();
});

document.querySelectorAll('input[name="dangoFlavor"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    storyState.dangoFlavor = radio.value;
    syncBoundTextNodes();
  });
});

const form2 = document.getElementById('form-spread-2');
form2?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validator.markFormChecked(form2)) return;
  const mInput = document.getElementById('input-monkey-name');
  storyState.monkeyName = sanitizeText(mInput?.value, 'Kōkichi', 16);
  const flavChecked = form2.querySelector('input[name="dangoFlavor"]:checked');
  storyState.dangoFlavor = flavChecked ? flavChecked.value : 'millet';
  const st2 = document.getElementById('status-spread-2');
  if (st2) st2.textContent = `Pouch tied · ${storyState.monkeyName}`;
  storyState.dangoTarget = 1.0;
  updatePullTabReadouts();
  syncBoundTextNodes();
  triggerPlaqueStampPulse('page-2-right', 0x2d6447);
  triggerPlaqueStampPulse('page-2-left', 0x2d6447);
  if (announcerEl) announcerEl.textContent = `Travel sash tied for ${storyState.monkeyName}. All companions joined!`;
});

// Live ship sail repaint as user types inside Spread 3!
const shipInput = document.getElementById('input-ship-name');
shipInput?.addEventListener('input', () => {
  const name = sanitizeText(shipInput.value, 'Peach Wave', 16);
  storyState.shipName = name;
  dynamicArt.updateSail(name, storyState.heroName);
  markPlaqueDirty('page-3-right');
});

const form3 = document.getElementById('form-spread-3');
form3?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validator.markFormChecked(form3)) return;
  storyState.shipName = sanitizeText(shipInput?.value, 'Peach Wave', 16);
  const courseSel = document.getElementById('select-course');
  storyState.seaCourse = courseSel ? courseSel.value : 'Moonbeam Straight';
  const noteEl = document.getElementById('input-dispatch');
  storyState.scoutNote = sanitizeText(noteEl?.value, 'Clear skies ahead.', 110);
  const st3 = document.getElementById('status-spread-3');
  if (st3) st3.textContent = `Logged · ${storyState.shipName}`;
  storyState.waveTarget = 0.85;
  updatePullTabReadouts();
  syncBoundTextNodes();
  triggerPlaqueStampPulse('page-3-right', 0x244c72);
  triggerPlaqueStampPulse('page-3-left', 0xd1a950);
  if (announcerEl) announcerEl.textContent = `Voyage logged for vessel ${storyState.shipName}.`;
});

// Form 4: Peace Treaty of Onigashima
const form4 = document.getElementById('form-spread-4');
form4?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validator.markFormChecked(form4)) return;
  const vowInput = document.getElementById('input-vow');
  storyState.treatyVow = sanitizeText(vowInput?.value, 'Return kindness for old pride!', 48);
  storyState.termTreasure = Boolean(document.getElementById('term-treasure')?.checked);
  storyState.termSpare = Boolean(document.getElementById('term-spare')?.checked);
  storyState.termDango = Boolean(document.getElementById('term-dango')?.checked);
  const st4 = document.getElementById('status-spread-4');
  if (st4) st4.textContent = 'Iron seal stamped!';
  storyState.gateTarget = 1.0;
  updatePullTabReadouts();
  syncBoundTextNodes();
  triggerPlaqueStampPulse('page-4-right', 0x9c281f);
  triggerPlaqueStampPulse('page-4-left', 0xd4a448);
  if (announcerEl) announcerEl.textContent = 'Treaty sealed! The iron gate of Onigashima swung open.';
});

// Form 5: Reader Guestbook + HTML-in-Canvas Fold Blueprint Toggle
const form5 = document.getElementById('form-spread-5');
form5?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validator.markFormChecked(form5)) return;
  const moralEl = document.getElementById('input-moral');
  const readerEl = document.getElementById('input-reader-name');
  storyState.moralNote = sanitizeText(
    moralEl?.value,
    'Shared sweet dumplings open heavier gates than any spear.',
    120
  );
  storyState.readerName = sanitizeText(readerEl?.value, 'Traveler of the Stream', 24);
  storyState.chestTarget = 1.0;
  updatePullTabReadouts();
  syncBoundTextNodes();
  triggerPlaqueStampPulse('page-5-right', 0xb88524);
  triggerPlaqueStampPulse('page-5-left', 0xb88524);
  const btn5 = document.getElementById('btn-seal-5');
  if (btn5) btn5.textContent = 'Sealed in Gold ✓';
  if (announcerEl) announcerEl.textContent = `Colophon signed by ${storyState.readerName}.`;
});

document.getElementById('toggle-blueprint')?.addEventListener('change', (e) => {
  storyState.blueprint = Boolean(e.target.checked);
  markPlaqueDirty('page-5-right');
});

// Mark affected DOM cards dirty immediately during hover/focus/caret/selection updates
['input', 'change', 'focusin', 'focusout', 'keydown', 'keyup', 'pointerdown', 'pointerup'].forEach(
  (evtName) => {
    canvas.addEventListener(
      evtName,
      (e) => {
        if (e.target && e.target !== canvas) {
          markPlaqueDirty(e.target);
        }
      },
      true
    );
  }
);

document.addEventListener('selectionchange', () => {
  const sel = document.getSelection();
  if (sel && sel.anchorNode) {
    const parent =
      sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    if (parent) markPlaqueDirty(parent);
  }
});

// ============================================================================
// 7. POINTER INTERACTION: 3D PULL-TAB SLIDING, EDGE TABS & GENTLE PEEK ORBIT
// ============================================================================

const raycaster = new THREE.Raycaster();
const ndcPointer = new THREE.Vector2();
const pullHitList = pullTabHandles.map((t) => t.hitMesh);

let activeDragTab = null;
let dragStartX = 0;
let dragStartY = 0;
let dragStartVal = 0;
let activePeekDrag = false;
let peekYawTarget = 0;
let peekPitchTarget = 0;
let peekYaw = 0;
let peekPitch = 0;
let hoverPointerX = 0;
let hoverPointerY = 0;
let bookProgress = 0;
let smoothProgress = 0;

function clientToNDC(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
    y: -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
  };
}

function getTabStateKey(tabId) {
  switch (tabId) {
    case 'peach': return 'peachTarget';
    case 'dango': return 'dangoTarget';
    case 'wave': return 'waveTarget';
    case 'moonDial': return 'moonDialTarget';
    case 'gate': return 'gateTarget';
    case 'chest': return 'chestTarget';
    default: return null;
  }
}

function isTargetInsidePlaque(target) {
  return Boolean(target && target.closest && target.closest('.book-plaque'));
}

window.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  if (isTargetInsidePlaque(e.target)) return;

  const { x, y } = clientToNDC(e.clientX, e.clientY);
  ndcPointer.set(x, y);
  raycaster.setFromCamera(ndcPointer, camera);

  // 1) Check protruding 3D pull-tabs & volvelle wheel on the active spread
  const currentSpread = Math.round(smoothProgress);
  const isNodeVisible = (obj) => {
    let cur = obj;
    while (cur) {
      if (cur.visible === false) return false;
      cur = cur.parent;
    }
    return true;
  };
  const visiblePullMeshes = pullHitList.filter(
    (m) => m.userData.spreadIndex === currentSpread && isNodeVisible(m)
  );
  const hits = raycaster.intersectObjects(visiblePullMeshes, false);
  if (hits.length > 0) {
    const ud = hits[0].object.userData;
    const key = getTabStateKey(ud.tabId);
    if (key) {
      activeDragTab = {
        id: ud.tabId,
        key,
        side: ud.side,
        isVolvelle: Boolean(ud.isVolvelle),
        moved: false
      };
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragStartVal = storyState[key];
      document.body.style.cursor = 'grabbing';
      e.preventDefault();
      return;
    }
  }

  // 2) Check tiny physical edge thumb-tabs attached along book margin
  const tabHits = raycaster.intersectObjects(edgeIndexHitMeshes, false);
  if (tabHits.length > 0) {
    const targetSpread = tabHits[0].object.userData.targetSpread;
    scrollToBookPosition(targetSpread);
    e.preventDefault();
    return;
  }

  // 3) Dragging empty cedar desk gently orbits camera to inspect V-folds from the side!
  if (e.target === canvas || e.target === document.body) {
    activePeekDrag = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    document.body.style.cursor = 'grabbing';
  }
});

window.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  hoverPointerX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
  hoverPointerY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;

  if (activeDragTab) {
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (Math.hypot(dx, dy) > 4) activeDragTab.moved = true;

    if (activeDragTab.isVolvelle) {
      const next = THREE.MathUtils.clamp(dragStartVal + (-dy + dx * 0.4) / 160, 0, 1);
      storyState[activeDragTab.key] = next;
    } else {
      const sign = activeDragTab.side === 'left' ? -1 : 1;
      const next = THREE.MathUtils.clamp(dragStartVal + (sign * dx) / 120, 0, 1);
      storyState[activeDragTab.key] = next;
    }
    updatePullTabReadouts();
    return;
  }

  if (activePeekDrag) {
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    peekYawTarget = THREE.MathUtils.clamp(dx / 260, -0.58, 0.58);
    peekPitchTarget = THREE.MathUtils.clamp(dy / 360, -0.32, 0.25);
    return;
  }

  // Gentle grab cursor cue when hovering over active pull-tab or edge bookmark tab
  if (isTargetInsidePlaque(e.target)) {
    markPlaqueDirty(e.target);
    document.body.style.cursor = '';
    return;
  }

  const { x, y } = clientToNDC(e.clientX, e.clientY);
  ndcPointer.set(x, y);
  raycaster.setFromCamera(ndcPointer, camera);
  const curSpread = Math.round(smoothProgress);
  const visiblePullMeshes = pullHitList.filter((m) => m.userData.spreadIndex === curSpread);
  const hoverTab = raycaster.intersectObjects(visiblePullMeshes, false).length > 0;
  const hoverEdge = raycaster.intersectObjects(edgeIndexHitMeshes, false).length > 0;
  document.body.style.cursor = hoverTab ? 'grab' : hoverEdge ? 'pointer' : '';
});

window.addEventListener('pointerup', () => {
  if (activeDragTab) {
    // A crisp single click on a pull-tab smoothly toggles it open/closed!
    if (!activeDragTab.moved) {
      if (activeDragTab.isVolvelle) {
        storyState[activeDragTab.key] = (storyState[activeDragTab.key] + 0.34) % 1.02;
        if (storyState[activeDragTab.key] > 1) storyState[activeDragTab.key] = 0.08;
      } else {
        storyState[activeDragTab.key] = storyState[activeDragTab.key] > 0.5 ? 0 : 1;
      }
      updatePullTabReadouts();
    }
    activeDragTab = null;
    document.body.style.cursor = '';
  }
  if (activePeekDrag) {
    activePeekDrag = false;
    peekYawTarget = 0;
    peekPitchTarget = 0;
    document.body.style.cursor = '';
  }
});

// Keyboard navigation when NOT typing inside an input/textarea/select
window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') {
    e.preventDefault();
    scrollToBookPosition(Math.min(6, Math.round(bookProgress) + 1));
  } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
    e.preventDefault();
    scrollToBookPosition(Math.max(0, Math.round(bookProgress) - 1));
  }
});

// ============================================================================
// 8. CANVAS BACKING RESOLUTION & DPR RESIZE OBSERVER
// ============================================================================

let viewportW = Math.max(1, window.innerWidth);
let viewportH = Math.max(1, window.innerHeight);

function syncCanvasSize(entry = null) {
  viewportW = Math.max(1, canvas.clientWidth || window.innerWidth);
  viewportH = Math.max(1, canvas.clientHeight || window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  let bw = Math.round(viewportW * dpr);
  let bh = Math.round(viewportH * dpr);
  if (entry && entry.devicePixelContentBoxSize && entry.devicePixelContentBoxSize[0]) {
    bw = Math.max(1, Math.round(entry.devicePixelContentBoxSize[0].inlineSize));
    bh = Math.max(1, Math.round(entry.devicePixelContentBoxSize[0].blockSize));
  }

  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  renderer.setViewport(0, 0, canvas.width, canvas.height);
  camera.aspect = viewportW / viewportH;
  camera.updateProjectionMatrix();

  plaques.forEach((p) => {
    p.lastTransform = null;
    p.dirty = true;
  });
  if (caps.supportsNativeHIC && typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
}

const ro = new ResizeObserver(([entry]) => syncCanvasSize(entry));
const hasDpcBox =
  typeof ResizeObserverEntry !== 'undefined' &&
  'devicePixelContentBoxSize' in ResizeObserverEntry.prototype;
ro.observe(canvas, hasDpcBox ? { box: 'device-pixel-content-box' } : {});
syncCanvasSize(null);

// ============================================================================
// 9. MOOD PALETTE INTERPOLATION PER SPREAD (0..6)
// ============================================================================

const MOOD_PALETTES = [
  { bg: new THREE.Color(0xcab99f), keyCol: new THREE.Color(0xfff1dc), keyInt: 1.65, hemiTop: new THREE.Color(0xfff7ea), deskTint: new THREE.Color(0xffffff), lamp: 0.0 }, // 0: Front Cover
  { bg: new THREE.Color(0xd2c4b4), keyCol: new THREE.Color(0xffede2), keyInt: 1.72, hemiTop: new THREE.Color(0xfff5f0), deskTint: new THREE.Color(0xfff8f4), lamp: 0.0 }, // 1: River Peach
  { bg: new THREE.Color(0xc9c2ae), keyCol: new THREE.Color(0xfff9ea), keyInt: 1.76, hemiTop: new THREE.Color(0xf6fbf5), deskTint: new THREE.Color(0xfcfcf7), lamp: 0.0 }, // 2: Kibidango Road
  { bg: new THREE.Color(0x9daab6), keyCol: new THREE.Color(0xdce8fa), keyInt: 1.56, hemiTop: new THREE.Color(0xd9e6f6), deskTint: new THREE.Color(0xd2dbe6), lamp: 0.25 }, // 3: Midnight Sea
  { bg: new THREE.Color(0xbfb0a1), keyCol: new THREE.Color(0xffd7b8), keyInt: 1.72, hemiTop: new THREE.Color(0xfde6d6), deskTint: new THREE.Color(0xf5e5d8), lamp: 1.45 }, // 4: Iron Gate
  { bg: new THREE.Color(0xd3c2a4), keyCol: new THREE.Color(0xffebc8), keyInt: 1.82, hemiTop: new THREE.Color(0xfff5e0), deskTint: new THREE.Color(0xfff7e8), lamp: 0.95 }, // 5: Festival Finale
  { bg: new THREE.Color(0xcab99f), keyCol: new THREE.Color(0xfff1dc), keyInt: 1.62, hemiTop: new THREE.Color(0xfff7ea), deskTint: new THREE.Color(0xf8f1e6), lamp: 0.0 }  // 6: Back Cover
];
const _tmpBg = new THREE.Color();
const _tmpKey = new THREE.Color();
const _tmpHemi = new THREE.Color();
const _tmpDesk = new THREE.Color();

function updateMoodLighting(t, timeSec) {
  const lo = Math.max(0, Math.min(5, Math.floor(t)));
  const hi = Math.min(6, lo + 1);
  const f = THREE.MathUtils.clamp(t - lo, 0, 1);
  const a = MOOD_PALETTES[lo];
  const b = MOOD_PALETTES[hi];

  _tmpBg.copy(a.bg).lerp(b.bg, f);
  scene.background.copy(_tmpBg);
  scene.fog.color.copy(_tmpBg);

  _tmpKey.copy(a.keyCol).lerp(b.keyCol, f);
  keyLight.color.copy(_tmpKey);
  keyLight.intensity = THREE.MathUtils.lerp(a.keyInt, b.keyInt, f);

  _tmpHemi.copy(a.hemiTop).lerp(b.hemiTop, f);
  hemiLight.color.copy(_tmpHemi);

  _tmpDesk.copy(a.deskTint).lerp(b.deskTint, f);
  tableUniforms.uDeskTint.value.copy(_tmpDesk);

  // Flickering warm lantern/torch light in Fortress (4) & Finale (5)
  const baseLamp = THREE.MathUtils.lerp(a.lamp, b.lamp, f);
  accentPointLight.intensity = baseLamp * (0.9 + Math.sin(timeSec * 6.4) * 0.1);

  // Orbit key directional moonbeam light horizontally when player dials Spread 3's Volvelle wheel!
  const seaWeight = Math.max(0, 1.0 - Math.abs(t - 3.0) * 1.15);
  const defaultLightX = -3.8;
  const dialAngle = (storyState.moonDial - 0.5) * 1.45;
  const seaLightX = Math.sin(dialAngle) * 11.2;
  const seaLightZ = -Math.cos(dialAngle) * 6.8 - 1.5;
  keyLight.position.set(
    THREE.MathUtils.lerp(defaultLightX, seaLightX, seaWeight),
    THREE.MathUtils.lerp(10.6, 7.6 + Math.cos(dialAngle) * 2.4, seaWeight),
    THREE.MathUtils.lerp(-5.6, seaLightZ, seaWeight)
  );
}

// ============================================================================
// 10. MAIN RENDER, PHYSICS & HTML-IN-CANVAS HIT-TEST SYNC LOOP
// ============================================================================

const _vTL = new THREE.Vector3();
const _vTR = new THREE.Vector3();
const _vBR = new THREE.Vector3();
const _vBL = new THREE.Vector3();
const _worldNormal = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _centerW = new THREE.Vector3();

function projectToCSS(vec3) {
  const p = vec3.clone().project(camera);
  return {
    x: (p.x + 1.0) * 0.5 * viewportW,
    y: (1.0 - p.y) * 0.5 * viewportH
  };
}

function getTargetScrollProgress() {
  const spacer = document.querySelector('.scroll-track');
  if (!spacer) return 0;
  const maxScroll = Math.max(1, spacer.offsetHeight - window.innerHeight);
  return THREE.MathUtils.clamp((window.scrollY / maxScroll) * 6.0, 0, 6);
}

let lastMs = performance.now();
let paintedThisFrame = false;

function renderFrame(nowMs, changedElements = null) {
  const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) * 0.001));
  lastMs = nowMs;
  const timeSec = nowMs * 0.001;
  tableUniforms.uTime.value = timeSec;

  // Smooth scroll progress (`0` front cover -> `1..5` spreads -> `6` back cover)
  bookProgress = getTargetScrollProgress();
  const lerpRate = prefersReducedMotion ? 1.0 : Math.min(1, dt * 8.5);
  smoothProgress += (bookProgress - smoothProgress) * lerpRate;

  // Smooth pull-tab damper physics
  const tabRate = prefersReducedMotion ? 1.0 : Math.min(1, dt * 9.5);
  storyState.peachPull += (storyState.peachTarget - storyState.peachPull) * tabRate;
  storyState.dangoPull += (storyState.dangoTarget - storyState.dangoPull) * tabRate;
  storyState.wavePull += (storyState.waveTarget - storyState.wavePull) * tabRate;
  storyState.moonDial += (storyState.moonDialTarget - storyState.moonDial) * tabRate;
  storyState.gatePull += (storyState.gateTarget - storyState.gatePull) * tabRate;
  storyState.chestPull += (storyState.chestTarget - storyState.chestPull) * tabRate;

  // Blueprint wireframe inspection crossfade
  const bpTarget = storyState.blueprint ? 1.0 : 0.0;
  globalBlueprint.value += (bpTarget - globalBlueprint.value) * Math.min(1, dt * 7.5);

  // Center the book dynamically:
  //   - Closed at Cover (`0`): center shifted LEFT by `PAGE_W * 0.5` so the closed book centers on screen!
  //   - Open across Spreads (`1..5`): spine resting dead center `x = 0`!
  //   - Closed at Back Cover (`6`): center shifted RIGHT by `PAGE_W * 0.5` so closed rear cover centers on screen!
  const openRightShift = THREE.MathUtils.smoothstep(smoothProgress, 0.0, 0.92);
  const closeLeftShift = THREE.MathUtils.smoothstep(smoothProgress, 5.08, 6.0);
  bookGroup.position.x = (openRightShift - 1.0) * (COVER_W * 0.5) + closeLeftShift * (COVER_W * 0.5);

  // Fit book seamlessly to *any* desktop/tablet screen aspect ratio!
  const aspect = viewportW / Math.max(1, viewportH);
  const closedZoom = (1.0 - openRightShift) + closeLeftShift;
  const spanScale = Math.max(1.0, (1.58 / Math.max(0.75, aspect)) * (1.0 - closedZoom * 0.28));

  // Gentle organic camera framing + optional tabletop drag peek orbit (frozen when editing an input!)
  const focusedInForm =
    document.activeElement &&
    (document.activeElement.tagName === 'INPUT' ||
      document.activeElement.tagName === 'TEXTAREA' ||
      document.activeElement.tagName === 'SELECT');
  const parallaxFactor = prefersReducedMotion || focusedInForm ? 0 : 1;

  peekYaw += (peekYawTarget - peekYaw) * Math.min(1, dt * 7);
  peekPitch += (peekPitchTarget - peekPitch) * Math.min(1, dt * 7);

  const baseDistY = THREE.MathUtils.lerp(10.8, 9.6, closedZoom) * spanScale;
  const baseDistZ = THREE.MathUtils.lerp(11.1, 8.2, closedZoom) * spanScale;
  const hoverOffX = hoverPointerX * 0.24 * parallaxFactor;
  const hoverOffY = -hoverPointerY * 0.14 * parallaxFactor;

  const camRadius = Math.hypot(baseDistY, baseDistZ);
  const baseElev = Math.atan2(baseDistY, baseDistZ);
  const elev = THREE.MathUtils.clamp(baseElev + peekPitch, 0.42, 1.24);
  const yaw = peekYaw;

  camera.position.set(
    Math.sin(yaw) * camRadius * Math.cos(elev) + hoverOffX,
    Math.sin(elev) * camRadius + hoverOffY,
    Math.cos(yaw) * camRadius * Math.cos(elev) + 0.45
  );
  camera.lookAt(0, THREE.MathUtils.lerp(0.65, 0.15, closedZoom), THREE.MathUtils.lerp(0.28, 0.0, closedZoom));
  camera.updateMatrixWorld();

  // Compute physical hinged rotation angle `θ_i ∈ [0, π]` & elevation for each leaf 0..5
  for (let i = 0; i < TOTAL_LEAVES; i++) {
    const leaf = leaves[i];
    const p = THREE.MathUtils.clamp(smoothProgress - i, 0, 1);
    // Crisp ease-in-out curve for smooth hardcover / cardstock leaf turnover
    const e = p * p * (3 - 2 * p);
    const theta = e * Math.PI;
    leaf.angle = theta;
    leaf.pivot.rotation.z = theta;

    // Exact non-overlapping stacked heights:
    //   right stack rest y = (TOTAL_LEAVES - 1 - i) * LEAF_STEP_H + 0.08
    //   left stack rest y  = i * LEAF_STEP_H + 0.08
    const yRight = (TOTAL_LEAVES - 1 - i) * LEAF_STEP_H + 0.08;
    const yLeft = i * LEAF_STEP_H + 0.08;
    const turnLift = Math.sin(theta) * 0.02;
    leaf.pivot.position.set(0, THREE.MathUtils.lerp(yRight, yLeft, e) + turnLift, 0);

    // Subtle heavy-board micro-crown during page flip so leaves stay solid & flush under cutouts
    applyLeafFlex(leaf, Math.sin(theta));
  }

  // Dynamically scale solid stacked right & left cream page-edge blocks strictly underneath top leaf
  const turnedCount = THREE.MathUtils.clamp(smoothProgress, 0, TOTAL_LEAVES);
  const rightCount = Math.max(0.01, TOTAL_LEAVES - 1 - Math.ceil(turnedCount));
  const leftCount = Math.max(0.01, Math.floor(turnedCount) - 0.5);
  const rightBlockH = Math.max(0.005, rightCount * LEAF_STEP_H);
  stackBlockRight.scale.y = rightBlockH / 0.24;
  stackBlockRight.position.y = rightBlockH * 0.5 + 0.01;
  stackBlockRight.visible = smoothProgress < 4.95;

  const leftBlockH = Math.max(0.005, leftCount * LEAF_STEP_H);
  stackBlockLeft.scale.y = leftBlockH / 0.24;
  stackBlockLeft.position.y = leftBlockH * 0.5 + 0.01;
  stackBlockLeft.visible = smoothProgress > 1.05 && leftCount > 0.1;

  // Update each of the 5 pop-up dioramas with real hinged origami/kirigami V-fold kinematics
  // tied directly to the bounding left & right leaf angles so cutouts unfold from each page
  // and NEVER clip through turning covers or neighboring pages!
  for (let s = 1; s <= 5; s++) {
    const leafL = leaves[s - 1];
    const leafR = leaves[s];
    const thetaLeft = leafL.angle;
    const thetaRight = leafR.angle;
    const spreadGap = Math.max(0, thetaLeft - thetaRight); // 0 = closed flat, π = fully open!
    const holder = dioramaBases[s];

    // Hide cleanly once tucked flat between two tightly shut leaves (< ~5 deg dihedral gap)
    if (spreadGap < 0.085) {
      holder.visible = false;
      continue;
    }

    holder.visible = true;
    holder.position.set(0, 0, 0);
    holder.rotation.set(0, 0, 0);

    spreads[s].updateFold(
      thetaLeft,
      thetaRight,
      leafL.pivot.position.y,
      leafR.pivot.position.y,
      leafL.halfT,
      leafR.halfT,
      storyState,
      timeSec
    );
  }

  // Gently drifting floating 3D sakura petals hovering across Spread 1 & Spread 5 only when fully open
  const petalVis =
    Math.max(
      Math.max(0, 1.0 - Math.abs(smoothProgress - 1.0) * 3.8),
      Math.max(0, 1.0 - Math.abs(smoothProgress - 5.0) * 3.8)
    );
  petalGroup.visible = petalVis > 0.05 && !prefersReducedMotion;
  if (petalGroup.visible) {
    floatingPetals.forEach((p, idx) => {
      const d = p.userData;
      const drift = timeSec * d.speed + d.phase;
      p.position.set(
        d.x0 + Math.sin(drift * 0.9) * 0.65,
        0.55 + ((d.yBase + Math.sin(drift * 0.7) * 0.35) * petalVis),
        d.z0 + Math.cos(drift * 0.6) * 0.55
      );
      p.rotation.set(drift * 0.9, drift * 0.7 + idx, Math.sin(drift) * 0.6);
      p.scale.setScalar(d.scale * petalVis);
    });
  }

  // Update soft lighting & fog palette
  updateMoodLighting(smoothProgress, timeSec);

  // Force complete Three.js scene world-matrix sync BEFORE projecting HTML-in-Canvas quads!
  bookGroup.updateWorldMatrix(true, true);

  // Sync live HTML-in-Canvas textures (`texElementSubImage2D`) & DOM hit-test geometry!
  plaques.forEach((p) => {
    // Decay stamp ink wave pulse
    if (p.pulseVal > 0.001) {
      p.pulseVal = Math.max(0, p.pulseVal - dt * 1.15);
      p.uniforms.uPulse.value = p.pulseVal;
    } else if (p.uniforms.uPulse.value !== 0) {
      p.uniforms.uPulse.value = 0;
    }

    const leaf = leaves[p.leafIndex];
    const theta = leaf.angle;

    // Front face points UP at theta = 0; Back face points UP at theta = PI
    let isVisiblyFacing = false;
    let isInteractiveFace = false;
    if (!p.isBack) {
      isVisiblyFacing = theta < Math.PI * 0.62;
      // Only let active flat page take pointer clicks/tab focus (prevent stacked pages colliding!)
      const activeAt = p.leafIndex; // Cover (0), 1R (1), 2R (2), 3R (3), 4R (4), 5R (5)
      isInteractiveFace = Math.abs(smoothProgress - activeAt) < 0.44;
    } else {
      isVisiblyFacing = theta > Math.PI * 0.38;
      const activeAt = p.leafIndex + 1; // 1L (1), 2L (2), 3L (3), 4L (4), 5L (5), Back (6)
      isInteractiveFace = Math.abs(smoothProgress - activeAt) < 0.44;
    }

    // Back-face visibility culling safety using projected normal direction toward camera
    if (isVisiblyFacing) {
      _worldNormal.set(0, p.isBack ? -1 : 1, 0).transformDirection(leaf.pivot.matrixWorld);
      _centerW.set(p.centerX, p.yOff, p.centerZ).applyMatrix4(leaf.pivot.matrixWorld);
      _toCam.copy(camera.position).sub(_centerW).normalize();
      if (_worldNormal.dot(_toCam) < 0.05) {
        isVisiblyFacing = false;
      }
    }

    // Upload crisp live HTML DOM texture when visible & dirty/changed
    if (caps.supportsNativeHIC && p.handle) {
      const hasElementChange = Boolean(changedElements && changedElements.has(p.el));
      const needsUpload =
        !p.handle.uploaded ||
        (isVisiblyFacing && (p.dirty || hasElementChange || isInteractiveFace && document.activeElement && p.el.contains(document.activeElement)));

      if (needsUpload) {
        // Ensure element has NO CSS transform when running shipped `content="drawable"` capture
        if (caps.usesSpecUpdateGeometry && p.el.style.transform) {
          p.el.style.transform = '';
        }
        try {
          const ok = uploadElementTexture(renderer, gl, canvas, p.el, p.handle, anisoExt);
          if (ok) {
            p.uniforms.uHasTex.value = 1.0;
            p.dirty = false;
          }
        } catch (_err) {
          // Will retry safely on next paint frame
        }
      }
    }

    // Activate / Deactivate DOM hit-testing rectangle & perspective CSS transform
    if (isInteractiveFace && isVisiblyFacing) {
      if (!p.active) {
        activateElementHitGeometry(p.el, caps);
        p.active = true;
      }

      const hw = p.w * 0.5;
      const hh = p.h * 0.5;
      const yLocal = p.yOff;
      if (!p.isBack) {
        _vTL.set(p.centerX - hw, yLocal, p.centerZ - hh);
        _vTR.set(p.centerX + hw, yLocal, p.centerZ - hh);
        _vBR.set(p.centerX + hw, yLocal, p.centerZ + hh);
        _vBL.set(p.centerX - hw, yLocal, p.centerZ + hh);
      } else {
        // Under rotation.z = PI, local (+x) lands at world (-x) [screen LEFT]
        _vTL.set(p.centerX + hw, yLocal, p.centerZ - hh);
        _vTR.set(p.centerX - hw, yLocal, p.centerZ - hh);
        _vBR.set(p.centerX - hw, yLocal, p.centerZ + hh);
        _vBL.set(p.centerX + hw, yLocal, p.centerZ + hh);
      }
      _vTL.applyMatrix4(leaf.pivot.matrixWorld);
      _vTR.applyMatrix4(leaf.pivot.matrixWorld);
      _vBR.applyMatrix4(leaf.pivot.matrixWorld);
      _vBL.applyMatrix4(leaf.pivot.matrixWorld);

      const sTL = projectToCSS(_vTL);
      const sTR = projectToCSS(_vTR);
      const sBR = projectToCSS(_vBR);
      const sBL = projectToCSS(_vBL);

      const ew = p.el.offsetWidth || 560;
      const eh = p.el.offsetHeight || 336;
      const m = caps.supportsNativeHIC
        ? computeQuadHomographyMatrix(ew, eh, sTL, sTR, sBR, sBL)
        : computeAffineMatrix(ew, eh, sTL, sTR, sBL);

      p.lastTransform = syncElementTransform(canvas, p.el, m, caps, p.lastTransform);
    } else if (p.active || p.lastTransform !== null || !caps.supportsNativeHIC) {
      clearElementHitGeometry(canvas, p.el, caps);
      p.active = false;
      p.lastTransform = null;
    }
  });

  renderer.render(scene, camera);
}

// Clear inactive plaques right away before first paint
plaques.forEach((p) => clearElementHitGeometry(canvas, p.el, caps));

// Bind `canvas.onpaint` event directly for browser-driven DOM dirty updates
canvas.onpaint = (event) => {
  paintedThisFrame = true;
  const changed =
    event && Array.isArray(event.changedElements) ? new Set(event.changedElements) : null;
  renderFrame(performance.now(), changed);
};

function animationLoop(nowMs) {
  paintedThisFrame = false;
  if (caps.supportsNativeHIC && typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
  if (!paintedThisFrame) {
    renderFrame(nowMs, null);
  }
  requestAnimationFrame(animationLoop);
}

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => markAllPlaquesDirty());
}

syncBoundTextNodes();
updatePullTabReadouts();
renderFrame(performance.now(), null);
requestAnimationFrame(animationLoop);
