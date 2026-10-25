import type { Bounds, Coordinate } from '../geography/map-geometry';
import { stableHash } from '../geography/pixel-world-geometry';

export type CityLightKind = 'window' | 'street' | 'port' | 'beacon' | 'locality';
export interface CityLightAnchor {
  id: string;
  point: Coordinate;
  /** Small core footprint in world degrees; final diameter uses cityLightScreenWidth. */
  width: number;
  kind: CityLightKind;
  opacity: number;
  /** Lower numbers have precedence when the visible pool is full. */
  priority: number;
  /** Optional total pixel diameter, including its halo; never changes world position. */
  screenSize?: number;
}
export interface CityLightStructure {
  id: string;
  /** Rendered ground anchor, following the miniature atlas's .5/.9 convention. */
  point: Coordinate;
  kind: 'houses' | 'towers' | 'industry' | 'port';
  width: number;
  height?: number;
  rotation?: number;
  opacity: number;
  priority?: number;
}

export const maximumVisibleCityLights = 512;
const maximumLightWidth = .02;
const maximumStructureWidth = .25;
const lightKinds: readonly CityLightKind[] = ['window', 'street', 'port', 'beacon', 'locality'];
const screenWidthLimits: Record<CityLightKind, number> = { window: 5, street: 4, port: 5, beacon: 4, locality: 5 };
// Sources already carry the visible structure's LOD alpha. Keep their tiny facade
// nuclei legible instead of shrinking a seven-texel material below one screen pixel.
const screenWidthFloors: Record<CityLightKind, number> = { window: 3, street: 2.5, port: 3, beacon: 2.5, locality: 3 };
type Slot = { x: number; y: number; kind: CityLightKind; width: number };
const facades: Record<CityLightStructure['kind'], { height: number; priority: number; slots: readonly Slot[] }> = {
  houses: { height: .85, priority: 2, slots: [
    { x: -.16, y: -.25, kind: 'window', width: .065 },
    { x: .16, y: -.25, kind: 'window', width: .065 },
  ] },
  towers: { height: 1.5, priority: 1, slots: [
    { x: -.14, y: -.60, kind: 'window', width: .055 },
    { x: .14, y: -.43, kind: 'window', width: .055 },
    { x: -.14, y: -.25, kind: 'window', width: .055 },
  ] },
  industry: { height: .65, priority: 2, slots: [
    { x: -.19, y: -.22, kind: 'window', width: .06 },
    { x: .24, y: -.58, kind: 'beacon', width: .05 },
  ] },
  port: { height: .6, priority: 1, slots: [
    { x: -.30, y: -.10, kind: 'port', width: .055 },
    { x: .05, y: -.10, kind: 'port', width: .055 },
    { x: .29, y: -.38, kind: 'beacon', width: .05 },
  ] },
};

function validId(id: unknown, maximum = 4096): id is string {
  return typeof id === 'string' && id.trim().length > 0 && id.length <= maximum;
}
function validPoint(point: unknown): point is Coordinate {
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)
    && point[0] >= 0 && point[0] <= 360 && point[1] >= -5 && point[1] <= 175;
}
function positive(value: unknown, maximum: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= maximum;
}
function validOpacity(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1;
}
function validPriority(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/** Decorative facade/quay lights only. The caller supplies structures actually drawn
 * after geographic clipping, LOD, scene replacement and the renderer's sprite budget.
 * No population, energy consumption, clock or camera state is inferred here. */
export function buildingLightAnchors(structure: CityLightStructure): CityLightAnchor[] {
  // Reserve room for the stable facade/slot suffix in the resulting light identity.
  if (!structure || !validId(structure.id, 2048) || !validPoint(structure.point)
    || !Object.hasOwn(facades, structure.kind) || !positive(structure.width, maximumStructureWidth)
    || !validOpacity(structure.opacity) || (structure.height !== undefined && !positive(structure.height, .5))
    || (structure.rotation !== undefined && !Number.isFinite(structure.rotation))
    || (structure.priority !== undefined && !validPriority(structure.priority))) return [];
  const facade = facades[structure.kind];
  const height = structure.height ?? structure.width * facade.height;
  const cosine = Math.cos(structure.rotation ?? 0); const sine = Math.sin(structure.rotation ?? 0);
  const anchors: CityLightAnchor[] = [];
  for (const slot of facade.slots) {
    const dx = slot.x * structure.width; const dy = slot.y * height;
    const point: Coordinate = [structure.point[0] + dx * cosine - dy * sine,
      structure.point[1] + dx * sine + dy * cosine];
    const width = Math.min(.003, structure.width * slot.width);
    if (!validPoint(point) || !positive(width, maximumLightWidth)) continue;
    anchors.push({ id: `${structure.id}:${structure.kind}:${slot.kind}:${slot.x}:${slot.y}`,
      point, width, kind: slot.kind,
      opacity: structure.opacity, priority: structure.priority ?? facade.priority });
  }
  return anchors;
}

function validAnchor(anchor: CityLightAnchor): boolean {
  return Boolean(anchor) && validId(anchor.id) && validPoint(anchor.point)
    && lightKinds.includes(anchor.kind) && positive(anchor.width, maximumLightWidth)
    && validOpacity(anchor.opacity) && validPriority(anchor.priority)
    && (anchor.screenSize === undefined || positive(anchor.screenSize, 8));
}
function compareText(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }
function compareAnchors(a: CityLightAnchor, b: CityLightAnchor): number {
  return a.priority - b.priority || stableHash(a.id) - stableHash(b.id) || compareText(a.id, b.id)
    // A malformed duplicate identity still selects one canonical geometry before culling.
    || compareText(a.kind, b.kind) || a.point[0] - b.point[0] || a.point[1] - b.point[1]
    || a.width - b.width || b.opacity - a.opacity || (a.screenSize ?? 0) - (b.screenSize ?? 0);
}

/** Total rendered pixel diameter, shared by drawing and culling. An explicit
 * screenSize overrides the world footprint; the operational view omits halos. */
export function cityLightScreenWidth(anchor: CityLightAnchor, scale: number, haloAllowed = true): number {
  if (!validAnchor(anchor) || !positive(scale, Number.MAX_VALUE)) return 0;
  const requested = anchor.screenSize ?? Math.max(screenWidthFloors[anchor.kind], anchor.width * 2 * scale);
  return Math.min(requested, haloAllowed ? screenWidthLimits[anchor.kind] : 2);
}

/** Culling precedes the physical pool budget. Ranking has no viewport-distance term:
 * panning changes membership, never an anchor's position or precedence. Duplicate
 * identities are resolved before culling so a pan cannot relocate the same light. */
export function visibleCityLights(anchors: readonly CityLightAnchor[], bounds: Bounds, scale: number,
  limit = maximumVisibleCityLights, haloAllowed = true): CityLightAnchor[] {
  if (!Array.isArray(anchors) || !bounds
    || ![bounds.minX, bounds.minY, bounds.maxX, bounds.maxY].every(Number.isFinite)
    || bounds.minX >= bounds.maxX || bounds.minY >= bounds.maxY
    || !positive(scale, Number.MAX_VALUE) || !Number.isFinite(limit) || limit < 1) return [];
  const budget = Math.min(maximumVisibleCityLights, Math.floor(limit));
  const unique = new Map<string, CityLightAnchor>();
  for (const anchor of anchors) {
    if (!validAnchor(anchor)) continue;
    const previous = unique.get(anchor.id);
    if (!previous || compareAnchors(anchor, previous) < 0) unique.set(anchor.id, anchor);
  }
  return [...unique.values()].filter((anchor) => {
    const pixels = cityLightScreenWidth(anchor, scale, haloAllowed);
    if (pixels <= 0) return false;
    const margin = pixels / (2 * scale);
    const [x, y] = anchor.point;
    return x + margin >= bounds.minX && x - margin <= bounds.maxX
      && y + margin >= bounds.minY && y - margin <= bounds.maxY;
  }).sort(compareAnchors).slice(0, budget).map((anchor) => ({ ...anchor, point: [...anchor.point] }));
}

/** Identity-stable dusk onset. The input is a local night amount, not a timestamp.
 * Full day is always dark; full night always reaches the supplied anchor's opacity. */
export function cityLightNightAmount(night01: number, id: string): number {
  if (!Number.isFinite(night01) || !validId(id)) return 0;
  const seed = stableHash(id) / 4294967296;
  const start = .20 + seed * .16; const end = .66 + seed * .14;
  const t = Math.max(0, Math.min(1, (night01 - start) / (end - start)));
  return t * t * (3 - 2 * t);
}
