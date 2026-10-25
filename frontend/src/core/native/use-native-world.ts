import { useEffect, useRef, useState } from 'react';
import { createNativeClient } from './bridge';
import type { CommandInput, Snapshot } from './bridge';
import { previewSnapshot } from './preview';

export function useNativeWorld() {
  const client = useRef(createNativeClient(window.atlas_command));
  const [snapshot, setSnapshot] = useState<Snapshot>(previewSnapshot);
  const [status, setStatus] = useState<'preview' | 'connecting' | 'native' | 'error'>(
    client.current.connected ? 'connecting' : 'preview',
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);

  useEffect(() => {
    if (!client.current.connected) return;
    let active = true;
    client.current.execute('get_snapshot').then((next) => {
      if (active) { setSnapshot(next); setStatus('native'); }
    }).catch((error: unknown) => {
      if (active) {
        setStatus('error');
        setNotice(error instanceof Error ? error.message : 'Falha ao conectar à simulação.');
      }
    });
    return () => { active = false; };
  }, []);

  async function execute(command: CommandInput) {
    if (status !== 'native' || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setNotice('');
    try {
      setSnapshot(await client.current.execute(command));
      if (command === 'save') setNotice('Partida salva localmente.');
      if (command === 'load') setNotice('Partida carregada.');
      if (typeof command === 'object' && command.command === 'apply_policy') setNotice('Política aplicada. O mundo avançou um mês.');
      if (typeof command === 'object' && command.command === 'cabinet.appoint') setNotice('Ministro nomeado. O mês da campanha não mudou.');
      if (typeof command === 'object' && command.command === 'cabinet.dismiss') setNotice('Ministro dispensado. O mês da campanha não mudou.');
    } catch (error: unknown) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível concluir o comando.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return { snapshot, status, busy, notice, execute };
}
