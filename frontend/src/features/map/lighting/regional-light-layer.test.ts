import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BufferImageSource, Mesh, Texture } from 'pixi.js';
import type { Bounds } from '../geography/map-geometry';
import type { MapVisualFrame } from '../presentation/map-visual-types';
import type { PreparedPhysicalGeography } from '../geography/physical-geography';
import type { RegionalNightLightGrid } from './regional-night-light-source';
import { RegionalLightLayer, regionalLightAmountAt } from './regional-light-layer';
import { preparePhysicalLightCoverage } from './physical-light-mask';

vi.mock('./physical-light-mask', () => ({
  preparePhysicalLightCoverage: vi.fn(function* (_physical: PreparedPhysicalGeography,
    bounds: Bounds, width: number, height: number) {
    yield;
    const coverage = new Uint8Array(width * height);
    // Conservative edges are dark; interior is a deterministic synthetic land mask.
    for (let y = 1; y < height - 1; y++) coverage.fill(255, y * width + 1, (y + 1) * width - 1);
    return { bounds, width, height, coverage };
  }),
}));

const layers: RegionalLightLayer[] = [];
const frame = (phase01: number): MapVisualFrame => ({ mode: 'atlas-vivo', phase01, paused: false });
const physical = {} as PreparedPhysicalGeography;
function grid(): RegionalNightLightGrid {
  return { version: 1, id: 'black-marble-2016-grid', year: 2016, width: 360, height: 180,
    bounds: [-180, -90, 180, 90], rowOrder: 'north-to-south', columnOrder: 'west-to-east',
    encoding: 'uint8', values: new Uint8Array(64800).fill(100) };
}
function setup() {
  const layer = new RegionalLightLayer(); layers.push(layer);
  const mesh = layer.container.children[0] as Mesh;
  return { layer, mesh };
}
function finish(layer: RegionalLightLayer) {
  expect(layer.advancePreparation(10000)).toBe(false);
  expect(layer.diagnostics().ready).toBe(true);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
});
afterEach(() => {
  layers.splice(0).forEach((layer) => layer.destroy());
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

describe('observed regional night-light field', () => {
  it('keeps measured darkness dark and applies geographic night and the complete detail cutoff', () => {
    expect(regionalLightAmountAt(0, frame(0), [180, 85], 1)).toBe(0);
    expect(regionalLightAmountAt(.2, frame(.5), [180, 85], 1)).toBe(0);
    expect(regionalLightAmountAt(.2, frame(0), [180, 85], 1)).toBeGreaterThan(.2);
    expect(regionalLightAmountAt(.001, frame(0), [180, 85], 1))
      .toBeLessThan(regionalLightAmountAt(.4, frame(0), [180, 85], 1));
    const full = regionalLightAmountAt(.2, frame(0), [180, 85], 16);
    expect(regionalLightAmountAt(.2, frame(0), [180, 85], 32)).toBeCloseTo(full / 2);
    for (const zoom of [48, 64, 256]) expect(regionalLightAmountAt(.9, frame(0), [180, 85], zoom)).toBe(0);
    for (const phase01 of [0, .23, .5, .8]) {
      expect(regionalLightAmountAt(.2, frame(phase01), [0, 85], 1))
        .toBeCloseTo(regionalLightAmountAt(.2, frame(phase01), [360, 85], 1), 12);
    }
    expect(regionalLightAmountAt(.9, { ...frame(0), cycleEnabled: false }, [180, 85], 1)).toBe(0);
  });

  it('fails closed before physical coverage and publishes only the complete current revision', () => {
    const { layer, mesh } = setup();
    layer.setSource(grid());
    expect(layer.diagnostics()).toMatchObject({ ready: false, pending: false, selectedQuad: 0 });
    layer.setPhysicalGeography(physical, 1);
    expect(layer.advancePreparation(0)).toBe(true);
    expect(layer.container.visible).toBe(false);
    expect((mesh.shader!.resources.uPhysicalMask as BufferImageSource).width).toBe(4);
    finish(layer);
    expect(layer.diagnostics()).toMatchObject({ ready: true, pending: false, maskBuilds: 1,
      completedMaskBuilds: 1, maskTilesComplete: 128, selectedQuad: 1, maskWidth: 4032, maskHeight: 2016 });
    layer.setPhysicalGeography(physical, 2);
    expect(layer.diagnostics()).toMatchObject({ ready: false, pending: true, maskBuilds: 2, selectedQuad: 0 });
    expect((mesh.shader!.resources.uPhysicalMask as BufferImageSource).width).toBe(4);
    layer.setPhysicalGeography(undefined, 3);
    expect(layer.advancePreparation()).toBe(false);
    expect(layer.diagnostics()).toMatchObject({ ready: false, pending: false, selectedQuad: 0 });
  });

  it('stitches only gutter-free interiors on a single lattice, without artificial dark tile seams', () => {
    const { layer, mesh } = setup();
    layer.setSource(grid()); layer.setPhysicalGeography(physical, 7); finish(layer);
    expect(preparePhysicalLightCoverage).toHaveBeenCalledTimes(128);
    const calls = vi.mocked(preparePhysicalLightCoverage).mock.calls;
    expect(calls.every((call) => call[2] === 256 && call[3] === 256)).toBe(true);
    const first = calls[0][1], second = calls[1][1];
    expect(second.minX - first.minX).toBeCloseTo(22.5);
    expect(first.minX).toBeLessThan(0); expect(first.minY).toBeLessThan(-5);
    const source = mesh.shader!.resources.uPhysicalMask as BufferImageSource;
    expect(source.format).toBe('r8unorm'); expect(source.style.scaleMode).toBe('nearest');
    const bytes = source.resource as Uint8Array;
    expect(bytes.length).toBe(8128512);
    expect(bytes.every((value) => value === 255)).toBe(true);
  });

  it('uses one bilinear wrapping historical source and static geometry across phase and camera changes', () => {
    const { layer, mesh } = setup();
    const data = grid(); layer.setSource(data); layer.setPhysicalGeography(physical, 1); finish(layer);
    const geometry = mesh.geometry, mask = mesh.shader!.resources.uPhysicalMask;
    const source = mesh.shader!.resources.uNightField as BufferImageSource;
    const geometryUpdate = vi.spyOn(geometry.getBuffer('aPosition'), 'update');
    expect(source.resource).toBe(data.values);
    expect(source.style.scaleMode).toBe('linear');
    expect(source.style.addressModeU).toBe('repeat'); expect(source.style.addressModeV).toBe('clamp-to-edge');
    for (let index = 0; index < 100; index++) {
      layer.setVisualFrame({ ...frame(index / 100), mode: index % 2 ? 'operacoes' : 'cidades-ao-anoitecer' });
      layer.update({ zoom: 1 + index % 40 }); layer.container.position.set(index * 2, index);
      layer.setPhysicalGeography(physical, 1); layer.setSource(data);
    }
    expect(geometryUpdate).not.toHaveBeenCalled(); expect(mesh.geometry).toBe(geometry);
    expect(mesh.shader!.resources.uPhysicalMask).toBe(mask);
    expect(mesh.shader!.resources.uNightField).toBe(source);
    expect(preparePhysicalLightCoverage).toHaveBeenCalledTimes(128);
    expect(layer.diagnostics().maskBuilds).toBe(1);
  });

  it('removes the regional quad from drawing at detail and always-day, then resumes the stored phase', () => {
    const { layer, mesh } = setup();
    layer.setSource(grid()); layer.setPhysicalGeography(physical, 1); finish(layer);
    layer.setVisualFrame(frame(.173));
    layer.update({ zoom: 48 });
    expect(layer.diagnostics().selectedQuad).toBe(0); expect(layer.container.visible).toBe(false);
    layer.update({ zoom: 16 }); expect(layer.diagnostics().selectedQuad).toBe(1);
    layer.setVisualFrame({ ...frame(.173), cycleEnabled: false });
    expect(layer.diagnostics().selectedQuad).toBe(0);
    expect(mesh.shader!.resources.regionalUniforms.uniforms.uPhase01).toBe(.173);
    layer.setVisualFrame(frame(.173));
    expect(layer.diagnostics().selectedQuad).toBe(1);
    expect(mesh.shader!.resources.regionalUniforms.uniforms.uPhase01).toBe(.173);
  });

  it('disposes only owned programs, geometry and textures once, preserving shared white texture', () => {
    const { layer, mesh } = setup();
    layer.setSource(grid()); layer.setPhysicalGeography(physical, 1); finish(layer);
    const field = mesh.shader!.resources.uNightField as BufferImageSource;
    const mask = mesh.shader!.resources.uPhysicalMask as BufferImageSource;
    const fieldDestroy = vi.spyOn(field, 'destroy'), maskDestroy = vi.spyOn(mask, 'destroy');
    const programDestroy = vi.spyOn(mesh.shader!.glProgram, 'destroy');
    const whiteDestroy = vi.spyOn(Texture.WHITE, 'destroy');
    layer.destroy(); layer.destroy();
    expect(fieldDestroy).toHaveBeenCalledOnce(); expect(maskDestroy).toHaveBeenCalledOnce();
    expect(programDestroy).toHaveBeenCalledOnce(); expect(whiteDestroy).not.toHaveBeenCalled();
    expect(layer.advancePreparation()).toBe(false);
    expect(layer.diagnostics()).toMatchObject({ destroyed: true, pending: false, geometryBuilds: 0,
      selectedQuad: 0, sourceBytes: 0, textureBytes: 0 });
  });
});
