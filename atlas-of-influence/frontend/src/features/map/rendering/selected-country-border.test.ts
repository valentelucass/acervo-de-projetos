import { describe, expect, it } from 'vitest';
import { countryBorderStyle, selectedCountryBorderStyle } from './selected-country-border';
import { mapVisualModeLabels } from '../presentation/map-visual-types';
import type { MapVisualMode } from '../presentation/map-visual-types';

const modes = Object.keys(mapVisualModeLabels) as MapVisualMode[];

describe('solid black country boundaries', () => {
  it('uses only opaque black ink without a halo or dashes in every mode and distance', () => {
    for (const mode of modes) for (const zoom of [1, 4, 8, 12, 16, 64, 256]) {
      const selected = selectedCountryBorderStyle(mode, zoom);
      for (const style of [countryBorderStyle(mode), selected]) {
        expect(style.ink.color).toBe(0x000000);
        expect(style.ink.alpha).toBe(1);
        expect(style.underlay.widthPx).toBe(0);
        expect(style.underlay.alpha).toBe(0);
      }
      expect(selected.dash).toBeNull();
    }
  });

  it('distinguishes selection with a small width increase and the same black ink', () => {
    for (const mode of modes) for (const zoom of [1, 4, 8, 12, 16, 64, 256]) {
      const common = countryBorderStyle(mode);
      const selected = selectedCountryBorderStyle(mode, zoom);
      expect(common.ink.widthPx).toBeGreaterThan(1);
      expect(selected.ink.widthPx).toBeGreaterThan(common.ink.widthPx);
      expect(selected.ink.widthPx - common.ink.widthPx).toBeLessThanOrEqual(.5);
      expect(selected.ink.color).toBe(common.ink.color);
      expect(selected.ink.widthPx).toBeLessThanOrEqual(2);
    }
  });

  it('preserves the bounded display simplification and exact nearby source geometry', () => {
    for (const mode of modes) {
      const macro = selectedCountryBorderStyle(mode, 1);
      expect(macro.simplifyTolerancePx).toBeGreaterThan(0);
      expect(macro.simplifyTolerancePx).toBeLessThanOrEqual(.5);
      expect(selectedCountryBorderStyle(mode, 16).simplifyTolerancePx).toBe(0);
      let previous = macro;
      for (let zoom = 4; zoom <= 16; zoom += .25) {
        const next = selectedCountryBorderStyle(mode, zoom);
        expect(next.simplifyTolerancePx).toBeLessThanOrEqual(previous.simplifyTolerancePx);
        expect(Math.abs(next.ink.widthPx - previous.ink.widthPx)).toBeLessThan(.03);
        expect(next.dash).toBeNull();
        previous = next;
      }
      expect(selectedCountryBorderStyle(mode, NaN)).toBe(macro);
      expect(selectedCountryBorderStyle(mode, Infinity)).toBe(macro);
    }
  });

  it('keeps shared materials immutable when switching modes', () => {
    for (const mode of modes) {
      for (const style of [countryBorderStyle(mode), selectedCountryBorderStyle(mode)]) {
        const before = structuredClone(style);
        for (const other of modes) selectedCountryBorderStyle(other);
        expect(style).toEqual(before);
        expect(Object.isFrozen(style)).toBe(true);
        expect(Object.isFrozen(style.underlay)).toBe(true);
        expect(Object.isFrozen(style.ink)).toBe(true);
      }
    }
  });
});
