import { describe, expect, it } from 'vitest';
import type { Bounds } from '../geography/map-geometry';
import { maximumVisibleNightStreetSegments, nightStreetBounds, nightStreetScreenWidth,
  selectNightStreetSegments } from './city-street-light-geometry';
import type { StreetLightSegment } from './city-street-light-geometry';

const view: Bounds = { minX: 133, minY: 108, maxX: 134, maxY: 109 };
const road: StreetLightSegment = { id: 'BRA:Santos:drawn-road:0',
  a: [133.2, 108.3], b: [133.7, 108.8], width: .001, opacity: .8, priority: 2 };

describe('rendered night street footprint', () => {
  it('shares a legible 1.5–2.5 pixel solid stroke between rendering and culling', () => {
    expect(nightStreetScreenWidth(road, 100)).toBe(1.5);
    expect(nightStreetScreenWidth(road, 1000)).toBe(2);
    expect(nightStreetScreenWidth(road, 1500)).toBe(2.5);
    expect(nightStreetScreenWidth(road, 10000)).toBe(2.5);
    expect(nightStreetScreenWidth(road, Number.MAX_VALUE)).toBe(2.5);
    for (const scale of [100, 1500, 10000]) {
      const bounds = nightStreetBounds(road, scale);
      const radius = nightStreetScreenWidth(road, scale) / scale / 2;
      expect(bounds.minX).toBeCloseTo(road.a[0] - radius, 12);
      expect(bounds.minY).toBeCloseTo(road.a[1] - radius, 12);
      expect(bounds.maxX).toBeCloseTo(road.b[0] + radius, 12);
      expect(bounds.maxY).toBeCloseTo(road.b[1] + radius, 12);
    }
    expect(nightStreetBounds({ ...road, a: road.b, b: road.a }, 1000))
      .toEqual(nightStreetBounds(road, 1000));
  });

  it('includes a road crossing the viewport with both endpoints outside it', () => {
    const crossing: StreetLightSegment = { ...road, a: [132, 108.5], b: [135, 108.5] };
    expect(selectNightStreetSegments([crossing], view, 1000)).toEqual([crossing]);
  });

  it('admits the stroke edge but rejects a stroke beyond its actual capped radius', () => {
    const edge: StreetLightSegment = { ...road, width: .02,
      a: [view.minX - .0012, 108.2], b: [view.minX - .0012, 108.8] };
    expect(selectNightStreetSegments([edge], view, 1000)).toEqual([edge]);
    const outside: StreetLightSegment = { ...edge, id: 'outside',
      a: [view.minX - .0013, 108.2], b: [view.minX - .0013, 108.8] };
    expect(selectNightStreetSegments([outside], view, 1000)).toEqual([]);
    const floor: StreetLightSegment = { ...road,
      a: [view.minX - .0074, 108.2], b: [view.minX - .0074, 108.8] };
    expect(selectNightStreetSegments([floor], view, 100)).toEqual([floor]);
    expect(selectNightStreetSegments([floor], view, 1000)).toEqual([]);
  });
});

describe('bounded night street selection', () => {
  it('culls before the physical cap, so offscreen priority cannot starve an interior road', () => {
    const offscreen = Array.from({ length: 192 }, (_, index): StreetLightSegment => ({
      ...road, id: `outside:${index}`, priority: 0, width: .02,
      a: [view.minX - .0013, 108.2], b: [view.minX - .0013, 108.8],
    }));
    const interior = { ...road, priority: 3 };
    expect(selectNightStreetSegments([...offscreen, interior], view, 1000)).toEqual([interior]);
    expect(selectNightStreetSegments([interior, ...offscreen.toReversed()], view, 1000)).toEqual([interior]);
  });

  it('bounds physical entries and ranks independently of source order, camera and warm return', () => {
    const roads = Array.from({ length: 288 }, (_, index): StreetLightSegment => ({ ...road,
      id: `existing-road:${index}`, priority: index < 10 ? 0 : 3,
      a: [133.2 + (index % 40) / 100, 108.2], b: [133.2 + (index % 40) / 100, 108.8],
    }));
    const selected = selectNightStreetSegments(roads, view, 1000);
    expect(selected).toHaveLength(maximumVisibleNightStreetSegments);
    expect(selected.filter((entry) => entry.priority === 0)).toHaveLength(10);
    expect(selectNightStreetSegments(roads.toReversed(), view, 1000)).toEqual(selected);
    expect(selectNightStreetSegments(roads, { ...view, minX: 133.1, maxX: 134.1 }, 2000)).toEqual(selected);
    expect(selectNightStreetSegments(roads, { minX: 0, minY: 0, maxX: 1, maxY: 1 }, 1000)).toEqual([]);
    expect(selectNightStreetSegments(roads, view, 1000, 1000)).toEqual(selected);
    expect(selectNightStreetSegments(roads, view, 1000, 3.9)).toEqual(selected.slice(0, 3));
  });

  it('deduplicates canonical geometry before culling and returns detached endpoints', () => {
    const earlier: StreetLightSegment = { ...road, a: [132, 108.3], b: [132.5, 108.8] };
    expect(selectNightStreetSegments([road, earlier], view, 1000)).toEqual([]);
    expect(selectNightStreetSegments([earlier, road], view, 1000)).toEqual([]);
    const result = selectNightStreetSegments([road, road], view, 1000);
    expect(result).toEqual([road]);
    result[0].a[0] = 0; result[0].b[1] = 0; result[0].opacity = 0;
    expect(road.a).toEqual([133.2, 108.3]); expect(road.b).toEqual([133.7, 108.8]);
    expect(road.opacity).toBe(.8);
    expect(selectNightStreetSegments([road], view, 1000)).toEqual([road]);
  });

  it('rejects malformed geometry, sparse endpoints, invisible sources and nonfinite values', () => {
    const patches = [{ id: '' }, { id: ' ' }, { id: 'x'.repeat(4097) },
      { a: [NaN, 108] }, { b: [134, Infinity] }, { a: new Array(2) },
      { b: [133, ,] }, { a: [133] }, { a: [-.01, 108] }, { a: [360.01, 108] },
      { a: [133, -5.01] }, { b: [134, 175.01] }, { b: road.a },
      { width: 0 }, { width: -.01 }, { width: .02001 }, { width: NaN }, { width: Infinity },
      { opacity: 0 }, { opacity: -1 }, { opacity: 1.01 }, { opacity: NaN },
      { priority: -1 }, { priority: Infinity }, { priority: NaN }];
    for (const patch of patches) {
      const invalid = { ...road, ...patch } as StreetLightSegment;
      expect(nightStreetScreenWidth(invalid, 1000)).toBe(0);
      expect(() => nightStreetBounds(invalid, 1000)).toThrow(RangeError);
      expect(selectNightStreetSegments([invalid, road], view, 1000)).toEqual([road]);
    }
    expect(nightStreetScreenWidth({ ...road, id: 'x'.repeat(4096), width: .02, opacity: 1 }, 1000)).toBe(2.5);
    expect(nightStreetScreenWidth({ ...road, a: [0, -5], b: [360, 175] }, 1000)).toBeGreaterThan(0);
    expect(selectNightStreetSegments([undefined, null, road] as unknown as StreetLightSegment[], view, 1000)).toEqual([road]);
  });

  it('fails closed for invalid viewport, scale and budgets without keeping stale selection', () => {
    for (const scale of [0, -1, NaN, Infinity, -Infinity]) {
      expect(nightStreetScreenWidth(road, scale)).toBe(0);
      expect(() => nightStreetBounds(road, scale)).toThrow(RangeError);
      expect(selectNightStreetSegments([road], view, scale)).toEqual([]);
    }
    for (const limit of [0, -.1, .9, NaN, Infinity]) {
      expect(selectNightStreetSegments([road], view, 1000, limit)).toEqual([]);
    }
    for (const bounds of [{ ...view, minX: NaN }, { ...view, maxY: Infinity },
      { ...view, minX: view.maxX }, { ...view, minY: view.maxY + 1 }]) {
      expect(selectNightStreetSegments([road], bounds, 1000)).toEqual([]);
    }
    expect(() => nightStreetBounds(road, Number.MIN_VALUE)).toThrow(RangeError);
    expect(selectNightStreetSegments([road], view, Number.MIN_VALUE)).toEqual([]);
    expect(selectNightStreetSegments([], view, 1000)).toEqual([]);
    expect(selectNightStreetSegments([road], view, 1000)).toEqual([road]);
  });
});
