import type { AmbientEngine } from './ambient-engine';

export interface AmbientVisibilityTarget extends EventTarget { readonly hidden: boolean }
type LifecycleEngine = Pick<AmbientEngine, 'setHidden'>;
const bindings = new WeakMap<LifecycleEngine, { target: AmbientVisibilityTarget; count: number; listener: () => void }>();

/** One visibility listener per engine, even if a host attaches twice.
 * Owner must still dispose its engine when the game/map session ends. */
export function attachAmbientVisibility(engine: LifecycleEngine, target: AmbientVisibilityTarget = document): () => void {
  let binding = bindings.get(engine);
  if (binding && binding.target !== target) throw new Error('A sessão de áudio já pertence a outro documento.');
  if (!binding) {
    const listener = () => engine.setHidden(target.hidden);
    binding = { target, count: 0, listener };
    target.addEventListener('visibilitychange', listener);
    bindings.set(engine, binding);
    listener();
  }
  binding.count++;
  let detached = false;
  return () => {
    if (detached) return;
    detached = true;
    const current = bindings.get(engine);
    if (!current || --current.count > 0) return;
    current.target.removeEventListener('visibilitychange', current.listener);
    bindings.delete(engine);
  };
}
