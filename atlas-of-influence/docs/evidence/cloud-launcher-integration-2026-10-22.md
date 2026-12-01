# Integração de nuvens, inicializador e propostas territoriais

22/10/2026, America/Sao_Paulo. Conferência visual concluída às 14:22.

## Resultado e distribuição

As fontes finais combinam três estilos ativos de nuvens, alternância horizontal estável, dimensões locais duplicadas e thin-sparse v3 com extremidades niveladas. Compact-cumulus permanece na autoria e no índice de proveniência, mas não é selecionada, carregada nem desenhada. Vento para leste, coordenadas do mundo, crossfade e limites de 24 sprites/seis grupos foram preservados. Não houve alteração nativa ou na simulação nesta integração.

A partida pessoal foi reaberta às 14:06:21, PID 18984. O pipeline completo tentou iniciar depois dos freezes anteriores: 13 verificações de toolchain e 76 do launcher passaram; a proteção do build interrompeu corretamente a compilação antes dos assets por existir esse executável em uso. Esse comando não foi declarado aprovado como pipeline integral.

Para concluir a validação, foi criada uma cópia do executável existente, com frontend empacotado ao lado e perfil próprio. O host já oferece esse caminho antes do fallback de desenvolvimento. TypeScript e Vite produziram somente a saída isolada; frontend/dist principal não foi escrito pela Central nesta integração. A partida pessoal continuou respondendo e não recebeu comandos de UI, simulação ou persistência. As fontes novas serão compiladas pelo inicializador normal depois que a sessão pessoal for fechada e o jogo aberto novamente.

## Verificações executadas

- Frontend: 229 testes em 22 arquivos, lint e TypeScript aprovados. Os testes gerais foram executados após o freeze do código de nuvens; o retoque seguinte alterou apenas asset, índice e pin, mantendo os quatro hashes TypeScript.
- Assets finais: 726 arquivos, 312 entradas, 269 cópias e duas proveniências conferidos pelo verificador. Índice empacotado coincide com o freeze final.
- Pacote isolado: build Vite aprovado; smoke real do documento local e bridge JavaScript/C++ retornou 0.
- QA nativo: panorama mundial, seleção do Brasil, Território → Santos, cena local pronta, arraste e aproximação. Foram observadas nuvens finas niveladas e grupos maiores, sobre mar e terreno; cidades, costa e HUD contextual permaneceram presentes. A preparação inicial ainda mostrou o macro ampliado antes da cena local pronta.
- A sessão visual isolada foi mantida no mês 000, sem políticas ou salvar/carregar. Seu PID 54660 foi fechado normalmente ao terminar; encerramento confirmado. O processo pessoal 18984 permaneceu em execução.
- O ensaio externo do launcher, executado pelo Revisor em perfil próprio, passou nos sete casos, incluindo abertura normal duas vezes e smoke independente. Seus 76 testes passaram em PS5 e PS7; CTest 5/5 pertence ao build anterior, cujo código nativo não mudou. Ver launcher-path-repair.md.

## Identidade da versão testada

| Item | SHA-256 |
| --- | --- |
| Executável copiado, sem recompilação nesta integração | ad61a1129f9e0cf1cfcc87e50a64fdecb91f460c4969acafeb5f2aaba8549cc8 |
| Index HTML isolado | 5f1bdcfa5749166d3ab84d3f3c9a66481df543e92cf1c5402e093f81e5486aed |
| map-view-Cm1NKxs5.js | e18fd62bab903e0f3aca910a1f558dba47f452a2c7d65a7bac4d2d2b0ca3d9a2 |
| Índice de nuvens | 43eff3e74f6fc77d0ffa355ea6b86534ceaa82696fb6443cb63c9581c7256198 |
| Thin-sparse v3 | 976f66b59c6bf92aa4efd781b61c874209f337e07e5937454085b016631127f8 |

Metadados e logs estão na pasta work do chat Central: cloud-qa-session.json, cloud-integration-staging-build.log, cloud-integration-frontend-tests.log, cloud-integration-lint.log e cloud-native-smoke*.log. Capturas nativas estão em outputs: nuvens-revisadas-mundo-qa.png, nuvens-revisadas-santos-qa.png, nuvens-revisadas-pan-qa.png e nuvens-revisadas-zoom-qa.png. A cópia executável/perfil está no diretório local AtlasOfInfluence/qa/cloud-integration-63191fb1.

## Propostas de ocupação

A frente Atlas of Influence | Fronteiras e ocupação entregou três alternativas: hachura diplomática; cor suave e duplo contorno; frente e setores. Todas usam o mesmo cenário fictício, com paz e avanço 3 → 7 → 12 setores de áreas desiguais. Soberania e controle estão separados; ocupação não significa anexação. Frente dourada existe somente no contato adversário, e o perímetro de controle tem outro traço.

Previews e HTML interativo foram conferidos pela frente, revisados e copiados com SHA-256 para outputs/fronteiras-ocupacao do Central. São propostas para escolha do usuário; não foram implementadas regras de batalha ou uma camada territorial no runtime. Escala e limites estão em territory-visual-proposals.md.

## Limites

O pacote QA confirma a integração gráfica no host existente e não constitui uma distribuição portátil para outro computador. O dist de desenvolvimento em uso pelo jogador continua anterior ao pacote QA; a próxima abertura após o fechamento normal faz o build das fontes atuais. Não houve medição de FPS, memória ou tempo total de carregamento. O teto de sprites não garante custo fixo de preenchimento, pois cada nuvem local dobrou largura e altura. A comparação artística e os testes isolados não representam aprovação final de toda a campanha.
