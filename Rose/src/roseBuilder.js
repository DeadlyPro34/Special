import * as THREE from 'three';
import { createRng, range, clamp, lerp, smoothstep, noise3 } from './random.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~2.39996323 rad

const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();

export const ROSE_PALETTES = {
  crimson: {
    crevice: [0.07, 0.004, 0.012],
    core: [0.24, 0.01, 0.032],
    mid: [0.68, 0.038, 0.12],
    rim: [0.96, 0.24, 0.38],
    sparkle: [1.0, 0.62, 0.72],
    hair: [1.0, 0.78, 0.84],
  },
  blush: {
    crevice: [0.24, 0.04, 0.09],
    core: [0.54, 0.12, 0.23],
    mid: [0.9, 0.48, 0.6],
    rim: [1.0, 0.85, 0.9],
    sparkle: [1.0, 0.95, 0.97],
    hair: [1.0, 0.92, 0.95],
  },
  ivory: {
    crevice: [0.38, 0.22, 0.16],
    core: [0.72, 0.46, 0.34],
    mid: [0.95, 0.87, 0.78],
    rim: [1.0, 0.98, 0.95],
    sparkle: [1.0, 0.99, 0.96],
    hair: [1.0, 0.97, 0.93],
  },
};

function swayFromY(y, minY = -3.15, maxY = 2.9) {
  const t = clamp((y - minY) / (maxY - minY), 0, 1);
  return t * t * 0.85;
}

function addLocalMeshVertex(collector, mat, lx, ly, lz, r, g, b, extraSway = 0) {
  const v = _tmpV1.set(lx, ly, lz).applyMatrix4(mat);
  const s = swayFromY(v.y) + extraSway;
  return collector.addMeshVertex(v.x, v.y, v.z, 0, 0, 1, r, g, b, s);
}

function addLocalPoint(collector, mat, lx, ly, lz, r, g, b, size, alpha, extraSway = 0) {
  const v = _tmpV1.set(lx, ly, lz).applyMatrix4(mat);
  const s = swayFromY(v.y) + extraSway;
  collector.addPoint(v.x, v.y, v.z, r, g, b, size, alpha, s);
}

function addLocalLine(
  collector,
  mat,
  x1,
  y1,
  z1,
  x2,
  y2,
  z2,
  r1,
  g1,
  b1,
  a1,
  r2,
  g2,
  b2,
  a2,
  extraSway1 = 0,
  extraSway2 = 0
) {
  const p1 = _tmpV1.set(x1, y1, z1).applyMatrix4(mat);
  const p2 = _tmpV2.set(x2, y2, z2).applyMatrix4(mat);
  collector.addLine(
    p1.x,
    p1.y,
    p1.z,
    p2.x,
    p2.y,
    p2.z,
    r1,
    g1,
    b1,
    a1,
    swayFromY(p1.y) + extraSway1,
    r2,
    g2,
    b2,
    a2,
    swayFromY(p2.y) + extraSway2
  );
}

function addLocalCurvedHair(
  collector,
  mat,
  x0,
  y0,
  z0,
  dx,
  dy,
  dz,
  bendX,
  bendY,
  bendZ,
  r0,
  g0,
  b0,
  a0,
  r1,
  g1,
  b1,
  a1,
  extraSway = 0
) {
  const xm = x0 + dx * 0.52 + bendX;
  const ym = y0 + dy * 0.52 + bendY;
  const zm = z0 + dz * 0.52 + bendZ;
  const rm = lerp(r0, r1, 0.5);
  const gm = lerp(g0, g1, 0.5);
  const bm = lerp(b0, b1, 0.5);
  const am = lerp(a0, a1, 0.55);

  addLocalLine(collector, mat, x0, y0, z0, xm, ym, zm, r0, g0, b0, a0, rm, gm, bm, am, extraSway, extraSway + 0.03);
  addLocalLine(
    collector,
    mat,
    xm,
    ym,
    zm,
    x0 + dx,
    y0 + dy,
    z0 + dz,
    rm,
    gm,
    bm,
    am,
    r1,
    g1,
    b1,
    a1,
    extraSway + 0.03,
    extraSway + 0.07
  );
}

/**
 * Rich velvet rose shading with deep dark petal-pocket ambient occlusion
 * so every overlapping spiral layer stands out cleanly.
 */
function sampleRoseColor(palette, radialT, u, v, brightness, noiseVal = 0.5) {
  const { crevice, core, mid, rim } = palette;

  // Deep AO shadow inside lower petal pockets (v < 0.48) and deep center whorl
  const pocketLight = smoothstep(0.05, 0.62, v);
  const rimLight = smoothstep(0.72, 1.0, v);
  const whorlDepth = lerp(0.35, 1.0, smoothstep(0.0, 0.55, radialT));
  const vein = 0.5 + 0.5 * Math.cos(u * Math.PI * 5.5);

  let r = lerp(crevice[0], core[0], pocketLight);
  let g = lerp(crevice[1], core[1], pocketLight);
  let b = lerp(crevice[2], core[2], pocketLight);

  const bodyBlend = smoothstep(0.28, 0.78, v) * whorlDepth;
  r = lerp(r, mid[0], bodyBlend);
  g = lerp(g, mid[1], bodyBlend);
  b = lerp(b, mid[2], bodyBlend);

  const edgeBlend = rimLight * (0.35 + 0.65 * radialT) * (0.75 + 0.25 * (1 - u * u * 0.4));
  r = lerp(r, rim[0], edgeBlend);
  g = lerp(g, rim[1], edgeBlend);
  b = lerp(b, rim[2], edgeBlend);

  const shade = brightness * (0.86 + 0.12 * vein + 0.1 * noiseVal);
  return [clamp(r * shade, 0, 1), clamp(g * shade, 0, 1), clamp(b * shade, 0, 1)];
}

/**
 * Builds one real-rose petal with rounded spoon silhouette, imbricated spiral overlap
 * (-u tucked inside, +u overlapping outside), deep cupped belly, and rolled recurved lip.
 */
function buildRosePetal(collector, headMat, rng, opts) {
  const {
    theta,
    radialT, // 0 = tightest center heart, 1 = outermost guard petal
    r0,
    arcSpan,
    height,
    openScale,
    palette,
    brightness,
  } = opts;

  const rufflePhase = range(rng, 0, Math.PI * 2);
  const ruffleAmp = range(rng, 0.008, 0.024) * openScale;
  const lipPoint = range(rng, 0.02, 0.055) * smoothstep(0.28, 0.95, radialT);

  const evalPetal = (u, v) => {
    // Rounded obovate rose-petal silhouette (tapers smoothly at both base & top corners!)
    const vRounded = v * (1.0 - 0.16 * u * u);
    const widthProfile =
      0.18 + 0.82 * Math.sin(Math.pow(clamp(v, 0, 1), 0.6) * Math.PI * 0.95);
    const phi = theta + u * 0.5 * arcSpan * widthProfile;

    // Imbricated spiral overlap: -u side tucks slightly inward, +u side wraps outside!
    const spiralImbrication = u * lerp(0.032, 0.048, radialT) * smoothstep(0.08, 0.85, v);

    // Classic rose cup belly + graceful outward flare + rolled upper lip
    const cupBelly =
      lerp(0.04, 0.16, radialT) * Math.sin(vRounded * Math.PI * 0.92) * (1.0 - 0.25 * u * u);
    const flareAmt =
      lerp(0.025, 0.54 * openScale, Math.pow(radialT, 1.05)) * Math.pow(vRounded, 1.18);

    // Iconic rose recurve: top margin rolls outward & slightly backward, strongest in center-lip & upper corners
    const lipStart = lerp(0.76, 0.64, radialT);
    const lipT = Math.max(0, v - lipStart) / (1.0 - lipStart);
    const recurveAmt =
      lerp(0.015, 0.22 * openScale, smoothstep(0.22, 1.0, radialT)) *
      Math.pow(lipT, 1.75) *
      (0.75 + 0.35 * Math.cos(u * Math.PI * 0.5));

    const edgeRuffle =
      ruffleAmp * Math.sin(v * 6.5 + rufflePhase + u * 2.0) * (u * u) * smoothstep(0.3, 0.95, v);

    const R = Math.max(0.015, r0 + spiralImbrication + cupBelly + flareAmt + recurveAmt + edgeRuffle);

    // Vertical rise & gentle outward lip droop + subtle central rose-petal point/cleft
    const baseZ = -0.055 * radialT;
    const rise =
      height *
      Math.sin(vRounded * Math.PI * 0.54) *
      lerp(1.06, 0.68 + 0.24 * (1 - openScale), Math.pow(radialT, 1.2));
    const lipDrop =
      -0.12 * openScale * smoothstep(0.4, 1.0, radialT) * Math.pow(lipT, 1.85);
    const centerTip = lipPoint * Math.exp(-u * u * 10.0) * Math.pow(v, 2.0);
    const waveZ = 0.01 * Math.cos(u * 3.8 + rufflePhase) * v;

    const Z = baseZ + rise + lipDrop + centerTip + waveZ;

    return [Math.cos(phi) * R, Math.sin(phi) * R, Z];
  };

  // 1. High-resolution sculpted petal mesh (silky-smooth curved rose petals)
  const uSteps = 14;
  const vSteps = 16;
  const grid = [];
  for (let iv = 0; iv <= vSteps; iv++) {
    const v = iv / vSteps;
    const row = [];
    for (let iu = 0; iu <= uSteps; iu++) {
      const u = -1 + (2 * iu) / uSteps;
      const [lx, ly, lz] = evalPetal(u, v);
      const [cr, cg, cb] = sampleRoseColor(palette, radialT, u, v, brightness * 0.92, 0.5);
      row.push(addLocalMeshVertex(collector, headMat, lx, ly, lz, cr, cg, cb, v * 0.24));
    }
    grid.push(row);
  }
  for (let iv = 0; iv < vSteps; iv++) {
    for (let iu = 0; iu < uSteps; iu++) {
      collector.addQuad(grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]);
    }
  }

  // 2. Velvety micro-stipple highlights (concentrated along visible upper cup & rolled edge)
  const ptCount = Math.round(lerp(95, 220, radialT));
  for (let i = 0; i < ptCount; i++) {
    const u = range(rng, -0.96, 0.96);
    const v = rng() < 0.55 ? range(rng, 0.58, 1.0) : range(rng, 0.22, 0.98);
    const [lx, ly, lz] = evalPetal(u, v);

    const nVal = noise3(lx * 6.0, ly * 6.0, lz * 6.0);
    let [cr, cg, cb] = sampleRoseColor(palette, radialT, u, v, brightness * 1.06, nVal);

    if (v > 0.78 && rng() < 0.42) {
      cr = lerp(cr, palette.sparkle[0], 0.52);
      cg = lerp(cg, palette.sparkle[1], 0.52);
      cb = lerp(cb, palette.sparkle[2], 0.52);
    }

    const rLen = Math.hypot(lx, ly) || 1;
    addLocalPoint(
      collector,
      headMat,
      lx + (lx / rLen) * 0.005,
      ly + (ly / rLen) * 0.005,
      lz + 0.005,
      cr,
      cg,
      cb,
      range(rng, 0.75, 1.35),
      range(rng, 0.72, 0.94),
      v * 0.24
    );
  }

  // 3. Delicate longitudinal petal veins & soft rolled-rim trace
  const ribUs = [-0.72, -0.36, 0.0, 0.36, 0.72];
  for (const u of ribUs) {
    const segs = 10;
    for (let s = 2; s < segs; s++) {
      const v0 = s / segs;
      const v1 = (s + 1) / segs;
      const [x0, y0, z0] = evalPetal(u, v0);
      const [x1, y1, z1] = evalPetal(u, v1);
      const [cr, cg, cb] = sampleRoseColor(palette, radialT, u, (v0 + v1) * 0.5, brightness * 1.1);
      addLocalLine(
        collector,
        headMat,
        x0,
        y0,
        z0 + 0.004,
        x1,
        y1,
        z1 + 0.004,
        cr,
        cg,
        cb,
        0.14,
        cr,
        cg,
        cb,
        0.16,
        v0 * 0.24,
        v1 * 0.24
      );
    }
  }

  // Crisp luminous rolled rim contour along top edge (v = 0.99)
  const rimSegs = 14;
  for (let s = 0; s < rimSegs; s++) {
    const u0 = -1 + (2 * s) / rimSegs;
    const u1 = -1 + (2 * (s + 1)) / rimSegs;
    const [x0, y0, z0] = evalPetal(u0, 0.99);
    const [x1, y1, z1] = evalPetal(u1, 0.99);
    const edgeAlpha = lerp(0.18, 0.45, smoothstep(0.15, 0.95, radialT));
    addLocalLine(
      collector,
      headMat,
      x0,
      y0,
      z0 + 0.005,
      x1,
      y1,
      z1 + 0.005,
      palette.sparkle[0],
      palette.sparkle[1],
      palette.sparkle[2],
      edgeAlpha,
      palette.sparkle[0],
      palette.sparkle[1],
      palette.sparkle[2],
      edgeAlpha,
      0.24,
      0.24
    );
  }

  // Soft downy rim hairs along outer edges
  const hairCount = Math.round(lerp(8, 18, radialT));
  for (let h = 0; h < hairCount; h++) {
    const u = range(rng, -0.92, 0.92);
    const v = range(rng, 0.72, 1.0);
    const [x0, y0, z0] = evalPetal(u, v);
    const rLen = Math.hypot(x0, y0) || 1;
    const hl = range(rng, 0.03, 0.075);
    addLocalCurvedHair(
      collector,
      headMat,
      x0,
      y0,
      z0 + 0.004,
      (x0 / rLen) * hl * 0.75 + range(rng, -0.015, 0.015),
      (y0 / rLen) * hl * 0.75 + range(rng, -0.015, 0.015),
      hl * 0.45,
      0,
      0,
      0.01,
      palette.sparkle[0],
      palette.sparkle[1],
      palette.sparkle[2],
      0.28,
      palette.hair[0],
      palette.hair[1],
      palette.hair[2],
      0.04,
      0.25
    );
  }
}

/**
 * Builds the urn-shaped green rose hip (hypanthium) and 5 pointed sepals.
 */
function buildRoseCalyx(collector, headMat, rng, radiusScale = 1.0, openScale = 1.0) {
  const hipDepth = 0.34 * radiusScale;

  const latSteps = 10;
  const lonSteps = 28;
  const baseIdx = addLocalMeshVertex(collector, headMat, 0, 0, -hipDepth, 0.09, 0.24, 0.05, 0.05);
  const hipRings = [];
  for (let il = 1; il <= latSteps; il++) {
    const v = il / latSteps;
    const r =
      radiusScale *
      (0.065 + 0.25 * Math.sin(v * Math.PI * 0.82) * (1 - 0.1 * v));
    const z = lerp(-hipDepth, -0.02, v);
    const shade = 0.68 + 0.36 * v;
    const ring = [];
    for (let ia = 0; ia < lonSteps; ia++) {
      const a = (ia / lonSteps) * Math.PI * 2;
      ring.push(
        addLocalMeshVertex(
          collector,
          headMat,
          Math.cos(a) * r,
          Math.sin(a) * r,
          z,
          0.1 * shade,
          0.27 * shade,
          0.05 * shade,
          0.06
        )
      );
    }
    hipRings.push(ring);
  }
  for (let ia = 0; ia < lonSteps; ia++) {
    const next = (ia + 1) % lonSteps;
    collector.addTriangle(baseIdx, hipRings[0][next], hipRings[0][ia]);
  }
  for (let il = 0; il < latSteps - 1; il++) {
    for (let ia = 0; ia < lonSteps; ia++) {
      const next = (ia + 1) % lonSteps;
      collector.addQuad(hipRings[il][ia], hipRings[il][next], hipRings[il + 1][next], hipRings[il + 1][ia]);
    }
  }

  for (let i = 0; i < 420; i++) {
    const v = rng();
    const a = range(rng, 0, Math.PI * 2);
    const r =
      radiusScale *
      (0.068 + 0.255 * Math.sin(v * Math.PI * 0.82) * (1 - 0.1 * v));
    const z = lerp(-hipDepth, -0.02, v);
    const shade = range(rng, 0.78, 1.2);
    addLocalPoint(
      collector,
      headMat,
      Math.cos(a) * r,
      Math.sin(a) * r,
      z,
      clamp(0.13 * shade, 0, 1),
      clamp(0.36 * shade, 0, 1),
      clamp(0.06 * shade, 0, 1),
      range(rng, 0.8, 1.35),
      0.9,
      0.06
    );
  }

  const sepalCount = 5;
  for (let s = 0; s < sepalCount; s++) {
    const ang = (s / sepalCount) * Math.PI * 2 + range(rng, -0.1, 0.1);
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const sLen = 0.56 * radiusScale;
    const sW = 0.16 * radiusScale;
    const startR = 0.23 * radiusScale;

    const evalSepal = (u, v) => {
      const w = 0.5 * sW * (1 - Math.pow(v, 1.15)) * (0.55 + 0.45 * Math.sin(v * Math.PI));
      const across = u * w;
      const flare = lerp(0.16, 0.92, openScale);
      const r = startR + v * sLen * flare;
      const z =
        -0.04 +
        v * sLen * lerp(0.86, -0.32, openScale) -
        0.14 * Math.pow(v, 2.0) * openScale;
      return [r * cosA - across * sinA, r * sinA + across * cosA, z];
    };

    const bu = 4;
    const bv = 7;
    const grid = [];
    for (let iv = 0; iv <= bv; iv++) {
      const v = iv / bv;
      const row = [];
      for (let iu = 0; iu <= bu; iu++) {
        const u = -1 + (2 * iu) / bu;
        const [sx, sy, sz] = evalSepal(u, v);
        const shade = 0.72 + 0.34 * v;
        row.push(addLocalMeshVertex(collector, headMat, sx, sy, sz, 0.1 * shade, 0.3 * shade, 0.05 * shade, 0.14));
      }
      grid.push(row);
    }
    for (let iv = 0; iv < bv; iv++) {
      for (let iu = 0; iu < bu; iu++) {
        collector.addQuad(grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]);
      }
    }

    for (let p = 0; p < 55; p++) {
      const u = range(rng, -1, 1);
      const v = Math.pow(rng(), 0.85);
      const [sx, sy, sz] = evalSepal(u, v);
      const shade = range(rng, 0.8, 1.2);
      addLocalPoint(
        collector,
        headMat,
        sx,
        sy,
        sz + 0.006,
        clamp(0.14 * shade, 0, 1),
        clamp(0.4 * shade, 0, 1),
        clamp(0.07 * shade, 0, 1),
        range(rng, 0.85, 1.35),
        0.9,
        0.14
      );
    }

    for (let h = 0; h < 12; h++) {
      const u = (rng() < 0.5 ? -1 : 1) * range(rng, 0.78, 1.0);
      const v = range(rng, 0.15, 0.96);
      const [x0, y0, z0] = evalSepal(u, v);
      const hl = range(rng, 0.035, 0.1);
      const a = ang + u * 0.65;
      addLocalCurvedHair(
        collector,
        headMat,
        x0,
        y0,
        z0 + 0.004,
        Math.cos(a) * hl,
        Math.sin(a) * hl,
        range(rng, -0.02, 0.04),
        0,
        0,
        0.01,
        0.38,
        0.66,
        0.24,
        0.4,
        0.84,
        0.92,
        0.74,
        0.07,
        0.14
      );
    }
  }
}

/**
 * Builds a realistic spiraled 3D rose head with tight imbricated center swirl and lush layered outer petals.
 */
export function buildRoseHead(collector, rng, config) {
  const {
    position,
    lookAt,
    scale = 1.0,
    petalCount = 44,
    openScale = 1.0,
    palette = ROSE_PALETTES.crimson,
    seedOffset = 0,
  } = config;

  const headPos = new THREE.Vector3(...position);
  const target = new THREE.Vector3(...lookAt);
  const forward = new THREE.Vector3().subVectors(target, headPos).normalize();

  const upHint = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(upHint, forward).normalize();
  if (right.lengthSq() < 0.001) right.set(1, 0, 0);
  const up = new THREE.Vector3().crossVectors(forward, right).normalize();

  const rotMat = new THREE.Matrix4().makeBasis(right, up, forward);
  _tmpQuat.setFromRotationMatrix(rotMat);
  const headMat = new THREE.Matrix4().compose(
    headPos,
    _tmpQuat,
    new THREE.Vector3(scale, scale, scale)
  );

  // Inner dark velvet core plug (ensures zero empty gap inside the deepest spiral heart)
  const coreIdx = addLocalMeshVertex(
    collector,
    headMat,
    0,
    0,
    0.16,
    palette.crevice[0],
    palette.crevice[1],
    palette.crevice[2],
    0.1
  );
  const coreRing = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    coreRing.push(
      addLocalMeshVertex(
        collector,
        headMat,
        Math.cos(a) * 0.045,
        Math.sin(a) * 0.045,
        0.02,
        palette.crevice[0],
        palette.crevice[1],
        palette.crevice[2],
        0.08
      )
    );
  }
  for (let k = 0; k < 12; k++) {
    collector.addTriangle(coreIdx, coreRing[k], coreRing[(k + 1) % 12]);
  }

  // Spiraling golden-angle rose petals from tight inner swirl to lush overlapping outer petals
  for (let i = 0; i < petalCount; i++) {
    const radialT = i / Math.max(1, petalCount - 1);
    const theta = i * GOLDEN_ANGLE + seedOffset + range(rng, -0.04, 0.04);
    const r0 = lerp(0.028, 0.25 * openScale + 0.06, Math.pow(radialT, 1.05));
    const arcSpan = lerp(2.2, 1.56, Math.pow(radialT, 0.72)) * range(rng, 0.94, 1.06);
    const height = lerp(0.4, 0.66, Math.sin(radialT * Math.PI * 0.75 + 0.25)) * range(rng, 0.95, 1.05);

    buildRosePetal(collector, headMat, rng, {
      theta,
      radialT,
      r0,
      arcSpan,
      height,
      openScale,
      palette,
      brightness: range(rng, 0.93, 1.07),
    });
  }

  buildRoseCalyx(collector, headMat, rng, lerp(0.76, 1.02, openScale), openScale);

  return new THREE.Vector3(0, 0, -0.32 * lerp(0.76, 1.02, openScale)).applyMatrix4(headMat);
}

function addRoseThorn(collector, origin, outDir, tangentDir, size = 0.075, sway = 0.05) {
  const tip = new THREE.Vector3()
    .copy(origin)
    .addScaledVector(outDir, size)
    .addScaledVector(tangentDir, -size * 0.45);

  const side = new THREE.Vector3().crossVectors(outDir, tangentDir).normalize();
  const baseUp = new THREE.Vector3().copy(origin).addScaledVector(tangentDir, size * 0.36);
  const baseDown = new THREE.Vector3().copy(origin).addScaledVector(tangentDir, -size * 0.36);
  const baseL = new THREE.Vector3().copy(origin).addScaledVector(side, size * 0.2);
  const baseR = new THREE.Vector3().copy(origin).addScaledVector(side, -size * 0.2);

  const vTip = collector.addMeshVertex(tip.x, tip.y, tip.z, outDir.x, outDir.y, outDir.z, 0.35, 0.14, 0.1, sway);
  const vU = collector.addMeshVertex(baseUp.x, baseUp.y, baseUp.z, outDir.x, outDir.y, outDir.z, 0.16, 0.24, 0.08, sway);
  const vD = collector.addMeshVertex(baseDown.x, baseDown.y, baseDown.z, outDir.x, outDir.y, outDir.z, 0.16, 0.24, 0.08, sway);
  const vL = collector.addMeshVertex(baseL.x, baseL.y, baseL.z, side.x, side.y, side.z, 0.22, 0.2, 0.09, sway);
  const vR = collector.addMeshVertex(baseR.x, baseR.y, baseR.z, -side.x, -side.y, -side.z, 0.22, 0.2, 0.09, sway);

  collector.addTriangle(vU, vL, vTip);
  collector.addTriangle(vL, vD, vTip);
  collector.addTriangle(vD, vR, vTip);
  collector.addTriangle(vR, vU, vTip);

  collector.addPoint(tip.x, tip.y, tip.z, 0.52, 0.22, 0.15, 1.0, 0.9, sway);
  collector.addLine(baseUp.x, baseUp.y, baseUp.z, tip.x, tip.y, tip.z, 0.28, 0.24, 0.12, 0.45, sway, 0.62, 0.28, 0.2, 0.45, sway);
}

export function buildRoseStem(collector, rng, controlPoints, radiusStart = 0.068, radiusEnd = 0.062) {
  const curve = new THREE.CatmullRomCurve3(controlPoints.map((p) => new THREE.Vector3(...p)));
  const steps = 105;
  const radialSegs = 12;
  const frames = curve.computeFrenetFrames(steps, false);

  const rings = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = lerp(radiusStart, radiusEnd, t);
    const sway = swayFromY(center.y);

    const ring = [];
    for (let j = 0; j < radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const nx = N.x * Math.cos(a) + B.x * Math.sin(a);
      const ny = N.y * Math.cos(a) + B.y * Math.sin(a);
      const nz = N.z * Math.cos(a) + B.z * Math.sin(a);
      ring.push(
        collector.addMeshVertex(
          center.x + nx * radius,
          center.y + ny * radius,
          center.z + nz * radius,
          nx,
          ny,
          nz,
          0.09,
          0.25,
          0.05,
          sway
        )
      );
    }
    rings.push(ring);
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const next = (j + 1) % radialSegs;
      collector.addQuad(rings[i][j], rings[i + 1][j], rings[i + 1][next], rings[i][next]);
    }
  }

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const T = frames.tangents[i];
    const radius = lerp(radiusStart, radiusEnd, t);
    const sway = swayFromY(center.y);

    for (let j = 0; j < 14; j++) {
      const a = (j / 14) * Math.PI * 2 + range(rng, -0.2, 0.2);
      const nx = N.x * Math.cos(a) + B.x * Math.sin(a);
      const ny = N.y * Math.cos(a) + B.y * Math.sin(a);
      const nz = N.z * Math.cos(a) + B.z * Math.sin(a);
      const r = radius * 1.03;
      const shade = range(rng, 0.8, 1.22);
      collector.addPoint(
        center.x + nx * r,
        center.y + ny * r,
        center.z + nz * r,
        clamp(0.12 * shade, 0, 1),
        clamp(0.33 * shade, 0, 1),
        clamp(0.07 * shade, 0, 1),
        range(rng, 0.8, 1.35),
        0.9,
        sway
      );
    }

    if (i > 8 && i < steps - 12 && i % 16 === 0 && rng() < 0.85) {
      const a = range(rng, 0, Math.PI * 2);
      const outDir = new THREE.Vector3(
        N.x * Math.cos(a) + B.x * Math.sin(a),
        N.y * Math.cos(a) + B.y * Math.sin(a),
        N.z * Math.cos(a) + B.z * Math.sin(a)
      ).normalize();
      const origin = new THREE.Vector3().copy(center).addScaledVector(outDir, radius * 0.92);
      addRoseThorn(collector, origin, outDir, T, range(rng, 0.065, 0.095), sway);
    }
  }
}

function buildRoseLeaflet(collector, mat, rng, length, width, droop, brightness) {
  const leafPhase = range(rng, 0, Math.PI * 2);
  const evalLeaflet = (u, v) => {
    const serration = 1.0 + 0.075 * Math.sin(v * Math.PI * 16.0) * smoothstep(0.12, 0.88, v);
    const oval = Math.sin(Math.pow(v, 0.72) * Math.PI);
    const halfW = 0.5 * width * oval * serration;
    const y = u * halfW;
    const x = v * length;

    const droopZ = -droop * Math.pow(v, 1.55) + 0.04 * Math.sin(v * Math.PI);
    const cupZ = 0.11 * width * (u * u) * Math.sin(v * Math.PI);
    const edgeWave = 0.022 * Math.sin(v * 8.5 + u * 2.2 + leafPhase) * (u * u) * v;
    return [x, y, droopZ + cupZ + edgeWave];
  };

  const uSteps = 8;
  const vSteps = 12;
  const grid = [];
  for (let iv = 0; iv <= vSteps; iv++) {
    const v = iv / vSteps;
    const row = [];
    for (let iu = 0; iu <= uSteps; iu++) {
      const u = -1 + (2 * iu) / uSteps;
      const [lx, ly, lz] = evalLeaflet(u, v);
      const edgeTint = smoothstep(0.8, 1.0, Math.abs(u));
      const midrib = Math.exp(-Math.abs(u) * 16.0);
      const shade = brightness * (0.78 + 0.2 * v);
      const cr = clamp((0.08 + 0.1 * midrib + 0.14 * edgeTint) * shade, 0, 1);
      const cg = clamp((0.28 + 0.18 * midrib) * shade, 0, 1);
      const cb = clamp((0.05 + 0.04 * midrib + 0.04 * edgeTint) * shade, 0, 1);
      row.push(addLocalMeshVertex(collector, mat, lx, ly, lz, cr, cg, cb, v * 0.2));
    }
    grid.push(row);
  }
  for (let iv = 0; iv < vSteps; iv++) {
    for (let iu = 0; iu < uSteps; iu++) {
      collector.addQuad(grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]);
    }
  }

  for (let i = 0; i < 420; i++) {
    const u = range(rng, -1, 1);
    const v = Math.pow(rng(), 0.88);
    const [lx, ly, lz] = evalLeaflet(u, v);
    const edgeTint = smoothstep(0.8, 1.0, Math.abs(u));
    const nVal = noise3(lx * 5.0, ly * 5.0, lz * 5.0);
    const shade = brightness * (0.82 + 0.34 * nVal);
    addLocalPoint(
      collector,
      mat,
      lx,
      ly,
      lz + 0.008,
      clamp((0.11 + 0.18 * edgeTint) * shade, 0, 1),
      clamp(0.35 * shade, 0, 1),
      clamp((0.07 + 0.05 * edgeTint) * shade, 0, 1),
      range(rng, 0.8, 1.35),
      0.9,
      v * 0.2
    );
  }

  for (let s = 0; s < 10; s++) {
    const [x0, y0, z0] = evalLeaflet(0, s / 10);
    const [x1, y1, z1] = evalLeaflet(0, (s + 1) / 10);
    addLocalLine(collector, mat, x0, y0, z0 + 0.008, x1, y1, z1 + 0.008, 0.26, 0.52, 0.14, 0.45, 0.32, 0.58, 0.18, 0.4, 0.06, 0.14);
  }

  for (let h = 0; h < 34; h++) {
    const side = rng() < 0.5 ? -1 : 1;
    const v = range(rng, 0.1, 0.96);
    const [x0, y0, z0] = evalLeaflet(side * range(rng, 0.88, 1.0), v);
    const hl = range(rng, 0.03, 0.08);
    addLocalCurvedHair(
      collector,
      mat,
      x0,
      y0,
      z0 + 0.006,
      range(rng, -0.02, 0.04),
      side * hl,
      range(rng, -0.01, 0.04),
      0,
      0,
      0.01,
      0.38,
      0.56,
      0.24,
      0.38,
      0.86,
      0.88,
      0.78,
      0.07,
      v * 0.22
    );
  }
}

export function buildCompoundRoseLeaf(collector, rng, config) {
  const {
    position,
    direction,
    upHint = [0, 1, 0],
    scale = 1.0,
    brightness = 1.0,
  } = config;

  const origin = new THREE.Vector3(...position);
  const fwd = new THREE.Vector3(...direction).normalize();
  const upV = new THREE.Vector3(...upHint).normalize();
  const right = new THREE.Vector3().crossVectors(fwd, upV).normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd).normalize();

  const rotMat = new THREE.Matrix4().makeBasis(fwd, right, up);
  _tmpQuat.setFromRotationMatrix(rotMat);
  const leafMat = new THREE.Matrix4().compose(
    origin,
    _tmpQuat,
    new THREE.Vector3(scale, scale, scale)
  );

  addLocalLine(collector, leafMat, 0, 0, 0, 0.48, 0, -0.06, 0.18, 0.4, 0.1, 0.75, 0.22, 0.46, 0.12, 0.7, 0.04, 0.12);

  const termMat = leafMat.clone().multiply(new THREE.Matrix4().makeTranslation(0.45, 0, -0.055));
  buildRoseLeaflet(collector, termMat, rng, 0.64, 0.42, 0.14, brightness);

  for (const side of [-1, 1]) {
    const latMat = leafMat
      .clone()
      .multiply(new THREE.Matrix4().makeTranslation(0.24, side * 0.04, -0.025))
      .multiply(new THREE.Matrix4().makeRotationZ(side * 1.05));
    buildRoseLeaflet(collector, latMat, rng, 0.5, 0.34, 0.11, brightness * 0.94);
  }
}

export function buildBabysBreathSpray(collector, rng, originPos, dirVec, length = 1.05) {
  const origin = new THREE.Vector3(...originPos);
  const dir = new THREE.Vector3(...dirVec).normalize();

  const branchCount = 5;
  for (let b = 0; b < branchCount; b++) {
    const frac = range(rng, 0.45, 1.0);
    const spread = new THREE.Vector3(
      dir.x + range(rng, -0.45, 0.45),
      dir.y + range(rng, -0.25, 0.45),
      dir.z + range(rng, -0.35, 0.35)
    ).normalize();
    const tip = new THREE.Vector3().copy(origin).addScaledVector(spread, length * frac);
    const mid = new THREE.Vector3()
      .lerpVectors(origin, tip, 0.5)
      .add(new THREE.Vector3(range(rng, -0.06, 0.06), 0.05, range(rng, -0.06, 0.06)));

    const s0 = swayFromY(origin.y);
    const sm = swayFromY(mid.y) + 0.1;
    const s1 = swayFromY(tip.y) + 0.22;

    collector.addLine(origin.x, origin.y, origin.z, mid.x, mid.y, mid.z, 0.16, 0.36, 0.1, 0.45, s0, 0.24, 0.48, 0.16, 0.42, sm);
    collector.addLine(mid.x, mid.y, mid.z, tip.x, tip.y, tip.z, 0.24, 0.48, 0.16, 0.42, sm, 0.35, 0.55, 0.25, 0.38, s1);

    for (const node of [tip]) {
      const nSway = swayFromY(node.y) + 0.24;
      for (let p = 0; p < 12; p++) {
        collector.addPoint(
          node.x + range(rng, -0.045, 0.045),
          node.y + range(rng, -0.045, 0.045),
          node.z + range(rng, -0.045, 0.045),
          0.98,
          0.96,
          0.93,
          range(rng, 0.75, 1.25),
          range(rng, 0.65, 0.92),
          nSway
        );
      }
      for (let l = 0; l < 5; l++) {
        collector.addLine(
          node.x,
          node.y,
          node.z,
          node.x + range(rng, -0.05, 0.05),
          node.y + range(rng, -0.05, 0.05),
          node.z + range(rng, -0.05, 0.05),
          0.95,
          0.93,
          0.9,
          0.38,
          nSway,
          1.0,
          0.98,
          0.95,
          0.08,
          nSway
        );
      }
    }
  }
}

export function buildBouquetWrap(
  collector,
  rng,
  center = [0, -1.78, 0],
  waistRadius = 0.26,
  wrapHeight = 0.36
) {
  const [cx, cy, cz] = center;

  const addRibbonStrip = (pts, halfWidth, baseR, baseG, baseB, swayScale = 0.08) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const steps = 42;
    const prevRow = [null, null, null];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pos = curve.getPointAt(t);
      const tang = curve.getTangentAt(t).normalize();
      const radial = new THREE.Vector3(pos.x - cx, 0, pos.z - cz);
      if (radial.lengthSq() < 0.001) radial.set(0, 0, 1);
      radial.normalize();
      const side = new THREE.Vector3().crossVectors(tang, radial).normalize();
      const sway = swayFromY(pos.y) + t * swayScale;

      const row = [];
      for (let k = -1; k <= 1; k++) {
        const off = k * halfWidth;
        const shade = 0.84 + 0.16 * (1 - Math.abs(k) * 0.38);
        row.push(
          collector.addMeshVertex(
            pos.x + side.x * off,
            pos.y + side.y * off,
            pos.z + side.z * off,
            radial.x,
            radial.y,
            radial.z,
            baseR * shade,
            baseG * shade,
            baseB * shade,
            sway
          )
        );
      }

      if (prevRow[0] !== null) {
        collector.addQuad(prevRow[0], row[0], row[1], prevRow[1]);
        collector.addQuad(prevRow[1], row[1], row[2], prevRow[2]);
      }
      prevRow[0] = row[0];
      prevRow[1] = row[1];
      prevRow[2] = row[2];

      for (let s = 0; s < 7; s++) {
        const u = range(rng, -1, 1);
        const px = pos.x + side.x * (u * halfWidth) + radial.x * 0.008;
        const py = pos.y + side.y * (u * halfWidth) + radial.y * 0.008;
        const pz = pos.z + side.z * (u * halfWidth) + radial.z * 0.008;
        const lum = range(rng, 0.9, 1.12);
        collector.addPoint(
          px,
          py,
          pz,
          clamp(baseR * lum, 0, 1),
          clamp(baseG * lum, 0, 1),
          clamp(baseB * lum, 0, 1),
          range(rng, 0.85, 1.3),
          0.9,
          sway
        );

        if (Math.abs(u) > 0.7 && rng() < 0.42) {
          const hl = range(rng, 0.03, 0.08);
          collector.addLine(
            px,
            py,
            pz,
            px + side.x * Math.sign(u) * hl + radial.x * 0.02,
            py + side.y * Math.sign(u) * hl + range(rng, -0.02, 0.02),
            pz + side.z * Math.sign(u) * hl + radial.z * 0.02,
            baseR * 1.08,
            baseG * 1.05,
            baseB * 0.98,
            0.38,
            sway,
            1.0,
            0.96,
            0.9,
            0.05,
            sway
          );
        }
      }
    }
  };

  const coilTurns = 5.5;
  const coilPts = [];
  const coilSteps = 64;
  for (let i = 0; i <= coilSteps; i++) {
    const t = i / coilSteps;
    const ang = t * coilTurns * Math.PI * 2;
    const r = waistRadius + 0.018 * Math.sin(t * Math.PI);
    const y = cy + (t - 0.5) * wrapHeight;
    coilPts.push([cx + Math.cos(ang) * r, y, cz + Math.sin(ang) * r]);
  }
  addRibbonStrip(coilPts, 0.034, 0.84, 0.72, 0.62, 0.02);

  for (const sideSign of [-1, 1]) {
    addRibbonStrip(
      [
        [cx, cy + 0.02, cz + waistRadius + 0.03],
        [cx + sideSign * 0.25, cy + 0.16, cz + waistRadius + 0.18],
        [cx + sideSign * 0.37, cy + 0.04, cz + waistRadius + 0.15],
        [cx + sideSign * 0.22, cy - 0.08, cz + waistRadius + 0.11],
        [cx, cy - 0.01, cz + waistRadius + 0.03],
      ],
      0.05,
      0.88,
      0.76,
      0.66,
      0.14
    );
  }

  addRibbonStrip(
    [
      [cx - 0.02, cy - 0.02, cz + waistRadius + 0.04],
      [cx - 0.16, cy - 0.38, cz + waistRadius + 0.14],
      [cx - 0.26, cy - 0.78, cz + waistRadius + 0.06],
      [cx - 0.2, cy - 1.15, cz + waistRadius + 0.12],
    ],
    0.044,
    0.86,
    0.74,
    0.64,
    0.26
  );

  addRibbonStrip(
    [
      [cx + 0.02, cy - 0.02, cz + waistRadius + 0.04],
      [cx + 0.18, cy - 0.34, cz + waistRadius + 0.15],
      [cx + 0.28, cy - 0.72, cz + waistRadius + 0.05],
      [cx + 0.24, cy - 1.08, cz + waistRadius + 0.14],
    ],
    0.044,
    0.86,
    0.74,
    0.64,
    0.26
  );
}

export function buildAtmosphereLines(collector, rng) {
  const lineCount = 210;
  for (let i = 0; i < lineCount; i++) {
    const y = range(rng, -3.1, 0.7);
    const z = range(rng, -1.35, -0.48);
    const centerX = range(rng, -0.85, 0.85);
    const halfSpan = range(rng, 0.45, 1.55);
    const x1 = centerX - halfSpan;
    const x2 = centerX + halfSpan;
    const tiltY = range(rng, -0.02, 0.02);

    const warmth = range(rng, 0.72, 0.96);
    const alpha = range(rng, 0.05, 0.16);
    const sway = swayFromY(y) * 0.35;

    const xm1 = lerp(x1, x2, 0.25);
    const xm2 = lerp(x1, x2, 0.75);
    const ym1 = y + tiltY * 0.25;
    const ym2 = y + tiltY * 0.75;

    collector.addLine(x1, y, z, xm1, ym1, z, warmth, warmth * 0.9, warmth * 0.88, 0.01, sway, warmth, warmth * 0.9, warmth * 0.88, alpha, sway);
    collector.addLine(xm1, ym1, z, xm2, ym2, z, warmth, warmth * 0.9, warmth * 0.88, alpha, sway, warmth, warmth * 0.9, warmth * 0.88, alpha, sway);
    collector.addLine(xm2, ym2, z, x2, y + tiltY, z, warmth, warmth * 0.9, warmth * 0.88, alpha, sway, warmth, warmth * 0.9, warmth * 0.88, 0.01, sway);
  }
}
