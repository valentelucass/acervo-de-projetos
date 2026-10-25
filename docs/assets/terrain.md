# Terreno pixel original e detalhe progressivo

O fundo atual combina terreno procedural original de Atlas of Influence e uma textura de água original gerada com image_gen, orientados pelo conceito [Cidades em miniatura](../art-direction.md). O preparador compõe água, transição costeira, praias, campos, copas, rocha, neve e picos. Geometria real delimita a terra; sombras e picos sugerem volume. Não há elevação medida ou classificação de biomas validada para uso científico.

O raster pronto Natural Earth II deixou de ser fundo do jogo. Sua imagem participa somente da autoria, reduzida a classes amplas de cor/contraste. Nenhum pixel dela é composto como textura de fundo, e nenhum pixel do conceito é copiado para o terreno.

## Autoria reproduzível

`tools/prepare-pixel-terrain.py` usa seed **713029**, coordenadas mundiais e hashes determinísticos. A execução registrada utilizou **Python 3.12.14, Pillow 12.3.0 e NumPy 2.3.5**. A paleta completa, seed, script, hashes e método ficam em `assets/maps/terrain/terrain.json`.

| Entrada | Uso | SHA-256 fixado |
| --- | --- | --- |
| `assets/maps/generated/world-detail.json` | Máscara de terra ADM0, preservando partes e anéis | `1c9887bc528d0cb4a663bfe82f0d507a1d18d737d71c73efb2fbe935fc458e98` |
| [Natural Earth ADM0 10m v5.1.2](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson) | Fonte geográfica primária do arquivo preparado | `239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255` |
| [Regiões físicas Natural Earth v5.1.2](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_geography_regions_polys.geojson) | Máscaras `Range/mtn`, `Plateau` e `Desert` orientam relevo e superfícies áridas ilustrativas | `b7b26e50ea917d3696aec87f932def2bf5f890f5770e441d59c162c6f4c92a77` |
| [Natural Earth II 2.0.0](https://naturalearth.s3.amazonaws.com/50m_raster/NE2_50M_LC_SR_W.zip) | Classes de bioma/contraste numa referência 2160 × 1080; não fornece pixels do fundo | `b365dd3b7be9b0db171f14f764e09f81a00d8bf9f294392258d2b044e5815353` |
| `assets/art/miniatures/ocean-water-v1.png` | Água desenhada original image_gen, 1254 × 1254, 1.802.498 bytes; repetição espelhada ancorada no mundo | `24a8394cd8773854d5fe0328819f2fd98f6af5b5d39bda36495e7f36dfdad775` |

As regiões físicas ocupam 5.583.870 bytes no cache `.local/asset-sources/ne-10m-geography-regions-polys.geojson`. O ZIP Natural Earth II ocupa 96.119.060 bytes em `.local/asset-sources/ne2-50m-lc-sr-w.zip`; contém o TIF RGB de 10800 × 5400. O preparador exige entradas locais com hashes fixados e não as baixa automaticamente.

Com as entradas disponíveis, executar `python tools/prepare-pixel-terrain.py`. `--preview` gera somente a amostra brasileira em `.local/pixel-terrain-preview.png`; `--preview-desert` gera Saara, Mauritânia e Mali em `.local/desert-review.png`. Os dois modos não publicam. O preparo completo usa 30 pixels por grau, desenha com margem compartilhada para as bordas e publica o índice por último. Não modifica os vetores geográficos. `tools/prepare-terrain.py` permanece como registro do preparo antigo, sem ser a etapa atual.

`--refresh-tile r1-c9` exemplifica o preparo incremental: redesenha um tile completo com o preparador atual, confere os hashes registrados dos demais 71, valida suas dimensões e modo RGB, reconstrói a base e publica PNGs e metadados. Não retoca pixels manualmente. Esse modo serve para uma correção localizada previamente verificada; mudanças globais de classificação exigem o preparo completo. O índice fixa o hash do script e das entradas, e o manifesto de assets deve ser atualizado e verificado após publicar.

A textura da água é **entrada obrigatória**, validada por caminho e SHA-256 antes de qualquer escrita de saída. Ausência ou hash divergente interrompem o preparo, sem um modo silencioso que produza outra arte. `terrain.json` registra `method.oceanTexture`, com `path`, `sha256`, dimensões e parâmetros; o manifesto liga o terreno à entrada `atlas-ocean-water` por `derivedFrom`.

O mar usa repetição **espelhada** da arte em coordenadas mundiais: os índices refletem nas bordas, com período 2W × 2H. Isso mantém os pixels do PNG original e evita saltos entre suas bordas, que não são perfeitamente idênticas. A diferença RGB em relação à média é limitada a ±18 e recebe força 0,55 sobre o azul-base. Conserva ondulações desenhadas com amplitude controlada, sem as antigas manchas grandes quantizadas. A água rasa mistura duas máscaras geográficas suavizadas, com largura variada discretamente; não há três faixas duras. A areia é descontínua e restrita ao lado da terra. A transição é artística, não batimetria. Prompt, original preservado e limites estão na [revisão de água e objetos](../../assets/art/miniatures/revision-v2.md).

Groenlândia e Antártida recebem tratamento ilustrativo de gelo quase branco, com sombras azuladas discretas e sem vegetação. Essa opção evita interpretar sombras do raster de referência como áreas verdes; não é uma medição de cobertura de neve sazonal.

### Areia clara e neve

A revisão de 21/10/2026 corrige manchas claras indevidas no Saara e em outros desertos. A classificação antiga considerava brilho alto suficiente para neve; areia muito clara podia receber essa paleta e picos com cobertura branca. A autoria agora combina as **58 feições físicas `Desert`** com classes quentes e secas da referência. A máscara árida tem prioridade sobre a neve inferida por brilho: relevo árido usa areia e rocha quentes, e a cobertura branca de um pico vizinho é recortada ao cruzar essa máscara. O tratamento glacial explícito de Groenlândia e Antártida continua prioritário.

Fora dos desertos, a classe clara de neve só é elegível em latitude absoluta de pelo menos 55° ou dentro de máscaras de montanhas. São regras de composição artística, sem DEM, temperaturas, estações ou precipitação simulada. Não equivalem a um modelo climático; a correção trata a falsa neve da arte, não implementa um sistema meteorológico.

A verificação registrada percorreu **3.460.772 pixels áridos**, sem ocorrência das nove cores da paleta de neve examinada, e preservou os PNGs de 13 tiles de controle polar. As cópias publicadas e seus hashes coincidiram. Esses resultados têm escopo na máscara e paleta verificadas; a inspeção geográfica mais ampla permanece parte do QA.

Crédito dos dados: *Made with Natural Earth*; referência Natural Earth II de Tom Patterson. Os [termos do Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) declaram domínio público. Isso descreve os dados de origem; a licença da arte e do código autorais do jogo continua pendente de escolha.

## Recursos publicados

| Recurso em `maps/terrain/` | Dimensões | Quantidade |
| --- | --- | --- |
| `pixel-base-map.png` | 2048 × 1024, RGB | 1 |
| `tiles/r{linha}-c{coluna}.png` | 900 × 900, RGB | 72 |
| `terrain.json` | Índice, procedência e hashes | 1 |

A grade tem seis linhas e doze colunas; cada tile cobre 30° × 30°, cobrindo `[-180,-90,180,90]`. Linha zero corresponde ao norte. Os limites seguem `[oeste,sul,leste,norte]` e projeção equiretangular. `assets/maps/terrain/` e `frontend/public/maps/terrain/` contêm cópias idênticas. O índice e o manifesto guardam os hashes e bytes atuais, evitando valores obsoletos após revisões da arte.

Na publicação desta revisão, os **73 PNGs somam 49.767.222 bytes**: 3.007.325 na base e 46.759.897 nos tiles. Com `terrain.json` de 15.494 bytes, cada cópia preparada ocupa 49.782.716 bytes. A base tem SHA-256 `26cb60f7108def51405fb953d0618d8c14f7da35d0db533af8c89f2a24d07cb1`; o índice, `9a180bcd9d7bf50a8e31adfbdbaca95f83c9966f3ebd85611a05a58c19536fdd`. A origem da água e o PNG original permaneceram intactos.

A execução de autoria confere os 73 arquivos RGB, dimensões e cópias, repete a amostra da revisão técnica e compara faixas sobrepostas das bordas pixel a pixel. Ausência e alteração do PNG de água também foram verificadas como erros de entrada. Essas verificações não substituem QA de apresentação no host nem equivalem à aprovação artística do usuário.

A base atende à visão distante. A partir do zoom 2, o renderizador solicita tiles visíveis, com até oito residentes e duas solicitações simultâneas. Base e tiles usam filtro `nearest`. A composição mundial de autoria 10800 × 5400 não é enviada inteira à GPU. Arquivos antigos de raster e do recorte americano foram arquivados em `.local/retired-graphics/`, fora dos diretórios de distribuição, preservando as referências anteriores.

O tamanho PNG comprimido não equivale à memória gráfica. Pelas dimensões, uma base RGBA pode ocupar cerca de 8 MiB e cada tile cerca de 3,09 MiB, antes de overhead e outras cópias. São estimativas, não medições do processo. Build normal e partida usam arquivos preparados, sem Python, NumPy, ZIP de autoria, download de mapa ou serviço remoto.

## Detalhe urbano e nuvens

O raster macro não contém edifícios. Sprites transparentes, localidades e a amostra de Santos são camadas separadas. O atlas atual `miniature-world-v2.png`, 1536 × 1024, contém objetos individuais com alpha: árvore, pico, casa, torre, galpão e navio. Os frames publicados preservam o PNG original; a composição urbana cabe ao código, sem plataformas de chão incorporadas. A versão anterior continua preservada como estudo.

A amostra de Santos dispõe de terra procedural em textura Canvas de 256 × 256 e usa a arte de água dedicada no detalhe local, com coordenadas persistentes. A costa usa as UFs do IBGE quando carregadas, com fallback para o ADM0 brasileiro. O recorte afeta o desenho da amostra, sem substituir ou apagar a geometria de origem.

Fora dessa amostra, `UrbanGroundLayer` revela chão local a partir do zoom 64. Células mundiais de 1°, 2° ou 4° mantêm a mesma malha de 256 pixels por grau; o cache retém até 16 chunks, preparados um por quadro de animação, e só troca a cobertura quando ela está completa. A própria base original preparada fornece as classes visuais de solo e vegetação. A mistura bilinear das cores evita quadrados abruptos entre amostras, preserva a máscara de água e não muda a classificação discreta que impede árvores em deserto e gelo. Não há nova fonte externa carregada durante a partida.

O chão genérico tem pool próprio limitado a 4.000 árvores, com seleção por enquadramento e densidade por escala. As construções genéricas têm orçamento separado de 2.400 sprites urbanos; o número não inclui os objetos da composição costeira. Esses limites organizam trabalho e retenção, sem comprovar FPS ou memória medida.

Ruas, portos e distribuição de objetos são ilustrativos. O detalhe local evita simplesmente ampliar indefinidamente os pixels do terreno macro. Nuvens pertencem ao mesmo espaço mundial do terreno: pan muda o enquadramento, zoom altera seu tamanho aparente e vento depende do tempo e identidade, não da janela. Campos por escala e culling limitam o pool a 24 nuvens. Barcos, fumaça e nuvens têm animação visual; não simulam tráfego, clima ou efeitos econômicos. Arte, limites e estado de validação estão em [direção visual](../art-direction.md), [ADR 0006](../adr/0006-world-clouds-and-urban-scale.md), [requisitos gráficos](../requirements/graphics-and-assets.md) e [STATES.md](../../STATES.md).
