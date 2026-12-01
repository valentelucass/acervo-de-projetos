import { describe, expect, it } from 'vitest';
import { balanceLabels } from '../../countries/country-presentation';
import { balanceMapClass, balanceMapClasses, balanceMapColor, balanceMapGradient, balanceMapNoDataColor,
  balanceMapStyle } from './map-balance-style';

function linearRgb(color: number): readonly [number, number, number] {
  const linear = (shift: number) => {
    const channel = ((color >> shift) & 255) / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  };
  return [linear(16), linear(8), linear(0)];
}

function relativeLuminance(color: number): number {
  const [r, g, b] = linearRgb(color);
  return .2126 * r + .7152 * g + .0722 * b;
}

// Distinct hex strings alone do not stop classes from collapsing into similar ink.
function oklab(color: number): readonly [number, number, number] {
  const [r, g, b] = linearRgb(color);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + .4505937099 * s,
    .0259040371 * l + .7827717662 * m - .808675766 * s];
}

function perceptualDistance(a: number, b: number): number {
  const first = oklab(a); const second = oklab(b);
  return Math.hypot(...first.map((component, index) => component - second[index]));
}

describe('shared national balance classes', () => {
  it('gives all seven synthetic indices distinct identities with the existing exact labels', () => {
    const themes = Array.from({ length: 7 }, (_, index) => balanceMapStyle(index));
    expect(themes.map((theme) => theme.label)).toEqual(balanceLabels);
    expect(new Set(themes.map((theme) => theme.id)).size).toBe(7);
    expect(new Set(themes.map((theme) => theme.pattern)).size).toBe(7);
    expect(new Set(themes.map((theme) => theme.symbol)).size).toBe(7);
    expect(themes.map((theme) => theme.id)).toEqual([
      'economy', 'fiscal', 'living-conditions', 'health', 'safety', 'cohesion', 'governability',
    ]);
  });

  it('uses five contiguous fixed classes and includes 100 only in the last class', () => {
    for (let index = 0; index < 7; index++) {
      const classes = balanceMapClasses(index);
      expect(classes).toHaveLength(5);
      expect(classes.map((entry) => [entry.min, entry.max, entry.maxInclusive])).toEqual([
        [0, 20, false], [20, 40, false], [40, 60, false], [60, 80, false], [80, 100, true],
      ]);
      expect(classes.map((entry) => entry.rangeLabel)).toEqual(['0–<20', '20–<40', '40–<60', '60–<80', '80–100']);
      expect(classes.map((entry) => entry.label)).toEqual(['Muito baixo', 'Baixo', 'Intermediário', 'Alto', 'Muito alto']);
      expect(new Set(classes.map((entry) => entry.id)).size).toBe(5);
    }
  });

  it('changes color exactly at each stated boundary and nowhere inside a class', () => {
    for (let index = 0; index < 7; index++) {
      const classes = balanceMapClasses(index);
      for (const entry of classes) {
        expect(balanceMapClass(index, entry.min)).toBe(entry);
        expect(balanceMapClass(index, (entry.min + entry.max) / 2)).toBe(entry);
        expect(balanceMapClass(index, entry.max - .000001)).toBe(entry);
        expect(balanceMapColor(index, entry.min)).toBe(entry.color);
        expect(balanceMapColor(index, entry.max - .000001)).toBe(entry.color);
      }
      for (const boundary of [20, 40, 60, 80]) {
        expect(balanceMapColor(index, boundary - .000001)).not.toBe(balanceMapColor(index, boundary));
      }
      expect(balanceMapClass(index, 100)).toBe(classes[4]);
    }
  });

  it('keeps compatibility anchors at 0, 50 and 100 and clamps finite out-of-range values', () => {
    for (let index = 0; index < 7; index++) {
      const theme = balanceMapStyle(index);
      expect(theme.colors).toEqual([balanceMapColor(index, 0), balanceMapColor(index, 50), balanceMapColor(index, 100)]);
      expect(balanceMapColor(index, -Number.MAX_VALUE)).toBe(theme.colors[0]);
      expect(balanceMapColor(index, Number.MAX_VALUE)).toBe(theme.colors[2]);
      expect(balanceMapClass(index, -1)).toBe(balanceMapClass(index, 0));
      expect(balanceMapClass(index, 101)).toBe(balanceMapClass(index, 100));
    }
  });

  it('keeps the five value classes strongly separated in lightness and perceptual distance', () => {
    for (let index = 0; index < 7; index++) {
      const colors = balanceMapClasses(index).map((entry) => entry.color);
      for (let ordinal = 1; ordinal < colors.length; ordinal++) {
        expect(relativeLuminance(colors[ordinal])).toBeGreaterThan(relativeLuminance(colors[ordinal - 1]));
        expect(perceptualDistance(colors[ordinal], colors[ordinal - 1])).toBeGreaterThan(.1);
      }
      expect(relativeLuminance(colors[4]) - relativeLuminance(colors[0])).toBeGreaterThan(.7);
    }
  });

  it('uses saturated middle classes whose seven theme colors remain perceptually distinct', () => {
    const middle = Array.from({ length: 7 }, (_, index) => balanceMapColor(index, 50));
    for (let first = 0; first < middle.length; first++) {
      const [, a, b] = oklab(middle[first]);
      expect(Math.hypot(a, b)).toBeGreaterThan(.12);
      for (let second = first + 1; second < middle.length; second++) {
        expect(perceptualDistance(middle[first], middle[second])).toBeGreaterThan(.14);
      }
    }
  });

  it('never invents an interpolated pigment or changes ordering across the complete scale', () => {
    for (let index = 0; index < 7; index++) {
      const palette = new Set(balanceMapClasses(index).map((entry) => entry.color));
      let previous = relativeLuminance(balanceMapColor(index, 0));
      for (let value = 0; value <= 100; value += .5) {
        const color = balanceMapColor(index, value);
        expect(palette.has(color)).toBe(true);
        expect(color).not.toBe(balanceMapNoDataColor);
        const luminance = relativeLuminance(color);
        expect(luminance).toBeGreaterThanOrEqual(previous);
        previous = luminance;
      }
    }
  });

  it('does not coerce missing, nonfinite or malformed observations to a real index of zero', () => {
    for (let index = 0; index < 7; index++) {
      for (const missing of [Number.NaN, Infinity, -Infinity, undefined, null, '', '0', false]) {
        expect(balanceMapClass(index, missing as number)).toBeNull();
        expect(balanceMapColor(index, missing as number)).toBe(balanceMapNoDataColor);
      }
      expect(balanceMapClass(index, 0)?.id).toBe('very-low');
      expect(balanceMapColor(index, 0)).not.toBe(balanceMapNoDataColor);
    }
  });

  it('makes invalid layers unavailable instead of borrowing a real thematic class', () => {
    for (const index of [-1, 7, .5, Number.NaN, Infinity, -Infinity, Number.MAX_VALUE]) {
      const theme = balanceMapStyle(index);
      expect(theme.id).toBe('no-data');
      expect(theme.label).toBe('Sem dados de simulação');
      expect(theme.pattern).toBe('crosshatch');
      expect(theme.symbol).toBe('∅');
      expect(theme.colors).toEqual([balanceMapNoDataColor, balanceMapNoDataColor, balanceMapNoDataColor]);
      expect(balanceMapClasses(index)).toEqual([]);
      expect(balanceMapClass(index, 50)).toBeNull();
      expect(balanceMapColor(index, 0)).toBe(balanceMapNoDataColor);
      expect(balanceMapColor(index, 100)).toBe(balanceMapNoDataColor);
    }
  });

  it('keeps hard-stop legend swatches exactly consistent with the renderer classes', () => {
    for (let index = 0; index < 7; index++) {
      const css = balanceMapGradient(index);
      const stops = [...css.matchAll(/#([a-f0-9]{6}) (\d+)% (\d+)%/g)]
        .map((match) => [Number.parseInt(match[1], 16), Number(match[2]), Number(match[3])]);
      expect(stops).toEqual(balanceMapClasses(index).map((entry) => [entry.color, entry.min, entry.max]));
      expect(css).toContain('90deg in srgb');
      expect(stops).toHaveLength(5);
    }
    expect(balanceMapGradient(Number.NaN)).toBe('linear-gradient(90deg in srgb, #646b65 0% 100%)');
  });

  it('protects shared metadata and class entries against accidental consumer mutation', () => {
    const theme = balanceMapStyle(0);
    expect(Object.isFrozen(theme)).toBe(true);
    expect(Object.isFrozen(theme.colors)).toBe(true);
    expect(Object.isFrozen(theme.classes)).toBe(true);
    expect(theme.classes.every(Object.isFrozen)).toBe(true);
    expect(Object.isFrozen(balanceMapClasses(-1))).toBe(true);
    expect(() => { (theme.colors as unknown as number[])[0] = balanceMapNoDataColor; }).toThrow(TypeError);
    expect(() => { (theme.classes[0] as { color: number }).color = balanceMapNoDataColor; }).toThrow(TypeError);
    expect(balanceMapColor(0, 0)).toBe(0x4d2900);
  });
});