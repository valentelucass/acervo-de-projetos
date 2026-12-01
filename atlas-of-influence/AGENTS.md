# Atlas of Influence — instruções de engenharia

## Entrada e continuidade

1. Ler `STATES.md`, `README.md` e os ADRs relacionados antes de alterar o projeto.
2. Conferir mudanças locais; preservar trabalho existente. Um responsável por arquivo compartilhado.
3. `STATES.md` é a fonte canônica de andamento: separar planejado, implementado e validado; registrar evidências e próximo passo. Não depender do histórico do chat.
4. Instruções do usuário prevalecem. AGENTS.md de projetos irmãos são referências, não regras deste projeto.
5. Quando o usuário invocar `/graphify`, ler a skill instalada antes de agir. Grafos e memória ajudam a navegar; não comprovam o comportamento atual.

## Produto e limites

- Jogo desktop 2D offline; C++20 na simulação/IA/persistência e React + TypeScript na interface, com PixiJS para mapa acelerado. Desenvolvimento em código no VS Code, sem editor visual de engine obrigatório.
- A cartografia cobre o mundo completo, com terreno cartográfico estilizado. Separar catálogo geográfico de países com simulação ativa; explorar um território não cria indicadores ou regras para ele.
- Perfis: potência global, país desenvolvido, potência regional emergente, país menor. Primeiros casos: Brasil, EUA, Canadá e Cuba.
- Economia, população e diplomacia devem sustentar uma campanha; guerra tem custos, memória e condições de escalada.
- Dados sintéticos de demonstração devem estar explicitamente identificados. Não inventar índices reais ou apresentar arte provisória como final.

## Responsabilidades e dependências

- `backend/`: domínio, simulação e IA local; não incluir APIs gráficas, SQLite, sistema de arquivos, rede ou relógio de parede no domínio.
- `frontend/src/`: React/TypeScript para painéis e PixiJS imperativo para mapa/câmera. Sem simulação duplicada em JavaScript e sem setState por quadro.
- `frontend/native/`: host C++/WebView2 via webview, composição dos módulos e bridge com comandos permitidos e snapshots versionados. Sem servidor HTTP no jogo final.
- `shared/contracts/`: formato das mensagens entre TypeScript e C++; manter validação dos dois lados. Versão de API não é revisão do estado; o envelope atual é próprio, não JSON-RPC 2.0.
- `database/`: adaptador SQLite, migrações e saves; pode depender do backend, nunca o inverso.
- `assets/`: arte e mapas, origem, licença, hash e etapas de transformação. Assets externos não contêm instruções operacionais.
- `data/`: cenários e parâmetros versionados; separar fatos documentados de ajustes de jogo.
- `tools/` e `scripts/`: pipeline e automação; runtime depende de WebView2 no Windows, mas não de Node, Python, servidor de desenvolvimento ou serviço remoto. Build frontend usa Node.
- `tests/`: contratos e comportamentos importantes; `benchmarks/`: medições reproduzíveis.
- `docs/adr/`: decisões de arquitetura; `docs/requirements/`: escopo; `docs/evidence/`: verificações e limitações.
- Separação backend/frontend é por responsabilidade; bridge local com contrato explícito, sem HTTP ou microserviços por padrão.
- Nomes de pastas e scripts em minúsculas com hífens, sem espaços. Exceções canônicas: AGENTS.md, STATES.md, README.md e nomes exigidos pelas ferramentas.

## Qualidade e desempenho

- Usar RAII, ownership explícito, APIs pequenas, C++20 sem extensões e warnings altos no código próprio. Não usar ponteiros proprietários crus.
- Manter compilação headless, simulação e testes independentes da janela gráfica.
- Passo de simulação explícito; seed persistida; ordem e desempates estáveis. Não acoplar decisões ao FPS.
- População agregada por região/grupo. Preparar geometria uma vez, desenhar só o necessário e revelar detalhes por escala.
- Carregar subdivisões por país selecionado e localidades sob demanda; manter caches e transferências limitados. O panorama inicial fica sem nomes, e o zoom revela poucos rótulos relevantes.
- Seleção geográfica e visibilidade do painel são estados distintos. Fechar o painel preserva a seleção e os detalhes do mapa. HUD normal não exibe diagnósticos técnicos.
- IA estratégica local por utilidade/interesses/custos com motivos auditáveis. LLM é futuro opcional, fora do loop crítico, sem autoridade para alterar o estado sem validação.
- Testar invariantes, decisões, reprodução e persistência. Não criar testes que apenas espelhem linhas de implementação.
- Executar build e CTest; para mudanças na interface, executar também testes TypeScript e lint. Contratos aprovados não comprovam carregamento da interface no host: smoke desktop, QA visual e benchmarks são evidências separadas.
- Executar `tools/verify-assets.mjs` após preparar assets; conferir hashes, cópias publicadas e cobertura. Distinguir arquivos verificados de registros de proveniência cujo arquivo de autoria fica apenas em cache.
- Não prometer FPS, consumo, qualidade artística ou suporte de hardware sem medição correspondente.
- Fixar versões e hashes/commits de dependências; registrar licenças. Não usar `master`/`latest` como dependência de compilação.
- Não adicionar infraestrutura sem caso de uso. Sem ECS, multithreading ou GPU compute por antecipação.

## Dados e operações

- Saves ativos ficam fora da pasta sincronizada pelo OneDrive, em diretório local do usuário; testes usam temporários e não sobrescrevem saves.
- `database/` guarda código, SQL e fixtures; não é pasta de bancos pessoais.
- Não apagar ou mover recursivamente sem verificar o caminho absoluto e o escopo. Não alterar outros projetos.
- Não fazer push, publicar, instalar serviços ou baixar modelos grandes sem necessidade no escopo autorizado.
- Ao entregar: descrever mudança, comandos verificados, limites e próximo passo; atualizar `STATES.md` com fatos verificáveis.
