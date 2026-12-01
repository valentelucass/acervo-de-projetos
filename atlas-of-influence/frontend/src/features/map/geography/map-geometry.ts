export type Coordinate = [number, number];
export type GeographicBounds = [number, number, number, number];
export interface Bounds { minX: number; minY: number; maxX: number; maxY: number }
export interface MapProperties {
  code: string;
  name: string;
  id?: string;
  namePt?: string;
  countryCode?: string;
  labelPoint?: Coordinate;
  labelRank?: number;
  minZoom?: number;
  isCapital?: boolean;
}
type Ring = Coordinate[];
type Polygon = Ring[];
export interface MapFeature {
  type: 'Feature';
  properties: MapProperties;
  geometry: { type: 'Polygon'; coordinates: Polygon }
    | { type: 'MultiPolygon'; coordinates: Polygon[] };
}
export interface MapData { type: 'FeatureCollection'; features: MapFeature[] }
export interface PlaceFeature {
  type: 'Feature';
  properties: MapProperties;
  geometry: { type: 'Point'; coordinates: Coordinate };
}
export interface PlaceData { type: 'FeatureCollection'; features: PlaceFeature[] }
export interface PreparedPolygon {
  rings: number[][];
  bounds: Bounds;
  area: number;
  country: PreparedFeature;
}
export interface PreparedFeature {
  feature: MapFeature;
  polygons: PreparedPolygon[];
  bounds: Bounds;
  area: number;
  anchor: Coordinate;
}
export interface PreparedMap {
  features: PreparedFeature[];
  buckets: Map<string, PreparedPolygon[]>;
}
export interface TerrainTile {
  id: string;
  file: string;
  bounds: GeographicBounds;
  width: number;
  height: number;
}
export interface TerrainManifest {
  schemaVersion: 1;
  projection: 'equirectangular';
  base: { file: string; bounds: GeographicBounds; width: number; height: number };
  detail: { minZoom: number; maxResidentTiles: number; tiles: TerrainTile[] };
}
export interface RegionIndex {
  schemaVersion: 1;
  countries: { countryCode: string; file: string; features: number }[];
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function validCoordinate(value: unknown): value is Coordinate {
  return Array.isArray(value) && value.length >= 2
    && typeof value[0] === 'number' && Number.isFinite(value[0]) && Math.abs(value[0]) <= 180
    && typeof value[1] === 'number' && Number.isFinite(value[1]) && Math.abs(value[1]) <= 90;
}
function validGeographicBounds(value: unknown): value is GeographicBounds {
  return Array.isArray(value) && value.length === 4
    && value.every((part) => typeof part === 'number' && Number.isFinite(part))
    && value[0] >= -180 && value[2] <= 180 && value[1] >= -90 && value[3] <= 90
    && value[0] < value[2] && value[1] < value[3];
}
function validProperties(value: unknown): value is MapProperties {
  return record(value) && typeof value.code === 'string' && value.code.length > 0
    && typeof value.name === 'string' && value.name.length > 0
    && (value.labelPoint === undefined || validCoordinate(value.labelPoint))
    && (value.labelRank === undefined || (typeof value.labelRank === 'number' && Number.isFinite(value.labelRank)))
    && (value.minZoom === undefined || (typeof value.minZoom === 'number' && Number.isFinite(value.minZoom)));
}
function validRing(value: unknown): value is Ring {
  if (!Array.isArray(value) || value.length < 4 || !value.every(validCoordinate)) return false;
  const first = value[0];
  const last = value[value.length - 1];
  return first[0] === last[0] && first[1] === last[1];
}
function validPolygon(value: unknown): value is Polygon {
  return Array.isArray(value) && value.length > 0 && value.every(validRing);
}

export function readMap(value: unknown, level: 'country' | 'region' = 'country'): MapData {
  if (!record(value) || value.type !== 'FeatureCollection' || !Array.isArray(value.features)
    || value.features.length === 0) throw new Error('O arquivo de regiões está inválido.');
  const identifiers = new Set<string>();
  for (const feature of value.features) {
    if (!record(feature) || feature.type !== 'Feature' || !validProperties(feature.properties)
      || !record(feature.geometry)) throw new Error('A cartografia contém uma região incompatível.');
    const geometry = feature.geometry;
    if (!(geometry.type === 'Polygon' && validPolygon(geometry.coordinates))
      && !(geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)
        && geometry.coordinates.length > 0 && geometry.coordinates.every(validPolygon))) {
      throw new Error('A cartografia contém um polígono inválido.');
    }
    const properties = feature.properties;
    const identifier = level === 'country' ? properties.code : properties.id ?? properties.code;
    if (identifiers.has(identifier) || (level === 'region'
      && (typeof properties.countryCode !== 'string' || !properties.countryCode))) {
      throw new Error('A cartografia contém identificadores inconsistentes.');
    }
    identifiers.add(identifier);
  }
  return value as unknown as MapData;
}

export function readPlaces(value: unknown): PlaceData {
  if (!record(value) || value.type !== 'FeatureCollection' || !Array.isArray(value.features)) {
    throw new Error('O arquivo de cidades está inválido.');
  }
  for (const feature of value.features) {
    if (!record(feature) || feature.type !== 'Feature' || !validProperties(feature.properties)
      || !record(feature.geometry) || feature.geometry.type !== 'Point'
      || !validCoordinate(feature.geometry.coordinates)) throw new Error('A cartografia contém uma cidade inválida.');
  }
  return value as unknown as PlaceData;
}

// A single, complete equirectangular world; geographic seams remain at its edges.
export function project([longitude, latitude]: readonly number[]): Coordinate {
  return [longitude + 180, 85 - latitude];
}
export function geographicBounds([west, south, east, north]: GeographicBounds): Bounds {
  return { minX: west + 180, minY: 85 - north, maxX: east + 180, maxY: 85 - south };
}
export function intersects(a: Bounds, b: Bounds): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}
function includes(bounds: Bounds, [x, y]: Coordinate, margin = 0): boolean {
  return x >= bounds.minX - margin && x <= bounds.maxX + margin
    && y >= bounds.minY - margin && y <= bounds.maxY + margin;
}
function boundsOf(ring: number[]): Bounds {
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let index = 0; index < ring.length; index += 2) {
    bounds.minX = Math.min(bounds.minX, ring[index]);
    bounds.maxX = Math.max(bounds.maxX, ring[index]);
    bounds.minY = Math.min(bounds.minY, ring[index + 1]);
    bounds.maxY = Math.max(bounds.maxY, ring[index + 1]);
  }
  return bounds;
}
function ringArea(ring: number[]): number {
  let area = 0;
  for (let index = 0, previous = ring.length - 2; index < ring.length; previous = index, index += 2) {
    area += ring[previous] * ring[index + 1] - ring[index] * ring[previous + 1];
  }
  return Math.abs(area) / 2;
}
export function pointInRing(ring: number[], [x, y]: Coordinate): boolean {
  let inside = false;
  for (let index = 0, previous = ring.length - 2; index < ring.length; previous = index, index += 2) {
    const ax = ring[index];
    const ay = ring[index + 1];
    const bx = ring[previous];
    const by = ring[previous + 1];
    const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax);
    if (Math.abs(cross) < 1e-9 && x >= Math.min(ax, bx) && x <= Math.max(ax, bx)
      && y >= Math.min(ay, by) && y <= Math.max(ay, by)) return true;
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
function polygonContains(polygon: PreparedPolygon, point: Coordinate): boolean {
  return includes(polygon.bounds, point) && pointInRing(polygon.rings[0], point)
    && !polygon.rings.slice(1).some((ring) => pointInRing(ring, point));
}
function distanceToRing(ring: number[], [x, y]: Coordinate): number {
  let distance = Infinity;
  for (let index = 2; index < ring.length; index += 2) {
    const ax = ring[index - 2];
    const ay = ring[index - 1];
    const dx = ring[index] - ax;
    const dy = ring[index + 1] - ay;
    const length = dx * dx + dy * dy;
    const fraction = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length)) : 0;
    distance = Math.min(distance, Math.hypot(x - ax - fraction * dx, y - ay - fraction * dy));
  }
  return distance;
}

const bucketSize = 8;
export function prepareMap(map: MapData): PreparedMap {
  const buckets = new Map<string, PreparedPolygon[]>();
  const features = map.features.map((feature) => {
    const country: PreparedFeature = { feature, polygons: [], area: 0, anchor: [0, 0],
      bounds: { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity } };
    const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    country.polygons = polygons.map((polygon) => {
      const rings = polygon.map((ring) => ring.flatMap(project));
      const bounds = boundsOf(rings[0]);
      const area = Math.max(0, ringArea(rings[0]) - rings.slice(1).reduce((sum, ring) => sum + ringArea(ring), 0));
      const prepared = { rings, bounds, area, country };
      country.area += area;
      country.bounds.minX = Math.min(country.bounds.minX, bounds.minX);
      country.bounds.minY = Math.min(country.bounds.minY, bounds.minY);
      country.bounds.maxX = Math.max(country.bounds.maxX, bounds.maxX);
      country.bounds.maxY = Math.max(country.bounds.maxY, bounds.maxY);
      for (let x = Math.floor(bounds.minX / bucketSize); x <= Math.floor(bounds.maxX / bucketSize); x++) {
        for (let y = Math.floor(bounds.minY / bucketSize); y <= Math.floor(bounds.maxY / bucketSize); y++) {
          const key = `${x},${y}`;
          const entries = buckets.get(key) ?? [];
          entries.push(prepared);
          buckets.set(key, entries);
        }
      }
      return prepared;
    });
    const largest = country.polygons.reduce((a, b) => a.area >= b.area ? a : b);
    country.anchor = feature.properties.labelPoint ? project(feature.properties.labelPoint)
      : [(largest.bounds.minX + largest.bounds.maxX) / 2, (largest.bounds.minY + largest.bounds.maxY) / 2];
    return country;
  });
  return { features, buckets };
}

export function pickCountry(map: PreparedMap, point: Coordinate, tolerance = 0): PreparedFeature | undefined {
  const candidates = new Set<PreparedPolygon>();
  for (let x = Math.floor((point[0] - tolerance) / bucketSize); x <= Math.floor((point[0] + tolerance) / bucketSize); x++) {
    for (let y = Math.floor((point[1] - tolerance) / bucketSize); y <= Math.floor((point[1] + tolerance) / bucketSize); y++) {
      for (const polygon of map.buckets.get(`${x},${y}`) ?? []) candidates.add(polygon);
    }
  }
  let selected: PreparedPolygon | undefined;
  for (const polygon of candidates) {
    if (polygonContains(polygon, point) && (!selected || polygon.area < selected.area)) selected = polygon;
  }
  if (selected || tolerance <= 0) return selected?.country;
  let closest = tolerance;
  for (const polygon of candidates) {
    // Enlarge only tiny islands, never a continental border or a polygon's lake.
    if (polygon.area > tolerance * tolerance * 20 || !includes(polygon.bounds, point, tolerance)
      || polygon.rings.slice(1).some((ring) => pointInRing(ring, point))) continue;
    const distance = distanceToRing(polygon.rings[0], point);
    if (distance <= closest) { closest = distance; selected = polygon; }
  }
  return selected?.country;
}

export function readTerrainManifest(value: unknown): TerrainManifest {
  if (!record(value) || value.schemaVersion !== 1 || value.projection !== 'equirectangular'
    || !record(value.base) || typeof value.base.file !== 'string' || !/^[a-z0-9-]+\.(jpg|png)$/.test(value.base.file)
    || !validGeographicBounds(value.base.bounds)
    || !Number.isInteger(value.base.width) || !Number.isInteger(value.base.height)
    || Number(value.base.width) < 1 || Number(value.base.height) < 1
    || !record(value.detail) || !Array.isArray(value.detail.tiles)
    || typeof value.detail.minZoom !== 'number' || !Number.isFinite(value.detail.minZoom)
    || !Number.isInteger(value.detail.maxResidentTiles) || Number(value.detail.maxResidentTiles) < 1
    || Number(value.detail.maxResidentTiles) > 8) throw new Error('O manifesto de relevo está inválido.');
  const ids = new Set<string>();
  for (const tile of value.detail.tiles) {
    if (!record(tile) || typeof tile.id !== 'string' || ids.has(tile.id)
      || typeof tile.file !== 'string' || !/^tiles\/[a-z0-9-]+\.(jpg|png)$/.test(tile.file)
      || !validGeographicBounds(tile.bounds)
      || !Number.isInteger(tile.width) || !Number.isInteger(tile.height)
      || Number(tile.width) < 1 || Number(tile.height) < 1
      || Number(tile.width) > 8192 || Number(tile.height) > 8192) throw new Error('O relevo contém um recorte inválido.');
    ids.add(tile.id);
  }
  return value as unknown as TerrainManifest;
}

export function readRegionIndex(value: unknown): RegionIndex {
  if (!record(value) || value.schemaVersion !== 1 || !Array.isArray(value.countries)) {
    throw new Error('O índice de regiões está inválido.');
  }
  const countries = new Set<string>();
  for (const entry of value.countries) {
    if (!record(entry) || typeof entry.countryCode !== 'string' || !entry.countryCode
      || countries.has(entry.countryCode) || typeof entry.file !== 'string'
      || !/^regions\/[A-Z0-9_-]+\.json$/.test(entry.file)
      || !Number.isInteger(entry.features) || Number(entry.features) < 0) {
      throw new Error('O índice contém uma referência regional inválida.');
    }
    countries.add(entry.countryCode);
  }
  return value as unknown as RegionIndex;
}

export function visibleTerrainTiles(tiles: TerrainTile[], viewport: Bounds, limit: number): TerrainTile[] {
  const centerX = (viewport.minX + viewport.maxX) / 2;
  const centerY = (viewport.minY + viewport.maxY) / 2;
  return tiles.filter((tile) => intersects(geographicBounds(tile.bounds), viewport))
    .map((tile) => {
      const bounds = geographicBounds(tile.bounds);
      return { tile, distance: Math.hypot((bounds.minX + bounds.maxX) / 2 - centerX,
        (bounds.minY + bounds.maxY) / 2 - centerY) };
    }).sort((a, b) => a.distance - b.distance || a.tile.id.localeCompare(b.tile.id))
    .slice(0, limit).map(({ tile }) => tile);
}
