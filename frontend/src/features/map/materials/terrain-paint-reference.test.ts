import { describe, expect, it } from 'vitest';
import { sampleTerrainPaint } from './terrain-paint-reference';
import type { TerrainPaintReference } from './terrain-paint-reference';
import { groundBiomeKinds } from '../urban/urban-ground-geometry';
import type { GroundBiome, GroundBiomeReference } from '../urban/urban-ground-geometry';

function raster(width: number, height: number, classes: GroundBiome[]): GroundBiomeReference {
  return { width, height, classes: new Uint8Array(classes.map((biome) => groundBiomeKinds.indexOf(biome))) };
}
function tile(width: number, height: number, classes: GroundBiome[], bounds = { minX: 130, minY: 100, maxX: 134, maxY: 104 }): TerrainPaintReference {
  return { ...raster(width, height, classes), bounds };
}

describe('sampling the original terrain paint', () => {
  it('preserves a one-pixel blue channel inside land without borrowing the neighboring class', () => {
    const base = raster(1, 1, ['vegetation']);
    const channel = tile(4, 4, Array.from({ length: 16 }, (_, index) => index % 4 === 1 ? 'water' : 'vegetation'));
    for (const y of [100, 100.5, 102.5, 104]) {
      expect(sampleTerrainPaint(base, [channel], [130.999, y])).toBe('vegetation');
      expect(sampleTerrainPaint(base, [channel], [131, y])).toBe('water');
      expect(sampleTerrainPaint(base, [channel], [131.999, y])).toBe('water');
      expect(sampleTerrainPaint(base, [channel], [132, y])).toBe('vegetation');
    }
  });

  it('uses the highest pixels-per-degree source containing the point, independent of list order', () => {
    const base = raster(1, 1, ['ice']);
    // The larger image covers more degrees and has lower local resolution.
    const broad = tile(4, 4, Array(16).fill('desert'), { minX: 128, minY: 98, maxX: 136, maxY: 106 });
    const local = tile(2, 2, ['water', 'vegetation', 'dry', 'rock'],
      { minX: 131, minY: 101, maxX: 133, maxY: 103 });
    for (const sources of [[broad, local], [local, broad]]) {
      expect(sampleTerrainPaint(base, sources, [131.5, 101.5])).toBe('water');
      expect(sampleTerrainPaint(base, sources, [132.5, 102.5])).toBe('rock');
      expect(sampleTerrainPaint(base, sources, [129, 99])).toBe('desert');
      expect(sampleTerrainPaint(base, sources, [137, 99])).toBe('ice');
    }
  });

  it('uses only the coarse class when the detail cache is cold, and recovers it after eviction', () => {
    const base = raster(2, 1, ['desert', 'ice']);
    const detailedWater = tile(1, 1, ['water']);
    const point: [number, number] = [131.5, 101.5];
    expect(sampleTerrainPaint(base, [], point)).toBe('desert');
    expect(sampleTerrainPaint(base, [detailedWater], point)).toBe('water');
    expect(sampleTerrainPaint(base, [], point)).toBe('desert');
    expect(sampleTerrainPaint(undefined, [], point)).toBe('rock');
  });

  it('preserves base water, desert and ice at inclusive world edges', () => {
    const base = raster(2, 2, ['ice', 'ice', 'water', 'desert']);
    expect(sampleTerrainPaint(base, [], [0, -5])).toBe('ice');
    expect(sampleTerrainPaint(base, [], [360, -5])).toBe('ice');
    expect(sampleTerrainPaint(base, [], [0, 175])).toBe('water');
    expect(sampleTerrainPaint(base, [], [360, 175])).toBe('desert');
    const polarTile = tile(1, 1, ['ice'], { minX: 359, minY: 174, maxX: 360, maxY: 175 });
    expect(sampleTerrainPaint(base, [polarTile], [360, 175])).toBe('ice');
  });

  it('returns rock for invalid positions or class indices and ignores malformed references', () => {
    const base = raster(1, 1, ['desert']);
    for (const point of [[NaN, 85], [180, Infinity], [-.001, 85], [360.001, 85], [180, -5.001], [180, 175.001]]) {
      expect(sampleTerrainPaint(base, [], point as [number, number])).toBe('rock');
    }
    const malformed = [
      { ...tile(1, 1, ['water']), width: 0 },
      { ...tile(1, 1, ['water']), height: 1.5 },
      { ...tile(1, 1, ['water']), classes: new Uint8Array(0) },
      tile(1, 1, ['water'], { minX: NaN, minY: 100, maxX: 134, maxY: 104 }),
      tile(1, 1, ['water'], { minX: 130, minY: 100, maxX: 130, maxY: 104 }),
    ];
    expect(sampleTerrainPaint(base, malformed, [131, 101])).toBe('desert');
    expect(sampleTerrainPaint({ ...base, width: 0 }, [], [131, 101])).toBe('rock');
    const unknown = { ...tile(1, 1, ['water']), classes: new Uint8Array([255]) };
    expect(sampleTerrainPaint(base, [unknown], [131, 101])).toBe('rock');
  });
});
