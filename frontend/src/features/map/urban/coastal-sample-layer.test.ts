import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Container, Graphics, Sprite, Texture, TextureSource } from 'pixi.js';
import { geographicBounds, intersects, pointInRing, prepareMap, project, readMap } from '../geography/map-geometry';
import type { Coordinate, PreparedMap } from '../geography/map-geometry';
import { CoastalSampleLayer } from './coastal-sample-layer';
import { miniatureKinds } from '../geography/pixel-world-geometry';
import type { StreetLightSegment } from '../lighting/city-street-light-geometry';

interface Piece { kind: string; point: Coordinate; width: number; rotation?: number; tint?: number; port?: boolean }
interface GroundSnapshot {
  ground: Container; landMask: Graphics; pieces: Piece[]; waterTiles: [];
  textures: Texture[]; insideLand: (point: Coordinate) => boolean;
  nightStreets?: StreetLightSegment[];
}
interface SeededLayer {
  built: boolean; artBuilt: boolean; map: PreparedMap; pieces: Piece[];
  insideLand: (point: Coordinate) => boolean; objects: Container; ships: { sprite: Sprite }[];
  puffs: Container[]; ground: Container; landMask: Graphics; generatedTextures: Texture[];
  nightStreets: StreetLightSegment[];
  buildGround: (land: PreparedMap, isWater?: (point: Coordinate) => boolean,
    physicalWater?: PreparedMap) => Generator<void, GroundSnapshot | undefined>;
}
const land: PreparedMap = { features: [], buckets: new Map() };
const regions: PreparedMap = { features: [], buckets: new Map() };
const origin = project([-46.328496, -23.961836]);
const whole = geographicBounds([-48, -25.3, -44.7, -22.3]);
const close = { minX: origin[0], minY: origin[1], maxX: origin[0] + 1, maxY: origin[1] + 1 };
const layers: CoastalSampleLayer[] = [];
const textures: Texture[] = [];

function view(bounds = close, zoom = 192) { return { bounds, zoom, scale: 1000, land, regions, selected: 'BRA' }; }
function piece(x: number, y: number, rotation = 0): Piece {
  return { kind: 'towers', point: [origin[0] + x, origin[1] + y], width: .02, rotation };
}
function makeTexture(anchor = { x: .2, y: .95 }): Texture {
  const texture = new Texture({ source: new TextureSource({ width: 100, height: 400 }), defaultAnchor: anchor });
  textures.push(texture); return texture;
}
function setup(pieces: Piece[] = [], requestRender: () => void = () => {}) {
  // The fallback only needs a filled 4x4 canvas. All geometry below uses real Pixi objects.
  const fallback = makeTexture();
  vi.spyOn(Texture, 'from').mockImplementation((source) => {
    const canvas = source as { width: number; height: number };
    const texture = new Texture({ source: new TextureSource({ width: canvas.width, height: canvas.height }) });
    textures.push(texture); return texture;
  }).mockReturnValueOnce(fallback);
  const layer = new CoastalSampleLayer(requestRender); layers.push(layer);
  const state = layer as unknown as SeededLayer;
  Object.assign(state, { built: true, map: land, pieces, insideLand: () => false });
  const atlas = Object.fromEntries(miniatureKinds.map((kind) => [kind, makeTexture()]));
  layer.setTextures(atlas);
  return { layer, state, atlas };
}
function staticSprites(state: SeededLayer, shipTexture: Texture): Sprite[] {
  return state.objects.children.filter((child): child is Sprite => child instanceof Sprite && child.texture !== shipTexture);
}
function show(layer: CoastalSampleLayer, next: Parameters<CoastalSampleLayer['update']>[0] = view()) {
  layer.update(next); layer.advanceTransition(.22);
}
function snapshot(pieces: Piece[] = []): GroundSnapshot {
  const ground = new Container(); const landMask = new Graphics(); ground.addChild(landMask);
  return { ground, landMask, pieces, waterTiles: [], textures: [], insideLand: () => false };
}
const signature = (sprites: Sprite[]) => sprites.map((sprite) => [sprite.x, sprite.y, sprite.width, sprite.height, sprite.rotation, sprite.tint]);

beforeEach(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ fillRect() {},
    createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    putImageData() {},
  }) }) });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
});
afterEach(() => {
  layers.splice(0).forEach((layer) => layer.destroy());
  textures.splice(0).forEach((texture) => { if (!texture.destroyed) texture.destroy(true); });
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

describe('coastal transition resources', () => {
  it('emits street runs from the ready coastal scene only, respecting its focus and reveal', () => {
    const { layer, state } = setup();
    state.nightStreets = [
      { id: 'drawn-coastal-road', a: [origin[0] + .2, origin[1] + .2],
        b: [origin[0] + .22, origin[1] + .2], width: .001, opacity: 1, priority: 1 },
      { id: 'outside-focus', a: [origin[0] + 1.2, origin[1] + 1.2],
        b: [origin[0] + 1.22, origin[1] + 1.2], width: .001, opacity: 1, priority: 1 },
    ];
    expect(layer.visibleNightStreets()).toEqual([]);
    show(layer);
    expect(layer.visibleNightStreets().map((segment) => segment.id)).toEqual(['drawn-coastal-road']);
    layer.container.alpha = .4; expect(layer.visibleNightStreets()[0].opacity).toBeCloseTo(.4);
    layer.container.visible = false; expect(layer.visibleNightStreets()).toEqual([]);
    show(layer); expect(layer.visibleNightStreets()[0].opacity).toBe(1);
    layer.update(view(close, 80)); expect(layer.visibleNightStreets()).toEqual([]);
  });

  it('exposes only allocated facade/quay anchors, with scene/focus opacity and no tree or boat lights', () => {
    const pieces: Piece[] = [
      { ...piece(.2, .2), kind: 'houses' }, piece(.3, .2),
      { ...piece(.4, .2), kind: 'industry', port: true },
      { ...piece(.5, .2), kind: 'tree' }, piece(1.2, 1.2),
    ];
    const { layer } = setup(pieces);
    show(layer);
    const original = layer.visibleNightLights();
    expect(original).toHaveLength(8);
    expect(original.filter((anchor) => anchor.kind === 'port')).toHaveLength(2);
    expect(original.every((anchor) => anchor.opacity === 1 && !anchor.id.includes('tree') && !anchor.id.includes('ship'))).toBe(true);
    layer.container.alpha = .3;
    expect(layer.visibleNightLights().map((anchor) => anchor.opacity)).toEqual(Array(8).fill(.3));
    layer.container.visible = false; expect(layer.visibleNightLights()).toEqual([]);
    show(layer); expect(layer.visibleNightLights()[0]).toBe(original[0]);
    show(layer, view({ minX: origin[0] + .7, minY: origin[1], maxX: origin[0] + .8, maxY: origin[1] + .3 }));
    expect(layer.visibleNightLights()).toEqual([]);
    show(layer); expect(layer.visibleNightLights().map((anchor) => anchor.point)).toEqual(original.map((anchor) => anchor.point));
    layer.update(view(close, 80)); expect(layer.visibleNightLights()).toEqual([]);
  });

  it('does not publish lights from a hidden focus edge or unprepared coast', () => {
    const { layer, state } = setup([piece(.2, .2), piece(0, .2)]);
    show(layer); expect(layer.visibleNightLights().length).toBeGreaterThan(0);
    state.built = false; layer.update(view());
    expect(layer.visibleNightLights()).toEqual([]);
  });

  it('does not prepare Santos, request water or allocate art at zoom 64–96 or outside its extent', () => {
    const { layer, state } = setup([piece(.5, .5)]);
    state.built = false;
    const build = vi.spyOn(state, 'buildGround');
    for (const zoom of [64, 80, 96]) layer.update(view(close, zoom));
    layer.update(view({ minX: 180, minY: 85, maxX: 181, maxY: 86 }));
    layer.setTextures({ towers: makeTexture() });
    expect(build).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(layer.diagnostics()).toMatchObject({ allocated: 0, visible: 0, prepareMilliseconds: 0 });
  });

  it('allocates only intersecting pieces while retaining tall, rotated textures crossing every edge', () => {
    const pieces = [piece(-.005, .5), piece(1.001, .5), piece(.5, -.001), piece(.5, 1.07),
      piece(-.06, .5, Math.PI / 2), piece(-.03, .5), piece(.5, -.02), piece(.5, 1.1)];
    const { layer, state, atlas } = setup(pieces);
    show(layer, view(whole));
    const expected = signature(staticSprites(state, atlas.ship).filter((sprite) => intersects(sprite.getBounds(), close)));
    expect(expected).toHaveLength(5);
    show(layer);
    expect(signature(staticSprites(state, atlas.ship))).toEqual(expected);
    expect(layer.diagnostics().allocated).toBe(5 + 3);
    expect(state.pieces).toBe(pieces);
    expect(state.pieces).toHaveLength(8);
  });

  it('reuses unchanged sprites and restores order, appearance, boats and smoke after pan and exit', () => {
    const pieces = [piece(-.5, -.5), piece(.5, .5), piece(1.1, 1.1)];
    const { layer, state, atlas } = setup(pieces);
    const build = vi.spyOn(state, 'buildGround');
    show(layer, view(whole));
    const complete = signature(staticSprites(state, atlas.ship));
    const boats = state.ships.map(({ sprite }) => sprite);
    const puffs = [...state.puffs];
    show(layer);
    const retained = staticSprites(state, atlas.ship)[0];
    show(layer);
    expect(staticSprites(state, atlas.ship)[0]).toBe(retained);
    const stationaryPositions = boats.map((sprite) => [sprite.x, sprite.y]);
    const stationarySmoke = puffs.map((puff) => [puff.x, puff.y]);
    layer.animate(.04);
    expect(boats.map((sprite) => [sprite.x, sprite.y])).not.toEqual(stationaryPositions);
    expect(puffs.map((puff) => [puff.x, puff.y])).not.toEqual(stationarySmoke);
    const movingPositions = boats.map((sprite) => [sprite.x, sprite.y]);
    layer.update(view(close, 96));
    expect(layer.diagnostics()).toMatchObject({ allocated: 3, visible: 0 });
    expect(layer.animated).toBe(false);
    layer.animate(.05);
    expect(boats.map((sprite) => [sprite.x, sprite.y])).toEqual(movingPositions);
    show(layer, view(whole));
    expect(signature(staticSprites(state, atlas.ship))).toEqual(complete);
    expect(state.objects.children.slice(-3)).toEqual(boats);
    expect(state.ships.map(({ sprite }) => sprite)).toEqual(boats);
    expect(state.puffs).toEqual(puffs);
    expect(state.puffs).toHaveLength(7);
    expect(build).not.toHaveBeenCalled();
    expect(layer.animated).toBe(true);
  });

  it('wakes the existing render clock on a warm return from macro zoom before revealing the cached coast', () => {
    const requestRender = vi.fn();
    const { layer, state } = setup([piece(.5, .5)], requestRender);
    show(layer);
    const cached = state.pieces; const build = vi.spyOn(state, 'buildGround');
    layer.update(view(close, 32));
    requestRender.mockClear();
    // Match the map's order: advance first, then apply the changed view.
    expect(layer.advanceTransition(.05)).toBe(false);
    const center = project([-46.028496, -23.961836]);
    const returned = view({ minX: center[0] - .5, maxX: center[0] + .5,
      minY: center[1] - .5, maxY: center[1] + .5 }, 192);
    layer.update(returned);
    expect(layer.diagnostics()).toMatchObject({ ready: true, preparing: false });
    expect(layer.container.alpha).toBe(0);
    expect(requestRender).toHaveBeenCalledTimes(1);
    expect(layer.advanceTransition(.11)).toBe(true);
    layer.update(returned);
    expect(layer.container.alpha).toBeCloseTo(.5);
    expect(layer.advanceTransition(.11)).toBe(false);
    layer.update(returned);
    expect(layer.container.alpha).toBe(1);
    expect(requestRender).toHaveBeenCalledTimes(1);
    expect(state.pieces).toBe(cached);
    expect(build).not.toHaveBeenCalled();
  });

  it('ignores administrative changes and display-map swaps while retaining a physical ADM0 reference', () => {
    const { layer, state } = setup([piece(.5, .5)]);
    const build = vi.spyOn(state, 'buildGround').mockImplementation(function* () { return snapshot(state.pieces); });
    const otherLand: PreparedMap = { features: [], buckets: new Map() };
    show(layer, { ...view(), land: otherLand, physicalLand: land });
    expect(build).not.toHaveBeenCalled();
    const otherRegions: PreparedMap = { features: [], buckets: new Map() };
    show(layer, { ...view(), land: otherLand, physicalLand: land, regions: otherRegions });
    expect(build).not.toHaveBeenCalled();
    const otherPhysical: PreparedMap = { features: [], buckets: new Map() };
    show(layer, { ...view(), land: otherLand, physicalLand: otherPhysical });
    expect(build).toHaveBeenCalledTimes(1);
    expect(state.map).toBe(otherPhysical);
    show(layer, { ...view(), land, physicalLand: otherPhysical, regions: undefined });
    expect(build).toHaveBeenCalledTimes(1);
    show(layer, { ...view(), land: otherLand, regions: undefined });
    expect(build).toHaveBeenCalledTimes(2);
    show(layer, { ...view(), regions: undefined });
    expect(build).toHaveBeenCalledTimes(3);
  });

  it('releases static sprites and owned resources while preserving borrowed atlas textures', () => {
    const { layer, state, atlas } = setup([piece(.5, .5)]);
    const destroy = vi.spyOn(atlas.towers, 'destroy');
    show(layer);
    const sprite = staticSprites(state, atlas.ship)[0];
    layer.update(view(close, 96));
    expect(sprite.destroyed).toBe(true);
    expect(destroy).not.toHaveBeenCalled();
    show(layer);
    layers.pop()!.destroy();
    expect(destroy).not.toHaveBeenCalled();
    expect(atlas.towers.source.destroyed).toBe(false);
    expect(state.objects.destroyed).toBe(true);
  });

  it('keeps a cold snapshot hidden and commits it only after all cooperative work is complete', () => {
    const { layer, state } = setup([piece(-.5, -.5)]);
    state.built = false;
    const prepared = snapshot([piece(.5, .5)]);
    let clock = 0; vi.spyOn(performance, 'now').mockImplementation(() => clock += 2);
    const progress = vi.fn();
    vi.spyOn(state, 'buildGround').mockImplementation(function* () {
      for (let part = 0; part < 6; part++) { progress(); yield; }
      return prepared;
    });
    layer.update(view());
    expect(progress).not.toHaveBeenCalled();
    expect(layer.diagnostics()).toMatchObject({ ready: false, preparing: true });
    expect(layer.container.visible).toBe(false);
    expect(layer.container.alpha).toBe(0);
    expect(layer.advanceTransition(.05)).toBe(true);
    expect(progress).toHaveBeenCalledTimes(2);
    expect(state.pieces).not.toBe(prepared.pieces);
    expect(state.ground.children).not.toContain(prepared.ground);
    expect(layer.diagnostics()).toMatchObject({ ready: false, prepareSliceMilliseconds: 4 });
    for (let frame = 0; frame < 10 && layer.advanceTransition(.05); frame++) { /* Existing render clock. */ }
    expect(layer.diagnostics()).toMatchObject({ ready: true, preparing: false, maxPrepareSliceMilliseconds: 4 });
    expect(state.pieces).toBe(prepared.pieces);
    expect(state.ground.children).toContain(prepared.ground);
    expect(layer.container.alpha).toBe(1);
    expect(layer.container.visible).toBe(true);
    expect(layer.advanceTransition(.05)).toBe(false);
  });

  it('cancels pending work on exit or disposal without discarding the last complete cached snapshot', () => {
    const { layer, state, atlas } = setup([piece(.5, .5)]);
    show(layer);
    const cachedPieces = state.pieces; const cachedMask = state.landMask;
    const changedPhysical: PreparedMap = { features: [], buckets: new Map() };
    const cleanup = vi.fn();
    let clock = 0; vi.spyOn(performance, 'now').mockImplementation(() => clock += 2);
    const build = vi.spyOn(state, 'buildGround').mockImplementation(function* () {
      try { while (true) yield; } finally { cleanup(); }
    });
    layer.update({ ...view(), physicalLand: changedPhysical });
    layer.advanceTransition(.05);
    expect(layer.container.visible).toBe(false);
    const replacementPhysical: PreparedMap = { features: [], buckets: new Map() };
    layer.update({ ...view(), physicalLand: replacementPhysical });
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(build).toHaveBeenCalledTimes(2);
    layer.advanceTransition(.05);
    layer.update(view(close, 96));
    expect(cleanup).toHaveBeenCalledTimes(2);
    expect(layer.advanceTransition(.05)).toBe(false);
    expect(state.pieces).toBe(cachedPieces);
    expect(state.landMask).toBe(cachedMask);
    expect(cachedMask.destroyed).toBe(false);
    show(layer);
    expect(build).toHaveBeenCalledTimes(2);
    expect(staticSprites(state, atlas.ship)).toHaveLength(1);
    layer.update({ ...view(), physicalLand: changedPhysical });
    layer.advanceTransition(.05);
    layers.pop()!.destroy();
    expect(cleanup).toHaveBeenCalledTimes(3);
    expect(layer.advanceTransition(.05)).toBe(false);
    expect(atlas.towers.destroyed).toBe(false);
  });

  it('yields during real mask preparation and releases staging before any generated texture is published', () => {
    const { layer, state } = setup([piece(.5, .5)]);
    const cachedPieces = state.pieces;
    const draw = { fillRect() {}, setTransform() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill: vi.fn() };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => draw }) });
    vi.stubGlobal('requestAnimationFrame', vi.fn());
    const source = prepareMap(readMap({ type: 'FeatureCollection', features: [{ type: 'Feature',
      properties: { code: 'BRA', name: 'Test Brazil' }, geometry: { type: 'Polygon',
        coordinates: [[[-49, -26], [-44, -26], [-44, -21], [-49, -21], [-49, -26]]] } }] }));
    let clock = 0; vi.spyOn(performance, 'now').mockImplementation(() => clock += 2);
    const destroy = vi.spyOn(Container.prototype, 'destroy');
    layer.update({ ...view(), land: source, regions: undefined });
    expect(layer.advanceTransition(.05)).toBe(true);
    expect(draw.fill).toHaveBeenCalledTimes(1);
    expect(Texture.from).toHaveBeenCalledTimes(1); // Constructor's fallback only.
    expect(state.pieces).toBe(cachedPieces);
    layer.update(view(close, 96));
    expect(destroy).toHaveBeenCalledWith({ children: true, texture: false, textureSource: false });
    expect(layer.diagnostics()).toMatchObject({ ready: false, preparing: false });
    expect(requestAnimationFrame).not.toHaveBeenCalled();
  });

  it('reveals over time and scale and fades through the last eighty screen pixels before activation edges', () => {
    const { layer } = setup();
    layer.update(view(close, 144));
    expect(layer.container.alpha).toBe(0);
    expect(layer.container.visible).toBe(false);
    expect(layer.advanceTransition(.11)).toBe(true);
    expect(layer.container.alpha).toBeCloseTo(.25);
    expect(layer.advanceTransition(.11)).toBe(false);
    expect(layer.container.alpha).toBeCloseTo(.5);
    layer.update(view());
    expect(layer.container.alpha).toBe(1);
    const edge = geographicBounds([-48.2, -25.5, -44.5, -22.1]);
    layer.update(view({ ...close, minX: edge.minX + .04 }));
    expect(layer.container.alpha).toBeCloseTo(.5);
    layer.update(view({ ...close, minX: edge.minX }));
    expect(layer.container.alpha).toBe(0);
    expect(layer.container.visible).toBe(false);
    const focus = geographicBounds([-47.1, -24.6, -45.5, -23.1]);
    layer.update(view({ ...close, minX: focus.maxX - .14, maxX: focus.maxX + .06 }));
    expect(layer.container.alpha).toBeCloseTo(.5);
    layer.update(view(close, 128));
    expect(layer.container.alpha).toBe(0);
    expect(layer.container.visible).toBe(false);
  });

  it('keeps Santos and São Paulo active but leaves Taubaté generic, with a continuous centre-based return', () => {
    const { layer, state } = setup([piece(0, 0)]);
    const build = vi.spyOn(state, 'buildGround');
    const centered = ([x, y]: Coordinate) => view({ minX: x - .4, minY: y - .25, maxX: x + .4, maxY: y + .25 }, 256);
    for (const point of [[-46.33, -23.96], [-46.63, -23.55]] as Coordinate[]) {
      show(layer, centered(project(point)));
      expect(layer.container.alpha).toBe(1);
    }
    const cached = state.pieces; const boats = state.ships.map(({ sprite }) => sprite); const puffs = [...state.puffs];
    const focus = geographicBounds([-47.1, -24.6, -45.5, -23.1]);
    const crossing = (pixels: number) => centered([origin[0], focus.minY + pixels / 1000]);
    const outward: number[] = [];
    for (const pixels of [80, 60, 40, 20, 0, -20]) {
      show(layer, crossing(pixels)); outward.push(layer.container.alpha);
    }
    expect(outward).toEqual([...outward].sort((a, b) => b - a));
    expect(outward[2]).toBeCloseTo(.5);
    expect(outward.slice(-2)).toEqual([0, 0]);
    const taubate = centered(project([-45.555, -23.026]));
    expect(intersects(taubate.bounds, focus)).toBe(true); // Viewport overlap is insufficient.
    show(layer, taubate);
    expect(layer.container.visible).toBe(false);
    expect(layer.container.alpha).toBe(0);
    expect(layer.advanceTransition(.05)).toBe(false);
    const inward: number[] = [];
    for (const pixels of [-20, 0, 20, 40, 60, 80]) {
      show(layer, crossing(pixels)); inward.push(layer.container.alpha);
    }
    expect(inward).toEqual([...inward].sort((a, b) => a - b));
    expect(inward[3]).toBeCloseTo(.5);
    expect(inward.at(-1)).toBe(1);
    show(layer, centered(project([-46.33, -23.96])));
    expect(state.pieces).toBe(cached);
    expect(state.ships.map(({ sprite }) => sprite)).toEqual(boats);
    expect(state.puffs).toEqual(puffs);
    expect(build).not.toHaveBeenCalled();
  });

  it('keys completed and pending snapshots by physical-water identity even without a revision', () => {
    const { layer, state } = setup();
    const waterA: PreparedMap = { features: [], buckets: new Map() };
    const waterB: PreparedMap = { features: [], buckets: new Map() };
    const build = vi.spyOn(state, 'buildGround').mockImplementation(function* () { return snapshot(); });
    const isWater = () => false;
    show(layer, { ...view(), physicalWater: waterA, isWater });
    expect(build).toHaveBeenCalledTimes(1);
    expect(build).toHaveBeenLastCalledWith(land, isWater, waterA);
    show(layer, { ...view(), physicalWater: waterA, isWater: () => false });
    expect(build).toHaveBeenCalledTimes(1);
    show(layer, { ...view(), physicalWater: waterB, isWater });
    expect(build).toHaveBeenCalledTimes(2);
    expect(layer.diagnostics().ready).toBe(true);
    const cleanup = vi.fn();
    let clock = 0; vi.spyOn(performance, 'now').mockImplementation(() => clock += 2);
    build.mockImplementation(function* () { try { while (true) yield; } finally { cleanup(); } });
    layer.update({ ...view(), physicalWater: waterA, isWater });
    layer.advanceTransition(.05);
    expect(layer.container.visible).toBe(false);
    layer.update({ ...view(), physicalWater: waterB, isWater });
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(build).toHaveBeenCalledTimes(3); // The last complete B snapshot remains reusable.
    layer.advanceTransition(.22);
    expect(layer.diagnostics()).toMatchObject({ ready: true, preparing: false });
  });

  it('masks only the artistic focus with a smooth owned alpha texture and replaces only represented cities', () => {
    const { layer, atlas } = setup();
    let pixels: Uint8ClampedArray | undefined;
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ({
      createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: (image: { data: Uint8ClampedArray }) => { pixels = image.data; },
    }) }) });
    // The viewport reaches Taubaté while its centre is still inside the coastal focus.
    const center = project([-46, -23.3]); const scale = 1280 / 1.4;
    show(layer, { ...view({ minX: center[0] - .7, maxX: center[0] + .7,
      minY: center[1] - 720 / scale / 2, maxY: center[1] + 720 / scale / 2 }, 192), scale });
    expect(layer.container.alpha).toBe(1);
    expect(layer.cityReplacementOpacity({ name: 'Taubaté', point: project([-45.555, -23.026]) })).toBe(0);
    expect(layer.replacementOpacity(project([-45.555, -23.026]))).toBe(0);
    expect(layer.cityReplacementOpacity({ name: 'Other city', point: origin })).toBe(0);
    for (const [name, coordinates] of [
      ['Santos', [-46.33, -23.96]], ['São Paulo', [-46.63, -23.55]], ['São Vicente', [-46.39, -23.96]],
      ['Praia Grande', [-46.4, -24.01]], ['Guarujá', [-46.26, -23.99]], ['Cubatão', [-46.42, -23.89]],
    ] as [string, Coordinate][]) expect(layer.cityReplacementOpacity({ name, point: project(coordinates) })).toBe(1);
    const focus = geographicBounds([-47.1, -24.6, -45.5, -23.1]);
    expect(layer.replacementOpacity([origin[0], focus.minY])).toBe(0);
    expect(layer.replacementOpacity([origin[0], focus.minY + .06])).toBeCloseTo(.5);
    expect(layer.replacementOpacity([origin[0], focus.minY + .12])).toBe(1);
    const mask = layer.container.mask as Sprite;
    expect(mask).toBeInstanceOf(Sprite);
    expect((layer.container as unknown as { _maskOptions: { channel: string } })._maskOptions.channel).toBe('alpha');
    expect([mask.x, mask.y, mask.width, mask.height]).toEqual([focus.minX, focus.minY,
      focus.maxX - focus.minX, focus.maxY - focus.minY]);
    expect(mask.texture.source.scaleMode).toBe('linear');
    const alpha = (x: number, y: number) => pixels![(y * 256 + x) * 4 + 3];
    expect([alpha(0, 128), alpha(128, 0), alpha(255, 128), alpha(128, 255), alpha(128, 128)])
      .toEqual([0, 0, 0, 0, 255]);
    expect(alpha(10, 128)).toBeGreaterThan(0);
    expect(alpha(10, 128)).toBeLessThan(255);
    const texture = mask.texture; const destroy = vi.spyOn(texture, 'destroy');
    layers.pop()!.destroy();
    expect(destroy).toHaveBeenCalledExactlyOnceWith(true);
    expect(atlas.towers.destroyed).toBe(false);
    expect(layer.cityReplacementOpacity({ name: 'Santos', point: origin })).toBe(0);
  });

  it('rasterizes physical lakes with island holes and avoids per-pixel physical-water callbacks', () => {
    const { layer, state } = setup();
    const extent = geographicBounds([-48.2, -25.5, -44.5, -22.1]);
    type Fill = { operation: string; rings: number[][] };
    const fills: Fill[] = []; const written: { width: number; height: number; data: Uint8ClampedArray }[] = [];
    vi.stubGlobal('document', { createElement: () => {
      let paths: number[][] = [];
      const canvas = { width: 0, height: 0, getContext: () => ({
        globalCompositeOperation: 'source-over', setTransform() {}, beginPath() { paths = []; },
        moveTo(x: number, y: number) { paths.push([x, y]); },
        lineTo(x: number, y: number) { paths.at(-1)!.push(x, y); }, closePath() {},
        fill() { fills.push({ operation: this.globalCompositeOperation, rings: paths.map((ring) => [...ring]) }); },
        getImageData: (_x: number, _y: number, width: number, height: number) => {
          const data = new Uint8ClampedArray(width * height * 4);
          // Canvas's even-odd fill and destination-out semantics, without GPU/DOM.
          for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
            const point: Coordinate = [extent.minX + (x + .5) / width * (extent.maxX - extent.minX),
              extent.minY + (y + .5) / height * (extent.maxY - extent.minY)];
            let opaque = false;
            for (const fill of fills) {
              const painted = fill.rings.reduce((parity, ring) => parity !== pointInRing(ring, point), false);
              if (painted) opaque = fill.operation !== 'destination-out';
            }
            if (opaque) data[(y * width + x) * 4 + 3] = 255;
          }
          return { data };
        },
        createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
        putImageData: (image: { data: Uint8ClampedArray }) => written.push({ width: canvas.width, height: canvas.height, data: image.data }),
      }) };
      return canvas;
    } });
    vi.mocked(Texture.from).mockImplementation((source) => {
      const canvas = source as { width: number; height: number };
      const texture = new Texture({ source: new TextureSource({ width: canvas.width, height: canvas.height }) });
      textures.push(texture); return texture;
    });
    const source = prepareMap(readMap({ type: 'FeatureCollection', features: [{ type: 'Feature',
      properties: { code: 'BRA', name: 'Physical Brazil' }, geometry: { type: 'Polygon',
        coordinates: [[[-49, -26], [-44, -26], [-44, -21], [-49, -21], [-49, -26]]] } }] }));
    const physicalWater = prepareMap(readMap({ type: 'FeatureCollection', features: [{ type: 'Feature',
      properties: { code: 'lake', name: 'Physical lake with island' }, geometry: { type: 'Polygon', coordinates: [
        [[-46.8, -24.2], [-46.5, -24.2], [-46.5, -23.8], [-46.8, -23.8], [-46.8, -24.2]],
        [[-46.7, -24.05], [-46.6, -24.05], [-46.6, -23.95], [-46.7, -23.95], [-46.7, -24.05]],
      ] } }] }));
    const isWater = vi.fn(([x, y]: Coordinate) => physicalWater.features[0].polygons.some(({ rings }) =>
      pointInRing(rings[0], [x, y]) && !pointInRing(rings[1], [x, y])));
    layer.update({ ...view(), physicalLand: source, physicalWater, isWater });
    for (let frame = 0; frame < 2000 && layer.advanceTransition(.05); frame++) { /* Existing render clock. */ }
    expect(layer.diagnostics()).toMatchObject({ ready: true, preparing: false });
    expect(fills.map(({ operation }) => operation)).toEqual(['source-over', 'destination-out']);
    expect(fills[1].rings).toEqual(physicalWater.features[0].polygons[0].rings);
    expect(isWater.mock.calls.length).toBeLessThan(100000); // Objects, not ~1M raster pixels.
    const surface = written[1];
    const alphaAt = (point: Coordinate) => {
      const x = Math.floor((point[0] - extent.minX) / (extent.maxX - extent.minX) * surface.width);
      const y = Math.floor((point[1] - extent.minY) / (extent.maxY - extent.minY) * surface.height);
      return surface.data[(y * surface.width + x) * 4 + 3];
    };
    const lake = project([-46.75, -24]); const island = project([-46.65, -24]); const dry = project([-46.4, -24]);
    expect([alphaAt(lake), alphaAt(island), alphaAt(dry)]).toEqual([0, 255, 255]);
    expect([state.insideLand(lake), state.insideLand(island), state.insideLand(dry)]).toEqual([false, true, true]);
    expect(state.pieces.every((piece) => !isWater(piece.point))).toBe(true);
    expect(state.nightStreets.length).toBeGreaterThan(0);
    expect(state.nightStreets.every((segment) => !isWater(segment.a) && !isWater(segment.b)
      && !isWater([(segment.a[0] + segment.b[0]) / 2, (segment.a[1] + segment.b[1]) / 2]))).toBe(true);
    expect(state.nightStreets.every((segment) => Math.hypot(segment.b[0] - segment.a[0], segment.b[1] - segment.a[1]) <= .020001)).toBe(true);
  });

  it('cancels a pending physical-water revision without publishing stale coverage', () => {
    const { layer, state } = setup([piece(.5, .5)]);
    show(layer);
    const cachedPieces = state.pieces; const cleanup = vi.fn();
    let clock = 0; vi.spyOn(performance, 'now').mockImplementation(() => clock += 2);
    const build = vi.spyOn(state, 'buildGround').mockImplementation(function* () {
      try { while (true) yield; } finally { cleanup(); }
    });
    const isWater = () => false;
    layer.update({ ...view(), isWater, waterRevision: 1 });
    layer.advanceTransition(.05);
    layer.update({ ...view(), isWater, waterRevision: 2 });
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(build).toHaveBeenCalledTimes(2);
    layer.advanceTransition(.05);
    layer.update({ ...view(), isWater: () => false, waterRevision: 2 });
    expect(build).toHaveBeenCalledTimes(2);
    expect(layer.container.visible).toBe(false);
    expect(state.pieces).toBe(cachedPieces);
    layer.update(view(close, 96));
    expect(cleanup).toHaveBeenCalledTimes(2);
    show(layer);
    expect(layer.diagnostics().ready).toBe(true);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('preserves a physical estuary despite filled administrative geometry and applies a separate vector-water veto', () => {
    const { layer, state } = setup();
    const written: { width: number; height: number; data: Uint8ClampedArray }[] = [];
    const extent = geographicBounds([-48.2, -25.5, -44.5, -22.1]);
    const estuary = geographicBounds([-46.4, -26, -46.2, -23.8]);
    const fills: Coordinate[][] = []; let path: Coordinate[] = [];
    vi.stubGlobal('document', { createElement: () => {
      const canvas = { width: 0, height: 0, getContext: () => ({
        setTransform() {}, beginPath() { path = []; }, moveTo(x: number, y: number) { path.push([x, y]); },
        lineTo(x: number, y: number) { path.push([x, y]); }, closePath() {}, fill() { fills.push([...path]); },
        getImageData: (_x: number, _y: number, width: number, height: number) => {
          // Canvas mock for the fixture's physical estuary. The captured path
          // below independently confirms the physical, rather than UF, input.
          const data = new Uint8ClampedArray(width * height * 4).fill(255);
          for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
            const worldX = extent.minX + (x + .5) / width * (extent.maxX - extent.minX);
            const worldY = extent.minY + (y + .5) / height * (extent.maxY - extent.minY);
            if (worldX > estuary.minX && worldX < estuary.maxX && worldY > estuary.minY) {
              data[(y * width + x) * 4 + 3] = 0;
            }
          }
          return { data };
        },
        createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
        putImageData: (image: { data: Uint8ClampedArray }) => written.push({ width: canvas.width, height: canvas.height, data: image.data }),
      }) };
      return canvas;
    } });
    vi.mocked(Texture.from).mockImplementation((source) => {
      const canvas = source as { width: number; height: number };
      const texture = new Texture({ source: new TextureSource({ width: canvas.width, height: canvas.height }) });
      textures.push(texture); return texture;
    });
    const source = prepareMap(readMap({ type: 'FeatureCollection', features: [{ type: 'Feature',
      properties: { code: 'BRA', name: 'Test Brazil' }, geometry: { type: 'Polygon',
        coordinates: [[[-49, -26], [-44, -26], [-44, -21], [-49, -21], [-49, -26]]] } }] }));
    const physical = prepareMap(readMap({ type: 'FeatureCollection', features: [{ type: 'Feature',
      properties: { code: 'BRA', name: 'Physical Brazil' }, geometry: { type: 'Polygon',
        coordinates: [[[-49, -26], [-46.4, -26], [-46.4, -23.8], [-46.2, -23.8], [-46.2, -26],
          [-44, -26], [-44, -21], [-49, -21], [-49, -26]]] } }] }));
    const administrative = prepareMap(readMap({ type: 'FeatureCollection', features: [{ type: 'Feature',
      properties: { code: 'BRA-SP', countryCode: 'BRA', name: 'Filled administrative region' }, geometry: { type: 'Polygon',
        coordinates: [[[-49, -26], [-44, -26], [-44, -21], [-49, -21], [-49, -26]]] } }] }, 'region'));
    const channelX = origin[0] + .2;
    const isWater = ([x]: Coordinate) => x >= channelX && x < channelX + .04;
    layer.update({ ...view(), land: source, regions: administrative, physicalLand: physical, isWater, waterRevision: 1 });
    for (let frame = 0; frame < 2000 && layer.advanceTransition(.05); frame++) { /* Existing render clock. */ }
    expect(layer.diagnostics()).toMatchObject({ ready: true, preparing: false });
    expect(written).toHaveLength(3); // Shore, land, then the focus alpha mask.
    expect(fills[0]).toContainEqual(project([-46.4, -23.8]));
    expect(fills[0]).toContainEqual(project([-46.2, -23.8]));
    const surface = written[1];
    const column = Math.floor((channelX + .02 - extent.minX) / (extent.maxX - extent.minX) * surface.width);
    const row = Math.floor((origin[1] - extent.minY) / (extent.maxY - extent.minY) * surface.height);
    expect(surface.data[(row * surface.width + column) * 4 + 3]).toBe(0);
    expect(state.insideLand([channelX + .02, origin[1]])).toBe(false);
    expect(isWater(origin)).toBe(false);
    expect(state.insideLand(origin)).toBe(false); // ADM0 estuary is water even though UFs fill it.
    expect(state.insideLand([channelX + .1, origin[1]])).toBe(true);
    const estuaryColumn = Math.floor((origin[0] - extent.minX) / (extent.maxX - extent.minX) * surface.width);
    expect(surface.data[(row * surface.width + estuaryColumn) * 4 + 3]).toBe(0);
    expect(state.map).toBe(physical);
    expect(layer.diagnostics().geography).toBe('Natural-Earth-ADM0');
    expect(state.pieces.length).toBeGreaterThan(0);
    expect(state.pieces.every((piece) => !isWater(piece.point))).toBe(true);
    expect(state.nightStreets.length).toBeGreaterThan(0);
    expect(state.nightStreets.every((segment) => !isWater(segment.a) && !isWater(segment.b))).toBe(true);
    const prepared = state.ground.children[0];
    const landGroup = prepared.children.find((child) => child.mask instanceof Sprite);
    expect(landGroup).toBeDefined();
    expect((landGroup as unknown as { _maskOptions: { channel: string } })._maskOptions.channel).toBe('alpha');
  });
});
