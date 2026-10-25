import { describe, expect, it } from 'vitest';
import { createAmbientSampler, daylightAt, mixForFrame, normalizedEnvironment } from './environment';

const ocean = { ocean: 1, land: 0, inlandWater: 0, vegetation: 0 };
const beach = { ocean: .5, land: .5, inlandWater: 0, vegetation: 0 };
const forest = { ocean: 0, land: 1, inlandWater: 0, vegetation: 1 };
describe('ambient presentation', () => {
  it('reveals the place with a continuous zoom envelope and keeps altitude restrained', () => {
    const far = mixForFrame({ zoom: 1, environment: forest });
    expect(far.wind).toBeGreaterThan(.25);
    expect(far.foliage + far.birds).toBe(0);
    for (let z = 1; z < 256; z += .5) {
      const a = mixForFrame({ zoom: z, environment: beach });
      const b = mixForFrame({ zoom: z + .5, environment: beach });
      expect(Math.abs(a.surf - b.surf)).toBeLessThan(.012);
    }
    expect(mixForFrame({ zoom: 256, environment: ocean }).ocean).toBeGreaterThan(.25);
  });
  it('keeps natural layers specific to confirmed geography', () => {
    expect(mixForFrame({ zoom: 192, environment: ocean }).gulls).toBe(0);
    expect(mixForFrame({ zoom: 192, environment: beach }).surf).toBeGreaterThan(.2);
    const trees = mixForFrame({ zoom: 192, environment: forest });
    expect(trees.birds).toBeGreaterThan(.2);
    expect(trees.surf + trees.gulls + trees.ocean).toBe(0);
    const lake = mixForFrame({ zoom: 192, environment: { ocean: 0, inlandWater: 1, land: 0, vegetation: 1 } });
    expect(lake.surf + lake.gulls + lake.ocean + lake.birds).toBe(0);
  });
  it('consumes a paused phase without running a clock or assuming a biome at night', () => {
    expect(daylightAt({ phase01: 0 })).toBe(0);
    expect(daylightAt({ phase01: .5 })).toBe(1);
    expect(daylightAt({ phase01: 1.5 })).toBe(1);
    expect(daylightAt({ phase01: .5, daylight01: .2 })).toBe(.2);
    const frame = { zoom: 192, environment: forest, phase01: 0 };
    expect(mixForFrame(frame).birds).toBe(0);
    expect(mixForFrame(frame)).toEqual(mixForFrame(frame));
  });
  it('keeps daytime wildlife under effective daylight even when the retained phase is midnight', () => {
    for (const environment of [forest, beach]) {
      const day = mixForFrame({ zoom: 192, environment, phase01: .5, daylight01: 1 });
      const retainedMidnight = mixForFrame({ zoom: 192, environment, phase01: 0, daylight01: 1 });
      expect(retainedMidnight).toEqual(day);
      expect(retainedMidnight.night).toBe(0);
      expect(retainedMidnight.birds + retainedMidnight.gulls).toBeGreaterThan(.2);
    }
  });
  it('applies effective light changes to a stationary camera without resampling geography', () => {
    let probes = 0;
    const sampler = createAmbientSampler({ sample: () => { probes++; return { surface: 'land', vegetated: true }; } });
    const camera = { zoom: 192, center: [130, 105] as const, phase01: 0 };
    const pausedNight = sampler.update({ ...camera, daylight01: 0 }, 0);
    const alwaysDay = sampler.update({ ...camera, daylight01: 1 }, 10);
    const restoredNight = sampler.update({ ...camera, daylight01: 0 }, 20);
    expect(pausedNight.night).toBe(1);
    expect(pausedNight.birds).toBe(0);
    expect(alwaysDay.night).toBe(0);
    expect(alwaysDay.birds).toBeGreaterThan(.2);
    expect(alwaysDay.foliage).toBe(pausedNight.foliage);
    expect(alwaysDay.wind).toBeGreaterThan(0);
    expect(restoredNight).toEqual(pausedNight);
    expect(probes).toBe(9);
  });
  it('contains invalid/fractional classification values', () => {
    const e = normalizedEnvironment({ ocean: 1, land: 1, vegetation: 1, inlandWater: 0 });
    expect(e.vegetation).toBe(.5);
    const mix = mixForFrame({ zoom: NaN, environment: { ocean: Infinity, land: -2, inlandWater: NaN, vegetation: 1 } });
    expect(Object.values(mix).every(Number.isFinite)).toBe(true);
    expect(mix.gulls + mix.surf + mix.foliage + mix.birds).toBe(0);
  });
  it('probes nine existing classifications at most four times a second and caches unchanged views', () => {
    let probes = 0;
    const sampler = createAmbientSampler({ sample: () => { probes++; return { surface: 'land', vegetated: true }; } });
    for (let t = 0; t < 1000; t += 10) sampler.update({ zoom: 192, center: [100 + t / 1000, 60] }, t);
    expect(probes).toBe(36);
    const camera = { zoom: 192, center: [120, 60] as const };
    sampler.update(camera, 1000);
    sampler.update(camera, 2000);
    expect(probes).toBe(45);
    sampler.invalidate();
    sampler.update(camera, 2010);
    expect(probes).toBe(54);
    expect(sampler.update({ ...camera, daylight01: 0 }, 2020).birds).toBe(0);
  });
  it('does not mistake unclassified water for a marine coast', () => {
    const sampler = createAmbientSampler({ sample: () => ({ surface: 'unknown' }) });
    const mix = sampler.update({ zoom: 256, center: [180, 80] }, 0);
    expect(mix.ocean + mix.surf + mix.gulls + mix.foliage + mix.birds).toBe(0);
  });
  it('recovers from an invalid camera without waiting for movement or external invalidation', () => {
    let probes = 0;
    const sampler = createAmbientSampler({ sample: () => { probes++; return { surface: 'ocean' }; } });
    expect(sampler.update({ zoom: 192, center: [NaN, NaN] }, 0).ocean).toBe(0);
    expect(probes).toBe(0);
    expect(sampler.update({ zoom: 192, center: [180, 80] }, 300).ocean).toBeGreaterThan(.25);
    expect(probes).toBe(9);
    expect(sampler.update({ zoom: 192, center: [NaN, 80] }, 400).ocean).toBe(0);
    expect(sampler.update({ zoom: 192, center: [180, 80] }, 600).ocean).toBeGreaterThan(.25);
    expect(probes).toBe(18);
  });
});
