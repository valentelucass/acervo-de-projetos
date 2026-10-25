import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareMap } from '../geography/map-geometry';
import type { Bounds, MapData, PreparedMap } from '../geography/map-geometry';
import type { PreparedPhysicalGeography } from '../geography/physical-geography';
import { preparePhysicalLightCoverage } from './physical-light-mask';

const empty: PreparedMap = { features: [], buckets: new Map() };
const bounds: Bounds = { minX: 170, minY: 80, maxX: 180, maxY: 90 };
function rectangle(code: string, west: number, north: number, east: number, south: number): MapData['features'][number] {
  return { type: 'Feature', properties: { code, name: code }, geometry: { type: 'Polygon', coordinates: [[
    [west - 180, 85 - north], [east - 180, 85 - north], [east - 180, 85 - south],
    [west - 180, 85 - south], [west - 180, 85 - north],
  ]] } };
}
function raster(width: number, height: number, alpha: (x: number, y: number) => number = () => 255) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rgba[(y * width + x) * 4 + 3] = alpha(x, y);
  return rgba;
}
function canvas(pixels: Uint8ClampedArray) {
  const context = { beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(),
    setTransform: vi.fn(), fill: vi.fn(), getImageData: vi.fn(() => ({ data: pixels })),
    globalCompositeOperation: 'source-over', fillStyle: '' };
  const element = { width: 0, height: 0, getContext: vi.fn(() => context) };
  const create = vi.fn(() => element);
  vi.stubGlobal('document', { createElement: create });
  return { context, element, create };
}
function complete<T>(iterator: Generator<void, T>): T {
  let step = iterator.next();
  while (!step.done) step = iterator.next();
  return step.value;
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('physical light coverage contract', () => {
  it('rejects invalid, oversized and degenerate requests before allocating a canvas', () => {
    const { create } = canvas(new Uint8ClampedArray());
    const physical = { land: empty, lakes: empty };
    for (const invalid of [{ ...bounds, minX: Number.NaN }, { ...bounds, maxY: Infinity },
      { ...bounds, maxX: bounds.minX }, { ...bounds, maxY: bounds.minY - 1 },
      { ...bounds, maxX: bounds.minX + 33 }, { ...bounds, maxY: bounds.minY + 33 },
      { ...bounds, minX: -361, maxX: -360 }, { ...bounds, minX: 720, maxX: 721 },
      { ...bounds, minY: -38, maxY: -37 }, { ...bounds, minY: 207, maxY: 208 }]) {
      expect(() => complete(preparePhysicalLightCoverage(physical, invalid))).toThrow(RangeError);
    }
    for (const [width, height] of [[0, 4], [4, -1], [257, 4], [4, 257], [2.5, 4], [NaN, 4], [4, Infinity]]) {
      expect(() => complete(preparePhysicalLightCoverage(physical, bounds, width, height))).toThrow(RangeError);
    }
    expect(create).not.toHaveBeenCalled();
  });

  it('returns binary R8 coverage only when the whole3×3 neighborhood is opaque, with a zero border', () => {
    canvas(raster(7, 7, (x, y) => x === 3 && y === 3 ? 0 : 255));
    const result = complete(preparePhysicalLightCoverage({ land: empty, lakes: empty }, bounds, 7, 7));
    expect(result.coverage).toHaveLength(49);
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
      const nearWater = Math.abs(x - 3) <= 1 && Math.abs(y - 3) <= 1;
      expect(result.coverage[y * 7 + x]).toBe(x === 0 || y === 0 || x === 6 || y === 6 || nearWater ? 0 : 255);
    }
  });

  it('rejects a coastal texel even at alpha254 and does not interpret RGB as physical data', () => {
    const pixels = raster(7, 7, (x, y) => x === 3 && y === 3 ? 254 : 255);
    // Opaque black is land here; decorated blue/green channels are never sampled.
    canvas(pixels);
    const result = complete(preparePhysicalLightCoverage({ land: empty, lakes: empty }, bounds, 7, 7));
    expect(result.coverage[2 * 7 + 2]).toBe(0);
    expect(result.coverage[1 * 7 + 1]).toBe(255);
    expect(new Set(result.coverage)).toEqual(new Set([0, 255]));
  });

  it('uses bounded dimensions and defaults and snapshots bounds before the first yield', () => {
    const { element } = canvas(raster(256, 256));
    const supplied = { ...bounds };
    const job = preparePhysicalLightCoverage({ land: empty, lakes: empty }, supplied);
    expect(job.next().done).toBe(false);
    supplied.minX = -99;
    const result = complete(job);
    expect(element.width).toBe(256); expect(element.height).toBe(256);
    expect(result).toMatchObject({ bounds, width: 256, height: 256 });
    expect(result.bounds).not.toBe(supplied);
    for (const size of [1, 2]) {
      canvas(raster(size, size));
      const tiny = complete(preparePhysicalLightCoverage({ land: empty, lakes: empty }, bounds, size, size));
      expect([...tiny.coverage]).toEqual(Array(size * size).fill(0));
    }
  });

  it('culls physical polygon bounds, preserves source rings and subtracts lakes with evenodd holes', () => {
    const land = rectangle('land', 169, 79, 181, 91);
    const lake = rectangle('lake', 173, 83, 177, 87);
    if (lake.geometry.type === 'Polygon') lake.geometry.coordinates.push(rectangle('island', 174, 84, 176, 86).geometry.coordinates[0] as [number, number][]);
    const data: MapData = { type: 'FeatureCollection', features: [land, rectangle('far', 20, 20, 21, 21)] };
    const physical: PreparedPhysicalGeography = { land: prepareMap(data), lakes: prepareMap({ type: 'FeatureCollection', features: [lake] }) };
    const before = JSON.stringify([...physical.land.features, ...physical.lakes.features].map((feature) => feature.polygons.map((polygon) => polygon.rings)));
    const { context } = canvas(raster(8, 8));
    const operations: string[] = [];
    context.fill.mockImplementation(() => { operations.push(context.globalCompositeOperation); });
    complete(preparePhysicalLightCoverage(physical, bounds, 8, 8));
    expect(operations).toEqual(['source-over', 'destination-out']);
    expect(context.fill.mock.calls).toEqual([['nonzero'], ['evenodd']]);
    expect(context.moveTo).toHaveBeenCalledTimes(3); // land outer, lake outer, real island ring
    expect(JSON.stringify([...physical.land.features, ...physical.lakes.features].map((feature) => feature.polygons.map((polygon) => polygon.rings)))).toBe(before);
  });

  it('wraps footprints crossing either seam by translating source copies, never source vertices', () => {
    const physical = { land: prepareMap({ type: 'FeatureCollection', features: [
      rectangle('west', 0, 82, 2, 88), rectangle('east', 358, 82, 360, 88),
    ] }), lakes: empty };
    for (const origin of [-2, 358]) {
      const { context } = canvas(raster(8, 8));
      const supplied = { minX: origin, maxX: origin + 4, minY: 82, maxY: 88 };
      const result = complete(preparePhysicalLightCoverage(physical, supplied, 8, 8));
      expect(result.bounds).toEqual(supplied);
      expect(context.fill).toHaveBeenCalledExactlyOnceWith('nonzero');
      expect(context.setTransform.mock.calls.map((call) => call[4])).toEqual([-716, 4]);
    }
  });

  it('unites neighboring countries and normalizes holes/islands in one fill without mutating source rings', () => {
    const west = rectangle('west', 169, 79, 175, 91);
    const east = rectangle('east', 175, 79, 181, 91);
    // Both countries touch inside a fractional texel, and one source winds backwards.
    if (east.geometry.type === 'Polygon') east.geometry.coordinates[0].reverse();
    const physical = { land: prepareMap({ type: 'FeatureCollection', features: [west, east] }), lakes: empty };
    const before = JSON.stringify(physical.land.features.map((feature) => feature.polygons.map((polygon) => polygon.rings)));
    const { context } = canvas(raster(17, 17));
    const rings: number[][] = []; let current: number[] = [];
    context.moveTo.mockImplementation((...coordinate: number[]) => { current = coordinate; rings.push(current); });
    context.lineTo.mockImplementation((...coordinate: number[]) => { current.push(...coordinate); });
    complete(preparePhysicalLightCoverage(physical, bounds, 17, 17));
    expect(context.beginPath).toHaveBeenCalledOnce();
    expect(context.fill).toHaveBeenCalledExactlyOnceWith('nonzero');
    expect(rings).toHaveLength(2);
    for (const ring of rings) {
      let area = 0;
      for (let end = 0, start = ring.length - 2; end < ring.length; start = end, end += 2) area += ring[start] * ring[end + 1] - ring[end] * ring[start + 1];
      expect(area).toBeGreaterThan(0);
    }
    expect(JSON.stringify(physical.land.features.map((feature) => feature.polygons.map((polygon) => polygon.rings)))).toBe(before);
  });

  it('yields during long source paths and never publishes a partial coverage on cancellation', () => {
    const ring = Array.from({ length: 1025 }, (_, index): [number, number] => {
      const angle = index / 1024 * Math.PI * 2; return [-5 + Math.cos(angle), Math.sin(angle)];
    });
    ring[ring.length - 1] = [...ring[0]];
    const physical = { land: prepareMap({ type: 'FeatureCollection', features: [{ type: 'Feature',
      properties: { code: 'many', name: 'many' }, geometry: { type: 'Polygon', coordinates: [ring] } }] }), lakes: empty };
    const { context } = canvas(raster(32, 32));
    const job = preparePhysicalLightCoverage(physical, bounds, 32, 32);
    expect(job.next()).toEqual({ value: undefined, done: false });
    expect(context.fill).not.toHaveBeenCalled();
    expect(context.getImageData).not.toHaveBeenCalled();
    job.return(undefined as never);
    expect(job.next()).toEqual({ value: undefined, done: true });
    expect(context.getImageData).not.toHaveBeenCalled();
  });
});
