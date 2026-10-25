import { describe, expect, it } from 'vitest';
import type { MapVisualFrame, MapVisualMode } from '../features/map/presentation/map-visual-types';
import { illuminationForVisualFrame } from '../features/map/presentation/visual-cycle';
import { createAmbientSampler, mixForFrame } from './environment';

const forest = { ocean: 0, land: 1, inlandWater: 0, vegetation: 1 };
const modes: MapVisualMode[] = ['atlas-vivo', 'operacoes', 'cidades-ao-anoitecer'];

function forestMix(frame: MapVisualFrame, longitude: number) {
  const light = illuminationForVisualFrame(frame, longitude, 0);
  return mixForFrame({ zoom: 192, environment: forest,
    phase01: light.localPhase01, daylight01: light.daylight01 });
}

describe('effective visual frame consumed by ambient audio', () => {
  it.each(modes)('keeps both hemispheres audibly daytime in Sempre dia for %s', (mode) => {
    // This material is a test fixture, not a claim of forest at these coordinates.
    const frame: MapVisualFrame = { mode, phase01: 0, paused: true };
    const localNight = forestMix(frame, 0);
    const oppositeDay = forestMix(frame, 180);
    expect(localNight.night).toBe(1);
    expect(localNight.birds).toBe(0);
    expect(oppositeDay.night).toBe(0);
    expect(oppositeDay.birds).toBeGreaterThan(.2);

    const alwaysDay = { ...frame, cycleEnabled: false };
    expect(forestMix(alwaysDay, 0)).toEqual(oppositeDay);
    expect(forestMix(alwaysDay, 180)).toEqual(oppositeDay);
  });

  it('restores paused local night when the cycle is re-enabled without moving the camera', () => {
    let probes = 0;
    const sampler = createAmbientSampler({ sample: () => {
      probes++;
      return { surface: 'land', vegetated: true };
    } });
    const frame: MapVisualFrame = { mode: 'atlas-vivo', phase01: 0, paused: true, cycleEnabled: true };
    function receive(effectiveFrame: MapVisualFrame, now: number) {
      const light = illuminationForVisualFrame(effectiveFrame, 0, 0);
      return sampler.update({ zoom: 192, center: [180, 85],
        phase01: light.localPhase01, daylight01: light.daylight01 }, now);
    }
    const night = receive(frame, 0);
    const day = receive({ ...frame, cycleEnabled: false }, 10);
    const restored = receive(frame, 20);
    expect(day.night).toBe(0);
    expect(day.birds).toBeGreaterThan(night.birds);
    expect(day.foliage).toBe(night.foliage);
    expect(day.wind).toBe(night.wind);
    expect(restored).toEqual(night);
    expect(restored.night).toBe(1);
    expect(probes).toBe(9);
  });
});
