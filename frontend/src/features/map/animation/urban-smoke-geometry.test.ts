import { describe, expect, it } from 'vitest';
import { maximumUrbanSmokePuffs, selectUrbanSmokeAnchors, urbanSmokeDelta, urbanSmokePuff,
  urbanSmokePuffsPerEmitter } from './urban-smoke-geometry';
import type { UrbanSmokeAnchor } from './urban-smoke-geometry';

const chimney: UrbanSmokeAnchor = { id: 'BRA:factory:4', point: [133.7, 108.5], width: .023 };

describe('bounded world-space chimney smoke', () => {
  it('admits at most six unique valid visible chimneys in caller priority order', () => {
    const anchors: UrbanSmokeAnchor[] = Array.from({ length: 20 }, (_, index) => ({ ...chimney, id: `industry:${index}` }));
    const selected = selectUrbanSmokeAnchors([{ ...chimney, point: [NaN, 0] },
      { ...chimney, width: Infinity }, { ...chimney, width: -1 }, anchors[0], ...anchors]);
    expect(selected.map((anchor) => anchor.id)).toEqual(anchors.slice(0, 6).map((anchor) => anchor.id));
    expect(selected.length * urbanSmokePuffsPerEmitter).toBeLessThanOrEqual(maximumUrbanSmokePuffs);
    selected[0].point[0] = 0;
    expect(anchors[0].point).toEqual(chimney.point);
  });

  it('keeps all puffs small, finite and near their geographic chimney over a full cycle', () => {
    const positions = [];
    for (let time = 0; time < 13; time += .1) for (let index = 0; index < urbanSmokePuffsPerEmitter; index++) {
      const state = urbanSmokePuff(chimney, index, time)!;
      positions.push(state.point);
      expect(state.point.every(Number.isFinite)).toBe(true);
      expect(Math.abs(state.point[0] - chimney.point[0])).toBeLessThanOrEqual(chimney.width * .45);
      expect(state.point[1]).toBeLessThanOrEqual(chimney.point[1]);
      expect(state.point[1]).toBeGreaterThanOrEqual(chimney.point[1] - chimney.width * .65);
      expect(state.width).toBeGreaterThan(0); expect(state.width).toBeLessThan(chimney.width * .22);
      expect(state.alpha).toBeGreaterThanOrEqual(0); expect(state.alpha).toBeLessThanOrEqual(.42);
    }
    expect(new Set(positions.map((point) => point.join(','))).size).toBeGreaterThan(100);
  });

  it('preserves identity motion across reorder and has no camera-dependent state', () => {
    const first = urbanSmokePuff(chimney, 1, 4)!;
    const other = { ...chimney, id: 'another-industry', point: [15, 20] as [number, number] };
    selectUrbanSmokeAnchors([other, chimney]); urbanSmokePuff(other, 1, 40);
    expect(urbanSmokePuff({ ...chimney, point: [...chimney.point] }, 1, 4)).toEqual(first);
    const offset = { ...chimney, point: [chimney.point[0] + 1, chimney.point[1] - 2] as [number, number] };
    const translated = urbanSmokePuff(offset, 1, 4)!;
    expect(translated.point[0] - first.point[0]).toBeCloseTo(1);
    expect(translated.point[1] - first.point[1]).toBeCloseTo(-2);
    expect(translated.width).toBe(first.width); expect(translated.alpha).toBe(first.alpha);
  });

  it('rejects invalid anchors and indices, normalizes invalid time and caps resumed frame deltas', () => {
    expect(urbanSmokePuff({ ...chimney, width: NaN }, 0, 1)).toBeUndefined();
    expect(urbanSmokePuff(chimney, 3, 1)).toBeUndefined();
    expect(urbanSmokePuff(chimney, 0, Infinity)).toEqual(urbanSmokePuff(chimney, 0, 0));
    expect(urbanSmokePuff(chimney, 0, -50)).toEqual(urbanSmokePuff(chimney, 0, 0));
    expect(urbanSmokeDelta(Infinity)).toBe(0); expect(urbanSmokeDelta(NaN)).toBe(0);
    expect(urbanSmokeDelta(-1)).toBe(0); expect(urbanSmokeDelta(80)).toBe(.05);
    expect(urbanSmokeDelta(.025)).toBe(.025);
  });
});
