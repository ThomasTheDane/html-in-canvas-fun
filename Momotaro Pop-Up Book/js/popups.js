import * as THREE from '../vendor/three.module.min.js';
import * as Art from './artwork.js';

/**
 * Physical 3D paper-engineering builder for Momotarō Pop-Up Book.
 *
 * Authentic origami / kirigami V-fold kinematics:
 *   Every spread diorama is partitioned along the book's central spine crease (`x = 0`)
 *   into a rigid LEFT wing (`leftWing`, glued strictly onto `leaf[s-1]`) and RIGHT wing
 *   (`rightWing`, glued strictly onto `leaf[s]`). Center-spanning standees (river waves,
 *   Mount Fuji, Torii gate, storm sea, cypress boat & billowing sail, iron fortress gate,
 *   lantern garland, drum bridge, lacquer treasure chest) are cleanly split at `x = 0`
 *   with continuous split UVs `[0..0.5]` / `[0.5..1.0]`.
 *
 * Inside the spread's symmetry bisector frame (`θ_bis = (θ_L + θ_R) / 2`, half-angle
 * `φ = (θ_L - θ_R) / 2 ∈ [0, π/2]`):
 *   - Right wing basis `M_R(φ)`: X = (sin φ,  cos φ, 0), Y = (0, sin φ, cos φ), Z = (0, 0, 1)
 *   - Left  wing basis `M_L(φ)`: X = (sin φ, -cos φ, 0), Y = (0, sin φ, cos φ), Z = (0, 0, 1)
 *
 * Properties verified analytically for EVERY dihedral opening angle `gap = 2φ ∈ (0, π]`:
 *   1. `det(M_L) = det(M_R) = sin²φ > 0` (right-handed winding preserved; zero inverted normals).
 *   2. Exact spine closure: at `x = 0`, `M_L(0, y, z) === M_R(0, y, z) === (0, y·sin φ, z + y·cos φ)`.
 *   3. Exact page attachment: at `y = 0`, `M_R` lies flush ON `leaf[s]` and `M_L` lies flush ON `leaf[s-1]`.
 *   4. Zero page clipping (proof): signed distance of ANY vertex `(x, y ≥ 0, z)` to its own leaf plane
 *      is `y · sin²φ ≥ 0` and to the opposing leaf plane is `2|x| · sin φ · cos φ + y · sin²φ ≥ 0`!
 *   5. Every cutout folds FORWARD (+Z) along `z + y·cos φ` so tall backdrops remain 100% INSIDE the
 *      closed book covers (`z ∈ [-3.25, +3.25]`).
 */

const SHARED_STRUT_MAT = new THREE.MeshStandardMaterial({
  color: 0xe6dac2,
  roughness: 0.92,
  metalness: 0.0,
  side: THREE.DoubleSide
});

const SHARED_SLOT_RIM_MAT = new THREE.MeshStandardMaterial({
  color: 0x3b2c20,
  roughness: 0.95,
  metalness: 0.0
});

const SHARED_BRASS_MAT = new THREE.MeshStandardMaterial({
  color: 0xd0a448,
  roughness: 0.35,
  metalness: 0.72
});

const SHARED_WOOD_MAT = new THREE.MeshStandardMaterial({
  color: 0x5c3c24,
  roughness: 0.84,
  metalness: 0.04
});

function createCardstockMaterial(texture, { emissiveColor = 0x000000, emissiveIntensity = 0 } = {}) {
  return new THREE.MeshStandardMaterial({
    map: texture,
    transparent: false,
    alphaTest: 0.38,
    roughness: 0.88,
    metalness: 0.02,
    emissive: new THREE.Color(emissiveColor),
    emissiveIntensity,
    side: THREE.FrontSide
  });
}

function createBackCardMaterial(texture, tintHex = 0xf2e8d4) {
  return new THREE.MeshStandardMaterial({
    color: tintHex,
    map: texture,
    alphaMap: null,
    transparent: false,
    alphaTest: 0.38,
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.BackSide
  });
}

function createDepthMat(texture) {
  return new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: texture,
    alphaTest: 0.38,
    side: THREE.DoubleSide
  });
}

/**
 * Prevents Three.js sphere frustum culling from popping sheared origami wings mid-flip.
 */
function markTreeNoCull(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.frustumCulled = false;
    }
  });
}

/**
 * Builds a single-sided thick die-cut cardstock cutout hinged at `y = 0`.
 */
function createCutoutStandee(
  texture,
  width,
  height,
  {
    pivotOffsetY = 0,
    thickness = 0.03,
    anchorGlueTab = true,
    rearStrut = true,
    castShadow = true,
    receiveShadow = true,
    tintBack = 0xf0e4cc,
    emissive = 0x000000,
    emissiveIntensity = 0,
    uMin = 0,
    uMax = 1,
    centerShiftX = 0
  } = {}
) {
  const root = new THREE.Group();

  const frontGeo = new THREE.PlaneGeometry(width, height, 1, 1);
  if (uMin !== 0 || uMax !== 1) {
    const uv = frontGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setX(i, THREE.MathUtils.lerp(uMin, uMax, uv.getX(i)));
    }
    uv.needsUpdate = true;
  }
  frontGeo.translate(centerShiftX, height * 0.5 + pivotOffsetY, 0);

  const frontMat = createCardstockMaterial(texture, {
    emissiveColor: emissive,
    emissiveIntensity
  });
  const frontMesh = new THREE.Mesh(frontGeo, frontMat);
  frontMesh.castShadow = castShadow;
  frontMesh.receiveShadow = receiveShadow;
  frontMesh.position.z = thickness * 0.5;
  frontMesh.customDepthMaterial = createDepthMat(texture);
  root.add(frontMesh);

  const backMat = createBackCardMaterial(texture, tintBack);
  const backMesh = new THREE.Mesh(frontGeo, backMat);
  backMesh.position.z = -thickness * 0.5;
  backMesh.castShadow = false;
  backMesh.receiveShadow = true;
  backMesh.customDepthMaterial = createDepthMat(texture);
  root.add(backMesh);

  if (anchorGlueTab) {
    const tabW = Math.min(width * 0.42, 0.85);
    const tabGeo = new THREE.PlaneGeometry(tabW, 0.2);
    tabGeo.rotateX(-Math.PI * 0.5);
    const tab = new THREE.Mesh(tabGeo, SHARED_STRUT_MAT);
    tab.position.set(centerShiftX, 0.004, -0.1);
    tab.receiveShadow = true;
    root.add(tab);
  }

  let strutMesh = null;
  if (rearStrut && height > 0.65) {
    const strutH = Math.min(height * 0.46, 0.9);
    const strutD = strutH * 0.5;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0, strutH);
    shape.lineTo(-strutD, 0);
    shape.closePath();
    const sGeo = new THREE.ShapeGeometry(shape);
    sGeo.rotateY(-Math.PI * 0.5);
    strutMesh = new THREE.Mesh(sGeo, SHARED_STRUT_MAT);
    strutMesh.position.set(centerShiftX, 0.008, -thickness * 0.8);
    strutMesh.castShadow = true;
    strutMesh.receiveShadow = true;
    root.add(strutMesh);
  }

  return { root, frontMesh, backMesh, frontMat, strutMesh };
}

/**
 * Builds an exact left/right split V-fold standee scored down the book's center spine (`x = 0`).
 * `left.root` resides in `leftWing` (`x ∈ [-width/2, 0]`, `u ∈ [0, 0.5]`);
 * `right.root` resides in `rightWing` (`x ∈ [0, +width/2]`, `u ∈ [0.5, 1.0]`).
 */
function createSplitStandee(texture, totalWidth, height, opts = {}) {
  const halfW = totalWidth * 0.5;
  const left = createCutoutStandee(texture, halfW, height, {
    ...opts,
    uMin: 0,
    uMax: 0.5,
    centerShiftX: -halfW * 0.5,
    rearStrut: opts.rearStrut === true
  });
  const right = createCutoutStandee(texture, halfW, height, {
    ...opts,
    uMin: 0.5,
    uMax: 1.0,
    centerShiftX: halfW * 0.5,
    rearStrut: opts.rearStrut === true
  });
  return { left, right };
}

/**
 * Remaps the horizontal UV slice of a split half-box (`chestBox` / `lidMesh`)
 * so `front`, `back`, `top`, and `bottom` textures join continuously across `x = 0`.
 */
function remapHalfBoxUV(geo, side) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const isLeft = side === 'left';
  for (let i = 0; i < pos.count; i++) {
    const nx = norm.getX(i);
    const nz = norm.getZ(i);
    const ny = norm.getY(i);
    if (Math.abs(nx) < 0.5) {
      const u = uv.getX(i);
      if (nz > 0.5 || ny > 0.5) {
        // Front (+Z) & Top (+Y): left maps u [0..0.5], right maps [0.5..1]
        uv.setX(i, isLeft ? u * 0.5 : 0.5 + u * 0.5);
      } else if (nz < -0.5) {
        // Back (-Z): BoxGeometry runs u opposite to world +X
        uv.setX(i, isLeft ? 0.5 + u * 0.5 : u * 0.5);
      }
    }
  }
  uv.needsUpdate = true;
}

/**
 * Creates a split horizontal/vertical origami fold rig (`bisectorGroup -> { leftWing, rightWing, seamGroup }`).
 * Given exact world angles & positions of the two neighboring book leaves (`leaves[s-1]` and `leaves[s]`),
 * computes non-clipping basis matrices for both wings inside `bisectorGroup`.
 */
function createFoldRig() {
  const root = new THREE.Group();
  const leftWing = new THREE.Group();
  const rightWing = new THREE.Group();
  const seamGroup = new THREE.Group();

  leftWing.matrixAutoUpdate = false;
  rightWing.matrixAutoUpdate = false;
  seamGroup.matrixAutoUpdate = false;

  root.add(leftWing, rightWing, seamGroup);

  const vx = new THREE.Vector3();
  const vy = new THREE.Vector3();
  const vz = new THREE.Vector3();

  function applyAngles(thetaLeft, thetaRight, yLeft, yRight, halfTL, halfTR) {
    const gap = Math.max(0, thetaLeft - thetaRight); // `0` closed -> `π` open flat
    const phi = gap * 0.5;                           // `[0, π/2]`
    const thetaBis = (thetaLeft + thetaRight) * 0.5; // bisector ray angle `[0, π]`

    // Orient bisector so local +Y aligns with `(cos θ_bis, sin θ_bis, 0)`
    root.rotation.set(0, 0, thetaBis - Math.PI * 0.5);

    // Solve exact inner-page offset corner in bookGroup XY so BOTH wings kiss the inner
    // faces of the two bounding slabs with positive outward clearance (`+0.014` above board/slab).
    const clearL = halfTL + 0.016;
    const clearR = halfTR + 0.016;
    const nLx = Math.sin(thetaLeft);
    const nLy = -Math.cos(thetaLeft);
    const nRx = -Math.sin(thetaRight);
    const nRy = Math.cos(thetaRight);

    const cL = nLy * yLeft + clearL;
    const cR = nRy * yRight + clearR;

    const det = nLx * nRy - nLy * nRx; // `=== sin(gap)`
    const flatY = Math.max(yLeft + clearL, yRight + clearR);

    let ox = 0;
    let oy = flatY;
    if (gap > 0.04 && Math.abs(det) > 0.04) {
      const ix = (cL * nRy - cR * nLy) / det;
      const iy = (nLx * cR - nRx * cL) / det;
      // Blend cleanly to flat spine bed as `gap → π` where lines become parallel (`det → 0`)
      const wSolve = THREE.MathUtils.smoothstep(Math.abs(det), 0.06, 0.42);
      const clampedIx = THREE.MathUtils.clamp(ix, -0.35, 0.35);
      const clampedIy = THREE.MathUtils.clamp(iy, Math.min(yLeft, yRight) - 0.1, flatY + 0.28);
      ox = THREE.MathUtils.lerp(0, clampedIx, wSolve);
      oy = THREE.MathUtils.lerp(flatY, clampedIy, wSolve);
    }
    root.position.set(ox, oy, 0);

    // Exact positive-determinant origami crease matrices (`det = safeSin² > 0`):
    //   Right wing (`x ≥ 0`): X follows right leaf `leaf[s]`, Y lifts forward along the shared crease ridge
    //   Left  wing (`x ≤ 0`): X follows left leaf `leaf[s-1]`, Y lifts forward along the SAME crease ridge
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const safeSin = Math.max(0.035, sinP);

    // Slight smooth fold bias: slightly crisp upright opening once wide open (`gap > 160°`)
    rightWing.matrix.makeBasis(
      vx.set(safeSin, cosP, 0),
      vy.set(0, safeSin, cosP),
      vz.set(0, 0, 1)
    );
    rightWing.matrixWorldNeedsUpdate = true;

    leftWing.matrix.makeBasis(
      vx.set(safeSin, -cosP, 0),
      vy.set(0, safeSin, cosP),
      vz.set(0, 0, 1)
    );
    leftWing.matrixWorldNeedsUpdate = true;

    // Shared center-axis crease matrix (strictly `x = 0` plane: masts, flagpoles, spine ornaments)
    seamGroup.matrix.makeBasis(
      vx.set(safeSin, 0, 0),
      vy.set(0, safeSin, cosP),
      vz.set(0, 0, 1)
    );
    seamGroup.matrixWorldNeedsUpdate = true;

    return { gap, phi, sinP, cosP };
  }

  return { root, leftWing, rightWing, seamGroup, applyAngles };
}

/**
 * Tiny circular brass brad pivot rivet pinning interlocking sliding mechanisms.
 */
function createBrassBrad(radius = 0.085) {
  const geo = new THREE.CylinderGeometry(radius, radius, 0.032, 16);
  const m = new THREE.Mesh(geo, SHARED_BRASS_MAT);
  m.castShadow = true;
  return m;
}

/**
 * Build a rigid protruding pull-tab paper slider anchored at outer page margin.
 */
function createPullTabAssembly({
  id,
  spreadIndex,
  label,
  side = 'right',
  color = '#96261d',
  subKanji = '引',
  zPos = -1.3,
  edgeX = 5.4,
  maxTravel = 1.45,
  yHeight = 0.025
}) {
  const isRight = side === 'right';
  const tex = Art.makePullTabTexture(label, isRight ? '▸' : '◂', color, subKanji);
  const group = new THREE.Group();
  group.position.set(isRight ? edgeX : -edgeX, yHeight, zPos);

  const slotGeo = new THREE.BoxGeometry(0.14, 0.028, 0.98);
  const slot = new THREE.Mesh(slotGeo, SHARED_SLOT_RIM_MAT);
  slot.position.set(isRight ? -0.18 : 0.18, 0.004, 0);
  group.add(slot);

  const stripGroup = new THREE.Group();
  group.add(stripGroup);

  const tabW = 2.05;
  const tabH = 0.78;
  const cardGeo = new THREE.BoxGeometry(tabW, 0.042, tabH);
  const cardMatEdge = new THREE.MeshStandardMaterial({
    color: 0xe8d9bc,
    roughness: 0.9
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.74,
    metalness: 0.06
  });
  const matArr = [cardMatEdge, cardMatEdge, topMat, cardMatEdge, cardMatEdge, cardMatEdge];
  const hitMesh = new THREE.Mesh(cardGeo, matArr);
  hitMesh.castShadow = true;
  hitMesh.receiveShadow = true;
  hitMesh.position.x = isRight ? 0.36 : -0.36;
  hitMesh.userData = {
    isPullTab: true,
    tabId: id,
    spreadIndex,
    side,
    maxTravel
  };
  stripGroup.add(hitMesh);

  const railGeo = new THREE.PlaneGeometry(maxTravel + 0.5, 0.42);
  railGeo.rotateX(-Math.PI * 0.5);
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xf4ead2,
    roughness: 0.92
  });
  const rail = new THREE.Mesh(railGeo, railMat);
  rail.position.set(isRight ? -maxTravel * 0.5 : maxTravel * 0.5, -0.012, 0);
  stripGroup.add(rail);

  const hitboxGeo = new THREE.BoxGeometry(tabW + 0.65, 0.45, tabH + 0.55);
  const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitbox = new THREE.Mesh(hitboxGeo, hitboxMat);
  hitbox.position.copy(hitMesh.position);
  hitbox.userData = { ...hitMesh.userData };
  stripGroup.add(hitbox);

  return {
    id,
    spreadIndex,
    side,
    type: 'slider',
    maxTravel,
    group,
    stripGroup,
    hitMesh: hitbox,
    visualMesh: hitMesh,
    setPull(val) {
      const clamped = THREE.MathUtils.clamp(val, 0, 1);
      stripGroup.position.x = (isRight ? 1 : -1) * clamped * maxTravel;
    }
  };
}

/**
 * Folded 3D triangular origami crane (`orizuru`) mesh for Spread 5 treasury finale.
 */
function createOrigamiCrane(colorHex = 0xe9b0a8, foil = false) {
  const crane = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: foil ? 0.38 : 0.72,
    metalness: foil ? 0.52 : 0.05,
    side: THREE.DoubleSide
  });

  const bodyGeo = new THREE.ConeGeometry(0.16, 0.46, 4);
  bodyGeo.rotateX(Math.PI * 0.5);
  const body = new THREE.Mesh(bodyGeo, mat);
  body.castShadow = true;
  crane.add(body);

  const wShape = new THREE.Shape();
  wShape.moveTo(0, 0);
  wShape.lineTo(0.62, 0.06);
  wShape.lineTo(0.18, -0.24);
  wShape.lineTo(0, -0.14);
  wShape.closePath();
  const wGeoL = new THREE.ShapeGeometry(wShape);
  wGeoL.rotateX(-Math.PI * 0.5);
  const wingL = new THREE.Mesh(wGeoL, mat);
  wingL.scale.x = -1;
  wingL.position.set(-0.04, 0.02, 0.06);
  wingL.castShadow = true;
  crane.add(wingL);

  const wingR = new THREE.Mesh(wGeoL, mat);
  wingR.position.set(0.04, 0.02, 0.06);
  wingR.castShadow = true;
  crane.add(wingR);

  const neckGeo = new THREE.ConeGeometry(0.05, 0.36, 3);
  const neck = new THREE.Mesh(neckGeo, mat);
  neck.position.set(0, 0.14, 0.22);
  neck.rotation.x = 0.48;
  crane.add(neck);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.32, 3), mat);
  tail.position.set(0, 0.12, -0.22);
  tail.rotation.x = -0.58;
  crane.add(tail);

  return { group: crane, wingL, wingR };
}

// ============================================================================
// BUILD ALL FIVE POP-UP SPREAD DIORAMAS
// ============================================================================

export function buildAllPopupDioramas(pageW = 5.4) {
  const spreads = {};
  const pullTabHandles = [];

  const heroBanner = Art.createDynamicBannerTexture('Momotarō', '勇');
  const boatSail = Art.createDynamicSailTexture('Peach Wave', 'Momotarō');
  const dangoSkewerTex = Art.createDangoSkewerTexture('millet');
  const reedTex = Art.makeReedTuftTexture('#3e6e48');

  // --------------------------------------------------------------------------
  // SPREAD 1: THE GIANT PEACH ON THE RIVER
  // --------------------------------------------------------------------------
  {
    const rig = createFoldRig();
    const { root: g, leftWing: L, rightWing: R } = rig;

    const textures = {
      wave0: Art.makeRiverWaveTexture(0),
      wave1: Art.makeRiverWaveTexture(1),
      wave2: Art.makeRiverWaveTexture(2),
      bambooL: Art.makeBambooGroveTexture('left'),
      bambooR: Art.makeBambooGroveTexture('right'),
      sakuraL: Art.makeSakuraBranchTexture(false),
      sakuraR: Art.makeSakuraBranchTexture(true),
      cottage: Art.makeMinkaCottageTexture(),
      obaasan: Art.makeObaasanTexture(),
      peachL: Art.makePeachHalfTexture('left'),
      peachR: Art.makePeachHalfTexture('right'),
      baby: Art.makeBabyMomotaroTexture()
    };

    // Single-page left-leaf flora & dwelling (`x <= 0`)
    const cottage = createCutoutStandee(textures.cottage, 2.3, 2.05);
    cottage.root.position.set(-3.35, 0.004, -2.55);
    cottage.root.rotation.y = 0.14;
    L.add(cottage.root);

    const bambooL = createCutoutStandee(textures.bambooL, 1.85, 2.95);
    bambooL.root.position.set(-4.15, 0.004, -2.25);
    bambooL.root.rotation.y = 0.2;
    L.add(bambooL.root);

    const sakuraL = createCutoutStandee(textures.sakuraL, 2.55, 1.75, { rearStrut: false });
    sakuraL.root.position.set(-2.3, 0.004, -2.65);
    sakuraL.root.rotation.y = 0.08;
    L.add(sakuraL.root);

    const reedL = createCutoutStandee(reedTex, 1.15, 0.72, { rearStrut: false });
    reedL.root.position.set(-4.2, 0.004, -0.45);
    L.add(reedL.root);

    const obaTrackSlot = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.016, 0.08), SHARED_SLOT_RIM_MAT);
    obaTrackSlot.position.set(-2.25, 0.004, -0.68);
    L.add(obaTrackSlot);

    const obaasan = createCutoutStandee(textures.obaasan, 1.55, 1.82);
    obaasan.root.position.set(-2.85, 0.006, -0.68);
    L.add(obaasan.root);

    // Single-page right-leaf flora (`x >= 0`)
    const bambooR = createCutoutStandee(textures.bambooR, 1.85, 2.95);
    bambooR.root.position.set(4.0, 0.004, -2.25);
    bambooR.root.rotation.y = -0.22;
    R.add(bambooR.root);

    const sakuraR = createCutoutStandee(textures.sakuraR, 2.6, 1.8, { rearStrut: false });
    sakuraR.root.position.set(2.55, 0.004, -2.55);
    sakuraR.root.rotation.y = -0.1;
    R.add(sakuraR.root);

    const reedR = createCutoutStandee(reedTex, 1.15, 0.72, { rearStrut: false });
    reedR.root.position.set(4.1, 0.004, -0.48);
    R.add(reedR.root);

    // Center-spanning river wave strips SPLIT down the vertical spine crease `x = 0`!
    const waveBack = createSplitStandee(textures.wave2, 7.6, 1.05, { rearStrut: false, anchorGlueTab: true });
    waveBack.left.root.position.set(0, 0.004, -1.92);
    waveBack.right.root.position.set(0, 0.004, -1.92);
    L.add(waveBack.left.root);
    R.add(waveBack.right.root);

    const waveMid = createSplitStandee(textures.wave0, 8.2, 0.98, { rearStrut: false, anchorGlueTab: true });
    waveMid.left.root.position.set(0, 0.004, -1.25);
    waveMid.right.root.position.set(0, 0.004, -1.25);
    L.add(waveMid.left.root);
    R.add(waveMid.right.root);

    const waveFront = createSplitStandee(textures.wave1, 7.8, 0.84, { rearStrut: false, anchorGlueTab: true });
    waveFront.left.root.position.set(0, 0.004, -0.52);
    waveFront.right.root.position.set(0, 0.004, -0.52);
    L.add(waveFront.left.root);
    R.add(waveFront.right.root);

    // Centerpiece Giant Peach split across the gutter (peachL on leftWing, peachR on rightWing!)
    const peachZ = -1.02;
    const peachBradL = createBrassBrad(0.08);
    peachBradL.position.set(-0.62, 0.018, peachZ + 0.14);
    L.add(peachBradL);

    const peachBradR = createBrassBrad(0.08);
    peachBradR.position.set(0.62, 0.018, peachZ + 0.14);
    R.add(peachBradR);

    // Split baby Momotarō crease cutout so he folds neatly between the two peach shells!
    const babySplit = createSplitStandee(textures.baby, 1.85, 2.25, {
      anchorGlueTab: false,
      rearStrut: false,
      emissive: 0xffe0a6,
      emissiveIntensity: 0.09
    });
    babySplit.left.root.position.set(0, 0.0, peachZ - 0.08);
    babySplit.right.root.position.set(0, 0.0, peachZ - 0.08);
    L.add(babySplit.left.root);
    R.add(babySplit.right.root);

    const halfLeftPivot = new THREE.Group();
    halfLeftPivot.position.set(-0.01, 0.14, peachZ + 0.12);
    const halfLeft = createCutoutStandee(textures.peachL, 1.72, 2.02, {
      anchorGlueTab: false,
      rearStrut: false
    });
    halfLeft.root.position.set(-0.85, -0.1, 0);
    halfLeftPivot.add(halfLeft.root);
    L.add(halfLeftPivot);

    const halfRightPivot = new THREE.Group();
    halfRightPivot.position.set(0.01, 0.14, peachZ + 0.12);
    const halfRight = createCutoutStandee(textures.peachR, 1.72, 2.02, {
      anchorGlueTab: false,
      rearStrut: false
    });
    halfRight.root.position.set(0.85, -0.1, 0);
    halfRightPivot.add(halfRight.root);
    R.add(halfRightPivot);

    // Sparkle rays neatly assigned to left & right wings
    const sparkleMats = [
      new THREE.MeshBasicMaterial({ color: 0xf6cf6e, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ color: 0xf7b2ba, side: THREE.DoubleSide })
    ];
    const sparks = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.065 + (i % 2) * 0.035, 4), sparkleMats[i % 2]);
      const ang = -Math.PI * 0.85 + (i / 7) * Math.PI * 0.7;
      const isLeftSide = Math.cos(ang) < 0;
      m.userData = { ang, rad: 1.15 + (i % 3) * 0.28, isLeftSide };
      (isLeftSide ? L : R).add(m);
      sparks.push(m);
    }

    const pullTab1 = createPullTabAssembly({
      id: 'peach',
      spreadIndex: 1,
      label: 'SPLIT PEACH',
      side: 'right',
      color: '#b4484d',
      subKanji: '桃',
      zPos: -1.15,
      edgeX: pageW,
      maxTravel: 0.92
    });
    R.add(pullTab1.group);
    pullTabHandles.push(pullTab1);

    markTreeNoCull(g);

    spreads[1] = {
      group: g,
      updateFold(thetaL, thetaR, yL, yR, halfTL, halfTR, state, timeSec) {
        const { gap, sinP } = rig.applyAngles(thetaL, thetaR, yL, yR, halfTL, halfTR);
        const flatOpen = THREE.MathUtils.smoothstep(gap, Math.PI * 0.55, Math.PI * 0.97);
        const pull = state.peachPull * flatOpen;
        const splitE = pull * pull * (3 - 2 * pull);

        // Keep horizontal wave sway strictly clamped to 0 while closed so the center crease stays watertight
        const bob = Math.sin(timeSec * 2.1) * 0.05 * flatOpen;
        const sxBack = Math.sin(timeSec * 1.1) * 0.08 * flatOpen;
        const sxMid = -Math.sin(timeSec * 1.45 + 0.8) * 0.1 * flatOpen;
        const sxFront = Math.sin(timeSec * 1.8 + 1.6) * 0.08 * flatOpen;
        waveBack.left.root.position.y = 0.004 + Math.max(0, sxBack * 0.25);
        waveBack.right.root.position.y = 0.004 + Math.max(0, sxBack * 0.25);
        waveMid.left.root.position.y = 0.004 + Math.max(0, sxMid * 0.3);
        waveMid.right.root.position.y = 0.004 + Math.max(0, sxMid * 0.3);
        waveFront.left.root.position.y = 0.004 + Math.max(0, sxFront * 0.25);
        waveFront.right.root.position.y = 0.004 + Math.max(0, sxFront * 0.25);

        // Grandma slides toward peach on the left page (`x <= -1.27`, safely left of spine!)
        obaasan.root.position.x = THREE.MathUtils.lerp(-2.85, -2.05, pull);
        obaasan.root.rotation.z = Math.sin(pull * Math.PI) * -0.07;

        // Subtle crisp frontward tilt only when completely laid flat (`sinP → 1`)
        const restPitch = flatOpen;
        cottage.root.rotation.x = -0.04 * restPitch;
        bambooL.root.rotation.x = -0.04 * restPitch;
        bambooR.root.rotation.x = -0.04 * restPitch;
        sakuraL.root.rotation.x = 0.04 * restPitch;
        sakuraR.root.rotation.x = 0.04 * restPitch;

        // Twin peach halves open apart around bottom crease when pulled!
        halfLeftPivot.rotation.z = THREE.MathUtils.lerp(0.0, 0.68, splitE);
        halfLeftPivot.position.x = THREE.MathUtils.lerp(-0.01, -0.46, splitE);
        halfLeftPivot.position.y = 0.14 + bob * 0.5 * (1 - splitE * 0.5);

        halfRightPivot.rotation.z = THREE.MathUtils.lerp(0.0, -0.68, splitE);
        halfRightPivot.position.x = THREE.MathUtils.lerp(0.01, 0.46, splitE);
        halfRightPivot.position.y = 0.14 + bob * 0.5 * (1 - splitE * 0.5);

        // Baby Momotarō emerges right out of the center split crease
        const babyVisible = splitE > 0.04 && sinP > 0.22;
        const bScale = THREE.MathUtils.lerp(0.45, 1.0, splitE);
        const bY = THREE.MathUtils.lerp(-0.06, 0.38 + Math.sin(timeSec * 3.1) * 0.04, splitE);
        babySplit.left.root.visible = babyVisible;
        babySplit.right.root.visible = babyVisible;
        babySplit.left.root.scale.setScalar(bScale);
        babySplit.right.root.scale.setScalar(bScale);
        babySplit.left.root.position.y = bY;
        babySplit.right.root.position.y = bY;

        sparks.forEach((sp, i) => {
          sp.visible = splitE > 0.14 && flatOpen > 0.5;
          const dist = sp.userData.rad * (0.65 + splitE * 0.52) + Math.sin(timeSec * 4 + i) * 0.06;
          sp.position.set(
            Math.cos(sp.userData.ang) * dist,
            1.28 + Math.sin(sp.userData.ang) * dist * 0.8 + splitE * 0.42,
            peachZ - 0.02
          );
          sp.rotation.z = timeSec * 1.4 + i;
          sp.scale.setScalar(splitE * (0.7 + 0.3 * Math.sin(timeSec * 5 + i)));
        });

        pullTab1.group.visible = gap > Math.PI * 0.62;
        pullTab1.setPull(state.peachPull * THREE.MathUtils.smoothstep(gap, Math.PI * 0.62, Math.PI * 0.94));
      }
    };
  }

  // --------------------------------------------------------------------------
  // SPREAD 2: THE GIFT OF KIBIDANGO
  // --------------------------------------------------------------------------
  {
    const rig = createFoldRig();
    const { root: g, leftWing: L, rightWing: R } = rig;

    const fujiTex = Art.makeMountFujiTexture();
    const toriiTex = Art.makeToriiGateTexture();
    const pineL = Art.makePineTreeTexture(false);
    const pineR = Art.makePineTreeTexture(true);
    const heroTex = Art.makeHeroMomotaroTexture();
    const dogTex = Art.makeShibaDogTexture();
    const monkeyTex = Art.makeMonkeySaruTexture(false);
    const pheasantTex = Art.makePheasantKijiTexture(false);

    // Mount Fuji cleanly split across x = 0 so its snowy peak forms a crisp paper crease!
    const fuji = createSplitStandee(fujiTex, 5.8, 3.05, { rearStrut: false });
    fuji.left.root.position.set(0, 0.004, -2.72);
    fuji.right.root.position.set(0, 0.004, -2.72);
    L.add(fuji.left.root);
    R.add(fuji.right.root);

    const pLeft = createCutoutStandee(pineL, 2.0, 2.55);
    pLeft.root.position.set(-3.7, 0.004, -2.15);
    pLeft.root.rotation.y = 0.18;
    L.add(pLeft.root);

    const pRight = createCutoutStandee(pineR, 2.0, 2.55);
    pRight.root.position.set(3.75, 0.004, -2.15);
    pRight.root.rotation.y = -0.18;
    R.add(pRight.root);

    // Towering vermilion Torii gate SPLIT down exact centerline x = 0!
    const torii = createSplitStandee(toriiTex, 3.2, 2.9, { rearStrut: false });
    torii.left.root.position.set(0, 0.008, -1.78);
    torii.right.root.position.set(0, 0.008, -1.78);
    L.add(torii.left.root);
    R.add(torii.right.root);

    // Brave Momotarō + live-printed hero banner glued on left page (`x < 0`)
    const hero = createCutoutStandee(heroTex, 1.55, 2.08);
    hero.root.position.set(-2.35, 0.008, -0.78);
    L.add(hero.root);

    const bannerGroup = new THREE.Group();
    bannerGroup.position.set(-3.28, 0.008, -0.88);
    const poleMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.036, 2.6, 8),
      SHARED_WOOD_MAT
    );
    poleMesh.position.set(0, 1.3, 0);
    poleMesh.castShadow = true;
    bannerGroup.add(poleMesh);
    const bannerCard = createCutoutStandee(heroBanner.texture, 1.02, 2.04, {
      anchorGlueTab: false,
      rearStrut: false
    });
    bannerCard.root.position.set(0.02, 0.56, 0.04);
    bannerGroup.add(bannerCard.root);
    L.add(bannerGroup);

    // Split path track slot rail (left track on `L`, right track on `R`)
    const dangoSlotL = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.016, 0.09), SHARED_SLOT_RIM_MAT);
    dangoSlotL.position.set(-1.025, 0.008, -0.45);
    L.add(dangoSlotL);
    const dangoSlotR = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.016, 0.09), SHARED_SLOT_RIM_MAT);
    dangoSlotR.position.set(1.925, 0.008, -0.45);
    R.add(dangoSlotR);

    // Dango skewer resting on left wing when page closes, moving freely across open track
    const dango = createCutoutStandee(dangoSkewerTex.texture, 1.22, 0.78, {
      anchorGlueTab: false,
      rearStrut: false
    });
    dango.root.position.set(-1.45, 0.02, -0.45);
    L.add(dango.root);

    // Three cam-hinged animal companions placed strictly on the right leaf (`x - w/2 > 0`)!
    const dog = createCutoutStandee(dogTex, 1.32, 1.2);
    dog.root.position.set(0.84, 0.008, -0.88);
    R.add(dog.root);

    const monkey = createCutoutStandee(monkeyTex, 1.38, 1.52);
    monkey.root.position.set(2.24, 0.008, -0.96);
    R.add(monkey.root);

    const pheasant = createCutoutStandee(pheasantTex, 1.48, 1.15, { rearStrut: false });
    pheasant.root.position.set(3.62, 0.008, -1.16);
    R.add(pheasant.root);

    [0.84, 2.24, 3.62].forEach((bx) => {
      const brad = createBrassBrad(0.065);
      brad.position.set(bx, 0.018, -0.78);
      R.add(brad);
    });

    const pullTab2 = createPullTabAssembly({
      id: 'dango',
      spreadIndex: 2,
      label: 'SHARE DANGO',
      side: 'right',
      color: '#2e6346',
      subKanji: '団',
      zPos: -0.95,
      edgeX: pageW,
      maxTravel: 0.96
    });
    R.add(pullTab2.group);
    pullTabHandles.push(pullTab2);

    markTreeNoCull(g);

    spreads[2] = {
      group: g,
      updateFold(thetaL, thetaR, yL, yR, halfTL, halfTR, state, timeSec) {
        const { gap } = rig.applyAngles(thetaL, thetaR, yL, yR, halfTL, halfTR);
        const flatOpen = THREE.MathUtils.smoothstep(gap, Math.PI * 0.62, Math.PI * 0.96);
        const pull = state.dangoPull * flatOpen;

        bannerCard.root.rotation.y = Math.sin(timeSec * 1.9) * 0.08 * flatOpen;

        // Kibidango skewer glides safely back to left side before spread folds shut
        const dangoX = THREE.MathUtils.lerp(-1.45, 3.45, pull);
        if (dangoX > 0 && dango.root.parent !== R) {
          R.add(dango.root);
        } else if (dangoX <= 0 && dango.root.parent !== L) {
          L.add(dango.root);
        }
        dango.root.position.x = flatOpen < 0.08 ? -1.45 : dangoX;
        dango.root.position.y = 0.02 + Math.abs(Math.sin(pull * Math.PI * 4)) * 0.12 * flatOpen;

        const dogUp = THREE.MathUtils.smoothstep(pull, 0.05, 0.36);
        const monkeyUp = THREE.MathUtils.smoothstep(pull, 0.32, 0.66);
        const pheasantUp = THREE.MathUtils.smoothstep(pull, 0.58, 0.92);

        dog.root.position.y = 0.008 + dogUp * Math.abs(Math.sin(timeSec * 5.2)) * 0.07;
        dog.root.rotation.z = dogUp * Math.sin(timeSec * 5.2) * 0.08;

        monkey.root.position.y = 0.008 + monkeyUp * (0.28 + Math.sin(timeSec * 4.4) * 0.09);
        monkey.root.rotation.z = monkeyUp * Math.sin(timeSec * 4.1) * 0.13;

        pheasant.root.position.y = 0.008 + pheasantUp * (0.72 + Math.sin(timeSec * 3.8 + 1.2) * 0.12);
        pheasant.root.rotation.z = -0.14 * pheasantUp + Math.sin(timeSec * 4.6) * 0.08 * pheasantUp;

        pullTab2.group.visible = gap > Math.PI * 0.62;
        pullTab2.setPull(state.dangoPull * flatOpen);
      }
    };
  }

  // --------------------------------------------------------------------------
  // SPREAD 3: CROSSING THE MIDNIGHT SEA (Wave Slider + Volvelle Compass Wheel!)
  // --------------------------------------------------------------------------
  {
    const rig = createFoldRig();
    const { root: g, leftWing: L, rightWing: R, seamGroup: S } = rig;

    const moonTex = Art.makeMoonCloudTexture();
    const islandTex = Art.makeIslandSilhouetteTexture();
    const boatTex = Art.makeBoatHullTexture();
    const scoutTex = Art.makePheasantKijiTexture(true);
    const waveTextures = [0, 1, 2, 3].map((i) => Art.makeStormWaveTexture(i));

    // Glowing moon sits on left page when folding closed (`x = -2.2, right edge = -0.68`)
    const moon = createCutoutStandee(moonTex, 3.05, 2.4, {
      emissive: 0xffe09c,
      emissiveIntensity: 0.24
    });
    moon.root.position.set(-2.2, 0.006, -2.65);
    L.add(moon.root);

    // Distant volcanic island mounted strictly on right page
    const island = createCutoutStandee(islandTex, 2.75, 1.62);
    island.root.position.set(2.95, 0.006, -2.55);
    R.add(island.root);

    // Scout pheasant tucked on right wing while folding
    const scout = createCutoutStandee(scoutTex, 1.42, 1.08, {
      anchorGlueTab: false,
      rearStrut: false
    });
    scout.root.position.set(1.45, 1.25, -1.78);
    R.add(scout.root);

    // 4 stacked indigo storm wave walls SPLIT down center spine `x = 0`!
    const waveBack = createSplitStandee(waveTextures[0], 9.4, 1.5, { rearStrut: false });
    waveBack.left.root.position.set(0, 0.004, -2.18);
    waveBack.right.root.position.set(0, 0.004, -2.18);
    L.add(waveBack.left.root);
    R.add(waveBack.right.root);

    const waveMidBack = createSplitStandee(waveTextures[1], 9.2, 1.38, { rearStrut: false });
    waveMidBack.left.root.position.set(0, 0.004, -1.55);
    waveMidBack.right.root.position.set(0, 0.004, -1.55);
    L.add(waveMidBack.left.root);
    R.add(waveMidBack.right.root);

    const waveMidFront = createSplitStandee(waveTextures[2], 9.0, 1.15, { rearStrut: false });
    waveMidFront.left.root.position.set(0, 0.004, -0.92);
    waveMidFront.right.root.position.set(0, 0.004, -0.92);
    L.add(waveMidFront.left.root);
    R.add(waveMidFront.right.root);

    const waveFore = createSplitStandee(waveTextures[3], 8.8, 0.9, { rearStrut: false });
    waveFore.left.root.position.set(0, 0.004, -0.42);
    waveFore.right.root.position.set(0, 0.004, -0.42);
    L.add(waveFore.left.root);
    R.add(waveFore.right.root);

    // Central rocking wooden cypress skiff SPLIT DOWN ITS KEEL (`x = 0`)!
    const boatZ = -1.25;
    const hullSplit = createSplitStandee(boatTex, 3.25, 1.42, {
      anchorGlueTab: false,
      rearStrut: false
    });
    hullSplit.left.root.position.set(0, 0.08, boatZ + 0.08);
    hullSplit.right.root.position.set(0, 0.08, boatZ + 0.08);
    L.add(hullSplit.left.root);
    R.add(hullSplit.right.root);

    // Wooden mast rests strictly along the spine crease (`seamGroup`)!
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.055, 2.75, 10),
      SHARED_WOOD_MAT
    );
    mast.position.set(0, 1.46, boatZ);
    mast.castShadow = true;
    S.add(mast);

    // Split billowing curved 3D paper sail across `x = 0` (`sailL` on leftWing, `sailR` on rightWing!)
    const sailMat = new THREE.MeshStandardMaterial({
      map: boatSail.texture,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide
    });
    const makeHalfSail = (isLeft) => {
      const hw = 1.85 * 0.5;
      const geo = new THREE.PlaneGeometry(hw, 1.85, 6, 6);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i) + (isLeft ? -hw * 0.5 : hw * 0.5);
        pos.setX(i, lx);
        const u = lx / 1.85; // -0.5 .. +0.5
        const v = pos.getY(i) / 1.85;
        const puff = Math.cos(u * Math.PI) * Math.cos(v * Math.PI) * 0.24;
        pos.setZ(i, puff);
        const origU = uv.getX(i);
        uv.setX(i, isLeft ? origU * 0.5 : 0.5 + origU * 0.5);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, sailMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.set(0, 1.66, boatZ + 0.06);
      return mesh;
    };
    const sailL = makeHalfSail(true);
    const sailR = makeHalfSail(false);
    L.add(sailL);
    R.add(sailR);

    // Split yardarm wooden cross-spokes
    const makeHalfSpar = (isLeft, yPos) => {
      const sparLen = 1.04;
      const geo = new THREE.CylinderGeometry(0.03, 0.03, sparLen, 8);
      geo.rotateZ(Math.PI * 0.5);
      geo.translate(isLeft ? -sparLen * 0.5 : sparLen * 0.5, 0, 0);
      const m = new THREE.Mesh(geo, SHARED_WOOD_MAT);
      m.position.set(0, yPos, boatZ + 0.02);
      return m;
    };
    const sparTopL = makeHalfSpar(true, 2.58);
    const sparBotL = makeHalfSpar(true, 0.74);
    const sparTopR = makeHalfSpar(false, 2.58);
    const sparBotR = makeHalfSpar(false, 0.74);
    L.add(sparTopL, sparBotL);
    R.add(sparTopR, sparBotR);

    const waveTab = createPullTabAssembly({
      id: 'wave',
      spreadIndex: 3,
      label: 'SURGE WAVES',
      side: 'left',
      color: '#1f4466',
      subKanji: '波',
      zPos: -1.15,
      edgeX: pageW,
      maxTravel: 0.96
    });
    L.add(waveTab.group);
    pullTabHandles.push(waveTab);

    // Volvelle compass wheel anchored squarely onto the right leaf margin!
    const volvelleGroup = new THREE.Group();
    volvelleGroup.position.set(pageW - 0.16, 0.028, -1.25);
    const wheelTex = Art.makeVolvelleWheelTexture();
    const wheelGeo = new THREE.CylinderGeometry(1.18, 1.18, 0.042, 32);
    const wheelEdgeMat = new THREE.MeshStandardMaterial({ color: 0xcca149, roughness: 0.5, metalness: 0.4 });
    const wheelFaceMat = new THREE.MeshStandardMaterial({ map: wheelTex, roughness: 0.65, metalness: 0.18 });
    const wheelMesh = new THREE.Mesh(wheelGeo, [wheelEdgeMat, wheelFaceMat, wheelEdgeMat]);
    wheelMesh.castShadow = true;
    wheelMesh.receiveShadow = true;
    volvelleGroup.add(wheelMesh);

    const brad = createBrassBrad(0.14);
    brad.position.set(0, 0.03, 0);
    volvelleGroup.add(brad);

    const wheelHitGeo = new THREE.CylinderGeometry(1.42, 1.42, 0.42, 20);
    const wheelHit = new THREE.Mesh(wheelHitGeo, new THREE.MeshBasicMaterial({ visible: false }));
    wheelHit.userData = {
      isPullTab: true,
      isVolvelle: true,
      tabId: 'moonDial',
      spreadIndex: 3,
      side: 'right'
    };
    volvelleGroup.add(wheelHit);
    R.add(volvelleGroup);

    pullTabHandles.push({
      id: 'moonDial',
      spreadIndex: 3,
      side: 'right',
      type: 'wheel',
      group: volvelleGroup,
      hitMesh: wheelHit,
      visualMesh: wheelMesh,
      setPull(val) {
        wheelMesh.rotation.y = val * Math.PI * 1.5;
      }
    });

    markTreeNoCull(g);

    spreads[3] = {
      group: g,
      updateFold(thetaL, thetaR, yL, yR, halfTL, halfTR, state, timeSec) {
        const { gap, sinP } = rig.applyAngles(thetaL, thetaR, yL, yR, halfTL, halfTR);
        const flatOpen = THREE.MathUtils.smoothstep(gap, Math.PI * 0.62, Math.PI * 0.96);
        const wPull = state.wavePull * flatOpen;
        const mDial = state.moonDial;

        // Smoothly tuck dynamic moon & bird onto their own page halves whenever folding shut
        const moonOpenX = THREE.MathUtils.lerp(-2.6, -1.65, mDial);
        moon.root.position.x = THREE.MathUtils.lerp(-2.25, moonOpenX, flatOpen);
        moon.root.position.y = 0.006 + Math.sin(mDial * Math.PI) * 0.45 * flatOpen;

        const heaveM = (Math.sin(timeSec * 2.2) * 0.05 + wPull * 0.18) * flatOpen;
        const heaveF = (Math.cos(timeSec * 2.6) * 0.04 + wPull * 0.12) * flatOpen;
        waveMidFront.left.root.position.y = 0.004 + heaveM;
        waveMidFront.right.root.position.y = 0.004 + heaveM;
        waveFore.left.root.position.y = 0.004 + heaveF;
        waveFore.right.root.position.y = 0.004 + heaveF;

        // Vertical heave of the split cypress skiff stays locked tightly together across seam x = 0!
        const boatBob = (Math.sin(timeSec * 2.2 + wPull * 3.0) * (0.08 + wPull * 0.14) + wPull * 0.24) * flatOpen;
        hullSplit.left.root.position.y = 0.08 + boatBob;
        hullSplit.right.root.position.y = 0.08 + boatBob;
        mast.position.y = 1.46 + boatBob;
        sailL.position.y = 1.66 + boatBob;
        sailR.position.y = 1.66 + boatBob;
        // Flatten sail pillow slightly as the book closes shut between thin leaves
        const puffScale = 0.15 + 0.85 * sinP;
        sailL.scale.z = puffScale;
        sailR.scale.z = puffScale;
        sparTopL.position.y = 2.58 + boatBob;
        sparBotL.position.y = 0.74 + boatBob;
        sparTopR.position.y = 2.58 + boatBob;
        sparBotR.position.y = 0.74 + boatBob;

        const scoutX = THREE.MathUtils.lerp(1.45, THREE.MathUtils.lerp(0.85, 2.7, mDial), flatOpen);
        scout.root.position.set(
          scoutX,
          1.25 + (Math.sin(timeSec * 3.6) * 0.12 + Math.sin(mDial * Math.PI) * 0.65) * flatOpen,
          -1.65 + Math.sin(timeSec * 1.2) * 0.18 * flatOpen
        );
        scout.root.rotation.z = (-0.18 + Math.cos(mDial * Math.PI) * 0.26) * flatOpen;

        waveTab.group.visible = gap > Math.PI * 0.62;
        waveTab.setPull(state.wavePull * flatOpen);
        volvelleGroup.visible = gap > Math.PI * 0.62;
        wheelMesh.rotation.y = -mDial * Math.PI * 1.6;
      }
    };
  }

  // --------------------------------------------------------------------------
  // SPREAD 4: THE IRON GATE OF ONIGASHIMA (Split-Crease Fortress & Swinging Doors!)
  // --------------------------------------------------------------------------
  {
    const rig = createFoldRig();
    const { root: g, leftWing: L, rightWing: R } = rig;

    const archTex = Art.makeFortressArchTexture();
    const doorLTex = Art.makeGateDoorTexture('left');
    const doorRTex = Art.makeGateDoorTexture('right');
    const cragLTex = Art.makeVolcanicCragTexture(false);
    const cragRTex = Art.makeVolcanicCragTexture(true);
    const redOniTex = Art.makeOniTexture('red');
    const blueOniTex = Art.makeOniTexture('blue');
    const monkeyJumpTex = Art.makeMonkeySaruTexture(true);
    const birdDiveTex = Art.makePheasantKijiTexture(true);

    const cragL = createCutoutStandee(cragLTex, 2.3, 2.85);
    cragL.root.position.set(-3.55, 0.004, -2.32);
    cragL.root.rotation.y = 0.2;
    L.add(cragL.root);

    const cragR = createCutoutStandee(cragRTex, 2.3, 2.85);
    cragR.root.position.set(3.55, 0.004, -2.32);
    cragR.root.rotation.y = -0.2;
    R.add(cragR.root);

    // Flustered comical Aka-Oni (left leaf) & Ao-Oni (right leaf) behind twin iron gate doors!
    const redOni = createCutoutStandee(redOniTex, 1.46, 1.92);
    redOni.root.position.set(-0.82, 0.008, -2.02);
    L.add(redOni.root);

    const blueOni = createCutoutStandee(blueOniTex, 1.44, 1.88);
    blueOni.root.position.set(0.82, 0.008, -2.06);
    R.add(blueOni.root);

    // Towering Onigashima fortress arch SPLIT down its exact vertical spine crease (`x = 0`)!
    const gateZ = -1.36;
    const archSplit = createSplitStandee(archTex, 5.2, 3.72, { rearStrut: false });
    archSplit.left.root.position.set(0, 0.008, gateZ);
    archSplit.right.root.position.set(0, 0.008, gateZ);
    L.add(archSplit.left.root);
    R.add(archSplit.right.root);

    // Hinged left & right wooden-iron gate doors staying inside their respective folded page wings!
    const doorW = 0.88;
    const doorH = 1.95;
    const doorEdgeMat = new THREE.MeshStandardMaterial({ color: 0x2b1d17, roughness: 0.85 });

    const doorGeoL = new THREE.BoxGeometry(doorW, doorH, 0.08);
    doorGeoL.translate(doorW * 0.5, doorH * 0.5, 0);
    const doorLMat = new THREE.MeshStandardMaterial({ map: doorLTex, roughness: 0.72, metalness: 0.25 });
    const doorPivotL = new THREE.Group();
    doorPivotL.position.set(-0.88, 0.012, gateZ + 0.07);
    const doorMeshL = new THREE.Mesh(doorGeoL, [doorEdgeMat, doorEdgeMat, doorEdgeMat, doorEdgeMat, doorLMat, doorLMat]);
    doorMeshL.castShadow = true;
    doorMeshL.receiveShadow = true;
    doorPivotL.add(doorMeshL);
    L.add(doorPivotL);

    const doorGeoR = new THREE.BoxGeometry(doorW, doorH, 0.08);
    doorGeoR.translate(-doorW * 0.5, doorH * 0.5, 0);
    const doorRMat = new THREE.MeshStandardMaterial({ map: doorRTex, roughness: 0.72, metalness: 0.25 });
    const doorPivotR = new THREE.Group();
    doorPivotR.position.set(0.88, 0.012, gateZ + 0.07);
    const doorMeshR = new THREE.Mesh(doorGeoR, [doorEdgeMat, doorEdgeMat, doorEdgeMat, doorEdgeMat, doorRMat, doorRMat]);
    doorMeshR.castShadow = true;
    doorMeshR.receiveShadow = true;
    doorPivotR.add(doorMeshR);
    R.add(doorPivotR);

    // Split locking iron crossbar timber meeting right across center crease `x = 0`!
    const boltMat = new THREE.MeshStandardMaterial({ color: 0x3b2216, roughness: 0.65, metalness: 0.35 });
    const boltGeoL = new THREE.BoxGeometry(1.075, 0.14, 0.12);
    boltGeoL.translate(-0.5375, 0, 0);
    const boltBarL = new THREE.Mesh(boltGeoL, boltMat);
    boltBarL.position.set(0, 1.05, gateZ + 0.16);
    boltBarL.castShadow = true;
    L.add(boltBarL);

    const boltGeoR = new THREE.BoxGeometry(1.075, 0.14, 0.12);
    boltGeoR.translate(0.5375, 0, 0);
    const boltBarR = new THREE.Mesh(boltGeoR, boltMat);
    boltBarR.position.set(0, 1.05, gateZ + 0.16);
    boltBarR.castShadow = true;
    R.add(boltBarR);

    // Monkey on left wing, diving pheasant on right wing
    const monkeyLeap = createCutoutStandee(monkeyJumpTex, 1.28, 1.44, {
      anchorGlueTab: false,
      rearStrut: false
    });
    monkeyLeap.root.position.set(-2.55, 0.008, -0.62);
    L.add(monkeyLeap.root);

    const birdDive = createCutoutStandee(birdDiveTex, 1.45, 1.08, {
      anchorGlueTab: false,
      rearStrut: false
    });
    birdDive.root.position.set(3.05, 0.55, -0.82);
    R.add(birdDive.root);

    const emberMat = new THREE.MeshBasicMaterial({ color: 0xf4c556, side: THREE.DoubleSide });
    const embers = [];
    for (let i = 0; i < 12; i++) {
      const em = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), emberMat);
      const x = (i - 5.5) * 0.28;
      em.userData = { x, speed: 0.7 + (i % 4) * 0.25, phase: i * 0.72 };
      (x < 0 ? L : R).add(em);
      embers.push(em);
    }

    const pullTab3 = createPullTabAssembly({
      id: 'gate',
      spreadIndex: 4,
      label: 'UNLATCH GATE',
      side: 'right',
      color: '#8f221b',
      subKanji: '開',
      zPos: -1.18,
      edgeX: pageW,
      maxTravel: 0.96
    });
    R.add(pullTab3.group);
    pullTabHandles.push(pullTab3);

    markTreeNoCull(g);

    spreads[4] = {
      group: g,
      updateFold(thetaL, thetaR, yL, yR, halfTL, halfTR, state, timeSec) {
        const { gap } = rig.applyAngles(thetaL, thetaR, yL, yR, halfTL, halfTR);
        const flatOpen = THREE.MathUtils.smoothstep(gap, Math.PI * 0.6, Math.PI * 0.96);
        const pull = state.gatePull * flatOpen;

        const liftBolt = THREE.MathUtils.smoothstep(pull, 0.0, 0.36);
        const boltY = THREE.MathUtils.lerp(1.05, 1.58, liftBolt);
        const boltVis = pull < 0.92;
        boltBarL.position.y = boltY;
        boltBarR.position.y = boltY;
        boltBarL.visible = boltVis;
        boltBarR.visible = boltVis;
        boltBarL.rotation.z = THREE.MathUtils.lerp(0, -0.18, liftBolt);
        boltBarR.rotation.z = THREE.MathUtils.lerp(0, 0.18, liftBolt);

        // Close hinged doors safely back flush inside arch frames whenever turning pages
        const doorSwing = THREE.MathUtils.smoothstep(pull, 0.18, 0.96);
        doorPivotL.rotation.y = -doorSwing * 2.15;
        doorPivotR.rotation.y = doorSwing * 2.15;

        redOni.root.position.x = THREE.MathUtils.lerp(-0.82, -0.78, doorSwing);
        blueOni.root.position.x = THREE.MathUtils.lerp(0.82, 0.78, doorSwing);
        redOni.root.position.z = THREE.MathUtils.lerp(-2.02, -1.68, doorSwing);
        blueOni.root.position.z = THREE.MathUtils.lerp(-2.06, -1.72, doorSwing);
        redOni.root.rotation.z = Math.sin(timeSec * 8.0) * 0.07 * doorSwing + doorSwing * 0.06;
        blueOni.root.rotation.z = -Math.sin(timeSec * 8.5) * 0.07 * doorSwing - doorSwing * 0.06;
        redOni.root.position.y = 0.008 + Math.abs(Math.sin(timeSec * 6.5)) * 0.08 * doorSwing;

        monkeyLeap.root.position.set(
          THREE.MathUtils.lerp(-2.55, -1.78, pull),
          0.008 + Math.sin(pull * Math.PI * 0.65) * 1.36,
          THREE.MathUtils.lerp(-0.62, -1.06, pull)
        );
        monkeyLeap.root.rotation.z = Math.sin(pull * Math.PI) * -0.24;

        birdDive.root.position.set(
          THREE.MathUtils.lerp(3.05, 0.98, pull),
          THREE.MathUtils.lerp(0.55, 2.38, Math.pow(pull, 0.75)) * Math.max(0.25, flatOpen),
          THREE.MathUtils.lerp(-0.82, -1.18, pull)
        );
        birdDive.root.rotation.z = THREE.MathUtils.lerp(0.24, -0.22, pull);

        embers.forEach((em) => {
          em.visible = doorSwing > 0.15 && flatOpen > 0.55;
          const cyc = ((timeSec * em.userData.speed + em.userData.phase) % 2.4) / 2.4;
          em.position.set(
            em.userData.x + Math.sin(timeSec * 3.1 + em.userData.phase) * 0.18,
            0.4 + cyc * 3.1,
            -1.45 + Math.cos(timeSec * 2 + em.userData.phase) * 0.35
          );
          em.scale.setScalar((1 - cyc) * doorSwing * 1.15);
          em.rotation.set(timeSec * 2, timeSec * 1.5, 0);
        });

        pullTab3.group.visible = gap > Math.PI * 0.62;
        pullTab3.setPull(state.gatePull * flatOpen);
      }
    };
  }

  // --------------------------------------------------------------------------
  // SPREAD 5: THE LANTERN RETURN & TREASURE CHEST FINALE
  // --------------------------------------------------------------------------
  {
    const rig = createFoldRig();
    const { root: g, leftWing: L, rightWing: R } = rig;

    const bridgeTex = Art.makeFestivalBridgeTexture();
    const garlandTex = Art.makeLanternGarlandTexture();
    const chestBodyTex = Art.makeChestTexture(false);
    const chestLidTex = Art.makeChestTexture(true);
    const burstTex = Art.makeTreasureBurstTexture();
    const sakuraL = Art.makeSakuraBranchTexture(false);
    const sakuraR = Art.makeSakuraBranchTexture(true);
    const grandmaTex = Art.makeObaasanTexture();
    const grandpaTex = Art.makeOjiisanTexture();
    const heroTex = Art.makeHeroMomotaroTexture();
    const dogTex = Art.makeShibaDogTexture();
    const monkeyTex = Art.makeMonkeySaruTexture(true);

    // Background vermilion arched drum bridge SPLIT right down the vertical crease `x = 0`!
    const bridge = createSplitStandee(bridgeTex, 7.8, 2.55, { rearStrut: false });
    bridge.left.root.position.set(0, 0.004, -2.55);
    bridge.right.root.position.set(0, 0.004, -2.55);
    L.add(bridge.left.root);
    R.add(bridge.right.root);

    // Overhead glowing paper chōchin lantern garland SPLIT along `x = 0` so left/right lift smoothly with each page!
    const garland = createSplitStandee(garlandTex, 7.6, 2.3, {
      rearStrut: false,
      anchorGlueTab: false,
      emissive: 0xffb35c,
      emissiveIntensity: 0.28
    });
    garland.left.root.position.set(0, 1.15, -2.02);
    garland.right.root.position.set(0, 1.15, -2.02);
    L.add(garland.left.root);
    R.add(garland.right.root);

    // Left page characters & flora (`leaf 4`)
    const archL = createCutoutStandee(sakuraL, 2.8, 1.9, { rearStrut: false });
    archL.root.position.set(-3.15, 0.008, -2.18);
    L.add(archL.root);

    const grandpa = createCutoutStandee(grandpaTex, 1.48, 1.88);
    grandpa.root.position.set(-3.1, 0.008, -1.05);
    L.add(grandpa.root);

    const grandma = createCutoutStandee(grandmaTex, 1.45, 1.72);
    grandma.root.position.set(-1.95, 0.008, -0.92);
    L.add(grandma.root);

    // Right page characters & flora (`leaf 5` — lifts upright WITH the back cover!)
    const archR = createCutoutStandee(sakuraR, 2.8, 1.9, { rearStrut: false });
    archR.root.position.set(3.15, 0.008, -2.18);
    R.add(archR.root);

    const hero = createCutoutStandee(heroTex, 1.42, 1.92);
    hero.root.position.set(1.92, 0.008, -0.92);
    R.add(hero.root);

    const dog = createCutoutStandee(dogTex, 1.08, 0.98);
    dog.root.position.set(3.25, 0.008, -0.68);
    R.add(dog.root);

    const monkey = createCutoutStandee(monkeyTex, 1.15, 1.28);
    monkey.root.position.set(3.15, 0.008, -1.45);
    R.add(monkey.root);

    // 3D SPLIT-BOX Lacquer Treasure Chest (`takarabako`) with origami half-fold crease at `x = 0`!
    const chestZ = -0.98;
    const cW = 2.08, cH = 0.98, cD = 1.05;
    const halfCW = cW * 0.5;
    const chestSideMat = new THREE.MeshStandardMaterial({ color: 0x7e2019, roughness: 0.55, metalness: 0.2 });
    const chestInnerMat = new THREE.MeshStandardMaterial({ color: 0x26120c, roughness: 0.9 });
    const chestFaceMat = new THREE.MeshStandardMaterial({ map: chestBodyTex, roughness: 0.5, metalness: 0.25 });
    const lidTopMat = new THREE.MeshStandardMaterial({ map: chestLidTex, roughness: 0.45, metalness: 0.3 });

    const makeChestHalf = (isLeft) => {
      const boxGeo = new THREE.BoxGeometry(halfCW, cH, cD);
      remapHalfBoxUV(boxGeo, isLeft ? 'left' : 'right');
      boxGeo.translate(isLeft ? -halfCW * 0.5 : halfCW * 0.5, cH * 0.5, 0);
      const mats = isLeft
        ? [chestInnerMat, chestSideMat, chestInnerMat, chestSideMat, chestFaceMat, chestFaceMat]
        : [chestSideMat, chestInnerMat, chestInnerMat, chestSideMat, chestFaceMat, chestFaceMat];
      const box = new THREE.Mesh(boxGeo, mats);
      box.position.set(0, 0.006, chestZ);
      box.castShadow = true;
      box.receiveShadow = true;

      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.006 + cH, chestZ - cD * 0.5);
      const halfLidW = halfCW + 0.04;
      const lidGeo = new THREE.BoxGeometry(halfLidW, 0.22, cD + 0.08);
      remapHalfBoxUV(lidGeo, isLeft ? 'left' : 'right');
      lidGeo.translate(isLeft ? -halfLidW * 0.5 : halfLidW * 0.5, 0.11, cD * 0.5);
      const lidMesh = new THREE.Mesh(
        lidGeo,
        [chestSideMat, chestSideMat, lidTopMat, chestSideMat, chestSideMat, chestSideMat]
      );
      lidMesh.castShadow = true;
      lidMesh.receiveShadow = true;
      lidPivot.add(lidMesh);

      return { box, lidPivot };
    };

    const chestL = makeChestHalf(true);
    const chestR = makeChestHalf(false);
    L.add(chestL.box, chestL.lidPivot);
    R.add(chestR.box, chestR.lidPivot);

    // Pop-up wooden mallet, coral & golden koban burst split down `x = 0`!
    const burstSplit = createSplitStandee(burstTex, 2.38, 1.85, {
      anchorGlueTab: false,
      rearStrut: false,
      emissive: 0xffd268,
      emissiveIntensity: 0.18
    });
    burstSplit.left.root.position.set(0, 0.42, chestZ);
    burstSplit.right.root.position.set(0, 0.42, chestZ);
    L.add(burstSplit.left.root);
    R.add(burstSplit.right.root);

    // Circling folded 3D origami paper cranes (`orizuru`) rendered inside `root` when spread is wide open!
    const cranes = [
      { c: createOrigamiCrane(0xe86c60, false), r: 1.55, yOff: 1.8, speed: 0.85, phase: 0.0 },
      { c: createOrigamiCrane(0xf2cb64, true), r: 2.15, yOff: 2.3, speed: 0.65, phase: 2.1 },
      { c: createOrigamiCrane(0xfaf0df, false), r: 1.25, yOff: 2.65, speed: 1.05, phase: 4.2 }
    ];
    cranes.forEach((item) => {
      g.add(item.c.group);
    });

    const pullTab4 = createPullTabAssembly({
      id: 'chest',
      spreadIndex: 5,
      label: 'OPEN CHEST',
      side: 'right',
      color: '#b88524',
      subKanji: '宝',
      zPos: -1.05,
      edgeX: pageW,
      maxTravel: 0.94
    });
    R.add(pullTab4.group);
    pullTabHandles.push(pullTab4);

    markTreeNoCull(g);

    spreads[5] = {
      group: g,
      updateFold(thetaL, thetaR, yL, yR, halfTL, halfTR, state, timeSec) {
        const { gap, sinP } = rig.applyAngles(thetaL, thetaR, yL, yR, halfTL, halfTR);
        const flatOpen = THREE.MathUtils.smoothstep(gap, Math.PI * 0.62, Math.PI * 0.96);
        const pull = state.chestPull * flatOpen;
        const lidE = pull * pull * (3 - 2 * pull);

        // Garland sways subtly when open & lies flush along bridge plane while folding
        garland.left.root.position.y = 1.15;
        garland.right.root.position.y = 1.15;
        const swayZ = Math.sin(timeSec * 1.4) * 0.015 * flatOpen;
        garland.left.root.rotation.z = swayZ;
        garland.right.root.rotation.z = -swayZ;

        // Joyful cheer bounce while chest opens wide
        grandpa.root.position.y = 0.008 + Math.abs(Math.sin(timeSec * 4.2)) * 0.1 * pull;
        monkey.root.position.y = 0.008 + Math.abs(Math.sin(timeSec * 5.0 + 0.6)) * 0.16 * pull;
        dog.root.rotation.z = Math.sin(timeSec * 5.8) * 0.08 * pull;

        // Twin half-lids close neatly before the center-creased box folds flat into the book crease
        chestL.lidPivot.rotation.x = -lidE * 1.98;
        chestR.lidPivot.rotation.x = -lidE * 1.98;

        const bVisible = lidE > 0.04 && sinP > 0.35;
        const bScale = THREE.MathUtils.lerp(0.15, 1.0, lidE);
        const bY = THREE.MathUtils.lerp(0.1, 0.72 + Math.sin(timeSec * 2.5) * 0.05, lidE);
        burstSplit.left.root.visible = bVisible;
        burstSplit.right.root.visible = bVisible;
        burstSplit.left.root.scale.setScalar(bScale);
        burstSplit.right.root.scale.setScalar(bScale);
        burstSplit.left.root.position.y = bY;
        burstSplit.right.root.position.y = bY;

        cranes.forEach((item, i) => {
          item.c.group.visible = flatOpen > 0.45 && lidE > 0.08;
          const a = timeSec * item.speed + item.phase;
          const lift = lidE * flatOpen;
          item.c.group.position.set(
            Math.cos(a) * item.r * (0.4 + lift * 0.7),
            0.6 + item.yOff * lift + Math.sin(timeSec * 2.6 + i) * 0.18,
            -1.08 + Math.sin(a) * 0.85
          );
          item.c.group.rotation.y = -a;
          item.c.group.scale.setScalar(0.55 + lift * 0.62);
          const flap = Math.sin(timeSec * 7.2 + i * 1.6) * 0.52;
          item.c.wingL.rotation.z = -flap;
          item.c.wingR.rotation.z = flap;
        });

        pullTab4.group.visible = gap > Math.PI * 0.62;
        pullTab4.setPull(state.chestPull * flatOpen);
      }
    };
  }

  return {
    spreads,
    pullTabHandles,
    dynamicArt: {
      updateBanner(name, kanji) {
        heroBanner.redraw(name, kanji);
      },
      updateSail(shipName, heroName) {
        boatSail.redraw(shipName, heroName);
      },
      updateDangoFlavor(flavor) {
        dangoSkewerTex.redraw(flavor);
      }
    }
  };
}
