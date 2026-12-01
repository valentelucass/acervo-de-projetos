import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickCountry, prepareMap, project } from '../features/map/geography/map-geometry';
import type { Coordinate, MapData } from '../features/map/geography/map-geometry';
import { isWaterPrepared, preparePhysicalGeography } from '../features/map/geography/physical-geography';
import type { PreparedPhysicalGeography } from '../features/map/geography/physical-geography';
import { createPreparedAmbientSampler } from './geography-adapter';

function polygon(code: string, coordinates: Coordinate[][]): MapData {
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { code, name: code },
    geometry: { type: 'Polygon', coordinates } }] };
}
const mainland = prepareMap(polygon('LAND', [[[-10, -10], [10, -10], [10, 10], [-10, 10], [-10, -10]]]));
const lake = prepareMap(polygon('LAKE', [[[-5, -5], [5, -5], [5, 5], [-5, 5], [-5, -5]],
  [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]]));
const physical = preparePhysicalGeography(mainland, lake);
const camera = (longitude: number, latitude: number) => ({ zoom: 256, center: project([longitude, latitude]) });

function supplementalWater(featureClass: unknown): PreparedPhysicalGeography {
  const water = polygon('SUPPLEMENT', [[[-5, -5], [5, -5], [5, 5], [-5, 5], [-5, -5]]]);
  if (featureClass !== undefined) Object.assign(water.features[0].properties, { featureClass });
  return preparePhysicalGeography(mainland, prepareMap(water));
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('prepared ambient geography adapter', () => {
  it('keeps an unavailable physical provider neutral without consulting vegetation', () => {
    const vegetation = vi.fn<(point: readonly [number, number]) => boolean>(() => true);
    const sampler = createPreparedAmbientSampler({ getPhysical: () => undefined, isVegetated: vegetation });
    const mix = sampler.update(camera(0, 0), 0);
    expect(mix.wind).toBeGreaterThan(0);
    expect(mix.ocean + mix.surf + mix.gulls + mix.foliage + mix.birds).toBe(0);
    expect(vegetation).not.toHaveBeenCalled();
  });

  it('reveals open ocean without inventing shore birds or fetching assets', () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    const vegetation = vi.fn<(point: readonly [number, number]) => boolean>(() => true);
    const sampler = createPreparedAmbientSampler({ getPhysical: () => physical, isVegetated: vegetation });
    const mix = sampler.update(camera(20, 0), 0);
    expect(mix.ocean).toBeGreaterThan(.2);
    expect(mix.surf + mix.gulls + mix.foliage + mix.birds).toBe(0);
    expect(vegetation).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps a vector lake distinct from ocean and marine coast', () => {
    const vegetation = vi.fn<(point: readonly [number, number]) => boolean>(() => true);
    const sampler = createPreparedAmbientSampler({ getPhysical: () => physical, isVegetated: vegetation });
    for (const [longitude, latitude] of [[3, 3], [5, 3]]) {
      const mix = sampler.update(camera(longitude, latitude), longitude * 1000);
      expect(mix.ocean + mix.surf + mix.gulls).toBe(0);
    }
    // At the second position only the land side may consult the vegetation provider.
    expect(vegetation).toHaveBeenCalled();
    expect(vegetation.mock.calls.every(([point]) => point[0] > 185)).toBe(true);
  });

  it('recognizes a mixed land/ocean footprint at the actual vector coast', () => {
    const sampler = createPreparedAmbientSampler({ getPhysical: () => physical });
    const mix = sampler.update(camera(10, 0), 0);
    expect(mix.ocean).toBeGreaterThan(0);
    expect(mix.surf).toBeGreaterThan(.2);
    expect(mix.gulls).toBeGreaterThan(.1);
    expect(mix.foliage + mix.birds).toBe(0);
  });

  it('preserves maritime sound in a Bay supplement that cuts coarse mainland', () => {
    const bay = supplementalWater('Bay');
    const point = project([3, 3]);
    expect(pickCountry(mainland, point, 0)).toBeDefined();
    expect(isWaterPrepared(bay, point)).toBe(true);
    const sampler = createPreparedAmbientSampler({ getPhysical: () => bay });
    const inside = sampler.update(camera(3, 3), 0);
    expect(inside.ocean).toBeGreaterThan(.2);
    expect(inside.surf + inside.gulls).toBe(0);
    const coast = sampler.update(camera(5, 3), 300);
    expect(coast.ocean).toBeGreaterThan(0);
    expect(coast.surf).toBeGreaterThan(.2);
    expect(coast.gulls).toBeGreaterThan(.1);
  });

  it.each(['Lake', 'Alkaline Lake', 'Reservoir', 'River', undefined])(
    'keeps supplemental %s water and its land edge distinct from a marine coast', (featureClass) => {
      const inland = supplementalWater(featureClass);
      expect(pickCountry(mainland, project([3, 3]), 0)).toBeDefined();
      expect(isWaterPrepared(inland, project([3, 3]))).toBe(true);
      const sampler = createPreparedAmbientSampler({ getPhysical: () => inland });
      for (const [longitude, latitude] of [[3, 3], [5, 3]]) {
        const mix = sampler.update(camera(longitude, latitude), longitude * 1000);
        expect(mix.ocean + mix.surf + mix.gulls).toBe(0);
      }
    });

  it('allows vegetation on a lake island while keeping water footprints silent', () => {
    const vegetation = vi.fn<(point: readonly [number, number]) => boolean>(() => true);
    const sampler = createPreparedAmbientSampler({ getPhysical: () => physical, isVegetated: vegetation });
    const island = sampler.update(camera(0, 0), 0);
    expect(island.foliage).toBeGreaterThan(.2);
    expect(island.birds).toBeGreaterThan(.2);
    expect(island.ocean + island.surf + island.gulls).toBe(0);
    expect(vegetation).toHaveBeenCalledTimes(9);
    sampler.update(camera(3, 3), 300);
    sampler.update(camera(20, 0), 600);
    expect(vegetation).toHaveBeenCalledTimes(9);
  });

  it('accepts unknown vegetation and follows local lighting without sampling a global clock', () => {
    const vegetation = vi.fn<(point: readonly [number, number]) => boolean | undefined>(() => undefined);
    const sampler = createPreparedAmbientSampler({ getPhysical: () => physical, isVegetated: vegetation });
    expect(sampler.update(camera(0, 0), 0).birds).toBe(0);
    vegetation.mockReturnValue(true); sampler.invalidate();
    const localCamera = camera(0, 0);
    const daylight = sampler.update({ ...localCamera, phase01: .5, daylight01: 1 }, 300);
    const night = sampler.update({ ...localCamera, phase01: 0, daylight01: 0 }, 310);
    expect(daylight.birds).toBeGreaterThan(.2);
    expect(night.birds).toBe(0);
    expect(night.foliage).toBe(daylight.foliage);
    expect(vegetation).toHaveBeenCalledTimes(18);
  });

  it('uses the new prepared provider after explicit invalidation', () => {
    let current: PreparedPhysicalGeography | undefined;
    const sampler = createPreparedAmbientSampler({ getPhysical: () => current });
    const view = camera(20, 0);
    expect(sampler.update(view, 0).ocean).toBe(0);
    current = physical; sampler.invalidate();
    expect(sampler.update(view, 300).ocean).toBeGreaterThan(.2);
    current = undefined; sampler.invalidate();
    const unavailable = sampler.update(view, 600);
    expect(unavailable.ocean + unavailable.surf + unavailable.gulls).toBe(0);
  });
});
