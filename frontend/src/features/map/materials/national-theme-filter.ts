import { Filter, GlProgram, Texture, UniformGroup, defaultFilterVert } from 'pixi.js';
import type { FilterSystem, RenderSurface } from 'pixi.js';
import { balanceMapNoDataColor, balanceMapStyle } from './map-balance-style';
import type { BalanceMapPattern } from './map-balance-style';

export interface NationalThemeView { x: number; y: number; scale: number }
type Rgba = readonly [number, number, number, number];

const patternIds: Record<BalanceMapPattern, number> = {
  lines: 0, grid: 1, dots: 2, crosses: 3, chevrons: 4, weave: 5, brackets: 6, crosshatch: 7,
};
const noDataRgb = new Float32Array([
  ((balanceMapNoDataColor >> 16) & 255) / 255,
  ((balanceMapNoDataColor >> 8) & 255) / 255,
  (balanceMapNoDataColor & 255) / 255,
]);
const periodPx = 16;

const fragment = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec3 uView;
uniform vec3 uNoDataColor;
uniform float uPattern;

float stroke(float distanceFromLine) {
  return 1.0 - smoothstep(0.48, 1.05, distanceFromLine);
}
float repeatDistance(float coordinate) {
  return abs(mod(coordinate + 8.0, 16.0) - 8.0);
}
float patternAt(vec2 p, float pattern) {
  vec2 cell = mod(p + 8.0, 16.0) - 8.0;
  if (pattern < 0.5) return stroke(repeatDistance(p.x + p.y));
  if (pattern < 1.5) return max(stroke(abs(cell.x)), stroke(abs(cell.y)));
  if (pattern < 2.5) return 1.0 - smoothstep(1.15, 1.8, length(cell));
  if (pattern < 3.5) return max(stroke(abs(cell.x)) * (1.0 - smoothstep(3.0, 3.6, abs(cell.y))),
    stroke(abs(cell.y)) * (1.0 - smoothstep(3.0, 3.6, abs(cell.x))));
  if (pattern < 4.5) return stroke(repeatDistance(p.y - abs(cell.x) * 0.65));
  if (pattern < 5.5) {
    float diagonal = stroke(repeatDistance(p.x + p.y));
    float reverse = stroke(repeatDistance(p.x - p.y));
    float alternation = mod(floor((p.x + 8.0) / 16.0) + floor((p.y + 8.0) / 16.0), 2.0);
    return mix(diagonal, reverse, alternation);
  }
  if (pattern < 6.5) {
    float sides = stroke(abs(abs(cell.x) - 3.2)) * (1.0 - smoothstep(3.0, 3.6, abs(cell.y)));
    float caps = stroke(abs(abs(cell.y) - 3.2)) * smoothstep(1.5, 2.1, abs(cell.x))
      * (1.0 - smoothstep(3.2, 3.8, abs(cell.x)));
    return max(sides, caps);
  }
  return max(stroke(repeatDistance(p.x + p.y)), stroke(repeatDistance(p.x - p.y)));
}

void main() {
  vec4 source = texture(uTexture, vTextureCoord);
  if (source.a <= 0.0 || uPattern < -0.5) {
    finalColor = source;
    return;
  }
  vec3 pigment = source.rgb / source.a;
  // Account for an 8-bit premultiplied framebuffer's rounding at antialiased edges.
  float tolerance = (0.7 / 255.0) / source.a + 0.5 / 255.0;
  bool noData = all(lessThanEqual(abs(pigment - uNoDataColor), vec3(tolerance)));
  vec2 screen = vTextureCoord * uInputSize.xy + uOutputFrame.xy;
  vec2 world = (screen - uView.xy) / uView.z;
  // Sixteen logical pixels, anchored at world origin rather than the filter bounds.
  vec2 patternPosition = world * uView.z;
  float ink = patternAt(patternPosition, noData ? 7.0 : uPattern);
  float strength = noData ? 0.38 : 0.25;
  finalColor = vec4(source.rgb * (1.0 - ink * strength), source.a);
}
`;

function safeView(view: NationalThemeView): NationalThemeView {
  return {
    x: Number.isFinite(view.x) ? view.x : 0,
    y: Number.isFinite(view.y) ? view.y : 0,
    scale: Number.isFinite(view.scale) && view.scale > 0 ? view.scale : 1,
  };
}

function patternId(index: number | null): number {
  return index === null ? -1 : patternIds[balanceMapStyle(index).pattern];
}

function smoothstep(low: number, high: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}
const modulo = (value: number, divisor: number) => ((value % divisor) + divisor) % divisor;
const stroke = (distance: number) => 1 - smoothstep(.48, 1.05, distance);
const repeatDistance = (coordinate: number) => Math.abs(modulo(coordinate + 8, periodPx) - 8);

function patternAt(x: number, y: number, pattern: number): number {
  const cx = modulo(x + 8, periodPx) - 8; const cy = modulo(y + 8, periodPx) - 8;
  if (pattern === 0) return stroke(repeatDistance(x + y));
  if (pattern === 1) return Math.max(stroke(Math.abs(cx)), stroke(Math.abs(cy)));
  if (pattern === 2) return 1 - smoothstep(1.15, 1.8, Math.hypot(cx, cy));
  if (pattern === 3) return Math.max(stroke(Math.abs(cx)) * (1 - smoothstep(3, 3.6, Math.abs(cy))),
    stroke(Math.abs(cy)) * (1 - smoothstep(3, 3.6, Math.abs(cx))));
  if (pattern === 4) return stroke(repeatDistance(y - Math.abs(cx) * .65));
  if (pattern === 5) return modulo(Math.floor((x + 8) / periodPx) + Math.floor((y + 8) / periodPx), 2)
    ? stroke(repeatDistance(x - y)) : stroke(repeatDistance(x + y));
  if (pattern === 6) return Math.max(stroke(Math.abs(Math.abs(cx) - 3.2)) * (1 - smoothstep(3, 3.6, Math.abs(cy))),
    stroke(Math.abs(Math.abs(cy) - 3.2)) * smoothstep(1.5, 2.1, Math.abs(cx)) * (1 - smoothstep(3.2, 3.8, Math.abs(cx))));
  return Math.max(stroke(repeatDistance(x + y)), stroke(repeatDistance(x - y)));
}

/** CPU color oracle for visual probes. Input/output use premultiplied, normalized RGBA. */
export function nationalThemeColorAt(index: number | null, source: Rgba,
  screen: readonly [number, number], view: NationalThemeView): Rgba {
  const pattern = patternId(index);
  if (source[3] <= 0 || pattern < 0) return source;
  const tolerance = (.7 / 255) / source[3] + .5 / 255;
  const missing = noDataRgb.every((component, channel) => Math.abs(source[channel] / source[3] - component) <= tolerance);
  const camera = safeView(view);
  const x = (screen[0] - camera.x) / camera.scale * camera.scale;
  const y = (screen[1] - camera.y) / camera.scale * camera.scale;
  const multiplier = 1 - patternAt(x, y, missing ? 7 : pattern) * (missing ? .38 : .25);
  return [source[0] * multiplier, source[1] * multiplier, source[2] * multiplier, source[3]];
}

class NationalThemePass extends Filter {
  override apply(manager: FilterSystem, input: Texture, output: RenderSurface, clear: boolean): void {
    try {
      super.apply(manager, input, output, clear);
    } finally {
      // Pixi 8.22 retains these borrowed pooled-target bindings after drawing.
      // Release their listeners before resize can destroy the input target;
      // the shared renderer bind group, sampler and textures remain owned by Pixi.
      const group = this.groups[0];
      group.setResource(Texture.EMPTY.source, 1);
      group.setResource(Texture.EMPTY.source.style, 2);
    }
  }
}

/**
 * One decorative pass for the national-fill container; borders remain outside it.
 * Install as that container's sole filter with no filtered ancestor: Pixi's final
 * uOutputFrame then supplies root-screen coordinates. No geometry or masks are made.
 */
export class NationalThemeFilter {
  readonly filter: Filter;
  private readonly uniforms: UniformGroup<{
    uView: { value: Float32Array; type: 'vec3<f32>' };
    uNoDataColor: { value: Float32Array; type: 'vec3<f32>' };
    uPattern: { value: number; type: 'f32' };
  }>;
  private currentPattern = -1;
  private currentView: NationalThemeView = { x: 0, y: 0, scale: 1 };
  private destroyed = false;

  constructor() {
    this.uniforms = new UniformGroup({
      uView: { value: new Float32Array([0, 0, 1]), type: 'vec3<f32>' },
      uNoDataColor: { value: noDataRgb.slice(), type: 'vec3<f32>' },
      uPattern: { value: -1, type: 'f32' },
    }, { isStatic: true });
    this.filter = new NationalThemePass({
      glProgram: new GlProgram({ vertex: defaultFilterVert, fragment, name: 'national-theme-ink',
        preferredFragmentPrecision: 'highp' }),
      resources: { themeUniforms: this.uniforms },
      resolution: 'inherit', antialias: 'inherit', padding: 0, clipToViewport: true,
    });
    this.filter.enabled = false;
  }

  setTheme(index: number | null): void {
    if (this.destroyed) return;
    const next = patternId(index);
    if (this.currentPattern === next) return;
    this.currentPattern = next;
    this.filter.enabled = next >= 0;
    this.uniforms.uniforms.uPattern = next;
    this.uniforms.update();
  }

  setView(view: NationalThemeView): void {
    if (this.destroyed) return;
    const next = safeView(view);
    if (next.x === this.currentView.x && next.y === this.currentView.y && next.scale === this.currentView.scale) return;
    this.currentView = next;
    const vector = this.uniforms.uniforms.uView;
    vector[0] = next.x; vector[1] = next.y; vector[2] = next.scale;
    this.uniforms.update();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    // Only the program/resources created here; input/framebuffer textures belong to Pixi.
    this.filter.destroy(true);
  }
}
