import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { geographicBounds, intersects, pickCountry, prepareMap, project, readMap,
  readPlaces, readRegionIndex, readTerrainManifest, visibleTerrainTiles } from './map-geometry';

function asset(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`../../../../public/maps/${name}`, import.meta.url), 'utf8'));
}
function fixture() {
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { code: 'TEST', name: 'Test' },
    geometry: { type: 'MultiPolygon', coordinates: [
      [[[-80, 0], [-70, 0], [-70, 10], [-80, 10], [-80, 0]],
        [[-77, 3], [-73, 3], [-73, 7], [-77, 7], [-77, 3]]],
      [[[-60, 0], [-59.8, 0], [-59.8, .2], [-60, .2], [-60, 0]]],
    ] } }] };
}

describe('map projection and selection', () => {
  it('aligns geographic poles with the full equirectangular raster', () => {
    expect(project([-180, 90])).toEqual([0, -5]);
    expect(project([-180, -90])).toEqual([0, 175]);
    expect(geographicBounds([-180, -90, 180, 90]))
      .toEqual({ minX: 0, minY: -5, maxX: 360, maxY: 175 });
    expect(project([180, 0])).toEqual([360, 85]);
    expect(project([179, 51])[0] - project([-179, 51])[0]).toBe(358);
  });

  it('selects land and multipart islands while excluding lakes and open ocean', () => {
    const map = prepareMap(readMap(fixture()));
    expect(pickCountry(map, project([-79, 5]))?.feature.properties.code).toBe('TEST');
    expect(pickCountry(map, project([-75, 5]))).toBeUndefined();
    expect(pickCountry(map, project([-65, 5]))).toBeUndefined();
    expect(pickCountry(map, project([-59.9, .1]))?.feature.properties.code).toBe('TEST');
    expect(pickCountry(map, project([-80, 5]))?.feature.properties.code).toBe('TEST');
  });

  it('adds a small island click tolerance without broadening continental borders', () => {
    const map = prepareMap(readMap(fixture()));
    expect(pickCountry(map, project([-59.7, .1]))).toBeUndefined();
    expect(pickCountry(map, project([-59.7, .1]), .15)?.feature.properties.code).toBe('TEST');
    expect(pickCountry(map, project([-69.9, 5]), .15)).toBeUndefined();
    expect(pickCountry(map, project([-75, 5]), 1)).toBeUndefined();
  });

  it('rejects non-finite coordinates, open rings and duplicate country identifiers', () => {
    const invalid = fixture();
    invalid.features[0].geometry.coordinates[0][0][1][0] = NaN;
    expect(() => readMap(invalid)).toThrow();
    const open = fixture();
    open.features[0].geometry.coordinates[0][0].pop();
    expect(() => readMap(open)).toThrow();
    const duplicate = fixture();
    duplicate.features.push(duplicate.features[0]);
    expect(() => readMap(duplicate)).toThrow(/identificadores/);
  });

  it('keeps coarse/detail catalogs consistent and selects countries outside the four simulations', () => {
    const coarse = readMap(asset('world.json'));
    const detail = readMap(asset('world-detail.json'));
    expect(new Set(coarse.features.map((feature) => feature.properties.code)))
      .toEqual(new Set(detail.features.map((feature) => feature.properties.code)));
    const map = prepareMap(detail);
    for (const [longitude, latitude, code] of [
      [-99.133, 19.432, 'MEX'], [-58.38, -34.6, 'ARG'], [-77.04, -12.04, 'PER'],
      [-47.88, -15.79, 'BRA'], [-77.03, 38.90, 'USA'], [-75.69, 45.42, 'CAN'], [-82.36, 23.11, 'CUB'],
      [2.35, 48.85, 'FRA'], [116.39, 39.90, 'CHN'], [139.69, 35.68, 'JPN'],
      [28.05, -26.20, 'ZAF'], [149.13, -35.28, 'AUS'],
    ] as const) expect(pickCountry(map, project([longitude, latitude]))?.feature.properties.code).toBe(code);
  });

  it('loads real subdivisions and city points without treating archival place data as simulation', () => {
    const index = readRegionIndex(asset('world-regions.json'));
    for (const [code, count] of [['BRA', 27], ['USA', 51], ['CAN', 13], ['CUB', 16]] as const) {
      const entry = index.countries.find((country) => country.countryCode === code);
      expect(entry).toBeDefined();
      const regions = readMap(asset(entry!.file), 'region');
      expect(regions.features).toHaveLength(count);
      expect(regions.features.every((feature) => feature.properties.countryCode === code)).toBe(true);
    }
    const places = readPlaces(asset('world-places.json'));
    expect(places.features.length).toBeGreaterThan(1000);
    expect(places.features.some((feature) => feature.properties.countryCode === 'BRA' && feature.properties.isCapital)).toBe(true);
  });

  it('rejects regional index traversal and duplicate country entries', () => {
    expect(() => readRegionIndex({ schemaVersion: 1, countries: [
      { countryCode: 'BRA', file: '../outside.json', features: 27 },
    ] })).toThrow();
    const entry = { countryCode: 'BRA', file: 'regions/BRA.json', features: 27 };
    expect(() => readRegionIndex({ schemaVersion: 1, countries: [entry, entry] })).toThrow();
  });
});

describe('bounded progressive terrain', () => {
  it('accepts lossless pixel terrain without weakening the local image path contract', () => {
    const manifest = structuredClone(asset('terrain/terrain.json')) as {
      base: { file: string }; detail: { tiles: { file: string }[] };
    };
    manifest.base.file = 'pixel-base-map.png';
    manifest.detail.tiles.forEach((tile) => { tile.file = tile.file.replace(/\.(jpg|png)$/, '.png'); });
    expect(() => readTerrainManifest(manifest)).not.toThrow();
    manifest.base.file = '../pixel-base-map.png';
    expect(() => readTerrainManifest(manifest)).toThrow();
  });

  it('selects only intersecting tiles and respects the resident budget', () => {
    const manifest = readTerrainManifest(asset('terrain/terrain.json'));
    const viewport = { minX: 0, minY: 0, maxX: 180, maxY: 150 };
    const selected = visibleTerrainTiles(manifest.detail.tiles, viewport, manifest.detail.maxResidentTiles);
    expect(selected.length).toBeGreaterThan(0);
    expect(selected.length).toBeLessThanOrEqual(8);
    expect(selected.every((tile) => intersects(geographicBounds(tile.bounds), viewport))).toBe(true);
    expect(visibleTerrainTiles(manifest.detail.tiles,
      { minX: 300, minY: 300, maxX: 310, maxY: 310 }, 8)).toEqual([]);
    expect(visibleTerrainTiles(manifest.detail.tiles, viewport, 8)).toEqual(selected);
  });

  it('rejects paths outside the terrain directory and oversized tile budgets', () => {
    const manifest = structuredClone(asset('terrain/terrain.json')) as { detail: { maxResidentTiles: number; tiles: { file: string }[] } };
    manifest.detail.tiles[0].file = '../external.jpg';
    expect(() => readTerrainManifest(manifest)).toThrow();
    const oversized = structuredClone(asset('terrain/terrain.json')) as { detail: { maxResidentTiles: number } };
    oversized.detail.maxResidentTiles = 9;
    expect(() => readTerrainManifest(oversized)).toThrow();
  });
});
