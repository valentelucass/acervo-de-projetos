import { describe, expect, it, vi } from 'vitest';
import type { MapVisualFrame, MapVisualMode } from './map-visual-types';
import { advanceVisualPhase, defaultVisualPhase01, illuminationForVisualFrame, localIllumination, normalizeVisualPhase,
  phaseForLocalTime, visualCycleDurationSeconds } from './visual-cycle';

const phaseDistance = (a: number, b: number) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));

describe('presentation-only geographic visual cycle', () => {
  it('starts at Greenwich noon and runs a complete cycle in eight minutes', () => {
    expect(defaultVisualPhase01).toBe(.5);
    expect(visualCycleDurationSeconds).toBe(480);
    expect(advanceVisualPhase(.5, 120)).toBe(.75);
    expect(advanceVisualPhase(.5, 360)).toBe(.25);
    expect(advanceVisualPhase(.5, 480)).toBe(.5);
    expect(advanceVisualPhase(.5, 600)).toBe(.75);
  });

  it('canonicalizes cyclic and invalid phases without returning one or negative zero', () => {
    for (const [input, expected] of [[0, 0], [1, 0], [-1, 0], [2.25, .25], [-.25, .75],
      [Number.MIN_VALUE, Number.MIN_VALUE], [-Number.MIN_VALUE, 0], [Number.MAX_VALUE, 0]]) {
      expect(normalizeVisualPhase(input)).toBe(expected);
    }
    expect(Object.is(normalizeVisualPhase(-0), -0)).toBe(false);
    for (const invalid of [Number.NaN, Infinity, -Infinity]) {
      expect(normalizeVisualPhase(invalid)).toBe(defaultVisualPhase01);
    }
  });

  it('pauses exactly, including across long frame gaps, without accumulating hidden time', () => {
    for (const phase of [0, Number.MIN_VALUE, .123456789, .5, 1 - Number.EPSILON]) {
      for (const seconds of [1 / 30, 600, 4_800_000, Number.MAX_VALUE, Number.NaN]) {
        expect(advanceVisualPhase(phase, seconds, true)).toBe(phase);
      }
      const resumed = advanceVisualPhase(advanceVisualPhase(phase, 60_000, true), 1);
      expect(phaseDistance(resumed, advanceVisualPhase(phase, 1))).toBe(0);
    }
  });

  it('ignores nonpositive/nonfinite deltas but does not cap valid elapsed time', () => {
    for (const seconds of [0, -1, -480, -Number.MAX_VALUE, Number.NaN, Infinity, -Infinity]) {
      expect(advanceVisualPhase(.37, seconds)).toBe(.37);
    }
    expect(advanceVisualPhase(.5, 480_000_120)).toBe(.75);
    const huge = advanceVisualPhase(.37, Number.MAX_VALUE);
    expect(Number.isFinite(huge)).toBe(true);
    expect(huge).toBeGreaterThanOrEqual(0);
    expect(huge).toBeLessThan(1);
  });

  it('gives the same phase when elapsed time is partitioned into ordinary frames', () => {
    let framed = .173;
    for (let i = 0; i < 900; i++) framed = advanceVisualPhase(framed, 1 / 30);
    expect(phaseDistance(framed, advanceVisualPhase(.173, 30))).toBeLessThan(1e-12);
  });

  it('uses local midnight, dawn, noon and dusk at Greenwich on the equator', () => {
    expect(localIllumination(0, 0, 0).daylight01).toBe(0);
    expect(localIllumination(0, 0, 0).night01).toBe(1);
    expect(localIllumination(.5, 0, 0).daylight01).toBe(1);
    expect(localIllumination(.5, 0, 0).night01).toBe(0);
    for (const phase of [.25, .75]) {
      const light = localIllumination(phase, 0, 0);
      expect(light.daylight01).toBeCloseTo(.5, 12);
      expect(light.night01).toBeCloseTo(.5, 12);
      expect(light.twilight01).toBeCloseTo(1, 12);
    }
  });

  it('illuminates different longitudes simultaneously instead of tinting the whole world', () => {
    const east = localIllumination(.25, 90, 0);
    const west = localIllumination(.25, -90, 0);
    expect(east.localPhase01).toBe(.5);
    expect(east.daylight01).toBe(1);
    expect(west.localPhase01).toBe(0);
    expect(west.night01).toBe(1);
  });

  it('can put two points within Brazil on opposite sides of the visual terminator', () => {
    const west = localIllumination(.4, -73, -10);
    const east = localIllumination(.4, -35, -10);
    expect(west.night01).toBe(1);
    expect(east.daylight01).toBe(1);
    expect(west.localPhase01).not.toBe(east.localPhase01);
  });

  it('repeats by visual cycle and longitude turns, including equivalent seam coordinates', () => {
    for (const phase of [0, .137, .25, .5, .799]) for (const longitude of [-180, -123.456789, -15, 0, 37.25, 180]) {
      const reference = localIllumination(phase, longitude, 34);
      for (const turns of [-3, -1, 1, 4]) {
        const longitudeTurn = localIllumination(phase, longitude + 360 * turns, 34);
        const cycleTurn = localIllumination(phase + turns, longitude, 34);
        expect(phaseDistance(longitudeTurn.localPhase01, reference.localPhase01)).toBeLessThan(1e-12);
        expect(phaseDistance(cycleTurn.localPhase01, reference.localPhase01)).toBeLessThan(1e-12);
        for (const field of ['daylight01', 'night01', 'twilight01'] as const) {
          expect(longitudeTurn[field]).toBeCloseTo(reference[field], 11);
          expect(cycleTurn[field]).toBeCloseTo(reference[field], 11);
        }
      }
    }
    expect(localIllumination(.25, -180, 10)).toEqual(localIllumination(.25, 180, 10));
  });

  it('has no illumination jump at the antimeridian or visual midnight', () => {
    for (const phase of [.137, .25, .5, .75]) for (const latitude of [-80, -15, 0, 45, 80]) {
      const left = localIllumination(phase, -180 + 1e-6, latitude);
      const right = localIllumination(phase, 180 - 1e-6, latitude);
      for (const field of ['daylight01', 'night01', 'twilight01'] as const) {
        expect(Math.abs(left[field] - right[field])).toBeLessThan(1e-5);
      }
    }
    for (const longitude of [-120, -90, 0, 90, 120]) {
      const before = localIllumination(1 - 1e-8, longitude, 15);
      const after = localIllumination(1e-8, longitude, 15);
      expect(Math.abs(before.daylight01 - after.daylight01)).toBeLessThan(1e-5);
      expect(Math.abs(before.twilight01 - after.twilight01)).toBeLessThan(1e-5);
    }
  });

  it('moves smoothly through dawn and dusk instead of switching at a threshold', () => {
    const samples = Array.from({ length: 101 }, (_, i) => localIllumination(.23 + i * .0004, 0, 0));
    expect(samples[0].daylight01).toBe(0);
    expect(samples.at(-1)!.daylight01).toBe(1);
    expect(samples.some((light) => light.daylight01 > 0 && light.daylight01 < 1)).toBe(true);
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i].daylight01).toBeGreaterThanOrEqual(samples[i - 1].daylight01);
      expect(samples[i].daylight01 - samples[i - 1].daylight01).toBeLessThan(.02);
    }
  });

  it('uses latitude for a curved terminator and handles the poles deterministically', () => {
    const north = localIllumination(.25, 0, 60);
    const south = localIllumination(.25, 0, -60);
    expect(north.daylight01).toBeGreaterThan(south.daylight01);
    for (const latitude of [-90, 90]) {
      const reference = localIllumination(0, 0, latitude);
      for (const phase of [.25, .5, .75]) {
        const light = localIllumination(phase, 180, latitude);
        expect(light.daylight01).toBe(reference.daylight01);
        expect(light.night01).toBe(reference.night01);
        expect(light.twilight01).toBe(reference.twilight01);
      }
    }
    expect(localIllumination(.2, 30, 1000)).toEqual(localIllumination(.2, 30, 90));
    expect(localIllumination(.2, 30, -1000)).toEqual(localIllumination(.2, 30, -90));
  });

  it('keeps antipodal light complementary and twilight symmetric', () => {
    for (const phase of [0, .09, .25, .38, .5, .71]) for (const [longitude, latitude] of [[0, 0], [42, -23], [-75, 65]]) {
      const a = localIllumination(phase, longitude, latitude);
      const b = localIllumination(phase, longitude + 180, -latitude);
      expect(a.daylight01).toBeCloseTo(b.night01, 12);
      expect(a.night01).toBeCloseTo(b.daylight01, 12);
      expect(a.twilight01).toBeCloseTo(b.twilight01, 12);
    }
  });

  it('converts desired local visual times back to a Greenwich phase', () => {
    expect(phaseForLocalTime(.5, 90)).toBe(.25);
    expect(phaseForLocalTime(0, -90)).toBe(.25);
    for (const longitude of [-180, -74.12, 0, 33.9, 180, 540]) for (const localPhase of [0, .25, .5, .75, .999]) {
      const globalPhase = phaseForLocalTime(localPhase, longitude);
      const restored = localIllumination(globalPhase, longitude, 0).localPhase01;
      expect(phaseDistance(restored, localPhase)).toBeLessThan(1e-12);
    }
  });

  it('returns finite bounded masks for invalid, extreme and ordinary geographic input', () => {
    const values = [Number.NaN, Infinity, -Infinity, Number.MAX_VALUE, -Number.MAX_VALUE, -180, -90, 0, .25, 90, 180];
    for (const phase of values) for (const longitude of values) for (const latitude of values) {
      const light = localIllumination(phase, longitude, latitude);
      expect(Number.isFinite(light.localPhase01)).toBe(true);
      expect(light.localPhase01).toBeGreaterThanOrEqual(0);
      expect(light.localPhase01).toBeLessThan(1);
      for (const value of [light.daylight01, light.night01, light.twilight01]) {
        expect(Number.isFinite(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
      expect(light.daylight01 + light.night01).toBe(1);
    }
    expect(localIllumination(Number.NaN, Number.NaN, Number.NaN)).toEqual(localIllumination(.5, 0, 0));
    expect(phaseForLocalTime(Number.NaN, Number.NaN)).toBe(.5);
  });

  it('is independent of wall time and call order, accepting no campaign state', () => {
    const reference = localIllumination(.4, -46.63, -23.55);
    const wallClock = vi.spyOn(Date, 'now').mockImplementation(() => { throw new Error('No wall clock in presentation math.'); });
    try {
      for (let i = 0; i < 50; i++) localIllumination(i / 50, i * 37, i - 25);
      expect(localIllumination(.4, -46.63, -23.55)).toEqual(reference);
      expect(advanceVisualPhase(.4, 0)).toBe(.4);
      expect(phaseForLocalTime(.5, 0)).toBe(.5);
    } finally {
      wallClock.mockRestore();
    }
  });
});

describe('visual frame illumination', () => {
  const daylight = { localPhase01: .5, daylight01: 1, night01: 0, twilight01: 0 };
  const modes: readonly MapVisualMode[] = ['atlas-vivo', 'operacoes', 'cidades-ao-anoitecer'];

  it('lights the entire globe uniformly in always-day mode, including poles and the antimeridian', () => {
    for (const mode of modes) for (const paused of [false, true]) for (const phase01 of [0, .25, .5, .75, .999]) {
      const frame: MapVisualFrame = { mode, phase01, paused, cycleEnabled: false };
      for (const longitude of [-180, -90, -46.63, 0, 90, 180]) for (const latitude of [-90, -23.55, 0, 45, 90]) {
        expect(illuminationForVisualFrame(frame, longitude, latitude)).toEqual(daylight);
      }
    }
  });

  it('keeps always-day output finite and uniform for invalid and extreme geographic input', () => {
    const values = [Number.NaN, Infinity, -Infinity, Number.MAX_VALUE, -Number.MAX_VALUE];
    for (const phase01 of values) for (const longitude of values) for (const latitude of values) {
      const frame: MapVisualFrame = { mode: 'atlas-vivo', phase01, paused: false, cycleEnabled: false };
      expect(illuminationForVisualFrame(frame, longitude, latitude)).toEqual(daylight);
    }
  });

  it('preserves geographic lighting and input normalization for enabled and legacy frames', () => {
    const points = [[-180, -90], [180, 90], [-46.63, -23.55], [90, 0], [-90, 0], [0, 0],
      [Number.MAX_VALUE, -Number.MAX_VALUE], [Number.NaN, Infinity]];
    for (const mode of modes) for (const paused of [false, true]) for (const phase01 of [0, .25, .5, .75, -1.25, Number.NaN, Infinity]) {
      const legacy: MapVisualFrame = { mode, phase01, paused };
      for (const [longitude, latitude] of points) {
        const expected = localIllumination(phase01, longitude, latitude);
        expect(illuminationForVisualFrame(legacy, longitude, latitude)).toEqual(expected);
        expect(illuminationForVisualFrame({ ...legacy, cycleEnabled: true }, longitude, latitude)).toEqual(expected);
      }
    }
  });

  it('preserves stored phase and independent pause when always-day mode is toggled', () => {
    for (const paused of [false, true]) {
      const cycling = Object.freeze({ mode: 'atlas-vivo', phase01: .123456789, paused, cycleEnabled: true } as const);
      const alwaysDay = Object.freeze({ ...cycling, cycleEnabled: false });
      const original = { ...alwaysDay };
      const before = illuminationForVisualFrame(cycling, 90, -30);
      expect(illuminationForVisualFrame(alwaysDay, 90, -30)).toEqual(daylight);
      const restored = { ...alwaysDay, cycleEnabled: true };
      expect(illuminationForVisualFrame(restored, 90, -30)).toEqual(before);
      expect(alwaysDay).toEqual(original);
      expect(restored).toEqual(cycling);
      expect(advanceVisualPhase(restored.phase01, 1, restored.paused))
        .toBe(advanceVisualPhase(cycling.phase01, 1, cycling.paused));
    }
  });

  it('does not share mutable illumination between samples', () => {
    const frame: MapVisualFrame = { mode: 'atlas-vivo', phase01: .25, paused: false, cycleEnabled: false };
    const first = illuminationForVisualFrame(frame, 0, 0);
    first.daylight01 = 0; first.night01 = 1; first.localPhase01 = 0;
    expect(illuminationForVisualFrame(frame, 0, 0)).toEqual(daylight);
    expect(illuminationForVisualFrame({ ...frame, cycleEnabled: true }, 90, 0)).toEqual(daylight);
  });
});
