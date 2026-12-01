# Revisão independente — mundo, atmosfera e cidades

Data: 21/10/2026, America/Sao_Paulo. Primeira revisão do estado local sem commit, com leituras entre aproximadamente 20h45 e 20h52 e releitura restrita das correções às 20h53. Repositório: `C:/Users/lucas/OneDrive/Documentos/projetos/atlas-of-influence`.

**Resultado: três achados P2 no snapshot, todos corrigidos no código pelo central e relidos; Escape também conferido visualmente na prévia pelo central. QA final no host pendente. Nenhum P0/P1 confirmado.** As descrições preservam os gatilhos originais para rastreabilidade. A revisão não aprova a entrega artística, M1, desempenho ou integração nativa. As constatações abaixo combinam leitura de código e ensaios isolados em memória; a evidência visual posterior está atribuída ao central. Não houve controle da janela Windows por esta revisão.

## Achados por gravidade

### 1. [P2] Limpar seleção com Escape apaga a cidade e o chão local

- **Estado após releitura:** **corrigido no código, QA final pendente**. No hash `b7ac12ec82491da18d9f23d771a824125992050a5fe7893312140fb3244f6069` de `map-view.tsx`, `exploredCountry` só muda se a seleção é preenchida (`:469`). Selecionado → vazio preserva o país para detalhes (`:380–391`), UFs (`:485`), cidades (`:493–500`), chão (`:501–502`) e rótulos regionais/urbanos (`:412–413`). Destaque e balanças continuam usando a seleção atual. A descrição abaixo preserva o gatilho do snapshot anterior; não houve execução nativa do fluxo.
- **Adendo de QA visual, informado pelo central em 21/10/2026:** na prévia 1280×720, Brasília em zoom 192 → Escape preservou **148 sprites urbanos, quatro chunks prontos, 177 árvores, seis emissores/18 partículas de fumaça e câmera idêntica**, com painel fechado. Isso confere a continuidade visual de Escape nesse caso da prévia; **host Windows ainda pendente**. O central informou também ajustar os diagnósticos de região para `exploredCountry`, pois as UFs da cena já eram conservadas. Essa observação foi executada pelo central, não pelo revisor; não foi vinculada a um novo hash nem substitui os ensaios do snapshot anterior. Os números de fumaça são somente registro do caso observado, sem revisão independente dessa integração.
- **Local principal:** `frontend/src/app.tsx:193`.
- **Cadeia:** `frontend/src/pixel-world-geometry.ts:61`, `frontend/src/pixel-world-layer.ts:58–59` e `frontend/src/urban-ground-layer.ts:154–159`.
- **Gatilho:** selecionar Brasil, usar Explorar São Paulo ou Brasília e pressionar Escape uma vez. O comando de exploração já fecha os painéis e aplica zoom 192 (`app.tsx:173–186`), portanto Escape limpa imediatamente `selected`.
- **Efeito:** a seleção vazia faz `cityPlacements` retornar `[]`, desativa os grupos urbanos e oculta o chão local. A câmera permanece aproximada, expondo o raster macro ampliado. A paisagem depende indevidamente da seleção do HUD. Santos conserva a cena por uma exceção explícita para seleção vazia em `coastal-sample-layer.ts:228`; as cidades genéricas não têm continuidade equivalente.
- **Evidência:** com os dados reais em zoom 192, o ensaio de seleção passou de 18 localidades para zero em São Paulo e de seis para zero em Brasília ao trocar `BRA` por seleção vazia. A ocultação do chão foi confirmada pelo fluxo do código. Não se trata do botão X: X preserva a seleção corretamente.
- **Correção recomendada:** manter um contexto geográfico próprio para a cena explorada, separado da seleção/painel. Limpar seleção deve remover destaque e interfaces, preservando cidade, chão e câmera. Conferir São Paulo e Brasília → Escape, além de X e Santos.

### 2. [P2] Aumentar zoom através de 64 faz cidades já visíveis desaparecerem

- **Estado após releitura:** **corrigido no código, QA final pendente**. `pixel-world-geometry.ts:77–78` usa separação fixa de 46 pixels acima de zoom 14, removendo o salto em 64. A regressão com dados reais foi adicionada em `pixel-world-geometry.test.ts:54–61`. Repeti o ensaio original em memória: 17 localidades antes e depois, nenhuma perdida, Denver presente nos dois enquadramentos. A descrição abaixo registra o comportamento anterior.
- **Local:** `frontend/src/pixel-world-geometry.ts:77–80`.
- **Gatilho:** enquadrar Aurora/Denver, selecionar EUA e aumentar zoom de 63,999 para 64. A separação mínima salta de 46 para 60 pixels; duas localidades que passavam no filtro podem deixar de passar durante a aproximação.
- **Efeito:** o layout inteiro da cidade excluída desaparece e sua clareira também deixa de integrar o chão local. O fallback de mancha urbana de `PixelCityLayer` não resolve esse caso, pois a localidade já foi retirada da lista antes de chegar à camada. É uma regressão de continuidade de LOD, mesmo sem atingir o orçamento de 18 localidades ou 2.400 sprites.
- **Evidência reproduzível:** usar centro mundial de Aurora `[75.191503,45.304143]`, bounds `{minX:72.691503,maxX:77.691503,minY:43.897893,maxY:46.710393}` e `scale = 4 * zoom`. Com `world-places.json` distribuído e a função atual: zoom 63,999 inclui Denver e retorna 17 localidades; zoom 64 exclui Denver e retorna 16; zoom 80 ainda exclui; zoom 82 volta a incluir. Aurora e Denver estão separadas por 0,1831497555 graus de mapa, cerca de 46,886 pixels no limiar. San Bernardino/Riverside e Corvallis/Albany também apresentaram perdas ao cruzar 64 na amostra inspecionada.
- **Correção recomendada:** tornar a separação contínua no limiar e garantir que o filtro de localidades não elimine uma cidade estabelecida durante a aproximação apenas por troca de faixa. Separar eventual desobstrução de rótulos da presença da composição urbana. Acrescentar regressão com um par real que atravessa o limiar.

### 3. [P2] Sombras de rocha do Saara são classificadas como vegetação

- **Estado após releitura:** **corrigido no código, QA final pendente**. `urban-ground-geometry.ts:21` reconhece sombras quentes áridas e `:24–25` exige predominância de verde para vegetação. A regressão está em `urban-ground-geometry.test.ts:33–39`. Ensaio isolado com as sete cores: `(70,40,30)`, `(157,114,76)`, `(171,141,102)`, `(139,103,71)` e `(137,100,69)` retornam `desert`; `(55,40,35)` e `(80,80,80)` retornam `rock`. Controle `(15,35,17)` continua `vegetation`. Nenhuma dessas sete cores agora habilita árvores. A descrição abaixo preserva a falha anterior; falta observar os chunks efetivos no host.
- **Local principal:** `frontend/src/urban-ground-geometry.ts:23`.
- **Consumo:** `frontend/src/urban-ground-layer.ts:392–396`; a mistura de chão em `:347–366` também aceita o resultado verde.
- **Gatilho:** selecionar Líbia (`LBY`) e explorar aproximadamente 15,6°E / 25,1°N, zoom 192, aguardando os chunks. O ponto mundial `[195.6,59.9]` pertence a LBY na geometria distribuída e fica na máscara de autoria `SAHARA`.
- **Causa e efeito:** o fallback do classificador é `vegetation`. Sombras marrons escuras do próprio terreno preparado não passam pelos limiares de deserto, terreno seco ou rocha; consequentemente habilitam cor de vegetação e árvores, embora sejam relevo desértico. A correção da neve no preparador macro não impede essa reinterpretação local.
- **Evidência de asset:** a célula `(556,184)` da referência reduzida a 1024×512 corresponde aos quatro pixels originais `(70,40,30)`, `(157,114,76)`, `(171,141,102)` e `(157,114,76)`. Redução BOX produz aproximadamente `(139,103,71)`; BILINEAR do Pillow produz `(137,100,69)`. Ambas as cores retornam `vegetation` na função atual.
- **Evidência de elegibilidade:** nas funções reais de geometria, a célula mundial `[195.46875,195.8203125] × [59.6875,60.0390625]` contém 305 candidatos; 183 passam densidade/prioridade e 44 passam o stride 2 do zoom 192. Esses números são do ensaio isolado, sem clearings, máscara Canvas e orçamento global; **não são árvores contadas no host**. O Pillow também não comprova os pixels exatos do `drawImage` do WebView2.
- **Correção recomendada:** exigir evidência cromática de verde para classificar vegetação e reconhecer sombras quentes como terreno árido/rocha. Cobrir as cores de relevo efetivamente distribuídas e suas misturas de redução, além das cores planas da paleta. Conferir o ponto indicado no host após a correção.

## Escopo inspecionado e evidências favoráveis

### Implementado e conferido por código/ensaios isolados

- **Câmera:** `map-camera.ts`, seus testes e integração em `map-view.tsx:541–567` usam cover, extensão mundial `0..360 / -5..175`, mínimo 1 e máximo 256. Resize preserva o centro antes de reaplicar escala e clamp. Ensaio de 120 combinações de dimensões, zoom e pans extremos: zero violações de cobertura na amostra. Reset retorna a 1. Isso não substitui redimensionar a janela nativa.
- **Nuvens:** posição, dimensões e identidade dependem de seed; vento depende de identidade/tempo. O contêiner recebe a mesma transformação mundial do terreno. Inspecionados `world-cloud-geometry.ts:43–98`, `world-cloud-layer.ts:25–90`, `pixel-world-layer.ts:102–124` e montagem/descarte no mapa. Em 84 combinações de enquadramento/zoom/tempo, nenhuma nuvem selecionada na referência ampliada ficou ausente dos candidatos correspondentes. Incluídos zooms 1, 4, 8, 64, 90, 128 e 256, bordas noroeste/sudeste, Santos, outro ponto continental e tempos 0/40/600 s. Pool 24, até 30 Hz, pausa com página oculta/movimento reduzido e ownership de textura/bitmap estão coerentes. Nenhum defeito de nuvens foi confirmado; suavidade e composição do crossfade sob orçamento ainda exigem QA visual.
- **Cidades no snapshot:** São Paulo é policêntrica, com 503 objetos completos; Brasília tem eixos e bairros planejados, com 143. A identidade real da fonte aciona esses arquétipos. Os objetos são arte; não há população ou produção inferida nem escrita no estado C++. Nova composição orgânica está em andamento e não foi revisada.
- **LOD interno:** a localidade pequena do ensaio conservou mancha nos níveis sem prédios (23,99, 24 e 47,99), ganhou seis sprites em 48, sete em 96 e 12 em 144. Nos ensaios com dados reais e máscara de UFs, São Paulo, Brasília e Recife receberam sprites nas faixas de 24/48/96/144. Isso confere a entrega de objetos, sem comprovar aparência no renderer.
- **Culling e retenção urbanos:** a segunda versão de `pixel-city-layer.ts` calcula limites da textura, incluindo anchor e rotação, antes do orçamento. Ensaio sintético com 18 layouts de metrópole, usando objetos Pixi reais sem renderer: 2.400 sprites visíveis/alocados; depois uma cidade: 501; depois lista vazia: zero. Após percorrer mais identidades, cache de layouts permaneceu em 32 e grupos em 18. Destruir a camada consumidora preservou a fonte compartilhada do atlas. Não foi medida memória ou taxa de quadros.
- **Chão e autoria:** cache local limitado a 16 chunks; árvores visíveis/alocadas limitadas a 4.000 por código. Máscara conjunta evita litoral entre UFs. Texturas geradas têm descarte próprio e o atlas é emprestado. O pipeline atual exclui deserto da regra de neve (`tools/prepare-pixel-terrain.py:202–205`) e remove calotas vizinhas na máscara árida (`:291–294`). Não encontrei outro defeito concreto nessa correção por leitura; não regenerei nem comparei exaustivamente os 72 tiles.
- **Erros:** falhas cartográficas detalhadas preservam o mapa base e mostram estado de fallback; falha inicial mostra alerta. Falhas de preparação do chão mantêm o macro. Carregamento de água tem cancelamento e fecha bitmap que chega após descarte. Ausência de retry inicial não foi classificada como defeito obrigatório neste escopo.

### Não validado nesta revisão

Sem build, `scripts/test.ps1`, suíte geral, smoke, controle da janela nativa, screenshots, benchmark, medição de memória, FPS, tempo de quadro ou latência de preparação. Os ensaios foram executados em memória por transpilação das funções/classes atuais, sem gerar arquivos de runtime ou testes novos. Um ensaio inicial foi descartado porque a assinatura de `PixelCityLayer.update` mudou durante a leitura; ele foi repetido com `bounds` na versão nova. Testes existentes e evidências anteriores não aprovam automaticamente o snapshot atual.

Foram lidos `AGENTS.md`, `STATES.md`, `README.md` e ADR 0006. A skill graphify foi consultada; não existe `graphify-out/graph.json`. Não foi criado grafo, respeitando a autorização de escrever somente este relatório. O estado Git encontrado contém a fundação como arquivos não rastreados; não existe diff de commits suficiente para atribuir cada problema a uma alteração isolada.

## Arquivos em movimento e rastreabilidade

- **Desempenho:** `pixel-city-layer.ts` mudou durante a revisão de 7.273 para 8.444 bytes. O hash inicial era `6b6d53bd8e8f3fe01d0fc5bee5a115a149daf42f23838a389bef64a6a58decd5`; os ensaios finais usam o hash de 8.444 bytes abaixo. Helper de culling separado ainda não existia nas leituras desta revisão. Mudanças posteriores exigem nova conferência.
- **Central:** `map-view.tsx`, câmera, README/STATES, integração e QA nativo continuam sob sua responsabilidade. A câmera permaneceu estável; `map-view.tsx` mudou no fechamento para corrigir Escape e foi relido novamente no hash `b7ac12ec82491da18d9f23d771a824125992050a5fe7893312140fb3244f6069`, somente quanto ao fluxo do achado 1. As correções de separação/bioma também foram relidas conforme os achados 2 e 3. A tabela principal conserva o snapshot dos ensaios anteriores; os hashes da releitura estão abaixo. Integração de fumaça de até 18 partículas e novo layout orgânico continuam em progresso e não integram o escopo conferido.
- **Cidades e animações:** `urban-layout.ts/test.ts` foram anunciados como em movimento para bairros/ruas orgânicos. Os números e a inspeção desta primeira revisão referem-se ao layout de grades anterior, identificado abaixo; não significam aprovação das próximas versões.
- **Arte:** alternativas de nuvens em nova pasta não foram tratadas como runtime ativo nem aprovadas visualmente.

Hashes SHA-256 do snapshot inspecionado; os caminhos relativos partem da raiz indicada no início:

| Arquivo | SHA-256 |
| --- | --- |
| `frontend/src/app.tsx` | `a0dfd49e38508573eedde35ffe241d075aa8454c752a6285b2e5993bd3888923` |
| `frontend/src/map-view.tsx` | `9407ca3126b036e7f8b4b82ed466dd9529ad8bdd9c1ea444893a121cea1538f1` |
| `frontend/src/map-camera.ts` | `4356399c2742d45c519b3ac7b3db33f971a68c8669449b522c87597bda864765` |
| `frontend/src/map-camera.test.ts` | `a28f8a2aa401e097f3a2a0ad46ee1e2f76bec0a99b88f5dc9322efd83e31ad5a` |
| `frontend/src/pixel-world-layer.ts` | `a39c50879e5650853765445e33519d7e0b6dd6dcbd92c4b74148adde46cdf887` |
| `frontend/src/pixel-world-geometry.ts` | `2dff8ea05991b56e8c551e3e54078bd71a21d6721b7816ddcf137ce301f0dec6` |
| `frontend/src/pixel-city-layer.ts` | `9d2feaa01351b817e0c700de5caafac1b594e21f89d904c5badaede27f99b15e` |
| `frontend/src/urban-layout.ts` | `7d94f6f78528cfdab5a1764f73f9c0a79db202c4ff73b25c1ba9a97d1c1f6065` |
| `frontend/src/urban-layout.test.ts` | `eead8e8edad5d96f993adc9bc3979dafa419920b0921de122d8d45a7c0df80b9` |
| `frontend/src/urban-ground-layer.ts` | `6566620bbf0519af319fed3c1635b245d406b4019ea61551c797a6c2bdeb099c` |
| `frontend/src/urban-ground-geometry.ts` | `d5e004a9cc2277ca0066744f87c7aaf6fbe9920474dadfab0e2926eda2b47ae9` |
| `frontend/src/world-cloud-layer.ts` | `ceb0f88381fef441101907d55f3e79bca45b7c4e0b3e2c049d280ed93914dda9` |
| `frontend/src/world-cloud-geometry.ts` | `2bbb3578811d7a8a1a1dc98c38336a08cfa2937864ac735f6b911ac5e932ca3b` |
| `tools/prepare-pixel-terrain.py` | `e17535de18e96f2c3aad1abc8c9bc3a7b1d58782ddd95fbf60b4f65a6637f232` |
| `assets/maps/terrain/pixel-base-map.png` | `26cb60f7108def51405fb953d0618d8c14f7da35d0db533af8c89f2a24d07cb1` |

Hashes SHA-256 da releitura restrita das três correções, às 20h53:

| Arquivo | SHA-256 |
| --- | --- |
| `frontend/src/map-view.tsx` | `b7ac12ec82491da18d9f23d771a824125992050a5fe7893312140fb3244f6069` |
| `frontend/src/pixel-world-geometry.ts` | `fd9ec959981880331b73a82a4991935d559fbca3d5f9198b06fa8adceee9d1ac` |
| `frontend/src/pixel-world-geometry.test.ts` | `87e9d9d1ce6cb5b94cb3a9551a763d667f4e4b0c457c177e0744e85277efc5a5` |
| `frontend/src/urban-ground-geometry.ts` | `362edfee347b900db8be5fc54381e745b6d9e0e379747fc8b7b8d3940cef5f07` |
| `frontend/src/urban-ground-geometry.test.ts` | `bf210eaa0d9717e7784f80e1c44a4e2783746d78aa3452bb6b315dd8bf2dec18` |

Somente `docs/evidence/independent-review.md` foi escrito por esta revisão. Runtime, arte, saves e arquivos dos demais responsáveis foram preservados. Esta primeira revisão está encerrada, incluindo a releitura restrita das três correções e o adendo de QA visual de Escape informado pelo central: **corrigido no código, QA final no host pendente** para todos os achados; Escape já conferido na prévia no caso descrito. Não foi reaberto o escopo de fumaça, layout orgânico ou demais mudanças em integração. Por solicitação explícita do central no fechamento, foram enviados a ele os pixels, coordenada e condição do Saara, assim como o gatilho do zoom 64. Este relatório permanece a evidência persistente, independente da troca de mensagens.
