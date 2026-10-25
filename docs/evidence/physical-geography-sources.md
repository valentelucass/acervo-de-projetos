# Geografia física vetorial — fontes e validação

Preparado em 21/10/2026. Este pacote fornece autoridade física independente da cor do terreno e dos limites de UFs. A integração visual fica a cargo do renderizador; este relatório não representa aprovação artística nem QA nativo.

Complemento posterior, limitado a quatro lacunas reais: [polígonos regionais OpenStreetMap](physical-geography-regional.md). As fontes e o contrato Natural Earth descritos abaixo foram preservados; o complemento tem licença e proveniência próprias.

## Auditoria e decisão

O repositório já tinha ADM0 completo e detalhado do Natural Earth v5.1.2 em `world-detail.json`. Essa geometria conserva costa, ilhas e recortes de estuários. O recorte do Brasil por UFs vem da API do IBGE e pode incluir água dentro de polígonos administrativos. Por isso, o conjunto de UFs não define a superfície física.

Não havia lagos ou rios vetoriais locais. O cache `ne-10m-geography-regions-polys.geojson` descreve regiões físicas, não corpos d'água. A referência raster NE2 e os PNGs artísticos de terreno têm generalização/pixels grandes; suas cores não são prova da presença de água.

A terra usa o ADM0 detalhado existente. A água continental recebe polígonos oficiais de lagos/reservatórios. Os rios ficam em arquivo separado, como linhas cartográficas; não se deduz largura física de uma linha. Não foram incluídos lagos históricos, pluviais ou suplementos regionais nem criadas geometrias a partir de cores.

## Fontes pinadas

Todas as fontes são da tag **v5.1.2** do repositório oficial Natural Earth, com licença [domínio público](https://www.naturalearthdata.com/about/terms-of-use/). O número da tag do repositório difere da versão individual 5.0.0 indicada nas páginas oficiais de [lagos e reservatórios](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-lakes/) e [rios e linhas centrais de lagos](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/).

| Uso | Arquivo local | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| Costa/terra, existente | `assets/maps/source/ne-10m-admin-0-countries.geojson` | 13.287.234 | `239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255` |
| Lagos/reservatórios | `assets/maps/source/physical/ne-10m-lakes.geojson` | 5.043.554 | `2d036f53dedec578001c5c30c2959ee7d4eebc1306900fa4367c49929ec8f2d9` |
| Rios/linhas centrais | `assets/maps/source/physical/ne-10m-rivers-lake-centerlines.geojson` | 7.307.743 | `bb854a900ecbd3b408df46d5e16e3e0f974ba55993f9d8b5c26e855273c0905a` |

URLs exatas: [ADM0 10m](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson), [lagos 10m](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_lakes.geojson), [rios 10m](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_rivers_lake_centerlines.geojson).

**10m significa escala cartográfica 1:10.000.000, não dez metros de resolução.** A fonte é generalizada e histórica; não comprova canais estreitos, reservatórios pequenos, variação sazonal ou margem atual. A documentação do Natural Earth registra alinhamentos suspeitos em parte da Amazônia e nordeste da Rússia. O pacote não corrige esses trechos por inferência visual.

## Preparação e saídas

`node tools/prepare-physical-geography.mjs` lê apenas fontes locais, verifica tamanho e SHA-256, valida coordenadas/tipos, conserva cada geometria e reduz atributos para o contrato local. `--download` é uma opção explícita de autoria: baixa exclusivamente as duas URLs pinadas e rejeita bytes diferentes dos hashes. Nenhuma chamada externa é necessária no jogo ou no build normal.

| Saída | Conteúdo | Vértices | Bytes | SHA-256 |
| --- | --- | ---: | ---: | --- |
| `physical-water.json` | 1.355 features: 1.056 Lake, 230 Reservoir, 69 Alkaline Lake | 162.852 | 3.983.447 | `57e64bf971e4c4b87cad743fc5796cf7c237dd5372d9f9b19799dac921b4adc3` |
| `physical-rivers.json` | 1.455 features: 1.202 River, 253 Lake Centerline | 256.386 | 6.050.875 | `fbabf348b20a127a56934d7455c113441fc031f5db8e81e25bdbdca8f55f359d` |

As saídas em `assets/maps/generated/` e `frontend/public/maps/` são idênticas por bytes. Uma feature Loire da fonte possui `MultiLineString` vazio: conserva-se o registro e nenhuma linha é desenhada para ele. Não há simplificação, remoção de ilhas, retificação ou buffer dos rios. `assets/maps/generated/physical-manifest-entries.json` oferece quatro entradas de manifesto completas (fontes e saídas), incluindo licença, hashes, limitações e cópias publicadas, para integração pelo responsável do manifesto principal.

## Contrato físico

`frontend/src/physical-geography.ts` expõe:

```ts
preparePhysicalGeography(land: PreparedMap, lakes: PreparedMap): PreparedPhysicalGeography
isWaterPrepared(physical: PreparedPhysicalGeography, point: Coordinate): boolean
```

`land` deve ser o ADM0 **detalhado**, e `lakes` vem de `prepareMap(readMap(physicalWaterJson))`. O objeto preparado expõe `.land` e `.lakes` com polígonos/anéis/bounds para rasterização ou desenho. O ponto de consulta já está projetado pela função `project` do mapa. Água significa exterior da terra detalhada ou interior de um polígono de água; buracos conservam ilhas. Não se aplica tolerância de clique à costa.

O preparo extra ocorre uma vez por par de mapas. Reutiliza os buckets de 8° do mapa, refina candidatos por bbox em células de 0,25° com cache limitado a 4.096 células por conjunto e indexa arestas longas em faixas de latitude de 0,5°. As faixas aceleram o mesmo teste geométrico, sem rasterizar, deslocar ou aproximar sua resposta. O objeto preparado é a identidade dos índices; deve ser reutilizado nas consultas.

`readPhysicalRivers` valida o arquivo linear e `preparePhysicalRivers` retorna linhas projetadas com `points`, `bounds` e metadados. Elas não participam da classificação de água e não recebem largura inventada.

## Evidências

- `npm.cmd --prefix frontend test -- src/physical-geography.test.ts`: **7/7** aprovados.
- Lint dos dois arquivos novos: saída 0.
- TypeScript estrito, sem emissão, limitado ao helper e aos testes novos: saída 0.
- Pipeline: hashes de duas fontes verificados e publicação local concluída. Checagem independente das quatro entradas e das duas cópias: saída 0.
- `node tools/verify-assets.mjs`: saída 0, 303 entradas/714 arquivos no manifesto principal anterior à incorporação deste pacote. Esse resultado sozinho não verifica as quatro entradas novas; sua checagem independente é a descrita acima. A integração central executa novamente o verificador após incorporar o pacote.

Os testes verificam Santos `[-46.332,-23.961]`, São Paulo `[-46.633,-23.55]`, Taubaté `[-45.555,-23.026]` e Belém cidade `[-48.49,-1.455]` como terra. Preservam água no estuário de Belém `[-48.55,-1.4]` e `[-48.705,-1.405]`, que o recorte administrativo de UFs contém. Verificam lago Superior, Vitória, Baikal, Cáspio, mares e antimeridiano; preservam geometria de todos os lagos e ilhas em buracos. Uma amostra mundial e vértices reais coincide com a regra poligonal original, inclusive em limites dos índices.

Ensaio isolado em Node, sem Pixi/WebView2: preparo extra dos índices de 23,34 ms; 65.536 consultas por amostra em 78,11 ms (São Paulo), 229,76 ms (Belém), 61,88 ms (Santos), 260,18 ms (Superior). Cada amostra cobre uma grade 256×256 em torno do ponto de referência, espaçamento de 0,0005°. São observações de uma execução, não benchmark de FPS, memória ou garantia de custo no host. Para máscaras densas, a integração pode rasterizar polígonos diretamente ou repartir consultas em fatias.

Não houve abertura de UI nativa, smoke desktop, build integral ou aprovação visual nesta autoria. A fidelidade física fica limitada à fonte cartográfica; cadastrar ruas, portos ou pequenas margens com precisão urbana exige outra fonte autorizada e validada.
