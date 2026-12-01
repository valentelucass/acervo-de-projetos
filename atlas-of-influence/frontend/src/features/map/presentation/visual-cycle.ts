import type { LocalIllumination, MapVisualFrame } from './map-visual-types';

/** Presentation time only; the simulation month and saved world never enter this module. */
export const visualCycleDurationSeconds = 480;
export const defaultVisualPhase01 = .5;

const fullTurn = Math.PI * 2;
const radiansPerDegree = Math.PI / 180;
// A fixed artistic tilt gives the terminator geographic curvature, without a calendar or seasons.
const visualTiltRadians = 8 * radiansPerDegree;
const tiltSine = Math.sin(visualTiltRadians);
const tiltCosine = Math.cos(visualTiltRadians);

function smoothStep(start: number, end: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

/** Canonical [0, 1) phase; invalid input starts at Greenwich visual noon. */
export function normalizeVisualPhase(value: number): number {
  if (!Number.isFinite(value)) return defaultVisualPhase01;
  const phase = value % 1;
  // Avoid a negative zero, and avoid rounding small positive phases by adding one unnecessarily.
  const wrapped = phase < 0 ? phase + 1 : phase;
  return wrapped >= 1 || wrapped === 0 ? 0 : wrapped;
}

/** Longitude is periodic; reduce before division to keep very large finite input safe. */
function longitudePhase(longitude: number): number {
  return Number.isFinite(longitude) ? (longitude % 360) / 360 : 0;
}

/** The caller owns frame throttling/visibility. Positive deltas are never capped here. */
export function advanceVisualPhase(phase01: number, deltaSeconds: number, paused = false): number {
  const phase = normalizeVisualPhase(phase01);
  if (paused || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return phase;
  return normalizeVisualPhase(phase + (deltaSeconds % visualCycleDurationSeconds) / visualCycleDurationSeconds);
}

/** Greenwich phase needed for the requested local visual time at this longitude. */
export function phaseForLocalTime(localPhase01: number, longitude: number): number {
  return normalizeVisualPhase(normalizeVisualPhase(localPhase01) - longitudePhase(longitude));
}

/**
 * Approximate visual solar field, never astronomical/weather data.
 * Daylight and night are complementary. Twilight is an additional horizon mask,
 * so it does not join them in a three-way partition. Sample per geographic point,
 * not per country or screen; equal world positions always receive equal light.
 */
export function localIllumination(phase01: number, longitude: number, latitude: number): LocalIllumination {
  const localPhase01 = normalizeVisualPhase(normalizeVisualPhase(phase01) + longitudePhase(longitude));
  const latitudeDegrees = Number.isFinite(latitude) ? Math.max(-90, Math.min(90, latitude)) : 0;
  const latitudeRadians = latitudeDegrees * radiansPerDegree;
  const latitudeCosine = Math.abs(latitudeDegrees) === 90 ? 0 : Math.cos(latitudeRadians);
  const solarHeight = Math.sin(latitudeRadians) * tiltSine
    - latitudeCosine * tiltCosine * Math.cos(localPhase01 * fullTurn);
  const daylight01 = smoothStep(-.12, .12, solarHeight);
  return {
    localPhase01,
    daylight01,
    night01: 1 - daylight01,
    twilight01: 1 - smoothStep(0, .22, Math.abs(solarHeight)),
  };
}

/** Always-day frames keep their stored phase but illuminate every geographic point equally. */
export function illuminationForVisualFrame(frame: MapVisualFrame, longitude: number, latitude: number): LocalIllumination {
  if (frame.cycleEnabled === false) return { localPhase01: .5, daylight01: 1, night01: 0, twilight01: 0 };
  return localIllumination(frame.phase01, longitude, latitude);
}
