import { describe, expect, it, vi } from 'vitest';
import { audioPreferencesKey, defaultAudioPreferences, readAudioPreferences, saveAudioPreferences } from './preferences';

describe('audio preferences', () => {
  it('restores explicit silence and zero without remembering activation', () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); } };
    const silent = { volume: 0, muted: true, musicVolume: 0, musicMuted: true };
    saveAudioPreferences(storage, silent);
    expect(readAudioPreferences(storage)).toEqual(silent);
    expect(JSON.parse(values.get(audioPreferencesKey)!)).not.toHaveProperty('activated');
    saveAudioPreferences(storage, defaultAudioPreferences);
    expect(readAudioPreferences(storage)).toEqual(defaultAudioPreferences);
  });
  it('handles malformed storage, denied access and invalid individual values', () => {
    expect(readAudioPreferences({ getItem: () => '{bad', setItem: vi.fn() })).toEqual(defaultAudioPreferences);
    const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(readAudioPreferences(blocked)).toEqual(defaultAudioPreferences);
    expect(() => saveAudioPreferences(blocked, defaultAudioPreferences)).not.toThrow();
    expect(readAudioPreferences({ getItem: () => JSON.stringify({ volume: -1, musicVolume: 8, muted: 'false', musicMuted: true }), setItem: vi.fn() }))
      .toEqual({ volume: 0, musicVolume: 1, muted: false, musicMuted: true });
  });
});
