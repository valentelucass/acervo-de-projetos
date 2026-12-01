import { project } from './map-geometry';
import type { Bounds, Coordinate, PlaceData } from './map-geometry';

export const miniatureKinds = ['tree', 'mountain', 'houses', 'towers', 'industry', 'ship'] as const;
export const maximumWorldZoom = 256;
export type MiniatureKind = typeof miniatureKinds[number];
export interface MiniatureFrame {
  x: number;
  y: number;
  width: number;
  height: number;
  anchor: Coordinate;
}
export interface MiniatureAtlas {
  schemaVersion: 1;
  image: string;
  width: number;
  height: number;
  sprites: Record<MiniatureKind, MiniatureFrame>;
}
export interface CityPlacement {
  id: string;
  code: string;
  name: string;
  point: Coordinate;
  capital: boolean;
  rank: number;
}
export interface WorldFocus {
  countryCode: string;
  longitude: number;
  latitude: number;
  zoom: number;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function dimension(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 8192;
}
export function readMiniatureAtlas(value: unknown): MiniatureAtlas {
  if (!record(value) || value.schemaVersion !== 1 || typeof value.image !== 'string'
    || !/^[a-z0-9-]+\.png$/.test(value.image) || !dimension(value.width) || !dimension(value.height)
    || !record(value.sprites)) throw new Error('O atlas de miniaturas está inválido.');
  for (const kind of miniatureKinds) {
    const frame = value.sprites[kind];
    if (!record(frame) || !Number.isInteger(frame.x) || !Number.isInteger(frame.y)
      || Number(frame.x) < 0 || Number(frame.y) < 0 || !dimension(frame.width) || !dimension(frame.height)
      || Number(frame.x) + frame.width > value.width || Number(frame.y) + frame.height > value.height
      || !Array.isArray(frame.anchor) || frame.anchor.length !== 2
      || !frame.anchor.every((part) => typeof part === 'number' && Number.isFinite(part) && part >= 0 && part <= 1)) {
      throw new Error('Uma miniatura ultrapassa os limites do atlas.');
    }
  }
  return value as unknown as MiniatureAtlas;
}

export function cityPlacements(places: PlaceData | undefined, country: string, bounds: Bounds,
  scale: number, zoom: number, limit = 18): CityPlacement[] {
  if (!places || !country || zoom < 5 || !Number.isFinite(scale) || scale <= 0) return [];
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  // Include a metropolitan edge even after its label/anchor leaves the viewport.
  const margin = Math.max(.7, 45 / scale);
  const candidates = places.features.filter((feature) => feature.properties.countryCode === country)
    .map((feature): CityPlacement => ({ id: feature.properties.id ?? feature.properties.code,
      code: country, name: feature.properties.namePt ?? feature.properties.name,
      point: project(feature.geometry.coordinates), capital: feature.properties.isCapital ?? false,
      rank: (feature.properties.labelRank ?? 6) + (feature.properties.minZoom ?? 5) / 10 }))
    .filter(({ point: [x, y] }) => x >= bounds.minX - margin && x <= bounds.maxX + margin
      && y >= bounds.minY - margin && y <= bounds.maxY + margin)
    .map((city) => ({ city, priority: city.rank * 2 - (city.capital ? 2 : 0)
      + Math.hypot(city.point[0] - centerX, city.point[1] - centerY) * scale * .04 }))
    .sort((a, b) => a.priority - b.priority || a.city.id.localeCompare(b.city.id));
  const selected: CityPlacement[] = [];
  // Fixed screen separation avoids hiding a city when crossing an arbitrary zoom threshold.
  const separation = zoom >= 14 ? 46 : 58;
  for (const { city } of candidates) {
    if (selected.length >= Math.min(18, Math.max(0, limit))) break;
    if (!selected.some((other) => Math.hypot(other.point[0] - city.point[0], other.point[1] - city.point[1]) * scale < separation)) {
      selected.push(city);
    }
  }
  return selected;
}

export function stableHash(text: string): number {
  let result = 2166136261;
  for (let index = 0; index < text.length; index++) result = Math.imul(result ^ text.charCodeAt(index), 16777619);
  return result >>> 0;
}
export function visualDelta(now: number, previous: number): number {
  return previous > 0 ? Math.max(0, Math.min(.05, (now - previous) / 1000)) : 0;
}
export function readWorldFocus(value: unknown): WorldFocus | undefined {
  if (!record(value) || typeof value.countryCode !== 'string' || !/^[A-Z0-9_-]{2,16}$/.test(value.countryCode)
    || typeof value.longitude !== 'number' || !Number.isFinite(value.longitude) || Math.abs(value.longitude) > 180
    || typeof value.latitude !== 'number' || !Number.isFinite(value.latitude) || Math.abs(value.latitude) > 90
    || (value.zoom !== undefined && (typeof value.zoom !== 'number' || !Number.isFinite(value.zoom)))) return undefined;
  return { countryCode: value.countryCode, longitude: value.longitude, latitude: value.latitude,
    zoom: Math.min(maximumWorldZoom, Math.max(1, Number(value.zoom ?? 192))) };
}
