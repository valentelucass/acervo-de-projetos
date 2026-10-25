const clampOpacity = (value: number): number => Math.max(0, Math.min(1, value));

/** Deterministic scale transition; no clock or retained state. */
export function scaleFade(zoom: number, start: number, end: number): number {
  if (!Number.isFinite(zoom) || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  const amount = clampOpacity((zoom - start) / (end - start));
  return amount * amount * (3 - 2 * amount);
}

/** Nested world-lattice cohorts keep already established trees at full opacity. */
export function treeScaleOpacity(column: number, row: number, zoom: number): number {
  if (!Number.isInteger(column) || !Number.isInteger(row) || !Number.isFinite(zoom)) return 0;
  if (column % 4 === 0 && row % 4 === 0) return 1;
  if (column % 2 === 0 && row % 2 === 0) return scaleFade(zoom, 112, 144);
  return scaleFade(zoom, 224, 256);
}

const cityPriorityScales = [[24, 32], [48, 60], [96, 112], [144, 160]] as const;

/** A new priority begins transparent at its existing eligibility threshold. */
export function cityPriorityOpacity(priority: number, zoom: number): number {
  if (!Number.isInteger(priority) || priority < 0 || priority >= cityPriorityScales.length) return 0;
  const [start, end] = cityPriorityScales[priority];
  return scaleFade(zoom, start, end);
}

/** Constant-speed opacity approach, driven by the caller's existing visual clock. */
export function approachOpacity(current: number, target: number, deltaSeconds: number, durationSeconds = .22): number {
  const opacity = Number.isFinite(current) ? clampOpacity(current) : 0;
  const goal = Number.isFinite(target) ? clampOpacity(target) : opacity;
  if (!Number.isFinite(durationSeconds)) return opacity;
  if (durationSeconds <= 0) return goal;
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return opacity;
  const step = deltaSeconds / durationSeconds;
  return goal > opacity ? Math.min(goal, opacity + step) : Math.max(goal, opacity - step);
}
