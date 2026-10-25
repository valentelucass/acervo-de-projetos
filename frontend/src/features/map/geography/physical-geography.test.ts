import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pickCountry, prepareMap, project, readMap } from './map-geometry';
import type { Coordinate, MapData } from './map-geometry';
import { isWaterPrepared, preparePhysicalGeography, preparePhysicalRivers, readPhysicalRivers } from './physical-geography';

function asset(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`../../../../public/maps/${name}`, import.meta.url), 'utf8'));
}
const land = prepareMap(readMap(asset('world-detail.json')));
const lakes = prepareMap(readMap(asset('physical-water.json')));
const physical = preparePhysicalGeography(land, lakes);

describe('physical vector water authority', () => {
  it('keeps Santos, São Paulo and Taubaté on dry land without raster-color vetoes', () => {
    for (const point of [[-46.332, -23.961], [-46.633, -23.55], [-45.555, -23.026],
      [-48.49, -1.455], [-49.5, -.5]] as Coordinate[]) {
      expect(isWaterPrepared(physical, project(point)), point.join(',')).toBe(false);
    }
  });

  it('preserves Belém estuary water even where the administrative UF includes it', () => {
    const brazilRegions = prepareMap(readMap(asset('regions/BRA.json'), 'region'));
    for (const point of [[-48.55, -1.4], [-48.705, -1.405]] as Coordinate[]) {
      const projected = project(point);
      expect(pickCountry(brazilRegions, projected), point.join(',')).toBeDefined();
      expect(isWaterPrepared(physical, projected), point.join(',')).toBe(true);
    }
  });

  it('uses global vector lakes, reservoirs and coastlines consistently', () => {
    for (const point of [[-46.25, -24.05], [-47.5, -.5], [-87.5, 47.5], [33, -1],
      [108, 53.5], [51, 42], [-140, 0], [179.5, 0], [-179.5, 0]] as Coordinate[]) {
      expect(isWaterPrepared(physical, project(point)), point.join(',')).toBe(true);
    }
    expect(lakes.features).toHaveLength(1355);
    // A lake inside an ADM0 polygon is still water, regardless of political fill.
    const superior = project([-87.5, 47.5]);
    expect(pickCountry(land, superior)).toBeDefined();
    expect(pickCountry(lakes, superior)).toBeDefined();
  });

  it('preserves source geometry and never creates rectangular water from terrain pixels', () => {
    const source = JSON.parse(readFileSync(new URL('../../../../../assets/maps/source/physical/ne-10m-lakes.geojson',
      import.meta.url), 'utf8')) as MapData;
    const prepared = readMap(asset('physical-water.json'));
    expect(prepared.features.map((feature) => feature.geometry))
      .toEqual(source.features.map((feature) => feature.geometry));
  });

  it('matches the exact polygon rule across spatial and latitude-index boundaries', () => {
    const points: Coordinate[] = [];
    for (let longitude = -179.9; longitude < 180; longitude += 13.7) {
      for (let latitude = -79.75; latitude < 85; latitude += 9.5) points.push(project([longitude, latitude]));
    }
    // Exact source vertices exercise the same inclusive outer / exclusive hole boundaries.
    for (const feature of [land.features.find((entry) => entry.feature.properties.code === 'BRA')!,
      lakes.features.find((entry) => entry.feature.properties.name === 'Lake Superior')!]) {
      const ring = feature.polygons[0].rings[0];
      for (let index = 0; index < ring.length; index += 142) points.push([ring[index], ring[index + 1]]);
    }
    for (const point of points) expect(isWaterPrepared(physical, point), point.join(','))
      .toBe(!pickCountry(land, point) || !!pickCountry(lakes, point));
  });

  it('retains islands in water holes and applies no coast click tolerance', () => {
    const data = (code: string, coordinates: Coordinate[][]): MapData => ({ type: 'FeatureCollection', features: [
      { type: 'Feature', properties: { code, name: code }, geometry: { type: 'Polygon', coordinates } },
    ] });
    const mainland = prepareMap(data('LAND', [[[-10, -10], [10, -10], [10, 10], [-10, 10], [-10, -10]]]));
    const water = prepareMap(data('LAKE', [[[-5, -5], [5, -5], [5, 5], [-5, 5], [-5, -5]],
      [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]]));
    const fixture = preparePhysicalGeography(mainland, water);
    expect(isWaterPrepared(fixture, project([0, 0]))).toBe(false);
    expect(isWaterPrepared(fixture, project([3, 3]))).toBe(true);
    expect(isWaterPrepared(fixture, project([10.00001, 0]))).toBe(true);
  });

  it('keeps river centerlines separate without inventing physical widths', () => {
    const rivers = readPhysicalRivers(asset('physical-rivers.json'));
    expect(rivers.features).toHaveLength(1455);
    expect(rivers.features.filter((feature) => feature.properties.featureClass === 'River')).toHaveLength(1202);
    const lines = preparePhysicalRivers(rivers);
    for (const name of ['Amazonas', 'Paraiba', 'Tietê', 'Nile', 'Mississippi']) {
      expect(lines.some((line) => line.river.properties.name === name), name).toBe(true);
    }
    expect(lines.every((line) => line.points.length >= 4 && Number.isFinite(line.bounds.minX))).toBe(true);
    expect(rivers.features.every((feature) => !('width' in feature.properties))).toBe(true);
    expect(() => readPhysicalRivers({ type: 'FeatureCollection', features: [{ type: 'Feature',
      properties: { id: 'BAD', code: 'BAD', name: 'Bad', featureClass: 'River', labelRank: 1, minZoom: 1 },
      geometry: { type: 'LineString', coordinates: [[0, 0], [NaN, 0]] } }] })).toThrow();
  });
});
