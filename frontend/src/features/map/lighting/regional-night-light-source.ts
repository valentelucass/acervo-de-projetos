export interface RegionalNightLightGrid {
  readonly version: 1;
  readonly id: 'black-marble-2016-grid';
  readonly year: 2016;
  readonly width: 360;
  readonly height: 180;
  readonly bounds: readonly [-180, -90, 180, 90];
  readonly rowOrder: 'north-to-south';
  readonly columnOrder: 'west-to-east';
  readonly encoding: 'uint8';
  /** Independent snapshot of the audited historical grid, without contrast changes. */
  readonly values: Uint8Array;
}
const width = 360;
const height = 180;
const length = width * height;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function validHeader(value: Record<string, unknown>): boolean {
  const bounds = value.bounds;
  return value.version === 1 && value.id === 'black-marble-2016-grid' && value.year === 2016
    && value.width === width && value.height === height && value.rowOrder === 'north-to-south'
    && value.columnOrder === 'west-to-east' && value.encoding === 'uint8'
    && Array.isArray(bounds) && bounds.length === 4
    && Object.hasOwn(bounds, 0) && bounds[0] === -180
    && Object.hasOwn(bounds, 1) && bounds[1] === -90
    && Object.hasOwn(bounds, 2) && bounds[2] === 180
    && Object.hasOwn(bounds, 3) && bounds[3] === 90;
}

/** Reads only the fixed 2016 NASA-derived JSON schema; no population/economic proxy.
 * Both the metadata tuple and bytes are detached from the supplied JSON object. */
export function readRegionalNightLightGrid(input: unknown): RegionalNightLightGrid {
  if (!record(input) || !validHeader(input) || !Array.isArray(input.values) || input.values.length !== length) {
    throw new Error('A grade histórica de iluminação noturna está inválida.');
  }
  const values = new Uint8Array(length);
  for (let index = 0; index < length; index++) {
    const value: unknown = input.values[index];
    if (!Object.hasOwn(input.values, index) || typeof value !== 'number'
      || !Number.isInteger(value) || value < 0 || value > 255) {
      throw new Error('A grade histórica de iluminação contém uma amostra inválida.');
    }
    values[index] = value;
  }
  return { version: 1, id: 'black-marble-2016-grid', year: 2016, width, height,
    bounds: [-180, -90, 180, 90], rowOrder: 'north-to-south', columnOrder: 'west-to-east',
    encoding: 'uint8', values };
}

/** Bilinear interpolation at 1-degree cell CENTERS, normalized linearly by 255.
 * Longitude wraps through the antimeridian; latitude clamps to the polar rows.
 * This is historical observed brightness, never a current development metric. */
export function sampleNightIntensity(grid: RegionalNightLightGrid, longitude: number, latitude: number): number {
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || !record(grid) || !validHeader(grid)
    || !(grid.values instanceof Uint8Array) || grid.values.length !== length) return 0;
  // Reduce before adding the grid offset so large finite longitudes retain their remainder.
  const x = ((longitude % 360 + 540) % 360) - .5;
  const y = Math.max(0, Math.min(height - 1, 89.5 - latitude));
  const left = Math.floor(x), top = Math.floor(y);
  const column = (left + width) % width;
  const nextColumn = (column + 1) % width;
  const nextRow = Math.min(height - 1, top + 1);
  const horizontal = x - left, vertical = y - top;
  const northWest = grid.values[top * width + column];
  const northEast = grid.values[top * width + nextColumn];
  const southWest = grid.values[nextRow * width + column];
  const southEast = grid.values[nextRow * width + nextColumn];
  const north = northWest + (northEast - northWest) * horizontal;
  const south = southWest + (southEast - southWest) * horizontal;
  return (north + (south - north) * vertical) / 255;
}

/** Pure artistic LOD, independent from facade availability and the visual clock. */
export function regionalLightScaleOpacity(zoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= 0 || zoom >= 48) return 0;
  if (zoom <= 16) return 1;
  const amount = (zoom - 16) / 32;
  return 1 - amount * amount * (3 - 2 * amount);
}
