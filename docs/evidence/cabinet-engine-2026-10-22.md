# Gabinete — domínio, bridge e persistência

Estado em 22/10/2026, 16:42 America/Sao_Paulo: implementado e validado em build isolado. Esta evidência não comprova QA visual, distribuição desktop ou qualidade dos retratos. A integração da interface e a reorganização de fontes são verificações separadas do Central.

## Comportamento implementado

- Nove pastas: Economia, Fazenda, Infraestrutura, Indústria, Educação, Saúde, Segurança Pública, Defesa e Relações Exteriores.
- Cada pasta oferece três perfis com nomes fictícios e uma chave de retrato `minister-01` a `minister-16`. Há 27 opções por país; somente BRA, USA, CAN e CUB têm esse catálogo e estado simulado.
- Novas campanhas e saves antigos começam com as nove pastas vagas. Uma vaga não causa efeitos nem gastos implícitos. O jogador escolhe quando preencher cada pasta.
- Nomeação, substituição e demissão são comandos C++ explícitos. Não avançam o mês. O ministro permanece até remoção ou substituição; não existe término de mandato, troca pela IA ou relógio real nessa regra.
- Perfil técnico, prioridade social e disciplina orçamentária têm benefícios e perdas pequenos e diferentes, nos sete indicadores existentes e no tesouro. São regras sintéticas de jogo; não usam dados do Banco Mundial, pessoas públicas, fatos políticos ou avaliações reais.
- Um problema simulado aparece depois de seis meses no cargo e dobra depois de doze. O perfil técnico sofre coordenação lenta; o social sofre pressão de custeio; o fiscal acumula demanda represada. A troca inicia a contagem do novo ocupante. Não há sorteio.

| Ação | Custo imediato no tesouro | Governabilidade imediata |
| --- | ---: | ---: |
| Preencher vaga | 1,00 | −0,20 |
| Substituir ocupante | 1,75 | −0,60 |
| Demitir ocupante | 0,75 | −0,40 |

As prévias já consideram o limite inferior dos indicadores. A aplicação mensal limita indicadores a 0–100. As políticas do mês gastam primeiro; se o caixa restante não paga o saldo negativo do gabinete, todos os seus efeitos são reduzidos proporcionalmente ao caixa disponível. O tesouro não fica negativo. Um gabinete sem caixa não concede os benefícios de um programa deficitário gratuitamente. Perfis fiscais podem economizar 0,10 por mês, com perdas explícitas nas condições de vida.

## Contrato de comunicação

A API continua na versão 1, com campo aditivo `snapshot.countries[].cabinet`. O gabinete contém `synthetic: true`, `revision` decimal, `mandate: "until_dismissed"`, `monthlyEffects` e nove `ministries`.

Cada pasta fornece seus candidatos completos, ocupante ou `null`, prévias de nomeação e demissão. O ocupante expõe identidade, retrato, data de nomeação, meses no cargo, efeitos mensais e problemas. `minister.monthlyEffects` já inclui os problemas desse ministro; cada problema também informa sua parcela para explicação. `cabinet.monthlyEffects` agrega os ocupantes e aplica a restrição do caixa atualmente disponível. Uma política posterior pode reduzir esse caixa antes do próximo processamento mensal.

- `cabinet.candidates`: `countryCode`, `ministryId`; leitura sem mutação.
- `cabinet.appoint`: `countryCode`, `ministryId`, `candidateId`, `expectedMonth`, `expectedCabinetRevision`.
- `cabinet.dismiss`: `countryCode`, `ministryId`, `expectedMonth`, `expectedCabinetRevision`.

Todas as respostas de sucesso mantêm `{ok: true, snapshot}`. Os candidatos do comando de leitura estão na pasta correspondente do snapshot. Custos enviados pelo cliente e campos extras são rejeitados. Revisão e mês são inteiros de 64 bits representados como strings decimais canônicas; a revisão impede replay no mesmo mês. Uma rejeição não altera mundo nem decisões anteriores.

O schema JSON inclui os três comandos, perfis, problemas, efeitos e nove IDs. A validação nativa restringe tamanhos, tipos, identificadores, propriedade do candidato, orçamento, revisão, mês e transbordamento.

## Persistência e compatibilidade

O schema SQLite 2 acrescenta `cabinet_meta` e `cabinet_appointments`. A migração explícita `002_cabinet.sql` preserva países e demais valores do schema 1, criando gabinetes vazios com revisão zero. As nomeações salvam identidade estável e mês; os perfis e problemas são derivados das regras determinísticas do domínio.

Uma gravação salva a campanha inteira em transação. Uma falha durante escrita de nomeações restaura integralmente o snapshot anterior. Metadados ausentes, candidatos incompatíveis e datas futuras são recusados. Revisões e meses até `UINT64_MAX` sobrevivem ao round-trip. Schema futuro 3 é recusado; o aplicativo anterior, limitado a schema 1, não abre um save migrado para schema 2.

## Verificações executadas

Build isolado `cabinet-engine-tests-20261022`, sob o diretório físico de builds do Atlas fora do repositório. Configuração Debug com warnings de C++ tratados como erros; alvos compilados: `atlas_backend_tests`, `atlas_database_tests`, `atlas_bridge_tests` e `atlas_cli`. O alvo desktop não foi compilado nem executado. Nenhum dist, processo principal ou save pessoal foi usado.

CTest final às 16:40: **5/5 aprovados**, saída 0, 9,08 s:

1. `backend-contracts`: catálogos, prévias/custos, rejeição atômica, revisão no mesmo mês, mês desatualizado, candidatos de outra pasta/país, vagas, orçamento exato/insuficiente, reprodução, problemas em 6/12 meses, permanência por 24 meses, limites numéricos e invariantes existentes.
2. `database-roundtrip-and-rollback`: migração de fixture com formato v1 sem tabelas de gabinete, igualdade dos valores anteriores, ocupantes/revisões/tempo, conexão reaberta, próximo mês reproduzível, rollback após falha de gravação de nomeação, rejeição de identidade adulterada e uint64 integral.
3. `headless-simulation`: cenário de 120 meses.
4. `native-bridge-contract`: forma dos snapshots, leitura, nomeação e demissão sem avanço, replay/requests inválidos, reabertura e exposição dos problemas de mandato, além das políticas e saves existentes.
5. `webview-promise-cleanup`: regressão existente.

A primeira execução teve 4/5: o teste de demissão depois de 12 meses havia deixado a IA esgotar o caixa e recebeu a recusa correta. O teste foi corrigido para demitir a cópia restaurada ainda financiada; a regra de orçamento não foi relaxada. O CMake também emitiu aviso de comprimento de caminho em um teste temporário de identificação do compilador; configuração e compilação concluíram com sucesso.

Uma revisão independente posterior encontrou que um save estruturalmente válido, mas impossível de apresentar, podia substituir a campanha antes da falha de serialização. `load` agora prepara o snapshot completo e sua codificação JSON antes de efetivar o estado restaurado. Foram acrescentadas regressões com país fora do catálogo de gabinete (`ARG`, gabinete vazio) e nome contendo UTF-8 inválido: ambos retornam erro e preservam exatamente a campanha jogada e as decisões anteriores. Rebuild do bridge e teste afetado passaram (1/1, 3,17 s); este ajuste não altera o contrato ou as regras econômicas.

## Limites e integração pendente

Os perfis são parâmetros iniciais de gameplay, sem calibração econômica. Todas as pastas iniciam vagas; a IA atual escolhe políticas, mas não monta gabinetes. Os problemas dependem apenas de perfil e tempo no cargo. Os nomes e retratos são escolhas predefinidas, sem editor de identidade. Diplomacia, defesa e indústria continuam usando os indicadores nacionais existentes; este incremento não cria guerra, tratados ou produção setorial.

Central é responsável pelo build integrado após reorganização das fontes, testes TypeScript, assets, QA desktop e atualização do estado canônico. O contrato foi entregue antes da implementação da interface e permaneceu estável nesta entrega.
