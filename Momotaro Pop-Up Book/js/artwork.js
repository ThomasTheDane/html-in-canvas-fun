import * as THREE from '../vendor/three.module.min.js';

/**
 * High-DPI woodblock & washi-paper artwork generator for Momotarō Pop-Up Book.
 * Every cutout sprite includes subtle handmade fiber grain, sumi-ink contour brushwork,
 * mineral watercolor shading, and a crisp ivory die-cut cardstock halo border.
 */

const INK = '#241712';
const CREAM = '#f6eedb';
const BORDER_RIM = 'rgba(104, 78, 52, 0.55)';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas, { repeat = false, srgb = true, flipY = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.flipY = flipY;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random helper so fiber grain looks organic and consistent
function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function addPaperFiberGrain(ctx, w, h, alpha = 0.045, seed = 101) {
  const rand = seededRng(seed);
  ctx.save();
  ctx.lineWidth = 1;
  const count = Math.floor((w * h) / 480);
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 2 + rand() * 8;
    const ang = rand() * Math.PI * 2;
    ctx.strokeStyle =
      rand() > 0.45
        ? `rgba(105, 82, 54, ${alpha * (0.4 + rand() * 0.9)})`
        : `rgba(255, 250, 240, ${alpha * 1.4})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Adds a thin realistic die-cut off-white paper card border around the painted opaque alpha shape.
 * Produces the signature layered laser-cut pop-up book aesthetic.
 */
function addDieCutBorder(srcCanvas, borderPx = 9) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');

  // Step 1: Soft dilated silhouette filled with warm deckled ivory cardstock
  const mask = makeCanvas(w, h);
  const mctx = mask.getContext('2d');
  mctx.drawImage(srcCanvas, 0, 0);
  mctx.globalCompositeOperation = 'source-in';
  mctx.fillStyle = CREAM;
  mctx.fillRect(0, 0, w, h);

  const rim = makeCanvas(w, h);
  const rctx = rim.getContext('2d');
  rctx.drawImage(srcCanvas, 0, 0);
  rctx.globalCompositeOperation = 'source-in';
  rctx.fillStyle = '#92795a';
  rctx.fillRect(0, 0, w, h);

  const steps = 16;
  const rimR = borderPx + 2.2;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    ctx.drawImage(rim, Math.cos(a) * rimR, Math.sin(a) * rimR);
  }
  for (let r = borderPx; r >= Math.max(2, borderPx * 0.45); r -= Math.max(2.5, borderPx * 0.35)) {
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      ctx.drawImage(mask, Math.cos(a) * r, Math.sin(a) * r);
    }
  }
  ctx.drawImage(srcCanvas, 0, 0);
  return out;
}

function drawGoldFlecks(ctx, w, h, count = 24, seed = 77) {
  const rand = seededRng(seed);
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const s = 1.5 + rand() * 4.5;
    ctx.translate(x, y);
    ctx.rotate(rand() * Math.PI);
    ctx.fillStyle = `rgba(208, 166, 74, ${0.22 + rand() * 0.42})`;
    ctx.fillRect(-s * 0.5, -s * 0.35, s, s * 0.7);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  ctx.restore();
}

function drawSakuraFlower(ctx, x, y, r, color = '#f6b8c0', center = '#b93f4b') {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-r * 0.46, -r * 0.4, -r * 0.36, -r * 0.96, -r * 0.08, -r);
    ctx.lineTo(0, -r * 0.8);
    ctx.lineTo(r * 0.08, -r);
    ctx.bezierCurveTo(r * 0.36, -r * 0.96, r * 0.46, -r * 0.4, 0, 0);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(138, 60, 68, 0.55)';
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.19, 0, Math.PI * 2);
  ctx.fillStyle = center;
  ctx.fill();
  ctx.restore();
}

function drawSeigaihaPattern(ctx, w, h, r, stroke, fillA, fillB) {
  ctx.save();
  const rows = Math.ceil(h / (r * 0.45)) + 2;
  const cols = Math.ceil(w / (r * 1.9)) + 2;
  for (let row = 0; row < rows; row++) {
    const cy = row * r * 0.48;
    const offset = row % 2 === 0 ? 0 : r;
    for (let col = -1; col < cols; col++) {
      const cx = col * r * 2 + offset;
      for (let ring = 3; ring >= 1; ring--) {
        const rad = (ring / 3) * r;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, Math.PI, 0, false);
        ctx.arc(cx, cy, rad, 0, Math.PI, false);
        ctx.fillStyle = ring % 2 === 0 ? fillA : fillB;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// ============================================================================
// BOOK & STUDIO TABLETOP TEXTURES
// ============================================================================

export function makeDeskTexture() {
  const c = makeCanvas(1024, 1024);
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 1024, 1024);
  bg.addColorStop(0, '#ddd0bc');
  bg.addColorStop(0.45, '#d1c0a7');
  bg.addColorStop(1, '#c3b095');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 1024);

  // Fine pale hinoki / cypress plank grain lines
  const rand = seededRng(42);
  for (let p = 0; p < 6; p++) {
    const y0 = Math.floor((p * 1024) / 6);
    ctx.fillStyle = `rgba(110, 82, 54, ${0.025 + rand() * 0.035})`;
    ctx.fillRect(0, y0, 1024, 170);
    ctx.strokeStyle = 'rgba(92, 69, 44, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.lineTo(1024, y0);
    ctx.stroke();

    for (let g = 0; g < 26; g++) {
      const gy = y0 + rand() * 168;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      const amp = 1.5 + rand() * 6;
      const freq = 0.004 + rand() * 0.009;
      const ph = rand() * 10;
      for (let x = 0; x <= 1024; x += 24) {
        ctx.lineTo(x, gy + Math.sin(x * freq + ph) * amp);
      }
      ctx.strokeStyle = `rgba(112, 86, 56, ${0.04 + rand() * 0.08})`;
      ctx.lineWidth = 0.9 + rand() * 1.6;
      ctx.stroke();
    }
  }
  addPaperFiberGrain(ctx, 1024, 1024, 0.025, 202);
  return toTexture(c, { repeat: true });
}

export function makeCoverClothTexture() {
  const c = makeCanvas(512, 640);
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 512, 640);
  grad.addColorStop(0, '#962920');
  grad.addColorStop(0.5, '#842018');
  grad.addColorStop(1, '#6d1812');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 640);

  // Cross-woven linen fibers
  ctx.fillStyle = 'rgba(255, 232, 204, 0.055)';
  for (let y = 0; y < 640; y += 4) ctx.fillRect(0, y, 512, 1);
  ctx.fillStyle = 'rgba(28, 6, 4, 0.08)';
  for (let x = 0; x < 512; x += 4) ctx.fillRect(x, 0, 1, 640);

  // Subtle dark indigo-gold traditional woven edge borders
  ctx.strokeStyle = '#c89e47';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 476, 604);
  ctx.strokeStyle = 'rgba(232, 198, 120, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(27, 27, 458, 586);

  // Fine blind-tooled asanoha diamonds on outer margin
  ctx.strokeStyle = 'rgba(232, 188, 98, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 512; x += 36) {
    for (let y = 0; y <= 640; y += 36) {
      ctx.beginPath();
      ctx.moveTo(x, y - 18);
      ctx.lineTo(x + 18, y);
      ctx.lineTo(x, y + 18);
      ctx.lineTo(x - 18, y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Spine vertical silk stitching band near left side
  ctx.fillStyle = '#1f3247';
  ctx.fillRect(0, 0, 42, 640);
  ctx.strokeStyle = '#d3aa52';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(42, 0);
  ctx.lineTo(42, 640);
  ctx.stroke();

  // Traditional Japanese four-hole stabbing cord binding marks
  const knots = [90, 235, 405, 550];
  knots.forEach((ky) => {
    ctx.strokeStyle = '#ead29c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, ky);
    ctx.lineTo(28, ky);
    ctx.stroke();
    ctx.fillStyle = '#2d1c16';
    ctx.beginPath();
    ctx.arc(28, ky, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Indigo wrapped corner guards
  ctx.fillStyle = '#1f3247';
  const cc = 58;
  ctx.beginPath();
  ctx.moveTo(512 - cc, 0); ctx.lineTo(512, 0); ctx.lineTo(512, cc); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(512 - cc, 640); ctx.lineTo(512, 640); ctx.lineTo(512, 640 - cc); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#d2aa52';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(512 - cc, 0); ctx.lineTo(512, cc);
  ctx.moveTo(512 - cc, 640); ctx.lineTo(512, 640 - cc);
  ctx.stroke();

  drawGoldFlecks(ctx, 512, 640, 32, 311);
  return toTexture(c);
}

export function makeClothBumpTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const v = (x + y) % 4 === 0 ? 158 : 102;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  return toTexture(c, { repeat: true, srgb: false });
}

export function makePaperBumpTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const rand = seededRng(505);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = 105 + Math.floor(rand() * 48);
    ctx.strokeStyle = `rgb(${v},${v},${v})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 14, y + (rand() - 0.5) * 14);
    ctx.stroke();
  }
  return toTexture(c, { repeat: true, srgb: false });
}

export function makePageEdgeTexture() {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#eadec5';
  ctx.fillRect(0, 0, 256, 128);
  const rand = seededRng(909);
  for (let y = 0; y < 128; y += 3) {
    const shade = 212 + Math.floor(rand() * 30);
    ctx.fillStyle = `rgb(${shade}, ${shade - 13}, ${shade - 32})`;
    ctx.fillRect(0, y, 256, 2);
  }
  return toTexture(c, { repeat: true });
}

export function makeEndpaperTexture() {
  const c = makeCanvas(512, 640);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b354f';
  ctx.fillRect(0, 0, 512, 640);
  drawSeigaihaPattern(ctx, 512, 640, 34, 'rgba(222, 189, 114, 0.55)', '#1f3d5a', '#162d44');
  return toTexture(c);
}

/**
 * Generates the painted upper scenic cardstock backdrop for each of the 5 spreads
 * (`left` and `right` sides). The bottom 48% blends smoothly into warm unprinted washi paper
 * framing the inlaid live HTML-in-Canvas story card plaque.
 */
export function makeSpreadBackdrop(spreadIndex, side) {
  const c = makeCanvas(640, 768);
  const ctx = c.getContext('2d');
  const isLeft = side === 'left';

  // Cream washi base
  ctx.fillStyle = '#f5eddc';
  ctx.fillRect(0, 0, 640, 768);

  const skyH = 420;
  let g;
  if (spreadIndex === 1) {
    // Spread 1: Spring peach blossom morning riverbank
    g = ctx.createLinearGradient(0, 0, 0, skyH);
    g.addColorStop(0, '#f5d9cf');
    g.addColorStop(0.55, '#f6eedb');
    g.addColorStop(0.74, '#cfe2d9');
    g.addColorStop(1, '#ede4d0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, skyH);

    // Subtle mossy grass hill silhouette
    ctx.fillStyle = '#bccdb0';
    ctx.beginPath();
    ctx.moveTo(0, 305);
    ctx.quadraticCurveTo(isLeft ? 210 : 410, 210, 640, 290);
    ctx.lineTo(640, 405);
    ctx.lineTo(0, 405);
    ctx.closePath();
    ctx.fill();

    // Winding turquoise stream channel band under the upper pop-up peach
    const rg = ctx.createLinearGradient(0, 285, 0, 405);
    rg.addColorStop(0, '#5596a3');
    rg.addColorStop(0.5, '#72b0ba');
    rg.addColorStop(1, '#cfe1d9');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(0, isLeft ? 345 : 300);
    ctx.bezierCurveTo(220, isLeft ? 320 : 285, 420, isLeft ? 290 : 350, 640, isLeft ? 300 : 340);
    ctx.lineTo(640, 398);
    ctx.lineTo(0, 398);
    ctx.closePath();
    ctx.fill();

    // Flowing ink water ripple lines
    ctx.strokeStyle = 'rgba(255, 250, 238, 0.72)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) {
      const ry = 318 + i * 11;
      ctx.beginPath();
      ctx.moveTo(40 + i * 25, ry);
      ctx.quadraticCurveTo(320, ry + Math.sin(i * 1.4) * 9, 595 - i * 16, ry - 4);
      ctx.stroke();
    }

    // Distant floating peach glow sun
    if (isLeft) {
      const sun = ctx.createRadialGradient(480, 120, 10, 480, 120, 140);
      sun.addColorStop(0, 'rgba(232, 134, 118, 0.35)');
      sun.addColorStop(1, 'rgba(232, 134, 118, 0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, 640, 300);
    }
  } else if (spreadIndex === 2) {
    // Spread 2: Sunny mountain pine highland road
    g = ctx.createLinearGradient(0, 0, 0, skyH);
    g.addColorStop(0, '#c8dde6');
    g.addColorStop(0.55, '#f4ebd5');
    g.addColorStop(1, '#e8dfc9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, skyH);

    // Golden rising haze & stylized ridge clouds
    ctx.fillStyle = 'rgba(218, 179, 98, 0.25)';
    ctx.beginPath();
    ctx.roundRect(isLeft ? 90 : 40, 62, 420, 38, 19);
    ctx.fill();

    // Rolling pine meadow slope
    ctx.fillStyle = '#9bb28f';
    ctx.beginPath();
    ctx.moveTo(0, 290);
    ctx.quadraticCurveTo(320, 240, 640, 286);
    ctx.lineTo(640, 400);
    ctx.lineTo(0, 400);
    ctx.closePath();
    ctx.fill();

    // Winding gravel shrine footpath (with golden stepping stones!)
    ctx.fillStyle = '#dfd0b4';
    ctx.beginPath();
    ctx.moveTo(0, 342);
    ctx.bezierCurveTo(220, 308, 420, 314, 640, 342);
    ctx.lineTo(640, 402);
    ctx.lineTo(0, 402);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(130, 106, 74, 0.45)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, 366);
    ctx.lineTo(620, 366);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (spreadIndex === 3) {
    // Spread 3: Ukiyo-e midnight indigo storm sea
    g = ctx.createLinearGradient(0, 0, 0, skyH);
    g.addColorStop(0, '#13273e');
    g.addColorStop(0.55, '#254a6d');
    g.addColorStop(0.82, '#3a6989');
    g.addColorStop(1, '#dce3e4');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, skyH);

    // Subtle twinkling woodblock stars in night sky
    const rand = seededRng(isLeft ? 301 : 302);
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = `rgba(255, 245, 210, ${0.25 + rand() * 0.6})`;
      ctx.beginPath();
      ctx.arc(rand() * 640, rand() * 240, 0.8 + rand() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle swirling seigaiha sea crest bands along lower shore
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.rect(0, 265, 640, 140);
    ctx.clip();
    drawSeigaihaPattern(ctx, 640, 410, 26, '#e6eef2', '#1f4260', '#2b597c');
    ctx.restore();

    // Soft pale parchment background for lower inlay border
    ctx.fillStyle = '#e7ecec';
    ctx.fillRect(0, 400, 640, 368);
  } else if (spreadIndex === 4) {
    // Spread 4: Twilight crimson-amber dusk sky behind Onigashima fortress
    g = ctx.createLinearGradient(0, 0, 0, skyH);
    g.addColorStop(0, '#3a1f28');
    g.addColorStop(0.45, '#8c3528');
    g.addColorStop(0.78, '#d48252');
    g.addColorStop(1, '#ebdcc9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, skyH);

    // Stylized floating thunder-storm clouds
    ctx.fillStyle = 'rgba(244, 198, 126, 0.22)';
    ctx.fillRect(40, 88, 560, 14);
    ctx.fillRect(100, 118, 440, 10);

    // Flagstone basalt rampart courtyard flooring
    ctx.fillStyle = '#5f534c';
    ctx.fillRect(0, 305, 640, 96);
    ctx.strokeStyle = 'rgba(30, 22, 18, 0.35)';
    ctx.lineWidth = 2;
    for (let y = 320; y < 400; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y); ctx.lineTo(640, y); ctx.stroke();
      for (let x = ((y / 26) % 2) * 44; x < 640; x += 88) {
        ctx.beginPath();
        ctx.moveTo(x, y); ctx.lineTo(x, y + 26); ctx.stroke();
      }
    }
    ctx.fillStyle = '#f2e4d1';
    ctx.fillRect(0, 401, 640, 367);
  } else {
    // Spread 5: Radiant golden lantern return & sakura finale
    g = ctx.createLinearGradient(0, 0, 0, skyH);
    g.addColorStop(0, '#f3d1a2');
    g.addColorStop(0.5, '#fae7c8');
    g.addColorStop(1, '#f3e7cb');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, skyH);

    // Decorative sunrise gold burst lines fanning from the spine gutter
    ctx.save();
    const ox = isLeft ? 640 : 0;
    const oy = 310;
    for (let i = 0; i < 16; i++) {
      const a0 = -Math.PI + (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.arc(ox, oy, 700, a0, a0 + 0.11);
      ctx.closePath();
      ctx.fillStyle = 'rgba(218, 168, 66, 0.12)';
      ctx.fill();
    }
    ctx.restore();

    // Village plank promenade deck
    ctx.fillStyle = '#d2c09d';
    ctx.fillRect(0, 315, 640, 86);
    ctx.fillStyle = '#f5ead2';
    ctx.fillRect(0, 401, 640, 367);
  }

  // Soft fold-gutter ambient shading
  const gutter = ctx.createLinearGradient(
    isLeft ? 640 : 0, 0,
    isLeft ? 540 : 100, 0
  );
  gutter.addColorStop(0, 'rgba(54, 34, 16, 0.28)');
  gutter.addColorStop(0.45, 'rgba(54, 34, 16, 0.08)');
  gutter.addColorStop(1, 'rgba(54, 34, 16, 0)');
  ctx.fillStyle = gutter;
  ctx.fillRect(0, 0, 640, 768);

  // Ornamental thin woodblock page rule frame
  ctx.strokeStyle = 'rgba(138, 108, 68, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 600, 728);

  // Tiny subtle embossed slot crease line separating scenic band from lower HTML plaque
  ctx.strokeStyle = 'rgba(98, 72, 42, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(26, 402);
  ctx.lineTo(614, 402);
  ctx.stroke();

  addPaperFiberGrain(ctx, 640, 768, 0.032, spreadIndex * 53 + (isLeft ? 1 : 2));
  drawGoldFlecks(ctx, 640, 400, spreadIndex === 5 ? 46 : 18, spreadIndex * 91 + (isLeft ? 3 : 7));

  return toTexture(c);
}

// ============================================================================
// PULL-TABS, EDGE INDEX TABS & BACKSIDE CARDSTOCK
// ============================================================================

export function makePullTabTexture(label, arrow = '▸', color = '#9c2c22', subKanji = '引') {
  const c = makeCanvas(320, 120);
  const ctx = c.getContext('2d');

  // Cream heavy cardstock strip with scalloped thumb pull tip
  ctx.fillStyle = '#f3e7ce';
  ctx.beginPath();
  ctx.roundRect(4, 14, 308, 92, 46);
  ctx.fill();

  // Inner embossed stitch rim
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(12, 22, 292, 76, 38);
  ctx.stroke();

  // Colored decorative handle ribbon cap on right
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(22, 30, 272, 60, 30);
  ctx.fill();

  // Brass finger-pull eyelet grommet
  const gx = arrow === '◂' ? 46 : 268;
  ctx.fillStyle = '#d3aa4e';
  ctx.beginPath();
  ctx.arc(gx, 60, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5c4218';
  ctx.beginPath();
  ctx.arc(gx, 60, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fff9ee';
  ctx.font = '700 22px "Hiragino Sans", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const textX = arrow === '◂' ? 168 : 144;
  ctx.fillText(arrow === '◂' ? `${arrow} ${label}` : `${label} ${arrow}`, textX, 52);

  ctx.fillStyle = 'rgba(255, 240, 200, 0.85)';
  ctx.font = '600 13px "Hiragino Sans", sans-serif';
  ctx.fillText(`PULL TAB · ${subKanji}`, textX, 74);

  return toTexture(c);
}

export function makeEdgeIndexTabTexture(kanji, numLabel, accent = '#96261d', flipped = false) {
  const c = makeCanvas(140, 180);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath();
  ctx.roundRect(0, 6, 132, 168, [4, 24, 24, 4]);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 14, 120, 152);

  ctx.fillStyle = accent;
  ctx.fillRect(102, 14, 24, 152);

  ctx.save();
  ctx.translate(56, 90);
  if (flipped) {
    // BoxGeometry -Y face flips Z/V; rotating leaf by PI flips X back right-to-left
    ctx.rotate(Math.PI);
  }
  ctx.fillStyle = accent;
  ctx.font = '700 40px "Hiragino Mincho ProN", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kanji, 0, -14);
  ctx.fillStyle = '#4c382a';
  ctx.font = '700 17px -apple-system, sans-serif';
  ctx.fillText(numLabel, 0, 42);
  ctx.restore();
  return toTexture(c);
}

export function makeCardBackTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#efe5cf';
  ctx.fillRect(0, 0, 256, 256);
  addPaperFiberGrain(ctx, 256, 256, 0.055, 811);
  return toTexture(c, { repeat: true });
}

// ============================================================================
// DYNAMIC PERSONALIZED TEXTURES (Hero Banner & Ship Sail)
// ============================================================================

export function createDynamicBannerTexture(heroName = 'Momotarō', kanji = '勇') {
  const c = makeCanvas(256, 512);
  const tex = toTexture(c);
  const redraw = (name, charmKanji) => {
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 512);

    // Bamboo cloth banner backdrop
    ctx.fillStyle = '#faf3e1';
    ctx.beginPath();
    ctx.roundRect(26, 26, 204, 452, 8);
    ctx.fill();
    ctx.strokeStyle = '#96261d';
    ctx.lineWidth = 8;
    ctx.strokeRect(36, 38, 184, 428);

    // Top bamboo sleeve
    ctx.fillStyle = '#735733';
    ctx.fillRect(12, 16, 232, 22);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 16, 232, 22);

    // Crimson peach emblem at top
    ctx.fillStyle = '#e27470';
    ctx.beginPath();
    ctx.moveTo(128, 72);
    ctx.bezierCurveTo(180, 96, 182, 162, 128, 178);
    ctx.bezierCurveTo(74, 162, 76, 96, 128, 72);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Leaves around crest
    ctx.fillStyle = '#3f6e49';
    ctx.beginPath();
    ctx.ellipse(98, 174, 24, 11, -0.35, 0, Math.PI * 2);
    ctx.ellipse(158, 174, 24, 11, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Hanko charm medallion
    ctx.fillStyle = '#96261d';
    ctx.fillRect(92, 204, 72, 72);
    ctx.strokeStyle = '#faf3e1';
    ctx.lineWidth = 3;
    ctx.strokeRect(98, 210, 60, 60);
    ctx.fillStyle = '#faf3e1';
    ctx.font = '700 42px "Hiragino Mincho ProN", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(charmKanji || '勇', 128, 241);

    // Vertical stylized Japanese-First legend: 日本一
    ctx.fillStyle = INK;
    ctx.font = '700 22px "Hiragino Mincho ProN", serif';
    ctx.fillText('日 本 一', 128, 310);

    // User's live Hero Name inscribed clearly across banner scroll!
    const clean = (name || 'Momotarō').slice(0, 18);
    ctx.fillStyle = '#8b2119';
    const fontSize = clean.length > 12 ? 22 : clean.length > 8 ? 27 : 33;
    ctx.font = `700 ${fontSize}px Georgia, serif`;
    ctx.fillText(clean, 128, 372, 168);

    ctx.strokeStyle = '#c49b44';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 412); ctx.lineTo(192, 412);
    ctx.stroke();

    // Decorative bottom notches
    ctx.fillStyle = '#96261d';
    ctx.fillRect(54, 428, 148, 22);

    addPaperFiberGrain(ctx, 256, 512, 0.03, 19);
    tex.needsUpdate = true;
  };
  redraw(heroName, kanji);
  return { texture: tex, redraw };
}

export function createDynamicSailTexture(shipName = 'Peach Wave', heroName = 'Momotarō') {
  const c = makeCanvas(512, 512);
  const tex = toTexture(c);
  const redraw = (vessel, hero) => {
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    // Stitched rectangular Edo ship sail panel covering full plane edges (no transparent black corners)
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#fcf6e8');
    grad.addColorStop(0.55, '#f2e6cb');
    grad.addColorStop(1, '#e1d2b1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, 500, 500);

    // Horizontal stitched cloth pleats
    ctx.strokeStyle = 'rgba(72, 54, 34, 0.22)';
    ctx.lineWidth = 3;
    for (let y = 104; y < 440; y += 64) {
      ctx.beginPath();
      ctx.moveTo(14, y); ctx.lineTo(498, y);
      ctx.stroke();
    }

    // Bold crimson crest bars
    ctx.fillStyle = '#9b2920';
    ctx.fillRect(14, 32, 484, 30);
    ctx.fillRect(14, 448, 484, 30);

    // Giant woodblock peach emblem in middle of sail
    ctx.fillStyle = '#e77e78';
    ctx.beginPath();
    ctx.moveTo(256, 118);
    ctx.bezierCurveTo(334, 146, 336, 254, 256, 276);
    ctx.bezierCurveTo(176, 254, 178, 146, 256, 118);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.stroke();
    // Glowing blush highlight inside peach
    ctx.fillStyle = 'rgba(255, 240, 224, 0.52)';
    ctx.beginPath();
    ctx.ellipse(234, 186, 20, 34, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#366842';
    ctx.beginPath();
    ctx.ellipse(216, 274, 34, 14, -0.35, 0, Math.PI * 2);
    ctx.ellipse(296, 274, 34, 14, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Live user vessel name boldly emblazoned across sail!
    const cleanShip = (vessel || 'Peach Wave').slice(0, 18);
    ctx.fillStyle = '#19324d';
    const sz = cleanShip.length > 13 ? 34 : 44;
    ctx.font = `700 ${sz}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanShip, 256, 340, 380);

    const cleanHero = (hero || 'Momotarō').slice(0, 18);
    ctx.fillStyle = '#96261d';
    ctx.font = '700 22px "Hiragino Sans", sans-serif';
    ctx.fillText(`CAPT. ${cleanHero.toUpperCase()}`, 256, 388, 370);

    addPaperFiberGrain(ctx, 512, 512, 0.035, 314);
    tex.needsUpdate = true;
  };
  redraw(shipName, heroName);
  return { texture: tex, redraw };
}

// ============================================================================
// SPREAD 1: THE GIANT PEACH ON THE RIVER CUTOUTS
// ============================================================================

export function makeRiverWaveTexture(variant = 0) {
  const w = 768, h = 220;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const palettes = [
    ['#2a6277', '#5596a8', '#e9f2f0'],
    ['#36768a', '#6eb2bd', '#f4f8f5'],
    ['#1d4b62', '#3f7e91', '#e0ecec']
  ];
  const [dark, mid, foam] = palettes[variant % 3];

  ctx.beginPath();
  ctx.moveTo(20, h - 14);
  for (let x = 20; x <= w - 20; x += 12) {
    const t = (x - 20) / (w - 40);
    const swell =
      Math.sin(t * Math.PI * (3 + variant) + variant * 1.1) * 34 +
      Math.sin(t * Math.PI * 9) * 9;
    const y = 92 - swell * 0.72;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w - 20, h - 14);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, 40, 0, h - 14);
  grad.addColorStop(0, mid);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Rolling white woodblock foam curls along crest
  ctx.fillStyle = foam;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 4 + variant; i++) {
    const cx = 100 + i * ((w - 200) / (3 + variant));
    const t = (cx - 20) / (w - 40);
    const cy = 92 - (Math.sin(t * Math.PI * (3 + variant) + variant * 1.1) * 34) * 0.72;
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 18, Math.PI * 0.9, Math.PI * 2.1);
    ctx.arc(cx - 18, cy + 10, 12, Math.PI, Math.PI * 2);
    ctx.arc(cx + 18, cy + 10, 11, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Internal fine white current sweep marks
  ctx.strokeStyle = 'rgba(255, 252, 240, 0.55)';
  ctx.lineWidth = 3;
  for (let row = 0; row < 2; row++) {
    ctx.beginPath();
    for (let x = 50; x < w - 50; x += 24) {
      const y = 140 + row * 28 + Math.sin(x * 0.03 + row) * 10;
      if (x === 50) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  return toTexture(addDieCutBorder(c, 7));
}

export function makePeachHalfTexture(side = 'left') {
  const c = makeCanvas(440, 500);
  const ctx = c.getContext('2d');
  const isLeft = side === 'left';

  ctx.save();
  if (!isLeft) {
    ctx.translate(440, 0);
    ctx.scale(-1, 1);
  }

  // Green scalloped leaf resting below base of peach half
  ctx.fillStyle = '#407549';
  ctx.beginPath();
  ctx.moveTo(410, 420);
  ctx.quadraticCurveTo(220, 470, 56, 395);
  ctx.quadraticCurveTo(185, 345, 360, 385);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Inner pale leaf vein
  ctx.strokeStyle = '#97c18c';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(95, 400); ctx.quadraticCurveTo(230, 412, 375, 408);
  ctx.stroke();

  // Plump rounded half-peach body clipped neatly along right split edge x = 408
  ctx.beginPath();
  ctx.moveTo(408, 42);
  ctx.bezierCurveTo(190, 92, 54, 212, 80, 336);
  ctx.bezierCurveTo(100, 418, 250, 456, 408, 434);
  // Subtle undulating woodblock split fracture seam along inner crease
  ctx.lineTo(392, 355);
  ctx.lineTo(412, 275);
  ctx.lineTo(394, 195);
  ctx.lineTo(410, 118);
  ctx.closePath();

  const pGrad = ctx.createRadialGradient(210, 200, 26, 260, 260, 260);
  pGrad.addColorStop(0, '#fde5db');
  pGrad.addColorStop(0.35, '#f6b1ac');
  pGrad.addColorStop(0.75, '#e57c7f');
  pGrad.addColorStop(1, '#c85057');
  ctx.fillStyle = pGrad;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.5;
  ctx.stroke();

  // Luminous golden cream split interior edge highlight showing ripe thickness
  ctx.strokeStyle = '#fbe3a4';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(400, 60);
  ctx.lineTo(395, 118);
  ctx.lineTo(384, 195);
  ctx.lineTo(398, 275);
  ctx.lineTo(382, 355);
  ctx.lineTo(398, 422);
  ctx.stroke();

  // Soft painter highlight blush streak
  ctx.fillStyle = 'rgba(255, 248, 240, 0.42)';
  ctx.beginPath();
  ctx.ellipse(200, 210, 42, 86, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Gold fleck sparkles baked onto shell
  ctx.fillStyle = 'rgba(244, 204, 108, 0.65)';
  [[290, 140], [160, 275], [275, 315], [315, 225]].forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
  return toTexture(addDieCutBorder(c, 9));
}

export function makeBabyMomotaroTexture() {
  const c = makeCanvas(380, 460);
  const ctx = c.getContext('2d');

  // Radiant golden paper sunburst halo framing baby Momotarō
  ctx.save();
  ctx.translate(190, 220);
  for (let i = 0; i < 12; i++) {
    ctx.rotate((Math.PI * 2) / 12);
    ctx.beginPath();
    ctx.moveTo(0, -40);
    ctx.lineTo(-18, -172);
    ctx.lineTo(0, -188);
    ctx.lineTo(18, -172);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#f4cd6b' : '#fae4a5';
    ctx.fill();
  }
  ctx.restore();

  // Inner circular golden cushion glow
  ctx.fillStyle = '#fff5d1';
  ctx.beginPath();
  ctx.arc(190, 226, 128, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c99c3c';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Plump arms raised joyfully
  ctx.fillStyle = '#f6d2b8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  // Left waving hand
  ctx.beginPath();
  ctx.ellipse(106, 240, 24, 38, -0.7, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  // Right hand waving wooden den-den drum rattle
  ctx.beginPath();
  ctx.ellipse(274, 232, 24, 38, 0.7, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Tiny crimson den-den daiko rattle held in right hand
  ctx.strokeStyle = '#6c492c';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(295, 226); ctx.lineTo(314, 152); ctx.stroke();
  ctx.fillStyle = '#be3a2e';
  ctx.beginPath(); ctx.arc(316, 146, 26, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.fillStyle = '#faf0d6';
  ctx.beginPath(); ctx.arc(316, 146, 15, 0, Math.PI * 2); ctx.fill();

  // Cute round torso & seated thighs
  ctx.fillStyle = '#f6d2b8';
  ctx.beginPath();
  ctx.ellipse(190, 315, 72, 74, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Iconic bright crimson baby harakake diamond bib apron with kanji 桃
  ctx.fillStyle = '#be3328';
  ctx.beginPath();
  ctx.moveTo(190, 250);
  ctx.lineTo(256, 304);
  ctx.lineTo(240, 388);
  ctx.lineTo(140, 388);
  ctx.lineTo(124, 304);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#f2cc6c';
  ctx.lineWidth = 3;
  ctx.strokeRect(156, 294, 68, 68);
  ctx.fillStyle = '#fff5cf';
  ctx.font = '700 44px "Hiragino Mincho ProN", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('桃', 190, 329);

  // Adorable round face
  ctx.fillStyle = '#fae0c8';
  ctx.beginPath();
  ctx.arc(190, 186, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.stroke();

  // Classic cropped black kappa/bob hairstyle + topknot
  ctx.fillStyle = '#211917';
  ctx.beginPath();
  ctx.arc(190, 174, 69, Math.PI * 0.94, Math.PI * 2.06);
  ctx.lineTo(245, 168);
  ctx.quadraticCurveTo(222, 155, 190, 154);
  ctx.quadraticCurveTo(158, 155, 135, 168);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(190, 108, 17, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  // Red headband tie around little topknot
  ctx.fillStyle = '#c4352a';
  ctx.fillRect(172, 118, 36, 9);

  // Rosy peach cheeks & gleaming smiling eyes
  ctx.fillStyle = 'rgba(232, 104, 102, 0.45)';
  ctx.beginPath();
  ctx.ellipse(150, 206, 16, 10, 0, 0, Math.PI * 2);
  ctx.ellipse(230, 206, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(164, 188, 10, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(216, 188, 10, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  ctx.fillStyle = '#d45a55';
  ctx.beginPath();
  ctx.arc(190, 212, 13, 0, Math.PI);
  ctx.fill(); ctx.stroke();

  return toTexture(addDieCutBorder(c, 8));
}

export function makeBambooGroveTexture(side = 'left') {
  const c = makeCanvas(340, 540);
  const ctx = c.getContext('2d');
  if (side === 'right') {
    ctx.translate(340, 0);
    ctx.scale(-1, 1);
  }

  const stalks = [
    { x: 96, lean: -14, w: 26, h: 490, col: '#4a7a4f' },
    { x: 160, lean: 24, w: 22, h: 460, col: '#35613c' },
    { x: 220, lean: 40, w: 18, h: 390, col: '#5a8b5d' }
  ];

  stalks.forEach((st) => {
    const segs = 6;
    const baseY = 515;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const y0 = baseY - t0 * st.h;
      const y1 = baseY - t1 * st.h;
      const x0 = st.x + t0 * st.lean;
      const x1 = st.x + t1 * st.lean;
      ctx.fillStyle = st.col;
      ctx.beginPath();
      ctx.moveTo(x0 - st.w * 0.5, y0);
      ctx.lineTo(x1 - st.w * 0.44, y1);
      ctx.lineTo(x1 + st.w * 0.44, y1);
      ctx.lineTo(x0 + st.w * 0.5, y0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Bamboo joint ring collar
      ctx.strokeStyle = '#97bf82';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x1 - st.w * 0.56, y1);
      ctx.lineTo(x1 + st.w * 0.56, y1);
      ctx.stroke();
    }
  });

  // Crisp arching lanceolate bamboo leaf tufts
  const drawLeaf = (x, y, ang, len, col) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.45, -14, len, 0);
    ctx.quadraticCurveTo(len * 0.45, 14, 0, 0);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  };

  const clusters = [
    [95, 120, -0.3], [100, 210, 0.35], [168, 92, 0.2],
    [172, 185, -0.45], [234, 155, 0.3], [220, 265, -0.25]
  ];
  clusters.forEach(([x, y, dir]) => {
    for (let k = -2; k <= 2; k++) {
      drawLeaf(x, y, dir + k * 0.42, 64 + (Math.abs(k) % 2) * 18, k % 2 === 0 ? '#3f7245' : '#65965c');
    }
  });

  return toTexture(addDieCutBorder(c, 7));
}

export function makeSakuraBranchTexture(flip = false) {
  const c = makeCanvas(460, 320);
  const ctx = c.getContext('2d');
  if (flip) {
    ctx.translate(460, 0);
    ctx.scale(-1, 1);
  }
  // Curved dark plum timber bough
  ctx.strokeStyle = '#4e352a';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(22, 240);
  ctx.bezierCurveTo(130, 195, 220, 120, 415, 115);
  ctx.stroke();
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(160, 185); ctx.quadraticCurveTo(225, 215, 285, 210);
  ctx.moveTo(240, 130); ctx.quadraticCurveTo(295, 76, 365, 65);
  ctx.stroke();

  const pts = [
    [96, 198, 28], [148, 165, 34], [194, 190, 26], [218, 128, 36],
    [275, 102, 30], [260, 200, 25], [322, 76, 32], [335, 128, 35],
    [390, 108, 29], [412, 138, 24], [154, 122, 24], [362, 64, 24]
  ];
  pts.forEach(([x, y, r], i) => {
    drawSakuraFlower(ctx, x, y, r, i % 3 === 0 ? '#fce3e7' : i % 2 === 0 ? '#f7bbc4' : '#ef9ca9');
  });
  return toTexture(addDieCutBorder(c, 7));
}

export function makeObaasanTexture() {
  const c = makeCanvas(300, 360);
  const ctx = c.getContext('2d');

  // Wooden washbasin tub filled with sparkling teal water
  ctx.fillStyle = '#b4834f';
  ctx.beginPath();
  ctx.ellipse(200, 286, 62, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(140, 286, 120, 38);
  ctx.beginPath();
  ctx.ellipse(200, 324, 60, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = '#73b7c0';
  ctx.beginPath();
  ctx.ellipse(200, 284, 52, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gentle smiling Grandma body in indigo patterned kasuri kimono & red sash
  ctx.fillStyle = '#3c5a74';
  ctx.beginPath();
  ctx.moveTo(90, 178);
  ctx.bezierCurveTo(40, 232, 42, 316, 62, 336);
  ctx.lineTo(158, 336);
  ctx.quadraticCurveTo(175, 255, 146, 185);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Warm rust-red obi belt & white apron kerchief
  ctx.fillStyle = '#b03e2f';
  ctx.fillRect(68, 234, 88, 24);
  ctx.strokeRect(68, 234, 88, 24);

  // Reach arm toward basket
  ctx.fillStyle = '#4e6f8c';
  ctx.beginPath();
  ctx.ellipse(158, 224, 40, 22, 0.35, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f5cfb3';
  ctx.beginPath();
  ctx.arc(192, 240, 14, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Kind round head + silver chignon bun + cloth scarf
  ctx.fillStyle = '#f5cfb3';
  ctx.beginPath();
  ctx.arc(122, 142, 42, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d8d2c6';
  ctx.beginPath();
  ctx.arc(82, 132, 22, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e7edf0';
  ctx.beginPath();
  ctx.arc(118, 128, 43, Math.PI * 0.9, Math.PI * 2.02);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Warm squinting happy smile
  ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(138, 140, 7, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(135, 157, 10, 0.1, Math.PI * 0.75);
  ctx.stroke();
  ctx.fillStyle = 'rgba(220, 104, 102, 0.45)';
  ctx.beginPath();
  ctx.ellipse(144, 152, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  return toTexture(addDieCutBorder(c, 7));
}

export function makeMinkaCottageTexture() {
  const c = makeCanvas(400, 360);
  const ctx = c.getContext('2d');

  // Timber plaster base walls & shoji grid windows
  ctx.fillStyle = '#e6d7be';
  ctx.fillRect(68, 172, 250, 158);
  ctx.strokeStyle = '#4e3726';
  ctx.lineWidth = 6;
  ctx.strokeRect(68, 172, 250, 158);

  // Shoji sliding screens
  ctx.fillStyle = '#fcf4d7';
  ctx.fillRect(108, 206, 94, 118);
  ctx.strokeStyle = '#5c412c';
  ctx.lineWidth = 3;
  ctx.strokeRect(108, 206, 94, 118);
  for (let x = 132; x < 200; x += 24) {
    ctx.beginPath(); ctx.moveTo(x, 206); ctx.lineTo(x, 324); ctx.stroke();
  }
  for (let y = 230; y < 324; y += 24) {
    ctx.beginPath(); ctx.moveTo(108, y); ctx.lineTo(202, y); ctx.stroke();
  }

  // Dark slatted timber crossbeams
  ctx.fillStyle = '#583f2b';
  ctx.fillRect(228, 206, 70, 118);
  ctx.strokeRect(228, 206, 70, 118);

  // Steep golden-brown thatched gable roof
  ctx.beginPath();
  ctx.moveTo(20, 198);
  ctx.lineTo(108, 66);
  ctx.lineTo(286, 66);
  ctx.lineTo(372, 198);
  ctx.closePath();
  const rg = ctx.createLinearGradient(0, 66, 0, 198);
  rg.addColorStop(0, '#967b56');
  rg.addColorStop(1, '#5f4830');
  ctx.fillStyle = rg;
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();

  // Horizontal ridge beam thatch notches
  ctx.fillStyle = '#3f2e1f';
  ctx.fillRect(96, 54, 202, 22);
  ctx.strokeRect(96, 54, 202, 22);

  // Straw texture hatching
  ctx.strokeStyle = 'rgba(235, 210, 165, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    ctx.beginPath();
    ctx.moveTo(108 + t * 178, 74);
    ctx.lineTo(36 + t * 320, 192);
    ctx.stroke();
  }

  // Small waving spinning wheel collar at side
  ctx.strokeStyle = '#6c492d';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(330, 290, 44, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(330, 290);
    ctx.lineTo(330 + Math.cos(a) * 44, 290 + Math.sin(a) * 44);
    ctx.stroke();
  }

  return toTexture(addDieCutBorder(c, 8));
}

// ============================================================================
// SPREAD 2: GIFT OF KIBIDANGO CUTOUTS
// ============================================================================

export function makeMountFujiTexture() {
  const c = makeCanvas(768, 420);
  const ctx = c.getContext('2d');

  // Sweeping twin curving woodblock indigo mountain arch
  ctx.beginPath();
  ctx.moveTo(28, 398);
  ctx.quadraticCurveTo(230, 315, 326, 80);
  ctx.lineTo(442, 80);
  ctx.quadraticCurveTo(538, 315, 740, 398);
  ctx.closePath();

  const mg = ctx.createLinearGradient(0, 80, 0, 398);
  mg.addColorStop(0, '#365b80');
  mg.addColorStop(0.5, '#254363');
  mg.addColorStop(1, '#325a68');
  ctx.fillStyle = mg;
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();

  // Iconic scalloped snow-cap crown
  ctx.beginPath();
  ctx.moveTo(326, 80);
  ctx.lineTo(442, 80);
  ctx.lineTo(494, 198);
  ctx.quadraticCurveTo(458, 174, 434, 206);
  ctx.quadraticCurveTo(405, 166, 384, 212);
  ctx.quadraticCurveTo(356, 164, 330, 204);
  ctx.quadraticCurveTo(298, 178, 274, 196);
  ctx.closePath();
  ctx.fillStyle = '#fbf7ef';
  ctx.fill();
  ctx.strokeStyle = '#607a94'; ctx.lineWidth = 3; ctx.stroke();

  // Stylized drifting golden Edo mist ribbons
  const drawMist = (x, y, w, h) => {
    ctx.fillStyle = '#f2deb1';
    ctx.strokeStyle = '#b48b3b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h * 0.5);
    ctx.fill(); ctx.stroke();
  };
  drawMist(92, 232, 186, 34);
  drawMist(498, 190, 178, 30);
  drawMist(156, 310, 220, 26);

  return toTexture(addDieCutBorder(c, 9));
}

export function makeToriiGateTexture() {
  const c = makeCanvas(560, 520);
  const ctx = c.getContext('2d');

  // Lower stone collars
  ctx.fillStyle = '#33302f';
  ctx.fillRect(148, 436, 48, 60);
  ctx.fillRect(364, 436, 48, 60);

  // Twin thick vermilion uprights
  ctx.fillStyle = '#b83124';
  ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.fillRect(156, 148, 34, 294); ctx.strokeRect(156, 148, 34, 294);
  ctx.fillRect(370, 148, 34, 294); ctx.strokeRect(370, 148, 34, 294);

  // Secondary lower crossbeam (nuki)
  ctx.fillStyle = '#c43a2c';
  ctx.fillRect(92, 194, 376, 30);
  ctx.strokeRect(92, 194, 376, 30);

  // Dark wooden wedges (kusabi)
  ctx.fillStyle = '#2d2320';
  ctx.fillRect(150, 189, 46, 8);
  ctx.fillRect(364, 189, 46, 8);

  // Upper lintel beam with sweeping upward horn ends (kasagi)
  ctx.fillStyle = '#b83124';
  ctx.beginPath();
  ctx.moveTo(46, 128);
  ctx.quadraticCurveTo(280, 152, 514, 128);
  ctx.lineTo(494, 158);
  ctx.quadraticCurveTo(280, 174, 66, 158);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Dark bronze-lacquer cap top ridge
  ctx.fillStyle = '#2b2422';
  ctx.beginPath();
  ctx.moveTo(28, 96);
  ctx.quadraticCurveTo(280, 134, 532, 96);
  ctx.lineTo(514, 128);
  ctx.quadraticCurveTo(280, 154, 46, 128);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Central embossed black & gold shrine plaque (gakuzuka)
  ctx.fillStyle = '#261e1a';
  ctx.fillRect(250, 150, 60, 56);
  ctx.strokeStyle = '#d3aa4e'; ctx.lineWidth = 4;
  ctx.strokeRect(254, 154, 52, 48);
  ctx.fillStyle = '#f3d47d';
  ctx.font = '700 32px "Hiragino Mincho ProN", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('桃', 280, 179);

  // Braided straw shimenawa rope + four hanging white paper shide zigzags
  ctx.strokeStyle = '#c8a354';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(180, 224);
  ctx.quadraticCurveTo(280, 260, 380, 224);
  ctx.stroke();

  [214, 258, 302, 346].forEach((sx, idx) => {
    const sy = 232 + (idx === 1 || idx === 2 ? 12 : 4);
    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy);
    ctx.lineTo(sx + 6, sy);
    ctx.lineTo(sx + 2, sy + 18);
    ctx.lineTo(sx + 10, sy + 18);
    ctx.lineTo(sx, sy + 38);
    ctx.lineTo(sx - 8, sy + 20);
    ctx.lineTo(sx - 2, sy + 16);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  });

  return toTexture(addDieCutBorder(c, 8));
}

export function makePineTreeTexture(flip = false) {
  const c = makeCanvas(320, 420);
  const ctx = c.getContext('2d');
  if (flip) {
    ctx.translate(320, 0); ctx.scale(-1, 1);
  }
  // Curved knobby timber trunk
  ctx.strokeStyle = '#5c3c28';
  ctx.lineWidth = 28;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(148, 396);
  ctx.bezierCurveTo(132, 300, 198, 224, 152, 128);
  ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(134, 396); ctx.bezierCurveTo(118, 300, 184, 224, 138, 128);
  ctx.moveTo(162, 396); ctx.bezierCurveTo(146, 300, 212, 224, 166, 128);
  ctx.stroke();

  const clouds = [
    [156, 118, 92, 46, '#2d5739'],
    [94, 184, 68, 36, '#396b45'],
    [224, 206, 66, 36, '#284d33'],
    [136, 250, 72, 34, '#3a6e46']
  ];
  clouds.forEach(([x, y, rx, ry, col]) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
    // Stylized fanning pine needle arcs
    ctx.strokeStyle = '#79aa75'; ctx.lineWidth = 2;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(x + i * (rx * 0.24), y - ry * 0.1, 14, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  });
  return toTexture(addDieCutBorder(c, 7));
}

export function makeHeroMomotaroTexture() {
  const c = makeCanvas(320, 440);
  const ctx = c.getContext('2d');

  // Crisp pleated dark-indigo hakama breeches + straw sandals
  ctx.fillStyle = '#253f59';
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(110, 260); ctx.lineTo(86, 392); ctx.lineTo(148, 392); ctx.lineTo(160, 318);
  ctx.lineTo(172, 392); ctx.lineTo(234, 392); ctx.lineTo(210, 260); ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Feet
  ctx.fillStyle = '#d3b27b';
  ctx.fillRect(88, 392, 54, 20); ctx.strokeRect(88, 392, 54, 20);
  ctx.fillRect(174, 392, 54, 20); ctx.strokeRect(174, 392, 54, 20);

  // Bold vermilion embossed jinbaori vest coat over cream under-robe
  ctx.fillStyle = '#faf0d6';
  ctx.beginPath();
  ctx.roundRect(102, 162, 116, 128, 18);
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#b73226';
  ctx.beginPath();
  ctx.moveTo(98, 168); ctx.lineTo(74, 224); ctx.lineTo(100, 240);
  ctx.lineTo(100, 286); ctx.lineTo(220, 286); ctx.lineTo(220, 240);
  ctx.lineTo(246, 224); ctx.lineTo(222, 168); ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Golden sash belt + tiny hanging pouch of kibidango
  ctx.fillStyle = '#c89b3b';
  ctx.fillRect(102, 248, 116, 22); ctx.strokeRect(102, 248, 116, 22);
  ctx.fillStyle = '#477656';
  ctx.beginPath();
  ctx.arc(220, 272, 24, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Spirited wooden face
  ctx.fillStyle = '#fae0c8';
  ctx.beginPath();
  ctx.arc(160, 116, 52, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Hair & iconic peach headband (hachimaki)
  ctx.fillStyle = '#201917';
  ctx.beginPath();
  ctx.arc(160, 108, 53, Math.PI * 0.92, Math.PI * 2.08);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(160, 56, 16, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fff9ee';
  ctx.fillRect(106, 94, 108, 18);
  ctx.strokeRect(106, 94, 108, 18);
  // Pink peach emblem centered on forehead band
  ctx.fillStyle = '#e56f6c';
  ctx.beginPath();
  ctx.arc(160, 103, 13, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Flying headband trailing ribbons
  ctx.fillStyle = '#fff9ee';
  ctx.beginPath();
  ctx.moveTo(212, 98); ctx.quadraticCurveTo(256, 92, 272, 116);
  ctx.lineTo(256, 128); ctx.quadraticCurveTo(234, 110, 212, 110); ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Confident smiling brows & glowing eyes
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(140, 126, 5.5, 0, Math.PI * 2);
  ctx.arc(180, 126, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(128, 114); ctx.lineTo(148, 118);
  ctx.moveTo(192, 114); ctx.lineTo(172, 118);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(160, 138, 11, 0.15, Math.PI - 0.15);
  ctx.stroke();

  // Wooden sword/staff diagonal across shoulder
  ctx.fillStyle = '#8b5e34';
  ctx.save();
  ctx.translate(82, 240);
  ctx.rotate(-0.4);
  ctx.fillRect(-10, -145, 16, 240);
  ctx.strokeRect(-10, -145, 16, 240);
  ctx.restore();

  return toTexture(addDieCutBorder(c, 7));
}

export function makeShibaDogTexture() {
  const c = makeCanvas(280, 260);
  const ctx = c.getContext('2d');
  ctx.strokeStyle = INK; ctx.lineWidth = 4;

  // Curled cheerful fluffy tail
  ctx.fillStyle = '#d39a4e';
  ctx.beginPath();
  ctx.arc(70, 152, 30, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Warm gold-cream woodblock shiba body
  ctx.fillStyle = '#dc9f52';
  ctx.beginPath();
  ctx.ellipse(126, 178, 64, 42, -0.1, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Cream chest & legs
  ctx.fillStyle = '#fbf0d8';
  ctx.fillRect(88, 198, 22, 40); ctx.strokeRect(88, 198, 22, 40);
  ctx.fillRect(156, 196, 24, 42); ctx.strokeRect(156, 196, 24, 42);

  // Perky red neckerchief scarf!
  ctx.fillStyle = '#b83226';
  ctx.beginPath();
  ctx.moveTo(156, 146); ctx.lineTo(200, 162); ctx.lineTo(170, 192); ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Cute round head & pointed triangular ears
  ctx.fillStyle = '#dc9f52';
  ctx.beginPath();
  ctx.moveTo(168, 92); ctx.lineTo(154, 46); ctx.lineTo(192, 74); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(212, 74); ctx.lineTo(234, 42); ctx.lineTo(238, 96); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.arc(198, 114, 44, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Pale cream muzzle mask
  ctx.fillStyle = '#fff5df';
  ctx.beginPath();
  ctx.ellipse(212, 126, 28, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(232, 118, 6.5, 0, Math.PI * 2);
  ctx.arc(194, 106, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(216, 130, 8, 0.1, Math.PI * 0.9);
  ctx.stroke();

  return toTexture(addDieCutBorder(c, 7));
}

export function makeMonkeySaruTexture(jumping = false) {
  const c = makeCanvas(280, 310);
  const ctx = c.getContext('2d');
  ctx.strokeStyle = INK; ctx.lineWidth = 4;

  // Curving energetic brown tail
  ctx.strokeStyle = '#7c4d32'; ctx.lineWidth = 14; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(95, 224);
  ctx.bezierCurveTo(32, 212, 34, 132, 66, 112);
  ctx.stroke();

  // Plump torso wearing emerald miniature vest coat
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.fillStyle = '#8b5a3c';
  ctx.beginPath();
  ctx.ellipse(144, 216, 50, 56, jumping ? -0.18 : 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#2d6847';
  ctx.beginPath();
  ctx.roundRect(102, 178, 84, 62, 16);
  ctx.fill(); ctx.stroke();

  // Feet
  ctx.fillStyle = '#ebac98';
  ctx.beginPath();
  ctx.ellipse(118, 272, 22, 14, 0, 0, Math.PI * 2);
  ctx.ellipse(174, 272, 22, 14, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Raised cheerful arms
  ctx.fillStyle = '#8b5a3c';
  ctx.beginPath();
  ctx.ellipse(84, jumping ? 148 : 186, 18, 38, jumping ? -0.7 : 0.4, 0, Math.PI * 2);
  ctx.ellipse(208, jumping ? 132 : 168, 18, 42, jumping ? 0.8 : -0.6, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Tiny crimson forehead bandana ribbon
  ctx.fillStyle = '#8b5a3c';
  ctx.beginPath();
  ctx.arc(102, 120, 16, 0, Math.PI * 2);
  ctx.arc(192, 120, 16, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.arc(147, 122, 46, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Japanese macaque rosy soft pink face
  ctx.fillStyle = '#f2afa2';
  ctx.beginPath();
  ctx.ellipse(147, 130, 34, 28, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Expressive cheerful sparkle eyes + toothy grin
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(134, 120, 5.2, 0, Math.PI * 2);
  ctx.arc(160, 120, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff5e4';
  ctx.beginPath();
  ctx.arc(147, 138, 13, 0, Math.PI);
  ctx.fill(); ctx.stroke();

  // White hachimaki tie headband
  ctx.fillStyle = '#faf3e1';
  ctx.fillRect(108, 86, 78, 13);
  ctx.strokeRect(108, 86, 78, 13);
  ctx.fillStyle = '#b83226';
  ctx.beginPath(); ctx.arc(147, 92, 7, 0, Math.PI * 2); ctx.fill();

  return toTexture(addDieCutBorder(c, 7));
}

export function makePheasantKijiTexture(flying = false) {
  const c = makeCanvas(340, 260);
  const ctx = c.getContext('2d');
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5;

  // Long sweeping woodblock pheasant tail feathers
  ctx.fillStyle = '#927947';
  ctx.beginPath();
  ctx.moveTo(154, 152);
  ctx.quadraticCurveTo(86, 178, 22, 210);
  ctx.lineTo(36, 180);
  ctx.quadraticCurveTo(96, 152, 150, 136);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Dark emerald plumed teardrop body
  ctx.fillStyle = '#20594d';
  ctx.beginPath();
  ctx.ellipse(180, 156, 62, 34, flying ? -0.15 : 0.08, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Flared gilded wing scallop fan
  ctx.fillStyle = '#4f8a6e';
  ctx.beginPath();
  if (flying) {
    ctx.moveTo(156, 134);
    ctx.bezierCurveTo(106, 44, 198, 22, 232, 108);
    ctx.lineTo(192, 148);
  } else {
    ctx.moveTo(156, 140);
    ctx.bezierCurveTo(126, 86, 196, 72, 214, 138);
  }
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Gold band markings across wings
  ctx.strokeStyle = '#d3aa52'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(180, flying ? 92 : 122, 24, 0.2, 2.2);
  ctx.stroke();

  // Upright neck + red eye-patch wattle + yellow beak
  ctx.fillStyle = '#1b473e';
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(248, 114, 24, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c83428';
  ctx.beginPath();
  ctx.ellipse(254, 112, 12, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c144';
  ctx.beginPath();
  ctx.moveTo(270, 108); ctx.lineTo(302, 116); ctx.lineTo(270, 124); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff9ee';
  ctx.beginPath(); ctx.arc(254, 112, 3.5, 0, Math.PI * 2); ctx.fill();

  return toTexture(addDieCutBorder(c, 7));
}

export function createDangoSkewerTexture(flavor = 'millet') {
  const c = makeCanvas(280, 180);
  const tex = toTexture(c);
  const redraw = (flav) => {
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 280, 180);

    const map = {
      millet: ['#f6df98', '#dfba5d'],
      matcha: ['#8eb77a', '#4a7a47'],
      sesame: ['#6d6760', '#383430']
    };
    const [light, deep] = map[flav] || map.millet;

    // Tiny scalloped vermilion wood box tray
    ctx.fillStyle = '#9a2920';
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(28, 104, 224, 52, 8);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f3d184';
    ctx.fillRect(36, 118, 208, 10);

    // Bamboo skewer pin
    ctx.strokeStyle = '#9c7844'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(18, 72); ctx.lineTo(260, 72); ctx.stroke();

    // Three round plump mochi kibidango balls!
    [82, 140, 198].forEach((cx) => {
      const g = ctx.createRadialGradient(cx - 8, 60, 4, cx, 72, 30);
      g.addColorStop(0, light);
      g.addColorStop(1, deep);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, 72, 28, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.ellipse(cx - 9, 59, 8, 5, -0.4, 0, Math.PI * 2); ctx.fill();
    });

    const bordered = addDieCutBorder(c, 6);
    ctx.clearRect(0, 0, 280, 180);
    ctx.drawImage(bordered, 0, 0);
    tex.needsUpdate = true;
  };
  redraw(flavor);
  return { texture: tex, redraw };
}

// ============================================================================
// SPREAD 3: CROSSING THE MIDNIGHT SEA CUTOUTS
// ============================================================================

export function makeStormWaveTexture(layer = 0) {
  const w = 960, h = 280;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const tones = [
    ['#0f2438', '#1f4466'],
    ['#15334f', '#295b80'],
    ['#1b4263', '#397499'],
    ['#235275', '#4c8ca8']
  ];
  const [bot, top] = tones[layer % tones.length];

  ctx.beginPath();
  ctx.moveTo(16, h - 14);
  for (let x = 16; x <= w - 16; x += 10) {
    const t = x / w;
    const peak = Math.sin(t * Math.PI * (3 + (layer % 2)) + layer * 1.35) * 58;
    const sharp = Math.pow(Math.max(0, Math.sin(t * Math.PI * 5 + layer)), 2) * 32;
    ctx.lineTo(x, 128 - peak - sharp);
  }
  ctx.lineTo(w - 16, h - 14);
  ctx.closePath();

  const wg = ctx.createLinearGradient(0, 30, 0, h - 14);
  wg.addColorStop(0, top);
  wg.addColorStop(1, bot);
  ctx.fillStyle = wg;
  ctx.fill();
  ctx.strokeStyle = '#0c1824'; ctx.lineWidth = 4; ctx.stroke();

  // Iconic ukiyo-e claw foam collars curling toward crest!
  for (let i = 0; i < 6; i++) {
    const cx = 86 + i * 155;
    const t = cx / w;
    const cy = 128 - Math.sin(t * Math.PI * (3 + (layer % 2)) + layer * 1.35) * 58;
    ctx.fillStyle = '#eff4f3';
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 24, Math.PI * 0.9, Math.PI * 2.1);
    ctx.arc(cx - 20, cy + 12, 16, Math.PI, Math.PI * 2);
    ctx.arc(cx + 22, cy + 10, 15, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#14273c'; ctx.lineWidth = 2.4; ctx.stroke();

    // Sweeping vertical claw striations
    ctx.strokeStyle = 'rgba(235, 244, 246, 0.45)';
    ctx.lineWidth = 2.5;
    for (let s = -2; s <= 2; s++) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 22, cy + 28);
      ctx.quadraticCurveTo(cx + s * 30 - 18, cy + 84, cx + s * 36 - 42, cy + 132);
      ctx.stroke();
    }
  }

  return toTexture(addDieCutBorder(c, 6));
}

export function makeMoonCloudTexture() {
  const c = makeCanvas(540, 420);
  const ctx = c.getContext('2d');

  // Warm ringed golden full moon disc
  const mg = ctx.createRadialGradient(270, 175, 22, 270, 175, 134);
  mg.addColorStop(0, '#fffbef');
  mg.addColorStop(0.68, '#f6db96');
  mg.addColorStop(1, '#d9ab50');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.arc(270, 175, 128, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#997126'; ctx.lineWidth = 5; ctx.stroke();

  // Subtle hare crater silhouette shadow inside Japanese moon!
  ctx.fillStyle = 'rgba(182, 134, 46, 0.22)';
  ctx.beginPath();
  ctx.ellipse(252, 162, 34, 48, -0.35, 0, Math.PI * 2);
  ctx.ellipse(302, 200, 26, 20, 0.4, 0, Math.PI * 2);
  ctx.fill();

  // Wrapping curved ukiyo-e cloud arms crossing lower rim
  const drawCloudBar = (x, y, w, h, col) => {
    ctx.fillStyle = col;
    ctx.strokeStyle = '#233c59'; ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h * 0.5);
    ctx.fill(); ctx.stroke();
  };
  drawCloudBar(40, 240, 220, 44, '#e6eef2');
  drawCloudBar(290, 212, 208, 38, '#dae5ec');
  drawCloudBar(140, 272, 270, 42, '#f5f2e6');

  return toTexture(addDieCutBorder(c, 7));
}

export function makeBoatHullTexture() {
  const c = makeCanvas(560, 240);
  const ctx = c.getContext('2d');
  // Sleek tapered cypress wood wasen rowing skiff
  ctx.beginPath();
  ctx.moveTo(26, 78);
  ctx.quadraticCurveTo(96, 140, 280, 132);
  ctx.quadraticCurveTo(464, 140, 534, 62);
  ctx.lineTo(476, 198);
  ctx.quadraticCurveTo(280, 216, 86, 198);
  ctx.closePath();

  const bg = ctx.createLinearGradient(0, 62, 0, 216);
  bg.addColorStop(0, '#c89861');
  bg.addColorStop(0.55, '#9d6a3a');
  bg.addColorStop(1, '#5e3b1f');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();

  // Horizontal strakes & dark gunwale band
  ctx.strokeStyle = '#3c2411'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(56, 136); ctx.quadraticCurveTo(280, 168, 502, 132);
  ctx.moveTo(74, 166); ctx.quadraticCurveTo(280, 192, 488, 162);
  ctx.stroke();

  // Vermilion timber shield collar at prow
  ctx.fillStyle = '#a62f24';
  ctx.fillRect(46, 98, 54, 24);
  ctx.fillRect(458, 90, 54, 24);
  ctx.strokeRect(46, 98, 54, 24);
  ctx.strokeRect(458, 90, 54, 24);

  // Brass bow nails
  ctx.fillStyle = '#e7c56b';
  [136, 206, 280, 354, 424].forEach((bx) => {
    ctx.beginPath(); ctx.arc(bx, 152, 5.5, 0, Math.PI * 2); ctx.fill();
  });

  return toTexture(addDieCutBorder(c, 7));
}

export function makeIslandSilhouetteTexture() {
  const c = makeCanvas(440, 260);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#252130';
  ctx.beginPath();
  ctx.moveTo(22, 242);
  ctx.lineTo(74, 156);
  ctx.lineTo(126, 94);
  ctx.lineTo(164, 146);
  ctx.lineTo(220, 46);
  ctx.lineTo(284, 142);
  ctx.lineTo(340, 82);
  ctx.lineTo(418, 242);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#14121b'; ctx.lineWidth = 4; ctx.stroke();

  // Tiny glowing fortress fire specks on distant cliffside
  ctx.fillStyle = '#f3aa4b';
  [[210, 128], [234, 140], [186, 152], [312, 144]].forEach(([x, y]) => {
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  });
  return toTexture(addDieCutBorder(c, 6));
}

export function makeVolvelleWheelTexture() {
  const c = makeCanvas(280, 280);
  const ctx = c.getContext('2d');
  const cx = 140, cy = 140;

  ctx.fillStyle = '#1b3550';
  ctx.beginPath(); ctx.arc(cx, cy, 128, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d3aa4e'; ctx.lineWidth = 6; ctx.stroke();

  // Scalloped thumb gripping rim marks
  ctx.fillStyle = '#d3aa4e';
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 124, cy + Math.sin(a) * 124, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sun / Moon radial rings
  ctx.strokeStyle = 'rgba(244, 212, 134, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 94, 0, Math.PI * 2); ctx.stroke();

  ctx.fillStyle = '#f6db96';
  ctx.font = '700 26px "Hiragino Mincho ProN", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('月', cx + 92, cy);
  ctx.fillText('曙', cx, cy - 92);
  ctx.fillText('星', cx - 92, cy);
  ctx.fillText('波', cx, cy + 92);

  // Brass brad pivot rivet in center
  ctx.fillStyle = '#d3aa4e';
  ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#624818'; ctx.lineWidth = 3; ctx.stroke();

  return toTexture(c);
}

// ============================================================================
// SPREAD 4: THE IRON GATE OF ONIGASHIMA CUTOUTS
// ============================================================================

export function makeFortressArchTexture() {
  const c = makeCanvas(760, 560);
  const ctx = c.getContext('2d');

  // Heavy beveled basalt stone walls flanking left and right of gate opening
  const drawWall = (x, y, w, h) => {
    ctx.fillStyle = '#4f4844';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#201a18'; ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);
    for (let r = y + 36; r < y + h; r += 36) {
      ctx.beginPath(); ctx.moveTo(x, r); ctx.lineTo(x + w, r); ctx.stroke();
      for (let col = x + ((r / 36) % 2) * 32; col < x + w; col += 64) {
        ctx.beginPath(); ctx.moveTo(col, r); ctx.lineTo(col, r - 36); ctx.stroke();
      }
    }
  };
  drawWall(56, 260, 178, 280);
  drawWall(526, 260, 178, 280);

  // Twin tall scarlet iron fortress columns
  ctx.fillStyle = '#92261e';
  ctx.fillRect(210, 210, 44, 330);
  ctx.fillRect(506, 210, 44, 330);
  ctx.strokeStyle = INK; ctx.lineWidth = 4.5;
  ctx.strokeRect(210, 210, 44, 330);
  ctx.strokeRect(506, 210, 44, 330);

  // Upper wooden lintel housing painted Oni demon crest & brass rings
  ctx.fillStyle = '#33221d';
  ctx.fillRect(184, 176, 392, 68);
  ctx.strokeRect(184, 176, 392, 68);
  ctx.fillStyle = '#d3aa4e';
  ctx.fillRect(340, 186, 80, 48);
  ctx.strokeRect(340, 186, 80, 48);
  ctx.fillStyle = '#7c1e16';
  ctx.font = '700 34px "Hiragino Mincho ProN", serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('鬼', 380, 211);

  // Sweeping ceramic tiled pagoda lower roof (kawara)
  const drawRoof = (yTop, wHalf, height) => {
    const cx = 380;
    ctx.beginPath();
    ctx.moveTo(cx - wHalf - 40, yTop + height);
    ctx.quadraticCurveTo(cx - wHalf * 0.52, yTop + height * 0.56, cx - wHalf * 0.44, yTop);
    ctx.lineTo(cx + wHalf * 0.44, yTop);
    ctx.quadraticCurveTo(cx + wHalf * 0.52, yTop + height * 0.56, cx + wHalf + 40, yTop + height);
    ctx.quadraticCurveTo(cx, yTop + height * 0.85, cx - wHalf - 40, yTop + height);
    ctx.closePath();

    const rg = ctx.createLinearGradient(0, yTop, 0, yTop + height);
    rg.addColorStop(0, '#2a333e');
    rg.addColorStop(1, '#1b2029');
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();

    // Ribbed tile fluting & gold crest edge
    ctx.strokeStyle = 'rgba(205, 198, 186, 0.35)';
    ctx.lineWidth = 2.5;
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * (wHalf * 0.05), yTop + 6);
      ctx.lineTo(cx + i * (wHalf * 0.12), yTop + height - 8);
      ctx.stroke();
    }
    // Gold-capped ridge bar
    ctx.fillStyle = '#cfa346';
    ctx.fillRect(cx - wHalf * 0.47, yTop - 8, wHalf * 0.94, 14);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - wHalf * 0.47, yTop - 8, wHalf * 0.94, 14);
  };

  drawRoof(108, 290, 96);
  // Upper turret box
  ctx.fillStyle = '#92261e';
  ctx.fillRect(284, 58, 192, 62);
  ctx.strokeRect(284, 58, 192, 62);
  drawRoof(18, 178, 56);

  return toTexture(addDieCutBorder(c, 7));
}

export function makeGateDoorTexture(side = 'left') {
  const c = makeCanvas(220, 360);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4e2f24';
  ctx.fillRect(8, 8, 204, 344);
  ctx.strokeStyle = '#1f120d'; ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 204, 344);

  // Dark vertical planks
  ctx.strokeStyle = '#2d1a13'; ctx.lineWidth = 4;
  for (let x = 44; x < 204; x += 38) {
    ctx.beginPath(); ctx.moveTo(x, 8); ctx.lineTo(x, 352); ctx.stroke();
  }
  // Black riveted iron cross-straps
  ctx.fillStyle = '#23262c';
  [54, 168, 282].forEach((y) => {
    ctx.fillRect(10, y, 200, 26);
    ctx.fillStyle = '#d3a94b';
    for (let rx = 32; rx < 192; rx += 38) {
      ctx.beginPath(); ctx.arc(rx, y + 13, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#23262c';
  });

  // Heavy gold-ring knocker positioned near middle crease
  const kx = side === 'left' ? 168 : 52;
  ctx.fillStyle = '#cfa244';
  ctx.beginPath(); ctx.arc(kx, 180, 18, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2b1b0e'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#e7c670'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(kx, 198, 16, 0, Math.PI * 2); ctx.stroke();

  return toTexture(c);
}

export function makeOniTexture(variant = 'red') {
  const isRed = variant === 'red';
  const c = makeCanvas(300, 380);
  const ctx = c.getContext('2d');
  ctx.strokeStyle = INK; ctx.lineWidth = 4.5;

  const skin = isRed ? '#c93c2e' : '#355c82';
  const hair = isRed ? '#2c3d52' : '#963428';

  // Spiked club (kanabō)
  ctx.save();
  ctx.translate(isRed ? 66 : 234, 224);
  ctx.rotate(isRed ? -0.35 : 0.35);
  ctx.fillStyle = '#3a3c42';
  ctx.beginPath();
  ctx.roundRect(-14, -90, 28, 160, 12);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d3aa4e';
  for (let sy = -72; sy <= 24; sy += 24) {
    ctx.beginPath(); ctx.arc(-6, sy, 4, 0, Math.PI * 2); ctx.arc(6, sy, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Plump comic Oni legs & torso
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(150, 240, 72, 74, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillRect(102, 294, 34, 58); ctx.strokeRect(102, 294, 34, 58);
  ctx.fillRect(164, 294, 34, 58); ctx.strokeRect(164, 294, 34, 58);

  // Tiger-striped yellow loincloth!
  ctx.fillStyle = '#ebbd44';
  ctx.beginPath();
  ctx.roundRect(82, 250, 136, 54, 14);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#241712';
  [104, 136, 168, 198].forEach((tx) => {
    ctx.fillRect(tx - 6, 254, 12, 42);
  });

  // Curly bushy cloud crown & curved creamy twin horns
  ctx.fillStyle = hair;
  [104, 128, 152, 176, 196].forEach((hx, i) => {
    ctx.beginPath(); ctx.arc(hx, 94 - (i === 2 ? 12 : 0), 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  });
  ctx.fillStyle = '#f6e7c4';
  ctx.beginPath();
  ctx.moveTo(116, 80); ctx.lineTo(100, 28); ctx.lineTo(136, 72); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(184, 80); ctx.lineTo(200, 28); ctx.lineTo(164, 72); ctx.closePath(); ctx.fill(); ctx.stroke();

  // Round playful startled face
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(150, 144, 56, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Wide funny white eyes + curved gold brows + tiny cheerful fangs
  ctx.fillStyle = '#fff9ee';
  ctx.beginPath();
  ctx.arc(128, 136, 13, 0, Math.PI * 2);
  ctx.arc(172, 136, 13, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(130, 136, 5.5, 0, Math.PI * 2);
  ctx.arc(170, 136, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff9ee';
  ctx.beginPath();
  ctx.roundRect(120, 162, 60, 22, 10);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(126, 164); ctx.lineTo(132, 180); ctx.lineTo(138, 164);
  ctx.moveTo(162, 164); ctx.lineTo(168, 180); ctx.lineTo(174, 164);
  ctx.fill(); ctx.stroke();

  return toTexture(addDieCutBorder(c, 8));
}

export function makeVolcanicCragTexture(flip = false) {
  const c = makeCanvas(280, 360);
  const ctx = c.getContext('2d');
  if (flip) {
    ctx.translate(280, 0); ctx.scale(-1, 1);
  }
  ctx.fillStyle = '#383032';
  ctx.beginPath();
  ctx.moveTo(22, 344);
  ctx.lineTo(66, 140);
  ctx.lineTo(120, 44);
  ctx.lineTo(174, 152);
  ctx.lineTo(222, 112);
  ctx.lineTo(258, 344);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();

  // Sharp angular highlight facet edge
  ctx.fillStyle = '#5c4b47';
  ctx.beginPath();
  ctx.moveTo(120, 44); ctx.lineTo(174, 152); ctx.lineTo(140, 344); ctx.lineTo(100, 344); ctx.closePath();
  ctx.fill();

  return toTexture(addDieCutBorder(c, 7));
}

// ============================================================================
// SPREAD 5: FESTIVAL RETURN & TREASURE CHEST CUTOUTS
// ============================================================================

export function makeLanternGarlandTexture() {
  const c = makeCanvas(760, 240);
  const ctx = c.getContext('2d');

  // Sweeping hanging black rope swag
  ctx.strokeStyle = '#33251d'; ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(28, 36);
  ctx.quadraticCurveTo(380, 146, 732, 36);
  ctx.stroke();

  const items = [
    { x: 118, y: 84, k: '桃', col: '#d24536' },
    { x: 245, y: 122, k: '祝', col: '#e38f34' },
    { x: 380, y: 136, k: '福', col: '#c63529' },
    { x: 515, y: 122, k: '宝', col: '#e38f34' },
    { x: 642, y: 84, k: '桃', col: '#d24536' }
  ];
  items.forEach(({ x, y, k, col }) => {
    // Black top & bottom wood rings
    ctx.fillStyle = '#241712';
    ctx.fillRect(x - 18, y - 4, 36, 12);
    ctx.fillRect(x - 18, y + 72, 36, 12);
    // Glowing striped chōchin lantern cylinder
    const lg = ctx.createRadialGradient(x, y + 36, 4, x, y + 36, 42);
    lg.addColorStop(0, '#fff3c4');
    lg.addColorStop(0.55, col);
    lg.addColorStop(1, '#7c1f16');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.ellipse(x, y + 38, 34, 38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();

    // Rib rings
    ctx.strokeStyle = 'rgba(40, 18, 12, 0.25)'; ctx.lineWidth = 1.6;
    [-18, 0, 18].forEach((dy) => {
      ctx.beginPath();
      ctx.moveTo(x - 30, y + 38 + dy); ctx.lineTo(x + 30, y + 38 + dy);
      ctx.stroke();
    });
    ctx.fillStyle = '#2b130f';
    ctx.font = '700 28px "Hiragino Mincho ProN", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(k, x, y + 40);

    // Dangling gold tassel
    ctx.strokeStyle = '#d3aa4e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, y + 84); ctx.lineTo(x, y + 104); ctx.stroke();
  });

  return toTexture(addDieCutBorder(c, 6));
}

export function makeChestTexture(isLid = false) {
  const c = makeCanvas(380, isLid ? 160 : 200);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#92251d';
  ctx.fillRect(8, 8, 364, (isLid ? 160 : 200) - 16);
  ctx.strokeStyle = '#24130f'; ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 364, (isLid ? 160 : 200) - 16);

  // Decorative ornate antique gold lacquer corner braces
  ctx.fillStyle = '#d4aa4e';
  const corners = [
    [8, 8], [316, 8], [8, (isLid ? 160 : 200) - 48], [316, (isLid ? 160 : 200) - 48]
  ];
  corners.forEach(([x, y]) => {
    ctx.fillRect(x, y, 56, 40);
    ctx.strokeRect(x, y, 56, 40);
  });

  if (!isLid) {
    // Bold vertical front metal straps & brass padlock diamond
    ctx.fillStyle = '#d4aa4e';
    ctx.fillRect(106, 8, 22, 184);
    ctx.fillRect(252, 8, 22, 184);
    ctx.beginPath();
    ctx.arc(190, 46, 26, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#731a13';
    ctx.font = '700 26px "Hiragino Mincho ProN", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('宝', 190, 48);
  } else {
    ctx.strokeStyle = '#d4aa4e'; ctx.lineWidth = 4;
    ctx.strokeRect(30, 28, 320, 104);
  }
  return toTexture(c);
}

export function makeTreasureBurstTexture() {
  const c = makeCanvas(440, 340);
  const ctx = c.getContext('2d');
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5;

  // Radiant sparkling burst halo rays
  ctx.fillStyle = 'rgba(246, 212, 108, 0.55)';
  ctx.save();
  ctx.translate(220, 260);
  for (let i = 0; i < 9; i++) {
    ctx.save();
    ctx.rotate(-1.2 + i * 0.3);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-14, -220); ctx.lineTo(14, -220); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Crimson coral fan sprig
  ctx.strokeStyle = '#c83e36'; ctx.lineWidth = 14; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(126, 280); ctx.lineTo(116, 178); ctx.lineTo(84, 128);
  ctx.moveTo(116, 188); ctx.lineTo(148, 134);
  ctx.moveTo(112, 220); ctx.lineTo(74, 184);
  ctx.stroke();

  // Legendary Uchide-no-Kozuchi (wooden mallet of luck!)
  ctx.save();
  ctx.translate(230, 160);
  ctx.rotate(0.28);
  ctx.fillStyle = '#8b4e2b';
  ctx.fillRect(-10, -24, 20, 148);
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
  ctx.strokeRect(-10, -24, 20, 148);
  ctx.fillStyle = '#dfae46';
  ctx.beginPath(); ctx.roundRect(-52, -70, 104, 58, 14); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#b83226';
  ctx.fillRect(-44, -46, 88, 14);
  ctx.restore();

  // Rolled turquoise velvet brocade silk scrolls
  ctx.save();
  ctx.translate(324, 212);
  ctx.rotate(-0.32);
  ctx.fillStyle = '#336c7a';
  ctx.beginPath(); ctx.roundRect(-24, -72, 48, 122, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f2cc6c';
  ctx.fillRect(-24, -18, 48, 16);
  ctx.restore();

  // Pile of oval golden koban coins embossed with cross-stripes
  const coins = [
    [142, 276, -0.25], [186, 260, 0.12], [226, 278, -0.1],
    [274, 262, 0.2], [312, 278, -0.15], [170, 294, 0.08], [260, 296, -0.05]
  ];
  coins.forEach(([x, y, ang]) => {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = '#f2ca58';
    ctx.beginPath(); ctx.roundRect(-28, -42, 56, 84, 26); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#9c7116'; ctx.lineWidth = 2;
    ctx.strokeRect(-12, -22, 24, 44);
    ctx.restore();
  });

  return toTexture(addDieCutBorder(c, 7));
}

export function makeOjiisanTexture() {
  const c = makeCanvas(280, 360);
  const ctx = c.getContext('2d');
  ctx.strokeStyle = INK; ctx.lineWidth = 4;

  // Earthy woodcutter cypress coat & tan trousers
  ctx.fillStyle = '#5c4c39';
  ctx.beginPath();
  ctx.roundRect(76, 178, 128, 154, 18);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#7b5c34';
  ctx.fillRect(76, 244, 128, 22); ctx.strokeRect(76, 244, 128, 22);

  // Cheering raised hands holding tiny golden fan
  ctx.fillStyle = '#f5cfb3';
  ctx.beginPath(); ctx.arc(68, 164, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(216, 152, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Painted folding celebration fan
  ctx.fillStyle = '#c83428';
  ctx.beginPath();
  ctx.moveTo(216, 150);
  ctx.arc(216, 150, 56, -Math.PI * 0.85, -Math.PI * 0.15);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f6db96';
  ctx.beginPath(); ctx.arc(216, 122, 14, 0, Math.PI * 2); ctx.fill();

  // Warm smiling face & puffy snow-white beard
  ctx.fillStyle = '#f5cfb3';
  ctx.beginPath(); ctx.arc(140, 128, 44, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ece6d8';
  ctx.beginPath();
  ctx.arc(140, 156, 36, 0, Math.PI);
  ctx.fill(); ctx.stroke();
  // Round white eyebrows & twinkling cheerful smile eyes
  ctx.strokeStyle = '#ece6d8'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(116, 110); ctx.lineTo(132, 108);
  ctx.moveTo(148, 108); ctx.lineTo(164, 110);
  ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(124, 124, 7, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(156, 124, 7, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();

  // Tiny tied hair topknot
  ctx.fillStyle = '#dad4c6';
  ctx.beginPath(); ctx.ellipse(140, 78, 16, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  return toTexture(addDieCutBorder(c, 7));
}

export function makeFestivalBridgeTexture() {
  const c = makeCanvas(760, 260);
  const ctx = c.getContext('2d');
  // Curved arched vermilion drum bridge (*taiko-bashi*) silhouette
  ctx.beginPath();
  ctx.moveTo(24, 240);
  ctx.quadraticCurveTo(380, 64, 736, 240);
  ctx.lineTo(736, 192);
  ctx.quadraticCurveTo(380, 18, 24, 192);
  ctx.closePath();
  ctx.fillStyle = '#b43426';
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.stroke();

  // Dark cypress bridge walkway deck rim
  ctx.strokeStyle = '#d3aa4e'; ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(24, 200); ctx.quadraticCurveTo(380, 28, 736, 200);
  ctx.stroke();

  // Vertical posts topped with gleaming brass onion caps (giboshi)
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const x = 60 + t * 640;
    const y = (1 - t) * (1 - t) * 192 + 2 * (1 - t) * t * 38 + t * t * 192;
    ctx.fillStyle = '#a62c20';
    ctx.fillRect(x - 8, y - 54, 16, 62);
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.strokeRect(x - 8, y - 54, 16, 62);
    ctx.fillStyle = '#dfba57';
    ctx.beginPath(); ctx.arc(x, y - 60, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  return toTexture(addDieCutBorder(c, 6));
}

/**
 * Generates high-DPI crisp woodblock deck border sprite for tiny ground bush/reeds tufts.
 */
export function makeReedTuftTexture(color = '#3b6d49') {
  const c = makeCanvas(240, 160);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  const blades = [
    [-0.45, 92], [-0.22, 118], [0, 128], [0.24, 114], [0.46, 88]
  ];
  blades.forEach(([tilt, len], i) => {
    const bx = 46 + i * 36;
    ctx.save();
    ctx.translate(bx, 146);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(-2, -len * 0.6, 0, -len);
    ctx.quadraticCurveTo(14, -len * 0.6, 14, 0);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  });
  return toTexture(addDieCutBorder(c, 6));
}

export const ART_CONSTANTS = { INK, CREAM, BORDER_RIM };
