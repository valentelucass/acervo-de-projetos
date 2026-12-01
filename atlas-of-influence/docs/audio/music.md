# Trilha instrumental local

Implementada nas fontes em 22/10/2026; freeze da frente às 16:41, America/Sao_Paulo. Build, organização de diretórios e execução no host ficam com Central. A versão já aberta não recebe este recurso automaticamente.

## Seleção e licença

**Elementary**, de **Scott Buckley**, publicada em **24/07/2017**. Piano instrumental intimista escolhido para acompanhar exploração e leitura do mapa nos três modos. A adequação artística e o equilíbrio com a ambiência ainda dependem de audição humana.

- Fonte primária: https://www.scottbuckley.com.au/library/elementary/
- MP3 oficial: https://www.scottbuckley.com.au/library/wp-content/uploads/2017/07/sb_elementary.mp3
- Condições do autor: https://www.scottbuckley.com.au/library/using-this-music/
- Licença aberta **CC BY 4.0**, inclusive uso comercial com atribuição: https://creativecommons.org/licenses/by/4.0/
- Crédito: `'Elementary' by Scott Buckley - released under CC-BY 4.0. www.scottbuckley.com.au`

Trata-se de música sob licença aberta. Não se afirma que partitura, projeto de produção ou fontes musicais estejam disponíveis como software open source. Não há indicação de endosso ao jogo pelo autor.

## Arquivo e distribuição

`assets/audio/music/elementary-scott-buckley.mp3` e `frontend/public/audio/music/elementary-scott-buckley.mp3` são cópias byte a byte do MP3 oficial. Não houve corte, normalização ou transcodificação. Em cada pasta, `provenance.json` contém fonte/autoria/licença/versão/hash e `credits.txt` acompanha o crédito legível.

| Propriedade | Resultado |
| --- | --- |
| Bytes | 5.472.312 |
| SHA-256 | `4fbdcb27a1412782f6422d1bf6f3544cf88d751c35387daf4b44dff50856cae4` |
| Formato | MPEG-1 Layer III, 320 kbps, estéreo, 44.100 Hz |
| Duração codificada | 136,777143 segundos, incluindo padding |
| Verificação estrutural | ID3 + 5.236 frames MPEG completos, sem payload truncado |

O loader usa exclusivamente `audio/music/elementary-scott-buckley.mp3` do origin da aplicação, aceita menos de 8 MB, rejeita redirecionamentos/origens externas e respeita cancelamento. Nenhum endereço remoto do autor é consultado durante a partida. A decodificação aceita no máximo 180 segundos. O limite é validado após a decodificação; o asset distribuído é fixado por hash.

As três entradas propostas para o manifesto global estão em [music-manifest-entries.json](music-manifest-entries.json). Crédito para os avisos globais em [music-third-party-notices.md](music-third-party-notices.md). Central é o autor dos manifestos compartilhados e de README/STATES.

## Reprodução e controles

- `createAmbientEngine({ recordings, music, preferences, onPreferencesChange })`: `music` recebe bytes já carregados. Construir o engine e montar controles não criam contexto nem iniciam reprodução. Só `activate()`, chamado no clique do jogador, desbloqueia o contexto compartilhado.
- `setMusicVolume(0..1)` e `setMusicMuted(boolean)` controlam apenas a trilha. `getStatus().music` informa state, volume, muted, activeVoices e error. `MusicControls({engine})` apresenta os controles e crédito no slot Som, após os controles gerais.
- **Som geral** controla master, portanto afeta natureza e música. A trilha tem volume inicial **18%**, multiplicado pelo master inicial **45%**. O silêncio e o volume da trilha não alteram as preferências gerais.
- Uma faixa integral repete com fades de três segundos em cada ponta. Há no máximo **uma voz musical**, além das quatro camas e até duas gravações naturais. A faixa não troca ao mudar modo, câmera ou fase solar.
- O módulo musical não cria RAF, interval ou timeout. As transições são agendadas no relógio de áudio; a repetição usa `onended`. Os controles consultam status a cada segundo apenas enquanto montados.
- A visibilidade, master mudo/zero e retomada usam o lifecycle existente. A suspensão do contexto preserva a posição musical. Silenciar apenas a trilha reduz seu ganho suavemente e mantém uma voz silenciosa; ela volta na posição corrente. Dispose para a fonte, desconecta nós e descarta o buffer. Falha da música mantém a ambiência utilizável.
- Preferências locais `atlas.audio.v1`: volume/muted/musicVolume/musicMuted, incluindo valores explícitos false/zero. Nunca se persiste ativação. Abrir outra sessão exige novo clique mesmo com volumes restaurados. Storage indisponível não bloqueia o controle da sessão. Não altera campanha/save ou domínio C++.

`use-map-ambience.ts` foi atualizado por esta frente com autorização de Central para preloads paralelos, restauração e persistência. App/menu/CSS e reorganização de caminhos permanecem sob seus respectivos autores.

## Verificação desta entrega

Em 22/10, às 16:39–16:41:

- **36/36 testes** nos quatro arquivos afetados `ambient-engine.test.ts`, `recordings.test.ts`, `preferences.test.ts` e `music-assets.test.ts`. Cobrem gesto, voz limitada/repetição, independência de preferências, hidden/retorno/dispose, falha e dispose durante decode, loader local/limite, persistência de silêncio/zero e hash/atribuição dos assets.
- TypeScript no escopo de áudio e ESLint de áudio/hook: saída 0.
- **23 assertions JSDOM** dos dois controles: montagem/remontagem preserva valores sem setters nem ativação; clique na trilha altera apenas sua preferência. JSDOM 26.1.0 permanece ferramenta temporária, sem dependência nova no jogo.
- Leitura estrutural do MP3, hashes das cópias e proveniência verificados; reprodução/decodificação real não foram executadas por esta frente.
- Após a incorporação das entradas por Central, `node tools/verify-assets.mjs` saiu 0 às 16:42: **756 arquivos, 329 entradas verificadas, 282 cópias publicadas**. O manifesto global contém as três entradas da trilha.

Não houve lançamento de app, automação de browser/preview, alteração de saves ou build desktop. A restrição anterior sobre a prévia permanece respeitada. Testes usam um AudioContext simulado; não comprovam decoder WebView2, volume percebido, desempenho medido ou aprovação artística. Esses aceites são distintos e ficam pendentes da verificação permitida no produto e audição humana.

## Conferência nativa comunicada por Central — 22/10, registro às 17:11

Central informou a conferência da integração em cópia exata da distribuição principal, com smoke saída 0. No menu **Som**, a interface exibiu **Elementary / Scott Buckley / CC BY 4.0**, volume geral **45%** e trilha **18%**, com controles independentes. O clique explícito em **Ativar som** mudou o estado visível para **Som ativado**, sem erro visível de trilha ou asset.

Esta é evidência de interface e ativação visível reportada pelo responsável pela integração; esta frente não operou o aplicativo nem repetiu o ensaio. Não comprova audição humana, qualidade/balanço auditivo ou decodificação individual da faixa. Esses pontos permanecem pendentes. Código e assets continuaram congelados; somente este registro foi acrescentado.
