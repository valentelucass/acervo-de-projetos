import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pickCountry, prepareMap, project, readMap } from './map-geometry';
import type { Coordinate, MapFeature } from './map-geometry';
import { isWaterPrepared, preparePhysicalGeography } from './physical-geography';

const asset = (file: string): unknown => JSON.parse(readFileSync(new URL(`../../../../public/maps/${file}`, import.meta.url), 'utf8'));
const regional = readMap(asset('physical-water-regional.json'));
const worldwide = readMap(asset('physical-water.json'));
const land = prepareMap(readMap(asset('world-detail.json')));
const regionalMap = prepareMap(regional);
const physical = preparePhysicalGeography(land, prepareMap({ type: 'FeatureCollection',
  features: [...worldwide.features, ...regional.features] }));

function rings(feature: MapFeature): Coordinate[][] {
  return feature.geometry.type === 'Polygon' ? feature.geometry.coordinates : feature.geometry.coordinates.flat();
}
function addEdge(edges: Map<string, number>, from: Coordinate, to: Coordinate): void {
  const a = JSON.stringify(from), b = JSON.stringify(to);
  const key = a < b ? `${a}|${b}` : `${b}|${a}`;
  edges.set(key, (edges.get(key) ?? 0) + 1);
}

describe('regional physical water from fixed OpenStreetMap relations', () => {
  it('fills four confirmed source gaps while retaining the worldwide catalog', () => {
    expect(regional.features).toHaveLength(4);
    expect(worldwide.features.length + regional.features.length).toBe(1359);
    const base = preparePhysicalGeography(land, prepareMap(worldwide));
    for (const [point, name] of [
      [[-46.5330556, -23.7691667], 'Represa Billings'],
      [[-46.7266667, -23.6716667], 'Represa de Guarapiranga'],
      [[-45.5642288, -23.4317903], 'Represa de Paraibuna'],
      [[-82.3424781, 23.131367], 'Bahía de La Habana'],
    ] as [Coordinate, string][]) {
      const projected = project(point);
      expect(isWaterPrepared(base, projected), name).toBe(false);
      expect(pickCountry(regionalMap, projected)?.feature.properties.name).toBe(name);
      expect(isWaterPrepared(physical, projected), name).toBe(true);
    }
  });

  it('keeps dry city controls on land after adding the regional data', () => {
    for (const point of [[-46.332, -23.961], [-46.633, -23.55], [-45.555, -23.026],
      [-48.49, -1.455], [-82.368, 23.139]] as Coordinate[]) {
      expect(isWaterPrepared(physical, project(point)), point.join(',')).toBe(false);
    }
  });

  it('does not move the source shoreline to force the historical BILL02100 coordinate', () => {
    // This historical CETESB coordinate differs from the fixed OSM shoreline by about 276 m.
    const historical = project([-46.646944, -23.786389]);
    expect(pickCountry(regionalMap, historical)).toBeUndefined();
    expect(isWaterPrepared(physical, historical)).toBe(false);
  });

  it('preserves every source shoreline edge without invented closing segments', () => {
    for (const feature of regional.features) {
      const id = feature.properties.code.replace('OSM-RELATION-', '');
      const source = JSON.parse(readFileSync(new URL(`../../../../../assets/maps/source/physical/osm/relation-${id}-snapshot-2026-10-21.json`,
        import.meta.url), 'utf8')) as { elements: ({ type: 'node'; id: number; lon: number; lat: number }
          | { type: 'way'; id: number; nodes: number[] } | { type: 'relation'; id: number })[] };
      const nodes = new Map(source.elements.filter((element) => element.type === 'node')
        .map((node) => [node.id, [node.lon, node.lat] as Coordinate]));
      const expected = new Map<string, number>();
      for (const way of source.elements) if (way.type === 'way') {
        for (let index = 1; index < way.nodes.length; index++) {
          addEdge(expected, nodes.get(way.nodes[index - 1])!, nodes.get(way.nodes[index])!);
        }
      }
      const actual = new Map<string, number>();
      for (const ring of rings(feature)) for (let index = 1; index < ring.length; index++) {
        addEdge(actual, ring[index - 1], ring[index]);
      }
      expect(actual, feature.properties.name).toEqual(expected);
    }
  });

  it('preserves all 126 island holes as exclusions from regional water', () => {
    let holes = 0;
    for (const feature of regional.features) {
      const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
      for (const polygon of polygons) for (const hole of polygon.slice(1)) {
        holes++;
        expect(pickCountry(regionalMap, project(hole[0])), feature.properties.name).toBeUndefined();
      }
    }
    expect(holes).toBe(126);
  });
});
