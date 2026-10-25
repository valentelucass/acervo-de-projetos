/** Presentation only. Values never advance the campaign or a visual clock. */
export interface AmbientPhase {
  /** LOCAL phase at the camera. 0 midnight, .25 dawn, .5 noon, .75 dusk; wraps at 1.
   * A global solar phase must be converted by the host using longitude first. */
  phase01?: number;
  /** Effective LOCAL light from the host. 0 dark, 1 daylight.
   * Required for Sempre dia: pass 1 even when the retained phase is nighttime. */
  daylight01?: number;
}
export interface AmbientEnvironment {
  ocean: number;
  land: number;
  inlandWater: number;
  /** Fraction of the entire footprint, already limited to confirmed land. */
  vegetation: number;
}
export interface AmbientFrame extends AmbientPhase {
  zoom: number;
  environment: AmbientEnvironment;
}
export interface AmbientMix {
  wind: number;
  ocean: number;
  surf: number;
  foliage: number;
  gulls: number;
  birds: number;
  night: number;
}
export const quietEnvironment: AmbientEnvironment = { ocean: 0, land: 0, inlandWater: 0, vegetation: 0 };
export function unit(value: number): number { return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0; }
function smooth(low: number, high: number, value: number): number {
  const t = unit((value - low) / (high - low));
  return t * t * (3 - 2 * t);
}
export function daylightAt(phase: AmbientPhase): number {
  if (phase.daylight01 !== undefined) return unit(phase.daylight01);
  // Missing clock preserves a neutral daytime presentation, never starts one.
  if (phase.phase01 === undefined || !Number.isFinite(phase.phase01)) return 1;
  const p = ((phase.phase01 % 1) + 1) % 1;
  return smooth(-.18, .18, -Math.cos(p * Math.PI * 2));
}
export function normalizedEnvironment(value: AmbientEnvironment): AmbientEnvironment {
  let ocean = unit(value.ocean), land = unit(value.land), inlandWater = unit(value.inlandWater);
  const total = ocean + land + inlandWater;
  if (total > 1) { ocean /= total; land /= total; inlandWater /= total; }
  return { ocean, land, inlandWater, vegetation: Math.min(land, unit(value.vegetation)) };
}
/** Continuous zoom envelopes, with no discrete biome/scene switching. */
export function mixForFrame(frame: AmbientFrame): AmbientMix {
  const zoom = Number.isFinite(frame.zoom) ? Math.max(1, Math.min(256, frame.zoom)) : 1;
  const reveal = smooth(1.8, 7.2, Math.log2(zoom));
  const local = smooth(4, 7.5, Math.log2(zoom));
  const e = normalizedEnvironment(frame.environment);
  const shore = unit(4 * e.ocean * e.land);
  const forest = e.vegetation * (1 - shore * .7);
  const night = 1 - daylightAt(frame);
  // The base stays restrained. Ocean retreats as the shore becomes audible.
  return {
    wind: .29 * (1 - reveal) + .055 * reveal,
    ocean: .27 * e.ocean * reveal * (1 - shore * .58),
    surf: .31 * shore * local,
    foliage: .22 * forest * local,
    gulls: .25 * shore * local * (1 - night * .88),
    birds: .23 * forest * local * (1 - night),
    night,
  };
}

export type AmbientSurface = 'ocean' | 'inland-water' | 'land' | 'unknown';
export interface AmbientPoint { surface: AmbientSurface; vegetated?: boolean }
export interface AmbientCamera extends AmbientPhase { zoom: number; center: readonly [number, number] }
export interface AmbientSamplerOptions {
  /** Read prepared classifications only. Must not fetch or prepare geometry. */
  sample: (point: readonly [number, number]) => AmbientPoint;
}
/** Call from the existing presentation tick; geometry probes run at most 4 Hz.
 * Coordinates are projected world degrees (same as map camera), not lon/lat.
 * Classification changes already cached by the host may call invalidate(). */
export function createAmbientSampler({ sample }: AmbientSamplerOptions) {
  let lastTime = -Infinity;
  let lastCamera: AmbientCamera | undefined;
  let environment = { ...quietEnvironment };
  let invalid = true;
  return {
    invalidate() { invalid = true; },
    update(camera: AmbientCamera, elapsedMs: number): AmbientMix {
      const zoom = Number.isFinite(camera.zoom) ? Math.max(1, Math.min(256, camera.zoom)) : 1;
      const radius = Math.min(.45, 8 / zoom);
      const [x, y] = camera.center;
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        environment = { ...quietEnvironment };
        lastCamera = undefined;
        invalid = true;
        return mixForFrame({ ...camera, zoom, environment });
      }
      const moved = !lastCamera || Math.hypot(x - lastCamera.center[0], y - lastCamera.center[1]) > radius * .2
        || Math.abs(Math.log2(zoom / Math.max(1, lastCamera.zoom))) > .12;
      if (Number.isFinite(elapsedMs) && (elapsedMs < lastTime || elapsedMs - lastTime >= 250)
        && (moved || invalid)) {
        const next = { ...quietEnvironment };
        for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-.7, -.7], [.7, -.7], [-.7, .7], [.7, .7]]) {
          // Respect map extent; do not wrap the host's clamped camera.
          const point = sample([Math.max(0, Math.min(360, x + dx * radius)), Math.max(-5, Math.min(175, y + dy * radius))]);
          if (point.surface === 'ocean') next.ocean += 1 / 9;
          if (point.surface === 'inland-water') next.inlandWater += 1 / 9;
          if (point.surface === 'land') { next.land += 1 / 9; if (point.vegetated) next.vegetation += 1 / 9; }
        }
        environment = next;
        lastCamera = { ...camera, zoom, center: [x, y] };
        lastTime = elapsedMs;
        invalid = false;
      }
      return mixForFrame({ ...camera, zoom, environment });
    },
  };
}
