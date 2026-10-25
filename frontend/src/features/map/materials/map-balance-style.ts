import { balanceLabels } from '../../countries/country-presentation';

export type BalanceMapPattern = 'lines' | 'grid' | 'dots' | 'crosses' | 'chevrons' | 'weave' | 'brackets' | 'crosshatch';
export type BalanceMapClassId = 'very-low' | 'low' | 'middle' | 'high' | 'very-high';

export interface BalanceMapClass {
  readonly id: BalanceMapClassId;
  /** Fixed national index bounds. The lower bound is inclusive. */
  readonly min: number;
  readonly max: number;
  readonly maxInclusive: boolean;
  readonly label: string;
  readonly rangeLabel: string;
  /** Opaque 0xRRGGBB; all observations in this class use exactly this pigment. */
  readonly color: number;
}

export interface BalanceMapStyle {
  readonly id: string;
  readonly label: string;
  /** Compatibility anchors at 0, 50 and 100; use classes for the full discrete legend. */
  readonly colors: readonly [number, number, number];
  readonly classes: readonly BalanceMapClass[];
  /** Decorative theme identity, never subnational observations or infrastructure. */
  readonly pattern: BalanceMapPattern;
  readonly symbol: string;
}

/** Missing/nonfinite data has its own ink; a valid index of zero retains its theme's first class. */
export const balanceMapNoDataColor = 0x646b65;

const classDefinitions = [
  ['very-low', 'Muito baixo', '0–<20'],
  ['low', 'Baixo', '20–<40'],
  ['middle', 'Intermediário', '40–<60'],
  ['high', 'Alto', '60–<80'],
  ['very-high', 'Muito alto', '80–100'],
] as const;

function style(id: string, index: number, palette: readonly [number, number, number, number, number],
  pattern: BalanceMapPattern, symbol: string): BalanceMapStyle {
  const classes = Object.freeze(classDefinitions.map(([classId, label, rangeLabel], ordinal) => Object.freeze({
    id: classId, min: ordinal * 20, max: (ordinal + 1) * 20, maxInclusive: ordinal === 4,
    label, rangeLabel, color: palette[ordinal],
  })));
  const colors = Object.freeze([palette[0], palette[2], palette[4]]) as readonly [number, number, number];
  return Object.freeze({ id, label: balanceLabels[index], colors, classes, pattern, symbol });
}

// Saturated, separated families. Both value lightness and the printed pattern
// remain available when color alone is difficult to distinguish.
const styles: readonly BalanceMapStyle[] = Object.freeze([
  style('economy', 0, [0x4d2900, 0x945700, 0xe7aa00, 0xffd33d, 0xfff5ae], 'lines', '▥'),
  style('fiscal', 1, [0x003442, 0x006f8a, 0x00afd4, 0x46dff1, 0xb9fbff], 'grid', '≡'),
  style('living-conditions', 2, [0x541a05, 0xac3d00, 0xf06c14, 0xffa456, 0xffdab0], 'dots', '⌂'),
  style('health', 3, [0x003b22, 0x007d40, 0x00bb65, 0x54e990, 0xc1ffd5], 'crosses', '✚'),
  style('safety', 4, [0x111b4d, 0x274b9c, 0x467cf0, 0x8cb6ff, 0xd9ecff], 'chevrons', '◇'),
  style('cohesion', 5, [0x2b114b, 0x66218f, 0xa946df, 0xd88cff, 0xf2d9ff], 'weave', '⋈'),
  style('governability', 6, [0x500c2d, 0x9c1a55, 0xe93f87, 0xff8cbb, 0xffd9ea], 'brackets', '▤'),
]);

const noDataStyle: BalanceMapStyle = Object.freeze({
  id: 'no-data', label: 'Sem dados de simulação',
  colors: Object.freeze([balanceMapNoDataColor, balanceMapNoDataColor, balanceMapNoDataColor]) as readonly [number, number, number],
  classes: Object.freeze([]), pattern: 'crosshatch', symbol: '∅',
});

export function balanceMapStyle(index: number): BalanceMapStyle {
  return Number.isInteger(index) && index >= 0 && index < styles.length ? styles[index] : noDataStyle;
}

/** Five fixed 20-point classes, independent of country, camera, lighting and the current sample. */
export function balanceMapClasses(index: number): readonly BalanceMapClass[] {
  return balanceMapStyle(index).classes;
}

/** National synthetic 0–100 scale, higher favorable. Missing observations have no numeric class. */
export function balanceMapClass(index: number, value: number | null | undefined): BalanceMapClass | null {
  const classes = balanceMapClasses(index);
  if (classes.length === 0 || typeof value !== 'number' || !Number.isFinite(value)) return null;
  const bounded = Math.max(0, Math.min(100, value));
  return classes[Math.min(4, Math.floor(bounded / 20))];
}

/** No interpolation: each national index maps to the same discrete pigment as its legend class. */
export function balanceMapColor(index: number, value: number | null | undefined): number {
  return balanceMapClass(index, value)?.color ?? balanceMapNoDataColor;
}

/** Hard stops match the renderer classes; a continuous gradient would imply colors absent from the map. */
export function balanceMapGradient(index: number): string {
  const classes = balanceMapClasses(index);
  const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`;
  if (classes.length === 0) return `linear-gradient(90deg in srgb, ${hex(balanceMapNoDataColor)} 0% 100%)`;
  return `linear-gradient(90deg in srgb, ${classes.map((entry) => `${hex(entry.color)} ${entry.min}% ${entry.max}%`).join(', ')})`;
}
