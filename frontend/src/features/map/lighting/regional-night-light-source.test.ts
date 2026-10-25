import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readRegionalNightLightGrid, regionalLightScaleOpacity, sampleNightIntensity } from './regional-night-light-source';
import type { RegionalNightLightGrid } from './regional-night-light-source';

function source(value = 0) {
  return { version: 1, id: 'black-marble-2016-grid', year: 2016, width: 360, height: 180,
    bounds: [-180, -90, 180, 90], rowOrder: 'north-to-south', columnOrder: 'west-to-east',
    encoding: 'uint8', values: Array<number>(360 * 180).fill(value) };
}
function cell(grid: RegionalNightLightGrid, column: number, row: number, value: number): void {
  grid.values[row * grid.width + column] = value;
}

describe('audited historical regional night-light grid', () => {
  it('reads the fixed schema into an independent byte snapshot without applying contrast', () => {
    const input = source(); input.values[0] = 1; input.values[100] = 128;
    input.values[input.values.length - 1] = 255;
    const before = structuredClone(input);
    const grid = readRegionalNightLightGrid(input);
    expect(grid.values).toBeInstanceOf(Uint8Array);
    expect(Array.from(grid.values)).toEqual(input.values);
    expect(grid.bounds).toEqual([-180, -90, 180, 90]); expect(grid.bounds).not.toBe(input.bounds);
    input.values[0] = 255; input.bounds[0] = 0;
    expect(grid.values[0]).toBe(1); expect(grid.bounds[0]).toBe(-180);
    grid.values[100] = 2;
    expect(input.values[100]).toBe(before.values[100]);
  });

  it('samples exact cell centers with north-to-south rows and west-to-east columns', () => {
    const grid = readRegionalNightLightGrid(source());
    for (const [column, row, value] of [[0, 0, 1], [359, 0, 127], [0, 179, 128],
      [359, 179, 255], [133, 108, 181]]) {
      cell(grid, column, row, value);
      expect(sampleNightIntensity(grid, column - 179.5, 89.5 - row)).toBe(value / 255);
    }
    expect(sampleNightIntensity(grid, 20.5, 30.5)).toBe(0);
  });

  it('interpolates four adjacent centers linearly rather than shifting samples to cell corners', () => {
    const grid = readRegionalNightLightGrid(source());
    cell(grid, 100, 50, 0); cell(grid, 101, 50, 100);
    cell(grid, 100, 51, 200); cell(grid, 101, 51, 240);
    expect(sampleNightIntensity(grid, -79, 39.5)).toBeCloseTo(50 / 255, 14);
    expect(sampleNightIntensity(grid, -79.5, 39)).toBeCloseTo(100 / 255, 14);
    expect(sampleNightIntensity(grid, -79, 39)).toBeCloseTo(135 / 255, 14);
    // One quarter east and three quarters south from the north-west center.
    expect(sampleNightIntensity(grid, -79.25, 38.75)).toBeCloseTo(163.75 / 255, 14);
  });

  it('wraps both neighbors across the antimeridian continuously', () => {
    const grid = readRegionalNightLightGrid(source());
    cell(grid, 359, 89, 200); cell(grid, 0, 89, 100);
    for (const longitude of [-540, -180, 180, 540]) {
      expect(sampleNightIntensity(grid, longitude, .5)).toBeCloseTo(150 / 255, 14);
    }
    expect(sampleNightIntensity(grid, 179.5, .5)).toBe(200 / 255);
    expect(sampleNightIntensity(grid, -179.5, .5)).toBe(100 / 255);
    expect(sampleNightIntensity(grid, 180.00001, .5)).toBeCloseTo(sampleNightIntensity(grid, -179.99999, .5), 12);
    expect(Math.abs(sampleNightIntensity(grid, 179.99999, .5)
      - sampleNightIntensity(grid, -179.99999, .5))).toBeLessThan(.00001);
  });

  it('clamps polar latitude to edge centers without wrapping north into south', () => {
    const grid = readRegionalNightLightGrid(source());
    cell(grid, 180, 0, 255); cell(grid, 180, 179, 51);
    for (const latitude of [89.5, 90, 91, 1000, Number.MAX_VALUE]) {
      expect(sampleNightIntensity(grid, .5, latitude)).toBe(1);
    }
    for (const latitude of [-89.5, -90, -91, -1000, -Number.MAX_VALUE]) {
      expect(sampleNightIntensity(grid, .5, latitude)).toBe(.2);
    }
  });

  it('retains longitude periodicity for large finite inputs on a nonconstant field', () => {
    const grid = readRegionalNightLightGrid(source());
    for (let column = 0; column < grid.width; column++) cell(grid, column, 89, column % 256);
    for (const longitude of [2 ** 60, -(2 ** 60), Number.MAX_VALUE, -Number.MAX_VALUE]) {
      expect(sampleNightIntensity(grid, longitude, .5)).toBe(sampleNightIntensity(grid, longitude % 360, .5));
    }
  });

  it('preserves constant fields and finite0..1 samples without mutating the bytes', () => {
    for (const value of [0, 1, 127, 181, 255]) {
      const grid = readRegionalNightLightGrid(source(value));
      const before = grid.values.slice();
      for (const [longitude, latitude] of [[0, 0], [-180, 90], [180, -90], [721.2, -28.9],
        [-99999, 67], [Number.MAX_VALUE, -Number.MAX_VALUE]]) {
        expect(sampleNightIntensity(grid, longitude, latitude)).toBe(value / 255);
      }
      expect(grid.values).toEqual(before);
    }
  });

  it('rejects changed dimensions, orientation, encoding, date, identity and non-exact bounds', () => {
    const valid = source();
    for (const patch of [{ version: 2 }, { id: 'other-grid' }, { year: 2026 }, { width: 180 }, { height: 360 },
      { width: Infinity }, { height: NaN }, { rowOrder: 'south-to-north' }, { columnOrder: 'east-to-west' },
      { encoding: 'float32' }, { bounds: [-180, -85, 180, 85] }, { bounds: [-180, -90, 180, 90, 0] },
      { bounds: [-180, -90, NaN, 90] }, { bounds: new Array(4) }, { values: [] },
      { values: new Uint8Array(64800) }, { values: valid.values.slice(1) }, { values: [...valid.values, 0] }]) {
      expect(() => readRegionalNightLightGrid({ ...valid, ...patch })).toThrow();
    }
    for (const input of [null, undefined, [], 42, 'grid', {}]) expect(() => readRegionalNightLightGrid(input)).toThrow();
  });

  it('rejects sparse arrays and every non-byte sample instead of truncating or filling silently', () => {
    const valid = source();
    const sparse = valid.values.slice(); delete sparse[12345];
    const inherited = valid.values.slice(); delete inherited[12345];
    const prototype = Object.create(Array.prototype) as number[]; prototype[12345] = 1;
    Object.setPrototypeOf(inherited, prototype);
    for (const values of [sparse, inherited, new Array(64800)]) {
      expect(() => readRegionalNightLightGrid({ ...valid, values })).toThrow();
    }
    for (const value of [-1, 256, .5, NaN, Infinity, -Infinity, undefined, null, '128']) {
      const values: unknown[] = valid.values.slice(); values[values.length - 1] = value;
      expect(() => readRegionalNightLightGrid({ ...valid, values })).toThrow();
    }
  });

  it('returns0 for non-finite coordinates or malformed prepared grids', () => {
    const grid = readRegionalNightLightGrid(source(255));
    for (const value of [NaN, Infinity, -Infinity, undefined, null, '0']) {
      expect(sampleNightIntensity(grid, value as number, 0)).toBe(0);
      expect(sampleNightIntensity(grid, 0, value as number)).toBe(0);
    }
    for (const input of [null, {}, { ...grid, width: 359 }, { ...grid, values: [] },
      { ...grid, values: new Uint8Array(1) }, { ...grid, values: new Uint8ClampedArray(64800) },
      { ...grid, bounds: [-180, -85, 180, 85] }]) {
      expect(sampleNightIntensity(input as RegionalNightLightGrid, 0, 0)).toBe(0);
    }
  });

  it('fades macro support independently from houses, with1 through16 and0 from48 onward', () => {
    for (const zoom of [Number.MIN_VALUE, 1, 12, 16]) expect(regionalLightScaleOpacity(zoom)).toBe(1);
    expect(regionalLightScaleOpacity(32)).toBe(.5);
    let previous = 1;
    for (let zoom = 16; zoom <= 48; zoom += .25) {
      const opacity = regionalLightScaleOpacity(zoom);
      expect(opacity).toBeGreaterThanOrEqual(0); expect(opacity).toBeLessThanOrEqual(previous); previous = opacity;
    }
    for (const zoom of [48, 64, 256, Number.MAX_VALUE, 0, -1, NaN, Infinity, -Infinity]) {
      expect(regionalLightScaleOpacity(zoom)).toBe(0);
    }
  });

  it('reads the published audited byte grid without deriving demographic weights', () => {
    const input: unknown = JSON.parse(readFileSync(new URL('../../../../../assets/maps/night-lights/black-marble-2016-grid.json',
      import.meta.url), 'utf8'));
    const grid = readRegionalNightLightGrid(input);
    expect(grid.values).toHaveLength(64800);
    expect(Math.max(...grid.values)).toBe(181);
    expect(grid.values.filter((value) => value > 0)).toHaveLength(7347);
    for (const [longitude, latitude] of [[-46.5, -23.5], [-.5, 51.5], [139.5, 35.5]]) {
      const column = Math.floor(longitude + 180), row = Math.floor(90 - latitude);
      expect(sampleNightIntensity(grid, longitude, latitude)).toBe(grid.values[row * 360 + column] / 255);
    }
  });
});
