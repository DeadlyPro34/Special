import { PointLineCollector } from './collector.js';
import { createRng, range } from './random.js';
import {
  ROSE_PALETTES,
  buildRoseHead,
  buildRoseStem,
  buildCompoundRoseLeaf,
  buildBabysBreathSpray,
  buildBouquetWrap,
  buildAtmosphereLines,
} from './roseBuilder.js';

export function buildRoseBouquet(seed = 204, paletteName = 'crimson') {
  const rng = createRng(seed);
  const collector = new PointLineCollector();

  const j = (amt) => range(rng, -amt, amt);

  const mixedCycle = [ROSE_PALETTES.crimson, ROSE_PALETTES.blush, ROSE_PALETTES.ivory];
  const pickPalette = (idx) => {
    if (paletteName === 'mixed') return mixedCycle[idx % mixedCycle.length];
    return ROSE_PALETTES[paletteName] || ROSE_PALETTES.crimson;
  };

  const WAIST_Y = -1.78;
  const END_Y = -3.12;

  const addSpiralStem = (neck, idx, total) => {
    const angle = (idx / total) * Math.PI * 2 + range(rng, -0.14, 0.14);
    const waistR = idx < 4 ? range(rng, 0.04, 0.11) : range(rng, 0.12, 0.21);
    const spiralTwist = 0.42;
    const endR = waistR * 1.9 + range(rng, 0.04, 0.11);

    const midY = neck.y * 0.5 + WAIST_Y * 0.5;
    const midX = neck.x * 0.45 + Math.cos(angle - 0.18) * (waistR * 1.15);
    const midZ = neck.z * 0.45 + Math.sin(angle - 0.18) * (waistR * 1.15);

    const waistX = Math.cos(angle) * waistR;
    const waistZ = Math.sin(angle) * waistR;

    const endX = Math.cos(angle + spiralTwist) * endR;
    const endZ = Math.sin(angle + spiralTwist) * endR;
    const endY = END_Y + range(rng, -0.09, 0.11);

    buildRoseStem(
      collector,
      rng,
      [
        [neck.x, neck.y, neck.z],
        [midX, midY, midZ],
        [waistX, WAIST_Y, waistZ],
        [endX, endY, endZ],
      ],
      0.068,
      0.062
    );
  };

  const necks = [];

  // --- 1. 3D Dome of 9 Lush Spiraled Roses ---
  const roseSpecs = [
    // Center hero rose
    { pos: [-0.08, 0.85, 0.72], look: [-0.15, 1.05, 3.6], scale: 1.08, petals: 48, open: 1.0 },
    // Upper-left bloom
    { pos: [-0.88, 1.18, 0.36], look: [-1.85, 1.55, 2.9], scale: 0.96, petals: 44, open: 0.96 },
    // Upper-right bloom
    { pos: [0.85, 1.12, 0.38], look: [1.85, 1.48, 2.9], scale: 0.98, petals: 44, open: 0.96 },
    // Lower-front-left bloom
    { pos: [-0.68, 0.02, 0.68], look: [-1.45, -0.15, 3.3], scale: 0.94, petals: 44, open: 0.95 },
    // Lower-front-right bloom
    { pos: [0.64, -0.04, 0.68], look: [1.45, -0.22, 3.3], scale: 0.92, petals: 42, open: 0.94 },
    // Far-left side bloom
    { pos: [-1.32, 0.48, -0.22], look: [-3.0, 0.55, 0.9], scale: 0.88, petals: 40, open: 0.92 },
    // Far-right side bloom
    { pos: [1.34, 0.44, -0.2], look: [3.0, 0.5, 0.95], scale: 0.88, petals: 40, open: 0.92 },
    // Top-back crown bloom
    { pos: [0.04, 1.72, -0.35], look: [0.08, 2.95, -0.85], scale: 0.92, petals: 42, open: 0.92 },
    // Back-lower bloom (360-degree fullness, shows rose hip & sepals from rear)
    { pos: [0.12, 0.45, -0.78], look: [0.25, 0.35, -3.2], scale: 0.86, petals: 40, open: 0.9 },
  ];

  roseSpecs.forEach((spec, idx) => {
    necks.push(
      buildRoseHead(collector, rng, {
        position: [spec.pos[0] + j(0.04), spec.pos[1] + j(0.04), spec.pos[2]],
        lookAt: spec.look,
        scale: spec.scale,
        petalCount: spec.petals,
        openScale: spec.open,
        palette: pickPalette(idx),
        seedOffset: range(rng, 0, Math.PI * 2),
      })
    );
  });

  // --- 2. 4 Tight Rose Buds Rising Around the Crown ---
  const budSpecs = [
    { pos: [-0.48, 1.92, 0.14], look: [-0.85, 3.6, 1.4], scale: 0.7, open: 0.36 },
    { pos: [0.55, 1.88, 0.12], look: [0.95, 3.6, 1.4], scale: 0.68, open: 0.34 },
    { pos: [-1.25, 1.32, -0.05], look: [-2.3, 2.8, 0.9], scale: 0.66, open: 0.4 },
    { pos: [1.28, 1.26, -0.04], look: [2.35, 2.75, 0.9], scale: 0.66, open: 0.38 },
  ];

  budSpecs.forEach((spec, idx) => {
    necks.push(
      buildRoseHead(collector, rng, {
        position: [spec.pos[0] + j(0.03), spec.pos[1] + j(0.03), spec.pos[2]],
        lookAt: spec.look,
        scale: spec.scale,
        petalCount: 16,
        openScale: spec.open,
        palette: pickPalette(idx + 1),
        seedOffset: range(rng, 0, Math.PI * 2),
      })
    );
  });

  // --- 3. Spiral-Gathered Thorny Rose Stems ---
  for (let i = 0; i < necks.length; i++) {
    addSpiralStem(necks[i], i, necks.length);
  }

  // --- 4. Compound Rose Leaf Collar ---
  const leaves = [
    { position: [-0.5, -0.56, 0.5], direction: [-0.72, -0.14, 0.68], upHint: [0, 0.96, 0.2], scale: 1.05, brightness: 1.04 },
    { position: [0.52, -0.58, 0.48], direction: [0.7, -0.16, 0.68], upHint: [0, 0.96, 0.2], scale: 1.02, brightness: 1.02 },
    { position: [-0.92, -0.22, 0.1], direction: [-0.94, 0.04, 0.3], upHint: [0, 1, 0.15], scale: 1.08, brightness: 0.98 },
    { position: [0.94, -0.24, 0.12], direction: [0.94, 0.02, 0.3], upHint: [0, 1, 0.15], scale: 1.06, brightness: 0.96 },
    { position: [-0.96, 0.88, -0.18], direction: [-0.88, 0.42, 0.14], upHint: [0, 0.92, 0.3], scale: 0.94, brightness: 0.94 },
    { position: [0.96, 0.85, -0.16], direction: [0.88, 0.4, 0.16], upHint: [0, 0.92, 0.3], scale: 0.94, brightness: 0.94 },
    { position: [-0.58, -0.45, -0.46], direction: [-0.72, -0.12, -0.68], upHint: [0, 0.96, -0.2], scale: 1.02, brightness: 0.88 },
    { position: [0.56, -0.48, -0.46], direction: [0.72, -0.12, -0.68], upHint: [0, 0.96, -0.2], scale: 1.0, brightness: 0.88 },
    { position: [-0.16, -1.25, 0.2], direction: [-0.76, -0.34, 0.54], upHint: [0, 0.95, 0.25], scale: 0.86, brightness: 0.95 },
    { position: [0.18, -1.28, 0.18], direction: [0.76, -0.36, 0.52], upHint: [0, 0.95, 0.25], scale: 0.84, brightness: 0.95 },
  ];

  for (const leaf of leaves) {
    buildCompoundRoseLeaf(collector, rng, leaf);
  }

  // --- 5. Airy Baby's Breath Point-Line Sprays (around outer collar & crown gaps) ---
  buildBabysBreathSpray(collector, rng, [-0.92, -0.28, -0.08], [-0.85, -0.1, 0.25], 0.85);
  buildBabysBreathSpray(collector, rng, [0.92, -0.3, -0.08], [0.85, -0.12, 0.25], 0.85);
  buildBabysBreathSpray(collector, rng, [-0.88, 1.15, -0.15], [-0.65, 0.85, 0.15], 0.88);
  buildBabysBreathSpray(collector, rng, [0.88, 1.12, -0.15], [0.65, 0.85, 0.15], 0.88);
  buildBabysBreathSpray(collector, rng, [0.02, 1.45, -0.25], [0.02, 0.95, 0.05], 0.9);

  // --- 6. Hand-Tied Satin Ribbon Wrap, Bow & Flowing Tails ---
  buildBouquetWrap(collector, rng, [0, WAIST_Y, 0], 0.26, 0.36);

  // --- 7. Subtle Horizontal Atmosphere Lines ---
  buildAtmosphereLines(collector, rng);

  return {
    meshGeometry: collector.buildMeshGeometry(),
    pointGeometry: collector.buildPointGeometry(),
    lineGeometry: collector.buildLineGeometry(),
  };
}

