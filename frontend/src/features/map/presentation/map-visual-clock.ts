import { advanceVisualPhase, defaultVisualPhase01, normalizeVisualPhase } from './visual-cycle';

/** One presentation clock. Solar time consumes real visible elapsed time; particles
 * and opacity transitions consume a bounded delta. Neither reads campaign state. */
export class MapVisualClock {
  phase01: number;
  private previous?: number;
  private active = false;
  private paused = false;

  constructor(phase01 = defaultVisualPhase01) { this.phase01 = normalizeVisualPhase(phase01); }

  reset(): void { this.previous = undefined; }

  step(now: number, active: boolean, paused: boolean): { motionSeconds: number; elapsedSeconds: number } {
    if (active !== this.active || paused !== this.paused) this.reset();
    this.active = active; this.paused = paused;
    if (!active || !Number.isFinite(now)) { this.reset(); return { motionSeconds: 0, elapsedSeconds: 0 }; }
    const elapsedSeconds = this.previous === undefined ? 0 : Math.max(0, (now - this.previous) / 1000);
    this.previous = now;
    this.phase01 = advanceVisualPhase(this.phase01, elapsedSeconds, paused);
    return { motionSeconds: Math.min(.05, elapsedSeconds), elapsedSeconds };
  }
}
