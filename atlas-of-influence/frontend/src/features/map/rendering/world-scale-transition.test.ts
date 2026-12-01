import { describe, expect, it } from 'vitest';
import { approachOpacity, cityPriorityOpacity, scaleFade, treeScaleOpacity } from './world-scale-transition';

describe('world scale transitions', () => {
  it('clamps scale fades and moves monotonically through the requested interval', () => {
    expect(scaleFade(0, 64, 96)).toBe(0);
    expect(scaleFade(64, 64, 96)).toBe(0);
    expect(scaleFade(80, 64, 96)).toBe(.5);
    expect(scaleFade(96, 64, 96)).toBe(1);
    expect(scaleFade(400, 64, 96)).toBe(1);
    const values = Array.from({ length: 401 }, (_, zoom) => scaleFade(zoom, 64, 96));
    expect(values.every((value) => value >= 0 && value <= 1)).toBe(true);
    expect(values).toEqual(values.toSorted((a, b) => a - b));
    for (const boundary of [64, 96]) {
      expect(Math.abs(scaleFade(boundary - .0001, 64, 96) - scaleFade(boundary + .0001, 64, 96))).toBeLessThan(.0001);
    }
  });

  it('keeps tree cohorts nested and continuous across old detail thresholds and in both zoom directions', () => {
    for (let zoom = 0; zoom <= 300; zoom++) {
      const sparse = treeScaleOpacity(4, -8, zoom);
      const middle = treeScaleOpacity(2, -6, zoom);
      const dense = treeScaleOpacity(1, -5, zoom);
      expect(sparse).toBe(1);
      expect(dense).toBeLessThanOrEqual(middle);
      expect(middle).toBeLessThanOrEqual(sparse);
    }
    expect(treeScaleOpacity(2, 2, 128)).toBe(.5);
    expect(treeScaleOpacity(1, 1, 240)).toBe(.5);
    for (const [column, row] of [[4, 4], [2, 2], [2, 1], [1, 1]]) {
      for (const boundary of [64, 96, 112, 128, 144, 200, 224, 256]) {
        expect(Math.abs(treeScaleOpacity(column, row, boundary - .0001)
          - treeScaleOpacity(column, row, boundary + .0001))).toBeLessThan(.0001);
      }
      const zooms = [64, 96, 112, 127.99, 128, 128.01, 144, 200, 224, 255.99, 256];
      const outward = zooms.map((zoom) => treeScaleOpacity(column, row, zoom));
      const inward = zooms.toReversed().map((zoom) => treeScaleOpacity(column, row, zoom));
      expect(inward.toReversed()).toEqual(outward);
    }
  });

  it('fades each city priority only after its existing eligibility without reversing earlier detail', () => {
    const ranges = [[24, 32], [48, 60], [96, 112], [144, 160]];
    for (const [priority, [start, end]] of ranges.entries()) {
      expect(cityPriorityOpacity(priority, start - .1)).toBe(0);
      expect(cityPriorityOpacity(priority, start)).toBe(0);
      expect(cityPriorityOpacity(priority, (start + end) / 2)).toBe(.5);
      expect(cityPriorityOpacity(priority, end)).toBe(1);
      expect(cityPriorityOpacity(priority, 300)).toBe(1);
      expect(Math.abs(cityPriorityOpacity(priority, start - .0001)
        - cityPriorityOpacity(priority, start + .0001))).toBeLessThan(.0001);
    }
    for (let zoom = 0; zoom <= 300; zoom++) {
      const values = [0, 1, 2, 3].map((priority) => cityPriorityOpacity(priority, zoom));
      expect(values).toEqual(values.toSorted((a, b) => b - a));
    }
  });

  it('approaches opacity without overshoot and independently of how elapsed time is split', () => {
    const oneStep = approachOpacity(0, 1, .11);
    const halfStep = approachOpacity(0, 1, .055);
    expect(oneStep).toBe(.5);
    expect(approachOpacity(halfStep, 1, .055)).toBeCloseTo(oneStep);
    expect(approachOpacity(1, 0, .11)).toBe(.5);
    expect(approachOpacity(.8, 1, 10)).toBe(1);
    expect(approachOpacity(.2, 0, 10)).toBe(0);
    expect(approachOpacity(.4, .4, 10)).toBe(.4);
    let opacity = 0;
    for (let frame = 0; frame < 20; frame++) {
      const next = approachOpacity(opacity, 1, 1 / 60);
      expect(next).toBeGreaterThanOrEqual(opacity);
      expect(next).toBeLessThanOrEqual(1);
      opacity = next;
    }
    expect(opacity).toBe(1);
    for (let frame = 0; frame < 20; frame++) {
      const next = approachOpacity(opacity, .3, 1 / 60);
      expect(next).toBeLessThanOrEqual(opacity);
      expect(next).toBeGreaterThanOrEqual(.3);
      opacity = next;
    }
    expect(opacity).toBe(.3);
  });

  it('keeps invalid inputs finite and holds time-based fades when no time has elapsed', () => {
    for (const zoom of [NaN, Infinity, -Infinity]) {
      expect(scaleFade(zoom, 64, 96)).toBe(0);
      expect(treeScaleOpacity(4, 4, zoom)).toBe(0);
      expect(cityPriorityOpacity(0, zoom)).toBe(0);
    }
    expect(scaleFade(80, 96, 64)).toBe(0);
    expect(scaleFade(80, 64, 64)).toBe(0);
    expect(treeScaleOpacity(.5, 4, 192)).toBe(0);
    expect(cityPriorityOpacity(4, 192)).toBe(0);
    expect(cityPriorityOpacity(-1, 192)).toBe(0);
    for (const elapsed of [0, -1, NaN, Infinity]) expect(approachOpacity(.4, 1, elapsed)).toBe(.4);
    expect(approachOpacity(-1, 2, .11)).toBe(.5);
    expect(approachOpacity(.4, NaN, .11)).toBe(.4);
    expect(approachOpacity(.4, 1, .11, NaN)).toBe(.4);
    expect(approachOpacity(.4, 1, 0, 0)).toBe(1);
  });
});
