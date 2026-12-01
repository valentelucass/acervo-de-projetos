# Divisas nacionais: ordem, contraste e detalhe por escala — 22/10/2026

**Histórico de diagnóstico e implementação: o usuário rejeitou este estilo visual.** A tinta clara, o apoio externo e o tracejado foram substituídos por uma única linha preta sólida em 22/10, conforme [correção posterior](national-boundaries-solid-black-2026-10-22.md). Os testes e as 100 cenas abaixo comprovam apenas o comportamento técnico daquela versão; não representam aceite artístico nem o estilo atual.

## Problema e causa medida

O usuário apontou divisas finas e interrompidas no Brasil e depois na China: costa clara, fronteiras terrestres quase invisíveis. Pediu marcação mais grossa e simples à distância, com detalhe e tracejado ao aproximar; a leitura precisa funcionar globalmente e também nos países não selecionados.

No snapshot anterior do renderer (`map-view.tsx` SHA-256 `33e39d7e2e259c555e4c4caa53781ca1fc20269457cb1039a5586dc6966dad94`), cada país tinha um `Graphics` de borda na ordem da fonte. A seleção alterava apenas `tint`/`alpha`; o vizinho desenhado depois repintava o mesmo segmento com a cor comum escura. A costa não recebia esse segundo desenho. Todos os strokes usavam `pixelLine:true`, portanto as larguras dos presets não eram aplicadas. As UFs eram desenhadas depois das bordas nacionais e podiam escurecer outro trecho da seleção.

Não foram encontradas divisas ausentes nos pares brasileiros auditados. Arestas compartilhadas por endpoints idênticos, com orientação oposta:

| Vizinho do Brasil | `world.json` | `world-detail.json` |
| --- | ---: | ---: |
| Bolívia | 187 | 832 |
| Colômbia | 129 | 302 |
| Peru | 154 | 523 |
| Venezuela | 121 | 366 |
| Guiana | 120 | 429 |
| Suriname | 42 | 122 |
| França / Guiana Francesa na fonte | 57 | 180 |

Brasil é a feature 34, após Argentina/Bolívia e antes dos demais vizinhos. A ordem explica a diferença observada. As 27 UFs vêm de outra fonte: nenhuma aresta exatamente idêntica ao ADM0; nas divisas medidas, a proximidade mediana de .00481–.01106 graus pode causar sobreposição em escala regional. São distâncias angulares planas de diagnóstico, sem interpretação em quilômetros ou precisão cartográfica. UFs só aparecem a partir de zoom 3, logo não explicam a falha inicial no panorama.

Auditoria global dos segmentos idênticos compartilhados com vizinhos **antes / depois** da feature selecionada:

| País | Macro | Detalhe |
| --- | ---: | ---: |
| Canadá | 0 / 511 | 0 / 1.169 |
| China | 49 / 1.784 | 168 / 5.749 |
| Rússia | 1.696 / 195 | 5.420 / 615 |
| EUA | 654 / 0 | 2.135 / 0 |

EUA não sofre sobreposição posterior por vizinho ADM0 nessa ordem; UFs e contraste/espessura continuam relevantes. Ambos os catálogos contêm 258 unidades, sem anéis abertos ou saltos longitudinais superiores a 180°. Partes macro/detalhe: Canadá 141/412, China 13/70, Rússia 101/214, EUA 127/344. As costuras em ±180° da Rússia são partes da representação da fonte; não conectar ilhas/partes através do mundo. Contagens exatas são limite inferior de compartilhamento: subdivisões diferentes de um mesmo segmento não são contadas.

## Contrato de apresentação

Autoria isolada em `frontend/src/selected-country-border.ts` e `selected-border-paths.ts`, com testes próprios. `map-view.tsx` permanece exclusivamente com Desempenho.

- `countryBorderStyle(mode)` retorna `underlay` e `ink`: 2.6 / 1.3 pixels lógicos, alpha .95 / .85. Cores comuns minerais sugeridas por Arte: Atlas `8D9D87`, Operações `9DAB99`, Anoitecer `728F86`.
- `selectedCountryBorderStyle(mode, zoom=1)` retorna `underlay`, `ink`, `simplifyTolerancePx` e `dash`. Até zoom 4, seleção 4.4 / 2.4 pixels; ao chegar em 16, 3.6 / 1.8. A largura muda suavemente entre esses valores. A fonte foi a indicação explícita posterior de mais espessura, que substituiu a sugestão artística inicial mais fina.
- Seleção com cores de Arte: Atlas `D7BF8C`, Operações `C9BD9F`, Anoitecer `D0B17D`, alpha .98; apoio escuro do preset com alpha .95. A tinta é menos luminosa que a frente militar e não codifica ocupação/guerra. As cores nacionais de preenchimento permanecem independentes.
- Tolerância de simplificação somente de exibição: no máximo .5 pixel lógico à distância, chegando a zero em zoom 16. Nesse ponto, tinta tracejada de 10 pixels com intervalo de 5; apoio escuro sempre contínuo. Tracejado é estilo de seleção, não fronteira em disputa.
- `simplifySelectedBorderRing(ring, scale, tolerancePx)` opera um anel preparado plano. `dashSelectedBorderRing(ring, scale, dashPx, gapPx, bounds?)` retorna polilinhas abertas. O clipping deve preservar a fase pelo comprimento total, sem gerar milhares de traços fora do viewport.

Integração: todos os preenchimentos e bordas genéricas/UFs primeiro; **uma camada da seleção depois de todos eles**, acima da iluminação e abaixo dos rótulos. Todos os apoios antes de todas as tintas. No detalhe, usar `moveTo`/`lineTo` ou polígonos explicitamente abertos para cada traço. Dividir `widthPx` pela escala real da câmera; `pixelLine:true` não representa strokes largos. Preservar as mesmas geometrias/preparação para o contorno e usar margem de culling convertida de pixels para mundo.

Geometria de apresentação não entra em hit testing, classificação terra/água, máscara física, spawn ou save. Fontes, anéis, ilhas, projeção e limiares macro/detalhe permanecem intactos. Reutilizar caminhos e atualizar por seleção/camada/escala/estilo; nunca reconstruir por fase solar/tick. Cache por escala/LOD deve ser limitado, sem guardar cada valor contínuo de zoom.

## Verificação e estado

Freeze de código às 16:36, com a documentação encerrada às 16:39 de São Paulo. **10/10 testes em dois arquivos**, lint dos quatro arquivos e TypeScript estrito no escopo, todos com saída 0. Revisão independente executou mais 200 probes em memória: 100 anéis densos com amostras de vértices/meios e erro de exibição .5px, e 100 polilinhas comparando tracejar→clippar com clipping interno, nas escalas 1/8/256. Nenhuma divergência ou corda inventada observada. Esses probes são revisão adicional, não novos testes versionados nem benchmark.

**100 cenas PixiJS 8.22.0/WebGL concluídas, zero erros de página/HTTP.** Matriz principal: Brasil nos três modos, zooms 1/1.5/1.75/4/16/64, dia/noite e antes/depois (72 cenas). Complemento Atlas: China, Canadá, EUA e Rússia em zoom 4, duas faces da costura russa e ilhas do Alasca em zoom 16, dia/noite e antes/depois (28 cenas). Foram inspecionadas as pranchas regional, mundial/global e detalhe. O destaque antes oculto aparece ao longo das fronteiras terrestres, e os contornos comuns ganham leitura.

Sonda de cor em 1.164 observações visíveis de midpoints brasileiros, repetidas por modo/escala/iluminação, excluindo o tracejado: janela 5×5 pixels, erro máximo por canal sRGB <=18 da tinta selecionada. Nos vizinhos posteriores, tinta encontrada em **84/930 antes e 930/930 depois**; nos anteriores, **210/234 e 234/234**. Essa sonda verifica presença do traço; não é uma medida de precisão geográfica, acessibilidade, desempenho ou aprovação artística.

Artefatos no workspace da frente, `outputs/`: `divisas-antes-depois.png`, `divisas-panorama-antes-depois.png`, `divisas-globais-antes-depois.png`, `divisas-detalhe-antes-depois.png`, `divisas-ensaio-webgl.json`, `divisas-amostras-de-cor.json`, `divisas-topologia-auditoria.json`, `divisas-auditoria-global.json` e `divisas-freeze.json`.

SHA-256 dos arquivos no freeze, antes da reorganização posterior de fontes:

| Arquivo em `frontend/src/` | SHA-256 |
| --- | --- |
| `selected-country-border.ts` | `91e56feb2e7b3337502ec45d85bc06e6f68aceefd1ad0a5fc45d036af2c5452d` |
| `selected-country-border.test.ts` | `114d96be4c6aa6ba443c97f638a428539fb312d98fe583b5fc9d54d33247a1cd` |
| `selected-border-paths.ts` | `ebfbbfdfa1ccbfc33f11b75e7f014dd3f87607ac21793f738d12e69bd01ad7e9` |
| `selected-border-paths.test.ts` | `e51530e6886202f3aba4e0a128d8615ca845453442b69d7f967748472276bc5a` |

O ensaio usa os vetores/terreno locais e reproduz o mecanismo da ordem anterior. Isola materiais e overlay; a organização de Graphics/cache da integração final não é reproduzida integralmente. A noite uniforme serve apenas como fundo de contraste; não substitui o ciclo solar geográfico. Nuvens, sprites de miniaturas, rótulos e adaptação dos tiles não compõem essa prova. Integração atual do MapView, QA do host, desempenho e aceite artístico humano são verificações separadas, a cargo do gate integrado do Central. Nenhuma janela pessoal, save, dist ou build pessoal foi operado nesta frente.
