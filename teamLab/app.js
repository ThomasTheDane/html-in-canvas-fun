/**
 * teamLab — Living Exhibition WebGL2 + HTML-in-Canvas Orchestrator
 *
 * Renders all three marketing exhibits inside a single full-viewport WebGL2
 * <canvas layoutsubtree content="drawable"> with live semantic DOM sections
 * captured via `gl.texElementSubImage2D()` inside Chrome's `paint` event,
 * transformed pixel-for-pixel via `canvas.updateElementGeometry()`, and layered
 * between procedural organic background and foreground exhibit worlds.
 */

import { createBotanicalAtlas, createKoiAtlas } from './atlases.js';
import {
  compileProgram,
  BACKDROP_VERT,
  BACKDROP_FRAG,
  SPRITE_VERT,
  SPRITE_FRAG,
  RIBBON_VERT,
  RIBBON_FRAG,
  BIRD_VERT,
  BIRD_FRAG,
  KOI_VERT,
  KOI_FRAG,
  RIPPLE_VERT,
  RIPPLE_FRAG,
  DOM_VERT,
  DOM_FRAG
} from './shaders.js';
import { FlowersSim } from './sim-flowers.js';
import { BirdsSim } from './sim-birds.js';
import { FishSim } from './sim-fish.js';

const EXHIBIT_IDS = ['flowers', 'birds', 'fish'];

const EXHIBIT_META = {
  flowers: {
    index: '01 / 03',
    cue: 'Move slowly to bloom · Sweep to scatter petals · Click for a bouquet',
    mode: 0
  },
  birds: {
    index: '02 / 03',
    cue: 'Move to guide the flock · Click to flare spatial light',
    mode: 1
  },
  fish: {
    index: '03 / 03',
    cue: 'Move lightly to ripple · Click anywhere on the water to drop food',
    mode: 2
  }
};

const stageShell = document.getElementById('stage-shell');
const canvas = document.getElementById('exhibition-canvas');
const tabButtons = Array.from(document.querySelectorAll('.exhibit-tab'));
const btnPause = document.getElementById('btn-pause');
const btnVisit = document.getElementById('btn-visit');
const brandHomeLink = document.getElementById('brand-home-link');
const interactionCueEl = document.getElementById('interaction-cue');
const roomCounterEl = document.getElementById('room-counter');
const visitDialog = document.getElementById('visit-dialog');
const btnCloseVisit = document.getElementById('btn-close-visit');
const venueBorderless = document.getElementById('venue-borderless');
const venuePlanets = document.getElementById('venue-planets');

const panelMap = {
  flowers: document.getElementById('panel-flowers'),
  birds: document.getElementById('panel-birds'),
  fish: document.getElementById('panel-fish')
};

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isReducedMotion = reducedMotionQuery.matches;
let isPaused = false;

let activeExhibit = 'flowers';
const weights = { flowers: 1, birds: 0, fish: 0 };
const targetWeights = { flowers: 1, birds: 0, fish: 0 };

// Pointer state in CSS pixels relative to canvas viewport
const cursor = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  speed: 0,
  active: false,
  lastX: 0,
  lastY: 0,
  lastMoveAt: 0
};

let pointerDownPos = null;
let pointerDownOnInteractive = false;

// ============================================================================
// WebGL2 Context & Native HTML-in-Canvas Capability Detection
// ============================================================================

const gl = canvas.getContext('webgl2', {
  alpha: false,
  antialias: true,
  depth: false,
  stencil: false,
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

const usesSpecUpdateElementGeometry =
  supportsNativeHIC &&
  'content' in HTMLCanvasElement.prototype &&
  typeof canvas.updateElementGeometry === 'function';

if (!supportsNativeHIC) {
  // Progressive fallback for browsers without native HTML-in-Canvas:
  // move semantic panel nodes into an interactive transparent DOM layer above canvas.
  stageShell.classList.add('is-fallback-mode');
  const fallbackLayer = document.createElement('div');
  fallbackLayer.className = 'hic-fallback-layer';
  stageShell.appendChild(fallbackLayer);
  for (const id of EXHIBIT_IDS) {
    fallbackLayer.appendChild(panelMap[id]);
  }
} else {
  document.body.classList.add('is-native-hic');
}

// Track live viewport sizing via ResizeObserver + devicePixelContentBoxSize
let cssW = Math.max(1, canvas.clientWidth || window.innerWidth);
let cssH = Math.max(1, canvas.clientHeight || window.innerHeight);

const flowersSim = new FlowersSim();
const birdsSim = new BirdsSim();
const fishSim = new FishSim();

// ============================================================================
// GPU Program & Geometry Setup
// ============================================================================

let programs = null;
let atlases = null;
let domTextures = {};
let buffers = {};
let pendingPaintDirty = new Set(EXHIBIT_IDS);
let pendingChangedElements = null;

function makeBuffer(data, usage) {
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  return buf;
}

function initWebGL() {
  if (!gl) return;

  atlases = {
    botanical: createBotanicalAtlas(gl),
    koi: createKoiAtlas(gl)
  };

  programs = {
    backdrop: compileProgram(gl, BACKDROP_VERT, BACKDROP_FRAG),
    sprite: compileProgram(gl, SPRITE_VERT, SPRITE_FRAG),
    ribbon: compileProgram(gl, RIBBON_VERT, RIBBON_FRAG),
    bird: compileProgram(gl, BIRD_VERT, BIRD_FRAG),
    koi: compileProgram(gl, KOI_VERT, KOI_FRAG),
    ripple: compileProgram(gl, RIPPLE_VERT, RIPPLE_FRAG),
    dom: compileProgram(gl, DOM_VERT, DOM_FRAG)
  };

  // --- Backdrop fullscreen triangle strip VAO ---
  const fsVao = gl.createVertexArray();
  gl.bindVertexArray(fsVao);
  const fsQuad = makeBuffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const bPosLoc = gl.getAttribLocation(programs.backdrop, 'a_pos');
  gl.enableVertexAttribArray(bPosLoc);
  gl.vertexAttribPointer(bPosLoc, 2, gl.FLOAT, false, 0, 0);
  buffers.fsVao = fsVao;
  buffers.fsQuad = fsQuad;

  // --- Instanced sprite quad VAO (-0.5..0.5) ---
  const spriteVao = gl.createVertexArray();
  gl.bindVertexArray(spriteVao);
  const unitQuad = makeBuffer(new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
  const spCornerLoc = gl.getAttribLocation(programs.sprite, 'a_corner');
  gl.enableVertexAttribArray(spCornerLoc);
  gl.vertexAttribPointer(spCornerLoc, 2, gl.FLOAT, false, 0, 0);

  const spriteInstBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, spriteInstBuf);
  gl.bufferData(gl.ARRAY_BUFFER, 900 * 11 * 4, gl.DYNAMIC_DRAW);
  const spStride = 11 * 4;
  const spXf = gl.getAttribLocation(programs.sprite, 'a_xform');
  const spCol = gl.getAttribLocation(programs.sprite, 'a_color');
  const spPar = gl.getAttribLocation(programs.sprite, 'a_params');
  gl.enableVertexAttribArray(spXf);
  gl.vertexAttribPointer(spXf, 4, gl.FLOAT, false, spStride, 0);
  gl.vertexAttribDivisor(spXf, 1);
  gl.enableVertexAttribArray(spCol);
  gl.vertexAttribPointer(spCol, 4, gl.FLOAT, false, spStride, 16);
  gl.vertexAttribDivisor(spCol, 1);
  gl.enableVertexAttribArray(spPar);
  gl.vertexAttribPointer(spPar, 3, gl.FLOAT, false, spStride, 32);
  gl.vertexAttribDivisor(spPar, 1);
  buffers.spriteVao = spriteVao;
  buffers.spriteInstBuf = spriteInstBuf;

  // --- Dynamic bird ribbon VAO ---
  const ribbonVao = gl.createVertexArray();
  gl.bindVertexArray(ribbonVao);
  const ribbonBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuf);
  const rStride = 8 * 4;
  const rPos = gl.getAttribLocation(programs.ribbon, 'a_pos');
  const rUv = gl.getAttribLocation(programs.ribbon, 'a_uv');
  const rCol = gl.getAttribLocation(programs.ribbon, 'a_color');
  gl.enableVertexAttribArray(rPos);
  gl.vertexAttribPointer(rPos, 2, gl.FLOAT, false, rStride, 0);
  gl.enableVertexAttribArray(rUv);
  gl.vertexAttribPointer(rUv, 2, gl.FLOAT, false, rStride, 8);
  gl.enableVertexAttribArray(rCol);
  gl.vertexAttribPointer(rCol, 4, gl.FLOAT, false, rStride, 16);
  buffers.ribbonVao = ribbonVao;
  buffers.ribbonBuf = ribbonBuf;

  // --- Articulated crow triangles VAO ---
  const birdVao = gl.createVertexArray();
  gl.bindVertexArray(birdVao);
  const birdBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, birdBuf);
  const bStride = 7 * 4;
  const biPos = gl.getAttribLocation(programs.bird, 'a_pos');
  const biCol = gl.getAttribLocation(programs.bird, 'a_color');
  const biRim = gl.getAttribLocation(programs.bird, 'a_rim');
  gl.enableVertexAttribArray(biPos);
  gl.vertexAttribPointer(biPos, 2, gl.FLOAT, false, bStride, 0);
  gl.enableVertexAttribArray(biCol);
  gl.vertexAttribPointer(biCol, 4, gl.FLOAT, false, bStride, 8);
  gl.enableVertexAttribArray(biRim);
  gl.vertexAttribPointer(biRim, 1, gl.FLOAT, false, bStride, 24);
  buffers.birdVao = birdVao;
  buffers.birdBuf = birdBuf;

  // --- Skeletal Koi triangle list VAO ---
  const koiVao = gl.createVertexArray();
  gl.bindVertexArray(koiVao);
  const koiBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, koiBuf);
  const kStride = 8 * 4;
  const kPos = gl.getAttribLocation(programs.koi, 'a_pos');
  const kUv = gl.getAttribLocation(programs.koi, 'a_uv');
  const kTint = gl.getAttribLocation(programs.koi, 'a_tint');
  gl.enableVertexAttribArray(kPos);
  gl.vertexAttribPointer(kPos, 2, gl.FLOAT, false, kStride, 0);
  gl.enableVertexAttribArray(kUv);
  gl.vertexAttribPointer(kUv, 2, gl.FLOAT, false, kStride, 8);
  gl.enableVertexAttribArray(kTint);
  gl.vertexAttribPointer(kTint, 4, gl.FLOAT, false, kStride, 16);
  buffers.koiVao = koiVao;
  buffers.koiBuf = koiBuf;

  // --- Water ripple rings instanced VAO ---
  const ripVao = gl.createVertexArray();
  gl.bindVertexArray(ripVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, unitQuad);
  const rpCorner = gl.getAttribLocation(programs.ripple, 'a_corner');
  gl.enableVertexAttribArray(rpCorner);
  gl.vertexAttribPointer(rpCorner, 2, gl.FLOAT, false, 0, 0);
  const ripBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ripBuf);
  const rpStride = 8 * 4;
  const rpRing = gl.getAttribLocation(programs.ripple, 'a_ring');
  const rpCol = gl.getAttribLocation(programs.ripple, 'a_color');
  gl.enableVertexAttribArray(rpRing);
  gl.vertexAttribPointer(rpRing, 4, gl.FLOAT, false, rpStride, 0);
  gl.vertexAttribDivisor(rpRing, 1);
  gl.enableVertexAttribArray(rpCol);
  gl.vertexAttribPointer(rpCol, 4, gl.FLOAT, false, rpStride, 16);
  gl.vertexAttribDivisor(rpCol, 1);
  buffers.ripVao = ripVao;
  buffers.ripBuf = ripBuf;

  // --- Live HTML-in-Canvas quad VAO (0..1) ---
  const domVao = gl.createVertexArray();
  gl.bindVertexArray(domVao);
  const domQuad = makeBuffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const dLoc = gl.getAttribLocation(programs.dom, 'a_corner');
  gl.enableVertexAttribArray(dLoc);
  gl.vertexAttribPointer(dLoc, 2, gl.FLOAT, false, 0, 0);
  buffers.domVao = domVao;
  buffers.domQuad = domQuad;

  gl.bindVertexArray(null);

  // Pre-create one WebGLTexture holder per live drawable <section>
  if (supportsNativeHIC) {
    for (const id of EXHIBIT_IDS) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      domTextures[id] = {
        tex,
        width: 0,
        height: 0,
        uploaded: false,
        lastKey: ''
      };
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
  }
}

function getDrawablePixelSize(el) {
  if (typeof canvas.getElementImageDefaultSize === 'function') {
    try {
      const s = canvas.getElementImageDefaultSize(el);
      if (s && s.width > 0 && s.height > 0) {
        return { width: Math.ceil(s.width), height: Math.ceil(s.height) };
      }
    } catch (_err) {
      // Fallback below
    }
  }
  if (typeof canvas.captureElementImage === 'function') {
    try {
      const img = canvas.captureElementImage(el);
      const width = Math.ceil(img.width);
      const height = Math.ceil(img.height);
      if (typeof img.close === 'function') img.close();
      if (width > 0 && height > 0) return { width, height };
    } catch (_err) {
      return null;
    }
  }
  return null;
}

function uploadDrawablePanel(id) {
  if (!supportsNativeHIC || !gl) return false;
  const el = panelMap[id];
  const slot = domTextures[id];
  if (!el || !slot) return false;

  const size = getDrawablePixelSize(el);
  if (!size) return false;

  gl.bindTexture(gl.TEXTURE_2D, slot.tex);
  if (slot.width !== size.width || slot.height !== size.height) {
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      size.width,
      size.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );
    slot.width = size.width;
    slot.height = size.height;
  }

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, el, {
    width: size.width,
    height: size.height
  });
  gl.bindTexture(gl.TEXTURE_2D, null);
  slot.uploaded = true;
  return true;
}

function computePanelRect(el) {
  const w = Math.max(1, el.offsetWidth || Math.min(760, cssW - 48));
  const h = Math.max(1, el.offsetHeight || 360);
  const left = Math.round((cssW - w) * 0.5);
  const top = Math.round((cssH - h) * 0.5);
  return { left, top, width: w, height: h };
}

function syncDrawableGeometry() {
  if (!supportsNativeHIC) return;

  for (const id of EXHIBIT_IDS) {
    const el = panelMap[id];
    const slot = domTextures[id];
    if (!el || !slot) continue;

    if (id === activeExhibit) {
      const rect = computePanelRect(el);
      const key = `on:${rect.left}:${rect.top}:${rect.width}:${rect.height}`;
      if (slot.lastKey === key) continue;
      slot.lastKey = key;

      const m = new DOMMatrix().translate(rect.left, rect.top);
      if (usesSpecUpdateElementGeometry) {
        try {
          el.style.transform = '';
          canvas.updateElementGeometry(el, { canvasTransform: m });
        } catch (_err) {
          // Will re-sync on subsequent paint
        }
      } else {
        if (typeof canvas.updateElementGeometry === 'function') {
          try {
            canvas.updateElementGeometry(el, { canvasTransform: m });
          } catch (_err) {
            // Transitional Chrome fallback
          }
        }
        el.style.transform = m.toString();
      }
      el.style.pointerEvents = 'auto';
    } else {
      const key = 'off';
      if (slot.lastKey === key) continue;
      slot.lastKey = key;

      if (typeof canvas.clearElementGeometry === 'function') {
        try {
          canvas.clearElementGeometry(el);
        } catch (_err) {
          // Safe to ignore
        }
      }
      if (!usesSpecUpdateElementGeometry) {
        el.style.transform = 'translate3d(-9999px, -9999px, 0)';
      }
      el.style.pointerEvents = 'none';
    }
  }
}

// ============================================================================
// Exhibit Switching & Minimal Accessible UI Wiring
// ============================================================================

function switchExhibit(nextId, focusTab = false) {
  if (!EXHIBIT_IDS.includes(nextId) || nextId === activeExhibit) return;
  activeExhibit = nextId;
  document.body.dataset.exhibit = nextId;

  for (const id of EXHIBIT_IDS) {
    targetWeights[id] = id === nextId ? 1 : 0;
    const panel = panelMap[id];
    const isCurrent = id === nextId;
    panel.classList.toggle('is-active', isCurrent);
    if (isCurrent) {
      panel.removeAttribute('inert');
      pendingPaintDirty.add(id);
    } else {
      panel.setAttribute('inert', '');
    }
  }

  // Clear text selection smoothly across rooms
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    sel.removeAllRanges();
  }

  for (const btn of tabButtons) {
    const isCurrent = btn.dataset.exhibitTarget === nextId;
    btn.classList.toggle('is-active', isCurrent);
    btn.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
    btn.tabIndex = isCurrent ? 0 : -1;
    if (isCurrent && focusTab) btn.focus();
  }

  interactionCueEl.textContent = EXHIBIT_META[nextId].cue;
  roomCounterEl.textContent = EXHIBIT_META[nextId].index;

  // Update URL hash non-destructively
  if (window.location.hash !== `#${nextId}`) {
    history.replaceState(null, '', `#${nextId}`);
  }

  // Trigger a gentle welcoming pulse inside the entering room
  if (nextId === 'fish') {
    fishSim.addRipple(cssW * 0.5, cssH * 0.5, 0.45, 220, 2.2, [0.56, 0.94, 0.98]);
  }

  syncDrawableGeometry();
  if (supportsNativeHIC && typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
}

function openVisitDialog(preferredVenue) {
  const venue = preferredVenue || (activeExhibit === 'fish' ? 'planets' : 'borderless');
  venueBorderless.classList.toggle('is-highlighted', venue === 'borderless');
  venuePlanets.classList.toggle('is-highlighted', venue === 'planets');
  if (typeof visitDialog.showModal === 'function') {
    if (!visitDialog.open) visitDialog.showModal();
  } else {
    visitDialog.setAttribute('open', '');
  }
}

function closeVisitDialog() {
  if (visitDialog.open && typeof visitDialog.close === 'function') {
    visitDialog.close();
  } else {
    visitDialog.removeAttribute('open');
  }
}

// Navigation tabs (mouse + keyboard arrows per ARIA tabs pattern)
tabButtons.forEach((btn, idx) => {
  btn.addEventListener('click', () => {
    switchExhibit(btn.dataset.exhibitTarget);
  });
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      switchExhibit(EXHIBIT_IDS[(idx + 1) % EXHIBIT_IDS.length], true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      switchExhibit(EXHIBIT_IDS[(idx - 1 + EXHIBIT_IDS.length) % EXHIBIT_IDS.length], true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      switchExhibit(EXHIBIT_IDS[0], true);
    } else if (e.key === 'End') {
      e.preventDefault();
      switchExhibit(EXHIBIT_IDS[EXHIBIT_IDS.length - 1], true);
    }
  });
});

brandHomeLink.addEventListener('click', (e) => {
  e.preventDefault();
  switchExhibit('flowers');
});

btnPause.addEventListener('click', () => {
  isPaused = !isPaused;
  btnPause.textContent = isPaused ? 'Play' : 'Pause';
  btnPause.setAttribute('aria-label', isPaused ? 'Resume background animation' : 'Pause background animation');
});

btnVisit.addEventListener('click', () => openVisitDialog());
btnCloseVisit.addEventListener('click', () => closeVisitDialog());

// Fallback light-dismiss when clicking dialog backdrop on browsers without closedby="any"
visitDialog.addEventListener('click', (e) => {
  if (e.target === visitDialog) closeVisitDialog();
});

// Buttons placed inside the live HTML-in-Canvas <section drawable> panels!
document.querySelectorAll('[data-action="open-visit"]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    openVisitDialog(btn.dataset.venue);
  });
});

document.querySelectorAll('[data-exhibit-jump]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    switchExhibit(btn.dataset.exhibitJump);
  });
});

// Keyboard shortcuts 1 / 2 / 3 for quick exhibit hopping
window.addEventListener('keydown', (e) => {
  if (visitDialog.open) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (e.key === '1') switchExhibit('flowers');
  if (e.key === '2') switchExhibit('birds');
  if (e.key === '3') switchExhibit('fish');
});

reducedMotionQuery.addEventListener('change', (e) => {
  isReducedMotion = e.matches;
});

// Honor initial hash if present (#flowers, #birds, #fish)
const initialHash = window.location.hash.replace('#', '');
if (EXHIBIT_IDS.includes(initialHash) && initialHash !== activeExhibit) {
  activeExhibit = initialHash;
  document.body.dataset.exhibit = initialHash;
  for (const id of EXHIBIT_IDS) {
    weights[id] = id === initialHash ? 1 : 0;
    targetWeights[id] = id === initialHash ? 1 : 0;
    const isCur = id === initialHash;
    panelMap[id].classList.toggle('is-active', isCur);
    if (isCur) panelMap[id].removeAttribute('inert');
    else panelMap[id].setAttribute('inert', '');
  }
  tabButtons.forEach((b) => {
    const isCur = b.dataset.exhibitTarget === initialHash;
    b.classList.toggle('is-active', isCur);
    b.setAttribute('aria-selected', isCur ? 'true' : 'false');
    b.tabIndex = isCur ? 0 : -1;
  });
  interactionCueEl.textContent = EXHIBIT_META[initialHash].cue;
  roomCounterEl.textContent = EXHIBIT_META[initialHash].index;
}

// ============================================================================
// Pointer Interaction — Smoothly works everywhere AND preserves native DOM selection
// ============================================================================

function getCanvasCoords(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: clientX - rect.left,
    y: clientY - rect.top
  };
}

function isUIControl(target) {
  return Boolean(target && target.closest && target.closest('header, button, a, dialog'));
}

window.addEventListener(
  'pointermove',
  (e) => {
    if (visitDialog.open) return;
    const { x, y } = getCanvasCoords(e.clientX, e.clientY);
    const now = performance.now();
    const dt = Math.max(0.008, (now - (cursor.lastMoveAt || now - 16)) / 1000);
    const dx = cursor.active ? x - cursor.lastX : 0;
    const dy = cursor.active ? y - cursor.lastY : 0;

    const instVx = dx / dt;
    const instVy = dy / dt;
    cursor.vx = cursor.vx * 0.5 + instVx * 0.5;
    cursor.vy = cursor.vy * 0.5 + instVy * 0.5;
    cursor.speed = Math.hypot(cursor.vx, cursor.vy);
    cursor.x = x;
    cursor.y = y;
    cursor.lastX = x;
    cursor.lastY = y;
    cursor.lastMoveAt = now;
    cursor.active = true;

    if (!isPaused) {
      if (activeExhibit === 'flowers') {
        flowersSim.onPointerMove(x, y, cursor.vx, cursor.vy, cursor.speed);
      } else if (activeExhibit === 'fish') {
        fishSim.onPointerMove(x, y, cursor.vx, cursor.vy, cursor.speed);
      }
    }
  },
  { passive: true }
);

window.addEventListener('pointerleave', () => {
  cursor.active = false;
  cursor.speed = 0;
});

window.addEventListener(
  'pointerdown',
  (e) => {
    if (e.button !== 0 || visitDialog.open) {
      pointerDownPos = null;
      return;
    }
    pointerDownOnInteractive = isUIControl(e.target);
    const { x, y } = getCanvasCoords(e.clientX, e.clientY);
    pointerDownPos = { x, y, clientX: e.clientX, clientY: e.clientY };
    cursor.x = x;
    cursor.y = y;
    cursor.active = true;
  },
  { passive: true }
);

window.addEventListener(
  'pointerup',
  (e) => {
    if (!pointerDownPos || pointerDownOnInteractive || visitDialog.open) {
      pointerDownPos = null;
      return;
    }
    // Check click distance so dragging to highlight text never drops food accidentally
    const dist = Math.hypot(e.clientX - pointerDownPos.clientX, e.clientY - pointerDownPos.clientY);
    const { x, y } = getCanvasCoords(e.clientX, e.clientY);
    pointerDownPos = null;
    if (dist > 7 || isUIControl(e.target)) return;

    if (activeExhibit === 'flowers') {
      flowersSim.onClick(x, y);
    } else if (activeExhibit === 'birds') {
      birdsSim.onClick(x, y);
    } else if (activeExhibit === 'fish') {
      fishSim.onClick(x, y);
    }
  },
  { passive: true }
);

// Repaint texture when user drags a native text selection inside the canvas
document.addEventListener('selectionchange', () => {
  if (!supportsNativeHIC) return;
  pendingPaintDirty.add(activeExhibit);
  if (typeof canvas.requestPaint === 'function') canvas.requestPaint();
});

// ============================================================================
// High-DPI ResizeObserver using devicePixelContentBoxSize
// ============================================================================

function handleResize(cssWidth, cssHeight, deviceW, deviceH) {
  cssW = Math.max(1, cssWidth);
  cssH = Math.max(1, cssHeight);
  const wPx = Math.max(1, Math.round(deviceW));
  const hPx = Math.max(1, Math.round(deviceH));
  if (canvas.width !== wPx || canvas.height !== hPx) {
    canvas.width = wPx;
    canvas.height = hPx;
  }
  flowersSim.resize(cssW, cssH);
  birdsSim.resize(cssW, cssH);
  fishSim.resize(cssW, cssH);

  for (const id of EXHIBIT_IDS) {
    pendingPaintDirty.add(id);
    if (domTextures[id]) domTextures[id].lastKey = '';
  }
  syncDrawableGeometry();
  if (supportsNativeHIC && typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
  }
}

const supportsDevicePixelBox =
  typeof ResizeObserverEntry !== 'undefined' &&
  'devicePixelContentBoxSize' in ResizeObserverEntry.prototype;

const resizeObserver = new ResizeObserver(([entry]) => {
  const rect = entry.contentRect;
  const dpc = entry.devicePixelContentBoxSize;
  const dpr = window.devicePixelRatio || 1;
  const dW = dpc && dpc[0] ? dpc[0].inlineSize : Math.round(rect.width * dpr);
  const dH = dpc && dpc[0] ? dpc[0].blockSize : Math.round(rect.height * dpr);
  handleResize(rect.width, rect.height, dW, dH);
});

// ============================================================================
// WebGL2 Drawing Helpers
// ============================================================================

function setPremulBlend() {
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}

function setAdditiveBlend() {
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
}

function drawSprites(data, count, additive = false) {
  if (count <= 0) return;
  const p = programs.sprite;
  gl.useProgram(p);
  gl.bindVertexArray(buffers.spriteVao);

  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.spriteInstBuf);
  const byteSize = count * 11 * 4;
  gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * 11), gl.DYNAMIC_DRAW);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, atlases.botanical);
  gl.uniform1i(gl.getUniformLocation(p, 'u_atlas'), 0);
  gl.uniform2f(gl.getUniformLocation(p, 'u_viewport'), cssW, cssH);

  if (additive) setAdditiveBlend();
  else setPremulBlend();

  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  gl.bindVertexArray(null);
  return byteSize;
}

function drawRibbons(data, count, time) {
  if (count <= 0) return;
  const p = programs.ribbon;
  gl.useProgram(p);
  gl.bindVertexArray(buffers.ribbonVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.ribbonBuf);
  gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * 8), gl.DYNAMIC_DRAW);
  gl.uniform2f(gl.getUniformLocation(p, 'u_viewport'), cssW, cssH);
  gl.uniform1f(gl.getUniformLocation(p, 'u_time'), time);
  setAdditiveBlend();
  gl.drawArrays(gl.TRIANGLES, 0, count);
  gl.bindVertexArray(null);
}

function drawBirds(data, count) {
  if (count <= 0) return;
  const p = programs.bird;
  gl.useProgram(p);
  gl.bindVertexArray(buffers.birdVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.birdBuf);
  gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * 7), gl.DYNAMIC_DRAW);
  gl.uniform2f(gl.getUniformLocation(p, 'u_viewport'), cssW, cssH);
  setPremulBlend();
  gl.drawArrays(gl.TRIANGLES, 0, count);
  gl.bindVertexArray(null);
}

function drawKoiPass(data, count, shadowMode, time) {
  if (count <= 0) return;
  const p = programs.koi;
  gl.useProgram(p);
  gl.bindVertexArray(buffers.koiVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.koiBuf);
  gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * 8), gl.DYNAMIC_DRAW);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, atlases.koi);
  gl.uniform1i(gl.getUniformLocation(p, 'u_koiAtlas'), 0);
  gl.uniform2f(gl.getUniformLocation(p, 'u_viewport'), cssW, cssH);
  gl.uniform1f(gl.getUniformLocation(p, 'u_shadowMode'), shadowMode ? 1.0 : 0.0);
  gl.uniform1f(gl.getUniformLocation(p, 'u_time'), time);
  setPremulBlend();
  gl.drawArrays(gl.TRIANGLES, 0, count);
  gl.bindVertexArray(null);
}

function drawRipples(data, count) {
  if (count <= 0) return;
  const p = programs.ripple;
  gl.useProgram(p);
  gl.bindVertexArray(buffers.ripVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.ripBuf);
  gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * 8), gl.DYNAMIC_DRAW);
  gl.uniform2f(gl.getUniformLocation(p, 'u_viewport'), cssW, cssH);
  setAdditiveBlend();
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  gl.bindVertexArray(null);
}

function drawDomPlane(id, opacity, time, accent) {
  if (!supportsNativeHIC || opacity <= 0.004) return;
  const slot = domTextures[id];
  if (!slot || !slot.uploaded) return;
  const el = panelMap[id];
  const rect = computePanelRect(el);
  const p = programs.dom;
  gl.useProgram(p);
  gl.bindVertexArray(buffers.domVao);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, slot.tex);
  gl.uniform1i(gl.getUniformLocation(p, 'u_domTex'), 0);
  gl.uniform4f(gl.getUniformLocation(p, 'u_rect'), rect.left, rect.top, rect.width, rect.height);
  gl.uniform2f(gl.getUniformLocation(p, 'u_viewport'), cssW, cssH);
  gl.uniform1f(gl.getUniformLocation(p, 'u_opacity'), opacity);
  gl.uniform1i(gl.getUniformLocation(p, 'u_mode'), EXHIBIT_META[id].mode);
  gl.uniform1f(gl.getUniformLocation(p, 'u_time'), time);
  gl.uniform2f(gl.getUniformLocation(p, 'u_cursor'), cursor.x / cssW, cursor.y / cssH);
  gl.uniform1f(gl.getUniformLocation(p, 'u_cursorActive'), cursor.active ? 1.0 : 0.0);
  gl.uniform1f(gl.getUniformLocation(p, 'u_motionScale'), isReducedMotion || isPaused ? 0.0 : 1.0);
  gl.uniform4fv(gl.getUniformLocation(p, 'u_ripples'), fishSim.rippleUniform);
  gl.uniform3f(gl.getUniformLocation(p, 'u_accentColor'), accent[0], accent[1], accent[2]);

  setPremulBlend();
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindVertexArray(null);
}

// ============================================================================
// Render Frame & Native `paint` Event Handler
// ============================================================================

let simTime = 0;
let lastFrameTs = performance.now();

function renderScene(nowTs, isPaintEvent = false) {
  if (!gl || !programs) return;

  gl.viewport(0, 0, canvas.width, canvas.height);

  // Decay pointer speed slowly when idle
  if (nowTs - cursor.lastMoveAt > 120) {
    cursor.speed *= 0.85;
  }

  // Smooth cross-dissolve weights between rooms
  const blendStep = isReducedMotion ? 1.0 : 0.085;
  for (const id of EXHIBIT_IDS) {
    weights[id] += (targetWeights[id] - weights[id]) * blendStep;
    if (Math.abs(targetWeights[id] - weights[id]) < 0.002) {
      weights[id] = targetWeights[id];
    }
  }

  // Upload dirty drawable DOM elements safely inside paint cycle (or bootstrap attempt)
  if (supportsNativeHIC) {
    for (const id of EXHIBIT_IDS) {
      const slot = domTextures[id];
      const changed = pendingChangedElements && pendingChangedElements.has(panelMap[id]);
      if (weights[id] > 0.005 || id === activeExhibit) {
        if (!slot.uploaded || pendingPaintDirty.has(id) || changed) {
          try {
            if (uploadDrawablePanel(id)) {
              pendingPaintDirty.delete(id);
            }
          } catch (_err) {
            if (isPaintEvent === false && typeof canvas.requestPaint === 'function') {
              canvas.requestPaint();
            }
          }
        }
      }
    }
    pendingChangedElements = null;
    syncDrawableGeometry();
  }

  // 1. Draw fullscreen atmospheric exhibit backdrop (and underwater animated caustics!)
  const wF = weights.flowers;
  const wB = weights.birds;
  const wK = weights.fish;

  const bp = programs.backdrop;
  gl.useProgram(bp);
  gl.bindVertexArray(buffers.fsVao);
  gl.uniform2f(gl.getUniformLocation(bp, 'u_res'), canvas.width, canvas.height);
  gl.uniform1f(gl.getUniformLocation(bp, 'u_time'), simTime);
  gl.uniform3f(gl.getUniformLocation(bp, 'u_weights'), wF, wB, wK);
  gl.uniform2f(gl.getUniformLocation(bp, 'u_cursor'), cursor.x / cssW, cursor.y / cssH);
  gl.uniform1f(gl.getUniformLocation(bp, 'u_cursorActive'), cursor.active ? 1.0 : 0.0);
  gl.uniform1f(gl.getUniformLocation(bp, 'u_season'), flowersSim.season);
  gl.uniform4fv(gl.getUniformLocation(bp, 'u_ripples'), fishSim.rippleUniform);
  gl.disable(gl.BLEND);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindVertexArray(null);

  // Pack active simulation vertex buffers
  if (wF > 0.004) flowersSim.packBuffers(wF, simTime);
  if (wB > 0.004) birdsSim.packBuffers(wB, simTime);
  if (wK > 0.004) fishSim.packBuffers(wK, simTime);

  // 2. DEEP BACKGROUND ART LAYERS (gliding BEHIND live HTML-in-Canvas text!)
  if (wF > 0.004) {
    drawSprites(flowersSim.glowData, flowersSim.glowCount, true);
    drawSprites(flowersSim.backData, flowersSim.backCount, false);
  }
  if (wB > 0.004) {
    drawSprites(birdsSim.sparkData, birdsSim.sparkCount, true);
    drawRibbons(birdsSim.ribbonBack, birdsSim.ribbonBackCount, simTime);
    drawBirds(birdsSim.birdBack, birdsSim.birdBackCount);
  }
  if (wK > 0.004) {
    drawKoiPass(fishSim.shadowVerts, fishSim.shadowCount, true, simTime);
    drawSprites(fishSim.spriteBackData, fishSim.spriteBackCount, false);
    drawKoiPass(fishSim.backVerts, fishSim.backCount, false, simTime);
  }

  // 3. LIVE INTERACTIVE HTML-IN-CANVAS MARKETING COPY PLANES (with refraction & light bleed!)
  if (supportsNativeHIC) {
    if (wF > 0.004) drawDomPlane('flowers', wF, simTime, flowersSim.getAccentColor());
    if (wB > 0.004) drawDomPlane('birds', wB, simTime, birdsSim.getAccentColor());
    if (wK > 0.004) drawDomPlane('fish', wK, simTime, fishSim.getAccentColor());
  }

  // 4. FOREGROUND ART LAYERS (literally drifting/soaring/swimming OVER the HTML text!)
  if (wF > 0.004) {
    drawSprites(flowersSim.frontData, flowersSim.frontCount, false);
  }
  if (wB > 0.004) {
    drawRibbons(birdsSim.ribbonFront, birdsSim.ribbonFrontCount, simTime);
    drawBirds(birdsSim.birdFront, birdsSim.birdFrontCount);
  }
  if (wK > 0.004) {
    drawKoiPass(fishSim.frontVerts, fishSim.frontCount, false, simTime);
    drawRipples(fishSim.rippleInst, fishSim.rippleInstCount);
    drawSprites(fishSim.spriteFrontData, fishSim.spriteFrontCount, false);
  }
}

function tick(nowTs) {
  const dt = Math.min(0.05, Math.max(0.001, (nowTs - lastFrameTs) / 1000));
  lastFrameTs = nowTs;

  if (!isPaused) {
    simTime += dt;
    if (weights.flowers > 0.004 || targetWeights.flowers > 0) {
      flowersSim.update(dt, simTime, cursor, isReducedMotion);
    }
    if (weights.birds > 0.004 || targetWeights.birds > 0) {
      birdsSim.update(dt, simTime, cursor, isReducedMotion);
    }
    if (weights.fish > 0.004 || targetWeights.fish > 0) {
      fishSim.update(dt, simTime, cursor, isReducedMotion);
    }
  }

  renderScene(nowTs, false);
  requestAnimationFrame(tick);
}

// Listen for HTML-in-Canvas paint event (fires when DOM styling, focus, hover, or selection changes!)
if (supportsNativeHIC) {
  canvas.addEventListener('paint', (event) => {
    if (event && Array.isArray(event.changedElements) && event.changedElements.length > 0) {
      pendingChangedElements = new Set(event.changedElements);
    } else {
      for (const id of EXHIBIT_IDS) pendingPaintDirty.add(id);
    }
    renderScene(performance.now(), true);
  });
}

// Boot
initWebGL();

const initRect = canvas.getBoundingClientRect();
const initDpr = window.devicePixelRatio || 1;
handleResize(
  initRect.width || window.innerWidth,
  initRect.height || window.innerHeight,
  Math.round((initRect.width || window.innerWidth) * initDpr),
  Math.round((initRect.height || window.innerHeight) * initDpr)
);

resizeObserver.observe(canvas, supportsDevicePixelBox ? { box: 'device-pixel-content-box' } : {});

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    for (const id of EXHIBIT_IDS) pendingPaintDirty.add(id);
    if (supportsNativeHIC && typeof canvas.requestPaint === 'function') {
      canvas.requestPaint();
    }
  });
}

requestAnimationFrame(tick);
