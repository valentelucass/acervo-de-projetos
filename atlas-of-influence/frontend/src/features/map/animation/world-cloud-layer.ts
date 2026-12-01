import { Container, Sprite, Texture } from 'pixi.js';
import { activeWorldCloudStyles, maximumVisibleWorldClouds, visibleWorldClouds, worldCloudCandidateKey,
  worldCloudCandidates, worldCloudSeed,
  worldCloudStyles } from './world-cloud-geometry';
import type { WorldCloudAnchor, WorldCloudPlacement, WorldCloudStyleId, WorldCloudView } from './world-cloud-geometry';
import type { MapVisualFrame } from '../presentation/map-visual-types';
import { sampleMapVisualLighting } from '../presentation/map-visual-presets';
import { illuminationForVisualFrame } from '../presentation/visual-cycle';

interface CloudSprite { sprite: Sprite; id?: string }
export interface WorldCloudStyleAsset {
  id: WorldCloudStyleId;
  image: string;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The preparation/verifier pipeline pins bytes; runtime accepts only the known local sprite index. */
export function readWorldCloudStyleIndex(value: unknown): WorldCloudStyleAsset[] {
  if (!record(value) || value.schemaVersion !== 1 || !Array.isArray(value.styles)
    || value.styles.length !== worldCloudStyles.length) throw new Error('O índice de nuvens está inválido.');
  const ids = new Set<string>();
  const result: WorldCloudStyleAsset[] = [];
  for (const style of value.styles) {
    if (!record(style) || typeof style.id !== 'string' || ids.has(style.id)) {
      throw new Error('O estilo de nuvem está inválido.');
    }
    const expected = worldCloudStyles.find((candidate) => candidate.id === style.id);
    if (!expected || style.width !== expected.width || style.height !== expected.height
      || typeof style.image !== 'string' || !/^[a-z0-9-]+\.png$/.test(style.image)
      || !Number.isSafeInteger(style.bytes) || Number(style.bytes) <= 0
      || typeof style.sha256 !== 'string' || !/^[a-f\d]{64}$/.test(style.sha256)) {
      throw new Error('Os metadados de nuvem estão inválidos.');
    }
    ids.add(style.id);
    result.push({ id: expected.id, image: style.image, width: expected.width, height: expected.height,
      bytes: Number(style.bytes), sha256: style.sha256 });
  }
  return result;
}

/** World child: its parent applies the same camera transform as terrain and cities. */
export class WorldCloudLayer {
  readonly container = new Container();
  private readonly abort = new AbortController();
  private readonly sprites: CloudSprite[] = [];
  private candidates: WorldCloudAnchor[] = [];
  private candidateKey?: string;
  private placements: WorldCloudPlacement[] = [];
  private view?: WorldCloudView;
  private readonly textures = new Map<WorldCloudStyleId, Texture>();
  private readonly bitmaps = new Map<WorldCloudStyleId, ImageBitmap>();
  private started = false;
  private disposed = false;
  private elapsedSeconds = 0;
  private visualFrame?: MapVisualFrame;

  constructor(private readonly requestRender: () => void = () => {}, private readonly seed = worldCloudSeed) {
    this.container.eventMode = 'none';
  }

  update(view: WorldCloudView): void {
    if (this.disposed) return;
    this.view = view;
    if (!this.started) { this.started = true; void this.load(); }
    this.position();
  }

  /** Material-only update; the caller owns repainting the current visual tick. */
  setVisualFrame(frame: MapVisualFrame): void {
    if (this.disposed) return;
    const previous = this.visualFrame;
    const cycleEnabled = frame.cycleEnabled !== false;
    if (previous && previous.mode === frame.mode && Object.is(previous.phase01, frame.phase01)
      && previous.paused === frame.paused && previous.cycleEnabled === cycleEnabled) return;
    this.visualFrame = { mode: frame.mode, phase01: frame.phase01, paused: frame.paused, cycleEnabled };
    // Phase changes shade the current placement snapshot without touching wind or candidate caches.
    for (const cloud of this.sprites) {
      if (!cloud.sprite.visible) continue;
      const placement = this.placements.find((candidate) => candidate.renderId === cloud.id);
      if (placement) cloud.sprite.tint = this.cloudTint(placement);
    }
  }

  animate(deltaSeconds: number): void {
    if (this.disposed || !this.view) return;
    this.elapsedSeconds += Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(.05, deltaSeconds)) : 0;
    this.position();
  }

  diagnostics(): { visible: number; allocated: number; groupsVisible: number; stylesReady: number; visibleStyles: WorldCloudStyleId[];
    first?: { id: string; groupId: string; renderId: string; style: WorldCloudStyleId;
      x: number; y: number; width: number; screenWidth: number } } {
    const first = this.placements[0];
    return { visible: this.sprites.filter(({ sprite }) => sprite.visible).length, allocated: this.sprites.length,
      groupsVisible: new Set(this.placements.map(({ anchor }) => anchor.groupId)).size,
      stylesReady: this.textures.size, visibleStyles: [...new Set(this.placements.map(({ anchor }) => anchor.style))],
      first: first ? { id: first.anchor.id, groupId: first.anchor.groupId,
        renderId: first.renderId, style: first.anchor.style,
        x: first.point[0], y: first.point[1], width: first.anchor.width,
        screenWidth: first.anchor.width * (this.view?.scale ?? 0) } : undefined };
  }

  private async load(): Promise<void> {
    try {
      const directory = `${import.meta.env.BASE_URL}art/clouds/`;
      const response = await fetch(directory + 'cloud-styles-v1.json', { signal: this.abort.signal });
      if (!response.ok || this.disposed) return;
      const styles = readWorldCloudStyleIndex(await response.json());
      if (this.disposed) return;
      const activeIds = new Set<WorldCloudStyleId>(activeWorldCloudStyles.map((style) => style.id));
      await Promise.all(styles.filter((style) => activeIds.has(style.id))
        .map((style) => this.loadStyle(directory, style)));
    } catch { /* Atmospheric decoration may be absent if the optional local index fails. */ }
  }

  private async loadStyle(directory: string, style: WorldCloudStyleAsset): Promise<void> {
    let bitmap: ImageBitmap | undefined;
    let texture: Texture | undefined;
    try {
      const response = await fetch(directory + style.image, { signal: this.abort.signal });
      if (!response.ok || this.disposed) return;
      bitmap = await createImageBitmap(await response.blob());
      if (this.disposed || bitmap.width !== style.width || bitmap.height !== style.height) {
        bitmap.close(); return;
      }
      texture = Texture.from(bitmap);
      texture.source.scaleMode = 'nearest';
      this.bitmaps.set(style.id, bitmap); this.textures.set(style.id, texture);
      // Ownership transfers to the maps before publishing or invoking the render callback.
      bitmap = undefined; texture = undefined;
      this.position(); this.requestRender();
    } catch {
      texture?.destroy(true); bitmap?.close();
      // A missing style does not prevent the other local variants from appearing.
    }
  }

  private position(): void {
    const view = this.view;
    if (!view || !this.textures.size || this.disposed) return;
    // Only source-cell membership is cached; wind positions and exact viewport culling stay live.
    const candidateKey = worldCloudCandidateKey(view.bounds, view.zoom, this.seed, this.elapsedSeconds);
    if (candidateKey !== this.candidateKey) {
      this.candidates = worldCloudCandidates(view.bounds, view.zoom, this.seed, this.elapsedSeconds);
      this.candidateKey = candidateKey;
    }
    this.placements = visibleWorldClouds(this.candidates.filter((anchor) => this.textures.has(anchor.style)),
      view.bounds, view.zoom, this.elapsedSeconds);
    const free = [...this.sprites];
    const used = new Set<CloudSprite>();
    const desired = new Set(this.placements.map((placement) => placement.renderId));
    // Preserve the same Sprite for an identity that remains visible across camera changes.
    for (const placement of this.placements) {
      const texture = this.textures.get(placement.anchor.style)!;
      let cloud = this.sprites.find((item) => item.id === placement.renderId);
      if (!cloud) cloud = free.find((item) => !used.has(item)
        && !desired.has(item.id ?? ''));
      if (!cloud && this.sprites.length < maximumVisibleWorldClouds) {
        const sprite = new Sprite(texture); sprite.anchor.set(.5); sprite.eventMode = 'none';
        this.container.addChild(sprite); cloud = { sprite }; this.sprites.push(cloud);
      }
      if (!cloud) continue;
      used.add(cloud); cloud.id = placement.renderId;
      const { sprite } = cloud;
      if (sprite.texture !== texture) sprite.texture = texture;
      sprite.visible = true; sprite.position.set(...placement.point); sprite.alpha = placement.alpha;
      sprite.tint = this.cloudTint(placement);
      sprite.scale.set(placement.anchor.flipX * placement.anchor.width / texture.width,
        placement.anchor.height / texture.height);
    }
    for (const cloud of this.sprites) if (!used.has(cloud)) cloud.sprite.visible = false;
  }

  private cloudTint(placement: WorldCloudPlacement): number {
    const frame = this.visualFrame;
    if (!frame) return 0xffffff;
    const illumination = illuminationForVisualFrame(frame, placement.point[0] - 180, 85 - placement.point[1]);
    return sampleMapVisualLighting(frame.mode, illumination).cloudTint;
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true; this.abort.abort();
    this.container.removeFromParent();
    this.container.destroy({ children: true, texture: false, textureSource: false });
    this.textures.forEach((texture) => texture.destroy(true)); this.bitmaps.forEach((bitmap) => bitmap.close());
    this.textures.clear(); this.bitmaps.clear();
    this.sprites.length = 0; this.candidates.length = 0; this.candidateKey = undefined;
    this.placements.length = 0; this.view = undefined; this.visualFrame = undefined;
  }
}
