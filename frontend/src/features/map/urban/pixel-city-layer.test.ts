import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sprite, Texture, TextureSource } from 'pixi.js';
import { intersects, prepareMap, readMap } from '../geography/map-geometry';
import type { Bounds } from '../geography/map-geometry';
import { PixelCityLayer } from './pixel-city-layer';
import { miniatureKinds } from '../geography/pixel-world-geometry';
import type { CityPlacement, MiniatureKind } from '../geography/pixel-world-geometry';
import * as urbanLayout from './urban-layout';
import * as geography from '../geography/map-geometry';
import type { UrbanBuilding, UrbanLayout } from './urban-layout';

const land = prepareMap(readMap({ type: 'FeatureCollection', features: [{ type: 'Feature',
  properties: { code: 'TEST', name: 'Test land' }, geometry: { type: 'Polygon',
    coordinates: [[[-20, -20], [20, -20], [20, 20], [-20, 20], [-20, -20]]] } }] }));
const city: CityPlacement = { id: 'metropolis', name: 'Test metropolis', code: 'TEST',
  point: [180, 85], capital: false, rank: 1 };
const fullBounds: Bounds = { minX: 160, minY: 65, maxX: 200, maxY: 105 };
const layers: PixelCityLayer[] = [];
const textures: Texture[] = [];

function setup(anchor = { x: .5, y: .9 }) {
  // Real Pixi geometry without a renderer, DOM, bitmap or GPU allocation.
  const texture = new Texture({ source: new TextureSource({ width: 100, height: 400 }), defaultAnchor: anchor });
  textures.push(texture);
  const layer = new PixelCityLayer(); layers.push(layer);
  layer.setTextures(Object.fromEntries(miniatureKinds.map((kind) => [kind, texture])) as Record<MiniatureKind, Texture>);
  return { layer, texture };
}

function view(bounds = fullBounds, zoom = 192) { return { bounds, zoom, scale: 1000, land }; }
function sprites(layer: PixelCityLayer): Sprite[] {
  return layer.container.children.flatMap((group) => group.children.filter((child): child is Sprite => child instanceof Sprite));
}
function positions(layer: PixelCityLayer) { return sprites(layer).map((sprite) => [sprite.x, sprite.y, sprite.rotation]); }
function fixtureLayout(id: string, buildings: UrbanBuilding[]): UrbanLayout {
  return { id, origin: city.point, units: 'map-degrees', kind: 'metropolis', archetype: 'polycentric',
    buildings, roads: [], districts: [], radius: 2, artistic: true };
}
function building(x: number, y: number, rotation = 0): UrbanBuilding {
  return { kind: 'towers', x, y, width: .02, priority: 0, rotation };
}

afterEach(() => {
  layers.splice(0).forEach((layer) => layer.destroy());
  textures.splice(0).forEach((texture) => texture.destroy(true));
  vi.restoreAllMocks();
});

describe('urban viewport allocation', () => {
  it('emits nighttime street segments only from actual clipped road runs with cached geometry and source opacity', () => {
    vi.spyOn(urbanLayout, 'buildUrbanLayout').mockReturnValue({ ...fixtureLayout(city.id, [building(0, 0)]),
      roads: [{ points: [[0, 0], [.1, 0], [.2, 0], [.3, 0]], width: .001, priority: 0 }] });
    const { layer } = setup();
    layer.update([city], view(fullBounds, 24)); expect(layer.visibleNightStreets()).toEqual([]);
    layer.update([city], view(fullBounds, 28));
    const original = layer.visibleNightStreets(); expect(original).toHaveLength(3);
    expect(original.map((segment) => segment.opacity)).toEqual([.5, .5, .5]);
    expect(original[0].a).toEqual([180, 85]); expect(original[0].b).toEqual([180.1, 85]);
    layer.update([city], view(fullBounds, 28)); expect(layer.visibleNightStreets()[0]).toBe(original[0]);
    layer.setReplacementOpacity(() => .5); layer.container.alpha = .4;
    expect(layer.visibleNightStreets().every((segment) => Math.abs(segment.opacity - .1) < 1e-10)).toBe(true);
    layer.setReplacementOpacity(); layer.container.alpha = 1;
    layer.update([city], { ...view(), isWater: ([x]) => Math.abs(x - 180.1) < .005 });
    const clipped = layer.visibleNightStreets(); expect(clipped).toHaveLength(1);
    expect(clipped[0].a).toEqual([180.2, 85]); expect(clipped[0].b).toEqual([180.3, 85]);
    layer.update([], view()); expect(layer.visibleNightStreets()).toEqual([]);
  });

  it('exposes only real dry allocated facades, reuses their geometry and follows all source fades', () => {
    const buildings: UrbanBuilding[] = [
      { ...building(0, 0), kind: 'houses' }, building(.1, 0),
      { ...building(.2, 0), kind: 'industry' }, { ...building(.3, 0), kind: 'tree' },
    ];
    vi.spyOn(urbanLayout, 'buildUrbanLayout').mockReturnValue(fixtureLayout(city.id, buildings));
    const { layer } = setup();
    layer.update([city], view());
    const original = layer.visibleNightLights();
    expect(original).toHaveLength(7);
    expect(original.every((anchor) => anchor.opacity === 1 && !anchor.id.includes('tree'))).toBe(true);
    expect(layer.visibleNightLightCoverage().get(city.id)).toBe(1);
    const positions = original.map((anchor) => [...anchor.point]);
    layer.update([city], view());
    expect(layer.visibleNightLights()[0]).toBe(original[0]);
    layer.setReplacementOpacity(() => .5); layer.container.alpha = .4;
    expect(layer.visibleNightLights().map((anchor) => anchor.opacity)).toEqual(Array(7).fill(.2));
    expect(layer.visibleNightLightCoverage().get(city.id)).toBeCloseTo(.2);
    layer.setReplacementOpacity(() => 1); expect(layer.visibleNightLights()).toEqual([]);
    expect(layer.visibleNightLightCoverage().size).toBe(0);
    layer.setReplacementOpacity(); layer.container.alpha = 1;
    expect(layer.visibleNightLights().map((anchor) => anchor.point)).toEqual(positions);
    layer.update([city], { ...view(), isWater: ([x]) => x > 180.05 && x < 180.15, waterRevision: 2 });
    expect(layer.visibleNightLights()).toHaveLength(4);
    expect(layer.visibleNightLights().some((anchor) => anchor.id.includes('towers'))).toBe(false);
    layer.update([], view()); expect(layer.visibleNightLights()).toEqual([]);
    expect(layer.visibleNightLightCoverage().size).toBe(0);
  });

  it('keeps facade light offsets aligned with the actual rotated texture anchor and building LOD', () => {
    const piece = { ...building(0, 0, Math.PI / 2), priority: 2 as const };
    vi.spyOn(urbanLayout, 'buildUrbanLayout').mockReturnValue(fixtureLayout(city.id, [piece]));
    const { layer } = setup({ x: .2, y: .95 });
    layer.update([city], view(fullBounds, 96)); expect(layer.visibleNightLights()).toEqual([]);
    layer.update([city], view(fullBounds, 104));
    const source = layer.visibleNightLights(); expect(source).toHaveLength(3);
    expect(source.every((anchor) => anchor.opacity === .5)).toBe(true);
    expect(layer.visibleNightLightCoverage().get(city.id)).toBe(.5);
    // .08° high texture, .004° canonical anchor correction, then rotated facade offsets.
    expect(source[0].point[0]).toBeCloseTo(180.004 + .08 * .60);
    expect(source[0].point[1]).toBeCloseTo(85.006 - .02 * .14);
  });

  it('keeps locality coverage empty until a real facade is drawn, including tree-only and wet layouts', () => {
    const generate = vi.spyOn(urbanLayout, 'buildUrbanLayout').mockReturnValue(fixtureLayout(city.id,
      [{ ...building(0, 0), kind: 'tree' }]));
    const { layer } = setup();
    layer.update([city], view()); expect(layer.visibleNightLightCoverage().size).toBe(0);
    const next = { ...city, id: 'dry-facade' };
    generate.mockReturnValue(fixtureLayout(next.id, [building(0, 0)]));
    layer.update([next], view(fullBounds, 24)); expect(layer.visibleNightLightCoverage().size).toBe(0);
    layer.update([next], { ...view(), isWater: () => true }); expect(layer.visibleNightLightCoverage().size).toBe(0);
    layer.update([next], view()); expect(layer.visibleNightLightCoverage().get(next.id)).toBe(1);
    layer.container.visible = false; expect(layer.visibleNightLightCoverage().size).toBe(0);
  });

  it('fades only cities represented by a custom scene and preserves their neighboring cities and smoke', () => {
    const neighbor = { ...city, id: 'neighbor', name: 'Unrepresented neighbor', point: [181, 85] as [number, number] };
    const generate = vi.spyOn(urbanLayout, 'buildUrbanLayout').mockImplementation((input) => ({
      ...fixtureLayout(input.id, [{ ...building(0, 0), kind: 'industry' }]), origin: input.point,
    }));
    const { layer } = setup();
    layer.update([city, neighbor], view());
    const before = positions(layer);
    layer.setReplacementOpacity((input) => input.id === city.id ? .4 : 0);
    expect(layer.container.children.map((group) => group.alpha)).toEqual([.6, 1]);
    expect(layer.visibleChimneys().map((anchor) => anchor.opacity)).toEqual([.6, 1]);
    layer.setReplacementOpacity((input) => input.id === city.id ? 1 : 0);
    expect(layer.container.children.map((group) => group.alpha)).toEqual([0, 1]);
    expect(layer.visibleChimneys().map((anchor) => anchor.id.startsWith('neighbor:'))).toEqual([true]);
    expect(positions(layer)).toEqual(before);
    layer.setReplacementOpacity();
    expect(layer.container.children.map((group) => group.alpha)).toEqual([1, 1]);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('keeps represented painted water free of buildings, trees and crossing roads without losing the geographic layout', () => {
    const state = prepareMap(readMap({ type: 'FeatureCollection', features: [{ type: 'Feature',
      properties: { code: 'BRA-state', countryCode: 'BRA', name: 'State land' }, geometry: { type: 'Polygon',
        coordinates: [[[-20, -20], [20, -20], [20, 20], [-20, 20], [-20, -20]]] } }] }, 'region'));
    const brazilianCity = { ...city, code: 'BRA' };
    const generate = vi.spyOn(urbanLayout, 'buildUrbanLayout').mockReturnValue({
      ...fixtureLayout(city.id, [{ ...building(0, 0), kind: 'houses' },
        { ...building(.1, 0), kind: 'tree' }, building(.2, 0)]),
      roads: [
        { points: [[0, 0], [.1, 0], [.2, 0], [.3, 0]], width: .001, priority: 0 },
        { points: [[.2, .1], [.3, .1]], width: .001, priority: 0 },
      ],
    });
    const queries = vi.spyOn(geography, 'pickCountry');
    let wet = true;
    const isWater = ([x, y]: [number, number]) => wet && (x < 180.15 || (Math.abs(x - 180.25) < .005 && y > 85.05));
    const { layer } = setup();
    const update = (waterRevision: number, authority = isWater) => layer.update([brazilianCity], {
      ...view(), regions: state, isWater: authority, waterRevision,
    });
    update(1);
    expect(positions(layer)).toEqual([[.2, 0, 0]]);
    const roads = layer.container.children[0].children[1];
    expect(roads.getBounds().minX).toBeGreaterThan(180.19);
    expect(roads.getBounds().maxY).toBeLessThan(85.01); // Both endpoints were dry; the midpoint cut this branch.
    queries.mockClear();
    wet = false; update(2);
    expect(positions(layer)).toEqual([[0, 0, 0], [.1, 0, 0], [.2, 0, 0]]);
    expect(roads.getBounds().minX).toBeLessThan(180.01);
    expect(roads.getBounds().maxY).toBeGreaterThan(85.09);
    wet = true; update(3);
    expect(positions(layer)).toEqual([[.2, 0, 0]]);
    update(3, () => false); // Replacing the authority also invalidates its drawing when revision is unchanged.
    expect(positions(layer)).toEqual([[0, 0, 0], [.1, 0, 0], [.2, 0, 0]]);
    expect(roads.getBounds().minX).toBeLessThan(180.01);
    expect(queries).not.toHaveBeenCalled();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('keeps the city mark through the first building fade without rebuilding geometry inside the same LOD', () => {
    const generate = vi.spyOn(urbanLayout, 'buildUrbanLayout').mockReturnValue(fixtureLayout(city.id, [building(0, 0)]));
    const queries = vi.spyOn(geography, 'pickCountry');
    const { layer } = setup();
    layer.update([city], view(fullBounds, 24));
    const group = layer.container.children[0];
    const footprint = group.children[0]; const roads = group.children[1];
    expect(footprint.getBounds().width).toBeGreaterThan(0);
    expect(footprint.alpha).toBe(1);
    expect(roads.alpha).toBe(0);
    expect(layer.diagnostics().allocated).toBe(0);
    queries.mockClear();
    layer.update([city], view(fullBounds, 28));
    expect(footprint.alpha).toBe(.5);
    expect(roads.alpha).toBe(.5);
    expect(sprites(layer)[0].alpha).toBe(.5);
    layer.update([city], view(fullBounds, 32));
    expect(footprint.alpha).toBe(0);
    expect(sprites(layer)[0].alpha).toBe(1);
    layer.update([city], view(fullBounds, 24));
    expect(footprint.alpha).toBe(1);
    expect(layer.diagnostics().allocated).toBe(0);
    expect(queries).not.toHaveBeenCalled();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it.each([[1, 48, 60], [2, 96, 112], [3, 144, 160]] as const)(
    'introduces priority %i continuously from zoom %i without fading existing pieces', (priority, start, end) => {
      const pieces = [building(0, 0), { ...building(.1, .1), priority }];
      vi.spyOn(urbanLayout, 'buildUrbanLayout').mockReturnValue(fixtureLayout(city.id, pieces));
      const { layer } = setup();
      const observe = (zoom: number) => {
        layer.update([city], view(fullBounds, zoom));
        expect(sprites(layer).find((sprite) => sprite.x === 0)?.alpha).toBe(1);
        return sprites(layer).find((sprite) => sprite.x === .1)?.alpha ?? 0;
      };
      expect(observe(start - .0001)).toBe(0);
      expect(observe(start)).toBe(0);
      expect(observe(start + .0001)).toBeLessThan(.0001);
      expect(observe((start + end) / 2)).toBeCloseTo(.5);
      expect(observe(end)).toBe(1);
      expect(observe((start + end) / 2)).toBeCloseTo(.5);
      expect(observe(start)).toBe(0);
      expect(layer.diagnostics().allocated).toBe(1);
    });

  it('reuses geographical masks across LOD changes, pans and group reorder, rebuilding for a new geography only', () => {
    const queries = vi.spyOn(geography, 'pickCountry');
    const generate = vi.spyOn(urbanLayout, 'buildUrbanLayout').mockImplementation((input) => ({
      ...fixtureLayout(input.id, [building(0, 0), { ...building(.1, .1), priority: 2 }]),
      roads: [{ points: [[-.1, 0], [0, 0], [.1, 0]], width: .001, priority: 0 }],
    }));
    const { layer } = setup(); const other = { ...city, id: 'another-city' };
    layer.update([city, other], view());
    expect(queries.mock.calls.length).toBeGreaterThan(0);
    queries.mockClear();
    layer.update([city, other], view(fullBounds, 48));
    layer.update([other, city], view(fullBounds, 96));
    layer.update([city, other], view());
    layer.update([city, other], view({ ...fullBounds, minX: 179.8 }));
    expect(queries).not.toHaveBeenCalled();
    expect(generate).toHaveBeenCalledTimes(2);
    layer.update([city], { ...view(), land: { ...land } });
    expect(queries).toHaveBeenCalled();
  });
  it('emits only from allocated industrial buildings and clears emitters outside detail or view', () => {
    const buildings: UrbanBuilding[] = Array.from({ length: 10 }, (_, index) => ({ kind: 'industry',
      x: index * .04, y: 0, width: .02, priority: 0 }));
    vi.spyOn(urbanLayout, 'buildUrbanLayout').mockReturnValue(fixtureLayout(city.id, buildings));
    const { layer } = setup();
    layer.update([city], view());
    expect(layer.visibleChimneys()).toHaveLength(6);
    expect(new Set(layer.visibleChimneys().map((anchor) => anchor.id)).size).toBe(6);
    expect(layer.visibleChimneys().every((anchor) => anchor.point.every(Number.isFinite))).toBe(true);
    layer.update([city], view({ minX: 190, minY: 95, maxX: 191, maxY: 96 }));
    expect(layer.visibleChimneys()).toEqual([]);
    layer.update([city], view(fullBounds, 48));
    expect(layer.visibleChimneys()).toEqual([]);
    layer.update([city], view());
    expect(layer.visibleChimneys()).toHaveLength(6);
    layer.update([], view());
    expect(layer.visibleChimneys()).toEqual([]);
  });
  it('keeps buildings crossing every viewport edge, including tall anchored and rotated textures', () => {
    const buildings = [building(-.005, .5), building(1.001, .5), building(.5, -.001),
      building(.5, 1.07), building(-.06, .5, Math.PI / 2),
      building(-.03, .5), building(.5, -.02), building(.5, 1.1)];
    vi.spyOn(urbanLayout, 'buildUrbanLayout').mockReturnValue(fixtureLayout(city.id, buildings));
    const { layer } = setup({ x: .2, y: .95 });
    layer.update([city], view());
    const bounds = { minX: 180, minY: 85, maxX: 181, maxY: 86 };
    // Pixi's transformed bounds are an independent oracle for the rendered geometry.
    const expected = sprites(layer).filter((sprite) => intersects(sprite.getBounds(), bounds))
      .map((sprite) => [sprite.x, sprite.y, sprite.rotation]);
    expect(expected).toHaveLength(5);
    layer.update([city], view(bounds));
    expect(positions(layer)).toEqual(expected);
    expect(layer.diagnostics().allocated).toBe(5);
  });

  it('restores the same complete city after pans without regenerating its layout', () => {
    const generate = vi.spyOn(urbanLayout, 'buildUrbanLayout');
    const { layer } = setup();
    layer.update([city], view());
    const complete = positions(layer);
    expect(complete.length).toBeGreaterThan(0);
    layer.update([city], view({ minX: 179.8, minY: 84.9, maxX: 180, maxY: 85.1 }));
    expect(layer.diagnostics().allocated).toBeGreaterThan(0);
    expect(layer.diagnostics().allocated).toBeLessThan(complete.length);
    layer.update([city], view({ minX: 190, minY: 95, maxX: 191, maxY: 96 }));
    expect(layer.diagnostics().allocated).toBe(0);
    layer.update([city], view());
    expect(positions(layer)).toEqual(complete);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('spends the remaining budget on visible pieces and trims inactive sprites without destroying borrowed textures', () => {
    const cities = Array.from({ length: 5 }, (_, index) => ({ ...city, id: `budget-${index}` }));
    vi.spyOn(urbanLayout, 'buildUrbanLayout').mockImplementation((input) => fixtureLayout(input.id,
      input.id === 'budget-4' ? [building(-2, 0), building(0, 0), building(.1, 0)]
        : Array.from({ length: input.id === 'budget-3' ? 599 : 600 }, () => building(0, 0))));
    const { layer, texture } = setup();
    const destroyTexture = vi.spyOn(texture, 'destroy');
    const bounds = { minX: 179.5, minY: 84.5, maxX: 180.5, maxY: 85.5 };
    layer.update(cities, view(bounds));
    expect(layer.diagnostics()).toMatchObject({ sprites: 2400, allocated: 2400 });
    const lastGroup = layer.container.children.at(-1)!;
    expect(lastGroup.children.filter((child) => child instanceof Sprite)).toHaveLength(1);
    expect(lastGroup.children.find((child) => child instanceof Sprite)?.x).toBe(0);
    layer.update([cities[4]], view(bounds));
    expect(layer.diagnostics()).toMatchObject({ sprites: 2, allocated: 2 });
    layer.update([], view(bounds));
    expect(layer.diagnostics()).toMatchObject({ sprites: 0, allocated: 0 });
    layers.pop()!.destroy();
    expect(destroyTexture).not.toHaveBeenCalled();
    expect(texture.source.destroyed).toBe(false);
  });

  it('keeps the small-locality mark until building detail appears', () => {
    const { layer } = setup();
    const smallCity = { ...city, id: 'small-city', rank: 6 };
    layer.update([smallCity], view(fullBounds, 32));
    expect(layer.diagnostics()).toMatchObject({ cities: 1, sprites: 0 });
    const footprint = layer.container.children[0].children[0];
    expect(footprint.getBounds().width).toBeGreaterThan(0);
    layer.update([smallCity], view());
    expect(layer.diagnostics().sprites).toBeGreaterThan(0);
  });

  it('preserves the land mask when offscreen buildings return', () => {
    vi.spyOn(urbanLayout, 'buildUrbanLayout').mockReturnValue(fixtureLayout(city.id,
      [building(0, 0), building(25, 0)]));
    const { layer } = setup();
    layer.update([city], view());
    expect(positions(layer)).toEqual([[0, 0, 0]]);
    layer.update([city], view({ minX: 204, minY: 84, maxX: 206, maxY: 86 }));
    expect(layer.diagnostics().allocated).toBe(0);
    layer.update([city], view());
    expect(positions(layer)).toEqual([[0, 0, 0]]);
  });
});
