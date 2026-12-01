import { describe, expect, it } from 'vitest';
import { MapVisualClock } from './map-visual-clock';

describe('the shared map presentation clock', () => {
  it('uses an uncapped visible solar interval and a bounded particle interval', () => {
    const clock = new MapVisualClock(); clock.step(0, true, false);
    expect(clock.step(1000, true, false)).toEqual({ motionSeconds: .05, elapsedSeconds: 1 });
    expect(clock.phase01).toBeCloseTo(.5 + 1 / 480, 12);
  });
  it('discards hidden intervals and resumes from a fresh baseline', () => {
    const clock = new MapVisualClock(); clock.step(0, true, false); clock.step(1000, true, false);
    const phase = clock.phase01; clock.step(2000, false, false); clock.step(122000, true, false);
    expect(clock.phase01).toBe(phase); clock.step(123000, true, false);
    expect(clock.phase01).toBeCloseTo(phase + 1 / 480, 12);
  });
  it('pauses only the sun and never catches up on manual resume', () => {
    const clock = new MapVisualClock(); clock.step(0, true, false); clock.step(1000, true, false);
    const phase = clock.phase01; clock.step(2000, true, true);
    expect(clock.step(122000, true, true).motionSeconds).toBe(.05);
    expect(clock.phase01).toBe(phase); clock.step(123000, true, false);
    expect(clock.phase01).toBe(phase); clock.step(124000, true, false);
    expect(clock.phase01).toBeCloseTo(phase + 1 / 480, 12);
  });
  it('supports explicit motion/visibility baseline reset without changing phase', () => {
    const clock = new MapVisualClock(.9); clock.step(0, true, false); clock.reset(); clock.step(999999, true, false);
    expect(clock.phase01).toBeCloseTo(.9, 12);
  });
});
