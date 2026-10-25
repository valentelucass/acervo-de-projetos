import type { MapVisualStroke } from '../presentation/map-visual-presets';
import type { MapVisualMode } from '../presentation/map-visual-types';

export interface CountryBorderStyle {
  readonly underlay: MapVisualStroke;
  readonly ink: MapVisualStroke;
}
export interface SelectedCountryBorderStyle extends CountryBorderStyle {
  readonly simplifyTolerancePx: number;
  readonly dash: { readonly lengthPx: number; readonly gapPx: number } | null;
}

const noUnderlay = Object.freeze({ color: 0x000000, widthPx: 0, alpha: 0 });
function material(detail: number): SelectedCountryBorderStyle {
  return Object.freeze({
    underlay: noUnderlay,
    ink: Object.freeze({ color: 0x000000, widthPx: 2 - .2 * detail, alpha: 1 }),
    simplifyTolerancePx: .5 * (1 - detail),
    dash: null,
  });
}

const macroStyles: Readonly<Record<MapVisualMode, SelectedCountryBorderStyle>> = Object.freeze({
  'atlas-vivo': material(0),
  operacoes: material(0),
  'cidades-ao-anoitecer': material(0),
});
const detailStyles: Readonly<Record<MapVisualMode, SelectedCountryBorderStyle>> = Object.freeze({
  'atlas-vivo': material(1),
  operacoes: material(1),
  'cidades-ao-anoitecer': material(1),
});

const countryMaterial: CountryBorderStyle = Object.freeze({
  underlay: noUnderlay,
  ink: Object.freeze({ color: 0x000000, widthPx: 1.5, alpha: 1 }),
});
const countryStyles: Readonly<Record<MapVisualMode, CountryBorderStyle>> = Object.freeze({
  'atlas-vivo': countryMaterial,
  operacoes: countryMaterial,
  'cidades-ao-anoitecer': countryMaterial,
});

/** One opaque black stroke in every mode. A disabled underlay must not be rendered. */
export function countryBorderStyle(mode: MapVisualMode): CountryBorderStyle {
  return countryStyles[mode];
}

/**
 * Selection only: neither occupation nor a military front, and never a land/water mask.
 * Draw a single selected-country overlay after ALL country and regional borders.
 * Render only the black ink, reusing the active ADM0 geometry; no halo or double border.
 * Widths are logical screen pixels: divide by camera scale for world-space strokes.
 * Pixi pixelLine:true forces a one-pixel line and cannot represent this material.
 * Keep it above geographic lighting; phase, zoom and national fill do not change the ink.
 * Zoom changes screen weight/display detail only: <=4 is simplified by <=.5px;
 * >=16 reuses the exact active ring. The stroke remains solid at every distance.
 * Never pass the simplified display paths to hit testing or physical geography.
 */
export function selectedCountryBorderStyle(mode: MapVisualMode, zoom = 1): SelectedCountryBorderStyle {
  const t = Number.isFinite(zoom) ? Math.max(0, Math.min(1, (zoom - 4) / 12)) : 0;
  if (t === 0) return macroStyles[mode];
  if (t === 1) return detailStyles[mode];
  return material(t * t * (3 - 2 * t));
}
