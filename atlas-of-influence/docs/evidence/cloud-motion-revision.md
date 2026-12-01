# Movimento e variedade das nuvens — revisão de 21/10/2026

## Implementado

Lucas pediu movimento perceptível, **mesmo sentido para todas as nuvens** e aplicação dos quatro estilos já criados. Esta revisão substitui a tentativa de órbita em quadratura: **não há senoide, reversão de direção, fase de vento aleatória ou retorno ao redor da origem**. Nenhuma imagem nova foi gerada.

- Vento contínuo **para leste**, latitude fixa. Velocidades macro/regional/local de **0,15 / 0,03 / 0,006 graus por segundo visual**. Todos os estilos compartilham a direção; dentro de cada campo também compartilham a velocidade.
- Posição lógica não normalizada: `[origin.x + windSpeed * time, origin.y]`. Não depende da câmera, não reinicia ao fazer pan/zoom e não usa clamp de posição para parar nas bordas.
- A consulta de candidatos retroprojeta a janela pelo vento, divide o intervalo no antimeridiano e consulta as células de origem correspondentes. Entram identidades vindas de oeste enquanto outras saem; o campo não depende de manter apenas os candidatos de t=0.
- A última célula parcial usa sua largura real. Uma origem da última coluna local permanece em [359,7; 360), sem ser transferida para a coluna zero.
- A passagem pela borda **geográfica** usa cópias separadas por 360 graus, com `renderId = id:copy` sobre a posição não normalizada. As mesmas cópias atravessam a borda continuamente; não há teleporte na borda da janela. Latitude e retângulo permanecem dentro dos limites norte/sul.
- O teto segue **24 sprites físicos no total**, somando estilos e cópias do antimeridiano. Pares de seam entram juntos no orçamento; pode sobrar uma vaga para não descartar meia nuvem.
- Seed 713029, identidade por célula, larguras, cobertura, prioridades, alpha e crossfade dos três campos permanecem determinísticos. A variante recebe um hash próprio de seed/identidade. A altura respeita a proporção integral do PNG de cada estilo; não há achatamento para uma proporção única.

### Quatro estilos ativos no código

Índice `assets/art/cloud-studies/cloud-styles-v1.json`, publicado em `frontend/public/art/clouds/` junto com os quatro PNGs. SHA-256 do índice: `5f5bee1bb2b56d828632ca825c7fa078ebe17dff4ca68ea4cf0cd0b72c7f9078`.

| Estilo | Original integrado | Dimensões |
| --- | --- | --- |
| compact-cumulus | cloud-study-01-compact-cumulus-v2.png | 1536 × 1024 |
| low-banks | cloud-study-02-low-banks-v1.png | 2098 × 749 |
| thin-sparse | cloud-study-03-thin-sparse-v2.png | 2100 × 749 |
| dense-shadowed | cloud-study-04-dense-shadowed-v1.png | 1902 × 827 |

Os quatro originais e suas cópias publicadas têm bytes/hashes idênticos. `cloud-v1.png` permanece intacta, mas a camada passa a carregar os quatro estilos autorizados. Não foi alterado o manifesto global.

A camada carrega **um índice e quatro PNGs uma vez**, compartilha uma textura por estilo e reutiliza o pool único. Nenhum fetch/decodificação por quadro. Todos os fetches compartilham o abort do layer; destroy libera texturas/bitmaps uma vez, inclusive decodificações que terminam após o descarte. Falha em um estilo omite apenas esse estilo. Diagnósticos expõem `stylesReady` e `visibleStyles`, sem acrescentar HUD.

`tools/prepare-maps.mjs --clouds-only` verifica todas as fontes antes de copiar e publica o índice por último. O verificador confere pin do índice, ids/caminhos, hashes/bytes, IHDR RGBA e cópias. Os limites e arte anteriores continuam conferidos.

Arquivos da mudança: `world-cloud-geometry.ts`/teste, `world-cloud-layer.ts`/novo teste, os dois tools acima, índice/cópias e registros desta área. Não foram alterados map-view, host, coastal, urban layout/ground/city, README/STATES globais ou relógio visual.

## Validado

- `npm.cmd --prefix frontend test -- world-cloud-geometry.test.ts world-cloud-layer.test.ts`: **15/15 testes**, dois arquivos, saída 0.
- ESLint nos quatro arquivos TypeScript: saída 0.
- Typecheck estrito alvo dos quatro arquivos, ES2023/DOM, moduleResolution bundler, `--noEmit`: saída 0. Não foi um build integral.
- Sintaxe dos dois tools conferida; `node tools/prepare-maps.mjs --clouds-only`: saída 0, quatro fontes publicadas intactas.
- `node tools/verify-assets.mjs`: **714 arquivos, 303 entradas verificadas e 266 cópias**, saída 0; dois registros apenas de proveniência. Cinco pins locais adicionais correspondem ao índice e às quatro variantes; não se confundem com novas entradas no manifesto global.
- Testes de geometria cobrem vento positivo sem reversão em tempos até 86.400 s, continuidade das cópias no antimeridiano, pares com orçamento ímpar, célula parcial, consulta pelo tempo sem esvaziamento, seed/estilo determinísticos, quatro variantes, proporções, limites norte/sul, crossfade e culling.
- Testes da camada cobrem cinco fetches totais, quatro texturas compartilhadas, pool único 24/reuso, cópias independentes com a mesma textura, falha de dimensões por estilo, abort/liberação e decode tardio após destroy.
- Revisão independente somente leitura confrontou a consulta inversa com fontes do mundo inteiro em **105 combinações**: três campos × sete tempos até 240.000 s × cinco enquadramentos, incluindo seam e polos. Nenhuma divergência nos renderIds visíveis. Isso é verificação geométrica, não benchmark.
- A geometria satisfaz `dx/dt = windSpeed > 0` e `dy/dt = 0` para tempo finito não negativo. Não existem trechos de desaceleração do caminho ou sentidos opostos entre estilos.

### Medidas geométricas

Funções reais da fonte, seed padrão, viewport de referência **1280 × 720**, escala base **4 px/grau** e centros [180,85] no macro / Santos [133.671504,108.961836] nos demais. Pixels são calculados pela escala da câmera, não capturados na janela. Resultados completos: [cloud-motion-measurements.json](cloud-motion-measurements.json), incluindo hash da fonte e amostras temporais.

| Campo / zoom | Visíveis em t=0 | Velocidade de tela | Deslocamento em 5 s visuais | Em 10 s visuais |
| --- | ---: | ---: | ---: | ---: |
| Macro / 1 | 9 | 0,60 px/s | 3,00 px | 6,00 px |
| Regional / 16 | 4 | 1,92 px/s | 9,60 px | 19,20 px |
| Local / 192 | 4 | 4,608 px/s | 23,04 px | 46,08 px |

A velocidade é constante para cada campo, portanto os mínimos/medianas/máximos por identidade são iguais, sem a variação da órbita anterior. Em t=0 o macro contém os quatro tipos. Na pequena janela local de Santos são dois tipos nesse instante; o seed distribui os quatro pelo campo, **não força todos os quatro em toda viewport**.

Amostras em 0, 5, 10, 60, 600, 3.600 e 86.400 s mantiveram nuvens na mesma janela: macro 8–9, regional 4–8, local 4–6. Isso comprova a reposição nos casos medidos, sem alegar cobertura de toda posição geográfica.

### Custo da consulta no caminho de animação

A nova camada consulta células de origem a cada avanço visual para permitir entradas sem câmera em movimento. Foi medido o trecho `worldCloudCandidates + visibleWorldClouds` em Node 24.21.0/Windows, 300 aquecimentos e 2.000 consultas por zoom, mesma viewport/seed, nove zooms entre 1 e 256. Não inclui Pixi, upload, renderização, WebView2 ou outro trabalho do quadro.

- Pior p95 entre os zooms medidos: zoom 4, até 104 candidatos, mediana **0,279 ms**, p95 **0,404 ms**, máximo observado **2,903 ms**.
- Local 192: até 11 candidatos, mediana **0,026 ms**, p95 **0,037 ms**, máximo **0,159 ms**.
- Zoom 64: até 45 candidatos, mediana **0,143 ms**, p95 **0,273 ms**. Amostras e caudas completas no JSON de medidas.

Foi mantida a consulta direta, sem acrescentar cache de janela/células nesta revisão: este microbenchmark não indicou custo relevante no caso local medido. Isso não comprova o custo no host nem FPS; medir no fluxo integrado antes de decidir se cache compensa sua complexidade.

## Limites e integração

- Código, assets e testes alvo estão prontos para a integração do central. **Não houve execução visual do jogo nesta revisão**, UI nativa, smoke, build integral ou scripts/test.ps1. Central controla esses passos; não se declarou uma janela observada nem qualidade artística final.
- Os números usam **segundos visuais**, não garantia por tempo de relógio. O relógio existente limita cada avanço a 0,05 s e pausa com página oculta/movimento reduzido. Abaixo de vinte atualizações por segundo, o tempo visual pode avançar mais devagar; a percepção real depende da validação integrada.
- Conferir Santos/São Paulo, todos os tipos, pan/zoom/LOD, antimeridiano e movimento reduzido. A variante fina pode perder estabilidade na redução. Os PNGs conservam resíduos de alpha baixo da autoria, documentados no estudo; não houve recorte/limpeza silenciosa.
- A recorrência ocorre ao completar uma volta geográfica (40/200/1.000 minutos visuais para macro/regional/local), sempre para leste. É decoração periódica, não meteorologia nem modelo de vento físico.
- Não foram medidos FPS, memória, latência de carregamento, custo total de quadro ou ganho de desempenho. A medição isolada da consulta acima não representa esses indicadores. Não foi criado relógio/RAF, serviço ou nova camada.

