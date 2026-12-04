import * as THREE from 'three';
import { createRng, range, clamp, lerp, smoothstep, noise3 } from './random.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~2.39996323 rad

const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();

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

  const x2 = x0 + dx;
  const y2 = y0 + dy;
  const z2 = z0 + dz;

  const rm = lerp(r0, r1, 0.5);
  const gm = lerp(g0, g1, 0.5);
  const bm = lerp(b0, b1, 0.5);
  const am = lerp(a0, a1, 0.55);

  addLocalLine(collector, mat, x0, y0, z0, xm, ym, zm, r0, g0, b0, a0, rm, gm, bm, am, extraSway, extraSway + 0.03);
  addLocalLine(collector, mat, xm, ym, zm, x2, y2, z2, rm, gm, bm, am, r1, g1, b1, a1, extraSway + 0.03, extraSway + 0.07);
}

/**
 * Shared botanical petal color function.
 */
function petalColor(u, v, brightness, isBackPetal, noiseVal = 0.5) {
  const veinCrest = 0.5 + 0.5 * Math.cos(u * Math.PI * 3.5);
  const centralGroove = 1.0 - 0.14 * Math.exp(-u * u * 16.0) * smoothstep(0.1, 0.8, v);
  const edgeRim = smoothstep(0.66, 1.0, Math.abs(u));

  let cr, cg, cb;
  if (v < 0.24) {
    const t = v / 0.24;
    cr = lerp(0.56, 0.88, t);
    cg = lerp(0.19, 0.48, t);
    cb = lerp(0.005, 0.03, t);
  } else if (v < 0.76) {
    const t = (v - 0.24) / 0.52;
    cr = lerp(0.88, 0.99, t);
    cg = lerp(0.48, 0.77, t);
    cb = lerp(0.03, 0.16, t);
  } else {
    const t = (v - 0.76) / 0.24;
    cr = 1.0;
    cg = lerp(0.77, 0.91, t);
    cb = lerp(0.16, 0.44, t);
  }

  const layerShade = isBackPetal ? 0.81 : 1.02;
  const edgeOverlapAO = isBackPetal ? 1.0 - 0.14 * edgeRim : 1.0;
  const shade =
    brightness *
    layerShade *
    edgeOverlapAO *
    centralGroove *
    (0.82 + 0.16 * veinCrest + 0.11 * noiseVal + 0.08 * edgeRim);
  return [
    clamp(cr * shade + (isBackPetal ? 0.0 : edgeRim * 0.05), 0, 1),
    clamp(cg * shade + (isBackPetal ? 0.0 : edgeRim * 0.05), 0, 1),
    clamp(cb * shade + (isBackPetal ? 0.0 : edgeRim * 0.08), 0, 1),
  ];
}

/**
 * Builds a single sculpted 3D sunflower petal (solid velvet mesh + stipple highlights + rib lines + curved fuzz).
 */
function buildPetal(collector, headMat, rng, opts) {
  const {
    angle,
    innerR,
    length,
    width,
    droop,
    curl,
    twist,
    zOffset,
    brightness,
    isBackPetal,
  } = opts;

  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const rufflePhase = range(rng, 0, Math.PI * 2);
  const ruffleAmp = range(rng, 0.025, 0.06) * length;
  const sideSway = range(rng, -0.05, 0.05) * length;

  const evalPetal = (u, v) => {
    // Graceful pointed lanceolate sunflower petal silhouette
    const profile =
      Math.pow(Math.sin(Math.pow(v, 0.56) * Math.PI), 0.92) * (1.0 - 0.12 * v) +
      0.04 * (1 - v) * smoothstep(0, 0.15, v);
    const halfW = 0.5 * width * profile;
    const across = u * halfW;

    const r = innerR + v * length;

    const archZ =
      zOffset +
      Math.sin(v * Math.PI * 0.88) * 0.09 -
      droop * Math.pow(v, 1.48) +
      curl * Math.pow(Math.max(0, v - 0.54), 1.9);
    const cupZ = -0.08 * width * (u * u) * Math.sin(v * Math.PI);
    // Double longitudinal ribs like real Helianthus annuus ray florets
    const veinPleat = 0.022 * Math.cos(u * Math.PI * 3.5) * Math.sin(v * Math.PI);
    const marginRuffle =
      ruffleAmp *
      Math.sin(v * 7.6 + rufflePhase + u * 1.3) *
      (0.28 + 0.72 * u * u) *
      smoothstep(0.16, 0.92, v);

    const waveY = sideSway * Math.sin(v * 4.0 + rufflePhase) * v;
    const tw = twist * v * across;

    const px = r;
    const py = across + waveY;
    const pz = archZ + cupZ + veinPleat + marginRuffle + tw;

    return [px * cosA - py * sinA, px * sinA + py * cosA, pz];
  };

  // 1. High-resolution sculpted petal mesh (smooth pointed tips & longitudinal ridges)
  const uSteps = 12;
  const vSteps = 16;
  const grid = [];
  for (let iv = 0; iv <= vSteps; iv++) {
    const v = iv / vSteps;
    const row = [];
    for (let iu = 0; iu <= uSteps; iu++) {
      const u = -1 + (2 * iu) / uSteps;
      const [lx, ly, lz] = evalPetal(u, v);
      const [cr, cg, cb] = petalColor(u, v, brightness * 0.88, isBackPetal, 0.5);
      row.push(addLocalMeshVertex(collector, headMat, lx, ly, lz, cr, cg, cb, v * 0.28));
    }
    grid.push(row);
  }
  for (let iv = 0; iv < vSteps; iv++) {
    for (let iu = 0; iu < uSteps; iu++) {
      collector.addQuad(
        grid[iv][iu],
        grid[iv][iu + 1],
        grid[iv + 1][iu + 1],
        grid[iv + 1][iu]
      );
    }
  }

  // 2. Fine glistening stipple micro-dots across the petal surface (hovering +0.012 on local Z)
  const pointCount = isBackPetal ? 220 : 320;
  for (let i = 0; i < pointCount; i++) {
    let u = range(rng, -1, 1);
    if (rng() < 0.35) {
      u = Math.sign(u || 1) * Math.pow(Math.abs(u), 0.44);
    }
    const v = Math.pow(rng(), 0.9);
    const [lx, ly, lz] = evalPetal(u, v);

    const nVal = noise3(lx * 6.5, ly * 6.5, lz * 6.5);
    let [cr, cg, cb] = petalColor(u, v, brightness, isBackPetal, nVal);

    // Subtle bright dewy/pollen sparkle dots like in the close-up photo
    if (rng() < 0.32) {
      cr = lerp(cr, 1.0, 0.55);
      cg = lerp(cg, 0.96, 0.55);
      cb = lerp(cb, 0.72, 0.6);
    }

    const pSize = range(rng, 0.75, 1.32) * (0.9 + 0.15 * (1 - v));
    const pAlpha = range(rng, 0.7, 0.94);
    addLocalPoint(collector, headMat, lx, ly, lz + 0.01, cr, cg, cb, pSize, pAlpha, v * 0.28);
  }

  // 3. Longitudinal fibrous lines along petal ribs
  const ribCoords = [-0.94, -0.6, -0.28, 0.0, 0.28, 0.6, 0.94];
  const segs = 11;
  for (const u of ribCoords) {
    const isMargin = Math.abs(u) > 0.85;
    for (let s = 0; s < segs; s++) {
      const v0 = s / segs;
      const v1 = (s + 1) / segs;
      const [x0, y0, z0] = evalPetal(u, v0);
      const [x1, y1, z1] = evalPetal(u, v1);

      const t = (v0 + v1) * 0.5;
      const r = lerp(0.9, 1.0, t) * brightness;
      const g = lerp(0.55, 0.9, t) * brightness;
      const b = lerp(0.1, 0.55, t) * brightness;
      const alpha = isMargin ? range(rng, 0.28, 0.48) : range(rng, 0.12, 0.24);

      addLocalLine(
        collector,
        headMat,
        x0,
        y0,
        z0 + 0.008,
        x1,
        y1,
        z1 + 0.008,
        clamp(r, 0, 1),
        clamp(g, 0, 1),
        clamp(b, 0, 1),
        alpha,
        clamp(r * 1.05, 0, 1),
        clamp(g * 1.05, 0, 1),
        clamp(b * 1.1, 0, 1),
        alpha * 0.9,
        v0 * 0.28,
        v1 * 0.28
      );
    }
  }

  // 4. Soft curved trichome edge & tip hairs
  const hairCount = isBackPetal ? 30 : 44;
  for (let h = 0; h < hairCount; h++) {
    const onEdge = rng() < 0.82;
    const u = onEdge ? (rng() < 0.5 ? -1 : 1) * range(rng, 0.84, 1.0) : range(rng, -0.7, 0.7);
    const v = range(rng, 0.14, 0.99);
    const [x0, y0, z0] = evalPetal(u, v);

    const hairLen = range(rng, 0.05, 0.15) * (0.65 + 0.5 * v);
    const radialAngle = angle + u * range(rng, 0.3, 0.88);
    const dx = Math.cos(radialAngle) * hairLen * range(rng, 0.6, 1.05);
    const dy = Math.sin(radialAngle) * hairLen * range(rng, 0.6, 1.05);
    const dz = range(rng, -0.04, 0.08) * hairLen * 2.8;

    const tipB = range(rng, 0.84, 1.0);
    addLocalCurvedHair(
      collector,
      headMat,
      x0,
      y0,
      z0 + 0.006,
      dx,
      dy,
      dz,
      range(rng, -0.018, 0.018),
      range(rng, -0.018, 0.018),
      range(rng, 0.01, 0.03),
      tipB,
      tipB * 0.9,
      tipB * 0.58,
      range(rng, 0.25, 0.48),
      1.0,
      0.96,
      0.84,
      0.04,
      v * 0.3
    );
  }
}

function discDomeZ(t) {
  return (
    0.068 * Math.sin(t * Math.PI * 0.94) -
    0.055 * Math.exp(-t * t * 18.0) +
    0.04 * Math.exp(-Math.pow((t - 0.83) * 5.0, 2.0))
  );
}

/**
 * Builds the center disc: solid velvet cushion mesh underneath + dense Fibonacci florets & filaments on top.
 */
function buildCenterDisc(collector, headMat, rng, discRadius, floretCount) {
  // 1. Solid dark velvet disc cushion mesh (eliminates black holes in the center!)
  const radSteps = 14;
  const angSteps = 44;
  const centerIdx = addLocalMeshVertex(
    collector,
    headMat,
    0,
    0,
    discDomeZ(0) - 0.005,
    0.16,
    0.26,
    0.05,
    0.06
  );

  const rings = [];
  for (let ir = 1; ir <= radSteps; ir++) {
    const t = ir / radSteps;
    const r = discRadius * 1.01 * t;
    const z = discDomeZ(t) - 0.005;

    let mr, mg, mb;
    if (t < 0.2) {
      mr = 0.11;
      mg = 0.21;
      mb = 0.03;
    } else if (t < 0.84) {
      const mt = (t - 0.2) / 0.64;
      mr = lerp(0.032, 0.075, mt);
      mg = lerp(0.006, 0.014, mt);
      mb = 0.003;
    } else {
      const ot = (t - 0.84) / 0.16;
      mr = lerp(0.085, 0.22, ot);
      mg = lerp(0.018, 0.075, ot);
      mb = 0.008;
    }

    const ring = [];
    for (let ia = 0; ia < angSteps; ia++) {
      const theta = (ia / angSteps) * Math.PI * 2;
      ring.push(
        addLocalMeshVertex(
          collector,
          headMat,
          Math.cos(theta) * r,
          Math.sin(theta) * r,
          z,
          mr,
          mg,
          mb,
          0.07
        )
      );
    }
    rings.push(ring);
  }

  for (let ia = 0; ia < angSteps; ia++) {
    const next = (ia + 1) % angSteps;
    collector.addTriangle(centerIdx, rings[0][ia], rings[0][next]);
  }
  for (let ir = 0; ir < radSteps - 1; ir++) {
    for (let ia = 0; ia < angSteps; ia++) {
      const next = (ia + 1) % angSteps;
      collector.addQuad(rings[ir][ia], rings[ir + 1][ia], rings[ir + 1][next], rings[ir][next]);
    }
  }

  // 2. Fibonacci spiral florets (dots + fine stamen filaments)
  for (let i = 0; i < floretCount; i++) {
    const frac = (i + 0.5) / floretCount;
    const t = Math.sqrt(frac);
    const r = discRadius * t;
    const theta = i * GOLDEN_ANGLE + range(rng, -0.025, 0.025);

    const cx = Math.cos(theta) * r;
    const cy = Math.sin(theta) * r;
    const domeZ = discDomeZ(t);

    let fr, fg, fb;
    let tipR, tipG, tipB;
    let tuftH;

    if (t < 0.19) {
      const gt = t / 0.19;
      fr = lerp(0.42, 0.24, gt);
      fg = lerp(0.74, 0.46, gt);
      fb = lerp(0.14, 0.06, gt);
      tipR = lerp(0.72, 0.44, gt);
      tipG = lerp(0.94, 0.7, gt);
      tipB = lerp(0.28, 0.14, gt);
      tuftH = range(rng, 0.035, 0.078);
    } else if (t < 0.27) {
      const tt = (t - 0.19) / 0.08;
      fr = lerp(0.14, 0.07, tt);
      fg = lerp(0.18, 0.02, tt);
      fb = lerp(0.03, 0.008, tt);
      tipR = lerp(0.24, 0.13, tt);
      tipG = lerp(0.18, 0.035, tt);
      tipB = 0.01;
      tuftH = range(rng, 0.028, 0.055);
    } else if (t < 0.83) {
      const mt = (t - 0.27) / 0.56;
      const microVar = range(rng, 0.72, 1.18);
      fr = lerp(0.075, 0.17, mt) * microVar;
      fg = lerp(0.012, 0.032, mt) * microVar;
      fb = lerp(0.005, 0.01, mt) * microVar;
      tipR = clamp(fr * 1.45, 0, 1);
      tipG = clamp(fg * 1.45, 0, 1);
      tipB = clamp(fb * 1.25, 0, 1);
      tuftH = range(rng, 0.04, 0.08);
    } else {
      const ot = (t - 0.83) / 0.17;
      fr = lerp(0.2, 0.58, ot);
      fg = lerp(0.04, 0.25, ot);
      fb = lerp(0.008, 0.02, ot);
      tipR = lerp(0.48, 0.96, ot);
      tipG = lerp(0.18, 0.64, ot);
      tipB = lerp(0.02, 0.12, ot);
      tuftH = range(rng, 0.05, 0.095);
    }

    const pts = t > 0.75 ? 4 : 3;
    for (let p = 0; p < pts; p++) {
      const jx = cx + range(rng, -0.016, 0.016);
      const jy = cy + range(rng, -0.016, 0.016);
      const jz = domeZ + range(rng, 0.005, tuftH);
      const blend = p / pts;
      addLocalPoint(
        collector,
        headMat,
        jx,
        jy,
        jz,
        lerp(fr, tipR, blend),
        lerp(fg, tipG, blend),
        lerp(fb, tipB, blend),
        range(rng, 0.85, 1.4),
        range(rng, 0.85, 0.98),
        0.08
      );
    }

    if (rng() < 0.72) {
      const flare = 0.025 * (0.4 + t);
      addLocalLine(
        collector,
        headMat,
        cx,
        cy,
        domeZ,
        cx + Math.cos(theta) * flare + range(rng, -0.012, 0.012),
        cy + Math.sin(theta) * flare + range(rng, -0.012, 0.012),
        domeZ + tuftH * 1.15,
        fr,
        fg,
        fb,
        0.46,
        tipR,
        tipG,
        tipB,
        0.38,
        0.08,
        0.1
      );
    }
  }
}

/**
 * Builds the green hemispherical receptacle and overlapping pointed bracts (phyllaries).
 */
function buildReceptacleAndSepals(collector, headMat, rng, discRadius, bractCount, openFactor = 1.0) {
  const recDepth = discRadius * 0.6;

  // 1. Solid green receptacle dome mesh
  const latSteps = 10;
  const lonSteps = 32;
  const apexIdx = addLocalMeshVertex(collector, headMat, 0, 0, -recDepth - 0.02, 0.09, 0.26, 0.04, 0.06);
  const recRings = [];
  for (let il = 1; il <= latSteps; il++) {
    const v = il / latSteps;
    const r = discRadius * 1.01 * Math.sin(v * Math.PI * 0.5);
    const z = -recDepth * Math.cos(v * Math.PI * 0.5) - 0.02;
    const shade = 0.68 + 0.38 * v;
    const ring = [];
    for (let ia = 0; ia < lonSteps; ia++) {
      const theta = (ia / lonSteps) * Math.PI * 2;
      ring.push(
        addLocalMeshVertex(
          collector,
          headMat,
          Math.cos(theta) * r,
          Math.sin(theta) * r,
          z,
          0.09 * shade,
          0.27 * shade,
          0.04 * shade,
          0.08
        )
      );
    }
    recRings.push(ring);
  }
  for (let ia = 0; ia < lonSteps; ia++) {
    const next = (ia + 1) % lonSteps;
    collector.addTriangle(apexIdx, recRings[0][next], recRings[0][ia]);
  }
  for (let il = 0; il < latSteps - 1; il++) {
    for (let ia = 0; ia < lonSteps; ia++) {
      const next = (ia + 1) % lonSteps;
      collector.addQuad(recRings[il][ia], recRings[il][next], recRings[il + 1][next], recRings[il + 1][ia]);
    }
  }

  // Receptacle stipple points & fuzzy hairs
  for (let i = 0; i < 950; i++) {
    const v = Math.pow(rng(), 0.75);
    const theta = range(rng, 0, Math.PI * 2);
    const r = discRadius * 1.02 * Math.sin(v * Math.PI * 0.5);
    const z = -recDepth * Math.cos(v * Math.PI * 0.5) - 0.028;
    const nx = Math.cos(theta) * r;
    const ny = Math.sin(theta) * r;
    const shade = range(rng, 0.75, 1.2) * (0.65 + 0.42 * v);
    addLocalPoint(
      collector,
      headMat,
      nx,
      ny,
      z,
      clamp(0.12 * shade, 0, 1),
      clamp(0.35 * shade, 0, 1),
      clamp(0.05 * shade, 0, 1),
      range(rng, 0.85, 1.45),
      0.9,
      0.08
    );

    if (rng() < 0.24) {
      const hl = range(rng, 0.045, 0.12);
      addLocalCurvedHair(
        collector,
        headMat,
        nx,
        ny,
        z,
        Math.cos(theta) * 0.7 * hl,
        Math.sin(theta) * 0.7 * hl,
        -0.65 * hl,
        0,
        0,
        0.015,
        0.24,
        0.52,
        0.12,
        0.38,
        0.72,
        0.88,
        0.6,
        0.06,
        0.08
      );
    }
  }

  // 2. Overlapping green bracts (solid triangles + stipple points + fuzzy edge hairs)
  const rings = 2;
  for (let ring = 0; ring < rings; ring++) {
    const count = bractCount + ring * 4;
    for (let i = 0; i < count; i++) {
      const baseAngle =
        (i / count) * Math.PI * 2 + ring * (Math.PI / count) + range(rng, -0.05, 0.05);
      const cosA = Math.cos(baseAngle);
      const sinA = Math.sin(baseAngle);

      const bractLen = discRadius * range(rng, 0.74, 1.08) * (ring === 0 ? 1.0 : 0.85);
      const bractW = discRadius * range(rng, 0.24, 0.34);
      const startR = discRadius * (ring === 0 ? 0.58 : 0.42);
      const startZ = ring === 0 ? -recDepth * 0.52 : -recDepth * 0.78;
      const flareOut = lerp(0.28, 0.84, openFactor) + ring * 0.12;
      const curlPhase = range(rng, 0, Math.PI * 2);

      const evalBract = (u, v) => {
        const w =
          0.5 * bractW * (1 - Math.pow(v, 1.25)) * (0.4 + 0.6 * Math.sin(v * Math.PI * 0.7 + 0.3));
        const across = u * w;
        const r = startR + v * bractLen * flareOut;
        const z =
          startZ +
          v * bractLen * (1.05 - 0.55 * flareOut) -
          0.085 * Math.pow(v, 2.2) * openFactor +
          0.02 * Math.sin(v * 6.0 + curlPhase) * v;
        return [r * cosA - across * sinA, r * sinA + across * cosA, z];
      };

      // Bract mesh
      const bu = 4;
      const bv = 6;
      const bGrid = [];
      for (let iv = 0; iv <= bv; iv++) {
        const v = iv / bv;
        const row = [];
        for (let iu = 0; iu <= bu; iu++) {
          const u = -1 + (2 * iu) / bu;
          const [bx, by, bz] = evalBract(u, v);
          const shade = 0.68 + 0.38 * v;
          row.push(addLocalMeshVertex(collector, headMat, bx, by, bz, 0.11 * shade, 0.32 * shade, 0.05 * shade, 0.12));
        }
        bGrid.push(row);
      }
      for (let iv = 0; iv < bv; iv++) {
        for (let iu = 0; iu < bu; iu++) {
          collector.addQuad(bGrid[iv][iu], bGrid[iv][iu + 1], bGrid[iv + 1][iu + 1], bGrid[iv + 1][iu]);
        }
      }

      for (let p = 0; p < 70; p++) {
        const u = range(rng, -1, 1);
        const v = Math.pow(rng(), 0.85);
        const [bx, by, bz] = evalBract(u, v);
        const shade = range(rng, 0.78, 1.2) * (0.72 + 0.38 * v);
        addLocalPoint(
          collector,
          headMat,
          bx,
          by,
          bz + 0.008,
          clamp(0.15 * shade, 0, 1),
          clamp(0.42 * shade, 0, 1),
          clamp(0.07 * shade, 0, 1),
          range(rng, 0.85, 1.4),
          0.9,
          0.12
        );
      }

      for (let h = 0; h < 14; h++) {
        const u = (rng() < 0.5 ? -1 : 1) * range(rng, 0.75, 1.0);
        const v = range(rng, 0.15, 0.98);
        const [x0, y0, z0] = evalBract(u, v);
        const hl = range(rng, 0.04, 0.12);
        const a = baseAngle + u * 0.6;
        addLocalCurvedHair(
          collector,
          headMat,
          x0,
          y0,
          z0 + 0.006,
          Math.cos(a) * hl,
          Math.sin(a) * hl,
          range(rng, 0.01, 0.08),
          0,
          0,
          0.015,
          0.45,
          0.72,
          0.32,
          0.4,
          0.84,
          0.92,
          0.74,
          0.08,
          0.14
        );
      }
    }
  }
}

/**
 * Builds a complete sunflower head.
 */
export function buildSunflowerHead(collector, rng, config) {
  const {
    position,
    lookAt,
    scale = 1.0,
    discRadius = 0.56,
    petalCount = 34,
    petalLength = 0.92,
    petalWidth = 0.34,
    floretCount = 3000,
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

  buildCenterDisc(collector, headMat, rng, discRadius, floretCount);

  const innerCount = Math.floor(petalCount * 0.48);
  const outerCount = petalCount - innerCount;

  for (let i = 0; i < outerCount; i++) {
    const angle = (i / outerCount) * Math.PI * 2 + range(rng, -0.055, 0.055) + seedOffset;
    buildPetal(collector, headMat, rng, {
      angle,
      innerR: discRadius * 0.87,
      length: petalLength * range(rng, 0.88, 1.1),
      width: petalWidth * range(rng, 0.9, 1.12),
      droop: range(rng, 0.08, 0.28),
      curl: range(rng, -0.1, 0.18),
      twist: range(rng, -0.22, 0.22),
      zOffset: range(rng, -0.075, -0.02),
      brightness: range(rng, 0.85, 1.02),
      isBackPetal: true,
    });
  }

  for (let i = 0; i < innerCount; i++) {
    const angle =
      ((i + 0.5) / innerCount) * Math.PI * 2 + range(rng, -0.055, 0.055) + seedOffset;
    buildPetal(collector, headMat, rng, {
      angle,
      innerR: discRadius * 0.85,
      length: petalLength * range(rng, 0.82, 1.04),
      width: petalWidth * range(rng, 0.88, 1.08),
      droop: range(rng, -0.04, 0.16),
      curl: range(rng, 0.04, 0.24),
      twist: range(rng, -0.22, 0.22),
      zOffset: range(rng, 0.0, 0.055),
      brightness: range(rng, 0.95, 1.08),
      isBackPetal: false,
    });
  }

  buildReceptacleAndSepals(collector, headMat, rng, discRadius, 20, 1.0);

  return new THREE.Vector3(0, 0, -discRadius * 0.55).applyMatrix4(headMat);
}

/**
 * Builds the unopened / opening green sunflower bud.
 */
export function buildSunflowerBud(collector, rng, config) {
  const { position, lookAt, scale = 0.72 } = config;

  const budPos = new THREE.Vector3(...position);
  const target = new THREE.Vector3(...lookAt);
  const forward = new THREE.Vector3().subVectors(target, budPos).normalize();
  const upHint = new THREE.Vector3(0, 0, 1);
  const right = new THREE.Vector3().crossVectors(upHint, forward).normalize();
  if (right.lengthSq() < 0.001) right.set(1, 0, 0);
  const up = new THREE.Vector3().crossVectors(forward, right).normalize();

  const rotMat = new THREE.Matrix4().makeBasis(right, up, forward);
  _tmpQuat.setFromRotationMatrix(rotMat);
  const budMat = new THREE.Matrix4().compose(
    budPos,
    _tmpQuat,
    new THREE.Vector3(scale, scale, scale)
  );

  buildReceptacleAndSepals(collector, budMat, rng, 0.44, 24, 0.34);

  const peekPetals = 14;
  for (let i = 0; i < peekPetals; i++) {
    const angle = (i / peekPetals) * Math.PI * 2 + range(rng, -0.1, 0.1);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    for (let p = 0; p < 48; p++) {
      const v = rng();
      const r = lerp(0.19, 0.05, v) + range(rng, -0.04, 0.04);
      const z = lerp(0.02, 0.25, v);
      addLocalPoint(
        collector,
        budMat,
        cosA * r,
        sinA * r,
        z,
        lerp(0.85, 1.0, v),
        lerp(0.55, 0.86, v),
        lerp(0.08, 0.26, v),
        range(rng, 0.9, 1.45),
        0.96,
        0.16
      );
    }
  }

  return new THREE.Vector3(0, 0, -0.25).applyMatrix4(budMat);
}

/**
 * Builds a solid curved organic stem tube + surface stipples + longitudinal fibers + curved trichomes.
 */
export function buildStem(collector, rng, controlPoints, radiusStart = 0.085, radiusEnd = 0.115) {
  const curve = new THREE.CatmullRomCurve3(controlPoints.map((p) => new THREE.Vector3(...p)));
  const steps = 110;
  const radialSegs = 14;
  const frames = curve.computeFrenetFrames(steps, false);

  // 1. Solid stem tube mesh
  const rings = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = lerp(radiusStart, radiusEnd, t) * (1 + 0.06 * Math.sin(t * 14.0));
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
          0.26,
          0.04,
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

  // 2. Surface stipple points, fibers & trichomes
  const ptsPerRing = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = lerp(radiusStart, radiusEnd, t) * (1 + 0.06 * Math.sin(t * 14.0));
    const sway = swayFromY(center.y);

    for (let j = 0; j < ptsPerRing; j++) {
      const a = (j / ptsPerRing) * Math.PI * 2 + range(rng, -0.2, 0.2);
      const r = radius * 1.03;
      const nx = N.x * Math.cos(a) + B.x * Math.sin(a);
      const ny = N.y * Math.cos(a) + B.y * Math.sin(a);
      const nz = N.z * Math.cos(a) + B.z * Math.sin(a);

      const px = center.x + nx * r;
      const py = center.y + ny * r;
      const pz = center.z + nz * r;

      const vShade = range(rng, 0.82, 1.24);
      collector.addPoint(
        px,
        py,
        pz,
        clamp(0.12 * vShade, 0, 1),
        clamp(0.35 * vShade, 0, 1),
        clamp(0.06 * vShade, 0, 1),
        range(rng, 0.85, 1.45),
        0.92,
        sway
      );

      if (rng() < 0.25) {
        const hl = range(rng, 0.04, 0.12);
        const mx = px + nx * hl * 0.55;
        const my = py + ny * hl * 0.55 + 0.015;
        const mz = pz + nz * hl * 0.55;
        const ex = px + nx * hl + range(rng, -0.02, 0.02);
        const ey = py + ny * hl + range(rng, 0.01, 0.04);
        const ez = pz + nz * hl + range(rng, -0.02, 0.02);

        collector.addLine(px, py, pz, mx, my, mz, 0.26, 0.52, 0.16, 0.4, sway, 0.5, 0.7, 0.4, 0.24, sway);
        collector.addLine(mx, my, mz, ex, ey, ez, 0.5, 0.7, 0.4, 0.24, sway, 0.82, 0.9, 0.72, 0.06, sway);
      }
    }
  }
}

/**
 * Builds a heart-shaped/ovate serrated wavy sunflower leaf (velvet mesh + stipples + veins + curved edge fuzz).
 */
export function buildLeaf(collector, rng, config) {
  const {
    position,
    direction,
    upHint = [0, 1, 0],
    length = 1.25,
    width = 0.95,
    droop = 0.25,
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
    new THREE.Vector3(1, 1, 1)
  );

  const leafPhase = range(rng, 0, Math.PI * 2);

  const evalLeaf = (u, v) => {
    const serration = 1.0 + 0.065 * Math.sin(v * Math.PI * 15.0) * smoothstep(0.14, 0.86, v);
    const baseHeart = Math.pow(Math.sin(Math.pow(v, 0.58) * Math.PI), 0.78);
    const halfW = 0.5 * width * baseHeart * serration;
    const y = u * halfW;
    const x = v * length - 0.1 * length * Math.exp(-v * 14.0) * (1 - u * u);

    const droopZ = -droop * Math.pow(v, 1.6) + 0.09 * Math.sin(v * Math.PI);
    const cupZ = 0.15 * width * (u * u) * Math.sin(v * Math.PI);
    const veinBump = 0.02 * Math.cos(Math.abs(u) * 9.5 - v * 6.5);
    const edgeWave = 0.045 * Math.sin(v * 9.0 + u * 2.5 + leafPhase) * (u * u) * v;
    return [x, y, droopZ + cupZ + veinBump + edgeWave];
  };

  // 1. Solid leaf blade mesh
  const uSteps = 12;
  const vSteps = 16;
  const grid = [];
  for (let iv = 0; iv <= vSteps; iv++) {
    const v = iv / vSteps;
    const row = [];
    for (let iu = 0; iu <= uSteps; iu++) {
      const u = -1 + (2 * iu) / uSteps;
      const [lx, ly, lz] = evalLeaf(u, v);
      const midrib = Math.exp(-Math.abs(u) * 16.0);
      const latVein = Math.pow(0.5 + 0.5 * Math.cos(Math.abs(u) * 9.5 - v * 8.5), 4.0);
      const shade = brightness * (0.8 + 0.18 * v);
      const cr = clamp((0.06 + 0.1 * midrib + 0.04 * latVein) * shade, 0, 1);
      const cg = clamp((0.23 + 0.18 * midrib + 0.08 * latVein) * shade, 0, 1);
      const cb = clamp((0.025 + 0.03 * midrib) * shade, 0, 1);
      row.push(addLocalMeshVertex(collector, leafMat, lx, ly, lz, cr, cg, cb, v * 0.22));
    }
    grid.push(row);
  }
  for (let iv = 0; iv < vSteps; iv++) {
    for (let iu = 0; iu < uSteps; iu++) {
      collector.addQuad(grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]);
    }
  }

  // 2. Surface stipple points
  const pointCount = 1350;
  for (let i = 0; i < pointCount; i++) {
    let u = range(rng, -1, 1);
    if (rng() < 0.28) u = Math.sign(u || 1) * Math.pow(Math.abs(u), 0.45);
    const v = Math.pow(rng(), 0.88);
    const [lx, ly, lz] = evalLeaf(u, v);

    const midrib = Math.exp(-Math.abs(u) * 16.0);
    const latVein = Math.pow(0.5 + 0.5 * Math.cos(Math.abs(u) * 9.5 - v * 8.5), 4.0);
    const nVal = noise3(lx * 4.5, ly * 4.5, lz * 4.5);

    const shade = brightness * (0.8 + 0.36 * nVal + 0.18 * v);
    const cr = clamp((0.09 + 0.14 * midrib + 0.06 * latVein) * shade, 0, 1);
    const cg = clamp((0.31 + 0.22 * midrib + 0.12 * latVein) * shade, 0, 1);
    const cb = clamp((0.04 + 0.05 * midrib) * shade, 0, 1);

    addLocalPoint(
      collector,
      leafMat,
      lx,
      ly,
      lz + 0.01,
      cr,
      cg,
      cb,
      range(rng, 0.85, 1.45),
      0.92,
      v * 0.22
    );
  }

  // 3. Midrib & lateral veins
  const segs = 14;
  for (let s = 0; s < segs; s++) {
    const [x0, y0, z0] = evalLeaf(0, s / segs);
    const [x1, y1, z1] = evalLeaf(0, (s + 1) / segs);
    addLocalLine(
      collector,
      leafMat,
      x0,
      y0,
      z0 + 0.01,
      x1,
      y1,
      z1 + 0.01,
      0.3,
      0.6,
      0.16,
      0.52,
      0.38,
      0.68,
      0.22,
      0.46,
      (s / segs) * 0.18,
      ((s + 1) / segs) * 0.18
    );
  }

  for (const side of [-1, 1]) {
    for (let k = 1; k <= 6; k++) {
      const vStart = k / 7.5;
      const vEnd = Math.min(0.96, vStart + 0.22);
      const stepsV = 6;
      for (let s = 0; s < stepsV; s++) {
        const t0 = s / stepsV;
        const t1 = (s + 1) / stepsV;
        const [x0, y0, z0] = evalLeaf(side * t0, lerp(vStart, vEnd, t0));
        const [x1, y1, z1] = evalLeaf(side * t1, lerp(vStart, vEnd, t1));
        addLocalLine(
          collector,
          leafMat,
          x0,
          y0,
          z0 + 0.01,
          x1,
          y1,
          z1 + 0.01,
          0.26,
          0.54,
          0.14,
          0.35,
          0.32,
          0.6,
          0.18,
          0.24,
          0.08,
          0.16
        );
      }
    }
  }

  // 4. Fuzzy curved margin hairs
  for (let h = 0; h < 115; h++) {
    const side = rng() < 0.5 ? -1 : 1;
    const v = range(rng, 0.08, 0.98);
    const [x0, y0, z0] = evalLeaf(side * range(rng, 0.88, 1.0), v);
    const hl = range(rng, 0.045, 0.13);
    addLocalCurvedHair(
      collector,
      leafMat,
      x0,
      y0,
      z0 + 0.008,
      range(rng, -0.04, 0.06),
      side * hl,
      range(rng, -0.02, 0.06),
      0,
      0,
      0.015,
      0.34,
      0.64,
      0.22,
      0.42,
      0.84,
      0.92,
      0.74,
      0.08,
      v * 0.24
    );
  }
}

/**
 * Builds a hand-tied natural twine/linen ribbon wrap, bow loops, and flowing tails
 * around the gathered stem waist of the bouquet.
 */
export function buildBouquetWrap(
  collector,
  rng,
  center = [0, -1.78, 0],
  waistRadius = 0.27,
  wrapHeight = 0.36
) {
  const [cx, cy, cz] = center;

  // Helper to build a ribbon strip along a 3D curve with width & normal direction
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
        const vx = pos.x + side.x * off;
        const vy = pos.y + side.y * off;
        const vz = pos.z + side.z * off;
        const shade = 0.82 + 0.18 * (1 - Math.abs(k) * 0.4);
        row.push(
          collector.addMeshVertex(
            vx,
            vy,
            vz,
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

      // Stipple texture & fuzzy fibers along ribbon
      for (let s = 0; s < 7; s++) {
        const u = range(rng, -1, 1);
        const px = pos.x + side.x * (u * halfWidth) + radial.x * 0.008;
        const py = pos.y + side.y * (u * halfWidth) + radial.y * 0.008;
        const pz = pos.z + side.z * (u * halfWidth) + radial.z * 0.008;
        const lum = range(rng, 0.88, 1.15);
        collector.addPoint(
          px,
          py,
          pz,
          clamp(baseR * lum, 0, 1),
          clamp(baseG * lum, 0, 1),
          clamp(baseB * lum, 0, 1),
          range(rng, 0.85, 1.35),
          0.9,
          sway
        );

        if (Math.abs(u) > 0.7 && rng() < 0.45) {
          const hl = range(rng, 0.03, 0.09);
          collector.addLine(
            px,
            py,
            pz,
            px + side.x * Math.sign(u) * hl + radial.x * 0.02,
            py + side.y * Math.sign(u) * hl + range(rng, -0.02, 0.02),
            pz + side.z * Math.sign(u) * hl + radial.z * 0.02,
            baseR * 1.1,
            baseG * 1.05,
            baseB * 0.95,
            0.38,
            sway,
            1.0,
            0.95,
            0.84,
            0.05,
            sway
          );
        }
      }
    }
  };

  // 1. Coiled twine / natural linen band hugging the stem waist
  const coilTurns = 5.5;
  const coilPts = [];
  const coilSteps = 64;
  for (let i = 0; i <= coilSteps; i++) {
    const t = i / coilSteps;
    const ang = t * coilTurns * Math.PI * 2;
    const r = waistRadius + 0.02 * Math.sin(t * Math.PI);
    const y = cy + (t - 0.5) * wrapHeight;
    coilPts.push([cx + Math.cos(ang) * r, y, cz + Math.sin(ang) * r]);
  }
  addRibbonStrip(coilPts, 0.032, 0.72, 0.58, 0.36, 0.02);

  // 2. Two sculpted bow loops on the front (+Z)
  for (const sideSign of [-1, 1]) {
    const loopPts = [
      [cx, cy + 0.02, cz + waistRadius + 0.03],
      [cx + sideSign * 0.24, cy + 0.16, cz + waistRadius + 0.18],
      [cx + sideSign * 0.36, cy + 0.04, cz + waistRadius + 0.15],
      [cx + sideSign * 0.22, cy - 0.08, cz + waistRadius + 0.11],
      [cx, cy - 0.01, cz + waistRadius + 0.03],
    ];
    addRibbonStrip(loopPts, 0.048, 0.78, 0.63, 0.4, 0.14);
  }

  // 3. Two flowing ribbon tails draping down
  addRibbonStrip(
    [
      [cx - 0.02, cy - 0.02, cz + waistRadius + 0.04],
      [cx - 0.16, cy - 0.38, cz + waistRadius + 0.14],
      [cx - 0.26, cy - 0.78, cz + waistRadius + 0.06],
      [cx - 0.2, cy - 1.15, cz + waistRadius + 0.12],
    ],
    0.042,
    0.76,
    0.61,
    0.38,
    0.26
  );

  addRibbonStrip(
    [
      [cx + 0.02, cy - 0.02, cz + waistRadius + 0.04],
      [cx + 0.18, cy - 0.34, cz + waistRadius + 0.15],
      [cx + 0.28, cy - 0.72, cz + waistRadius + 0.05],
      [cx + 0.24, cy - 1.08, cz + waistRadius + 0.14],
    ],
    0.042,
    0.76,
    0.61,
    0.38,
    0.26
  );
}

/**
 * Adds subtle horizontal wispy point-line filaments behind the stem cluster.
 */
export function buildAtmosphereLines(collector, rng) {
  const lineCount = 220;
  for (let i = 0; i < lineCount; i++) {
    const y = range(rng, -3.15, 0.65);
    const z = range(rng, -1.25, -0.45);
    const centerX = range(rng, -0.85, 0.85);
    const halfSpan = range(rng, 0.45, 1.55);
    const x1 = centerX - halfSpan;
    const x2 = centerX + halfSpan;
    const tiltY = range(rng, -0.02, 0.02);

    const warmth = range(rng, 0.72, 0.96);
    const alpha = range(rng, 0.06, 0.18);
    const sway = swayFromY(y) * 0.35;

    const xm1 = lerp(x1, x2, 0.25);
    const xm2 = lerp(x1, x2, 0.75);
    const ym1 = y + tiltY * 0.25;
    const ym2 = y + tiltY * 0.75;

    collector.addLine(x1, y, z, xm1, ym1, z, warmth, warmth * 0.92, warmth * 0.82, 0.01, sway, warmth, warmth * 0.92, warmth * 0.82, alpha, sway);
    collector.addLine(xm1, ym1, z, xm2, ym2, z, warmth, warmth * 0.92, warmth * 0.82, alpha, sway, warmth, warmth * 0.92, warmth * 0.82, alpha, sway);
    collector.addLine(xm2, ym2, z, x2, y + tiltY, z, warmth, warmth * 0.92, warmth * 0.82, alpha, sway, warmth, warmth * 0.92, warmth * 0.82, 0.01, sway);
  }
}
