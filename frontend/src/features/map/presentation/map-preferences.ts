import type { MapVisualMode } from './map-visual-types';

export interface MapPreferences { mode: MapVisualMode; cycleEnabled: boolean }
const key = 'atlas.presentation.v1';
const defaults: MapPreferences = { mode: 'atlas-vivo', cycleEnabled: true };

/** Presentation preferences are local to the device, independent of campaign saves. */
export function readMapPreferences(): MapPreferences {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (!raw || typeof raw !== 'object') return { ...defaults };
    const data = raw as Record<string, unknown>;
    const mode = data.mode === 'operacoes' || data.mode === 'cidades-ao-anoitecer' ? data.mode : 'atlas-vivo';
    return { mode, cycleEnabled: data.cycleEnabled !== false };
  } catch { return { ...defaults }; }
}

export function writeMapPreferences(preferences: MapPreferences): void {
  try { localStorage.setItem(key, JSON.stringify(preferences)); } catch { /* Storage can be unavailable in private profiles. */ }
}
