# Nuvens: retirada da referência, espelhamento e tamanho local

Data: 22/10/2026. Estado: **implementado e validado em testes isolados; integração e inspeção no host pendentes com a Central**.

## Referências e identificação visual

O pedido humano retira a variante mostrada em `work/user-cloud-reference/remove-cloud-variant-2026-10-22.png`, SHA-256 `316561a0880f0a28786629735d72868eb54d0242141eac60b7d2677249b3a9b2`. A comparação visual da referência com os quatro PNGs selecionados identificou **compact-cumulus**, arquivo `assets/art/cloud-studies/cloud-study-01-compact-cumulus-v2.png`: volumes altos, arredondados, conectados em roseta, com base azul compacta. Não corresponde às silhuetas alongadas de low-banks/dense-shadowed nem às faixas separadas de thin-sparse.

O acréscimo humano pede aproximadamente o dobro do tamanho no contexto local da captura `work/user-cloud-reference/increase-clouds-local-zoom-2026-10-22.png`, SHA-256 `e374ec320d2fa2edf03b3d04a3b889a3856982e17e41b75e2f3c622ce3e838cb`. A imagem mostra Andradina, árvores e construções individuais. Não informa o zoom numérico da câmera; “mês 017” é tempo da simulação. O código mantém `scale = worldCoverScale(viewport) * zoom`; o chão local começa em zoom 64. O ajuste foi aplicado ao campo local, sem inferir zoom 192/256 a partir da imagem.

## Alteração implementada

- O catálogo histórico `worldCloudStyles`, índice de quatro entradas, PNGs, cópias publicadas e proveniência permanecem completos. `activeWorldCloudStyles` contém somente low-banks, thin-sparse e dense-shadowed.
- A escolha original por seed continua sendo consultada. Somente o resultado compact-cumulus recebe uma substituição determinística entre os três ativos; os grupos anteriormente permitidos mantêm seu estilo.
- O parser ainda valida o índice completo. O carregamento solicita somente um índice e três PNGs; compact-cumulus não recebe bitmap, textura ou sprite. A camada também ignora candidatos legados desse estilo.
- O primeiro sinal horizontal de cada grupo vem da seed/identidade; os membros seguintes alternam original/espelhado. Não depende de relógio, pan, zoom ou ordem de chegada das texturas. A escala vertical permanece positiva. Vento e coordenadas de mundo não são espelhados.
- O campo local passou de largura-base **0,06–0,11° para 0,12–0,22°**. Largura, altura e offsets internos da formação dobram juntos. Proporções dos PNGs, células de 0,48°, cobertura e vento de 0,006°/segundo visual permanecem. Campos macro e regional preservam suas dimensões.
- Cada identidade local tem dimensões constantes em coordenadas de mundo. O zoom continua aplicando a transformação da câmera. O crossfade suave entre regional e local permanece em **40–90**, evitando um limiar novo de escala.
- As margens de consulta derivam do tamanho máximo: no campo local, X passa de 0,2145° para **0,429°** e Y de aproximadamente 0,08067° para **0,16133°**. O cálculo conservador de aspecto usa o catálogo preservado. Culling usa as dimensões aumentadas; não há multiplicação escondida apenas no sprite.
- Cache de uma lista por conjunto de células, culling atualizado, cópias na costura mundial, admissão de grupos inteiros e limites de **24 sprites físicos/seis grupos** permanecem.

## Validação executada

1. `npm.cmd --prefix frontend test -- world-cloud-geometry.test.ts world-cloud-layer.test.ts`: **29/29**, em dois arquivos (17 geometria, 12 camada), aprovado às 14:03 de 22/10/2026.
2. ESLint dos quatro arquivos de nuvens: aprovado, saída 0.
3. TypeScript estrito focal (`--noEmit`, ES2023/DOM, bundler, tipos Vite/Node): aprovado, saída 0.
4. Revisão independente dos quatro arquivos: aprovada sem falha funcional encontrada.
5. Auditoria isolada contra a geometria anterior congelada, SHA-256 `096cc5c1167508269e0cd93bf9980afed7255144970f01bfb4ab4b11b5da5189`: **72 consultas**, três seeds, zooms 1/4/16/64/192/256 e tempos 0/37/600/86400. Confirmou 54.978 comparações de membros anteriormente permitidos; 52.839 comparações locais com largura/altura e offsets relativos exatamente 2×; 18.984 comparações de membros da variante retirada substituídos por ativos. As margens maiores podem consultar novos grupos locais.
6. Testes verificam exclusão em todos os campos, invariância de identidade/orientação em mudanças de câmera e tempo, sinais alternados no Pixi, vento leste, regeneração de cache, retorno após pan, bordas estreitas de membros ampliados, costura mundial, orçamento atômico e descarte idempotente/decodificação tardia.
7. Auditoria dos quatro PNGs de autoria e das quatro cópias publicadas: hashes continuam iguais aos metadados. Índice original/publicado preservado byte a byte, SHA-256 `5f5bee1bb2b56d828632ca825c7fa078ebe17dff4ca68ea4cf0cd0b72c7f9078`.

Nas 72 consultas de auditoria, o máximo foi 2.148 membros candidatos (consulta de área local de 10° × 10° usada como estresse), **24 sprites visíveis e seis grupos**. Candidatos não são sprites alocados. O teste da camada confirma também teto de alocação e reutilização do pool.

Uma amostra calculada separada de 1280 × 720, escala-base 4 px/°, seed 713029 e tempo visual zero, com centro mundial (180; 85) no zoom 1 e em Santos (133,671504; 108,961836) nos demais, produziu:

| Zoom | Candidatos | Sprites visíveis | Grupos | Largura transformada dos sprites |
|---:|---:|---:|---:|---:|
| 1 | 66 | 21 | 6 | 36,65–60,64 px |
| 4 | 788 | 24 | 6 | 8,20–242,55 px |
| 64 | 363 | 24 | 6 | 26,52–57,67 px |
| 90 | 216 | 24 | 6 | 41,42–79,14 px |
| 192 | 87 | 22 | 6 | 82,42–179,96 px |
| 256 | 58 | 12 | 3 | 147,83–224,20 px |

São cálculos do código real, não medidas da captura de Andradina ou do host. A largura considera o retângulo completo do PNG; os intervalos dependem da seleção por grupo e do LOD. Foram conferidos também tempos 600 e 86400, todos com nuvens presentes e dentro do teto. O JSON `cloud-variant-removal-check.json`, entregue no diretório outputs da conversa Nuvens e arte, contém bounds, amostras, hashes e contagens completas.

## Freeze de código

| Arquivo | SHA-256 |
|---|---|
| `frontend/src/world-cloud-geometry.ts` | `d4c33a192aaa8c73ba3f4750aa5327f3dc75ba8342c9007b3419000dfb5deeae` |
| `frontend/src/world-cloud-geometry.test.ts` | `b82e554c7db4df6e81610c200f19118097122c322079efc3c9cc17a0d620d999` |
| `frontend/src/world-cloud-layer.ts` | `8357f3e333784fca44716a164e27626ef72f376886e8dd91aa1838aba84e32b2` |
| `frontend/src/world-cloud-layer.test.ts` | `fe2b479d00599688428bd178b8e7ad8b94646d3cd8f6f9752565690d943b419c` |

Variante retirada preservada: `cloud-study-01-compact-cumulus-v2.png`, SHA-256 `945526cf9d0f5d591a3103f2498eb5597a2e11ab255e1e58e13d3f1f9be3c937`.

## Limites e integração

Esta frente não executou build desktop/frontend, não alterou `frontend/dist`, não abriu/fechou ou operou a partida e não tocou saves, scripts, map-view, README ou STATES. A Central recebeu ownership e resultados para atualizar o estado canônico e conduzir integração/build/QA após o freeze.

O aumento dobra as dimensões lineares, portanto a área visual de cada peça cresce aproximadamente quatro vezes. A leitura sobre cidades, sobreposição e resultado artístico devem ser conferidos pela Central no host. Não há alegação de aprovação visual final, FPS, memória ou custo real por quadro nesta evidência.
