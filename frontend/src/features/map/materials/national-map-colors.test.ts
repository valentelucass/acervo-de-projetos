import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { nationalMapColor } from './national-map-colors';
import type { MapVisualMode } from '../presentation/map-visual-types';

const modes: MapVisualMode[] = ['atlas-vivo', 'operacoes', 'cidades-ao-anoitecer'];
const catalog = JSON.parse(readFileSync(new URL('../../../../public/country-catalog/catalog.json', import.meta.url), 'utf8')) as {
  countries: { code: string; flag: { status: string } }[];
};
const channels = (color: number) => [(color >>> 16) & 255, (color >>> 8) & 255, color & 255];

// A basic screen-space pigment separation check, not a WCAG/text or visual-QA claim.
function colorSeparation(a: number, b: number): number {
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  const meanRed = (ar + br) / 2;
  return Math.sqrt((2 + meanRed / 256) * (ar - br) ** 2
    + 4 * (ag - bg) ** 2 + (2 + (255 - meanRed) / 256) * (ab - bb) ** 2);
}

describe('national map pigments', () => {
  it.each([
    ['atlas-vivo', 0x28774b, 0x3b6fa5, 0xb75a36],
    ['operacoes', 0x2d603f, 0x3f5786, 0xa94835],
    ['cidades-ao-anoitecer', 0x399475, 0x769cc2, 0xc96548],
  ] as const)('honors the external art reference for %s', (mode, brazil, usa, paraguay) => {
    expect(nationalMapColor('BRA', mode)).toBe(brazil);
    expect(nationalMapColor('USA', mode)).toBe(usa);
    expect(nationalMapColor('PRY', mode)).toBe(paraguay);
    const [red, green, blue] = channels(brazil);
    expect(green).toBeGreaterThan(red);
    expect(green).toBeGreaterThan(blue);
  });

  it('normalizes case and outer whitespace without interpreting prefixes or names', () => {
    for (const mode of modes) {
      expect(nationalMapColor(' bra ', mode)).toBe(nationalMapColor('BRA', mode));
      expect(nationalMapColor('\tUsA\n', mode)).toBe(nationalMapColor('USA', mode));
      for (const code of ['', ' ', 'Brasil', 'BR', 'BRA-extra', 'BRA USA', '__proto__', 'B R A', 'ZZZ', '123', 'uſa', 'ＢＲＡ']) {
        expect(nationalMapColor(code, mode), code).toBe(nationalMapColor('CNM', mode));
      }
      expect(nationalMapColor(null as unknown as string, mode)).toBe(nationalMapColor('CNM', mode));
    }
  });

  it('covers all packaged codes with finite RGB identities and stable call-order behavior', () => {
    expect(catalog.countries).toHaveLength(258);
    const special = new Set([...catalog.countries.filter((c) => c.flag.status === 'not-applicable').map((c) => c.code), 'GRL']);
    for (const mode of modes) {
      const first = new Map(catalog.countries.map(({ code }) => [code, nationalMapColor(code, mode)]));
      for (const { code } of [...catalog.countries].reverse()) {
        for (const otherMode of modes) nationalMapColor(code, otherMode);
        const color = nationalMapColor(code, mode);
        expect(Number.isInteger(color), code).toBe(true);
        expect(color, code).toBeGreaterThanOrEqual(0);
        expect(color, code).toBeLessThanOrEqual(0xffffff);
        expect(color, code).toBe(first.get(code));
        if (!special.has(code)) expect(color, code).not.toBe(nationalMapColor('ZZZ', mode));
      }
      const count = new Set(first.values()).size;
      expect(count).toBeGreaterThan(10);
      expect(count).toBeLessThan(40);
    }
  });

  it('keeps key neighbors distinct in every material family', () => {
    const pairs = [
      ['BRA', 'PRY'], ['BRA', 'ARG'], ['BRA', 'BOL'], ['BRA', 'URY'], ['BRA', 'PER'],
      ['BRA', 'COL'], ['BRA', 'VEN'], ['BRA', 'GUY'], ['BRA', 'SUR'], ['BRA', 'FRA'],
      ['PRY', 'ARG'], ['PRY', 'BOL'], ['USA', 'CAN'], ['USA', 'MEX'],
      ['COL', 'ECU'], ['COL', 'PER'], ['COL', 'VEN'], ['PER', 'ECU'], ['PER', 'BOL'],
      ['PER', 'CHL'], ['BOL', 'CHL'], ['BOL', 'ARG'], ['ARG', 'CHL'], ['ARG', 'URY'],
      ['GUY', 'VEN'], ['GUY', 'SUR'], ['SUR', 'FRA'],
    ];
    for (const mode of modes) for (const [a, b] of pairs) {
      expect(colorSeparation(nationalMapColor(a, mode), nationalMapColor(b, mode)), `${mode}: ${a}/${b}`).toBeGreaterThan(75);
    }
  });

  it('uses explicit neutral special-unit/ice styling without parent-country inheritance', () => {
    for (const mode of modes) {
      const ice = nationalMapColor('ATA', mode);
      for (const code of ['GRL', 'KAS', 'SPI']) expect(nationalMapColor(code, mode)).toBe(ice);
      for (const unit of catalog.countries.filter((c) => c.flag.status === 'not-applicable')) {
        const rgb = channels(nationalMapColor(unit.code, mode));
        expect(Math.max(...rgb) - Math.min(...rgb), unit.code).toBeLessThan(32);
      }
      expect(nationalMapColor('USG', mode)).not.toBe(nationalMapColor('USA', mode));
      expect(nationalMapColor('KAB', mode)).not.toBe(nationalMapColor('KAZ', mode));
      expect(nationalMapColor('CAN', mode)).not.toBe(ice);
      expect(nationalMapColor('RUS', mode)).not.toBe(ice);
    }
  });

  it('does not depend on a random stream, browser state or a wall clock', () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Randomness is not national identity'); });
    vi.useFakeTimers();
    try {
      vi.setSystemTime(0);
      const before = modes.map((mode) => nationalMapColor('DEU', mode));
      vi.setSystemTime(50_000_000_000);
      expect(modes.map((mode) => nationalMapColor('DEU', mode))).toEqual(before);
      expect(random).not.toHaveBeenCalled();
    } finally {
      random.mockRestore();
      vi.useRealTimers();
    }
  });

  it('has a safe Atlas Vivo fallback for stale runtime mode values', () => {
    expect(nationalMapColor('BRA', 'legacy' as MapVisualMode)).toBe(nationalMapColor('BRA', 'atlas-vivo'));
    expect(nationalMapColor('DEU', undefined as unknown as MapVisualMode)).toBe(nationalMapColor('DEU', 'atlas-vivo'));
  });
});
