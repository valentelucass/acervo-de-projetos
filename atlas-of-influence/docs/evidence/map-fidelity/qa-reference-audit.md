# Auditoria de referências físicas — 21/10/2026

Os controles regionais abaixo são compatíveis com a máscara vetorial local, com uma omissão documentada na base Natural Earth: a estação EF07 e o ponto BILL02500 da represa Billings retornam terra. A nova camada regional OSM cobre ambos. Retirar a autoridade física do RGB resolve a origem relatada dos grandes recortes falsos; isso não torna completa a hidrografia do Natural Earth.

A etapa de referências descrita neste relatório foi somente leitura. Nessa etapa, nenhum arquivo de produção foi alterado, nenhuma interface foi aberta e nenhum build integral foi executado.

## Método e alcance

As coordenadas estão na ordem **longitude, latitude**, em graus. Consultei os arquivos locais `world-detail.json` e `physical-water.json` com o predicado geométrico do projeto: água significa estar fora dos polígonos ADM0 ou dentro de um polígono de lago/represa. Não usei cor, busca da terra vizinha, interpolação, buffer ou tolerância para determinar a classe. Os rios foram examinados separadamente, pois são linhas centrais.

Billings usa coordenadas publicadas pela CETESB; Taubaté usa as coordenadas arredondadas da sede no mapa do IBGE. Os demais pinos são controles regionais escolhidos nesta auditoria, longe da intenção de medir margens: as fontes primárias citadas sustentam o contexto geográfico, mas não foi feita uma sobreposição georreferenciada das imagens externas para homologar cada pino. As doze consultas principais e os controles complementares são reproduzíveis; seu resultado não é uma estimativa de acurácia global.

## Controles coordenados

| Área | Coordenadas e estado esperado | Resultado vetorial local / o que sustenta | Referência primária e limite |
|---|---|---|---|
| Santos | Cidade `(-46.332, -23.961)`: terra; baía `(-46.350, -24.050)`: água | Terra BRA / água fora de ADM0. Sustenta a separação regional cidade–baía. | [Santos Mapeada](https://egov.santos.sp.gov.br/santosmapeada/) disponibiliza base cartográfica e drenagem municipal. Não foram homologadas aqui margens de canais, mangues, cais ou aterros. |
| São Paulo / Billings | Centro `(-46.633, -23.550)`: terra; EF07 `(-46.533056, -23.769167)`: água documentada | Centro: terra BRA. **EF07: terra na base NE, água na camada regional OSM.** | [CETESB, estação ativa Rio Grande](https://simqua.cetesb.sp.gov.br/estacao/11/): 23°46′9″S, 46°31′59″W, reservatório Billings–Rio Grande. Confirma um ponto de controle do corpo hídrico; não mede toda a margem. |
| Taubaté | Sede `(-45.560, -23.030)`: terra | Terra BRA. O vetor de rios contém `Paraiba` nas proximidades, mas a linha não determina largura ou margens. | [IBGE, mapa municipal, edição 04/2021](https://geoftp.ibge.gov.br/cartas_e_mapas/mapas_municipais/colecao_de_mapas_municipais/2020/SP/taubate/3554102_MM.pdf) publica a sede e drenagem em SIRGAS 2000. Texto indexado consultado; o PDF completo excedeu o limite de leitura da ferramenta. O próprio mapa é destinado à atividade estatística. |
| Belém | Centro `(-48.490, -1.455)`: terra; baía do Guajará `(-48.550, -1.400)`: água | Terra BRA / água fora de ADM0. Sustenta a separação regional continente–baía. | [Catálogo CENSIPAM, mapa planimétrico de Belém e ilhas](https://panorama.sipam.gov.br/geonetwork/srv/search?denominator=320000) identifica hidrografia SIPAM/IBGE de 2004 e apresentação 1:320.000. Metadados indexados consultados; o portal retornou erro ao abrir. Não homologa canais estreitos, ilhas pequenas ou borda atual. |
| Havana | Interior urbano `(-82.3666, 23.1136)`: terra; mar ao norte `(-82.360, 23.200)`: água | Terra CUB / água fora de ADM0. Sustenta somente o contraste regional cidade–estreito. | [NASA/JSC, fotografia NM22-724-48](https://eol.jsc.nasa.gov/Collections/EarthFromSpace/printinfo.pl?PHOTO=NM22-724-48), 17/10/1996, descreve Havana e o estreito da Flórida. Fonte histórica; a baía interna e sua entrada não foram aprovadas nesta auditoria. |
| Saara, Líbia | Interior ` (15.600, 25.100)`: terra desértica | Terra LBY, sem lago. O predicado sustenta terra; não classifica areia, rocha ou cobertura vegetal. | [NASA MODIS, deserto líbio](https://modis.gsfc.nasa.gov/gallery/individual.php?db_date=2026-07-20), observação de 17/07/2026, sustenta o contexto árido regional. Aquíferos e paleodrenagem não equivalem a água superficial. |
| Groenlândia | Interior `(-42.000, 72.000)`: terra com gelo continental; mar a leste `(-10.000, 72.000)`: água | Terra GRL / água fora de ADM0. A máscara não distingue gelo continental, rocha ou gelo marinho sazonal. | [GEUS, PROMICE-2022](https://eng.geus.dk/about/news/news-archive/2026/january/promice-2022-ice-mask), publicado em 22/01/2026, delimita o gelo de agosto de 2022 e distingue terminações em terra e no mar. Não representa uma margem de gelo de outubro de 2026. |

## Limites que afetam a implementação

O sufixo **10m significa escala 1:10.000.000**, não resolução física de dez metros. A documentação do [Natural Earth para lagos e represas](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-lakes/) descreve seleção por importância e generalização; o conjunto básico não é um inventário hidrográfico completo. No Brasil, os controles da Billings mostram uma omissão material da base NE local, independentemente da aparência do raster.

Os [rios e linhas centrais de lagos do Natural Earth](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/) são feições lineares generalizadas. O arquivo local tem 1.455 feições, das quais 1.202 são rios. Há uma linha `Paraiba` perto de Taubaté, mas atribuir a ela uma largura física arbitrária criaria uma nova hipótese. O dado não aprova margens, estuários, canais pequenos ou a cobertura de todas as drenagens urbanas.

A menor decisão sustentada por esta auditoria é manter a água física exclusivamente nos vetores, manter a arte/paleta como aparência e registrar a incompletude da fonte. Para prometer preservação de hidrografia local em todos os lugares, serão necessários polígonos de água ou margens autoritativas mais detalhados, com origem e recorte definidos. Usar UF como costa, inferir água de sombras ou expandir linhas por uma largura inventada não fecha essa lacuna.

Como verificação separada do classificador já corrigido pelo responsável central, os valores `[0,25,22]` e `[16,36,32]` retornaram `rock` no estado local consultado. Isso confirma que esses dois tons não são mais rotulados como água; não lhes dá autoridade para definir geografia.

## Conferência da camada regional adicionada durante a auditoria

O arquivo `physical-water-regional.json` contém quatro geometrias com atribuição OpenStreetMap/ODbL: Billings (relação 124288, versão 55), Guarapiranga (2888948/v21), Paraibuna (1398223/v16) e baía de Havana (2565378/v19). Consultei os polígonos locais sem usar o raster. EF07, BILL02500 `(-46.598333, -23.790833)`, BILL02801 e BITQ00100 caem na Billings regional; EF07 e BILL02500 não têm água na base NE isolada. O ponto BILL02500 também é documentado pela [CETESB, tabela 6.3 do relatório de 2004](https://repositorio.cetesb.sp.gov.br/bitstreams/d7760b63-3840-43bc-bfc6-62e94283453b/download).

O pino da baía de Havana `(-82.338, 23.139)` retorna terra na base NE e água na geometria regional; isso confirma a diferença entre as fontes, sem homologar toda a margem portuária. Os centros usados de Santos, São Paulo, Taubaté e Belém ficam fora desses polígonos regionais de água.

O antigo ponto CETESB BILL02100 `(-46.646944, -23.786389)` retorna terra em ambos os conjuntos. A distância até o vértice mais próximo da margem OSM é aproximadamente 276 m; isso não é uma distância exata ao segmento nem prova um erro do OSM. Há divergência entre a descrição histórica e a geometria atual, pendente de consulta georreferenciada. Esse pino foi excluído do controle principal para não justificar um remendo por evidência insuficiente.

## Rastreabilidade dos vetores consultados

| Arquivo em `frontend/public/maps/` | SHA-256 |
|---|---|
| `world-detail.json` | `1c9887bc528d0cb4a663bfe82f0d507a1d18d737d71c73efb2fbe935fc458e98` |
| `physical-water.json` | `57e64bf971e4c4b87cad743fc5796cf7c237dd5372d9f9b19799dac921b4adc3` |
| `physical-rivers.json` | `fbabf348b20a127a56934d7455c113441fc031f5db8e81e25bdbdca8f55f359d` |
| `physical-water-regional.json` | `0f0f29540a5d754010e0258186a6143043b4893e8698ceea0cca15b7a107b68d` |

O recorte NE local examinado contém 258 feições ADM0 e 1.355 feições de lagos/represas, além das quatro feições regionais examinadas no adendo. Esta auditoria não baixou nem transformou assets; a camada regional foi adicionada pelo responsável central durante a consulta. A conferência bibliográfica e geométrica não substitui QA visual do host, levantamento de margens ou validação de desempenho.
