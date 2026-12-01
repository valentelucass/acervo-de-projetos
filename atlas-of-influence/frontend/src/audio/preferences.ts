export interface AudioPreferences { volume: number; muted: boolean; musicVolume: number; musicMuted: boolean }
export const defaultAudioPreferences: AudioPreferences = { volume: .45, muted: false, musicVolume: .18, musicMuted: false };
export const audioPreferencesKey = 'atlas.audio.v1';
type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Activation is deliberately never persisted: a new session still needs a player gesture. */
export function readAudioPreferences(storage?: PreferenceStorage): AudioPreferences {
  const result = { ...defaultAudioPreferences };
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(audioPreferencesKey) ?? 'null');
    if (!parsed || typeof parsed !== 'object') return result;
    const value = parsed as Record<string, unknown>;
    for (const key of ['volume', 'musicVolume'] as const) {
      const candidate = value[key];
      if (typeof candidate === 'number' && Number.isFinite(candidate)) result[key] = Math.max(0, Math.min(1, candidate));
    }
    for (const key of ['muted', 'musicMuted'] as const) if (typeof value[key] === 'boolean') result[key] = value[key];
  } catch { /* Corrupt or unavailable storage falls back to quiet defaults. */ }
  return result;
}
export function saveAudioPreferences(storage: PreferenceStorage | undefined, value: AudioPreferences): void {
  try { storage?.setItem(audioPreferencesKey, JSON.stringify(value)); } catch { /* Session controls remain usable. */ }
}
