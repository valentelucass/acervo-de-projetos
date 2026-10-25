import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sprite, Texture, TextureSource } from 'pixi.js';
import { activeWorldCloudStyles, maximumVisibleWorldClouds, worldCloudStyles } from './world-cloud-geometry';
import * as cloudGeometry from './world-cloud-geometry';
import type { WorldCloudAnchor } from './world-cloud-geometry';
import { readWorldCloudStyleIndex, WorldCloudLayer } from './world-cloud-layer';
import type { WorldCloudStyleAsset } from './world-cloud-layer';
import type { MapVisualFrame, MapVisualMode } from '../presentation/map-visual-types';
import { getMapVisualPreset, sampleMapVisualLighting } from '../presentation/map-visual-presets';
import * as visualLighting from '../presentation/map-visual-presets';
import { localIllumination } from '../presentation/visual-cycle';

const metadata = { schemaVersion: 1, styles: worldCloudStyles.map((style) => ({ ...style,
  image: `${style.id}.png`, bytes: 1000, sha256: 'a'.repeat(64) })) };
const activeStyleCount = activeWorldCloudStyles.length;
const assetRequestCount = activeStyleCount + 1;
const view = { bounds: { minX: 130, maxX: 138, minY: 105, maxY: 113 }, zoom: 192, scale: 768 };
const layers: WorldCloudLayer[] = [];
const bitmaps: { bitmap: ImageBitmap; close: ReturnType<typeof vi.fn> }[] = [];

function bitmap(width: number, height: number): ImageBitmap {
  const close = vi.fn();
  const image = { width, height, close } as unknown as ImageBitmap;
  bitmaps.push({ bitmap: image, close });
  return image;
}

function setup() {
  const signals: (AbortSignal | null | undefined)[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    signals.push(init?.signal);
    if (url.endsWith('cloud-styles-v1.json')) return new Response(JSON.stringify(metadata));
    const asset = metadata.styles.find((style) => url.endsWith(style.image));
    return new Response(JSON.stringify(asset), { status: asset ? 200 : 404 });
  });
  const decode = vi.fn(async (blob: Blob) => {
    const asset = JSON.parse(await blob.text()) as WorldCloudStyleAsset;
    return bitmap(asset.width, asset.height);
  });
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('createImageBitmap', decode);
  const makeTexture = vi.spyOn(Texture, 'from').mockImplementation((resource) => {
    const image = resource as unknown as ImageBitmap;
    return new Texture({ source: new TextureSource({ width: image.width, height: image.height }) });
  });
  const requestRender = vi.fn();
  const layer = new WorldCloudLayer(requestRender); layers.push(layer);
  return { layer, fetchMock, decode, makeTexture, signals, requestRender };
}

function visibleSprites(layer: WorldCloudLayer): Sprite[] {
  return layer.container.children.filter((child): child is Sprite => child instanceof Sprite && child.visible);
}

function fixtureGroup(id: string, x: number, styleIndex = 0, count = 3, priority = 0): WorldCloudAnchor[] {
  const style = activeWorldCloudStyles[styleIndex];
  return Array.from({ length: count }, (_, memberIndex) => ({
    id: `${id}:${memberIndex}`, groupId: id, memberIndex, memberCount: count,
    tier: 'local', origin: [x + memberIndex * .08, 108], width: .1,
    height: .1 * style.height / style.width, opacity: .7, flipX: 1,
    style: style.id, windSpeed: .006, priority,
  }));
}

function expectedTint(frame: MapVisualFrame, point: { x: number; y: number }): number {
  return sampleMapVisualLighting(frame.mode, localIllumination(frame.phase01, point.x - 180, 85 - point.y)).cloudTint;
}

function equatorialGroup(id: string, x: number, tier: WorldCloudAnchor['tier'] = 'local'): WorldCloudAnchor[] {
  return fixtureGroup(id, x).map((anchor) => ({ ...anchor, tier, origin: [anchor.origin[0], 85] }));
}

function colorStep(left: number, right: number): number {
  return Math.max(...[16, 8, 0].map((shift) => Math.abs(((left >> shift) & 255) - ((right >> shift) & 255))));
}

afterEach(() => {
  layers.splice(0).forEach((layer) => layer.destroy());
  bitmaps.splice(0);
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

describe('shared cloud style assets and lifecycle', () => {
  it('accepts only the complete known local index and safe image paths/dimensions', () => {
    expect(readWorldCloudStyleIndex(metadata)).toEqual(metadata.styles);
    expect(() => readWorldCloudStyleIndex({ ...metadata, schemaVersion: 2 })).toThrow();
    expect(() => readWorldCloudStyleIndex({ ...metadata, styles: metadata.styles.slice(1) })).toThrow();
    for (const changed of [{ id: metadata.styles[1].id }, { image: '../cloud.png' },
      { image: 'https://example.test/cloud.png' }, { width: 1 }, { height: 1 }, { sha256: 'invalid' }]) {
      expect(() => readWorldCloudStyleIndex({ ...metadata,
        styles: [{ ...metadata.styles[0], ...changed }, ...metadata.styles.slice(1)] })).toThrow();
    }
  });

  it('loads the three active styles once, shares their textures and reuses a combined pool of at most 24', async () => {
    const { layer, fetchMock, makeTexture } = setup();
    layer.update(view);
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
    expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount);
    expect(layer.diagnostics().visible).toBeGreaterThan(0);
    expect(layer.diagnostics().visible).toBeLessThanOrEqual(maximumVisibleWorldClouds);
    expect(layer.diagnostics().groupsVisible).toBeGreaterThan(0);
    expect(layer.diagnostics().groupsVisible).toBeLessThanOrEqual(6);
    const allocated = [...layer.container.children];
    for (let tick = 0; tick < 90; tick++) layer.animate(1 / 30);
    layer.update({ ...view, bounds: { ...view.bounds, minX: 131, maxX: 139 } });
    expect(layer.diagnostics().allocated).toBeLessThanOrEqual(maximumVisibleWorldClouds);
    expect(layer.container.children.some((sprite) => allocated.includes(sprite))).toBe(true);
    expect(new Set(visibleSprites(layer).map((sprite) => sprite.texture)).size).toBeLessThanOrEqual(activeStyleCount);
    expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
    expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount);
    for (const sprite of visibleSprites(layer)) expect(Math.abs(sprite.scale.x)).toBeCloseTo(sprite.scale.y);
  });

  it('shades simultaneous local night and day, updating phase without rebuilding geometry or fetching art', async () => {
    const { layer, fetchMock, makeTexture, requestRender } = setup();
    const candidates = vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockReturnValue([
      ...equatorialGroup('night', 90, 'macro'), ...equatorialGroup('day', 270, 'macro'),
    ]);
    const placements = vi.spyOn(cloudGeometry, 'visibleWorldClouds');
    layer.update({ bounds: { minX: 0, maxX: 360, minY: 80, maxY: 90 }, zoom: 1, scale: 4 });
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    const sprites = visibleSprites(layer);
    expect(sprites).toHaveLength(6);
    expect(sprites.every((sprite) => sprite.tint === 0xffffff)).toBe(true);
    const before = sprites.map((sprite) => [sprite.x, sprite.y, sprite.texture]);
    const candidateCalls = candidates.mock.calls.length;
    const placementCalls = placements.mock.calls.length;
    const renderCalls = requestRender.mock.calls.length;
    const frame: MapVisualFrame = { mode: 'atlas-vivo', phase01: .25, paused: false };
    layer.setVisualFrame(frame);
    expect(sprites.every((sprite) => sprite.tint === expectedTint(frame, sprite))).toBe(true);
    const night = sprites.find((sprite) => sprite.x < 180)!;
    const day = sprites.find((sprite) => sprite.x > 180)!;
    expect(night.tint).not.toBe(day.tint);
    const nightTint = night.tint; const dayTint = day.tint;
    layer.setVisualFrame({ ...frame, phase01: .75 });
    expect(night.tint).toBe(dayTint); expect(day.tint).toBe(nightTint);
    expect(sprites.map((sprite) => [sprite.x, sprite.y, sprite.texture])).toEqual(before);
    expect(candidates).toHaveBeenCalledTimes(candidateCalls);
    expect(placements).toHaveBeenCalledTimes(placementCalls);
    expect(requestRender).toHaveBeenCalledTimes(renderCalls);
    expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
    expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount);
  });

  it.each<MapVisualMode>(['atlas-vivo', 'operacoes', 'cidades-ao-anoitecer'])(
    'keeps %s clouds globally diurnal with the cycle disabled and restores the retained phase', async (mode) => {
      const { layer, fetchMock, makeTexture, requestRender } = setup();
      const north = equatorialGroup('always-day-north', 180, 'macro')
        .map((anchor): WorldCloudAnchor => ({ ...anchor, origin: [anchor.origin[0], 1] }));
      const south = equatorialGroup('always-day-south', 180, 'macro')
        .map((anchor): WorldCloudAnchor => ({ ...anchor, origin: [anchor.origin[0], 169] }));
      const candidates = vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockReturnValue([
        ...equatorialGroup('always-day-west', 90, 'macro'), ...equatorialGroup('always-day-east', 270, 'macro'),
        ...north, ...south,
      ]);
      const placements = vi.spyOn(cloudGeometry, 'visibleWorldClouds');
      const frame: MapVisualFrame = { mode, phase01: .25, paused: true, cycleEnabled: false };
      layer.setVisualFrame(frame);
      // A caller mutation must not change the captured preference during asynchronous loading.
      frame.cycleEnabled = true;
      layer.update({ bounds: { minX: 0, maxX: 360, minY: -5, maxY: 175 }, zoom: 1, scale: 4 });
      await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
      const sprites = visibleSprites(layer);
      expect(sprites).toHaveLength(12);
      const dayTint = getMapVisualPreset(mode).clouds.dayTint;
      expect(sprites.every((sprite) => sprite.tint === dayTint)).toBe(true);
      const beforeWind = sprites.map((sprite) => sprite.x);
      layer.animate(.05);
      expect(sprites.every((sprite, index) => sprite.x > beforeWind[index])).toBe(true);
      expect(sprites.every((sprite) => sprite.tint === dayTint)).toBe(true);
      const retained = sprites.map((sprite) => [sprite.x, sprite.y, sprite.scale.x, sprite.scale.y, sprite.alpha, sprite.texture]);
      const candidateCalls = candidates.mock.calls.length;
      const placementCalls = placements.mock.calls.length;
      const renderCalls = requestRender.mock.calls.length;
      for (const phase01 of [0, .25, .5, .75]) {
        layer.setVisualFrame({ mode, phase01, paused: true, cycleEnabled: false });
        expect(sprites.every((sprite) => sprite.tint === dayTint)).toBe(true);
      }
      // Both changes below affect only the preference, including while the clock is paused.
      layer.setVisualFrame({ ...frame, cycleEnabled: false });
      layer.setVisualFrame(frame);
      expect(sprites.every((sprite) => sprite.tint === expectedTint(frame, sprite))).toBe(true);
      expect(sprites.some((sprite) => sprite.tint !== dayTint)).toBe(true);
      expect(sprites.some((sprite) => sprite.tint === dayTint)).toBe(true);
      layer.setVisualFrame({ ...frame, cycleEnabled: false });
      expect(sprites.every((sprite) => sprite.tint === dayTint)).toBe(true);
      expect(sprites.map((sprite) => [sprite.x, sprite.y, sprite.scale.x, sprite.scale.y, sprite.alpha, sprite.texture])).toEqual(retained);
      expect(visibleSprites(layer)).toEqual(sprites);
      expect(candidates).toHaveBeenCalledTimes(candidateCalls);
      expect(placements).toHaveBeenCalledTimes(placementCalls);
      expect(requestRender).toHaveBeenCalledTimes(renderCalls);
      expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
      expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount);
      expect(layer.diagnostics().allocated).toBeLessThanOrEqual(maximumVisibleWorldClouds);
    });

  it('treats omitted and true cycle flags as the same cached frame while repainting actual toggles', async () => {
    const { layer, requestRender } = setup();
    vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockReturnValue(equatorialGroup('cycle-preference', 180));
    layer.update({ bounds: { minX: 179, maxX: 181, minY: 84, maxY: 86 }, zoom: 192, scale: 768 });
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    const lighting = vi.spyOn(visualLighting, 'sampleMapVisualLighting');
    const frame: MapVisualFrame = { mode: 'atlas-vivo', phase01: 0, paused: true };
    layer.setVisualFrame(frame);
    const tintCalls = lighting.mock.calls.length;
    const renderCalls = requestRender.mock.calls.length;
    expect(tintCalls).toBe(visibleSprites(layer).length);
    for (let repeat = 0; repeat < 10; repeat++) {
      layer.setVisualFrame({ ...frame, cycleEnabled: true });
      layer.setVisualFrame(frame);
    }
    expect(lighting).toHaveBeenCalledTimes(tintCalls);
    layer.setVisualFrame({ ...frame, cycleEnabled: false });
    expect(lighting).toHaveBeenCalledTimes(tintCalls * 2);
    for (let repeat = 0; repeat < 10; repeat++) layer.setVisualFrame({ ...frame, cycleEnabled: false });
    expect(lighting).toHaveBeenCalledTimes(tintCalls * 2);
    layer.setVisualFrame(frame);
    expect(lighting).toHaveBeenCalledTimes(tintCalls * 3);
    expect(visibleSprites(layer).every((sprite) => sprite.tint === expectedTint(frame, sprite))).toBe(true);
    expect(requestRender).toHaveBeenCalledTimes(renderCalls);
  });

  it('passes smoothly through the geographic penumbra instead of switching clouds at a threshold', async () => {
    const { layer } = setup();
    const candidates = vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockReturnValue(equatorialGroup('penumbra', 180));
    layer.update({ bounds: { minX: 179, maxX: 181, minY: 84, maxY: 86 }, zoom: 192, scale: 768 });
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    const sprite = visibleSprites(layer)[0];
    const samples: number[] = [];
    for (let step = 0; step <= 100; step++) {
      layer.setVisualFrame({ mode: 'atlas-vivo', phase01: .23 + step * .0004, paused: false });
      samples.push(sprite.tint);
    }
    expect(new Set(samples).size).toBeGreaterThan(30);
    expect(Math.max(...samples.slice(1).map((tint, index) => colorStep(tint, samples[index])))).toBeLessThanOrEqual(8);
    expect(candidates).toHaveBeenCalledTimes(1);
  });

  it('updates only materials and ignores identical snapshots without scheduling or rebuilding a paused render', async () => {
    const { layer, requestRender, fetchMock, makeTexture } = setup();
    const candidates = vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockReturnValue(equatorialGroup('idempotent-frame', 180));
    const placements = vi.spyOn(cloudGeometry, 'visibleWorldClouds');
    layer.update({ bounds: { minX: 179, maxX: 181, minY: 84, maxY: 86 }, zoom: 192, scale: 768 });
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    const lighting = vi.spyOn(visualLighting, 'sampleMapVisualLighting');
    const frame: MapVisualFrame = { mode: 'atlas-vivo', phase01: .25, paused: true };
    const rendersBefore = requestRender.mock.calls.length;
    const candidatesBefore = candidates.mock.calls.length;
    const placementsBefore = placements.mock.calls.length;
    layer.setVisualFrame(frame);
    const tintCalls = lighting.mock.calls.length;
    expect(tintCalls).toBe(visibleSprites(layer).length);
    expect(requestRender).toHaveBeenCalledTimes(rendersBefore);
    for (let repeat = 0; repeat < 20; repeat++) layer.setVisualFrame({ ...frame });
    expect(lighting).toHaveBeenCalledTimes(tintCalls);
    expect(requestRender).toHaveBeenCalledTimes(rendersBefore);
    expect(candidates).toHaveBeenCalledTimes(candidatesBefore);
    layer.setVisualFrame({ ...frame, phase01: .26 });
    expect(requestRender).toHaveBeenCalledTimes(rendersBefore);
    expect(lighting).toHaveBeenCalledTimes(tintCalls * 2);
    expect(candidates).toHaveBeenCalledTimes(candidatesBefore);
    expect(placements).toHaveBeenCalledTimes(placementsBefore);
    expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
    expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount);
  });

  it('samples current advected positions while a paused visual phase leaves the existing eastward wind running', async () => {
    const { layer, fetchMock } = setup();
    const moving = equatorialGroup('moving-through-dawn', 170).map((anchor) => ({ ...anchor, windSpeed: 80 }));
    vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockReturnValue(moving);
    const frame: MapVisualFrame = { mode: 'atlas-vivo', phase01: .25, paused: true };
    layer.setVisualFrame(frame);
    layer.update({ bounds: { minX: 160, maxX: 200, minY: 84, maxY: 86 }, zoom: 192, scale: 768 });
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    const sprite = visibleSprites(layer)[0];
    const nightTint = sprite.tint;
    expect(sprite.x).toBe(170);
    for (let tick = 0; tick < 5; tick++) layer.animate(.05);
    expect(sprite.x).toBeCloseTo(190);
    expect(sprite.tint).toBe(expectedTint(frame, sprite));
    expect(sprite.tint).not.toBe(nightTint);
    expect(sprite.y).toBe(85);
    layer.setVisualFrame({ ...frame, paused: false });
    expect(sprite.x).toBeCloseTo(190);
    layer.animate(.05);
    expect(sprite.x).toBeCloseTo(194);
    const resumedFrame: MapVisualFrame = { ...frame, phase01: .75, paused: true };
    layer.setVisualFrame(resumedFrame); layer.animate(.05);
    expect(sprite.x).toBeCloseTo(198);
    expect(sprite.tint).toBe(expectedTint(resumedFrame, sprite));
    expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
  });

  it('resets tint when pooled sprites change geographic groups and preserves lighting through zoom and phase pause', async () => {
    const { layer, fetchMock, makeTexture } = setup();
    vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockReturnValue([
      ...equatorialGroup('pooled-night', 90, 'macro'), ...equatorialGroup('pooled-day', 270, 'macro'),
    ]);
    const frame: MapVisualFrame = { mode: 'atlas-vivo', phase01: .25, paused: true };
    layer.setVisualFrame(frame);
    const nightView = { bounds: { minX: 80, maxX: 100, minY: 80, maxY: 90 }, zoom: 1, scale: 4 };
    const dayView = { ...nightView, bounds: { ...nightView.bounds, minX: 260, maxX: 280 } };
    layer.update(nightView);
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    const pool = visibleSprites(layer);
    expect(pool).toHaveLength(3);
    const nightTint = pool[0].tint;
    layer.update(dayView);
    expect(visibleSprites(layer)).toEqual(pool);
    expect(pool.every((sprite) => sprite.tint === expectedTint(frame, sprite))).toBe(true);
    expect(pool[0].tint).not.toBe(nightTint);
    const dayTint = pool[0].tint;
    layer.update({ ...dayView, zoom: 2, scale: 8 });
    layer.setVisualFrame({ ...frame, paused: false });
    expect(pool[0].tint).toBe(dayTint);
    layer.update(nightView);
    expect(visibleSprites(layer)).toEqual(pool);
    expect(pool[0].tint).toBe(nightTint);
    expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
    expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount);
  });

  it('captures a frame by value before loading and ignores later frame updates after disposal', async () => {
    const { layer, requestRender, fetchMock, makeTexture } = setup();
    vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockReturnValue(equatorialGroup('captured-frame', 180));
    const frame: MapVisualFrame = { mode: 'atlas-vivo', phase01: 0, paused: true };
    const captured = { ...frame };
    layer.setVisualFrame(frame);
    frame.mode = 'operacoes'; frame.phase01 = .5; frame.paused = false;
    layer.update({ bounds: { minX: 179, maxX: 181, minY: 84, maxY: 86 }, zoom: 192, scale: 768 });
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    layer.animate(0);
    expect(visibleSprites(layer).every((sprite) => sprite.tint === expectedTint(captured, sprite))).toBe(true);
    const renderCalls = requestRender.mock.calls.length;
    layer.destroy(); layer.setVisualFrame(frame);
    expect(requestRender).toHaveBeenCalledTimes(renderCalls);
    expect(layer.diagnostics()).toMatchObject({ visible: 0, allocated: 0, stylesReady: 0 });
    expect(bitmaps.every((image) => image.close.mock.calls.length === 1)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
    expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount);
  });

  it('never requests, decodes, textures or renders the archived compact style, even from stale candidates', async () => {
    const { layer, fetchMock, makeTexture } = setup();
    const removed = worldCloudStyles.find((style) => style.id === 'compact-cumulus')!;
    expect(activeWorldCloudStyles).toHaveLength(3);
    expect(readWorldCloudStyleIndex(metadata)).toHaveLength(4);
    const legacy = fixtureGroup('archived-compact', 132).map((anchor): WorldCloudAnchor => ({
      ...anchor, style: 'compact-cumulus', height: anchor.width * removed.height / removed.width,
    }));
    const current = fixtureGroup('active-bank', 133);
    vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockReturnValue([...legacy, ...current]);
    const placements = vi.spyOn(cloudGeometry, 'visibleWorldClouds');
    layer.update(view);
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    for (let tick = 0; tick < 90; tick++) layer.animate(1 / 30);
    layer.update({ ...view, bounds: { ...view.bounds, minX: 131, maxX: 139 } });
    expect(fetchMock.mock.calls.every(([url]) => !url.endsWith('compact-cumulus.png'))).toBe(true);
    expect(bitmaps).toHaveLength(activeStyleCount);
    expect(bitmaps.every(({ bitmap: image }) => image.width !== removed.width || image.height !== removed.height)).toBe(true);
    expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount);
    expect(layer.diagnostics().visibleStyles).not.toContain(removed.id);
    expect(layer.diagnostics().visible).toBe(current.length);
    expect(placements.mock.calls.every(([anchors]) => anchors.every((anchor) => anchor.style !== removed.id))).toBe(true);
    expect(visibleSprites(layer).every((sprite) => sprite.texture.width !== removed.width
      || sprite.texture.height !== removed.height)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
  });

  it('preserves alternating horizontal mirrors through ticks, pans and regenerated candidates while all sprites move east', async () => {
    const { layer, fetchMock, makeTexture } = setup();
    const groups = new Map<string, WorldCloudAnchor[]>();
    for (const anchor of cloudGeometry.worldCloudCandidates(view.bounds, view.zoom)) {
      const members = groups.get(anchor.groupId) ?? [];
      members.push(anchor); groups.set(anchor.groupId, members);
    }
    const group = [...groups.values()].find((members) => members.length === 5 && members.every((anchor) =>
      anchor.origin[0] - anchor.width / 2 > 132 && anchor.origin[0] + anchor.width / 2 < 136
      && anchor.origin[1] - anchor.height / 2 > 106 && anchor.origin[1] + anchor.height / 2 < 112))!;
    expect(group).toBeDefined();
    const expectedMirrors = group.map((_, index) => group[0].flipX * (index % 2 === 0 ? 1 : -1));
    const candidates = vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockImplementation(() => group.map((anchor): WorldCloudAnchor => ({
      ...anchor, origin: [anchor.origin[0], anchor.origin[1]],
    })));
    layer.update(view);
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    const initial = visibleSprites(layer).map((sprite) => ({ sprite, x: sprite.x, y: sprite.y }));
    expect(initial).toHaveLength(5);
    expect(initial.map(({ sprite }) => Math.sign(sprite.scale.x))).toEqual(expectedMirrors);
    expect(new Set(expectedMirrors).size).toBe(2);
    for (let tick = 0; tick < 90; tick++) layer.animate(1 / 30);
    layer.update({ ...view, bounds: { ...view.bounds, minX: 131, maxX: 139 } });
    expect(candidates).toHaveBeenCalledTimes(2);
    const callsBeforeCrossing = candidates.mock.calls.length;
    let ticks = 0;
    while (candidates.mock.calls.length === callsBeforeCrossing && ticks < 2400) {
      layer.animate(.05); ticks++;
    }
    expect(candidates.mock.calls.length).toBeGreaterThan(callsBeforeCrossing);
    expect(visibleSprites(layer)).toEqual(initial.map(({ sprite }) => sprite));
    expect(visibleSprites(layer).map((sprite) => Math.sign(sprite.scale.x))).toEqual(expectedMirrors);
    for (const { sprite, x, y } of initial) {
      expect(sprite.x).toBeGreaterThan(x);
      expect(sprite.y).toBe(y);
      expect(sprite.scale.y).toBeGreaterThan(0);
      expect(Math.abs(sprite.scale.x)).toBeCloseTo(sprite.scale.y);
    }
    expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
    expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount);
  });

  it('caches source cells across stationary ticks and nearby pans but refreshes for a new field query', async () => {
    const { layer, fetchMock, makeTexture } = setup();
    const candidates = vi.spyOn(cloudGeometry, 'worldCloudCandidates');
    const placements = vi.spyOn(cloudGeometry, 'visibleWorldClouds');
    layer.update(view);
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    expect(candidates).toHaveBeenCalledTimes(1);
    const callsBeforeAnimation = placements.mock.calls.length;
    for (let tick = 0; tick < 90; tick++) layer.animate(1 / 30);
    expect(candidates).toHaveBeenCalledTimes(1);
    expect(placements.mock.calls.length).toBe(callsBeforeAnimation + 90);
    const elapsed = placements.mock.calls.at(-1)![3];
    expect(elapsed).toBeCloseTo(3);

    const nearbyBounds = { ...view.bounds, minX: view.bounds.minX + .001, maxX: view.bounds.maxX + .001 };
    expect(cloudGeometry.worldCloudCandidateKey(nearbyBounds, view.zoom, undefined, elapsed))
      .toBe(cloudGeometry.worldCloudCandidateKey(view.bounds, view.zoom, undefined, elapsed));
    layer.update({ ...view, bounds: nearbyBounds });
    expect(candidates).toHaveBeenCalledTimes(1);
    expect(placements.mock.calls.at(-1)![1]).toBe(nearbyBounds);
    expect(placements.mock.calls.at(-1)![3]).toBe(elapsed);

    layer.update({ ...view, bounds: { ...view.bounds, minX: 131, maxX: 139 } });
    expect(candidates).toHaveBeenCalledTimes(2);
    layer.update({ ...view, zoom: 16, scale: 64 });
    expect(candidates).toHaveBeenCalledTimes(3);
    expect(candidates.mock.calls.at(-1)![1]).toBe(16);
    expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
    expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount);
  });

  it('regenerates the single cached list when wind carries the source query across a cell boundary', async () => {
    const { layer, fetchMock, makeTexture } = setup();
    const candidates = vi.spyOn(cloudGeometry, 'worldCloudCandidates');
    const temporalView = { ...view, bounds: { minX: 133, maxX: 134.5356, minY: 108, maxY: 109 } };
    const initialKey = cloudGeometry.worldCloudCandidateKey(temporalView.bounds, temporalView.zoom);
    let crossingTick = 1;
    while (crossingTick < 2400 && cloudGeometry.worldCloudCandidateKey(temporalView.bounds,
      temporalView.zoom, undefined, crossingTick * .05) === initialKey) crossingTick++;
    expect(crossingTick).toBeLessThan(2400);
    layer.update(temporalView);
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    expect(candidates).toHaveBeenCalledTimes(1);
    for (let tick = 1; tick < crossingTick; tick++) layer.animate(.05);
    expect(candidates).toHaveBeenCalledTimes(1);
    layer.animate(.05);
    expect(candidates).toHaveBeenCalledTimes(2);
    expect(candidates.mock.calls.at(-1)![3]).toBeCloseTo(crossingTick * .05);
    expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
    expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount);
  });

  it('aborts every request and releases each shared texture and bitmap exactly once', async () => {
    const { layer, makeTexture, signals } = setup();
    layer.update(view);
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    const textures = makeTexture.mock.results.map((result) => result.value as Texture);
    const destroys = textures.map((texture) => vi.spyOn(texture, 'destroy'));
    layer.destroy(); layer.destroy();
    expect(signals).toHaveLength(assetRequestCount);
    expect(signals.every((signal) => signal?.aborted)).toBe(true);
    expect(destroys.every((destroy) => destroy.mock.calls.length === 1)).toBe(true);
    expect(textures.every((texture) => texture.source === null || texture.destroyed)).toBe(true);
    expect(bitmaps).toHaveLength(activeStyleCount);
    expect(bitmaps.every((image) => image.close.mock.calls.length === 1)).toBe(true);
    expect(layer.diagnostics()).toMatchObject({ visible: 0, allocated: 0, stylesReady: 0 });
  });

  it('keeps the visible edge of a group and restores its other members after the viewport returns', async () => {
    const { layer } = setup();
    const group = fixtureGroup('edge-group', 132);
    vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockReturnValue(group);
    layer.update({ ...view, bounds: { minX: 131.98, maxX: 132.02, minY: 107.99, maxY: 108.01 } });
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    const sprites = visibleSprites(layer);
    expect(sprites).toHaveLength(1);
    expect(layer.diagnostics().groupsVisible).toBe(1);
    expect(sprites[0].x).toBe(group[0].origin[0]);
    layer.update({ ...view, bounds: { minX: 138, maxX: 139, minY: 107, maxY: 109 } });
    expect(layer.diagnostics()).toMatchObject({ visible: 0, groupsVisible: 0 });
    layer.update(view);
    expect(visibleSprites(layer)).toHaveLength(group.length);
    expect(visibleSprites(layer)).toContain(sprites[0]);
  });

  it('spends one physical budget across homogeneous groups and restores them after a pan', async () => {
    const { layer, fetchMock, makeTexture } = setup();
    const groups = Array.from({ length: 6 }, (_, index) => fixtureGroup(`budget-${index}`,
      131 + index * .5, index % activeStyleCount, 5, index));
    vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockReturnValue(groups.flat());
    layer.update(view);
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    // The four spare slots cannot buy a partial fifth group of five pieces.
    expect(layer.diagnostics()).toMatchObject({ visible: 20, allocated: 20, groupsVisible: 4 });
    const initial = visibleSprites(layer);
    for (const group of groups) {
      const members = initial.filter((sprite) => group.some((anchor) => anchor.origin[0] === sprite.x));
      expect([0, group.length]).toContain(members.length);
      if (members.length) expect(new Set(members.map((sprite) => sprite.texture)).size).toBe(1);
    }
    layer.update({ ...view, bounds: { minX: 132.9, maxX: 133.6, minY: 107.9, maxY: 108.1 } });
    expect(layer.diagnostics().allocated).toBeLessThanOrEqual(maximumVisibleWorldClouds);
    layer.update(view);
    expect(visibleSprites(layer)).toHaveLength(20);
    expect(layer.container.children.every((sprite) => initial.includes(sprite as Sprite))).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(assetRequestCount);
    expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount);
  });

  it('allocates visible seam copies of one group within the same shared style and physical budget', async () => {
    const { layer } = setup();
    const group = fixtureGroup('seam-group', 359.86);
    vi.spyOn(cloudGeometry, 'worldCloudCandidates').mockReturnValue(group);
    const frame: MapVisualFrame = { mode: 'atlas-vivo', phase01: .25, paused: true };
    layer.setVisualFrame(frame);
    layer.update({ ...view, bounds: { minX: 0, maxX: 360, minY: 107, maxY: 109 } });
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount));
    const sprites = visibleSprites(layer);
    expect(sprites).toHaveLength(4);
    expect(layer.diagnostics().groupsVisible).toBe(1);
    expect(new Set(sprites.map((sprite) => sprite.texture)).size).toBe(1);
    expect(sprites.filter((sprite) => sprite.x < 1)).toHaveLength(1);
    expect(sprites.filter((sprite) => sprite.x > 359)).toHaveLength(3);
    const seamPair = sprites.filter((sprite) => Math.abs(sprite.x - group[2].origin[0]) < 1e-8
      || Math.abs(sprite.x - (group[2].origin[0] - 360)) < 1e-8);
    expect(seamPair).toHaveLength(2);
    expect(seamPair[0].tint).toBe(seamPair[1].tint);
    layer.animate(1 / 30);
    expect(visibleSprites(layer)).toEqual(sprites);
    expect(seamPair[0].tint).toBe(seamPair[1].tint);
    expect(sprites.every((sprite) => sprite.tint === expectedTint(frame, sprite))).toBe(true);
  });

  it('closes decoding results arriving after disposal without creating textures or sprites', async () => {
    const { layer, decode, makeTexture, requestRender } = setup();
    const pending: { asset: WorldCloudStyleAsset; resolve: (value: ImageBitmap) => void }[] = [];
    decode.mockImplementation(async (blob: Blob) => {
      const asset = JSON.parse(await blob.text()) as WorldCloudStyleAsset;
      return new Promise<ImageBitmap>((resolve) => pending.push({ asset, resolve }));
    });
    layer.update(view);
    await vi.waitFor(() => expect(pending).toHaveLength(activeStyleCount));
    layer.destroy();
    for (const job of pending) job.resolve(bitmap(job.asset.width, job.asset.height));
    await vi.waitFor(() => expect(bitmaps.every((image) => image.close.mock.calls.length === 1)).toBe(true));
    expect(makeTexture).not.toHaveBeenCalled();
    expect(requestRender).not.toHaveBeenCalled();
    expect(layer.diagnostics()).toMatchObject({ visible: 0, allocated: 0, stylesReady: 0 });
  });

  it('rejects a mismatched bitmap while keeping the other styles usable', async () => {
    const { layer, decode, makeTexture } = setup();
    decode.mockImplementation(async (blob: Blob) => {
      const asset = JSON.parse(await blob.text()) as WorldCloudStyleAsset;
      return bitmap(asset.width + (asset.id === activeWorldCloudStyles[0].id ? 1 : 0), asset.height);
    });
    layer.update(view);
    await vi.waitFor(() => expect(layer.diagnostics().stylesReady).toBe(activeStyleCount - 1));
    expect(makeTexture).toHaveBeenCalledTimes(activeStyleCount - 1);
    expect(layer.diagnostics().visible).toBeGreaterThan(0);
    expect(layer.diagnostics().visibleStyles).not.toContain(activeWorldCloudStyles[0].id);
    const rejected = bitmaps.find((image) => image.bitmap.width === activeWorldCloudStyles[0].width + 1)!;
    expect(rejected.close).toHaveBeenCalledTimes(1);
  });
});
