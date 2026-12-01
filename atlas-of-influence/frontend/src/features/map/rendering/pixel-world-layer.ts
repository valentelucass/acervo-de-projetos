import { Container, Rectangle, Texture } from 'pixi.js';
import type { Bounds, PlaceData, PreparedMap, Coordinate } from '../geography/map-geometry';
import { cityPlacements, miniatureKinds, readMiniatureAtlas } from '../geography/pixel-world-geometry';
import type { CityPlacement, MiniatureKind } from '../geography/pixel-world-geometry';
import { PixelCityLayer } from '../urban/pixel-city-layer';
import { WorldCloudLayer } from '../animation/world-cloud-layer';
import { UrbanSmokeLayer } from '../animation/urban-smoke-layer';
import type { MapVisualFrame } from '../presentation/map-visual-types';

export type MiniatureTextures = Record<MiniatureKind, Texture>;
export interface PixelWorldView {
  bounds: Bounds; scale: number; zoom: number; selected: string;
  width: number; height: number; land: PreparedMap; regions?: PreparedMap; localScene?: boolean; localOpacity?: number;
  isWater?: (point: Coordinate) => boolean; waterRevision?: number;
  replacementOpacity?: (city: CityPlacement) => number;
}

/** Coordinates and ownership shared by urban art and world-anchored atmosphere. */
export class PixelWorldLayer {
  private readonly cityLayer = new PixelCityLayer();
  private readonly smokeLayer = new UrbanSmokeLayer();
  private readonly cloudLayer: WorldCloudLayer;
  readonly cities = this.cityLayer.container;
  readonly smoke = this.smokeLayer.container;
  readonly clouds: Container;
  private readonly abort = new AbortController();
  private view?: PixelWorldView;
  private places?: PlaceData;
  private placements: CityPlacement[] = [];
  private textures?: MiniatureTextures;
  private atlasTexture?: Texture;
  private bitmap?: ImageBitmap;
  private assetStarted = false;
  private assetFailed = false;
  private disposed = false;
  private animationActive = false;
  private applyingVisualFrame = false;

  constructor(private readonly requestRender: (changed?: boolean) => void,
    private readonly assetsReady?: (textures: MiniatureTextures) => void,
    private readonly animateScene?: (deltaSeconds: number) => void) {
    this.cloudLayer = new WorldCloudLayer(() => { if (!this.applyingVisualFrame) this.requestRender(true); });
    this.clouds = this.cloudLayer.container;
  }

  setPlaces(places: PlaceData): void {
    if (this.disposed) return;
    this.places = places;
    if (this.view) this.update(this.view);
    this.requestRender(true);
  }

  visibleCities(): readonly CityPlacement[] { return this.placements; }

  /** All moving layers borrow the map's single presentation clock. */
  animate(deltaSeconds: number): void {
    if (this.disposed) return;
    this.animateScene?.(deltaSeconds); this.cloudLayer.animate(deltaSeconds); this.smokeLayer.animate(deltaSeconds);
  }

  setAnimationActive(active: boolean): void { this.animationActive = active; }
  setVisualFrame(frame: MapVisualFrame): void {
    this.applyingVisualFrame = true;
    try { this.cloudLayer.setVisualFrame(frame); } finally { this.applyingVisualFrame = false; }
  }
  visibleNightLights() { return this.cityLayer.visibleNightLights(); }
  visibleNightStreets() { return this.cityLayer.visibleNightStreets(); }

  update(view: PixelWorldView): void {
    if (this.disposed) return;
    this.view = view;
    if (view.selected && view.zoom >= 4 && !this.assetStarted) {
      this.assetStarted = true; void this.loadAtlas();
    }
    this.placements = view.localScene && !view.replacementOpacity ? [] : cityPlacements(this.places, view.selected, view.bounds, view.scale, view.zoom);
    this.cityLayer.update(this.placements, view);
    if (view.replacementOpacity) this.setSceneReplacement(view.replacementOpacity);
    else {
      this.cityLayer.setReplacementOpacity(); this.smokeLayer.update(this.cityLayer.visibleChimneys());
      this.cities.alpha = this.smoke.alpha = 1 - (view.localOpacity ?? (view.localScene ? 1 : 0));
    }
    this.cloudLayer.update(view);
  }

  /** Only localities actually represented by the custom scene fade, preserving neighbors. */
  setSceneReplacement(replacement: (city: CityPlacement) => number): void {
    this.cityLayer.setReplacementOpacity(replacement);
    this.smokeLayer.update(this.cityLayer.visibleChimneys());
    this.cities.alpha = this.smoke.alpha = 1;
  }

  diagnostics() {
    const city = this.cityLayer.diagnostics(); const cloud = this.cloudLayer.diagnostics();
    return { ...city, smoke: this.smokeLayer.diagnostics(), clouds: cloud.visible, cloudAllocated: cloud.allocated, firstCloud: cloud.first,
      atlas: this.textures ? 'ready' : this.assetFailed ? 'failed' : this.assetStarted ? 'loading' : 'unloaded',
      animated: this.animationActive };
  }

  hit(point: Coordinate): string | undefined { return this.cityLayer.hit(point); }

  private async loadAtlas(): Promise<void> {
    try {
      const directory = import.meta.env.BASE_URL + 'art/';
      const response = await fetch(directory + 'miniature-world-v2.json', { signal: this.abort.signal });
      if (!response.ok) throw new Error('Miniature metadata is unavailable.');
      const atlas = readMiniatureAtlas(await response.json());
      const image = await fetch(directory + atlas.image, { signal: this.abort.signal });
      if (!image.ok) throw new Error('Miniature art is unavailable.');
      const bitmap = await createImageBitmap(await image.blob());
      if (this.disposed) { bitmap.close(); return; }
      if (bitmap.width !== atlas.width || bitmap.height !== atlas.height) {
        bitmap.close(); throw new Error('Atlas dimensions differ from metadata.');
      }
      this.bitmap = bitmap; this.atlasTexture = Texture.from(bitmap);
      this.atlasTexture.source.scaleMode = 'nearest';
      this.textures = Object.fromEntries(miniatureKinds.map((kind) => {
        const frame = atlas.sprites[kind];
        return [kind, new Texture({ source: this.atlasTexture!.source,
          frame: new Rectangle(frame.x, frame.y, frame.width, frame.height),
          defaultAnchor: { x: frame.anchor[0], y: frame.anchor[1] } })];
      })) as MiniatureTextures;
      this.cityLayer.setTextures(this.textures); this.assetsReady?.(this.textures);
      if (this.view) this.update(this.view);
      this.requestRender(true);
    } catch {
      if (!this.disposed) { this.assetFailed = true; this.requestRender(true); }
    }
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true; this.abort.abort(); this.animationActive = false;
    this.cityLayer.destroy(); this.smokeLayer.destroy(); this.cloudLayer.destroy();
    if (this.textures) Object.values(this.textures).forEach((texture) => texture.destroy(false));
    this.atlasTexture?.destroy(true); this.bitmap?.close(); this.placements = []; this.view = undefined;
  }
}
