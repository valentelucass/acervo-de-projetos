# Ciclo visual e penumbra geográfica — 22/10/2026

## Escopo

Lucas autorizou implementar os três estilos da prancha bitmap: Atlas Vivo, Operações e Cidades ao anoitecer. Também pediu um ciclo visual automático e pausável, independente dos meses da campanha, e luz geográfica contínua: partes diferentes do mundo, inclusive dentro de um país, podem estar de dia e de noite simultaneamente.

Esta entrega implementa **somente as funções puras de tempo e iluminação**, em `frontend/src/visual-cycle.ts`, com testes em `visual-cycle.test.ts`. Não implementa o renderer, a escolha de estilo, presets de arte, luzes urbanas, áudio ou interface. O contrato `map-visual-types.ts` pertence ao Central e foi apenas lido/importado como tipo.

## API publicada

| Export | Contrato |
| --- | --- |
| `visualCycleDurationSeconds` | 480 segundos visuais por volta completa |
| `defaultVisualPhase01` | 0,5, meio-dia visual em Greenwich |
| `normalizeVisualPhase(value)` | Fase canônica no intervalo [0,1), incluindo entradas negativas e voltas completas |
| `advanceVisualPhase(phase01, deltaSeconds, paused = false)` | Avanço sem estado interno; pausa exata para fases canônicas; deltas positivos sem teto arbitrário |
| `phaseForLocalTime(localPhase01, longitude)` | Fase global necessária para o horário visual local desejado naquela longitude |
| `localIllumination(phase01, longitude, latitude)` | `localPhase01`, `daylight01`, `night01` e `twilight01`, todos finitos e limitados |

Fase global 0 = meia-noite nominal em Greenwich; 0,25 = amanhecer nominal; 0,5 = meio-dia; 0,75 = anoitecer nominal. O relógio local é a fase global mais longitude/360. Longitude leste adianta a hora local. A posição de nascer/pôr do sol pode variar com a latitude no modelo; não são fusos civis nem horários astronômicos reais.

Entradas não finitas de fase usam 0,5; longitude/latitude não finitas usam 0°. Latitude finita é limitada a ±90°. Deltas não finitos, negativos ou zero não avançam; positivos são reduzidos por módulo de 480 antes da soma, sem corte de tempo no módulo. O chamador controla visibilidade, limitação de delta de frames, pausa e atualização dos consumidores.

## Campo de luz

O modelo calcula a altura solar visual por latitude e hora local, usando seno/cosseno e **inclinação artística fixa de 8°**. Isso curva o terminador sem calendário, estações ou relógio de parede. O seno/cosseno da inclinação é preparado uma vez.

`daylight01` faz uma transição smoothstep entre altura −0,12 e +0,12. `night01 = 1 − daylight01`. `twilight01` é uma máscara adicional centrada no horizonte, suavemente reduzida até altura absoluta 0,22. **Penumbra não é a terceira parcela de uma soma de três pesos:** dia e noite já somam 1; a máscara suplementar serve para coloração/ambiente na transição.

O campo deve ser amostrado pelas coordenadas geográficas de cada ponto/chunk/objeto. Não deve virar uma tinta global, uma cor por país ou uma dependência do enquadramento da câmera. Fase local circula em [0,1); valores de luz são contínuos na virada do ciclo e na costura −180°/+180°, dentro da precisão de ponto flutuante. No polo exato, o termo dependente de longitude/hora é zero; a inclinação fixa implica condições polares permanentes nesta aproximação.

## Separação da campanha

O módulo importa somente `LocalIllumination` como tipo e não importa domínio, bridge, save, React, PixiJS, filesystem, relógio de parede ou calendário. Não cria RAF, intervalo, estado global mutável ou chamadas generativas. Meses, recursos, políticas e saves não são argumentos nem saídas. Os três estilos podem consumir o mesmo campo sem alterar a campanha.

## Verificação

- Vitest focal: **16/16 testes passaram**. Cobrem duração, normalização e subnormais, pausa/resume, delta inválido/enorme, equivalência de avanço particionado, horários locais, longitude leste/oeste, pontos brasileiros simultaneamente de dia/noite, periodicidade, antimeridiano, virada do ciclo, transição suave, polos, antípodas e inversão local/global.
- Grade de 1.331 combinações de fase/longitude/latitude comuns, inválidas e extremas retornou máscaras finitas no intervalo e dia+noite=1. `Date.now` é substituído por uma função que lança erro durante um teste; os cálculos continuam funcionando. Chamadas intercaladas não alteram o resultado de coordenadas/fase fixas.
- ESLint dos dois arquivos: saída 0. TypeScript estrito focal com ES2023, módulos ESNext/bundler, noEmit e skipLibCheck: saída 0. O TypeScript 6 exigiu `--ignoreConfig` para uma verificação com arquivos explícitos; a chamada corrigida foi a aprovada.
- Revisão independente somente leitura não encontrou defeito concreto. Probe em memória de 100.000 pontos: erro máximo antipodal aproximadamente 4 × 10⁻¹⁵; diferença de iluminação na costura de ±10⁻⁷° abaixo de 2,35 × 10⁻⁸. Nenhum arquivo ou janela do jogo foi alterado pelo revisor.
- Não houve build, alteração de dist, QA nativo, operação de partida ou escrita de save nesta frente. Estes testes não comprovam ainda a composição visual do renderer.

## Limites e integração

É iluminação artística aproximada. Não representa astronomia, clima, estações, fusos legais ou horário atual. O renderer deve garantir continuidade espacial também na malha/shader/caches; pausa por página oculta e retomada pertencem ao chamador. Áudio, luzes urbanas e nuvens precisam consumir a iluminação local coerentemente; não estão validados por esta entrega.

As provas HTML anteriores permanecem histórico técnico e não foram aprovadas como runtime. A aprovação humana dos três bitmaps está distinguida em [estudos das camadas](thematic-map-studies-2026-10-22.md). Nenhum novo PNG ou dado de campanha foi criado nesta rodada.
