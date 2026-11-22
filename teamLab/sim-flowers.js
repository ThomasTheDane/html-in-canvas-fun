/**
 * Exhibit I: Flowers and People (Borderless · Azabudai Hills)
 * Instanced high-craft botanical bloom & petal particle field rendered in WebGL2.
 * Supports ambient perimeter garden blooms, smooth seasonal color shifts, cursor-driven
 * blooming trails, dwell-bloom clusters, fast-sweep petal scatter, and click bouquet bursts.
 */

const MAX_INSTANCES = 900;

// Curated lush teamLab seasonal palettes (RGB 0..1)
const PALETTES = [
  // Spring — Sakura / Magnolia / Plum
  [
    [1.0, 0.72, 0.83],
    [0.98, 0.44, 0.62],
    [1.0, 0.88, 0.92],
    [0.95, 0.34, 0.48],
    [0.98, 0.68, 0.56],
    [0.86, 0.62, 0.98]
  ],
  // Summer — Iris / Hydrangea / Lotus / Rose
  [
    [0.56, 0.74, 1.0],
    [0.42, 0.86, 0.96],
    [0.74, 0.58, 1.0],
    [0.98, 0.58, 0.78],
    [0.92, 0.95, 1.0],
    [0.98, 0.42, 0.68]
  ],
  // Autumn — Cosmos / Dahlia / Kiku gold
  [
    [1.0, 0.54, 0.34],
    [0.98, 0.28, 0.44],
    [1.0, 0.78, 0.34],
    [0.94, 0.36, 0.64],
    [1.0, 0.86, 0.68],
    [0.82, 0.24, 0.52]
  ],
  // Winter — Camellia scarlet / Pale plum / Gold
  [
    [0.96, 0.22, 0.32],
    [1.0, 0.92, 0.94],
    [0.94, 0.42, 0.56],
    [0.99, 0.72, 0.44],
    [0.80, 0.68, 0.96],
    [0.98, 0.30, 0.42]
  ]
];

const LEAF_COLORS = [
  [0.16, 0.48, 0.36],
  [0.21, 0.54, 0.40],
  [0.12, 0.40, 0.40],
  [0.26, 0.50, 0.32]
];

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function easeOutBack(t) {
  const c1 = 1.45;
  const c3 = c1 + 1;
  const x = clamp(t, 0, 1) - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
}

function mixPalette(seasonFloat, slotIdx) {
  const wrapped = ((seasonFloat % 4) + 4) % 4;
  const s0 = Math.floor(wrapped) % 4;
  const s1 = (s0 + 1) % 4;
  const frac = wrapped - Math.floor(wrapped);
  const slot = ((Math.floor(slotIdx) % PALETTES[s0].length) + PALETTES[s0].length) % PALETTES[s0].length;
  const c0 = PALETTES[s0][slot];
  const c1 = PALETTES[s1][slot % PALETTES[s1].length];
  return [
    c0[0] + (c1[0] - c0[0]) * frac,
    c0[1] + (c1[1] - c0[1]) * frac,
    c0[2] + (c1[2] - c0[2]) * frac
  ];
}

export class FlowersSim {
  constructor() {
    this.blooms = [];
    this.petals = [];
    this.motes = [];
    this.width = 1280;
    this.height = 800;
    this.season = 0.08;
    this.lastTrailX = -9999;
    this.lastTrailY = -9999;
    this.dwellTimer = 0;
    this.dwellCooldown = 0;
    this.ambientTimer = 0;
    this.seeded = false;

    // Interleaved float scratch buffers (11 floats per instance: xform4 + color4 + params3)
    this.backData = new Float32Array(MAX_INSTANCES * 11);
    this.backCount = 0;
    this.glowData = new Float32Array(MAX_INSTANCES * 11);
    this.glowCount = 0;
    this.frontData = new Float32Array(MAX_INSTANCES * 11);
    this.frontCount = 0;
  }

  resize(w, h) {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    if (!this.seeded) {
      this.seedGarden();
      this.seeded = true;
    }
  }

  seedGarden() {
    this.blooms.length = 0;
    this.petals.length = 0;
    this.motes.length = 0;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.5;

    // Seed an artful curving botanical wreath framing the central marketing copy
    const clusters = [
      [0.08, 0.24, 10],
      [0.14, 0.72, 11],
      [0.24, 0.88, 7],
      [0.90, 0.20, 10],
      [0.86, 0.74, 11],
      [0.74, 0.14, 7],
      [0.26, 0.13, 6],
      [0.76, 0.87, 7],
      [0.05, 0.48, 7],
      [0.95, 0.48, 7]
    ];

    for (const [nx, ny, count] of clusters) {
      const bx = nx * w;
      const by = ny * h;
      for (let i = 0; i < count; i++) {
        const angle = rand(0, Math.PI * 2);
        const radius = rand(0, Math.min(w, h) * 0.14);
        const x = bx + Math.cos(angle) * radius;
        const y = by + Math.sin(angle) * radius;
        const dx = (x - cx) / (w * 0.5);
        const dy = (y - cy) / (h * 0.5);
        // Leave calm breathing frame near exact headline center
        if (dx * dx * 1.4 + dy * dy * 1.8 < 0.16) continue;
        this.spawnBloom(x, y, {
          preAge: rand(0.9, 5.5),
          size: rand(44, 128),
          isAmbient: true,
          withLeaves: i % 2 === 0
        });
      }
    }

    // Drifting ambient petals
    for (let i = 0; i < 42; i++) {
      this.spawnPetal(rand(0, w), rand(0, h), rand(-14, 18), rand(8, 28), rand(0, 5), {
        front: i % 3 === 0,
        preAge: rand(0, 4)
      });
    }

    // Soft floating bioluminescent pollen motes
    for (let i = 0; i < 48; i++) {
      this.motes.push({
        x: rand(0, w),
        y: rand(0, h),
        vx: rand(-10, 10),
        vy: rand(-16, -4),
        size: rand(12, 34),
        phase: rand(0, Math.PI * 2),
        alpha: rand(0.18, 0.52),
        slot: Math.floor(rand(0, 6)),
        front: i % 3 === 0
      });
    }
  }

  spawnBloom(x, y, opts = {}) {
    const slot = opts.slot !== undefined ? opts.slot : Math.floor(rand(0, 6));
    const species = opts.species !== undefined ? opts.species : Math.floor(rand(0, 8));
    const col = mixPalette(this.season + rand(-0.18, 0.18), slot);
    const maxSize = opts.size || rand(48, 122);
    const lifespan = opts.lifespan || rand(6.8, 13.5);
    const age = opts.preAge || 0;
    const withLeaves = opts.withLeaves !== undefined ? opts.withLeaves : Math.random() < 0.62;

    if (this.blooms.length > 235) {
      // Gently retire the oldest ambient bloom with least impact
      let oldestIdx = 0;
      let maxRatio = -1;
      for (let i = 0; i < this.blooms.length; i++) {
        const b = this.blooms[i];
        const ratio = b.age / b.lifespan;
        if (ratio > maxRatio) {
          maxRatio = ratio;
          oldestIdx = i;
        }
      }
      this.blooms.splice(oldestIdx, 1);
    }

    const lc = LEAF_COLORS[Math.floor(rand(0, LEAF_COLORS.length))];
    this.blooms.push({
      x,
      y,
      originX: x,
      originY: y,
      species,
      r: col[0],
      g: col[1],
      b: col[2],
      size: maxSize,
      rot: rand(0, Math.PI * 2),
      rotSpeed: rand(-0.24, 0.24),
      age,
      growTime: opts.growTime || rand(0.58, 1.15),
      lifespan,
      swayPhase: rand(0, Math.PI * 2),
      swayAmp: rand(3, 10),
      depth: opts.front ? 1 : 0,
      hasLeaf: withLeaves,
      leafRot: rand(0, Math.PI * 2),
      leafScale: maxSize * rand(0.75, 1.05),
      leafColor: lc,
      scattered: false,
      scatterCooldown: 0,
      alphaBias: opts.alphaBias || rand(0.78, 0.98),
      glowBoost: opts.glowBoost || 0.85
    });
  }

  spawnPetal(x, y, vx, vy, slot, opts = {}) {
    if (this.petals.length > 260) {
      this.petals.shift();
    }
    const c = opts.rgb || mixPalette(this.season, slot);
    this.petals.push({
      x,
      y,
      vx,
      vy,
      r: c[0],
      g: c[1],
      b: c[2],
      size: opts.size || rand(13, 28),
      tile: 12 + Math.floor(rand(0, 3)),
      rot: rand(0, Math.PI * 2),
      vRot: rand(-2.8, 2.8),
      tumble: rand(0, Math.PI * 2),
      tumbleSpeed: rand(1.6, 4.4),
      age: opts.preAge || 0,
      life: opts.life || rand(3.5, 6.8),
      front: Boolean(opts.front),
      phase: rand(0, Math.PI * 2)
    });
  }

  onPointerMove(x, y, vx, vy, speed) {
    const dx = x - this.lastTrailX;
    const dy = y - this.lastTrailY;
    const dist = Math.hypot(dx, dy);

    // Paint blooming trail whenever moving smoothly across the canvas
    if (dist > 28) {
      this.lastTrailX = x;
      this.lastTrailY = y;
      this.dwellTimer = 0;

      const isFast = speed > 620;
      const spread = isFast ? 36 : 24;
      const count = isFast ? 1 : (dist > 64 ? 2 : 1);

      for (let i = 0; i < count; i++) {
        const bx = x + rand(-spread, spread);
        const by = y + rand(-spread, spread);
        this.spawnBloom(bx, by, {
          size: isFast ? rand(38, 76) : rand(46, 108),
          growTime: rand(0.42, 0.82),
          lifespan: rand(5.2, 10.5),
          glowBoost: 1.0,
          withLeaves: Math.random() < 0.72
        });
      }

      // Delicate cluster of tiny hydrangea buds off to the edge of the trail
      if (Math.random() < 0.42) {
        this.spawnBloom(x + rand(-48, 48), y + rand(-48, 48), {
          species: 11,
          size: rand(36, 62),
          growTime: rand(0.38, 0.7),
          lifespan: rand(4.6, 8.2),
          withLeaves: false,
          alphaBias: 0.75
        });
      }

      // Sweep nearby fully opened blooms -> scatter floating silk petals in wind wake!
      if (speed > 260) {
        for (let i = 0; i < this.blooms.length; i++) {
          const b = this.blooms[i];
          if (b.scatterCooldown > 0 || b.age < 0.35) continue;
          const bdx = b.x - x;
          const bdy = b.y - y;
          const d = Math.hypot(bdx, bdy);
          if (d < b.size * 0.95 + 48) {
            const shedCount = speed > 720 ? 3 : 2;
            for (let k = 0; k < shedCount; k++) {
              const pSpeed = rand(45, 165);
              const ang = Math.atan2(vy, vx) + rand(-1.05, 1.05);
              this.spawnPetal(
                b.x + rand(-b.size * 0.25, b.size * 0.25),
                b.y + rand(-b.size * 0.25, b.size * 0.25),
                Math.cos(ang) * pSpeed + vx * 0.14,
                Math.sin(ang) * pSpeed + vy * 0.12 - rand(10, 35),
                0,
                {
                  rgb: [b.r, b.g, b.b],
                  size: rand(13, 25),
                  front: Math.random() < 0.45,
                  life: rand(2.8, 5.4)
                }
              );
            }
            b.scatterCooldown = 0.65;
            if (speed > 860 && b.age > 1.2) {
              // Fast sweeping gesture gently hastens petal shedding / withering
              b.age = Math.max(b.age, b.lifespan - 1.15);
            }
          }
        }
      }

      // Always drop 1-2 wispy airborne petals when gliding fast
      if (isFast) {
        const slot = Math.floor(rand(0, 6));
        this.spawnPetal(
          x + rand(-12, 12),
          y + rand(-12, 12),
          vx * 0.18 + rand(-36, 36),
          vy * 0.14 - rand(15, 50),
          slot,
          { size: rand(12, 24), front: Math.random() < 0.55 }
        );
      }
    }
  }

  onClick(x, y) {
    // Lush radiant seasonal bouquet burst right at click coordinate
    const coreSlot = Math.floor(rand(0, 6));
    const count = 9;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + rand(-0.28, 0.28);
      const dist = i === 0 ? 0 : rand(26, 94);
      this.spawnBloom(
        x + Math.cos(ang) * dist,
        y + Math.sin(ang) * dist,
        {
          slot: (coreSlot + (i % 3)) % 6,
          size: i === 0 ? rand(98, 134) : rand(44, 96),
          growTime: rand(0.32, 0.72),
          lifespan: rand(6.5, 11.2),
          withLeaves: i % 2 === 0,
          glowBoost: 1.25
        }
      );
    }
    // Luminous puff of scattering petals
    for (let i = 0; i < 18; i++) {
      const ang = rand(0, Math.PI * 2);
      const spd = rand(40, 175);
      this.spawnPetal(
        x + Math.cos(ang) * rand(4, 20),
        y + Math.sin(ang) * rand(4, 20),
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - rand(10, 40),
        (coreSlot + i) % 6,
        { front: i % 2 === 0, size: rand(13, 27), life: rand(2.9, 5.6) }
      );
    }
  }

  update(dt, time, cursor, reducedMotion) {
    const rate = reducedMotion ? 0.28 : 1.0;
    const d = dt * rate;
    // Slow continuous cycling of a year's seasons (~18 seconds per quarter season)
    this.season = (this.season + d * 0.055) % 4;

    const w = this.width;
    const h = this.height;

    // Standing still makes flowers quietly bud densely around the hand (true teamLab rule!)
    if (cursor.active && cursor.speed < 28 && !reducedMotion) {
      this.dwellTimer += dt;
      this.dwellCooldown -= dt;
      if (this.dwellTimer > 0.35 && this.dwellCooldown <= 0) {
        const ang = rand(0, Math.PI * 2);
        const rad = rand(18, 92);
        this.spawnBloom(cursor.x + Math.cos(ang) * rad, cursor.y + Math.sin(ang) * rad, {
          size: rand(44, 102),
          growTime: rand(0.55, 1.05),
          lifespan: rand(6.2, 11.0),
          withLeaves: Math.random() < 0.7
        });
        this.dwellCooldown = rand(0.32, 0.62);
      }
    } else {
      this.dwellTimer = 0;
    }

    // Gentle perpetual perimeter regeneration so the borderless garden stays lush forever
    this.ambientTimer += d;
    if (this.ambientTimer > 0.42 && this.blooms.length < 155) {
      this.ambientTimer = 0;
      const edge = Math.random();
      let ax, ay;
      if (edge < 0.38) {
        ax = rand(0.02, 0.26) * w;
        ay = rand(0.06, 0.94) * h;
      } else if (edge < 0.76) {
        ax = rand(0.74, 0.98) * w;
        ay = rand(0.06, 0.94) * h;
      } else if (edge < 0.88) {
        ax = rand(0.16, 0.84) * w;
        ay = rand(0.03, 0.22) * h;
      } else {
        ax = rand(0.16, 0.84) * w;
        ay = rand(0.79, 0.98) * h;
      }
      this.spawnBloom(ax, ay, {
        size: rand(48, 126),
        growTime: rand(0.85, 1.55),
        lifespan: rand(8.0, 15.0),
        withLeaves: Math.random() < 0.6
      });
    }

    // Update blooms
    for (let i = this.blooms.length - 1; i >= 0; i--) {
      const b = this.blooms[i];
      b.age += d;
      if (b.scatterCooldown > 0) b.scatterCooldown -= dt;
      b.rot += b.rotSpeed * d;
      b.x = b.originX + Math.sin(time * 0.65 + b.swayPhase) * b.swayAmp;
      b.y = b.originY + Math.cos(time * 0.52 + b.swayPhase * 1.3) * (b.swayAmp * 0.7);

      // Emit a few trailing petals right as a bloom gently withers
      if (!b.scattered && b.age > b.lifespan - 0.85) {
        b.scattered = true;
        if (!reducedMotion && b.species < 8) {
          for (let k = 0; k < 2; k++) {
            this.spawnPetal(
              b.x + rand(-16, 16),
              b.y + rand(-16, 16),
              rand(-22, 26),
              rand(10, 32),
              0,
              { rgb: [b.r, b.g, b.b], size: rand(12, 22), front: Math.random() < 0.3 }
            );
          }
        }
      }
      if (b.age >= b.lifespan) {
        this.blooms.splice(i, 1);
      }
    }

    // Update drifting fallen petals
    for (let i = this.petals.length - 1; i >= 0; i--) {
      const p = this.petals[i];
      p.age += d;
      const swayX = Math.sin(time * 1.45 + p.phase) * 28;
      const drag = Math.pow(0.45, d);
      p.vx = p.vx * drag + 8 * d;
      p.vy = p.vy * Math.pow(0.72, d) + 22 * d;
      p.x += (p.vx + swayX) * d;
      p.y += p.vy * d;
      p.rot += p.vRot * d;
      p.tumble += p.tumbleSpeed * d;
      if (p.age >= p.life || p.y > h + 60 || p.x < -80 || p.x > w + 80) {
        this.petals.splice(i, 1);
      }
    }

    // Keep soft foreground bokeh petals sparse & poetic
    if (!reducedMotion && this.petals.length < 34 && Math.random() < d * 4.5) {
      this.spawnPetal(rand(-20, w + 20), -20, rand(-16, 22), rand(18, 36), Math.floor(rand(0, 6)), {
        front: Math.random() < 0.35,
        life: rand(6.0, 10.5)
      });
    }

    // Update golden floating pollen motes
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      m.x += (m.vx + Math.sin(time * 0.7 + m.phase) * 10) * d;
      m.y += m.vy * d;
      if (m.y < -30) {
        m.y = h + 30;
        m.x = rand(0, w);
      }
      if (m.x < -30) m.x = w + 30;
      if (m.x > w + 30) m.x = -30;
    }
  }

  /**
   * Packs live sprite instances into flat GPU Float32Arrays:
   *  - back: leaves, blossoms, back petals (normal premul alpha behind live DOM)
   *  - glow: warm soft ambient bloom halos behind blossoms (additive)
   *  - front: sparse floating silk petals & pollen drifting directly OVER the HTML letters!
   */
  packBuffers(opacity, time) {
    let bc = 0;
    let gc = 0;
    let fc = 0;
    const bd = this.backData;
    const gd = this.glowData;
    const fd = this.frontData;

    const push = (arr, idx, x, y, sx, sy, r, g, b, a, rot, tile, glow) => {
      const o = idx * 11;
      arr[o] = x;
      arr[o + 1] = y;
      arr[o + 2] = sx;
      arr[o + 3] = sy;
      arr[o + 4] = r;
      arr[o + 5] = g;
      arr[o + 6] = b;
      arr[o + 7] = a;
      arr[o + 8] = rot;
      arr[o + 9] = tile;
      arr[o + 10] = glow;
    };

    // 1. Soft colored radial bloom glow pools (tile 10)
    for (let i = 0; i < this.blooms.length && gc < MAX_INSTANCES; i++) {
      const b = this.blooms[i];
      const growT = clamp(b.age / b.growTime, 0, 1);
      const fadeOut = clamp((b.lifespan - b.age) / 1.5, 0, 1);
      const env = Math.sin(growT * Math.PI * 0.5) * fadeOut;
      const gSize = b.size * (1.85 + 0.2 * Math.sin(time + b.swayPhase));
      const ga = env * 0.2 * opacity;
      if (ga > 0.008) {
        push(gd, gc++, b.x, b.y, gSize, gSize, b.r, b.g, b.b, ga, 0, 10, 0.25);
      }
    }

    // 2. Crisp botanical leaves beneath flowers (tile 8)
    for (let i = 0; i < this.blooms.length && bc < MAX_INSTANCES; i++) {
      const b = this.blooms[i];
      if (!b.hasLeaf) continue;
      const growT = clamp(b.age / (b.growTime * 1.15), 0, 1);
      const fadeOut = clamp((b.lifespan - b.age) / 1.3, 0, 1);
      const sc = easeOutBack(growT) * b.leafScale * (0.85 + 0.15 * fadeOut);
      const a = fadeOut * Math.min(1, growT * 1.8) * 0.72 * opacity;
      if (a > 0.01) {
        push(
          bd,
          bc++,
          b.x + Math.cos(b.leafRot) * (b.size * 0.25),
          b.y + Math.sin(b.leafRot) * (b.size * 0.25),
          sc * 1.15,
          sc * 1.15,
          b.leafColor[0],
          b.leafColor[1],
          b.leafColor[2],
          a,
          b.leafRot + Math.sin(time * 0.9 + b.swayPhase) * 0.08,
          8,
          0.0
        );
      }
    }

    // 3. Layered luminous blossoms themselves (tiles 0..7, 11)
    for (let i = 0; i < this.blooms.length && bc < MAX_INSTANCES; i++) {
      const b = this.blooms[i];
      const growT = clamp(b.age / b.growTime, 0, 1);
      const fadeOut = clamp((b.lifespan - b.age) / 1.35, 0, 1);
      const easeScale = easeOutBack(growT);
      const pulse = 1.0 + Math.sin(time * 1.2 + b.swayPhase) * 0.032;
      const s = b.size * easeScale * (0.72 + 0.28 * fadeOut) * pulse;
      const a = fadeOut * Math.min(1, growT * 2.4) * b.alphaBias * opacity;
      if (a <= 0.01 || s <= 1) continue;
      const freshGlow = Math.max(0, 1 - growT * 1.1) * b.glowBoost * 0.85 + 0.14;
      push(bd, bc++, b.x, b.y, s, s, b.r, b.g, b.b, a, b.rot, b.species, freshGlow);
    }

    // 4. Drifting detached fluttering petals (back & front split!)
    for (let i = 0; i < this.petals.length; i++) {
      const p = this.petals[i];
      const fadeIn = clamp(p.age / 0.28, 0, 1);
      const fadeOut = clamp((p.life - p.age) / 1.1, 0, 1);
      const a = fadeIn * fadeOut * (p.front ? 0.72 : 0.68) * opacity;
      if (a <= 0.01) continue;
      // 3D tumbling foreshortening along width
      const tilt = 0.28 + 0.72 * Math.abs(Math.cos(p.tumble));
      const sx = p.size * tilt;
      const sy = p.size * (0.78 + 0.22 * Math.abs(Math.sin(p.tumble * 0.7)));
      if (p.front && fc < MAX_INSTANCES) {
        push(fd, fc++, p.x, p.y, sx, sy, p.r, p.g, p.b, a, p.rot, p.tile, 0.35);
      } else if (bc < MAX_INSTANCES) {
        push(bd, bc++, p.x, p.y, sx, sy, p.r, p.g, p.b, a, p.rot, p.tile, 0.25);
      }
    }

    // 5. Soft glowing golden pollen bokeh dust
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const col = mixPalette(this.season, m.slot);
      const shimmer = 0.55 + 0.45 * Math.sin(time * 2.1 + m.phase);
      const a = m.alpha * shimmer * opacity * (m.front ? 0.46 : 0.34);
      if (m.front && fc < MAX_INSTANCES) {
        push(fd, fc++, m.x, m.y, m.size, m.size, col[0], col[1], col[2], a, 0, 10, 0.4);
      } else if (gc < MAX_INSTANCES) {
        push(gd, gc++, m.x, m.y, m.size * 1.4, m.size * 1.4, col[0], col[1], col[2], a, 0, 10, 0.5);
      }
    }

    this.backCount = bc;
    this.glowCount = gc;
    this.frontCount = fc;
  }

  getAccentColor() {
    return mixPalette(this.season, 1);
  }
}
