/**
 * Exhibit III: Drawing on the Water Surface Created by the Dance of Koi and People
 * Fluid underwater koi lagoon simulation with 18 spine-deformed multi-variety
 * Nishikigoi koi fish, delicate lazy curiosity toward the cursor, and excited
 * flocking & nibbling frenzy when the user clicks to drop glowing floating food pellets!
 */

const KOI_COUNT = 16;
const SPINE_NODES = 22;
const MAX_RIPPLES = 16;
const MAX_PELLETS = 42;
const MAX_PARTICLES = 240;

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class FishSim {
  constructor() {
    this.width = 1280;
    this.height = 800;
    this.koi = [];
    this.pellets = [];
    this.ripples = [];
    this.bubbles = [];
    this.petals = [];
    this.seeded = false;
    this.wakeCooldown = 0;
    this.lastCursorRippleX = -9999;
    this.lastCursorRippleY = -9999;
    this.ambientRippleTimer = 0;

    // Flat GPU buffers for skeletal koi quads (triangle list for shadows, fins, bodies)
    // Vertex layout: (x, y, u, v, r, g, b, a) = 8 floats
    const vertsPerFish = (SPINE_NODES - 1) * 6;
    const totalBodyVerts = KOI_COUNT * vertsPerFish;
    const totalFinVerts = KOI_COUNT * 12;
    this.shadowVerts = new Float32Array((totalBodyVerts + totalFinVerts) * 8);
    this.shadowCount = 0;
    this.backVerts = new Float32Array((totalBodyVerts + totalFinVerts) * 8);
    this.backCount = 0;
    this.frontVerts = new Float32Array((totalBodyVerts + totalFinVerts) * 8);
    this.frontCount = 0;

    // Ripple ring uniform array (16 * vec4) for underwater backdrop & HTML refraction shaders!
    this.rippleUniform = new Float32Array(MAX_RIPPLES * 4);
    // Ripple ring draw instances: (cx, cy, radius, ageNorm) + color(4) = 8 floats
    this.rippleInst = new Float32Array(MAX_RIPPLES * 2 * 8);
    this.rippleInstCount = 0;

    // Botanical/sprite buffer for bubbles, luminous koi food pellets & koi-bloom petals!
    this.spriteBackData = new Float32Array((MAX_PARTICLES + MAX_PELLETS * 2) * 11);
    this.spriteBackCount = 0;
    this.spriteFrontData = new Float32Array((MAX_PARTICLES + MAX_PELLETS * 2) * 11);
    this.spriteFrontCount = 0;
  }

  resize(w, h) {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    if (!this.seeded) {
      this.seedPond();
      this.seeded = true;
    }
  }

  seedPond() {
    this.koi.length = 0;
    this.bubbles.length = 0;
    this.petals.length = 0;
    this.ripples.length = 0;
    this.pellets.length = 0;

    const w = this.width;
    const h = this.height;

    // Balanced school of all 6 painted Nishikigoi varieties
    const varietyOrder = [0, 2, 1, 4, 3, 0, 5, 2, 1, 0, 4, 3, 5, 2, 0, 1];
    for (let i = 0; i < KOI_COUNT; i++) {
      const x = rand(w * 0.08, w * 0.92);
      const y = rand(h * 0.1, h * 0.9);
      const heading = rand(0, Math.PI * 2);
      const depthLayer = i < 6 ? 0 : (i < 11 ? 1 : 2); // 0=deep shadow tint behind text, 2=bright sunlit surface layer over text
      const length = depthLayer === 0 ? rand(110, 148) : (depthLayer === 1 ? rand(128, 174) : rand(142, 194));
      const speed = rand(46, 74);
      const segLen = length / (SPINE_NODES - 1);

      const spine = [];
      for (let s = 0; s < SPINE_NODES; s++) {
        spine.push({
          x: x - Math.cos(heading) * segLen * s,
          y: y - Math.sin(heading) * segLen * s,
          ang: heading
        });
      }

      this.koi.push({
        id: i,
        variety: varietyOrder[i % varietyOrder.length],
        depth: depthLayer, // 0 & 1 swim beneath HTML text plane, 2 glides across the surface
        x,
        y,
        heading,
        turnRate: 0,
        speed,
        baseSpeed: speed,
        length,
        halfWidth: length * 0.145,
        segLen,
        swimPhase: rand(0, Math.PI * 2),
        wanderAng: heading,
        wanderTimer: rand(0.5, 3.5),
        curiosityDist: rand(105, 215),
        curiosityBias: rand(0.45, 0.95),
        excited: 0, // 0 = tranquil/lazy, 1 = eager feeding frenzy!
        reactionDelay: rand(0.02, 0.28),
        targetPelletId: -1,
        orbitDir: i % 2 === 0 ? 1 : -1,
        rippleTimer: rand(0.3, 1.5),
        spine
      });
    }

    // Subtle rising underwater bubbles & suspended light motes
    for (let i = 0; i < 42; i++) {
      this.bubbles.push({
        x: rand(0, w),
        y: rand(0, h),
        vy: rand(-22, -7),
        vx: rand(-5, 5),
        size: rand(5, 16),
        phase: rand(0, Math.PI * 2),
        alpha: rand(0.18, 0.45),
        front: i % 3 === 0,
        life: 999,
        age: 0,
        ambient: true
      });
    }

    // Initial calm ambient ripples
    this.addRipple(w * 0.25, h * 0.34, 0.45, 130, 1.8);
    this.addRipple(w * 0.78, h * 0.62, 0.4, 155, 2.2);
  }

  addRipple(x, y, strength = 0.7, maxRadius = 210, duration = 2.0, tint = [0.68, 0.96, 1.0]) {
    if (this.ripples.length >= MAX_RIPPLES) {
      this.ripples.shift();
    }
    this.ripples.push({
      x,
      y,
      age: 0,
      duration,
      strength,
      maxRadius,
      r: tint[0],
      g: tint[1],
      b: tint[2]
    });
  }

  spawnBubble(x, y, size = 10, front = true, vy = -45) {
    if (this.bubbles.length > 150) {
      const idx = this.bubbles.findIndex((b) => !b.ambient);
      if (idx >= 0) this.bubbles.splice(idx, 1);
    }
    this.bubbles.push({
      x,
      y,
      vx: rand(-22, 22),
      vy,
      size,
      phase: rand(0, Math.PI * 2),
      alpha: rand(0.45, 0.78),
      front,
      age: 0,
      life: rand(1.1, 2.5),
      ambient: false
    });
  }

  spawnKoiBlossomBurst(x, y, variety) {
    // teamLab Planets tribute: eating a glowing pellet bursts floating sakura / lotus petals!
    const tints = [
      [1.0, 0.56, 0.52], // vermilion blush
      [1.0, 0.78, 0.86], // sakura cream
      [1.0, 0.86, 0.44], // golden ogon
      [1.0, 0.62, 0.36], // coral orange
      [0.72, 0.96, 1.0], // icy pearl aqua
      [0.64, 0.82, 1.0]  // sapphire indigo
    ];
    const base = tints[variety % tints.length];
    for (let i = 0; i < 8; i++) {
      if (this.petals.length > 110) this.petals.shift();
      const ang = (i / 8) * Math.PI * 2 + rand(-0.28, 0.28);
      const spd = rand(22, 74);
      this.petals.push({
        x: x + Math.cos(ang) * 4,
        y: y + Math.sin(ang) * 4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: rand(13, 24),
        rot: rand(0, Math.PI * 2),
        vRot: rand(-2.2, 2.2),
        tile: 12 + (i % 3),
        r: base[0],
        g: base[1],
        b: base[2],
        age: 0,
        life: rand(1.9, 3.2)
      });
    }
  }

  onPointerMove(x, y, _vx, _vy, speed) {
    const d = Math.hypot(x - this.lastCursorRippleX, y - this.lastCursorRippleY);
    if (d > (speed > 450 ? 52 : 76)) {
      this.lastCursorRippleX = x;
      this.lastCursorRippleY = y;
      this.addRipple(
        x,
        y,
        clamp(speed / 1200, 0.24, 0.62),
        rand(95, 145),
        rand(1.3, 1.8),
        [0.62, 0.96, 0.98]
      );
    }
  }

  /**
   * Drops a pinch of luminous golden fish food pellets on the water surface!
   * Immediately spawns splash rings & excites the entire school to flock over and eat.
   */
  onClick(x, y) {
    // Bold expanding splash ripple ring right at drop point (refracts the water & live DOM text!)
    this.addRipple(x, y, 1.15, 290, 2.25, [0.92, 0.98, 0.85]);

    const dropCount = 5;
    for (let i = 0; i < dropCount; i++) {
      if (this.pellets.length >= MAX_PELLETS) {
        this.pellets.shift();
      }
      const ang = (i / dropCount) * Math.PI * 2 + rand(-0.4, 0.4);
      const dist = i === 0 ? rand(0, 8) : rand(14, 48);
      const px = clamp(x + Math.cos(ang) * dist, 36, this.width - 36);
      const py = clamp(y + Math.sin(ang) * dist, 56, this.height - 46);
      this.pellets.push({
        id: Math.random(),
        x: px,
        y: py,
        vx: Math.cos(ang) * rand(18, 52),
        vy: Math.sin(ang) * rand(18, 52),
        size: rand(7.5, 11.5),
        age: 0,
        pulsePhase: rand(0, Math.PI * 2),
        ringCooldown: rand(0.15, 0.55),
        ttl: 18.0
      });
      this.spawnBubble(px + rand(-6, 6), py + rand(-6, 6), rand(6, 13), true, rand(-36, -16));
    }

    // Secondary crisp delicate food ring moments after impact
    this.addRipple(x + rand(-14, 14), y + rand(-14, 14), 0.72, 180, 1.65, [1.0, 0.90, 0.62]);

    // Every koi instantly gets a jolt of awareness toward the food drop
    for (const k of this.koi) {
      const dist = Math.hypot(k.x - x, k.y - y);
      k.reactionDelay = clamp(dist / 2200, 0.0, 0.35);
      k.excited = Math.max(k.excited, 0.45);
    }
  }

  update(dt, time, cursor, reducedMotion) {
    const rate = reducedMotion ? 0.35 : 1.0;
    const d = Math.min(dt, 0.045) * rate;
    const w = this.width;
    const h = this.height;

    // Gentle ambient ripples so water always feels breathing
    this.ambientRippleTimer += d;
    if (this.ambientRippleTimer > 2.4) {
      this.ambientRippleTimer = 0;
      this.addRipple(rand(w * 0.1, w * 0.9), rand(h * 0.12, h * 0.88), 0.25, rand(110, 165), rand(2.0, 2.7));
    }

    // Update active ripple rings
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.age += d;
      if (rp.age >= rp.duration) this.ripples.splice(i, 1);
    }

    // Update food pellets (gentle buoyant water drift & tiny glowing beacons)
    for (let i = this.pellets.length - 1; i >= 0; i--) {
      const p = this.pellets[i];
      p.age += d;
      p.vx *= Math.pow(0.18, d);
      p.vy *= Math.pow(0.18, d);
      p.x += (p.vx + Math.sin(time * 1.4 + p.pulsePhase) * 4.5) * d;
      p.y += (p.vy + Math.cos(time * 1.2 + p.pulsePhase) * 3.5) * d;
      p.x = clamp(p.x, 28, w - 28);
      p.y = clamp(p.y, 48, h - 42);
      p.ringCooldown -= d;
      if (p.ringCooldown <= 0 && this.ripples.length < MAX_RIPPLES - 2) {
        p.ringCooldown = rand(1.15, 1.9);
        this.addRipple(p.x, p.y, 0.34, 88, 1.35, [1.0, 0.88, 0.56]);
      }
      if (p.age >= p.ttl) {
        this.pellets.splice(i, 1);
      }
    }

    const hasFood = this.pellets.length > 0;

    // Update every koi's autonomous steering, curiosity toward cursor, and feeding excitement
    for (let i = 0; i < this.koi.length; i++) {
      const k = this.koi[i];
      if (k.reactionDelay > 0) k.reactionDelay -= d;

      let targetAngle = k.heading;
      let targetSpeed = k.baseSpeed;
      let maxTurn = 1.65;
      let chasingFood = false;

      if (hasFood && k.reactionDelay <= 0) {
        // EXCITED FLOCKING TO FOOD PELLETS!
        let bestP = null;
        let bestScore = Infinity;
        for (let pIdx = 0; pIdx < this.pellets.length; pIdx++) {
          const p = this.pellets[pIdx];
          const dist = Math.hypot(p.x - k.x, p.y - k.y);
          // Tiny index tie-breaker so all fish naturally spread slightly across adjacent pellets
          const spreadPenalty = ((i * 7 + pIdx * 3) % 5) * 18;
          const score = dist + spreadPenalty;
          if (score < bestScore) {
            bestScore = score;
            bestP = p;
          }
        }
        if (bestP) {
          chasingFood = true;
          const fx = bestP.x - k.x;
          const fy = bestP.y - k.y;
          const dist = Math.hypot(fx, fy);
          targetAngle = Math.atan2(fy, fx);
          // Excitement surges higher the faster/closer they rush toward a morsel!
          k.excited = Math.min(1.0, k.excited + d * 2.8);
          targetSpeed = k.baseSpeed * (2.35 + 0.55 * clamp(dist / 240, 0, 1));
          maxTurn = 2.75;

          // Eating nibble collision!
          const snoutX = k.x + Math.cos(k.heading) * (k.length * 0.08);
          const snoutY = k.y + Math.sin(k.heading) * (k.length * 0.08);
          if (Math.hypot(bestP.x - snoutX, bestP.y - snoutY) < 28) {
            const pIndex = this.pellets.indexOf(bestP);
            if (pIndex >= 0) {
              this.pellets.splice(pIndex, 1);
              // Joyful splash ripple, bubbles & floating teamLab koi-flower bloom burst!
              this.addRipple(bestP.x, bestP.y, 0.92, 195, 1.85, [1.0, 0.93, 0.72]);
              this.spawnKoiBlossomBurst(bestP.x, bestP.y, k.variety);
              for (let b = 0; b < 5; b++) {
                this.spawnBubble(bestP.x + rand(-10, 10), bestP.y + rand(-10, 10), rand(5, 11), true, rand(-52, -22));
              }
              k.excited = 1.0;
            }
          }
        }
      } else {
        // TRANQUIL DRIFTING + LIGHT CURIOUS INTEREST IN THE CURSOR
        k.excited = Math.max(0, k.excited - d * 0.45);
        k.wanderTimer -= d;
        if (k.wanderTimer <= 0) {
          k.wanderTimer = rand(1.4, 3.8);
          k.wanderAng += rand(-1.05, 1.05);
        }

        let steerX = Math.cos(k.wanderAng) * 0.55;
        let steerY = Math.sin(k.wanderAng) * 0.55;

        // Soft curiosity toward cursor — gentle, unhurried, hovering comfortably nearby
        if (cursor.active) {
          const cdx = cursor.x - k.x;
          const cdy = cursor.y - k.y;
          const cdist = Math.hypot(cdx, cdy) + 0.01;
          if (cursor.speed > 780 && cdist < 165) {
            // Sudden fast splash lightly startles adjacent koi outward
            steerX -= (cdx / cdist) * 1.9;
            steerY -= (cdy / cdist) * 1.9;
            targetSpeed = k.baseSpeed * 1.6;
            maxTurn = 3.1;
          } else if (cdist > k.curiosityDist + 65 && cdist < 560) {
            // Lightly drift angled toward the pointer as if interested
            const interest = k.curiosityBias * 0.62 * (1 - cdist / 640);
            steerX += (cdx / cdist) * interest;
            steerY += (cdy / cdist) * interest;
            targetSpeed = k.baseSpeed * 1.08;
          } else if (cdist <= k.curiosityDist + 65) {
            // Circle lazily around fingertips instead of swarming awkwardly on top
            const tangX = (-cdy / cdist) * k.orbitDir;
            const tangY = (cdx / cdist) * k.orbitDir;
            const radialPush = cdist < k.curiosityDist * 0.7 ? -0.55 : 0.14;
            steerX += tangX * 0.85 + (cdx / cdist) * radialPush;
            steerY += tangY * 0.85 + (cdy / cdist) * radialPush;
            targetSpeed = k.baseSpeed * 0.86;
          }
        }

        // Gentle soft separation from neighboring koi so bodies weave organically
        for (let j = 0; j < this.koi.length; j++) {
          if (i === j) continue;
          const o = this.koi[j];
          const sdx = k.x - o.x;
          const sdy = k.y - o.y;
          const dFish = Math.hypot(sdx, sdy);
          if (dFish > 0.1 && dFish < 92) {
            const rep = (1 - dFish / 92) * 0.72;
            steerX += (sdx / dFish) * rep;
            steerY += (sdy / dFish) * rep;
          }
        }

        // Soft curved return away from lagoon wall borders
        const pad = 95;
        if (k.x < pad) steerX += (pad - k.x) / pad * 1.85;
        if (k.x > w - pad) steerX -= (k.x - (w - pad)) / pad * 1.85;
        if (k.y < pad) steerY += (pad - k.y) / pad * 1.85;
        if (k.y > h - pad) steerY -= (k.y - (h - pad)) / pad * 1.85;

        targetAngle = Math.atan2(steerY, steerX);
        if (k.excited > 0.05) {
          targetSpeed += k.baseSpeed * k.excited * 0.9;
        }
      }

      // Soft separation even during eager feeding frenzies so two koi don't merge seamlessly
      if (chasingFood) {
        let sepX = 0;
        let sepY = 0;
        for (let j = 0; j < this.koi.length; j++) {
          if (i === j) continue;
          const o = this.koi[j];
          const dx = k.x - o.x;
          const dy = k.y - o.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.1 && dist < 44) {
            const f = (1 - dist / 44) * 0.45;
            sepX += (dx / dist) * f;
            sepY += (dy / dist) * f;
          }
        }
        if (sepX !== 0 || sepY !== 0) {
          const baseTx = Math.cos(targetAngle) + sepX;
          const baseTy = Math.sin(targetAngle) + sepY;
          targetAngle = Math.atan2(baseTy, baseTx);
        }
      }

      const diff = angleDiff(k.heading, targetAngle);
      const turnStep = clamp(diff, -maxTurn * d, maxTurn * d);
      k.heading += turnStep;
      k.turnRate = k.turnRate * 0.8 + (turnStep / Math.max(0.004, d)) * 0.2;

      k.speed += (targetSpeed - k.speed) * Math.min(1, d * (chasingFood ? 4.8 : 2.1));
      k.x += Math.cos(k.heading) * k.speed * d;
      k.y += Math.sin(k.heading) * k.speed * d;

      // Keep swimming phase naturally linked to actual tail thrust & excitement
      const waveRate = 3.2 + (k.speed / k.baseSpeed) * 2.5 + k.excited * 4.5;
      k.swimPhase += waveRate * d;

      // Emit occasional crisp tail ripple & tiny trail bubbles when swimming fast for food
      k.rippleTimer -= d * (1 + k.excited * 2.6);
      if (k.rippleTimer <= 0 && !reducedMotion) {
        k.rippleTimer = rand(1.1, 2.2);
        if (k.excited > 0.45) {
          this.spawnBubble(
            k.spine[SPINE_NODES - 3].x,
            k.spine[SPINE_NODES - 3].y,
            rand(4, 9),
            k.depth === 2,
            rand(-32, -12)
          );
          if (this.ripples.length < MAX_RIPPLES - 2) {
            this.addRipple(k.x, k.y, 0.26, 95, 1.25, [0.58, 0.94, 0.96]);
          }
        }
      }

      // Advance articulated skeletal spine chain behind head!
      const head = k.spine[0];
      head.x = k.x;
      head.y = k.y;
      head.ang = k.heading;

      for (let s = 1; s < SPINE_NODES; s++) {
        const prev = k.spine[s - 1];
        const curr = k.spine[s];
        const dx = prev.x - curr.x;
        const dy = prev.y - curr.y;
        const rawAng = Math.atan2(dy, dx);
        // Realistic biomechanical bend limit: stiffer ribcage near head, supple tail veil
        const frac = s / (SPINE_NODES - 1);
        const maxBend = 0.085 + frac * 0.145;
        const clampedAng = prev.ang + clamp(angleDiff(prev.ang, rawAng), -maxBend, maxBend);
        const targetDist = k.segLen;
        curr.x = prev.x - Math.cos(clampedAng) * targetDist;
        curr.y = prev.y - Math.sin(clampedAng) * targetDist;
        curr.ang = clampedAng;
      }
    }

    // Update rising translucent bubbles
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.x += (b.vx + Math.sin(time * 2.1 + b.phase) * 9) * d;
      b.y += b.vy * d;
      if (b.ambient) {
        if (b.y < -20) {
          b.y = h + 20;
          b.x = rand(0, w);
        }
      } else {
        b.age += d;
        b.vx *= Math.pow(0.4, d);
        if (b.age >= b.life) this.bubbles.splice(i, 1);
      }
    }

    // Update floating burst flower petals on the water surface
    for (let i = this.petals.length - 1; i >= 0; i--) {
      const pt = this.petals[i];
      pt.age += d;
      pt.vx *= Math.pow(0.28, d);
      pt.vy *= Math.pow(0.28, d);
      pt.x += pt.vx * d;
      pt.y += pt.vy * d;
      pt.rot += pt.vRot * d;
      if (pt.age >= pt.life) this.petals.splice(i, 1);
    }

    // Sync normalized ripples uniform array for GLSL underwater distortion & caustics
    this.rippleUniform.fill(0);
    for (let i = 0; i < Math.min(MAX_RIPPLES, this.ripples.length); i++) {
      const rp = this.ripples[i];
      const o = i * 4;
      this.rippleUniform[o] = rp.x / w;
      this.rippleUniform[o + 1] = rp.y / h;
      this.rippleUniform[o + 2] = clamp(rp.age / rp.duration, 0, 1);
      this.rippleUniform[o + 3] = rp.strength;
    }
  }

  /**
   * Builds skeletal deformed triangle lists for shadows, pectoral fins, and dorsal koi meshes,
   * split cleanly between deep layer (`behind HTML`) and bright surface layer (`over HTML`).
   */
  packBuffers(opacity, time) {
    const shRef = { val: 0 };
    const bkRef = { val: 0 };
    const frRef = { val: 0 };

    const pushV = (arr, ref, x, y, u, v, r, g, b, a) => {
      const o = ref.val * 8;
      arr[o] = x;
      arr[o + 1] = y;
      arr[o + 2] = u;
      arr[o + 3] = v;
      arr[o + 4] = r;
      arr[o + 5] = g;
      arr[o + 6] = b;
      arr[o + 7] = a;
      ref.val++;
    };

    const pushQuad = (arr, ref, p0, p1, p2, p3, u0, v0, u1, v1, r, g, b, a) => {
      pushV(arr, ref, p0[0], p0[1], u0, v0, r, g, b, a);
      pushV(arr, ref, p1[0], p1[1], u0, v1, r, g, b, a);
      pushV(arr, ref, p2[0], p2[1], u1, v0, r, g, b, a);
      pushV(arr, ref, p2[0], p2[1], u1, v0, r, g, b, a);
      pushV(arr, ref, p1[0], p1[1], u0, v1, r, g, b, a);
      pushV(arr, ref, p3[0], p3[1], u1, v1, r, g, b, a);
    };

    const emitKoi = (k, arr, ref, offX, offY, tintR, tintG, tintB, alpha) => {
      const rowTop = (k.variety * 128 + 2) / 1024;
      const rowBot = ((k.variety + 1) * 128 - 2) / 1024;

      // Compute sinusoidal sway positions along spine perpendiculars
      const swayPts = [];
      for (let s = 0; s < SPINE_NODES; s++) {
        const frac = s / (SPINE_NODES - 1);
        const node = k.spine[s];
        const amp = Math.pow(frac, 1.5) * (k.halfWidth * (0.48 + k.excited * 0.44));
        const wave = Math.sin(k.swimPhase - frac * 5.0) * amp;
        const rawNx = -Math.sin(node.ang);
        const rawNy = Math.cos(node.ang);
        swayPts.push({
          x: node.x + rawNx * wave + offX,
          y: node.y + rawNy * wave + offY,
          nx: rawNx,
          ny: rawNy,
          ang: node.ang
        });
      }

      // Recompute smoothed tangent normals along the actual deformed spine so strips never crease
      for (let s = 0; s < SPINE_NODES; s++) {
        const a = swayPts[Math.max(0, s - 1)];
        const b = swayPts[Math.min(SPINE_NODES - 1, s + 1)];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const len = Math.hypot(dx, dy);
        if (len > 0.001) {
          swayPts[s].ang = Math.atan2(dy, dx);
          swayPts[s].nx = -dy / len;
          swayPts[s].ny = dx / len;
        }
      }

      // First emit gracefully flapping pectoral fins attached at shoulder segment (~20% behind snout)
      const shoulderIdx = Math.round((SPINE_NODES - 1) * 0.21);
      const shoulder = swayPts[shoulderIdx];
      const finLen = k.halfWidth * 1.48;
      const finW = k.halfWidth * 0.92;
      const finFlap = Math.sin(k.swimPhase * 0.65) * 0.28 + k.turnRate * 0.14;
      for (const side of [-1, 1]) {
        const sx = shoulder.x + shoulder.nx * side * (k.halfWidth * 0.34);
        const sy = shoulder.y + shoulder.ny * side * (k.halfWidth * 0.34);
        const baseAngle = shoulder.ang + side * (Math.PI * 0.62 + finFlap * (side > 0 ? 1 : -1));
        const dx = Math.cos(baseAngle);
        const dy = Math.sin(baseAngle);
        const px = -dy * side;
        const py = dx * side;
        const fA = alpha * 0.72;
        const p0 = [sx - px * (finW * 0.3), sy - py * (finW * 0.3)];
        const p1 = [sx + px * (finW * 0.7), sy + py * (finW * 0.7)];
        const p2 = [sx + dx * finLen - px * (finW * 0.45), sy + dy * finLen - py * (finW * 0.45)];
        const p3 = [sx + dx * finLen + px * (finW * 0.8), sy + dy * finLen + py * (finW * 0.8)];
        pushQuad(arr, ref, p0, p1, p2, p3, 0.14, 0.78, 0.38, 0.97, tintR, tintG, tintB, fA);
      }

      // Emit deformed 22-node dorsal koi body & flowing butterfly veil tail
      const halfStrip = k.halfWidth * 1.65;
      for (let s = 0; s < SPINE_NODES - 1; s++) {
        const aNode = swayPts[s];
        const bNode = swayPts[s + 1];
        const u0 = s / (SPINE_NODES - 1);
        const u1 = (s + 1) / (SPINE_NODES - 1);
        const p0 = [aNode.x - aNode.nx * halfStrip, aNode.y - aNode.ny * halfStrip];
        const p1 = [aNode.x + aNode.nx * halfStrip, aNode.y + aNode.ny * halfStrip];
        const p2 = [bNode.x - bNode.nx * halfStrip, bNode.y - bNode.ny * halfStrip];
        const p3 = [bNode.x + bNode.nx * halfStrip, bNode.y + bNode.ny * halfStrip];
        pushQuad(arr, ref, p0, p1, p2, p3, u0, rowTop, u1, rowBot, tintR, tintG, tintB, alpha);
      }
    };

    for (const k of this.koi) {
      // Floor-projected depth shadow (offset gently down-right for overhead sunlight cue!)
      const shOffset = k.depth === 0 ? 12 : (k.depth === 1 ? 22 : 34);
      emitKoi(k, this.shadowVerts, shRef, shOffset * 0.8, shOffset, 0, 0, 0, opacity * (k.depth === 0 ? 0.55 : 0.75));

      if (k.depth < 2) {
        // Deeper, slightly cooler teal-tinted underwater fish gliding beneath glass text plane
        const tint = k.depth === 0 ? [0.46, 0.72, 0.78] : [0.74, 0.90, 0.94];
        const a = k.depth === 0 ? 0.62 : 0.85;
        emitKoi(k, this.backVerts, bkRef, 0, 0, tint[0], tint[1], tint[2], a * opacity);
      } else {
        // Luminous sunlit surface koi weaving directly across/over the HTML page
        emitKoi(k, this.frontVerts, frRef, 0, 0, 1.0, 1.0, 0.98, 0.96 * opacity);
      }
    }

    this.shadowCount = shRef.val;
    this.backCount = bkRef.val;
    this.frontCount = frRef.val;

    // Pack animated concentric water ripples
    let rc = 0;
    for (const rp of this.ripples) {
      const ageNorm = clamp(rp.age / rp.duration, 0, 1);
      const rad = 12 + Math.pow(ageNorm, 0.72) * rp.maxRadius;
      const o = rc * 8;
      this.rippleInst[o] = rp.x;
      this.rippleInst[o + 1] = rp.y;
      this.rippleInst[o + 2] = rad;
      this.rippleInst[o + 3] = ageNorm;
      this.rippleInst[o + 4] = rp.r;
      this.rippleInst[o + 5] = rp.g;
      this.rippleInst[o + 6] = rp.b;
      this.rippleInst[o + 7] = clamp(rp.strength * 0.38, 0, 0.52) * opacity;
      rc++;
    }
    // Gentle expanding beacon circles pulsing right around uneaten golden food pellets
    for (let i = 0; i < Math.min(this.pellets.length, MAX_RIPPLES); i++) {
      const p = this.pellets[i];
      const pulse = (time * 0.85 + p.pulsePhase) % 1;
      const o = rc * 8;
      this.rippleInst[o] = p.x;
      this.rippleInst[o + 1] = p.y;
      this.rippleInst[o + 2] = 10 + pulse * 44;
      this.rippleInst[o + 3] = pulse;
      this.rippleInst[o + 4] = 1.0;
      this.rippleInst[o + 5] = 0.88;
      this.rippleInst[o + 6] = 0.55;
      this.rippleInst[o + 7] = 0.42 * opacity;
      rc++;
    }
    this.rippleInstCount = rc;

    // Pack floating bubbles, luminous golden food pellets, and koi-blossom petals
    let sb = 0;
    let sf = 0;
    const putSp = (arr, idx, x, y, sx, sy, r, g, b, a, rot, tile, glow) => {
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

    for (const b of this.bubbles) {
      const fade = b.ambient ? 1 : (1 - b.age / b.life);
      const a = b.alpha * fade * opacity;
      if (a <= 0.01) continue;
      if (b.front && sf < MAX_PARTICLES) {
        putSp(this.spriteFrontData, sf++, b.x, b.y, b.size, b.size, 0.78, 0.96, 1.0, a, 0, 15, 0.2);
      } else if (sb < MAX_PARTICLES) {
        putSp(this.spriteBackData, sb++, b.x, b.y, b.size, b.size, 0.55, 0.88, 0.96, a * 0.72, 0, 15, 0.1);
      }
    }

    // Floating teamLab koi-to-flower scatter petals
    for (const pt of this.petals) {
      const fIn = clamp(pt.age / 0.16, 0, 1);
      const fOut = clamp((pt.life - pt.age) / 1.1, 0, 1);
      const a = fIn * fOut * 0.88 * opacity;
      if (a <= 0.01 || sf >= MAX_PARTICLES + MAX_PELLETS * 2) continue;
      const sz = pt.size * (0.85 + 0.3 * (1 - fOut));
      putSp(this.spriteFrontData, sf++, pt.x, pt.y, sz, sz * 0.82, pt.r, pt.g, pt.b, a, pt.rot, pt.tile, 0.45);
    }

    // Glowing golden fish food pellets on the water surface (soft halo + solid luminous orb!)
    for (const p of this.pellets) {
      const bob = 1 + Math.sin(time * 4.5 + p.pulsePhase) * 0.14;
      const fade = clamp((p.ttl - p.age) / 1.8, 0, 1);
      const glowSz = p.size * 4.6 * bob;
      const coreSz = p.size * 1.45 * bob;
      if (sf + 2 >= MAX_PARTICLES + MAX_PELLETS * 2) break;
      putSp(this.spriteFrontData, sf++, p.x, p.y, glowSz, glowSz, 1.0, 0.76, 0.28, 0.45 * fade * opacity, 0, 10, 0.6);
      putSp(this.spriteFrontData, sf++, p.x, p.y, coreSz, coreSz, 1.0, 0.92, 0.68, 0.96 * fade * opacity, 0, 10, 0.95);
    }

    this.spriteBackCount = sb;
    this.spriteFrontCount = sf;
  }

  getAccentColor() {
    return [0.44, 0.92, 0.92];
  }
}
