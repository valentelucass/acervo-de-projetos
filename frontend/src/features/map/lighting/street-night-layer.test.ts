import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Mesh, Texture } from 'pixi.js';
import { StreetNightLayer, maximumVisibleStreetLights, streetNightAlphaAt } from './street-night-layer';
import type { StreetNightView } from './street-night-layer';
import type { StreetLightSegment } from './city-street-light-geometry';
import type { MapVisualFrame } from '../presentation/map-visual-types';

const view: StreetNightView = { bounds: { minX: 179, minY: 84, maxX: 181, maxY: 86 }, scale: 1000, zoom: 192 };
const frame = (phase01: number, cycleEnabled = true): MapVisualFrame => ({ mode: 'atlas-vivo', phase01, paused: false, cycleEnabled });
const road = (id = 'road', x = 180): StreetLightSegment => ({ id, a: [x - .1, 85], b: [x + .1, 85], width: .001, opacity: 1, priority: 0 });
const layers: StreetNightLayer[] = [];
function setup() {
  const layer = new StreetNightLayer(); layers.push(layer);
  return { layer, mesh: layer.container.children[0] as Mesh };
}
beforeEach(() => vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) }));
afterEach(() => { layers.splice(0).forEach((layer) => layer.destroy()); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('real street night strokes', () => {
  it('culls complete rotated footprints before its cap and retains a thin stroke crossing the viewport edge', () => {
    const { layer, mesh } = setup();
    const outside = Array.from({ length: 200 }, (_, index) => ({ ...road(`outside:${index}`, 190), priority: -0 + index }));
    const inside = Array.from({ length: 110 }, (_, index) => ({ ...road(`inside:${index}`), priority: index }));
    layer.update([...outside, ...inside], view);
    expect(layer.diagnostics()).toMatchObject({ selected: maximumVisibleStreetLights, meshes: 1, vertices: 384, triangles: 192 });
    expect(mesh.geometry.indexCount).toBe(576);
    const edge: StreetLightSegment = { id: 'edge', a: [178.9997, 84.5], b: [178.9997, 85.5], width: .001, opacity: 1, priority: 0 };
    layer.update([edge], view); expect(layer.diagnostics().selected).toBe(1);
    const diagonal: StreetLightSegment = { ...edge, id: 'diagonal', a: [178, 85.9], b: [179.1, 87] };
    layer.update([diagonal], view); expect(layer.diagnostics().selected).toBe(0); // AABB overlap, actual quad misses corner.
  });

  it('keeps deterministic source identities and geometry when source order changes or duplicate ids appear', () => {
    const { layer, mesh } = setup();
    const a = road('a'); const b = { ...road('b', 180.3), priority: 1 };
    layer.update([b, a, { ...a, a: [180.5, 85] }], view);
    const positions = Array.from(mesh.geometry.getBuffer('aPosition').data);
    const diagnostics = layer.diagnostics();
    layer.update([{ ...a, a: [180.5, 85] }, a, b], view);
    expect(Array.from(mesh.geometry.getBuffer('aPosition').data)).toEqual(positions);
    expect(layer.diagnostics()).toEqual(diagnostics);
  });

  it('applies source opacity exactly once and never adds an independent zoom LOD', () => {
    const { layer, mesh } = setup();
    layer.update([{ ...road(), opacity: .25 }], view);
    expect(mesh.geometry.getBuffer('aUV').data[0]).toBe(.25);
    expect(streetNightAlphaAt(frame(0), [180, 85], .25)).toBeCloseTo(streetNightAlphaAt(frame(0), [180, 85]) * .25, 12);
    layer.update([{ ...road(), opacity: 0 }], view);
    expect(layer.diagnostics().selected).toBe(0); expect(layer.container.visible).toBe(false);
  });

  it('uses the shared 1.5–2.5 pixel solid street footprint without adding a halo', () => {
    const { layer, mesh } = setup();
    for (const [width, expected] of [[.00001, 1.5], [.02, 2.5]]) {
      layer.update([{ ...road(), width }], view);
      const positions = mesh.geometry.getBuffer('aPosition').data;
      expect(Math.abs(positions[1] - positions[7]) * view.scale).toBeCloseTo(expected, 1);
    }
  });

  it('changes only uniforms on the solar tick and pauses without changing the geographic phase', () => {
    const { layer, mesh } = setup(); layer.update([road()], view);
    const geometry = mesh.geometry; const update = vi.spyOn(geometry.getBuffer('aPosition'), 'update');
    const before = layer.diagnostics().geometryUpdates;
    for (let index = 0; index < 120; index++) layer.setVisualFrame(frame(index / 120));
    layer.setVisualFrame(frame(0)); const updates = layer.diagnostics().materialUpdates;
    layer.setVisualFrame({ ...frame(0), paused: true });
    expect(layer.diagnostics().materialUpdates).toBe(updates);
    expect(layer.diagnostics().geometryUpdates).toBe(before); expect(mesh.geometry).toBe(geometry);
    expect(update).not.toHaveBeenCalled();
  });

  it('makes uniform daylight exactly dark for every street and restores the retained night phase', () => {
    const { layer, mesh } = setup(); layer.update([road()], view); layer.setVisualFrame(frame(0));
    expect(layer.diagnostics().visible).toBe(1);
    layer.setVisualFrame(frame(0, false));
    expect(streetNightAlphaAt(frame(0, false), [180, 85])).toBe(0);
    expect(layer.diagnostics().visible).toBe(0); expect(layer.container.visible).toBe(false);
    expect(mesh.shader!.resources.streetUniforms.uniforms.uCycleEnabled).toBe(0);
    layer.setVisualFrame(frame(0, true)); expect(layer.diagnostics().visible).toBe(1);
    expect(streetNightAlphaAt(frame(.5), [180, 85])).toBe(0);
  });

  it('rejects invalid sources and safely destroys its own mesh/program/buffers once, preserving shared textures', () => {
    const { layer, mesh } = setup();
    layer.update([{ ...road(), id: '' }, { ...road(), opacity: NaN }, { ...road(), width: 0 },
      { ...road(), a: [0, 85], b: [360, 85] }, { ...road(), b: [179.9, 85] }], view);
    expect(layer.diagnostics().selected).toBe(0);
    const geometryDestroy = vi.spyOn(mesh.geometry, 'destroy');
    const programDestroy = vi.spyOn(mesh.shader!.glProgram, 'destroy');
    const white = vi.spyOn(Texture.WHITE, 'destroy'); const empty = vi.spyOn(Texture.EMPTY, 'destroy');
    layer.destroy(); layer.destroy(); layer.update([road()], view); layer.setVisualFrame(frame(0));
    expect(geometryDestroy).toHaveBeenCalledExactlyOnceWith(true); expect(programDestroy).toHaveBeenCalledOnce();
    expect(white).not.toHaveBeenCalled(); expect(empty).not.toHaveBeenCalled();
    expect(layer.diagnostics()).toMatchObject({ meshes: 0, allocated: 0, selected: 0, visible: 0 });
  });
});
