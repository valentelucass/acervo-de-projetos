import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BindGroup, Texture, TextureSource } from 'pixi.js';
import type { FilterSystem } from 'pixi.js';
import type { MapVisualMode } from '../presentation/map-visual-types';
import { MapMaterialFilter } from './map-material-filter';
import { getMapVisualPreset } from '../presentation/map-visual-presets';

const filters: MapMaterialFilter[] = [];
function setup(mode?: MapVisualMode) {
  const material = new MapMaterialFilter(mode); filters.push(material); return material;
}

beforeEach(() => vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) }));
afterEach(() => {
  filters.splice(0).forEach((filter) => filter.destroy());
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

describe('map material resources', () => {
  it('selects distinct material branches and the approved static day palettes without a solar clock', () => {
    const material = setup(); const filter = material.filter; const program = filter.glProgram;
    const uniforms = filter.resources.materialUniforms.uniforms;
    const values = [];
    for (const mode of ['atlas-vivo', 'operacoes', 'cidades-ao-anoitecer'] as const) {
      material.setMode(mode);
      const preset = getMapVisualPreset(mode);
      expect(uniforms.uReliefContrast).toBe(preset.terrain.reliefContrast);
      expect(uniforms.uTextureStrength).toBe(preset.terrain.textureStrength);
      expect(uniforms.uInkAlpha).toBe(preset.terrain.contourAlpha);
      expect(uniforms).not.toHaveProperty('uPhase01');
      values.push(uniforms.uMaterial);
      expect(material.filter).toBe(filter); expect(filter.glProgram).toBe(program);
    }
    expect(values).toEqual([0, 1, 2]);
    expect(filter.clipToViewport).toBe(true); expect(filter.padding).toBe(0);
    expect(filter.resolution).toBe('inherit'); expect(filter.blendRequired).toBe(false);
  });

  it('retains resources and avoids uniform writes for identical view/mode while pan and zoom update the world transform', () => {
    const material = setup('operacoes');
    const group = material.filter.resources.materialUniforms;
    const update = vi.spyOn(group, 'update');
    const view = { x: -312400, y: -129200, scale: 1456 };
    material.setView(view);
    for (let index = 0; index < 100; index++) {
      material.setView({ ...view }); material.setMode('operacoes');
    }
    expect(update).toHaveBeenCalledOnce();
    expect(Array.from(group.uniforms.uView)).toEqual([view.x, view.y, view.scale]);
    material.setView({ x: 4, y: 7, scale: 8 });
    expect(update).toHaveBeenCalledTimes(2);
    expect(material.filter.resources.materialUniforms).toBe(group);
    expect(material.diagnostics()).toMatchObject({ programs: 1, uniformUpdates: 3, view: { x: 4, y: 7, scale: 8 } });
  });

  it('rejects non-finite or non-positive camera transforms without corrupting the last valid frame', () => {
    const material = setup(); const view = { x: -12, y: 23, scale: 4 };
    material.setView(view);
    const before = material.diagnostics();
    for (const invalid of [{ ...view, x: Number.NaN }, { ...view, y: Number.POSITIVE_INFINITY },
      { ...view, scale: Number.NaN }, { ...view, scale: 0 }, { ...view, scale: -1 }]) material.setView(invalid);
    expect(material.diagnostics()).toEqual(before);
  });

  it('releases a borrowed render target after a pass so the resize pool can destroy it safely', () => {
    const material = setup(); const filter = material.filter;
    const input = new Texture({ source: new TextureSource({ width: 4, height: 4 }) });
    const source = input.source; const sampler = source.style;
    const originalSourceListeners = source.listenerCount('change');
    const originalSamplerListeners = sampler.listenerCount('change');
    const rendererGroup = new BindGroup({});
    const destroyGroup = vi.spyOn(rendererGroup, 'destroy');
    const manager = { applyFilter: () => {
      rendererGroup.setResource(source, 1); rendererGroup.setResource(sampler, 2);
      filter.groups[0] = rendererGroup;
    } } as unknown as FilterSystem;
    filter.apply(manager, input, input, true);
    expect(source.listenerCount('change')).toBe(originalSourceListeners);
    expect(sampler.listenerCount('change')).toBe(originalSamplerListeners);
    expect(source.destroyed).toBe(false); expect(sampler.destroyed).toBe(false);
    expect(destroyGroup).not.toHaveBeenCalled();
    const warn = vi.spyOn(console, 'warn');
    input.destroy(true);
    expect(warn).not.toHaveBeenCalled();
    rendererGroup.destroy();
  });

  it('destroys only its program and filter once, with no shared textures or post-destroy updates', () => {
    const material = setup(); const filter = material.filter;
    const destroy = vi.spyOn(filter, 'destroy'); const programDestroy = vi.spyOn(filter.glProgram, 'destroy');
    const textureDestroy = vi.spyOn(Texture.WHITE, 'destroy');
    material.destroy(); material.destroy();
    material.setView({ x: 30, y: 40, scale: 9 }); material.setMode('operacoes');
    expect(destroy).toHaveBeenCalledExactlyOnceWith(true); expect(programDestroy).toHaveBeenCalledOnce();
    expect(textureDestroy).not.toHaveBeenCalled(); expect(Texture.WHITE.destroyed).toBe(false);
    expect(material.diagnostics()).toMatchObject({ programs: 0, destroyed: true, uniformUpdates: 1 });
  });
});
