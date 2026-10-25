# Ambiência natural — contrato de integração

22/10/2026. Módulos próprios implementados e testados em isolamento. Central integra app/controles; Desempenho integra câmera/providers. Este documento não comprova reprodução no host.

## Ownership e módulos

- `frontend/src/audio/ambient-engine.ts`: mixer Web Audio, sem DOM, geografia, rede ou relógio solar.
- `environment.ts`: envelopes contínuos de zoom e iluminação **local**, sampler limitado.
- `geography-adapter.ts`: consulta somente os providers físicos preparados e a classificação de vegetação fornecida pelo host.
- `recordings.ts`: carregamento inicial de quatro arquivos do mesmo origin local, cancelável.
- `lifecycle.ts`: um listener de visibilidade por engine, com detach idempotente.
- `ambient-controls.tsx`/`.css`: controles reutilizáveis; montagem/remontagem apenas lê preferências do mixer.
- `frontend/src/audio-preview/**`: demonstração separada, builder offline e ensaio DOM opcional. Não importar no produto.
- `frontend/public/audio/**`: quatro MP3 e proveniência. Sem mudança do manifesto global por esta frente.
- `assets/audio/**`: cópias de autoria byte-idênticas para o verificador; fragmento de manifesto em `docs/audio/manifest-entries.json`.

## Contrato estável

```ts
const { recordings, failures } = await loadAmbientRecordings({ signal });
const engine = createAmbientEngine({ recordings, seed: 713029 });
engine.setVolume(.45); // preferência inicial do host, não do popover
const detach = attachAmbientVisibility(engine);
// Apenas no botão do jogador:
await engine.activate();
// Encaminhamento imperativo, sem estado React por quadro:
engine.setMix(mix);
engine.setMuted(true);
engine.setVolume(.3);
// Cleanup do owner da sessão, nunca apenas ao fechar o popover:
detach();
await engine.dispose();
```

Carregar bytes antes de habilitar o botão. Não aguardar um download dentro do click antes de chamar `activate`, pois o gesto pode expirar. O loader aceita `signal?: AbortSignal`, `baseUrl?: URL`, `fetcher?: typeof fetch`; retorna `{recordings, failures}`. Não há cache global: uma carga por sessão pertence ao hook do host. Abort rejeita `AbortError`, preserva cancelamento mesmo se um fetcher ignorar o sinal e impede entrega tardia. Falhas individuais preservam os arquivos restantes. Se todos falharem, as bases procedurais ainda funcionam.

O hook deve abortar a carga ao desmontar e conferir o sinal antes de criar o engine; conservar o último mix recebido em ref enquanto a carga está pendente. A montagem em React StrictMode não pode deixar uma promessa antiga instalar um mixer depois do cleanup. Criar o objeto engine não cria `AudioContext`; somente `activate` cria/resume. Volume, mudo, visibilidade e montagem dos controles não desbloqueiam áudio.

`getStatus()` informa `activated`, `needsGesture`, `contextState`, `disposed`, `loopCount`, `activeVoices`, `volume`, `muted`, `hidden`, estados/erros de gravações e `error`. **activated significa solicitação de ativação**, não comprovação de som audível. Se `needsGesture`, mostrar o botão e aguardar novo gesto real. `activate` resolve sem lançar e relata falha no status. `dispose` é idempotente e compartilha fechamento em andamento, inclusive após falha de inicialização.

## Câmera, água e material

```ts
const sampler = createPreparedAmbientSampler({
  getPhysical: () => physicalPreparedOrUndefined,
  isVegetated: (worldPoint) => existingPreparedMaterial(worldPoint) === 'vegetation',
});
const mix = sampler.update({
  zoom, // câmera atual: 1..256
  center: [worldX, worldY],
  phase01: illumination.localPhase01,
  daylight01: illumination.daylight01,
}, performance.now());
onAmbientMix?.(mix);
```

`center` usa coordenadas **projetadas**, `[longitude+180, 85-latitude]`, extensão `[0..360, -5..175]`. `MapVisualSnapshot.focusLongitude/focusLatitude` são geográficos e precisam de projeção antes desse argumento. Usar o centro real da câmera, não o país selecionado ou a posição do cursor.

Chamar no relógio visual/eventos já existentes; o sampler não tem timer. Faz nove sondas no centro/arredores, no máximo quatro vezes por segundo, raio `min(.45,8/zoom)` graus projetados. Reutiliza a última classificação enquanto a câmera não se move significativamente. **Chamar `invalidate()` quando dados físicos ou classes de material ficarem prontos/mudarem, mesmo com a câmera parada.** Invalidar mantém o limite de frequência. Centro não finito volta a vento neutro e não contamina o cache da câmera seguinte.

Sem provider físico: `unknown`, sem mar/floresta presumidos. Com provider: `isWaterPrepared` é a autoridade de terra/água; consulta em `physical.lakes` distingue água continental. A coleção também contém o suplemento **Bahía de La Habana, featureClass Bay**: Bay permanece marítima. Lake, Alkaline Lake, Reservoir, River e polígonos continentais sem classe ficam sem surf/gaivotas. Rios lineares não ganham largura física.

`isVegetated` consulta apenas material já preparado do host e somente terra física. Não carregar PNG, rasterizar ou construir índices no callback. Vegetação é **classe artística existente**, não inventário botânico. Costa sonora é mistura de oceano e terra nessas nove amostras; não é classificação factual de praia nem média da tela inteira. O mixer não cria biomas, dados ecológicos ou regras de campanha.

## Dia/noite e modos

O host calcula `illuminationForVisualFrame(frame, longitude, latitude)` com o **mesmo MapVisualFrame** usado pela sombra/luzes. Passar `localPhase01` e `daylight01` dessa iluminação efetiva. Nunca passar `MapVisualFrame.phase01` global diretamente ao áudio ou recalcular `localIllumination` separadamente para o mixer. Convenção local: 0 meia-noite, .25 amanhecer, .5 meio-dia, .75 anoitecer. `daylight01` tem prioridade sobre a fase recebida.

**Sempre dia:** `MapVisualFrame.cycleEnabled?: boolean` assume `true` quando omitido. Com `false`, o helper do host retorna `localPhase01=.5`, `daylight01=1`, `night01=0`, `twilight01=0` para todo o mapa. O áudio continua diurno mesmo se a fase guardada do ciclo indicar noite; não guarda outra flag ou relógio. A preferência persistida pertence ao HUD/host, não ao mixer nem ao save de campanha. Ao religar o ciclo, o áudio acompanha a iluminação geográfica efetiva retomada pelo host.

Pausar ciclo congela a fase geográfica recebida; vento/mar/folhagem continuam. A pausa é independente de Sempre dia: uma noite pausada continua noturna com o ciclo habilitado, e Sempre dia permanece diurno mesmo com pausa ligada. Trocar a opção em câmera parada altera o mix de iluminação na próxima atualização, sem precisar invalidar ou consultar a geografia. Ocultar a página, silenciar ou volume zero pausa o áudio. Preferência de movimento reduzido não significa silêncio. Os modos Atlas Vivo, Operações e Cidades ao anoitecer compartilham o ambiente geográfico; trocar o estilo não troca fauna. Sem relógio solar no engine, avanço de meses, comandos C++ ou alteração de saves.

## Limites e transições

Quatro bases de ruído filtrado, com comprimentos distintos e modulação lenta; vento/mar estéreo decorrelacionado. As bases podem existir silenciosas, sem todas dominarem a mistura. Ganhos/pan/filtros usam rampas; revelar o lugar é contínuo por zoom. Master com compressor e headroom. Até duas gravações simultâneas, total de até seis fontes de áudio. Excertos gravados de até oito segundos com envelopes, offset/pan/taxa discretamente variados; o scheduler prioriza a afinidade dominante entre gaivotas e aves. Intervalos: gaivotas 9–22 s, aves 15–35 s, primeira entrada variável; bases não sintetizam pássaros.

Mute, volume zero e hidden cancelam novos eventos imediatamente e suspendem após fade de 90 ms. Retorno antes do fim cancela a suspensão. Dispose cancela fades/timer, para fontes, desconecta nós, descarta buffers e fecha contexto. Sem rede ou serviço remoto no engine. Loader usa exclusivamente arquivos do mesmo origin (`https://atlas.local` no host), com redirects/remotos rejeitados e limite de menos de 1 MB por arquivo; não requer servidor no runtime.

## Prévia e verificação

Builder: `node frontend/src/audio-preview/build-preview.mjs <caminho-absoluto-para-html>`. Verifica hashes antes de embutir os quatro MP3 em um HTML independente, com CSP `connect-src 'none'`. Abrir manualmente e clicar **Ativar som**. Comparar altitude, oceano, costa/gaivotas e floresta; variar zoom/posição/longitude/fase, silenciar/retomar, volume zero, ocultar/retornar, repetir ativação. A fase automática de 120 s desta página é apenas demonstração isolada; não é o relógio de 480 s do produto.

Comandos dos checks próprios (na pasta frontend):

```powershell
node node_modules/vitest/vitest.mjs run src/audio
node node_modules/typescript/bin/tsc --project src/audio-preview/tsconfig.check.json --pretty false
node node_modules/eslint/bin/eslint.js src/audio src/audio-preview
```

O ensaio DOM de remontagem usa `test-controls.mjs <caminho-absoluto-para-jsdom/lib/api.js>` com JSDOM 26.1.0 em pasta de ferramentas temporárias. É teste de componentes, não browser, decoder ou audição. JSDOM não integra o manifesto/runtime do jogo.

Status/evidências e limites em [validation.md](validation.md). Central mantém README/STATES e conduz build/host após integrar; esta frente não operou a janela pessoal, dist, saves ou build desktop.

## Trilha instrumental — adição de 22/10 às 16:41

O engine passa a admitir uma trilha local de Scott Buckley, com `setMusicVolume`, `setMusicMuted`, `status.music` e `MusicControls`. Os controles existentes agora se chamam **Som geral**, pois seu volume e mute governam também a música. A trilha tem ganho/mute próprios e compartilha contexto, ativação explícita, visibilidade e dispose. O hook foi atualizado por autorização de Central para preloads e persistência de preferências, sem persistir ativação. Contrato, fontes, arquivos fixados e limites em [music.md](music.md). A prévia HTML antiga cobre somente natureza; não foi regenerada nem aberta para esta entrega.
