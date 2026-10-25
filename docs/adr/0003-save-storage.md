# ADR 0003 — Saves locais em SQLite

- **Data:** 21/10/2026
- **Estado:** adotado; adaptador implementado e round-trip/rollback aprovados; integração final na aplicação pendente em `STATES.md`

## Contexto

O save precisa preservar o mundo e permitir retomada sem apagar memória diplomática, compromissos ou dados necessários para reprodução. O projeto-fonte fica no OneDrive; bancos ativos de partida não devem depender da sincronização dessa pasta.

## Decisão

Usar **SQLite 3.54.1** como persistência local, por meio de um adaptador em `database/`. O backend mantém seus modelos independentes de SQL e do sistema de arquivos. O shell em `frontend/native/` compõe os módulos; a interface React solicita operações permitidas pelo bridge e não abre o banco diretamente.

Saves ativos ficam em diretório local do usuário, fora da árvore sincronizada de desenvolvimento. `database/` contém código, migrations e fixtures; não é destino de partidas pessoais. Testes usam bancos e diretórios temporários isolados.

Uma gravação consistente usa transação. A confirmação de sucesso só ocorre após o resultado de gravação ser conhecido. Erros de abertura, escrita, versão e leitura precisam preservar a causa e ser apresentados sem fingir sucesso.

O formato possui versão de schema. Mudanças são migrations explícitas e testadas em cópias; versões futuras não reconhecidas devem ser recusadas com explicação. As opções de journaling e sincronização precisam estar explícitas na implementação e na validação, sem tratar SQLite como proteção automática contra todos os cenários de falha.

## Dados de continuidade

Conforme cada sistema for implementado, o save deve preservar IDs estáveis, instante de jogo, seed/estado aleatório necessário, capacidades, população, parâmetros relevantes e memória. Não prometer persistência de sistemas que ainda não existem.

A primeira fundação armazena somente o estado demonstrativo que implementa. Dados reais e cenários futuros precisam de contratos próprios. Backup, autosave, múltiplos slots e recuperação após falha de processo são evoluções com critérios e provas separados.

O teste automatizado atual verifica gravação/leitura, transação com rollback e rejeição de schema incompatível. Os comandos do bridge estão implementados; a comprovação de salvar e reabrir pela interface do aplicativo ainda faz parte da verificação integrada pendente.

## Alternativas consideradas

- **JSON único:** simples para cenários e intercâmbio, mas exige mais infraestrutura própria para transações e evolução consistente de um save crescente.
- **Servidor de banco de dados:** acrescenta instalação e operação sem necessidade na campanha offline.
- **Formato binário próprio desde o início:** pode ser útil em casos medidos, mas traz trabalho adicional de evolução e inspeção.

## Consequências

Persistência fica isolada, transacional e inspecionável. Precisamos testar round-trip, falhas, versão e integridade dos campos utilizados. Um teste em banco temporário não comprova recuperação de queda de energia ou compatibilidade com todas as versões futuras.

## Referências

- [SQLite](https://www.sqlite.org/)
- [Transações](https://www.sqlite.org/lang_transaction.html)
- [Atomic commit](https://www.sqlite.org/atomiccommit.html)
- [Arquitetura](../architecture.md)
