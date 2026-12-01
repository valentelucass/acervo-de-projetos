# Integração da luz regional e leitura do mapa

O campo regional substitui os pontos de localidades da RC2b por luminosidade histórica distribuída além das casas. A contribuição distante desaparece entre os zooms 16 e 48 e permanece exatamente zero a partir de 48, inclusive sem país selecionado ou atlas de edifícios disponível. No detalhe, fachadas e ruas existentes fornecem a luz local.

Esta rodada também integra Sempre dia, divisas nacionais mais legíveis, classes temáticas nacionais mais fortes e a camada de renda domiciliar das 27 UFs. A integração isolada e o recorte físico passaram nas verificações finais. A organização de arquivos foi conferida separadamente; o gate do aplicativo nativo segue com a coordenação central. Os resultados RC2b permanecem históricos.

## Fonte e composição da luz

A fonte é a grade Black Marble de 2016 descrita em [Night lights](../assets/night-lights.md) e no [contrato do campo e das ruas](regional-night-light-field-2026-10-22.md). São 64.800 valores de uma grade de 360 × 180, obtidos por média arredondada de blocos 10 × 10 do GeoTIFF original. O JSON publicado tem SHA-256 `441914862759ef54194dbe58cb2aca85196aeef066ef3c2cf84a704b8272d8b4`. A visualização é histórica e artística; não representa riqueza ou consumo elétrico atual.

Um único quad mundial amostra a grade linearmente, com longitude periódica. A curva de apresentação e os 12 níveis de intensidade não modificam os bytes da fonte; valor medido zero mantém contribuição zero. A noite é calculada por fragmento, usando o mesmo relógio geográfico da penumbra.

A máscara utiliza somente a união física ADM0 e os polígonos reais de água existentes. Um único path com winding normalizado dos contornos externos e furos representa a união terrestre, evitando cortes de antialias entre países. Lagos mantêm seus furos e ilhas por preenchimento evenodd. Física desconhecida permanece escura. O atlas R8 de 4.032 × 2.016 usa 128 tiles com margens internas e é publicado somente após completar a mesma revisão física. Seus 8.128.512 bytes por cópia CPU/GPU são tamanhos calculados, não uma medição de memória do processo. Fase e câmera não refazem esse atlas.

O orçamento combinado é de até **415 fachadas + 96 segmentos de ruas + 1 quad regional = 512 primitivas de iluminação**. As ruas usam as vias já desenhadas e a opacidade efetiva do provedor uma única vez. Seu traço sólido ocupa 1,5–2,5 pixels, sem halo; a seleção considera o footprint completo antes do teto. A camada regional e as ruas não criam novos relógios ou atualizações React por quadro.

## Sempre dia e áudio

`cycleEnabled:false` conserva a fase armazenada e produz dia uniforme em todas as longitudes. A penumbra, o campo regional, as fachadas e as ruas deixam de emitir noite; nuvens e áudio recebem a mesma iluminação efetiva. A pausa continua sendo um controle separado.

O QA independente encontrou um mix noturno retido quando Sempre dia era acionado dentro de 250 ms em movimento reduzido, sem outro frame agendado. A publicação forçada agora atualiza imediatamente o mix, mantendo o limite interno dos probes geográficos. O reteste confirmou mix noturno zero, fase e pausa preservadas, sem agendar um novo laço contínuo.

## Divisas e indicadores

Após o pedido visual posterior, as divisas globais usam **uma linha preta, contínua e simples**, sem halo, borda dupla ou tracejado. O traço comum tem 1,5 pixel; o selecionado conserva apenas uma pequena diferença de espessura, de 2 a 1,8 pixels, e permanece depois dos países vizinhos e das subdivisões. A simplificação distante continua limitada à exibição; a geografia de costa, água e seleção não muda. A [entrega do material preto](national-boundaries-solid-black-2026-10-22.md) substitui a estética das 100 cenas anteriores.

O [reteste focal das divisas](regional-lighting-integration-2026-10-22/solar-renderer-black-borders.json) passou **7/7**, com zero erros, avisos ou assets ausentes. As seis capturas mantêm a câmera antes/depois da seleção; o observer confirmou um único Graphics no contorno selecionado, preto opaco. As prévias de [mundo](regional-lighting-integration-2026-10-22/solar-renderer-black-borders-world-day-unselected.png), [Brasil selecionado](regional-lighting-integration-2026-10-22/solar-renderer-black-borders-brazil-day-selected.png) e [China selecionada](regional-lighting-integration-2026-10-22/solar-renderer-black-borders-china-day-selected.png) mostram o resultado. Quatro regressões do helper, lint e TypeScript focal também passaram.

Os indicadores nacionais usam cinco classes discretas, preenchimento mais opaco e famílias de cor próprias. Esses preenchimentos analíticos ficam acima da penumbra para conservar a leitura dos dados; a identidade nacional normal continua abaixo dela. Ausência de dado permanece distinta de zero.

A camada 7 usa o catálogo real de renda domiciliar per capita de 2025 para as 27 UFs, com classes próprias em reais. O mapa preenche os polígonos estaduais e acrescenta valor e ano aos rótulos regionais elegíveis. As sete métricas nacionais e a renda estadual mantêm significados e escalas separados.

## Verificação desta integração

O [índice independente final](regional-lighting-integration-2026-10-22/solar-renderer-qa-regional-final.json) consolida **43/43 verificações aprovadas** e os hashes dos quatro relatórios brutos. As cópias deste diretório foram conferidas contra esses hashes.

- TypeScript global passou antes da organização de caminhos. O lint dos quatro arquivos finais do integrador e os 17 testes de fachadas/relógio passaram; o ajuste posterior de publicação de áudio passou no lint e no reteste independente.
- GPU regional e penumbra: 14/14 testes focais. Ruas e máscara final: 15/15, com lint e TypeScript estrito aprovados. O [ensaio isolado de ruas em WebGL](regional-lighting-integration-2026-10-22/solar-renderer-street.json) passou 7/7, incluindo alpha efetivo, Sempre dia, limite e estabilidade dos buffers.
- O [ensaio final do MapView](regional-lighting-integration-2026-10-22/solar-renderer-integration-regional-final.json) passou 7/7: carga fria sem seleção, contribuição em 16 e zero em 48, Sempre dia com mix imediato, retorno ao ciclo, troca de modo com câmera fixa, 27 fills de renda em cinco classes e orçamento combinado. O bundle `CDNlL_nV` registra os hashes exatos usados antes do remapeamento final de imports.
- O [recorte físico final em Chrome Canvas](regional-lighting-integration-2026-10-22/solar-renderer-mask-browser.json) passou 16/16: costa, lagos, ilhas/enclaves, limites externos, cópias idênticas no antimeridiano, terra adjacente fracionária, overlap e fronteira seca real USA/CAN. O [ensaio regional WebGL](regional-lighting-integration-2026-10-22/solar-renderer-regional.json) passou 13/13; a varredura da câmera sul-americana nos zooms 4/16/32/47/48/64 não encontrou emissão sobre água.
- A revisão visual detectou raios artificiais no atlas CPU e cinco texels emitindo sobre água. O [A/B do contexto Canvas2D](regional-lighting-integration-2026-10-22/solar-renderer-regional-probe-software.json), com `willReadFrequently:true`, eliminou ambos; fonte NASA e shaders permaneceram iguais. As máscaras [anterior](regional-lighting-integration-2026-10-22/solar-renderer-regional-probe-maskBytes.png) e [após a mudança de contexto](regional-lighting-integration-2026-10-22/solar-renderer-regional-probe-software-maskBytes.png) preservam essa etapa. A união terrestre posterior também removeu os cortes políticos falsos e recebeu revisão independente sem bloqueador.

As capturas do fechamento da luz mostram [noite regional](regional-lighting-integration-2026-10-22/solar-renderer-regional-final-brazil-night-wide.png), [renda das UFs](regional-lighting-integration-2026-10-22/solar-renderer-regional-final-brazil-renda-uf-night.png), [Sempre dia](regional-lighting-integration-2026-10-22/solar-renderer-regional-final-brazil-sempre-dia-uf.png), [retorno à noite](regional-lighting-integration-2026-10-22/solar-renderer-regional-final-brazil-night-restored.png) e [detalhe sem campo regional](regional-lighting-integration-2026-10-22/solar-renderer-regional-final-brazil-local-zero.png). Elas antecedem o pedido de divisas pretas e comprovam a luz, a remoção dos raios e a leitura das classes estaduais. Valores datados dos rótulos aparecem apenas nas escalas em que os rótulos regionais são elegíveis; não são exigidos no panorama.

O helper físico foi congelado com SHA-256 `28f8700b9eb43bcc98a95e26aef798d13cd6848e9a50b1168aa5c91f2ce3e292`. O [checkpoint entre as fases de organização](regional-lighting-integration-2026-10-22/regional-lighting-checkpoint-pre-organization.json) distingue a captura intermediária dos hashes dos bundles. O remapeamento posterior de imports altera bytes e caminhos; não representa identidade binária com o bundle ensaiado.

A [conferência posterior à organização](regional-lighting-integration-2026-10-22/regional-lighting-checkpoint-post-organization.json) confirmou **85/85 arquivos** com SHA correspondente ao manifesto do organizador, antes do ajuste visual preto. O mapa está em `frontend/src/features/map/map-view.tsx`; o helper físico está em `features/map/lighting/physical-light-mask.ts`, com SHA `b191816c8bd94ed8a8c69dc577be28b8bd19048bbac33e5efc83ae570e609e93`. Essa conferência verifica os bytes remapeados; os checks globais posteriores pertencem à coordenação central.

O [checkpoint das divisas pretas](regional-lighting-integration-2026-10-22/black-borders-checkpoint.json) registra a alteração funcional autorizada posterior ao codemod: MapView `8cefecd67324c305cf4283adc03033f1b8b8b4c21bc00156e7be9b51d3da1025` e helper de estilo `a12283eeb995582e03fb0b53c7835417b1ed3b0e22896ed7c291f50916899bb9`. A máscara e os shaders regionais não mudaram nessa etapa.

Os ensaios usam Chrome headless e WebGL via ANGLE/SwiftShader. Eles verificam os contratos e as capturas indicadas, sem constituir medição de FPS, memória ou comportamento do WebView2 nativo. Build e validação do jogo aberto pertencem à coordenação central.
