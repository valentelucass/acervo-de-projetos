import { Container, GlProgram, Mesh, MeshGeometry, Shader, UniformGroup } from 'pixi.js';
import type { Bounds, Coordinate } from '../geography/map-geometry';
import type { MapVisualFrame } from '../presentation/map-visual-types';
import { mapVisualModeLabels } from '../presentation/map-visual-types';
import { getMapVisualPreset } from '../presentation/map-visual-presets';
import { defaultVisualPhase01, illuminationForVisualFrame, normalizeVisualPhase } from '../presentation/visual-cycle';
import type { StreetLightSegment } from './city-street-light-geometry';
import { nightStreetScreenWidth } from './city-street-light-geometry';

export interface StreetNightView { bounds: Bounds; scale: number; zoom: number }
export const maximumVisibleStreetLights = 96;
interface Candidate { segment: StreetLightSegment; quad: number[] }
const streetStrength = .65;

const vertex = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
out vec2 vWorldPoint;
out float vOpacity;
out vec4 vColor;
void main() {
  vWorldPoint = aPosition;
  vOpacity = aUV.x;
  vColor = uColor * uWorldColorAlpha;
  mat3 matrix = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((matrix * vec3(aPosition, 1.)).xy, 0., 1.);
}`;
const fragment = /* glsl */ `#version 300 es
in vec2 vWorldPoint;
in float vOpacity;
in vec4 vColor;
uniform float uPhase01;
uniform float uCycleEnabled;
uniform vec3 uStreetColor;
uniform float uStreetIntensity;
out vec4 finalColor;
void main() {
  float phase = fract(uPhase01 + (vWorldPoint.x - 180.) / 360.);
  float latitudeDegrees = clamp(85. - vWorldPoint.y, -90., 90.);
  float latitude = radians(latitudeDegrees);
  float latitudeCosine = abs(latitudeDegrees) == 90. ? 0. : cos(latitude);
  float height = sin(latitude) * sin(radians(8.))
    - latitudeCosine * cos(radians(8.)) * cos(phase * 6.283185307179586);
  float night = 1. - smoothstep(-.12, .12, height);
  float alpha = vOpacity * night * uStreetIntensity * uCycleEnabled;
  finalColor = vec4(uStreetColor * alpha, alpha) * vColor;
}`;

function rgb(value: number): Float32Array {
  return new Float32Array([(value >> 16 & 255) / 255, (value >> 8 & 255) / 255, (value & 255) / 255]);
}
function point(value: Coordinate): boolean {
  return Array.isArray(value) && value.length === 2 && Number.isFinite(value[0]) && Number.isFinite(value[1])
    && value[0] >= 0 && value[0] <= 360 && value[1] >= -5 && value[1] <= 175;
}
function valid(segment: StreetLightSegment): boolean {
  return Boolean(segment) && typeof segment.id === 'string' && segment.id.trim().length > 0 && segment.id.length <= 4096
    && point(segment.a) && point(segment.b) && Number.isFinite(segment.width) && segment.width > 0
    && Number.isFinite(segment.opacity) && segment.opacity > 0 && segment.opacity <= 1
    && Number.isFinite(segment.priority) && segment.priority >= 0
    && (segment.a[0] !== segment.b[0] || segment.a[1] !== segment.b[1])
    // A world-seam crossing must already be split by the actual street source.
    && Math.abs(segment.a[0] - segment.b[0]) <= 180;
}
function compare(a: StreetLightSegment, b: StreetLightSegment): number {
  return a.priority - b.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    || a.a[0] - b.a[0] || a.a[1] - b.a[1] || a.b[0] - b.b[0] || a.b[1] - b.b[1]
    || a.width - b.width || b.opacity - a.opacity;
}
function footprint(segment: StreetLightSegment, scale: number): number[] | undefined {
  const dx = segment.b[0] - segment.a[0]; const dy = segment.b[1] - segment.a[1];
  const length = Math.hypot(dx, dy);
  const pixels = nightStreetScreenWidth(segment, scale);
  if (pixels <= 0) return;
  const halfWidth = pixels / (2 * scale);
  if (!Number.isFinite(halfWidth)) return;
  const nx = -dy / length * halfWidth; const ny = dx / length * halfWidth;
  return [segment.a[0] + nx, segment.a[1] + ny, segment.b[0] + nx, segment.b[1] + ny,
    segment.b[0] - nx, segment.b[1] - ny, segment.a[0] - nx, segment.a[1] - ny];
}
/** SAT against all rectangle edge normals, including rotated footprint corners. */
function intersectsFootprint(quad: readonly number[], bounds: Bounds): boolean {
  const axes = [[1, 0], [0, 1], [quad[2] - quad[0], quad[3] - quad[1]],
    [quad[6] - quad[0], quad[7] - quad[1]]];
  for (const [x, y] of axes) {
    let low = Infinity; let high = -Infinity;
    for (let index = 0; index < 8; index += 2) {
      const projection = quad[index] * x + quad[index + 1] * y;
      low = Math.min(low, projection); high = Math.max(high, projection);
    }
    const left = x >= 0 ? bounds.minX : bounds.maxX; const right = x >= 0 ? bounds.maxX : bounds.minX;
    const top = y >= 0 ? bounds.minY : bounds.maxY; const bottom = y >= 0 ? bounds.maxY : bounds.minY;
    if (high < left * x + top * y || low > right * x + bottom * y) return false;
  }
  return true;
}

/** CPU diagnostic/oracle; source opacity is applied once, without any new zoom LOD. */
export function streetNightAlphaAt(frame: MapVisualFrame, coordinate: readonly [number, number], opacity = 1): number {
  const light = illuminationForVisualFrame(frame, coordinate[0] - 180, 85 - coordinate[1]);
  return Math.max(0, Math.min(1, opacity)) * light.night01 * getMapVisualPreset(frame.mode).lights.nightIntensity * streetStrength;
}

/** One bounded world mesh from real, already physically clipped street segments. */
export class StreetNightLayer {
  readonly container = new Container({ label: 'civil-street-lights', eventMode: 'none' });
  private readonly geometry = new MeshGeometry({
    positions: new Float32Array(maximumVisibleStreetLights * 8),
    uvs: new Float32Array(maximumVisibleStreetLights * 8),
    indices: Uint32Array.from({ length: maximumVisibleStreetLights * 6 }, (_, index) =>
      Math.floor(index / 6) * 4 + [0, 1, 2, 0, 2, 3][index % 6]),
  });
  private readonly uniforms = new UniformGroup({
    uPhase01: { value: defaultVisualPhase01, type: 'f32' },
    uCycleEnabled: { value: 1, type: 'f32' },
    uStreetColor: { value: rgb(getMapVisualPreset('atlas-vivo').lights.warmColor), type: 'vec3<f32>' },
    uStreetIntensity: { value: getMapVisualPreset('atlas-vivo').lights.nightIntensity * streetStrength, type: 'f32' },
  }, { isStatic: true });
  private readonly shader = new Shader({
    glProgram: new GlProgram({ name: 'civil-street-lights', vertex, fragment,
      preferredVertexPrecision: 'highp', preferredFragmentPrecision: 'highp' }),
    resources: { streetUniforms: this.uniforms },
  });
  private readonly mesh = new Mesh({ geometry: this.geometry, shader: this.shader, eventMode: 'none' });
  private frame: MapVisualFrame = { mode: 'atlas-vivo', phase01: defaultVisualPhase01, paused: false, cycleEnabled: true };
  private selected: Candidate[] = [];
  private visible = 0;
  private geometryUpdates = 0;
  private materialUpdates = 0;
  private disposed = false;

  constructor() {
    this.mesh.blendMode = 'add'; this.container.addChild(this.mesh); this.container.visible = false;
  }

  update(segments: readonly StreetLightSegment[], view: StreetNightView): void {
    if (this.disposed) return;
    const bounds = view?.bounds;
    const validView = bounds && [bounds.minX, bounds.minY, bounds.maxX, bounds.maxY, view.scale, view.zoom].every(Number.isFinite)
      && bounds.minX < bounds.maxX && bounds.minY < bounds.maxY && view.scale > 0 && view.zoom > 0;
    const unique = new Map<string, StreetLightSegment>();
    if (validView) for (const segment of segments) {
      if (!valid(segment)) continue;
      const previous = unique.get(segment.id);
      if (!previous || compare(segment, previous) < 0) unique.set(segment.id, segment);
    }
    const next: Candidate[] = [];
    for (const segment of unique.values()) {
      const quad = footprint(segment, view.scale);
      if (quad && intersectsFootprint(quad, bounds)) next.push({ segment: { ...segment, a: [...segment.a], b: [...segment.b] }, quad });
    }
    next.sort((a, b) => compare(a.segment, b.segment)); next.length = Math.min(next.length, maximumVisibleStreetLights);
    const changed = next.length !== this.selected.length || next.some((entry, index) => {
      const previous = this.selected[index];
      return entry.segment.id !== previous.segment.id || entry.segment.opacity !== previous.segment.opacity
        || entry.quad.some((value, vertexIndex) => value !== previous.quad[vertexIndex]);
    });
    this.selected = next;
    if (changed) {
      const positions = this.geometry.positions; const opacity = this.geometry.uvs;
      for (const [index, entry] of next.entries()) {
        positions.set(entry.quad, index * 8);
        for (let vertex = 0; vertex < 4; vertex++) { opacity[index * 8 + vertex * 2] = entry.segment.opacity; opacity[index * 8 + vertex * 2 + 1] = 0; }
      }
      // Unused vertices share one active point so they cannot inflate mesh bounds.
      const anchor = next[0]?.quad ?? [0, 0];
      for (let index = next.length * 8; index < positions.length; index += 2) { positions[index] = anchor[0]; positions[index + 1] = anchor[1]; }
      this.geometry.indexCount = next.length * 6;
      this.geometry.getBuffer('aPosition').update(); this.geometry.getBuffer('aUV').update();
      this.geometryUpdates++;
    }
    this.refreshVisibility();
  }

  setVisualFrame(frame: MapVisualFrame): void {
    if (this.disposed) return;
    const next = { ...frame, mode: Object.hasOwn(mapVisualModeLabels, frame.mode) ? frame.mode : 'atlas-vivo',
      phase01: normalizeVisualPhase(frame.phase01), cycleEnabled: frame.cycleEnabled !== false } satisfies MapVisualFrame;
    const changed = next.phase01 !== this.frame.phase01 || next.mode !== this.frame.mode || next.cycleEnabled !== this.frame.cycleEnabled;
    this.frame = next;
    if (!changed) return;
    const material = getMapVisualPreset(next.mode).lights; const uniforms = this.uniforms.uniforms;
    uniforms.uPhase01 = next.phase01; uniforms.uCycleEnabled = next.cycleEnabled ? 1 : 0;
    uniforms.uStreetColor.set(rgb(material.warmColor)); uniforms.uStreetIntensity = material.nightIntensity * streetStrength;
    this.uniforms.update(); this.materialUpdates++;
    this.refreshVisibility();
  }

  private refreshVisibility(): void {
    this.visible = this.selected.filter(({ segment }) => {
      const middle: Coordinate = [(segment.a[0] + segment.b[0]) / 2, (segment.a[1] + segment.b[1]) / 2];
      return Math.max(...[segment.a, middle, segment.b].map((coordinate) => streetNightAlphaAt(this.frame, coordinate, segment.opacity))) > .001;
    }).length;
    this.mesh.visible = this.selected.length > 0 && this.frame.cycleEnabled !== false;
    this.container.visible = this.mesh.visible;
  }

  diagnostics() {
    return { selected: this.selected.length, visible: this.visible, allocated: this.disposed ? 0 : maximumVisibleStreetLights,
      maximum: maximumVisibleStreetLights, meshes: this.disposed ? 0 : 1, geometryUpdates: this.geometryUpdates,
      materialUpdates: this.materialUpdates, vertices: this.selected.length * 4, triangles: this.selected.length * 2 };
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.destroy({ texture: false, textureSource: false });
    this.geometry.destroy(true); this.shader.destroy(true); this.container.destroy({ children: false });
    this.selected = []; this.visible = 0;
  }
}
