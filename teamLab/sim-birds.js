/**
 * Exhibit II: Crows are Chased and the Chasing Crows are Destined to be Chased
 * Articulated luminous flying crows (Yatagarasu) with dynamic flapping feathered
 * wing silhouettes, boid/chase cursor-following flight physics, glowing spatial
 * calligraphy ribbon trails that fade gracefully over time, and petal-spark flares.
 */

const BIRD_COUNT = 13;
const TRAIL_SAMPLES = 96;
const MAX_SPARKS = 260;

// Signature radiant spatial calligraphy ribbon spectrum (head -> tail shift)
const BIRD_PALETTES = [
  { head: [1.0, 0.94, 0.78], mid: [1.0, 0.56, 0.28], tail: [0.68, 0.20, 0.52] }, // molten gold -> amber -> rose
  { head: [0.96, 0.96, 1.0], mid: [0.46, 0.84, 1.0], tail: [0.24, 0.32, 0.92] }, // pearl -> azure -> indigo
  { head: [1.0, 0.90, 0.92], mid: [0.98, 0.42, 0.62], tail: [0.48, 0.20, 0.82] }, // blossom pearl -> sakura -> violet
  { head: [1.0, 0.96, 0.84], mid: [0.98, 0.72, 0.28], tail: [0.88, 0.28, 0.34] }, // amber gold -> vermilion
  { head: [0.92, 1.0, 0.98], mid: [0.38, 0.94, 0.84], tail: [0.22, 0.46, 0.88] }  // jade light -> turquoise -> cobalt
];

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function lerpColor(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ];
}

export class BirdsSim {
  constructor() {
    this.width = 1280;
    this.height = 800;
    this.birds = [];
    this.sparks = [];
    this.dust = [];
    this.seeded = false;
    this.flareCooldown = 0;

    // Ribbon vertex packing: pos(2), uv(2), color(4) = 8 floats per vertex (GL_TRIANGLES: 6 verts/segment)
    const maxRibbonVerts = BIRD_COUNT * (TRAIL_SAMPLES + 2) * 6 * 2;
    this.ribbonBack = new Float32Array(maxRibbonVerts * 8);
    this.ribbonBackCount = 0;
    this.ribbonFront = new Float32Array(maxRibbonVerts * 8);
    this.ribbonFrontCount = 0;

    // Articulated triangle bird meshes: pos(2), color(4), rim(1) = 7 floats per vertex (38 tris = 114 verts/bird)
    this.birdBack = new Float32Array(BIRD_COUNT * 128 * 7);
    this.birdBackCount = 0;
    this.birdFront = new Float32Array(BIRD_COUNT * 128 * 7);
    this.birdFrontCount = 0;

    // Sparks/petals emitted on crow close passes & clicks (uses botanical atlas!)
    this.sparkData = new Float32Array((MAX_SPARKS + 80) * 11);
    this.sparkCount = 0;
  }

  resize(w, h) {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    if (!this.seeded) {
      this.seedFlock();
      this.seeded = true;
    }
  }

  seedFlock() {
    this.birds.length = 0;
    this.dust.length = 0;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.5;

    for (let i = 0; i < BIRD_COUNT; i++) {
      const ang = (i / BIRD_COUNT) * Math.PI * 2;
      const rx = w * rand(0.18, 0.42);
      const ry = h * rand(0.18, 0.38);
      const x = cx + Math.cos(ang) * rx;
      const y = cy + Math.sin(ang) * ry;
      const heading = ang + Math.PI * 0.5 + rand(-0.35, 0.35);
      const speed = rand(210, 310);

      const bird = {
        id: i,
        x,
        y,
        vx: Math.cos(heading) * speed,
        vy: Math.sin(heading) * speed,
        z: rand(-0.9, 0.85), // < 0 behind text, > 0 sweeps over HTML text!
        vz: rand(-0.18, 0.18),
        baseSpeed: speed,
        size: rand(22, 34),
        flapPhase: rand(0, Math.PI * 2),
        flapFreq: rand(7.2, 9.8),
        bank: 0,
        prevAngle: heading,
        orbitPhase: ang,
        orbitSpeed: rand(0.28, 0.52) * (i % 2 === 0 ? 1 : -1),
        orbitRadius: rand(160, Math.max(w, h) * 0.42),
        cursorBias: rand(0.55, 1.15),
        chaseTarget: (i + 1) % BIRD_COUNT,
        palette: BIRD_PALETTES[i % BIRD_PALETTES.length],
        trail: [],
        sampleAccum: 0,
        ribbonWidth: rand(12, 22),
        burstFlash: 0
      };

      // Pre-populate a short sweeping graceful arc behind each crow on frame 0
      for (let s = 38; s >= 0; s--) {
        const backAng = ang - s * 0.042;
        const tx = cx + Math.cos(backAng) * rx * (1 - s * 0.002);
        const ty = cy + Math.sin(backAng) * ry * (1 - s * 0.002);
        bird.trail.push({
          x: tx,
          y: ty,
          age: s * 0.065,
          life: 3.4,
          width: bird.ribbonWidth * (0.85 + 0.15 * Math.sin(s * 0.3)),
          speed
        });
      }
      this.birds.push(bird);
    }

    // Subtle floating embers in deep gallery void
    for (let i = 0; i < 65; i++) {
      this.dust.push({
        x: rand(0, w),
        y: rand(0, h),
        vx: rand(-8, 12),
        vy: rand(-14, -3),
        size: rand(6, 18),
        phase: rand(0, Math.PI * 2),
        pal: BIRD_PALETTES[i % BIRD_PALETTES.length].mid
      });
    }
  }

  spawnBurst(x, y, palette, count = 16, addPetals = true) {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();
      const ang = rand(0, Math.PI * 2);
      const spd = rand(40, 220);
      const isPetal = addPetals && i % 3 === 0;
      const col = Math.random() < 0.5 ? palette.head : palette.mid;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: isPetal ? rand(10, 20) : rand(8, 22),
        tile: isPetal ? (12 + Math.floor(rand(0, 3))) : 10,
        r: col[0],
        g: col[1],
        b: col[2],
        rot: rand(0, Math.PI * 2),
        vRot: rand(-4, 4),
        age: 0,
        life: rand(0.9, 2.4),
        isPetal
      });
    }
  }

  onClick(x, y) {
    // Call the flock with a radiant burst of calligraphy embers and floating floral petals
    const pal = BIRD_PALETTES[Math.floor(rand(0, BIRD_PALETTES.length))];
    this.spawnBurst(x, y, pal, 28, true);

    // Give nearby crows an exhilarating swoop turn toward the flare
    for (const b of this.birds) {
      const dx = x - b.x;
      const dy = y - b.y;
      const d = Math.hypot(dx, dy) + 1;
      const pull = clamp(420 / d, 0.25, 1.4);
      const tangX = -dy / d;
      const tangY = dx / d;
      b.vx += ((dx / d) * 145 + tangX * 90) * pull;
      b.vy += ((dy / d) * 145 + tangY * 90) * pull;
      b.burstFlash = Math.min(1, b.burstFlash + 0.65);
    }
  }

  update(dt, time, cursor, reducedMotion) {
    const rate = reducedMotion ? 0.3 : 1.0;
    const d = Math.min(dt, 0.045) * rate;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.5;

    if (this.flareCooldown > 0) this.flareCooldown -= dt;

    // Anchor target tracks user cursor gently; when idle/away, glides along a flowing lemniscate
    const idleX = cx + Math.sin(time * 0.34) * (w * 0.26);
    const idleY = cy + Math.sin(time * 0.68) * (h * 0.16);
    const goalX = cursor.active ? cursor.x : idleX;
    const goalY = cursor.active ? cursor.y : idleY;

    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      b.orbitPhase += b.orbitSpeed * d;
      b.burstFlash = Math.max(0, b.burstFlash - d * 1.4);

      // Desired target: graceful swirling eddy around the cursor/goal so trails weave around page
      const swirlR = b.orbitRadius * (cursor.active ? 0.66 : 0.95);
      const tx = goalX + Math.cos(b.orbitPhase + time * 0.22) * swirlR;
      const ty = goalY + Math.sin(b.orbitPhase * 1.35 - time * 0.15) * (swirlR * 0.68);

      let ax = 0;
      let ay = 0;

      // 1. Follow general cursor attraction + smooth wide glide circle
      const toGX = tx - b.x;
      const toGY = ty - b.y;
      const dG = Math.hypot(toGX, toGY) + 1;
      const pullStrength = cursor.active ? 275 * b.cursorBias : 195;
      ax += (toGX / dG) * pullStrength;
      ay += (toGY / dG) * pullStrength;

      // Subtle direct pointer sweep chase when user moves around
      if (cursor.active) {
        const pdx = cursor.x - b.x;
        const pdy = cursor.y - b.y;
        const pdist = Math.hypot(pdx, pdy) + 1;
        if (pdist > 140) {
          ax += (pdx / pdist) * 185 * b.cursorBias;
          ay += (pdy / pdist) * 185 * b.cursorBias;
        } else {
          // Orbit tangentially around cursor instead of clumping on top of a single pixel
          const sign = i % 2 === 0 ? 1 : -1;
          ax += (-pdy / pdist) * 230 * sign;
          ay += (pdx / pdist) * 230 * sign;
        }
      }

      // 2. Classic "chasing crows": lightly chase next crow in the ring
      const prey = this.birds[b.chaseTarget];
      if (prey) {
        const chx = prey.x - b.x;
        const chy = prey.y - b.y;
        const cd = Math.hypot(chx, chy) + 1;
        if (cd > 90 && cd < 420) {
          ax += (chx / cd) * 95;
          ay += (chy / cd) * 95;
        }
      }

      // 3. Boid separation + subtle alignment
      let alignX = 0;
      let alignY = 0;
      let alignN = 0;
      for (let j = 0; j < this.birds.length; j++) {
        if (i === j) continue;
        const o = this.birds[j];
        const sdx = b.x - o.x;
        const sdy = b.y - o.y;
        const dist = Math.hypot(sdx, sdy);
        if (dist > 0.1 && dist < 82) {
          const rep = (1 - dist / 82) * 320;
          ax += (sdx / dist) * rep;
          ay += (sdy / dist) * rep;

          // Subtle crow collision flower-spark flash (teamLab signature!)
          if (i < j && dist < 24 && this.flareCooldown <= 0 && !reducedMotion) {
            this.flareCooldown = 0.55;
            this.spawnBurst((b.x + o.x) * 0.5, (b.y + o.y) * 0.5, b.palette, 10, true);
            b.burstFlash = 0.85;
            o.burstFlash = 0.85;
          }
        }
        if (dist < 220) {
          alignX += o.vx;
          alignY += o.vy;
          alignN++;
        }
      }
      if (alignN > 0) {
        ax += (alignX / alignN - b.vx) * 0.35;
        ay += (alignY / alignN - b.vy) * 0.35;
      }

      // 4. Gentle screen edge deflection so ribbons glide cleanly across the whole canvas
      const margin = 76;
      if (b.x < margin) ax += (margin - b.x) * 6.5;
      if (b.x > w - margin) ax -= (b.x - (w - margin)) * 6.5;
      if (b.y < margin) ay += (margin - b.y) * 6.5;
      if (b.y > h - margin) ay -= (b.y - (h - margin)) * 6.5;

      // Apply organic wind curl swirl
      ax += Math.sin(time * 0.9 + b.y * 0.008 + i) * 58;
      ay += Math.cos(time * 0.78 + b.x * 0.008 + i * 1.4) * 58;

      b.vx += ax * d;
      b.vy += ay * d;

      // Speed constraint
      const spd = Math.hypot(b.vx, b.vy);
      const minSpd = b.baseSpeed * 0.76;
      const maxSpd = b.baseSpeed * (cursor.active ? 1.48 : 1.24);
      if (spd > 0.01) {
        const clamped = clamp(spd, minSpd, maxSpd);
        b.vx = (b.vx / spd) * clamped;
        b.vy = (b.vy / spd) * clamped;
      }

      b.x += b.vx * d;
      b.y += b.vy * d;

      // Depth weaving in/out of the HTML-in-Canvas typography layer
      b.z += b.vz * d;
      if (b.z > 0.92) {
        b.z = 0.92;
        b.vz = -Math.abs(b.vz);
      } else if (b.z < -0.92) {
        b.z = -0.92;
        b.vz = Math.abs(b.vz);
      }
      b.vz += Math.sin(time * 0.6 + i * 2.1) * 0.14 * d;
      b.vz = clamp(b.vz, -0.32, 0.32);

      // Angular velocity drives banking wing tilt
      const angle = Math.atan2(b.vy, b.vx);
      let dAng = angle - b.prevAngle;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      const bankTarget = clamp(dAng / Math.max(0.008, d) * 0.24, -0.82, 0.82);
      b.bank += (bankTarget - b.bank) * Math.min(1, d * 8.0);
      b.prevAngle = angle;

      // Wing flap rate bursts when turning hard or chasing swiftly
      const boostFreq = 1.0 + Math.abs(b.bank) * 0.45 + b.burstFlash * 0.5;
      b.flapPhase += b.flapFreq * boostFreq * d;

      // Append trail control points on gentle cadence
      b.sampleAccum += d;
      const interval = 0.022;
      if (b.sampleAccum >= interval) {
        b.sampleAccum = 0;
        const turnFlare = 1.0 + Math.abs(b.bank) * 0.92;
        b.trail.push({
          x: b.x,
          y: b.y,
          age: 0,
          life: 3.6 + (i % 3) * 0.45,
          width: b.ribbonWidth * turnFlare,
          speed: spd
        });
        if (b.trail.length > TRAIL_SAMPLES) {
          b.trail.shift();
        }
        // Shed wispy luminous dust right off sweeping turns
        if (!reducedMotion && Math.abs(b.bank) > 0.34 && Math.random() < 0.28) {
          if (this.sparks.length < MAX_SPARKS) {
            this.sparks.push({
              x: b.x + rand(-8, 8),
              y: b.y + rand(-8, 8),
              vx: b.vx * 0.08 + rand(-24, 24),
              vy: b.vy * 0.08 + rand(-24, 24),
              size: rand(6, 15),
              tile: 10,
              r: b.palette.mid[0],
              g: b.palette.mid[1],
              b: b.palette.mid[2],
              rot: 0,
              vRot: 0,
              age: 0,
              life: rand(0.9, 1.9),
              isPetal: false
            });
          }
        }
      }

      // Age trail samples so tails fade invisibly over time
      for (let t = b.trail.length - 1; t >= 0; t--) {
        b.trail[t].age += d;
        if (b.trail[t].age >= b.trail[t].life) {
          b.trail.splice(t, 1);
        }
      }
    }

    // Update luminous sparks / burst petals
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += d;
      s.vx *= Math.pow(0.28, d);
      s.vy *= Math.pow(0.28, d);
      if (s.isPetal) s.vy += 20 * d;
      s.x += s.vx * d;
      s.y += s.vy * d;
      s.rot += s.vRot * d;
      if (s.age >= s.life) this.sparks.splice(i, 1);
    }

    // Ambient slow stars/ember motes
    for (const m of this.dust) {
      m.x += m.vx * d;
      m.y += m.vy * d;
      if (m.y < -15) {
        m.y = h + 15;
        m.x = rand(0, w);
      }
      if (m.x < -15) m.x = w + 15;
      if (m.x > w + 15) m.x = -15;
    }
  }

  /**
   * Builds ribbon triangle-strip geometry and articulated flapping bird triangle geometry,
   * split cleanly between back layer (behind live HTML page) and front layer (over text!).
   */
  packBuffers(opacity, time) {
    let rb = 0;
    let rf = 0;
    let bb = 0;
    let bf = 0;

    const pushRib = (arr, cursorRef, x, y, u, v, r, g, b, a) => {
      const o = cursorRef.val * 8;
      arr[o] = x;
      arr[o + 1] = y;
      arr[o + 2] = u;
      arr[o + 3] = v;
      arr[o + 4] = r;
      arr[o + 5] = g;
      arr[o + 6] = b;
      arr[o + 7] = a;
      cursorRef.val++;
    };

    const rbRef = { val: 0 };
    const rfRef = { val: 0 };

    // Smooth calligraphic double-ribbon quads (wide airy halo + tight radiant ink-filament)
    const emitRibbonPass = (bird, arr, ref, widthMul, alphaMul) => {
      const tr = bird.trail;
      const n = tr.length;
      if (n < 2) return;
      const pal = bird.palette;
      const depthScale = 0.72 + (bird.z + 1) * 0.24;
      const depthFade = 0.45 + 0.55 * (1 - Math.abs(bird.z) * 0.25);
      const maxVerts = Math.floor(arr.length / 8);

      const computeVert = (idx) => {
        const isHead = idx === n;
        const x = isHead ? bird.x : tr[idx].x;
        const y = isHead ? bird.y : tr[idx].y;
        const lifeT = isHead ? 0 : clamp(tr[idx].age / tr[idx].life, 0, 1);
        const inv = 1 - lifeT;
        const wBase = isHead ? bird.ribbonWidth * 0.35 : tr[idx].width;

        let tx, ty;
        if (idx === 0) {
          tx = tr[1].x - x;
          ty = tr[1].y - y;
        } else if (isHead) {
          tx = bird.vx;
          ty = bird.vy;
        } else {
          const nextX = idx === n - 1 ? bird.x : tr[idx + 1].x;
          const nextY = idx === n - 1 ? bird.y : tr[idx + 1].y;
          tx = nextX - tr[idx - 1].x;
          ty = nextY - tr[idx - 1].y;
        }
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;

        const halfW = wBase * widthMul * depthScale * (0.14 + 0.86 * Math.pow(inv, 0.72));
        const alpha = Math.pow(inv, 1.5) * alphaMul * opacity * depthFade * (isHead ? 0.85 : 1.0);
        const c =
          lifeT < 0.38
            ? lerpColor(pal.head, pal.mid, lifeT / 0.38)
            : lerpColor(pal.mid, pal.tail, (lifeT - 0.38) / 0.62);

        return {
          lx: x + nx * halfW,
          ly: y + ny * halfW,
          rx: x - nx * halfW,
          ry: y - ny * halfW,
          lifeT,
          r: c[0],
          g: c[1],
          b: c[2],
          a: alpha
        };
      };

      let prev = computeVert(0);
      for (let idx = 1; idx <= n; idx++) {
        if (ref.val + 6 >= maxVerts) break;
        const curr = computeVert(idx);
        pushRib(arr, ref, prev.lx, prev.ly, -1, prev.lifeT, prev.r, prev.g, prev.b, prev.a);
        pushRib(arr, ref, prev.rx, prev.ry, 1, prev.lifeT, prev.r, prev.g, prev.b, prev.a);
        pushRib(arr, ref, curr.lx, curr.ly, -1, curr.lifeT, curr.r, curr.g, curr.b, curr.a);

        pushRib(arr, ref, curr.lx, curr.ly, -1, curr.lifeT, curr.r, curr.g, curr.b, curr.a);
        pushRib(arr, ref, prev.rx, prev.ry, 1, prev.lifeT, prev.r, prev.g, prev.b, prev.a);
        pushRib(arr, ref, curr.rx, curr.ry, 1, curr.lifeT, curr.r, curr.g, curr.b, curr.a);
        prev = curr;
      }
    };

    const pushTri = (arr, ref, x1, y1, r1, x2, y2, r2, x3, y3, r3, c, a) => {
      const put = (x, y, rim) => {
        const o = ref.val * 7;
        arr[o] = x;
        arr[o + 1] = y;
        arr[o + 2] = c[0];
        arr[o + 3] = c[1];
        arr[o + 4] = c[2];
        arr[o + 5] = a;
        arr[o + 6] = rim;
        ref.val++;
      };
      put(x1, y1, r1);
      put(x2, y2, r2);
      put(x3, y3, r3);
    };

    const bbRef = { val: 0 };
    const bfRef = { val: 0 };

    for (const bird of this.birds) {
      const isFront = bird.z > 0.14;
      const rArr = isFront ? this.ribbonFront : this.ribbonBack;
      const rRef = isFront ? rfRef : rbRef;

      // Soft outer wide glowing mist ribbon + crisp incandescent calligraphic filament
      emitRibbonPass(bird, rArr, rRef, 1.55, 0.24);
      emitRibbonPass(bird, rArr, rRef, 0.54, 0.72);

      // Articulated luminous crow silhouette (head, sleek fuselage, curved animated wings, feathered tail fan!)
      const heading = Math.atan2(bird.vy, bird.vx);
      const depthScale = 0.7 + (bird.z + 1) * 0.28;
      const sz = bird.size * depthScale;
      const cosH = Math.cos(heading);
      const sinH = Math.sin(heading);
      const local = (lx, ly) => [
        bird.x + lx * cosH - ly * sinH,
        bird.y + lx * sinH + ly * cosH
      ];

      const flap = Math.sin(bird.flapPhase);
      const flapOuter = Math.sin(bird.flapPhase - 0.75);
      const bankL = clamp(1 - bird.bank * 0.55, 0.35, 1.25);
      const bankR = clamp(1 + bird.bank * 0.55, 0.35, 1.25);
      const cArr = isFront ? this.birdFront : this.birdBack;
      const cRef = isFront ? bfRef : bbRef;
      const col = bird.burstFlash > 0.05
        ? lerpColor(bird.palette.head, [1, 1, 1], bird.burstFlash)
        : lerpColor(bird.palette.mid, bird.palette.head, 0.55);
      const alpha = (0.76 + (bird.z + 1) * 0.12) * opacity;

      // Sleek slender body (pointed crow beak -> forehead -> thorax -> rump)
      const [beakX, beakY] = local(sz * 0.92, 0);
      const [headLX, headLY] = local(sz * 0.44, -sz * 0.09);
      const [headRX, headRY] = local(sz * 0.44, sz * 0.09);
      const [neckLX, neckLY] = local(sz * 0.24, -sz * 0.13);
      const [neckRX, neckRY] = local(sz * 0.24, sz * 0.13);
      const [chestLX, chestLY] = local(-sz * 0.08, -sz * 0.11);
      const [chestRX, chestRY] = local(-sz * 0.08, sz * 0.11);
      const [rumpX, rumpY] = local(-sz * 0.40, 0);

      pushTri(cArr, cRef, beakX, beakY, 1.0, headLX, headLY, 0.72, headRX, headRY, 0.72, col, alpha);
      pushTri(cArr, cRef, headLX, headLY, 0.65, neckLX, neckLY, 0.45, neckRX, neckRY, 0.45, col, alpha);
      pushTri(cArr, cRef, headLX, headLY, 0.65, neckRX, neckRY, 0.45, headRX, headRY, 0.65, col, alpha);
      pushTri(cArr, cRef, neckLX, neckLY, 0.45, chestLX, chestLY, 0.35, chestRX, chestRY, 0.35, col, alpha);
      pushTri(cArr, cRef, neckLX, neckLY, 0.45, chestRX, chestRY, 0.35, neckRX, neckRY, 0.45, col, alpha);
      pushTri(cArr, cRef, chestLX, chestLY, 0.35, rumpX, rumpY, 0.28, chestRX, chestRY, 0.35, col, alpha);

      // Graceful fanned 5-feather tail silhouette
      const tailSpan = sz * 0.28;
      for (let t = 0; t < 4; t++) {
        const u0 = -1 + (t / 4) * 2;
        const u1 = -1 + ((t + 1) / 4) * 2;
        const len0 = sz * (0.98 - Math.abs(u0) * 0.16);
        const len1 = sz * (0.98 - Math.abs(u1) * 0.16);
        const [p1x, p1y] = local(-len0, u0 * tailSpan);
        const [p2x, p2y] = local(-len1, u1 * tailSpan);
        pushTri(cArr, cRef, rumpX, rumpY, 0.32, p1x, p1y, 0.88, p2x, p2y, 0.88, col, alpha * 0.88);
      }

      // Smoothly arched curved multi-rib wings + splayed primary feather fingers (5 per wing!)
      const wingRibs = 5;
      for (const side of [-1, 1]) {
        const bFactor = side < 0 ? bankL : bankR;
        const wingMax = sz * (1.36 - flap * 0.36 - flapOuter * 0.16) * bFactor;

        const leadPts = [];
        const trailPts = [];
        for (let k = 0; k <= wingRibs; k++) {
          const u = k / wingRibs; // 0 = shoulder, 1 = outer wrist
          const ySpan = (0.09 * sz) + Math.pow(u, 0.96) * wingMax;
          // Curved natural airfoil camber arc sweeping slightly forward mid-wing, gracefully back near tips
          const arch = Math.sin(u * Math.PI * 0.82) * sz * (0.30 - flap * 0.14);
          const sweep = -Math.pow(u, 1.55) * sz * (0.48 + flapOuter * 0.28);
          const chord = sz * (0.36 * (1 - Math.pow(u, 1.35) * 0.62) * (0.85 + 0.15 * Math.sin(u * Math.PI)));
          const leadX = sz * 0.20 + arch + sweep;
          const trailX = leadX - chord;
          leadPts.push(local(leadX, side * ySpan));
          trailPts.push(local(trailX, side * ySpan * (0.94 + u * 0.04)));
        }

        for (let k = 0; k < wingRibs; k++) {
          const r0 = 0.42 + (k / wingRibs) * 0.48;
          const r1 = 0.42 + ((k + 1) / wingRibs) * 0.48;
          const aL = alpha * (0.96 - (k / wingRibs) * 0.06);
          pushTri(
            cArr,
            cRef,
            leadPts[k][0], leadPts[k][1], r0,
            leadPts[k + 1][0], leadPts[k + 1][1], r1,
            trailPts[k + 1][0], trailPts[k + 1][1], r1 * 0.65,
            col,
            aL
          );
          pushTri(
            cArr,
            cRef,
            leadPts[k][0], leadPts[k][1], r0,
            trailPts[k + 1][0], trailPts[k + 1][1], r1 * 0.65,
            trailPts[k][0], trailPts[k][1], r0 * 0.55,
            col,
            aL
          );
        }

        // Delicate notched primary flight feathers fanning beyond wingtip
        const [wristX, wristY] = [
          sz * 0.20 + Math.sin(0.82 * Math.PI) * sz * (0.30 - flap * 0.14) - sz * (0.48 + flapOuter * 0.28),
          side * (0.09 * sz + wingMax)
        ];
        for (let f = 0; f < 4; f++) {
          const ft = f / 3;
          const fxBase = wristX - ft * sz * 0.15;
          const fyBase = wristY - side * ft * sz * 0.11;
          const tipLen = sz * (0.34 - ft * 0.055);
          const tipAng = -0.58 - ft * 0.34 - flapOuter * 0.15;
          const p0 = local(fxBase + sz * 0.045, fyBase);
          const p1 = local(fxBase - sz * 0.045, fyBase - side * sz * 0.04);
          const pTip = local(
            fxBase + Math.sin(tipAng) * tipLen,
            fyBase + side * Math.cos(tipAng) * tipLen
          );
          pushTri(cArr, cRef, p0[0], p0[1], 0.85, pTip[0], pTip[1], 1.0, p1[0], p1[1], 0.72, col, alpha * 0.84);
        }
      }
    }

    rb = rbRef.val;
    rf = rfRef.val;
    bb = bbRef.val;
    bf = bfRef.val;
    this.ribbonBackCount = rb;
    this.ribbonFrontCount = rf;
    this.birdBackCount = bb;
    this.birdFrontCount = bf;

    // Pack soft glowing sparks, floating crow embers, & petal flares into botanical sprite sheet buffer
    let sc = 0;
    const sd = this.sparkData;
    const pushSprite = (x, y, sx, sy, r, g, b, a, rot, tile, glow) => {
      const o = sc * 11;
      sd[o] = x;
      sd[o + 1] = y;
      sd[o + 2] = sx;
      sd[o + 3] = sy;
      sd[o + 4] = r;
      sd[o + 5] = g;
      sd[o + 6] = b;
      sd[o + 7] = a;
      sd[o + 8] = rot;
      sd[o + 9] = tile;
      sd[o + 10] = glow;
      sc++;
    };

    // Subtle soft glow halos orbiting each luminous crow head
    for (const bird of this.birds) {
      const hs = bird.size * (2.6 + bird.burstFlash * 1.4);
      const ha = (0.28 + bird.burstFlash * 0.32) * opacity;
      pushSprite(bird.x, bird.y, hs, hs, bird.palette.head[0], bird.palette.head[1], bird.palette.head[2], ha, 0, 10, 0.4);
    }

    // Drifting ambient gallery embers
    for (const m of this.dust) {
      const sh = 0.4 + 0.6 * Math.sin(time * 2.2 + m.phase);
      pushSprite(m.x, m.y, m.size, m.size, m.pal[0], m.pal[1], m.pal[2], 0.28 * sh * opacity, 0, 10, 0.4);
    }

    // Burst sparks & tiny illuminated crow-shatter petals
    for (const sp of this.sparks) {
      const inv = 1 - sp.age / sp.life;
      const a = Math.pow(inv, 1.3) * (sp.isPetal ? 0.85 : 0.72) * opacity;
      if (a <= 0.008) continue;
      const sz = sp.size * (sp.isPetal ? (0.75 + 0.25 * inv) : (0.5 + 0.5 * inv));
      pushSprite(sp.x, sp.y, sz, sz * (sp.isPetal ? 0.72 : 1), sp.r, sp.g, sp.b, a, sp.rot, sp.tile, 0.65);
    }

    this.sparkCount = sc;
  }

  getAccentColor() {
    return [1.0, 0.82, 0.48];
  }
}
