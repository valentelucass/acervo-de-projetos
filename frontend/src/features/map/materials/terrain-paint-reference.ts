import type { Bounds, Coordinate } from '../geography/map-geometry';
import { groundBiomeKinds } from '../urban/urban-ground-geometry';
import type { GroundBiome, GroundBiomeReference } from '../urban/urban-ground-geometry';

export interface TerrainPaintReference {
  bounds: Bounds;
  width: number;
  height: number;
  classes: Uint8Array;
}

const worldBounds: Bounds = { minX: 0, minY: -5, maxX: 360, maxY: 175 };

function validRaster(reference: GroundBiomeReference): boolean {
  return Number.isSafeInteger(reference.width) && reference.width > 0
    && Number.isSafeInteger(reference.height) && reference.height > 0
    && reference.classes.length === reference.width * reference.height;
}

function sample(reference: GroundBiomeReference, bounds: Bounds, [x, y]: Coordinate): GroundBiome {
  // Each class belongs to its source pixel's complete cell. Inclusive world/tile
  // maxima map to the final pixel; no class interpolation or nearest-land search.
  const column = Math.min(reference.width - 1, Math.floor((x - bounds.minX) / (bounds.maxX - bounds.minX) * reference.width));
  const row = Math.min(reference.height - 1, Math.floor((y - bounds.minY) / (bounds.maxY - bounds.minY) * reference.height));
  return groundBiomeKinds[reference.classes[row * reference.width + column]] ?? 'rock';
}

/** Read the best available painted class without inventing detail absent from the source. */
export function sampleTerrainPaint(base: GroundBiomeReference | undefined,
  tiles: readonly TerrainPaintReference[], point: Coordinate): GroundBiome {
  const [x, y] = point;
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < worldBounds.minX || x > worldBounds.maxX
    || y < worldBounds.minY || y > worldBounds.maxY) return 'rock';
  let selected: TerrainPaintReference | undefined;
  let selectedDensity = 0;
  for (const tile of tiles) {
    const bounds = tile.bounds;
    if (!(bounds.minX <= x && x <= bounds.maxX && bounds.minY <= y && y <= bounds.maxY)) continue;
    const spanX = bounds.maxX - bounds.minX; const spanY = bounds.maxY - bounds.minY;
    if (!(spanX > 0 && spanY > 0) || !Number.isFinite(spanX) || !Number.isFinite(spanY)
      || bounds.minX < worldBounds.minX || bounds.maxX > worldBounds.maxX
      || bounds.minY < worldBounds.minY || bounds.maxY > worldBounds.maxY || !validRaster(tile)) continue;
    // Uniform source pixels use the same density on both axes. For an anisotropic
    // reference, its weaker axis bounds the detail actually available.
    const density = Math.min(tile.width / spanX, tile.height / spanY);
    if (density > selectedDensity) { selected = tile; selectedDensity = density; }
  }
  if (selected) return sample(selected, selected.bounds, point);
  return base && validRaster(base) ? sample(base, worldBounds, point) : 'rock';
}
