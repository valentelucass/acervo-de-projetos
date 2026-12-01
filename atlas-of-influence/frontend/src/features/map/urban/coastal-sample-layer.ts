import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { geographicBounds, intersects, pickCountry, pointInRing, project } from '../geography/map-geometry';
import type { Bounds, Coordinate, PreparedMap } from '../geography/map-geometry';
import { buildUrbanLayout } from './urban-layout';
import { advanceGroundPreparation } from './urban-ground-preparation';
import { approachOpacity, scaleFade } from '../rendering/world-scale-transition';
import { buildingLightAnchors } from '../lighting/city-light-geometry';
import type { CityLightAnchor } from '../lighting/city-light-geometry';
import type { StreetLightSegment } from '../lighting/city-street-light-geometry';

interface View {
  bounds: Bounds; scale: number; zoom: number; selected: string; land: PreparedMap; regions?: PreparedMap;
  /** Physical ADM0 coast; administrative regions never define the land/water mask. */
  physicalLand?: PreparedMap;
  /** Physical lake/reservoir polygons, rasterized once with the physical coast. */
  physicalWater?: PreparedMap;
  /** Physical coast/lakes only. Decorative RGB paint is not water geometry. */
  isWater?: (point: Coordinate) => boolean; waterRevision?: number;
}
interface Piece { kind: string; point: Coordinate; width: number; rotation?: number; tint?: number; port?: boolean }
interface MovingShip { sprite: Sprite; origin: Coordinate; phase: number }
interface WaterTile { sprite: Sprite; flipX: number; flipY: number }
interface ArtPiece { piece: Piece; texture: Texture; bounds: Bounds; sprite?: Sprite; nightLights?: CityLightAnchor[] }
interface CoastalSurface { shore: HTMLCanvasElement; surface: HTMLCanvasElement; inside: (point: Coordinate) => boolean }
interface CoastalGround {
  ground: Container; landMask: Graphics; pieces: Piece[]; waterTiles: WaterTile[];
  textures: Texture[]; insideLand: (point: Coordinate) => boolean;
  nightStreets?: StreetLightSegment[];
}
interface CoastalPreparation {
  source: PreparedMap;
  physicalWater?: PreparedMap;
  isWater?: (point: Coordinate) => boolean; waterRevision?: number;
  task: Generator<void, CoastalGround | undefined>; milliseconds: number;
}

function pieceBounds(piece: Piece, texture: Texture): Bounds {
  const width = piece.width; const height = width * texture.height / texture.width;
  const offsetX = (.5 - (texture.defaultAnchor?.x ?? .5)) * width;
  const offsetY = (.5 - (texture.defaultAnchor?.y ?? .9)) * height;
  const cosine = Math.cos(piece.rotation ?? 0); const sine = Math.sin(piece.rotation ?? 0);
  const x = piece.point[0] + cosine * offsetX - sine * offsetY;
  const y = piece.point[1] + sine * offsetX + cosine * offsetY;
  const halfWidth = (Math.abs(cosine) * width + Math.abs(sine) * height) / 2;
  const halfHeight = (Math.abs(sine) * width + Math.abs(cosine) * height) / 2;
  return { minX: x - halfWidth, minY: y - halfHeight, maxX: x + halfWidth, maxY: y + halfHeight };
}

const extent = geographicBounds([-48.2, -25.5, -44.5, -22.1]);
const focusArea = geographicBounds([-47.1, -24.6, -45.5, -23.1]);
const representedCities = new Set(['Santos', 'São Paulo', 'São Vicente', 'Praia Grande', 'Guarujá', 'Cubatão']);
function focusCoverage([x, y]: Coordinate): number {
  return scaleFade(Math.min(x - focusArea.minX, focusArea.maxX - x,
    y - focusArea.minY, focusArea.maxY - y), 0, .12);
}
function focusMargin(bounds: Bounds): number {
  const x = (bounds.minX + bounds.maxX) / 2; const y = (bounds.minY + bounds.maxY) / 2;
  return Math.min(x - focusArea.minX, focusArea.maxX - x, y - focusArea.minY, focusArea.maxY - y);
}
const waterTileSize = .65;
const seed = 713029;
const districts: [number, number, number, number, number][] = [
  [-46.345, -23.958, .108, .048, -.14], [-46.49, -23.985, .090, .038, -.05],
  [-46.40, -24.055, .105, .027, -.12], [-46.24, -23.985, .052, .045, .12],
  [-46.45, -23.89, .052, .038, .22], [-46.626966, -23.556734, .28, .13, 0],
];
const districtShapes = districts.map(([longitude, latitude, width, height, angle]) => ({
  center: project([longitude, latitude]), width, height, cosine: Math.cos(angle), sine: Math.sin(angle),
}));

function noise(x: number, y: number): number {
  let value = Math.imul(x ^ seed, 374761393) ^ Math.imul(y, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number): number {
  const column = Math.floor(x); const row = Math.floor(y);
  const smooth = (value: number) => value * value * (3 - 2 * value);
  const tx = smooth(x - column); const ty = smooth(y - row);
  const top = noise(column, row) * (1 - tx) + noise(column + 1, row) * tx;
  const bottom = noise(column, row + 1) * (1 - tx) + noise(column + 1, row + 1) * tx;
  return top * (1 - ty) + bottom * ty;
}
function forestDensity([x, y]: Coordinate): number {
  return smoothNoise(x * 5, y * 5) * .65 + smoothNoise(x * 14, y * 14) * .35;
}
function urbanInfluence([x, y]: Coordinate): number {
  let influence = 0;
  for (const { center, width, height, cosine, sine } of districtShapes) {
    const dx = x - center[0]; const dy = y - center[1];
    const u = (dx * cosine + dy * sine) / width;
    const v = (-dx * sine + dy * cosine) / height;
    influence = Math.max(influence, Math.max(0, Math.min(1, (1.15 - Math.hypot(u, v)) * 2)));
  }
  return influence;
}
function fallbackSeaTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 4;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Não foi possível preparar a textura local.');
  context.fillStyle = '#105174'; context.fillRect(0, 0, 4, 4);
  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  return texture;
}

/** Rasterize the physical land union before estimating shoreline distance. */
function* coastalSurface(lookup: number[][][], isWater?: (point: Coordinate) => boolean,
  physicalWater?: PreparedMap): Generator<void, CoastalSurface> {
  const width = 1024;
  const height = Math.round(width * (extent.maxY - extent.minY) / (extent.maxX - extent.minX));
  const maskCanvas = document.createElement('canvas'); maskCanvas.width = width; maskCanvas.height = height;
  const mask = maskCanvas.getContext('2d');
  if (!mask) throw new Error('Não foi possível preparar a costa.');
  const scaleX = width / (extent.maxX - extent.minX); const scaleY = height / (extent.maxY - extent.minY);
  mask.setTransform(scaleX, 0, 0, scaleY, -extent.minX * scaleX, -extent.minY * scaleY);
  mask.fillStyle = '#fff';
  for (const rings of lookup) {
    mask.beginPath();
    for (const ring of rings) {
      if (ring.length < 6) continue;
      mask.moveTo(ring[0], ring[1]);
      for (let index = 2; index < ring.length; index += 2) {
        mask.lineTo(ring[index], ring[index + 1]);
        if (index % 2048 === 0) yield;
      }
      mask.closePath();
    }
    mask.fill('evenodd');
    yield;
  }
  if (physicalWater) {
    // The same physical vectors define both coast and lakes; do not repeat a
    // world point-in-polygon query for every pixel of this local mask.
    mask.globalCompositeOperation = 'destination-out';
    for (const feature of physicalWater.features) {
      if (!intersects(feature.bounds, extent)) continue;
      for (const polygon of feature.polygons) {
        if (!intersects(polygon.bounds, extent)) continue;
        const rings = polygon.rings.map((ring) => clip(ring, extent));
        if (rings[0].length < 6) continue;
        mask.beginPath();
        for (const ring of rings) {
          if (ring.length < 6) continue;
          mask.moveTo(ring[0], ring[1]);
          for (let index = 2; index < ring.length; index += 2) {
            mask.lineTo(ring[index], ring[index + 1]);
            if (index % 2048 === 0) yield;
          }
          mask.closePath();
        }
        mask.fill('evenodd');
        yield;
      }
    }
    mask.globalCompositeOperation = 'source-over';
  }
  const pixels = mask.getImageData(0, 0, width, height).data;
  const land = new Uint8Array(width * height); const distance = new Float32Array(width * height);
  yield;
  for (let index = 0; index < land.length; index++) {
    land[index] = pixels[index * 4 + 3] >= 128 ? 1 : 0;
    if (!physicalWater && land[index] && isWater?.([extent.minX + (index % width + .5) / scaleX,
      extent.minY + (Math.floor(index / width) + .5) / scaleY])) land[index] = 0;
    distance[index] = land[index] ? 0 : 100000;
    if (index % (width * 4) === 0) yield;
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      let value = distance[index];
      if (x) value = Math.min(value, distance[index - 1] + 1);
      if (y) value = Math.min(value, distance[index - width] + 1);
      if (x && y) value = Math.min(value, distance[index - width - 1] + 1.4142);
      if (y && x + 1 < width) value = Math.min(value, distance[index - width + 1] + 1.4142);
      distance[index] = value;
    }
    if (y % 4 === 0) yield;
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const index = y * width + x;
      let value = distance[index];
      if (x + 1 < width) value = Math.min(value, distance[index + 1] + 1);
      if (y + 1 < height) value = Math.min(value, distance[index + width] + 1);
      if (x + 1 < width && y + 1 < height) value = Math.min(value, distance[index + width + 1] + 1.4142);
      if (x && y + 1 < height) value = Math.min(value, distance[index + width - 1] + 1.4142);
      distance[index] = value;
    }
    if (y % 4 === 0) yield;
  }
  const shoreCanvas = document.createElement('canvas'); const surfaceCanvas = document.createElement('canvas');
  shoreCanvas.width = surfaceCanvas.width = width; shoreCanvas.height = surfaceCanvas.height = height;
  const shoreContext = shoreCanvas.getContext('2d'); const surfaceContext = surfaceCanvas.getContext('2d');
  if (!shoreContext || !surfaceContext) throw new Error('Não foi possível preparar a superfície.');
  const shore = shoreContext.createImageData(width, height); const surface = surfaceContext.createImageData(width, height);
  yield;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x; const offset = index * 4;
      const point: Coordinate = [extent.minX + (x + .5) / scaleX, extent.minY + (y + .5) / scaleY];
      const broad = smoothNoise(point[0] * 7, point[1] * 7);
      if (!land[index]) {
        const reach = 10 + broad * 14;
        const strength = Math.max(0, 1 - distance[index] / reach);
        shore.data[offset] = 41; shore.data[offset + 1] = 165; shore.data[offset + 2] = 158;
        shore.data[offset + 3] = Math.round(strength * strength * 138);
      } else {
        const density = Math.max(0, forestDensity(point) - urbanInfluence(point) * .50);
        const forest = Math.max(0, Math.min(1, (density - .36) * 3.2));
        const speckle = (noise(x, y) - .5) * 8;
        const beach = x > 0 && x + 1 < width && y > 0 && y + 1 < height
          && (!land[index - 1] || !land[index + 1] || !land[index - width] || !land[index + width]) && broad > .40;
        surface.data[offset] = beach ? 210 : Math.round(121 - forest * 78 + speckle);
        surface.data[offset + 1] = beach ? 190 : Math.round(146 - forest * 49 + speckle);
        surface.data[offset + 2] = beach ? 127 : Math.round(77 - forest * 30 + speckle);
        surface.data[offset + 3] = 255;
      }
    }
    yield;
  }
  shoreContext.putImageData(shore, 0, 0); surfaceContext.putImageData(surface, 0, 0);
  yield;
  // Keep CPU canvases private until the whole ground snapshot can be committed.
  return { shore: shoreCanvas, surface: surfaceCanvas, inside: ([x, y]) => {
    const column = Math.floor((x - extent.minX) * scaleX); const row = Math.floor((y - extent.minY) * scaleY);
    return column >= 0 && row >= 0 && column < width && row < height && land[row * width + column] === 1;
  } };
}

// Clip only the drawing of the local sample; source geographic rings stay intact.
function clip(ring: number[], bounds: Bounds): number[] {
  let points: Coordinate[] = [];
  for (let index = 0; index < ring.length; index += 2) points.push([ring[index], ring[index + 1]]);
  for (const [axis, limit, greater] of [[0, bounds.minX, true], [0, bounds.maxX, false],
    [1, bounds.minY, true], [1, bounds.maxY, false]] as const) {
    const output: Coordinate[] = [];
    if (!points.length) break;
    let previous = points[points.length - 1];
    let previousInside = greater ? previous[axis] >= limit : previous[axis] <= limit;
    for (const point of points) {
      const inside = greater ? point[axis] >= limit : point[axis] <= limit;
      if (inside !== previousInside) {
        const fraction = (limit - previous[axis]) / (point[axis] - previous[axis]);
        const intersection: Coordinate = [previous[0] + fraction * (point[0] - previous[0]),
          previous[1] + fraction * (point[1] - previous[1])];
        intersection[axis] = limit;
        output.push(intersection);
      }
      if (inside) output.push(point);
      previous = point;
      previousInside = inside;
    }
    points = output;
  }
  return points.flat();
}

/** Original illustrative urban fabric around a real geographic anchor/coast.
 * Streets, tree placement and buildings are art, never cadastral/geographic facts.
 * World coordinates are reused at every scale; no per-frame city regeneration.
 */
export class CoastalSampleLayer {
  readonly container = new Container();
  private readonly ground = new Container();
  private readonly objects = new Container();
  private landMask = new Graphics();
  private readonly sampleMask = new Sprite();
  private focusTexture?: Texture;
  private readonly smoke = new Container();
  private readonly seaTexture = fallbackSeaTexture();
  private readonly abort = new AbortController();
  private waterTexture?: Texture;
  private waterBitmap?: ImageBitmap;
  private waterTiles: WaterTile[] = [];
  private waterStarted = false;
  private readonly generatedTextures: Texture[] = [];
  private insideLand?: (point: Coordinate) => boolean;
  private textures: Partial<Record<string, Texture>> = {};
  private map?: PreparedMap;
  private lastView?: View;
  private pieces: Piece[] = [];
  private art: ArtPiece[] = [];
  private nightArt: ArtPiece[] = [];
  private nightStreets: StreetLightSegment[] = [];
  private allocatedArt = 0;
  private ships: MovingShip[] = [];
  private puffs: Graphics[] = [];
  private built = false;
  private artBuilt = false;
  private time = 0;
  private prepareMilliseconds = 0;
  private prepareSliceMilliseconds = 0;
  private maxPrepareSliceMilliseconds = 0;
  private preparation?: CoastalPreparation;
  private failedPreparation?: { source: PreparedMap; physicalWater?: PreparedMap;
    waterRevision?: number; hasWaterFilter: boolean };
  private physicalWater?: PreparedMap;
  private isWater?: (point: Coordinate) => boolean;
  private waterRevision?: number;
  private requested = false;
  private reveal = 0;
  private disposed = false;

  constructor(private readonly requestRender: () => void = () => {}) {
    this.container.eventMode = 'none';
    this.container.visible = false;
    this.container.alpha = 0;
    this.sampleMask.position.set(focusArea.minX, focusArea.minY);
    this.sampleMask.width = focusArea.maxX - focusArea.minX;
    this.sampleMask.height = focusArea.maxY - focusArea.minY;
    this.container.addChild(this.ground, this.objects, this.smoke, this.landMask, this.sampleMask);
    this.container.setMask({ mask: this.sampleMask, channel: 'alpha' });
  }

  get animated(): boolean { return this.container.visible && this.ships.length > 0; }

  /** Pointwise artistic coverage; geography and generic ground remain independent. */
  replacementOpacity(point: Coordinate): number {
    return !this.disposed && this.container.visible ? this.container.alpha * focusCoverage(point) : 0;
  }

  cityReplacementOpacity(city: { name: string; point: Coordinate }): number {
    return representedCities.has(city.name) ? this.replacementOpacity(city.point) : 0;
  }

  /** Existing allocated houses, towers and warehouses; focus/scene fades remain authoritative. */
  visibleNightLights(): readonly CityLightAnchor[] {
    if (this.disposed || !this.container.visible || this.container.alpha <= 0 || !this.objects.visible || this.objects.alpha <= 0) return [];
    const anchors: CityLightAnchor[] = [];
    for (const candidate of this.nightArt) {
      const sprite = candidate.sprite;
      if (!sprite?.visible || sprite.alpha <= 0 || !candidate.nightLights) continue;
      const coverage = this.replacementOpacity(candidate.piece.point);
      if (coverage <= 0) continue;
      for (const anchor of candidate.nightLights) {
        anchor.opacity = coverage * this.objects.alpha * sprite.alpha; anchors.push(anchor);
      }
    }
    return anchors;
  }

  /** Only the same composed roads that the ready coastal scene drew on physical land. */
  visibleNightStreets(): readonly StreetLightSegment[] {
    if (this.disposed || !this.ready() || !this.container.visible || this.container.alpha <= 0) return [];
    const segments: StreetLightSegment[] = [];
    for (const segment of this.nightStreets) {
      const midpoint: Coordinate = [(segment.a[0] + segment.b[0]) / 2, (segment.a[1] + segment.b[1]) / 2];
      const opacity = this.replacementOpacity(midpoint);
      if (opacity <= 0) continue;
      segment.opacity = opacity; segments.push(segment);
    }
    return segments;
  }

  diagnostics(): { allocated: number; visible: number; geography: string; prepareMilliseconds: number;
    prepareSliceMilliseconds: number; maxPrepareSliceMilliseconds: number; ready: boolean; preparing: boolean } {
    return { allocated: this.objects.children.length,
      visible: this.container.visible ? this.objects.children.filter((object) => object.visible).length : 0,
      geography: this.map ? 'Natural-Earth-ADM0' : 'unprepared',
      prepareMilliseconds: this.prepareMilliseconds, prepareSliceMilliseconds: this.prepareSliceMilliseconds,
      maxPrepareSliceMilliseconds: this.maxPrepareSliceMilliseconds,
      ready: this.ready(), preparing: Boolean(this.preparation) };
  }

  setTextures(textures: Partial<Record<string, Texture>>): void {
    if (this.disposed) return;
    this.textures = textures;
    this.artBuilt = false;
    if (this.lastView) this.update(this.lastView);
  }

  update(view: View): void {
    if (this.disposed) return;
    this.lastView = view;
    const wasRequested = this.requested;
    this.requested = (view.selected === 'BRA' || view.selected === '') && view.zoom >= 128
      && Number.isFinite(view.scale) && view.scale > 0
      && focusMargin(view.bounds) > 0 && view.bounds.minX >= extent.minX
      && view.bounds.maxX <= extent.maxX && view.bounds.minY >= extent.minY
      && view.bounds.maxY <= extent.maxY;
    if (!this.requested) {
      this.cancelPreparation(); this.reveal = 0; this.container.visible = false; this.container.alpha = 0;
      this.releaseSprites(); return;
    }
    if (!wasRequested) this.reveal = 0;
    if (!this.waterStarted) { this.waterStarted = true; void this.loadWater(); }
    const source = view.physicalLand ?? view.land;
    if (this.preparation && (this.preparation.source !== source || this.preparation.physicalWater !== view.physicalWater
      || this.preparation.waterRevision !== view.waterRevision
      || Boolean(this.preparation.isWater) !== Boolean(view.isWater))) this.cancelPreparation();
    // Physical detail stays authoritative through administrative or display-map changes.
    if (!this.built || this.map !== source || this.physicalWater !== view.physicalWater || this.waterRevision !== view.waterRevision
      || Boolean(this.isWater) !== Boolean(view.isWater)) {
      this.reveal = 0; this.container.visible = false; this.container.alpha = 0; this.releaseSprites();
      if (!this.preparation && !(this.failedPreparation?.source === source
        && this.failedPreparation.physicalWater === view.physicalWater
        && this.failedPreparation.waterRevision === view.waterRevision
        && this.failedPreparation.hasWaterFilter === Boolean(view.isWater))) {
        this.preparation = { source,
          physicalWater: view.physicalWater, isWater: view.isWater, waterRevision: view.waterRevision,
          task: this.buildGround(source, view.isWater, view.physicalWater), milliseconds: 0 };
        this.requestRender();
      }
      return;
    }
    this.cancelPreparation();
    if (!this.artBuilt && Object.keys(this.textures).length) this.buildArt();
    if (this.artBuilt) this.updateSprites(view.bounds);
    for (const { sprite: child } of this.ships) {
      child.visible = child.x >= view.bounds.minX - .14 && child.x <= view.bounds.maxX + .14
        && child.y >= view.bounds.minY - .16 && child.y <= view.bounds.maxY + .14;
    }
    this.showReadyScene();
    // The map advances transitions before updating the view. A warm re-entry
    // must wake that existing clock after resetting reveal to zero.
    if (!wasRequested && this.ready()) this.requestRender();
  }

  /** Use the map's existing clock, including cold-cache work while this container is hidden. */
  advanceTransition(deltaSeconds: number): boolean {
    if (this.disposed || !this.requested || !this.lastView) return false;
    const preparation = this.preparation;
    if (preparation) {
      try {
        const slice = advanceGroundPreparation(preparation.task);
        this.prepareSliceMilliseconds = slice.milliseconds;
        this.maxPrepareSliceMilliseconds = Math.max(this.maxPrepareSliceMilliseconds, slice.milliseconds);
        preparation.milliseconds += slice.milliseconds;
        if (slice.done) {
          this.preparation = undefined;
          if (slice.value) {
            this.commitGround(slice.value, preparation);
            this.prepareMilliseconds = preparation.milliseconds; this.failedPreparation = undefined;
          } else this.failedPreparation = { source: preparation.source, physicalWater: preparation.physicalWater,
            waterRevision: preparation.waterRevision,
            hasWaterFilter: Boolean(preparation.isWater) };
          this.update(this.lastView); this.requestRender();
        }
      } catch {
        this.cancelPreparation();
        this.failedPreparation = { source: preparation.source, physicalWater: preparation.physicalWater,
          waterRevision: preparation.waterRevision,
          hasWaterFilter: Boolean(preparation.isWater) };
        this.container.visible = false; this.container.alpha = 0; this.requestRender();
      }
    }
    if (this.ready()) {
      this.reveal = approachOpacity(this.reveal, 1, deltaSeconds);
      this.showReadyScene();
    }
    return Boolean(this.preparation) || (this.ready() && this.reveal < 1 && this.spatialOpacity(this.lastView) > 0);
  }

  private ready(): boolean {
    return this.requested && this.built && this.artBuilt && this.lastView !== undefined
      && this.map === (this.lastView.physicalLand ?? this.lastView.land)
      && this.physicalWater === this.lastView.physicalWater
      && this.waterRevision === this.lastView.waterRevision && Boolean(this.isWater) === Boolean(this.lastView.isWater);
  }

  private spatialOpacity(view: View): number {
    // Fade before crossing either activation boundary, over a fixed screen margin.
    const margin = Math.min(view.bounds.minX - extent.minX, extent.maxX - view.bounds.maxX,
      view.bounds.minY - extent.minY, extent.maxY - view.bounds.maxY,
      focusMargin(view.bounds)) * view.scale;
    return scaleFade(view.zoom, 128, 160) * scaleFade(margin, 0, 80);
  }

  private showReadyScene(): void {
    const ready = this.ready();
    if (ready && !this.focusTexture) {
      const size = 256; const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Não foi possível preparar a transição costeira.');
      const mask = context.createImageData(size, size);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const offset = (y * size + x) * 4;
        mask.data[offset] = mask.data[offset + 1] = mask.data[offset + 2] = 255;
        mask.data[offset + 3] = Math.round(255 * focusCoverage([
          focusArea.minX + x / (size - 1) * (focusArea.maxX - focusArea.minX),
          focusArea.minY + y / (size - 1) * (focusArea.maxY - focusArea.minY),
        ]));
      }
      context.putImageData(mask, 0, 0);
      this.focusTexture = Texture.from(canvas); this.focusTexture.source.scaleMode = 'linear';
      this.sampleMask.texture = this.focusTexture;
      this.sampleMask.width = focusArea.maxX - focusArea.minX; this.sampleMask.height = focusArea.maxY - focusArea.minY;
    }
    this.container.alpha = ready ? this.reveal * this.spatialOpacity(this.lastView!) : 0;
    this.container.visible = this.container.alpha > 0;
  }

  private cancelPreparation(): void {
    const preparation = this.preparation; this.preparation = undefined;
    preparation?.task.return(undefined);
  }

  private commitGround(snapshot: CoastalGround, preparation: CoastalPreparation): void {
    for (const child of this.ground.removeChildren()) child.destroy({ children: true, texture: false, textureSource: false });
    this.landMask.removeFromParent(); this.landMask.destroy();
    for (const texture of this.generatedTextures.splice(0)) texture.destroy(true);
    this.landMask = snapshot.landMask; this.container.addChildAt(this.landMask, 3);
    this.ground.addChild(snapshot.ground); this.generatedTextures.push(...snapshot.textures);
    this.waterTiles = snapshot.waterTiles; this.pieces = snapshot.pieces; this.insideLand = snapshot.insideLand;
    this.nightStreets = snapshot.nightStreets ?? [];
    this.map = preparation.source; this.built = true; this.artBuilt = false;
    this.physicalWater = preparation.physicalWater;
    this.isWater = preparation.isWater; this.waterRevision = preparation.waterRevision;
    if (this.waterTexture) for (const { sprite, flipX, flipY } of this.waterTiles) {
      sprite.texture = this.waterTexture;
      sprite.scale.set(flipX * waterTileSize / this.waterTexture.width, flipY * waterTileSize / this.waterTexture.height);
    }
  }

  private releaseSprites(): void {
    this.nightArt = [];
    if (!this.allocatedArt) return;
    for (const candidate of this.art) if (candidate.sprite) {
      candidate.sprite.destroy({ texture: false, textureSource: false }); candidate.sprite = undefined;
    }
    this.allocatedArt = 0;
  }

  private updateSprites(bounds: Bounds): void {
    this.nightArt = [];
    let visible = 0;
    // Pieces and generated ground stay cached; only visible art needs a sprite.
    for (const candidate of this.art) {
      if (!intersects(candidate.bounds, bounds)) {
        if (candidate.sprite) {
          candidate.sprite.destroy({ texture: false, textureSource: false }); candidate.sprite = undefined;
          this.allocatedArt--;
        }
        continue;
      }
      if (!candidate.sprite) {
        const { piece, texture } = candidate;
        const sprite = new Sprite(texture); candidate.sprite = sprite; this.allocatedArt++;
        sprite.anchor.set(texture.defaultAnchor?.x ?? .5, texture.defaultAnchor?.y ?? .9);
        sprite.position.set(...piece.point); sprite.width = piece.width; sprite.scale.y = sprite.scale.x;
        sprite.rotation = piece.rotation ?? 0; sprite.tint = piece.tint ?? 0xffffff;
        if (piece.kind === 'houses' || piece.kind === 'towers' || piece.kind === 'industry') {
          if (!candidate.nightLights) {
            const dx = (.5 - sprite.anchor.x) * sprite.width; const dy = (.9 - sprite.anchor.y) * sprite.height;
            const cosine = Math.cos(sprite.rotation); const sine = Math.sin(sprite.rotation);
            candidate.nightLights = buildingLightAnchors({
              id: `coast:${piece.kind}:${piece.point[0]}:${piece.point[1]}`,
              point: [piece.point[0] + dx * cosine - dy * sine, piece.point[1] + dx * sine + dy * cosine],
              kind: piece.port ? 'port' : piece.kind, width: sprite.width, height: sprite.height,
              rotation: sprite.rotation, opacity: 1,
            });
          }
        }
        // Keep the original Y-sorted piece order, followed by the animated boats.
        this.objects.addChildAt(sprite, visible);
      }
      if (candidate.nightLights?.length) this.nightArt.push(candidate);
      visible++;
    }
  }

  private async loadWater(): Promise<void> {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}art/ocean-water-v1.png`, { signal: this.abort.signal });
      if (!response.ok) return;
      const bitmap = await createImageBitmap(await response.blob());
      if (this.disposed) { bitmap.close(); return; }
      this.waterBitmap = bitmap;
      this.waterTexture = Texture.from(bitmap);
      this.waterTexture.source.scaleMode = 'nearest';
      for (const { sprite, flipX, flipY } of this.waterTiles) {
        sprite.texture = this.waterTexture;
        sprite.scale.set(flipX * waterTileSize / this.waterTexture.width,
          flipY * waterTileSize / this.waterTexture.height);
      }
      this.requestRender();
    } catch { /* The calm local fallback remains available offline on failure. */ }
  }

  private *buildGround(map: PreparedMap, isWater?: (point: Coordinate) => boolean,
    physicalWater?: PreparedMap): Generator<void, CoastalGround | undefined> {
    const ground = new Container(); const landMask = new Graphics(); ground.addChild(landMask);
    const pieces: Piece[] = []; const waterTiles: WaterTile[] = []; const textures: Texture[] = [];
    const nightStreets: StreetLightSegment[] = [];
    let completed = false;
    try {
      const brazil = map.features.find((feature) => feature.feature.properties.code === 'BRA');
      if (!brazil) return;
      const polygons = brazil.polygons.filter((polygon) => intersects(polygon.bounds, extent));
      const lookup: number[][][] = [];
      for (const polygon of polygons) {
        const rings = polygon.rings.map((ring) => clip(ring, extent));
        if (rings[0].length >= 6) lookup.push(rings);
        yield;
      }
      const waterAt = isWater ?? (physicalWater ? (point: Coordinate) => Boolean(pickCountry(physicalWater, point)) : undefined);
      const exactInside = (point: Coordinate) => !waterAt?.(point) && lookup.some((rings) => pointInRing(rings[0], point)
        && !rings.slice(1).some((ring) => pointInRing(ring, point)));
      const surface = yield* coastalSurface(lookup, isWater, physicalWater);
      const inside = (point: Coordinate) => !waterAt?.(point) && surface.inside(point);
      const water = new Container(); ground.addChild(water);
      const calmWater = new Sprite(this.seaTexture); water.addChild(calmWater);
      calmWater.width = extent.maxX - extent.minX; calmWater.height = extent.maxY - extent.minY;
      calmWater.position.set(extent.minX, extent.minY);
      const waterDetail = new Container(); waterDetail.alpha = .54; water.addChild(waterDetail);
      const waterTexture = this.waterTexture ?? this.seaTexture;
      const columns = Math.ceil((extent.maxX - extent.minX) / waterTileSize);
      const rows = Math.ceil((extent.maxY - extent.minY) / waterTileSize);
      // Reflected neighbours share identical edge pixels without changing the original PNG.
      for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
        const sprite = new Sprite(waterTexture);
        const flipX = column % 2 ? -1 : 1; const flipY = row % 2 ? -1 : 1;
        sprite.anchor.set(.5);
        sprite.position.set(extent.minX + (column + .5) * waterTileSize,
          extent.minY + (row + .5) * waterTileSize);
        sprite.scale.set(flipX * waterTileSize / waterTexture.width, flipY * waterTileSize / waterTexture.height);
        waterDetail.addChild(sprite);
        waterTiles.push({ sprite, flipX, flipY });
      }
      water.addChild(calmWater, waterDetail);
      const shore = new Sprite(); ground.addChild(shore);
      shore.position.set(extent.minX, extent.minY);
      shore.width = extent.maxX - extent.minX; shore.height = extent.maxY - extent.minY;
      const land = new Graphics(); ground.addChild(land);
      for (const polygon of polygons) {
        const outer = clip(polygon.rings[0], extent);
        if (outer.length < 6) continue;
        landMask.poly(outer).fill(0xffffff);
        land.poly(outer).fill(0x6f8e47);
        for (const hole of polygon.rings.slice(1)) {
          const ring = clip(hole, extent);
          if (ring.length >= 6) { land.poly(ring).cut(); landMask.poly(ring).cut(); }
        }
        yield;
      }
      const landDetails = new Container(); ground.addChild(landDetails);
      landDetails.mask = landMask;
      const texture = new Sprite(); landDetails.addChild(texture);
      texture.width = extent.maxX - extent.minX; texture.height = extent.maxY - extent.minY;
      texture.position.set(extent.minX, extent.minY);
      const roads = new Graphics(); landDetails.addChild(roads);
      const routeWorld = (points: Coordinate[], width: number) => {
        roads.poly(points.flat(), false).stroke({ color: 0x526657, alpha: .72, width: width + .0007, cap: 'round', join: 'round' });
        roads.poly(points.flat(), false).stroke({ color: 0xbbb8a0, width, cap: 'round', join: 'round' });
        // Cache subdivisions of this existing polyline during cooperative scene preparation.
        // No invented route or time-dependent scattering. The GPU also masks the full glow.
        for (let part = 1; part < points.length; part++) {
          const from = points[part - 1]; const to = points[part];
          const dx = to[0] - from[0]; const dy = to[1] - from[1];
          const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / .02));
          for (let step = 0; step < steps; step++) {
            const a: Coordinate = [from[0] + dx * step / steps, from[1] + dy * step / steps];
            const b: Coordinate = [from[0] + dx * (step + 1) / steps, from[1] + dy * (step + 1) / steps];
            if (!inside(a) || !inside(b) || !inside([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) continue;
            nightStreets.push({ id: `coast:street:${a[0]}:${a[1]}:${b[0]}:${b[1]}:${width}`,
              a, b, width, opacity: 1, priority: width >= .0015 ? 0 : 1 });
          }
        }
      };
      const route = (points: Coordinate[], width: number) => routeWorld(points.map(project), width);
      route([[-46.64, -23.55], [-46.58, -23.68], [-46.55, -23.78], [-46.48, -23.86], [-46.44, -23.91], [-46.33, -23.96]], .0022);
      route([[-46.6, -24.02], [-46.48, -24.01], [-46.4, -23.98], [-46.33, -23.96], [-46.24, -23.94], [-46.13, -23.85], [-45.98, -23.78]], .0018);
      route([[-46.82, -23.87], [-46.68, -23.82], [-46.56, -23.79], [-46.42, -23.77], [-46.18, -23.65]], .0015);
      for (const [longitude, latitude, radiusX, radiusY, angle] of districts) {
        if (longitude < -46.6 && latitude > -23.6) continue; // São Paulo has its own metropolitan plan below.
        const center = project([longitude, latitude]);
        const local = (x: number, y: number): Coordinate => [center[0] + x * Math.cos(angle) - y * Math.sin(angle),
          center[1] + x * Math.sin(angle) + y * Math.cos(angle)];
        const spacing = .017;
        const columns = Math.ceil(radiusX / spacing); const rows = Math.ceil(radiusY / spacing);
        for (let row = -rows; row <= rows; row++) {
          const y = row * spacing;
          if (row % 3 === 0 && Math.abs(y) < radiusY) {
            const span = radiusX * Math.sqrt(1 - (y / radiusY) ** 2);
            routeWorld([local(-span, y), local(0, y + .002 * (noise(row, columns) - .5)), local(span, y)], .0009);
          }
        }
        for (let column = -columns; column <= columns; column++) {
          const x = column * spacing;
          if (column % 3 === 0 && Math.abs(x) < radiusX) {
            const span = radiusY * Math.sqrt(1 - (x / radiusX) ** 2);
            routeWorld([local(x, -span), local(x + .002, 0), local(x, span)], .0009);
          }
          for (let row = -rows; row <= rows; row++) {
            const random = noise(column + columns * 11, row + rows * 17);
            const x = (column + .5) * spacing + (random - .5) * .003;
            const y = (row + .5) * spacing + (noise(row + 43, column) - .5) * .003;
            if ((x / radiusX) ** 2 + (y / radiusY) ** 2 > .88 + random * .28 || random < .09) continue;
            const point = local(x, y);
            if (inside(point)) pieces.push({ kind: random > .87 ? 'towers' : 'houses', point,
              width: random > .87 ? .018 : .012 + random * .004, rotation: angle });
          }
          yield;
        }
      }
      const saoPaulo = buildUrbanLayout({ id: 'NE-1159151621', code: 'BRA', name: 'São Paulo',
        point: project([-46.626966, -23.556734]), capital: false, rank: 1.3 });
      for (const road of saoPaulo.roads) {
        const points = road.points.map(([x, y]): Coordinate => [saoPaulo.origin[0] + x, saoPaulo.origin[1] + y]);
        if (points.every(inside)) routeWorld(points, road.width);
        yield;
      }
      for (const building of saoPaulo.buildings) {
        const point: Coordinate = [saoPaulo.origin[0] + building.x, saoPaulo.origin[1] + building.y];
        if (inside(point)) pieces.push({ kind: building.kind, point, width: building.width,
          rotation: building.rotation, tint: building.tint ?? (building.kind === 'tree' ? 0xb8e098 : undefined) });
        yield;
      }
      // Forests and rocky ridges are illustrative art, not a land-use inventory or DEM.
      const forestPieces: Piece[] = [];
      for (let row = 0; row < 112; row++) {
        for (let column = 0; column < 176; column++) {
          const random = noise(column + 300, row + 800);
          const point = project([-47.25 + column * .011 + (noise(column + 17, row + 113) - .5) * .014,
            -24.3 + row * .011 + (noise(column + 29, row + 500) - .5) * .014]);
          const density = forestDensity(point) - urbanInfluence(point) * .65;
          if (density < .40 || random > Math.min(.98, (density - .36) * 5.4)) continue;
          if (!inside(point)) continue;
          forestPieces.push({ kind: 'tree', point, width: .018 + noise(column + 67, row + 97) * .005,
            tint: [0xa8d88b, 0xb8e098, 0x93c980][Math.floor(noise(column, row + 77) * 3)] });
        }
        yield;
      }
      const anchor = project([-46.328496, -23.961836]);
      forestPieces.sort((a, b) => Math.hypot(a.point[0] - anchor[0], a.point[1] - anchor[1])
        - Math.hypot(b.point[0] - anchor[0], b.point[1] - anchor[1]));
      pieces.push(...forestPieces.slice(0, 4200));
      yield;
      for (const location of [[-46.76, -23.88], [-46.64, -23.82], [-46.52, -23.78],
        [-46.36, -23.73], [-46.18, -23.67], [-45.98, -23.65]] as Coordinate[]) {
        const point = project(location);
        if (inside(point)) pieces.push({ kind: 'mountain', point, width: .065 });
      }
      for (const location of [[-46.36, -23.935], [-46.31, -23.955], [-46.44, -23.88]] as Coordinate[]) {
        const original = project(location);
        const candidates: Coordinate[] = [original, [original[0] - .012, original[1] - .012],
          [original[0] + .012, original[1] - .018]];
        const point = candidates.find(exactInside);
        if (point) pieces.push({ kind: 'industry', point, width: .035 });
      }
      const docks = new Graphics(); const aprons = new Graphics(); ground.addChild(docks); landDetails.addChild(aprons);
      for (const warehouse of pieces.filter((piece) => piece.kind === 'industry')) {
        const directions: Coordinate[] = [[1, .5], [0, 1], [1, 0], [-.5, 1]];
        for (const direction of directions) {
          const length = Math.hypot(...direction); const dx = direction[0] / length; const dy = direction[1] / length;
          let edge: Coordinate | undefined;
          for (let step = 1; step < 22; step++) {
            const point: Coordinate = [warehouse.point[0] + dx * step * .0025, warehouse.point[1] + dy * step * .0025];
            if (!exactInside(point)) { edge = point; break; }
          }
          if (!edge) continue;
          const end: Coordinate = [edge[0] + dx * .014, edge[1] + dy * .014];
          if (exactInside(end)) continue;
          const sideX = -dy * .0017; const sideY = dx * .0017;
          docks.poly([edge[0] + sideX, edge[1] + sideY, end[0] + sideX, end[1] + sideY,
            end[0] - sideX, end[1] - sideY, edge[0] - sideX, edge[1] - sideY])
            .fill(0xb2b5a2).stroke({ color: 0x637c79, width: .0007 });
          routeWorld([warehouse.point, edge], .0015);
          aprons.rect(warehouse.point[0] - .015, warehouse.point[1] - .006, .030, .016).fill(0x9aa493);
          warehouse.port = true; // Light only quays that the existing coastal composition actually drew.
          for (let cargo = 0; cargo < 5; cargo++) {
            aprons.rect(warehouse.point[0] - .012 + cargo * .005, warehouse.point[1] + .007, .0035, .002)
              .fill([0x9f6c4b, 0x628b94, 0xa5a77d][cargo % 3]);
          }
          break;
        }
        yield;
      }
      ground.addChild(water, shore, land, landDetails, docks);
      landDetails.addChild(texture, aprons, roads);
      pieces.sort((a, b) => a.point[1] - b.point[1]);
      // Only a completed CPU snapshot gets GPU-backed resources. Cancellation before
      // this point disposes staging Graphics/sprites and drops its private canvases.
      const shoreTexture = Texture.from(surface.shore); textures.push(shoreTexture);
      const surfaceTexture = Texture.from(surface.surface); textures.push(surfaceTexture);
      shoreTexture.source.scaleMode = surfaceTexture.source.scaleMode = 'nearest';
      shore.texture = shoreTexture; texture.texture = surfaceTexture;
      shore.width = texture.width = extent.maxX - extent.minX;
      shore.height = texture.height = extent.maxY - extent.minY;
      if (isWater || physicalWater) {
        // A transparent surface must not uncover the old solid-land Graphics.
        // Reuse the physical coverage alpha for both land and details, preserving channels.
        const landCoverage = new Container(); ground.addChildAt(landCoverage, ground.getChildIndex(land));
        landCoverage.addChild(land, landDetails);
        const physicalMask = new Sprite(surfaceTexture); physicalMask.position.set(extent.minX, extent.minY);
        physicalMask.width = extent.maxX - extent.minX; physicalMask.height = extent.maxY - extent.minY;
        ground.addChild(physicalMask); landCoverage.setMask({ mask: physicalMask, channel: 'alpha' });
      }
      completed = true;
      return { ground, landMask, pieces, waterTiles, textures, insideLand: exactInside, nightStreets };
    } finally {
      if (!completed) {
        ground.destroy({ children: true, texture: false, textureSource: false });
        textures.forEach((texture) => texture.destroy(true));
      }
    }
  }

  private buildArt(): void {
    this.artBuilt = true;
    this.ships = [];
    this.puffs = [];
    for (const child of this.objects.removeChildren()) child.destroy({ children: true, texture: false, textureSource: false });
    this.allocatedArt = 0;
    this.art = this.pieces.flatMap((piece) => {
      const texture = this.textures[piece.kind];
      return texture ? [{ piece, texture, bounds: pieceBounds(piece, texture) }] : [];
    });
    for (const child of this.smoke.removeChildren()) child.destroy({ children: true });
    const shipTexture = this.textures.ship;
    const shipLocations = [[-46.305, -24.075, .22], [-46.12, -24.16, -.31], [-46.40, -24.18, .50]];
    if (shipTexture) for (const [index, [longitude, latitude, rotation]] of shipLocations.entries()) {
      const point = project([longitude, latitude]);
      if (this.insideLand?.(point)) continue;
      const sprite = new Sprite(shipTexture);
      sprite.anchor.set(.5);
      sprite.width = .018 + index * .002;
      sprite.scale.y = sprite.scale.x;
      sprite.rotation = rotation;
      sprite.position.set(...point);
      this.objects.addChild(sprite);
      this.ships.push({ sprite, origin: point, phase: index * 1.8 });
    }
    const origin = project([-46.44, -23.88]);
    for (let index = 0; index < 7; index++) {
      const puff = new Graphics().rect(-.002, -.002, .004, .003).fill(0xf0e9cf)
        .rect(-.001, -.004, .004, .003).fill(0xf6f0db);
      puff.position.set(origin[0], origin[1]);
      this.smoke.addChild(puff);
      this.puffs.push(puff);
    }
    this.animate(0);
  }

  animate(deltaSeconds: number): void {
    if (!this.container.visible || this.disposed) return;
    this.time += Math.max(0, Math.min(.05, deltaSeconds));
    for (const ship of this.ships) {
      const point: Coordinate = [ship.origin[0] + Math.sin(this.time * .035 + ship.phase) * .012,
        ship.origin[1] + Math.sin(this.time * .14 + ship.phase) * .001];
      if (!this.insideLand?.(point)) ship.sprite.position.set(...point);
    }
    const origin = project([-46.44, -23.88]);
    for (let index = 0; index < this.puffs.length; index++) {
      const phase = (this.time * .16 + index / this.puffs.length) % 1;
      const puff = this.puffs[index];
      puff.position.set(origin[0] + phase * .016, origin[1] - .015 - phase * .018);
      puff.alpha = (1 - phase) * .55;
      puff.scale.set(.8 + phase * 1.4);
    }
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelPreparation(); this.requested = false;
    this.abort.abort();
    this.container.mask = null;
    this.container.destroy({ children: true, texture: false, textureSource: false });
    this.focusTexture?.destroy(true); this.focusTexture = undefined;
    this.seaTexture.destroy(true);
    this.waterTexture?.destroy(true); this.waterBitmap?.close();
    for (const texture of this.generatedTextures.splice(0)) texture.destroy(true);
    this.waterTiles = []; this.insideLand = undefined;
    this.ships = [];
    this.puffs = [];
    this.pieces = [];
    this.art = []; this.nightArt = []; this.nightStreets = []; this.allocatedArt = 0;
    this.lastView = undefined;
    this.map = undefined;
    this.physicalWater = undefined;
    this.isWater = undefined; this.waterRevision = undefined; this.failedPreparation = undefined;
    this.textures = {};
  }
}
