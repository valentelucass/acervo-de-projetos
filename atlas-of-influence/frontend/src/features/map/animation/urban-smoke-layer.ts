import { Container, Graphics } from 'pixi.js';
import { selectUrbanSmokeAnchors, urbanSmokeCycleSeconds, urbanSmokeDelta, urbanSmokePuff,
  urbanSmokePuffsPerEmitter } from './urban-smoke-geometry';
import type { UrbanSmokeAnchor } from './urban-smoke-geometry';

export type { UrbanSmokeAnchor } from './urban-smoke-geometry';

type VisibleAnchor = UrbanSmokeAnchor & { opacity?: number };
interface Emitter { anchor: VisibleAnchor; puffs: Graphics[]; active: boolean }

/** Decorative chimney puffs. The owner places this container in world space and drives its clock. */
export class UrbanSmokeLayer {
  readonly container = new Container();
  private readonly emitters: Emitter[] = [];
  private elapsedSeconds = 0;
  private disposed = false;

  constructor() { this.container.eventMode = 'none'; this.container.visible = false; }

  update(anchors: readonly VisibleAnchor[]): void {
    if (this.disposed) return;
    const selected = selectUrbanSmokeAnchors(anchors);
    const ids = new Set(selected.map((anchor) => anchor.id));
    for (const emitter of this.emitters) emitter.active = false;
    for (const anchor of selected) {
      let emitter = this.emitters.find((entry) => entry.anchor.id === anchor.id)
        ?? this.emitters.find((entry) => !ids.has(entry.anchor.id) && !entry.active);
      if (!emitter) {
        const puffs = Array.from({ length: urbanSmokePuffsPerEmitter }, () => {
          // Draw once; animation changes only transforms, alpha and visibility.
          const puff = new Graphics().rect(-.5, -.3, .72, .5).fill({ color: 0xcdd9da, alpha: .65 })
            .rect(-.2, -.45, .66, .6).fill({ color: 0xeee9d8, alpha: .85 });
          puff.eventMode = 'none'; this.container.addChild(puff); return puff;
        });
        emitter = { anchor, puffs, active: false }; this.emitters.push(emitter);
      }
      emitter.anchor = anchor; emitter.active = true;
    }
    this.container.visible = selected.length > 0;
    this.placePuffs();
  }

  animate(deltaSeconds: number): void {
    if (this.disposed || !this.container.visible) return;
    this.elapsedSeconds = (this.elapsedSeconds + urbanSmokeDelta(deltaSeconds)) % urbanSmokeCycleSeconds;
    this.placePuffs();
  }

  private placePuffs(): void {
    for (const emitter of this.emitters) for (const [index, puff] of emitter.puffs.entries()) {
      const state = emitter.active ? urbanSmokePuff(emitter.anchor, index, this.elapsedSeconds) : undefined;
      puff.visible = Boolean(state && state.alpha > .001);
      if (!state) continue;
      puff.position.set(...state.point); puff.scale.set(state.width); puff.alpha = state.alpha * (emitter.anchor.opacity ?? 1);
    }
  }

  diagnostics(): { emitters: number; puffs: number; allocated: number } {
    return { emitters: this.emitters.filter((emitter) => emitter.active).length,
      puffs: this.emitters.reduce((sum, emitter) => sum + emitter.puffs.filter((puff) => puff.visible).length, 0),
      allocated: this.emitters.reduce((sum, emitter) => sum + emitter.puffs.length, 0) };
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true; this.container.removeFromParent(); this.container.destroy({ children: true });
    this.emitters.length = 0;
  }
}
