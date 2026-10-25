import { afterEach, describe, expect, it, vi } from 'vitest';
import { BufferImageSource, Sprite } from 'pixi.js';
import { CityNightLayer } from './city-night-layer';
import type { CityNightView } from './city-night-layer';
import type { CityLightAnchor } from './city-light-geometry';
import * as geometry from './city-light-geometry';
import type { MapVisualMode } from '../presentation/map-visual-types';
import { getMapVisualPreset } from '../presentation/map-visual-presets';

const world: CityNightView = { bounds: { minX: -1, minY: 0, maxX: 361, maxY: 171 }, scale: 1000, zoom: 192 };
const layers: CityNightLayer[] = [];
function setup() { const layer = new CityNightLayer(); layers.push(layer); return layer; }
function light(id = 'city:house:window', x = 180, y = 85): CityLightAnchor {
  return { id, point: [x, y], width: .0015, kind: 'window', opacity: 1, priority: 1 };
}
function sprites(layer: CityNightLayer) { return layer.container.children as Sprite[]; }
function frame(layer: CityNightLayer, phase01: number, mode: MapVisualMode = 'atlas-vivo', paused = false) {
  layer.setVisualFrame({ phase01, mode, paused });
}

describe('shared lighting controls and primitive budget', () => {
  it('turns every facade off in always-day and returns to the retained phase without rebuilding', () => {
    const layer = setup(); layer.update([light('west', 180), light('east', 0)], world);
    layer.setVisualFrame({ mode: 'atlas-vivo', phase01: 0, paused: true });
    expect(layer.diagnostics().visible).toBe(1);
    const geometry = layer.diagnostics().geometryUpdates;
    layer.setVisualFrame({ mode: 'atlas-vivo', phase01: 0, paused: true, cycleEnabled: false });
    expect(layer.diagnostics().visible).toBe(0);
    layer.setVisualFrame({ mode: 'atlas-vivo', phase01: 0, paused: true, cycleEnabled: true });
    expect(layer.diagnostics().visible).toBe(1);
    expect(layer.diagnostics().geometryUpdates).toBe(geometry);
  });
  it('releases retained facade sprites when street and regional primitives reserve their share', () => {
    const layer = setup(); const anchors = Array.from({ length: 512 }, (_, index) => light(`facade:${index}`));
    layer.update(anchors, world); expect(layer.diagnostics().allocated).toBe(512);
    const texture = sprites(layer)[0].texture;
    layer.update(anchors, { ...world, maximum: 415 });
    expect(layer.diagnostics()).toMatchObject({ selected: 415, allocated: 415, maximum: 415 });
    expect(texture.destroyed).toBe(false); expect(texture.source.destroyed).toBe(false);
    expect(sprites(layer)).toHaveLength(415);
  });
});

afterEach(() => { layers.splice(0).forEach((layer) => layer.destroy()); vi.restoreAllMocks(); });

describe('local civil night lights', () => {
  it('illuminates opposite longitudes locally and turns each side off during its own day', () => {
    const layer = setup(); layer.update([light('greenwich', 180), light('dateline', 0)], world);
    const [greenwich, dateline] = ['greenwich', 'dateline'].map((id) => sprites(layer).find((sprite) => sprite.x === (id === 'greenwich' ? 180 : 0))!);
    expect(greenwich.visible).toBe(false); expect(dateline.visible).toBe(true);
    frame(layer, 0);
    expect(greenwich.visible).toBe(true); expect(dateline.visible).toBe(false);
    expect(layer.diagnostics()).toMatchObject({ selected: 2, visible: 1, allocated: 2 });
  });

  it('fades through dusk/dawn and changes intensity by mode without moving any anchor', () => {
    const layer = setup(); layer.update([light()], world);
    const sprite = sprites(layer)[0]; const positions = [sprite.x, sprite.y, sprite.width, sprite.height];
    frame(layer, .5); const day = sprite.alpha;
    frame(layer, .75); const dusk = sprite.alpha;
    frame(layer, 0); const night = sprite.alpha;
    expect(day).toBe(0); expect(dusk).toBeGreaterThan(0); expect(dusk).toBeLessThan(night);
    frame(layer, 0, 'operacoes'); const operations = sprite.alpha;
    frame(layer, 0, 'cidades-ao-anoitecer'); const evening = sprite.alpha;
    expect(operations).toBeLessThan(night); expect(night).toBeLessThan(evening);
    expect([sprite.x, sprite.y, sprite.width, sprite.height]).toEqual(positions);
    frame(layer, 1); expect(sprite.alpha).toBe(night);
    frame(layer, .5); expect(layer.container.visible).toBe(false);
  });

  it('preserves a paused frame exactly and never selects/rebuilds geometry on the solar tick', () => {
    const select = vi.spyOn(geometry, 'visibleCityLights');
    const layer = setup(); layer.update([light()], world); frame(layer, 0);
    const allocated = sprites(layer).slice(); const before = layer.diagnostics();
    frame(layer, 0, 'atlas-vivo', true); frame(layer, 0, 'atlas-vivo', true);
    expect(layer.diagnostics()).toEqual(before);
    for (let step = 1; step <= 100; step++) frame(layer, step / 1000);
    expect(select).toHaveBeenCalledTimes(1);
    expect(layer.diagnostics().geometryUpdates).toBe(1);
    expect(sprites(layer)).toEqual(allocated);
    expect([allocated[0].x, allocated[0].y, allocated[0].width]).toEqual([180, 85, .003]);
  });

  it('multiplies source opacity and clears stale lights when the structure or scene disappears', () => {
    const layer = setup(); frame(layer, 0); layer.update([light()], world);
    const full = sprites(layer)[0].alpha;
    layer.update([{ ...light(), opacity: .25 }], world);
    expect(sprites(layer)[0].alpha).toBeCloseTo(full * .25);
    layer.update([{ ...light(), opacity: 0 }], world);
    expect(layer.diagnostics()).toMatchObject({ selected: 0, visible: 0, allocated: 1 });
    frame(layer, .02); expect(layer.container.visible).toBe(false);
    layer.update([], world); expect(sprites(layer)[0].visible).toBe(false);
  });

  it('culls before its 512 sprite cap, reuses its pool and uses one 588 byte nearest pixel source', () => {
    const layer = setup(); frame(layer, 0);
    const anchors = Array.from({ length: 1200 }, (_, index) => light(`city:${index}`, 170 + index / 100));
    const outside = Array.from({ length: 1000 }, (_, index) => light(`outside:${index}`, 240));
    const local = { ...world, bounds: { minX: 170, minY: 84, maxX: 183, maxY: 86 } };
    layer.update([...outside, ...anchors], local);
    expect(layer.diagnostics()).toMatchObject({ selected: 512, allocated: 512, textureBytes: 588 });
    const pool = sprites(layer).slice(); const texture = pool[0].texture;
    expect(new Set(pool.map((sprite) => sprite.texture)).size).toBe(1);
    expect(texture.source).toBeInstanceOf(BufferImageSource);
    expect(texture.source.scaleMode).toBe('nearest');
    expect(texture.source.alphaMode).toBe('premultiplied-alpha');
    const bytes = texture.source.resource as Uint8Array;
    expect(bytes.byteLength).toBe(588);
    const material = getMapVisualPreset('atlas-vivo').lights;
    const center = (3 * 21 + 3) * 4;
    expect(bytes[center + 3]).toBe(Math.round(material.coreIntensity * 255));
    expect(bytes[center]).toBe(Math.round(((material.coreColor >>> 16) & 255) * material.coreIntensity));
    layer.update([anchors[0]], local); layer.update(anchors, local);
    expect(sprites(layer)).toEqual(pool);
    expect(layer.diagnostics().allocated).toBe(512);
  });

  it('consumes shared preset colors/intensities and switches Operations to hard pixel marks with no halo', () => {
    const layer = setup(); frame(layer, 0, 'cidades-ao-anoitecer'); layer.update([light()], world);
    const sprite = sprites(layer)[0]; const source = sprite.texture.source;
    const evening = getMapVisualPreset('cidades-ao-anoitecer').lights;
    expect(sprite.alpha).toBe(evening.nightIntensity);
    frame(layer, 0, 'operacoes');
    const operations = getMapVisualPreset('operacoes').lights;
    expect(sprite.alpha).toBe(operations.nightIntensity);
    expect(sprite.width * world.scale).toBe(2);
    expect(sprite.texture.source).toBe(source);
    const bytes = source.resource as Uint8Array;
    // Every pixel in the Operations frame is the same solid core; there is no translucent halo.
    const pixel = bytes.slice(7 * 4, 8 * 4);
    for (let y = 0; y < 7; y++) for (let x = 7; x < 14; x++) {
      expect(bytes.slice((y * 21 + x) * 4, (y * 21 + x + 1) * 4)).toEqual(pixel);
    }
    expect(pixel[3]).toBe(Math.round(operations.coreIntensity * 255));
  });

  it('keeps a facade core legible at intermediate scale without bypassing its building fade', () => {
    const layer = setup(); frame(layer, 0, 'cidades-ao-anoitecer');
    layer.update([{ ...light(), opacity: .2, width: .0002 }], { ...world, scale: 200 });
    const sprite = sprites(layer)[0];
    expect(sprite.width * 200).toBeCloseTo(3);
    expect(sprite.alpha).toBeCloseTo(getMapVisualPreset('cidades-ao-anoitecer').lights.nightIntensity * .2);
    const bytes = sprite.texture.source.resource as Uint8Array;
    const firstCore = (2 * 21 + 2 * 7 + 2) * 4;
    const centerCore = (3 * 21 + 2 * 7 + 3) * 4;
    expect(bytes.slice(firstCore, firstCore + 4)).toEqual(bytes.slice(centerCore, centerCore + 4));
    layer.update([{ ...light(), opacity: 0, width: .0002 }], { ...world, scale: 200 });
    expect(layer.diagnostics().visible).toBe(0);
  });

  it('uses its rendered footprint before the pool cap, including a mode switch at the viewport edge', () => {
    const layer = setup(); frame(layer, 0);
    const local = { ...world, scale: 1024, bounds: { minX: 170, minY: 84, maxX: 171, maxY: 86 } };
    const outside = Array.from({ length: 512 }, (_, index) => ({ ...light(`outside:${index}`, 170 - 2.8 / 1024), width: .003, priority: 0 }));
    const inside = { ...light('inside', 170.5), priority: 3 };
    const border = { ...light('border', 170 - 1.2 / 1024), width: .003 };
    layer.update([...outside, inside, border], local);
    expect(layer.diagnostics().selected).toBe(2);
    frame(layer, 0, 'operacoes'); expect(layer.diagnostics().selected).toBe(1);
    expect(sprites(layer).filter((sprite) => sprite.visible).map((sprite) => sprite.x)).toEqual([170.5]);
    frame(layer, 0); expect(layer.diagnostics().selected).toBe(2);
  });

  it('uses geographic positions under pan/zoom, bounds close-up halos and allows explicit small locality marks', () => {
    const layer = setup(); frame(layer, 0);
    const anchors = [light('window'), { ...light('locality', 181), kind: 'locality' as const, screenSize: 3 }];
    layer.update(anchors, world);
    const window = sprites(layer).find((sprite) => sprite.x === 180)!;
    const locality = sprites(layer).find((sprite) => sprite.x === 181)!;
    expect(window.width * world.scale).toBeCloseTo(3);
    expect(locality.width * world.scale).toBeCloseTo(3);
    layer.update(anchors, { ...world, scale: 10000, bounds: { minX: 179.9, minY: 84.9, maxX: 181.1, maxY: 85.1 } });
    expect([window.x, window.y, locality.x, locality.y]).toEqual([180, 85, 181, 85]);
    expect(window.width * 10000).toBeCloseTo(5); expect(locality.width * 10000).toBeCloseTo(3);
    layer.update(anchors, { ...world, bounds: { minX: 190, minY: 84, maxX: 191, maxY: 86 } });
    expect(layer.diagnostics().visible).toBe(0);
    layer.update(anchors, world); expect([window.x, window.y]).toEqual([180, 85]);
  });

  it('rejects bad view/source input and uses a finite default for invalid time', () => {
    const layer = setup(); frame(layer, 0); layer.update([light()], world);
    for (const scale of [0, -1, NaN, Infinity]) {
      layer.update([light()], { ...world, scale }); expect(layer.diagnostics().visible).toBe(0);
    }
    layer.update([light(), { ...light('bad'), point: [NaN, 85] }], world);
    expect(layer.diagnostics().selected).toBe(1);
    frame(layer, NaN); expect(sprites(layer)[0].visible).toBe(false);
    expect(Number.isFinite(sprites(layer)[0].alpha)).toBe(true);
  });

  it('releases the owned texture/source once and ignores late updates after destroy', () => {
    const layer = setup(); layer.update([light()], world);
    const texture = sprites(layer)[0].texture;
    const destroyTexture = vi.spyOn(texture, 'destroy'); const destroySource = vi.spyOn(texture.source, 'destroy');
    layer.destroy(); const after = layer.diagnostics();
    layer.destroy(); layer.update([light()], world); frame(layer, 0);
    expect(destroyTexture).toHaveBeenCalledExactlyOnceWith(false);
    expect(destroySource).toHaveBeenCalledTimes(1);
    expect(layer.diagnostics()).toEqual(after);
    expect(after).toMatchObject({ selected: 0, visible: 0, allocated: 0, textureBytes: 0 });
  });
});
