import type { Bounds } from '../geography/map-geometry';

function valid(ring: readonly number[]): boolean {
  return ring.length >= 4 && ring.length % 2 === 0 && ring.every(Number.isFinite);
}

/** Display-only closed-ring DP. Never use this result as physical or selection authority. */
export function simplifySelectedBorderRing(ring: readonly number[], scale: number, tolerancePx: number): number[] {
  const original = [...ring];
  if (!valid(ring) || ring.length < 10 || !(scale > 0) || !Number.isFinite(scale)
    || !(tolerancePx > 0) || !Number.isFinite(tolerancePx)
    || ring[0] !== ring[ring.length - 2] || ring[1] !== ring[ring.length - 1]) return original;
  const count = ring.length / 2 - 1;
  const toleranceSquared = (tolerancePx / scale) ** 2;
  let split = 1; let farthest = 0;
  for (let i = 1; i < count; i++) {
    const distance = (ring[i * 2] - ring[0]) ** 2 + (ring[i * 2 + 1] - ring[1]) ** 2;
    if (distance > farthest) { farthest = distance; split = i; }
  }
  const keep = new Uint8Array(count); keep[0] = keep[split] = 1;
  const stack = [[0, split], [split, count]];
  while (stack.length) {
    const [first, last] = stack.pop()!;
    const ax = ring[first * 2]; const ay = ring[first * 2 + 1];
    const dx = ring[last * 2] - ax; const dy = ring[last * 2 + 1] - ay;
    const lengthSquared = dx * dx + dy * dy;
    let maximum = toleranceSquared; let candidate = -1;
    for (let i = first + 1; i < last; i++) {
      const px = ring[i * 2] - ax; const py = ring[i * 2 + 1] - ay;
      const t = lengthSquared ? Math.max(0, Math.min(1, (px * dx + py * dy) / lengthSquared)) : 0;
      const distance = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (distance > maximum) { maximum = distance; candidate = i; }
    }
    if (candidate >= 0) {
      keep[candidate] = 1; stack.push([first, candidate], [candidate, last]);
    }
  }
  if (keep.reduce((sum, value) => sum + value, 0) < 3) return original;
  const result: number[] = [];
  for (let i = 0; i < count; i++) if (keep[i]) result.push(ring[i * 2], ring[i * 2 + 1]);
  result.push(result[0], result[1]);
  return result;
}

function clip(ax: number, ay: number, dx: number, dy: number, bounds?: Bounds): [number, number] | null {
  if (!bounds) return [0, 1];
  let start = 0; let end = 1;
  for (const [p, q] of [[-dx, ax - bounds.minX], [dx, bounds.maxX - ax],
    [-dy, ay - bounds.minY], [dy, bounds.maxY - ay]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) start = Math.max(start, t); else end = Math.min(end, t);
    if (start > end) return null;
  }
  return [start, end];
}

/** Open ink polylines. Phase follows the whole source ring, including invisible segments. */
export function dashSelectedBorderRing(ring: readonly number[], scale: number,
  dashPx: number, gapPx: number, bounds?: Bounds): number[][] {
  if (!valid(ring) || !Number.isFinite(scale) || !(scale > 0) || !Number.isFinite(dashPx)
    || !(dashPx > 0) || !Number.isFinite(gapPx) || gapPx < 0) return [];
  if (bounds && (!Object.values(bounds).every(Number.isFinite)
    || bounds.minX > bounds.maxX || bounds.minY > bounds.maxY)) return [];
  const dash = dashPx / scale; const period = (dashPx + gapPx) / scale;
  if (!(period > 0) || !Number.isFinite(period)) return [];
  const runs: number[][] = []; let phase = 0;
  let mayJoin = false;
  for (let i = 2; i < ring.length; i += 2) {
    const ax = ring[i - 2]; const ay = ring[i - 1];
    const dx = ring[i] - ax; const dy = ring[i + 1] - ay;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    const interval = clip(ax, ay, dx, dy, bounds);
    if (interval) {
      const [start, end] = interval;
      const offset = length * start; const visibleLength = length * (end - start);
      const localPhase = (phase + offset % period) % period;
      let position = -localPhase;
      while (position < visibleLength) {
        const from = Math.max(0, position); const to = Math.min(visibleLength, position + dash);
        if (to > from) {
          const t0 = start + from / length; const t1 = start + to / length;
          const x0 = ax + dx * t0; const y0 = ay + dy * t0;
          const x1 = ax + dx * t1; const y1 = ay + dy * t1;
          const previous = runs.at(-1);
          if (mayJoin && from === 0 && previous
            && Math.hypot(previous.at(-2)! - x0, previous.at(-1)! - y0) < 1e-9) previous.push(x1, y1);
          else runs.push([x0, y0, x1, y1]);
          mayJoin = to === visibleLength && end === 1;
        } else mayJoin = false;
        position += period;
        if (position < visibleLength) mayJoin = false;
      }
      if (end < 1 || visibleLength === 0) mayJoin = false;
    } else mayJoin = false;
    phase = (phase + length % period) % period;
  }
  return runs;
}
