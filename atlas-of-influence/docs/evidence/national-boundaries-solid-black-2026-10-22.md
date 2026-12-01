# Divisas pretas sólidas — 22/10/2026

Pedido humano posterior: linha preta, contínua e limpa, sem dourado/marfim, tracejado, halo ou borda dupla. Substitui a estética da rodada anterior; seus ensaios técnicos não constituíram aprovação visual.

## Implementado e congelado às 17:04 de São Paulo

Em `frontend/src/features/map/rendering/selected-country-border.ts`, todos os modos e distâncias retornam tinta preta `0x000000`, opaca. Borda comum: 1.5 pixels lógicos. Selecionado: 2 pixels à distância, chegando suavemente a 1.8 no detalhe. A seleção usa a mesma cor, somente um pouco mais espessa.

O apoio externo retorna `widthPx=0` e `alpha=0`; `dash=null` em qualquer zoom. A integração do MapView, feita por Desempenho, omite o passe externo e desenha a seleção em um único passe preto contínuo. O desenho tracejado foi removido do consumidor.

A API, a ordem final do overlay selecionado e a simplificação de exibição de no máximo .5 pixel até chegar a zero no detalhe foram preservadas. Nenhum arquivo de geometria, máscara física, hit testing ou save foi modificado. O helper de caminhos não mudou nesta rodada.

## Verificação focal

- Vitest: **4/4** regressões do material, incluindo três modos e zooms 1/4/8/12/16/64/256, preto opaco, ausência de halo/tracejado, seleção discretamente mais espessa e LOD de exibição preservado.
- ESLint dos dois arquivos alterados: saída 0.
- TypeScript estrito no mesmo escopo: saída 0.
- QA focal do MapView: **7/7** verificações aprovadas pelo renderer, com seis capturas do mundo, Brasil e China, com e sem seleção. Selecionar mantém câmera e fase diurna; o país selecionado usa um único passe preto opaco.
- Prévia isolada em Chrome/SwiftShader: zero erros, avisos ou recursos ausentes. As seis capturas foram conferidas pelo renderer; esta frente também abriu o panorama sem seleção e a China selecionada.
- Build/distribuição e conferência nativa final pertencem ao Central. Esta prévia não valida desempenho na GPU física nem a versão instalada. As 100 cenas anteriores não foram repetidas nem usadas como aceite desta estética.

| Arquivo | SHA-256 |
| --- | --- |
| `selected-country-border.ts` | `a12283eeb995582e03fb0b53c7835417b1ed3b0e22896ed7c291f50916899bb9` |
| `selected-country-border.test.ts` | `d2bfd1659c60d05202480b5137254c458083339e245a43868dad2053150bbb0c` |
| `map-view.tsx` compilado na prévia do renderer | `8cefecd67324c305cf4283adc03033f1b8b8b4c21bc00156e7be9b51d3da1025` |

As capturas e o relatório `divisas-pretas-qa.json` estão reunidos com `divisas-pretas-freeze.json` nos outputs da frente Fronteiras/Ocupação. O relatório original do renderer é `solar-renderer-black-borders.json`, na pasta de outputs da frente Desempenho.

Nenhuma janela pessoal, partida, save, build ou distribuição foi operada por esta frente.
