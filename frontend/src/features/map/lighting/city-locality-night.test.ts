import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { Sprite, Texture, TextureSource } from 'pixi.js';
import { geographicBounds, prepareMap, project, readMap, readPlaces } from '../geography/map-geometry';
import type { CityPlacement } from '../geography/pixel-world-geometry';
import { prepareCityLocalityLights } from './city-locality-lights';
import { CityNightLayer } from './city-night-layer';
import { buildingLightAnchors, maximumVisibleCityLights } from './city-light-geometry';
import { buildUrbanLayout } from '../urban/urban-layout';
import { cityPriorityOpacity } from '../rendering/world-scale-transition';
import { phaseForLocalTime } from '../presentation/visual-cycle';
import { PixelCityLayer } from '../urban/pixel-city-layer';
import { miniatureKinds } from '../geography/pixel-world-geometry';
import type { MiniatureKind } from '../geography/pixel-world-geometry';
import { regionalLightScaleOpacity } from './regional-night-light-source';

// The published point catalog, not generated settlement positions or an illumination dataset.
const places = readPlaces(JSON.parse(readFileSync(new URL('../../../../public/maps/world-places.json', import.meta.url), 'utf8')));
const world = { bounds: geographicBounds([-180, -85, 180, 85]), scale: 5, zoom: 1, haloAllowed: true };
const brazil = { bounds: geographicBounds([-74, -34, -34, 6]), scale: 30, zoom: 5, haloAllowed: true };
const layers: CityNightLayer[] = [];
const cities: PixelCityLayer[] = [];
const textures: Texture[] = [];
function setup() { const layer = new CityNightLayer(); layers.push(layer); return layer; }
afterEach(() => {
  layers.splice(0).forEach((layer) => layer.destroy());
  cities.splice(0).forEach((layer) => layer.destroy());
  textures.splice(0).forEach((texture) => texture.destroy(true));
});

describe('published locality points in the shared civil light renderer', () => {
  it('starts with bounded worldwide anchors without a selection or a previous local visit', () => {
    const source = prepareCityLocalityLights(places); const anchors = source.visible(world);
    expect(places.features.length).toBe(7342);
    expect(anchors.length).toBeGreaterThan(80); expect(anchors.length).toBeLessThanOrEqual(128);
    const original = new Set(places.features.map((feature) => JSON.stringify(project(feature.geometry.coordinates))));
    expect(anchors.every((anchor) => anchor.kind === 'locality' && original.has(JSON.stringify(anchor.point)))).toBe(true);
    const layer = setup(); layer.setVisualFrame({ mode: 'cidades-ao-anoitecer', phase01: 0, paused: true });
    layer.update(anchors, world);
    expect(layer.diagnostics().allocated).toBe(anchors.length);
    expect(layer.diagnostics().visible).toBeGreaterThan(0);
    expect(layer.diagnostics().visible).toBeLessThan(anchors.length);
  });

  it('retains major worldwide source localities instead of ranking thousands of small-label towns first', () => {
    const ids = new Set(prepareCityLocalityLights(places).visible(world).map((anchor) => anchor.id));
    for (const name of ['New York', 'London', 'Paris', 'São Paulo', 'Tokyo', 'Beijing']) {
      const feature = places.features.find((place) => place.properties.name === name
        && (name !== 'London' || place.properties.countryCode === 'GBR'))!;
      expect(ids.has(`locality:${feature.properties.id}`), name).toBe(true);
    }
  });

  it('shows country lights through local twilight/night and removes them in local daylight', () => {
    const source = prepareCityLocalityLights(places); const anchors = source.visible(brazil);
    expect(anchors.length).toBeGreaterThan(30);
    const layer = setup(); layer.update(anchors, brazil);
    const state = (localTime: number) => {
      layer.setVisualFrame({ mode: 'cidades-ao-anoitecer', phase01: phaseForLocalTime(localTime, -50), paused: true });
      return layer.diagnostics().visible;
    };
    expect(state(.5)).toBe(0);
    const twilight = state(.75); const night = state(0);
    expect(twilight).toBeGreaterThan(0); expect(night).toBeGreaterThan(twilight);
    expect(night).toBe(anchors.length);
    // A paused solar frame changes neither selection nor pool allocation.
    const before = layer.diagnostics(); state(0); expect(layer.diagnostics()).toEqual(before);
  });

  it('crossfades the macro source out while the first facade cohort becomes opaque', () => {
    const source = prepareCityLocalityLights(places);
    const first = source.visible(brazil); const id = first[0].id;
    for (const zoom of [24, 24.1, 26, 28, 30, 31.9]) {
      const anchor = source.visible({ ...brazil, zoom, detailOpacity: () => cityPriorityOpacity(0, zoom) }).find((candidate) => candidate.id === id)!;
      expect(anchor).toBeDefined();
      expect(anchor.opacity).toBeCloseTo((1 - cityPriorityOpacity(0, zoom)) * regionalLightScaleOpacity(zoom));
      expect(anchor.point).toEqual(first[0].point);
    }
    for (const zoom of [32, 64, 128, 256]) {
      expect(source.visible({ ...brazil, zoom, detailOpacity: () => 1 })).toEqual([]);
      // New steering requires distant illumination to disappear at detail even without houses.
      expect(source.visible({ ...brazil, zoom })).toEqual(zoom >= 48 ? []
        : first.map((anchor) => ({ ...anchor, opacity: regionalLightScaleOpacity(zoom) })));
    }
    expect(source.visible(brazil)).toEqual(first);
  });

  it('joins real locality IDs to actual allocated facade coverage and preserves unrepresented neighbors', () => {
    const source = prepareCityLocalityLights(places);
    const feature = places.features.find((place) => place.properties.id === 'NE-1159151621')!;
    const city: CityPlacement = { id: feature.properties.id!, code: 'BRA', name: feature.properties.name,
      point: project(feature.geometry.coordinates), capital: false, rank: 1 };
    const local = { bounds: geographicBounds([-47, -24.3, -46, -23]), scale: 200, zoom: 28 };
    const land = prepareMap(readMap({ type: 'FeatureCollection', features: [{ type: 'Feature',
      properties: { code: 'BRA', name: 'Synthetic dry test area' }, geometry: { type: 'Polygon',
        coordinates: [[[-48, -25], [-45, -25], [-45, -22], [-48, -22], [-48, -25]]] } }] }));
    const texture = new Texture({ source: new TextureSource({ width: 100, height: 100 }) }); textures.push(texture);
    const layer = new PixelCityLayer(); cities.push(layer);
    layer.setTextures(Object.fromEntries(miniatureKinds.map((kind) => [kind, texture])) as Record<MiniatureKind, Texture>);
    const macroId = `locality:${city.id}`;
    const withoutDetail = source.visible(local);
    expect(withoutDetail.find((anchor) => anchor.id === macroId)?.opacity).toBe(regionalLightScaleOpacity(local.zoom));
    layer.update([city], { ...local, land });
    let coverage = layer.visibleNightLightCoverage();
    expect(coverage.get(city.id)).toBeCloseTo(.5);
    const during = source.visible({ ...local, detailOpacity: (id) => coverage.get(id) ?? 0 });
    expect(during.find((anchor) => anchor.id === macroId)?.opacity).toBeCloseTo(regionalLightScaleOpacity(local.zoom) * .5);
    expect(during.filter((anchor) => anchor.id !== macroId).every((anchor) => anchor.opacity === regionalLightScaleOpacity(local.zoom))).toBe(true);
    layer.update([city], { ...local, zoom: 32, land }); coverage = layer.visibleNightLightCoverage();
    const after = source.visible({ ...local, zoom: 32, detailOpacity: (id) => coverage.get(id) ?? 0 });
    expect(after.some((anchor) => anchor.id === macroId)).toBe(false);
    expect(after.length).toBeGreaterThan(0);
    layer.update([], { ...local, zoom: 32, land }); coverage = layer.visibleNightLightCoverage();
    expect(source.visible({ ...local, zoom: 32, detailOpacity: (id) => coverage.get(id) ?? 0 })).toEqual(source.visible({ ...local, zoom: 32 }));
  });

  it('uses one 512 sprite pool and one existing GPU source for locality and actual layout facade anchors', () => {
    const macro = prepareCityLocalityLights(places).visible({ ...world, zoom: 28 });
    const selected = places.features.filter((feature) => ['NE-1159151621', 'NE-1159151575', 'NE-1159151609', 'NE-1159151587'].includes(feature.properties.id ?? ''));
    const facades = selected.flatMap((feature) => {
      const city: CityPlacement = { id: feature.properties.id!, code: feature.properties.countryCode!,
        name: feature.properties.name, point: project(feature.geometry.coordinates),
        capital: feature.properties.isCapital ?? false, rank: 1 };
      return buildUrbanLayout(city).buildings.flatMap((piece) => piece.kind === 'tree' ? [] : buildingLightAnchors({
        id: `${city.id}:${piece.kind}:${piece.x}:${piece.y}`,
        point: [city.point[0] + piece.x, city.point[1] + piece.y], kind: piece.kind,
        width: piece.width, rotation: piece.rotation, opacity: .5, priority: piece.priority,
      }));
    });
    expect(facades.length + macro.length).toBeGreaterThan(maximumVisibleCityLights);
    const layer = setup(); layer.setVisualFrame({ mode: 'cidades-ao-anoitecer', phase01: 0, paused: true });
    layer.update([...macro, ...facades], { ...world, zoom: 28 });
    expect(layer.diagnostics()).toMatchObject({ selected: 512, allocated: 512, textureBytes: 588 });
    const sources = new Set((layer.container.children as Sprite[]).map((sprite) => sprite.texture.source));
    expect(sources.size).toBe(1);
    layer.update([], world); layer.update(macro, world);
    expect(layer.diagnostics().allocated).toBe(512);
  });
});
