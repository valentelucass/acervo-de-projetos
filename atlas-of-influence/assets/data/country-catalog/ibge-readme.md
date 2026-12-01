# Snapshot dos perfis de países do IBGE

Coletado em 21/10/2026 às 22:47:12, America/Sao_Paulo (2026-10-22T01:47:12.729Z). Fonte: [API Países](https://servicodados.ibge.gov.br/api/docs/paises), versão documental 1.0.0. [Resposta completa](https://servicodados.ibge.gov.br/api/v1/paises/all).

## Arquivos e integridade

- ibge-countries.json: corpo JSON íntegro, 415.286 bytes, SHA-256 8c77fb7e3c005f3afee1486fd7b02ca7ac990c54add14ed3526cc96d0e96b220. Nenhuma normalização, tradução ou reserialização.
- sources-ibge.json: URL, recuperação, hash, bytes, estrutura, cobertura e limites.
- license-ibge.md: situação da licença específica e políticas consultadas; sem atribuição inventada de CC BY.

## Estrutura observada

Array com 193 perfis e ISO alpha-2/alpha-3 únicos. Cada perfil tem id, nome, area, localizacao, linguas, governo, unidades-monetarias e historico. Capitais, idiomas, moedas e regiões são informações da fonte; não são regras da simulação.

| Campo | Tratamento na preparação |
| --- | --- |
| governo.capital.nome | String da capital informada; não contém coordenadas e não garante todas as sedes/co-capitais. |
| linguas | Array de idiomas, com códigos ISO 639. Não renomear o campo para idiomas oficiais. |
| unidades-monetarias | Array com códigos ISO 4217. Preservar strings numéricas e auditar códigos atuais contra SIX antes de exibir como atuais. |
| area.total | String em km²; três valores usam vírgula decimal. Ano não declarado: não publicar área numérica com ano inventado. |
| localizacao | Regiões M49. regiao-intermediaria é null em 112 perfis. |
| historico | Texto da fonte preservado no raw. Não é um estado econômico contemporâneo validado. |

A resposta não declara ano/período comum de referência: dataReferenceYear e dataReferencePeriod são null. A data da coleta e a versão da API não preenchem essa ausência. Não foram coletados população, PIB ou séries de indicadores.

## Cobertura no mapa preparado

Comparação com frontend/public/maps/world.json: 258 áreas Natural Earth, 192 correspondências ISO alpha-3 exatas. Sudão do Sul usa SDS no mapa e SSD no IBGE; um alias explícito permite 193 correspondências. As 65 áreas restantes incluem territórios, áreas especiais e outras unidades fora do escopo desta API; não herdar perfil/indicadores automaticamente de outro país. A lista completa e o hash do mapa comparado ficam em sources-ibge.json. O raw não foi alterado para acomodar o mapa.

## Atualidade e distribuição

Este é um snapshot atribuído à fonte, sem garantia de que cada fato foi atualizado na data da coleta. A resposta contém moedas não constantes da lista corrente SIX, além de divergências de associação entre moeda e país. A auditoria SIX e currency-overrides.json ficam separados para manter a evidência original intacta. Ver os arquivos próprios dessa auditoria.

A documentação de API, a página INDA e o termo do portal foram consultados. A licença específica da API Países não foi identificada; o registro license.id=null documenta essa ausência. Os termos de outros produtos IBGE não foram usados como licença deste dataset. Atribuir IBGE e preservar esta proveniência. Nenhuma chamada à fonte é necessária durante a partida.
