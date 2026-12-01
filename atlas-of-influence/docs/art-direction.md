# Direção visual — Cidades em miniatura

**Escolha e implementação autorizadas pelo usuário:** imagem 3, “Cidades em miniatura”, incluindo as nuvens. A base reproduzível está implementada com terreno pixel original, sprites urbanos e uma amostra costeira de Santos. Na revisão de 21/10/2026, o usuário aprovou as cores, o mar, as árvores e a direção das cidades; pediu corrigir o vínculo das nuvens ao mapa, o enquadramento e o porte urbano, especialmente de Brasília. Essa aprovação não encerra M1 nem comprova fidelidade integral em todas as escalas. A apresentação do atlas Natural Earth II foi substituída como fundo de jogo.

![Conceito escolhido: Cidades em miniatura](../assets/art/concepts/pixel-miniature-cities-v1.png)

## Brief

Vista ortográfica 2D com pixel art nítida. Relevo, sprites e sombras sugerem volume nas montanhas, vegetação e construções. A referência a “3D” foi interpretada como esse volume aparente em sprites 2D, coerente com o conceito escolhido; não houve mudança de stack nem adoção de malhas ou câmera 3D. A paleta combina oceano azul profundo e água costeira turquesa, verdes variados, areia clara, rocha terrosa e construções brancas com coberturas quentes.

As cidades são modernas: bairros, prédios, vias, pontes, porto, instalações industriais e pequenas embarcações. A geografia macro deve seguir o mundo real; terreno e detalhes locais recebem composição estilizada, sem pretensão de reproduzir cada rua ou edifício real. A imagem de conceito não é uma fonte cartográfica factual.

Nuvens brancas compõem uma camada animada própria, com movimento suave e densidade controlada para preservar a leitura do mapa. As nuvens surgiram na geração sem pedido expresso no prompt e foram aceitas pelo usuário. O HUD permanece mínimo e contextual. Os títulos dos três quadros pertencem à apresentação do conceito e não definem a interface do jogo.

**Resumo da intenção do prompt:** três escalas conectadas — mundo, região e cidade — com uma região costeira brasileira, pixel art nítida, relevo com volume aparente, cidades e construções contemporâneas e mar; sem HUD de jogo nem nomes geográficos sobre o mapa. Os únicos textos solicitados foram os títulos de apresentação dos quadros e da opção.

## Base implementada

O terreno mundial é pintura procedural determinística: base 2048 × 1024 e 72 blocos PNG de 900 × 900. Geometrias reais delimitam a terra; paleta, copas, faixas costeiras, sombras e picos são desenhados pelo preparador original. Natural Earth II fornece apenas classes amplas de bioma/contraste. Nenhum pixel do atlas ou deste conceito é usado como fundo pronto. O relevo é ilustrativo, sem elevação medida; ver [terreno e procedência](assets/terrain.md).

O atlas ativo `assets/art/miniatures/miniature-world-v2.png` contém seis objetos individuais originais image_gen: árvore, pico, casa, torre, galpão e navio. Tem 1536 × 1024, alpha real e frames medidos sem alterar o PNG. O [registro da revisão](../assets/art/miniatures/revision-v2.md) conserva prompts e referência. A aplicação usa PNG e JSON locais; v1 permanece como estudo.

As localidades genéricas agora têm composições determinísticas de porte metrópole, capital, regional ou menor, com quadras, centro, vias, parques e indústria periférica. A seleção admite até **18 localidades** do país em foco e até **2.400 sprites urbanos visíveis e retidos**, com detalhe revelado por escala. Localidades pequenas conservam uma mancha urbana antes de haver edifícios no nível de detalhe. O mapa mundial não desenha toda a construção existente no catálogo.

São Paulo tem composição policêntrica; Brasília conserva eixos e bairros de capital planejada. A revisão orgânica removeu a grade retangular completa, usando vias sinuosas, ramificações, fechamentos irregulares e agrupamentos compactos. A referência dos testes usa 211 peças em São Paulo e 101 em Brasília, antes de máscara, LOD e culling; são fotografia da arte, não metas ou população. O painel oferece acesso a Santos, São Paulo, Brasília e Recife. As dimensões pertencem ao espaço geográfico, evitando edifícios gigantes ao aproximar.

Santos conserva a água original image_gen, aplicada em 36 sprites compartilhados e espelhados com contraste moderado; solo e costa pela máscara unida de UFs IBGE, com fallback geográfico brasileiro. Não há praia nas bordas internas dos estados. A cena aparece a partir de zoom 128 quando o enquadramento está contido na área preparada. Ruas, árvores e edifícios são composição persistente; São Paulo usa o mesmo gerador orgânico. Barcos e fumaça têm animação visual. Fora da amostra, até seis indústrias alocadas recebem dezoito puffs pequenos reutilizados, no relógio visual existente. Limpar seleção política preserva a paisagem.

Fora da amostra costeira, chão local e árvores usam células mundiais estáveis de 1°, 2° ou 4°, a 256 pixels por grau, com cache de **16 chunks** e preparo de um por quadro de animação. A paleta vem da própria base original; desertos e gelo não recebem árvores. A camada genérica tem limite próprio de **4.000 árvores**, seleção por área visível e densidade por escala. A areia clara do Saara deixou de receber a classificação de neve baseada só em brilho; ver [terreno e procedência](assets/terrain.md).

A câmera usa zoom relativo mínimo **1**, com escala inicial uniforme que cobre a janela e pan limitado ao mundo: não afasta até revelar um retângulo de mapa sobre margens azuis. Janelas com proporção diferente de 2:1 recortam parte da extensão, preservando as proporções; pan permite explorar as bordas que não cabem. O máximo é **256**, com foco local padrão **192**. Esses multiplicadores não são medidas de resolução ou desempenho.

A camada de nuvens usa `cloud-v1.png`, peça original image_gen de 1774 × 887 com alpha real, publicada em `frontend/public/art/`. As nuvens são filhas do contêiner mundial: posição e dimensões geográficas persistem durante pan e zoom. Vento depende da identidade e tempo visual, com deslocamento limitado; campos macro, regional e local se alternam por transição de escala. O pool tem no máximo **24 sprites visíveis e alocados**, sem recircular pela borda da janela. A atualização visual compartilhada é limitada a 30 Hz e pausa quando a página está oculta ou o usuário prefere movimento reduzido. Nuvens não alteram regras econômicas ou de clima. O [ADR 0006](adr/0006-world-clouds-and-urban-scale.md) detalha a decisão atual e substitui os limites antigos do ADR 0005.

## Validação e próximo passo

Conferir no aplicativo a coerência entre mundo, região, capitais, metrópoles e amostra costeira, o recorte da costa, as transições, o enquadramento sem margens, os sprites transparentes e a legibilidade. O pedido do usuário de evitar quantidade desnecessária de construções é requisito de desempenho: revelar detalhes por escala e aplicar culling e limites, sem preencher o mundo com sprites. O escopo efetivamente inspecionado e eventuais ajustes em andamento ficam em [STATES.md](../STATES.md); limites configurados não substituem observação.

Medir carregamento, tempo de quadro e memória em um benchmark identificado antes de ampliar a produção. A existência das camadas e os testes de código não comprovam fidelidade integral ao conceito, FPS ou consumo de recursos.

O próximo trabalho de produto é ligar construções e evolução urbana à simulação agregada. Os indicadores atuais continuam sintéticos; a cena não representa habitantes individuais, ruas reais, previsão do tempo ou efeitos econômicos das nuvens. Evidências finais ficam em [STATES.md](../STATES.md).

## Proveniência

- Crédito: conceito original gerado para Atlas of Influence pela ferramenta integrada **image_gen**.
- Arquivo de referência: `assets/art/concepts/pixel-miniature-cities-v1.png`.
- Original preservado: `C:/Users/lucas/.codex/generated_images/01a16018-1be9-7722-a3c4-39cacbd5fb69/exec-cacea5d2-5d77-435d-8de2-cc3611ebc0c3.png`.
- SHA-256, idêntico no original e na cópia: `524b0939770a56086976b805959abe80947e4c86d835a87cc7d01b720d1c120b`.
- Status: referência visual escolhida e usada para orientar a implementação; a imagem conceitual não é aplicada diretamente como terreno ou sprite.

## Prompt original completo

```text
Use case: stylized-concept. Create an ORIGINAL visual concept board for Atlas of Influence, a modern geopolitical economy game rendered as crisp 2D PIXEL ART. This is a concept preview, not an existing game screenshot. Landscape image, generous resolution. Three connected equally important panels with very narrow separators, showing consistent increasing zoom into the same Brazilian coastal world: left a South America strategic panorama with Brazil recognizable and faint country/state boundaries; middle a Brazilian coastal region with mountains, rivers, forest, countryside, road and rail networks, and two medium modern cities; right a close view of the SAME region's coastal city, showing recognizable neighborhoods, modest apartment towers, houses, a small industrial district, a working port, roads and patches of trees. The coast, river mouth, city placement, orientation, terrain and palette must be consistent across zooms, like progressively revealing layers in one game. Small neat labels only: "MUNDO", "REGIÃO", "CIDADE". A tiny title strip names the option. No other text or place names, no numbers, no floating icons, no charts, no sidebar, no busy HUD. Top-down orthographic map in every panel, no perspective camera, no photorealism, no satellite imagery, no stock atlas backdrop, no watercolor or smooth vector illustration. Every land, sea, vegetation and building edge must be deliberately drawn pixel art with visible crisp square pixel clusters. Contemporary civilian setting; no castles, medieval buildings, soldiers, fantasy creatures, flags, or military units. Prioritize a believable living world and readable terrain; do not cram the map with gigantic buildings.

Title verbatim "03 · CIDADES EM MINIATURA". Style: exceptionally polished economic city-building PIXEL ART, readable miniature modular structures on an orthographic top-down map. Refined soft greens, warm neutral urban rooftops, calm deep blue sea. Each small modern building has tiny roof details and short consistent cast shadows that give shallow sprite depth while keeping the camera top-down. Show distinguishable residential blocks, rail yard, port cranes, container terminal, factory roofs, elevated tanks and parks connected by coherent roads. Strategic panorama stays sparse, detail emerges gradually, never jump to an isometric camera or photorealistic 3D. Clean precise pixel clusters.
```

