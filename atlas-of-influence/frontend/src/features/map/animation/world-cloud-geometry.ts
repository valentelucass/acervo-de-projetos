import type { Bounds, Coordinate } from '../geography/map-geometry';
import { stableHash } from '../geography/pixel-world-geometry';

export const worldCloudSeed = 713029;
export const maximumVisibleWorldClouds = 24;
export const maximumVisibleWorldCloudGroups = 6;
export const cloudWorldBounds: Readonly<Bounds> = { minX: 0, minY: -5, maxX: 360, maxY: 175 };
export const worldCloudStyles = [
  { id: 'compact-cumulus', width: 1536, height: 1024 },
  { id: 'low-banks', width: 2098, height: 749 },
  { id: 'thin-sparse', width: 2100, height: 749 },
  { id: 'dense-shadowed', width: 1902, height: 827 },
] as const;
export type WorldCloudStyleId = typeof worldCloudStyles[number]['id'];
// Keep the complete authoring catalog for provenance; the rejected reference stays out of runtime selection.
export const activeWorldCloudStyles = worldCloudStyles.filter((style) => style.id !== 'compact-cumulus');
export type WorldCloudTier = 'macro' | 'regional' | 'local';
export interface WorldCloudView { bounds: Bounds; scale: number; zoom: number }
export interface WorldCloudAnchor {
  id: string;
  groupId: string;
  memberIndex: number;
  memberCount: number;
  tier: WorldCloudTier;
  origin: Coordinate;
  width: number;
  height: number;
  opacity: number;
  flipX: number;
  style: WorldCloudStyleId;
  windSpeed: number;
  priority: number;
}
export interface WorldCloudPlacement { anchor: WorldCloudAnchor; renderId: string; point: Coordinate; alpha: number }

const fields = [
  { tier: 'macro', cell: 65, minimumWidth: 10, maximumWidth: 15, coverage: .86, windSpeed: .15 },
  { tier: 'regional', cell: 4.8, minimumWidth: .55, maximumWidth: 1, coverage: .92, windSpeed: .03 },
  { tier: 'local', cell: .48, minimumWidth: .12, maximumWidth: .22, coverage: .94, windSpeed: .006 },
] as const;
const worldWidth = cloudWorldBounds.maxX - cloudWorldBounds.minX;
const maximumStyleAspect = Math.max(...worldCloudStyles.map((style) => style.height / style.width));
const formation: readonly Coordinate[] = [[-.86, -.10], [-.18, -.32], [.50, .08], [-.42, .34], [1.02, .30]];

function visualTime(elapsedSeconds: number): number {
  return Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
}

/** Inverse advection queries the source cells, splitting only at the world's seam. */
function sourceColumns(minX: number, maxX: number, cell: number, windOffset: number): number[] {
  const count = Math.ceil(worldWidth / cell);
  const span = maxX - minX;
  if (span >= worldWidth) return Array.from({ length: count }, (_, index) => index);
  const start = ((minX - windOffset) % worldWidth + worldWidth) % worldWidth;
  const intervals = start + span < worldWidth ? [[start, start + span]]
    : [[start, worldWidth], [0, start + span - worldWidth]];
  const columns = new Set<number>();
  for (const [left, right] of intervals) {
    for (let column = Math.floor(left / cell); column <= Math.min(count - 1, Math.floor(right / cell)); column++) {
      columns.add(column);
    }
  }
  return [...columns].sort((a, b) => a - b);
}

function smoothStep(start: number, end: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}
export function worldCloudWeight(tier: WorldCloudTier, zoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= 0) return 0;
  const regional = smoothStep(3, 10, zoom);
  const local = smoothStep(40, 90, zoom);
  return tier === 'macro' ? 1 - regional : tier === 'regional' ? regional * (1 - local) : local;
}

interface CloudFieldQuery {
  field: typeof fields[number];
  columns: number[];
  firstRow: number;
  lastRow: number;
}

function cloudFieldQueries(bounds: Bounds, zoom: number, elapsedSeconds: number): CloudFieldQuery[] {
  if (![bounds.minX, bounds.minY, bounds.maxX, bounds.maxY].every(Number.isFinite)
    || bounds.minX > bounds.maxX || bounds.minY > bounds.maxY
    || bounds.maxX < cloudWorldBounds.minX || bounds.minX > cloudWorldBounds.maxX
    || bounds.maxY < cloudWorldBounds.minY || bounds.minY > cloudWorldBounds.maxY) return [];
  const queries: CloudFieldQuery[] = [];
  const time = visualTime(elapsedSeconds);
  for (const field of fields) {
    if (worldCloudWeight(field.tier, zoom) <= .0001) continue;
    // Include formation offsets, member jitter and half of the largest scaled member.
    const marginX = field.maximumWidth * 1.95;
    const marginY = field.maximumWidth * maximumStyleAspect * 1.10;
    const columns = sourceColumns(Math.max(0, bounds.minX) - marginX,
      Math.min(360, bounds.maxX) + marginX, field.cell, field.windSpeed * time % worldWidth);
    const firstRow = Math.max(0, Math.floor((bounds.minY + 5 - marginY) / field.cell));
    const lastRow = Math.min(Math.ceil(180 / field.cell) - 1, Math.floor((bounds.maxY + 5 + marginY) / field.cell));
    queries.push({ field, columns, firstRow, lastRow });
  }
  return queries;
}

/** Same key means the same complete source cells, even while their members move. */
export function worldCloudCandidateKey(bounds: Bounds, zoom: number, seed = worldCloudSeed,
  elapsedSeconds = 0): string {
  return `${seed}|${cloudFieldQueries(bounds, zoom, elapsedSeconds).map(({ field, columns, firstRow, lastRow }) =>
    `${field.tier}:${firstRow}:${lastRow}:${columns.join(',')}`).join('|')}`;
}

/** Source cells own complete, same-style formations; camera queries never regroup their pieces. */
export function worldCloudCandidates(bounds: Bounds, zoom: number, seed = worldCloudSeed,
  elapsedSeconds = 0): WorldCloudAnchor[] {
  const result: WorldCloudAnchor[] = [];
  for (const { field, columns, firstRow, lastRow } of cloudFieldQueries(bounds, zoom, elapsedSeconds)) {
    for (let row = firstRow; row <= lastRow; row++) for (const column of columns) {
      const groupId = `${field.tier}:${column}:${row}`;
      const random = (part: string) => stableHash(`${seed}:${groupId}:${part}`) / 4294967296;
      if (random('coverage') > field.coverage) continue;
      const baseWidth = field.minimumWidth + random('width') * (field.maximumWidth - field.minimumWidth);
      const selectedStyle = worldCloudStyles[Math.floor(random('style') * worldCloudStyles.length)];
      // Preserve existing permitted groups; only the rejected choice receives a seeded replacement.
      const style = activeWorldCloudStyles.find((candidate) => candidate.id === selectedStyle.id)
        ?? activeWorldCloudStyles[Math.floor(random('replacement-style') * activeWorldCloudStyles.length)];
      const baseHeight = baseWidth * style.height / style.width;
      const memberCount = 3 + Math.floor(random('member-count') * 3);
      // The final partial cell must keep its source inside that cell, not wrap it to column zero.
      const columnWidth = Math.min(field.cell, 360 - column * field.cell);
      const rowHeight = Math.min(field.cell, 180 - row * field.cell);
      const x = column * field.cell + (.30 + random('x') * .40) * columnWidth;
      const sourceY = -5 + row * field.cell + (.30 + random('y') * .40) * rowHeight;
      const pieces = formation.slice(0, memberCount).map(([offsetX, offsetY], memberIndex) => {
        const width = baseWidth * (.78 + random(`member:${memberIndex}:scale`) * .34);
        return { memberIndex, width, height: width * style.height / style.width,
          offsetX: (offsetX + (random(`member:${memberIndex}:x`) - .5) * .20) * baseWidth,
          offsetY: (offsetY + (random(`member:${memberIndex}:y`) - .5) * .16) * baseHeight };
      });
      const top = Math.min(...pieces.map((piece) => piece.offsetY - piece.height / 2));
      const bottom = Math.max(...pieces.map((piece) => piece.offsetY + piece.height / 2));
      const y = Math.max(-5 - top, Math.min(175 - bottom, sourceY));
      const firstFlipX = random('flip') < .5 ? -1 : 1;
      for (const piece of pieces) result.push({ id: `${groupId}:${piece.memberIndex}`, groupId,
        memberIndex: piece.memberIndex, memberCount, tier: field.tier,
        origin: [x + piece.offsetX, y + piece.offsetY], width: piece.width, height: piece.height,
        style: style.id, windSpeed: field.windSpeed, opacity: .54 + random('opacity') * .24,
        flipX: firstFlipX * (piece.memberIndex % 2 === 0 ? 1 : -1), priority: random('priority') });
    }
  }
  return result;
}

/**
 * Unwrapped position stays continuous and travels east at constant speed.
 * Geographic seam copies belong to culling, never to this camera-independent path.
 */
export function worldCloudPosition(anchor: WorldCloudAnchor, elapsedSeconds: number): Coordinate {
  return [anchor.origin[0] + visualTime(elapsedSeconds) * anchor.windSpeed, anchor.origin[1]];
}

export function visibleWorldClouds(candidates: readonly WorldCloudAnchor[], bounds: Bounds, zoom: number,
  elapsedSeconds: number, limit = maximumVisibleWorldClouds): WorldCloudPlacement[] {
  if (![bounds.minX, bounds.minY, bounds.maxX, bounds.maxY].every(Number.isFinite)
    || bounds.minX > bounds.maxX || bounds.minY > bounds.maxY
    || bounds.maxX < 0 || bounds.minX > 360 || bounds.maxY < -5 || bounds.minY > 175) return [];
  const grouped = new Map<string, WorldCloudAnchor[]>();
  for (const anchor of candidates) {
    const members = grouped.get(anchor.groupId) ?? [];
    members.push(anchor); grouped.set(anchor.groupId, members);
  }
  const groups: { anchor: WorldCloudAnchor; alpha: number; score: number; placements: WorldCloudPlacement[] }[] = [];
  for (const members of grouped.values()) {
    const first = members[0];
    const alpha = first.opacity * worldCloudWeight(first.tier, zoom);
    if (alpha <= .001) continue;
    const positioned = members.map((anchor) => ({ anchor, point: worldCloudPosition(anchor, elapsedSeconds) }));
    const top = Math.min(...positioned.map(({ anchor, point }) => point[1] - anchor.height / 2));
    const bottom = Math.max(...positioned.map(({ anchor, point }) => point[1] + anchor.height / 2));
    if (bottom < bounds.minY || top > bounds.maxY) continue;
    const left = Math.min(...positioned.map(({ anchor, point }) => point[0] - anchor.width / 2));
    const right = Math.max(...positioned.map(({ anchor, point }) => point[0] + anchor.width / 2));
    if (Math.ceil((Math.max(0, bounds.minX) - right) / worldWidth)
      > Math.floor((Math.min(360, bounds.maxX) - left) / worldWidth)) continue;
    const placements: WorldCloudPlacement[] = [];
    for (const { anchor, point } of positioned) {
      if (point[1] + anchor.height / 2 < bounds.minY || point[1] - anchor.height / 2 > bounds.maxY) continue;
      const firstCopy = Math.ceil((Math.max(0, bounds.minX) - anchor.width / 2 - point[0]) / worldWidth);
      const lastCopy = Math.floor((Math.min(360, bounds.maxX) + anchor.width / 2 - point[0]) / worldWidth);
      for (let copy = firstCopy; copy <= lastCopy; copy++) {
        placements.push({ anchor, alpha, renderId: `${anchor.id}:${copy}`,
          point: [point[0] + copy * worldWidth, point[1]] });
      }
    }
    if (placements.length) {
      const totalArea = members.reduce((area, anchor) => area + anchor.width * anchor.height, 0);
      const visibleArea = placements.reduce((area, { anchor, point }) => area
        + Math.max(0, Math.min(360, bounds.maxX, point[0] + anchor.width / 2)
          - Math.max(0, bounds.minX, point[0] - anchor.width / 2))
        * Math.max(0, Math.min(bounds.maxY, point[1] + anchor.height / 2)
          - Math.max(bounds.minY, point[1] - anchor.height / 2)), 0);
      // Favour readable formations over a lone edge remnant, without moving or retyping either.
      const score = alpha * (.25 + .75 * Math.min(1, visibleArea / totalArea));
      groups.push({ anchor: first, alpha, score, placements });
    }
  }
  groups.sort((a, b) => b.score - a.score || a.anchor.priority - b.anchor.priority
    || a.anchor.id.localeCompare(b.anchor.id));
  const budget = Number.isFinite(limit) ? Math.min(maximumVisibleWorldClouds, Math.max(0, Math.floor(limit))) : 0;
  const visible: WorldCloudPlacement[] = [];
  let admittedGroups = 0;
  for (const group of groups) {
    // All visible members and seam copies of a formation enter the single budget together.
    if (admittedGroups < maximumVisibleWorldCloudGroups && visible.length + group.placements.length <= budget) {
      visible.push(...group.placements); admittedGroups++;
    }
  }
  return visible;
}
