import { describe, expect, it } from 'vitest';
import { buildingLightAnchors, cityLightNightAmount, cityLightScreenWidth, maximumVisibleCityLights, visibleCityLights } from './city-light-geometry';
import type { CityLightAnchor, CityLightStructure } from './city-light-geometry';

const structure: CityLightStructure = { id: 'BRA:roof:133.7:108.5', point: [133.7, 108.5],
  kind: 'houses', width: .016, height: .014, opacity: .75, priority: 2 };
const bounds = { minX: 133, minY: 108, maxX: 134, maxY: 109 };
const anchor: CityLightAnchor = { id: 'stable-window', point: [133.5, 108.5],
  width: .001, kind: 'window', opacity: .8, priority: 2 };

describe('decorative lights attached to rendered structures', () => {
  it('keeps each facade small and bounded, with distinct identities and no extra structures', () => {
    const caps = { houses: 2, towers: 3, industry: 2, port: 3 };
    for (const kind of Object.keys(caps) as CityLightStructure['kind'][]) {
      const source = { ...structure, kind };
      const lights = buildingLightAnchors(source);
      expect(lights.length).toBeGreaterThan(0);
      expect(lights.length).toBeLessThanOrEqual(caps[kind]);
      expect(new Set(lights.map((light) => light.id)).size).toBe(lights.length);
      for (const light of lights) {
        expect(light.point.every(Number.isFinite)).toBe(true);
        expect(Math.abs(light.point[0] - source.point[0])).toBeLessThan(source.width / 2);
        expect(light.point[1]).toBeLessThan(source.point[1]);
        expect(source.point[1] - light.point[1]).toBeLessThan(source.height!);
        expect(light.width).toBeGreaterThan(0); expect(light.width).toBeLessThanOrEqual(.003);
        expect(light.opacity).toBe(source.opacity); expect(light.priority).toBe(source.priority);
      }
      expect(buildingLightAnchors(source)).toEqual(lights);
    }
  });

  it('translates and rotates the facade with its actual structure without moving its identity', () => {
    const first = buildingLightAnchors(structure);
    const moved = buildingLightAnchors({ ...structure, point: [134.7, 106.5] });
    const rotated = buildingLightAnchors({ ...structure, rotation: Math.PI / 2 });
    first.forEach((light, index) => {
      expect(moved[index].id).toBe(light.id);
      expect(moved[index].point[0] - light.point[0]).toBeCloseTo(1);
      expect(moved[index].point[1] - light.point[1]).toBeCloseTo(-2);
      const dx = light.point[0] - structure.point[0]; const dy = light.point[1] - structure.point[1];
      expect(rotated[index].point[0] - structure.point[0]).toBeCloseTo(-dy);
      expect(rotated[index].point[1] - structure.point[1]).toBeCloseTo(dx);
      expect(rotated[index].id).toBe(light.id);
    });
    expect(buildingLightAnchors({ ...structure, id: 'another-roof' }).map((light) => light.id))
      .not.toEqual(first.map((light) => light.id));
    const tall = buildingLightAnchors({ ...structure, kind: 'towers', height: .04 });
    expect(tall.some((light) => structure.point[1] - light.point[1] > structure.height!)).toBe(true);
  });

  it('preserves its source and rejects non-renderable geometry, trees and transparent structures', () => {
    const before = structuredClone(structure);
    const first = buildingLightAnchors(structure);
    first[0].point[0] = 0;
    expect(structure).toEqual(before);
    for (const patch of [{ id: '' }, { point: [NaN, 0] }, { point: [361, 90] },
      { width: 0 }, { width: Infinity }, { width: 1 }, { height: -1 }, { height: NaN },
      { rotation: Infinity }, { opacity: 0 }, { opacity: -1 }, { opacity: 2 }, { priority: NaN }, { kind: 'tree' }]) {
      expect(buildingLightAnchors({ ...structure, ...patch } as CityLightStructure)).toEqual([]);
    }
    expect(buildingLightAnchors({ ...structure, height: undefined, priority: undefined }).length).toBeGreaterThan(0);
    expect(buildingLightAnchors({ ...structure, width: Number.MIN_VALUE })).toEqual([]);
    const longSource = buildingLightAnchors({ ...structure, id: 'a'.repeat(2048) });
    expect(longSource.length).toBeGreaterThan(0);
    expect(visibleCityLights(longSource, bounds, 1024).length).toBe(longSource.length);
    expect(longSource.every((light) => cityLightNightAmount(1, light.id) === 1)).toBe(true);
  });
});

describe('the shared visible city-light budget', () => {
  it('selects priority before the cap, deterministically across order, duplicates and a warm return', () => {
    const lights: CityLightAnchor[] = Array.from({ length: maximumVisibleCityLights * 3 }, (_, index) => ({
      ...anchor, id: `roof:${index}`, point: [133.1 + (index % 80) / 100, 108.1 + (index % 70) / 100],
      priority: index < 100 ? 0 : 3,
    }));
    const first = visibleCityLights(lights, bounds, 1024);
    expect(first.length).toBe(maximumVisibleCityLights);
    expect(first.filter((light) => light.priority === 0).length).toBe(100);
    expect(visibleCityLights([...lights.toReversed(), ...lights.slice(0, 200)], bounds, 1024)).toEqual(first);
    visibleCityLights(lights, { minX: 10, maxX: 11, minY: 10, maxY: 11 }, 1024);
    expect(visibleCityLights(lights, bounds, 1024, 100000)).toEqual(first);
    expect(visibleCityLights(lights, bounds, 1024, 3.9)).toEqual(first.slice(0, 3));
    const original = structuredClone(lights);
    first[0].point[0] = 0;
    expect(lights).toEqual(original);
  });

  it('culls before spending the pool and keeps world positions stable across pan and scale', () => {
    const lights = [anchor, { ...anchor, id: 'other', point: [133.7, 108.7] as [number, number] },
      ...Array.from({ length: 600 }, (_, index) => ({ ...anchor, id: `offscreen:${index}`,
        point: [50, 50] as [number, number], priority: 0 }))];
    const first = visibleCityLights(lights, bounds, 100, 2);
    expect(first.length).toBe(2);
    expect(first.every((light) => !light.id.startsWith('offscreen:'))).toBe(true);
    expect(visibleCityLights(lights, { ...bounds, minX: 133.2, maxX: 134.2 }, 500, 2)).toEqual(first);
  });

  it('includes edge overlap in world degrees and optional screen pixels without relocating a light', () => {
    const worldEdge = { ...anchor, id: 'world-edge', point: [bounds.minX - .0008, 108.5] as [number, number] };
    const outside = { ...anchor, id: 'outside', point: [bounds.minX - .02, 108.5] as [number, number], priority: 0 };
    const screenEdge = { ...anchor, id: 'screen-edge', point: [bounds.minX - .009, 108.5] as [number, number], screenSize: 2 };
    expect(visibleCityLights([outside, worldEdge, screenEdge], bounds, 100).length).toBe(2);
    expect(visibleCityLights([outside, worldEdge, screenEdge], bounds, 1000)).toEqual([worldEdge]);
    expect(screenEdge.point).toEqual([bounds.minX - .009, 108.5]);
    // An explicit small pixel diameter replaces, rather than enlarges, the world footprint.
    expect(visibleCityLights([{ ...worldEdge, width: .02, screenSize: .5 }], bounds, 1000)).toEqual([]);
  });

  it('does not spend the entire pool on capped halos completely outside the viewport', () => {
    const outside = Array.from({ length: maximumVisibleCityLights }, (_, index): CityLightAnchor => ({
      ...anchor, id: `outside:${index}`, width: .02, priority: 0,
      point: [bounds.minX - 2.8 / 1000, 108.5],
    }));
    const interior = { ...anchor, id: 'interior', priority: 3 };
    expect(visibleCityLights([...outside, interior], bounds, 1000)).toEqual([interior]);
    expect(visibleCityLights([interior, ...outside.toReversed()], bounds, 1000)).toEqual([interior]);
    const haloEdge = { ...anchor, id: 'halo-edge', width: .02,
      point: [bounds.minX - 1.2 / 1000, 108.5] as [number, number] };
    expect(visibleCityLights([haloEdge], bounds, 1000)).toEqual([haloEdge]);
    expect(visibleCityLights([haloEdge, interior], bounds, 1000, maximumVisibleCityLights, false)).toEqual([interior]);
  });

  it('resolves conflicting duplicate identities consistently before viewport membership', () => {
    const a = { ...anchor, id: 'duplicate', point: [133.1, 108.5] as [number, number] };
    const b = { ...anchor, id: 'duplicate', point: [133.7, 108.5] as [number, number] };
    expect(visibleCityLights([a, b], bounds, 100)).toEqual(visibleCityLights([b, a], bounds, 100));
    expect(visibleCityLights([a, b], { ...bounds, minX: 133.4 }, 100)).toEqual([]);
  });

  it('rejects invalid viewports and candidates instead of emitting unbounded values or using their budget', () => {
    for (const scale of [0, -1, NaN, Infinity]) expect(visibleCityLights([anchor], bounds, scale)).toEqual([]);
    for (const limit of [0, -1, NaN, Infinity]) expect(visibleCityLights([anchor], bounds, 100, limit)).toEqual([]);
    expect(visibleCityLights([anchor], { ...bounds, minX: NaN }, 100)).toEqual([]);
    expect(visibleCityLights([anchor], { ...bounds, minX: bounds.maxX }, 100)).toEqual([]);
    const invalid = [{ opacity: 0 }, { opacity: 2 }, { width: 0 }, { width: Infinity }, { width: 1 },
      { point: [133.5, Infinity] }, { point: [133.5, 176] }, { id: '' }, { priority: -1 },
      { screenSize: 0 }, { screenSize: NaN }, { screenSize: 100 }, { kind: 'tree' }]
      .map((patch) => ({ ...anchor, ...patch } as CityLightAnchor));
    expect(visibleCityLights([...invalid, anchor], bounds, 100, 1)).toEqual([anchor]);
  });
});

describe('rendered city-light diameters', () => {
  it('shares bounded per-kind halo widths and a two-pixel operational limit', () => {
    const caps = { window: 5, street: 4, port: 5, beacon: 4, locality: 5 };
    for (const kind of Object.keys(caps) as CityLightAnchor['kind'][]) {
      const light = { ...anchor, kind, width: .02 };
      expect(cityLightScreenWidth(light, 1000)).toBe(caps[kind]);
      expect(cityLightScreenWidth(light, 1000, false)).toBe(2);
      expect(cityLightScreenWidth({ ...light, screenSize: 1.25 }, 1000)).toBe(1.25);
      expect(cityLightScreenWidth({ ...light, screenSize: 1.25 }, 1000, false)).toBe(1.25);
      expect(cityLightScreenWidth({ ...light, screenSize: 8 }, 1000)).toBe(caps[kind]);
      expect(cityLightScreenWidth(light, Number.MAX_VALUE)).toBe(caps[kind]);
    }
    expect(cityLightScreenWidth(anchor, 100)).toBe(3);
    expect(cityLightScreenWidth(anchor, 100, false)).toBe(2);
    // The same minimum footprint is also used before the budget at a low scale.
    const border = { ...anchor, point: [bounds.minX - 1.4 / 100, 108.5] as [number, number] };
    expect(visibleCityLights([border], bounds, 100)).toEqual([border]);
    expect(visibleCityLights([border], bounds, 100, maximumVisibleCityLights, false)).toEqual([]);
  });

  it('returns no drawable diameter for invalid geometry or scale', () => {
    for (const scale of [0, -1, Infinity, NaN]) expect(cityLightScreenWidth(anchor, scale)).toBe(0);
    expect(cityLightScreenWidth({ ...anchor, opacity: 0 }, 1000)).toBe(0);
    expect(cityLightScreenWidth({ ...anchor, screenSize: NaN }, 1000)).toBe(0);
    expect(cityLightScreenWidth({ ...anchor, point: [NaN, 0] }, 1000)).toBe(0);
  });
});

describe('identity-stable local dusk', () => {
  it('has no daylight lights, reaches full night and rises smoothly without flicker', () => {
    for (const id of ['Santos:port', 'São Paulo:window', 'Brasília:street']) {
      const amounts = Array.from({ length: 101 }, (_, index) => cityLightNightAmount(index / 100, id));
      expect(amounts[0]).toBe(0); expect(amounts.at(-1)).toBe(1);
      for (let index = 1; index < amounts.length; index++) {
        expect(amounts[index]).toBeGreaterThanOrEqual(amounts[index - 1]);
        expect(amounts[index] - amounts[index - 1]).toBeLessThan(.05);
      }
      expect(cityLightNightAmount(.45, id)).toBe(cityLightNightAmount(.45, id));
    }
    expect(new Set(Array.from({ length: 20 }, (_, index) => cityLightNightAmount(.45, `roof:${index}`))).size).toBeGreaterThan(10);
  });

  it('clamps finite night amounts and fails closed for invalid identity or input', () => {
    expect(cityLightNightAmount(-5, 'city')).toBe(0);
    expect(cityLightNightAmount(5, 'city')).toBe(1);
    for (const value of [NaN, Infinity, -Infinity]) expect(cityLightNightAmount(value, 'city')).toBe(0);
    expect(cityLightNightAmount(1, '')).toBe(0);
  });
});
