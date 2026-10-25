import type { Bounds, Coordinate } from '../geography/map-geometry';
import { stableHash } from '../geography/pixel-world-geometry';

/** An already rendered and geographically clipped road segment. This module
 * never creates roads or infers infrastructure from settlements or statistics. */
export interface StreetLightSegment {
  id: string;
  a: Coordinate;
  b: Coordinate;
  /** Existing road width in map degrees. */
  width: number;
  opacity: number;
  /** Lower numbers have precedence. */
  priority: number;
}

export const maximumVisibleNightStreetSegments = 96;

function validPoint(value: unknown): value is Coordinate {
  // Read both indices explicitly: Array.every would accept sparse coordinates.
  return Array.isArray(value) && value.length === 2
    && Number.isFinite(value[0]) && Number.isFinite(value[1])
    && value[0] >= 0 && value[0] <= 360 && value[1] >= -5 && value[1] <= 175;
}

function validSegment(segment: StreetLightSegment): boolean {
  return Boolean(segment) && typeof segment.id === 'string'
    && segment.id.trim().length > 0 && segment.id.length <= 4096
    && validPoint(segment.a) && validPoint(segment.b)
    && (segment.a[0] !== segment.b[0] || segment.a[1] !== segment.b[1])
    && Number.isFinite(segment.width) && segment.width > 0 && segment.width <= .02
    && Number.isFinite(segment.opacity) && segment.opacity > 0 && segment.opacity <= 1
    && Number.isFinite(segment.priority) && segment.priority >= 0;
}

function validScale(scale: number): boolean { return Number.isFinite(scale) && scale > 0; }
function validBounds(bounds: Bounds): boolean {
  return Boolean(bounds)
    && [bounds.minX, bounds.minY, bounds.maxX, bounds.maxY].every(Number.isFinite)
    && bounds.minX < bounds.maxX && bounds.minY < bounds.maxY;
}
function compareText(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }
function compareSegments(a: StreetLightSegment, b: StreetLightSegment): number {
  return a.priority - b.priority || stableHash(a.id) - stableHash(b.id) || compareText(a.id, b.id)
    // Resolve a conflicting identity before viewport membership, so a pan cannot
    // choose a different geometry for that same road.
    || a.a[0] - b.a[0] || a.a[1] - b.a[1] || a.b[0] - b.b[0] || a.b[1] - b.b[1]
    || a.width - b.width || b.opacity - a.opacity;
}

/** Total solid stroke width in screen pixels. Drawing and selection share this bound. */
export function nightStreetScreenWidth(segment: StreetLightSegment, scale: number): number {
  if (!validSegment(segment) || !validScale(scale)) return 0;
  return Math.min(2.5, Math.max(1.5, segment.width * scale * 2));
}

/** Axis-aligned bound of the complete stroke, including its capped thickness. */
export function nightStreetBounds(segment: StreetLightSegment, scale: number): Bounds {
  const pixels = nightStreetScreenWidth(segment, scale);
  const radius = pixels / scale / 2;
  if (pixels <= 0 || !Number.isFinite(radius)) throw new RangeError('Invalid night street geometry or scale');
  const bounds = {
    minX: Math.min(segment.a[0], segment.b[0]) - radius,
    minY: Math.min(segment.a[1], segment.b[1]) - radius,
    maxX: Math.max(segment.a[0], segment.b[0]) + radius,
    maxY: Math.max(segment.a[1], segment.b[1]) + radius,
  };
  if (!validBounds(bounds)) throw new RangeError('Unrepresentable night street bounds');
  return bounds;
}

/** View-only preparation: canonical dedupe, full-stroke culling, then the fixed
 * physical budget. No solar time, camera-relative positions or persistent cache. */
export function selectNightStreetSegments(segments: readonly StreetLightSegment[], bounds: Bounds,
  scale: number, limit = maximumVisibleNightStreetSegments): StreetLightSegment[] {
  if (!Array.isArray(segments) || !validBounds(bounds) || !validScale(scale)
    || !Number.isFinite(limit) || limit < 1) return [];
  const budget = Math.min(maximumVisibleNightStreetSegments, Math.floor(limit));
  const unique = new Map<string, StreetLightSegment>();
  for (const segment of segments) {
    if (!validSegment(segment)) continue;
    const previous = unique.get(segment.id);
    if (!previous || compareSegments(segment, previous) < 0) unique.set(segment.id, segment);
  }
  const visible: StreetLightSegment[] = [];
  for (const segment of unique.values()) {
    let footprint: Bounds;
    try { footprint = nightStreetBounds(segment, scale); } catch { continue; }
    if (footprint.maxX < bounds.minX || footprint.minX > bounds.maxX
      || footprint.maxY < bounds.minY || footprint.minY > bounds.maxY) continue;
    visible.push(segment);
  }
  return visible.sort(compareSegments).slice(0, budget)
    .map((segment) => ({ ...segment, a: [...segment.a], b: [...segment.b] }));
}
