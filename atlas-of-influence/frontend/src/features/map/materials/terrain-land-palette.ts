import { groundBiomeKinds } from '../urban/urban-ground-geometry';
import type { GroundBiome } from '../urban/urban-ground-geometry';
import type { Coordinate } from '../geography/map-geometry';
import type { TerrainPaintReference } from './terrain-paint-reference';

export interface LandPaletteReference extends TerrainPaintReference {
  landColors: Uint8ClampedArray;
  landClasses: Uint8Array;
}

/** Extend artistic land colors beneath coarse blue pixels. This never defines land or water:
 * callers must clip the result with independent physical vectors. The original classes stay intact. */
export function* extendLandPalette(reference: TerrainPaintReference,
  colors: Uint8ClampedArray): Generator<void, LandPaletteReference> {
  const { width, height, classes } = reference;
  const count = width * height;
  const landClasses = classes.slice();
  const queue = new Uint32Array(count);
  const visited = new Uint8Array(count);
  const water = groundBiomeKinds.indexOf('water');
  const localPalettes: Partial<Record<GroundBiome, readonly number[]>> = {
    vegetation: [121, 146, 77], dry: [158, 166, 94], rock: [131, 139, 118], desert: [194, 169, 114],
  };
  let head = 0; let tail = 0;
  for (let index = 0; index < count; index++) {
    if (classes[index] !== water && classes[index] < groundBiomeKinds.length) {
      // Macro relief shadows were authored for a distant panorama. Compress
      // their contrast before magnification; keep the biome's color family.
      const offset = index * 4;
      const greenShadow = colors[offset + 1] < 85 && colors[offset + 1] > colors[offset] + 4
        && colors[offset + 1] > colors[offset + 2];
      // Olive fallback is presentation only: keep the original biome class so
      // this normalization does not change the tree spawn field.
      const palette = localPalettes[greenShadow ? 'vegetation' : groundBiomeKinds[classes[index]]];
      if (palette) {
        const shade = Math.max(-6, Math.min(6, (colors[offset + 1] - 130) * .12));
        for (let channel = 0; channel < 3; channel++) colors[offset + channel] = palette[channel] + shade;
      }
      visited[index] = 1; queue[tail++] = index;
    }
    if (index % 4096 === 0) yield;
  }
  if (!tail) {
    landClasses.fill(groundBiomeKinds.indexOf('rock'));
    for (let index = 0; index < count; index++) {
      colors.set([125, 132, 114, 255], index * 4);
      if (index % 4096 === 0) yield;
    }
  }
  while (head < tail) {
    const index = queue[head++]; const x = index % width;
    for (const next of [x > 0 ? index - 1 : -1, x + 1 < width ? index + 1 : -1,
      index >= width ? index - width : -1, index + width < count ? index + width : -1]) {
      if (next < 0 || visited[next]) continue;
      visited[next] = 1; queue[tail++] = next;
      landClasses[next] = landClasses[index];
      for (let channel = 0; channel < 4; channel++) colors[next * 4 + channel] = colors[index * 4 + channel];
    }
    if (head % 4096 === 0) yield;
  }
  return { ...reference, landColors: colors, landClasses };
}

function selected(base: LandPaletteReference | undefined, tiles: readonly LandPaletteReference[], [x, y]: Coordinate) {
  let best = base; let density = base ? base.width / 360 : 0;
  for (const tile of tiles) {
    const b = tile.bounds;
    const next = Math.min(tile.width / (b.maxX - b.minX), tile.height / (b.maxY - b.minY));
    if (x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY && next > density) { best = tile; density = next; }
  }
  return best;
}

/** Palette only. Even an all-blue reference cannot create a physical lake. */
export function sampleLandPalette(base: LandPaletteReference | undefined, tiles: readonly LandPaletteReference[],
  point: Coordinate, output: number[]): GroundBiome {
  const source = selected(base, tiles, point);
  if (!source) { output[0] = 125; output[1] = 132; output[2] = 114; return 'rock'; }
  const { width, height, bounds, landColors, landClasses } = source;
  const px = (point[0] - bounds.minX) / (bounds.maxX - bounds.minX) * width - .5;
  const py = (point[1] - bounds.minY) / (bounds.maxY - bounds.minY) * height - .5;
  const firstX = Math.floor(px); const firstY = Math.floor(py);
  const tx = px - firstX; const ty = py - firstY;
  output[0] = output[1] = output[2] = 0;
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    const x = Math.max(0, Math.min(width - 1, firstX + dx));
    const y = Math.max(0, Math.min(height - 1, firstY + dy));
    const weight = (dx ? tx : 1 - tx) * (dy ? ty : 1 - ty);
    for (let c = 0; c < 3; c++) output[c] += landColors[(y * width + x) * 4 + c] * weight;
  }
  const x = Math.max(0, Math.min(width - 1, Math.round(px)));
  const y = Math.max(0, Math.min(height - 1, Math.round(py)));
  return groundBiomeKinds[landClasses[y * width + x]] ?? 'rock';
}
