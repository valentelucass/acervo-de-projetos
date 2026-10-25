import type { Coordinate } from '../geography/map-geometry';
import { stableHash } from '../geography/pixel-world-geometry';

export interface UrbanSmokeAnchor { id: string; point: Coordinate; width: number }
export interface UrbanSmokePuff { point: Coordinate; width: number; alpha: number }
export const maximumUrbanSmokeEmitters = 6;
export const urbanSmokePuffsPerEmitter = 3;
export const maximumUrbanSmokePuffs = maximumUrbanSmokeEmitters * urbanSmokePuffsPerEmitter;
export const urbanSmokeCycleSeconds = 6.4;

function validAnchor(anchor: UrbanSmokeAnchor): boolean {
  return typeof anchor.id === 'string' && anchor.id.length > 0 && anchor.point.length === 2
    && anchor.point.every(Number.isFinite) && Number.isFinite(anchor.width) && anchor.width > 0 && anchor.width <= .1;
}

/** The caller supplies visible chimneys in priority order; duplicates do not spend the small pool. */
export function selectUrbanSmokeAnchors(anchors: readonly UrbanSmokeAnchor[]): UrbanSmokeAnchor[] {
  const result: UrbanSmokeAnchor[] = [];
  const ids = new Set<string>();
  for (const anchor of anchors) {
    if (!validAnchor(anchor) || ids.has(anchor.id)) continue;
    result.push({ ...anchor, point: [...anchor.point] }); ids.add(anchor.id);
    if (result.length === maximumUrbanSmokeEmitters) break;
  }
  return result;
}

export function urbanSmokeDelta(deltaSeconds: number): number {
  return Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(.05, deltaSeconds)) : 0;
}

function smoothStep(start: number, end: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

/** World-space motion depends only on chimney identity and visual time, never the camera. */
export function urbanSmokePuff(anchor: UrbanSmokeAnchor, index: number, elapsedSeconds: number): UrbanSmokePuff | undefined {
  if (!validAnchor(anchor) || !Number.isInteger(index) || index < 0 || index >= urbanSmokePuffsPerEmitter) return undefined;
  const time = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) % urbanSmokeCycleSeconds : 0;
  const seed = stableHash(anchor.id) / 4294967296;
  const age = (time / urbanSmokeCycleSeconds + index / urbanSmokePuffsPerEmitter + seed) % 1;
  const drift = (.30 + seed * .13) * age + Math.sin(age * Math.PI * 2 + seed * 6) * .02 * age;
  return { point: [anchor.point[0] + drift * anchor.width, anchor.point[1] - age * anchor.width * .65],
    width: anchor.width * .11 * (.72 + age * 1.25),
    alpha: .42 * smoothStep(0, .15, age) * (1 - smoothStep(.35, 1, age)) };
}
