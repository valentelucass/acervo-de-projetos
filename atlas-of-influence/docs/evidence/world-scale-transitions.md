# Continuidade mundial entre escalas — checkpoint para integração

> **Checkpoint histórico rejeitado por regressão de fidelidade.** A autoridade baseada em RGB descrita abaixo confundiu sombras verdes com água e criou grandes recortes falsos. Os probes usavam a própria classificação como oráculo e não comprovavam fidelidade física. A solução e suas conclusões geográficas foram substituídas pela [correção vetorial e QA do renderizador](map-fidelity-regression.md). O congelamento abaixo se refere exclusivamente à integração anterior.

Data: 21/10/2026, America/Sao_Paulo.

**Código congelado e liberado ao central para build.** O pedido urgente de atualizar o executável foi atendido com um checkpoint compilável; não há edições concorrentes desta equipe durante esse build. Este relatório distingue implementação, testes/offscreen e QA ainda pendente. Não foi controlada a janela nativa nem executado build/test.ps1 integral neste chat.

## Problema observado e causa

Foram examinadas as sete capturas fornecidas: `631cfe09`, `2f17d9dc`, `70d55bc3`, `2fcf7960`, `92fbe9d4`, `f3edca3c` e `d849b95a` (arquivos `codex-clipboard-*.png` em `%LOCALAPPDATA%/Temp`). Elas mostram estuário/canais presentes no raster, sua perda na entrada do chão local, troca brusca de pixel art por manchas suaves e saltos de vegetação/cidades.

A causa não era somente o crossfade. O chão recebia apenas a base, reduzia 2048×1024 para 1024×512 com smoothing, buscava uma classe terrestre ao encontrar água e descartava água na interpolação. Depois pintava terra opaca sobre a máscara ADM/UF, além de colocar água opaca sob todo o retângulo local. Canais desenhados nos tiles, mas ausentes nos polígonos estaduais, eram aterrados. Um crossfade mais longo apenas adiaria o erro.

Também havia trocas discretas de árvores em 128/256, prioridades de edifícios em 24/48/96/144, e ativação de Santos que suprimia genéricas antes de completar sua apresentação. A prontidão por bounding box podia aceitar uma união de chunks com buraco no meio.

## Implementado globalmente

- **O raster original permanece visível em toda escala.** O chão genérico acrescenta somente microtextura preta/branca com alpha máximo de 3/255 sobre terra; não substitui cores, rios ou costa por uma paleta procedural opaca. A antiga água retangular local foi removida. Pixels de água reconhecidos não recebem essa microtextura.
- **Amostragem da mesma fonte já distribuída.** Base completa sem redução/smoothing e tiles residentes de 900×900, com seus limites mundiais, fornecem classes exatas. O tile de maior resolução contendo o ponto tem prioridade; a base é fallback. Não há busca de terra vizinha, interpolação que elimine água, nova fonte geográfica ou serviço.
- **Ownership e limites de referência.** O mapa continua proprietário dos bitmaps; a camada recebe referências emprestadas e guarda snapshots compactos de classes para até oito tiles. O mapa remove a referência antes de fechar seu bitmap. A leitura/classificação dos snapshots usa o preparo cooperativo, incluindo a base inicial.
- **Água física compartilhada.** `isPaintedWater` e uma revisão monotônica são transmitidos a cidades e Santos. Árvores, âncoras de construções e trechos de vias em água pintada são omitidos, mesmo que uma UF diga terra. As origens/cartografia não são deslocadas. A máscara geográfica incremental de cidades continua em cache; a autoridade de água não exige refazer consultas geográficas para cada pan.
- **Árvores entram por coortes estáveis da malha mundial.** A coorte espaçada já visível permanece; a seguinte cresce suavemente entre 112–144 e a última entre 224–256. A seleção mantém o limite de 4.000 e prioriza coortes estabelecidas antes das novas. Não há mudança de posição ao cruzar um limiar.
- **Cidades entram por prioridade com fades.** Faixas 24–32, 48–60, 96–112 e 144–160. A mancha persiste enquanto o primeiro conjunto aparece. Peças com alpha zero não consomem sprites; culling da textura inteira continua antes de `slice` e o teto continua 2.400. Layout, máscara incremental, recuperação no pan e atlas emprestado são preservados.
- **Prontidão por união real.** Cortes de retângulos e união de intervalos verificam cobertura, sem confundir a bounding box de chunks diagonais com cobertura completa. Chunks concluídos podem acrescentar detalhes sobre o raster ainda presente; dados inacabados não são publicados.
- **Cache frio e quente.** Chunk novo revela seus detalhes por aproximadamente 0,22 s. Uma substituição da mesma chave conserva a opacidade anterior; a chegada de uma nova referência marca a cobertura como suja sem descartar o chunk pronto antes de sua substituição. Uma cidade sair da lista visível não apaga sua clareira. Mantidos cache 16, cancelamento e raio `max(.08, layout.radius + .035)`.
- **Santos tem preparo cooperativo e commit atômico.** Máscara, distância, pixels e floresta são preparados por etapas; `advanceTransition` usa o relógio de render existente. Enquanto prepara, genéricas/raster continuam. Depois entra por revelação temporal, fade 128–160 e margem de 80 px nas bordas de ativação. Genéricas só são liberadas quando a opacidade costeira chega a 1; durante a passagem suas opacidades são complementares. Sem RAF adicional.
- **Água representada em Santos também é respeitada.** O veto à água entra antes da estimativa de distância e da elegibilidade de objetos. Uma máscara com canal **alpha explícito**, reutilizando a superfície pronta, impede que a antiga terra sólida em Graphics reapareça através dos canais transparentes. O PNG da água e as cinco manchas costeiras aprovadas não foram editados; a clareira de São Paulo continua `.28 × .13`.
- **Tiles e seleção visual também revelam detalhe.** Tiles carregados têm apresentação gradual; preenchimento/borda da seleção deixam de desaparecer porque um contêiner local com alpha zero foi considerado pronto. A passagem de escala usa a opacidade real. Não há estado React atualizado por quadro, relógio novo, pool duplicado ou alteração de atlas.

## Antes e depois com Canvas real, opacidade final 1

![Reprodução do chão anterior: canais cobertos por terra](world-scale-before.png)

![Chão atual: raster e canais preservados no mesmo enquadramento](world-scale-after.png)

Estas são **reconstruções offscreen de CPU**, sem HUD, cidades/nuvens ou renderer GPU, e não capturas do executável. Foram usadas a mesma janela mundial `[130,85]–[133,87]`, imagens locais reais, máscara de UFs real e os buffers RGBA gerados pelas camadas, compostos a **alpha 1**, depois de concluir o preparo. A baseline executa a cópia anterior de `urban-ground-layer.ts` com os helpers/fontes desta rodada; não pretende reproduzir byte a byte o binário antigo. As sete screenshots do usuário são a evidência visual original da regressão.

Resultado no recorte de 1200×800:

| Verificação | Camada anterior | Camada atual |
| --- | ---: | ---: |
| Pixels classificados como água no raster original | 238.013 | 238.013 |
| Desses pixels convertidos em classe terrestre após compor o chão | 59.539 | **0** |
| Maior diferença RGB nesses pixels | 193 níveis | 3 níveis |
| Canal `[-48.55,-1.4]`, RGB final | `[124,149,80]` | **`[29,108,133]`** |
| Centro de pixel azul próximo `[-48.705,-1.405]` | `[83,121,62]` | **`[28,104,129]`** |
| Controle terra `[-49.5,-.5]`, RGB final | `[118,144,76]` | **`[58,106,45]`**, preservando a fonte |
| Controle mar `[-47.5,-.5]`, RGB final | `[18,81,116]` | **`[18,81,116]`** |

Nos dois controles de canal, a superfície local tem alpha **zero** no estado final, embora a UF `BRA-594` declare terra. O retorno zoom 256 → 32 → 256 produziu composição RGBA com hash idêntico ao estado quente anterior. O limite de 4.000 árvores permaneceu respeitado.

O ponto exato `[-48.7,-1.4]` fornecido como segundo controle cai em uma fronteira de pixel. No PNG real, a coluna 338 é `[28,104,129]` e a 339 é areia `[205,187,137]`; aritmética geográfica/projetada pode selecionar lados diferentes dessa borda. A regra continua sendo a célula exata, sem remendo por coordenada. O relatório bruto inclui tanto esse ponto quanto um centro inequívoco no pixel azul ao lado.

Evidência reproduzível: `world-scale-probes.json` nesta pasta. Harness e baseline em `C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-desempenho/work/check-world-transitions.cjs` e `urban-ground-layer.before-transitions.ts`; execução `node <caminho-do-harness>`. Node/Pixi 8.22.0 e Canvas real do runtime já existente; sem dependência instalada, servidor ou nova arte. Os tempos do harness incluem inspeção/composição e não são benchmark de FPS. A maior fatia registrada nesse ensaio foi aproximadamente **9,12 ms**, embora o alvo cooperativo seja 4 ms; Canvas nativo, alocação e GC podem ultrapassá-lo.

## Validação do checkpoint

**123/123 testes do frontend em 16 arquivos passaram.** Checagens de tipos da aplicação e testes e ESLint com saída 0. Após a suíte, corrigidos somente problemas de tipo/lint em helpers dos testes; a implementação permaneceu a mesma. O responsável por Santos também confirmou 11/11 alvos, lint e tipos de seus dois arquivos ao congelar.

```text
npm.cmd --prefix frontend run test
npm.cmd --prefix frontend run lint
node frontend/node_modules/typescript/bin/tsc -p frontend/tsconfig.app.json --incremental false
node frontend/node_modules/typescript/bin/tsc -p frontend/tsconfig.test.json --incremental false
```

Há invariantes específicos para canal pintado dentro de UF terrestre com alpha final 1, nenhuma árvore em água, mudanças contínuas de coortes e prioridades em ambos os sentidos, reuso de máscara, recuperação no pan, teto de sprites, atlas emprestado, referência substituída sem apagar cobertura pronta, cobertura diagonal com buraco, cancelamento sem texturas de trabalhos inacabados e prontidão/cancelamento de Santos. Operações Canvas nativas de montagem/fill/drawImage/getImageData/upload continuam indivisíveis; os loops maiores devolvem controle por etapas.

## Checklist de continuidade e limites

| Área | Implementado / conferido nesta tarefa | Validação ainda necessária |
| --- | --- | --- |
| Litoral e ilhas | Raster original sempre aparente, união de land sem praia em borda interna de UF; amostras exatas e testes de cobertura | QA GPU/nativo de costas finas, ilhas subpixel e borda de Santos |
| Rios, lagos e estuários | Canal sintético de um pixel; UFs terrestres; controles e varredura RGBA reais em Belém, alpha 1; água compartilhada com objetos/vias | Ampliar observação visual para outros estuários/lagos mundiais no host |
| Vegetação | Coortes contínuas em 128/256, opacidade fria, identidade mundial, teto 4.000, nenhuma árvore sobre água reconhecida | Pan longo com cache cheio e cenários de alta densidade no host |
| Gelo e deserto | Classificadores e testes preservados; não há nova paleta procedural substituindo o raster; nenhum nearest-land | Inspeção visual de polos, deserto e montanhas em GPU |
| Cidades | Prioridades contínuas em 24/48/96/144, mancha conservada, cap 2.400, máscara/culling/recuperação; peças/vias em água omitidas sem nova consulta geo | Inspeção de várias cidades e da passagem genéricas/Santos no executável atualizado |
| Água e arte | PNGs originais intactos; sem água retangular genérica cobrindo rios; máscara alpha costeira explícita | Conferir render da máscara de Santos e animações no WebView2 |
| Ida/volta e cache | RGBA idêntico em 256→32→256 offscreen; testes de ambos os sentidos dos limiares e substituição quente | Medir cache frio/quente, zoom rápido e viewport menor no host |
| Orçamento e cancelamento | Snapshots até oito tiles, cache 16 chunks, preparo cooperativo, corte por viewport, descarte com ownership | Medir memória residente, upload e picos de quadro; não há promessa de FPS |

A resolução de desenho local de 256 px/grau **não cria precisão geográfica**. Os tiles têm 30 px/grau; a base, aproximadamente 5,69. Não existe dataset separado de todos os rios/lagos nesta distribuição. O mecanismo preserva a hidrografia já desenhada; não inventa canais ausentes nem transforma a arte em cadastro urbano. Em ausência de tile detalhado, o raster efetivamente disponível permanece aparente e a base fornece a classe conservadora.

O antimeridiano, territórios pequenos, todos os biomas/países e a máscara de Santos não receberam QA visual nativo nesta tarefa. O trim do cache continua com limite 16 e prioriza descarte de entradas fora da cobertura exibida; deslocamentos grandes podem precisar carregar nova decoração. O terreno original continua visível nesses casos. Não afirmar que toda a revisão artística mundial foi aprovada.

## Congelamento e entrega

Checkpoint informado ao chat solicitante `01a160de-2b32-7f82-b740-c56fc301c469` e ao central `01a16018-1be9-7722-a3c4-39cacbd5fb69`, com autorização explícita de Lucas. Central possui build integral, verificação de assets, reabertura e QA nativo; estes resultados não são reivindicados aqui. Nenhuma edição de código desta equipe durante o build urgente.

Arquivos de produção: `map-view.tsx`, `urban-ground-layer.ts`, `urban-ground-geometry.ts`, `pixel-city-layer.ts`, `pixel-world-layer.ts`, `coastal-sample-layer.ts`, helpers `terrain-paint-reference.ts`, `world-scale-transition.ts`, `world-scale-coverage.ts` e testes próprios/relacionados. `urban-ground-preparation.ts` e o raio das clareiras foram preservados. Layout e nuvens permaneceram sob seus outros responsáveis.

Relatórios `urban-performance-review.md`, `coastal-transition-performance.md` e `urban-transition-performance.md` descrevem snapshots anteriores e seus próprios ensaios. Este checkpoint os sucede no contrato de transição/readiness. `README.md` e `STATES.md` continuam reservados ao central.
