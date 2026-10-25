# Identidade nacional dos três modos visuais

22/10/2026 · America/Sao_Paulo. Implementação isolada para integração pela Central/Desempenho; QA visual do renderer ainda pendente.

## Implementado

`frontend/src/national-map-colors.ts` exporta:

```ts
nationalMapColor(code: string, mode: MapVisualMode): number
```

O resultado é RGB de 24 bits. A única dependência é o tipo compartilhado `MapVisualMode`; não há dependência runtime de presets, câmera, país selecionado, zoom, hora, bridge ou simulação. Iluminação/penumbra por posição são aplicadas pelo renderer separadamente, preservando a identidade nacional.

Os valores de referência seguem `parecer-direcao-de-arte.txt` da frente Arte:

| Modo | Brasil | EUA | Paraguai |
| --- | --- | --- | --- |
| Atlas Vivo | `#28774B` | `#3B6FA5` | `#B75A36` |
| Operações | `#2D603F` | `#3F5786` | `#A94835` |
| Cidades ao anoitecer | `#399475` | `#769CC2` | `#C96548` |

Dezessete referências americanas e vizinhas têm tintas curadas, relacionadas em matiz/valor; o restante usa dez pigmentos por modo e grupos fixos para os 258 códigos do catálogo empacotado. A distribuição foi preparada uma vez com ordem determinística por código/seed e passe de adjacência sobre a cartografia local Natural Earth v5.1.2. O runtime não lê geometria nem sorteia cores, não depende da ordem de carregamento e não cria 258 matizes de arco-íris. Países distantes podem reutilizar pigmentos.

Normaliza somente espaços externos e caixa de três letras ASCII. Não traduz nomes nem aceita prefixos; também não herda cor de outro país ou adivinha identidades desconhecidas. Códigos ausentes/malformados usam neutro, inclusive caracteres Unicode que parecem códigos ASCII. Valores de modo inválidos vindos de runtime antigo usam Atlas Vivo.

Polos/gelo `ATA/GRL/KAS/SPI` e as unidades especiais `BJN/BRI/BRT/CNM/KAB/PGA/SCR/SER/USG` têm tratamento neutro explícito. São exceções de apresentação, sem promover reivindicações, herdar soberano/controlador ou declarar guerra. Canadá/Rússia não viram gelo por latitude do país.

## Integração e semântica

- Usar o código cartográfico, nunca o nome traduzido, como chave.
- Países conhecidos conservam identidade mesmo sem simulação ativa. Ausência de indicador não é zero nem código nacional desconhecido; o overlay/preset analítico deve tratar “sem dados” separadamente.
- Uma futura visualização de controle pode consultar a mesma função com o código explícito do controlador. Este módulo não cria ocupações, anexações, conflitos, tropas, domínio/bridge/save ou malha conquistável.
- O suporte visual não comprova aparência final, contraste de todas as fronteiras do mundo ou fidelidade aos concepts sem QA do renderer. O contraste deve ser conferido a tamanho real/320 px, nas escalas e fases de iluminação locais.

## Verificado

- `vitest run src/national-map-colors.test.ts`: **9/9 aprovados**. Valores externos da Arte, normalização, entrada desconhecida, cobertura RGB dos 258 códigos, estabilidade entre ordens/modos/relógio, vizinhos prioritários e exceções neutras.
- ESLint dos dois arquivos: **aprovado**.
- TypeScript 6, checagem sem emissão dos dois arquivos e tipo compartilhado: **aprovada**, com `--ignoreConfig --noEmit --target ES2023 --module ESNext --moduleResolution Bundler --strict --skipLibCheck --types node,vitest/globals --verbatimModuleSyntax`.
- O teste de separação de pigmentos é numérico e básico; não é uma alegação de contraste WCAG de texto ou QA visual concluído.
- Revisão independente conferiu cobertura dos 258 códigos e ausência de cores idênticas em 328 pares com fronteira compartilhada. Corrigidos dois achados: normalização Unicode que promovia `uſa` a `USA`, e aproximação excessiva entre Colômbia/Equador/Peru/Venezuela. Os pares andinos passaram a integrar o critério de separação básico.

Build integrado, suíte global, CTest, QA visual no host e medição permanecem com a Central após o congelamento das frentes. Nenhum build desktop/dist foi executado nesta frente. Partida e saves não foram operados.

## Preservação e continuidade

Arquivos desta implementação: `national-map-colors.ts`, `national-map-colors.test.ts` e esta evidência. Não foram editados map-view, renderer, presets da Arte, geometrias, assets/fontes compartilhadas, backend, README ou STATES.

Outputs e manifesto da prova nativa de fronteiras permanecem preservados. As provas não substituem os três concepts bitmap aprovados; nomes de rascunho e cores rejeitadas continuam históricos. A API foi comunicada cedo à Central/Desempenho para integração sem conflito de ownership.
