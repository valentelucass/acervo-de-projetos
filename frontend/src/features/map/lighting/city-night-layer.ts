import { BufferImageSource, Container, Rectangle, Sprite, Texture } from 'pixi.js';
import type { Bounds } from '../geography/map-geometry';
import type { MapVisualFrame, MapVisualMode } from '../presentation/map-visual-types';
import { mapVisualModeLabels } from '../presentation/map-visual-types';
import { getMapVisualPreset, sampleMapVisualLighting } from '../presentation/map-visual-presets';
import { defaultVisualPhase01, illuminationForVisualFrame, normalizeVisualPhase } from '../presentation/visual-cycle';
import { cityLightNightAmount, cityLightScreenWidth, maximumVisibleCityLights, visibleCityLights } from './city-light-geometry';
import type { CityLightAnchor, CityLightKind } from './city-light-geometry';

export interface CityNightView { bounds: Bounds; scale: number; zoom: number; maximum?: number }
interface LightSlot { sprite: Sprite; anchor?: CityLightAnchor }
const modes: readonly MapVisualMode[] = ['atlas-vivo', 'operacoes', 'cidades-ao-anoitecer'];
const strengthByKind: Readonly<Record<CityLightKind, number>> = {
  window: 1, street: .65, port: .9, beacon: .75, locality: .78,
};

/** Three 7×7 material frames in one 21×7 GPU source, without canvas, filters or bloom. */
function pixelLightTextures(): { source: BufferImageSource; textures: Record<MapVisualMode, Texture> } {
  const alpha = [
    0, 0, 5, 9, 5, 0, 0,
    0, 7, 22, 35, 22, 7, 0,
    5, 22, 100, 164, 100, 22, 5,
    9, 35, 164, 255, 164, 35, 9,
    5, 22, 100, 164, 100, 22, 5,
    0, 7, 22, 35, 22, 7, 0,
    0, 0, 5, 9, 5, 0, 0,
  ];
  const pixels = new Uint8Array(21 * 7 * 4);
  for (const [frame, mode] of modes.entries()) {
    const material = getMapVisualPreset(mode).lights;
    const halo = material.haloIntensity > 0 && material.maximumHaloRadiusPx > 0;
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
      const core = !halo || (Math.abs(x - 3) <= 1 && Math.abs(y - 3) <= 1);
      const amount = halo && !core ? alpha[y * 7 + x] / 255 : 1;
      const opacity = amount * (core ? material.coreIntensity : material.haloIntensity);
      const color = core ? material.coreColor : material.warmColor;
      const offset = (y * 21 + frame * 7 + x) * 4;
      pixels[offset] = Math.round(((color >>> 16) & 255) * opacity);
      pixels[offset + 1] = Math.round(((color >>> 8) & 255) * opacity);
      pixels[offset + 2] = Math.round((color & 255) * opacity);
      pixels[offset + 3] = Math.round(255 * opacity);
    }
  }
  const source = new BufferImageSource({ resource: pixels, width: 21, height: 7,
    format: 'rgba8unorm', alphaMode: 'premultiplied-alpha', scaleMode: 'nearest', mipmapFilter: 'nearest' });
  const frameTexture = (index: number) => new Texture({ source, frame: new Rectangle(index * 7, 0, 7, 7) });
  const textures: Record<MapVisualMode, Texture> = {
    'atlas-vivo': frameTexture(0), operacoes: frameTexture(1), 'cidades-ao-anoitecer': frameTexture(2),
  };
  return { source, textures };
}

/**
 * Decorative civil lights. Owner supplies only visible structures/localities, places the
 * container in world space above geographic night shading and drives the existing clock.
 * The campaign calendar, population, electricity and player country never enter this layer.
 */
export class CityNightLayer {
  readonly container = new Container();
  private readonly atlas = pixelLightTextures();
  private readonly slots: LightSlot[] = [];
  private frame: MapVisualFrame = { mode: 'atlas-vivo', phase01: defaultVisualPhase01, paused: false };
  private selected = 0;
  private illuminated = 0;
  private geometryUpdates = 0;
  private materialUpdates = 0;
  private disposed = false;
  private sources: readonly CityLightAnchor[] = [];
  private view?: CityNightView;
  private maximum = maximumVisibleCityLights;

  constructor() { this.container.eventMode = 'none'; this.container.visible = false; }

  /** Only camera/source updates select lights, position sprites or grow the bounded pool. */
  update(anchors: readonly CityLightAnchor[], view: CityNightView): void {
    if (this.disposed) return;
    this.sources = anchors; this.view = view;
    this.maximum = Number.isFinite(view.maximum) ? Math.max(0, Math.min(maximumVisibleCityLights, Math.floor(view.maximum!))) : maximumVisibleCityLights;
    while (this.slots.length > this.maximum) {
      const slot = this.slots.pop()!; slot.sprite.removeFromParent(); slot.sprite.destroy({ texture: false, textureSource: false });
    }
    this.geometryUpdates++;
    const validView = Number.isFinite(view.scale) && view.scale > 0 && Number.isFinite(view.zoom) && view.zoom > 0;
    const material = getMapVisualPreset(this.frame.mode).lights;
    const haloAllowed = material.haloIntensity > 0 && material.maximumHaloRadiusPx > 0;
    const selected = validView ? visibleCityLights(anchors, view.bounds, view.scale, this.maximum, haloAllowed) : [];
    this.selected = selected.length;
    for (let index = 0; index < selected.length; index++) {
      const anchor = selected[index];
      let slot = this.slots[index];
      if (!slot) {
        const sprite = new Sprite(this.atlas.textures[this.frame.mode]); sprite.eventMode = 'none'; sprite.anchor.set(.5);
        sprite.blendMode = 'add'; this.container.addChild(sprite);
        slot = { sprite }; this.slots.push(slot);
      }
      slot.anchor = anchor;
      slot.sprite.position.set(...anchor.point);
      // The shared footprint has a small pixel floor and a close-up cap. Source opacity
      // remains authoritative, so its floor never lights a vanished structure or LOD.
      const screenWidth = cityLightScreenWidth(anchor, view.scale, haloAllowed);
      slot.sprite.width = slot.sprite.height = screenWidth / view.scale;
    }
    for (let index = selected.length; index < this.slots.length; index++) {
      this.slots[index].anchor = undefined; this.slots[index].sprite.visible = false;
    }
    this.paint();
  }

  /** Solar tick: material only. Explicit mode switches may reselect the smaller ink footprint. */
  setVisualFrame(frame: MapVisualFrame): void {
    if (this.disposed) return;
    const phase01 = normalizeVisualPhase(frame.phase01);
    const mode = Object.hasOwn(mapVisualModeLabels, frame.mode) ? frame.mode : 'atlas-vivo';
    const cycleEnabled = frame.cycleEnabled !== false;
    if (phase01 === this.frame.phase01 && mode === this.frame.mode && cycleEnabled === (this.frame.cycleEnabled !== false)) {
      this.frame.paused = frame.paused; return;
    }
    const modeChanged = this.frame.mode !== mode;
    this.frame = { mode, phase01, paused: frame.paused, cycleEnabled };
    if (modeChanged && this.view) this.update(this.sources, this.view);
    else this.paint();
  }

  private paint(): void {
    this.materialUpdates++; this.illuminated = 0;
    for (const slot of this.slots) {
      const anchor = slot.anchor;
      if (!anchor) continue;
      const illumination = illuminationForVisualFrame(this.frame, anchor.point[0] - 180, 85 - anchor.point[1]);
      const strength = sampleMapVisualLighting(this.frame.mode, illumination).cityLightStrength;
      const alpha = cityLightNightAmount(illumination.night01, anchor.id) * anchor.opacity * strength * strengthByKind[anchor.kind];
      slot.sprite.alpha = alpha; slot.sprite.visible = alpha > .001;
      slot.sprite.texture = this.atlas.textures[this.frame.mode];
      if (slot.sprite.visible) this.illuminated++;
    }
    this.container.visible = this.illuminated > 0;
  }

  diagnostics(): { selected: number; visible: number; allocated: number; maximum: number;
    textureBytes: number; geometryUpdates: number; materialUpdates: number } {
    return { selected: this.selected, visible: this.illuminated, allocated: this.slots.length,
      maximum: this.maximum, textureBytes: this.disposed ? 0 : 21 * 7 * 4,
      geometryUpdates: this.geometryUpdates, materialUpdates: this.materialUpdates };
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true; this.container.removeFromParent();
    this.container.destroy({ children: true, texture: false, textureSource: false });
    for (const texture of Object.values(this.atlas.textures)) texture.destroy(false);
    this.atlas.source.destroy(); this.slots.length = 0; this.sources = []; this.view = undefined;
    this.selected = 0; this.illuminated = 0;
  }
}
