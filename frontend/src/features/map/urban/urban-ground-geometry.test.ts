import { describe, expect, it } from 'vitest';
import type { CityPlacement } from '../geography/pixel-world-geometry';
import { blendGroundBiomes, cityClearing, classifyGroundBiome, groundBiomeKinds, groundChunkPlan, groundForestDensity, groundNoise, groundSmoothNoise,
  groundTreeCandidates } from './urban-ground-geometry';

const city: CityPlacement = { id: 'city', code: 'BRA', name: 'Locality', point: [133.5, 108.5], capital: false, rank: 6 };

describe('classification of the original painted palette', () => {
  it('preserves sand, green vegetation, dry ground, cold ice and ocean distinctions', () => {
    for (const color of [[187, 160, 107], [205, 180, 122], [218, 196, 140], [227, 211, 160]] as const) {
      expect(classifyGroundBiome(color)).toBe('desert');
    }
    for (const color of [[43, 87, 57], [107, 140, 66], [153, 175, 96]] as const) {
      expect(classifyGroundBiome(color)).toBe('vegetation');
    }
    for (const color of [[126, 145, 70], [163, 170, 99], [180, 181, 117]] as const) {
      expect(classifyGroundBiome(color)).toBe('dry');
    }
    for (const color of [[218, 231, 239], [241, 247, 250], [248, 251, 252]] as const) {
      expect(classifyGroundBiome(color)).toBe('ice');
    }
    expect(classifyGroundBiome([10, 62, 102])).toBe('water');
    expect(classifyGroundBiome([195, 197, 168])).toBe('rock');
  });

  it('never treats bright warm sand/highlights as ice', () => {
    for (const color of [[245, 243, 225], [233, 238, 219], [240, 224, 184], [224, 229, 207]] as const) {
      expect(classifyGroundBiome(color)).not.toBe('ice');
    }
    expect(classifyGroundBiome([NaN, 240, 250])).toBe('rock');
  });

  it('keeps real Taubaté and Santos dark green relief shadows terrestrial', () => {
    for (const color of [[0, 25, 22], [16, 36, 32]] as const) {
      expect(classifyGroundBiome(color)).toBe('rock');
    }
    for (const color of [[10, 62, 102], [29, 108, 133], [16, 81, 116]] as const) {
      expect(classifyGroundBiome(color)).toBe('water');
    }
  });

  it('keeps actual Sahara relief shadows and their downsampled colors free of vegetation', () => {
    // Distributed base near 15.6E/25.1N, including BOX/BILINEAR averages used by the local palette.
    for (const color of [[70, 40, 30], [157, 114, 76], [171, 141, 102], [139, 103, 71],
      [137, 100, 69], [55, 40, 35], [80, 80, 80]] as const) {
      expect(['desert', 'rock']).toContain(classifyGroundBiome(color));
    }
    expect(classifyGroundBiome([15, 35, 17])).toBe('vegetation');
  });
});

describe('continuous palette transitions', () => {
  const vegetation = groundBiomeKinds.indexOf('vegetation'); const dry = groundBiomeKinds.indexOf('dry');
  const desert = groundBiomeKinds.indexOf('desert'); const ice = groundBiomeKinds.indexOf('ice');
  const water = groundBiomeKinds.indexOf('water'); const rock = groundBiomeKinds.indexOf('rock');

  it('crosses the old nearest-cell boundary without a discontinuous palette jump', () => {
    const reference = { width: 2, height: 1, classes: new Uint8Array([vegetation, dry]) };
    const middle = blendGroundBiomes(reference, [180, 85]);
    expect(middle[vegetation]).toBeCloseTo(.5); expect(middle[dry]).toBeCloseTo(.5);
    const left = blendGroundBiomes(reference, [180 - .00001, 85]);
    const right = blendGroundBiomes(reference, [180 + .00001, 85]);
    expect(Math.abs(left[vegetation] - right[vegetation])).toBeLessThan(.00001);
    expect(blendGroundBiomes(reference, [90, 85])[vegetation]).toBe(1);
    expect(blendGroundBiomes(reference, [270, 85])[dry]).toBe(1);
  });

  it('blends all four surrounding palette classes, anchored to the same world position', () => {
    const reference = { width: 2, height: 2, classes: new Uint8Array([vegetation, desert, rock, ice]) };
    const reused = new Float64Array(groundBiomeKinds.length);
    expect(blendGroundBiomes(reference, [180, 85], reused)).toBe(reused);
    for (const index of [vegetation, desert, rock, ice]) expect(reused[index]).toBeCloseTo(.25);
    expect([...reused].reduce((total, weight) => total + weight, 0)).toBeCloseTo(1);
    expect([...blendGroundBiomes(reference, [180, 85])]).toEqual([...reused]);
  });

  it('preserves water at a mixed shore and does not replace actual water with a land fallback', () => {
    const coastal = { width: 2, height: 1, classes: new Uint8Array([water, desert]) };
    const weights = blendGroundBiomes(coastal, [180, 85]);
    expect(weights[water]).toBeCloseTo(.5); expect(weights[desert]).toBeCloseTo(.5);
    expect([...weights].reduce((total, weight) => total + weight, 0)).toBeCloseTo(1);
    const ocean = { width: 1, height: 1, classes: new Uint8Array([water]) };
    const oceanWeights = blendGroundBiomes(ocean, [180, 85], undefined, 'ice');
    expect(oceanWeights[water]).toBe(1); expect(oceanWeights[ice]).toBe(0);
    expect(blendGroundBiomes(undefined, [180, 85], undefined, 'water')[water]).toBe(1);
    const unavailable = { width: 1, height: 1, classes: new Uint8Array([255]) };
    expect(blendGroundBiomes(unavailable, [180, 85], undefined, 'water')[water]).toBe(1);
  });

  it('keeps a one-pixel channel and normalized shore mixtures during sampling in either direction', () => {
    const channel = { width: 3, height: 1, classes: new Uint8Array([vegetation, water, vegetation]) };
    expect(blendGroundBiomes(channel, [180, 85])[water]).toBe(1);
    expect(blendGroundBiomes(channel, [60, 85])[vegetation]).toBe(1);
    expect(blendGroundBiomes(channel, [300, 85])[vegetation]).toBe(1);
    for (const bank of [120, 240]) {
      const weights = blendGroundBiomes(channel, [bank, 85]);
      expect(weights[water]).toBeCloseTo(.5);
      expect(weights[vegetation]).toBeCloseTo(.5);
    }
    const positions = Array.from({ length: 241 }, (_, index) => index + 60);
    const forward = positions.map((x) => [...blendGroundBiomes(channel, [x, 85])]);
    const backward = positions.toReversed().map((x) => [...blendGroundBiomes(channel, [x, 85])]);
    expect(backward.toReversed()).toEqual(forward);
    for (const weights of forward) {
      expect(weights.every((weight) => weight >= 0 && weight <= 1)).toBe(true);
      expect(weights.reduce((total, weight) => total + weight, 0)).toBeCloseTo(1);
    }
  });

  it('preserves a uniform source palette and clamps world edges without inventing neighbors', () => {
    const reference = { width: 2, height: 1, classes: new Uint8Array([desert, ice]) };
    expect(blendGroundBiomes(reference, [-10, 85])[desert]).toBe(1);
    expect(blendGroundBiomes(reference, [370, 85])[ice]).toBe(1);
    const uniform = { width: 2, height: 2, classes: new Uint8Array([dry, dry, dry, dry]) };
    expect(blendGroundBiomes(uniform, [143.328, 98.041])[dry]).toBe(1);
    expect(blendGroundBiomes(undefined, [180, 85])[rock]).toBe(1);
  });
});

describe('continuous illustrative ground fields', () => {
  it('reproduces fields by position and salt, with smooth interpolation across lattice borders', () => {
    expect(groundNoise(10, -20)).toBe(groundNoise(10, -20));
    expect(groundNoise(10, -20, 1)).not.toBe(groundNoise(10, -20));
    for (const point of [[0, 0], [-4.3, 6.8], [133.5, 108.5]] as [number, number][]) {
      expect(groundForestDensity(point)).toBeGreaterThanOrEqual(0);
      expect(groundForestDensity(point)).toBeLessThanOrEqual(1);
    }
    expect(Math.abs(groundSmoothNoise(2 - 1e-6, 3.7) - groundSmoothNoise(2 + 1e-6, 3.7))).toBeLessThan(1e-5);
  });

  it('opens smooth bounded clearings, with a larger influence for a capital', () => {
    expect(cityClearing(city.point, [city])).toBe(1);
    expect(cityClearing([134.5, 108.5], [city])).toBe(0);
    const distances = [0, .03, .05, .08, .10];
    const values = distances.map((distance) => cityClearing([city.point[0] + distance, city.point[1]], [city]));
    for (let index = 1; index < values.length; index++) expect(values[index]).toBeLessThanOrEqual(values[index - 1]);
    expect(cityClearing([133.75, 108.5], [{ ...city, capital: true }])).toBeGreaterThan(0);
    expect(cityClearing([133.75, 108.5], [city])).toBe(0);
    expect(cityClearing([133.9, 108.5], [{ ...city, capital: true }])).toBeCloseTo(0);
    expect(cityClearing(city.point, [])).toBe(0);
  });

  it('uses a cached layout radius to clear the complete footprint before fading outside it', () => {
    const modeled = { ...city, groundRadius: .45 };
    expect(cityClearing([city.point[0] + .44, city.point[1]], [modeled])).toBe(1);
    expect(cityClearing([city.point[0] + .50, city.point[1]], [modeled])).toBeGreaterThan(0);
    expect(cityClearing([city.point[0] + .60, city.point[1]], [modeled])).toBe(0);
    expect(groundTreeCandidates({ minX: 133, maxX: 134, minY: 108, maxY: 109 })
      .every((tree) => [0xa8d88b, 0xb8e098, 0x93c980].includes(tree.tint))).toBe(true);
  });
});

describe('bounded geographic chunk planning', () => {
  it('keeps world origins stable on pan, adapts chunk sizes and prepares the center first', () => {
    const bounds = { minX: 133.1, maxX: 135.9, minY: 108.1, maxY: 110.9 };
    const first = groundChunkPlan(bounds, 128);
    const panned = groundChunkPlan({ ...bounds, minX: 133.2, maxX: 136 }, 128);
    expect(first.length).toBeGreaterThan(0);
    for (const chunk of first) {
      const match = panned.find((other) => other.key === chunk.key);
      if (match) expect(match).toEqual(chunk);
    }
    expect(first.every((chunk) => chunk.size === 1)).toBe(true);
    expect(groundChunkPlan(bounds, 64).every((chunk) => chunk.size === 2)).toBe(true);
    const broad = groundChunkPlan({ minX: 130.1, maxX: 143.9, minY: 108, maxY: 121 }, 128);
    expect(broad.every((chunk) => chunk.size === 4)).toBe(true);
    expect(broad.length).toBeLessThanOrEqual(16);
    const center = [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2];
    const distances = first.map((chunk) => Math.hypot(chunk.x + chunk.size / 2 - center[0], chunk.y + chunk.size / 2 - center[1]));
    expect(distances[0]).toBe(Math.min(...distances));
  });

  it('clamps the world, limits even unexpected large viewports and rejects inactive or invalid requests', () => {
    const chunks = groundChunkPlan({ minX: -10, maxX: 370, minY: -20, maxY: 190 }, 128);
    expect(chunks.length).toBeLessThanOrEqual(16);
    expect(new Set(chunks.map((chunk) => chunk.x)).size).toBeLessThanOrEqual(4);
    expect(new Set(chunks.map((chunk) => chunk.y)).size).toBeLessThanOrEqual(4);
    for (const chunk of chunks) {
      expect(chunk.bounds.minX).toBeGreaterThanOrEqual(0); expect(chunk.bounds.maxX).toBeLessThanOrEqual(360);
      expect(chunk.bounds.minY).toBeGreaterThanOrEqual(-5); expect(chunk.bounds.maxY).toBeLessThanOrEqual(175);
    }
    expect(groundChunkPlan({ minX: 359, maxX: 361, minY: 174, maxY: 176 }, 128, 3).length).toBeLessThanOrEqual(3);
    expect(groundChunkPlan({ minX: 360, maxX: 361, minY: 0, maxY: 1 }, 128)).toEqual([]);
    expect(groundChunkPlan({ minX: 1, maxX: 2, minY: 1, maxY: 2 }, 63)).toEqual([]);
    expect(groundChunkPlan({ minX: NaN, maxX: 2, minY: 1, maxY: 2 }, 128)).toEqual([]);
  });
});

describe('world anchored tree candidates', () => {
  it('has 2500 stable candidates per aligned one-degree chunk, without per-camera repositioning', () => {
    const bounds = { minX: 133, maxX: 134, minY: 108, maxY: 109 };
    const trees = groundTreeCandidates(bounds);
    expect(trees.length).toBe(2500); expect(new Set(trees.map((tree) => tree.key)).size).toBe(2500);
    expect(groundTreeCandidates(bounds)).toEqual(trees);
    const crop = groundTreeCandidates({ ...bounds, minX: 133.2, maxX: 133.8 });
    const byKey = new Map(trees.map((tree) => [tree.key, tree]));
    for (const tree of crop) expect(tree).toEqual(byKey.get(tree.key));
    for (const tree of trees) {
      expect(tree.width).toBeGreaterThanOrEqual(.018); expect(tree.width).toBeLessThan(.023);
      expect(tree.point[0]).toBeGreaterThanOrEqual(133); expect(tree.point[0]).toBeLessThan(134);
      expect(tree.point[1]).toBeGreaterThanOrEqual(108); expect(tree.point[1]).toBeLessThan(109);
      expect(tree.priority).toBeGreaterThanOrEqual(0); expect(tree.priority).toBeLessThan(1);
    }
  });
});
