# Persistência local

`atlas::database::SaveRepository` salva e recupera um `WorldState` completo em SQLite. Não há banco no loop de renderização ou de decisão dos países.

- `include/`: contrato público; `src/`: implementação e RAII da conexão/statements.
- `migrations/001_initial.sql`: fonte canônica do schema, incorporada ao executável pelo CMake.
- `application_id` identifica Atlas of Influence; `user_version=1` identifica a versão suportada.
- Banco vazio recebe o schema. Bancos desconhecidos ou de versão incompatível são recusados sem recriação automática.
- Escrita usa uma transação: qualquer falha preserva o último snapshot. Leitura usa uma transação consistente e valida o domínio recuperado.
- Seed, mês, população e IDs usam decimal TEXT para preservar todo o intervalo de `uint64_t`.
- O caminho do save é fornecido pela composição do aplicativo. Partidas ativas devem ficar em `%LOCALAPPDATA%/AtlasOfInfluence/saves`, fora da sincronização do OneDrive.
- Não versionar arquivos de partidas. Os testes criam seus próprios bancos temporários.

Não há migração entre versões de saves ainda: uma versão futura deve acrescentar uma migração explícita, com testes de compatibilidade, sem reescrever a migração publicada.
