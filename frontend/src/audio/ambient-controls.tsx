import { useEffect, useState } from 'react';
import type { AmbientEngine, AmbientEngineStatus } from './ambient-engine';
import './ambient-controls.css';

/** The host owns engine creation/disposal. Mounting controls never unlocks audio. */
export function AmbientControls({ engine }: { engine: AmbientEngine | null }) {
  const [status, setStatus] = useState<AmbientEngineStatus | null>(() => engine?.getStatus() ?? null);
  useEffect(() => {
    if (!engine) { setStatus(null); return; }
    setStatus(engine.getStatus());
    const timer = window.setInterval(() => setStatus(engine.getStatus()), 1000);
    return () => window.clearInterval(timer);
  }, [engine]);
  const volume = status?.volume ?? .45;
  const muted = status?.muted ?? false;
  const enabled = status?.activated && !status.needsGesture;
  return <fieldset className="ambient-controls">
    <legend>Som geral</legend>
    <button type="button" disabled={!engine} onClick={async () => {
      if (!engine) return;
      await engine.activate(); setStatus(engine.getStatus());
    }}>{engine ? enabled ? 'Som ativado' : 'Ativar som' : 'Preparando som…'}</button>
    <button type="button" aria-pressed={muted} disabled={!engine} onClick={() => {
      if (!engine) return;
      engine.setMuted(!engine.getStatus().muted); setStatus(engine.getStatus());
    }}>
      {muted ? 'Retomar som' : 'Silenciar'}
    </button>
    <label>Volume <input aria-label="Volume geral" type="range" min="0" max="100"
      value={Math.round(volume * 100)} disabled={!engine} onChange={(event) => {
        if (!engine) return;
        engine.setVolume(Number(event.target.value) / 100); setStatus(engine.getStatus());
      }} />
      <output>{Math.round(volume * 100)}%</output>
    </label>
    {status?.needsGesture && <span role="status">Clique em Ativar som para continuar.</span>}
    {status?.error && !status.needsGesture && <span role="status">Som indisponível. Tente ativar novamente.</span>}
  </fieldset>;
}
