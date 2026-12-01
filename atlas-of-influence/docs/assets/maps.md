# Mapas vetoriais globais preparados

As fontes são GeoJSON do repositório oficial Natural Earth, fixadas no tag **v5.1.2**, com SHA-256 verificado antes do preparo. Os [termos do Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) identificam os dados como domínio público. Crédito mantido: *Made with Natural Earth*.

São camadas cartográficas, não dados socioeconômicos atuais nem um cenário geopolítico já calibrado. O tag fixa a versão; não significa que todos os levantamentos e limites sejam do mesmo ano. A simulação continua usando indicadores sintéticos. Nenhuma estimativa populacional histórica da fonte de cidades é exportada.

## Fontes

| Arquivo em `assets/maps/source/` | Origem fixa |
| --- | --- |
| `ne-50m-admin-0-countries.geojson` | [ADM0 50m](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson) |
| `ne-10m-admin-0-countries.geojson` | [ADM0 10m](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson) |
| `ne-10m-admin-1-states-provinces.geojson` | [ADM1 10m](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson) |
| `ne-10m-populated-places.geojson` | [Localidades 10m](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_populated_places.geojson) |

Executar `node tools/prepare-maps.mjs`. O preparador verifica os hashes, mantém o catálogo mundial completo, reduz atributos de apresentação e publica cópias idênticas em `assets/maps/generated/` e `frontend/public/maps/`. Ao final integra `tools/prepare-brazil-regions.mjs`, substituindo apenas a geometria e os atributos de origem das 27 UFs brasileiras pelo snapshot IBGE descrito abaixo. Não usa filtro continental, recorte por retângulo ou remoção de ilhas. As geometrias de cada fonte mantêm suas partes e anéis.

`10m` significa **1:10 milhões**, e `50m`, **1:50 milhões**. Não são resoluções de dez ou cinquenta metros.

## Saídas e carregamento

| Arquivo relativo a `maps/` | Conteúdo | Quantidade | Bytes |
| --- | --- | --- | --- |
| `world.json` | ADM0 de baixo detalhe: 242 geometrias 50m originais mais 16 ausentes vindas de 10m | 258 | 2.320.177 |
| `world-detail.json` | Catálogo ADM0 completo com geometria 10m | 258 | 12.443.634 |
| `world-places.json` | Pontos globais de cidades e localidades | 7.342 | 2.220.804 |
| `world-regions.json` | Índice dos arquivos ADM1 por código de país/território | 251 arquivos; 4.596 regiões | 15.553 |
| `regions/{code}.json` | Apenas ADM1 de um país/território; Brasil usa snapshot IBGE | 251 arquivos | 30.442.495 no conjunto |

Cada coleção geográfica é GeoJSON `FeatureCollection`, com metadados e coordenadas WGS84 na ordem **[longitude, latitude]**. O índice regional tem formato:

```json
{"schemaVersion":1,"source":"Natural Earth v5.1.2","totalFeatures":4596,"countries":[{"countryCode":"BRA","file":"regions/BRA.json","features":27}]}
```

O exemplo mostra apenas uma entrada. O índice completo lista os 251 códigos com ADM1 disponível. A ausência de um código significa que essa fonte não fornece subdivisões para ele; não fazer uma requisição de arquivo inexistente. Os arquivos regionais não são vazios. A interface deve consultar o índice e carregar somente a região do país selecionado, mantendo cache limitado. Não carregar todas as 4.596 regiões para desenhar o mapa inicial. O maior arquivo regional possui 2.990.926 bytes.

`world-places.json` pode ser carregado apenas quando necessário, filtrando país selecionado, escala e área visível. A existência de 7.342 pontos não exige exibir seus nomes simultaneamente. Visibilidade, quantidade de rótulos e direção artística pertencem ao renderizador e exigem QA visual separado.

Os dois ADM0 usam exatamente os mesmos **258 códigos**. O total inclui países, dependências, arrendamentos e áreas disputadas segundo a fonte; não equivale a 258 Estados soberanos. As 242 geometrias 50m são preservadas integralmente. As 16 unidades ausentes nessa escala recebem a geometria 10m, sem simplificação destrutiva.

Arquivos anteriores `americas*.json` foram arquivados em `.local/retired-graphics/`, fora de `assets/` e da distribuição. Não são entrada do pipeline mundial.

## Brasil: 27 UFs da API oficial IBGE

`regions/BRA.json` usa a [API de Malhas v3](https://servicodados.ibge.gov.br/api/docs/malhas?versao=3), com nomes e códigos da [API de Localidades](https://servicodados.ibge.gov.br/api/docs/localidades). As respostas foram preservadas em `assets/maps/source/ibge/`, com URL, momento da coleta, bytes e SHA-256 em `snapshot-provenance.json`. A coleta ocorreu em **21/10/2026**; a API não declara o ano de referência dessa geometria. Não chamá-la de malha 2025 ou de levantamento atual.

- Geometria: [resposta GeoJSON por UF](https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json&qualidade=maxima&intrarregiao=UF), arquivo `br-uf-api-snapshot-2026-10-21.geojson`, 1.001.279 bytes, SHA-256 `4435b2e0e62de6d68f5c5387e01efc31655242948ae9434b78a3b5b05582e497`.
- Catálogo: `uf-catalog-2026-10-21.json`; metadados oficiais por UF em `uf-metadata/`. Os centroides oficiais orientam os rótulos, com fallback validado quando necessário. Metadados da API referem-se às malhas originais, não garantem a mesma resolução da resposta simplificada.
- Saída preparada: 27 UFs, incluindo Distrito Federal, 98 polígonos/anéis e 51.987 vértices; 1.007.721 bytes, SHA-256 `4c9f120f1db70658253c771ec575c9eb98c80e6d44945d5a41b75a187017bf3c`. O relatório reproduzível é `brazil-regions-report.json`.
- Referência anual separada: [BR_UF_2025.zip](https://geoftp.ibge.gov.br/organizacao_do_territorio/malhas_territoriais/malhas_municipais/municipio_2025/Brasil/BR_UF_2025.zip), 14.814.182 bytes, SHA-256 `cdbbf05f79153802cbfa74d0c29814cd76a9c0b925aea910c9f04dffc28e6167`. Esse ZIP é preservado como referência original; não fornece a geometria do runtime nem é publicado em `frontend/public/`.

O preparo brasileiro conserva IDs legados Natural Earth para não quebrar seleção e vínculos; adiciona `ibgeCode` e `ufCode`, com nomes oficiais em português e `isoCode` próprio. O total global continua em 4.596 regiões e 251 arquivos. Estados dos demais países continuam Natural Earth. A geometria simplificada oficial atende ao mapa do jogo; não é levantamento cadastral ou jurídico. Nenhuma licença SPDX, CC ou declaração de domínio público é atribuída ao IBGE: conservar o crédito e os termos/metodologia oficiais registrados no manifesto.

## Propriedades e identidade

Países/territórios:

```typescript
{ id: string; code: string; name: string; namePt?: string;
  labelPoint?: [number, number]; labelRank?: number; minZoom?: number }
```

`id` e `code` conservam `ADM0_A3`; o ID também aparece em `Feature.id`. `labelPoint` vem de `LABEL_X`/`LABEL_Y`, não de um centroide calculado sobre um conjunto de ilhas.

Regiões acrescentam `countryCode: string` e `isoCode?: string`. No conjunto Natural Earth, o vínculo conserva `adm0_a3` e a identidade estável é `adm1_code`, por exemplo `BRA-612`; ISO 3166-2 é separado porque alguns valores se repetem na fonte. Rótulos usam `longitude`/`latitude` fornecidos. A substituição brasileira conserva essas identidades legadas e usa atributos e âncoras oficiais IBGE conforme a seção anterior.

Localidades usam geometria `Point`, ID/código `NE-` seguido de `NE_ID` e propriedades `countryCode: string` e `isCapital: boolean`. O booleano conserva `ADM0CAP === 1`. `labelPoint` repete a posição geográfica do ponto.

As fontes de localidades e polígonos não usam sempre a mesma convenção de códigos. Dezessete localidades exigem vínculo normalizado: `SSD` → `SDS` (Sudão do Sul), `SJM` → `NOR` (Svalbard/Jan Mayen) e `TKL` → `NZL` (Tokelau). O preparador resolve essas ligações pelos atributos ISO dos países e `SOV_A3` das localidades. Nos casos alterados, preserva `sourceCountryCode` como atributo adicional. Nenhum ponto é descartado ou país criado para contornar a diferença.

`namePt` aparece somente quando a fonte fornece nome em português. `labelRank` e `minZoom` mantêm seus valores originais. **O zoom cartográfico da fonte não é o multiplicador da câmera do jogo.** O renderizador define os próprios limiares e usa esses atributos para priorizar os poucos rótulos relevantes. Posições de rótulo ainda precisam de inspeção visual, inclusive em ilhas e áreas atravessadas pelo antimeridiano.

## Validações do preparo

- SHA-256 das quatro fontes e formato GeoJSON esperado.
- Catálogo mundial de 242 unidades 50m e 258 unidades 10m; nenhuma unidade 50m fica ausente no detalhe.
- Catálogos coarse/detail idênticos e IDs únicos em cada coleção.
- Preservação das 4.596 regiões e 7.342 localidades, sem filtro continental.
- Vínculos de região/localidade existentes no catálogo mundial.
- Coordenadas finitas e válidas; anéis fechados com ao menos quatro posições.
- Brasil com **27 unidades incluindo Distrito Federal**, EUA com **51**, Canadá com **13** e Cuba com **16**.
- Presença das capitais dos quatro países de referência na camada de localidades.

O preparador valida todas as coleções antes de escrever as cópias. Essas verificações não comprovam topologia perfeita, interpretação política das fronteiras, triangulação gráfica ou aparência no aplicativo.

## Manifesto e limites

Durante a integração, o preparador publica `assets/maps/generated/world-manifest-entries.json`, com fontes Natural Earth/IBGE, cada saída, hashes, bytes, termos e `deployedPath`. A propriedade `replacesIds` identifica entradas anteriores que o responsável pelo manifesto deve substituir. O script não altera `assets/manifest.json`, evitando concorrência entre etapas de autoria.

O mapa mundial inclui geometrias ultramarinas completas da fonte, como partes da França nas Américas, sem o filtro continental anterior. Isso não define automaticamente quais unidades são países jogáveis ou como territórios disputados devem ser representados politicamente no cenário.

ADM1 não fornece orçamento, população regional ou simulação estadual. Localidades não fornecem ruas ou edifícios. Terreno estilizado, relevo e sprites urbanos são recursos separados. Nenhum asset de Age of History foi usado nesse pipeline.
