# Complemento físico regional — OpenStreetMap

Autoria de 21/10/2026. Escopo encerrado em quatro lacunas físicas reais da cartografia mundial generalizada: Billings, Guarapiranga, Paraibuna e baía de Havana. O pacote Natural Earth, seu pipeline e a API física permanecem iguais.

## Origem e licença

Os quatro objetos foram identificados por nome e conferidos na **API oficial do OpenStreetMap**. Billings, Guarapiranga e Paraibuna são relações `type=multipolygon`, `natural=water`, `water=reservoir`; Havana é uma relação `type=multipolygon`, `natural=bay`. Somente anéis existentes na fonte foram usados. Nenhum ponto de rótulo, linha de rio ou pixel foi transformado em área.

A tentativa mínima de descoberta por Overpass retornou 406; o endpoint alternativo não respondeu e foi interrompido. Nenhum dado desses endpoints foi incorporado. Nominatim foi usado apenas para localizar IDs; toda geometria publicada veio dos respectivos objetos `/full.json` da API oficial.

Dados **© OpenStreetMap contributors**, licenciados sob [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/); ver [copyright e requisitos de atribuição](https://www.openstreetmap.org/copyright). O complemento e seus snapshots conservam essa licença. O GeoJSON preparado inclui aviso, URL de atribuição, licença, URL da licença e IDs/versões/hashes das fontes. A integração central exibe o crédito no mapa e incorpora os avisos de distribuição. O crédito não representa endosso do OpenStreetMap.

## Snapshots completos pinados

Arquivos em `assets/maps/source/physical/osm/`, baixados em 21/10/2026. Cada snapshot inclui a relação, as ways e seus nós com coordenadas e versões; o hash fixa o conjunto inteiro, não apenas a versão da relação. Um timestamp da relação não equivale à data de levantamento de toda a margem.

| Objeto e fonte | Versão da relação | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| [Billings 124288](https://api.openstreetmap.org/api/0.6/relation/124288/full.json) | 55 | 2.791.429 | `45dabd1744158908c319d3740d88c4a548f287c9308f8e7360fe72cba4a6287c` |
| [Guarapiranga 2888948](https://api.openstreetmap.org/api/0.6/relation/2888948/full.json) | 21 | 461.190 | `8de9ba623c9ba935f42b30077b46f8b827d9d1c8e2bee5db0f6158eeca737973` |
| [Paraibuna 1398223](https://api.openstreetmap.org/api/0.6/relation/1398223/full.json) | 16 | 6.972.342 | `14e3540d5dd302a209e87f5de19505d54de1bebeb837335ec40fd3944a8164dc` |
| [Havana 2565378](https://api.openstreetmap.org/api/0.6/relation/2565378/full.json) | 19 | 140.800 | `cecf9f6f434a71f2dbb168012daa6c4d2ee119e5926e54efe6cb017570358e9d` |

Nomes locais: `relation-{id}-snapshot-2026-10-21.json`. Soma dos snapshots: 10.365.761 bytes. Timestamps das relações: Billings 26/08/2026, Guarapiranga 21/12/2024, Paraibuna 21/12/2024, Havana 24/04/2026.

## Preparação e contrato

`node tools/prepare-physical-geography-regional.mjs` opera offline. Confere os quatro hashes/tamanhos e as versões, reúne as ways por IDs compartilhados dos nós e exige fechamento original. Conexões abertas ou ambíguas são rejeitadas; não há segmento artificial para fechar lacunas. A ordem de ways pode ser invertida para unir seus extremos, sem alterar coordenadas. Ilhas `inner` ficam associadas ao anel externo que as contém.

| Feature | Anéis externos | Ilhas/buracos | Coordenadas nos anéis |
| --- | ---: | ---: | ---: |
| Billings | 3 | 10 | 15.435 |
| Guarapiranga | 1 | 10 | 2.549 |
| Paraibuna | 1 | 106 | 39.053 |
| Havana | 1 | 0 | 764 |

Saída `physical-water-regional.json`: **4 features, 1.491.791 bytes**, SHA-256 `0f0f29540a5d754010e0258186a6143043b4893e8698ceea0cca15b7a107b68d`. Cópias idênticas em `assets/maps/generated/` e `frontend/public/maps/`. `physical-regional-manifest-entries.json` fornece cinco entradas para o manifesto principal: quatro snapshots e a saída com seu caminho publicado.

O arquivo é compatível com `readMap`; seus IDs usam `OSM-RELATION-{id}`. A integração concatena as quatro features às 1.355 features do Natural Earth antes de `prepareMap`, totalizando **1.359** polígonos/features de água no catálogo combinado. Não há mudança em `preparePhysicalGeography` ou `isWaterPrepared`, nem serviço externo na partida. O centro linear de um rio continua sem autoridade de área.

## Verificações e limites

`frontend/src/physical-geography-regional.test.ts` cobre:

- Billings no ponto EF07 Rio Grande da [CETESB](https://simqua.cetesb.sp.gov.br/estacao/11/), `[-46.5330556,-23.7691667]`, e Guarapiranga no ponto [EF08](https://simqua.cetesb.sp.gov.br/estacao/7/), `[-46.7266667,-23.6716667]`.
- Paraibuna `[-45.5642288,-23.4317903]` e Havana `[-82.3424781,23.131367]`, pontos contidos nos polígonos identificados das respectivas relações. Os quatro controles são ausências verificadas na referência Natural Earth e água no complemento.
- Santos, São Paulo, Taubaté, Belém cidade e centro histórico de Havana preservados como terra nos controles existentes.
- Todos os segmentos de margem dos snapshots aparecem uma vez nos anéis preparados, sem segmentos novos ou deslocamento de coordenadas. As **126 ilhas** ficam excluídas da água regional.
- Cardinalidades 4 regional e 1.359 combinado.

O ponto histórico BILL02100 `[-46.646944,-23.786389]` **não é controle positivo desta margem**: fica aproximadamente 276 m fora do anel externo OSM, pela distância local com correção de longitude por latitude. A documentação histórica da CETESB possui coordenadas diferentes para redes/períodos sob o mesmo código; a [tabela 12.3 do relatório de 2009](https://repositorio.cetesb.sp.gov.br/server/api/core/bitstreams/4da9927a-2320-43e3-8f91-9f2a5bf400c9/content) mostra a posição 23°47′11″/46°38′49″ para sedimento e outra para a rede básica. O controle usado no QA inicial vinha da referência histórica de 2004. Essa divergência entre pontos históricos e o snapshot OSM de 2026 não autoriza alterar a fonte nem prova, sozinha, erro cartográfico ou mudança física da margem. O teste registra a divergência explicitamente, sem alargar água para absorver o ponto.

Resultados: **12/12 testes** físicos aprovados nos dois arquivos (7 mundiais + 5 regionais); TypeScript estrito sem emissão, lint dos arquivos envolvidos e análise sintática do preparador com saída 0. A checagem das cinco entradas e da cópia publicada verifica bytes/hashes independentemente do preparador. Após a incorporação central das entradas, `node tools/verify-assets.mjs` passou com **312 entradas, 269 cópias e 726 arquivos** verificados, mais os dois registros históricos de proveniência sem arquivo distribuído.

OpenStreetMap é cartografia colaborativa com detalhe/atualização variáveis; este snapshot não comprova nível d'água atual, largura de canais urbanos, precisão cadastral nem cobertura mundial equivalente. A baía representa a geometria dessa relação, não um levantamento portuário atual. O pacote não altera trechos além das quatro geometrias nomeadas. Não houve UI nativa, build integral ou aprovação visual nesta autoria.
