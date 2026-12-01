import { afterEach, describe, expect, it, vi } from 'vitest';
import { readMapPreferences, writeMapPreferences } from './map-preferences';

afterEach(() => vi.unstubAllGlobals());
describe('device map preferences', () => {
  it('round trips permanent day without storing campaign or pause state', () => {
    let stored: string | null = null;
    const storage = { getItem: vi.fn(() => stored), setItem: vi.fn((_key: string, value: string) => { stored = value; }) };
    vi.stubGlobal('localStorage', storage);
    writeMapPreferences({ mode: 'operacoes', cycleEnabled: false });
    expect(readMapPreferences()).toEqual({ mode: 'operacoes', cycleEnabled: false });
    expect(JSON.parse(stored!)).toEqual({ mode: 'operacoes', cycleEnabled: false });
    writeMapPreferences({ mode: 'cidades-ao-anoitecer', cycleEnabled: true });
    expect(readMapPreferences()).toEqual({ mode: 'cidades-ao-anoitecer', cycleEnabled: true });
  });

  it('does not mistake invalid or missing preferences for a disabled cycle', () => {
    for (const value of [null, 'invalid', 'null', '[]', '{"mode":"foreign","cycleEnabled":"false"}']) {
      vi.stubGlobal('localStorage', { getItem: () => value });
      expect(readMapPreferences()).toEqual({ mode: 'atlas-vivo', cycleEnabled: true });
    }
  });

  it('keeps the game usable when storage is unavailable', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } });
    expect(readMapPreferences()).toEqual({ mode: 'atlas-vivo', cycleEnabled: true });
    expect(() => writeMapPreferences({ mode: 'atlas-vivo', cycleEnabled: false })).not.toThrow();
  });
});
