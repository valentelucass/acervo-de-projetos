# Reparo do inicializador entre Codex e PowerShell externo

22/10/2026, America/Sao_Paulo. Pedido direto de Lucas após envio do log completo.

## Falha e causa confirmada

O log enviado passa pelo preparo/verificação de assets e pelo build TypeScript/Vite. A falha seguinte é `CommandNotFoundException` em `common.ps1`, ao invocar o CMake em `C:/Users/lucas/AppData/Local/AtlasOfInfluence/toolchains/cmake-4.4.4-windows-x86_64/bin/cmake.exe`.

Dentro do Codex, esse caminho lógico existe e executa CMake 4.4.4. A consulta Win32 `GetFinalPathNameByHandleW` mostrou que CMake, LLVM, Ninja e o executável do jogo estão fisicamente em `C:/Users/lucas/AppData/Local/Packages/OpenAI.Codex_2p2nqsd0c76g0/LocalCache/Local/AtlasOfInfluence/`. A configuração antiga gravava os caminhos lógicos da visão virtualizada do aplicativo. `Resolve-Path` e `FileInfo.FullName` mantinham esses caminhos lógicos.

Isso explica a diferença entre a abertura validada dentro do Codex e a falha no terminal externo. Além disso, `common.ps1` só verificava a existência do JSON: uma instalação incompleta ou configuração antiga não acionava recuperação. Não houve evidência de remoção do CMake.

## Correção

- `toolchain.ps1` reúne as versões/hashes já fixados, os arquivos necessários de cada pacote e a resolução física por identificador Win32. Fecha os handles, trata erros e preserva caminhos UNC.
- `common.ps1` lê JSON em UTF-8, valida caminhos/arquivos antes do frontend, confere também a árvore física e aciona bootstrap uma vez se a instalação estiver incompleta. Migra instalações saudáveis sem baixar/reextrair ferramentas. Persiste ferramentas e `buildRoot` físicos.
- `bootstrap.ps1` instala e publica caminhos físicos; verifica CTest, ambos os compiladores, as duas DLLs do runtime e o conteúdo do marcador. Marcador vazio ou divergente é inválido. Downloads continuam pinados por SHA-256.
- `build.ps1` fixa o Ninja físico e renova o cache principal quando o diretório mudou. Os subbuilds de dependências usam `dependencies` dentro do build físico. Os antigos `_deps` foram preservados: só `--fresh` não bastava, pois mantinha um subbuild SQLite com referência ao diretório lógico. Essa falha adicional foi reproduzida na primeira tentativa de build externo e corrigida antes da entrega.
- `scripts/test.ps1` inclui as regressões de inicialização.

`LOCALAPPDATA` não foi alterado. Não houve mudança em simulação, host, interface, formato de saves, PATH global ou registro.

## Validação

1. Treze verificações de inicialização passaram tanto no PowerShell 7 quanto no Windows PowerShell 5.1. Cobrem JSON ausente/malformado, tipo inválido, CMake/CTest ausentes, instalação saudável sem extração, marcador vazio/incorreto/correto, diretório inexistente, espaços/Unicode e reparo que falha. Usam projeto isolado e bootstrap substituto, preservados em `work/toolchain-startup-*`.
2. Build desktop e smoke pelo `scripts/run.ps1 -Smoke`: saída 0, após migração do cache principal.
3. **Processo externo ao pacote**, iniciado pelo Windows/WMI no mesmo usuário: `GetCurrentPackageFullName` retornou **15700**, sem identidade de pacote. O caminho lógico original do CMake retornou `Test-Path=false`; o físico salvo retornou `true`. O `.bat -NoBuild -Smoke` saiu 0. O `.bat -Smoke`, incluindo preparo de assets, frontend, CMake e build, saiu **0 às 13:47:17**, depois do reparo dos subbuilds. Logs/resultados em `work/launcher-unpackaged*`; a primeira tentativa com erro foi preservada com sufixo `before-dependency-repair`.
4. CTest no build físico atual: **5/5**, saída 0. Os 223 testes de UI e lint continuam sendo a evidência do checkpoint integrado anterior; não foram repetidos por esta alteração exclusiva do inicializador.
5. Dist regenerado em **22/10 às 13:47:01**. Index SHA-256 permanece `6c0fac446177b77dfaf65da15335fd4c5e429cff395e76b7ba5dda2276e8d443`; bundle `map-view-2VZwaFsb.js`.
6. Save existente observado antes/depois dos testes mantém SHA-256 `20e057733845c79655fb7cb2262f05dd9d2851b2937f7557a8b04c7509275d59`. Smoke desabilita persistência de campanha.
7. Abertura normal externa por `scripts/run.ps1 -NoBuild` às **13:50:30**: processo 23948, janela 592270, título `Atlas of Influence`, `Responding=true`, caminho físico do executável confirmado. Mantida aberta. Não foram aplicadas políticas, comandos de simulação ou ações de salvar/carregar; não foi realizado novo QA visual do mapa nesta rodada.

## Limites

O smoke confirma documento local, WebView2 e ida/volta JavaScript/C++; não substitui QA visual completo. O executável isolado continua dependente do ambiente preparado pelo inicializador. O fluxo de download novo e duas instalações simultâneas não foram exercitados nesta rodada. Não houve alteração para distribuição em outro computador.

Este reparo trata o erro de CMake documentado no novo log. A investigação anterior sem mensagem original continua histórica em [launch-error-revision.md](launch-error-revision.md).

## Segunda abertura — executável em uso

O segundo log enviado pelo usuário passa pela configuração CMake e falha no linker: `failed to write output 'bin/atlas_desktop.exe': Permission denied`. O processo 23948, deixado aberto na entrega anterior, continuava usando exatamente esse executável. A validação anterior não cobria repetir a abertura normal com essa instância aberta: `run.ps1` compilava novamente e podia tentar sobrescrever o EXE em uso. A conclusão anterior de reparo não abrangia esse caso.

`desktop-process.ps1` agora encontra instâncias pelo caminho completo do EXE. Na abertura normal ou com `-NoBuild`, `run.ps1` reutiliza a janela existente e retorna antes de build/assets. `-Rebuild`, smoke que requer compilação e `build.ps1` desktop direto verificam o alvo em uso antes de preparar o frontend. O aviso pede salvar/fechar a partida; nenhum processo pessoal é encerrado. Headless e outra instalação não são bloqueados por uma janela em caminho diferente.

A ativação confere `Refresh`/`HasExited` antes e depois. Se a referência morreu, a abertura prossegue. Um processo vivo ainda sem janela tem até cinco segundos para disponibilizá-la; ao esgotar o prazo, há mensagem explícita, sem falso sucesso de reutilização ou tentativa de sobrescrever o EXE. `-NoBuild -Smoke` continua iniciando um teste nativo independente, sem reutilizar a janela como evidência de smoke.

### Verificação da segunda abertura

- **76 verificações** em `tests/engineering/desktop-launcher.tests.ps1`, aprovadas no PowerShell 7 e Windows PowerShell 5.1. Executam scripts reais em fixtures com fronteiras de processo/build substituídas. Cobrem aberto/fechado, EXE ausente, outra instalação, referências encerradas, janela indisponível, argumentos, erros nativos, restauração do diretório e bloqueio do build antes de npm/assets/CMake. O pipeline `scripts/test.ps1` inclui essa suíte.
- Primeiro ensaio externo real: duas chamadas ao `.bat` sem opções, uma com `-NoBuild` e bloqueios de recompilação passaram com PID23948. Em uma repetição, a janela original encerrou entre os casos. **O usuário confirmou que a fechou manualmente.** O ensaio foi preservado em `work/second-launch-result-manual-window-close.json`; seu agregado falso não foi apresentado como aprovação. Os casos seguintes já sem jogo aberto compilaram e saíram 0 às 14:01; esse dist continha fontes de nuvens ainda em andamento e não é uma aprovação visual da integração.
- Ensaio final externo ao pacote, concluído às **14:04:46**: Windows PowerShell/WMI, `GetCurrentPackageFullName=15700`, perfil temporário em `%TEMP%/atlas-launcher-qa-*`. Janela normal criada somente para QA com `-NoBuild`, PID53656. O `.bat` normal foi executado **duas vezes sem opções** e retornou 0, seguido de `-NoBuild` e `-NoBuild -Smoke`, também 0. `-Rebuild`, `-Smoke` que compila e build desktop direto retornaram 1 com aviso anterior aos assets, como esperado. **Sete casos aprovados, agregado verdadeiro**, sem erro de permissão.
- PID, início do processo, janela, estado de resposta, hash/mtime do EXE, mtime de index e de CMakeCache ficaram idênticos antes/depois. Ao terminar, foi fechada normalmente apenas a janela de QA criada pelo ensaio. Nenhum processo foi morto à força. Perfil pessoal não foi usado nessa validação.
- Evidência final: `work/second-launch-result.json`, logs `work/second-launch-*.log` e script do ensaio `work/validate-second-launch.ps1`. A sequência agora interrompe os casos restantes se a instância de referência mudar.
- CTest **5/5**, saída 0, após o último build disponível. Não foi feito novo build desktop após o freeze do launcher; Central integra as novas nuvens depois do freeze da Arte.

Comparação pelo caminho físico persistido foi exercitada neste computador. Aliases arbitrários de caminho e inicializações simultâneas antes de existir um primeiro processo não foram ensaiados. Esses limites não alteram a evidência do caso de segunda abertura relatado.
