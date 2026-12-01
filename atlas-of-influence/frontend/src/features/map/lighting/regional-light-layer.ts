import { BufferImageSource, Container, GlProgram, Mesh, MeshGeometry, Shader, UniformGroup } from 'pixi.js';
import type { MapVisualFrame } from '../presentation/map-visual-types';
import type { PreparedPhysicalGeography } from '../geography/physical-geography';
import type { PhysicalLightCoverage } from './physical-light-mask';
import { preparePhysicalLightCoverage } from './physical-light-mask';
import { getMapVisualPreset } from '../presentation/map-visual-presets';
import { defaultVisualPhase01, illuminationForVisualFrame, normalizeVisualPhase } from '../presentation/visual-cycle';
import { regionalLightScaleOpacity } from './regional-night-light-source';
import type { RegionalNightLightGrid } from './regional-night-light-source';

// Two gutter texels remove tile-edge erosion from the stitched mask. Only the
// conservative interior is copied, keeping a shared, geographic pixel lattice.
const tileInterior = 252;
const tileSize = 256;
const columns = 16;
const rows = 8;
const maskWidth = columns * tileInterior;
const maskHeight = rows * tileInterior;
const tileSpan = 22.5;
const gutter = 2 * tileSpan / tileInterior;
const maskBytes = maskWidth * maskHeight;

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
  vWorldPoint = aPosition;
  vColor = uColor * uWorldColorAlpha;
  mat3 matrix = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((matrix * vec3(aPosition, 1.)).xy, 0., 1.);
}`;

const fragment = /* glsl */ `#version 300 es
in vec2 vWorldPoint;
in vec4 vColor;
uniform sampler2D uNightField;
uniform sampler2D uPhysicalMask;
uniform float uPhase01;
uniform float uCycleEnabled;
uniform float uScaleOpacity;
uniform vec3 uLightColor;
uniform float uLightStrength;
out vec4 finalColor;
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
void main() {
  if (uCycleEnabled < .5 || uScaleOpacity <= 0.) { finalColor = vec4(0.); return; }
  vec2 uv = vec2(fract(vWorldPoint.x / 360.), (vWorldPoint.y + 5.) / 180.);
  float land = texture(uPhysicalMask, uv).r;
  if (land < .99) { finalColor = vec4(0.); return; }
  float measured = texture(uNightField, uv).r;
  // Artistic display curve only. Zero measured brightness stays exactly zero;
  // there is no economic/population proxy or newly invented luminous settlement.
  float density = min(1., pow(max(measured, 0.), .58) * 2.6);
  density = floor(density * 12. + .5) / 12.;
  density *= .9 + .1 * hash(floor(vec2(fract(uv.x) * 360., vWorldPoint.y) * 8.));
  float localPhase = fract(uPhase01 + (vWorldPoint.x - 180.) / 360.);
  float latitudeDegrees = clamp(85. - vWorldPoint.y, -90., 90.);
  float latitude = radians(latitudeDegrees);
  float latitudeCosine = abs(latitudeDegrees) == 90. ? 0. : cos(latitude);
  float height = sin(latitude) * sin(radians(8.))
    - latitudeCosine * cos(radians(8.)) * cos(localPhase * 6.283185307179586);
  float night = 1. - smoothstep(-.12, .12, height);
  float alpha = density * night * uLightStrength * uScaleOpacity;
  finalColor = vec4(uLightColor * alpha, alpha) * vColor;
}`;

function rgb(value: number): Float32Array {
  return new Float32Array([(value >> 16 & 255) / 255, (value >> 8 & 255) / 255, (value & 255) / 255]);
}

/** Display amplitude before the small geographic grain, for bounded CPU probes. */
export function regionalLightAmountAt(measured: number, frame: MapVisualFrame,
  point: readonly [number, number], zoom: number): number {
  if (!Number.isFinite(measured) || measured <= 0) return 0;
  const density = Math.floor(Math.min(1, Math.pow(Math.min(1, measured), .58) * 2.6) * 12 + .5) / 12;
  return density * illuminationForVisualFrame(frame, point[0] - 180, 85 - point[1]).night01
    * getMapVisualPreset(frame.mode).lights.nightIntensity * regionalLightScaleOpacity(zoom);
}

function zeroSource(): BufferImageSource {
  return new BufferImageSource({ resource: new Uint8Array(4), width: 4, height: 1,
    format: 'r8unorm', alphaMode: 'no-premultiply-alpha', scaleMode: 'nearest',
    addressMode: 'clamp-to-edge', autoGenerateMipmaps: false });
}

interface MaskPreparation {
  physical: PreparedPhysicalGeography;
  revision: number;
  atlas: Uint8Array;
  tile: number;
  generator?: Generator<void, PhysicalLightCoverage>;
}

/**
 * One geographic quad displaying observed 2016 brightness as artistic civil glow.
 * The owner supplies the sole clock and cooperative preparation budget. Unknown
 * physical coverage is dark; no camera or phase change rebuilds the physical mask.
 */
export class RegionalLightLayer {
  readonly container = new Container({ label: 'regional-night-lights', eventMode: 'none' });
  private readonly geometry = new MeshGeometry({
    positions: new Float32Array([0, -5, 360, -5, 360, 175, 0, 175]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  private field = zeroSource();
  private mask = zeroSource();
  private readonly uniforms = new UniformGroup({
    uPhase01: { value: defaultVisualPhase01, type: 'f32' },
    uCycleEnabled: { value: 1, type: 'f32' },
    uScaleOpacity: { value: 1, type: 'f32' },
    uLightColor: { value: rgb(getMapVisualPreset('atlas-vivo').lights.warmColor), type: 'vec3<f32>' },
    uLightStrength: { value: getMapVisualPreset('atlas-vivo').lights.nightIntensity, type: 'f32' },
  }, { isStatic: true });
  private readonly shader = new Shader({
    glProgram: new GlProgram({ name: 'regional-night-lights', vertex, fragment,
      preferredVertexPrecision: 'highp', preferredFragmentPrecision: 'highp' }),
    resources: { regionalUniforms: this.uniforms, uNightField: this.field,
      uNightFieldSampler: this.field.style, uPhysicalMask: this.mask, uPhysicalMaskSampler: this.mask.style },
  });
  private readonly mesh = new Mesh({ geometry: this.geometry, shader: this.shader, eventMode: 'none' });
  private source?: RegionalNightLightGrid;
  private physical?: PreparedPhysicalGeography;
  private physicalRevision = -1;
  private preparation?: MaskPreparation;
  private frame: MapVisualFrame = { mode: 'atlas-vivo', phase01: defaultVisualPhase01, paused: false };
  private ready = false;
  private maskBuilds = 0;
  private completedMaskBuilds = 0;
  private uniformUpdates = 0;
  private destroyed = false;

  constructor() {
    this.mesh.blendMode = 'add';
    this.container.addChild(this.mesh);
    this.refreshVisibility();
  }

  setSource(data: RegionalNightLightGrid): void {
    if (this.destroyed || this.source === data) return;
    if (data.width !== 360 || data.height !== 180 || data.values.length !== 64800) {
      throw new RangeError('A iluminação regional precisa da grade histórica validada de 360×180.');
    }
    this.source = data;
    const next = new BufferImageSource({ resource: data.values, width: data.width, height: data.height,
      format: 'r8unorm', alphaMode: 'no-premultiply-alpha', scaleMode: 'linear',
      addressModeU: 'repeat', addressModeV: 'clamp-to-edge', autoGenerateMipmaps: false });
    const previous = this.field;
    this.field = next;
    this.shader.resources.uNightField = next;
    this.shader.resources.uNightFieldSampler = next.style;
    previous.destroy();
    this.refreshVisibility();
  }

  setPhysicalGeography(physical: PreparedPhysicalGeography | undefined, revision: number): void {
    if (this.destroyed || physical === this.physical && revision === this.physicalRevision) return;
    this.physical = physical; this.physicalRevision = revision;
    this.ready = false;
    this.preparation?.generator?.return({ bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
      width: 1, height: 1, coverage: new Uint8Array(1) });
    this.preparation = undefined;
    // Drop an obsolete atlas before allocating its replacement. The old physical
    // revision is never displayed while the next one is being prepared.
    const previous = this.mask;
    this.mask = zeroSource();
    this.shader.resources.uPhysicalMask = this.mask;
    this.shader.resources.uPhysicalMaskSampler = this.mask.style;
    previous.destroy();
    if (physical) {
      this.maskBuilds++;
      this.preparation = { physical, revision, atlas: new Uint8Array(maskBytes), tile: 0 };
    }
    this.refreshVisibility();
  }

  update(view: { zoom: number }): void {
    if (this.destroyed) return;
    const opacity = regionalLightScaleOpacity(view.zoom);
    if (opacity !== this.uniforms.uniforms.uScaleOpacity) {
      this.uniforms.uniforms.uScaleOpacity = opacity;
      this.uniforms.update(); this.uniformUpdates++;
    }
    this.refreshVisibility();
  }

  setVisualFrame(frame: MapVisualFrame): void {
    if (this.destroyed) return;
    const phase = normalizeVisualPhase(frame.phase01);
    const enabled = frame.cycleEnabled !== false;
    if (phase === this.frame.phase01 && enabled === (this.frame.cycleEnabled !== false) && frame.mode === this.frame.mode) return;
    this.frame = { ...frame, phase01: phase, cycleEnabled: enabled };
    const material = getMapVisualPreset(frame.mode).lights;
    this.uniforms.uniforms.uPhase01 = phase;
    this.uniforms.uniforms.uCycleEnabled = enabled ? 1 : 0;
    this.uniforms.uniforms.uLightColor.set(rgb(material.warmColor));
    this.uniforms.uniforms.uLightStrength = material.nightIntensity;
    this.uniforms.update(); this.uniformUpdates++;
    this.refreshVisibility();
  }

  /** Returns true while more cooperative physical work remains. No RAF is created. */
  advancePreparation(budgetMs = 4): boolean {
    if (this.destroyed || !this.preparation) return false;
    if (!Number.isFinite(budgetMs) || budgetMs <= 0) return true;
    const deadline = performance.now() + budgetMs;
    const pending = this.preparation;
    do {
      if (!pending.generator) {
        const x = pending.tile % columns, y = Math.floor(pending.tile / columns);
        pending.generator = preparePhysicalLightCoverage(pending.physical, {
          minX: x * tileSpan - gutter, minY: -5 + y * tileSpan - gutter,
          maxX: (x + 1) * tileSpan + gutter, maxY: -5 + (y + 1) * tileSpan + gutter,
        }, tileSize, tileSize);
      }
      const step = pending.generator.next();
      if (step.done) {
        const tile = step.value;
        const targetX = pending.tile % columns * tileInterior;
        const targetY = Math.floor(pending.tile / columns) * tileInterior;
        for (let row = 0; row < tileInterior; row++) {
          const offset = (row + 2) * tileSize + 2;
          pending.atlas.set(tile.coverage.subarray(offset, offset + tileInterior), (targetY + row) * maskWidth + targetX);
        }
        pending.generator = undefined;
        pending.tile++;
        if (pending.tile === columns * rows) {
          const next = new BufferImageSource({ resource: pending.atlas, width: maskWidth, height: maskHeight,
            format: 'r8unorm', alphaMode: 'no-premultiply-alpha', scaleMode: 'nearest',
            addressModeU: 'repeat', addressModeV: 'clamp-to-edge', autoGenerateMipmaps: false });
          const previous = this.mask;
          this.mask = next;
          this.shader.resources.uPhysicalMask = next;
          this.shader.resources.uPhysicalMaskSampler = next.style;
          previous.destroy();
          this.ready = true; this.completedMaskBuilds++;
          this.preparation = undefined;
          this.refreshVisibility();
          return false;
        }
      }
    } while (performance.now() < deadline);
    return true;
  }

  private refreshVisibility(): void {
    this.container.visible = !this.destroyed && !!this.source && this.ready
      && this.frame.cycleEnabled !== false && this.uniforms.uniforms.uScaleOpacity > 0;
  }

  diagnostics() {
    return { ready: this.ready, pending: !!this.preparation, maskBuilds: this.maskBuilds,
      completedMaskBuilds: this.completedMaskBuilds, maskTilesComplete: this.preparation?.tile ?? (this.ready ? columns * rows : 0),
      maskWidth, maskHeight, maskBytes: this.ready || this.preparation ? maskBytes : 0,
      sourceBytes: this.source ? 64800 : 0,
      textureBytes: this.destroyed ? 0 : (this.ready ? maskBytes : 4) + (this.source ? 64800 : 4),
      geometryBuilds: this.destroyed ? 0 : 1, selectedQuad: this.container.visible ? 1 : 0,
      uniformUpdates: this.uniformUpdates, physicalRevision: this.physicalRevision, destroyed: this.destroyed };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true; this.ready = false;
    this.container.visible = false;
    this.preparation = undefined; this.source = undefined; this.physical = undefined;
    this.mesh.destroy({ texture: false, textureSource: false });
    this.geometry.destroy(true); this.shader.destroy(true);
    this.field.destroy(); this.mask.destroy();
    this.container.destroy({ children: false });
  }
}
