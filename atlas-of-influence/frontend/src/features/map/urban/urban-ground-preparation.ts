import type { GroundClearingCity } from './urban-ground-geometry';

/** Advance only short, cooperative units of a bake, returning to the browser between slices. */
export function advanceGroundPreparation<T>(task: Iterator<void, T>, budgetMilliseconds = 4,
  now: () => number = () => performance.now()): { done: false; milliseconds: number } | { done: true; value: T; milliseconds: number } {
  const started = now();
  do {
    const result = task.next();
    const milliseconds = now() - started;
    if (result.done) return { done: true, value: result.value, milliseconds };
    if (milliseconds >= budgetMilliseconds) return { done: false, milliseconds };
  } while (true);
}

/** Compile constants once per chunk instead of validating/rebuilding every city's radius at every pixel. */
export function compileGroundClearings(cities: readonly GroundClearingCity[]): (x: number, y: number) => number {
  const fields = cities.map((city) => {
    const importance = Number.isFinite(city.rank) ? Math.max(0, Math.min(1, (6 - city.rank) / 6)) : 0;
    const supplied = typeof city.groundRadius === 'number' && Number.isFinite(city.groundRadius) && city.groundRadius > 0;
    const radius = supplied ? city.groundRadius! : city.capital ? .4 : .1 + importance * .26;
    return { x: city.point[0], y: city.point[1], radius, supplied,
      inner: radius * (supplied ? 1 : .22), outer: radius * (supplied ? 1.3 : 1) };
  });
  return (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
    let clearing = 0;
    for (const field of fields) {
      const dx = x - field.x; const dy = y - field.y;
      if (Math.abs(dx) >= field.outer || Math.abs(dy) >= field.outer) continue;
      const squared = dx * dx + dy * dy;
      if (squared <= field.inner * field.inner) return 1;
      if (squared >= field.outer * field.outer) continue;
      const distance = Math.sqrt(squared) / field.radius;
      const t = field.supplied ? (distance - 1) / .3 : (distance - .22) / .78;
      clearing = Math.max(clearing, 1 - t * t * (3 - 2 * t));
    }
    return clearing;
  };
}
