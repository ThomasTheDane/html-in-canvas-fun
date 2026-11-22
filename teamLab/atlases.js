/**
 * Procedural retina-resolution botanical and Nishikigoi koi atlases painted
 * once onto offscreen 2D canvases and uploaded to WebGL2 textures.
 * Zero external image dependencies, crisp scaling under DPR >= 2.
 */

function uploadCanvasTexture(gl, srcCanvas, mipmap = true) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (mipmap) {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  } else {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

function drawPetalVeins(ctx, length, spread, color, alpha, count = 5) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(t * spread * 0.45, -length * 0.48, t * spread * 0.85, -length * 0.88);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStamenCrown(ctx, count, innerR, outerR, filamentColor, antherColor) {
  ctx.save();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.sin(i * 3.7) * 0.08;
    const len = innerR + (outerR - innerR) * (0.58 + 0.42 * Math.abs(Math.sin(i * 2.13)));
    const sx = Math.cos(a) * (innerR * 0.35);
    const sy = Math.sin(a) * (innerR * 0.35);
    const cx = Math.cos(a + 0.12) * (len * 0.56);
    const cy = Math.sin(a + 0.12) * (len * 0.56);
    const ex = Math.cos(a) * len;
    const ey = Math.sin(a) * len;

    ctx.strokeStyle = filamentColor;
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    ctx.fillStyle = antherColor;
    ctx.globalAlpha = 0.96;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 2.8, 1.9, a + Math.PI * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Luminous soft pistil center
  const cg = ctx.createRadialGradient(0, 0, 1, 0, 0, innerR * 0.95);
  cg.addColorStop(0, 'rgba(255, 245, 196, 0.95)');
  cg.addColorStop(0.55, 'rgba(255, 200, 110, 0.7)');
  cg.addColorStop(1, 'rgba(255, 150, 80, 0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(0, 0, innerR * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Tile 4x4 Botanical Atlas (1024x1024, each cell 256x256).
 * Drawn in bright silky ivory/neutral-tinted values so the shader can shift hues cleanly.
 */
export function createBotanicalAtlas(gl) {
  const size = 1024;
  const cell = 256;
  const half = cell * 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const drawTile = (col, row, fn) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(col * cell + 2, row * cell + 2, cell - 4, cell - 4);
    ctx.clip();
    ctx.translate(col * cell + half, row * cell + half);
    fn(ctx);
    ctx.restore();
  };

  // 0: Sakura (5 notched silky cherry-blossom petals)
  drawTile(0, 0, (c) => {
    for (let i = 0; i < 5; i++) {
      c.save();
      c.rotate((i / 5) * Math.PI * 2 - Math.PI / 2);
      const len = 104;
      const g = c.createRadialGradient(0, -10, 4, 0, -54, 96);
      g.addColorStop(0, 'rgba(225, 125, 150, 0.98)');
      g.addColorStop(0.24, 'rgba(252, 224, 232, 0.96)');
      g.addColorStop(0.78, 'rgba(255, 247, 250, 0.92)');
      g.addColorStop(1, 'rgba(255, 232, 240, 0.56)');

      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, -4);
      c.bezierCurveTo(-48, -32, -52, -88, -14, -len);
      c.quadraticCurveTo(0, -len + 18, 0, -len + 20);
      c.quadraticCurveTo(0, -len + 18, 14, -len);
      c.bezierCurveTo(52, -88, 48, -32, 0, -4);
      c.closePath();
      c.fill();

      c.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      c.lineWidth = 1.2;
      c.stroke();

      drawPetalVeins(c, len * 0.82, 24, 'rgba(195, 100, 126, 0.55)', 0.42, 5);
      c.restore();
    }
    drawStamenCrown(c, 22, 12, 34, 'rgba(248, 225, 185, 0.9)', '#ffe6a3');
  });

  // 1: Tsubaki / Camellia (lush layered overlapping rounded petals)
  drawTile(1, 0, (c) => {
    const drawRing = (count, radius, width, rotOffset, innerCol, outerCol) => {
      for (let i = 0; i < count; i++) {
        c.save();
        c.rotate((i / count) * Math.PI * 2 + rotOffset);
        const g = c.createLinearGradient(0, 0, 0, -radius);
        g.addColorStop(0, innerCol);
        g.addColorStop(0.65, outerCol);
        g.addColorStop(1, 'rgba(255, 252, 250, 0.95)');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, -2);
        c.bezierCurveTo(-width, -radius * 0.25, -width * 1.05, -radius * 0.92, 0, -radius);
        c.bezierCurveTo(width * 1.05, -radius * 0.92, width, -radius * 0.25, 0, -2);
        c.fill();

        c.strokeStyle = 'rgba(255, 245, 248, 0.28)';
        c.lineWidth = 1.4;
        c.stroke();
        drawPetalVeins(c, radius * 0.85, width * 0.58, 'rgba(120, 40, 62, 0.35)', 0.35, 5);
        c.restore();
      }
    };
    drawRing(7, 105, 56, 0.1, 'rgba(165, 130, 145, 0.9)', 'rgba(240, 228, 232, 0.94)');
    drawRing(6, 76, 44, 0.52, 'rgba(182, 146, 160, 0.92)', 'rgba(255, 242, 246, 0.96)');
    drawRing(5, 48, 30, 0.95, 'rgba(155, 118, 132, 0.92)', 'rgba(255, 248, 250, 0.95)');
    drawStamenCrown(c, 28, 10, 29, 'rgba(255, 232, 160, 0.95)', '#fff2b2');
  });

  // 2: Cosmos (8 fluted silky airy petals)
  drawTile(2, 0, (c) => {
    for (let i = 0; i < 8; i++) {
      c.save();
      c.rotate((i / 8) * Math.PI * 2);
      const len = 108;
      const g = c.createLinearGradient(0, -4, 0, -len);
      g.addColorStop(0, 'rgba(205, 150, 175, 0.96)');
      g.addColorStop(0.35, 'rgba(246, 234, 240, 0.95)');
      g.addColorStop(0.88, 'rgba(255, 250, 252, 0.92)');
      g.addColorStop(1, 'rgba(255, 240, 245, 0.52)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, -5);
      c.bezierCurveTo(-18, -32, -32, -74, -22, -len + 6);
      c.quadraticCurveTo(-10, -len - 4, -5, -len + 7);
      c.quadraticCurveTo(0, -len - 5, 5, -len + 7);
      c.quadraticCurveTo(10, -len - 4, 22, -len + 6);
      c.bezierCurveTo(32, -74, 18, -32, 0, -5);
      c.fill();
      drawPetalVeins(c, len * 0.88, 17, 'rgba(155, 95, 125, 0.45)', 0.4, 3);
      c.restore();
    }
    const disk = c.createRadialGradient(0, 0, 2, 0, 0, 21);
    disk.addColorStop(0, '#fff7cc');
    disk.addColorStop(0.65, '#f4bc46');
    disk.addColorStop(1, 'rgba(196, 120, 24, 0)');
    c.fillStyle = disk;
    c.beginPath();
    c.arc(0, 0, 21, 0, Math.PI * 2);
    c.fill();
    drawStamenCrown(c, 16, 11, 20, 'rgba(255, 240, 170, 0.8)', '#fff5cc');
  });

  // 3: Botan / Peony (sumptuous ruffled triple-tiered blossom)
  drawTile(3, 0, (c) => {
    const drawTier = (count, len, width, rot, alpha, tone) => {
      for (let i = 0; i < count; i++) {
        c.save();
        c.rotate((i / count) * Math.PI * 2 + rot + Math.sin(i * 4.3) * 0.09);
        const rLen = len * (0.9 + 0.14 * Math.sin(i * 2.7));
        const g = c.createRadialGradient(0, -rLen * 0.18, 2, 0, -rLen * 0.55, rLen * 0.9);
        g.addColorStop(0, `rgba(${tone - 42}, ${tone - 56}, ${tone - 42}, ${alpha})`);
        g.addColorStop(0.6, `rgba(${tone}, ${tone - 10}, ${tone - 4}, ${alpha})`);
        g.addColorStop(0.95, `rgba(255, 252, 254, ${alpha * 0.95})`);
        g.addColorStop(1, 'rgba(255, 255, 255, 0.25)');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(-width, -rLen * 0.22, -width * 1.15, -rLen * 0.76, -width * 0.45, -rLen * 0.96);
        c.quadraticCurveTo(-width * 0.15, -rLen * 1.07, 0, -rLen * 0.94);
        c.quadraticCurveTo(width * 0.15, -rLen * 1.07, width * 0.45, -rLen * 0.96);
        c.bezierCurveTo(width * 1.15, -rLen * 0.76, width, -rLen * 0.22, 0, 0);
        c.fill();
        c.strokeStyle = 'rgba(255, 255, 255, 0.24)';
        c.lineWidth = 1.1;
        c.stroke();
        c.restore();
      }
    };
    drawTier(9, 108, 42, 0.0, 0.85, 224);
    drawTier(8, 84, 34, 0.35, 0.92, 238);
    drawTier(7, 56, 25, 0.72, 0.95, 248);
    drawTier(5, 34, 18, 1.15, 0.95, 255);
    drawStamenCrown(c, 26, 8, 22, 'rgba(255, 236, 170, 0.85)', '#ffec9e');
  });

  // 4: Kiku / Chrysanthemum (28 delicate quilled glowing rays)
  drawTile(0, 1, (c) => {
    const drawQuills = (count, len, width, rot, alpha) => {
      for (let i = 0; i < count; i++) {
        c.save();
        c.rotate((i / count) * Math.PI * 2 + rot);
        const l = len * (0.91 + 0.09 * Math.sin(i * 3.1));
        const g = c.createLinearGradient(0, 0, 0, -l);
        g.addColorStop(0, `rgba(180, 155, 165, ${alpha})`);
        g.addColorStop(0.55, `rgba(248, 242, 245, ${alpha})`);
        g.addColorStop(1, `rgba(255, 255, 255, ${alpha * 0.95})`);
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, -4);
        c.bezierCurveTo(-width, -l * 0.28, -width * 1.1, -l * 0.82, 0, -l);
        c.bezierCurveTo(width * 1.1, -l * 0.82, width, -l * 0.28, 0, -4);
        c.fill();
        c.restore();
      }
    };
    drawQuills(24, 112, 8.5, 0, 0.84);
    drawQuills(20, 86, 8.0, 0.14, 0.9);
    drawQuills(16, 58, 7.2, 0.28, 0.96);
    drawQuills(11, 33, 6.2, 0.45, 0.98);
    drawStamenCrown(c, 16, 4, 13, 'rgba(255, 236, 172, 0.9)', '#fff3b8');
  });

  // 5: Hasu / Lotus Water Lily (sculpted luminous pointed petals)
  drawTile(1, 1, (c) => {
    const drawCrown = (count, len, width, rot, alpha) => {
      for (let i = 0; i < count; i++) {
        c.save();
        c.rotate((i / count) * Math.PI * 2 + rot);
        const g = c.createLinearGradient(0, -2, 0, -len);
        g.addColorStop(0, `rgba(185, 210, 230, ${alpha * 0.9})`);
        g.addColorStop(0.5, `rgba(242, 248, 255, ${alpha})`);
        g.addColorStop(1, `rgba(255, 255, 255, ${alpha * 0.7})`);
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, -2);
        c.bezierCurveTo(-width, -len * 0.34, -width * 0.85, -len * 0.74, 0, -len);
        c.bezierCurveTo(width * 0.85, -len * 0.74, width, -len * 0.34, 0, -2);
        c.fill();
        c.strokeStyle = 'rgba(255, 255, 255, 0.34)';
        c.lineWidth = 1.1;
        c.stroke();
        drawPetalVeins(c, len * 0.86, width * 0.44, 'rgba(130, 170, 210, 0.45)', 0.38, 3);
        c.restore();
      }
    };
    drawCrown(8, 110, 29, 0.0, 0.82);
    drawCrown(8, 86, 25, Math.PI / 8, 0.9);
    drawCrown(6, 56, 20, 0.25, 0.94);
    drawStamenCrown(c, 22, 8, 25, 'rgba(255, 235, 165, 0.95)', '#ffe994');
  });

  // 6: Silk Poppy (billowing luminous thin cupped translucent petals + velvet core)
  drawTile(2, 1, (c) => {
    for (let i = 0; i < 6; i++) {
      c.save();
      c.rotate((i / 6) * Math.PI * 2 + (i % 2) * 0.1);
      const len = 104 - (i % 2) * 10;
      const g = c.createRadialGradient(0, -8, 12, 0, -len * 0.5, len);
      g.addColorStop(0, 'rgba(62, 42, 58, 0.92)');
      g.addColorStop(0.24, 'rgba(218, 198, 205, 0.92)');
      g.addColorStop(0.75, 'rgba(255, 245, 248, 0.93)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0.56)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, -4);
      c.bezierCurveTo(-60, -20, -68, -86, -18, -len);
      c.quadraticCurveTo(0, -len - 8, 18, -len);
      c.bezierCurveTo(68, -86, 60, -20, 0, -4);
      c.fill();
      drawPetalVeins(c, len * 0.85, 32, 'rgba(255, 255, 255, 0.35)', 0.34, 7);
      c.restore();
    }
    drawStamenCrown(c, 26, 9, 25, 'rgba(80, 60, 88, 0.9)', '#e8d8ff');
  });

  // 7: Ume / Plum Blossom (5 round cupped glowing silk petals)
  drawTile(3, 1, (c) => {
    for (let i = 0; i < 5; i++) {
      c.save();
      c.rotate((i / 5) * Math.PI * 2);
      const g = c.createRadialGradient(0, -52, 8, 0, -46, 56);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      g.addColorStop(0.68, 'rgba(244, 232, 238, 0.93)');
      g.addColorStop(1, 'rgba(210, 175, 192, 0.6)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, -52, 46, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      c.lineWidth = 1.2;
      c.stroke();
      c.restore();
    }
    drawStamenCrown(c, 24, 9, 36, 'rgba(255, 244, 210, 0.95)', '#fff4be');
  });

  // 8: Sculpted Japanese Leaf Sprig (for rich botanical layering under flowers)
  drawTile(0, 2, (c) => {
    const drawLeaf = (rot, len, width) => {
      c.save();
      c.rotate(rot);
      const g = c.createLinearGradient(0, 0, 0, -len);
      g.addColorStop(0, 'rgba(130, 165, 152, 0.92)');
      g.addColorStop(0.55, 'rgba(175, 215, 192, 0.88)');
      g.addColorStop(1, 'rgba(220, 248, 228, 0.45)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, 14);
      c.bezierCurveTo(-width, -len * 0.2, -width * 0.85, -len * 0.72, 0, -len);
      c.bezierCurveTo(width * 0.85, -len * 0.72, width, -len * 0.2, 0, 14);
      c.fill();
      c.strokeStyle = 'rgba(235, 255, 242, 0.38)';
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(0, 10);
      c.lineTo(0, -len * 0.9);
      c.stroke();
      for (let k = 1; k <= 4; k++) {
        const y = -len * (0.14 + k * 0.16);
        const w = width * (0.62 - k * 0.1);
        c.beginPath();
        c.moveTo(0, y);
        c.quadraticCurveTo(-w * 0.55, y - 8, -w, y - 16);
        c.moveTo(0, y);
        c.quadraticCurveTo(w * 0.55, y - 8, w, y - 16);
        c.stroke();
      }
      c.restore();
    };
    drawLeaf(-0.42, 92, 34);
    drawLeaf(0.42, 86, 31);
    drawLeaf(0, 108, 28);
  });

  // 9: Unfurling Luminous Bud
  drawTile(1, 2, (c) => {
    const g = c.createRadialGradient(0, -10, 4, 0, 0, 74);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    g.addColorStop(0.42, 'rgba(255, 232, 242, 0.84)');
    g.addColorStop(0.78, 'rgba(228, 180, 200, 0.32)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, 44, 62, 0, 0, Math.PI * 2);
    c.fill();

    for (let s = -1; s <= 1; s += 2) {
      c.save();
      c.scale(s, 1);
      c.fillStyle = 'rgba(255, 255, 255, 0.72)';
      c.beginPath();
      c.moveTo(0, 44);
      c.bezierCurveTo(-34, 20, -34, -22, 0, -52);
      c.bezierCurveTo(-6, -12, -4, 18, 0, 44);
      c.fill();
      c.restore();
    }
  });

  // 10: Soft Volumetric Radial Light Glow / Bokeh Orb
  drawTile(2, 2, (c) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 118);
    g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.18, 'rgba(255, 255, 255, 0.68)');
    g.addColorStop(0.45, 'rgba(255, 255, 255, 0.22)');
    g.addColorStop(0.75, 'rgba(255, 255, 255, 0.05)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, 118, 0, Math.PI * 2);
    c.fill();
  });

  // 11: Delicate Hydrangea / Blossom Cluster of 5 mini starlets
  drawTile(3, 2, (c) => {
    const pts = [
      [0, 0, 32],
      [-52, -30, 26],
      [48, -32, 25],
      [-36, 44, 24],
      [42, 40, 23]
    ];
    for (const [px, py, r] of pts) {
      c.save();
      c.translate(px, py);
      for (let i = 0; i < 4; i++) {
        c.save();
        c.rotate((i / 4) * Math.PI * 2 + px * 0.02);
        const g = c.createRadialGradient(0, -r * 0.55, 2, 0, -r * 0.5, r * 0.8);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        g.addColorStop(1, 'rgba(215, 224, 240, 0.55)');
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(0, -r * 0.55, r * 0.44, r * 0.56, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      c.fillStyle = '#fff5be';
      c.beginPath();
      c.arc(0, 0, 4.2, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  });

  // 12: Single Drifting Notched Sakura Petal (tinted white -> any hue!)
  drawTile(0, 3, (c) => {
    const g = c.createLinearGradient(0, 68, 0, -78);
    g.addColorStop(0, 'rgba(215, 195, 205, 0.82)');
    g.addColorStop(0.45, 'rgba(255, 250, 252, 0.96)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0.85)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 74);
    c.bezierCurveTo(-54, 42, -56, -42, -16, -78);
    c.quadraticCurveTo(0, -56, 0, -56);
    c.quadraticCurveTo(0, -56, 16, -78);
    c.bezierCurveTo(56, -42, 54, 42, 0, 74);
    c.fill();
    c.strokeStyle = 'rgba(255, 255, 255, 0.48)';
    c.lineWidth = 1.6;
    c.stroke();
  });

  // 13: Single Cupped Curved Petal (Peony / Camellia / Koi-flower scatter)
  drawTile(1, 3, (c) => {
    const g = c.createRadialGradient(-8, -10, 6, 0, 0, 78);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    g.addColorStop(0.7, 'rgba(246, 240, 245, 0.9)');
    g.addColorStop(1, 'rgba(215, 200, 212, 0.35)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 68);
    c.bezierCurveTo(-60, 42, -56, -54, 4, -74);
    c.bezierCurveTo(58, -50, 56, 40, 0, 68);
    c.fill();
  });

  // 14: Slender Silk Chrysanthemum / Lotus Petal
  drawTile(2, 3, (c) => {
    const g = c.createLinearGradient(0, 82, 0, -86);
    g.addColorStop(0, 'rgba(235, 235, 245, 0.5)');
    g.addColorStop(0.5, 'rgba(255, 255, 255, 0.96)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0.85)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 84);
    c.bezierCurveTo(-30, 32, -26, -38, 0, -86);
    c.bezierCurveTo(26, -38, 30, 32, 0, 84);
    c.fill();
  });

  // 15: Translucent Air Bubble / Water Glint Specular Rim (for Fish underwater room!)
  drawTile(3, 3, (c) => {
    const body = c.createRadialGradient(-18, -22, 8, 0, 0, 82);
    body.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
    body.addColorStop(0.68, 'rgba(180, 240, 248, 0.08)');
    body.addColorStop(0.92, 'rgba(215, 252, 255, 0.58)');
    body.addColorStop(1, 'rgba(255, 255, 255, 0)');
    c.fillStyle = body;
    c.beginPath();
    c.arc(0, 0, 82, 0, Math.PI * 2);
    c.fill();

    // Crisp rim highlight
    c.fillStyle = 'rgba(255, 255, 255, 0.88)';
    c.beginPath();
    c.ellipse(-28, -32, 16, 8, -0.7, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(190, 250, 255, 0.55)';
    c.beginPath();
    c.ellipse(26, 32, 9, 4, -0.7, 0, Math.PI * 2);
    c.fill();
  });

  return uploadCanvasTexture(gl, canvas, true);
}

/**
 * Painted 1024x1024 Nishikigoi Koi Atlas:
 * - Rows 0..5 (each 1024x128): 6 ornate Japanese koi varieties painted dorsally
 *   from snout (x=0.04) through body peduncle (x=0.72) to butterfly veil tail (x=0.98).
 * - Bottom band (y=768..1024): translucent silky pectoral fin texture (left side)
 */
export function createKoiAtlas(gl) {
  const width = 1024;
  const height = 1024;
  const rowH = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Helper returning half-width of an authentic plump Nishikigoi torso along x in [0..1]
  function bodyRadius(t) {
    if (t < 0 || t > 0.72) return 0;
    const u = t / 0.72;
    if (u < 0.25) {
      const k = u / 0.25;
      return Math.pow(Math.sin(k * Math.PI * 0.5), 0.72) * 38;
    }
    const k = (u - 0.25) / 0.75;
    return 38 * Math.pow(1 - k * 0.84, 1.38);
  }

  function traceBodyPath(c, yMid) {
    const startX = width * 0.045;
    const bodySpan = width * 0.92;
    c.beginPath();
    c.moveTo(startX, yMid);
    const steps = 40;
    for (let i = 1; i <= steps; i++) {
      const t = (i / steps) * 0.71;
      const x = startX + t * bodySpan;
      const r = bodyRadius(t);
      c.lineTo(x, yMid - r);
    }
    for (let i = steps; i >= 0; i--) {
      const t = (i / steps) * 0.71;
      const x = startX + t * bodySpan;
      const r = bodyRadius(t);
      c.lineTo(x, yMid + r);
    }
    c.closePath();
  }

  function drawTailVeil(c, yMid, baseColor, tipColor, rayColor) {
    const x0 = width * 0.68;
    const x1 = width * 0.99;
    c.save();

    // Soft forked luminous butterfly koi caudal veil
    const grad = c.createLinearGradient(x0, yMid, x1, yMid);
    grad.addColorStop(0, baseColor);
    grad.addColorStop(0.55, tipColor);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    c.fillStyle = grad;

    c.beginPath();
    c.moveTo(x0, yMid - 7);
    c.bezierCurveTo(x0 + 95, yMid - 28, x0 + 185, yMid - 58, x1, yMid - 48);
    c.bezierCurveTo(x1 - 55, yMid - 14, x1 - 60, yMid - 6, x1 - 75, yMid);
    c.bezierCurveTo(x1 - 60, yMid + 6, x1 - 55, yMid + 14, x1, yMid + 48);
    c.bezierCurveTo(x0 + 185, yMid + 58, x0 + 95, yMid + 28, x0, yMid + 7);
    c.closePath();
    c.fill();

    // Delicate lacy veil fin rays
    c.strokeStyle = rayColor;
    c.lineWidth = 1.25;
    for (let r = -7; r <= 7; r++) {
      const frac = r / 7;
      const endY = yMid + frac * 46;
      const endX = x1 - (1 - Math.abs(frac)) * 58;
      c.globalAlpha = 0.25 + (1 - Math.abs(frac)) * 0.16;
      c.beginPath();
      c.moveTo(x0 + 4, yMid + frac * 6);
      c.quadraticCurveTo(x0 + 115, yMid + frac * 22, endX, endY);
      c.stroke();
    }
    c.restore();
  }

  function drawKoiRow(idx, spec) {
    const yMid = idx * rowH + rowH * 0.5;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, idx * rowH, width, rowH);
    ctx.clip();

    // Delicate barbels at snout
    ctx.strokeStyle = spec.barbel;
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(width * 0.068, yMid - 12);
    ctx.quadraticCurveTo(width * 0.032, yMid - 28, width * 0.015, yMid - 21);
    ctx.moveTo(width * 0.068, yMid + 12);
    ctx.quadraticCurveTo(width * 0.032, yMid + 28, width * 0.015, yMid + 21);
    ctx.stroke();

    // Flowing caudal veil tail first (drawn beneath torso edge)
    drawTailVeil(ctx, yMid, spec.tailBase, spec.tailTip, spec.tailRay);

    // Body clip + lustrous gradient base
    ctx.save();
    traceBodyPath(ctx, yMid);
    ctx.clip();

    const bodyG = ctx.createLinearGradient(0, yMid - 40, 0, yMid + 40);
    bodyG.addColorStop(0, spec.flank);
    bodyG.addColorStop(0.5, spec.base);
    bodyG.addColorStop(1, spec.flank);
    ctx.fillStyle = bodyG;
    ctx.fillRect(0, yMid - 50, width, 100);

    // Organic painted lacquer blotches / markings
    for (const p of spec.patches) {
      ctx.save();
      ctx.translate(width * p.x, yMid + p.y);
      ctx.rotate(p.rot || 0);
      const pg = ctx.createRadialGradient(0, 0, p.rx * 0.12, 0, 0, Math.max(p.rx, p.ry));
      pg.addColorStop(0, p.color);
      pg.addColorStop(0.78, p.color);
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pg;
      ctx.scale(1, p.ry / p.rx);
      ctx.beginPath();
      ctx.arc(0, 0, p.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle shimmering crescent fish-scale mesh
    ctx.strokeStyle = spec.scaleColor;
    ctx.lineWidth = 1.05;
    for (let row = -3; row <= 3; row++) {
      for (let col = 0; col < 22; col++) {
        const sx = width * 0.16 + col * 24 + (Math.abs(row) % 2) * 12;
        const sy = yMid + row * 10;
        ctx.beginPath();
        ctx.arc(sx, sy, 8.5, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();
      }
    }

    // Soft side shading for plump cylindrical 3D depth under gallery light
    const cyl = ctx.createLinearGradient(0, yMid - 40, 0, yMid + 40);
    cyl.addColorStop(0, 'rgba(0, 12, 24, 0.34)');
    cyl.addColorStop(0.24, 'rgba(255, 255, 255, 0.04)');
    cyl.addColorStop(0.46, 'rgba(255, 255, 255, 0.24)');
    cyl.addColorStop(0.65, 'rgba(255, 255, 255, 0.04)');
    cyl.addColorStop(1, 'rgba(0, 12, 24, 0.38)');
    ctx.fillStyle = cyl;
    ctx.fillRect(0, yMid - 50, width, 100);

    // Thin gill arc crease behind head
    ctx.strokeStyle = 'rgba(0, 18, 28, 0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(width * 0.16, yMid - 14, 24, -0.95, 0.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width * 0.16, yMid + 14, 24, -0.4, 0.95);
    ctx.stroke();

    // Flowing semi-translucent dorsal spine fin down the midline
    const df = ctx.createLinearGradient(width * 0.27, yMid, width * 0.62, yMid);
    df.addColorStop(0, 'rgba(255, 255, 255, 0)');
    df.addColorStop(0.2, spec.dorsal);
    df.addColorStop(0.85, spec.dorsal);
    df.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = df;
    ctx.beginPath();
    ctx.moveTo(width * 0.27, yMid);
    ctx.quadraticCurveTo(width * 0.44, yMid - 10, width * 0.6, yMid - 3);
    ctx.lineTo(width * 0.6, yMid + 3);
    ctx.quadraticCurveTo(width * 0.44, yMid + 10, width * 0.27, yMid);
    ctx.fill();

    ctx.restore();

    // Soft glossy eyes sitting neatly near head edge
    for (const s of [-1, 1]) {
      const ex = width * 0.105;
      const ey = yMid + s * 17.5;
      ctx.fillStyle = 'rgba(10, 14, 20, 0.92)';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 5.2, 3.2, s * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(220, 252, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(ex - 1.4, ey - s * 0.6, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // 0: Kohaku — porcelain pearl-white & bold lacquer vermilion-red
  drawKoiRow(0, {
    base: '#fbf8f2',
    flank: '#cfd8df',
    scaleColor: 'rgba(195, 205, 214, 0.22)',
    barbel: 'rgba(248, 224, 212, 0.68)',
    dorsal: 'rgba(255, 240, 232, 0.48)',
    tailBase: 'rgba(250, 246, 240, 0.72)',
    tailTip: 'rgba(255, 216, 206, 0.34)',
    tailRay: 'rgba(255, 255, 255, 0.5)',
    patches: [
      { x: 0.125, y: -2, rx: 48, ry: 23, color: '#ee3f22' },
      { x: 0.285, y: -5, rx: 94, ry: 34, color: '#e8371c', rot: 0.1 },
      { x: 0.46, y: 6, rx: 72, ry: 27, color: '#ee4625', rot: -0.15 },
      { x: 0.61, y: -2, rx: 42, ry: 18, color: '#df3318' }
    ]
  });

  // 1: Taisho Sanke — alabaster white, warm coral-red & velvety sumi ink dapples
  drawKoiRow(1, {
    base: '#f6f2ea',
    flank: '#c8d1d8',
    scaleColor: 'rgba(170, 185, 198, 0.2)',
    barbel: 'rgba(245, 236, 225, 0.65)',
    dorsal: 'rgba(255, 248, 238, 0.45)',
    tailBase: 'rgba(244, 238, 228, 0.7)',
    tailTip: 'rgba(232, 242, 248, 0.32)',
    tailRay: 'rgba(255, 255, 255, 0.5)',
    patches: [
      { x: 0.18, y: 8, rx: 66, ry: 28, color: '#ea4e24', rot: -0.1 },
      { x: 0.37, y: -7, rx: 84, ry: 29, color: '#ef4520', rot: 0.08 },
      { x: 0.56, y: 4, rx: 52, ry: 21, color: '#de3a1b' },
      { x: 0.25, y: -12, rx: 28, ry: 14, color: '#1b1d28' },
      { x: 0.41, y: 14, rx: 32, ry: 15, color: '#1a1d26' },
      { x: 0.52, y: -6, rx: 22, ry: 11, color: '#1d202b' },
      { x: 0.65, y: 2, rx: 16, ry: 8, color: '#191b24' }
    ]
  });

  // 2: Yamabuki Ogon — gleaming liquid amber gold & pearl champagne
  drawKoiRow(2, {
    base: '#ffd866',
    flank: '#e49f28',
    scaleColor: 'rgba(255, 244, 185, 0.36)',
    barbel: 'rgba(255, 222, 130, 0.74)',
    dorsal: 'rgba(255, 246, 196, 0.58)',
    tailBase: 'rgba(255, 218, 120, 0.72)',
    tailTip: 'rgba(255, 245, 198, 0.34)',
    tailRay: 'rgba(255, 248, 200, 0.6)',
    patches: [
      { x: 0.24, y: 0, rx: 120, ry: 32, color: 'rgba(255, 232, 128, 0.65)' },
      { x: 0.48, y: 0, rx: 95, ry: 22, color: 'rgba(255, 186, 56, 0.45)' }
    ]
  });

  // 3: Showa / Vermilion Flame — glowing tangerine/orange silk, dark charcoal-ink bands
  drawKoiRow(3, {
    base: '#ff6c2c',
    flank: '#d43a15',
    scaleColor: 'rgba(255, 206, 160, 0.25)',
    barbel: 'rgba(255, 190, 130, 0.7)',
    dorsal: 'rgba(255, 234, 198, 0.48)',
    tailBase: 'rgba(255, 136, 68, 0.66)',
    tailTip: 'rgba(255, 226, 196, 0.34)',
    tailRay: 'rgba(255, 232, 206, 0.55)',
    patches: [
      { x: 0.15, y: 0, rx: 52, ry: 28, color: '#fff3e8' },
      { x: 0.31, y: -6, rx: 64, ry: 26, color: '#fff4ea' },
      { x: 0.46, y: 6, rx: 52, ry: 26, color: '#171923' },
      { x: 0.24, y: 12, rx: 36, ry: 17, color: '#181b25' },
      { x: 0.59, y: -4, rx: 38, ry: 16, color: '#fff3e6' }
    ]
  });

  // 4: Platinum Ogon — luminous moonlit silver pearl & icy cyan shimmer
  drawKoiRow(4, {
    base: '#f1f9fc',
    flank: '#9fd0df',
    scaleColor: 'rgba(255, 255, 255, 0.44)',
    barbel: 'rgba(218, 248, 255, 0.72)',
    dorsal: 'rgba(255, 255, 255, 0.64)',
    tailBase: 'rgba(224, 248, 255, 0.72)',
    tailTip: 'rgba(182, 240, 252, 0.36)',
    tailRay: 'rgba(255, 255, 255, 0.6)',
    patches: [
      { x: 0.3, y: 0, rx: 130, ry: 26, color: 'rgba(255, 255, 255, 0.7)' },
      { x: 0.14, y: 0, rx: 34, ry: 18, color: 'rgba(255, 232, 238, 0.35)' }
    ]
  });

  // 5: Asagi / Shusui — radiant midnight indigo scales & glowing coral belly sheen
  drawKoiRow(5, {
    base: '#5a99c2',
    flank: '#ff7d57',
    scaleColor: 'rgba(212, 244, 255, 0.38)',
    barbel: 'rgba(255, 198, 174, 0.7)',
    dorsal: 'rgba(176, 236, 255, 0.46)',
    tailBase: 'rgba(255, 162, 134, 0.62)',
    tailTip: 'rgba(178, 238, 252, 0.34)',
    tailRay: 'rgba(255, 244, 236, 0.52)',
    patches: [
      { x: 0.11, y: 0, rx: 46, ry: 22, color: '#e6f5fa' },
      { x: 0.35, y: 0, rx: 145, ry: 20, color: '#2b5f8c' },
      { x: 0.25, y: -26, rx: 50, ry: 14, color: '#ff6944' },
      { x: 0.25, y: 26, rx: 50, ry: 14, color: '#ff6944' }
    ]
  });

  // Translucent scalloped butterfly pectoral fin (stored at y: 768..1024, x: 0..512)
  ctx.save();
  ctx.translate(160, 896);
  const fg = ctx.createRadialGradient(0, 0, 12, 0, 0, 135);
  fg.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  fg.addColorStop(0.55, 'rgba(244, 252, 255, 0.34)');
  fg.addColorStop(1, 'rgba(244, 252, 255, 0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(60, -24, 152, -74, 210, -14);
  ctx.bezierCurveTo(222, 46, 138, 94, 48, 80);
  ctx.bezierCurveTo(18, 60, 8, 24, 0, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 8; i++) {
    const a = -0.35 + (i / 7) * 1.15;
    const len = 148 + Math.sin(i * 0.7) * 44;
    ctx.beginPath();
    ctx.moveTo(8, 2);
    ctx.quadraticCurveTo(Math.cos(a) * len * 0.5, Math.sin(a) * len * 0.45, Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();

  return uploadCanvasTexture(gl, canvas, false);
}
