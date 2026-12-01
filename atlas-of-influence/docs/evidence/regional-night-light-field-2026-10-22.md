# Campo regional noturno e iluminação de ruas — 22/10/2026

## Pedido e mudança de contrato

O usuário pediu luz espalhada em áreas urbanizadas, inclusive onde não há casas desenhadas, e que essa iluminação desapareça com a aproximação até restarem somente fachadas, portos e ruas efetivamente renderizados. Também apontou que as ruas de Fortaleza estavam apagadas à noite. Esse pedido **substitui** o fallback macro persistente da RC2b e seus testes que mantinham localidades no zoom 256.

Fontes/LOD/getters desta frente foram congelados às 16:28 de São Paulo. Renderer, máscara, Sempre dia e integração continuam com Desempenho/Central; este documento não constitui aceite visual do novo campo no host.

## Fonte regional observada

A auditoria do Revisor escolheu o Black Marble de **2016**, em vez de inferir riqueza/desenvolvimento a partir de labelRank, população, capital ou dados sintéticos nacionais. A NASA apresenta esses mapas como luzes noturnas observadas em 2016, com composições reprocessadas e disponibilizadas em escala global. [Fonte primária NASA](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/).

O asset do Revisor é `assets/maps/night-lights/black-marble-2016-grid.json`: versão 1, grade 360 × 180, norte→sul, oeste→leste, bounds geográficos `[-180, -90, 180, 90]`, 64.800 inteiros UInt8. Foi derivado do GeoTIFF grayscale 3.600 × 1.800, por média arredondada de blocos 10 × 10, sem curva de contraste na fonte. A grade publicada tem máximo 181 e 7.347 células positivas. Preparação, licença, cópia pública e manifesto pertencem ao Revisor/Central; o helper desta frente não baixa ou prepara assets.

`regional-night-light-source.ts` exporta:

- `RegionalNightLightGrid`, com metadados e uma cópia independente dos bytes.
- `readRegionalNightLightGrid(unknown)`, que valida o schema inteiro, dimensões, orientações, bounds, encoding, cada valor inteiro 0–255 e arrays esparsos.
- `sampleNightIntensity(grid, longitude, latitude)`, interpolação bilinear nos centros de células, retorno linear dividido por 255. Longitude periódica, inclusive valores finitos grandes, e latitude limitada às linhas polares. Sem LUT de desenvolvimento, mudança de brilho ou fase solar nesse helper.
- `regionalLightScaleOpacity(zoom)`, único fade compartilhado: 1 até zoom 16, redução suave entre 16 e 48, exatamente 0 a partir de 48, independentemente de país, seleção, atlas, prédios ou cobertura detalhada.

A base é histórica e generalizada a 1 grau. Ela orienta a composição artística distante; não mede riqueza atual, eletrificação atual ou intensidade física calibrada. O shader pode ajustar a leitura artística, mantendo essa distinção. A máscara física de terra/lago e a luz solar geográfica pertencem ao consumer GPU de Desempenho. Física desconhecida não deve ser tratada como terra; o recorte precisa atingir toda a mancha, não só seu centro.

## Revogação do fallback profundo

O provider antigo `city-locality-lights.ts` também aplica `regionalLightScaleOpacity` e retorna `[]` no cutoff **antes** de consultar cobertura. Seu `detailOpacity` ainda pode antecipar a troca quando existe fachada, mas já não impede o desaparecimento da camada distante em áreas sem prédios. Os testes anteriores de persistência até zoom 256 foram substituídos por ausência de fontes no detalhe, mesmo com callback de cobertura zero.

O consumer deve enviar/remover fontes no cutoff, além de aplicar alpha, para uma troca de modo ou pausa não reativar a iluminação distante. `cycleEnabled:false`/Sempre dia é tratado pelo wrapper de iluminação comum no renderer; a fonte raster e a geometria das ruas permanecem independentes desse estado.

## Ruas efetivamente desenhadas

`city-street-light-geometry.ts` exporta `StreetLightSegment {id,a,b,width,opacity,priority}`, `maximumVisibleNightStreetSegments = 96`, seleção, bounds e largura de tela compartilhados. A iluminação da rua usa o segmento existente, sem criar vias por proximidade de localidades ou espalhar lâmpadas em floresta.

- Após alinhamento final com Central/Renderer, `nightStreetScreenWidth` limita o stroke sólido a **1,5–2,5 pixels, sem halo**; o consumer reutiliza essa função. Isso conserva legibilidade sem voltar ao piso subpixel da proposta inicial do consumer.
- Dedupe canônico por identidade, prioridade/hash e geometria determinísticos, culling do stroke completo **antes** do teto 96, cópias destacadas e validação de finitude/arrays esparsos/opacidade/escala.
- `PixelCityLayer.visibleNightStreets()` expõe os runs que o próprio renderer genérico desenhou após clipping geográfico e água física. Geometria fica cacheada junto ao desenho da via e só é refeita quando esse desenho muda. Alpha efetivo inclui pai, grupo, substituição costeira e LOD das ruas.
- `CoastalSampleLayer.visibleNightStreets()` expõe as vias da composição costeira pronta. Durante o preparo cooperativo existente, as polilinhas já desenhadas são subdivididas em trechos de até .02 grau, consultando terra/água em extremidades e meio. Não se inventa uma nova rota. Entrada da cena e foco artístico modulam a opacidade; cena ausente, não pronta ou fora do detalhe não emite ruas.
- A seleção combinada de fontes e o consumer noturno das ruas pertencem a Desempenho. O consumer aplica a fase solar por segmento/fragmento, a máscara física de todo o brilho e o orçamento comum com as fachadas. Estas fontes não criam sprites, timers, RAF ou updates React.

## Verificação desta frente

- **74/74 testes focais em seis arquivos**: schema/amostragem NASA, fonte de ruas, localidades/LOD, integração com o catálogo, cidade genérica e costa.
- O teste usa a grade NASA real e verifica 64.800 amostras, máximo 181 e 7.347 positivas; também verifica centros, interpolação, polos, antimeridiano e longitudes extremas.
- Fontes regionais zeram no zoom 48 sem fachadas/cobertura. Segmentos de ruas respeitam o mesmo footprint do desenho antes do limite, alpha do provedor, cache e saída da cena.
- O preparo costeiro exercitado com máscara real de teste, lago com ilha e estuário contém trechos de ruas secos nas extremidades e no meio, e subdivisões limitadas. O consumer ainda precisa mascarar o halo inteiro.
- ESLint dos onze arquivos envolvidos passou. TypeScript strict focal dos cinco sources e suas dependências, com ES2023 e sem emissão, passou.
- A checagem TypeScript global ainda encontrou arquivos de outras frentes em construção em 22/10 às 16:27; não foi declarada aprovada por esta frente. O Central repetirá os checks integrados após os freezes.

Nenhum build/dist, janela nativa, save, bridge ou HUD foi alterado por esta frente. Capturas dia/penumbra/noite, leitura das ruas de Fortaleza/Santos, costa/lagos, Sempre dia e comparação distante→detalhe permanecem gates da integração. Não há medição de FPS/memória nem aprovação artística implícita nos testes.
