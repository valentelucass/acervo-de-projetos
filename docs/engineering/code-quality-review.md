# Auditoria de qualidade de código — Atlas of Influence

Data: 21/10/2026, America/Sao_Paulo. Responsável: chat Qualidade de código.

## Correções autorizadas — CQ-01 e CQ-06 concluídos

Após a auditoria inicial, o Central distribuiu ownership para corrigir somente CQ-01 e CQ-06. **Os dois recortes estão implementados, validados em headless e congelados para integração.** Nesta continuação foram alterados apenas `backend/src/simulation.cpp`, `backend/include/atlas/backend/world.hpp`, `database/src/save_repository.cpp`, `tests/backend_tests.cpp` e este relatório. Frontend, bridge, `map-geometry`, CMake, SQL, manifestos e documentos compartilhados não foram alterados por este chat.

**CQ-01 corrigido — `backend/src/simulation.cpp:89–109`:** a educação limita a transferência pela parcela básica e pela capacidade dos dois destinos, mantendo a divisão 50/50. Se o arredondamento da soma cruzar a tolerância já existente, somente nessa borda a maior parcela é recalculada como `1 - soma das outras duas`, com desempate estável. Isso também cobre entradas toleradas próximas de `1` cuja soma poderia atravessar uma ulp do limite. A política de `validate_world`, os custos e os efeitos sobre as balanças foram preservados; `backend/src/world.cpp` permanece intacto. O literal `1e-9` usado na reparação está comentado como o mesmo contrato do validador; centralizá-lo pode ser uma limpeza posterior, sem mudar a regra.

As regressões em `tests/backend_tests.cpp:136–199` cobrem dez distribuições aceitas: destinos saturados simétricos, capacidade quase esgotada, básico zero/pequeno, soma nos limites inferior/superior e caso usual. Também conferem custo/passo, transferência usual exata, divisão igual de uma coorte pequena e ausência de transferência para destino saturado.

**CQ-06 concluído — `backend/include/atlas/backend/world.hpp:11–16` e `database/src/save_repository.cpp:21–29,293–308,351–370`:** os perfis fixam explicitamente os valores persistidos `0..3`; o adaptador v1 contém `static_assert` para sete balanças, três grupos e os quatro valores dos perfis; offsets de bind/coluna receberam nomes locais. SQL, ordem das colunas, versão do schema e dados persistidos permanecem iguais. Nenhuma migração necessária.

**Validação executada nesta continuação:**

- Build C++20 Debug isolado com warnings altos e `-Werror`: aprovado.
- CTest headless: **3/3 aprovados** (`backend-contracts`, `database-roundtrip-and-rollback`, `headless-simulation`). Os testes de banco usam temporários próprios; nenhum save pessoal foi usado.
- Recompilação do repro manual CQ-01 contra os fontes corrigidos: **saída 0**, `Invariante preservada.` O caso original agora conserva `{1e-10, 1, 0}` em vez de exceder a capacidade técnica.
- Comparação antes/depois de 360 meses da fixture comum: tesouro, sete balanças, três proporções, ações, utilidades e motivos permaneceram **exatamente iguais** no trace hexadecimal. SHA-256 de ambos os traces: `fa0adbe3b246cbd9c696b92bc616e3c98fec6d76bd7b9d378d397b1f13866624`.
- Segunda revisão somente leitura da correção numérica: nenhum defeito encontrado.

Build próprio: `C:/Users/lucas/AppData/Local/AtlasOfInfluence/build/code-quality-headless`. Foi configurado com `ATLAS_BUILD_DESKTOP=OFF`, `BUILD_TESTING=ON`, `ATLAS_WARNINGS_AS_ERRORS=ON`, Ninja e a toolchain já preparada. Não foi usado o build compartilhado do Central. Comandos finais de validação, com o diretório `bin` da toolchain no PATH:

```powershell
$auditCmakeBin = Join-Path $env:LOCALAPPDATA 'AtlasOfInfluence/toolchains/cmake-4.4.4-windows-x86_64/bin'
$auditBuild = Join-Path $env:LOCALAPPDATA 'AtlasOfInfluence/build/code-quality-headless'
& (Join-Path $auditCmakeBin 'cmake.exe') --build $auditBuild --parallel 4
& (Join-Path $auditCmakeBin 'ctest.exe') --test-dir $auditBuild --output-on-failure
```

O log do CTest está em `Testing/Temporary/LastTest.log` desse build. O trace e o repro recompilado ficaram no `work/code-quality-fixes` do chat de qualidade, fora do checkout/build compartilhado. Não foram executados smoke, testes desktop/bridge, frontend, QA visual ou medições de desempenho nesta continuação; a integração e os full tests ficam com o Central.

| Arquivo corrigido | SHA-256, primeiros 16 caracteres |
| --- | --- |
| `backend/src/simulation.cpp` | `4e61e76fadf38fc0` |
| `backend/include/atlas/backend/world.hpp` | `6f64b1cdfb8f6d2d` |
| `database/src/save_repository.cpp` | `ece189ed03de7edc` |
| `tests/backend_tests.cpp` | `44c213790e6154e9` |

As seções seguintes preservam a evidência da auditoria inicial. Saídas negativas, linhas e hashes desse snapshot são históricos; o estado atualizado de CQ-01/CQ-06 é o registrado acima. Os demais achados continuam fora do ownership desta continuação.

## Auditoria inicial — entrega e limites

**Implementado nesta rodada:** este relatório e duas reproduções manuais exclusivas em `tests/engineering/`. Nenhum código de runtime foi corrigido, movido ou removido. CMake, manifestos, README, STATES e documentação compartilhada foram preservados. A fundação permanece sem commit; não há uma revisão Git que identifique o snapshot inteiro.

**Validado nesta rodada:** leitura dos fontes, buscas de consumidores e reproduções headless dos contratos descritos abaixo. O repro C++ de invariantes falhou como esperado; o repro JavaScript executou cinco testes, com um controle aprovado e quatro falhas que expõem as divergências atuais. Essas falhas estão fora das suítes de produto e não representam testes aprovados.

**Não validado nesta rodada:** build global, CTest, Vitest, lint, execução da janela Windows, QA visual, memória, tempo de quadro e FPS. Os resultados registrados anteriormente em STATES são históricos. Testes green não comprovam qualidade visual nem desempenho.

Foram lidos AGENTS.md, STATES.md, README.md, ADR 0006 e arquitetura relacionada. A skill graphify orientou a navegação; não havia `graphify-out/graph.json`, e nenhum grafo foi criado para ampliar esta entrega. Os achados abaixo vêm dos fontes e das reproduções, não de relações inferidas por um grafo.

Central continua responsável por `map-view.tsx`, câmera, integração e QA nativo; Desempenho está alterando `pixel-city-layer.ts`. Esses arquivos e `world-cloud-*`, `urban-ground-*`, `coastal-sample-layer` foram somente lidos. Na conferência final, `map-view.tsx`, `pixel-city-layer.ts` e `pixel-world-layer.ts` já haviam mudado; o coordenador passou a incluir `UrbanSmokeLayer`, fora do recorte desta auditoria. As linhas/hashes abaixo identificam o snapshot anterior, e recomendações envolvendo essas áreas precisam ser conferidas novamente antes de aplicação. Nenhuma mensagem cruzada é necessária para usar este relatório.

## Prioridades

P2 indica correção delimitada importante para integridade ou contrato. P3 indica manutenção, redução de duplicação ou medição antes de ampliar a solução. Não foi comprovado incidente P0/P1 nesta rodada.

| ID | Prioridade | Achado | Evidência | Próximo responsável sugerido |
| --- | --- | --- | --- | --- |
| CQ-01 | P2 | Educação pode produzir estado rejeitado pelo próprio domínio | **Corrigido; CTest e repro aprovados**, ver atualização acima | Núcleo concluído; Central integra |
| CQ-02 | P2 | Leitor geográfico aceita metadados incompatíveis e IDs duplicados | Repro JS e consumo urbano executados | Contratos geográficos, a distribuir |
| CQ-03 | P2 | Schema e decoder do bridge divergem | Repro JS + leitura do schema | Bridge C++/TS/contratos, um responsável |
| CQ-04 | P2 | Estado permitido no domínio pode ser irrepresentável no cliente após load | Rejeição TS executada; caminho C++ inspecionado | Bridge/persistência, um responsável |
| CQ-05 | P2 | Espera de comando sem prazo e proteção de vida assimétrica no hook | Transporte sem resposta reproduzido; análise do fluxo | Bridge/hook React |
| CQ-06 | P3 | Save v1 depende de ordem implícita e offsets sem guardas | **Guardas implementadas; round-trip/rollback aprovados** | Adaptador concluído; Central integra |
| CQ-07 | P3 | Água tem dois caminhos de carga e dois proprietários | Busca e inspeção | Central e responsáveis pelas camadas, depois desta rodada |
| CQ-08 | P3 | Cache de tiles e labels concentram lifetimes no efeito do mapa | Inspeção estrutural | Central, após estabilizar câmera |
| CQ-09 | P3 | Campos sem consumidores confirmados | Busca nos fontes | Apresentação/coordenação, após distribuir ownership |

## CQ-01 — entrada aceita pode gerar saída inválida na educação

**Locais:** `backend/src/world.cpp:75–82`, `backend/src/simulation.cpp:87–95`, `database/src/save_repository.cpp:264–270`.

O domínio permite erro de até `1e-9` na soma das proporções e exige cada parcela em `[0,1]`. A entrada `{1e-10, 1.0, 0.0}` passa. Educação transfere metade da parcela básica ao grupo técnico, que já está em `1.0`. A saída observada foi:

```text
Estado inicial aceito.
Acao: education
workforce_share=0
workforce_share=1.00000000005
workforce_share=5.0000000000000002e-11
FALHA DE INVARIANTE: advance_month produziu estado invalido:
Workforce shares must be finite and within [0, 1]: BRA
```

A fixture mantém somente BRA, tesouro `4` e balanças `100`, exceto estabilidade econômica e condições de vida em `0`. Educação é acessível; desenvolvimento custa `5`. O passo conclui, mas `validate_world` rejeita a saída. `save()` chama essa validação antes de escrever: a consequência sobre a possibilidade de salvar segue diretamente desse contrato; não foi gravado save neste repro. Não há evidência de ocorrência na fixture normal de quatro países.

**Correção pequena proposta:** limitar a transferência também pela capacidade restante dos dois destinos, ou adotar canonicalização explícita das proporções aceitas na entrada. Escolher uma política e preservar resultados ordinários. Apenas adicionar uma validação depois da mutação não resolve o estado já inválido. Manter uma regressão de comportamento: toda entrada aceita usada neste caso deve continuar válida depois de um passo.

**Repro entregue:** `tests/engineering/workforce-tolerance-repro.cpp`. Retorna `1` quando reproduz a violação, `0` quando a invariante é preservada e `2` se falhar ao preparar o cenário. Compilado em C++20 com warnings altos e executado sem SQLite, UI ou build compartilhado.

## CQ-02 — o guard cartográfico promete mais do que valida

**Locais:** `frontend/src/map-geometry.ts:4–14,79–84,120–129`, `frontend/src/pixel-world-geometry.ts:67–75`, `frontend/src/urban-layout.ts:97–101`.

`validProperties()` declara `MapProperties`, mas não valida os opcionais `id`, `namePt`, `countryCode` e `isCapital`. `readPlaces()` também aceita identidades duplicadas. Esses valores seguem para a identificação, ordenação, caches e composição urbana.

Em verificação manual adicional, somente em memória e separada do arquivo de cinco testes, foi executado o caminho puro: `readPlaces()` aceitou `isCapital: 'false'`, `cityPlacements()` preservou a string em `capital`, e `buildUrbanLayout()` lançou `A referência visual da cidade está inválida.` Dois pontos com a mesma identidade também passaram pelo leitor. Isso desloca a falha para o consumidor em vez de rejeitar o asset na fronteira.

**Limite importante:** os dados publicados inspecionados contêm 7.342 localidades, IDs únicos e nenhum tipo inválido nesses opcionais. O defeito está no contrato do leitor; esta auditoria não encontrou o asset distribuído quebrado.

**Correção pequena proposta:** validar os opcionais quando presentes, exigir associação de país em localidades e conferir unicidade de `id ?? code`. Manter `map-geometry.ts` independente de DOM/Pixi. Acrescentar rejeição de metadados inválidos e uma verificação do consumo completo pelas funções puras, preservando os resultados dos dados válidos.

## CQ-03 — o contrato do bridge tem definições divergentes

**Locais:** `shared/contracts/bridge.schema.json:8–12,23–45,48–61`, `frontend/src/bridge.ts:17–21,44–50,59–89,96–108`.

| Caso | Schema publicado | Decoder TypeScript atual | Verificação |
| --- | --- | --- | --- |
| Ação `not_a_contract_action` | Excluída pelo enum de cinco ações | Aceita como string | Executada |
| `snapshot.unexpected=true` | Proibido por `additionalProperties:false` | Aceito | Executada |
| uint64 `18446744073709551616` | Passa pelos limites de padrão/comprimento | Rejeitado corretamente por exceder uint64 | Regras do schema inspecionadas; decoder executado |
| População `"0"` | Permitida por `$defs/uint64` | Rejeitada | Comparação estática |
| Soma de workforce | Descrição delega ao backend | Tolerância `1e-8`; backend usa `1e-9` | Comparação estática |

A ação aberta e a política de campos adicionais podem representar tolerância deliberada, mas divergem do contrato v1 publicado. Não há evidência de ação desconhecida produzida pelo C++ atual. A aceitação de extras, isoladamente, não foi tratada como incidente de execução.

**Correção pequena proposta:** decidir a política v1 e alinhar schema, tipos e validação manual. Se o enum fechado for mantido, declarar `Decision.action` como união literal e validá-la. Registrar que uint64 exige verificação semântica do limite superior; regex/tamanho atuais não bastam. Alinhar população positiva, comprimentos e tolerâncias. Não adicionar gerador de código ou biblioteca de schema apenas para esta correção.

Antes dos repros desta auditoria, a busca por `bridge.schema` encontrou documentação, mas nenhum consumidor executável do arquivo nos testes existentes. Os testes C++ e TS verificam implementações separadas; por isso podem passar enquanto o contrato diverge. Acrescentar poucas fixtures de fronteira que cruzem serialização C++ e decode TS, e exemplos referentes às regras efetivamente declaradas no schema.

## CQ-04 — load pode trocar o mundo C++ e ser recusado só na interface

**Locais:** `backend/src/world.cpp:55–83`, `frontend/native/bridge.cpp:15–34,91–98`, `frontend/src/bridge.ts:60,78–79`, `shared/contracts/bridge.schema.json:28–29,57`, `database/src/save_repository.cpp:322–378`.

O domínio aceita qualquer quantidade não vazia de países e código/nome não vazios, sem os máximos do cliente. O cliente rejeita mais de `512` países, código com mais de `16` caracteres e nome com mais de `256`. O schema não declara esses máximos. O load valida no repositório, constrói `Simulation restored`, substitui `simulation_` e só então serializa a resposta.

O decoder foi executado com 513 países únicos e com nome de 257 caracteres: ambos foram rejeitados. A consequência do caminho C++ foi identificada por leitura, sem criar/carregar esse save completo: se um save aceito pelo domínio exceder esses limites, C++ já terá trocado o mundo quando o frontend rejeitar a resposta, mantendo na tela o snapshot anterior. Os quatro países atuais não disparam o caso.

**Correção pequena proposta:** definir limites do contrato desktop e validar representabilidade antes de substituir o estado carregado, ou remover/ampliar limites arbitrários do cliente com orçamento de payload explícito. Alinhar o schema e testar round-trip nas bordas. Evitar impor `512` ao domínio inteiro por conveniência da UI: `benchmarks/simulation-benchmark.cpp:10–20` usa legitimamente 1.000 países headless. Essa decisão pertence à fronteira desktop.

## CQ-05 — espera e descarte de respostas precisam de contrato explícito

**Locais:** `frontend/src/bridge.ts:96–108`, `frontend/src/use-native-world.ts:16–44`, `frontend/native/main.cpp:228–239,350–363`.

O cliente aguarda o transporte sem prazo. O hook mantém conexão ou `busy`/`inFlight` até a Promise terminar. Com transporte artificial `() => new Promise(() => {})`, a chamada real permaneceu pendente após 50 ms. Esse intervalo demonstra a fixture sem resposta; a ausência de prazo é confirmada pelo código. Não foi observado travamento do host nesta rodada. O timeout do smoke é exclusivo da validação nativa.

A consulta inicial tem guarda `active` no cleanup, mas `execute()` de comandos não possui guarda equivalente após `await`. Hoje App é a raiz persistente, então não há uma navegação de produto comprovada que provoque esse caso. Ainda assim, o hook tem políticas de descarte assimétricas. A espera sem prazo recebe P2; essa guarda de desmontagem, isoladamente, é manutenção P3.

**Correção pequena proposta:** prazo de espera na borda TS, estado de resultado desconhecido e guarda de vida do hook. Depois de expirar, não apresentar falha como garantia de rollback. Um comando C++ já enviado pode ter sido aplicado: não repetir `advance_month` automaticamente e não liberar novos comandos mutáveis sem reconciliar o snapshot ou o estado do transporte. `AbortController` no fetch e abandono de uma Promise do bridge têm semânticas diferentes. Não implementar cancelamento transacional ou fila multithread nesta rodada.

## CQ-06 — formato persistido v1 depende de ordens e números implícitos

**Locais:** `backend/include/atlas/backend/world.hpp:11–25`, `database/migrations/001_initial.sql:13–25`, `database/src/save_repository.cpp:191–195,278–295,341–352`.

`CountryProfile` tem valores implícitos gravados diretamente por cast. Reordenar o enum pode reinterpretar saves v1. O SQL fixa sete balanças e três grupos, mas os loops seguem contagens do domínio com offsets rígidos (`14` no bind de grupos e `12` no select). Acrescentar uma balança sem migrar o schema pode sobrepor bindings antes de falhar ou gravar valores incompatíveis.

É risco de evolução confirmado na estrutura, sem save atual comprovadamente corrompido. **Refactor pequeno:** explicitar os valores persistidos dos perfis; adicionar `static_assert(balance_count == 7)` e `static_assert(workforce_group_count == 3)` no adaptador v1; nomear seus offsets. Alterações de contagens/semântica devem exigir migração explícita. Não há necessidade de ORM ou serializador genérico.

## CQ-07 — carregamento da água está duplicado

**Locais:** `frontend/src/coastal-sample-layer.ts:243–258,497–505` e `frontend/src/urban-ground-layer.ts:521–537`.

As duas camadas carregam `art/ocean-water-v1.png`, decodificam seu próprio bitmap, criam sua própria textura e descartam separadamente. Após visitar as duas modalidades, os recursos podem coexistir até desmontar o mapa. Isso confirma duplicação de trabalho e ownership; não quantifica memória ou tempo de GPU.

**Refactor pequeno, posterior à distribuição de arquivos:** um coordenador possuir o recurso da água e emprestá-lo às duas camadas, seguindo o padrão do atlas. Consumidores destroem sprites e suas texturas geradas; o proprietário libera a fonte e o bitmap uma vez. Preservar PNG, repetição espelhada, sampling, escalas e fallback de cada composição. Conferir compatibilidade das opções da fonte antes de compartilhar. Não criar um gerenciador genérico de assets.

## CQ-08 — recortes pequenos no efeito do mapa

**Locais no snapshot lido:** `frontend/src/map-view.tsx:95–658`, especialmente fila/cache de tiles `274–327` e labels `399–462`.

O efeito compõe Application, câmera/input, carregamento, fila de tiles, cache regional, geometria, seleção, labels e diagnósticos. O problema de manutenção é a quantidade de vidas úteis acopladas à mesma closure. A quantidade de linhas, sozinha, não comprova defeito nem custo de execução.

Depois da câmera estabilizar, dois recortes independentes podem reduzir esse acoplamento: encapsular a fila/cache de terreno com seu próprio descarte e extrair primeiro a escolha/colisão de labels como função pura. Preservar os dois carregamentos simultâneos, orçamento de tiles, cache regional de dois países, prioridades, hit bounds e limites de textos. Central continua dono da composição, Application e câmera. Não mover tudo para uma engine, ECS, barramento global ou infraestrutura nova.

## CQ-09 — oportunidades de remover código morto confirmadas por busca

| Elemento | Evidência | Ação pequena recomendada |
| --- | --- | --- |
| `countryPresentation.short` e `.color` | Definições em `frontend/src/country-presentation.ts:1–5`; fallback em `frontend/src/app.tsx:71–73`. Busca por leituras `.short`, `.color`, acessos por colchetes e pelo nome dos campos em `frontend/src` não encontrou consumidor | Remover campos e valores redundantes, mantendo `.name` e `.css` e as cores atuais |
| `PixelWorldView.width` e `.height` | Declaração em `frontend/src/pixel-world-layer.ts:11`, fornecidos em `frontend/src/map-view.tsx:494`; sem leitura por `view.width`/`view.height` nos consumidores | Remover parâmetros depois que o Central liberar o contrato do mapa |
| `<functional>` | `tests/database_tests.cpp:8`; sem uso de componentes desse header por busca | Limpeza trivial, opcional |

Nada foi apagado. Não classificar assets ou módulos inteiros como mortos por não aparecerem no fluxo mais recente: `mountain` é usado na costa (`coastal-sample-layer.ts:395`); `UrbanLayout.origin`, `districts`, `units` e `artistic` possuem consumidores ou contratos/testes semânticos. `tools/prepare-terrain.py` está explicitamente preservado como histórico em `docs/assets/terrain.md:21`. A fixture `preview.ts` e `make_demo_world()` têm valores duplicados por finalidade: prévia visual desconectada e domínio nativo. Um teste de consistência é mais apropriado que fazê-las depender de um serviço ou simulação JS.

## Ownership/RAII e limites que devem ser preservados

| Área | Evidência atual | Recomendação |
| --- | --- | --- |
| Domínio | `backend/` não inclui SQLite, filesystem, WebView ou relógio de parede. `simulation.cpp:127–143` prepara alocações antes de mutar | Preservar biblioteca headless e passo explícito; corrigir CQ-01 localmente |
| SQLite | `save_repository.cpp:21–38` usa `unique_ptr` com deleters; transação `50–74` faz rollback; ponteiros emprestados documentados em `72,172`; validação em `268,376` | Não trocar wrappers pequenos por ponteiros proprietários crus ou abstrações genéricas |
| Host | `main.cpp:36–49,116–123,189–209` possui COM strings/interfaces, janela e registro de callbacks com descarte explícito | Manter ordem de vida. Ponteiro emprestado não é vazamento por ser cru; `new` envolto imediatamente em `ComOwner` respeita ownership |
| Imagens do mapa | `map-view.tsx:157–164` confere sinal/disposed depois do decode e fecha bitmap obsoleto; `pixel-world-layer.ts:81–84` também trata decode tardio | `createImageBitmap` já iniciado não é abortável; rejeitar publicação e fechar o resultado continua necessário |
| Atlas | `pixel-world-layer.ts:117–124` destrói consumidores, subtexturas com `destroy(false)`, fonte e bitmap. Consumidores usam `texture:false, textureSource:false` | Recursos emprestados não devem ser destruídos por camadas consumidoras |
| Mapa | `map-view.tsx:280–363,649–658` cancela requisições, trata descarte, remove eventos/observer/RAF e libera camadas | Qualquer extração precisa preservar esse protocolo e respostas tardias |
| Tempo visual | `pixel-world-layer.ts:102–121` pausa com página oculta/movimento reduzido e remove listeners; `visualDelta` limita saltos | Manter fora do estado React por quadro e fora do relógio da simulação |

Não foi identificado vazamento atual demonstrado no recorte SQLite/COM/atlas. Isso é resultado da inspeção, não teste de heap/VRAM, stress de montagem ou garantia de ausência de vazamentos.

## Responsabilidades recomendadas por módulo

| Módulo | Responsabilidade e fronteira |
| --- | --- |
| `backend/world` | Estado/invariantes do domínio e fixture sintética; sem persistência ou apresentação |
| `backend/simulation` | Passo explícito, utilidade, custos e transições que preservam invariantes |
| `database/save_repository` | Formato v1, migrações, serialização e transação; sem regras de governo |
| `frontend/native/main.cpp` | Janela, origem local, WebView2 e composição |
| `frontend/native/bridge.cpp` | Envelope/whitelist, orquestração de comandos e serialização; validar representabilidade desktop antes do commit de load |
| `shared/contracts/bridge.schema.json` | Especificação fiel das mensagens e limites interoperáveis |
| `bridge.ts` | Transporte, validação e semântica da espera; sem simulação alternativa |
| `use-native-world.ts` | Estado React, exclusão de comandos, descarte de respostas e avisos |
| `app.tsx` / `country-presentation.ts` | HUD contextual, seleção/painel e textos/cores de apresentação |
| `map-geometry.ts` | Leitura/validação geográfica, projeção, preparação e índice de seleção; sem DOM/Pixi |
| `pixel-world-geometry.ts` | Contrato do atlas, seleção determinística de localidades e parâmetros visuais |
| `urban-layout.ts` | Composição artística pura; sem população/economia inferida |
| `pixel-city-layer.ts` | LOD, culling e sprites de layouts, com atlas emprestado; área do Desempenho nesta rodada |
| `world-cloud-*` | Posições/identidades atmosféricas e pool próprio, sem meteorologia econômica |
| `urban-ground-*` | Chunks de terreno local e descarte de texturas geradas |
| `coastal-sample-layer.ts` | Cena costeira especial e sua composição ilustrativa |
| `pixel-world-layer.ts` | Coordenar atlas, cidades e tempo visual atmosférico |
| `map-view.tsx` | Composição da cena/câmera/input e fronteira React/Pixi; delegar apenas caches delimitados |
| `tools/` | Autoria/preparo/validação de assets, sem entrar no runtime da partida |

## Duplicações e riscos que não justificam refactor imediato

- Os pequenos guards `record()` aparecem em módulos puros com contratos distintos. Compartilhá-los por estética criaria acoplamento sem resolver CQ-02/CQ-03; corrigir a validação de cada fronteira primeiro.
- Strings de ações, sete balanças e três grupos se repetem no domínio, save, bridge e apresentação. Essa repetição cruza formatos/versionamento; não deve virar uma importação de runtime entre C++ e JS. Guardas de formato e fixtures cruzadas resolvem o problema atual com menos infraestrutura.
- `main.cpp:228–239` executa `dispatch` na thread da janela; save/load são síncronos, e SQLite espera até 3.000 ms em contenção (`save_repository.cpp:248`). É limite já registrado em STATES. Medir com save maior/contendido antes de criar executor ou thread; não foi medida uma pausa de três segundos.
- `benchmarks/simulation-benchmark.cpp:10–29` replica tesouro inicial `36`, avança 120 meses e não repõe receita. Após gastar, predominam esperas. Seu rótulo já restringe a fixture à IA por utilidade; contar decisões financiadas/esperas ajudaria a interpretar a medição. Não representa uma campanha econômica completa nem desempenho do mapa.

## Reprodução e evidência rastreável

Executar os repros a partir da raiz real do projeto. Não chamam o build global nem abrem a janela nativa.

```powershell
node --test tests/engineering/boundary-contracts-repro.test.mjs
```

Resultado desta rodada: **5 testes, 1 aprovado, 4 falhas, saída 1**. O controle confirma snapshot de prévia e 7.342 localidades aceitos. As quatro falhas expõem ação fora do enum, campo extra no snapshot, capital textual e identidade duplicada. A política posterior pode corrigir schema ou decoder nos dois primeiros casos. A transpilação usa o TypeScript já instalado em `frontend/node_modules`, somente em memória. Nenhuma instalação, alteração do lockfile ou regravação dos assets. Os probes de 513 países, nome de 257 caracteres, overflow uint64 e transporte pendente foram verificações adicionais em memória; não fazem parte desse arquivo de cinco testes.

Compilação C++ isolada, em PowerShell, assumindo a toolchain local já preparada:

```powershell
$auditCompilerBin = Join-Path $env:LOCALAPPDATA 'AtlasOfInfluence/toolchains/llvm-mingw-20261020-ucrt-x86_64/bin'
$auditDirectory = Join-Path $env:TEMP ('atlas-code-quality-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $auditDirectory | Out-Null
$auditExecutable = Join-Path $auditDirectory 'workforce-tolerance-repro.exe'
& (Join-Path $auditCompilerBin 'clang++.exe') -std=c++20 -Wall -Wextra -Wpedantic -Wconversion -Wshadow -Werror -I backend/include backend/src/world.cpp backend/src/simulation.cpp tests/engineering/workforce-tolerance-repro.cpp -o $auditExecutable
if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar o repro.' }
$env:PATH = $auditCompilerBin + [IO.Path]::PathSeparator + $env:PATH
& $auditExecutable
```

Resultado desta rodada: compilação aprovada; execução **saída 1** com a violação descrita em CQ-01. O diretório temporário é exclusivo; nenhum save pessoal é usado. O binário efetivamente executado na auditoria ficou no `work/backend-audit` do chat de qualidade, fora do checkout e do build compartilhado. Um primeiro lançamento sem o diretório de DLLs da toolchain não produziu saída útil; a execução válida foi repetida com esse diretório no PATH.

Linhas são referências do snapshot de 21/10/2026 e podem deslocar durante a integração. Prefixos SHA-256 dos fontes centrais examinados:

| Arquivo | SHA-256, primeiros 16 caracteres |
| --- | --- |
| `backend/src/world.cpp` | `ae7d77adfd122d54` |
| `backend/src/simulation.cpp` | `6ed4834462329e79` |
| `database/src/save_repository.cpp` | `341f1fa35dbca2dd` |
| `frontend/src/bridge.ts` | `f4b51ebdb33611bb` |
| `frontend/src/map-geometry.ts` | `c7e791b7ca6ff062` |
| `frontend/src/pixel-world-layer.ts` | `a39c50879e565085` |
| `frontend/src/map-view.tsx` | `9407ca3126b036e7` |
| `frontend/src/pixel-city-layer.ts` | `9d2feaa01351b817` |

## Sequência atualizada ao Central

1. Integrar CQ-01/CQ-06 já concluídos e congelados, com a evidência headless acima. CQ-02 permanece com a área de contratos geográficos; não foi alterado nesta continuação.
2. Dar CQ-03/CQ-04/CQ-05 a um único responsável pelo contrato bridge C++/TS. Resolver política de limites e resultado desconhecido antes de adicionar concorrência.
3. Preservar as guardas v1 de CQ-06 ao ampliar perfis, balanças ou grupos; mudanças de formato continuam exigindo migração explícita.
4. Após a integração de câmera/cidades, autorizar separadamente CQ-09 e, se trouxerem benefício de manutenção, CQ-07/CQ-08. Não misturar limpeza com revisão artística.
5. Migrar as reproduções pertinentes para as suítes de produto depois das correções, sem transformar defeitos esperados em asserts green. Executar os checks exigidos por AGENTS; reservar smoke/QA nativo ao Central. Somente registrar como validado aquilo efetivamente executado nessa revisão.

**Pendências:** CQ-01 e CQ-06 estão concluídos neste chat; integração e full tests pertencem ao Central. Os demais refactors/correções deste relatório permanecem propostos ou com seus responsáveis distribuídos, sem alteração por este chat. Trabalho destes dois recortes congelado.
