import { Container, GlProgram, Mesh, MeshGeometry, Shader, UniformGroup } from 'pixi.js';
import type { MapVisualFrame } from '../presentation/map-visual-types';
import { defaultVisualPhase01, illuminationForVisualFrame, normalizeVisualPhase } from '../presentation/visual-cycle';

export interface DayNightMaterial {
  nightColor: number;
  nightOpacity: number;
  twilightColor: number;
  twilightOpacity: number;
}

export const defaultDayNightMaterial: Readonly<DayNightMaterial> = Object.freeze({
  nightColor: 0x10243c,
  nightOpacity: .54,
  twilightColor: 0xe3a765,
  twilightOpacity: .12,
});

const vertex = /* glsl */ `#version 300 es
in vec2 aPosition;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
out vec2 vWorldPoint;
out vec4 vColor;
void main() {
  // Positions are geographic world units before any camera/group transform.
  vWorldPoint = aPosition;
  vColor = uColor * uWorldColorAlpha;
  mat3 matrix = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((matrix * vec3(aPosition, 1.)).xy, 0., 1.);
}`;

const fragment = /* glsl */ `#version 300 es
in vec2 vWorldPoint;
in vec4 vColor;
uniform float uPhase01;
uniform float uCycleEnabled;
uniform vec3 uNightColor;
uniform float uNightOpacity;
uniform vec3 uTwilightColor;
uniform float uTwilightOpacity;
out vec4 finalColor;
void main() {
  if (uCycleEnabled < .5) { finalColor = vec4(0.); return; }
  // Same geographic field as visual-cycle.ts: no viewport/country inputs.
  float localPhase = fract(uPhase01 + (vWorldPoint.x - 180.) / 360.);
  float latitudeDegrees = clamp(85. - vWorldPoint.y, -90., 90.);
  float latitude = radians(latitudeDegrees);
  float latitudeCosine = abs(latitudeDegrees) == 90. ? 0. : cos(latitude);
  float tilt = radians(8.);
  float height = sin(latitude) * sin(tilt)
    - latitudeCosine * cos(tilt) * cos(localPhase * 6.283185307179586);
  float night = 1. - smoothstep(-.12, .12, height);
  float twilight = 1. - smoothstep(0., .22, abs(height));
  float nightAlpha = night * uNightOpacity;
  float twilightAlpha = twilight * uTwilightOpacity;
  float alpha = twilightAlpha + nightAlpha * (1. - twilightAlpha);
  vec3 premultiplied = uTwilightColor * twilightAlpha
    + uNightColor * nightAlpha * (1. - twilightAlpha);
  finalColor = vec4(premultiplied, alpha) * vColor;
}`;

function opacity(value: number, fallback: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
}

function color(value: number, fallback: number): number {
  return Number.isFinite(value) ? (Math.trunc(value) >>> 0) & 0xffffff : fallback;
}

function normalizedMaterial(material: Readonly<DayNightMaterial>): DayNightMaterial {
  return {
    nightColor: color(material.nightColor, defaultDayNightMaterial.nightColor),
    nightOpacity: opacity(material.nightOpacity, defaultDayNightMaterial.nightOpacity),
    twilightColor: color(material.twilightColor, defaultDayNightMaterial.twilightColor),
    twilightOpacity: opacity(material.twilightOpacity, defaultDayNightMaterial.twilightOpacity),
  };
}

function rgb(value: number): Float32Array {
  return new Float32Array([(value >> 16 & 255) / 255, (value >> 8 & 255) / 255, (value & 255) / 255]);
}

/** CPU oracle: normalized premultiplied RGBA, matching the layer's two overlaid veils. */
export function dayNightColorAt(frame: MapVisualFrame, point: readonly [number, number],
  material: Readonly<DayNightMaterial> = defaultDayNightMaterial): readonly [number, number, number, number] {
  const normalized = normalizedMaterial(material);
  const illumination = illuminationForVisualFrame(frame, point[0] - 180, 85 - point[1]);
  const nightAlpha = illumination.night01 * normalized.nightOpacity;
  const twilightAlpha = illumination.twilight01 * normalized.twilightOpacity;
  const night = rgb(normalized.nightColor); const twilight = rgb(normalized.twilightColor);
  const nightWeight = nightAlpha * (1 - twilightAlpha);
  return [
    twilight[0] * twilightAlpha + night[0] * nightWeight,
    twilight[1] * twilightAlpha + night[1] * nightWeight,
    twilight[2] * twilightAlpha + night[2] * nightWeight,
    twilightAlpha + nightWeight,
  ];
}

/**
 * One world-space quad, sampled per fragment. Parent it to the same world container
 * as terrain; put urban light sprites above it. The owner supplies the sole clock.
 * WebGL only, matching the desktop map renderer; no texture or physical masks.
 */
export class DayNightLayer {
  readonly container = new Container({ label: 'geographic-day-night', eventMode: 'none' });
  private readonly geometry = new MeshGeometry({
    positions: new Float32Array([0, -5, 360, -5, 360, 175, 0, 175]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  private readonly uniforms = new UniformGroup({
    uPhase01: { value: defaultVisualPhase01, type: 'f32' },
    uCycleEnabled: { value: 1, type: 'f32' },
    uNightColor: { value: rgb(defaultDayNightMaterial.nightColor), type: 'vec3<f32>' },
    uNightOpacity: { value: defaultDayNightMaterial.nightOpacity, type: 'f32' },
    uTwilightColor: { value: rgb(defaultDayNightMaterial.twilightColor), type: 'vec3<f32>' },
    uTwilightOpacity: { value: defaultDayNightMaterial.twilightOpacity, type: 'f32' },
  }, { isStatic: true });
  // This program is owned, rather than fetched from GlProgram.from's shared cache.
  private readonly shader = new Shader({
    glProgram: new GlProgram({ name: 'geographic-day-night', vertex, fragment,
      preferredVertexPrecision: 'highp', preferredFragmentPrecision: 'highp' }),
    resources: { solarUniforms: this.uniforms },
  });
  private readonly mesh = new Mesh({ geometry: this.geometry, shader: this.shader, eventMode: 'none' });
  private material: DayNightMaterial = { ...defaultDayNightMaterial };
  private uniformUpdates = 0;
  private destroyed = false;

  constructor() {
    this.container.addChild(this.mesh);
  }

  setVisualFrame(frame: MapVisualFrame): void {
    if (this.destroyed) return;
    const phase = normalizeVisualPhase(frame.phase01);
    const cycle = frame.cycleEnabled === false ? 0 : 1;
    if (phase === this.uniforms.uniforms.uPhase01 && cycle === this.uniforms.uniforms.uCycleEnabled) return;
    this.uniforms.uniforms.uPhase01 = phase;
    this.uniforms.uniforms.uCycleEnabled = cycle;
    this.uniforms.update(); this.uniformUpdates++;
  }

  setMaterial(material: Readonly<DayNightMaterial>): void {
    if (this.destroyed) return;
    const next = normalizedMaterial(material);
    if (next.nightColor === this.material.nightColor && next.nightOpacity === this.material.nightOpacity
      && next.twilightColor === this.material.twilightColor && next.twilightOpacity === this.material.twilightOpacity) return;
    this.material = next;
    const uniforms = this.uniforms.uniforms;
    uniforms.uNightColor.set(rgb(next.nightColor));
    uniforms.uNightOpacity = next.nightOpacity;
    uniforms.uTwilightColor.set(rgb(next.twilightColor));
    uniforms.uTwilightOpacity = next.twilightOpacity;
    this.uniforms.update(); this.uniformUpdates++;
  }

  diagnostics() {
    return { geometryInstances: this.destroyed ? 0 : 1, vertices: this.destroyed ? 0 : 4,
      triangles: this.destroyed ? 0 : 2, uniformUpdates: this.uniformUpdates, destroyed: this.destroyed };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    // Mesh defaults to Texture.WHITE, which is borrowed and must survive teardown.
    this.mesh.destroy({ texture: false, textureSource: false });
    this.geometry.destroy(true);
    this.shader.destroy(true);
    this.container.destroy({ children: false });
  }
}
