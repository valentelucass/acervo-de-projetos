# Gráficos 2D, mapas e assets

## Direção e escopo atual

O usuário escolheu e autorizou aplicar **Cidades em miniatura**: mapa ortográfico em pixel art, cidades modernas, relevo e construções com volume aparente e nuvens próprias. Aprovou as cores, o mar e as árvores da direção atual, e pediu nuvens geográficas e maior porte urbano, incluindo Brasília. O mundo usa geografia macro real e composição local estilizada. A aprovação desses elementos não comprova fidelidade integral ao conceito nem conclui M1. Não há cena de malhas 3D nem alteração de stack.

React/TypeScript controla painéis; PixiJS desenha mapa, câmera, seleção e camadas. O host C++ incorpora recursos locais por WebView2 no Windows. O panorama inicial tem poucos controles, sem nomes nem painel aberto. A fonte base da interface é 16 px e diagnósticos ficam fora do HUD normal. Seleção e abertura do painel são independentes: X fecha o painel mantendo o país e seus detalhes; Escape fecha interfaces e pode limpar a seleção quando elas já estão fechadas.

## Dados e recursos implementados

| Camada | Recurso | Carregamento e limite |
| --- | --- | --- |
| Países/territórios | Natural Earth v5.1.2; 258 códigos idênticos em `world.json` e `world-detail.json` | 242 geometrias 50m e 16 complementos 10m no nível distante; conjunto 10m no detalhe |
| Terreno original | Pintura procedural com seed 713029, paleta limitada e volume ilustrativo | Base PNG 2048 × 1024 e 72 PNGs 900 × 900; até oito tiles residentes e duas solicitações simultâneas; filtro `nearest` |
| Estados/províncias | 4.596 unidades em 251 arquivos; Natural Earth, com as 27 UFs brasileiras substituídas por snapshot oficial IBGE | Apenas o país selecionado; cache máximo de dois países |
| Localidades | 7.342 pontos Natural Earth em `world-places.json` | Carregamento sob demanda, filtrado pela seleção e viewport |
| Miniaturas urbanas | Atlas original image_gen v2, 1536 × 1024, seis objetos individuais; layouts determinísticos por importância cartográfica e capital | Até 18 localidades candidatas; 2.400 sprites urbanos visíveis e retidos após trim; prioridades por LOD |
| Chão genérico local | Pintura e árvores próprias, máscaras geográficas e classes da paleta da base já distribuída | A partir de zoom 64; células de 1°, 2° ou 4°, 256 px/grau, cache de 16 chunks, um preparo por quadro e até 4.000 árvores visíveis |
| Amostra de Santos | Água original image_gen, solo e costa por máscara unida de UFs, ruas, vegetação, construções, barcos e fumaça | Zoom local a partir de 128, câmera contida na área preparada; foco padrão 192 e limite 256 |
| Nuvens | `cloud-v1.png` original image_gen, RGBA 1774 × 887, em coordenadas do mundo, com vento determinístico e crossfade de LOD | Até 24 sprites visíveis e alocados; atualização visual limitada a 30 Hz |
| Informação temática | Sete balanças sintéticas dos quatro casos de simulação | Legenda contextual; sem completar indicadores de áreas não simuladas |

As 258 unidades incluem dependências e áreas especiais; não são 258 Estados soberanos ou países simulados. Brasil, Estados Unidos, Canadá e Cuba continuam sendo os quatro casos demonstrativos. O mapa é equiretangular 2:1, com zoom máximo 256 e foco local padrão 192. `10m` e `50m` significam escalas 1:10 milhões e 1:50 milhões, não metros por pixel.

Natural Earth não define um cenário político atual nem um censo. A malha brasileira deriva da API de Malhas coletada em 21/10/2026, sem período de referência declarado. O ZIP anual IBGE 2025 é fonte de referência preservada separadamente e não é a geometria do runtime. Contratos e procedência estão em [mapas](../assets/maps.md) e [terreno](../assets/terrain.md).

## Leitura por escala

| Escala da câmera | Apresentação |
| --- | --- |
| Visão inicial | Sem nomes; país selecionado pode receber rótulo |
| A partir de 3 | Nomes de países por prioridade e fronteiras regionais do país selecionado |
| A partir de 5 | Nomes regionais e início das miniaturas genéricas |
| A partir de 8 | Localidades selecionadas, com detalhes de sprites progressivos |
| A partir de 24 | Ruas e edifícios urbanos por prioridade; localidades sem objetos nesse LOD mantêm sua mancha |
| A partir de 64, fora da amostra costeira | Chão genérico preparado por chunks, clareiras urbanas e vegetação conforme a paleta local |
| A partir de 128 na área preparada | Amostra costeira de Santos; terreno local próprio, em vez de somente ampliar o raster macro |

Há até 20 rótulos visíveis no total, sendo até doze nomes de localidades, e 64 textos em cache. Países, regiões e cidades usam 20, 17 e 16 px. Prioridade, viewport e colisão controlam a leitura. `minZoom` da fonte é prioridade cartográfica e não equivale ao multiplicador da câmera. O limite de sprites é independente do limite de nomes.

O botão **Explorar litoral de Santos** usa a mesma posição geográfica do mapa, com foco padrão 192. As peças locais mantêm coordenadas estáveis entre atualizações. A máscara de terra usa UFs IBGE quando disponíveis e ADM0 como fallback. Ruas, edifícios e porto são composição artística, sem promessa de reproduzir ruas reais.

Os layouts genéricos usam os perfis artísticos metrópole, capital, regional e menor, limitados a 600, 280, 100 e 30 objetos. Evitar grade retangular completa: vias sinuosas, ramificações e quadras irregulares conectam bairros compactos, com parques e indústria periférica. São Paulo é policêntrica; Brasília conserva eixos de capital planejada. Os tetos não são metas de preenchimento, e o renderer aplica culling antes de alocar. A posição/importância cartográfica vêm da fonte; as ruas e edifícios são ilustrativos, sem população inferida.

Fumaça industrial genérica usa até seis emissores e dezoito puffs pequenos reutilizados, ancorados no mundo e no relógio visual existente. Escape limpa a seleção política preservando o país explorado, suas cidades e o chão local. Separação de localidades não deve aumentar abruptamente em um limiar de zoom e fazê-las sumir durante a aproximação.

As nuvens são filhas do mundo e mantêm identidade, origem e dimensões geográficas. Pan só muda o enquadramento; zoom aplica a mesma câmera, com crossfade entre campos macro, regional e local. O vento é função do tempo visual, sem parallax de pan ou reposicionamento pela borda da janela. A animação pausa com a página oculta ou movimento reduzido. O limite de 30 Hz não é um resultado de benchmark ou promessa de FPS.

O chão genérico classifica a paleta da própria base original em vegetação, seco, deserto, gelo, rocha e água. Essa classificação orienta arte e densidade, não um modelo climático. Deserto e gelo ficam sem árvores, e areia clara não deve virar neve apenas por ter brilho alto. A água original permanece imutável, reutilizada com repetição espelhada e mistura, sem novas referências externas no runtime.

## Autoria, qualidade e limites

`tools/prepare-maps.mjs` verifica fontes fixadas, publica vetores e integra o preparo brasileiro de `tools/prepare-brazil-regions.mjs`. O último conserva identidades regionais já existentes e valida as 27 UFs, incluindo DF. Geometrias de origem não são recortadas para excluir territórios ou ilhas.

`tools/prepare-pixel-terrain.py` gera a arte raster original com Python 3.12.14, Pillow 12.3.0 e NumPy 2.3.5. Natural Earth II é apenas classificador de bioma/contraste; não fornece pixels do fundo final. Máscaras de regiões físicas orientam picos e sombras simbólicos, sem representar altitude medida. As etapas de autoria não fazem parte dos requisitos da partida ou do build normal.

Os seis sprites e a nuvem foram gerados na autoria com image_gen e publicados localmente. Prompts, referência, alpha e frames estão no [registro de miniaturas](../../assets/art/miniatures/README.md). O conceito original orienta o estilo sem ser ampliado como fundo. Assets de Age of History 3 não foram incorporados.

`tools/verify-assets.mjs` confere arquivos, hashes, cópias, contenção de caminhos e cobertura de tiles. Proveniência de cache é distinta de arquivo distribuído. Os testes IBGE estão integrados à CI; a execução remota ainda precisa de registro. Conferências automatizadas não aprovam por si só a direção artística ou o consumo gráfico.

PixiJS prepara geometria por camada e reutiliza recursos; câmera e animação não atualizam React por quadro. `PixelWorldLayer` coordena cidades e nuvens; o atlas é compartilhado sem transferir ownership para consumidores. O trim dos sprites urbanos limita também a retenção após cada atualização. Chunks, texturas locais, bitmaps, requisições, eventos e animações precisam ser cancelados ou liberados ao desmontar. O backend continua sendo a autoridade da simulação.

Construções presentes são visuais. Crescimento urbano ligado a investimento, produção ou população continua planejado. Não há cidadãos individualizados, malhas urbanas reais, clima ou efeitos econômicos das nuvens. Dados socioeconômicos atuais são sintéticos.

## Revisão regional de 22/10/2026

O usuário pediu luminosidade distribuída em aglomerações/áreas urbanizadas, inclusive onde não existem miniaturas de casas, com maior presença em polos desenvolvidos. A camada regional é uma composição artística, separada das luzes de fachadas/portos alocados. Sua fonte e data devem ser documentadas; importância cartográfica, população, radiância observada e índices de desenvolvimento não são conceitos intercambiáveis. Nenhuma iluminação cosmética cria indicadores regionais ou altera a campanha.

Ao aproximar, a contribuição regional deve chegar exatamente a zero e sair do caminho de desenho, mesmo sem seleção, atlas ou fachadas disponíveis; ficam somente luzes de estruturas efetivamente renderizadas. Esse requisito substitui o fallback macro persistente até zoom 256 da RC2b. Um único contrato de LOD governa fonte e renderer, com transição contínua, posições mundiais estáveis, luz solar local e orçamento explicitamente contabilizado. Nenhuma preparação por fase, novo RAF ou HUD adicional é necessário para esse efeito.

As divisas também precisam preservar continuidade e hierarquia entre países/estados no terreno e na noite. Diagnosticar a composição das camadas e os LODs antes de atribuir o problema à geometria ou engrossar indiscriminadamente. Conferir Brasil norte/oeste/coast e vizinhos, sem deslocar limites nem criar fronteiras políticas falsas.

## Critérios de M1

M1 requer cobertura mundial, seleção utilizável, câmera coerente, detalhes sob demanda, poucos nomes legíveis, procedência e execução conferida no aplicativo Windows. A direção escolhida precisa ser revisada nas transições mundo/região/cidade, na transparência, nas bordas da amostra e no recorte costeiro. Incluir territórios pequenos, áreas internas, antimeridiano, janela menor e fechamento/reabertura do painel. A revisão de nuvens e escala urbana deve conferir também cidade pequena entre LODs, São Paulo, Brasília, deserto/gelo, pan/zoom das nuvens, retenção de sprites e limites dos chunks.

Ensaios anteriores estão na [validação pixel](../evidence/pixel-world-validation.md). Build, smoke e inspeções de nuvens, câmera, cidades orgânicas e chão local estão na [validação integrada](../evidence/world-clouds-urban-biomes-validation.md), com escopo e limites. **M1 continua em andamento**. Memória, inicialização e tempo de quadro precisam de ensaios próprios. O estado atualizado fica em [STATES.md](../../STATES.md).

Decisões: [ADR 0004](../adr/0004-map-pipeline.md), [ADR 0005](../adr/0005-pixel-miniature-world.md) e [ADR 0006](../adr/0006-world-clouds-and-urban-scale.md).
