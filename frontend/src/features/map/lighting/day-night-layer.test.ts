import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Mesh, Texture } from 'pixi.js';
import type { MapVisualFrame } from '../presentation/map-visual-types';
import { DayNightLayer, dayNightColorAt, defaultDayNightMaterial } from './day-night-layer';
import { localIllumination } from '../presentation/visual-cycle';

const layers: DayNightLayer[] = [];
const frame = (phase01: number, paused = false): MapVisualFrame => ({ mode: 'atlas-vivo', phase01, paused });
function setup() {
  const layer = new DayNightLayer(); layers.push(layer);
  const mesh = layer.container.children[0] as Mesh;
  return { layer, mesh };
}

beforeEach(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
});
afterEach(() => {
  layers.splice(0).forEach((layer) => layer.destroy());
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

describe('geographic solar overlay', () => {
  it('puts Greenwich noon and the opposite longitude in different illumination simultaneously', () => {
    expect(dayNightColorAt(frame(.5), [180, 85])[3]).toBe(0);
    expect(dayNightColorAt(frame(.5), [0, 85])[3]).toBe(defaultDayNightMaterial.nightOpacity);
    expect(dayNightColorAt(frame(0), [180, 85])[3]).toBe(defaultDayNightMaterial.nightOpacity);
  });

  it('is periodic across the antimeridian, including twilight and high latitudes', () => {
    for (const phase of [0, .03125, .25, .49, .75, 1.5, -2.2]) {
      for (const y of [-5, 10, 85, 145, 175]) {
        const west = dayNightColorAt(frame(phase), [0, y]);
        for (const x of [360, 720, -360]) {
          const east = dayNightColorAt(frame(phase), [x, y]);
          east.forEach((component, index) => expect(component).toBeCloseTo(west[index], 12));
        }
      }
    }
  });

  it('matches the shared local illumination field and composes premultiplied twilight over night', () => {
    const material = { nightColor: 0x204060, nightOpacity: .7, twilightColor: 0xe08030, twilightOpacity: .2 };
    for (const point of [[180, 85], [240, 95], [90, 20], [35, 145]] as const) {
      for (const phase of [0, .18, .5, .75]) {
        const local = localIllumination(phase, point[0] - 180, 85 - point[1]);
        const night = local.night01 * .7; const twilight = local.twilight01 * .2;
        const rgba = dayNightColorAt(frame(phase), point, material);
        expect(rgba[3]).toBeCloseTo(twilight + night * (1 - twilight), 12);
        expect(rgba[0]).toBeCloseTo(0xe0 / 255 * twilight + 0x20 / 255 * night * (1 - twilight), 7);
        rgba.slice(0, 3).forEach((component) => expect(component).toBeLessThanOrEqual(rgba[3]));
      }
    }
  });

  it('keeps the geographic field unchanged by pause and presentation mode', () => {
    const original = frame(.741);
    const alternate = { ...original, mode: 'operacoes', paused: true } satisfies MapVisualFrame;
    expect(dayNightColorAt(alternate, [133, 109])).toEqual(dayNightColorAt(original, [133, 109]));
  });

  it('turns the veil off globally in always-day mode and restores the stored geographic phase', () => {
    const stored = frame(.137);
    const { layer, mesh } = setup();
    layer.setVisualFrame(stored);
    layer.setVisualFrame({ ...stored, cycleEnabled: false });
    const uniforms = mesh.shader!.resources.solarUniforms.uniforms;
    expect(uniforms.uPhase01).toBe(.137);
    expect(uniforms.uCycleEnabled).toBe(0);
    for (const point of [[0, 85], [180, 85], [360, 20], [135, 109]] as const) {
      expect(dayNightColorAt({ ...stored, cycleEnabled: false }, point)).toEqual([0, 0, 0, 0]);
    }
    const updates = layer.diagnostics().uniformUpdates;
    layer.setVisualFrame({ ...stored, cycleEnabled: false, paused: true });
    expect(layer.diagnostics().uniformUpdates).toBe(updates);
    layer.setVisualFrame(stored);
    expect(uniforms.uCycleEnabled).toBe(1);
    expect(uniforms.uPhase01).toBe(.137);
    expect(dayNightColorAt(stored, [180, 85])[3]).toBeGreaterThan(0);
  });

  it('reuses one static world quad and does not update uniforms for camera, mode or pause changes', () => {
    const { layer, mesh } = setup();
    const geometry = mesh.geometry;
    const bufferUpdates = vi.spyOn(geometry.getBuffer('aPosition'), 'update');
    expect(Array.from(geometry.getBuffer('aPosition').data)).toEqual([0, -5, 360, -5, 360, 175, 0, 175]);
    expect(Array.from(geometry.getIndex().data)).toEqual([0, 1, 2, 0, 2, 3]);
    for (let index = 0; index < 100; index++) {
      layer.container.position.set(index * 100, -index * 100);
      layer.container.scale.set(index + 1);
      layer.setVisualFrame({ ...frame(.5, true), mode: index % 2 ? 'operacoes' : 'cidades-ao-anoitecer' });
    }
    expect(mesh.geometry).toBe(geometry);
    expect(bufferUpdates).not.toHaveBeenCalled();
    expect(layer.diagnostics()).toEqual({ geometryInstances: 1, vertices: 4, triangles: 2, uniformUpdates: 0, destroyed: false });
    layer.setVisualFrame(frame(1.75));
    layer.setVisualFrame(frame(.75, true));
    expect(layer.diagnostics().uniformUpdates).toBe(1);
  });

  it('updates only owned uniforms when material changes and clamps invalid material values', () => {
    const { layer, mesh } = setup();
    const material = { nightColor: 0x203040, nightOpacity: .6, twilightColor: 0xbbaa88, twilightOpacity: .1 };
    layer.setMaterial(material); layer.setMaterial({ ...material });
    const uniforms = mesh.shader!.resources.solarUniforms.uniforms;
    expect(uniforms.uNightOpacity).toBe(.6);
    expect(layer.diagnostics().uniformUpdates).toBe(1);
    layer.setMaterial({ ...material, nightOpacity: 9, twilightOpacity: -3 });
    expect(uniforms.uNightOpacity).toBe(1); expect(uniforms.uTwilightOpacity).toBe(0);
    layer.setVisualFrame(frame(Number.NaN));
    expect(uniforms.uPhase01).toBe(.5);
    expect(dayNightColorAt(frame(.5), [0, 85], { ...material, nightOpacity: 9 })[3]).toBe(1);
  });

  it('destroys its program, shader and geometry once while preserving shared white texture', () => {
    const { layer, mesh } = setup();
    const shader = mesh.shader!; const program = shader.glProgram; const geometry = mesh.geometry;
    const geometryDestroy = vi.spyOn(geometry, 'destroy');
    const programDestroy = vi.spyOn(program, 'destroy');
    const textureDestroy = vi.spyOn(Texture.WHITE, 'destroy');
    layer.destroy(); layer.destroy(); layer.setVisualFrame(frame(.9)); layer.setMaterial(defaultDayNightMaterial);
    expect(geometryDestroy).toHaveBeenCalledExactlyOnceWith(true);
    expect(programDestroy).toHaveBeenCalledOnce();
    expect(shader._destroyed).toBe(true); expect(layer.container.destroyed).toBe(true);
    expect(textureDestroy).not.toHaveBeenCalled(); expect(Texture.WHITE.destroyed).toBe(false);
    expect(layer.diagnostics()).toMatchObject({ geometryInstances: 0, vertices: 0, triangles: 0, uniformUpdates: 0, destroyed: true });
  });
});
