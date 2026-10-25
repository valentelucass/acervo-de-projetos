import { project } from '../geography/map-geometry';
import type { Bounds, PlaceData } from '../geography/map-geometry';
import { stableHash } from '../geography/pixel-world-geometry';
import { cityLightScreenWidth } from './city-light-geometry';
import type { CityLightAnchor } from './city-light-geometry';
import { regionalLightScaleOpacity } from './regional-night-light-source';

export const maximumVisibleCityLocalityLights = 128;
export interface CityLocalityLightView {
  bounds: Bounds;
  scale: number;
  zoom: number;
  haloAllowed?: boolean;
  /** Actual rendered facade coverage, keyed by original locality identity. */
  detailOpacity?: (sourceId: string, point: readonly [number, number]) => number;
}
export interface PreparedCityLocalityLights {
  visible(view: CityLocalityLightView): readonly CityLightAnchor[];
}
interface RankedLight { sourceId: string; anchor: CityLightAnchor; hash: number }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function id(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 2048;
}
function rank(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
function compareText(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }
function compare(a: RankedLight, b: RankedLight): number {
  return a.anchor.priority - b.anchor.priority || a.hash - b.hash || compareText(a.anchor.id, b.anchor.id)
    || a.anchor.point[0] - b.anchor.point[0] || a.anchor.point[1] - b.anchor.point[1]
    || (a.anchor.screenSize ?? 0) - (b.anchor.screenSize ?? 0);
}

function prepareFeature(feature: unknown): RankedLight | undefined {
  if (!record(feature) || feature.type !== 'Feature' || !record(feature.properties)
    || !record(feature.geometry) || feature.geometry.type !== 'Point') return undefined;
  const properties = feature.properties;
  const sourceId = id(properties.id) ? properties.id : properties.code;
  const point = feature.geometry.coordinates;
  if (!id(sourceId) || !Array.isArray(point) || point.length !== 2
    || !Number.isFinite(point[0]) || !Number.isFinite(point[1])
    || point[0] < -180 || point[0] > 180 || point[1] < -85 || point[1] > 85
    || (properties.labelRank !== undefined && !rank(properties.labelRank))
    || (properties.minZoom !== undefined && !rank(properties.minZoom))
    || (properties.isCapital !== undefined && typeof properties.isCapital !== 'boolean')) return undefined;
  // Source ranks describe cartographic importance only. Bounds keep pathological
  // metadata finite without turning population or energy into an inferred density.
  const labelRank = Math.min(1000, Number(properties.labelRank ?? 6));
  const minZoom = Math.min(1000, Number(properties.minZoom ?? 5));
  // Native minimum display scale carries the worldwide salience. LABELRANK alone
  // is heterogeneous (London=5, many small towns=1), so it is a secondary weight.
  const priority = minZoom * 2 + labelRank * .2 + (properties.isCapital ? 0 : .75);
  const lightId = `locality:${sourceId}`;
  const worldPoint = project([point[0], point[1]]);
  Object.freeze(worldPoint);
  return { sourceId, hash: stableHash(lightId), anchor: {
    id: lightId, point: worldPoint, kind: 'locality', width: .001,
    screenSize: 5, opacity: 1, priority,
  } };
}

/** One illustrative point per existing geographic locality, prepared once from
 * the supplied asset. No requests, structures, population, clock or sprites are
 * created here. Neither country selection nor viewport distance affects ranking. */
export function prepareCityLocalityLights(places: PlaceData): PreparedCityLocalityLights {
  const unique = new Map<string, RankedLight>();
  if (record(places) && places.type === 'FeatureCollection' && Array.isArray(places.features)) {
    for (const feature of places.features) {
      const candidate = prepareFeature(feature);
      if (!candidate) continue;
      const previous = unique.get(candidate.anchor.id);
      if (!previous || compare(candidate, previous) < 0) unique.set(candidate.anchor.id, candidate);
    }
  }
  const ordered = [...unique.values()].sort(compare);
  return {
    visible(view) {
      const bounds = view?.bounds;
      if (!bounds || ![bounds.minX, bounds.minY, bounds.maxX, bounds.maxY, view.scale, view.zoom].every(Number.isFinite)
        || bounds.minX >= bounds.maxX || bounds.minY >= bounds.maxY
        || !Number.isFinite(bounds.maxX - bounds.minX) || !Number.isFinite(bounds.maxY - bounds.minY)
        || view.scale <= 0 || !Number.isFinite(5 / view.scale) || view.zoom <= 0) return [];
      const scaleOpacity = regionalLightScaleOpacity(view.zoom);
      if (scaleOpacity <= 0) return [];
      const visible: CityLightAnchor[] = [];
      for (const { anchor, sourceId } of ordered) {
        // Shared final rendered diameter, not the unbounded world footprint.
        const pixels = cityLightScreenWidth(anchor, view.scale, view.haloAllowed ?? true);
        if (pixels <= 0) continue;
        const margin = pixels / (2 * view.scale);
        const [x, y] = anchor.point;
        if (x + margin < bounds.minX || x - margin > bounds.maxX
          || y + margin < bounds.minY || y - margin > bounds.maxY) continue;
        const coverage = view.detailOpacity?.(sourceId, anchor.point) ?? 0;
        const opacity = scaleOpacity * (Number.isFinite(coverage) ? 1 - Math.max(0, Math.min(1, coverage)) : 1);
        if (opacity <= 0) continue;
        visible.push({ ...anchor, point: [...anchor.point], opacity });
        if (visible.length === maximumVisibleCityLocalityLights) break;
      }
      return visible;
    },
  };
}
