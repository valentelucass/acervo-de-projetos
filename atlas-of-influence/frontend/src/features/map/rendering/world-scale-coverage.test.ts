import { describe, expect, it } from 'vitest';
import type { Bounds } from '../geography/map-geometry';
import { coversWorldBounds } from './world-scale-coverage';

function bounds(minX: number, minY: number, maxX: number, maxY: number): Bounds {
  return { minX, minY, maxX, maxY };
}

const viewport = bounds(0, 0, 2, 2);
const chunks = [bounds(0, 0, 1, 1), bounds(1, 0, 2, 1), bounds(0, 1, 1, 2), bounds(1, 1, 2, 2)];

describe('exact ready terrain coverage', () => {
  it('rejects diagonal chunks and a central hole even when their bounding box covers the viewport', () => {
    expect(coversWorldBounds([chunks[0], chunks[3]], viewport)).toBe(false);
    const ring = [bounds(0, 0, 2, .5), bounds(0, 1.5, 2, 2), bounds(0, .5, .5, 1.5), bounds(1.5, .5, 2, 1.5)];
    expect(coversWorldBounds(ring, viewport)).toBe(false);
  });

  it('accepts four adjacent chunks without seams, independent of order or mutable inputs', () => {
    const immutable = Object.freeze(chunks.map((chunk) => Object.freeze({ ...chunk })));
    expect(coversWorldBounds(immutable, viewport)).toBe(true);
    expect(coversWorldBounds([...immutable].reverse(), viewport)).toBe(true);
  });

  it('clips to the requested area and merges overlaps without counting their area twice', () => {
    const overlapping = [bounds(-1, -1, 1.25, 3), bounds(.75, -1, 3, 3)];
    expect(coversWorldBounds(overlapping, viewport)).toBe(true);
    expect(coversWorldBounds([bounds(-1, -1, 3, 3)], viewport)).toBe(true);
    expect(coversWorldBounds([chunks[0]], bounds(.25, .25, .75, .75))).toBe(true);
    expect(coversWorldBounds([viewport], bounds(1, 1, 3, 3))).toBe(false);
  });

  it('stays incomplete while chunks are pending or cancelled and becomes complete only after the last commit', () => {
    for (let ready = 0; ready < chunks.length; ready++) {
      expect(coversWorldBounds(chunks.slice(0, ready), viewport)).toBe(false);
    }
    expect(coversWorldBounds(chunks, viewport)).toBe(true);
    expect(coversWorldBounds(chunks.slice(1), viewport)).toBe(false);
  });

  it('does not hide positive gaps behind tolerances or treat touching outer edges as covered area', () => {
    expect(coversWorldBounds([bounds(0, 0, 1, 2), bounds(1 + Number.EPSILON, 0, 2, 2)], viewport)).toBe(false);
    expect(coversWorldBounds([bounds(0, 0, 2, 1), bounds(0, 1 + Number.EPSILON, 2, 2)], viewport)).toBe(false);
    expect(coversWorldBounds([bounds(-1, 0, 0, 2), bounds(2, 0, 3, 2)], viewport)).toBe(false);
  });

  it('covers a full sixteen-chunk plan but rejects a duplicated chunk replacing a missing one', () => {
    const plan = Array.from({ length: 16 }, (_, index) => {
      const x = index % 4; const y = Math.floor(index / 4);
      return bounds(x, y, x + 1, y + 1);
    });
    expect(coversWorldBounds(plan, bounds(0, 0, 4, 4))).toBe(true);
    expect(coversWorldBounds([...plan.slice(0, -1), plan[0]], bounds(0, 0, 4, 4))).toBe(false);
  });

  it('rejects empty, non-finite, reversed or zero-area bounds', () => {
    expect(coversWorldBounds([], viewport)).toBe(false);
    for (const invalid of [bounds(NaN, 0, 2, 2), bounds(0, 0, Infinity, 2),
      bounds(2, 0, 0, 2), bounds(0, 0, 2, 0), bounds(0, 0, 0, 2)]) {
      expect(coversWorldBounds([invalid], viewport)).toBe(false);
      expect(coversWorldBounds([viewport, invalid], viewport)).toBe(false);
      expect(coversWorldBounds([viewport], invalid)).toBe(false);
    }
  });
});
