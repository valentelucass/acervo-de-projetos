import { intersects } from '../geography/map-geometry';
import type { Bounds, PreparedMap, PreparedPolygon } from '../geography/map-geometry';
import type { PreparedPhysicalGeography } from '../geography/physical-geography';

export interface PhysicalLightCoverage {
  bounds: Bounds;
  width: number;
  height: number;
  /** Binary land-only coverage for an R8 nearest sampler: 0 or 255. */
  coverage: Uint8Array;
}

const maximumSize = 256;
const maximumSpan = 32;
const mapBucketSize = 8;
const worldTop = -5;
const worldBottom = 175;

function validate(bounds: Bounds, width: number, height: number): void {
  if (!bounds || ![bounds.minX, bounds.minY, bounds.maxX, bounds.maxY].every(Number.isFinite)
    || !Number.isInteger(width) || !Number.isInteger(height)
    || width < 1 || height < 1 || width > maximumSize || height > maximumSize) {
    throw new RangeError('A máscara de luminosidade precisa de limites finitos e dimensões inteiras entre 1 e 256.');
  }
  const spanX = bounds.maxX - bounds.minX; const spanY = bounds.maxY - bounds.minY;
  if (spanX <= 0 || spanY <= 0 || spanX > maximumSpan || spanY > maximumSpan
    || bounds.minX < -360 || bounds.maxX > 720
    || bounds.minY < worldTop - maximumSpan || bounds.maxY > worldBottom + maximumSpan) {
    throw new RangeError('O footprint de luminosidade deve ter até 32 graus por eixo e permanecer próximo ao mundo.');
  }
}

/** Buckets and polygons are borrowed; neither arrays nor source rings are changed. */
function* candidates(map: PreparedMap, bounds: Bounds): Generator<void, PreparedPolygon[]> {
  const result: PreparedPolygon[] = []; const seen = new Set<PreparedPolygon>();
  let examined = 0;
  for (let y = Math.floor(bounds.minY / mapBucketSize); y <= Math.floor(bounds.maxY / mapBucketSize); y++) {
    for (let x = Math.floor(bounds.minX / mapBucketSize); x <= Math.floor(bounds.maxX / mapBucketSize); x++) {
      for (const polygon of map.buckets.get(`${x},${y}`) ?? []) {
        if (seen.has(polygon)) continue;
        seen.add(polygon);
        if (intersects(polygon.bounds, bounds)) result.push(polygon);
        if (++examined % 64 === 0) yield;
      }
    }
  }
  return result;
}

function* path(context: CanvasRenderingContext2D, polygon: PreparedPolygon, uniteLand = false): Generator<void> {
  if (!uniteLand) context.beginPath();
  let vertices = 0;
  for (const [ringIndex, ring] of polygon.rings.entries()) {
    if (ring.length < 6) continue;
    let reverse = false;
    if (uniteLand) {
      let signedArea = 0;
      for (let end = 0, start = ring.length - 2; end < ring.length; start = end, end += 2) {
        signedArea += ring[start] * ring[end + 1] - ring[end] * ring[start + 1];
        if (++vertices % 256 === 0) yield;
      }
      // Every polygon contributes winding1 on its land and0 in its holes.
      // Their sum is nonzero exactly on the union, including other countries'
      // enclaves/islands. Source coordinate arrays remain borrowed and untouched.
      reverse = (signedArea > 0) !== (ringIndex === 0);
    }
    const first = reverse ? ring.length - 2 : 0;
    context.moveTo(ring[first], ring[first + 1]);
    for (let index = reverse ? ring.length - 4 : 2; reverse ? index >= 0 : index < ring.length; index += reverse ? -2 : 2) {
      context.lineTo(ring[index], ring[index + 1]);
      if (++vertices % 256 === 0) yield;
    }
    context.closePath();
  }
}

/**
 * One source-fixed footprint. The owner schedules the generator, caches completed
 * bytes and owns any atlas/texture. No camera, phase, RAF, request or GPU resource.
 *
 * Land uses a single nonzero path with normalized outer/hole winding, avoiding
 * separate-country antialias seams in their true union. Inland water is subtracted
 * with evenodd holes. Longitude copies never move any source coordinate.
 * Only fully opaque raster texels surrounded by eight opaque neighbors survive;
 * that one-texel inward margin is a conservative visual clip, never new geography.
 * The outer texel remains zero because its external neighbors are not classified.
 * Canvas fill/readback are indivisible even though path/erosion work yields.
 */
export function* preparePhysicalLightCoverage(physical: PreparedPhysicalGeography, bounds: Bounds,
  width = maximumSize, height = maximumSize): Generator<void, PhysicalLightCoverage> {
  validate(bounds, width, height);
  const footprint = { ...bounds };
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  // Readback-oriented software rasterization avoids GPU triangulation seams
  // becoming false water when strict fully-opaque coverage is required.
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Não foi possível preparar a máscara física da luminosidade.');
  context.fillStyle = '#fff';
  const scaleX = width / (footprint.maxX - footprint.minX);
  const scaleY = height / (footprint.maxY - footprint.minY);
  for (const [map, operation] of [[physical.land, 'source-over'], [physical.lakes, 'destination-out']] as const) {
    context.globalCompositeOperation = operation;
    const uniteLand = operation === 'source-over';
    let landDrawn = false;
    if (uniteLand) context.beginPath();
    for (const shiftX of [-360, 0, 360]) {
      const query = {
        minX: Math.max(0, footprint.minX - shiftX), maxX: Math.min(360, footprint.maxX - shiftX),
        minY: Math.max(worldTop, footprint.minY), maxY: Math.min(worldBottom, footprint.maxY),
      };
      if (query.minX >= query.maxX || query.minY >= query.maxY) continue;
      const polygons = yield* candidates(map, query);
      if (!polygons.length) continue;
      context.setTransform(scaleX, 0, 0, scaleY, (shiftX - footprint.minX) * scaleX, -footprint.minY * scaleY);
      for (const polygon of polygons) {
        yield* path(context, polygon, uniteLand);
        if (uniteLand) landDrawn = true;
        else context.fill('evenodd');
        yield;
      }
    }
    if (landDrawn) { context.fill('nonzero'); yield; }
  }
  const pixels = context.getImageData(0, 0, width, height).data;
  const coverage = new Uint8Array(width * height);
  yield;
  // Strict alpha255 rejects anti-aliased coastal edges as well as inland water.
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let land = true;
      for (let dy = -1; dy <= 1 && land; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (pixels[((y + dy) * width + x + dx) * 4 + 3] !== 255) { land = false; break; }
        }
      }
      if (land) coverage[y * width + x] = 255;
    }
    if (y % 4 === 0) yield;
  }
  return { bounds: footprint, width, height, coverage };
}
