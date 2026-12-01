# Indicadores fortes e renda por UF — 22/10/2026

Implementação focal concluída às 16:33, America/Sao_Paulo. Esta frente possui somente frontend/src/map-balance-style.ts / .test.ts, frontend/src/regional-indicators.ts / .test.ts e esta evidência. Fontes, assets, mapa, app, menu, contratos gerais e distribuição pertencem às outras frentes.

## Sete índices sintéticos

A escala contínua anterior foi substituída por cinco classes fixas: [0,20), [20,40), [40,60), [60,80) e [80,100]. A classificação não depende dos países presentes, da câmera, da seleção ou da iluminação. Valores nacionais sintéticos continuam entre 0–100, com maior valor favorável. Nenhum valor nacional é convertido em observação regional.

| Tema | Muito baixo | Baixo | Intermediário | Alto | Muito alto |
| --- | --- | --- | --- | --- | --- |
| Economia, ouro | #4d2900 | #945700 | #e7aa00 | #ffd33d | #fff5ae |
| Fiscal, ciano | #003442 | #006f8a | #00afd4 | #46dff1 | #b9fbff |
| Vida, laranja | #541a05 | #ac3d00 | #f06c14 | #ffa456 | #ffdab0 |
| Saúde, verde | #003b22 | #007d40 | #00bb65 | #54e990 | #c1ffd5 |
| Segurança, azul | #111b4d | #274b9c | #467cf0 | #8cb6ff | #d9ecff |
| Coesão, violeta | #2b114b | #66218f | #a946df | #d88cff | #f2d9ff |
| Governabilidade, rosa | #500c2d | #9c1a55 | #e93f87 | #ff8cbb | #ffd9ea |

O cinza de ausência continua #646b65, com padrão crosshatch na metadata. Zero válido usa a primeira classe de cada tema. Ausência, NaN, infinito, strings ou booleans não viram zero. Padrões/símbolos distintos foram preservados.

API compatível:

- balanceMapStyle(index) mantém id, label, colors, pattern, symbol e acrescenta classes.
- colors permanece tuple com as três âncoras 0 / 50 / 100. Não representa todos os cinco pigmentos.
- balanceMapClasses(index) retorna os cinco objetos imutáveis; índice inválido retorna array vazio.
- balanceMapClass(index,value) retorna BalanceMapClass ou null. Campos: id, min, max, maxInclusive, label, rangeLabel, color.
- balanceMapColor(index,value) agora retorna a cor exata da classe, sem interpolação. Valores finitos fora da faixa sintética continuam limitados aos extremos.
- balanceMapGradient(index) produz cinco faixas CSS com hard stops, coerentes com o renderer.

Os testes de regressão verificam luminância crescente, diferença perceptiva Oklab maior que 0,10 entre classes adjacentes, cromaticidade maior que 0,12 nos meios e distância maior que 0,14 entre todos os pares de cores médias. Na paleta atual, o menor intervalo entre classes é 0,10924 e a menor distância entre temas médios é 0,14257. São probes dos pigmentos puros; não certificam acessibilidade cromática, contraste após composição ou qualidade artística.

## Renda factual das UFs

O novo helper consome o asset preparado pelo Revisor, assets/data/brazil-household-income-2025.json, publicado separadamente por aquela frente. A fonte é [IBGE / PNAD Contínua 2025, tabela da página 4](https://www.ibge.gov.br/biblioteca/visualizacao/periodicos/3100/rdpc_2025.pdf), divulgada em 27/02/2026. A validação focal lê o artefato local; conferência da publicação e hashes pertence à evidência do Revisor.

Contrato:

- regionalIncomeLayer = 7; regionalIncomeLabel = 'Renda por UF'.
- parseRegionalIndicators(unknown) exige versão, país, ano, indicador, moeda, período, base nominal, fonte, URLs oficiais, data e 27 UFs completas. Valida os códigos UF/IBGE/ISO, os IDs ADM1 pinados e o índice reverso. Retorna cópia profundamente imutável dos campos públicos.
- loadRegionalIndicators() compartilha uma única Promise e uma única consulta a data/brazil-household-income-2025.json. Erros HTTP e de validação são propagados, sem valores substitutos; a Promise rejeitada permanece até recarregar a página.
- regionIncome(catalog,feature.id) retorna a métrica documentada somente para um ID ADM1 exato. IDs de país, código UF isolado, município, território estranho ou catálogo ausente retornam null.
- RegionalIncomeMetric conserva value, year: 2025, unit: 'BRL/person/month', source: 'ibge-pnad-rdpc-2025'.
- RegionalIncomeCatalog expõe source, year, indicator, national, regions e regionIdToUf. Não expõe PIB nem os índices sintéticos.
- regionalIncomeClasses, regionalIncomeClass(value), regionalIncomeColor(value), regionalIncomeGradient() e formatRegionalIncome(value) alimentam mapa e legenda compartilhados.
- regionalIncomeNoDataColor coincide com o cinza de ausência. Renda negativa ou não finita é inválida; zero numérico permanece válido.
- O Brasil é referência nacional separada, R$ 2.316. Roraima usa a observação estatística de R$ 1.878; a referência judicial de R$ 1.764 e a nota são preservadas separadamente.

As faixas editoriais são < R$ 1.500, R$ 1.500–<2.000, R$ 2.000–<2.500, R$ 2.500–<3.000 e ≥ R$ 3.000. A última é aberta. São cinco classes em moeda nominal por pessoa/mês, não quantis, critérios de pobreza/desenvolvimento ou transformação da escala 0–100. A distribuição real das 27 UFs é 7 / 8 / 6 / 5 / 1 por faixa. A legenda tem blocos iguais; não sugere largura numérica para o intervalo final aberto.

## Validação

Comandos executados no frontend em 22/10 às 16:33:

    npm.cmd test -- --run src/map-balance-style.test.ts src/regional-indicators.test.ts src/national-theme-filter.test.ts
    node node_modules/eslint/bin/eslint.js src/map-balance-style.ts src/map-balance-style.test.ts src/regional-indicators.ts src/regional-indicators.test.ts
    node node_modules/typescript/bin/tsc --ignoreConfig --noEmit --target ES2023 --module ESNext --moduleResolution Bundler --strict --noUnusedLocals --noUnusedParameters --skipLibCheck --resolveJsonModule --allowSyntheticDefaultImports --types vite/client,vitest/globals,node src/map-balance-style.ts src/map-balance-style.test.ts src/regional-indicators.ts src/regional-indicators.test.ts

Resultados: **62/62 testes em três arquivos**, ESLint e TypeScript estrito focal saída 0. São 11 testes das classes sintéticas, 41 do catálogo/legenda de renda e 10 do filtro temático existente. Incluem fronteiras de classes, legenda coerente, imutabilidade, zero/ausência, fonte/ano/unidade incorretos, conjunto incompleto, UF trocada mesmo com índice reverso coerente, igualdade com os 27 IDs da geometria real, Roraima, consulta simultânea compartilhada e falhas explícitas.

A [prancha de pigmentos](strong-indicator-palettes-2026-10-22.png) foi gerada das cores atuais no código e inspecionada visualmente. Os rótulos estão legíveis e as cinco faixas diferenciam-se.

Limites: nenhuma operação na janela pessoal, nenhum build ou alteração de dist, backend ou saves. O renderer precisa elevar a opacidade temática e preservar interpretação das cores sob noite, além de desenhar limites legíveis acima dos preenchimentos. Essas integrações pertencem ao Desempenho/Central; esta evidência não declara o mapa composto, QA nativo, FPS ou aprovação artística final validados.