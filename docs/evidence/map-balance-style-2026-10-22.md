# Estilos compartilhados das balanças — 22/10/2026

`frontend/src/map-balance-style.ts` publica metadata imutável e uma única escala por índice para UI e renderer. As labels vêm de `balanceLabels` em `country-presentation.ts`, que não foi alterado. São índices nacionais sintéticos de 0–100, maior favorável; os símbolos/padrões são identidade temática, sem medições locais ou infraestrutura inferida.

| Índice | Identidade | Padrão | Pigmentos 0 / 50 / 100 |
| --- | --- | --- | --- |
| 0 | Economia, bronze/ocre | lines | #51372a / #a17338 / #ddc389 |
| 1 | Fiscal, aço/petróleo | grid | #293d46 / #476d77 / #9eb6b0 |
| 2 | Vida, oliva/palha | dots | #3e482e / #7e884d / #ccc79a |
| 3 | Saúde, jade/creme | crosses | #24483f / #4f8c75 / #c9d7b4 |
| 4 | Segurança, azul/naval | chevrons | #253649 / #4d7090 / #a7bcc8 |
| 5 | Coesão, ameixa/lilás dessaturado | weave | #453243 / #855f7e / #bdabb8 |
| 6 | Governabilidade, terracota/areia | brackets | #593930 / #a46c4c / #d4ba8b |

- `balanceMapStyle(index)` retorna `id`, `label`, tuple `colors`, `pattern` e `symbol`; objetos e tuples são congelados.
- `balanceMapColor(index, value)` interpola linearmente os canais sRGB entre os três stops; valores finitos fora da faixa são limitados aos extremos. A luminância relativa cresce ao longo de cada escala.
- `balanceMapGradient(index)` usa os mesmos stops 0/50/100 em CSS e declara `in srgb` para corresponder à interpolação numérica.
- `balanceMapNoDataColor = 0x646b65`. Índice inexistente ou valor não finito usa esse neutro; índice inexistente também fornece metadata `no-data`, label “Sem dados de simulação”, padrão `crosshatch` e símbolo ∅. Zero válido usa o primeiro pigmento do tema, nunca o neutro. Chamadores devem preservar a ausência em vez de convertê-la para zero; `Number.NaN` pode representar uma observação inexistente no cálculo de cor.
- Para uma região sem observação, o renderer também precisa usar a metadata de ausência, por exemplo `balanceMapStyle(-1)`. A função de metadata recebe somente o índice da camada e não consegue descobrir sozinha se determinado país tem dado.

Verificação focal: **9/9 testes passaram**, incluindo sete identidades distintas, labels/ordem, famílias de pigmentos, extremos/clamps, interpolação nas duas metades, continuidade no stop50, luminância monotônica, ausência distinta de zero, consistência da legenda sRGB e proteção contra mutação. ESLint dos dois arquivos e TypeScript estrito focal saíram 0.

Revisão independente somente leitura sem achado bloqueante; probe puro de 70.007 amostras válidas sem cores fora do intervalo e sem colisões com o cinza de ausência. Isso não é um benchmark de renderização.

Esta frente não alterou app, styles, renderer, contratos, dist, assets, bridge ou saves; não fez build global nem operou a partida. A metadata não comprova ainda contraste sobre cada material nem desempenho: composição/legenda e padrões precisam da integração e QA visual do Central.
