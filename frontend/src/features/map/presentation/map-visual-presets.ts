import { mapVisualModeLabels } from './map-visual-types';
import type { LocalIllumination, MapVisualMode } from './map-visual-types';

/** Colors are opaque 0xRRGGBB; strengths/alpha/contrast are unitless in [0, 1]. */
export interface MapVisualTriplet<T> { readonly day: T; readonly twilight: T; readonly night: T }
export interface MapTerrainPalette {
  readonly base: number;
  readonly vegetation: number;
  readonly highlight: number;
  readonly shadow: number;
}
/** Px means logical screen pixels, independent of camera zoom or device pixel ratio. */
export interface MapVisualStroke { readonly color: number; readonly widthPx: number; readonly alpha: number }
export interface MapVisualPreset {
  readonly mode: MapVisualMode;
  readonly label: string;
  readonly terrain: {
    readonly material: 'mineral-pigment' | 'topographic-print' | 'night-miniature';
    readonly pattern: 'mineral-clusters' | 'engraved-contours' | 'night-relief';
    readonly reliefContrast: number;
    readonly textureStrength: number;
    readonly contourColor: number;
    readonly contourAlpha: number;
    readonly wash: { readonly color: number; readonly opacity: number };
    readonly palettes: MapVisualTriplet<MapTerrainPalette>;
    /** Multiplicative sprite tints; separate from the absolute material palette. */
    readonly tints: MapVisualTriplet<number>;
  };
  readonly ocean: {
    readonly palettes: MapVisualTriplet<number> & { readonly shallow: number };
    readonly tints: MapVisualTriplet<number>;
    readonly bathymetry: {
      readonly bands: number;
      readonly lineColor: number;
      readonly lineAlpha: number;
      readonly lineWidthPx: number;
      readonly spacingPx: number;
    };
  };
  readonly borders: {
    readonly country: MapVisualStroke;
    readonly sovereignty: MapVisualStroke;
    readonly front: MapVisualStroke;
    readonly frontUnderlay: MapVisualStroke;
    readonly occupation: {
      readonly pattern: 'wide-sparse-hatch' | 'oblique-print-hatch' | 'fine-diagonal-hatch';
      readonly color: number;
      readonly alpha: number;
      readonly widthPx: number;
      readonly spacingPx: number;
      /** Screen-plane direction in degrees; this is a material pattern, never an advance mask. */
      readonly angleDeg: number;
    };
  };
  readonly labels: {
    readonly textColor: number;
    readonly plateColor: number;
    readonly plateBorderColor: number;
    readonly plateAlpha: number;
    readonly plateBorderWidthPx: number;
    readonly fontFamily: string;
    readonly fontWeight: number;
    readonly fontSizePx: number;
    readonly capitalFontWeight: number;
    readonly capitalFontSizePx: number;
  };
  readonly clouds: { readonly dayTint: number; readonly twilightTint: number; readonly nightTint: number };
  /** Geographic overlay below clouds/lights/labels; never stack it with the tint adapter on the same material. */
  readonly atmosphere: {
    readonly nightColor: number;
    readonly nightOpacity: number;
    readonly twilightColor: number;
    readonly twilightOpacity: number;
  };
  readonly lights: {
    readonly warmColor: number;
    readonly coreColor: number;
    readonly dayIntensity: number;
    readonly twilightIntensity: number;
    readonly nightIntensity: number;
    readonly coreIntensity: number;
    readonly haloIntensity: number;
    /** Hard upper bound, not a radius to apply to every light. Operations allows no halo. */
    readonly maximumHaloRadiusPx: number;
  };
  /** Mode-specific ink identities, unaffected by local lighting, selection or camera. */
  readonly nationalColors: { readonly BRA: number; readonly USA: number; readonly PRY: number };
}
export interface MapVisualLighting {
  readonly terrainTint: number;
  readonly oceanTint: number;
  readonly cloudTint: number;
  readonly cityLightStrength: number;
}

function freezeTree<T extends object>(value: T): T {
  for (const child of Object.values(value)) if (child !== null && typeof child === 'object') freezeTree(child);
  return Object.freeze(value);
}

const cloudTints = { dayTint: 0xffffff, twilightTint: 0xded2bd, nightTint: 0x7d92ad };
const presets = freezeTree({
  'atlas-vivo': {
    mode: 'atlas-vivo', label: mapVisualModeLabels['atlas-vivo'],
    terrain: {
      material: 'mineral-pigment', pattern: 'mineral-clusters', reliefContrast: .64, textureStrength: .72,
      contourColor: 0x313f56, contourAlpha: .08, wash: { color: 0x819365, opacity: 0 },
      palettes: {
        day: { base: 0x819365, vegetation: 0x365f3f, highlight: 0xc8c294, shadow: 0x313f56 },
        twilight: { base: 0x6d7f60, vegetation: 0x31573e, highlight: 0xc7b58a, shadow: 0x313f56 },
        night: { base: 0x314e43, vegetation: 0x274a38, highlight: 0x74847a, shadow: 0x1c3040 },
      },
      tints: { day: 0xffffff, twilight: 0xe6d5ba, night: 0x8fa7b4 },
    },
    ocean: {
      palettes: { day: 0x103b53, twilight: 0x183a4d, night: 0x0a2335, shallow: 0x2f7882 },
      tints: { day: 0xffffff, twilight: 0xc4cdd2, night: 0x7a98ad },
      bathymetry: { bands: 2, lineColor: 0x507b87, lineAlpha: .06, lineWidthPx: .45, spacingPx: 28 },
    },
    borders: {
      country: { color: 0x244036, widthPx: .85, alpha: .88 },
      sovereignty: { color: 0x203f31, widthPx: .65, alpha: .78 },
      front: { color: 0xf8e4ae, widthPx: 2, alpha: 1 },
      frontUnderlay: { color: 0x182d31, widthPx: 3.6, alpha: .95 },
      occupation: { pattern: 'wide-sparse-hatch', color: 0x203f31, alpha: .36,
        widthPx: 1, spacingPx: 15, angleDeg: 40 },
    },
    labels: { textColor: 0xf1e6c8, plateColor: 0x152323, plateBorderColor: 0x9e8055,
      plateAlpha: .88, plateBorderWidthPx: .8, fontFamily: 'Bahnschrift SemiCondensed, Segoe UI, sans-serif',
      fontWeight: 600, fontSizePx: 16, capitalFontWeight: 700, capitalFontSizePx: 18 },
    clouds: cloudTints,
    atmosphere: { nightColor: 0x071218, nightOpacity: .80, twilightColor: 0x4c6077, twilightOpacity: .10 },
    lights: { warmColor: 0xdfa35d, coreColor: 0xf2d09a, dayIntensity: 0, twilightIntensity: .18,
      nightIntensity: .52, coreIntensity: .68, haloIntensity: .12, maximumHaloRadiusPx: 3 },
    nationalColors: { BRA: 0x28774b, USA: 0x3b6fa5, PRY: 0xb75a36 },
  },
  operacoes: {
    mode: 'operacoes', label: mapVisualModeLabels.operacoes,
    terrain: {
      material: 'topographic-print', pattern: 'engraved-contours', reliefContrast: .86, textureStrength: .46,
      contourColor: 0x35514d, contourAlpha: .42, wash: { color: 0xded0af, opacity: .20 },
      palettes: {
        day: { base: 0xded0af, vegetation: 0x62734e, highlight: 0xeee4c8, shadow: 0x61716b },
        twilight: { base: 0xa7a895, vegetation: 0x51684d, highlight: 0xd2ceb1, shadow: 0x465d64 },
        night: { base: 0x465d64, vegetation: 0x375447, highlight: 0x91a49e, shadow: 0x263d47 },
      },
      tints: { day: 0xffffff, twilight: 0xc1c6ba, night: 0xa5b6be },
    },
    ocean: {
      palettes: { day: 0x173a48, twilight: 0x122f3d, night: 0x0b2231, shallow: 0x507780 },
      tints: { day: 0xffffff, twilight: 0xb7c5cc, night: 0x7090a8 },
      bathymetry: { bands: 5, lineColor: 0x819c9e, lineAlpha: .22, lineWidthPx: .8, spacingPx: 18 },
    },
    borders: {
      country: { color: 0x24463d, widthPx: 1.1, alpha: .94 },
      sovereignty: { color: 0x284c35, widthPx: .8, alpha: .88 },
      front: { color: 0xf4e6c5, widthPx: 1.9, alpha: 1 },
      frontUnderlay: { color: 0x152c32, widthPx: 3.8, alpha: 1 },
      occupation: { pattern: 'oblique-print-hatch', color: 0x284c35, alpha: .5,
        widthPx: 1.25, spacingPx: 16, angleDeg: 50 },
    },
    labels: { textColor: 0x173a48, plateColor: 0xded0af, plateBorderColor: 0x35514d,
      plateAlpha: .94, plateBorderWidthPx: 1, fontFamily: 'Consolas, Cascadia Mono, monospace',
      fontWeight: 600, fontSizePx: 16, capitalFontWeight: 700, capitalFontSizePx: 18 },
    clouds: cloudTints,
    atmosphere: { nightColor: 0x0e1a20, nightOpacity: .72, twilightColor: 0x62727a, twilightOpacity: .08 },
    lights: { warmColor: 0xe3d7b3, coreColor: 0xe9debd, dayIntensity: 0, twilightIntensity: .08,
      nightIntensity: .38, coreIntensity: .58, haloIntensity: 0, maximumHaloRadiusPx: 0 },
    nationalColors: { BRA: 0x2d603f, USA: 0x3f5786, PRY: 0xa94835 },
  },
  'cidades-ao-anoitecer': {
    mode: 'cidades-ao-anoitecer', label: mapVisualModeLabels['cidades-ao-anoitecer'],
    terrain: {
      material: 'night-miniature', pattern: 'night-relief', reliefContrast: .58, textureStrength: .38,
      contourColor: 0x142b3d, contourAlpha: .11, wash: { color: 0x0e1923, opacity: .08 },
      palettes: {
        day: { base: 0x6b8866, vegetation: 0x365f4a, highlight: 0xbac49c, shadow: 0x29453e },
        twilight: { base: 0x405e53, vegetation: 0x2d5545, highlight: 0x91a291, shadow: 0x1d3742 },
        night: { base: 0x243f3a, vegetation: 0x244a3c, highlight: 0x57746d, shadow: 0x142b3d },
      },
      tints: { day: 0xffffff, twilight: 0xc2c7ce, night: 0x7d96a7 },
    },
    ocean: {
      palettes: { day: 0x0f354a, twilight: 0x102b3e, night: 0x071f31, shallow: 0x1c5368 },
      tints: { day: 0xffffff, twilight: 0xadbfca, night: 0x607f9b },
      bathymetry: { bands: 3, lineColor: 0x31596b, lineAlpha: .08, lineWidthPx: .5, spacingPx: 32 },
    },
    borders: {
      country: { color: 0x183934, widthPx: .9, alpha: .94 },
      sovereignty: { color: 0x4c8c70, widthPx: .7, alpha: .86 },
      front: { color: 0xebd5a2, widthPx: 2.1, alpha: 1 },
      frontUnderlay: { color: 0x0e1923, widthPx: 3.8, alpha: 1 },
      occupation: { pattern: 'fine-diagonal-hatch', color: 0x7e3028, alpha: .4,
        widthPx: .9, spacingPx: 18, angleDeg: 45 },
    },
    labels: { textColor: 0xe7e7d6, plateColor: 0x0e1923, plateBorderColor: 0x58746c,
      plateAlpha: .92, plateBorderWidthPx: .8, fontFamily: 'Bahnschrift SemiCondensed, Arial Narrow, sans-serif',
      fontWeight: 600, fontSizePx: 16, capitalFontWeight: 700, capitalFontSizePx: 18 },
    clouds: cloudTints,
    atmosphere: { nightColor: 0x050d10, nightOpacity: .88, twilightColor: 0x40566d, twilightOpacity: .14 },
    lights: { warmColor: 0xe4ab64, coreColor: 0xf2d09a, dayIntensity: 0, twilightIntensity: .25,
      nightIntensity: .74, coreIntensity: .74, haloIntensity: .18, maximumHaloRadiusPx: 4 },
    nationalColors: { BRA: 0x399475, USA: 0x769cc2, PRY: 0xc96548 },
  },
} satisfies Record<MapVisualMode, MapVisualPreset>);

/** Constant, deeply frozen presentation data. No clock, camera, state or texture work occurs here. */
export function getMapVisualPreset(mode: MapVisualMode): MapVisualPreset { return presets[mode]; }

function unit(value: number): number { return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0; }
function lightingWeights(illumination: LocalIllumination): MapVisualTriplet<number> {
  const day = unit(illumination.daylight01);
  const night = unit(illumination.night01);
  const twilight = unit(illumination.twilight01);
  const total = day + night;
  // Twilight is a local envelope, not a third competing sun. Invalid/all-zero factors use neutral day.
  const dayShare = total > 0 ? day / total : 1;
  return { day: (1 - twilight) * dayShare, twilight, night: (1 - twilight) * (1 - dayShare) };
}
function mixColor(day: number, twilight: number, night: number, weights: MapVisualTriplet<number>): number {
  const channel = (shift: number) => Math.round(((day >>> shift) & 255) * weights.day
    + ((twilight >>> shift) & 255) * weights.twilight + ((night >>> shift) & 255) * weights.night);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/**
 * Consumes only the supplied local factors. localPhase01 never selects a discrete palette or changes ink identity.
 * RGB rounding is the sole quantisation; weights remain continuous and non-finite inputs are ignored.
 * terrainTint/oceanTint are alternative material adapters, not an extra filter on the geographic atmosphere overlay.
 */
export function sampleMapVisualLighting(mode: MapVisualMode, illumination: LocalIllumination): MapVisualLighting {
  const preset = getMapVisualPreset(mode);
  const weights = lightingWeights(illumination);
  const terrain = preset.terrain.tints;
  const ocean = preset.ocean.tints;
  const clouds = preset.clouds;
  const lights = preset.lights;
  return {
    terrainTint: mixColor(terrain.day, terrain.twilight, terrain.night, weights),
    oceanTint: mixColor(ocean.day, ocean.twilight, ocean.night, weights),
    cloudTint: mixColor(clouds.dayTint, clouds.twilightTint, clouds.nightTint, weights),
    cityLightStrength: unit(lights.dayIntensity * weights.day + lights.twilightIntensity * weights.twilight
      + lights.nightIntensity * weights.night),
  };
}
