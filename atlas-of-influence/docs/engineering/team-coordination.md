# Equipe do Atlas of Influence

Organização criada por solicitação de Lucas em 21/10/2026. Os chats compartilham este projeto; a pasta inicial de cada chat não muda o caminho do repositório.

Projeto: `C:/Users/lucas/OneDrive/Documentos/projetos/atlas-of-influence`.

## Fechamento atual — 22/10/2026

Rodada integrada e encerrada: fontes congeladas, organização de 112 movimentações concluída, 596 testes frontend, CTest 5/5, build principal e smoke da cópia final aprovados. Legenda final conferida no host. Central consolidou [versão, evidências e limites](../evidence/integrated-game-delivery-2026-10-22.md); nenhuma nova frente está aberta. A janela QA final recebeu navegação humana e foi preservada, sem inputs adicionais. As atribuições abaixo registram a execução histórica desta rodada.

## Histórico de responsabilidades — três modos e iluminação, 22/10/2026

**Ampliação após 16h:** novos requisitos humanos acrescentaram HUD compacto, referências factuais nacionais/UFs/lideranças, Sempre dia, gabinete jogável, trilha e reorganização de fontes. Central possui App/menu/CSS/hook/bridge TS/painéis e helpers factuais por agentes exclusivos, manifesto global, scripts e QA nativo. Revisor coordena autor exclusivo do gabinete C++/SQLite/schema e outro autor exclusivo da movimentação de pastas. Arte possui retratos e fontes de liderança; Áudio possui música/mixer/controles; Desempenho mantém MapView/GPU; Cidades mantém fontes/LOD/vias; Fronteiras mantém estilo/algoritmos de divisas. Organização só começa após freeze dos autores, com mapa antigo→novo divulgado antes de qualquer correção posterior. Gates anteriores não comprovam os novos paths ou a nova persistência.

**Rodada aberta após RC2b:** luz regional distribuída com desaparecimento obrigatório no detalhe, além da correção de leitura/continuidade das divisas. Cidades possui fonte/aglomerações/LOD; Desempenho MapView/PixelWorld/consumidor GPU/máscara; Fronteiras diagnóstico/style/helper sem editar o MapView; Revisor audita dados/proxies e Qualidade revisa. Central integra/builda após freeze. Nenhuma frente deve controlar a janela pessoal ou atribuir desenvolvimento regional factual a rank/população sem fonte apropriada. O fallback persistente até zoom 256 da rodada anterior foi explicitamente superado pelo novo pedido.

Lucas aprovou aplicar Atlas Vivo, Operações e Cidades ao anoitecer, ciclo visual geográfico pausável e ambiência. O Central integra e faz o único QA nativo em pacote/perfil isolados; a partida pessoal e o dist em uso são preservados. Modo e fase não remontam o mapa nem alteram campanha/saves. Abaixo está o ownership vigente; as matrizes posteriores são históricas.

| Frente | Arquivos e limite de atuação |
| --- | --- |
| Central | app/styles, menu de apresentação, integração do áudio, map-visual-types.ts, docs globais, build e QA isolados. Agente exclusivo em visual-cycle.ts/test e map-balance-style.ts/test |
| Desempenho | map-view.tsx, pixel-world-layer.ts, day-night-layer.ts/test e adaptação do renderer. Um RAF/relógio visual; sampler de áudio usa coordenadas projetadas e luz local |
| Nuvens e arte | map-visual-presets.ts/test e world-cloud-layer.ts/test; luz por posição mundial, sem gerar/publicar novos PNGs nesta rodada |
| Cidades e animações | city-light-geometry.ts/test, city-night-layer.ts/test e hooks mínimos visibleNightLights em pixel-city-layer/coastal-sample-layer combinados com Desempenho; conferir ruas orgânicas/fumaça existentes |
| Fronteiras e ocupação | national-map-colors.ts/test; identidades estáveis por código. Sem criar controle militar no domínio ou editar renderer |
| Ambiência sonora | frontend/src/audio/**, audio-preview/**, frontend/public/audio/**, audio-preview.html e docs/audio/**; mixer offline, gravações locais com procedência, pausa/volume/mute e ciclo de vida |
| Qualidade do código | Revisão independente somente leitura; relatório único docs/evidence/visual-modes-quality-review.md. Sem build/QA nativo concorrente |
| Revisor | Conferência independente de requisitos/geografia e continuidade da aprovação humana. Sem editar arquivos pertencentes a outras frentes |

Cada frente publica API cedo, executa testes focais e congela seus arquivos antes dos checks integrados. Aprovação artística, testes automatizados, abertura do host e medição de desempenho são evidências distintas. O reforço humano de Santos orgânico/chaminés permanece válido; não reintroduzir teias ou grades rígidas nem ampliar o orçamento sem necessidade.

Entrega RC2b: fontes congeladas, build principal e pipeline completo aprovados às 15:56 (401 testes frontend/40 arquivos, CTest 5/5). Smoke da cópia final saiu 0 às 15:58. Central preservou o save pessoal e suspendeu inputs ao observar navegação externa na janela QA. [Entrega, versões observadas e limites](../evidence/visual-modes-integration-2026-10-22.md).

## Histórico de responsabilidades — rodada anterior

| Chat | ID | Responsabilidade e arquivos próprios |
| --- | --- | --- |
| Atlas of Influence \| Central | `01a16018-1be9-7722-a3c4-39cacbd5fb69` | Fixado; integração de menus/painéis/ações, app/styles, helpers de build, README/STATES e QA nativo exclusivo após congelamento. Map-view/câmera cedidos a Desempenho |
| Atlas of Influence \| Nuvens e arte | `01a160da-f79b-7b33-8430-355f46f6b081` | Integrar os estilos já criados, por pedido direto; `world-cloud-geometry.ts`, layer/testes e publicação local dos assets. Vento no mesmo sentido, pool total 24 |
| Atlas of Influence \| Desempenho | `01a160db-2a14-7d40-b3b2-39d4526b97e3` | Responsável único pelas transições visuais globais: `urban-ground*`, `coastal-sample-layer.ts`, `pixel-city-layer.ts`, `pixel-world-layer.ts`, testes/helpers e `map-view.tsx` quando necessário. Preservar rios/estuários, paleta, preparo fracionado, cache e limites |
| Atlas of Influence \| Qualidade do código | `01a160db-6120-72e1-a2da-8cfbe1b2be90` | Políticas jogáveis, C++/contratos/bridge e testes. Auditoria anterior em `code-quality-review.md` preservada |
| Atlas of Influence \| Revisor | `01a160db-9ce0-7193-b5d4-627824d0312a` | Catálogo offline e bandeiras das 258 unidades, fatos com procedência, componente e preparação de assets |
| Atlas of Influence \| Cidades e animações | `01a160de-2b32-7f82-b740-c56fc301c469` | Coordenação desta rodada, marca pixel art, helper de branding, ICO e integração nativa. Layout urbano anterior congelado |

Os chats especializados ficam na seção **Atlas of Influence** da barra lateral. O central acompanha integração; cada frente registra sua evidência e os arquivos concluídos.

## Nova rodada: continuidade entre escalas

Em 21/10/2026, Lucas rejeitou a composição urbana em teia, pediu nuvens visivelmente móveis no mesmo sentido, aplicação dos tipos já produzidos e correção do peso durante a aproximação. Em seguida enviou sete imagens de Belém/estuário e solicitou explicitamente um chat para alinhar as transições de todo o projeto.

O chat **Desempenho** foi designado para essa continuidade global. O escopo inclui rios/água que desaparecem quando o chão local assume, mudança abrupta de paleta/textura, entrada de árvores/cidades, cache frio/quente e ida/volta de zoom. Não é um remendo restrito a Belém. O central cede a edição de `map-view.tsx` durante essa implementação e mantém integração, build/checks finais, README/STATES e host. O subagente que fracionou o preparo genérico e cacheou máscaras urbanas concluiu e transferiu seus arquivos; suas otimizações devem ser preservadas.

O chat Cidades e animações coordena esta rodada e mantém a arte urbana congelada para revisão. A correção anterior do culling costeiro está registrada em `docs/evidence/coastal-transition-performance.md`; a nova continuidade deve produzir `docs/evidence/world-scale-transitions.md`. Implementação, teste automatizado e aprovação artística/QA nativo são evidências distintas.

O controle da janela nativa foi interrompido com Escape físico durante a investigação do erro de abertura. Não retomar automação dessa janela nesta rodada; checks sem UI podem continuar. O erro relatado não foi reproduzido e não deve ser declarado resolvido sem evidência. A investigação fica em `docs/evidence/launch-error-revision.md`.

Esse bloqueio pertencia à investigação anterior. Lucas pediu posteriormente para reabrir o jogo e continuou solicitando as correções; na rodada de fidelidade abaixo, o Central é o único responsável pela nova inspeção nativa e pela abertura da versão efetivamente recompilada.

## Regras de colaboração

### Rodada de fidelidade, produto e identidade visual — 21/10/2026

Após o checkpoint anterior, Lucas mostrou recortes quadrados de água em Santos/São Paulo/Taubaté e rejeitou a fidelidade do mapa. Pediu várias nuvens do mesmo tipo em grupos, nova logo/favicon/ícone em pixel art, bandeiras de todo o catálogo, informações por país, menus e barra inferior contextual com ações que expressem o projeto geopolítico. As imagens e o relato não constituem aprovação do checkpoint anterior: a regressão de máscara precisa ser corrigida e observada nas cenas afetadas.

Ownership desta rodada:

- **Desempenho:** fidelidade/autoridade das máscaras e cartografia, terreno/map-view/coastal/cidades, helpers, autoria/preparo e testes de mapa. Raster decorativo grosso não pode determinar sozinho recortes físicos de terra/água. Conferir outras regiões, sem remendo exclusivo de Santos.
- **Nuvens e arte:** composição em grupos coerentes do mesmo estilo, mantendo os quatro tipos, vento leste e teto total de 24 sprites físicos. Não há novo relógio ou geração de nuvens nesta rodada.
- **Revisor:** catálogo offline tipado, fatos com fonte/data e bandeiras das 258 unidades, incluindo tratamento explícito dos casos especiais. Novos arquivos de catálogo/componentes/estilos próprios, dados/assets e helper de preparação; não editar a interface principal.
- **Qualidade do código:** recorte jogável de políticas no C++/contratos/bridge/testes, com custos/elegibilidade e resultado visível. Central integra os comandos na UI. Não transformar os demais países geográficos em simulação fictícia nem apagar saves.
- **Central:** app/styles/componentes/painéis/menus/barra inferior, favicon no HTML, integração de contratos, helpers de build, README/STATES e QA nativo. Não editar os arquivos próprios de mapa, nuvens, catálogo ou backend durante essa implementação.
- **Cidades e animações (este chat):** coordenação, identidade pixel art com subagente dedicado, assets/public/branding e helper próprio; recursos ICO do host e integração em native/main.cpp/CMakeLists. Não editar app/styles ou contratos em paralelo.

Cada frente congela seu código antes do build integrado. A versão reaberta ao usuário deve ser recompilada a partir desse checkpoint; abrir com NoBuild antes da compilação foi a causa da discrepância entre fontes novas e runtime antigo na rodada anterior. QA de fidelidade deve observar Santos/SP/Taubaté/Belém e amostras globais; a abertura da janela e testes de buffers não substituem a inspeção dessas cenas.

- Um responsável por arquivo em edição. Comunicar conclusão antes de transferir ownership.
- Não sobrescrever mudanças dos demais, criar cópias concorrentes do renderer ou alterar manifestos globais numa exploração de arte.
- Revisão e auditoria inicial leem o código corrente e identificam arquivos em movimento; relatório não equivale a aprovação final.
- Testes pequenos de cada área podem rodar separados. O central executa build completo, checks finais e QA nativo após integrar.
- Só uma frente controla a janela do jogo durante QA. Preservar os assets aprovados, o HUD mínimo e os limites de objetos.
- Atualizar [STATES.md](../../STATES.md) com o resultado consolidado. Nenhum chat deve afirmar FPS ou consumo sem medição.
