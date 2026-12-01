# Ações de governo do jogador — implementação e evidência

Data: 21/10/2026, America/Sao_Paulo. Área: Qualidade do código / domínio e bridge.
Projeto: `C:/Users/lucas/OneDrive/Documentos/projetos/atlas-of-influence`.

## Estado da entrega

**Implementado e congelado para integração:** quatro políticas executáveis no C++ autoritativo, opções com custo/disponibilidade/motivo no snapshot, comando tipado com proteção contra mês obsoleto, atribuição de decisões ao jogador/IA e testes de domínio, bridge e compatibilidade de saves.

**Validado nesta rodada:** build Debug C++20 isolado com warnings altos e `-Werror`; CTest **4/4**; Vitest do cliente **61/61**; verificação TypeScript e lint dos arquivos alvo; cinco respostas JSON reais do C++ aceitas pelo decoder TS; comparação de 360 meses da IA automática com o trace anterior, sem diferença nos campos conferidos.

**Ainda depende do Central:** integração visual da barra/menus, build desktop completo, smoke e jornada de clique → política → salvar/reabrir no host Windows. Nenhuma janela nativa foi executada nesta rodada. Estes testes não comprovam qualidade visual, FPS ou uma campanha econômica completa.

O contrato foi combinado cedo com **Atlas of Influence | Central**, responsável por `app.tsx`, estilos e `use-native-world.ts`. Este chat alterou somente:

- `backend/include/atlas/backend/simulation.hpp`, `backend/src/simulation.cpp` e `tests/backend_tests.cpp`;
- `frontend/native/bridge.cpp` e `frontend/native/bridge-tests.cpp`;
- `frontend/src/bridge.ts`, `frontend/src/bridge.test.ts` e `frontend/src/preview.ts`;
- `shared/contracts/bridge.schema.json` e este relatório.

`bridge.hpp` continua com a mesma API pública. Não foram alterados por este chat `WorldState`, adaptador/SQL de saves, CMake do repositório, host/main/recursos, app/hook/estilos, mapas, terreno, catálogo/bandeiras, nuvens, README ou STATES. Os arquivos permanecem locais, sem commit/publicação nesta entrega.

## Recorte jogável e tempo

**Aplicar uma política avança exatamente um mês para o mundo inteiro.** Nesse passo, o país escolhido executa a ordem do jogador, em substituição à sua escolha automática. Os demais países continuam com a IA existente, uma decisão por país. Não há uma segunda cobrança/ação de IA sobre o país escolhido no mesmo passo.

A UI deve comunicar esse custo temporal: **Aplicar e avançar mês**. `advance_month` permanece disponível e mantém o comportamento automático anterior para todos. Cada pedido é uma decisão de um mês; não foi implementada uma prioridade permanente ou um governo do jogador persistente.

As quatro políticas usam os candidatos, custos e efeitos já existentes. Não foram criadas receitas, novos indicadores, diplomacia, construções, população ou países simulados. Somente Brasil, Estados Unidos, Canadá e Cuba possuem estado no cenário atual; um código geográfico como `FRA` é recusado pelo domínio. As regras continuam gerais para o estado fornecido ao núcleo, sem acrescentar fixtures inventadas ao catálogo.

| Política | Custo sintético | Efeito do programa mensal, sujeito aos limites |
| --- | --- | --- |
| `education` | 4 u. | Até 0,002 da parcela básica, metade para técnica e metade para superior; estabilidade econômica +0,3 e condições de vida +0,4 |
| `health` | 3 u. | Saúde coletiva +1,0 e condições de vida +0,2 |
| `fiscal_stabilization` | 2 u. | Sustentabilidade fiscal +1,2 |
| `development` | 5 u. | Estabilidade econômica +0,7 e condições de vida +0,5 |

As balanças param em 100. Educação mantém os limites da capacidade dos dois destinos e a correção numérica de CQ-01. A transferência máxima de 0,002 corresponde a **0,2 ponto percentual** da força de trabalho básica, dividido entre dois destinos. Representa a coorte de um programa em andamento; não constrói uma universidade nem forma uma população inteira instantaneamente.

Uma política fica indisponível se faltar tesouro, se não puder melhorar nenhum dos seus alvos ou se o mês tiver atingido o limite uint64. Se houver efeito parcial, pode ser aplicada: saúde coletiva em 100, por exemplo, ainda admite saúde se as condições de vida estiverem abaixo de 100. A política fiscal não pode ser cobrada se a sustentabilidade fiscal já estiver em 100, mesmo que a estabilidade econômica esteja baixa.

O orçamento continua finito. Ainda não há modelo de receitas/produção que sustente uma campanha longa; a entrega permite escolhas reais dentro da fundação existente.

## Contrato para a UI

Comando novo, com envelope v1 preservado:

```json
{
  "apiVersion": 1,
  "command": "apply_policy",
  "countryCode": "BRA",
  "policy": "education",
  "expectedMonth": "0"
}
```

`expectedMonth` é o `snapshot.month` exibido pela UI, como string decimal uint64 canônica. Antes de qualquer mutação, o domínio exige que esse mês seja igual ao mês atual. Repetir o pedido acima depois de avançar ao mês 1 é recusado sem gastar recursos, mudar países, avançar o calendário ou trocar as últimas decisões. Isso protege contra uma retentativa/clique com snapshot antigo; não é um sistema geral de IDs de requisição.

O C++ aceita somente os cinco campos previstos. O cliente não envia custo, efeitos, snapshot substituto ou caminho de save. Nomes de políticas desconhecidas, mês numérico/não canônico/overflow, chaves extras e payload inválido são rejeitados. Os limites anteriores de 64 KiB e profundidade de JSON continuam ativos.

No TypeScript:

```ts
type PolicyAction = 'education' | 'health' | 'fiscal_stabilization' | 'development';
interface PolicyCommand {
  command: 'apply_policy';
  countryCode: string;
  policy: PolicyAction;
  expectedMonth: string;
}
type CommandInput = CommandName | PolicyCommand;

// O hook do Central pode encaminhar o objeto diretamente, sem calcular efeitos.
await client.execute({
  command: 'apply_policy', countryCode: country.code,
  policy: option.policy, expectedMonth: snapshot.month,
});
```

`CommandName` conserva `get_snapshot | advance_month | save | load`. `createNativeClient.execute(CommandInput)` valida o pedido e monta o envelope, mantendo o retorno `Promise<Snapshot>`.

Cada país do snapshot conectado recebe quatro opções:

```ts
interface PolicyOption {
  policy: PolicyAction;
  cost: number;
  available: boolean;
  reason: string;
  description: string;
}
// Country.policyOptions?: PolicyOption[]
```

Os custos, a disponibilidade, os motivos e a descrição dos efeitos vêm do C++. A UI não deve recalculá-los. Deve impedir envio se estiver desconectada, ocupada, sem país simulado, sem opções fornecidas pelo host ou com `available:false`. Esses bloqueios melhoram a apresentação; o domínio continua responsável pela rejeição autoritativa.

As decisões retornadas acrescentam `source:'ai'|'player'` e `cost:number`, além de `countryCode`, `action`, `reason` e `utility`. O registro escolhido recebe motivo em português, por exemplo `Escolha do jogador: investir na qualificação da força de trabalho.` A utilidade continua sendo a pontuação demonstrativa da ação no estado inicial do turno, não uma avaliação factual do governo.

Sucesso: `{ok:true,snapshot}`. Falha: `{ok:false,error}`. O cliente propaga o motivo nativo sem inventar um resultado ou executar uma política alternativa. Exemplos de erros do domínio:

- `O mês da campanha mudou. Atualize as opções antes de aplicar a política.`
- `Recursos insuficientes no tesouro para esta política.`
- `Este território não participa da simulação da campanha.`
- `A sustentabilidade fiscal já está no limite.`

## Compatibilidade e persistência

As opções e os metadados de decisão são **derivados/transitórios**, sem campo novo em `WorldState`. O save continua v1 com o mesmo SQL, colunas, ordem, enums e dados. Os efeitos já cabem em tesouro, balanças, proporções e mês existentes; nenhuma migração, reset ou sobrescrita de save pessoal foi necessária.

O teste fecha a conexão, cria outro bridge, carrega um save temporário e confere os países/opções e o mês após cada uma das quatro políticas. O mês restaurado mantém a proteção contra um pedido antigo. Últimas decisões continuam sendo limpas no load, como antes; não foi prometido histórico persistido das ordens do jogador.

O novo leitor TS aceita snapshots v1 antigos **sem** `policyOptions`, `source` ou `cost`. Na ausência de opções, a aplicação de políticas deve ficar indisponível. Quando presentes, o decoder exige quatro políticas conhecidas e distintas, custos finitos/não negativos, disponibilidade booleana e textos válidos. O schema documenta a extensão e fecha as formas de requisição. Esta prova é do novo leitor aceitando snapshots antigos; não é garantia de compatibilidade com todo consumidor externo que valide o schema antigo fechado.

Na prévia desconectada, as quatro opções são exemplos estáticos e ficam desabilitadas com aviso para abrir o aplicativo nativo. Não há cálculo de elegibilidade ou mutação de estado em JavaScript. Um snapshot conectado substitui essa fixture pelas opções reais.

## Exemplo executado: Brasil, mês 0 → 1

Cada linha abaixo veio de um bridge novo com o cenário padrão, aplicando uma única política. Não são ações acumuladas. As respostas JSON reais também passaram pelo decoder TypeScript.

| Política | Tesouro após a ordem | Alterações observadas no Brasil |
| --- | --- | --- |
| Educação | 36 → 32 | Economia 55 → 55,3; condições de vida 52 → 52,4; qualificação `[0.60,0.25,0.15]` → `[0.598,0.251,0.151]` |
| Saúde | 36 → 33 | Saúde 58 → 59; condições de vida 52 → 52,2 |
| Fiscal | 36 → 34 | Sustentabilidade fiscal 48 → 49,2 |
| Desenvolvimento | 36 → 31 | Economia 55 → 55,7; condições de vida 52 → 52,5 |

Todos chegaram ao mês `"1"`, com quatro decisões: uma `player` e três `ai`. Os estados dos outros três países foram idênticos ao controle que avançou automaticamente. O cenário permaneceu com quatro países; a população não foi alterada por essas políticas.

## Testes e evidências executadas

### C++ headless, sem host gráfico

Build exclusivo em `C:/Users/lucas/AppData/Local/AtlasOfInfluence/build/player-policy-headless`, C++20 Debug, warnings altos e `-Werror`. Uma composição de teste em `work/player-policy-tests` deste chat inclui os alvos reais backend/database e compila `frontend/native/bridge.cpp`/`bridge-tests.cpp`, reutilizando os headers JSON já pinados no cache. Não modifica CMake do repositório e não compila/abre o host WebView2.

```powershell
$policyCmakeBin = Join-Path $env:LOCALAPPDATA 'AtlasOfInfluence/toolchains/cmake-4.4.4-windows-x86_64/bin'
$policyBuild = Join-Path $env:LOCALAPPDATA 'AtlasOfInfluence/build/player-policy-headless'
& (Join-Path $policyCmakeBin 'cmake.exe') --build $policyBuild --parallel 4
& (Join-Path $policyCmakeBin 'ctest.exe') --test-dir $policyBuild --output-on-failure
```

Com a toolchain no PATH: **4/4 aprovados**:

1. `player-policy-native-bridge`: opções no snapshot, quatro políticas/custos, exatamente um mês, uma atribuição ao jogador, outros países por IA, proteção contra repetição, país geográfico, sem orçamento, sem efeito, calendário final, pedidos malformados, save/reabertura e preservação de uint64.
2. `backend-contracts`: regras anteriores/CQ-01 e novas regressões de políticas, seleção de país fora do primeiro índice, limite exato de orçamento/`nextafter`, efeito parcial, opções coerentes com execução, rejeições atômicas e sequência determinística.
3. `database-roundtrip-and-rollback`: round-trip, Unicode/uint64, rollback real e rejeição de formatos incompatíveis existentes.
4. `headless-simulation`: 120 meses da simulação automática.

O log está em `Testing/Temporary/LastTest.log` desse build. Somente diretórios temporários de teste foram usados para bancos; saves ativos permaneceram intocados.

### Cliente TS e passagem real C++ → TS

```powershell
npm.cmd --prefix frontend run test -- --run src/bridge.test.ts
```

**61/61 aprovados**, incluindo snapshots antigos, opções distintas/custos/tipos/motivos, metadados de decisão, payload exato, rejeição antes de transportar pedido inválido, desconexão e erro nativo preservado.

Na pasta `frontend`, também passaram:

```powershell
node node_modules/typescript/bin/tsc --ignoreConfig --noEmit --target ES2023 --module ESNext --moduleResolution Bundler --strict --skipLibCheck --types vite/client,node src/bridge.ts src/bridge.test.ts src/preview.ts
node node_modules/eslint/bin/eslint.js src/bridge.ts src/bridge.test.ts src/preview.ts
```

O exportador headless auxiliar executou o **CommandBridge real** e gerou cinco respostas: snapshot inicial e um resultado por política. `verify-native-fixtures.mjs` transpilou o `bridge.ts` real somente em memória e verificou **5/5 respostas aceitas por `decodeSnapshot`**, além de **4/4 pedidos tipados preservados** pelo cliente. Portanto, a prova vai além de comparar dois conjuntos de fixtures escritos à mão. Não testa a entrega de mensagens pelo WebView2.

Arquivos auxiliares ficaram em `C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-qualidade-codigo/work/player-policy-tests`: `CMakeLists.txt`, `policy-fixture-export.cpp`, `native-policy-fixtures.json`, `verify-native-fixtures.mjs` e trace automático. Não fazem parte do runtime. O JSON do schema foi parseado; não havia validador draft 2020 local e nenhum foi instalado, portanto não há alegação de validação integral por uma biblioteca de JSON Schema.

### Preservação do cenário automático

O trace atual de 360 meses foi comparado ao trace anterior da auditoria, em representação hexadecimal de doubles, para tesouro, sete balanças, três proporções, ações, utilidades e motivos. Resultado: **arquivos idênticos**, SHA-256:

```text
fa0adbe3b246cbd9c696b92bc616e3c98fec6d76bd7b9d378d397b1f13866624
```

Isso verifica a fixture e o ambiente desta rodada; não estabelece determinismo bit a bit entre plataformas. O passo continua independente de FPS/relógio de parede, sem RNG ou novas threads.

## Referências do código e freeze

| Área | Referência |
| --- | --- |
| API de políticas/resultados | `backend/include/atlas/backend/simulation.hpp:12–46` |
| Candidatos, efeitos e preparo/commit mensal comum | `backend/src/simulation.cpp:60–263` |
| Consulta de opções e aplicação validada | `backend/src/simulation.cpp:284–319` |
| Regressões de domínio | `tests/backend_tests.cpp:244–545` |
| Serialização, payload e dispatch | `frontend/native/bridge.cpp:17–133` |
| Integração bridge/persistência de políticas | `frontend/native/bridge-tests.cpp:51–158` |
| Tipos, decoder e cliente | `frontend/src/bridge.ts:3–44,81–170` |
| Schema e fixtures | `shared/contracts/bridge.schema.json`, `frontend/src/preview.ts` |

Prefixos SHA-256 do freeze:

| Arquivo | Primeiros 16 caracteres |
| --- | --- |
| `backend/src/simulation.cpp` | `c756d75c460d26df` |
| `backend/include/atlas/backend/simulation.hpp` | `1b4f9529f5107073` |
| `tests/backend_tests.cpp` | `004548384a720feb` |
| `frontend/native/bridge.cpp` | `c3988afbcbc284f7` |
| `frontend/native/bridge-tests.cpp` | `7cf74b9bd402a937` |
| `frontend/src/bridge.ts` | `39214ae2651c46ec` |
| `frontend/src/bridge.test.ts` | `d0656c7fabe11cc5` |
| `frontend/src/preview.ts` | `62c7f983211b869e` |
| `shared/contracts/bridge.schema.json` | `3d23019909b4968d` |

Revisões auxiliares somente de leitura não encontraram defeito acionável em atomicidade do domínio, lifetime das referências, custos/IA, validação do payload ou compatibilidade das extensões opcionais. A integração visual e os checks completos do produto pertencem ao Central; este recorte está concluído e congelado.
