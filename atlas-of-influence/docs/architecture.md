# Arquitetura — Atlas of Influence

## Decisão central

Atlas of Influence é um jogo desktop 2D e offline. A base é uma **aplicação local modular: C++20 para simulação, IA e persistência; React/TypeScript com PixiJS para apresentação**. Os módulos C++ compõem o executável que hospeda a interface por WebView2 no Windows. O desenvolvimento ocorre nos fontes pelo VS Code; um editor visual de engine não é requisito.

Separar `backend/`, `frontend/` e `database/` não implica servidor HTTP, microserviços ou três aplicações. A interface carrega recursos web locais empacotados; WebView2 pode usar seus próprios processos auxiliares. Essa divisão permite testar a simulação sem janela e substituir apresentação ou persistência sem reescrever as regras.

O estado de implementação e validação pertence a [`../STATES.md`](../STATES.md). Este documento descreve a arquitetura e seus limites; não comprova build, QA visual ou desempenho.

A fundação contém os módulos C++, a interface React/PixiJS, o host WebView2 e os comandos de consultar, avançar mês, aplicar política, gerir gabinete, salvar e carregar. A cartografia é mundial; quatro países possuem estado simulado demonstrativo. Referências estatísticas de 216 unidades e 12 lideranças reais datadas são fontes documentais separadas da campanha. A cobertura geográfica não conclui os sistemas econômicos e diplomáticos planejados. O build e o QA desta versão estão na [entrega integrada](evidence/integrated-game-delivery-2026-10-22.md).

## Módulos

| Pasta | Responsabilidade | Limite |
| --- | --- | --- |
| `backend/src/domain/` e `backend/include/atlas/backend/domain/` | Estado do mundo, gabinete, comandos, passo de simulação e IA local | Somente biblioteca padrão C++; sem WebView2, SQLite, rede, arquivos ou relógio de parede no domínio |
| `frontend/src/app/` | Composição React e estilos globais | Única composição das funcionalidades; `main.tsx` é a entrada na raiz |
| `frontend/src/core/native/` | Bridge tipado, estado nativo e prévia | Envia comandos permitidos e apresenta snapshots; não duplica regras |
| `frontend/src/features/` | Países, gabinete e mapa; React nos painéis e PixiJS na cena | Cada funcionalidade mantém seus componentes/helpers; câmera e desenho ficam fora do React por quadro |
| `frontend/src/audio/` | Ambiência, trilha, preferências e ciclo de vida | Um contexto ativado por gesto; recebe a iluminação efetiva e não controla o relógio da campanha |
| `frontend/native/` | Shell C++, hospedagem WebView2, bridge e composição da aplicação | Depende de backend e database; valida mensagens e mantém regras no backend |
| `database/` | Adaptador SQLite, migrations, serialização e recuperação de saves | Depende dos contratos do backend; não modifica o mundo por regras próprias |
| `data/` | Cenários e parâmetros versionados | Distingue fatos datados, escolhas de equilíbrio e dados sintéticos |
| `assets/` | Mapas, arte, fontes, áudio e manifestos de procedência | Arte externa precisa de origem, licença e transformações registradas |
| `tools/` | Preparação e validação de mapas e demais assets | Trabalho pesado de importação ocorre antes da partida sempre que possível |
| `shared/contracts/` | Schemas e contratos compartilhados entre TypeScript e a borda C++ | Alterações de mensagens são versionadas e verificadas dos dois lados |
| `scripts/` | Preparação, compilação, execução e validação local | Não depende de instalação de serviço nem altera outros projetos |
| `tests/` | Contratos e comportamentos entre módulos | Usa dados fictícios e diretórios temporários |
| `benchmarks/` | Cenários reproduzíveis e medição | Um resultado sintético não representa automaticamente uma campanha completa |
| `docs/` | Requisitos, decisões, pesquisa e evidências | Resumos e propostas não substituem execução ou critérios de aceite |

Dependências permitidas:

```mermaid
flowchart LR
    React[frontend/src: React e PixiJS] -->|bridge JSON assíncrono| Native[frontend/native: shell e bridge]
    Native --> Backend[backend: domínio e IA]
    Native --> Database[database: adaptador de saves]
    Database --> Backend
    Tools[tools: preparo de assets] --> Assets[assets preparados]
    Assets --> React
    Contracts[shared/contracts] -. contratos .-> React
    Contracts -. contratos .-> Native
```

O backend não conhece seus consumidores. A composição pode iniciar o mundo, carregar um save, enviar comandos e solicitar persistência usando contratos explícitos.

A organização moveu 112 arquivos e reparou imports/includes e caminhos de recursos, sem stubs nos endereços antigos. Somente `main.tsx` permanece na raiz de `frontend/src`; a prévia de áudio continua em seu diretório próprio. O gate global após o remapeamento aprovou 596 testes frontend em 55 arquivos, TypeScript da aplicação e dos testes, lint e CTest 5/5. Alterações funcionais/visuais posteriores são registradas separadamente com seus retestes na entrega integrada.

## Stack definida

| Componente | Escolha | Uso |
| --- | --- | --- |
| Núcleo e shell | C++20 | Domínio, simulação, IA, persistência e host desktop |
| Interface | React 19.3.1 + TypeScript 6.0.3 | Painéis, formulários, estado de apresentação e acessibilidade |
| Mapa e gráficos | PixiJS 8.22.0 | Desenho 2D, câmera, texturas e objetos visuais |
| Build web | Vite 8.3.5 | Desenvolvimento e geração de recursos estáticos; sem SSR ou backend servidor |
| Host Windows | WebView2 via webview/webview 0.12.0 | Incorporação da interface local e bridge; wrapper MIT |
| Compilação | CMake + Ninja | Alvos modulares, builds locais e automação |
| Persistência | SQLite 3.54.1 | Saves locais transacionais, schema 2 e migração explícita de v1 |
| JSON | nlohmann/json 3.12.0 | Bridge, importação e dados nas bordas; não no domínio |
| Preparo e referências | Node.js, somente na preparação/build | Cartografia, catálogo, pins e publicação offline de dados, retratos e áudio; PixiJS trata a geometria gráfica |
| Terreno | Arte pixel original, seed 713029 | Base PNG mundial e blocos locais; Natural Earth II apenas como classificador na autoria |
| Autoria de terreno | Python + Pillow 12.3.0, opcional | Regeneração dos PNGs preparados; ausente dos requisitos da partida/build normal |
| IA dos países | Utilidade, necessidades, custos e perfil em C++ | Fundação local auditável; interesses externos e memória estratégica ainda planejados |
| IA generativa | llama.cpp com Vulkan, opcional e futura | Camada auxiliar, fora do passo crítico; nenhum modelo é requisito inicial |

As versões e os hashes/commits efetivamente usados são fixados na configuração de dependências; o frontend mantém lockfile. TypeScript 6.0.3 mantém compatibilidade com o peer range do typescript-eslint 8.72.0, sem instalação forçada. Não acompanhar branches móveis silenciosamente. Alterações de versão exigem avaliação de compatibilidade, licença e validação dos componentes afetados.

## Fluxo de uma partida

1. A composição cria ou restaura um estado válido do mundo.
2. A entrada do jogador se torna uma mensagem tipada enviada pelo bridge assíncrono. O contrato permite consultar o snapshot/candidatos, avançar um mês, aplicar uma política, nomear/demitir ministro, salvar e carregar.
3. O shell valida a mensagem e o backend verifica pré-condições antes de aplicar a transição autorizada pelas regras.
4. O passo de simulação atualiza os sistemas e permite decisões dos países elegíveis.
5. O frontend recebe snapshots versionados e apresenta o estado e os motivos dos resultados.
6. O adaptador de persistência grava um snapshot consistente quando solicitado.

O FPS controla somente a apresentação. Tempo de jogo, ordem de decisões, seed e desempates pertencem à simulação. Os mesmos comandos e a mesma seed devem permitir reprodução no ambiente e versão documentados; portabilidade bit a bit entre plataformas diferentes não é uma garantia inicial.

## Bridge e atualização da interface

`shared/contracts/bridge.schema.json` define o formato inicial de snapshots, comandos, respostas e erros. O bridge é uma chamada JSON assíncrona do webview, com envelope próprio `{apiVersion, command}`; não implementa o padrão JSON-RPC 2.0. A resposta é `{ok, snapshot}` ou `{ok, error}`. O shell não expõe execução arbitrária de código nem permite que JavaScript escolha caminhos de saves.

O backend é a autoridade do mundo. O código de borda limita tamanho/profundidade do JSON e aceita somente os comandos conhecidos. Inteiros de 64 bits atravessam o bridge como strings decimais para preservar precisão. O snapshot possui versão de API; isso não equivale a uma revisão monotônica do estado.

O cliente serializa comandos com uma guarda de execução em curso. `apply_policy` envia país, política e `expectedMonth`: o C++ rejeita mês obsoleto, país sem simulação, orçamento insuficiente ou ausência de efeito sem modificar o mundo. Uma política avança um mês; o país escolhido usa a decisão do jogador e os outros seguem a IA. Custos e opções são derivados no snapshot, sem regras duplicadas em JavaScript ou mudança no formato do save. Identificação de requisição e revisão geral continuam evoluções futuras. Rejeições preservam o motivo. Testar contratos em TypeScript e C++ separadamente da integração no shell.

O gabinete é aditivo à API v1: `countries[].cabinet` é opcional para compatibilidade com snapshots/prévias anteriores. Os quatro países simulados têm nove ministérios, revisão decimal própria, candidatos, ocupantes, custos, efeitos e problemas calculados no domínio. Os perfis e retratos são fictícios; lideranças documentais reais não recebem essas regras.

| Comando de gabinete | Entrada adicional ao país/pasta | Efeito |
| --- | --- | --- |
| `cabinet.candidates` | Nenhuma revisão exigida | Consulta somente; os candidatos aparecem na pasta do snapshot retornado |
| `cabinet.appoint` | `candidateId`, `expectedMonth`, `expectedCabinetRevision` | Nomeia em vaga ou substitui ocupante, com custos e validação C++ |
| `cabinet.dismiss` | `expectedMonth`, `expectedCabinetRevision` | Remove ocupante com custo validado |

Nomeação e demissão não avançam o mês. A revisão por gabinete impede replay mesmo dentro do mesmo mês; mês obsoleto, candidato de outra pasta/país, caixa insuficiente e payload extra são recusados sem mutação. Consultas não substituem o estado ativo no hook; o painel usa os candidatos já presentes no snapshot. Os ministros não expiram: permanecem até ação explícita, com problemas determinísticos aos seis/doze meses e efeitos mensais limitados pelo caixa. A IA atual escolhe políticas, mas não monta gabinetes.

O SQLite schema 2 adiciona metadados e nomeações do gabinete por migração `002_cabinet.sql`. Migrar v1 preserva países/valores e inicia pastas vagas com revisão zero. A escrita integral é transacional. No load, o shell carrega em estado temporário, prepara o snapshot e sua serialização JSON e só então efetiva mundo/decisões. Uma campanha inválida ou impossível de apresentar deixa a sessão anterior intacta. Schema futuro não reconhecido é recusado; um aplicativo antigo limitado a v1 não abre um save já migrado para v2. [Contrato e regressões](evidence/cabinet-engine-2026-10-22.md).

React atualiza painéis quando dados relevantes mudam. Movimento de câmera, animação e desenho por quadro ficam no PixiJS, sem re-renderizar a árvore React a cada frame. Objetos e texturas têm ciclo de vida explícito, com limpeza ao desmontar a cena.

O código geográfico selecionado e a abertura do painel são estados independentes. O HUD usa duas ilhas compactas no topo, um dock contextual e seis assuntos dentro do dossier. Fechá-lo mantém a seleção, o dock e as camadas de detalhe; limpar a seleção é outra transição. A UI preserva foco de teclado entre busca, dossier e dock. Referências aparecem antes da campanha; as seções pertinentes mantêm o cenário sintético recolhido por padrão.

O catálogo offline de fatos e bandeiras é independente do snapshot. O JSON WDI liga explicitamente 216 das 258 unidades, sem herdar totais pela soberania, e conserva valor, unidade, fonte e ano de cada métrica. O Brasil tem 212.812.405 habitantes/2025; PIB/PIB por habitante podem ter outros anos. Canadá e Bermuda permanecem sem área enquanto a diferença de escopo da fonte não for resolvida. Doze lideranças têm referência datada e créditos individuais; só a foto necessária é carregada. Dados factuais não substituem população, economia ou saves sintéticos.

`tools/prepare-reference-assets.mjs` valida tamanho/hash contra o manifesto e publica 22 recursos locais: referências nacionais, renda das 27 UFs, grade NASA, atlas fictício, lideranças/fotos/créditos e trilha. O build o executa antes do verificador global. A atualização de dados remotos pertence à autoria e exige revisão; a partida consome apenas os arquivos preparados, sem consultar fontes externas. A verificação final distinguiu 790 arquivos, 349 entradas verificadas, 296 cópias e dois registros somente de procedência.

## Concorrência e desempenho

A primeira fundação usa **uma thread para a simulação**, com ordem estável. Não adicionar ECS, paralelismo ou GPU compute sem um caso medido que os justifique.

Se a simulação exigir uma thread dedicada no futuro, a fronteira será uma fila limitada de comandos e snapshots somente de leitura. A renderização não terá acesso concorrente irrestrito ao mundo mutável. Cancelamento, ritmo e ownership precisarão de contratos e testes antes dessa mudança.

População é agregada por região e grupos. Geometria é preparada uma vez; renderização considera visibilidade e escala. Orçamentos de tempo e memória devem ser medidos antes de estabelecer requisitos mínimos de hardware ou prometer FPS.

## Qualidade gráfica e evolução

O mapa usa projeção equiretangular mundial 2:1, com câmera limitada aos bounds. Natural Earth v5.1.2 fornece 258 unidades ADM0 em dois níveis com o mesmo catálogo: `world.json` conserva 242 geometrias 50m e completa 16 ausentes com 10m; `world-detail.json` fornece o conjunto 10m. As geometrias originais são preservadas, sem recorte continental.

`world-regions.json` indexa 4.596 unidades ADM1 em 251 arquivos por país. O renderizador busca somente o país selecionado e mantém até dois conjuntos regionais em cache. As 7.342 localidades de `world-places.json` são carregadas sob demanda e filtradas pela seleção e viewport. Essas camadas fornecem geometria e pontos; não criam simulação estadual ou urbana.

O terreno pixel original usa base de 2.048 × 1.024 pixels e 72 blocos de 900 × 900 em grade mundial 6 × 12. Há no máximo oito texturas de detalhe residentes e duas transferências simultâneas. Natural Earth II participa somente da classificação na autoria; suas cores não determinam a máscara física de água. Costa e polígonos de água possuem provider vetorial próprio; linhas de rios não se tornam áreas por inferência. `verify-assets.mjs` confere arquivos, cópias, hashes e bounds, distinguindo proveniência de arquivo efetivamente verificado.

O panorama inicial não possui nomes. O país selecionado pode receber seu rótulo nessa escala; os demais nomes aparecem a partir de zoom 3, por prioridade. Limites regionais aparecem no país selecionado a partir de zoom 3, nomes regionais a partir de 5 e localidades a partir de 8. O desenho limita o total a 20 rótulos, até 12 de cidades, e o cache a 64 textos. A interface usa fonte base de 16 px e não mostra diagnósticos técnicos no HUD normal.

As divisas nacionais têm um único passe preto, sólido e contínuo, sem halo ou tracejado; a seleção usa discretamente mais espessura. A simplificação distante é somente de exibição, sem mudar hit testing ou máscara física. Os sete índices nacionais usam cinco classes sintéticas próprias. A camada de renda preenche as 27 UFs com observações IBGE/2025 e cinco faixas editoriais em reais mensais por pessoa; ausência de dado não é zero, e renda domiciliar não é PIB nem patrimônio.

A luz regional amostra uma grade histórica NASA Black Marble 2016 de 360 × 180 valores, com recorte pela união terrestre/água vetorial. É intensidade visual do composto, não radiância calibrada ou índice econômico. Um quad mundial desaparece entre zooms 16 e 48 e não contribui a partir de 48, mesmo sem seleção/edifícios. O detalhe ilumina somente fachadas e vias existentes, sob teto combinado de 415 fachadas + 96 segmentos de vias + um quad = 512 primitivas. A máscara é preparada e reutilizada; câmera/fase não a recalculam. [Recorte e validação WebGL](evidence/regional-lighting-integration-2026-10-22.md).

O relógio visual de 480 segundos é independente do mês. `cycleEnabled:false` conserva a fase e fornece dia uniforme ao terreno, nuvens, luzes e áudio. A pausa congela a fase e permanece independente; a preferência Sempre dia é persistida localmente, fora do save. A cena publica a mudança de iluminação também em movimento reduzido, sem criar outro laço contínuo.

O áudio compartilha esse campo de iluminação e usa sondas geográficas limitadas a quatro atualizações por segundo, sem outro relógio solar. Um único AudioContext, ativado por gesto explícito, comporta até quatro bases procedurais, duas gravações naturais e uma voz musical. **Elementary**, Scott Buckley, é um MP3 local original de 5.472.312 bytes sob CC BY 4.0. Volume/mute geral e da trilha são independentes e persistidos; ativação nunca é persistida. Ocultação, cancelamento e desmontagem liberam os recursos. A ativação visível no host não comprova audição humana nem decodificação individual. [Áudio](audio/integration.md), [trilha](audio/music.md).

Esses limites são parâmetros de implementação, não resultados de medição de FPS ou memória. Construções e bairros ilustrativos existem; crescimento urbano ligado à simulação permanece planejado. Contratos detalhados e critérios de inspeção ficam em [`requirements/graphics-and-assets.md`](requirements/graphics-and-assets.md), [vetores](assets/maps.md) e [terreno](assets/terrain.md).

Windows é o alvo inicial do shell. A portabilidade potencial do wrapper não comprova suporte a Linux ou macOS. O runtime WebView2 e seu impacto em memória, inicialização e distribuição precisam de verificação própria. C++ no núcleo não elimina o custo da interface web. Uma prévia no navegador não valida o bridge nem a partida no aplicativo desktop.

## Marcos de produto

- **M0 — fundação:** limites modulares, build headless, contratos básicos, cenário sintético, IA local inicial e persistência testável. A presença de arquivos não conclui o marco.
- **M1 — mapa:** mundo completo, seleção e câmera, dados com procedência, detalhe sob demanda, legibilidade e verificação visual na aplicação. O andamento e os critérios ainda pendentes ficam em `STATES.md`.
- **M2 — vertical de economia:** uma sequência jogável conecta orçamento, educação, qualificação, produção e condições de vida, com salvar/reabrir.
- **M3 — diplomacia:** relações por assunto, memória e uma crise com respostas condicionais e justificáveis.

Os critérios detalhados ficam nos requisitos; a comprovação e o próximo passo ficam em `STATES.md`.

## Decisões relacionadas

- [0001 — monólito modular nativo](adr/0001-native-modular-monolith.md)
- [0002 — IA local dos países](adr/0002-local-country-ai.md)
- [0003 — armazenamento de saves](adr/0003-save-storage.md)
- [0004 — pipeline de mapas](adr/0004-map-pipeline.md)
