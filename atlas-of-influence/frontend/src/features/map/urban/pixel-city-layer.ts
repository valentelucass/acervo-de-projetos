import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { pickCountry } from '../geography/map-geometry';
import type { Bounds, Coordinate, PreparedMap } from '../geography/map-geometry';
import { buildUrbanLayout } from './urban-layout';
import type { UrbanBuilding, UrbanLayout, UrbanRoad } from './urban-layout';
import type { CityPlacement, MiniatureKind } from '../geography/pixel-world-geometry';
import { maximumUrbanSmokeEmitters } from '../animation/urban-smoke-geometry';
import type { UrbanSmokeAnchor } from '../animation/urban-smoke-geometry';
import { cityPriorityOpacity } from '../rendering/world-scale-transition';
import { buildingLightAnchors } from '../lighting/city-light-geometry';
import type { CityLightAnchor } from '../lighting/city-light-geometry';
import type { StreetLightSegment } from '../lighting/city-street-light-geometry';

interface CityGroup {
  container: Container; roads: Graphics; footprint: Graphics; sprites: Sprite[];
  baseOpacity: number;
  nightStreets: StreetLightSegment[];
  city?: CityPlacement; layout?: UrbanLayout; level: number; geography?: PreparedMap; pieces: UrbanBuilding[];
  isWater?: (point: Coordinate) => boolean; waterRevision?: number;
}
interface View {
  bounds: Bounds; scale: number; zoom: number; land: PreparedMap; regions?: PreparedMap;
  isWater?: (point: Coordinate) => boolean; waterRevision?: number;
}
interface MaskedLayout {
  layout: UrbanLayout; geography: PreparedMap; origin: Coordinate;
  buildings: UrbanBuilding[]; roads: UrbanRoad[]; samples: Map<string, boolean>; level: number;
}
const maximumVisibleBuildings = 2400;

function buildingIntersectsView(piece: UrbanBuilding, texture: Texture, origin: Coordinate, bounds: Bounds): boolean {
  const width = piece.width; const height = width * texture.height / texture.width;
  const offsetX = (.5 - (texture.defaultAnchor?.x ?? .5)) * width;
  const offsetY = (.5 - (texture.defaultAnchor?.y ?? .9)) * height;
  const cosine = Math.cos(piece.rotation ?? 0); const sine = Math.sin(piece.rotation ?? 0);
  // Bound the full rotated texture, including the part above its ground anchor.
  const x = origin[0] + piece.x + cosine * offsetX - sine * offsetY;
  const y = origin[1] + piece.y + sine * offsetX + cosine * offsetY;
  const halfWidth = (Math.abs(cosine) * width + Math.abs(sine) * height) / 2;
  const halfHeight = (Math.abs(sine) * width + Math.abs(cosine) * height) / 2;
  return x + halfWidth >= bounds.minX && x - halfWidth <= bounds.maxX
    && y + halfHeight >= bounds.minY && y - halfHeight <= bounds.maxY;
}

/** Decorative urban footprints, with no population or economic authority. */
export class PixelCityLayer {
  readonly container = new Container();
  private readonly groups: CityGroup[] = [];
  private readonly layouts = new Map<string, UrbanLayout>();
  private readonly maskedLayouts = new Map<string, MaskedLayout>();
  private textures?: Record<MiniatureKind, Texture>;
  private chimneyAnchors: (UrbanSmokeAnchor & { city: CityPlacement })[] = [];
  private replacementOpacity?: (city: CityPlacement) => number;
  private readonly nightLights = new WeakMap<Sprite, { key: string; anchors: CityLightAnchor[] }>();

  constructor() { this.container.eventMode = 'none'; this.container.sortableChildren = true; }

  setTextures(textures: Record<MiniatureKind, Texture>): void {
    this.textures = textures;
    for (const group of this.groups) group.level = -1;
  }

  private layout(city: CityPlacement): UrbanLayout {
    let layout = this.layouts.get(city.id);
    if (!layout) { layout = buildUrbanLayout(city); this.layouts.set(city.id, layout); }
    // Layouts are cheap immutable data; keep recent localities, without an unbounded world cache.
    this.layouts.delete(city.id); this.layouts.set(city.id, layout);
    while (this.layouts.size > 32) this.layouts.delete(this.layouts.keys().next().value!);
    return layout;
  }

  private maskedLayout(city: CityPlacement, layout: UrbanLayout, geography: PreparedMap, level: number): MaskedLayout {
    let result = this.maskedLayouts.get(city.id);
    if (!result || result.layout !== layout || result.geography !== geography
      || result.origin[0] !== city.point[0] || result.origin[1] !== city.point[1]) {
      result = { layout, geography, origin: [...city.point], roads: [], buildings: [], samples: new Map(), level: -1 };
    }
    if (result.level < level) {
      const samples = result.samples;
      const onLand = ([x, y]: Coordinate): boolean => {
        const key = `${x}:${y}`; const cached = samples.get(key);
        if (cached !== undefined) return cached;
        const feature = pickCountry(geography, [city.point[0] + x, city.point[1] + y])?.feature;
        const inside = (feature?.properties.countryCode ?? feature?.properties.code) === city.code;
        samples.set(key, inside); return inside;
      };
      for (const road of layout.roads) {
        if (road.priority <= result.level || road.priority > level) continue;
        let run: Coordinate[] = [];
        const flush = () => { if (run.length > 1) result!.roads.push({ ...road, points: run }); run = []; };
        for (let part = 1; part < road.points.length; part++) {
          const a = road.points[part - 1]; const b = road.points[part];
          // Keep clipped runs together: one stroke per connected road, not a stroke for every tiny segment.
          if (onLand(a) && onLand(b) && onLand([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) {
            if (!run.length) run.push(a);
            run.push(b);
          } else flush();
        }
        flush();
      }
      result.buildings.push(...layout.buildings.filter((piece) => piece.priority > result!.level && piece.priority <= level
        && onLand([piece.x, piece.y])));
      result.level = level;
    }
    this.maskedLayouts.delete(city.id); this.maskedLayouts.set(city.id, result);
    while (this.maskedLayouts.size > 32) this.maskedLayouts.delete(this.maskedLayouts.keys().next().value!);
    return result;
  }

  update(cities: readonly CityPlacement[], view: View): void {
    this.chimneyAnchors = [];
    for (const group of this.groups) group.container.visible = false;
    if (!this.textures) return;
    let budget = maximumVisibleBuildings;
    const opacityByPriority = [0, 1, 2, 3].map((priority) => cityPriorityOpacity(priority, view.zoom));
    for (const [index, city] of cities.entries()) {
      let group = this.groups[index];
      if (!group) {
        const container = new Container(); container.eventMode = 'none';
        const footprint = new Graphics(); const roads = new Graphics();
        container.addChild(footprint, roads); this.container.addChild(container);
        group = { container, footprint, roads, sprites: [], pieces: [], nightStreets: [], level: -1, baseOpacity: 0 }; this.groups.push(group);
      }
      const layout = this.layout(city);
      const geography = city.code === 'BRA' && view.regions ? view.regions : view.land;
      const level = view.zoom < 24 ? -2 : view.zoom < 48 ? 0 : view.zoom < 96 ? 1 : view.zoom < 144 ? 2 : 3;
      const changed = group.city?.id !== city.id || group.level !== level || group.geography !== geography;
      const waterChanged = group.isWater !== view.isWater || group.waterRevision !== view.waterRevision;
      group.container.visible = true; group.container.position.set(...city.point); group.container.zIndex = city.point[1];
      group.baseOpacity = Math.min(1, (view.zoom - 4) / 8);
      group.container.alpha = group.baseOpacity * (1 - (this.replacementOpacity?.(city) ?? 0));
      if (changed) {
        group.city = city; group.layout = layout; group.level = level; group.geography = geography;
        group.footprint.clear();
        // Retain the geographic mark until some actual building detail becomes opaque.
        const radius = Math.max(layout.radius, (city.capital ? 5 : 3) / view.scale);
        group.footprint.ellipse(0, 0, radius, radius * .65).fill({ color: 0xb5b09a, alpha: .68 });
        group.pieces = level < 0 ? [] : this.maskedLayout(city, layout, geography, level).buildings.filter((piece) => piece.priority <= level);
      }
      if (changed || waterChanged) {
        group.isWater = view.isWater; group.waterRevision = view.waterRevision;
        group.roads.clear();
        group.nightStreets = [];
        if (level >= 0) {
          const draw = (road: UrbanRoad, points: Coordinate[]) => {
            group.roads.poly(points.flat(), false).stroke({ width: road.width, color: 0xb5b7a0, alpha: .8 });
            for (let part = 1; part < points.length; part++) {
              const a = points[part - 1]; const b = points[part];
              group.nightStreets.push({ id: `${city.id}:street:${a[0]}:${a[1]}:${b[0]}:${b[1]}:${road.width}`,
                a: [city.point[0] + a[0], city.point[1] + a[1]],
                b: [city.point[0] + b[0], city.point[1] + b[1]],
                width: road.width, opacity: 1, priority: road.priority });
            }
          };
          for (const road of this.maskedLayout(city, layout, geography, level).roads) {
            if (road.priority > level) continue;
            if (!view.isWater) { draw(road, road.points); continue; }
            let run: Coordinate[] = [];
            const flush = () => { if (run.length > 1) draw(road, run); run = []; };
            for (let part = 1; part < road.points.length; part++) {
              const a = road.points[part - 1]; const b = road.points[part];
              // Geographic clipping is already cached; consult physical water without rebaking it.
              if ([a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Coordinate].every((point) =>
                !view.isWater!([city.point[0] + point[0], city.point[1] + point[1]]))) {
                if (!run.length) run.push(a);
                run.push(b);
              } else flush();
            }
            flush();
          }
        }
      }
      group.footprint.alpha = 1 - group.pieces.reduce((maximum, piece) => Math.max(maximum, opacityByPriority[piece.priority]), 0);
      group.roads.alpha = opacityByPriority[0];
      // Keep the land-masked layout intact: a pan can reveal any of its pieces again.
      const pieces = group.pieces.filter((piece) => opacityByPriority[piece.priority] > 0
        && !view.isWater?.([city.point[0] + piece.x, city.point[1] + piece.y])
        && buildingIntersectsView(piece, this.textures![piece.kind], city.point, view.bounds)).slice(0, budget);
      let visible = 0;
      for (const piece of pieces) {
        const texture = this.textures[piece.kind];
        let sprite = group.sprites[visible];
        if (!sprite) { sprite = new Sprite(); sprite.eventMode = 'none'; group.sprites.push(sprite); group.container.addChild(sprite); }
        sprite.visible = true; sprite.texture = texture;
        sprite.anchor.set(texture.defaultAnchor?.x ?? .5, texture.defaultAnchor?.y ?? .9);
        sprite.position.set(piece.x, piece.y); sprite.width = piece.width;
        sprite.height = piece.width * texture.height / texture.width;
        sprite.rotation = piece.rotation ?? 0; sprite.tint = piece.tint ?? 0xffffff;
        sprite.alpha = opacityByPriority[piece.priority];
        if (piece.kind !== 'tree') {
          const key = `${city.id}:${piece.kind}:${piece.x}:${piece.y}:${piece.width}:${sprite.height}:${sprite.rotation}:${sprite.anchor.x}:${sprite.anchor.y}`;
          if (this.nightLights.get(sprite)?.key !== key) {
            // Convert the texture's anchor to the facade helper's canonical .5/.9 ground point.
            const dx = (.5 - sprite.anchor.x) * sprite.width; const dy = (.9 - sprite.anchor.y) * sprite.height;
            const cosine = Math.cos(sprite.rotation); const sine = Math.sin(sprite.rotation);
            this.nightLights.set(sprite, { key, anchors: buildingLightAnchors({
              id: `${city.id}:${piece.kind}:${piece.x}:${piece.y}`,
              point: [city.point[0] + piece.x + dx * cosine - dy * sine,
                city.point[1] + piece.y + dx * sine + dy * cosine],
              kind: piece.kind, width: sprite.width, height: sprite.height, rotation: sprite.rotation,
              opacity: 1, priority: piece.priority,
            }) });
          }
        } else this.nightLights.delete(sprite);
        if (piece.kind === 'industry' && view.zoom >= 96 && this.chimneyAnchors.length < maximumUrbanSmokeEmitters) {
          // A small roof vent anchors the smoke; never emit from an offscreen/unallocated building.
          this.chimneyAnchors.push({ city, id: `${city.id}:${piece.x}:${piece.y}`,
            point: [city.point[0] + piece.x + piece.width * .18,
              city.point[1] + piece.y - sprite.height * .62], width: piece.width });
        }
        visible++;
      }
      while (group.sprites.length > visible) group.sprites.pop()!.destroy({ texture: false, textureSource: false });
      budget -= visible;
    }
    // The budget also bounds retained sprites when list order or selected country changes.
    for (const group of this.groups) if (!group.container.visible) {
      for (const sprite of group.sprites) sprite.destroy({ texture: false, textureSource: false });
      group.sprites.length = 0;
    }
  }

  setReplacementOpacity(replacement?: (city: CityPlacement) => number): void {
    this.replacementOpacity = replacement;
    for (const group of this.groups) if (group.city) {
      group.container.alpha = group.baseOpacity * (1 - (replacement?.(group.city) ?? 0));
    }
  }

  visibleChimneys(): readonly (UrbanSmokeAnchor & { opacity: number })[] {
    return this.chimneyAnchors.map(({ city, ...anchor }) => ({ ...anchor,
      opacity: 1 - (this.replacementOpacity?.(city) ?? 0) })).filter((anchor) => anchor.opacity > 0);
  }

  /** Cached facade points from allocated, dry, visible pieces only; no layout regeneration. */
  visibleNightLights(): readonly CityLightAnchor[] {
    if (!this.container.visible || this.container.alpha <= 0 || this.container.destroyed) return [];
    const anchors: CityLightAnchor[] = [];
    for (const group of this.groups) {
      if (!group.container.visible || group.container.alpha <= 0) continue;
      for (const sprite of group.sprites) {
        if (!sprite.visible || sprite.alpha <= 0) continue;
        const cached = this.nightLights.get(sprite);
        if (!cached) continue;
        for (const anchor of cached.anchors) {
          anchor.opacity = this.container.alpha * group.container.alpha * sprite.alpha;
          anchors.push(anchor);
        }
      }
    }
    return anchors;
  }

  /** Source locality coverage from actual allocated facades, before any solar/material factor. */
  visibleNightLightCoverage(): ReadonlyMap<string, number> {
    const coverage = new Map<string, number>();
    if (!this.container.visible || this.container.alpha <= 0 || this.container.destroyed) return coverage;
    for (const group of this.groups) {
      if (!group.city || !group.container.visible || group.container.alpha <= 0) continue;
      let maximum = 0;
      for (const sprite of group.sprites) {
        if (!sprite.visible || sprite.alpha <= maximum || !this.nightLights.get(sprite)?.anchors.length) continue;
        maximum = sprite.alpha;
      }
      const opacity = this.container.alpha * group.container.alpha * maximum;
      if (opacity > 0) coverage.set(group.city.id, opacity);
    }
    return coverage;
  }

  /** The actual land/water-clipped road runs already drawn by each visible city. */
  visibleNightStreets(): readonly StreetLightSegment[] {
    if (!this.container.visible || this.container.alpha <= 0 || this.container.destroyed) return [];
    const segments: StreetLightSegment[] = [];
    for (const group of this.groups) {
      if (!group.container.visible) continue;
      const opacity = this.container.alpha * group.container.alpha * group.roads.alpha;
      if (opacity <= 0) continue;
      for (const segment of group.nightStreets) { segment.opacity = opacity; segments.push(segment); }
    }
    return segments;
  }

  hit(point: Coordinate): string | undefined {
    for (const group of this.groups) {
      if (!group.container.visible || !group.city || !group.layout || !group.geography
        || Math.hypot(point[0] - group.city.point[0], point[1] - group.city.point[1]) >= group.layout.radius) continue;
      const feature = pickCountry(group.geography, point)?.feature;
      if ((feature?.properties.countryCode ?? feature?.properties.code) === group.city.code) return group.city.code;
    }
    return undefined;
  }

  diagnostics(): { sprites: number; cities: number; allocated: number; metropolis: number; capitals: number } {
    const visible = this.groups.filter((group) => group.container.visible && group.container.alpha > 0);
    return { sprites: visible.reduce((sum, group) => sum + group.sprites.filter((sprite) => sprite.visible).length, 0),
      cities: visible.length, allocated: this.groups.reduce((sum, group) => sum + group.sprites.length, 0),
      metropolis: visible.filter((group) => group.layout?.kind === 'metropolis').length,
      capitals: visible.filter((group) => group.layout?.kind === 'capital').length };
  }

  destroy(): void {
    this.container.removeFromParent();
    this.container.destroy({ children: true, texture: false, textureSource: false });
    this.groups.length = 0; this.layouts.clear(); this.maskedLayouts.clear(); this.textures = undefined; this.chimneyAnchors = [];
  }
}
