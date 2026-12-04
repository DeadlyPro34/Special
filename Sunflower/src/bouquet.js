import { PointLineCollector } from './collector.js';
import { createRng, range } from './random.js';
import {
  buildSunflowerHead,
  buildSunflowerBud,
  buildStem,
  buildLeaf,
  buildBouquetWrap,
  buildAtmosphereLines,
} from './sunflowerBuilder.js';

export function buildSunflowerBouquet(seed = 108) {
  const rng = createRng(seed);
  const collector = new PointLineCollector();

  const j = (amt) => range(rng, -amt, amt);

  // Bouquet stem waist (where all stems cross in a florist spiral & get tied)
  const WAIST_Y = -1.78;
  const END_Y = -3.12;

  const addSpiralStem = (neck, idx, total, radStart = 0.085, radEnd = 0.075) => {
    const angle = (idx / total) * Math.PI * 2 + range(rng, -0.15, 0.15);
    const waistR = idx < 3 ? range(rng, 0.05, 0.12) : range(rng, 0.13, 0.22);
    const spiralTwist = 0.38; // classic florist spiral angle
    const endR = waistR * 1.85 + range(rng, 0.04, 0.12);

    const midY = neck.y * 0.52 + WAIST_Y * 0.48;
    const midX = neck.x * 0.46 + Math.cos(angle - 0.18) * (waistR * 1.15);
    const midZ = neck.z * 0.46 + Math.sin(angle - 0.18) * (waistR * 1.15);

    const waistX = Math.cos(angle) * waistR;
    const waistZ = Math.sin(angle) * waistR;

    const endX = Math.cos(angle + spiralTwist) * endR;
    const endZ = Math.sin(angle + spiralTwist) * endR;
    const endY = END_Y + range(rng, -0.1, 0.12);

    buildStem(
      collector,
      rng,
      [
        [neck.x, neck.y, neck.z],
        [midX, midY, midZ],
        [waistX, WAIST_Y, waistZ],
        [endX, endY, endZ],
      ],
      radStart,
      radEnd
    );
  };

  // --- 1. Full 3D Dome of Sunflowers ---
  const necks = [];

  // Hero Upper-Left Bloom
  necks.push(
    buildSunflowerHead(collector, rng, {
      position: [-0.52 + j(0.04), 1.32 + j(0.04), 0.58],
      lookAt: [-0.95, 1.58, 3.6],
      scale: 1.06,
      discRadius: 0.53,
      petalCount: 38,
      petalLength: 0.88,
      petalWidth: 0.34,
      floretCount: 3200,
      seedOffset: range(rng, 0, Math.PI * 2),
    })
  );

  // Hero Upper-Right Bloom
  necks.push(
    buildSunflowerHead(collector, rng, {
      position: [0.78 + j(0.04), 1.02 + j(0.04), 0.52],
      lookAt: [1.55, 1.18, 3.3],
      scale: 0.94,
      discRadius: 0.52,
      petalCount: 34,
      petalLength: 0.86,
      petalWidth: 0.33,
      floretCount: 2600,
      seedOffset: range(rng, 0, Math.PI * 2),
    })
  );

  // Lower-Front-Center Bloom
  necks.push(
    buildSunflowerHead(collector, rng, {
      position: [0.16 + j(0.04), -0.18 + j(0.04), 0.88],
      lookAt: [0.28, -0.22, 3.8],
      scale: 0.9,
      discRadius: 0.5,
      petalCount: 34,
      petalLength: 0.84,
      petalWidth: 0.32,
      floretCount: 2400,
      seedOffset: range(rng, 0, Math.PI * 2),
    })
  );

  // Lower-Left Bloom
  necks.push(
    buildSunflowerHead(collector, rng, {
      position: [-1.05 + j(0.04), 0.02 + j(0.04), 0.55],
      lookAt: [-2.15, -0.1, 3.0],
      scale: 0.88,
      discRadius: 0.5,
      petalCount: 34,
      petalLength: 0.84,
      petalWidth: 0.32,
      floretCount: 2300,
      seedOffset: range(rng, 0, Math.PI * 2),
    })
  );

  // Far-Right Side Bloom
  necks.push(
    buildSunflowerHead(collector, rng, {
      position: [1.46 + j(0.04), 0.1 + j(0.04), -0.12],
      lookAt: [3.2, 0.05, 1.35],
      scale: 0.82,
      discRadius: 0.49,
      petalCount: 32,
      petalLength: 0.82,
      petalWidth: 0.31,
      floretCount: 2100,
      seedOffset: range(rng, 0, Math.PI * 2),
    })
  );

  // Far-Left Upper-Side Bloom
  necks.push(
    buildSunflowerHead(collector, rng, {
      position: [-1.42 + j(0.04), 0.88 + j(0.04), -0.22],
      lookAt: [-3.1, 1.15, 1.05],
      scale: 0.8,
      discRadius: 0.48,
      petalCount: 32,
      petalLength: 0.8,
      petalWidth: 0.31,
      floretCount: 2000,
      seedOffset: range(rng, 0, Math.PI * 2),
    })
  );

  // Back-Right Tilted Bloom (reveals green receptacle & bracts from front-right)
  necks.push(
    buildSunflowerHead(collector, rng, {
      position: [1.08 + j(0.04), -0.68 + j(0.04), -0.48],
      lookAt: [2.35, -0.95, -2.2],
      scale: 0.8,
      discRadius: 0.48,
      petalCount: 30,
      petalLength: 0.8,
      petalWidth: 0.31,
      floretCount: 1800,
      seedOffset: range(rng, 0, Math.PI * 2),
    })
  );

  // Top-Back Crown Bloom (360-degree fullness)
  necks.push(
    buildSunflowerHead(collector, rng, {
      position: [0.1 + j(0.04), 1.85 + j(0.04), -0.58],
      lookAt: [0.15, 2.75, -2.1],
      scale: 0.82,
      discRadius: 0.48,
      petalCount: 32,
      petalLength: 0.82,
      petalWidth: 0.31,
      floretCount: 1900,
      seedOffset: range(rng, 0, Math.PI * 2),
    })
  );

  // --- 2. Opening Green Buds around the Crown ---
  necks.push(
    buildSunflowerBud(collector, rng, {
      position: [0.32 + j(0.03), 2.26 + j(0.03), 0.04],
      lookAt: [0.45, 4.1, 1.35],
      scale: 0.74,
    })
  );

  necks.push(
    buildSunflowerBud(collector, rng, {
      position: [-1.18 + j(0.03), 1.92 + j(0.03), -0.02],
      lookAt: [-2.1, 3.6, 1.1],
      scale: 0.66,
    })
  );

  necks.push(
    buildSunflowerBud(collector, rng, {
      position: [1.38 + j(0.03), 1.32 + j(0.03), 0.06],
      lookAt: [2.5, 2.7, 1.25],
      scale: 0.66,
    })
  );

  // --- 3. Spiral-Gathered Bouquet Stems ---
  for (let i = 0; i < necks.length; i++) {
    addSpiralStem(necks[i], i, necks.length, 0.078, 0.07);
  }

  // --- 4. Lush Leaf Collar Cupping the Bouquet Dome ---
  const collarLeaves = [
    // Front-left cupped leaf right below the hero bloom
    {
      position: [-0.45, -0.68, 0.48],
      direction: [-0.72, -0.1, 0.68],
      upHint: [0.1, 0.96, 0.25],
      length: 1.1,
      width: 0.92,
      droop: 0.24,
      brightness: 1.06,
    },
    // Front-right cupped leaf below lower-front bloom
    {
      position: [0.55, -0.78, 0.45],
      direction: [0.68, -0.18, 0.7],
      upHint: [-0.1, 0.96, 0.2],
      length: 1.02,
      width: 0.84,
      droop: 0.26,
      brightness: 1.02,
    },
    // Far-left outer collar leaf
    {
      position: [-0.92, -0.32, 0.05],
      direction: [-0.94, 0.08, 0.28],
      upHint: [0, 1, 0.15],
      length: 1.15,
      width: 0.88,
      droop: 0.28,
      brightness: 0.96,
    },
    // Far-right outer collar leaf
    {
      position: [0.95, -0.35, 0.08],
      direction: [0.94, 0.04, 0.3],
      upHint: [0, 1, 0.15],
      length: 1.12,
      width: 0.86,
      droop: 0.28,
      brightness: 0.95,
    },
    // Upper-left crown leaf
    {
      position: [-0.95, 0.85, -0.22],
      direction: [-0.88, 0.42, 0.12],
      upHint: [0, 0.9, 0.35],
      length: 0.96,
      width: 0.72,
      droop: 0.2,
      brightness: 0.92,
    },
    // Upper-right crown leaf
    {
      position: [0.98, 0.78, -0.18],
      direction: [0.88, 0.4, 0.15],
      upHint: [0, 0.9, 0.35],
      length: 0.95,
      width: 0.72,
      droop: 0.2,
      brightness: 0.92,
    },
    // Back-left collar leaf
    {
      position: [-0.62, -0.58, -0.45],
      direction: [-0.74, -0.12, -0.66],
      upHint: [0, 0.96, -0.2],
      length: 1.06,
      width: 0.82,
      droop: 0.26,
      brightness: 0.88,
    },
    // Back-center collar leaf
    {
      position: [0.05, -0.68, -0.52],
      direction: [0.08, -0.14, -0.98],
      upHint: [0, 0.96, -0.2],
      length: 1.08,
      width: 0.86,
      droop: 0.28,
      brightness: 0.86,
    },
    // Lower waist accent leaf left
    {
      position: [-0.18, -1.28, 0.22],
      direction: [-0.78, -0.35, 0.5],
      upHint: [0, 0.95, 0.25],
      length: 0.88,
      width: 0.66,
      droop: 0.24,
      brightness: 0.94,
    },
    // Lower waist accent leaf right
    {
      position: [0.2, -1.32, 0.2],
      direction: [0.76, -0.38, 0.52],
      upHint: [0, 0.95, 0.25],
      length: 0.85,
      width: 0.64,
      droop: 0.24,
      brightness: 0.94,
    },
  ];

  for (const leaf of collarLeaves) {
    buildLeaf(collector, rng, leaf);
  }

  // --- 5. Hand-Tied Natural Twine / Ribbon Wrap & Bow ---
  buildBouquetWrap(collector, rng, [0, WAIST_Y, 0], 0.28, 0.36);

  // --- 6. Subtle Horizontal Filament Lines ---
  buildAtmosphereLines(collector, rng);

  return {
    meshGeometry: collector.buildMeshGeometry(),
    pointGeometry: collector.buildPointGeometry(),
    lineGeometry: collector.buildLineGeometry(),
  };
}
