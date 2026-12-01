import type { Bounds, Coordinate } from '../geography/map-geometry';
import type { CityPlacement } from '../geography/pixel-world-geometry';

export interface GroundChunkPlan { key: string; x: number; y: number; size: 1 | 2 | 4; bounds: Bounds }
export interface GroundTreeCandidate { key: string; point: Coordinate; width: number; tint: number; priority: number }
export interface GroundClearingCity extends CityPlacement { groundRadius?: number }
export const groundBiomeKinds = ['vegetation', 'dry', 'desert', 'ice', 'rock', 'water'] as const;
export type GroundBiome = typeof groundBiomeKinds[number];
export interface GroundBiomeReference { width: number; height: number; classes: Uint8Array }
export const groundPixelsPerDegree = 256;
const groundSeed = 713029;
const treesPerDegree = 50;

/** Read the project's painted palette, not a climate/altitude or land-use dataset. */
export function classifyGroundBiome([red, green, blue]: readonly [number, number, number]): GroundBiome {
  if (![red, green, blue].every(Number.isFinite)) return 'rock';
  if (Math.min(red, green, blue) >= 190 && blue >= red - 3 && blue >= green - 5 && green >= red - 3) return 'ice';
  // Deep green relief shadows are land paint too (for example [0,25,22]).
  // This classification describes colors only; physical water always comes from vectors.
  if (red < 115 && green > red * 1.25 && blue > green + 8) return 'water';
  if ((red > 150 && green > 125 && red - green >= 8 && red - blue >= 24)
    || (red >= 210 && green >= 180 && red - blue >= 15 && red >= green - 4)
    || (red >= 60 && green >= 35 && red - green >= 8 && red - blue >= 24)) return 'desert';
  if (red > 125 && green > 130 && red - green > -21 && red <= green + 7 && blue < green * .75) return 'dry';
  if (red >= 100 && green >= 110 && Math.abs(red - green) < 24 && blue >= green * .72) return 'rock';
  // Dark warm rock is not evidence of vegetation. Only green-dominant paint enables trees.
  return green > red + 4 && green > blue + 5 ? 'vegetation' : 'rock';
}

/** Preserve every painted palette, including represented water, during interpolation. */
export function blendGroundBiomes(reference: GroundBiomeReference | undefined, [x, y]: Coordinate,
  output = new Float64Array(groundBiomeKinds.length), fallback: GroundBiome = 'rock'): Float64Array {
  output.fill(0);
  const fallbackIndex = groundBiomeKinds.indexOf(fallback);
  if (!reference || !Number.isFinite(x) || !Number.isFinite(y) || reference.width < 1 || reference.height < 1
    || reference.classes.length !== reference.width * reference.height) {
    output[fallbackIndex] = 1; return output;
  }
  // Reference values describe pixel centers, not the corner of a source cell.
  const pixelX = x / 360 * reference.width - .5;
  const pixelY = (y + 5) / 180 * reference.height - .5;
  const firstX = Math.floor(pixelX); const firstY = Math.floor(pixelY);
  const fractionX = pixelX - firstX; const fractionY = pixelY - firstY;
  let total = 0;
  for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) {
    const column = Math.max(0, Math.min(reference.width - 1, firstX + dx));
    const row = Math.max(0, Math.min(reference.height - 1, firstY + dy));
    const biome = reference.classes[row * reference.width + column];
    if (biome >= groundBiomeKinds.length) continue;
    const weight = (dx ? fractionX : 1 - fractionX) * (dy ? fractionY : 1 - fractionY);
    output[biome] += weight; total += weight;
  }
  // Normalize only missing/invalid source classes; water is never replaced by neighboring land.
  if (!total) output[fallbackIndex] = 1;
  else for (let index = 0; index < output.length; index++) output[index] /= total;
  return output;
}

/** Integer lattice hash; salt zero shares the coastal sample's original field. */
export function groundNoise(x: number, y: number, salt = 0): number {
  let value = Math.imul(x ^ groundSeed ^ Math.imul(salt, 1013), 374761393) ^ Math.imul(y, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

export function groundSmoothNoise(x: number, y: number, salt = 0): number {
  const column = Math.floor(x); const row = Math.floor(y);
  const tx = x - column; const ty = y - row;
  const sx = tx * tx * (3 - 2 * tx); const sy = ty * ty * (3 - 2 * ty);
  const top = groundNoise(column, row, salt) * (1 - sx) + groundNoise(column + 1, row, salt) * sx;
  const bottom = groundNoise(column, row + 1, salt) * (1 - sx) + groundNoise(column + 1, row + 1, salt) * sx;
  return top * (1 - sy) + bottom * sy;
}

export function groundForestDensity([x, y]: Coordinate): number {
  return groundSmoothNoise(x * 5, y * 5) * .65 + groundSmoothNoise(x * 14, y * 14) * .35;
}

/** Decorative clearings around real locality anchors; no land-use inventory is implied. */
export function cityClearing(point: Coordinate, cities: readonly GroundClearingCity[]): number {
  if (!point.every(Number.isFinite)) return 0;
  let clearing = 0;
  for (const city of cities) {
    const importance = Number.isFinite(city.rank) ? Math.max(0, Math.min(1, (6 - city.rank) / 6)) : 0;
    const supplied = typeof city.groundRadius === 'number' && Number.isFinite(city.groundRadius) && city.groundRadius > 0;
    const radius = supplied ? city.groundRadius! : city.capital ? .4 : .1 + importance * .26;
    const distance = Math.hypot(point[0] - city.point[0], point[1] - city.point[1]) / radius;
    // Layout-derived radii describe the complete urban footprint, not only its center.
    const t = Math.max(0, Math.min(1, supplied ? (distance - 1) / .3 : (distance - .22) / .78));
    clearing = Math.max(clearing, 1 - t * t * (3 - 2 * t));
  }
  return clearing;
}

function clippedBounds(bounds: Bounds): Bounds | undefined {
  if (![bounds.minX, bounds.minY, bounds.maxX, bounds.maxY].every(Number.isFinite)) return undefined;
  const result = { minX: Math.max(0, bounds.minX), maxX: Math.min(360, bounds.maxX),
    minY: Math.max(-5, bounds.minY), maxY: Math.min(175, bounds.maxY) };
  return result.minX < result.maxX && result.minY < result.maxY ? result : undefined;
}

/** Fixed world grid. Camera movement changes membership, never a chunk's world origin. */
export function groundChunkPlan(bounds: Bounds, zoom: number, limit = 16): GroundChunkPlan[] {
  const visible = clippedBounds(bounds);
  if (!visible || !Number.isFinite(zoom) || zoom < 64 || !Number.isFinite(limit) || limit < 1) return [];
  const budget = Math.min(16, Math.floor(limit));
  let size: 1 | 2 | 4 = zoom < 128 ? 2 : 1;
  const indices = (cell: number) => ({ firstX: Math.floor(visible.minX / cell), lastX: Math.ceil(visible.maxX / cell) - 1,
    firstY: Math.floor((visible.minY + 5) / cell), lastY: Math.ceil((visible.maxY + 5) / cell) - 1 });
  let range = indices(size);
  while (size < 4 && (range.lastX - range.firstX >= 4 || range.lastY - range.firstY >= 4
    || (range.lastX - range.firstX + 1) * (range.lastY - range.firstY + 1) > budget)) {
    size = size === 1 ? 2 : 4; range = indices(size);
  }
  const centerX = (visible.minX + visible.maxX) / 2; const centerY = (visible.minY + visible.maxY) / 2;
  // Unexpectedly large viewports still allocate at most a central 4x4 block.
  range.firstX = Math.max(range.firstX, Math.min(range.lastX - 3, Math.floor(centerX / size) - 1));
  range.firstY = Math.max(range.firstY, Math.min(range.lastY - 3, Math.floor((centerY + 5) / size) - 1));
  range.lastX = Math.min(range.lastX, range.firstX + 3); range.lastY = Math.min(range.lastY, range.firstY + 3);
  const result: GroundChunkPlan[] = [];
  for (let row = range.firstY; row <= range.lastY; row++) for (let column = range.firstX; column <= range.lastX; column++) {
    const x = column * size; const y = -5 + row * size;
    result.push({ key: `${size}:${x}:${y}`, x, y, size,
      bounds: { minX: x, minY: y, maxX: x + size, maxY: y + size } });
  }
  return result.sort((a, b) => Math.hypot(a.x + a.size / 2 - centerX, a.y + a.size / 2 - centerY)
    - Math.hypot(b.x + b.size / 2 - centerX, b.y + b.size / 2 - centerY) || a.key.localeCompare(b.key)).slice(0, budget);
}

/** Candidate geometry only: the layer applies land masks, clearings, density and its visible pool budget. */
export function groundTreeCandidates(bounds: Bounds): GroundTreeCandidate[] {
  const visible = clippedBounds(bounds);
  if (!visible) return [];
  const firstColumn = Math.floor(visible.minX * treesPerDegree); const lastColumn = Math.ceil(visible.maxX * treesPerDegree) - 1;
  const firstRow = Math.floor((visible.minY + 5) * treesPerDegree); const lastRow = Math.ceil((visible.maxY + 5) * treesPerDegree) - 1;
  const tints = [0xa8d88b, 0xb8e098, 0x93c980];
  const result: GroundTreeCandidate[] = [];
  for (let row = firstRow; row <= lastRow; row++) for (let column = firstColumn; column <= lastColumn; column++) {
    const point: Coordinate = [(column + .5) / treesPerDegree + (groundNoise(column, row, 1) - .5) * .018,
      -5 + (row + .5) / treesPerDegree + (groundNoise(column, row, 2) - .5) * .018];
    if (point[0] < visible.minX || point[0] >= visible.maxX || point[1] < visible.minY || point[1] >= visible.maxY) continue;
    result.push({ key: `tree:${column}:${row}`, point, width: .018 + groundNoise(column, row, 3) * .005,
      tint: tints[Math.floor(groundNoise(column, row, 4) * tints.length)], priority: groundNoise(column, row, 5) });
  }
  return result;
}
