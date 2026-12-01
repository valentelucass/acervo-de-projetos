import type { Bounds } from '../geography/map-geometry';

function valid(bounds: Bounds): boolean {
  return Number.isFinite(bounds.minX) && Number.isFinite(bounds.minY)
    && Number.isFinite(bounds.maxX) && Number.isFinite(bounds.maxY)
    && bounds.minX < bounds.maxX && bounds.minY < bounds.maxY;
}

/** Exact union coverage for the small set of ready terrain chunks; a shared bounding box is insufficient. */
export function coversWorldBounds(coverage: readonly Bounds[], required: Bounds): boolean {
  if (!valid(required) || !coverage.length || coverage.some((bounds) => !valid(bounds))) return false;
  const rectangles: Bounds[] = [];
  const cuts = new Set([required.minX, required.maxX]);
  for (const bounds of coverage) {
    const minX = Math.max(bounds.minX, required.minX); const maxX = Math.min(bounds.maxX, required.maxX);
    const minY = Math.max(bounds.minY, required.minY); const maxY = Math.min(bounds.maxY, required.maxY);
    // Touching an edge contributes no area to the required viewport.
    if (minX >= maxX || minY >= maxY) continue;
    rectangles.push({ minX, minY, maxX, maxY }); cuts.add(minX); cuts.add(maxX);
  }
  const orderedCuts = [...cuts].sort((a, b) => a - b);
  for (let index = 1; index < orderedCuts.length; index++) {
    const left = orderedCuts[index - 1]; const right = orderedCuts[index];
    const intervals = rectangles.filter((bounds) => bounds.minX <= left && bounds.maxX >= right)
      .sort((a, b) => a.minY - b.minY);
    let reached = required.minY;
    for (const interval of intervals) {
      if (interval.minY > reached) return false;
      reached = Math.max(reached, interval.maxY);
      if (reached >= required.maxY) break;
    }
    if (reached < required.maxY) return false;
  }
  return true;
}
