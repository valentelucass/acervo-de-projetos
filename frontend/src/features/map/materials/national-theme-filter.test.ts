import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BindGroup, Texture, TextureSource } from 'pixi.js';
import type { FilterSystem } from 'pixi.js';
import { balanceMapColor, balanceMapNoDataColor } from './map-balance-style';
import { NationalThemeFilter, nationalThemeColorAt } from './national-theme-filter';

const filters: NationalThemeFilter[] = [];
const camera = { x: -100, y: 42, scale: 8 };
const rgba = (color: number, alpha = 1): readonly [number, number, number, number] => [
  ((color >> 16) & 255) / 255 * alpha, ((color >> 8) & 255) / 255 * alpha, (color & 255) / 255 * alpha, alpha,
];
function setup() { const filter = new NationalThemeFilter(); filters.push(filter); return filter; }

beforeEach(() => vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) }));
afterEach(() => {
  filters.splice(0).forEach((filter) => filter.destroy());
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

describe('national thematic ink', () => {
  it('preserves transparent exterior and alpha throughout a premultiplied country silhouette', () => {
    for (let theme = 0; theme < 7; theme++) {
      expect(nationalThemeColorAt(theme, [0, 0, 0, 0], [0, 0], camera)).toEqual([0, 0, 0, 0]);
      for (const alpha of [.02, .2, .53, 1]) {
        const input = rgba(balanceMapColor(theme, 50), alpha);
        const output = nationalThemeColorAt(theme, input, [0, 0], camera);
        expect(output[3]).toBe(alpha);
        output.slice(0, 3).forEach((component, channel) => {
          expect(component).toBeGreaterThanOrEqual(0);
          expect(component).toBeLessThanOrEqual(input[channel]);
          expect(component).toBeLessThanOrEqual(alpha);
        });
      }
    }
  });

  it('passes pixels through exactly while no theme is selected', () => {
    const input = rgba(0x9dba74, .375);
    expect(nationalThemeColorAt(null, input, [500, 29], camera)).toBe(input);
    const filter = setup();
    expect(filter.filter.resources.themeUniforms.uniforms.uPattern).toBe(-1);
    expect(filter.filter.enabled).toBe(false);
    filter.setTheme(4);
    expect(filter.filter.enabled).toBe(true);
    filter.setTheme(null);
    expect(filter.filter.resources.themeUniforms.uniforms.uPattern).toBe(-1);
    expect(filter.filter.enabled).toBe(false);
  });

  it('gives each of the seven national themes a distinct decorative pattern', () => {
    const source = rgba(0xc5b176);
    const signatures = Array.from({ length: 7 }, (_, theme) => {
      const samples: string[] = [];
      for (let y = 0; y < 32; y += .75) for (let x = 0; x < 32; x += .75) {
        samples.push(nationalThemeColorAt(theme, source, [x, y], { x: 0, y: 0, scale: 1 })[0].toFixed(3));
      }
      return samples.join(',');
    });
    expect(signatures.map((signature) => signatures.indexOf(signature))).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('identifies missing pigment independently from the chosen theme and a valid zero index', () => {
    const missing = rgba(balanceMapNoDataColor);
    const missingSamples = Array.from({ length: 7 }, (_, theme) =>
      nationalThemeColorAt(theme, missing, [camera.x + 4, camera.y + 4], camera));
    missingSamples.forEach((sample) => expect(sample).toEqual(missingSamples[0]));
    for (let theme = 0; theme < 7; theme++) {
      expect(balanceMapColor(theme, 0)).not.toBe(balanceMapNoDataColor);
      const zero = rgba(balanceMapColor(theme, 0));
      const output = nationalThemeColorAt(theme, zero, [camera.x, camera.y], camera);
      expect(output[0]).toBeGreaterThanOrEqual(zero[0] * .75 - 1e-12);
    }
  });

  it('recognizes the no-data pigment after premultiplied framebuffer edge rounding', () => {
    for (const alpha of [.02, .1, .2, .5, .9]) {
      const input = rgba(balanceMapNoDataColor, alpha);
      const rounded = input.map((channel) => Math.round(channel * 255) / 255) as [number, number, number, number];
      const output = nationalThemeColorAt(0, rounded, [camera.x + 4, camera.y + 4], camera);
      expect(output[0]).toBeCloseTo(rounded[0] * .62, 10);
      expect(output[3]).toBe(rounded[3]);
    }
  });

  it('keeps pattern phase on the same world point under fractional camera movement and resize', () => {
    const world = [133.791, 108.376]; const input = rgba(0x9b7640);
    for (let theme = 0; theme < 7; theme++) {
      const reference = nationalThemeColorAt(theme, input,
        [camera.x + world[0] * camera.scale, camera.y + world[1] * camera.scale], camera);
      for (const shift of [[.13, -.72], [720.375, -386.125], [-1920.35, 1000.5]]) {
        const moved = { ...camera, x: camera.x + shift[0], y: camera.y + shift[1] };
        const sampled = nationalThemeColorAt(theme, input,
          [moved.x + world[0] * moved.scale, moved.y + world[1] * moved.scale], moved);
        sampled.forEach((component, channel) => expect(component).toBeCloseTo(reference[channel], 11));
      }
    }
  });

  it('updates only changed theme/view uniforms and handles malformed camera input', () => {
    const filter = setup(); const group = filter.filter.resources.themeUniforms;
    const update = vi.spyOn(group, 'update'); const vector = group.uniforms.uView;
    filter.setTheme(0); filter.setTheme(0); filter.setView(camera); filter.setView({ ...camera });
    expect(update).toHaveBeenCalledTimes(2);
    expect(group.uniforms.uView).toBe(vector);
    filter.setView({ x: Number.NaN, y: Number.POSITIVE_INFINITY, scale: -1 });
    expect(Array.from(vector)).toEqual([0, 0, 1]);
    filter.setTheme(Number.NaN);
    expect(group.uniforms.uPattern).toBe(7);
    expect(filter.filter.enabled).toBe(true);
    expect(filter.filter.padding).toBe(0);
    expect(filter.filter.resolution).toBe('inherit');
    expect(filter.filter.blendRequired).toBe(false);
  });

  it.each([false, true])('releases pooled-target listeners after a pass, including failed draws: %s', (failDraw) => {
    const theme = setup(); theme.setTheme(1); const filter = theme.filter;
    const input = new Texture({ source: new TextureSource({ width: 4, height: 4 }) });
    const source = input.source; const sampler = source.style;
    const sourceListeners = source.listenerCount('change');
    const samplerListeners = sampler.listenerCount('change');
    const rendererGroup = new BindGroup({});
    const destroyGroup = vi.spyOn(rendererGroup, 'destroy');
    const manager = { applyFilter: () => {
      rendererGroup.setResource(source, 1); rendererGroup.setResource(sampler, 2);
      filter.groups[0] = rendererGroup;
      if (failDraw) throw new Error('draw failed');
    } } as unknown as FilterSystem;
    const apply = () => filter.apply(manager, input, input, true);
    if (failDraw) expect(apply).toThrow('draw failed');
    else apply();
    expect(source.listenerCount('change')).toBe(sourceListeners);
    expect(sampler.listenerCount('change')).toBe(samplerListeners);
    expect(source.destroyed).toBe(false); expect(sampler.destroyed).toBe(false);
    expect(destroyGroup).not.toHaveBeenCalled();
    const warn = vi.spyOn(console, 'warn');
    input.destroy(true);
    expect(warn).not.toHaveBeenCalled();
    rendererGroup.destroy();
  });

  it('destroys its owned shader/program once without touching borrowed Pixi textures', () => {
    const filter = setup(); const shader = filter.filter;
    const programDestroy = vi.spyOn(shader.glProgram, 'destroy');
    const whiteDestroy = vi.spyOn(Texture.WHITE, 'destroy');
    const emptyDestroy = vi.spyOn(Texture.EMPTY, 'destroy');
    filter.destroy(); filter.destroy(); filter.setTheme(6); filter.setView(camera);
    expect(programDestroy).toHaveBeenCalledOnce();
    expect(shader._destroyed).toBe(true);
    expect(whiteDestroy).not.toHaveBeenCalled(); expect(emptyDestroy).not.toHaveBeenCalled();
  });
});
