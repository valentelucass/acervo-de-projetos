import { describe, expect, it } from 'vitest';
import { extendLandPalette, sampleLandPalette } from './terrain-land-palette';
import { groundBiomeKinds } from '../urban/urban-ground-geometry';

describe('art colors below an independent physical mask', () => {
  it('compresses deep green shadows into olive paint without changing the biome or tree field', () => {
    const classes = new Uint8Array([4, 4, 0]);
    const task = extendLandPalette({ width: 3, height: 1, classes,
      bounds: { minX: 130, minY: 100, maxX: 133, maxY: 101 } },
    new Uint8ClampedArray([0, 25, 22, 255, 16, 36, 32, 255, 100, 140, 70, 255]));
    let result = task.next(); while (!result.done) result = task.next();
    const color = [0, 0, 0];
    for (const x of [130.5, 131.5]) {
      expect(sampleLandPalette(undefined, [result.value], [x, 100.5], color)).toBe('rock');
      expect(color[0]).toBeGreaterThan(100); expect(color[1]).toBeGreaterThan(130);
      expect(color[1] - color[0]).toBeGreaterThan(16);
    }
    expect([...classes]).toEqual([4, 4, 0]); expect([...result.value.landClasses]).toEqual([4, 4, 0]);
  });

  it('extends color only and leaves the original blue classes unchanged', () => {
    const classes = new Uint8Array([0, 5, 5, 0]);
    const task = extendLandPalette({ width: 4, height: 1, classes,
      bounds: { minX: 130, minY: 100, maxX: 134, maxY: 101 } },
    new Uint8ClampedArray([50, 100, 40, 255, 10, 62, 102, 255, 10, 62, 102, 255, 70, 120, 60, 255]));
    let result = task.next(); while (!result.done) result = task.next();
    const palette = result.value; const color = [0, 0, 0];
    expect([...classes]).toEqual([0, 5, 5, 0]);
    expect(sampleLandPalette(undefined, [palette], [131.5, 100.5], color)).toBe('vegetation');
    expect(color[0]).toBeGreaterThan(110); expect(color[1]).toBeGreaterThan(130);
    const first = [...color];
    expect(sampleLandPalette(undefined, [palette], [132.5, 100.5], color)).toBe('vegetation');
    expect(color.every((channel, index) => Math.abs(channel - first[index]) <= 12)).toBe(true);
  });

  it('keeps desert and ice colors distinct and uses neutral rock for an all-water art reference', () => {
    for (const biome of ['desert', 'ice', 'water'] as const) {
      const task = extendLandPalette({ width: 1, height: 1, classes: new Uint8Array([groundBiomeKinds.indexOf(biome)]),
        bounds: { minX: 0, minY: -5, maxX: 360, maxY: 175 } }, new Uint8ClampedArray([220, 230, 240, 255]));
      let result = task.next(); while (!result.done) result = task.next();
      const color = [0, 0, 0];
      expect(sampleLandPalette(result.value, [], [180, 85], color)).toBe(biome === 'water' ? 'rock' : biome);
      if (biome === 'desert') {
        expect(color[0]).toBeGreaterThan(color[1]); expect(color[1]).toBeGreaterThan(color[2]);
        expect(Math.min(...color)).toBeGreaterThan(100);
      } else expect(color).toEqual(biome === 'water' ? [125, 132, 114] : [220, 230, 240]);
    }
  });

  it('compresses dark Sahara relief into warm sand without changing desert classes', () => {
    const classes = new Uint8Array([2, 2]);
    const task = extendLandPalette({ width: 2, height: 1, classes,
      bounds: { minX: 195, minY: 59, maxX: 197, maxY: 60 } },
    new Uint8ClampedArray([70, 40, 30, 255, 171, 141, 102, 255]));
    let result = task.next(); while (!result.done) result = task.next();
    const color = [0, 0, 0]; const values: number[][] = [];
    for (const x of [195.5, 196.5]) {
      expect(sampleLandPalette(undefined, [result.value], [x, 59.5], color)).toBe('desert');
      expect(color[0]).toBeGreaterThan(180); expect(color[1]).toBeGreaterThan(155); expect(color[2]).toBeGreaterThan(100);
      expect(color[0]).toBeGreaterThan(color[1]); expect(color[1]).toBeGreaterThan(color[2]);
      values.push([...color]);
    }
    expect(values[0].every((channel, index) => Math.abs(channel - values[1][index]) <= 12)).toBe(true);
    expect([...classes]).toEqual([2, 2]); expect([...result.value.landClasses]).toEqual([2, 2]);
  });
});
