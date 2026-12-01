# Apresentação geográfica e três materiais do mapa

**Registro histórico RC1–RC2b.** O [campo regional e a integração posterior](regional-lighting-integration-2026-10-22.md) substituem o fallback de localidades profundas descrito abaixo. Os resultados RC2b não validam automaticamente essas mudanças posteriores.

Rodada de 22/10/2026. A revisão RC2 corrige a apresentação noturna após a validação nativa da RC1. Fontes finais RC2b congeladas no [checkpoint de 25 arquivos](map-visual-presentation-checkpoint.json). O [checkpoint RC1 de 23 arquivos](map-visual-presentation-checkpoint-rc1.json) e o [checkpoint RC2 anterior ao ajuste de ranking](map-visual-presentation-checkpoint-rc2.json) preservam os resultados intermediários. Esta frente integra o mapa; App, áudio, empacotamento e validação nativa pertencem à coordenação central. Não houve alteração de calendário, salvamento, vetores físicos ou imagens originais por esta frente.

## Resultado integrado

- **Atlas Vivo:** pigmento original com contraste mineral moderado, identidades nacionais, placas escuras e luz civil contida.
- **Operações:** interpretação em tinta e papel, sete níveis de impressão derivados da luminância existente, gravura das bordas reais do raster e rótulos monoespaçados. Os traços não são curvas de nível nem novas observações de altitude.
- **Cidades ao anoitecer:** material de miniatura fria, placas próprias e luzes civis mais presentes quando a iluminação local escurece. Selecionar este modo conserva a fase; não força o pôr do sol.

Os três materiais compartilham câmera e geografia. Um filtro de material atua somente no grupo de terreno/base/tiles/chão/cena costeira/rios. Preenchimentos nacionais, miniaturas e fumaça ficam acima desse grupo e **abaixo da penumbra**. Bordas nacionais, UFs, luzes, nuvens e rótulos ficam acima dela. As nuvens recebem iluminação local própria, evitando dupla aplicação da penumbra.

A RC1 deixou os preenchimentos nacionais acima da penumbra. Somados à sombra ainda suave, eles mantinham Santos claro durante a noite visual. A validação no host rejeitou esse resultado, apesar dos testes de continuidade/relógio aprovados. A RC2 separa os fills das bordas e reforça a sombra, mantendo identidade na tinta e bordas/rótulos legíveis. As capturas anteriores dos três materiais durante o dia não constituem evidência de aceite noturno.

| Modo | Opacidade noturna RC2 | Pigmento de sombra |
| --- | --- | --- |
| Atlas Vivo | 0,80 | `#071218` |
| Operações | 0,72 | `#0E1A20` |
| Cidades ao anoitecer | 0,88 | `#050D10` |

Essas opacidades multiplicam o campo noturno **local**, não a tela inteira nem uma unidade política. O dia e a penumbra mantêm os parâmetros anteriores. As sombras quase neutras mantêm a família verde do Brasil ao reduzir a luminância.

Identidades nacionais usam `nationalMapColor`, inclusive entre zooms 48 e 96. Seleção não troca a identidade do país. Os sete indicadores usam a mesma escala nacional 0–100 da legenda, com uma tinta e um padrão próprios por tema. Ausência de observação usa cinza e hachura cruzada; zero válido mantém a primeira cor do indicador. O padrão é uniforme dentro do território: não representa distribuição interna, ocupação ou infraestrutura. Não foram inventados territórios ocupados nem frentes militares para uma simulação sem esses dados.

## Relógio e iluminação

`MapVisualClock` integra a fase visual de Greenwich em um ciclo artístico de 480 segundos de tempo visível. O avanço solar usa todo o intervalo real visível; partículas e fades usam um delta limitado a 50 ms. O calendário da campanha não entra no relógio.

`MapView` possui o único laço contínuo de apresentação, limitado a 30 Hz em repouso; eventos podem solicitar repintura imediata. `PixelWorldLayer` não possui mais RAF contínua nem ouvintes de visibilidade próprios. As corrotinas preexistentes de preparação do chão/costa continuam usando fatias limitadas de trabalho, sem constituir novos relógios visuais.

A pausa explícita congela o sol e conserva o vento. Aba oculta e preferência por movimento reduzido congelam sol e partículas. Cada transição de pausa/visibilidade/movimento reduzido reinicia a referência temporal: a retomada não acumula o intervalo interrompido. Trocar estilo, selecionar país, aproximar, arrastar, redimensionar ou avançar mês não redefine a fase.

A penumbra é um único quad mundial de quatro vértices e dois triângulos. O shader calcula longitude/latitude antes da transformação de câmera, com a mesma função suave usada em `localIllumination`. Apenas fase e material mudam por uniforms; não se refazem máscara, geometria ou textura durante o ciclo. O campo é periódico em longitude e contínuo no antimeridiano. A inclinação fixa de oito graus é uma escolha artística, sem pretensão de efeméride, estação ou iluminação solar observada.

`onVisualSnapshot` publica foco em longitude/latitude e iluminação local em até 2 Hz, além das mudanças discretas. Os metadados de diagnóstico do canvas seguem essa mesma frequência; não há atualização React por quadro.

## Luzes e som

`CityNightLayer` recebe âncoras de fachadas/estruturas efetivamente visíveis dos providers urbano e costeiro. Cada provider já inclui opacidade de seus pais, LOD e substituição de cena; `MapView` não multiplica esses fades novamente. Seleção de fontes/culling ocorre em mudanças de câmera, fonte, LOD ou fade da cena. O tick solar muda somente material. Uma troca explícita de modo pode reselecionar o footprint menor de Operações.

O orçamento é de 512 sprites e uma fonte de 588 bytes, com três frames de pixel compartilhados. Fachadas elegíveis têm footprint mínimo controlado de três pixels, preservando seu alpha de LOD; Operações usa núcleo de até dois pixels sem halo. Culling e desenho compartilham o mesmo footprint. As fachadas mantêm as regras de LOD/país e só iluminam estruturas existentes.

A RC2 acrescenta até 128 marcas de localidades reais da fonte `world-places.json`, dentro do mesmo pool global de 512 luzes. O arquivo local existente, de 2.220.804 bytes, é lido uma vez no início frio, sem exigir seleção nem visita prévia a uma cidade. Preparação, projeção e ordenação são únicas por fonte; seleção e culling são de câmera, não de fase. A atenuação depende da opacidade efetiva de fachadas visíveis/alocadas da própria localidade e da substituição costeira pronta **restrita à identidade representada**. Um mapa de source ID para nome da própria fonte é preparado uma vez; o callback chama `coastal.cityReplacementOpacity`, preservando Itanhaém e Santo André quando não possuem fachadas próprias. Estar no campo artístico de Santos não basta para apagar outra cidade.

Quando a primeira coorte real aparece entre zoom 24 e 32, a marca cede de forma complementar. Sem seleção, atlas disponível ou representação local, o fallback permanece: aproximar ou arrastar para um país vizinho não apaga a localidade sem reposição. O ranking final prioriza a relevância cartográfica de `minZoom`, seguida de `labelRank` e bônus contido de capital, sem estimar população ou consumo; a regressão com catálogo real inclui Londres, Paris e São Paulo entre as localidades mundiais. Não se inventam estradas, população ou infraestrutura elétrica a partir das marcas.

O sampler de ambiente recebe centro **projetado**, separado do foco geográfico do snapshot. Nove probes leem a geografia física já preparada em até 4 Hz. Vegetação consulta a classificação artística em cache somente depois de confirmar terra vetorial. `biomeRevision` e a prontidão física invalidam a amostra mesmo com câmera parada. Fase e luz passadas ao áudio são locais ao foco. Contexto de áudio, gesto de ativação, volume e suspensão pertencem ao App; nenhum engine ou novo carregamento geográfico foi criado dentro do renderer.

## Validação e limites

- TypeScript e lint globais do frontend passaram após o freeze das fontes.
- Quatro testes do relógio cobrem delta solar real, limite de partículas, pausa, ocultação e retomada sem catch-up.
- QA WebGL isolado da penumbra: 9/9 verificações; 126 amostras de pixels GPU versus oráculo CPU com erro máximo de 0/255. Inclui dois lados do Brasil, antimeridiano, pan, zoom 192, resize, normalização de fase, buffers estáveis em 120 frames e destruição idempotente preservando `Texture.WHITE`.
- QA WebGL de materiais: 5/5 verificações; alpha 0/128/255 preservado nos três modos, padrão mundial estável em pan/resize e um programa/passe. O filtro libera referências temporárias do pool Pixi após cada passagem; resize não deixa avisos de BindGroup.
- QA WebGL dos temas: 7/7 verificações; 3.584 pixels GPU versus oráculo CPU com erro máximo de 1/255, sete padrões distintos, hachura de ausência consistente, pan fracionário e alpha preservados. Sem indicador, o filtro fica desabilitado e não adiciona uma passagem.
- QA integrado de MapView: 19/19 verificações, incluindo pausa exata, ocultação sintética de 120 segundos, movimento reduzido, frequência de snapshots, troca dos três modos sem mover câmera, zoom/resize com fase pausada e independência do calendário de fixture.

### Aceite visual RC2 e regressão do panorama

A coordenação central reportou pipeline final aprovado com **401/401 testes em 40 arquivos** no frontend, lint e TypeScript globais, build desktop, CTest 5/5, controles IBGE 7/7, verificador de 736 arquivos/317 entradas/274 cópias e smoke da cópia isolada. A pipeline aplicou o pacote principal após as verificações; esta frente não repetiu o build/suíte global em concorrência com a Central. O save pessoal manteve o mesmo hash.

O ensaio WebGL RC2 passou **13/13 verificações**, sem erros, avisos ou assets faltando. A mesma câmera, modo e região do Brasil foram registrados em [dia](map-visual-presentation/solar-renderer-rc2-brazil-day.png), [penumbra](map-visual-presentation/solar-renderer-rc2-brazil-twilight.png) e [noite](map-visual-presentation/solar-renderer-rc2-brazil-night.png). A média dos mesmos quatro controles terrestres passou de **84,24 → 46,71 → 22,72**: a noite tem cerca de **27%** da luminância diurna. A inspeção visual confirma escurecimento do pigmento nacional e do terreno, com pontos civis e rótulos legíveis. O [panorama na mesma fase](map-visual-presentation/solar-renderer-rc2-world-at-brazil-night.png) mostra a Ásia clara enquanto o Brasil está escuro; não se escureceu o mundo inteiro para obter a captura.

O início frio sem seleção produziu 128 âncoras/luzes na vista brasileira, respeitando o pool global de 512. Sessenta ticks solares não alteraram a contagem de atualizações geométricas. São Paulo sem seleção manteve fallback em zoom 32; após atlas/fachadas disponíveis, cobertura efetiva 1 da localidade `NE-1159151621` retirou somente sua marca. Assunção permaneceu iluminada com o Brasil selecionado. Pan/retorno e culling também passaram. O [JSON do ensaio](map-visual-presentation/solar-renderer-integration-rc2.json) registra limitações, detalhes e hashes do bundle real `integration-BlLeiyo_.js`.

A conferência nativa da Central confirmou noite escura e edifícios iluminados. O par dia 16:25 → penumbra 18:19 manteve a câmera em Santos; a captura noturna veio depois de uma ampliação externa do viewport. Portanto o host não é apresentado como um tríptico de enquadramento fixo. A prova comparável de três fases acima vem do WebGL isolado. A janela de teste em uso permaneceu sob coordenação da Central, sem intervenção desta frente.

### Gate final RC2b

O [ensaio afetado RC2b](map-visual-presentation/solar-renderer-integration-rc2b.json) passou **11/11 verificações**, sem erros, avisos ou assets faltando. O bundle real `integration-Cb_cH3Lu.js` contém os hashes finais de MapView, PixelWorld, helper e presets. A conferência posterior verificou 25/25 arquivos do checkpoint sem alteração.

O [panorama final após ranking](map-visual-presentation/solar-renderer-rc2b-world-ranked-night.png) comprova Londres (`NE-1159151577`), Paris (`NE-1159151613`) e São Paulo (`NE-1159151621`) entre as 128 localidades, com pixels quentes visíveis no lado noturno. Teto, culling, pan/retorno e reutilização geométrica durante o tick solar continuam aprovados. As luzes macro são contidas e discretas; o ensaio não declara aprovação estética pelo usuário.

As capturas noturnas de Brasil selecionado com indicador 0 em [Atlas Vivo](map-visual-presentation/solar-renderer-rc2b-brazil-themed-atlas-vivo.png), [Operações](map-visual-presentation/solar-renderer-rc2b-brazil-themed-operacoes.png) e [Cidades ao anoitecer](map-visual-presentation/solar-renderer-rc2b-brazil-themed-cidades-ao-anoitecer.png) conservam fase/câmera e demonstram que a tinta temática não clareia o país fora do campo solar. A ordem pública dos containers Pixi confirma fill ativo abaixo da penumbra nos três casos. Os países/indicador vêm do `previewSnapshot` sintético já existente, sem bridge nem avanço de campanha.

Com Santos realmente preparado, os pontos de Itanhaém e Santo André têm cobertura artística genérica 1, mas substituição **por identidade** 0. O provider real, sem cobertura de fachada, preservou ambas as marcas com alpha 1. Isso fecha o apagamento indevido de cidades vizinhas encontrado pela revisão. As provas RC2 anteriores permanecem identificadas por seu próprio bundle/checkpoint; o ensaio RC2b cobre os ajustes posteriores de ranking e identidade.

Os ensaios gráficos usam Chrome headless com WebGL2/ANGLE SwiftShader, assets locais e timestamps RAF virtuais determinísticos. A ocultação é uma substituição explícita de `document.hidden` acompanhada do evento. Não constituem medição de FPS, uso de memória, áudio audível, desempenho de hardware nem homologação de WebView2. O probe de pixels pode gerar aviso de stall do driver devido a `ReadPixels`; isso pertence à instrumentação.

Há uma passagem de framebuffer adicional para o material. A camada nacional só habilita sua passagem de padrões quando um indicador está selecionado. O custo real dessas passagens fica para a validação nativa central. Os limites e as generalizações das fontes físicas e do LOD descritos na [regressão de fidelidade](map-fidelity-regression.md) continuam aplicáveis.

As capturas RC2/RC2b e seus JSONs estão preservados junto deste relatório. Evidências executáveis adicionais ficam nos `outputs/solar-renderer-*.json/.png` desta frente. O checkpoint registra os hashes do código, separado dos resultados do build/QA nativo conduzidos pela Central.
