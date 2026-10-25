# Revisão independente — gabinete, dados, modos visuais e ambiência

Data: 22/10/2026, America/Sao_Paulo. Responsável: Atlas of Influence | Qualidade do código.
Projeto: `C:/Users/lucas/OneDrive/Documentos/projetos/atlas-of-influence`.

## Estado da revisão

**Rodada atual encerrada no recorte independente: manifesto consolidado, probes pós-organização e divisas pretas contínuas conferidos, sem achado funcional aberto.** As duas divergências de hash em testes de áudio foram reconciliadas. O novo pedido humano de linha preta simples foi verificado na fonte e em capturas focais; o material anterior de contorno duplo/tracejado permanece somente como histórico. Gabinete, dados, máscara/campo regional e Sempre dia mantêm os resultados técnicos registrados abaixo; o gate integrado do host continua com o Central. Dois defeitos concretos encontrados por esta frente — load não atômico e mix stale ao alternar Sempre dia em movimento reduzido — foram corrigidos pelos autores e retestados com aprovação. O parecer RC2b é histórico: seu macro persistente em zoom 256 foi superado pelo requisito regional = 0 no detalhe.

**Gabinete agregado por autorização humana às 16h26:** o novo escopo permite mudanças no motor, WorldState, bridge/schema e persistência, com autor exclusivo do engine no Revisor e TSbridge/painel no Central. Portanto os hashes de domínio intactos das rodadas antigas abaixo não são mais requisito de aceite desta extensão. Auditor independente Astra/máximo foi alocado, sem editar fontes ou operar partida. Gate prioritário: nomear/demitir sem avançar mês, revisão contra reexecução, avanço mensal determinístico e salvar/carregar gabinete novo/legado. Referências factuais e retratos de líderes reais permanecem separados dos personagens/efeitos fictícios e fora do save de campanha.

**Organização das fontes concluída:** um autor exclusivo moveu 112 arquivos em duas fases, encerradas às 16h56. `frontend/src` mantém somente `main.tsx` na raiz; App, código nativo e funcionalidades foram agrupados em pastas. O domínio C++ e seus includes foram agrupados em `domain`. Os probes foram suspensos durante os movimentos e retomados nos checkpoints liberados. O manifesto consolidado foi conferido às 17h02; caminhos/hashes antigos permanecem como evidência histórica. README/STATES, empacotamento e QA nativo continuam com o Central.

| Frente | Situação independente atual |
| --- | --- |
| Gabinete/motor/persistência | 26 grupos focais aprovados, incluindo load adversarial 10/10, matriz 144 cenários, legado/rollback/mês/replay |
| Contrato C++→TS/ações/HUD | Snapshots reais e handlers/painel/hook aprovados em memória; sem achado aberto no recorte |
| Relógio/lifecycle/Always dia | 50 testes focais + probes de um RAF, retomada, descarte/abort e mix imediato aprovados |
| NASA/WB/IBGE | Formato, bytes/proveniência, identidade e consumidores conferidos; fatos/proxy/simulação separados |
| Divisas | Linha preta contínua simples conferida no helper/consumidor e em mundo/BRA/CHN; ensaio focal autoral 7/7. Material duplo anterior superado |
| Trilha | Distribuição/hash/crédito e contrato conferidos; sem decoder nativo ou audição humana nesta frente |
| Máscara/campo regional | JSONs finais aprovados e cinco PNGs integrados inspecionados; sem raios/fendas artificiais; fonte/camadas/LOD coerentes |
| Organização backend | 13/13 fontes conferidas: seis idênticas e sete apenas com rewrite de includes; CMake/destinos conferidos |
| Organização frontend | Consolidado final aprovado às 17h02: 125 destinos, 112 moves, 381 imports e 14 URLs válidos; dois testes reparados conferidos separadamente |

Conferência pós-organização: C++ 13/13 fontes, seis idênticas e sete somente com rewrite de includes; zero diferenças de corpo, fix do load e SQL preservados, CMake aponta aos três novos destinos. Probes reais do frontend de ações/crossdecode/Sempre dia passaram nos novos caminhos. Na primeira leitura dos mapas parciais, dois hashes de testes de áudio divergiam; o consolidado final `0456273064db4b435f3ded796821cb87b1d0f67a419310ba9e1b1fb9af2b42b7` passou às 17h02, com 125 destinos existentes, 112 origens antigas ausentes, 381 imports relativos e 14 URLs de assets válidos. Os dois testes em `src/audio` foram restaurados byte a byte e conferidos contra `path-repairs.json`, ambos coincidentes. O consolidado exclui essas reparações que não resultaram em mudança final, por isso suas contagens diferem das transições parciais. O organizador reportou também TypeScript/lint e 596/596 testes em 55 arquivos; esta frente não repetiu a suíte global. Evidências `cabinet-post-organization.json`, `frontend-post-organization.json` e `path-repairs-result.json` no pacote atual. Alterações posteriores de estilo serão registradas em checkpoint separado.

Não se afirma aprovação integrada do host, desempenho medido ou aceite artístico humano. Esta frente não operou a partida pessoal.

### Gabinete — achado corrigido e retestado

Às 16h38, um harness C++ independente fora do repositório reproduziu falha de atomicidade de `load`: mundo demo com o código BRA substituído por ARG e gabinete vazio é aceito por `SaveRepository`; `CommandBridge.load` retorna erro durante a serialização do gabinete, mas `simulation_` já foi substituída e o `get_snapshot` seguinte também falha. A campanha anterior deveria permanecer disponível quando o carregamento falha. O achado foi encaminhado ao autor e ao Central às 16h40, sem edição de fonte nesta revisão. A fonte às 16h42 passou a construir o snapshot e executar `.dump()` antes do commit; autor reportou regressões ARG/UTF-8 e 1/1 teste afetado aprovado. **Reteste independente às 16h44: aprovado.** Dez corrupções de save (incluindo ARG/UTF-8, enum, revisão, metadados e data futura) retornaram erro preservando exatamente campanha e decisões. A matriz adicional de 144 combinações de caixa/indicadores/mandato de nove ministros sociais passou sem divergências. Evidência: `quality-final-2026-10-22/cabinet-adversarial-results.json`; manifesto de fontes inclui bridge `481d4aceb74d6a2f...` antes da reorganização.

O contrato publicado usa `expectedMonth` e revisão decimal por país em nomeação/demissão; nove ministérios, três candidatos fictícios por posição e permanência até demissão. **Snapshots reais C++ de gabinete vago e nomeado passaram no decoder TS**. Probe independente do painel/hook confirmou guards uint64 exatos, bloqueio síncrono de duplo clique/save/load durante pending, erro stale preservando snapshot sem retry, compatibilidade de snapshot legado sem cabinet e storage bloqueado. São execuções em memória; não QA do painel no WebView2.

**Fechamento C++/SQLite às 16h49: 26 grupos focais aprovados, zero falhas.** A fixture v1 foi criada diretamente de `001_initial.sql`, migrada para v2 e comparada integralmente, incluindo ordem de colunas/perfis e uint64; nove vagas por país e nenhum efeito/penalidade no próximo mês. Reabertura v2 preserva titular, mandato e revisão `UINT64_MAX`. Uma migração deliberadamente interrompida reverte tabelas/version; retry recupera o mundo integral. Bridge confirmou nomeação/substituição/demissão no mesmo mês, custos 1,00/1,75/0,75, revisões 1/2/3 e recusa atômica de replay, candidato cruzado, cargo inválido, revisão malformada e mês desatualizado; outros três países permanecem intactos. Manifesto de 13 fontes ainda idêntico às 16h49, antes dos movimentos. Evidências `quality-final-2026-10-22/cabinet-legacy-results.json` e `cabinet-source-verification.json`. O autor reporta separadamente CTest 5/5; não duplicamos a suíte global nem executamos desktop.

### Rodada regional — verificação após autoria

Autoria de fonte/LOD com Cidades, integração com Desempenho e gate final com Central; o Revisor audita dados existentes e sua natureza real/simulada/proxy. Esta frente mantém leitura independente e escreve somente este relatório no repositório, sem alterar autores, UI, build, processos ou partida.

| Critério atual | Evidência exigida após freeze |
| --- | --- |
| Desenvolvimento/densidade | Base existente identificada; distinguir medida real, estado simulado e proxy cartográfico; não inventar dado regional como fato |
| Iluminação ampla | Área difusa visível fora das casas, com coerência geográfica e campo solar local; não apenas novos pontos nos centros |
| Terra/água | Máscara física cobre a área distribuída, incluindo costa, baía, lago, ilhas e buracos; checar só o centro de uma mancha não basta |
| Aproximação | Fade contínuo até regional = 0 no detalhe, mesmo sem atlas/seleção/fachadas; nesse nível só estruturas reais podem acender |
| Orçamento | Orçamento declarado para o novo quad/máscara, preservando o pool de fachadas; uso limitado de textura/geometry e cache/preparo fora do tick solar |
| Lifecycle | Um relógio/RAF, pan/retorno estável, pausa/retomada sem salto e descarte normal/abortado |
| Comparação visual | Capturas da mesma área em vista ampla/transição/detalhe, mostrando luz fora de casas e sua retirada no detalhe; distinguir gráfico isolado e host |

A fonte de Cidades foi congelada e os probes da integração e da reorganização foram executados nos checkpoints descritos abaixo. As evidências RC2b abaixo pertencem às rodadas anteriores e não homologam o novo efeito regional.

**Contrato atualizado da fonte regional:** imagem primária NASA Black Marble Grayscale 2016, 3600×1800 a 0,1°, reduzida por média 10×10 com arredondamento half-up para grade 360×180/64.800 bytes. Dados JSON/bin são idênticos, 7.347 células não zero e máximo observado 181; normalização é por 255, não pelo máximo do arquivo. Intensidade tonal de imagem histórica não é radiância calibrada, riqueza atual, população ou medição econômica. Zero não é uma máscara de qualidade. A verificação autoral independente via Pillow comparou todos os 64.800 bytes; esta revisão não duplicou download/decodificação. Checagem própria inicial conferiu formato, georreferência, hashes, igualdade JSON/bin e probes.

Bounds da fonte `[-180,-90,180,90]`, linhas norte→sul. Na projeção existente `x=lon+180,y=85-lat`, UV correto é `[x/360,(y+5)/180]`; ignorar os 5° deslocaria a emissão. Desempenho implementa quad/máscara física e Cidades o LOD/ruas. A revisão do orçamento não presume que um quad seja um sprite do pool de fachadas.

**Verificação independente da integração congelada às 16h40:** 50/50 testes focais em seis arquivos (fonte/camada regional, ruas, luzes, relógio e dia/noite), saída 0. Probe com funções reais do MapView/relógio e dependências React/Pixi/DOM/fetch simuladas confirmou início frio da grade + físico sem seleção/atlas, ordem fill < solar < bordas **na cena sem indicador**, uma Application/um RAF máximo, modo/Sempre dia com mesma fase pausada preservando câmera/seleção, retomadas sem catch-up, callbacks de UI a 2 Hz e teardown explícito dos owners Regional/Street. Com indicador ativo, `analyticalLayer` coloca preenchimentos temáticos acima da penumbra por decisão de contraste; esse caso não é abrangido pelo assert de ordem sem indicador. Abort no yield após 12 de 13 features descartou dois containers e 36 Graphics (fill/border/underlay), sem paint/publicação posterior. Esses mocks não comprovam GPU nem cobertura física real. O orçamento novo é 415 fachadas + 96 ruas + um raster regional; textura de campo R8 360×180 e máscara R8 4032×2016, 8.193.312 bytes nominais nas duas texturas, além de recursos CPU/transitórios. Não há medição de VRAM/FPS e a capacidade máxima de textura do host continua requisito a verificar.

**Falhas gráficas dos intermediários — corrigidas na fonte final:** o primeiro PNG integrado amplo/zoom 4 mostrou emissão difusa fora das casas, mas também recortes/raios escuros; o ensaio encontrou cinco pixels classificados como água em 226.883 emissivos. O teste A/B do autor isolou a causa na rasterização/leitura Canvas2D; `{willReadFrequently:true}` removeu os raios e os cinco pixels, sem alterar NASA/coordenadas/shader. Esta revisão abriu os dois PNGs do atlas antes/depois e confirmou o desaparecimento dos raios. Restaram linhas internas falsas nas divisas de países na máscara física, que deve representar união terrestre; o patch final normaliza winding e usa um path único/nonzero, mantendo lagos separados. O hash intermediário `68ff9979...` não é freeze final. O ensaio separado das ruas passou 7/7 gates: opacidade aplicada uma vez, zero exato, oráculo CPU/fragment, recorte antes do cap 96, um mesh/buffers reaproveitados, tick só uniforms e zero em dia/Sempre dia. Seus segmentos são sintéticos; fontes reais são verificadas separadamente.

**Freeze físico final recebido às 16h55:** `physical-light-mask.ts` SHA-256 `28f8700b9eb43bcc98a95e26aef798d13cd6848e9a50b1168aa5c91f2ce3e292`, teste `4c3c4f750a08f843612fa927866feaecdb179718cca1f8e74809ddd780bb1a77`. União terrestre usa path único/nonzero com winding normalizado, lagos evenodd, sem stroke/limiar ou alteração de coordenadas. Autor reporta 15/15 testes focais, lint/TS e Canvas Chrome final 16/16, incluindo borda fracionária, overlap, fronteira seca USA/CAN, zero água positiva e ilhas/costura. A revisão independente do algoritmo na frente do Revisor não encontrou bloqueador. Esse freeze retira a exceção de autoria e libera os movimentos; o bundle final já preparado para capturas/GL não depende dos caminhos em movimentação. Capturas/manifesto gráfico integrado e correspondência pós-organização ainda são gates separados.

**Provas finais recebidas e inspecionadas às 16h56:** `solar-renderer-regional.json` passou 13/13 e `solar-renderer-integration-regional-final.json` passou 7/7, sem erros; o autor reporta varredura de todos os pixels nos zooms 4/16/32/47/48/64 sem emissão sobre água. Esta revisão leu os resultados e abriu os cinco PNGs integrados finais: vista noturna ampla, detalhe local zero, renda UF noturna, Sempre dia e noite restaurada. Os raios/fendas políticas artificiais anteriores desapareceram; a vista ampla mostra luz fora das casas, o detalhe não mantém o campo regional, a camada de 27 UFs mantém suas cinco classes, o toggle retira as emissões e o retorno preserva a noite/câmera. São Chrome headless/ANGLE SwiftShader com renderer real e relógio controlado; não WebView2, benchmark ou aceite artístico humano. Os arquivos finais foram copiados para `quality-final-2026-10-22/` com os manifestos e resultados. O checkpoint de bundle é anterior ao último codemod de imports: equivalência pós-movimento é conferida separadamente.

### Dados e Sempre dia — em integração

- World Bank: observações com valor/ano/fonte/unidade ou null, mapeamentos explícitos para o catálogo de 258 unidades, sem agregados nem herança territorial por `ISO_EH`. Snapshot auditado: 216 países/216 mapeados, 42 null; população 216 (2025), PIB/per capita 213 (2011–2025), área efetiva 213 após exclusões de qualidade CAN/BMU e ausência XKX. Área CAN anômala foi excluída para null com nota; não apresentar cerca de 15 milhões de km² como inequívoco. Os nove caches de respostas foram conferidos por hash/tamanho; aliases se limitam a KOS→XKX, PSX→PSE e SDS→SSD. O consumidor mantém números factuais fora das quatro campanhas sintéticas.
- IBGE: renda domiciliar mensal per capita nominal de 2025 para 27 UFs, em R$/pessoa/mês; RR estatístico 1.878, distinguindo variante judicial 1.764. As 28 observações (27 UFs + Brasil) foram comparadas à página 4 da fonte já disponível; 27 vínculos ADM1 e hashes PDF/geometria conferidos. Brasil 2.316 não é copiado para UF; mínimo MA 1.219, máximo DF 4.538. O parser exige os 27 IDs exatos e mantém a referência judicial separada; a legenda usa faixas editoriais de renda nominal, distintas do índice sintético 0–100.
- Sempre dia: `MapVisualFrame.cycleEnabled?: boolean`, ausente = true. Wrapper `illuminationForVisualFrame` retorna dia uniforme global quando false, sem redefinir fase de Greenwich. Conferir toggle com fase/modo/pausa idênticos, preservação de fase/pausa, cache dos consumidores, quad/luzes desligados, nuvens/áudio diurnos e persistência local fora do save.
- HUD/indicadores: ações explícitas, foco/menus/remount e ausência distinta de zero foram conferidos nas fontes congeladas do App às 16h40. Índices sintéticos de campanha continuam separados dos fatos World Bank/IBGE. O gate do HUD no host permanece com o Central.

Os parsers reais do frontend aceitaram os assets publicados finais: 216 países/258 vínculos, 27 UFs com RR 1.878 e 12 lideranças de referência. Isso comprova o contrato consumido, sem certificar por si a atualidade política de cada liderança. Handlers reais do App passaram no fechamento às 16h48: Sempre dia ON/OFF conserva pausa/modo/seleção; Escape fecha Camadas, depois dossier e seleção, devolvendo foco; save/load ficam indisponíveis em busy/preview/connecting/error. Montagem/remontagem dos controles de natureza/trilha conserva volume/mute sem criar contexto ou regravar preferências. Os probes são em memória, sem DOM/WebView2/GPU.

Foram abertas também as capturas intermediárias integradas `brazil-renda-uf-night` e `brazil-sempre-dia-uf`: mesmas UFs, câmera e seleção mantêm as cores temáticas legíveis, enquanto terreno/água/nuvens recebem a mudança de luz. Vizinho sem dado mantém hachura distinta. Isso é coerente com a camada analítica acima da penumbra, sem medir contraste acessível ou homologar o HUD completo. Essas imagens antecedem a correção final da união física e não encerram o gate gráfico regional.

Hashes de assets conferidos novamente às 16h50:

| Asset | SHA-256 |
| --- | --- |
| NASA JSON (131.878 bytes) | `441914862759ef54194dbe58cb2aca85196aeef066ef3c2cf84a704b8272d8b4` |
| NASA bin (64.800 bytes) | `ffa002d8ebf1c641bc045352ba28a8edd54ea5f508dedc26aa7f51a6689a5a25` |
| World Bank | `81568b12a928edefcc6cf100a0b957ca078a0013fb98a04b2c19708f8b397724` |
| IBGE renda 2025 | `0400a61235211f7752cc84d077982dbea9f9d467f68fc8a88980a91830305794` |
| Música assets/public | `4fbdcb27a1412782f6422d1bf6f3544cf88d751c35387daf4b44dff50856cae4` |

**P2 corrigido e retestado — Sempre dia/movimento reduzido:** o probe executou as funções reais `visualFrame`/`publishVisualState`/`renderFrame`. Na fonte inicial, meia-noite pausada e reduced-motion estabilizado: t=1000 publica night=1; toggle Sempre dia em t=1010 publica snapshot daylight=1, mas o throttle de 250 ms pula o áudio e não há novo RAF. Encaminhado ao autor, a atualização forçada passou a ignorar esse throttle. Reteste independente aprovado: dois eventos de mix, último night=0 imediato, nenhum RAF adicional e fase 0/pausa preservadas. MapView pré-reorganização SHA-256 `a8a7b99b11614d6db08e11a0df96cf142ca1f69c7035c28daeffb5ad6d92fa31`. O sampler continua limitando sondagens geográficas, sem impedir recalcular a luz. Nenhuma audição humana foi alegada.

### Trilha offline — contrato e distribuição conferidos

Uma faixa, `Elementary`, Scott Buckley (2017), MP3 oficial intacto de 5.472.312 bytes, SHA-256 `4fbdcb27a1412782f6422d1bf6f3544cf88d751c35387daf4b44dff50856cae4`; proveniência e crédito CC BY 4.0 acompanham as cópias em assets/public. Esta revisão leu `docs/audio/music.md`, proveniência, créditos e o módulo: mesma ativação por gesto/context/master, uma voz adicional, fades de 3 s e repetição por `onended`, sem RAF/timer musical. Preferências locais mantêm volume/silêncio separados e nunca ativação; montar controles não ativa áudio. Autor reporta 36/36 testes afetados, 23 assertions JSDOM, TS/lint e verificador de assets aprovados. Não houve reprodução/decoder WebView2/audição humana nesta frente; adequação artística e equilíbrio da mixagem permanecem fora desse resultado.

### Divisas pretas contínuas — pedido posterior e freeze às 17h04

O usuário rejeitou o estilo anterior no screenshot `codex-clipboard-97e0d149-35de-4890-9596-b098e17612e0.png`, aberto nesta revisão. O pedido atual é uma linha preta, contínua e simples. Esse pedido substitui o contorno duplo/tracejado descrito no histórico abaixo, sem remover a prioridade do overlay que evita divisas ocultas por vizinhos.

Fonte congelada conferida: todos os modos usam preto `0x000000`, alpha 1; traço comum 1,5 px lógicos e selecionado 2 px distante → 1,8 px perto. Underlay tem largura/alpha zero e `dash=null` em qualquer zoom. A leitura independente do consumidor confirmou: `selectedBoundary` contém apenas `selectedInk`; o halo e o desenho tracejado foram removidos; o passe externo comum só é executado quando largura/alpha são positivos; o overlay continua após países/UFs. A simplificação de exibição e a geografia permanecem no mesmo contrato. Autor reporta quatro regressões do material e lint/TS focais aprovados; esta frente não repetiu a matriz gráfica anterior nem a suíte global por essa alteração localizada.

| Arquivo após organização | SHA-256 do novo estilo |
| --- | --- |
| `frontend/src/features/map/map-view.tsx` | `8cefecd67324c305cf4283adc03033f1b8b8b4c21bc00156e7be9b51d3da1025` |
| `frontend/src/features/map/rendering/selected-country-border.ts` | `a12283eeb995582e03fb0b53c7835417b1ed3b0e22896ed7c291f50916899bb9` |
| `frontend/src/features/map/rendering/selected-country-border.test.ts` | `d2bfd1659c60d05202480b5137254c458083339e245a43868dad2053150bbb0c` |

A alteração é posterior ao manifesto de organização, portanto seu hash novo é esperado e recebe checkpoint separado. **Prova focal concluída:** `solar-renderer-black-borders.json` passou 7/7, sem erros/warnings. Registra material preto opaco em modos/distâncias, um único passe de Graphics no overlay selecionado e preservação de câmera/fase ao selecionar mundo/BRA/CHN. Esta revisão abriu de fato os PNGs do panorama mundial sem seleção, Brasil selecionado e China selecionada: contorno preto contínuo, sem halo/tracejado/borda dupla, com rótulos e vizinhos preservados. O ensaio é Chrome/SwiftShader isolado, sem afirmar execução nativa ou aceite artístico humano. Os três PNGs inspecionados, o JSON e o checkpoint de fontes foram copiados ao pacote atual. As imagens solares/UF anteriores continuam úteis para esses contratos, mas não aprovam o estilo anterior agora rejeitado.

### Divisas — diagnóstico e material anterior, histórico

Fronteiras mantém autoria do diagnóstico/helper/bordas; Desempenho integra `MapView`. Os PNGs originais do usuário 5990ab04/8898f690, e depois CHN d2db5dea/BRA bb01fd2f, foram vistos de fato nas cópias `codex-clipboard-*.png` em Temp. Confirmam seleção forte na costa e fraca em fronteiras continentais; são enquadramentos diferentes e não um comparativo controlado dia/noite. O gate é global: BRA, CHN, RUS, CAN↔USA, ilhas/antimeridiano, troca/limpeza de seleção e LOD distante simples versus detalhe/tracejado, preservando vizinhos legíveis.

**Diagnóstico independente confirmado no baseline RC2b:** `prepareMap`/`countryLayer` preservam a ordem dos assets e `paintLayer` só altera tint/alpha; não há overlay final/ordenação especial da seleção. Índices base zero nos dois assets: BRA 33; ARG 8/BOL 32 antes; COL 52/FRA 79/GUY 97/PER 179 e outros depois. Há segmentos exatamente compartilhados no detail (BRA↔COL 302, PER 523, VEN 366, GUY 429, FRA 180), então essas divisas não estão ausentes da geometria. Os vizinhos posteriores recobrem a borda selecionada; costa e BOL/ARG são controles onde o traço claro permanece. As capturas RC2b já inspecionadas são compatíveis com esse padrão. UFs também ficam acima de ADM0. O traço atual é sempre `pixelLine:true` de 1 px, sem aplicar largura/underlay do preset. Autores convergiram para overlay selecionado após UFs, com underlay/traço em pixels lógicos; essa correção ainda não foi congelada/revalidada.

O mesmo defeito foi confirmado nos assets globais: CHN 44 precede MNG 155/RUS 193/IND 106; há 1.369 segmentos exatos CHN↔RUS e 788↔MNG no detail. CAN 41 precede USA 241 (1.169 segmentos compartilhados); selecionar USA inverte o controle de prioridade porque CAN/MEX vêm antes. RUS 193 ainda perde UKR 238 posterior (615 segmentos). FJI/RUS incluem múltiplos polígonos e ±180°: corrigir Brasil não comprova seam/ilhas. Não houve medição GPU própria nessa constatação de ordem/composição.

**Entrega de Fronteiras congelada às 16h36:** material comum com apoio/tinta 2,6/1,3 pixels lógicos; seleção 4,4/2,4 distante, 3,6/1,8 no detalhe, simplificação de exibição até 0,5 px e tracejado 10/5 px no detalhe. A seleção deve vir após todos os países/UFs, acima da iluminação. Os dois comparativos `divisas-antes-depois.png` e `divisas-globais-antes-depois.png` foram abertos e inspecionados de fato nesta revisão: Brasil/China recuperam contorno terrestre, CAN↔USA permanece legível e Rússia mantém suas partes. O apoio escuro separa tinta do terreno; vizinhos comuns também ganham leitura. O autor reporta 10 testes, lint/TS focais, 200 probes independentes e 100 cenas Pixi/WebGL sem erro; sua sonda encontrou tinta em 930/930 amostras de vizinhos posteriores, contra 84/930 antes. Esta frente inspecionou os artefatos e o contrato, sem repetir toda essa matriz. O ensaio isola materiais/overlay e não comprova a integração final do MapView nem o host. Documento específico: `national-boundary-readability-2026-10-22.md`.

## Parecer RC2b — histórico

O pedido anterior de países realmente escuros com luzes nacionais/continentais motivou RC2b. Composição, localidades e substituição foram revalidadas, e as capturas finais inspecionadas, sem bloqueador naquele recorte. A persistência macro no detalhe registrada abaixo deve ser lida como comportamento anterior, agora substituído pelo requisito regional = 0.

### Nova passada — escuridão nacional e luzes em escala ampla

Baseline do pedido novo: `map-view.tsx` SHA inicial `1220e3f3cc6b71a3`. Países coarse/detailed são compostos depois de `dayNight.container`; `paintLayer` fixa a tinta e alpha 0,17/0,26/0,38 sem fase. Portanto a contribuição RGB do fill é adicionada acima da sombra e não recebe diretamente a iluminação geográfica. O terreno abaixo pode escurecer, mas isso não garante que o país composto corresponda ao novo aceite.

No mesmo baseline, as luzes vêm de prédios visíveis/selecionados e da cena costeira; `cityPlacements` retorna vazio sem país ou para zoom < 5. O tipo `locality` existir não equivale a uma fonte macro integrada. A revisão não considera luzes somente no detalhe local suficientes para o pedido novo.

**Resultado RC2b:** preenchimentos nacionais coarse/detailed ficam sob o mesmo quad solar; bordas, luzes e rótulos permanecem acima. A atmosfera noturna usa opacidade máxima de 0,80/0,72/0,88 em Atlas/Operações/Cidades, com tintas escuras. Localidades reais chegam no início frio e dividem o orçamento de luzes com as fachadas; só cedem quando há representação efetiva daquele local.

Critérios da reavaliação: escurecer a composição dos países pelo mesmo campo local, preservando identidade/seleção e legenda; luzes de localidades existentes na vista nacional/continental com posições geográficas, culling e orçamento compartilhado; fade contínuo para o detalhe sem duplicação; nenhuma malha aleatória apresentada como dado de povoamento. Exigir evidência comparável da mesma área em dia/penumbra/noite e conferir o shader/ordem final, sem transformar mocks ou estudos em aceite visual do usuário. Central/Renderer/Cidades mantêm autoria; este chat não edita suas fontes ou opera a partida.

Auditoria independente da fonte existente `world-places.json`: 7.342 features, IDs e coordenadas únicos; 223 códigos de país; 200 capitais; zero pontos inválidos. Seus metadados não contêm população, eletricidade ou ocupação. Uma intensidade decorativa futura não pode ser apresentada como medição dessas variáveis.

Pontos comunicados durante a autoria RC2, corrigidos e revalidados no RC2b:

- O helper macro aceita `haloAllowed=false` e testa o recorte antes do cap 128, mas sua primeira ligação via `PixelWorld.update` não encaminhava esse flag. Em Operações, 128 candidatos que só tocam a vista pelo halo podiam ocupar o limite macro e excluir um ponto interior. O modo/preset agora chega ao helper; recorte por núcleo e preenchimento do orçamento passaram.
- O Revisor identificou fade macro global 24→32 sem substituto em localidades não representadas: zoom ≥ 32 sem seleção, ou pan para fora do país selecionado, eliminava o macro enquanto as fachadas só existiam no selecionado. O autor substituiu esse corte por `detailOpacity(sourceId, point)`: padrão zero mantém a marca em zoom 32/64/256, e cobertura real afeta somente o ID representado. Handoff parcial/completo foi reproduzido.
- **Identidade costeira:** o primeiro callback RC2 usava a máscara geográfica de Santos para qualquer ID, apagando Itanhaém/Santo André embora não fossem representadas pela cena. Repro em memória com métodos reais de Coast + PixelWorld/helper reais e cobertura genérica vazia: Itanhaém `NE-1159132001`, `[133.199978,109.179985]`, tinha máscara por ponto 1, mas substituição por nome/point 0; a ligação antiga removia sua única marca. A correção prepara nome validado por ID uma vez e usa `cityReplacementOpacity`. Repro final preservou Itanhaém e Santo André com alpha 1, inclusive atlas ausente/falha 503; Santos saiu com cobertura 1 e reteve alpha 0,5 com cobertura 0,5.

O Central reportou QA real RC1 de teclado, remount de mute/volume e ativação Web Audio, com preferências preservadas; sem audição humana. **A noite RC1 foi reprovada visualmente**, motivando RC2. A evidência técnica da passada anterior permanece abaixo como histórico do snapshot, não como aceite do noturno RC2.

### Inspeção independente das primeiras capturas RC2

Os quatro PNGs do autor foram vistos de fato por esta revisão. Tríptico do Brasil: 1440×720, zoom 4/scale 16, câmera `x=-1328,y=-1192`, foco `[-52,-12]`, modo Cidades ao anoitecer e sem indicador/seleção. Dia/penumbra/noite mantêm enquadramento e mostram terra/mar nitidamente mais escuros à noite, rótulos/fronteiras legíveis e pontos luminosos já nessa escala. A penumbra atravessa o território; o panorama confirma simultaneidade com a Ásia clara. As luzes são pequenas/discretas, sobretudo no panorama: presença técnica não equivale a aceite artístico da intensidade/distribuição.

Essas capturas são do renderer real em Chrome/WebGL/SwiftShader com RAF virtual, produzidas pelo autor; esta frente somente leu os arquivos. Elas não mostram HUD completo nem país selecionado, não comprovam WebView2 e antecedem o hotfix de ranking de localidades (que favorece `minZoom` cartográfico e inclui metrópoles antes omitidas do cap mundial). A ligação solar/escurecimento não mudou nesses hotfixes. A passada final abaixo cobre o novo ranking e o caso selecionado/temático.

### Capturas finais RC2b e evidência gráfica do autor

Também foram inspecionados de fato os quatro PNGs RC2b: panorama pós-ranking e Brasil selecionado com indicador econômico nos três estilos, na mesma câmera/fase. O território temático permanece escuro sob a penumbra; bordas de seleção e rótulos ficam legíveis. Operações mantém seu material mais claro que Cidades, mas a aparência continua noturna. O panorama agora mostra os pontos de grandes localidades preservadas pelo ranking, sem iluminar artificialmente todo o mundo. Luzes permanecem discretas; sua intensidade/distribuição ainda dependem de aceite artístico do usuário.

O JSON final do autor registra **11/11 verificações gráficas aprovadas**, zero erros/avisos: metrópoles no cap mundial e lado noturno, pixels luminosos, cap 128/512, três modos com Brasil selecionado/indicador, fills sob o solar, reúso geométrico, pan/retorno e callback costeiro real preservando Itanhaém/Santo André. Bundle `integration-Cb_cH3Lu.js`. É execução gráfica do autor em Chrome/SwiftShader, não execução própria de navegador, WebView2 ou prova de FPS.

Cópias das imagens e dos JSONs foram preservadas em `outputs/visual-modes-review` deste chat, com hashes iguais aos originais. Leitura comparativa: [dia](C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-qualidade-codigo/outputs/visual-modes-review/solar-renderer-rc2-brazil-day.png), [penumbra](C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-qualidade-codigo/outputs/visual-modes-review/solar-renderer-rc2-brazil-twilight.png), [noite](C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-qualidade-codigo/outputs/visual-modes-review/solar-renderer-rc2-brazil-night.png). RC2b: [panorama final](C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-qualidade-codigo/outputs/visual-modes-review/solar-renderer-rc2b-world-ranked-night.png), [Atlas selecionado/temático](C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-qualidade-codigo/outputs/visual-modes-review/solar-renderer-rc2b-brazil-themed-atlas-vivo.png), [Operações](C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-qualidade-codigo/outputs/visual-modes-review/solar-renderer-rc2b-brazil-themed-operacoes.png), [Cidades](C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-qualidade-codigo/outputs/visual-modes-review/solar-renderer-rc2b-brazil-themed-cidades-ao-anoitecer.png).

### Verificação independente RC2b

| Recorte | Resultado | Limite da prova |
| --- | --- | --- |
| Presets, quad solar e transições | 21/21 testes em três arquivos | CPU/Pixi sem execução GPU própria |
| Localidades, geometria/layer de luzes, PixelCity e Coast | 70/70 testes em cinco arquivos | Focais do código congelado, sem aplicativo |
| Ranking/handoff alterados após RC2 | 18/18 em dois arquivos afetados, repetidos | Há sobreposição com a linha anterior; não somar como suíte global |
| Helper real + 7.342 localidades reais | 4.652 verificações, zero falhas | Sem sprites/GPU; posições/IDs, cap 128, dedupe, pan, recorte e cobertura |
| Fonte visual congelada | 25/25 hashes coincidentes, revisão RC2b | Checkpoint de fonte, não de binário |
| Domínio/persistência/bridge | 10/10 hashes idênticos ao baseline | Sem operação de save pessoal |

O `PixelWorld` real produziu 128 marcas no início frio, na vista brasileira e em zoom 256 sem fachadas/atlas; retorno manteve IDs. Londres e São Paulo estão no cap mundial após o ranking cartográfico corrigido. O cap de 128 localidades é interno ao pool total de 512 luzes, com uma fonte de 588 bytes. O piso de fachada de 3 px e núcleo de Operações de 2 px compartilham o cálculo com o culling. Intensidade e seleção de pontos não medem população/eletricidade.

O `MapView` real instrumentado em memória confirmou: início frio sem seleção/zoom 1 busca localidades sem abrir atlas; coarse/detail têm preenchimentos abaixo e bordas acima do quad solar; uma Application/um RAF; duas preparações geométricas esperadas para coarse+detail. Modos/pausa preservam câmera/seleção e não refazem essas preparações; publicações periódicas em 0/500 ms; retomadas manuais/hidden/movimento reduzido sem salto. Descarte libera os quatro containers; abort no primeiro yield de `countryLayer` libera os dois owners e 24 Graphics já criados. React/Pixi/DOM/fetch dependentes foram simulados. Não se afirma execução do host por este probe.

Prefixos SHA-256 RC2b atuais (o checkpoint completo contém 25 arquivos):

| Arquivo | Prefixo |
| --- | --- |
| `map-view.tsx` | `33e39d7e2e259c55` |
| `pixel-world-layer.ts` | `678288ee5fd21745` |
| `pixel-city-layer.ts` | `73cedd93936272a1` |
| `city-locality-lights.ts` | `a2664b4f2b28de4a` |
| `city-light-geometry.ts` | `5edb4b4b662fd8b1` |
| `city-night-layer.ts` | `1fbba047ed3e4c05` |
| `map-visual-presets.ts` | `a6eaf4fce29dd3aa` |

O Central reportou após RC2b: script global aprovado, build desktop/smoke isolado, 401 testes frontend em 40 arquivos, lint, CTest 5/5, verificadores e save pessoal com hash preservado. Esses são resultados do Central; não foram repetidos por esta frente. O QA nativo anterior era RC2a e foi interrompido ao detectar entrada externa; esta revisão não operou a janela/processo. Os últimos fixes macro/callback têm prova de fonte/probes e QA gráfico do autor, não novo aceite nativo próprio.

Escopo autorizado: Atlas Vivo, Operações e Cidades ao anoitecer; ciclo automático pausável; penumbra geográfica, luzes locais e ambiência contextual. A revisão não implementa combate, ocupação, backend, novos contratos de campanha ou regras econômicas.

Este chat lê os arquivos dos autores e escreve somente este relatório no repositório. Probes usam transpilação em memória ou diretório isolado do chat. Nenhuma partida foi operada, processo encerrado, save aberto/gravado ou build desktop executado por esta revisão. README/STATES permanecem com o Central.

## Responsabilidades e contratos publicados

| Responsável | Recorte observado/atribuído |
| --- | --- |
| Central | App, controles, integração e tipos `map-visual-types.ts`; build/QA final |
| Desempenho | `map-view.tsx`, `pixel-world-layer.ts`, relógio/renderer e lifecycle visual |
| Cidades e animações | Módulos de luz e âncoras urbanas/costeiras |
| Nuvens e arte | Materiais/presets e iluminação local das nuvens |
| Fronteiras e ocupação | Cores nacionais/modos políticos; ausência de dados distinta de zero |
| Ambiência sonora | `frontend/src/audio/**`, mixer/controles/adaptador e limites próprios |
| Qualidade do código | Revisão independente, probes e passagem de achados; sem editar os arquivos dos autores |

`MapVisualFrame.phase01` é **Greenwich global**: 0 meia-noite, 0,25 amanhecer, 0,5 meio-dia e 0,75 anoitecer. `localIllumination(globalPhase, longitude, latitude)` produz fase local e intensidades. O ciclo puro usa 480 segundos e inclinação artística fixa de 8°, sem calendário, estações, efemérides ou clima factual.

O áudio recebe um domínio diferente: `AmbientPhase.phase01` é **local na câmera**. A integração deve encaminhar `illumination.localPhase01` e preferencialmente `illumination.daylight01`, obtidos do mesmo frame do renderer. A classificação de terreno do áudio, por sua vez, usa `AmbientCamera.center` em graus **projetados** do mapa. Não misturar essas coordenadas com longitude/latitude: a projeção existente é `[longitude + 180, 85 - latitude]`.

API combinada para o mapa: `visualMode`, `visualCyclePaused` e `onVisualSnapshot(MapVisualSnapshot)`, com publicação periódica até 2 Hz para a UI. Trocar o modo preserva a fase, inclusive pausada. Cidades ao anoitecer não deve forçar noite simultânea em todo o mundo.

## Achados e passagem aos donos

### MVQ-01 — remontar controles pode retirar silêncio já escolhido — P2

**Snapshot inicial:** `frontend/src/audio/ambient-controls.tsx:8–17` inicializa `muted` como `false` e um efeito chama `engine.setMuted(muted)` na montagem. Se o host mantém um mixer ativado/silenciado e monta os controles num popover, abrir ou reabrir o painel muda o motor para não silenciado. O volume já lê o estado inicial do engine; mute não o fazia.

**Trigger reproduzido:** engine com `muted=true`, `activated=true`; transpilação do componente real em memória, hooks/engine simulados e execução dos efeitos de montagem. Resultado: `mutedAfterMount=false`, `setMutedCalls=[false]`. Isso demonstra sobrescrita da preferência pelo componente, sem provar reprodução audível no host. A integração do App ainda não estava publicada no momento da descoberta.

**Passagem:** enviado ao responsável por Ambiência e ao Central. Correção e teste de remount ficaram com o autor; esta frente não editou o componente em paralelo.

**Situação atual: corrigido e revalidado.** No snapshot seguinte (SHA-256 inicial `9b72a31acdee5170`), os efeitos só leem status e mantêm polling; mute/volume são escritos exclusivamente nos handlers de gesto. O probe independente com o componente real transpilado preservou mute e volume na montagem, remontagem e troca de engine, sem escritas pelos efeitos; handlers escreveram como esperado e polling foi limpo na troca para null/desmontagem. O autor também reportou 13 assertions DOM; o Central confirmou preferência preservada no host. Isso não é avaliação auditiva humana.

### MVQ-02 — câmera inválida pode prender o cache do sampler — P3 de robustez

**Snapshot:** `frontend/src/audio/environment.ts:90–107`. Um primeiro `center=[NaN,NaN]` não faz sondagens, mas é gravado em `lastCamera` e limpa `invalid`. Na chamada seguinte, uma câmera válida estacionária com o mesmo zoom não passa pelo teste de movimento: a distância para NaN continua NaN. O sampler não se recupera até `invalidate()` ou mudança suficiente de zoom.

O caso foi reproduzido em memória e encaminhado ao responsável por Ambiência. **Não há gatilho desse input inválido comprovado na câmera do host**, portanto não foi classificado como bloqueador da rodada. Recomendação pequena ao autor: não cachear câmera inválida ou manter a necessidade de sondagem, com regressão inválido → válido. Nenhum arquivo do autor foi editado por esta revisão.

**Situação atual: corrigido e revalidado.** O autor passou a limpar `lastCamera` e manter `invalid=true` no centro não finito. Reexecução independente do módulo real: câmera NaN em t=0 fez zero sondagens; centro válido `[180,60]`, zoom 192, em t=300 ms fez nove sondagens e recuperou vegetação/aves, sem `invalidate()` manual. A regressão publicada passou no teste focal.

### MVQ-03 — rejeição antecipada de gravação não cancelava o body — P3

O loader rejeitava `Content-Length >= 1.000.000` antes de cancelar o stream da resposta. Um `ReadableStream` real confirmou zero chamadas a `cancel()` nessa rejeição. Os quatro assets atuais ficam abaixo do limite; não foi observado vazamento ou tráfego excessivo no host.

**Situação atual: corrigido e revalidado.** `boundedBytes` cancela o body antes da rejeição, sem aguardar uma Promise de cancelamento potencialmente pendente. O teste executado nesta revisão confirmou uma chamada a cancel, zero pulls e entrega dos três assets válidos restantes. Descarte/abort do proprietário durante a integração foi conferido separadamente no probe do hook.

### MVQ-04 — margem de culling maior que o sprite pode consumir o orçamento — P3

`visibleCityLights` usa `anchor.width` como margem; `CityNightLayer` limita o diâmetro final de janelas a 5 px. Em escala 1024 e width 0,003, o seletor aceita uma luz 2,867 px além da borda, embora o raio final seja 2,5 px. Probe com 512 dessas âncoras de prioridade 0 e uma interior de prioridade 3 selecionou 512 luzes sem interseção real e excluiu a luz interior. O mesmo contrato de footprint deve alimentar culling e renderer antes do corte do orçamento.

Encaminhado ao autor de Cidades. **Corrigido e revalidado:** `cityLightScreenWidth` fornece o mesmo diâmetro final para seleção e desenho; a margem é metade desse diâmetro em unidades mundiais, antes de aplicar o cap. O probe independente original agora seleciona somente `inside` nos três modos: 512 âncoras externas em `[179.9972,85]`, width 0,003/prioridade 0; interior em `[180.2,85]`/prioridade 3; bounds `[180,84,181,86]`, escala 1024. A regressão da troca para Operações na borda também passou. Não é regressão de geometria do domínio nem evidência de efeito visível no host.

### Lacuna de preset de luz — corrigida pelo autor

O preset de Operações publica `haloIntensity=0` e `maximumHaloRadiusPx=0`, mas a versão inicial de `CityNightLayer` usava tabela própria de cor/intensidade e textura com halo em todos os modos. Foi pedido ao autor confirmar o adaptador/consumo da API antes do freeze. A revisão não toma metadados não consumidos como aparência implementada.

A versão estável passou a consumir `getMapVisualPreset`/`sampleMapVisualLighting`, com atlas de três frames de 7×7 em uma fonte 21×7 de 588 bytes. Operações usa marcas sólidas limitadas a 2 px, sem halo; as demais usam cores/intensidades de core/halo do preset. Testes de bytes/alpha/ownership e troca de modo passaram; aparência final permanece gate do host.

### MVQ-05 — opacidade de cena aplicada duas vezes às luzes — P3

Os getters urbanos/costeiros já devolvem opacidade efetiva. A primeira integração de `MapView.updateNightSources` multiplicava novamente o alpha do parent: fade costeiro 0,5 produzia luz fonte 0,25 antes do fator noite. Encaminhado a Cidades, Desempenho e Central.

**Situação atual: corrigido por Desempenho e confirmado por leitura.** O consumidor agora clona/concatena os dois conjuntos sem multiplicação adicional. A continuidade de fade no host continua no QA central.

### Ordem de teclado no popover — corrigida por fonte

A primeira UI inseria o popover antes do botão que o abre, mantendo o foco no trigger: Tab após Enter avançava para fora dos novos controles. O Central colocou o trigger antes do popover; a ordem atual permite entrar nos controles pelo Tab, e Escape fecha o popover antes de seleção/dossier e devolve foco ao trigger. Verificação de foco real e de layout no host fica com o Central.

### Riscos de integração comunicados — não classificados como defeitos finais

- **Duração do ciclo:** `advanceVisualPhase` aceita delta sem cap, mas o mapa anterior limita delta a 0,05 para fades/movimento. Um intervalo visível de 1 s deve avançar a fase conforme o contrato de 480 s, sem reutilizar cegamente esse cap. Pausa, página oculta e movimento reduzido precisam reiniciar as referências temporais para impedir recuperação de tempo suspenso. É possível manter um RAF e derivar deltas distintos do mesmo timestamp.
- **Ciclo de vida do mapa:** não usar `key=mode/phase` nem dependências de modo/fase no efeito que cria Application/mapas. Uma troca de apresentação não deve remontar cena, descartar caches, buscar novamente cartografia ou reposicionar câmera.
- **Escape/foco:** os novos popovers visuais/sonoros devem fechar antes de limpar a seleção do país, preservando o comportamento do dossier/dock.
- **Fase do áudio:** passar o frame global diretamente para `AmbientPhase` produz hora local errada. Usar a iluminação local publicada, mantendo centro projetado apenas para sondagem geográfica.

## Plano de verificação após os freezes

As seguintes verificações são critérios de comportamento, não uma lista de recursos prometidos como já testados.

| Caso | Trigger | Resultado exigido | Evidência necessária |
| --- | --- | --- | --- |
| Pausa solar | Pausar, aguardar vários ticks, mover câmera e trocar modo | Fase global estável; amostra local muda somente pela posição; campanha/mês intactos | Clock/integração com timestamp controlado |
| Retomada | Retomar após pausa, hidden e movimento reduzido | Sem salto pelo intervalo suspenso; um único scheduler | Lifecycle real com RAF controlado; QA de controles no host separado |
| Ritmo | Mesmo tempo visível em cadências distintas | Ciclo de 480 s não depende de FPS nem do cap de fades | Prova de elapsed time e fase |
| Greenwich/local | Mesmo frame em longitudes opostas | Luz diferente conforme posição; valores finitos em `[0,1]` | Funções puras e consumidores reais |
| Antimeridiano | Amostrar −180/+180 e longitude+360 | Iluminação contínua/equivalente; sem quina de fase | Provas matemáticas; shader/host separados |
| Pan/zoom/resize | Reenquadrar enquanto fase está pausada | Mesmas posições mundiais recebem mesma luz; snapshot do foco atualizado | Integração da câmera e amostragem |
| Três modos | Alternar Atlas/Operações/Cidades repetidamente | Coordenadas, seleção, geometrias, fase e caches preservados | Identidades/contagens e fontes integrados |
| Modos políticos | Índice 0, índice ausente e país só geográfico | Zero não vira ausência; ausência não inventa índice; preenchimento nacional uniforme | Helpers de dados + renderer |
| Física/LOD | Costa, rio/estuário, lago e vizinhos urbanos | Estilo não altera autoridade vetorial, clipping, seleção ou fade de substituição | Fontes e testes existentes; QA visual separado |
| Nuvens | Mesma nuvem atravessa o terminador/pan | Tint amostra sua posição mundial, mantendo identidade e vento | Consumidor real e testes de posição |
| Luzes urbanas | Pan, orçamento esgotado e retorno | Pool/cache limitados, reutilização e recuperação; sem duplicar Santos | Testes de camada/contadores e integração |
| Texturas | Desmontar/trocar estilos/retornar | Consumidores não destroem atlas emprestado; recursos próprios liberados | Testes de ownership e descarte |
| Áudio/gesto | Montar sem clicar, depois ativar | Nenhum contexto/timer ativo antes do gesto; bloqueio reportado com clareza | Engine controlado; gesto real no host separado |
| Áudio/remount | Silenciar, fechar/reabrir controles | Silêncio/volume preservados; sem segundo mixer | Regressão MVQ-01 e integração App |
| Áudio/transições | Resume pendente, ocultar/silenciar/dispose | Último estado prevalece; nenhuma voz/timer/contexto revive após descarte | Promises controladas e engine real |
| Áudio/localidade | Oceano/costa/água interior/vegetação/unknown, dia/noite | Mix coerente; sem mar em lago, aves por contexto e noite local | Sampler físico e ponte de iluminação |
| Orçamentos | Vista imóvel, pan e trocas rápidas | Limites explícitos de sondagem, vozes, nós, sprites e trabalho por tick | Contagens; não inferir FPS/VRAM |
| React/publicação | Relógio ativo sem interação | Sem setState por quadro; snapshot periódico até 2 Hz | Contadores de callback e inspeção da integração |
| Descarte | Montar/desmontar duas vezes e callbacks tardios | Sem listeners/RAF/timers duplicados ou publicação em cena descartada | Lifecycle e contadores controlados |
| Campanha/saves | Trocar modos, pausar e ativar áudio | Sem comando de governo, avanço de mês, estado de guerra ou alteração de schema/save | Hashes de domínio + inspeção; fluxo de save no QA central |

Não se exige bitmap idêntico entre estilos: a aparência deve mudar. A invariância exigida é da geometria, coordenadas, seleção e estado do jogo. Uma imagem de estudo ou um mock de Pixi/Web Audio comprova apenas seu recorte, não o runtime aprovado.

## Provas independentes iniciais — histórico RC1

### Matemática de fase e iluminação

`visual-cycle.ts` real foi transpilado e executado somente em memória. Passaram 847 amostras de fase/longitude/latitude, 25 conversões `phaseForLocalTime` → `localIllumination`, periodicidade por +360°, equivalência ±180°, pausa e ciclo completo. Os valores ficaram finitos em `[0,1]`, com `daylight01 + night01 = 1`. Penumbra é uma máscara adicional de horizonte, não uma terceira parte cuja soma com dia/noite deva ser 1.

Esses resultados verificam o módulo puro publicado nesse snapshot. Não comprovam que o shader GPU, os sprites, o controle de pausa ou a UI consomem o mesmo frame.

### Iluminação local → mix de áudio

Composição dos módulos reais `visual-cycle.ts` e `audio/environment.ts`, sem UI/dispositivo: 12 fases × 7 longitudes × 3 latitudes = **252 amostras aprovadas**. `mix.night` coincidiu com `illumination.night01`; 118 casos com luz diurna zero mantiveram as aves em zero. O probe distinguiu 164 amostras em que usar a fase Greenwich bruta no fallback de áudio produziria resultado diferente por mais de 0,1. Isso validou a composição e a sensibilidade ao erro de domínio; a ligação real foi depois conferida no MapView/hook.

### Lifecycle anterior, somente como baseline

O `PixelWorldLayer` anterior à integração nova foi executado em memória com Pixi/camadas/RAF simulados: um RAF pendente, delta zero na primeira retomada de hidden/movimento reduzido, deltas iguais para cena/nuvens/fumaça e nenhum loop revivido após destroy duplo. Esse baseline não valida o novo `paused` nem substitui a repetição com a implementação congelada.

### Testes focais publicados e revisão da ligação

Após os hotfixes do áudio, foram executados **40 testes em seis arquivos**, todos aprovados: loader, sampler ambiental, `MapVisualClock`, `DayNightLayer`, `MapMaterialFilter` e `NationalThemeFilter`. Os testes de camada/filter instanciam objetos Pixi e verificam parâmetros/ownership ou oráculos CPU; não compilam nem executam o shader na GPU do host.

Após as correções estáveis de Cidades, foram executados mais **41 testes em três arquivos**, todos aprovados: geometria/layer de luzes e layer de nuvens. Com os 18 testes de cores/estilos nacionais, esta passada da integração soma **99 testes focais distintos em 11 arquivos**. Isso não é uma execução independente da suíte frontend completa. O autor do áudio reportou separadamente 375/375 na suíte completa às 15:29; a revisão não reclassifica esse resultado como execução própria.

A leitura do `MapView` congelado confirma: um único RAF pertence ao mapa; `PixelWorldLayer` recebe o delta e não cria scheduler próprio; relógio solar usa tempo visível sem cap e movimento usa cap de 0,05 s; hidden/reduced motion/pausa reiniciam a referência. O sampler recebe centro projetado e `illumination.localPhase01/daylight01` do mesmo frame. O efeito que monta o mapa tem dependências vazias, com props em ref e repintura, sem remount por modo/fase. Os probes abaixo conferem esse lifecycle no recorte controlado.

Às 15:34, os **22 testes focais** de sampler/material/theme foram repetidos após as últimas alterações desses arquivos e passaram. São repetição de parte dos 99 testes, não 22 testes distintos adicionais.

### Probe de integração do MapView real

O componente real transpilado foi executado em memória com hooks/lifecycle React e Pixi/camadas/DOM/fetch simulados; relógio e módulos puros reais. Resultado aprovado: máximo de um RAF pendente; uma Application e uma preparação geométrica; três trocas de modo e props de pausa sem remontagem, nova preparação, reposicionamento da câmera ou troca da seleção; publicações periódicas em 0/500 ms; pausa manual, hidden por 100 s e movimento reduzido por 100 s retomam sem recuperar tempo suspenso. Teardown cancelou o scheduler e eventos posteriores não o reviveram.

A observação usa o frame efetivamente entregue às camadas, não o dataset de diagnóstico limitado a 2 Hz. Publicação forçada em evento discreto é permitida pelo contrato; o limite de 2 Hz refere-se à publicação periódica. Não há conclusão de GPU, FPS ou aplicativo real nesse probe.

### Probe do hook proprietário de áudio

`useMapAmbience` real, SHA-256 inicial `64aeb9e23b55c899`, passou em montagem → cleanup → montagem com refs compartilhados: resolução/rejeição tardia do load abortado não cria engine nem publica state; o engine válido recebe somente o último mix pré-load e os mixes seguintes; callback estável; cleanup aborta, remove o listener e chama dispose uma vez; mix tardio não toca o engine descartado. Falha de bytes não abortada mantém fallback procedural sem ativar áudio. `setVolume(.45)` ocorre antes de qualquer ativação.

O engine real já havia passado separadamente em promises/timers controlados: ativação concorrente cria um contexto; hidden durante resume e fade cancelável mantêm o último estado; dispose é idempotente e decode tardio não revive vozes. O hook usa engine/loader simulados para testar ownership, e esse resultado não demonstra decodificação ou audição reais.

## Fronteira de domínio e persistência

Foram capturados hashes antes da integração visual em `work/visual-modes-review/domain-baseline.json` deste chat. Nesse snapshot, `WorldState`, SQL, `Simulation` e bridge continuam sem modo, fase, áudio ou ocupação. Somente comandos explícitos de mês/política alteram a campanha. Não há motivo autorizado para acrescentar esse estado cosmético ao save nesta fase.

| Arquivo protegido | SHA-256 inicial, primeiros 16 caracteres |
| --- | --- |
| `backend/include/atlas/backend/world.hpp` | `6f64b1cdfb8f6d2d` |
| `backend/include/atlas/backend/simulation.hpp` | `1b4f9529f5107073` |
| `backend/src/world.cpp` | `ae7d77adfd122d54` |
| `backend/src/simulation.cpp` | `c756d75c460d26df` |
| `database/src/save_repository.cpp` | `ece189ed03de7edc` |
| `database/migrations/001_initial.sql` | `57a7c56e7ecf3703` |
| `shared/contracts/bridge.schema.json` | `3d23019909b4968d` |
| `frontend/native/bridge.cpp` | `c3988afbcbc284f7` |
| `frontend/native/bridge.hpp` | `65b4b07636718682` |
| `frontend/src/bridge.ts` | `39214ae2651c46ec` |

Comparação repetida após o freeze: **10/10 hashes idênticos**, zero arquivos ausentes/divergentes. Os testes focais de cores nacionais/temas passaram **18/18 em dois arquivos**, incluindo zero válido nos sete temas e ausência/não finitos com tinta distinta. Os helpers não criam ocupação, controle ou ação militar. Os controles visuais/sonoros inspecionados alteram apresentação e não chamam comandos de campanha. Nenhuma partida/save pessoal foi usado por este chat; não há declaração de comparação de conteúdo de save pessoal.

## Snapshot inicial RC1 — histórico

Na passada inicial às 15:34, o checkpoint do autor continha 23 arquivos e foi comparado: **23/23 hashes coincidiram naquele snapshot**. A versão atual do mesmo arquivo é o checkpoint RC2b de 25 arquivos, conferido acima. Estes prefixos históricos não são apresentados como a versão final do renderer:

| Arquivo | Prefixo |
| --- | --- |
| `app.tsx` | `418dec7a34e6dd6b` |
| `map-presentation-menu.tsx` | `cbe9075a055e44d9` |
| `use-map-ambience.ts` | `64aeb9e23b55c899` |
| `map-view.tsx` | `1220e3f3cc6b71a3` |
| `map-visual-clock.ts` | `932903aa2d280a1a` |
| `day-night-layer.ts` | `62ec5d6f8e8c07da` |
| `map-material-filter.ts` | `cef9ffa0e4469e3f` |
| `national-theme-filter.ts` | `3964dc3d53ba3f5c` |
| `map-visual-presets.ts` | `25c5516a37df9563` |
| `city-light-geometry.ts` | `809c40b17827cf6c` |
| `city-night-layer.ts` | `8d923066d94fcd77` |
| `world-cloud-layer.ts` | `8f9b45ec5ea2e64f` |
| `audio/ambient-controls.tsx` | `9b72a31acdee5170` |
| `audio/ambient-engine.ts` | `baf7013d1221e8b8` |
| `audio/environment.ts` | `f4726787ff524370` |
| `audio/recordings.ts` | `d8023572bf18e73e` |

## Gate que permanece com o Central

- **Aplicativo integrado:** concluir o aceite humano com a versão final realmente executada. As capturas gráficas acima cobrem os três materiais, noite ampla e país selecionado/temático; não mostram HUD/legenda completos. O Central já reportou teclado/remount no host, mas os últimos fixes de ranking/callback têm os limites de execução registrados acima.
- **Áudio real:** gesto/autoplay, decode MP3, volume/mute, saída audível e ocultar/retomar durante ativação pendente. A frente de áudio registrou bloqueio da ferramenta para sua prévia local; nenhuma rota alternativa foi tentada por esta revisão.
- **Custo gráfico:** medir o passe adicional dos filtros e recursos reais no dispositivo antes de afirmar FPS, memória, latência ou VRAM. Contagens limitadas de sprites/uniforms não são essas medições.
- **Evidência de execução:** Desempenho reportou separadamente 19/19 verificações WebGL do MapView, 9/9 do campo solar, 5/5 do material e, na entrega final, 7/7 do tema (3.584 pixels, erro ≤ 1), com zero avisos de binding/resize nos recortes material/tema. Evidência do autor em `docs/evidence/map-visual-presentation.md`. Arte registrou amostras reais isoladas de nuvens. Esta revisão não apresenta esses resultados como QA próprio ou aprovação humana da aparência.

Não há achado de fonte aberto neste parecer. Alterações após os hashes acima exigem reavaliação do trecho afetado; os gates de produto permanecem distintos da revisão de fontes.


