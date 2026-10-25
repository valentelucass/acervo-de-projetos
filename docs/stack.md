# Stack completa

Stack atual em 22/10/2026. O estado de validação e os próximos passos ficam em [STATES.md](../STATES.md); a versão integrada desta rodada está na [entrega final](evidence/integrated-game-delivery-2026-10-22.md).

| Área | Tecnologia | Responsabilidade | Situação |
| --- | --- | --- | --- |
| Simulação | C++20 | Mundo, população agregada, políticas, gabinete e passo mensal | Fundação compilada e testada; quatro países sintéticos; nove pastas, três candidatos fictícios por pasta |
| IA dos países | Utility AI em C++ | Prioridade, custo, orçamento e explicação | Fundação testada; diplomacia estratégica ainda planejada |
| Interface | React 19.3.1 + TypeScript 6.0.3 | Duas ilhas compactas no topo, dock de país e seis assuntos internos no dossier; fonte base de 16 px | Seleção/painel separados; referências factuais e governo sintético identificados |
| Mapa 2D | PixiJS 8.22.0, WebGL | Mundo pixel, câmera 2:1, zoom máximo 256/foco padrão 192, seleção, LOD e poucos rótulos | Nuvens geográficas e escala urbana integradas; smoke/QA finais em STATES.md |
| Build frontend | Vite 8.3.5 + plugin React 6.1.2 | Recursos estáticos locais e prévia de desenvolvimento | Build aprovado |
| Host desktop | C++ + webview 0.12.0 + Microsoft WebView2 | Janela Windows, ícone ICO e bridge local | Compilado, smoke 0 e jornadas de UI/política/save/mapa conferidas |
| Persistência | SQLite 3.54.1 | Saves transacionais, schema 2 e migração explícita de v1 | Gabinete persistido; round-trip, rollback e load inválido sem substituir a campanha aprovados |
| Contratos | JSON Schema + tipos TS + validação C++ | API v1 aditiva; uint64 como texto; política com mês esperado; gabinete com mês e revisão esperados | C++ autoritativo; custos, elegibilidade, candidatos e efeitos no snapshot; comandos `cabinet.candidates`, `cabinet.appoint`, `cabinet.dismiss` |
| Referências de países | Catálogo JSON tipado, SVGs locais e helpers Node offline | 258 unidades; 246 bandeiras/símbolos e 12 marcadores explicados | Separado dos quatro cenários sintéticos |
| Estatísticas factuais | World Bank WDI, snapshot JSON local | 216/258 unidades; população, PIB, PIB por habitante e área com ano/unidade/fonte por valor | Brasil: 212.812.405 habitantes/2025; cobertura e anos diferem por série; ausência distinta de zero |
| Renda das UFs | IBGE, PNAD Contínua 2025, JSON local | 27 UFs; rendimento nominal mensal domiciliar por pessoa em reais | Cinco faixas editoriais próprias; sem confundir com PIB ou índices sintéticos |
| Retratos e lideranças | Atlas original PNG e referências fotográficas locais com créditos | 16 personagens fictícios para gabinete e 12 lideranças reais datadas | Identidades factuais separadas da campanha; fotos carregadas somente quando necessárias |
| Identidade | PNG pixel art, favicon e ICO 16–256 | Marca na UI e recurso do Windows | Integridade verificada e aparência nativa observada |
| Física geográfica | ADM0 detalhado, lagos NE e suplemento OSM pinado | Costa,1.355 feições NE e quatro relações regionais; rios sem largura inferida | Independente de RGB e UFs; cartografia generalizada, ODbL creditada |
| JSON nas bordas | nlohmann/json 3.12.0 | Comunicação do host | Fixado; fora do domínio |
| Build nativo | CMake 4.4.4 + Ninja 1.13.2 | Alvos modulares, build e CTest | Headless e desktop Windows aprovados |
| Compilador local | LLVM-MinGW 20261020, Clang 23.1.4 | Executáveis Windows UCRT | Portátil, sem instalação global |
| Build web e vetores | Node 24; npm e package-lock | Dependências, preparo GeoJSON e verificação de assets | Node 24.21.0 utilizado; ausente dos requisitos da partida |
| Testes frontend | Vitest 5.0.5 | Bridge, gabinete, referências, geometria, foco, layouts urbanos, nuvens, iluminação e áudio | Gate global 596/596 em 55 arquivos; retestes focais posteriores discriminados na entrega integrada |
| Testes nativos | CTest | Domínio, banco, headless, bridge e Promises | 5/5 aprovados na revisão atual |
| Lint | ESLint 10.13.0 + typescript-eslint 8.72.0 | Consistência de TypeScript | Aprovado |
| Geometria mundial | Natural Earth v5.1.2, ADM0 50m/10m | 258 unidades com catálogo idêntico nos dois níveis | Incorporada e verificada; domínio público |
| Subdivisões | Natural Earth ADM1 10m + snapshot API oficial IBGE | 4.596 regiões em 251 arquivos; Brasil com 27 UFs oficiais | Sob demanda, cache máximo de dois países; API IBGE sem ano de referência declarado |
| Localidades | Natural Earth populated places 10m, mesmo tag | 7.342 pontos, filtrados pela seleção e viewport | Carregamento sob demanda; até 12 nomes de cidades |
| Terreno pixel original | Preparador procedural, seed 713029, paleta e sombras próprias | Base PNG 2048 × 1024 e 72 PNGs globais 900 × 900 | Publicado; oito tiles residentes e duas solicitações; Natural Earth II só classifica referências de autoria |
| Autoria raster opcional | Python 3.12.14 + Pillow 12.3.0 + NumPy 2.3.5 | Regeneração de terreno pixel e metadados | Ferramentas de autoria; não exigidas no build normal ou partida |
| Integridade dos assets | Node, SHA-256 e manifesto versionado | Conferir arquivos, publicação, caminhos e cobertura; preparador offline de referências | 790 arquivos, 349 entradas verificadas, 296 cópias e dois registros somente de procedência |
| Sprites, água e nuvem originais | image_gen na autoria; PNG e frames locais | Atlas v2 de seis objetos individuais 1536 × 1024, água 1254 × 1254 e nuvem 1774 × 887 | PNGs originais preservados; prompts e procedência registrados |
| Escala urbana | Gerador TypeScript puro + PixelCityLayer | Layouts determinísticos por identidade, capital e importância cartográfica; quadras, centros, parques e indústria | Até 18 localidades candidatas; 2.400 sprites visíveis e retidos após trim; sem população real inferida |
| Chão genérico local | UrbanGroundLayer, Canvas, PixiJS, máscara vetorial e material artístico normalizado | Células mundiais de 1°/2°/4° a 256 px/grau, relevo ilustrativo, clareiras e vegetação | Cache de 16 chunks, preparo cooperativo, até 4.000 árvores; sombras não determinam água |
| Nuvens geográficas | WorldCloudLayer + gerador TypeScript puro | Grupos de3–5 peças do mesmo tipo, vento leste e crossfade por escala; cache por célula | Até 6 grupos/24 sprites físicos, atualização visual até 30 Hz, sem parallax de pan |
| Materiais e iluminação | Filtros/quad WebGL, presets e ciclo TypeScript puro | Três modos, penumbra geográfica, sete índices nacionais em cinco classes e divisas pretas sólidas | Ciclo visual 480 s, um RAF, snapshots React até 2 Hz; Sempre dia persistido e independente da pausa |
| Luz regional | NASA Black Marble 2016, grade local 360 × 180 e máscara física vetorial | Intensidade visual histórica em um quad; fade entre zoom 16 e 48, zero a partir de 48 | Teto combinado: 415 fachadas + 96 segmentos de vias + 1 quad = 512 primitivas; não é radiância calibrada nem indicador econômico |
| Ambiência e trilha | Web Audio, ruídos procedurais, MP3 naturais CC0 e música CC BY 4.0 | Mix geográfico, gesto explícito, ganhos/mutes separados e preferências locais | Até quatro bases + duas gravações + uma voz musical; quatro gravações naturais totalizam 1,76 MB; Elementary/Scott Buckley tem 5.472.312 bytes |
| Amostra costeira | PixiJS, água desenhada, máscara física vetorial e sprites | Santos ilustrativo, costa/lagos documentados, ruas menores e animação visual | Foco padrão 192/máximo 256; sem simulação urbana ligada à economia |
| Assets candidatos | Kits Kenney 2D CC0 | Cidades e construções futuras | Pesquisados; não incorporados |
| IA generativa opcional | llama.cpp, backend Vulkan | Futuras propostas/textos diplomáticos | Pesquisa; sem modelos baixados |
| Editor | VS Code | Código, tarefas, testes e depuração | Configuração compartilhada |
| Integração contínua | GitHub Actions | Headless com sanitizers, frontend/assets e testes do pipeline IBGE | Configurada; execução remota ainda não registrada |

TypeScript 6.0.3 respeita o peer range do typescript-eslint 8.72.0. Dependências do frontend usam lockfile; fontes e dependências nativas usam versões e hashes fixados. Alterações devem atualizar os contratos e verificações afetados.

A partida é local, com recursos web estáticos hospedados por WebView2 e simulação C++ autoritativa. Node, Vite servidor, Python, NumPy, serviço HTTP e modelos generativos não são requisitos da partida. image_gen produziu os recursos na autoria; a aplicação não chama o serviço. WebView2 continua sendo um runtime necessário no Windows, com processos e consumo próprios; C++ no núcleo não elimina o custo da interface web.

O volume visual usa sprites e sombras 2D, sem malhas 3D. O usuário aprovou cores, mar e árvores desta direção; build, smoke e cenas prioritárias foram conferidos no host nesta integração. Aprovação artística final e métricas de desempenho continuam distintas dessa inspeção. M1 permanece em andamento, com o fechamento atualizado em [STATES.md](../STATES.md).

O gate global aprovou TypeScript da aplicação e dos testes, ESLint, 596 testes frontend e CTest 5/5. Passaram também 13 verificações de ferramentas, 76 do inicializador e 13 testes Node de dados. As evidências de WebGL e os retestes focais posteriores ao gate global são separados do smoke e QA nativo. Não houve benchmark de FPS/memória nem audição humana nesta rodada.

## Organização e preparo

`frontend/src/main.tsx` é a única entrada na raiz de fontes. `app/` compõe a interface; `core/native/` contém bridge, hook do estado nativo e prévia; `features/countries/`, `features/cabinet/` e `features/map/` agrupam as funcionalidades; `audio/` conserva a ambiência e a música. O domínio C++ está em `backend/src/domain/`, com headers públicos em `backend/include/atlas/backend/domain/`. A reorganização de 112 arquivos teve reparos de imports/includes e verificação global; não acrescenta outra camada de simulação.

`tools/prepare-reference-assets.mjs` confere pins SHA-256/tamanho e publica **22 recursos locais** de estatísticas, renda, luzes, retratos, lideranças e trilha. Integra o build após o catálogo e antes do verificador global. A atualização de fontes é uma etapa deliberada de autoria; build normal e partida não consultam WDI, IBGE, NASA ou serviços musicais.

## Contratos de produto

O gabinete apresenta nove pastas inicialmente vagas, três perfis fictícios por pasta e permanência até demissão/substituição, sem expiração automática. Nomear custa 1,00; substituir, 1,75; demitir, 0,75 do tesouro sintético. Essas ações não avançam o mês; efeitos e problemas de permanência são processados pelo C++. A migração SQLite v1→v2 preserva o restante da campanha e cria o gabinete vazio. Detalhes em [gabinete](evidence/cabinet-engine-2026-10-22.md).

As estatísticas nacionais não recalibram a campanha. População cobre 216 unidades em 2025; PIB e PIB por habitante cobrem 213 com anos de 2011–2025; área cobre 213 com anos de 2023–2024. O dossier conserva o ano individual e a origem. A renda estadual tem faixas editoriais, não classes oficiais de pobreza ou riqueza. A luminosidade NASA representa a intensidade visual do composto de 2016, sem equivalência com radiância calibrada, riqueza ou consumo atual. [Referências nacionais](assets/country-reference.md), [renda](assets/brazil-household-income.md), [luz histórica](assets/night-lights.md).

O áudio usa um único contexto e ativação explícita. O volume geral inicial de 45% multiplica a trilha inicial de 18%; volumes e mutes são persistidos, ativação não. A faixa integral **Elementary**, Scott Buckley, repete com fades e crédito **CC BY 4.0**, sem chamadas remotas. A interface nativa mostrou ativação e créditos; isso não comprova audição nem decodificação individual. [Trilha](audio/music.md).

`PixelWorldLayer` coordena `PixelCityLayer` e `WorldCloudLayer`. As nuvens são filhas do mundo e acompanham sua câmera; vento e identidade não dependem do pan ou de posições da janela. O mecanismo limita atualização visual a 30 Hz e pausa com página oculta ou movimento reduzido. Câmera e animação ficam fora da árvore React por quadro.

O catálogo de autoria preserva quatro tipos, com três ativos no runtime após a retirada de compact-cumulus. Somente os três ativos são carregados. A v3 de thin-sparse mantém 2100 × 749 com pontas niveladas; a alternância usa apenas espelhamento horizontal estável por peça. O campo local tem dimensões 2× e conserva o teto global de 24 sprites/seis grupos. O pacote nativo isolado e a situação do dist de desenvolvimento estão registrados na [integração de 22/10](evidence/cloud-launcher-integration-2026-10-22.md).

`urban-layout.ts` usa offsets locais em graus e prioridades de arte. A revisão orgânica mantém 159 peças em São Paulo, com sete centros/manchas e 36 vias, e 77 em Brasília. Ruas curtas, rotação e jitter substituem a grade rígida; números são anteriores ao LOD/culling e não representam cadastro urbano ou habitantes. Localidades pequenas mantêm a mancha quando o LOD ainda não oferece edifícios. O orçamento de 2.400 sprites urbanos vale também para a retenção após a atualização; árvores, nuvens e amostra costeira têm limites separados. A fumaça genérica reutiliza até seis emissores/18 puffs; Santos mantém sete puffs próprios, no mesmo relógio visual.

O chão genérico deriva classes visuais da própria base original já distribuída, sem nova referência externa no runtime. Vegetação, seco, deserto, gelo e rocha orientam a decoração; brilho alto isolado não caracteriza neve. A classificação física de terra/água é vetorial conforme ADR0007, sem inferência por RGB. A água artística original permanece imutável. Esses parâmetros e os limites de cache controlam trabalho previsto; não comprovam FPS, memória ou latência. Medições e evidências pertencem a [STATES.md](../STATES.md). Subdivisões, miniaturas e chão local não implementam economia regional ou crescimento urbano.

## Fontes e configuração

- [React](https://react.dev/learn/build-a-react-app-from-scratch), [TypeScript](https://www.typescriptlang.org/) e [Vite](https://vite.dev/guide/).
- [PixiJS](https://pixijs.com/), [webview 0.12.0](https://github.com/webview/webview/tree/0.12.0) e [WebView2](https://learn.microsoft.com/microsoft-edge/webview2/).
- [SQLite](https://www.sqlite.org/), [CMake](https://cmake.org/about/), [Ninja](https://ninja-build.org/) e [LLVM-MinGW](https://github.com/mstorsjo/llvm-mingw).
- [Natural Earth e seus termos](https://www.naturalearthdata.com/about/terms-of-use/), [API de Malhas IBGE](https://servicodados.ibge.gov.br/api/docs/malhas?versao=3), [contrato vetorial](assets/maps.md) e [terreno](assets/terrain.md).
- [Direção de arte](art-direction.md), [autoria de sprites/nuvem](../assets/art/miniatures/README.md), [ADR 0005](adr/0005-pixel-miniature-world.md) e [ADR 0006](adr/0006-world-clouds-and-urban-scale.md).
- [Utility AI](https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter09_An_Introduction_to_Utility_Theory.pdf) e [llama.cpp](https://github.com/ggml-org/llama.cpp).

Versões frontend estão em `frontend/package.json` e no lockfile. Dependências nativas e ferramentas ficam fixadas em `cmake/dependencies.cmake` e `scripts/bootstrap.ps1`; assets, em `assets/manifest.json` e nos preparadores.
