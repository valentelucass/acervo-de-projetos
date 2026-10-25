import { Filter, GlProgram, Texture, UniformGroup } from 'pixi.js';
import type { FilterSystem, RenderSurface } from 'pixi.js';
import type { MapVisualMode } from '../presentation/map-visual-types';
import { getMapVisualPreset } from '../presentation/map-visual-presets';

/** Camera transform in logical screen pixels: screen = world * scale + [x, y]. */
export interface MapMaterialView { x: number; y: number; scale: number }

const vertex = /* glsl */ `#version 300 es
in vec2 aPosition;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
uniform vec3 uView;
out vec2 vTextureCoord;
out vec2 vWorldPoint;
void main() {
  vec2 screenPoint = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  vWorldPoint = (screenPoint - uView.xy) / uView.z;
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
  vec2 clipPoint = screenPoint;
  clipPoint.x = clipPoint.x * (2. / uOutputTexture.x) - 1.;
  clipPoint.y = clipPoint.y * (2. * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(clipPoint, 0., 1.);
}`;

const fragment = /* glsl */ `#version 300 es
in vec2 vTextureCoord;
in vec2 vWorldPoint;
uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uInputClamp;
uniform float uMaterial;
uniform float uReliefContrast;
uniform float uTextureStrength;
uniform vec3 uBase;
uniform vec3 uVegetation;
uniform vec3 uHighlight;
uniform vec3 uShadow;
uniform vec3 uOcean;
uniform vec3 uInk;
uniform float uInkAlpha;
out vec4 finalColor;

float luminance(vec3 color) { return dot(color, vec3(.299, .587, .114)); }
float hash(vec2 point) {
  vec3 seed = fract(vec3(point.xyx) * .1031);
  seed += dot(seed, seed.yzx + 33.33);
  return fract((seed.x + seed.y) * seed.z);
}
float grain(vec2 point, float frequency) {
  vec2 cells = point * frequency;
  // The fixed world cells fade below pixel resolution rather than aliasing.
  vec2 footprint = fwidth(cells);
  float visible = 1. - smoothstep(.5, 1.3, max(footprint.x, footprint.y));
  return (hash(floor(cells)) - .5) * visible;
}
vec3 neighbor(vec2 offset, vec3 center) {
  vec4 sampleColor = texture(uTexture, clamp(vTextureCoord + offset, uInputClamp.xy, uInputClamp.zw));
  return sampleColor.a > .001 ? sampleColor.rgb / sampleColor.a : center;
}
void main() {
  vec4 source = texture(uTexture, vTextureCoord);
  if (source.a <= .0001) { finalColor = vec4(0.); return; }
  vec3 original = source.rgb / source.a;
  float light = luminance(original);
  // Only cosmetic color separation: this never changes alpha, masks or geography.
  float blue = smoothstep(.018, .10, original.b - original.r)
    * smoothstep(.01, .07, original.b - original.g) * (1. - smoothstep(.64, .9, light));
  vec2 world = vec2(mod(mod(vWorldPoint.x, 360.) + 360., 360.), vWorldPoint.y);
  float mineral = grain(world, 4.) * .35 + grain(world, 32.) * .4 + grain(world, 256.) * .25;
  vec3 result;
  if (uMaterial < .5) {
    // Preserve the approved pigment/relief with restrained mineral contrast.
    float contrasted = clamp((light - .45) * (1. + uReliefContrast * .12) + .45, 0., 1.);
    result = original + (contrasted - light) + mineral * uTextureStrength * .034;
  } else if (uMaterial < 1.5) {
    // Printed ink bands follow the existing raster; these are not DEM contours.
    float tone = clamp((light - .43) * (1. + uReliefContrast * .35) + .43, 0., 1.);
    float printTone = floor(tone * 7. + .5) / 7.;
    vec3 landInk = mix(uShadow, uBase, smoothstep(.08, .62, printTone));
    landInk = mix(landInk, uHighlight, smoothstep(.6, .94, printTone));
    float vegetation = smoothstep(.035, .13, original.g - max(original.r, original.b));
    landInk = mix(landInk, uVegetation, vegetation * .22);
    landInk += (original - vec3(light)) * .16;
    vec3 seaInk = mix(uOcean * .72, uOcean * 1.35, smoothstep(.04, .5, printTone));
    result = mix(landInk, seaInk, blue);
    vec3 east = neighbor(vec2(uInputSize.z, 0.), original);
    vec3 south = neighbor(vec2(0., uInputSize.w), original);
    float edge = max(length(east - original), length(south - original));
    result = mix(result, uInk, smoothstep(.045, .18, edge) * uInkAlpha);
    // Fixed world grain, with a faint paper fibre rather than screen noise.
    float fibre = grain(world + vec2(17., 31.), 16.);
    result += (mineral * .028 + fibre * .016) * uTextureStrength;
  } else {
    // Cool miniature material in daylight too; solar darkness is a separate layer.
    vec3 muted = mix(vec3(light), original, .83);
    float relief = clamp((light - .42) * (1. + uReliefContrast * .16) + .42, 0., 1.);
    muted += relief - light;
    vec3 cool = muted * vec3(.91, .99, 1.055);
    result = mix(cool, uBase, .075 * (1. - blue));
    result += mineral * uTextureStrength * .024;
  }
  finalColor = vec4(clamp(result, 0., 1.) * source.a, source.a);
}`;

function rgb(value: number): Float32Array {
  return new Float32Array([(value >> 16 & 255) / 255, (value >> 8 & 255) / 255, (value & 255) / 255]);
}

const materialIndex: Readonly<Record<MapVisualMode, number>> = {
  'atlas-vivo': 0, operacoes: 1, 'cidades-ao-anoitecer': 2,
};

class MaterialPass extends Filter {
  override apply(manager: FilterSystem, input: Texture, output: RenderSurface, clear: boolean): void {
    try {
      super.apply(manager, input, output, clear);
    } finally {
      // Pixi 8.22 leaves its shared filter bind group subscribed to the pooled
      // input target. Resize may destroy that target before the next pass.
      // The WebGL draw is already submitted; release only the borrowed bindings,
      // never the renderer-owned group, input texture, sampler, or pool.
      const group = this.groups[0];
      group.setResource(Texture.EMPTY.source, 1);
      group.setResource(Texture.EMPTY.source.style, 2);
    }
  }
}

/**
 * One viewport-clipped WebGL pass on the terrain container. Apply as its only
 * filter, outside any filtered ancestor; countries, labels, clouds and lights
 * remain siblings. The pass keeps the source alpha and never edits textures.
 * Extra render target/bandwidth cost must be measured separately from unit tests.
 */
export class MapMaterialFilter {
  private readonly uniforms = new UniformGroup({
    uView: { value: new Float32Array([0, 0, 1]), type: 'vec3<f32>' },
    uMaterial: { value: 0, type: 'f32' },
    uReliefContrast: { value: 0, type: 'f32' },
    uTextureStrength: { value: 0, type: 'f32' },
    uBase: { value: new Float32Array(3), type: 'vec3<f32>' },
    uVegetation: { value: new Float32Array(3), type: 'vec3<f32>' },
    uHighlight: { value: new Float32Array(3), type: 'vec3<f32>' },
    uShadow: { value: new Float32Array(3), type: 'vec3<f32>' },
    uOcean: { value: new Float32Array(3), type: 'vec3<f32>' },
    uInk: { value: new Float32Array(3), type: 'vec3<f32>' },
    uInkAlpha: { value: 0, type: 'f32' },
  }, { isStatic: true });
  readonly filter: Filter = new MaterialPass({
    glProgram: new GlProgram({ name: 'geographic-map-material', vertex, fragment,
      preferredVertexPrecision: 'highp', preferredFragmentPrecision: 'highp' }),
    resources: { materialUniforms: this.uniforms },
    resolution: 'inherit', antialias: 'off', padding: 0, clipToViewport: true,
  });
  private mode: MapVisualMode | undefined;
  private view: MapMaterialView = { x: 0, y: 0, scale: 1 };
  private uniformUpdates = 0;
  private destroyed = false;

  constructor(mode: MapVisualMode = 'atlas-vivo') { this.setMode(mode); }

  setMode(mode: MapVisualMode): void {
    if (this.destroyed || mode === this.mode) return;
    this.mode = mode;
    const preset = getMapVisualPreset(mode); const palette = preset.terrain.palettes.day;
    const uniforms = this.uniforms.uniforms;
    uniforms.uMaterial = materialIndex[mode];
    uniforms.uReliefContrast = preset.terrain.reliefContrast;
    uniforms.uTextureStrength = preset.terrain.textureStrength;
    uniforms.uBase.set(rgb(palette.base)); uniforms.uVegetation.set(rgb(palette.vegetation));
    uniforms.uHighlight.set(rgb(palette.highlight)); uniforms.uShadow.set(rgb(palette.shadow));
    uniforms.uOcean.set(rgb(preset.ocean.palettes.day));
    uniforms.uInk.set(rgb(preset.terrain.contourColor));
    uniforms.uInkAlpha = preset.terrain.contourAlpha;
    this.uniforms.update(); this.uniformUpdates++;
  }

  setView(view: Readonly<MapMaterialView>): void {
    if (this.destroyed || !Number.isFinite(view.x) || !Number.isFinite(view.y)
      || !Number.isFinite(view.scale) || view.scale <= 0) return;
    if (view.x === this.view.x && view.y === this.view.y && view.scale === this.view.scale) return;
    this.view = { x: view.x, y: view.y, scale: view.scale };
    this.uniforms.uniforms.uView.set([view.x, view.y, view.scale]);
    this.uniforms.update(); this.uniformUpdates++;
  }

  diagnostics() {
    return { mode: this.mode, uniformUpdates: this.uniformUpdates, destroyed: this.destroyed,
      programs: this.destroyed ? 0 : 1, view: { ...this.view } };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.filter.destroy(true);
  }
}
