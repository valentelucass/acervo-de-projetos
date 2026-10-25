# Referências estatísticas nacionais offline

Snapshot preparado em **22/10/2026**. `assets/data/country-reference.json` contém referências documentadas para **216 países e territórios** do catálogo de 258 unidades. Esses fatos não substituem os índices sintéticos, o estado de campanha ou os saves. A população real do Brasil neste snapshot é **212.812.405 pessoas, ano 2025**, conforme a série do Banco Mundial.

## Fonte, seleção e cobertura

Fonte: **The World Bank — World Development Indicators**, API v2, `source=2`. As quatro séries consultadas declaram **CC BY 4.0** em suas páginas oficiais. Atribuição ao Banco Mundial e aos provedores originais consta no JSON. As respostas dos indicadores informaram atualização da fonte em **08/10/2026**; isso é diferente do ano da observação.

| Campo | Indicador oficial | Unidade | Disponíveis / 216 | Anos encontrados |
| --- | --- | --- | --- | --- |
| `population` | [SP.POP.TOTL](https://data.worldbank.org/indicator/SP.POP.TOTL) | pessoas | 216 | 2025 |
| `gdp` | [NY.GDP.MKTP.CD](https://data.worldbank.org/indicator/NY.GDP.MKTP.CD) | USD correntes, total anual | 213 | 2011–2025 |
| `gdpPerCapita` | [NY.GDP.PCAP.CD](https://data.worldbank.org/indicator/NY.GDP.PCAP.CD) | USD correntes por habitante, anual | 213 | 2011–2025 |
| `area` | [AG.SRF.TOTL.K2](https://data.worldbank.org/indicator/AG.SRF.TOTL.K2) | km² de superfície | 213 | 2023–2024 |

O parâmetro oficial [`mrnev=1`](https://datahelpdesk.worldbank.org/knowledgebase/articles/898581-api-basic-call-structures) seleciona a última observação não vazia de cada país/série. Não foi feita interpolação nem atualização por regra de jogo. **Exibir o ano de cada medida:** por exemplo, Cuba tem PIB de 2020 e Eritreia de 2011, apesar de suas populações serem de 2025. PIB e PIB por habitante faltam em GIB, PRK e VGB. Área falta em XKX; CAN e BMU são retenções de qualidade descritas abaixo.

PIB por habitante mede produção econômica por pessoa; **não é renda domiciliar, salário ou patrimônio**. Não dividir o PIB mais recente pela população mais recente para fabricar um novo PIB per capita, pois os anos podem diferir. Usar diretamente a série `gdpPerCapita`. O rendimento domiciliar das UFs do Brasil tem sua [própria base e documentação](brazil-household-income.md), em reais mensais nominais.

## Contrato

`schemaVersion: 1`; `countries` é um objeto indexado pelos códigos de três letras do Banco Mundial, com `iso3`, `worldBankCode`, `name` e as quatro métricas. Cada métrica é `null` ou `{value, year, source, unit}`; `footnote` e `observationStatus` da fonte são preservados quando existem. `metricNotes` explica retenções. Canadá possui nota de população preliminar. Ausência é distinta de zero.

As chaves coincidem com ISO 3166-1, exceto `XKX`, código usado pelo Banco Mundial para Kosovo: seu `iso3` é explicitamente `null`, com nota. Isso não determina reconhecimento diplomático. A série PSE mantém o nome estatístico da fonte, “West Bank and Gaza”; sua cobertura não é uma definição de fronteiras do mapa.

`mapCodeToCountryCode` contém as 258 chaves da cartografia, com código da referência ou `null`. Apenas três aliases são usados: **KOS→XKX, PSX→PSE, SDS→SSD**. Não herdar dados por soberania ou por `ISO_A3_EH`: essa coluna do Natural Earth atribui, por exemplo, BRA à unidade BRI e KAZ à unidade KAB. Totais de países não são totais desses territórios. Taiwan e demais 41 unidades sem correspondência permanecem sem observação nesta fonte.

São excluídos todos os registros `region.id=NA` da API, que são agregados, e também `CHI` (Channel Islands, agrupamento de Jersey e Guernsey). O conjunto de códigos excluídos está em `selection.excludedCodes`.

## Retenções de qualidade

- **Canadá:** WDI/FAO retornou 15.634.410 km² em 2024, sem nota. O [Environment and Climate Change Canada](https://www.canada.ca/en/environment-climate-change/services/national-wildlife-areas/protected-conserved-areas-database.html) informa 9.984.670 km² para território terrestre e águas interiores, referência dezembro de 2025. A diferença de escopo não foi esclarecida.
- **Bermuda:** WDI/FAO retornou 4.290 km² em 2024. O [compêndio ambiental do Governo de Bermuda](https://www.gov.bm/sites/default/files/2020_Environmental_Statistics_Compendium_Report_0.pdf) registra 54,4 km² de terra, referência 2008; uma [publicação governamental de 2026](https://www.gov.bm/articles/introduction-marine-resources-enforcement-strategy) também distingue cerca de 21 milhas² terrestres de sua grande área marítima. A diferença de escopo não foi esclarecida.

Nesses dois casos, `area` fica `null`; `provenance.qualityExclusions` preserva a observação original, motivo e comparação oficial. **Nenhum valor substituto foi inventado.** As demais áreas reproduzem a definição de superfície WDI/FAO, que inclui águas interiores e algumas vias costeiras, e não a área calculada das geometrias. Não se afirma auditoria independente completa dos 216 países.

## Preparo e verificação

```powershell
# Validação local; não usa rede nem altera o arquivo.
node tools/prepare-country-reference.mjs --verify

# Recria exatamente a partir do cache com hashes conferidos.
node tools/prepare-country-reference.mjs --from-cache

# Atualização de autoria deliberada; requer revisão dos anos, cobertura e retenções.
node tools/prepare-country-reference.mjs --refresh

node --test tools/prepare-reference-data.test.mjs
```

O cache padrão fica fora do repositório, em `%LOCALAPPDATA%/AtlasOfInfluence/cache/country-reference-2026-10-22/`. Pode ser indicado por `--cache-dir`. `--output` permite gerar uma candidata em outro arquivo. Não é necessário cache, internet, Node ou Python durante a partida: o runtime consome somente o JSON preparado.

São nove requisições pequenas (países, quatro séries e quatro metadados), **346.247 bytes** brutos neste snapshot, executadas em pares, com timeout de 25 s e limite de 2 MB por resposta. Paginação incompleta, respostas de erro, valores inválidos e hash de cache divergente abortam o preparo. O JSON só é escrito depois da validação completa. Cada resposta mantém URL exata, SHA-256, tamanho e instante de coleta. `generatedAt` deriva do cache, permitindo reprodução idêntica a partir dos mesmos insumos.

A proveniência inclui o hash do catálogo usado para os 258 lookups. O verificador estrutural é local; os hashes brutos podem ser revalidados ao reconstruir do cache. A auditoria do manifesto e a cópia para o frontend ficam com o integrador. Esta entrega não executou build, runtime ou save; sua evidência é de dados, fonte e preparação.

Validação em 22/10/2026: **6/6 testes** de referência aprovados; reconstrução nacional do cache e reconstrução regional do PDF pinado produziram arquivos **idênticos byte a byte** aos preparados. O JSON nacional tem 164.747 bytes, SHA-256 `81568b12a928edefcc6cf100a0b957ca078a0013fb98a04b2c19708f8b397724`. O verificador do manifesto preexistente passou com 736 arquivos, 317 entradas e 274 cópias; esse resultado ainda não demonstra a inclusão dos dois novos datasets no manifesto ou no aplicativo.

Fontes de licença: [termos de dados do Banco Mundial](https://data.worldbank.org/summary-terms-of-use), além da licença declarada em cada página de indicador.
