import { expect, it } from 'vitest';
import { attachAmbientVisibility } from './lifecycle';

it('attaches one visibility listener and removes it only after the last owner detaches', () => {
  const target = Object.assign(new EventTarget(), { hidden: true });
  const values: boolean[] = [];
  const engine = { setHidden(value: boolean) { values.push(value); } };
  const first = attachAmbientVisibility(engine, target);
  const second = attachAmbientVisibility(engine, target);
  expect(values).toEqual([true]);
  target.hidden = false;
  target.dispatchEvent(new Event('visibilitychange'));
  expect(values).toEqual([true, false]);
  first(); first();
  target.hidden = true;
  target.dispatchEvent(new Event('visibilitychange'));
  expect(values).toEqual([true, false, true]);
  second();
  target.hidden = false;
  target.dispatchEvent(new Event('visibilitychange'));
  expect(values).toEqual([true, false, true]);
});
