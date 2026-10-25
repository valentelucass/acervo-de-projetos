import { describe, expect, it } from 'vitest';
import { cityClearing } from './urban-ground-geometry';
import type { GroundClearingCity } from './urban-ground-geometry';
import { advanceGroundPreparation, compileGroundClearings } from './urban-ground-preparation';

describe('cooperative ground preparation', () => {
  it('returns control when its budget expires, preserves progress and publishes only a completed result', () => {
    const worked: number[] = [];
    function* prepare() {
      for (let row = 0; row < 20; row++) { worked.push(row); yield; }
      return 'complete';
    }
    let clock = 0; const now = () => clock++;
    const task = prepare();
    const first = advanceGroundPreparation(task, 4, now);
    expect(first.done).toBe(false);
    expect(worked).toEqual([0, 1, 2, 3]);
    let result = first;
    while (!result.done) result = advanceGroundPreparation(task, 4, now);
    expect(result.value).toBe('complete');
    expect(worked).toEqual(Array.from({ length: 20 }, (_, index) => index));
  });

  it('keeps compiled clearings equivalent to the existing geographical field, including fades and overlaps', () => {
    const cities: GroundClearingCity[] = [
      { id: 'a', name: 'A', code: 'BRA', point: [133, 108], rank: 1.3, capital: false, groundRadius: .63 },
      { id: 'b', name: 'B', code: 'BRA', point: [133.6, 108.2], rank: 2, capital: false },
      { id: 'c', name: 'C', code: 'BRA', point: [132.8, 108.3], rank: NaN, capital: true, groundRadius: 0 },
    ];
    const sample = compileGroundClearings(cities);
    for (let y = 107; y <= 109; y += .037) for (let x = 132; x <= 135; x += .043) {
      expect(sample(x, y)).toBeCloseTo(cityClearing([x, y], cities), 12);
    }
    expect(sample(NaN, 108)).toBe(0);
    expect(compileGroundClearings([])(133, 108)).toBe(0);
    expect(sample(133, 108)).toBe(1);
  });
});
