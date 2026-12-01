import { pointInRing, project } from './map-geometry';
import type { Bounds, Coordinate, PreparedMap, PreparedPolygon } from './map-geometry';

interface IndexedRing {
  points: number[];
  edges?: Map<number, number[]>;
}
interface PhysicalIndex {
  map: PreparedMap;
  rings: Map<PreparedPolygon, IndexedRing[]>;
  cells: Map<string, PreparedPolygon[]>;
}
export interface PreparedPhysicalGeography {
  /** Detailed ADM0 coast, independent from the administrative region selection. */
  land: PreparedMap;
  /** Real inland water polygons; their holes remain islands. */
  lakes: PreparedMap;
}
const indices = new WeakMap<PreparedPhysicalGeography, { land: PhysicalIndex; lakes: PhysicalIndex }>();
const stripSize = .5;
const cellSize = .25;

function indexMap(map: PreparedMap): PhysicalIndex {
  const rings = new Map<PreparedPolygon, IndexedRing[]>();
  for (const feature of map.features) for (const polygon of feature.polygons) {
    rings.set(polygon, polygon.rings.map((points) => {
      if (points.length < 128) return { points };
      const edges = new Map<number, number[]>();
      for (let end = 0, start = points.length - 2; end < points.length; start = end, end += 2) {
        const low = Math.floor(Math.min(points[start + 1], points[end + 1]) / stripSize);
        const high = Math.floor(Math.max(points[start + 1], points[end + 1]) / stripSize);
        for (let strip = low; strip <= high; strip++) {
          const candidates = edges.get(strip) ?? [];
          candidates.push(end);
          edges.set(strip, candidates);
        }
      }
      return { points, edges };
    }));
  }
  return { map, rings, cells: new Map() };
}

function ringContains(ring: IndexedRing, point: Coordinate): boolean {
  if (!ring.edges) return pointInRing(ring.points, point);
  const [x, y] = point;
  const points = ring.points;
  let inside = false;
  for (const end of ring.edges.get(Math.floor(y / stripSize)) ?? []) {
    const start = end === 0 ? points.length - 2 : end - 2;
    const ax = points[end], ay = points[end + 1];
    const bx = points[start], by = points[start + 1];
    const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax);
    if (Math.abs(cross) < 1e-9 && x >= Math.min(ax, bx) && x <= Math.max(ax, bx)
      && y >= Math.min(ay, by) && y <= Math.max(ay, by)) return true;
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

function contains(index: PhysicalIndex, point: Coordinate): boolean {
  const [x, y] = point;
  // Refine prepareMap's 8-degree buckets lazily; a local chunk shares very few cells.
  const cellX = Math.floor(x / cellSize), cellY = Math.floor(y / cellSize);
  const key = `${cellX},${cellY}`;
  let candidates = index.cells.get(key);
  if (!candidates) {
    const coarse = index.map.buckets.get(`${Math.floor(x / 8)},${Math.floor(y / 8)}`) ?? [];
    const minX = cellX * cellSize, minY = cellY * cellSize;
    candidates = coarse.filter(({ bounds }) => bounds.maxX >= minX && bounds.minX <= minX + cellSize
      && bounds.maxY >= minY && bounds.minY <= minY + cellSize);
    if (index.cells.size >= 4096) index.cells.delete(index.cells.keys().next().value!);
    index.cells.set(key, candidates);
  }
  for (const polygon of candidates) {
    const bounds = polygon.bounds;
    if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY) continue;
    const rings = index.rings.get(polygon)!;
    if (ringContains(rings[0], point) && !rings.slice(1).some((ring) => ringContains(ring, point))) return true;
  }
  return false;
}

/** Prepare once on asset load. No raster sampling, remote request, or click tolerance. */
export function preparePhysicalGeography(land: PreparedMap, lakes: PreparedMap): PreparedPhysicalGeography {
  const physical = { land, lakes };
  indices.set(physical, { land: indexMap(land), lakes: indexMap(lakes) });
  return physical;
}

/** Projected world coordinate, using the same equirectangular transform as the map. */
export function isWaterPrepared(physical: PreparedPhysicalGeography, point: Coordinate): boolean {
  const index = indices.get(physical);
  if (!index) throw new Error('A geografia física precisa ser preparada antes da consulta.');
  return !contains(index.land, point) || contains(index.lakes, point);
}

export interface PhysicalRiver {
  type: 'Feature';
  properties: { id: string; code: string; name: string; featureClass: 'River' | 'Lake Centerline';
    labelRank: number; minZoom: number };
  geometry: { type: 'LineString'; coordinates: Coordinate[] }
    | { type: 'MultiLineString'; coordinates: Coordinate[][] };
}
export interface PhysicalRiverData { type: 'FeatureCollection'; features: PhysicalRiver[] }
export interface PreparedRiverLine { points: number[]; bounds: Bounds; river: PhysicalRiver }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function validLine(value: unknown): boolean {
  return Array.isArray(value) && value.length >= 2 && value.every((point) => Array.isArray(point)
    && point.length === 2 && point.every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate))
    && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90);
}
export function readPhysicalRivers(value: unknown): PhysicalRiverData {
  if (!record(value) || value.type !== 'FeatureCollection' || !Array.isArray(value.features)) {
    throw new Error('A hidrografia linear está inválida.');
  }
  const ids = new Set<string>();
  for (const feature of value.features) {
    if (!record(feature) || feature.type !== 'Feature' || !record(feature.properties)
      || typeof feature.properties.id !== 'string' || ids.has(feature.properties.id)
      || typeof feature.properties.code !== 'string' || typeof feature.properties.name !== 'string'
      || !['River', 'Lake Centerline'].includes(String(feature.properties.featureClass))
      || typeof feature.properties.labelRank !== 'number' || !Number.isFinite(feature.properties.labelRank)
      || typeof feature.properties.minZoom !== 'number' || !Number.isFinite(feature.properties.minZoom)
      || !record(feature.geometry) || !(feature.geometry.type === 'LineString'
        ? validLine(feature.geometry.coordinates) : feature.geometry.type === 'MultiLineString'
          && Array.isArray(feature.geometry.coordinates)
          && feature.geometry.coordinates.every(validLine))) throw new Error('A hidrografia contém um rio inválido.');
    ids.add(feature.properties.id);
  }
  return value as unknown as PhysicalRiverData;
}

/** Centerlines are available for cartographic strokes, never buffered into water authority. */
export function preparePhysicalRivers(data: PhysicalRiverData): PreparedRiverLine[] {
  return data.features.flatMap((river) => {
    const lines = river.geometry.type === 'LineString' ? [river.geometry.coordinates] : river.geometry.coordinates;
    return lines.map((line) => {
      const points = line.flatMap(project);
      const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      for (let index = 0; index < points.length; index += 2) {
        bounds.minX = Math.min(bounds.minX, points[index]);
        bounds.minY = Math.min(bounds.minY, points[index + 1]);
        bounds.maxX = Math.max(bounds.maxX, points[index]);
        bounds.maxY = Math.max(bounds.maxY, points[index + 1]);
      }
      return { points, bounds, river };
    });
  });
}
