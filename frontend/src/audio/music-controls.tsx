import { useEffect, useState } from 'react';
import type { AmbientEngine } from './ambient-engine';
import './ambient-controls.css';

export function MusicControls({ engine }: { engine: AmbientEngine | null }) {
  const [status, setStatus] = useState(() => engine?.getStatus().music ?? null);
  useEffect(() => {
    setStatus(engine?.getStatus().music ?? null);
    if (!engine) return;
    const timer = window.setInterval(() => setStatus(engine.getStatus().music), 1000);
    return () => window.clearInterval(timer);
  }, [engine]);
  const muted = status?.muted ?? false;
  const volume = status?.volume ?? .18;
  return <fieldset className="ambient-controls">
    <legend>Trilha</legend>
    <span>Elementary · Scott Buckley · CC BY 4.0</span>
    <button type="button" disabled={!engine} aria-pressed={muted} onClick={() => {
      if (!engine) return;
      engine.setMusicMuted(!engine.getStatus().music.muted);
      setStatus(engine.getStatus().music);
    }}>{muted ? 'Retomar trilha' : 'Silenciar trilha'}</button>
    <label>Volume <input type="range" min="0" max="100" aria-label="Volume da trilha"
      disabled={!engine} value={Math.round(volume * 100)} onChange={(event) => {
        if (!engine) return;
        engine.setMusicVolume(Number(event.target.value) / 100);
        setStatus(engine.getStatus().music);
      }} /><output>{Math.round(volume * 100)}%</output></label>
    {status?.state === 'failed' && <span role="status">Trilha indisponível. A ambiência continua disponível.</span>}
    {status?.state === 'missing' && <span role="status">Trilha não encontrada neste pacote.</span>}
  </fieldset>;
}
