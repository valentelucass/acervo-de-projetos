# Referência histórica de luzes noturnas — Black Marble 2016

Preparado em 22/10/2026. A grade representa intensidade **visual** do mapa grayscale NASA Black Marble de 2016, usada como apoio à composição artística da iluminação regional. Não é radiância calibrada, medida atual de riqueza/desenvolvimento, população ou indicador da campanha. O material original é um composto de observações noturnas Suomi NPP VIIRS; a página de origem descreve seleção de noites sem nuvens por mês e massa terrestre.

## Fonte e direitos

- [Página oficial — seção 2016 Grayscale, Global, 3600 × 1800](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/).
- [GeoTIFF grayscale oficial](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144897/BlackMarble_2016_01deg_gray_geo.tif).
- [Contexto e créditos da produção](https://science.nasa.gov/earth/earth-observatory/night-light-maps-open-up-new-applications-90008/).
- [Diretrizes de uso de imagens e mídia NASA](https://www.nasa.gov/nasa-brand-center/images-and-media/), consultadas em 22/10/2026.

Crédito: **Material de origem: NASA Earth Observatory, Black Marble 2016; imagens por Joshua Stevens, com dados Suomi NPP VIIRS de Miguel Román, NASA GSFC. Grade derivada e apresentação: Atlas of Influence. Sem endosso da NASA.**

As diretrizes permitem uso factual educacional/informativo com atribuição e sem implicar aprovação ou endosso. Eventuais créditos de terceiros devem ser respeitados; nenhum aviso de copyright separado de terceiro foi encontrado nesta fonte. Esta preparação não atribui CC0 ou outra licença inventada ao arquivo, não usa insígnia/logotipo NASA e não chama a grade derivada de produto aprovado pela agência.

O GeoTIFF original permanece no cache de autoria, fora dos recursos enviados ao jogo. SHA-256 bruto: `35fd04c07eb69605e037ecca8f7ce43442a4a109bcac3a84df713661455c1ec8`. O original inspecionado tem 3600 × 1800 pixels, canais RGB de 8 bits comprovadamente iguais e compressão TIFF LZW sem perdas. Seus metadados declaram EPSG:4326/WGS84, PixelIsArea, origem `(-180, 90)` e passo `(0.1, 0.1)` graus.

## Contrato preparado

Arquivos em `assets/maps/night-lights/`:

| Arquivo | Conteúdo | Tamanho | SHA-256 |
| --- | --- | ---: | --- |
| `black-marble-2016-grid.json` | Objeto de contrato e `values` com 64.800 inteiros | 131.878 bytes | `441914862759ef54194dbe58cb2aca85196aeef066ef3c2cf84a704b8272d8b4` |
| `black-marble-2016-grid.bin` | Os mesmos 64.800 valores em Uint8, sem cabeçalho | 64.800 bytes | `ffa002d8ebf1c641bc045352ba28a8edd54ea5f508dedc26aa7f51a6689a5a25` |
| `metadata.json` | Fonte, direitos, método, georreferência, hashes e amostras de controle | Consultar o arquivo | Não contém seu próprio hash |

O JSON tem `version:1`, `id:"black-marble-2016-grid"`, `year:2016`, `width:360`, `height:180`, `bounds:[-180,-90,180,90]`, `rowOrder:"north-to-south"`, `columnOrder:"west-to-east"`, `encoding:"uint8"` e `values`.

Índice: `y * 360 + x`. O primeiro centro está em `(-179.5, 89.5)` e o último em `(179.5, -89.5)`. Coordenadas de textura: `u=(longitude+180)/360`, `v=(90-latitude)/180`; centros texel `((x+0.5)/360,(y+0.5)/180)`. A orientação top-down deve ser mantida explicitamente ao criar a textura. A longitude deve envolver no antimeridiano e a latitude deve ser limitada aos polos. O byte é dividido por **255**, sem normalização pelo máximo encontrado.

Derivação: ler R depois de comprovar R=G=B; calcular a média aritmética de cada bloco 10 × 10; arredondar metade para cima. Não há ajuste de contraste, gamma, ganho, suavização entre blocos, limiar artístico na fonte, peso de localidade ou imagem de terreno incorporada. A grade contém 7.347 células não zero, mínimo 0 e máximo 181. Toda célula cujo bloco de origem é zero permanece zero; médias menores que 0,5 também arredondam para zero.

Zero indica ausência de intensidade exibida na fonte, não uma classificação independente de observação ausente. A fonte não traz uma máscara de qualidade que permita distinguir todas essas situações.

## Uso regional e limites

Usar um sampler mundial ou textura de dados já carregada e reutilizada. O jogo não baixa dados da NASA e não precisa do GeoTIFF, Node ou bibliotecas de decodificação. A grade deve alimentar luz regional inclusive em áreas sem edifícios desenhados.

A visibilidade regional solicitada cai entre zoom 16 e 48 e chega exatamente a zero em 48; no detalhe ficam apenas as luzes de fachadas/portos efetivamente desenhados. Esse fade pertence ao renderer, não foi aplicado nos dados.

Aplicar a autoridade vetorial de terra/água existente **depois** da amostragem: uma célula de um grau junto à costa pode conter continente e oceano, e interpolação linear espalha sinal entre células. Não introduzir brilho mínimo global ou inferir terra a partir do byte. As divisas, a geometria física e a simulação conservam seus contratos próprios.

Esta resolução fornece extensão regional aproximada e não identifica ruas, edificações, bairros ou desenvolvimento atual. A redução pode ocultar fontes pequenas. A composição histórica pode conter luzes industriais ou outras fontes humanas; intensidade visual não equivale a riqueza.

## Reprodução e verificação

Baixar o GeoTIFF do link oficial para um cache de autoria. Executar, sem rede:

```powershell
node tools/prepare-night-lights.mjs --source "CAMINHO-DO-CACHE/BlackMarble_2016_01deg_gray_geo.tif"
```

O helper usa somente módulos nativos do Node, exige o SHA-256 pinado e confere TIFF, canais e georreferência antes de calcular a grade. `--output DIRETORIO` permite preparar uma cópia independente. O helper não altera a distribuição, o manifesto compartilhado ou os saves.

A decodificação TIFF/LZW e todos os 64.800 bytes preparados foram conferidos contra uma leitura independente com Pillow/NumPy. JSON e binário devem permanecer idênticos valor a valor. Amostras em células: Nova York 137, São Paulo 115, Tóquio 113, Xangai 116; controles no Saara interior, Amazônia interior, Pacífico Norte e Atlântico Sul 0. As coordenadas completas estão em `metadata.json`.

Integração no manifesto/publicação, teste do renderer e QA no host são etapas distintas a cargo da integração. A validação dos dados não comprova a aparência final ou desempenho.
