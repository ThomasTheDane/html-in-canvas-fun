/**
 * Custom GLSL ES 3.00 shaders for the teamLab WebGL2 + HTML-in-Canvas pipeline.
 * Includes exhibit backdrop (plus real-time Voronoi underwater caustics and wave shafts),
 * batched botanical/particle sprites, calligraphic bird trail ribbons, articulated wing-mesh
 * crows, skeletal dorsal Koi fish, expanding surface ripples, and live DOM refraction shaders.
 */

export function compileProgram(gl, vertSrc, fragSrc) {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vs, vertSrc);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    throw new Error('Vertex shader error: ' + gl.getShaderInfoLog(vs));
  }

  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fs, fragSrc);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    throw new Error('Fragment shader error: ' + gl.getShaderInfoLog(fs));
  }

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error('Program link error: ' + gl.getProgramInfoLog(prog));
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

// ============================================================================
// 1. FULLSCREEN EXHIBIT BACKDROP (Flowers void / Birds indigo / Underwater Koi pool)
// ============================================================================

export const BACKDROP_VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

export const BACKDROP_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform vec2 u_res;
uniform float u_time;
uniform vec3 u_weights; // (flowers, birds, fish)
uniform vec2 u_cursor;  // normalized 0..1 top-left origin
uniform float u_cursorActive;
uniform float u_season; // 0..4 cyclic color mood for Flowers
uniform vec4 u_ripples[16]; // (xNorm, yNorm, ageNorm, strength)

// Organic dual-layer animated underwater caustic shimmer
float causticLayer(vec2 p, float t) {
  vec2 i = p;
  float c = 0.0;
  float inten = 0.055;
  for (int n = 0; n < 4; n++) {
    float tn = t * (1.0 - 3.2 / float(n + 2));
    i = p + vec2(
      cos(tn - i.x) + sin(tn + i.y),
      sin(tn - i.y) + cos(tn + i.x)
    );
    c += 1.0 / max(0.08, length(vec2(
      p.x / max(0.05, abs(sin(i.x + tn) / inten)),
      p.y / max(0.05, abs(cos(i.y + tn) / inten))
    )));
  }
  c /= 4.0;
  c = 1.15 - pow(clamp(c, 0.0, 1.5), 1.38);
  return pow(clamp(abs(c), 0.0, 1.0), 6.2);
}

// Crisp continuous caustic net pattern
float crispCaustic(vec2 uv, float t) {
  vec2 p = uv * 6.4;
  float v1 = sin(p.x + sin(p.y * 1.15 + t * 0.72) * 1.65 + t * 0.31);
  float v2 = sin(p.y * 1.08 + cos(p.x * 1.1 - t * 0.64) * 1.75 - t * 0.28);
  float v3 = sin((p.x + p.y) * 0.78 + sin(p.x * 0.7 - p.y * 0.8 + t * 0.45) * 1.4);
  float ridge1 = 1.0 - abs(v1 + v2) * 0.5;
  float ridge2 = 1.0 - abs(v2 - v3) * 0.5;
  float n1 = pow(clamp(ridge1, 0.0, 1.0), 4.6);
  float n2 = pow(clamp(ridge2, 0.0, 1.0), 5.2);
  return n1 * 0.65 + n2 * 0.55;
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 cur = (u_cursor - 0.5) * vec2(aspect, 1.0);
  float distCur = length(p - cur);

  vec3 col = vec3(0.0);

  // ---- Exhibit I: FLOWERS obsidian gallery room with breathing seasonal aurora ----
  if (u_weights.x > 0.001) {
    vec3 baseF = mix(vec3(0.012, 0.009, 0.024), vec3(0.036, 0.017, 0.045), smoothstep(1.15, 0.0, length(p)));
    // Soft drifting seasonal hue ambient wash
    float s = u_season;
    vec3 tintA = mix(vec3(0.26, 0.04, 0.14), vec3(0.06, 0.11, 0.28), smoothstep(0.0, 1.0, fract(s * 0.25)));
    vec3 tintB = vec3(0.18, 0.06, 0.18) * (0.5 + 0.5 * sin(u_time * 0.18 + uv.x * 2.5));
    float mist = smoothstep(0.95, 0.05, length(p + vec2(sin(u_time * 0.11) * 0.2, cos(u_time * 0.09) * 0.14)));
    vec3 fCol = baseF + (tintA * 0.16 + tintB * 0.11) * mist;
    // Soft dark lantern glow trailing cursor
    float curAura = exp(-distCur * distCur * 8.5) * u_cursorActive;
    fCol += vec3(0.16, 0.055, 0.105) * curAura;
    // Museum corner vignette
    fCol *= smoothstep(1.38, 0.22, length(p * vec2(0.85, 1.0)));
    col += fCol * u_weights.x;
  }

  // ---- Exhibit II: BIRDS dark spatial-calligraphy obsidian chamber ----
  if (u_weights.y > 0.001) {
    vec3 topCol = vec3(0.008, 0.012, 0.032);
    vec3 midCol = vec3(0.018, 0.019, 0.048);
    vec3 floorCol = vec3(0.004, 0.006, 0.016);
    float band = exp(-pow((uv.y - 0.52) * 2.8, 2.0));
    vec3 bCol = mix(topCol, floorCol, uv.y) + midCol * band * 0.7;
    // Subtle dark mirror reflection sheen at lower museum floor
    float horizonGlow = exp(-abs(uv.y - 0.84) * 7.5) * (0.35 + 0.65 * (1.0 - abs(uv.x - 0.5) * 1.4));
    bCol += vec3(0.06, 0.045, 0.09) * horizonGlow * 0.55;
    // Warm candlelight glow around pointer
    float curGlow = exp(-distCur * distCur * 7.0) * u_cursorActive;
    bCol += vec3(0.09, 0.062, 0.032) * curGlow;
    col += bCol * u_weights.y;
  }

  // ---- Exhibit III: FISH deep shimmering underwater lagoon with volumetric caustics ----
  if (u_weights.z > 0.001) {
    // Accumulate interactive ripple refraction offsets on pool bed
    vec2 wWarp = vec2(0.0);
    float rippleShimmer = 0.0;
    for (int i = 0; i < 16; i++) {
      vec4 rp = u_ripples[i];
      if (rp.w <= 0.001) continue;
      vec2 rVec = (uv - rp.xy) * vec2(aspect, 1.0);
      float d = length(rVec);
      float radius = rp.z * 0.48;
      float ring = d - radius;
      float fade = (1.0 - rp.z) * (1.0 - rp.z) * rp.w;
      float wave = sin(ring * 66.0) * exp(-ring * ring * 260.0) * fade;
      vec2 dir = rVec / max(0.001, d);
      wWarp += dir * wave * 0.018;
      rippleShimmer += max(0.0, wave) * 0.42;
    }

    vec2 cUv = uv + wWarp;
    // Rich translucent aquatic depth gradient (illuminated emerald-turquoise top -> abyssal Prussian indigo bed)
    vec3 shallow = vec3(0.032, 0.255, 0.325);
    vec3 midWater = vec3(0.011, 0.125, 0.188);
    vec3 abyss = vec3(0.006, 0.048, 0.088);
    vec3 wCol = mix(shallow, midWater, smoothstep(0.0, 0.58, uv.y));
    wCol = mix(wCol, abyss, smoothstep(0.45, 1.0, uv.y));

    // Radial glow from sunlit pool overhead (center-top biased)
    float centerLight = exp(-length((p + vec2(0.0, 0.26)) * vec2(0.75, 1.05)) * 1.45);
    wCol += vec3(0.03, 0.16, 0.20) * centerLight;

    // Subtle diagonal volumetric underwater sunbeams / god-rays
    float rayX = (cUv.x - 0.5) * aspect + cUv.y * 0.38;
    float shaft1 = pow(0.5 + 0.5 * sin(rayX * 7.2 + u_time * 0.28 + sin(rayX * 3.1 - u_time * 0.18)), 3.2);
    float shaft2 = pow(0.5 + 0.5 * sin(rayX * 12.6 - u_time * 0.22 + 1.7), 4.0);
    float rayMask = (1.0 - smoothstep(0.08, 0.96, uv.y)) * (0.45 + 0.55 * smoothstep(1.25, 0.0, abs(p.x)));
    wCol += vec3(0.06, 0.26, 0.29) * (shaft1 * 0.28 + shaft2 * 0.18) * rayMask;

    // Twin moving caustic light nets projected across the deep dark pool bed
    vec2 scaleUv = vec2(cUv.x * aspect, cUv.y);
    float c1 = crispCaustic(scaleUv * 1.38 + vec2(u_time * 0.024, -u_time * 0.017), u_time * 0.52);
    float c2 = crispCaustic(scaleUv * 2.15 - vec2(u_time * 0.018, u_time * 0.022) + 2.4, u_time * 0.42 + 4.1);
    float c3 = crispCaustic(scaleUv * 3.25 + vec2(-u_time * 0.015, u_time * 0.019) + 5.7, u_time * 0.62);
    vec3 causticCol =
      vec3(0.08, 0.44, 0.50) * (c1 * 0.42) +
      vec3(0.14, 0.58, 0.60) * (c2 * 0.30) +
      vec3(0.32, 0.72, 0.70) * (c3 * 0.16);
    float causticMask = 0.25 + 0.75 * smoothstep(1.22, 0.05, length(p * vec2(0.84, 0.94)));
    wCol += causticCol * causticMask * 0.56;

    // Fine organic light filaments rippling across the water floor
    float fineWave = sin((scaleUv.x * 26.0 + sin(scaleUv.y * 11.0 + u_time * 0.55) * 2.2)) * 0.5 + 0.5;
    wCol += vec3(0.01, 0.045, 0.058) * pow(fineWave, 3.0) * (1.0 - uv.y * 0.45) * 0.42;

    // Subtle glassy caustic glints along active expanding ripple crests
    wCol += vec3(0.14, 0.48, 0.52) * rippleShimmer * 0.68;

    // Soft bright aquamarine lantern beneath hand hover
    float handGlow = exp(-distCur * distCur * 9.0) * u_cursorActive;
    wCol += vec3(0.045, 0.18, 0.20) * handGlow;

    // Frame vignette so edges drift into tranquil abyssal indigo-teal
    float vig = smoothstep(1.42, 0.22, length(p * vec2(0.76, 0.96)));
    wCol *= (0.48 + 0.52 * vig);

    col += wCol * u_weights.z;
  }

  // Subtle filmic grain to banish dark 8-bit banding
  float grain = fract(sin(dot(gl_FragCoord.xy + fract(u_time), vec2(12.9898, 78.233))) * 43758.5453);
  col += (grain - 0.5) * (1.2 / 255.0);

  outColor = vec4(col, 1.0);
}
`;

// ============================================================================
// 2. INSTANCED BOTANICAL & PARTICLE SPRITE SHADER (4x4 Atlas)
// ============================================================================

export const SPRITE_VERT = `#version 300 es
precision highp float;
in vec2 a_corner; // (-0.5..0.5, -0.5..0.5)

// Per-instance attributes
in vec4 a_xform;  // (cx_px, cy_px, sx_px, sy_px)
in vec4 a_color;  // (r, g, b, alpha)
in vec3 a_params; // (rotation_rad, tileIndex 0..15, tiltGlow)

uniform vec2 u_viewport; // CSS pixel viewport width, height

out vec2 v_uv;
out vec4 v_color;
out float v_glow;

void main() {
  float c = cos(a_params.x);
  float s = sin(a_params.x);
  vec2 local = a_corner * a_xform.zw;
  vec2 rotated = vec2(local.x * c - local.y * s, local.x * s + local.y * c);
  vec2 px = a_xform.xy + rotated;

  vec2 ndc = (px / u_viewport) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);

  float tile = floor(a_params.y + 0.5);
  float col = mod(tile, 4.0);
  float row = floor(tile / 4.0);
  vec2 cellUv = (a_corner + 0.5);
  // Inset slightly to eliminate atlas neighbor bleed at mip margins
  cellUv = mix(vec2(0.012), vec2(0.988), cellUv);
  v_uv = (vec2(col, row) + cellUv) * 0.25;
  v_color = a_color;
  v_glow = a_params.z;
}
`;

export const SPRITE_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec4 v_color;
in float v_glow;
out vec4 outColor;

uniform sampler2D u_atlas;

void main() {
  vec4 tex = texture(u_atlas, v_uv);
  float a = tex.a * v_color.a;
  if (a < 0.003) discard;
  vec3 rgb = tex.rgb * v_color.rgb;
  // Subtle luminous silk sheen when blossoming
  rgb += tex.rgb * v_glow * vec3(0.32, 0.26, 0.28);
  outColor = vec4(rgb * a, a);
}
`;

// ============================================================================
// 3. SPATIAL CALLIGRAPHY BIRD TRAIL RIBBON SHADER
// ============================================================================

export const RIBBON_VERT = `#version 300 es
precision highp float;
in vec2 a_pos;    // CSS px
in vec2 a_uv;     // u = side (-1..1), v = life (0=head, 1=tail)
in vec4 a_color;  // (r, g, b, alpha)

uniform vec2 u_viewport;

out vec2 v_uv;
out vec4 v_color;

void main() {
  vec2 ndc = (a_pos / u_viewport) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_uv = a_uv;
  v_color = a_color;
}
`;

export const RIBBON_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec4 v_color;
out vec4 outColor;

uniform float u_time;

void main() {
  float across = abs(v_uv.x);
  // Smooth brush calligraphy core + feather silk fibers along the ribbon length
  float core = exp(-across * across * 9.5);
  float soft = pow(max(0.0, 1.0 - across), 2.1);
  // Subtle silky multi-strand ink bristle shimmer
  float strands = 0.65 + 0.35 * sin(v_uv.x * 16.0 + sin(v_uv.y * 18.0 - u_time * 3.0) * 1.4);
  float glowMask = soft * strands * 0.72 + core * 0.92;
  float alpha = glowMask * v_color.a;
  if (alpha < 0.002) discard;

  // Slightly incandescent pearl-white filament inside the hot core near head
  float hotCore = core * (1.0 - smoothstep(0.0, 0.65, v_uv.y));
  vec3 rgb = mix(v_color.rgb, vec3(1.0, 0.98, 0.92), hotCore * 0.65);
  outColor = vec4(rgb * alpha, alpha);
}
`;

// ============================================================================
// 4. ARTICULATED LUMINOUS BIRD BODY SHADER (Yatagarasu Crows)
// ============================================================================

export const BIRD_VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec4 a_color;
in float a_rim;

uniform vec2 u_viewport;

out vec4 v_color;
out float v_rim;

void main() {
  vec2 ndc = (a_pos / u_viewport) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_color = a_color;
  v_rim = a_rim;
}
`;

export const BIRD_FRAG = `#version 300 es
precision highp float;
in vec4 v_color;
in float v_rim;
out vec4 outColor;

void main() {
  float a = v_color.a;
  if (a < 0.002) discard;
  vec3 rgb = mix(v_color.rgb * 0.72, vec3(1.0, 0.96, 0.88), clamp(v_rim, 0.0, 1.0) * 0.75);
  outColor = vec4(rgb * a, a);
}
`;

// ============================================================================
// 5. SKELETAL SPINE-DEFORMED NISHIKIGOI KOI SHADER
// ============================================================================

export const KOI_VERT = `#version 300 es
precision highp float;
in vec2 a_pos;   // CSS px
in vec2 a_uv;    // atlas UV
in vec4 a_tint;  // rgba (for shadow mode or depth tinting)

uniform vec2 u_viewport;

out vec2 v_uv;
out vec4 v_tint;

void main() {
  vec2 ndc = (a_pos / u_viewport) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_uv = a_uv;
  v_tint = a_tint;
}
`;

export const KOI_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec4 v_tint;
out vec4 outColor;

uniform sampler2D u_koiAtlas;
uniform float u_shadowMode;
uniform float u_time;

void main() {
  vec4 tex = texture(u_koiAtlas, v_uv);
  float a = tex.a * v_tint.a;
  if (a < 0.004) discard;

  if (u_shadowMode > 0.5) {
    // Deep translucent teal-obsidian silhouette cast gently onto floor
    float sa = a * 0.36;
    outColor = vec4(vec3(0.0, 0.025, 0.045) * sa, sa);
    return;
  }

  // Wet enameled underwater caustic shimmer gliding gently across koi scales
  float glint = 0.5 + 0.5 * sin(v_uv.x * 26.0 - u_time * 3.2 + sin(v_uv.y * 50.0 + u_time * 1.4));
  glint = pow(glint, 4.0) * 0.14;
  vec3 rgb = tex.rgb * v_tint.rgb + vec3(0.14, 0.34, 0.38) * glint;
  outColor = vec4(rgb * a, a);
}
`;

// ============================================================================
// 6. EXPANDING WATER RIPPLE & GLOWING FOOD RING SHADER
// ============================================================================

export const RIPPLE_VERT = `#version 300 es
precision highp float;
in vec2 a_corner;
in vec4 a_ring;  // (cx_px, cy_px, radius_px, ageNorm 0..1)
in vec4 a_color; // (r, g, b, alpha)

uniform vec2 u_viewport;

out vec2 v_local;
out float v_age;
out vec4 v_color;

void main() {
  vec2 px = a_ring.xy + a_corner * (a_ring.z * 2.0);
  vec2 ndc = (px / u_viewport) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_local = a_corner * 2.0; // -1..1
  v_age = a_ring.w;
  v_color = a_color;
}
`;

export const RIPPLE_FRAG = `#version 300 es
precision highp float;
in vec2 v_local;
in float v_age;
in vec4 v_color;
out vec4 outColor;

void main() {
  float d = length(v_local);
  if (d > 1.0) discard;
  float r1 = exp(-pow((d - 0.90) * 34.0, 2.0));
  float r2 = exp(-pow((d - 0.72) * 26.0, 2.0)) * 0.36;
  float r3 = exp(-pow((d - 0.54) * 20.0, 2.0)) * 0.14;
  float mask = (r1 + r2 + r3) * pow(1.0 - v_age, 1.35) * smoothstep(0.0, 0.06, v_age);
  float a = mask * v_color.a;
  if (a < 0.002) discard;
  outColor = vec4(v_color.rgb * a, a);
}
`;

// ============================================================================
// 7. LIVE HTML-IN-CANVAS SHADER (gl.texElementSubImage2D DOM texture plane!)
//    Renders transparent floating DOM sections directly inside the WebGL2 room
//    with soft dark legibility halo, live floral glow, crow light shimmer, and
//    underwater caustic / ripple refraction!
// ============================================================================

export const DOM_VERT = `#version 300 es
precision highp float;
in vec2 a_corner; // 0..1 quad

uniform vec4 u_rect;     // (left_px, top_px, width_px, height_px)
uniform vec2 u_viewport; // (viewW_px, viewH_px)

out vec2 v_uv;
out vec2 v_screenUv;

void main() {
  vec2 px = u_rect.xy + a_corner * u_rect.zw;
  vec2 ndc = (px / u_viewport) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_uv = a_corner;
  v_screenUv = px / u_viewport;
}
`;

export const DOM_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec2 v_screenUv;
out vec4 outColor;

uniform sampler2D u_domTex;
uniform float u_opacity;
uniform int u_mode; // 0 = flowers, 1 = birds, 2 = fish
uniform float u_time;
uniform vec2 u_viewport;
uniform vec2 u_cursor;       // normalized 0..1 screen coords
uniform float u_cursorActive;
uniform float u_motionScale; // 0 if reduced/paused, 1 normal
uniform vec4 u_ripples[16];  // interactive ripples (xNorm, yNorm, ageNorm, strength)
uniform vec3 u_accentColor;  // active lighting accent hue

// Smooth feathered underwater caustics for shimmering across letters
float textCaustic(vec2 uv, float t) {
  vec2 p = uv * 9.5;
  float a = sin(p.x + sin(p.y * 1.2 + t * 0.72) * 1.4 + t * 0.35);
  float b = sin(p.y * 1.1 + cos(p.x * 0.9 - t * 0.6) * 1.5 - t * 0.25);
  return pow(clamp(1.0 - abs(a + b) * 0.48, 0.0, 1.0), 4.2);
}

void main() {
  if (u_opacity <= 0.002) discard;

  float aspect = u_viewport.x / max(1.0, u_viewport.y);
  vec2 sampleUv = v_uv;
  vec2 disp = vec2(0.0);
  float chroma = 0.0;
  float causticBoost = 0.0;

  if (u_mode == 2) {
    // Exhibit III (Fish): Live HTML page refracted gently beneath shimmering water!
    vec2 sP = vec2(v_screenUv.x * aspect, v_screenUv.y);
    float ambientX = sin(sP.y * 15.0 + u_time * 1.45) * 0.0009 + cos(sP.x * 11.0 - u_time * 1.1) * 0.0006;
    float ambientY = cos(sP.x * 14.0 + u_time * 1.25) * 0.0009;
    disp += vec2(ambientX, ambientY) * u_motionScale;

    for (int i = 0; i < 16; i++) {
      vec4 rp = u_ripples[i];
      if (rp.w <= 0.001) continue;
      vec2 delta = (v_screenUv - rp.xy) * vec2(aspect, 1.0);
      float d = length(delta);
      float rad = rp.z * 0.48;
      float ring = d - rad;
      float fade = (1.0 - rp.z) * (1.0 - rp.z) * rp.w;
      float wave = sin(ring * 58.0) * exp(-ring * ring * 210.0) * fade;
      vec2 dir = delta / max(0.001, d);
      disp += dir * wave * 0.0075 * u_motionScale;
      chroma += abs(wave) * 0.0032 * u_motionScale;
    }

    causticBoost = textCaustic(sP + disp * 4.0, u_time * 0.65);
  } else if (u_mode == 0) {
    // Exhibit I (Flowers): subtle gentle radiant heat breeze near the cursor
    vec2 dc = (v_screenUv - u_cursor) * vec2(aspect, 1.0);
    float d = length(dc);
    float push = exp(-d * d * 42.0) * u_cursorActive * 0.0011 * u_motionScale;
    disp += dc * sin(u_time * 2.2 - d * 14.0) * push;
  } else if (u_mode == 1) {
    // Exhibit II (Birds): ultra-subtle luminous calligraphy breeze deflection near pointer
    vec2 dc = (v_screenUv - u_cursor) * vec2(aspect, 1.0);
    float d = length(dc);
    float slip = exp(-d * d * 28.0) * u_cursorActive * 0.0013 * u_motionScale;
    disp += vec2(-dc.y, dc.x) * slip;
  }

  sampleUv = clamp(sampleUv + disp, vec2(0.001), vec2(0.999));

  // Sample crisp live DOM pixels (with micro-dispersion on active water waves)
  vec4 domSample = texture(u_domTex, sampleUv);
  vec3 domRgb = domSample.rgb;
  float domAlpha = domSample.a;

  if (chroma > 0.00025) {
    float r = texture(u_domTex, clamp(sampleUv + vec2(chroma, 0.0), 0.001, 0.999)).r;
    float b = texture(u_domTex, clamp(sampleUv - vec2(chroma, chroma * 0.45), 0.001, 0.999)).b;
    domRgb = vec3(r, domSample.g, b);
    domAlpha = max(domAlpha, (r + b) * 0.12);
  }

  // Soft velvet oval scrim clamped strictly to zero well before quad edges (zero visible seam!)
  vec2 centered = (v_uv - 0.5) * 2.0;
  float ellip = length(centered * vec2(1.04, 1.06));
  float scrimMask = pow(clamp(1.0 - smoothstep(0.18, 0.96, ellip), 0.0, 1.0), 1.65);
  float scrimAlpha = scrimMask * (u_mode == 2 ? 0.28 : 0.46) * u_opacity;
  vec3 scrimColor = u_mode == 2 ? vec3(0.006, 0.052, 0.082) : (u_mode == 1 ? vec3(0.006, 0.009, 0.022) : vec3(0.012, 0.007, 0.022));

  // Ambient glow falling gently onto bright letters from cursor & active art light
  float dCur = length((v_screenUv - u_cursor) * vec2(aspect, 1.0));
  float proximityGlow = exp(-dCur * dCur * 14.0) * u_cursorActive;
  vec3 litRgb = domRgb;
  if (u_mode == 2) {
    // Subdued sparkling aquamarine caustic sheen washing over submerged white typography
    litRgb += domAlpha * vec3(0.16, 0.48, 0.52) * causticBoost * 0.34;
    litRgb += domAlpha * vec3(0.18, 0.46, 0.50) * proximityGlow * 0.18;
  } else if (u_mode == 1) {
    litRgb += domAlpha * u_accentColor * proximityGlow * 0.24;
  } else {
    litRgb += domAlpha * u_accentColor * proximityGlow * 0.22;
  }

  // Composite live DOM text over subtle radial scrim
  // gl.texElementSubImage2D uploads premultiplied RGBA from Skia.
  float outA = domAlpha * u_opacity;
  vec3 scrimPre = scrimColor * scrimAlpha;
  vec3 textPre = litRgb * u_opacity;
  vec3 finalPre = textPre + scrimPre * (1.0 - outA);
  float finalA = outA + scrimAlpha * (1.0 - outA);

  outColor = vec4(finalPre, finalA);
}
`;
