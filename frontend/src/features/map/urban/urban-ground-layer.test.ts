import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Texture, TextureSource } from 'pixi.js';
import { prepareMap, readMap } from '../geography/map-geometry';
import { groundForestDensity, groundTreeCandidates } from './urban-ground-geometry';
import { UrbanGroundLayer } from './urban-ground-layer';
import type { UrbanGroundView } from './urban-ground-layer';

const land = prepareMap(readMap({ type: 'FeatureCollection', features: [{ type: 'Feature',
  properties: { code: 'TEST', name: 'Test land' }, geometry: { type: 'Polygon',
    coordinates: [[[-60, -40], [-20, -40], [-20, 0], [-60, 0], [-60, -40]]] } }] }));
const bounds = { minX: 132, minY: 108, maxX: 133, maxY: 109 };
const view: UrbanGroundView = { bounds, land, cities: [], selected: 'TEST', localScene: false, zoom: 256, scale: 1000 };

class Canvas {
  width = 0; height = 0;
  pixels?: Uint8ClampedArray;
  getContext = () => {
    let source = false;
    let paint: number[][] | undefined;
    return { setTransform() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, fillRect() {},
      putImageData: (image: { data: Uint8ClampedArray }) => { this.pixels = image.data; }, fillStyle: '', imageSmoothingEnabled: false,
      drawImage(bitmap: { paint?: number[][] }) { source = true; paint = bitmap.paint; },
      createImageData(width: number, height: number) { return { data: new Uint8ClampedArray(width * height * 4), width, height }; },
      getImageData(_x: number, _y: number, width: number, height: number) {
        const data = new Uint8ClampedArray(width * height * 4);
        for (let offset = 0; offset < data.length; offset += 4) {
          data[offset] = source ? 100 : 255; data[offset + 1] = source ? 140 : 255;
          data[offset + 2] = source ? 70 : 255; data[offset + 3] = 255;
          if (source && paint) data.set([...paint[(offset / 4) % paint.length], 255], offset);
        }
        return { data, width, height };
      } };
  };
}

let frames: Map<number, FrameRequestCallback>;
const layers: UrbanGroundLayer[] = []; const textures: Texture[] = [];
function setup() {
  const from = vi.spyOn(Texture, 'from').mockImplementation((source) => {
    const { width, height } = source as unknown as Canvas;
    const texture = new Texture({ source: new TextureSource({ width, height, resource: source as unknown as Canvas }) }); textures.push(texture); return texture;
  });
  const layer = new UrbanGroundLayer(); layers.push(layer);
  layer.setBiomeReference({ width: 2, height: 1 } as ImageBitmap);
  while (nextFrame()) { /* Complete only the tiny shared palette snapshot. */ }
  const tree = new Texture({ source: new TextureSource({ width: 100, height: 100 }) }); textures.push(tree);
  layer.setTextures({ tree });
  return { layer, from, tree };
}
function nextFrame() {
  const next = frames.entries().next().value;
  if (!next) return false;
  frames.delete(next[0]); next[1](0); return true;
}
function finish(reveal = true) {
  let count = 0; while (nextFrame() && count++ < 2000) { /* Browser receives control between each callback. */ }
  expect(count).toBeLessThan(2000);
  if (reveal) layers.forEach((layer) => layer.advanceTransition(1));
}

beforeEach(() => {
  frames = new Map(); let frameId = 0; let clock = 0;
  vi.stubGlobal('document', { createElement: () => new Canvas() });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.set(++frameId, callback); return frameId; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
  // One cooperative unit per callback: deterministic tests do not depend on host CPU speed.
  vi.spyOn(performance, 'now').mockImplementation(() => clock += 5);
});
afterEach(() => {
  layers.splice(0).forEach((layer) => layer.destroy());
  textures.splice(0).forEach((texture) => { if (!texture.destroyed) texture.destroy(true); });
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

describe('local ground preparation lifecycle', () => {
  it('does not turn a decorative blue cell into a physical hole, even at complete local opacity', () => {
    const { layer } = setup();
    const paint = Array.from({ length: 16 }, (_, index) => index % 4 === 1 ? [29, 108, 133] : [58, 106, 45]);
    layer.setTerrainReference('painted-channel', { width: 4, height: 4, paint } as unknown as ImageBitmap, bounds);
    layer.update(view); finish();
    expect(layer.container.alpha).toBe(1);
    const chunks = (layer as unknown as { cache: Map<string, { textures: Texture[] }> }).cache;
    const surface = [...chunks.values()][0].textures[0].source.resource as Canvas;
    for (let row = 0; row < 256; row++) for (let column = 64; column < 128; column++) {
      expect(surface.pixels![(row * 256 + column) * 4 + 3]).toBe(255);
      expect(surface.pixels![(row * 256 + column) * 4 + 1]).toBeGreaterThan(surface.pixels![(row * 256 + column) * 4 + 2]);
    }
    expect(layer.diagnostics().trees).toBeGreaterThan(0);
  });

  it('reveals cold chunks gradually and preserves warm coverage while its reference is replaced', () => {
    const { layer } = setup();
    layer.update(view); finish(false);
    expect(layer.diagnostics()).toMatchObject({ ready: true, trees: 0 });
    layer.advanceTransition(.11);
    const trees = layer.container.children[1].children.filter((tree) => tree.visible);
    expect(trees.length).toBeGreaterThan(0);
    expect(trees.every((tree) => Math.abs(tree.alpha - .5) < 1e-8)).toBe(true);
    layer.advanceTransition(.11);
    const originalChunk = layer.container.children[0].children[0];
    layer.setTerrainReference('new-paint', { width: 4, height: 4 } as ImageBitmap, bounds);
    expect(originalChunk.destroyed).toBe(false);
    expect(layer.container.visible).toBe(true);
    finish(false);
    expect(originalChunk.destroyed).toBe(true);
    expect(layer.diagnostics().trees).toBeGreaterThan(0);
    expect(layer.container.children[1].children.filter((tree) => tree.visible).every((tree) => tree.alpha === 1)).toBe(true);
  });

  it('keeps tree identity and opacity continuous on both sides of 128/256 and on return', () => {
    const { layer } = setup();
    layer.update(view); finish();
    const snapshot = () => new Map(layer.container.children[1].children.filter((tree) => tree.visible)
      .map((tree) => [`${tree.x}:${tree.y}`, tree.alpha]));
    for (const threshold of [128, 256]) {
      layer.update({ ...view, zoom: threshold - .001 });
      const before = snapshot();
      layer.update({ ...view, zoom: threshold + .001 });
      const after = snapshot();
      expect([...after.keys()]).toEqual([...before.keys()]);
      for (const [key, opacity] of after) expect(Math.abs(opacity - before.get(key)!)).toBeLessThan(.001);
      layer.update({ ...view, zoom: threshold - .001 });
      expect(snapshot()).toEqual(before);
    }
    layer.update(view); const warm = snapshot();
    layer.update({ ...view, zoom: 32 }); layer.update(view); finish();
    expect(snapshot()).toEqual(warm);
    expect(layer.diagnostics().allocated).toBeLessThanOrEqual(4000);
  });

  it('keeps the macro usable until a complete chunk is ready and preserves the original tree field across bands', () => {
    const { layer } = setup();
    layer.update(view);
    nextFrame();
    expect(layer.diagnostics()).toMatchObject({ ready: false, chunks: 0 });
    expect(layer.container.visible).toBe(false);
    finish();
    expect(layer.diagnostics()).toMatchObject({ ready: true, chunks: 1, pending: 0, visibleChunks: 1 });
    const expected = groundTreeCandidates(bounds).filter((tree) => {
      const density = groundForestDensity(tree.point);
      return density >= .40 && tree.priority <= Math.min(.98, (density - .36) * 5.4);
    });
    expect(layer.diagnostics().trees).toBe(expected.length);
    const actual = layer.container.children[1].children.map((tree) => [tree.x, tree.y]);
    expect(actual).toEqual(expected.toSorted((a, b) => a.point[1] - b.point[1]).map((tree) => tree.point));
  });

  it('cancels unfinished work without creating textures, and can recover after returning to the same area', () => {
    const { layer, from, tree } = setup();
    const destroyBorrowed = vi.spyOn(tree, 'destroy');
    layer.update(view); nextFrame();
    expect(from).toHaveBeenCalledTimes(0); // No local background replaces raster water.
    layer.update({ ...view, zoom: 32 });
    expect(frames.size).toBe(0);
    expect(layer.diagnostics()).toMatchObject({ ready: false, chunks: 0, pending: 0 });
    layer.update(view); finish();
    expect(from).toHaveBeenCalledTimes(2);
    expect(layer.diagnostics().ready).toBe(true);
    layers.pop()!.destroy();
    expect(destroyBorrowed).not.toHaveBeenCalled();
  });

  it('does not rebake a clearing when a known city leaves the visible candidate list', () => {
    const { layer } = setup();
    layer.update({ ...view, cities: [{ id: 'local-city', name: 'Local city', code: 'TEST',
      point: [132.5, 108.5], capital: false, rank: 4 }] });
    finish();
    expect(layer.diagnostics()).toMatchObject({ ready: true, pending: 0, chunks: 1 });
    layer.update(view);
    expect(layer.diagnostics()).toMatchObject({ ready: true, pending: 0, chunks: 1 });
    expect(frames.size).toBe(0);
  });
});
