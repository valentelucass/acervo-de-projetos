# Atlas of Influence

Jogo de estratégia geopolítica contemporânea sobre desenvolvimento, autonomia e influência.
Mapa mundial completo, com Brasil, Estados Unidos, Canadá e Cuba como os quatro casos iniciais de simulação.

**Fundação implementada; campanha e avaliação artística continuam em evolução.** React/TypeScript e PixiJS apresentam mundo original, detalhe por zoom, cidades ilustrativas e três estilos ativos de nuvens geográficas, ligados ao núcleo C++ por WebView2. Os modos **Atlas Vivo**, **Operações** e **Cidades ao anoitecer** compartilham a câmera e o ciclo geográfico de oito minutos. **Sempre dia** mantém iluminação diurna em todo o mundo, preserva a fase para retomada e é uma preferência local persistida, independente da pausa e do mês da campanha. As divisas nacionais usam uma linha preta contínua, sem halo ou tracejado.

O gate integrado de 22/10 aprovou **596/596 testes da interface em 55 arquivos**, TypeScript da aplicação e dos testes, lint e **CTest 5/5**. Também passaram 13 verificações de ferramentas, 76 do inicializador e 13 testes Node de dados. O verificador de assets conferiu **790 arquivos, 349 entradas e 296 cópias publicadas**, distinguindo dois registros somente de procedência. Ajustes visuais posteriores receberam retestes focais; build, smoke e QA nativo estão discriminados na [entrega integrada](docs/evidence/integrated-game-delivery-2026-10-22.md). Esses resultados não são um benchmark de FPS/memória nem aprovação auditiva humana. [Estado canônico](STATES.md).

O menu de mapa reúne **Visual**, **Indicadores** e **Som**. Os sete índices nacionais da campanha têm cinco classes fortes e famílias de cor próprias; ausência de dado permanece distinta de zero. **Renda das UFs** usa separadamente as observações IBGE de 2025 das 27 UFs, em reais mensais nominais por pessoa, com cinco faixas editoriais. A luz regional usa intensidade visual histórica NASA Black Marble 2016: um quad desaparece entre zoom 16 e 48 e fica exatamente zero a partir de 48. No detalhe restam fachadas e vias desenhadas. O teto combinado é **415 fachadas + 96 segmentos de vias + 1 quad regional = 512 primitivas de iluminação**. A grade NASA não mede riqueza ou desenvolvimento atual nem radiância calibrada. [Luz e recorte físico](docs/evidence/regional-lighting-integration-2026-10-22.md), [indicadores](docs/evidence/strong-indicators-2026-10-22.md).

Som ambiente e trilha são opcionais, ativados por clique. **Elementary**, de Scott Buckley, é distribuída localmente sob **CC BY 4.0**, com crédito e arquivo original de 5.472.312 bytes. Som geral e música têm volume/mute próprios persistidos; a ativação exige novo gesto a cada sessão. Há no máximo quatro bases procedurais, duas gravações naturais e uma voz musical simultâneas. [Integração de áudio](docs/audio/integration.md), [trilha e licença](docs/audio/music.md).

O catálogo geográfico tem 258 unidades, incluindo dependências e áreas especiais: 246 com bandeira/símbolo identificado e 12 com marcador explicado. Referências estatísticas do Banco Mundial cobrem **216 unidades**, com fonte, unidade e ano por indicador; o Brasil mostra **212.812.405 habitantes, referência 2025**. Nem todas as métricas têm o mesmo ano ou cobertura. Doze lideranças reais possuem referências datadas e fotos atribuídas, independentes dos personagens fictícios da campanha. Ausências não são preenchidas por estimativas próprias. [Fontes nacionais](docs/assets/country-reference.md), [renda estadual](docs/assets/brazil-household-income.md), [retratos](docs/evidence/portraits-reference-2026-10-22.txt).

Brasil, EUA, Canadá e Cuba continuam sendo os quatro casos com população, economia, políticas e gabinete **sintéticos de demonstração**. Referências factuais não recalibram esses valores nem substituem o save. Limites estaduais, localidades e construções ilustrativas estão presentes; crescimento urbano ligado à economia, cidadãos individualizados, guerra e diplomacia completa permanecem planejados.

O mapa começa com a visão mundial limpa. O HUD usa duas ilhas compactas no topo e um dock contextual de país. Clicar em uma área abre um dossier com seis assuntos internos: **Visão geral, Economia, População, Desenvolvimento, Território e Relações**. X fecha o dossier e mantém a seleção e o dock. Escape fecha interfaces antes de limpar a seleção. A busca de Nações encontra nomes, códigos e capitais; o filtro Cenário jogável reúne os quatro países com governo simulado. Fatos aparecem antes da campanha, que fica recolhida por padrão nos assuntos pertinentes.
Em **Desenvolvimento**, cada política mostra custo, disponibilidade e motivo enviados pelo C++. **Aplicar e avançar mês** executa a política do país selecionado e avança um mês para todos, com IA nos outros países. O avanço comum mantém a IA em todos. A prévia web permite explorar os painéis; decisões, saves e avanço exigem o aplicativo nativo.
O **Governo da campanha** oferece nove ministérios e três candidatos fictícios por pasta, com retratos de um atlas de 16 personagens. Nomear, substituir e demitir têm custos explícitos, não avançam o mês e exigem mês/revisão atuais. Ministros permanecem até remoção ou substituição, com efeitos mensais e problemas após seis/doze meses. Novas campanhas e saves v1 migrados começam com pastas vagas. O save SQLite v2 preserva o gabinete; carregar uma campanha inválida não substitui o estado atual. [Regras e contrato](docs/evidence/cabinet-engine-2026-10-22.md).
Em **Território** do Brasil, **Explorar litoral de Santos** enquadra a amostra local. Os atalhos **São Paulo**, **Brasília** e **Recife** permitem conferir outras composições. Costa e posição seguem a cartografia; ruas, bairros, porto e distribuição das peças são composições visuais, não um levantamento urbano. A direção escolhida é [Cidades em miniatura](docs/art-direction.md): renderização 2D com sprites e sombras que sugerem volume, sem cena de malhas 3D.

A câmera preenche a janela e limita o afastamento para não mostrar o fundo externo ao mapa. As nuvens formam grupos de 3–5 peças do mesmo tipo, com vento para leste e pool total de 24. As construções aparecem por escala, com orçamento limitado; detalhes e cidades não são instanciados para o planeta inteiro. A paleta artística é independente da geometria de terra/água: ADM0 detalhado, lagos vetoriais e quatro complementos regionais documentados. A primeira preparação local pode exibir o macro ampliado até as camadas ficarem prontas; o preparo é cooperativo, sem promessa de FPS ou precisão cadastral. [Validação integrada](docs/evidence/integrated-checkpoint-2026-10-22.md).

## Abrir o jogo no Windows

Dar duplo clique em **`iniciar-atlas-of-influence.bat`**.
Na primeira execução, o inicializador prepara ferramentas portáteis, instala dependências do frontend,
compila a base e abre a aplicação. É necessária internet para preparar os componentes; a partida será local.
Node.js 24 e o runtime Microsoft Edge WebView2 precisam estar disponíveis.

Se o jogo já estiver aberto, o mesmo inicializador reutiliza a janela existente, sem recompilar. Para recompilar com `-Rebuild`, salve a partida e feche o jogo antes; o script confere isso antes de preparar assets ou tentar alterar o executável.

Depois de alterar código, recompilar e iniciar:

```powershell
.\iniciar-atlas-of-influence.bat -Rebuild
```

O host de desenvolvimento serve o frontend/dist atual. Usar -NoBuild apenas reutiliza o executável; não compila mudanças da interface. Abrir pelo inicializador também prepara o ambiente das DLLs do toolchain. O executável isolado ainda não é uma distribuição portátil.

O build e os compiladores ficam em `%LOCALAPPDATA%/AtlasOfInfluence/`, fora do OneDrive.
O inicializador guarda os caminhos físicos em `.local/toolchain.json`, inclusive quando preparado dentro do Codex, e confere/repara ferramentas incompletas antes de compilar. Isso permite reutilizar a instalação pelo PowerShell externo. [Reparo do caminho do CMake](docs/evidence/launcher-path-repair.md).
Os saves pessoais usam o caminho definido no host nativo, também fora do repositório.
O primeiro bootstrap baixa aproximadamente 250 MB de ferramentas, sem alterar PATH global ou registro.

## Desenvolvimento

```powershell
.\scripts\bootstrap.ps1
.\scripts\build.ps1 -Headless
.\scripts\test.ps1 -Headless
.\scripts\build.ps1
.\scripts\test.ps1
```

Prévia web da interface (sem simulação C++ conectada):

```powershell
npm.cmd --prefix frontend ci
node tools/prepare-maps.mjs
node tools/prepare-country-catalog.mjs
node tools/prepare-branding.mjs
node tools/prepare-reference-assets.mjs
node tools/verify-assets.mjs
npm.cmd --prefix frontend run dev
```

Em outros sistemas, o núcleo headless pode ser configurado com CMake; o suporte de produto inicial é Windows.
Uma janela no navegador não comprova integração desktop, saves ou simulação.
O terreno, os vetores e os sprites preparados são locais. Python/Pillow/NumPy são usados somente na autoria do terreno; não são requisitos da partida ou do build normal. A geração das peças com IA também acontece na autoria, sem chamada a um serviço generativo durante o jogo.

## Organização

| Pasta | Conteúdo |
| --- | --- |
| `backend/src/domain/` e `backend/include/atlas/backend/domain/` | Regras, estado do mundo, gabinete e IA local em C++20 |
| `frontend/src/app/` | Composição da aplicação e estilos globais |
| `frontend/src/core/native/` | Bridge tipado, estado nativo e prévia |
| `frontend/src/features/` | Países, gabinete e mapa, separados por responsabilidade |
| `frontend/src/audio/` | Ambiência, trilha, preferências e ciclo de vida |
| `frontend/native/` | Host C++/WebView2 e comunicação local |
| `database/` | Adaptador SQLite e migrações |
| `shared/contracts/` | Contratos versionados da comunicação |
| `assets/` e `data/` | Mapas/arte com licenças e cenários identificados |
| `tools/`, `scripts/` | Pipeline de assets e automação |
| `tests/`, `benchmarks/` | Validações e medições reproduzíveis |
| `docs/` | Arquitetura, requisitos, decisões e evidências |

Começar por [STATES.md](STATES.md), [AGENTS.md](AGENTS.md), [stack completa](docs/stack.md)
e [arquitetura](docs/architecture.md). A divisão entre os chats está em [coordenação da equipe](docs/engineering/team-coordination.md).

A reorganização moveu 112 arquivos e ajustou os imports/includes; somente `main.tsx` permanece na raiz de `frontend/src`. O preparador de referências valida os pins do manifesto e publica offline dados, retratos e áudio antes do build. Não atualiza fontes remotas durante a partida.

## Licenças

A licença do código e da arte autoral do produto ainda não foi escolhida.
Dependências e assets externos conservam suas próprias licenças; ver [avisos](THIRD-PARTY-NOTICES.md).
