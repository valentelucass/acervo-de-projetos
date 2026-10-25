# Renda domiciliar das 27 UFs — PNAD Contínua 2025

`assets/data/brazil-household-income-2025.json` contém as 27 UFs e a referência nacional da divulgação oficial **IBGE — Rendimento Domiciliar Per Capita 2025**, publicada em **27/02/2026**. A tabela da página 4 do [PDF original](https://www.ibge.gov.br/biblioteca/visualizacao/periodicos/3100/rdpc_2025.pdf) foi conferida por extração de texto e inspeção visual da página renderizada em 22/10/2026. A [notícia oficial](https://agenciadenoticias.ibge.gov.br/agencia-sala-de-imprensa/2013-agencia-de-noticias/releases/45942-ibge-divulga-rendimento-domiciliar-per-capita-2025-para-brasil-e-unidades-da-federacao) confirma a divulgação e a metodologia.

O indicador é **rendimento nominal mensal domiciliar per capita**, em **BRL/person/month**: reais por pessoa por mês, sem ajuste de inflação. A pesquisa soma os rendimentos domiciliares brutos de trabalho e outras fontes efetivamente recebidos e divide pelo total de moradores; agrega as primeiras visitas dos quatro trimestres de 2025. A média se refere à população abrangida pela PNAD Contínua, não à renda de cada indivíduo. Os detalhes de amostragem e exclusões constam nas páginas 1–3 da publicação.

**Não é PIB per capita, salário ou patrimônio.** Usar esta série para comparar as UFs em 2025. Não misturar numericamente com PIB nacional anual em USD, com valores deflacionados de outras divulgações, ou com os sete índices sintéticos de jogo. Não atribuir esse valor estadual a cada município, bairro ou domicílio como se fosse observado localmente.

## Contrato e ligação ao mapa

`schemaVersion: 1`, `countryCode: "BRA"`, `year: 2025`. `regions` é indexado pela sigla UF; cada registro possui `ufCode`, `ibgeCode`, `isoCode`, `regionId`, `name` e `householdIncomePerCapita: {value, year, source, unit}`. `regionIdToUf` permite consulta pelo identificador já usado no mapa. `national` é R$ 2.316; não é a média aritmética simples das 27 UFs.

Os 27 códigos foram confrontados com o asset vigente `assets/maps/generated/regions/BRA.json`, incluindo IBGE, ISO e nome. Exemplos: SP → IBGE 35 → BR-SP → **BRA-1311**; RR → IBGE 14 → BR-RR → **BRA-670**. O asset de geometria tem SHA-256 `4c9f120f1db70658253c771ec575c9eb98c80e6d44945d5a41b75a187017bf3c`. A preparação aborta se esse insumo mudar até que o vínculo seja revisto.

Valores de conferência: São Paulo **2.956**, Maranhão **1.219**, Distrito Federal **4.538**. São todos reais mensais nominais por pessoa, referência 2025. A cobertura é 27/27, sem preenchimento artificial ou estimativa própria.

## Nota de Roraima

A observação estatística na tabela é **R$ 1.878**. A nota (1) da publicação informa **R$ 1.764** em cumprimento ao Mandado de Segurança, ação 1000261-89.2020.4.01.4200, na divulgação destinada ao FPE/TCU. Esse segundo número aparece somente em `judicialFiscalReference`, com `isStatisticalObservation: false`; não substitui `householdIncomePerCapita` nem participa da comparação estatística das UFs. A nota completa é preservada em `regions.RR.notes`.

## Proveniência e reprodução

O PDF original tem **849.266 bytes**, quatro páginas, SHA-256 **`9f082dd9c3e3eb8d48fe9130a014d71e55aeb6a2cda2858e21b0c29b312f2b1b`**. Fica no cache de autoria fora do repositório, compartilhando `%LOCALAPPDATA%/AtlasOfInfluence/cache/country-reference-2026-10-22/`. O JSON distribuído contém somente os fatos e metadados de atribuição; nenhuma licença SPDX específica da publicação é afirmada.

```powershell
# Verifica o JSON preparado sem rede e sem alterar arquivo.
node tools/prepare-brazil-household-income.mjs --verify

# Preparo determinístico; exige o PDF original pinado no cache.
node tools/prepare-brazil-household-income.mjs --prepare

# Recupera o PDF oficial e só o aceita se o hash publicado continuar idêntico.
node tools/prepare-brazil-household-income.mjs --prepare --download-source

node --test tools/prepare-reference-data.test.mjs
```

As 28 linhas factuais (Brasil + 27 UFs) estão transcritas no preparador e pinadas à versão conferida do PDF. A regeneração é determinística. Atualizar para outro ano exige nova fonte, conferência visual, revisão dos valores e nova versão; não basta renomear o arquivo. A partida não consulta IBGE, baixa PDF ou executa ferramentas de autoria.

Validação em 22/10/2026: **6/6 testes** compartilhados de dados de referência passaram, incluindo a separação da nota judicial e o vínculo das 27 geometrias. Uma segunda preparação produziu cópia idêntica byte a byte. O JSON regional tem **12.240 bytes**, SHA-256 **`0400a61235211f7752cc84d077982dbea9f9d467f68fc8a88980a91830305794`**.

Esta entrega altera apenas dados de referência e ferramentas próprias. A integração com painel, coroplético, manifesto, cópias publicadas e QA visual é responsabilidade do integrador; nenhuma mudança de campanha ou save é inferida desta base.
