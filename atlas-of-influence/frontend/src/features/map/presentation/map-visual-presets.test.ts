import { describe, expect, it } from 'vitest';
import { getMapVisualPreset, sampleMapVisualLighting } from './map-visual-presets';
import type { LocalIllumination, MapVisualMode } from './map-visual-types';
import { localIllumination, phaseForLocalTime } from './visual-cycle';
import { dayNightColorAt } from '../lighting/day-night-layer';

const modes = ['atlas-vivo', 'operacoes', 'cidades-ao-anoitecer'] as const;
const day = { localPhase01: .5, daylight01: 1, night01: 0, twilight01: 0 };
const twilight = { localPhase01: .75, daylight01: .5, night01: .5, twilight01: 1 };
const night = { localPhase01: 0, daylight01: 0, night01: 1, twilight01: 0 };

function luminance(color: number): number {
  const channel = (shift: number) => {
    const value = ((color >>> shift) & 255) / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  };
  return .2126 * channel(16) + .7152 * channel(8) + .0722 * channel(0);
}
function contrast(first: number, second: number): number {
  return (Math.max(luminance(first), luminance(second)) + .05)
    / (Math.min(luminance(first), luminance(second)) + .05);
}
function largestChannelChange(first: number, second: number): number {
  return Math.max(...[0, 8, 16].map((shift) => Math.abs(((first >>> shift) & 255) - ((second >>> shift) & 255))));
}
function over(background: number, foreground: number, alpha: number): number {
  const channel = (shift: number) => Math.round(((background >>> shift) & 255) * (1 - alpha)
    + ((foreground >>> shift) & 255) * alpha);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
function under(background: number, veil: readonly [number, number, number, number]): number {
  const channel = (shift: number, index: number) => Math.round(((background >>> shift) & 255) * (1 - veil[3])
    + veil[index] * 255);
  return (channel(16, 0) << 16) | (channel(8, 1) << 8) | channel(0, 2);
}
function expectFrozenTree(value: object): void {
  expect(Object.isFrozen(value)).toBe(true);
  for (const child of Object.values(value)) if (child !== null && typeof child === 'object') expectFrozenTree(child);
}

describe('map material presets and local lighting', () => {
  it('returns immutable shared presets without letting callers corrupt later samples', () => {
    for (const mode of modes) {
      const preset = getMapVisualPreset(mode);
      expect(preset.mode).toBe(mode);
      expect(preset.label.length).toBeGreaterThan(0);
      expect(getMapVisualPreset(mode)).toBe(preset);
      expectFrozenTree(preset);
      const before = sampleMapVisualLighting(mode, night);
      expect(Reflect.set(preset.terrain.palettes.night, 'base', 0)).toBe(false);
      expect(Reflect.set(preset.clouds, 'nightTint', 0)).toBe(false);
      expect(Reflect.set(preset.nationalColors, 'BRA', 0)).toBe(false);
      expect(sampleMapVisualLighting(mode, night)).toEqual(before);
    }
  });

  it('gives Operations an engraved print grammar and crisp civil lights', () => {
    const atlas = getMapVisualPreset('atlas-vivo');
    const operations = getMapVisualPreset('operacoes');
    const cities = getMapVisualPreset('cidades-ao-anoitecer');
    expect(new Set(modes.map((mode) => getMapVisualPreset(mode).terrain.material)).size).toBe(3);
    expect(new Set(modes.map((mode) => getMapVisualPreset(mode).terrain.pattern)).size).toBe(3);
    expect(operations.terrain.material).toBe('topographic-print');
    expect(operations.terrain.pattern).toBe('engraved-contours');
    expect(operations.terrain.contourAlpha).toBeGreaterThan(.3);
    expect(operations.terrain.reliefContrast).toBeGreaterThan(atlas.terrain.reliefContrast);
    expect(operations.terrain.wash.color).toBe(0xded0af);
    expect(operations.terrain.wash.opacity).toBeGreaterThanOrEqual(.15);
    expect(operations.ocean.bathymetry.bands).toBeGreaterThan(atlas.ocean.bathymetry.bands);
    expect(operations.ocean.bathymetry.lineAlpha).toBeGreaterThan(cities.ocean.bathymetry.lineAlpha);
    expect(operations.borders.occupation.pattern).not.toBe(atlas.borders.occupation.pattern);
    expect(operations.labels.fontFamily).not.toBe(atlas.labels.fontFamily);
    expect(operations.lights.haloIntensity).toBe(0);
    expect(operations.lights.maximumHaloRadiusPx).toBe(0);
    expect(cities.lights.nightIntensity).toBeGreaterThan(atlas.lights.nightIntensity);
  });

  it('preserves the approved ink identities within each mode under every illumination', () => {
    const approved: Record<MapVisualMode, { BRA: number; USA: number; PRY: number }> = {
      'atlas-vivo': { BRA: 0x28774b, USA: 0x3b6fa5, PRY: 0xb75a36 },
      operacoes: { BRA: 0x2d603f, USA: 0x3f5786, PRY: 0xa94835 },
      'cidades-ao-anoitecer': { BRA: 0x399475, USA: 0x769cc2, PRY: 0xc96548 },
    };
    for (const mode of modes) {
      const colors = getMapVisualPreset(mode).nationalColors;
      expect(colors).toEqual(approved[mode]);
      for (const illumination of [day, twilight, night, { ...night, localPhase01: .999999 }]) {
        sampleMapVisualLighting(mode, illumination);
        expect(getMapVisualPreset(mode).nationalColors).toBe(colors);
        expect(colors).toEqual(approved[mode]);
      }
      expect((colors.BRA >>> 8) & 255).toBeGreaterThan(colors.BRA >>> 16);
      expect(colors.USA & 255).toBeGreaterThan((colors.USA >>> 8) & 255);
      expect(colors.PRY >>> 16).toBeGreaterThan((colors.PRY >>> 8) & 255);
    }
  });

  it('reaches exact day, twilight and night endpoints without forcing the night mode to darkness', () => {
    for (const mode of modes) {
      const preset = getMapVisualPreset(mode);
      for (const [illumination, phase] of [[day, 'day'], [twilight, 'twilight'], [night, 'night']] as const) {
        const sample = sampleMapVisualLighting(mode, illumination);
        expect(sample.terrainTint).toBe(preset.terrain.tints[phase]);
        expect(sample.oceanTint).toBe(preset.ocean.tints[phase]);
        expect(sample.cloudTint).toBe(preset.clouds[`${phase}Tint`]);
        expect(sample.cityLightStrength).toBeCloseTo(preset.lights[`${phase}Intensity`]);
      }
      expect(sampleMapVisualLighting(mode, day).terrainTint).toBe(0xffffff);
      expect(sampleMapVisualLighting(mode, day).cloudTint).toBe(0xffffff);
      expect(sampleMapVisualLighting(mode, night).cityLightStrength)
        .toBeGreaterThan(sampleMapVisualLighting(mode, twilight).cityLightStrength);
    }
  });

  it('keeps the dusk envelope continuous without brightness or color jumps', () => {
    for (const mode of modes) {
      let previous = sampleMapVisualLighting(mode, day);
      for (let step = 1; step <= 1000; step++) {
        const progress = step / 1000;
        const sample = sampleMapVisualLighting(mode, { localPhase01: .5 + progress / 2,
          daylight01: 1 - progress, night01: progress, twilight01: Math.sin(Math.PI * progress) });
        for (const key of ['terrainTint', 'oceanTint', 'cloudTint'] as const) {
          expect(largestChannelChange(sample[key], previous[key])).toBeLessThanOrEqual(2);
        }
        expect(Math.abs(sample.cityLightStrength - previous.cityLightStrength)).toBeLessThan(.005);
        previous = sample;
      }
      const endpoint = sampleMapVisualLighting(mode, night);
      expect(previous.terrainTint).toBe(endpoint.terrainTint);
      expect(previous.oceanTint).toBe(endpoint.oceanTint);
      expect(previous.cloudTint).toBe(endpoint.cloudTint);
      expect(previous.cityLightStrength).toBeCloseTo(endpoint.cityLightStrength, 12);
    }
  });

  it('uses illumination rather than a phase bucket, including the phase seam', () => {
    for (const mode of modes) for (const localPhase01 of [0, .25, .5, .75, 1, Number.NaN]) {
      expect(sampleMapVisualLighting(mode, Object.freeze({ ...twilight, localPhase01 })))
        .toEqual(sampleMapVisualLighting(mode, twilight));
    }
  });

  it('clamps malformed factors safely and treats an empty light field as neutral day', () => {
    const empty = { localPhase01: 0, daylight01: 0, night01: 0, twilight01: 0 };
    const invalid: LocalIllumination[] = [empty,
      { ...empty, daylight01: Number.NaN, night01: Number.POSITIVE_INFINITY, twilight01: Number.NEGATIVE_INFINITY },
      { ...day, daylight01: 7, night01: -3, twilight01: -2 },
      { ...night, daylight01: -1, night01: 9, twilight01: -4 },
      { ...empty, twilight01: 3 },
    ];
    for (const mode of modes) {
      for (const illumination of invalid) {
        const sample = sampleMapVisualLighting(mode, illumination);
        expect(Object.values(sample).every(Number.isFinite)).toBe(true);
        for (const color of [sample.terrainTint, sample.oceanTint, sample.cloudTint]) {
          expect(Number.isInteger(color)).toBe(true);
          expect(color).toBeGreaterThanOrEqual(0); expect(color).toBeLessThanOrEqual(0xffffff);
        }
        expect(sample.cityLightStrength).toBeGreaterThanOrEqual(0);
        expect(sample.cityLightStrength).toBeLessThanOrEqual(1);
      }
      expect(sampleMapVisualLighting(mode, empty)).toEqual(sampleMapVisualLighting(mode, day));
      expect(sampleMapVisualLighting(mode, invalid[1])).toEqual(sampleMapVisualLighting(mode, day));
      expect(sampleMapVisualLighting(mode, invalid[2])).toEqual(sampleMapVisualLighting(mode, day));
      expect(sampleMapVisualLighting(mode, invalid[3])).toEqual(sampleMapVisualLighting(mode, night));
      expect(sampleMapVisualLighting(mode, invalid[4])).toEqual(sampleMapVisualLighting(mode, twilight));
    }
  });

  it('retains night visibility while keeping fronts and labels legible above civil light', () => {
    for (const mode of modes) {
      const preset = getMapVisualPreset(mode);
      const daylight = sampleMapVisualLighting(mode, day);
      const darkness = sampleMapVisualLighting(mode, night);
      expect(luminance(daylight.terrainTint)).toBeGreaterThan(luminance(darkness.terrainTint));
      expect(luminance(darkness.terrainTint)).toBeGreaterThan(.15);
      expect(luminance(darkness.cloudTint)).toBeGreaterThan(.2);
      expect(contrast(preset.borders.front.color, preset.borders.frontUnderlay.color)).toBeGreaterThan(6);
      expect(contrast(preset.labels.textColor, preset.labels.plateColor)).toBeGreaterThan(4);
      expect(preset.borders.frontUnderlay.widthPx).toBeGreaterThan(preset.borders.front.widthPx);
      expect(luminance(preset.borders.front.color) * preset.borders.front.alpha)
        .toBeGreaterThan(luminance(preset.lights.coreColor) * preset.lights.coreIntensity * darkness.cityLightStrength);
      expect(preset.atmosphere.nightColor).not.toBe(0);
      expect(preset.atmosphere.nightOpacity).toBeGreaterThan(0);
      expect(preset.atmosphere.nightOpacity).toBeLessThanOrEqual(1);
      expect(preset.lights.maximumHaloRadiusPx).toBeLessThanOrEqual(4);
      expect(luminance(preset.ocean.palettes.day)).toBeGreaterThan(luminance(preset.ocean.palettes.night));
      for (const palette of Object.values(preset.terrain.palettes)) {
        expect((palette.vegetation >>> 8) & 255).toBeGreaterThan(palette.vegetation >>> 16);
        expect((palette.vegetation >>> 8) & 255).toBeGreaterThan(palette.vegetation & 255);
      }
    }
  });

  it('makes the Santos 19:50 surface dark while preserving green identity and emissive light separation', () => {
    const longitude = -46.328496;
    const latitude = -23.961836;
    const phase01 = phaseForLocalTime((19 + 50 / 60) / 24, longitude);
    const illumination = localIllumination(phase01, longitude, latitude);
    const point: [number, number] = [longitude + 180, 85 - latitude];
    expect(illumination.night01).toBe(1);
    expect(illumination.twilight01).toBe(0);
    const comparableNights = new Map<MapVisualMode, number>();
    for (const mode of modes) {
      const preset = getMapVisualPreset(mode);
      const veil = dayNightColorAt({ mode, phase01, paused: true }, point, preset.atmosphere);
      const noon = dayNightColorAt({ mode, phase01: phaseForLocalTime(.5, longitude), paused: true }, point, preset.atmosphere);
      expect(noon[3]).toBe(0);
      const surface = (color: number) => under(color, veil);
      for (const source of [preset.terrain.palettes.day.base, preset.terrain.palettes.day.vegetation,
        preset.terrain.palettes.day.highlight, ...Object.values(preset.nationalColors), 0xeee9d8]) {
        // A real reduction of surface luminance, rather than a blue hue over a daytime-bright map.
        expect(luminance(surface(source)) / luminance(source)).toBeLessThan(.28);
        expect(luminance(surface(source))).toBeLessThan(.12);
      }
      const brazil = surface(preset.nationalColors.BRA);
      expect((brazil >>> 8) & 255).toBeGreaterThan(brazil >>> 16);
      expect((brazil >>> 8) & 255).toBeGreaterThan(brazil & 255);
      const strength = sampleMapVisualLighting(mode, illumination).cityLightStrength;
      const litCore = over(brazil, preset.lights.coreColor, preset.lights.coreIntensity * strength);
      expect(luminance(litCore) / luminance(brazil)).toBeGreaterThan(2.5);
      expect(contrast(preset.borders.front.color, brazil)).toBeGreaterThan(6);
      const whiteLimit = mode === 'atlas-vivo' ? .07 : mode === 'operacoes' ? .12 : .04;
      expect(luminance(surface(0xffffff))).toBeLessThan(whiteLimit);
      expect(luminance(surface(0x808080)) - luminance(surface(0x303030))).toBeGreaterThan(.003);
      comparableNights.set(mode, luminance(surface(0x9aa47a)));
    }
    expect(comparableNights.get('cidades-ao-anoitecer')!).toBeLessThan(comparableNights.get('atlas-vivo')!);
    expect(comparableNights.get('atlas-vivo')!).toBeLessThan(comparableNights.get('operacoes')!);
  });
});
