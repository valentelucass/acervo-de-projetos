import { useCallback, useEffect, useRef, useState } from 'react';
import { createAmbientEngine } from './ambient-engine';
import type { AmbientEngine } from './ambient-engine';
import type { AmbientMix } from './environment';
import { attachAmbientVisibility } from './lifecycle';
import { loadAmbientRecordings, loadSoundtrack } from './recordings';
import { readAudioPreferences, saveAudioPreferences } from './preferences';

/** One owner per game UI; controls may close without resetting audio preferences. */
export function useMapAmbience() {
  const [engine, setEngine] = useState<AmbientEngine | null>(null);
  const active = useRef<AmbientEngine | null>(null);
  const latestMix = useRef<AmbientMix | null>(null);
  const receiveMix = useCallback((mix: AmbientMix) => {
    latestMix.current = mix;
    active.current?.setMix(mix);
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    let owned: AmbientEngine | null = null;
    let detach: (() => void) | undefined;
    const prepare = async () => {
      // Preload bytes before a gesture. Only the player's activation creates audio.
      const [nature, soundtrack] = await Promise.allSettled([
        loadAmbientRecordings({ signal: abort.signal }), loadSoundtrack({ signal: abort.signal }),
      ]);
      if (abort.signal.aborted) return;
      let storage: Storage | undefined;
      try { storage = window.localStorage; } catch { /* Storage may be unavailable in a host policy. */ }
      owned = createAmbientEngine({
        recordings: nature.status === 'fulfilled' ? nature.value.recordings : undefined,
        music: soundtrack.status === 'fulfilled' ? soundtrack.value : undefined,
        preferences: readAudioPreferences(storage),
        onPreferencesChange: (preferences) => saveAudioPreferences(storage, preferences),
      });
      active.current = owned;
      if (latestMix.current) owned.setMix(latestMix.current);
      detach = attachAmbientVisibility(owned);
      setEngine(owned);
    };
    void prepare();
    return () => {
      abort.abort();
      detach?.();
      if (active.current === owned) active.current = null;
      if (owned) void owned.dispose();
    };
  }, []);
  return { engine, receiveMix };
}
