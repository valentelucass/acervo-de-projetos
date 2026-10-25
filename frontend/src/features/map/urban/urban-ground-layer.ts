import { Container, Sprite, Texture } from 'pixi.js';
import { intersects } from '../geography/map-geometry';
import type { Bounds, Coordinate, PreparedMap, PreparedPolygon } from '../geography/map-geometry';
import type { CityPlacement } from '../geography/pixel-world-geometry';
import { buildUrbanLayout } from './urban-layout';
import { classifyGroundBiome, groundBiomeKinds, groundChunkPlan, groundForestDensity, groundNoise,
  groundPixelsPerDegree, groundTreeCandidates } from './urban-ground-geometry';
import type { GroundBiome, GroundChunkPlan, GroundClearingCity, GroundTreeCandidate } from './urban-ground-geometry';
import { advanceGroundPreparation, compileGroundClearings } from './urban-ground-preparation';
import { extendLandPalette, sampleLandPalette } from '../materials/terrain-land-palette';
import type { LandPaletteReference } from '../materials/terrain-land-palette';
import { approachOpacity, scaleFade, treeScaleOpacity } from '../rendering/world-scale-transition';
import { coversWorldBounds } from '../rendering/world-scale-coverage';

export interface UrbanGroundView {
  bounds: Bounds;
  scale: number;
  zoom: number;
  selected: string;
  land: PreparedMap;
  regions?: PreparedMap;
  physicalLand?: PreparedMap;
  physicalWater?: PreparedMap;
  isWater?: (point: Coordinate) => boolean;
  waterRevision?: number;
  cities: CityPlacement[];
  localScene: boolean;
  sceneOpacity?: number;
}
interface Tree extends GroundTreeCandidate { column: number; row: number }
interface Chunk {
  plan: GroundChunkPlan;
  container: Container;
  textures: Texture[];
  trees: Tree[];
  cityKey: string;
  used: number;
  opacity: number;
}
interface Preparation { plan: GroundChunkPlan; cityKey: string; task: Generator<void, Chunk>; milliseconds: number }
interface TerrainSource { bitmap: ImageBitmap; bounds: Bounds; task?: Generator<void, LandPaletteReference> }
const cacheLimit = 16;
const visibleTreeLimit = 4000;
const padding = 32;

function clearingCities(plan: GroundChunkPlan, cities: readonly GroundClearingCity[]): GroundClearingCity[] {
  const b = plan.bounds;
  return cities.filter(({ point: [x, y], groundRadius }) => {
    const radius = (groundRadius ?? .4) * 1.3;
    return x >= b.minX - radius && x <= b.maxX + radius && y >= b.minY - radius && y <= b.maxY + radius;
  }).sort((a, b) => a.id.localeCompare(b.id));
}
function clearingKey(cities: readonly GroundClearingCity[]): string {
  return cities.map((city) => `${city.id}:${city.point.join(',')}:${city.rank}:${city.capital}:${city.groundRadius}`).join('|');
}
/** Decorative local ground. Geographic masks are data; soil, trees and clearings are art.
 * Cached chunks keep a fixed world pixel lattice at every supported chunk size.
 * The caller owns the miniature atlas; this layer owns only its generated textures/water.
 */
export class UrbanGroundLayer {
  readonly container = new Container();
  private readonly chunks = new Container();
  private readonly trees = new Container();
  private readonly cache = new Map<string, Chunk>();
  private readonly cityModels = new Map<string, { key: string; city: GroundClearingCity }>();
  private readonly failed = new Set<string>();
  private readonly dirtyTerrain = new Set<string>();
  private readonly treePool: Sprite[] = [];
  private wanted: GroundChunkPlan[] = [];
  private committed: GroundChunkPlan[] = [];
  private lastView?: UrbanGroundView;
  private sourceMap?: PreparedMap;
  private sourceWater?: PreparedMap;
  private sourceCountry = '';
  private treeTexture?: Texture;
  private biomeSource?: ImageBitmap;
  private biomeReference?: LandPaletteReference;
  private biomeRead?: Generator<void, LandPaletteReference>;
  private readonly terrainReferences = new Map<string, LandPaletteReference>();
  private readonly terrainSources = new Map<string, TerrainSource>();
  private terrainSamples: LandPaletteReference[] = [];
  private waterColors?: { width: number; height: number; pixels: Uint8ClampedArray };
  private waterStarted = false;
  private readonly abort = new AbortController();
  private preparationFrame = 0;
  private preparation?: Preparation;
  private tick = 0;
  private treeRevision = 0;
  private lastTreeKey = '';
  private ready = false;
  private active = false;
  private prepareMilliseconds = 0;
  private prepareSliceMilliseconds = 0;
  private maxPrepareSliceMilliseconds = 0;
  private disposed = false;
  private paletteRevision = 0;

  constructor(private readonly requestRender: () => void = () => {}) {
    this.container.eventMode = this.chunks.eventMode = this.trees.eventMode = 'none';
    this.container.visible = false;
    this.trees.sortableChildren = true;
    this.container.addChild(this.chunks, this.trees);
  }


  setTextures(textures: Partial<Record<string, Texture>>): void {
    if (this.disposed || this.treeTexture === textures.tree) return;
    this.treeTexture = textures.tree;
    this.treeRevision++;
    if (this.lastView) this.showReadyGround();
    this.requestRender();
  }

  /** Snapshot only: the map retains ownership of the supplied immutable bitmap. */
  setBiomeReference(bitmap: ImageBitmap): void {
    if (this.disposed || this.biomeSource === bitmap) return;
    this.biomeSource = bitmap;
    this.paletteRevision++;
    this.biomeReference = undefined;
    this.biomeRead = bitmap.width > 0 && bitmap.height > 0 && Math.abs(bitmap.width / bitmap.height - 2) <= .01
      ? this.readTerrain({ bitmap, bounds: { minX: 0, minY: -5, maxX: 360, maxY: 175 } }) : undefined;
    this.clearChunks(); this.container.visible = false;
    this.schedulePreparation(); this.requestRender();
  }

  /** Borrowed resident terrain bitmap; its owner removes this reference before closing it. */
  setTerrainReference(id: string, bitmap: ImageBitmap, bounds: Bounds): void {
    if (this.disposed || this.terrainSources.get(id)?.bitmap === bitmap) return;
    this.terrainSources.set(id, { bitmap, bounds }); this.terrainReferences.delete(id);
    while (this.terrainSources.size > 8) this.removeTerrainReference(this.terrainSources.keys().next().value!);
    this.terrainSamples = [...this.terrainReferences.values()]; this.invalidateTerrain(bounds);
    this.schedulePreparation();
  }

  removeTerrainReference(id: string): void {
    const source = this.terrainSources.get(id); if (!source) return;
    this.terrainSources.delete(id); this.terrainReferences.delete(id);
    this.paletteRevision++;
    this.terrainSamples = [...this.terrainReferences.values()]; this.invalidateTerrain(source.bounds);
  }

  private invalidateTerrain(bounds: Bounds): void {
    if (this.preparation && intersects(this.preparation.plan.bounds, bounds)) this.preparation = undefined;
    for (const [key, chunk] of this.cache) if (intersects(chunk.plan.bounds, bounds)) {
      // Keep completed detail visible until its atomic replacement is ready.
      this.dirtyTerrain.add(key);
    }
    this.failed.clear();
    this.treeRevision++; this.showReadyGround(); this.requestRender();
  }

  private *readTerrain(source: TerrainSource): Generator<void, LandPaletteReference> {
    const { bitmap, bounds } = source; const { width, height } = bitmap;
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d'); if (!context) throw new Error('Referência do terreno indisponível.');
    context.imageSmoothingEnabled = false; context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, width, height).data;
    const classes = new Uint8Array(width * height); const color: [number, number, number] = [0, 0, 0];
    yield;
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        const index = row * width + column; const offset = index * 4;
        color[0] = pixels[offset]; color[1] = pixels[offset + 1]; color[2] = pixels[offset + 2];
        classes[index] = groundBiomeKinds.indexOf(classifyGroundBiome(color));
      }
      if (row % 8 === 0) yield;
    }
    return yield* extendLandPalette({ width, height, classes, bounds }, pixels);
  }

  /** Called by the map's existing render clock, also while a cold cache reveals its chunks. */
  advanceTransition(deltaSeconds: number): boolean {
    let changed = false;
    for (const chunk of this.cache.values()) if (chunk.opacity < 1) {
      chunk.opacity = approachOpacity(chunk.opacity, 1, deltaSeconds); chunk.container.alpha = chunk.opacity;
      changed = true;
    }
    if (changed) { this.treeRevision++; this.showReadyGround(); }
    return changed;
  }

  update(view: UrbanGroundView): void {
    if (this.disposed) return;
    this.lastView = view;
    this.active = Boolean(this.biomeReference) && !view.localScene && view.zoom >= 64 && Number.isFinite(view.scale) && view.scale > 0
      && Boolean(view.selected) && view.land.features.some((feature) => feature.feature.properties.code === view.selected);
    if (!this.active) {
      this.ready = false; this.container.visible = false;
      cancelAnimationFrame(this.preparationFrame); this.preparationFrame = 0;
      this.preparation = undefined;
      this.schedulePreparation();
      return;
    }
    if (!this.waterStarted) { this.waterStarted = true; void this.loadWater(); }
    if (this.sourceMap !== (view.physicalLand ?? view.land) || this.sourceWater !== view.physicalWater || this.sourceCountry !== view.selected) {
      this.clearChunks();
      this.cityModels.clear();
      this.sourceMap = view.physicalLand ?? view.land; this.sourceWater = view.physicalWater; this.sourceCountry = view.selected;
    }
    this.lastView = { ...view, cities: this.cachedCityModels(view.cities) };

    this.wanted = groundChunkPlan(view.bounds, view.zoom, cacheLimit);
    const wantedKeys = new Set(this.wanted.map((plan) => plan.key));
    for (const key of this.failed) if (!wantedKeys.has(key)) this.failed.delete(key);
    for (const plan of this.wanted) {
      const chunk = this.cache.get(plan.key);
      if (chunk) chunk.used = ++this.tick;
    }
    this.showReadyGround();
    this.schedulePreparation();
  }

  private cachedCityModels(cities: readonly CityPlacement[]): GroundClearingCity[] {
    for (const city of cities) {
      const key = `${city.name}:${city.point.join(',')}:${city.rank}:${city.capital}`;
      const cached = this.cityModels.get(city.id);
      if (cached?.key === key) continue;
      const layout = buildUrbanLayout(city);
      const value = { ...city, groundRadius: Math.max(.08, layout.radius + .035) };
      this.cityModels.set(city.id, { key, city: value });
    }
    const current = new Set(cities.map((city) => city.id));
    for (const key of this.cityModels.keys()) {
      if (this.cityModels.size <= 64) break;
      if (!current.has(key)) this.cityModels.delete(key);
    }
    // A city leaving the viewport must not erase its clearing and rebake cached chunks.
    // History remains bounded and is cleared with the selected geography.
    return [...this.cityModels.values()].map((model) => model.city);
  }

  diagnostics(): { ready: boolean; chunks: number; visibleChunks: number; pending: number;
    trees: number; allocated: number; geography: string; prepareMilliseconds: number; prepareSliceMilliseconds: number;
    maxPrepareSliceMilliseconds: number; cellSize: number; failed: number; biomeReady: boolean } {
    return { ready: this.ready, chunks: this.cache.size,
      visibleChunks: this.container.visible ? [...this.cache.values()].filter((chunk) => chunk.container.visible).length : 0,
      pending: this.pending().length, trees: this.container.visible ? this.treePool.filter((tree) => tree.visible).length : 0,
      allocated: this.treePool.length, geography: this.sourceWater ? 'ADM0-and-vector-lakes' : 'ADM0-coast',
      prepareMilliseconds: this.prepareMilliseconds, cellSize: this.wanted[0]?.size ?? 0,
      prepareSliceMilliseconds: this.prepareSliceMilliseconds, maxPrepareSliceMilliseconds: this.maxPrepareSliceMilliseconds,
      failed: this.failed.size, biomeReady: Boolean(this.biomeReference) };
  }

  private sampleBiome(point: Coordinate): GroundBiome {
    return sampleLandPalette(this.biomeReference, this.terrainSamples, point, this.paletteColor);
  }
  /** Cached painted vegetation only. Callers must establish physical land first;
   * this palette never decides whether a coordinate is water. */
  vegetationAt(point: readonly [number, number]): boolean | undefined {
    return this.biomeReference ? this.sampleBiome([point[0], point[1]]) === 'vegetation' : undefined;
  }
  get biomeRevision(): number { return this.paletteRevision; }
  private readonly paletteColor = [0, 0, 0];

  private async loadWater(): Promise<void> {
    let bitmap: ImageBitmap | undefined;
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}art/ocean-water-v1.png`, { signal: this.abort.signal });
      if (!response.ok || this.disposed) return;
      bitmap = await createImageBitmap(await response.blob());
      if (this.disposed) return;
      const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height;
      const context = canvas.getContext('2d'); if (!context) return;
      context.drawImage(bitmap, 0, 0);
      this.waterColors = { width: bitmap.width, height: bitmap.height,
        pixels: context.getImageData(0, 0, bitmap.width, bitmap.height).data };
      for (const key of this.cache.keys()) this.dirtyTerrain.add(key);
      this.preparation = undefined; this.schedulePreparation(); this.requestRender();
    } catch { /* The restrained deep-water palette remains usable if the packaged PNG is unavailable. */ }
    finally { bitmap?.close(); }
  }

  private pending(): GroundChunkPlan[] {
    const view = this.lastView;
    if (!this.active || !view) return [];
    return this.wanted.filter((plan) => {
      if (this.failed.has(plan.key)) return false;
      const chunk = this.cache.get(plan.key);
      return !chunk || this.dirtyTerrain.has(plan.key) || chunk.cityKey !== clearingKey(clearingCities(plan, view.cities));
    });
  }

  private schedulePreparation(): void {
    if (!this.disposed && !this.preparationFrame && (this.biomeRead || (this.active
      && (this.pending().length || [...this.terrainSources.keys()].some((key) => !this.terrainReferences.has(key)))))) {
      this.preparationFrame = requestAnimationFrame(this.prepareNext);
    }
  }

  private prepareNext = (): void => {
    this.preparationFrame = 0;
    const view = this.lastView;
    if (!this.disposed && this.biomeRead) {
      try {
        const slice = advanceGroundPreparation(this.biomeRead);
        this.prepareSliceMilliseconds = slice.milliseconds;
        this.maxPrepareSliceMilliseconds = Math.max(this.maxPrepareSliceMilliseconds, slice.milliseconds);
        if (slice.done) {
          this.biomeReference = slice.value; this.biomeRead = undefined;
          this.paletteRevision++;
          if (view) this.update(view);
          this.requestRender();
        }
      } catch { this.biomeRead = undefined; }
      this.schedulePreparation(); return;
    }
    if (this.disposed || !this.active || !view) return;
    const reference = [...this.terrainSources.entries()].find(([key]) => !this.terrainReferences.has(key));
    if (reference) {
      const [key, source] = reference;
      try {
        source.task ??= this.readTerrain(source);
        const slice = advanceGroundPreparation(source.task);
        this.prepareSliceMilliseconds = slice.milliseconds;
        this.maxPrepareSliceMilliseconds = Math.max(this.maxPrepareSliceMilliseconds, slice.milliseconds);
        if (slice.done) {
          this.terrainReferences.set(key, slice.value); source.task = undefined;
          this.paletteRevision++;
          this.terrainSamples = [...this.terrainReferences.values()]; this.invalidateTerrain(source.bounds);
        }
      } catch { this.terrainSources.delete(key); }
      this.schedulePreparation(); return;
    }
    const pending = this.pending();
    const existing = this.preparation;
    if (existing && !pending.some((plan) => plan.key === existing.plan.key
      && clearingKey(clearingCities(plan, view.cities)) === existing.cityKey)) this.preparation = undefined;
    const plan = this.preparation?.plan ?? pending[0];
    if (!plan) return;
    if (!this.preparation) {
      const cities = clearingCities(plan, view.cities);
      this.preparation = { plan, cityKey: clearingKey(cities), task: this.buildChunk(plan, cities, view), milliseconds: 0 };
    }
    try {
      const preparation = this.preparation;
      const slice = advanceGroundPreparation(preparation.task);
      this.prepareSliceMilliseconds = slice.milliseconds;
      this.maxPrepareSliceMilliseconds = Math.max(this.maxPrepareSliceMilliseconds, slice.milliseconds);
      preparation.milliseconds += slice.milliseconds;
      if (slice.done) {
        const previous = this.cache.get(plan.key);
        slice.value.opacity = previous?.opacity ?? 0;
        if (previous) this.disposeChunk(previous);
        this.dirtyTerrain.delete(plan.key);
        this.cache.set(plan.key, slice.value); this.chunks.addChild(slice.value.container);
        this.treeRevision++; this.trimCache();
        this.prepareMilliseconds = preparation.milliseconds; this.preparation = undefined;
        this.showReadyGround(); this.requestRender();
      }
    } catch {
      // Leave the macro map visible when a browser cannot prepare a local canvas.
      this.failed.add(plan.key); this.preparation = undefined;
    }
    // Only a short CPU slice per frame. A 1024² chunk never runs all its passes in one callback.
    this.schedulePreparation();
  };

  private sourcePolygons(bounds: Bounds, view: UrbanGroundView): PreparedPolygon[] {
    return (view.physicalLand ?? view.land).features.flatMap((feature) => feature.polygons)
      .filter((polygon) => intersects(polygon.bounds, bounds));
  }

  private *buildChunk(plan: GroundChunkPlan, cities: GroundClearingCity[], view: UrbanGroundView): Generator<void, Chunk> {
    const size = plan.size * groundPixelsPerDegree;
    const expandedSize = size + padding * 2;
    const margin = padding / groundPixelsPerDegree;
    const expanded = { minX: plan.bounds.minX - margin, minY: plan.bounds.minY - margin,
      maxX: plan.bounds.maxX + margin, maxY: plan.bounds.maxY + margin };
    const maskCanvas = document.createElement('canvas'); maskCanvas.width = maskCanvas.height = expandedSize;
    const mask = maskCanvas.getContext('2d');
    if (!mask) throw new Error('Não foi possível preparar a máscara local.');
    mask.setTransform(groundPixelsPerDegree, 0, 0, groundPixelsPerDegree,
      -plan.bounds.minX * groundPixelsPerDegree + padding, -plan.bounds.minY * groundPixelsPerDegree + padding);
    mask.fillStyle = '#fff';
    // Union geographic land before adding details; no internal-UF shoreline is painted.
    for (const polygon of this.sourcePolygons(expanded, view)) {
      mask.beginPath();
      for (const ring of polygon.rings) {
        if (ring.length < 6) continue;
        mask.moveTo(ring[0], ring[1]);
        for (let index = 2; index < ring.length; index += 2) {
          mask.lineTo(ring[index], ring[index + 1]);
          if (index % 512 === 0) yield;
        }
        mask.closePath();
      }
      mask.fill('evenodd');
      yield;
    }
    // Inland water has its own polygon source. Administrative subdivisions and
    // decorative raster classes never modify this physical mask.
    mask.globalCompositeOperation = 'destination-out';
    for (const polygon of view.physicalWater?.features.flatMap((feature) => feature.polygons)
      .filter((polygon) => intersects(polygon.bounds, expanded)) ?? []) {
      mask.beginPath();
      for (const ring of polygon.rings) {
        mask.moveTo(ring[0], ring[1]);
        for (let index = 2; index < ring.length; index += 2) {
          mask.lineTo(ring[index], ring[index + 1]);
          if (index % 512 === 0) yield;
        }
        mask.closePath();
      }
      mask.fill('evenodd'); yield;
    }
    const pixels = mask.getImageData(0, 0, expandedSize, expandedSize).data;
    const land = new Uint8Array(expandedSize * expandedSize);
    yield;
    for (let row = 0; row < expandedSize; row++) {
      for (let column = 0; column < expandedSize; column++) {
        const index = row * expandedSize + column;
        land[index] = pixels[index * 4 + 3] >= 128 ? 1 : 0;
      }
      if (row % 4 === 0) yield;
    }
    const surfaceCanvas = document.createElement('canvas'); const shoreCanvas = document.createElement('canvas');
    surfaceCanvas.width = surfaceCanvas.height = shoreCanvas.width = shoreCanvas.height = size;
    const surfaceContext = surfaceCanvas.getContext('2d'); const shoreContext = shoreCanvas.getContext('2d');
    if (!surfaceContext || !shoreContext) throw new Error('Não foi possível preparar o solo local.');
    const surface = surfaceContext.createImageData(size, size); const shore = shoreContext.createImageData(size, size);
    const pixelX = Math.round(plan.bounds.minX * groundPixelsPerDegree);
    const pixelY = Math.round(plan.bounds.minY * groundPixelsPerDegree);
    const clearing = compileGroundClearings(cities);
    const point: Coordinate = [0, 0]; const color = [0, 0, 0];
    yield;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = (y + padding) * expandedSize + x + padding;
        const offset = (y * size + x) * 4;
        const grain = groundNoise(pixelX + x, pixelY + y) - .5;
        point[0] = plan.bounds.minX + (x + .5) / groundPixelsPerDegree;
        point[1] = plan.bounds.minY + (y + .5) / groundPixelsPerDegree;
        if (land[index]) {
          const biome = sampleLandPalette(this.biomeReference, this.terrainSamples, point, color);
          const olive = Math.max(0, Math.min(1, (color[1] - color[0] - 8) / 17))
            * Math.max(0, Math.min(1, (color[0] - color[2] - 13) / 31));
          const organicWeight = biome === 'vegetation' ? 1 : biome === 'dry' ? .4 : biome === 'rock' ? olive : 0;
          if (organicWeight > 0) {
            // Same organic world field and green family as Santos, with only
            // restrained macro-paint variation. Shadows never alter the mask.
            const forest = Math.max(0, Math.min(1, (groundForestDensity(point) - clearing(point[0], point[1]) * .5 - .36) * 3.2));
            const strength = forest * organicWeight;
            color[0] -= strength * 78; color[1] -= strength * 49; color[2] -= strength * 30;
          } else if (biome === 'desert') {
            const relief = (groundForestDensity(point) - .5) * 12;
            color[0] += relief; color[1] += relief * .9; color[2] += relief * .6;
          }
          for (let channel = 0; channel < 3; channel++) surface.data[offset + channel] = color[channel] + grain * 3;
        } else {
          // Same restrained deep-water palette as the macro painting. Geometry
          // comes exclusively from the fine vector mask above.
          const water = this.waterColors;
          if (water) {
            // Share the original Santos water lattice so its soft coverage edge
            // blends the same art phase into the surrounding generic ground.
            const u = (point[0] - 131.8) / .65; const v = (point[1] - 107.1) / .65;
            const column = Math.floor(u); const row = Math.floor(v);
            const x = Math.min(water.width - 1, Math.floor((column % 2 ? 1 - (u - column) : u - column) * water.width));
            const y = Math.min(water.height - 1, Math.floor((row % 2 ? 1 - (v - row) : v - row) * water.height));
            const source = (y * water.width + x) * 4;
            surface.data[offset] = 16 * .46 + water.pixels[source] * .54;
            surface.data[offset + 1] = 81 * .46 + water.pixels[source + 1] * .54;
            surface.data[offset + 2] = 116 * .46 + water.pixels[source + 2] * .54;
          } else {
            surface.data[offset] = 18 + grain * 2; surface.data[offset + 1] = 62 + grain * 2;
            surface.data[offset + 2] = 93 + grain * 2;
          }
        }
        surface.data[offset + 3] = 255;
      }
      if (y % 4 === 0) yield;
    }
    surfaceContext.putImageData(surface, 0, 0); shoreContext.putImageData(shore, 0, 0);
    yield;
    const inside = ([x, y]: Coordinate): boolean => {
      const column = Math.floor((x - plan.bounds.minX) * groundPixelsPerDegree) + padding;
      const row = Math.floor((y - plan.bounds.minY) * groundPixelsPerDegree) + padding;
      return column >= 0 && row >= 0 && column < expandedSize && row < expandedSize && land[row * expandedSize + column] === 1;
    };
    const trees: Tree[] = [];
    for (let band = 0; band < plan.size * 5; band++) {
      for (const tree of groundTreeCandidates({ ...plan.bounds,
        minY: plan.bounds.minY + band / 5, maxY: plan.bounds.minY + (band + 1) / 5 })) {
        if (!inside(tree.point)) continue;
        const biome = this.sampleBiome(tree.point);
        if (biome !== 'vegetation' && biome !== 'dry') continue;
        const density = groundForestDensity(tree.point) - clearing(tree.point[0], tree.point[1]) * .65;
        if (density < (biome === 'dry' ? .52 : .40)
          || tree.priority > Math.min(.98, (density - .36) * 5.4) * (biome === 'dry' ? .35 : 1)) continue;
        const [, column, row] = tree.key.split(':'); trees.push({ ...tree, column: Number(column), row: Number(row) });
      }
      yield;
    }
    // Stored geometry is not a sprite allocation. The visible sprite pool has its own hard cap.
    if (trees.length > 6000) trees.sort((a, b) => a.priority - b.priority || a.key.localeCompare(b.key)).length = 6000;
    // Textures are only created at commit, so cancelling an unfinished generator cannot leak Pixi resources.
    const surfaceTexture = Texture.from(surfaceCanvas); const shoreTexture = Texture.from(shoreCanvas);
    surfaceTexture.source.scaleMode = shoreTexture.source.scaleMode = 'nearest';
    const container = new Container(); container.eventMode = 'none'; container.visible = false;
    for (const texture of [shoreTexture, surfaceTexture]) {
      const sprite = new Sprite(texture); sprite.position.set(plan.bounds.minX, plan.bounds.minY);
      sprite.width = sprite.height = plan.size; sprite.eventMode = 'none'; container.addChild(sprite);
    }
    return { plan, container, textures: [surfaceTexture, shoreTexture], trees,
      cityKey: clearingKey(cities), used: ++this.tick, opacity: 0 };
  }

  private showReadyGround(): void {
    const view = this.lastView;
    if (!this.active || !view || !this.wanted.length) { this.ready = false; this.container.visible = false; return; }
    const allReady = this.wanted.every((plan) => this.cache.has(plan.key));
    const required = { minX: Math.max(0, view.bounds.minX), minY: Math.max(-5, view.bounds.minY),
      maxX: Math.min(360, view.bounds.maxX), maxY: Math.min(175, view.bounds.maxY) };
    const previous = this.committed.filter((plan) => this.cache.has(plan.key));
    const previousCovers = coversWorldBounds(previous.map((plan) => plan.bounds), required);
    // Keep a warm coarser level until its replacement has finished revealing.
    if (allReady && (!previousCovers || this.wanted.every((plan) => this.cache.get(plan.key)!.opacity >= 1))) {
      this.committed = this.wanted;
    }
    const display = previousCovers ? this.committed : this.wanted.filter((plan) => this.cache.has(plan.key));
    this.ready = coversWorldBounds(display.map((plan) => plan.bounds), required);
    this.container.alpha = scaleFade(view.zoom, 64, 96) * (view.sceneOpacity ?? 1);
    this.container.visible = display.length > 0 && this.container.alpha > 0;
    const committedKeys = new Set(display.map((plan) => plan.key));
    for (const [key, chunk] of this.cache) {
      chunk.container.visible = committedKeys.has(key) && intersects(chunk.plan.bounds, view.bounds);
      chunk.container.alpha = chunk.opacity;
    }
    this.showTrees(view, committedKeys);
  }

  private showTrees(view: UrbanGroundView, committedKeys: ReadonlySet<string>): void {
    const key = `${view.bounds.minX}:${view.bounds.minY}:${view.bounds.maxX}:${view.bounds.maxY}:${view.zoom}:${this.treeRevision}`;
    if (key === this.lastTreeKey) return;
    this.lastTreeKey = key;
    if (!this.treeTexture) { this.treePool.forEach((tree) => { tree.visible = false; }); return; }
    const candidates: (Tree & { opacity: number; cohort: number })[] = [];
    const seen = new Set<string>();
    for (const [chunkKey, chunk] of this.cache) {
      if (!committedKeys.has(chunkKey) || !intersects(chunk.plan.bounds, view.bounds)) continue;
      for (const tree of chunk.trees) {
        if (view.isWater?.(tree.point)) continue;
        const opacity = treeScaleOpacity(tree.column, tree.row, view.zoom) * chunk.opacity;
        if (opacity <= 0 || seen.has(tree.key)) continue;
        const [x, y] = tree.point;
        if (x >= view.bounds.minX - .03 && x <= view.bounds.maxX + .03
          && y >= view.bounds.minY - .03 && y <= view.bounds.maxY + .03) {
          seen.add(tree.key);
          const cohort = tree.column % 4 === 0 && tree.row % 4 === 0 ? 0 : tree.column % 2 === 0 && tree.row % 2 === 0 ? 1 : 2;
          candidates.push({ ...tree, opacity, cohort });
        }
      }
    }
    if (candidates.length > visibleTreeLimit) candidates.sort((a, b) => a.cohort - b.cohort || a.priority - b.priority || a.key.localeCompare(b.key));
    const count = Math.min(visibleTreeLimit, candidates.length);
    for (let index = 0; index < count; index++) {
      let sprite = this.treePool[index];
      if (!sprite) {
        sprite = new Sprite(this.treeTexture); sprite.anchor.set(.5, .9); sprite.eventMode = 'none';
        this.treePool.push(sprite); this.trees.addChild(sprite);
      }
      const tree = candidates[index]; sprite.texture = this.treeTexture; sprite.visible = true;
      sprite.position.set(...tree.point); sprite.width = tree.width; sprite.scale.y = sprite.scale.x;
      sprite.tint = tree.tint; sprite.zIndex = tree.point[1];
      sprite.alpha = tree.opacity;
    }
    for (let index = count; index < this.treePool.length; index++) this.treePool[index].visible = false;
    this.trees.sortChildren();
  }

  private trimCache(): void {
    const wanted = new Set(this.wanted.map((plan) => plan.key));
    const displayed = new Set(this.committed.filter((plan) => this.lastView && intersects(plan.bounds, this.lastView.bounds)).map((plan) => plan.key));
    const candidates = [...this.cache.values()].filter((chunk) => !wanted.has(chunk.plan.key))
      .sort((a, b) => Number(displayed.has(a.plan.key)) - Number(displayed.has(b.plan.key)) || a.used - b.used);
    while (this.cache.size > cacheLimit && candidates.length) {
      const chunk = candidates.shift()!; this.cache.delete(chunk.plan.key); this.disposeChunk(chunk);
    }
  }

  private disposeChunk(chunk: Chunk): void {
    chunk.container.destroy({ children: true, texture: false, textureSource: false });
    chunk.textures.forEach((texture) => texture.destroy(true)); chunk.trees = [];
  }

  private clearChunks(): void {
    cancelAnimationFrame(this.preparationFrame); this.preparationFrame = 0;
    this.preparation = undefined;
    for (const chunk of this.cache.values()) this.disposeChunk(chunk);
    this.cache.clear(); this.failed.clear(); this.dirtyTerrain.clear(); this.wanted = []; this.committed = [];
    this.ready = false; this.lastTreeKey = ''; this.treeRevision++;
    this.treePool.forEach((tree) => { tree.visible = false; });
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true; this.abort.abort(); this.clearChunks();
    this.container.destroy({ children: true, texture: false, textureSource: false });
    this.treePool.length = 0;
    this.cityModels.clear();
    this.terrainSources.clear(); this.terrainReferences.clear(); this.terrainSamples = [];
    this.biomeRead = undefined;
    this.biomeSource = undefined; this.biomeReference = undefined;
    this.waterColors = undefined;
    this.lastView = undefined; this.sourceMap = undefined; this.sourceWater = undefined; this.treeTexture = undefined;
  }
}
