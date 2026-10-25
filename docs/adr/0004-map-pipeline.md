# ADR 0004 — Cartografia mundial preparada e detalhe sob demanda

- **Data:** 21/10/2026
- **Estado:** adotado para o pipeline geográfico; escolha de Natural Earth II como fundo pronto superada pelo [ADR 0005](0005-pixel-miniature-world.md). Estado de M1 e QA em `STATES.md`

## Contexto

O mapa deve cobrir o mundo completo, com terreno cartográfico estilizado, seleção de países/territórios e poucos nomes. Aproximar deve revelar detalhes pertinentes à seleção sem carregar todas as subdivisões ou exibir todos os nomes ao mesmo tempo. A partida funciona offline e precisa manter limites explícitos de memória e trabalho gráfico.

## Decisão

Usar os vetores **Natural Earth, tag v5.1.2**, com hashes e licença registrados. `tools/prepare-maps.mjs` mantém o catálogo mundial completo e publica:

- `world.json`: 258 unidades ADM0; 242 geometrias 50m originais e 16 complementos preservados do 10m.
- `world-detail.json`: as mesmas 258 identidades com geometria 10m.
- `world-regions.json`: índice de 4.596 regiões em 251 arquivos `regions/{countryCode}.json`.
- `world-places.json`: 7.342 pontos de localidades, sem estimativas populacionais históricas.

Os IDs conservam a convenção da fonte e são separados dos IDs do mundo simulado. Países ainda sem simulação exibem contexto geográfico, sem indicadores inventados. Diferenças de códigos entre fontes de países e localidades são resolvidas por atributos ISO e soberania da própria fonte, com código original preservado quando necessário.

Manter geometrias completas, sem recorte continental, remoção de ilhas ou simplificação destrutiva. PixiJS trata a preparação gráfica ao carregar a camada e reutiliza os objetos. Não há triangulação C++ própria ou dependência earcut.hpp no núcleo.

**Decisão raster superada:** o uso de Natural Earth II 2.0.0 como fundo pronto foi substituído por terreno pixel original no [ADR 0005](0005-pixel-miniature-world.md). Permanecem a base 2048 × 1024, os 72 blocos 900 × 900 em grade 6 × 12 e a distribuição de recursos preparados locais. Natural Earth II participa agora somente da autoria como referência classificada; o preparador atual é `tools/prepare-pixel-terrain.py`. A partida e o build normal não precisam das ferramentas de autoria.

O renderizador carrega ADM1 apenas do país selecionado e mantém até dois países no cache regional. Localidades são carregadas sob demanda e filtradas pela seleção. O terreno mantém no máximo oito blocos residentes e duas transferências simultâneas. O panorama inicial não tem nomes; zoom e seleção determinam os poucos rótulos necessários, com limite total de 20 e cache de 64 textos.

O mapa é equiretangular 2:1, com câmera limitada aos bounds. Seleção geográfica e abertura do painel são estados distintos, preservando os detalhes ao fechar o painel. React controla painéis; PixiJS controla câmera, desenho e rótulos sem atualizar a árvore React a cada quadro.

`tools/verify-assets.mjs` verifica arquivos do manifesto, cópias publicadas, hashes, caminhos e grade geográfica. Um registro de proveniência sem arquivo distribuído não é apresentado como arquivo local revalidado. A execução normal usa recursos locais por WebView2, sem servidor de mapas ou serviço remoto.

## Consequências

A cobertura mundial não implica carregar todas as regiões, desenhar todas as localidades ou simular todos os países. O catálogo ADM0 contém dependências e áreas especiais; 258 unidades não significam 258 Estados soberanos. Os dados cartográficos também não são um cenário político ou censo atual.

Os arquivos preparados, IDs e caches precisam permanecer coerentes entre níveis. Geometrias, fronteiras pequenas, áreas internas, antimeridiano e alinhamento com o raster exigem QA. Os limiares de zoom e limites de cache são parâmetros de implementação, não promessas de FPS ou memória.

A fonte proporciona geometria, relevo e pontos. Ruas, edifícios, bairros e crescimento urbano ligados à simulação precisam de sistemas e arte próprios. Uma verificação de arquivos ou prévia web aprovada não substitui conferir a apresentação atual no aplicativo Windows.

## Alternativas consideradas

- **Uma imagem mundial única para todas as funções:** insuficiente para seleção, cores temáticas e detalhe progressivo.
- **Carregar todos os ADM1 e nomes ao iniciar:** amplia trabalho e memória e prejudica a legibilidade do panorama.
- **Tiles remotos obrigatórios:** acrescentam disponibilidade externa e tráfego à partida offline.
- **Importar ou triangular a mesma geometria a cada quadro:** repete trabalho de preparo sem necessidade.

## Referências

- [Natural Earth v5.1.2](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson)
- [Natural Earth II](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-2/)
- [Termos do Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)
- [Contrato vetorial](../assets/maps.md)
- [Terreno e procedência](../assets/terrain.md)
- [Requisitos gráficos](../requirements/graphics-and-assets.md)
