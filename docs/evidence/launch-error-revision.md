# Investigação de abertura — revisão em andamento

Data: 21/10/2026, America/Sao_Paulo. Responsável: chat Central.

## Pedido e resultado observado

Lucas informou no chat Cidades e animações que o jogo abriu com erros e autorizou dividir a investigação entre os chats. O Central assumiu a janela/host/launcher; os demais responsáveis mantêm ownership das ruas, nuvens e desempenho.

**Causa indeterminada. O erro relatado não foi reproduzido nesta inspeção.** No início não havia processo, janela Atlas ou caixa de erro disponível. A reabertura por scripts/run.ps1 -NoBuild mostrou mapa mundial, HUD e simulação nativa conectada, mês 000, em janela 1442×898. Nenhuma mensagem de erro estava visível nesse estado.

O teste seguinte de seleção foi interrompido pelo usuário com Escape físico. O Central parou o controle do computador e não continuou a sequência de UI. Não foi validada nesta investigação a jornada completa de seleção/aproximação, nem foi capturado texto do erro anterior.

## Conferências somente de leitura

- O executável inspecionado tinha última escrita às 20:59:20; o frontend/dist atual, às 21:54:42. Esses horários identificam os arquivos observados, não demonstram qual versão o usuário viu no erro anterior.
- O host procura um frontend empacotado ao lado do executável e depois usa o caminho de frontend/dist definido na compilação. Não havia frontend empacotado substituindo o diretório do projeto nesse caso.
- Por isso, -NoBuild reutiliza o executável, mas serve o frontend/dist disponível naquele momento. Não representa uma interface congelada junto ao binário.
- As 27 referências locais de entrada/imports transitivos com hash verificadas no dist atual existiam. Nenhum módulo ausente foi encontrado nesse recorte.
- O verificador de assets concluiu com 704 arquivos, 298 entradas e 261 cópias publicadas. São resultados do snapshot inspecionado antes da nova publicação de variantes de nuvens.
- A consulta de eventos Windows Application 1000/1001 nas duas horas anteriores, filtrada por atlas_desktop, não retornou falha. Isso não comprova ausência de erros de JavaScript, falhas tratadas ou de UI.

## Limitações de diagnóstico existentes

Exceções fatais do host são enviadas a stderr e, fora do smoke, a uma MessageBox com título Atlas of Influence. Não há log persistente de inicialização. O preflight confere CSP e presença de algum JavaScript; não valida todos os arquivos referenciados pelo HTML. São lacunas de diagnóstico identificadas por leitura, **sem vínculo comprovado com o relato**.

Cache do WebView, alteração do dist durante uma janela aberta, erro gráfico, fallback de detalhe ou outro estado não foram confirmados como causa. Nenhuma correção especulativa no host, launcher ou mapa foi aplicada nesta investigação.

## Integração pendente

### Atualização do checkpoint integrado

Após congelamento global, scripts/test.ps1 passou: CTest 5/5, IBGE 7/7, Vitest 123/123 em 16 arquivos, lint e 714 arquivos de assets verificados. O frontend/dist foi efetivamente regenerado em **21/10/2026 às 22:31:45 de São Paulo** (UTC 22/10 01:31:45), substituindo o artefato das 21:54.

Conferidos no bundle map-view-DxOzhGkO.js: cloud-styles-v1.json, os quatro IDs de estilo e velocidades positivas .15/.03/.006. Os quatro PNGs em dist/art/clouds existem e têm os hashes do índice. Smoke pelo run.ps1 com saída 0; nova abertura pelo mesmo inicializador mostrou janela mundial 1442×898, nuvens de formas diferentes e simulação conectada, sem erro visível. Só foram executadas abertura/ativação/verificação; não houve retomada da seleção ou QA de zoom interrompidos anteriormente.

Uma falha específica adicional foi reproduzida pela frente Cidades: executar o EXE diretamente sem common.ps1 retornou -1073741515. A inspeção PE confirmou imports libc++.dll e libunwind.dll, ausentes ao lado do EXE e presentes no toolchain carregado pelo PATH do inicializador. Isso explica essa reprodução de abertura direta, sem provar a causa de todo relato anterior. A rota run.ps1/inicializador prepara o ambiente e foi a rota validada nesta integração. Não houve mudança de host nem empacotamento dessas DLLs nesta rodada; distribuição portátil continua pendente. Saves e perfil WebView não foram apagados.

As notas de pendência abaixo são o plano anterior ao checkpoint. O que continua pendente é QA visual completo de cidades/transições/percepção do vento e eventual reprodução do erro original com mensagem exata.

### Identidade dos artefatos conferidos

| Artefato em frontend/dist | SHA-256 |
| --- | --- |
| index.html | 7509decb070796fa927559f8613312bf16311259f04009bd70d3f1de27511f07 |
| assets/map-view-DxOzhGkO.js | 8fbdc73478f671a556d1ccfc69db1b3ca3a8a5c2bd5adc5615fdf8cf84f4691c |
| art/clouds/cloud-styles-v1.json | 5f5bee1bb2b56d828632ca825c7fa078ebe17dff4ca68ea4cf0cd0b72c7f9078 |

O fechamento documental da frente de transições não alterou código após o congelamento. O [relatório canônico](world-scale-transitions.md), seus probes e imagens antes/depois são evidências CPU/Canvas com fontes reais; não são screenshots do host. A captura da abertura atualizada foi salva separadamente em outputs/mundo-quatro-nuvens-atualizado.png no chat Central. A janela foi mantida aberta no panorama mundial.

Aguardar congelamento das frentes, incluindo o requisito novo das nuvens: variantes locais dos estudos, direção comum de vento e pool total de 24. Ruas e preparo/culling continuam com os responsáveis definidos no chat Cidades e animações.

Depois executar build e checks integrais sobre o código congelado, conferir assets publicados e smoke. QA da janela permanece pendente após a interrupção do controle; registrar somente a UI efetivamente observada. Não declarar o erro anterior resolvido sem reproduzir a falha ou identificar evidência suficiente da causa.

Este relatório não substitui STATES.md. Fundação local sem commit e arquivos dos demais responsáveis preservados.

## Integração posterior — 21–22/10/2026

O [checkpoint seguinte](integrated-checkpoint-2026-10-22.md) recompilou frontend, host, bridge e novo recurso ICO: CTest5/5, IBGE7/7, Vitest223/223, lint e smoke0. UI, políticas/save/load e cenas prioritárias foram observadas no WebView2 em perfil temporário; save pessoal idêntico por hash antes/depois. A versão normal foi reaberta no panorama sem erro visível. Essa evidência confirma a abertura deste checkpoint pelo inicializador; não retroativamente a causa de uma falha original não reproduzida, nem distribuição portátil do EXE isolado.
