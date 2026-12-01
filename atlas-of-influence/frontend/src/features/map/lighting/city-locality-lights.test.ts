import { describe, expect, it } from 'vitest';
import type { PlaceData, PlaceFeature } from '../geography/map-geometry';
import { maximumVisibleCityLocalityLights, prepareCityLocalityLights } from './city-locality-lights';
import { regionalLightScaleOpacity } from './regional-night-light-source';

function place(id: string, longitude = 0, latitude = 0,
  properties: Partial<PlaceFeature['properties']> = {}): PlaceFeature {
  return { type: 'Feature', properties: { id, code: id, name: id, countryCode: 'BRA',
    labelRank: 2, minZoom: 4, isCapital: false, ...properties },
  geometry: { type: 'Point', coordinates: [longitude, latitude] } };
}
const data = (...features: PlaceFeature[]): PlaceData => ({ type: 'FeatureCollection', features });
const world = { bounds: { minX: 0, minY: 0, maxX: 360, maxY: 170 }, scale: 4, zoom: 1 };
const local = { bounds: { minX: 179, minY: 84, maxX: 181, maxY: 86 }, scale: 1000, zoom: 12 };

describe('prepared cartographic locality lights', () => {
  it('uses real projected locality centers across countries without a fictitious light mesh', () => {
    const source = data(place('BRA-city', -46.6, -23.5), place('other-city', 100, 45, { countryCode: 'OTHER' }),
      place('east-edge', 180, -85), place('west-edge', -180, 85));
    const lights = prepareCityLocalityLights(source).visible(world);
    expect(lights.length).toBe(source.features.length);
    for (const feature of source.features) {
      const light = lights.find((candidate) => candidate.id === `locality:${feature.properties.id}`)!;
      const [longitude, latitude] = feature.geometry.coordinates;
      expect(light.point).toEqual([longitude + 180, 85 - latitude]);
      expect(light.kind).toBe('locality');
      expect(light.width).toBeGreaterThan(0); expect(light.width).toBeLessThanOrEqual(.003);
      expect(light.screenSize).toBe(5);
      expect(light.opacity).toBe(1);
    }
  });

  it('prepares a detached source snapshot once and does not expose its retained geometry', () => {
    const source = data(place('first', -.2), place('second', .2));
    const before = structuredClone(source);
    let reads = 0;
    Object.defineProperty(source, 'features', { get() { reads++; return before.features; } });
    const prepared = prepareCityLocalityLights(source);
    const readAtPreparation = reads;
    const first = prepared.visible(local);
    first[0].point[0] = 0; first[0].opacity = 0;
    before.features[0].geometry.coordinates[0] = 50;
    before.features.push(place('later'));
    const next = prepared.visible(local);
    expect(reads).toBe(readAtPreparation);
    expect(next).toHaveLength(2);
    expect(next.some((light) => light.point[0] === 179.8)).toBe(true);
    expect(next.every((light) => light.opacity === 1)).toBe(true);
    prepareCityLocalityLights(data(place('independent', 50))).visible(world);
    expect(prepared.visible(local)).toEqual(next);
  });

  it('keeps rank/capital priority stable across source order, pan, scale and warm returns', () => {
    const source = data(...Array.from({ length: maximumVisibleCityLocalityLights * 2 }, (_, index) =>
      place(`source:${index}`, -.5 + (index % 50) / 50, -.5 + (index % 40) / 40,
        { labelRank: index < 20 ? 0 : 6, minZoom: 1, isCapital: index % 2 === 0 })));
    const prepared = prepareCityLocalityLights(source);
    const first = prepared.visible(local);
    expect(first).toHaveLength(maximumVisibleCityLocalityLights);
    expect(first.filter((light) => Number(light.id.split(':').at(-1)) < 20)).toHaveLength(20);
    expect(prepareCityLocalityLights(data(...source.features.toReversed())).visible(local)).toEqual(first);
    expect(prepared.visible({ ...local, bounds: { ...local.bounds, minX: 178.9, maxX: 181.1 }, scale: 200 })).toEqual(first);
    prepared.visible({ ...local, bounds: { minX: 50, minY: 50, maxX: 51, maxY: 51 } });
    expect(prepared.visible(local)).toEqual(first);
    const tied = prepareCityLocalityLights(data(place('ordinary'), place('capital', 0, 0, { isCapital: true }))).visible(local);
    expect(tied[0].id).toBe('locality:capital');
  });

  it('culls before cap128 using the exact rendered pixel radius', () => {
    const outside = Array.from({ length: maximumVisibleCityLocalityLights + 50 }, (_, index) =>
      place(`outside:${index}`, -2.8 / 1000, 0, { labelRank: 0, minZoom: 0, isCapital: true }));
    const edgeView = { ...local, bounds: { ...local.bounds, minX: 180 } };
    const interior = place('inside', .5, 0, { labelRank: 8 });
    expect(prepareCityLocalityLights(data(...outside, interior)).visible(edgeView).map((light) => light.id)).toEqual(['locality:inside']);
    const overlap = place('edge-overlap', -2.4 / 1000, 0, { labelRank: 0, minZoom: 0, isCapital: true });
    expect(prepareCityLocalityLights(data(overlap)).visible(edgeView)).toHaveLength(1);
    expect(prepareCityLocalityLights(data(overlap)).visible({ ...edgeView, scale: 2000 })).toEqual([]);
  });

  it('culls the operational core before cap128 rather than spending it on halo-only overlap', () => {
    const edgeOnly = Array.from({ length: maximumVisibleCityLocalityLights }, (_, index) =>
      place(`halo-only:${index}`, -1.2 / 1000, 0, { labelRank: 0, minZoom: 0, isCapital: true }));
    const prepared = prepareCityLocalityLights(data(...edgeOnly, place('inside', .5, 0, { labelRank: 8 })));
    const view = { ...local, bounds: { ...local.bounds, minX: 180 } };
    expect(prepared.visible(view)).toHaveLength(maximumVisibleCityLocalityLights);
    expect(prepared.visible({ ...view, haloAllowed: false }).map((light) => light.id)).toEqual(['locality:inside']);
    expect(prepared.visible(view)).toEqual(prepared.visible({ ...view, haloAllowed: true }));
  });

  it('fades every distant locality out at detail scale, even without facades, selection or coverage', () => {
    const prepared = prepareCityLocalityLights(data(place('center')));
    for (const zoom of [1, 12, 16, 23.999, 24, 28, 32, 47.9]) {
      const lights = prepared.visible({ ...local, zoom });
      expect(lights).toHaveLength(1);
      expect(lights[0].id).toBe('locality:center');
      expect(lights[0].opacity).toBe(regionalLightScaleOpacity(zoom));
    }
    expect(prepared.visible({ ...local, detailOpacity: () => .5 })[0].opacity).toBe(.5);
    expect(prepared.visible({ ...local, detailOpacity: () => 1 })).toEqual([]);
    let coverageCalls = 0;
    for (const zoom of [48, 64, 256]) expect(prepared.visible({ ...local, zoom,
      detailOpacity: () => { coverageCalls++; return 0; } })).toEqual([]);
    expect(coverageCalls).toBe(0);
  });

  it('supplies original source IDs and an immutable world point only after exact culling', () => {
    const source = data(place('center', .25, -.25), place('outside', 50, 50));
    const before = structuredClone(source);
    const prepared = prepareCityLocalityLights(source);
    const seen: { sourceId: string; point: readonly [number, number] }[] = [];
    const lights = prepared.visible({ ...local, detailOpacity(sourceId, point) {
      seen.push({ sourceId, point });
      expect(Object.isFrozen(point)).toBe(true);
      expect(Reflect.set(point, 0, 0)).toBe(false);
      return .5;
    } });
    expect(seen).toEqual([{ sourceId: 'center', point: [180.25, 85.25] }]);
    expect(lights[0].opacity).toBe(.5);
    lights[0].point[0] = 0;
    expect(seen[0].point).toEqual([180.25, 85.25]);
    expect(source).toEqual(before);
    expect(prepared.visible(local)[0].point).toEqual([180.25, 85.25]);
  });

  it('skips fully replaced cities before cap128 so later visible localities can fill the pool', () => {
    const represented = Array.from({ length: maximumVisibleCityLocalityLights }, (_, index) =>
      place(`represented:${index}`, 0, 0, { labelRank: 0, minZoom: 0, isCapital: true }));
    const neighbors = Array.from({ length: 5 }, (_, index) => place(`neighbor:${index}`, .2, 0, { labelRank: 8 }));
    const prepared = prepareCityLocalityLights(data(...represented, ...neighbors));
    const lights = prepared.visible({ ...local,
      detailOpacity: (sourceId) => sourceId.startsWith('represented:') ? 1 : 0 });
    expect(lights).toHaveLength(neighbors.length);
    expect(lights.every((light) => light.id.startsWith('locality:neighbor:') && light.opacity === 1)).toBe(true);
  });

  it('bounds finite detail coverage and preserves the macro for invalid coverage', () => {
    const prepared = prepareCityLocalityLights(data(place('center')));
    for (const coverage of [NaN, Infinity, -Infinity, -1, 0]) {
      expect(prepared.visible({ ...local, detailOpacity: () => coverage })[0].opacity).toBe(1);
    }
    expect(prepared.visible({ ...local, detailOpacity: () => .25 })[0].opacity).toBe(.75);
    for (const coverage of [1, 2, Number.MAX_VALUE]) {
      expect(prepared.visible({ ...local, detailOpacity: () => coverage })).toEqual([]);
    }
  });

  it('deduplicates source identity with a total, order-independent geometry tie break', () => {
    const candidates = [place('same', -.2), place('same', .2), place('same', .1, 0, { labelRank: 8 }), place('other')];
    const first = prepareCityLocalityLights(data(...candidates)).visible(local);
    expect(first).toHaveLength(2);
    expect(first.find((light) => light.id === 'locality:same')?.point).toEqual([179.8, 85]);
    expect(prepareCityLocalityLights(data(...candidates.toReversed())).visible(local)).toEqual(first);
    expect(prepareCityLocalityLights(data({ ...place('fallback'), properties: { code: 'fallback', name: 'Fallback' } })).visible(local)[0].id)
      .toBe('locality:fallback');
  });

  it('rejects malformed sources and non-finite geography or metadata without mutating input', () => {
    const good = place('valid');
    const sparse = place('sparse');
    sparse.geometry.coordinates = new Array<number>(2) as [number, number];
    sparse.geometry.coordinates[0] = 0;
    const source = data(good, place('longitude', 181), place('latitude', 0, 86), place('nan', NaN),
      place('rank', 0, 0, { labelRank: Infinity }), place('negative', 0, 0, { labelRank: -1 }),
      place('zoom', 0, 0, { minZoom: NaN }), place('', 0, 0), sparse);
    const before = structuredClone(source);
    expect(prepareCityLocalityLights(source).visible(local).map((light) => light.id)).toEqual(['locality:valid']);
    expect(source).toEqual(before);
    for (const invalid of [null, {}, { type: 'FeatureCollection', features: null },
      { type: 'FeatureCollection', features: [null, { ...good, geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] } }] }]) {
      expect(prepareCityLocalityLights(invalid as unknown as PlaceData).visible(world)).toEqual([]);
    }
    const extreme = prepareCityLocalityLights(data(place('extreme', 0, 0, { labelRank: Number.MAX_VALUE, minZoom: Number.MAX_VALUE }))).visible(local)[0];
    expect(Number.isFinite(extreme.priority)).toBe(true);
    expect(extreme.screenSize).toBe(5);
  });

  it('fails closed for invalid views while allowing map padding around valid world bounds', () => {
    const prepared = prepareCityLocalityLights(data(place('center')));
    for (const scale of [0, -1, NaN, Infinity, Number.MIN_VALUE]) expect(prepared.visible({ ...local, scale })).toEqual([]);
    for (const zoom of [0, -1, NaN, Infinity]) expect(prepared.visible({ ...local, zoom })).toEqual([]);
    expect(prepared.visible({ ...local, bounds: { ...local.bounds, minX: NaN } })).toEqual([]);
    expect(prepared.visible({ ...local, bounds: { ...local.bounds, minX: local.bounds.maxX } })).toEqual([]);
    expect(prepared.visible({ ...world, bounds: { minX: -.5, minY: -.5, maxX: 360.5, maxY: 170.5 } })).toHaveLength(1);
  });
});
