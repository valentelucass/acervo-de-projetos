# Ambiência sonora — evidência de isolamento

22/10/2026, America/Sao_Paulo. Última rodada própria às **15:26**, suíte frontend integrada às **15:29**, saídas 0. Módulos e contratos congelados para integração; não é homologação auditiva ou desktop.

## Complemento Sempre dia — 16:21

Contrato consumido do Central: `MapVisualFrame.cycleEnabled?: boolean` (padrão true) e `illuminationForVisualFrame(frame, longitude, latitude)`. Com ciclo desabilitado, a iluminação efetiva enviada ao áudio é diurna no mundo inteiro. O mixer já prioriza `daylight01` sobre a fase; nenhuma regra nova, preferência persistida ou relógio foi acrescentado ao áudio. Persistência da opção e controles são responsabilidade do HUD/host.

**13/13 testes afetados em dois arquivos**, TypeScript próprio e lint dos arquivos alterados passaram às 16:21:42. Seis regressões acrescentadas cobrem: iluminação efetiva diurna apesar de fase guardada noturna, floresta/costa, troca em câmera parada, composição com o helper real nos três modos e nos dois hemisférios, e retorno à noite pausada ao reabilitar o ciclo. A troca da opção não repete as nove sondas geográficas, nem suprime vento/folhagem por ser uma pausa visual.

Arquivos: comentário do contrato em `audio/environment.ts`, `audio/environment.test.ts`, novo `audio/visual-frame.test.ts` e documentação própria. Apenas checks afetados foram executados nesta rodada. Assets, prévia offline anterior, backend e save permanecem fora desta alteração. Central/Desempenho integram o snapshot efetivo no renderer; a prova de composição pura não é audição nem conferência do aplicativo. Nenhuma UI, navegador ou processo do jogo foi aberto para esta verificação.

Comando alvo: `node node_modules/vitest/vitest.mjs run src/audio/environment.test.ts src/audio/visual-frame.test.ts`, na pasta frontend. TypeScript: `node node_modules/typescript/bin/tsc --project src/audio-preview/tsconfig.check.json --pretty false`. Lint restrito aos três arquivos TypeScript acima. Contrato final em [integration.md](integration.md#dianoite-e-modos).

## Implementado

Mixer Web Audio offline, ativado explicitamente por gesto; bases procedurais de vento, oceano, rebentação e folhagem, com gravações reais para gaivotas/aves. Zoom/posição/iluminação local modulam a mistura. Limites: quatro bases e até duas gravações; rampas em transições e fade cancelável antes de suspensão. Contexto/timers/nós/buffers pertencem à sessão; descarte idempotente. Nenhum relógio de campanha/solar, modelo ou chamada remota no mixer.

Adapter reutiliza água vetorial e callback de material pronto, nove amostras no máximo quatro vezes por segundo, cache invalidável. Sem provider vira unknown/vento. Água continental e baía marítima têm tratamento distinto; vegetação somente em terra física. Sampler recupera câmera finita após valor inválido. Loader só aceita origin do documento, limita arquivos, suporta falha parcial e cancela aborto/respostas grandes antes de lê-las.

Prévia single HTML com quatro cenas, zoom, posição ilustrativa, fase/longitude, ciclo de demonstração pausável, som/volume/mudo e créditos. MP3 embutidos; CSP impede conexões. Arte da paisagem é ilustração CSS, não cópia do renderer ou prova cartográfica.

## Validado

| Evidência | Resultado | Escopo |
| --- | --- | --- |
| Vitest `src/audio` | **50/50**, 6 arquivos | Engine 18; geografia 13; loader 10; ambiente/sampler 7; visibilidade 1; assets 1 |
| Vitest frontend completo às 15:29:24 | **375/375**, 38 arquivos | Fontes da rodada integrada naquele instante; não é execução do aplicativo |
| TypeScript `audio-preview/tsconfig.check.json` | saída 0 | Código/testes próprios e imports necessários; independente do app em edição |
| ESLint `src/audio src/audio-preview` | saída 0 | Arquivos próprios |
| DOM JSDOM 26.1.0, `test-controls.mjs` | **13 asserções**, saída 0 | Remount com mute true/volume .17 não escreve; preferências preservadas; só gesto de ativar chama activate |
| Hashes de quatro MP3 e cópias assets/public | iguais | 1.760.329 bytes por conjunto; fontes/CC0/URLs no JSON |
| JSON de proveniência assets/public | igual | 5.423 bytes; SHA-256 2466a9ab723632cb3cd57e190fdf530b0528b4b0dbe23f8f2ebf93b050f57ec1 |
| Builder de prévia | saída 0 | 2.368.722 bytes, quatro gravações embutidas, nenhuma dependência externa de runtime |
| Verificador global após integração do manifesto por Central | saída 0 | **736 arquivos, 317 entradas verificadas, 274 cópias**, incluindo sons e proveniência |

Vitest cobre ativação simultânea/repetida, criação única, pausa durante resume, retorno de hidden, mudo/zero volume, fade cancelável, teto de fontes, intervalos, encerramento natural de vozes, dispose antes/depois de promessas, decode tardio/falho, falha inicial/fechamento/retry sem duplicação, ganhos finitos e descarte. Web Audio foi **simulado**, com sampleRate reduzido nos testes; não houve medição real de saída acústica, memória, FPS ou latência.

O primeiro ensaio global excedeu o timeout do teste de assets por comparar dois buffers de 1,76 milhão de bytes via igualdade estrutural do Vitest. O teste foi corrigido para calcular SHA-256 de ambas as cópias contra o valor pinado, mantendo bytes/licença/fontes e sem aumentar timeout. Alvo passou em 191 ms totais; depois a suíte completa passou. Isso não alterou os arquivos de som nem o runtime.

Revisão independente de Qualidade encontrou e motivou correções concretas: remontagem de controles removia mudo (agora montagem só lê); câmera NaN contaminava cache (agora não é retida); Content-Length excessivo descartava resposta sem cancelar corpo (agora cancela sem bloquear); fonte de água inclui Bay de Havana (agora marítima). Probes independentes também exercitaram concorrência/cleanup. Registrar o parecer dessa frente separadamente da evidência local.

## Artefato entregue

`C:/Users/lucas/Documents/Codex/2026-10-22/atlas-of-influence-ambiencia-sonora/outputs/previa-sonora-atlas.html`

SHA-256 **7f673fa78f8b094c544e57405310a7daf3cac3ab1810bddc0202c3a8a25f955a**.

Abrir manualmente no navegador e clicar **Ativar som**. Começar baixo, comparar as quatro cenas e aguardar entradas esparsas das gravações. Mudar zoom/posição continuamente, testar volume zero/mudo, ocultar e retornar. A fase da demonstração pode ser pausada; longitude oposta muda a iluminação local mantendo a mesma fase global.

## Pendente e limites

- **Audição humana, decodificação MP3 real, automação de browser e WebView2 não validadas nesta frente.** A ferramenta CUA recusou a abertura `file://` e proibiu expressamente atingir o mesmo resultado por workaround, protocolo alternativo ou outra superfície. Não houve tentativa de contorno. JSDOM e testes puros são evidências distintas.
- Central está integrando `use-map-ambience.ts`/App/controles; Desempenho, câmera/sampler/iluminação local. Esta frente não editou esses arquivos, contratos globais, launcher, dist ou saves e não operou a janela pessoal. Integração das fontes não comprova execução na versão aberta.
- Central aplicou `docs/audio/manifest-entries.json` e os créditos nos globais; hash/bytes/cópias passaram no verificador final. README/STATES canônicos e checks integrados/build/CTest/QA do produto continuam com essa frente, respeitando a janela pessoal.
- Costa é aproximação sonora por nove amostras, não classe factual de praia; vegetação é material artístico. Gravações de outros lugares não representam espécies locais. Sem som noturno de fauna inventada; aves diurnas diminuem com pouca luz.

Próximo passo: consolidar integração pelas frentes donas, verificar assets no manifesto final, e avaliar som/decoder/lifecycle na aplicação conforme os limites aplicáveis. Não apresentar esta prévia negada como inspecionada por outra rota ou a integração como aprovação auditiva do usuário.

## Adição instrumental — 22/10, freeze 16:41

Entrega posterior ao checkpoint acima: **Elementary**, Scott Buckley, CC BY 4.0, MP3 oficial intacto com 5.472.312 bytes e 136,777143 s por frames. **36/36 testes afetados**, TypeScript/lint próprios saída 0 e **23 assertions JSDOM** para os controles gerais/música. Fonte, hash, contrato e evidências em [music.md](music.md). O hook foi alterado por esta frente sob autorização de Central nesta adição; App/menu/CSS e manifestos compartilhados permanecem com Central. Nenhuma reprodução real, inspeção auditiva ou nova prévia foi executada. Organização de caminhos, build e QA integrados são posteriores e precisam de evidência própria.

## Conferência nativa posterior — informação de Central, registrada em 22/10 às 17:11

Central confirmou smoke saída 0 em cópia exata da distribuição principal e menu Som exibindo Elementary/Scott Buckley/CC BY 4.0, volume geral 45% e trilha 18% em controles independentes. O clique explícito mudou **Ativar som** para **Som ativado**, sem erro visível de trilha/asset. Registro detalhado em [music.md](music.md). A confirmação cobre a interface observada por Central; não comprova audição humana, qualidade auditiva ou decoder por faixa. Esta frente apenas registrou a comunicação, sem operar app/preview ou alterar código/assets.
