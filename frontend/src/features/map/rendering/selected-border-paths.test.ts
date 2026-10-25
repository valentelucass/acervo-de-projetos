import { describe, expect, it } from 'vitest';
import { dashSelectedBorderRing, simplifySelectedBorderRing } from './selected-border-paths';

describe('display-only selected boundary paths', () => {
  it('keeps a closed outline and removes only subpixel deviations without mutating the source', () => {
    const ring = Object.freeze([0, 0, 1, .01, 2, 0, 2, 2, 0, 2, 0, 0]);
    expect(simplifySelectedBorderRing(ring, 10, .5)).toEqual([0, 0, 2, 0, 2, 2, 0, 2, 0, 0]);
    expect(simplifySelectedBorderRing(ring, 100, .5)).toEqual(ring);
    expect(simplifySelectedBorderRing(ring, 10, 0)).toEqual(ring);
    expect(ring[3]).toBe(.01);
  });
  it('preserves small islands and does not close an open input or bridge separated parts', () => {
    const island = [0, 0, .01, 0, .01, .01, 0, .01, 0, 0];
    expect(simplifySelectedBorderRing(island, 1, 100)).toEqual(island);
    const open = [0, 0, 1, 0, 1, 1, 0, 1];
    expect(simplifySelectedBorderRing(open, 1, .5)).toEqual(open);
    expect(dashSelectedBorderRing([359, 0, 360, 0], 10, 5, 5)).toEqual([[359, 0, 359.5, 0]]);
  });
  it('preserves dash phase through vertices and does not add a closing chord', () => {
    expect(dashSelectedBorderRing([0, 0, 3, 0, 3, 7], 1, 5, 5))
      .toEqual([[0, 0, 3, 0, 3, 2]]);
    expect(dashSelectedBorderRing([0, 0, 20, 0], 1, 5, 5))
      .toEqual([[0, 0, 5, 0], [10, 0, 15, 0]]);
  });
  it('clips emission without resetting phase after invisible distances', () => {
    const bounds = { minX: 12, maxX: 27, minY: -1, maxY: 1 };
    expect(dashSelectedBorderRing([0, 0, 100, 0], 1, 5, 5, bounds))
      .toEqual([[12, 0, 15, 0], [20, 0, 25, 0]]);
    const huge = dashSelectedBorderRing([-1000000, 0, 1000000, 0], 256, 10, 5,
      { minX: 0, maxX: 1, minY: -1, maxY: 1 });
    expect(huge.length).toBeLessThan(20);
    expect(huge.every(run => run.every(Number.isFinite))).toBe(true);
  });
  it('keeps logical dash length independent of zoom and rejects invalid geometry/materials', () => {
    for (const scale of [1, 4, 64, 256]) {
      const run = dashSelectedBorderRing([0, 0, 100, 0], scale, 10, 5)[0];
      expect((run[2] - run[0]) * scale).toBeCloseTo(10, 9);
    }
    expect(dashSelectedBorderRing([0, 0, NaN, 1], 1, 5, 5)).toEqual([]);
    expect(dashSelectedBorderRing([0, 0, 10, 0], 0, 5, 5)).toEqual([]);
    expect(dashSelectedBorderRing([0, 0, 10, 0], 1, 0, 5)).toEqual([]);
  });
});
