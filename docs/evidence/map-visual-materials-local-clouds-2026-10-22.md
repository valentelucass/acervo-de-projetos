# Materiais dos três modos e luz geográfica nas nuvens

Data: 22/10/2026. Estado: **implementado, testes focais e amostras isoladas aprovados; integração/QA do renderer final sob a Central**.

## Ownership e escopo implementado

Novos `frontend/src/map-visual-presets.ts` e `.test.ts`; alterações em `world-cloud-layer.ts` e `.test.ts`. Nenhuma alteração em geometria, PNGs, índice, mapas, relógio, cidades, PixelWorld, MapView, scripts, dist ou saves. Os tipos compartilhados vêm de `map-visual-types.ts`; o campo solar vem do `visual-cycle.ts` da frente responsável pelo ciclo.

Os modos aprovados são Atlas Vivo (`atlas-vivo`), Operações (`operacoes`) e Cidades ao anoitecer (`cidades-ao-anoitecer`). Não foi gerada arte nova: os materiais procedurais e seus parâmetros são fornecidos ao renderer, preservando as texturas autorais e a miniatura aprovadas.

## Contrato público dos presets

`getMapVisualPreset(mode: MapVisualMode): MapVisualPreset` retorna uma referência constante, profundamente congelada. O módulo não conhece câmera, relógio, simulação, textura ou estado de UI.

| Grupo | Conteúdo consumível pelo renderer |
|---|---|
| `terrain` | Identidade material/padrão, força de textura/relevo, cor/alpha de contorno, wash, paletas de solo/vegetação/luz/sombra e tints separados para dia/penumbra/noite |
| `ocean` | Paletas/tints de mar, baixios e parâmetros de bandas batimétricas, espaçamento, espessura e alpha |
| `borders` | Traços diferentes de país, soberania, frente e apoio escuro; gramática, cor, densidade, ângulo e espessura da hachura de ocupação |
| `labels` | Texto/placa/filete, alpha, fonte, pesos e tamanhos de rótulos e capitais |
| `clouds` | Tints de dia, penumbra e noite |
| `atmosphere` | `nightColor`, `nightOpacity`, `twilightColor`, `twilightOpacity` para o overlay geográfico GPU |
| `lights` | Cores de luz/núcleo, intensidades por fase e limites de halo |
| `nationalColors` | Identidades BRA/USA/PRY por modo, fora da amostragem de luz |

Cores são números opacos `0xRRGGBB`; alpha/força/contraste ficam em `[0,1]`. Medidas `Px` são pixels lógicos. O ângulo da hachura é uma direção gráfica, não geometria de avanço territorial.

`sampleMapVisualLighting(mode, illumination): MapVisualLighting` fornece `terrainTint`, `oceanTint`, `cloudTint` e `cityLightStrength`. Recebe somente os fatores locais e retorna combinações convexas contínuas, com clamp de entradas e fallback diurno neutro quando os fatores são inválidos/zerados. O arredondamento RGB é a única quantização. `twilight01` é tratado como envelope local, sobre a participação dia/noite; não seleciona uma paleta discreta por horário. `localPhase01` não troca a identidade nacional.

**`terrainTint`/`oceanTint` são adapters alternativos ao overlay atmosférico para o mesmo material. Não devem ser empilhados com ele.** Desempenho recebeu esse contrato e posiciona sua atmosfera abaixo de nuvens, luzes e rótulos. O Atlas Vivo usa tint diurno branco e wash zero, preservando a arte original no lado claro.

## Gramáticas completas, além de paleta

| Modo | Material/padrão | Tratamento distintivo |
|---|---|---|
| Atlas Vivo | `mineral-pigment` / `mineral-clusters` | Relevo e textura de miniatura, contornos discretos, wash zero, placas escuras e hachura larga/esparsa |
| Operações | `topographic-print` / `engraved-contours` | Wash osso 0,20, relevo/contorno de impressão mais fortes, mais bandas batimétricas, hachura oblíqua e fonte monoespaçada, luz civil sem halo |
| Cidades ao anoitecer | `night-miniature` / `night-relief` | Wash naval 0,08, sombras frias, placas navais e intensidade urbana noturna maior com halo limitado |

Opacidade máxima de atmosfera noturna: 0,58 / 0,38 / 0,68, respectivamente; penumbra: 0,10 / 0,08 / 0,14. Os três modos compartilham o mesmo campo solar; Anoitecer não fixa o mundo inteiro em noite. Esses são parâmetros implementados; sua aplicação artística final ao terreno depende do renderer da frente responsável, não é comprovada apenas por retornar o preset.

| Modo | Brasil | EUA | Paraguai/controlador de exemplo |
|---|---|---|---|
| Atlas Vivo | `#28774B` | `#3B6FA5` | `#B75A36` |
| Operações | `#2D603F` | `#3F5786` | `#A94835` |
| Cidades ao anoitecer | `#399475` | `#769CC2` | `#C96548` |

As nove cores foram comparadas à API real `nationalMapColor` de Fronteiras, todas iguais. Luz, seleção e zoom não modificam esses dados. O Brasil conserva a identidade verde; o teste também verifica vegetação noturna verde e contraste dos pares de frente/apoio e texto/placa. Não se afirma que esses testes medem o contraste de todos os pixels do renderer integrado.

## WorldCloudLayer: iluminação por peça

`setVisualFrame(frame: MapVisualFrame): void` copia os três primitivos do snapshot e atualiza somente o tint das peças visíveis. Snapshots idênticos são ignorados. **O setter não chama `requestRender`, candidates, culling, fetch ou criação de textura.** O chamador já possui o repaint do tick visual. Isso evita que o avanço da fase acione o callback de invalidação global de geometria. O callback assíncrono de textura pronta permanece intacto.

Cada placement usa sua posição mundial atual, depois do vento e da cópia geográfica: `longitude = point.x - 180`, `latitude = 85 - point.y`. A camada consulta `localIllumination(frame.phase01, longitude, latitude)` e o tint do preset. A fase é global e a iluminação é local. Cópias com 360° de diferença recebem a mesma luz. Não há tint único de tela ou de grupo.

Sem frame, o branco `0xFFFFFF` do comportamento anterior permanece. Pausar a fase não para o vento já existente; uma nuvem pode atravessar o campo luminoso parado ao se deslocar. Pan/zoom, nova seed de campo consultado e reutilização do pool não conservam tints de outra identidade por engano. O descarte limpa o snapshot e ignora chamadas posteriores.

Permanecem: compact-cumulus desativado, três texturas compartilhadas, thin-sparse v3, espelhamento horizontal estável, dimensões locais 2×, vento leste, cache de células, admissão atômica, **24 sprites físicos e seis grupos**. Nenhum React state ou relógio adicional por quadro foi introduzido.

## Verificações executadas

- Execução conjunta às **15:27 de 22/10/2026, São Paulo**: **59/59 em quatro arquivos** — presets 8, camada 18, geometria preservada 17, ciclo compartilhado 16.
- ESLint dos quatro arquivos de ownership: saída 0.
- TypeScript estrito focal, `--noEmit`, ES2023/DOM, resolução bundler e tipos Vite/Node: saída 0.
- Revisão independente: aprovada. O risco de reagendamento por setter foi tratado com atualização material-only e teste específico.
- Auditoria isolada das funções reais: 60 combinações de modo/fase/coordenadas, periodicidade em longitude e nove comparações com as cores nacionais de Fronteiras.
- Presets: imutabilidade profunda, gramática de Operações, endpoints/clamp, continuidade em mil passos, contraste de pares e limites de luzes.
- Camada: dia/noite simultâneos, 101 amostras de penumbra com passo máximo de oito níveis RGB, vento atravessando o terminador, frame anterior à carga, pooling, seam, pan/zoom, pausa/retomada, snapshot por valor, idempotência e descarte. Alterar a fase não gera callback de render global, candidates/culling, requisições ou texturas.
- Geometria, índice e os quatro PNGs de autoria/publicados continuam com seus hashes anteriores. Nenhuma nova preparação de assets foi necessária.

## Amostras reais isoladas

Página temporária própria, Vite em diretório de trabalho separado e Pixi WebGL usando `WorldCloudLayer` real, três PNGs reais, presets reais e função solar real. Conferidos Atlas Vivo/fase 0,50, Operações/fase 0,25 e Anoitecer/fase 0,75. A janela mostrou **22 sprites visíveis, 24 alocados e três texturas**, sem erros/avisos no console da amostra. A mudança da fase desloca a leitura de dia/noite no mundo e nas nuvens, sem mudança de posições ou do pool.

Capturas na pasta outputs desta conversa:

- `cloud-local-light-atlas-phase050.jpg`
- `cloud-local-light-operacoes-phase025.jpg`
- `cloud-local-light-anoitecer-phase075.jpg`

O fundo da amostra usa a base de terreno real com **sombra 2D de referência calculada**, não o shader/material integrado de Desempenho. As capturas comprovam a camada de nuvens e a ligação dos presets/campo local; não comprovam a gramática final do terreno, luzes urbanas ou execução no host. O JSON `map-visual-materials-validation.json` contém hashes, amostras locais e contagens. A página e o servidor temporários foram usados somente para esta inspeção, sem operar o jogo ou escrever em dist.

## Aproximação e próximo passo limitado

O tint atual é amostrado **no centro de cada sprite**. As peças de um grupo recebem amostras distintas, mas uma única textura macro que atravesse a penumbra ainda não contém gradação dentro da superfície. Esta limitação é deliberada; não foram multiplicados sprites, PNGs, texturas ou relógios para escondê-la.

Solução proposta para posterior alinhamento com o renderer: um shader de nuvens compartilhado que receba posição mundial interpolada do quad existente e os mesmos uniformes de fase/paleta, avaliando o campo local por fragmento. Deve reutilizar a textura e o pool de até 24 quads, sem PNG por hora ou split em novas peças. Exige verificar batching, custo e continuidade no seam antes de adotar; **não está implementado nesta rodada e não há alegação de desempenho**.

## Freeze

| Arquivo | SHA-256 |
|---|---|
| `frontend/src/map-visual-presets.ts` | `25c5516a37df956356902f1dd3b4415fc79cec3d8ced4d59cbdbfddae3902829` |
| `frontend/src/map-visual-presets.test.ts` | `ac3033973e43df5d2619a15a5c2051b53eb19e090ff5c9a327cd5600b3d0c131` |
| `frontend/src/world-cloud-layer.ts` | `8f9b45ec5ea2e64f73ace531433a7badbbb2a87d43bd7e0609fdfd155fb2bdc7` |
| `frontend/src/world-cloud-layer.test.ts` | `37ccff2e0e2aa4a2c6c1a3d6207ea3a98906f1d49aa91da10453c85475f52838` |

Preservados: geometria `d4c33a192aaa8c73ba3f4750aa5327f3dc75ba8342c9007b3419000dfb5deeae`; índice `43eff3e74f6fc77d0ffa355ea6b86534ceaa82696fb6443cb63c9581c7256198`; thin-sparse v3 `976f66b59c6bf92aa4efd781b61c874209f337e07e5937454085b016631127f8`.

Central/Desempenho receberam os exports cedo para integrar. README/STATES, demais renderers, build e QA final continuam com seus responsáveis. Esta frente não compilou/abriu/fechou o jogo, não alterou frontend/dist nem tocou saves. Não foram medidos FPS, memória ou custo real por quadro.
