/** Presentation only: independent of the campaign calendar and saved simulation. */
export type MapVisualMode = 'atlas-vivo' | 'operacoes' | 'cidades-ao-anoitecer';

export interface MapVisualFrame {
  mode: MapVisualMode;
  /** Greenwich visual time: 0 midnight, .25 dawn, .5 noon, .75 dusk. */
  phase01: number;
  paused: boolean;
  /** Defaults to true. False gives uniform daylight without changing phase or pause. */
  cycleEnabled?: boolean;
}

export interface LocalIllumination {
  localPhase01: number;
  daylight01: number;
  night01: number;
  twilight01: number;
}

export interface MapVisualSnapshot extends MapVisualFrame {
  /** Geographic degrees, never projected pixels. */
  focusLongitude: number;
  focusLatitude: number;
  illumination: LocalIllumination;
}

export const mapVisualModeLabels: Readonly<Record<MapVisualMode, string>> = {
  'atlas-vivo': 'Atlas Vivo',
  operacoes: 'Operações',
  'cidades-ao-anoitecer': 'Cidades ao anoitecer',
};
