# Fronteiras e ocupação — três propostas visuais

Data: 22/10/2026, America/Sao_Paulo. Estado: **concepção congelada para escolha de Lucas; nenhuma opção implementada no jogo**.

## Escopo e preservação

Esta frente leu AGENTS.md, STATES.md, README.md, docs/art-direction.md e ADR0007. Não há graphify-out/graph.json no projeto; não foi reconstruído grafo. Trabalho somente em arquivos deste chat, além desta evidência autorizada no repositório. Nenhum commit/push, build, alteração de frontend/dist, runtime, scripts, backend, mapas/PNGs compartilhados ou saves. A partida aberta não foi operada nem fechada.

Os previews são composições de autoria em Canvas, não capturas da partida. A **Costa de Âmbar, Aster, Bruma, Cimo, fronteiras e ocupação são inteiramente fictícios**. A mesma geometria, objetos, cidades, água e enquadramentos são usados nas três propostas; nenhuma guerra atual é representada.

## Comparação entregue

Diretório durável dos artefatos:

`C:/Users/lucas/Documents/Codex/2026-10-22/atlas-of-influence-fronteiras-ocupacao/outputs/`

| Proposta | Leitura | Arquivo |
| --- | --- | --- |
| Hachura diplomática | Tinta suave mantém país original; hachura e triângulo mostram Aster controlando parte de Bruma. | `01-hachura-diplomatica.png` — 1800×1360 |
| Cor suave e duplo contorno | Mancha suave de controle, contorno fino duplo e símbolos de soberano/controlador. | `02-cor-suave-duplo-contorno.png` — 1800×1360 |
| Frente e setores | Terreno mais livre, limites agregados e placas de controle; chevrons reforçam o contato adversário. | `03-frente-e-setores.png` — 1800×1360 |
| Comparação simultânea | As três opções na mesma etapa, com região e detalhe do mesmo recorte. | `comparacao-lado-a-lado.png` — 2100×1490 |
| Exploração interativa | Seleção de estilo, paz/avanços 1–3, regional/detalhe; clique na área lê soberano e controlador. | `fronteiras-ocupacao.html` — independente, sem rede ou dependência da partida |

Cada PNG individual mostra paz e **três avanços: 3 → 7 → 12 dos 24 setores ilustrativos de Bruma**, mais a região e o detalhe da etapa intermediária. Os setores têm áreas desiguais: contagem não é porcentagem territorial. A área geométrica realmente aumenta em todas as etapas, sem saltos de país inteiro.

## Vocabulário e escala territorial

- **Soberania**: país de origem, conservado no cenário; fronteira nacional tracejada e símbolos △ Aster / ○ Bruma / ◇ Cimo.
- **Controle atual**: país que controla o setor neste estado ilustrativo. Na ocupação: **△ A controla · origem ○ B**. Ocupação não implica anexação automática.
- **Limite de controle**: contorno fino claro; pode fechar uma mancha, inclusive no litoral. Não significa frente de combate.
- **Frente atual**: traço dourado grosso somente nas arestas entre setores de Bruma controlados por Aster e setores vizinhos ainda controlados por Bruma. Não inclui costa, borda do mundo, Cimo neutro ou a antiga fronteira ocidental.
- **Setores agregados**: futura malha estável de campanha, com IDs e vizinhança. Países, ADM1 e catálogo geográfico são referências distintas; não viram automaticamente unidades conquistáveis.
- **Zoom**: revela os limites da mesma malha e detalhes da mesma ocupação; não cria setores nem unidades. Na implementação futura, afastar pode reunir polígonos visuais por controlador e aproximar revelar setores. Não há habitantes, edifícios ou militares por pixel.

O protótipo não define tamanho real em km², quantidade mundial de setores, duração de conquista, probabilidades de batalha ou anexação. O número 24 é somente composição para este exercício. A futura malha deverá respeitar costa/ilhas e limites soberanos, separar geometria física de política e manter estado autoritativo no C++.

## Recursos e autoria

Terreno fictício desenhado nativamente com a paleta aprovada do projeto e peças do atlas/água local. Não usa screenshot de cidade real como cenário de invasão. Miniaturas de apresentação foram derivadas pelos frames declarados e redimensionadas com vizinho mais próximo; alpha conservado. Os originais compartilhados permaneceram intactos.

- `frontend/public/art/miniature-world-v2.png`: SHA-256 `23b17ed4ecce5451685f441b31575c4b7af79a523250146a8c6778db70da962a`.
- `frontend/public/art/miniature-world-v2.json`: SHA-256 `7be6920e95573e3ddc724ae6f5303645bd47c2ce9d14fbf2c56cfb0bbc6a43e4`.
- `frontend/public/art/ocean-water-v1.png`: SHA-256 `24a8394cd8773854d5fe0328819f2fd98f6af5b5d39bda36495e7f36dfdad775`.

Árvores, montanhas, casas, torres, indústrias e navios vêm dessas peças autorais do jogo. Água repetida por espelhamento. Solo, rios, vias, costa e distribuição são ilustrativos novos do exercício; não substituem cartografia/arte do runtime. Os previews mantêm a camada política abaixo das peças, com fronteira/frente acima para leitura. Não houve geração nova por IA ou download de arte externa.

O HTML contém os recursos embutidos e o desenho nativo editável, sem fetch, servidor, simulação C++ ou serviço remoto. `proveniencia.json` registra as entradas; `validacao-visual.json` registra geometria, IDs, contagens, áreas e fronteiras adversárias.

## Verificação realizada

- Renderização real em Chrome headless do HTML salvo; PNGs exportados dos canvases, inspecionados em cores e em cinza.
- Revisão independente somente leitura confirmou distinção entre estilos, legibilidade e enquadramento. Corrigidos: países quase iguais, legenda dos símbolos, placas cortadas e confusão do perímetro com a frente.
- Nenhum erro JavaScript observado. Troca de estilo, etapa, zoom e seleção de setor funcionaram. Exemplo observado: `B08 · soberania: ○ Bruma · controle: △ Aster (ocupação)` na etapa 3.
- Etapas aninhadas e ocupação contígua: 0/3/7/12 setores. Área ilustrativa ocupada: 0; 32562,83; 78902,33; 141014 unidades² do desenho, sem interpretação em km².
- Todas as arestas de frente ligam setor ocupado a setor de Bruma não ocupado. Não há aresta externa, costeira ou neutra classificada como frente.
- Layout interativo conferido a 1280 px e a 390 px; a 390 px, largura de conteúdo 390 px, sem rolagem horizontal. Os PNGs grandes e o detalhe são a referência de leitura fina; o mapa reduzido de celular não equivale à escala de jogo desktop.
- Verificação apenas deste protótipo: não foram executados builds/CTests/Vitest do jogo, pois nenhum código de produto foi alterado e a partida deve permanecer aberta.

## Limites e próximo passo

Estudo visual estático por etapas, sem batalhas, logística, diplomacia, paz, anexação, unidades ou persistência reais. Não comprova desempenho, fidelidade geográfica, funcionamento no host WebView2 nem aprovação artística de Lucas. A escolha entre as três opções continua pendente.

Na futura integração, a ocupação precisa de camada própria persistente entre escalas, inclusive junto às cidades; não deve depender do desaparecimento do preenchimento do país explorado. O cache regional atual focado em país explorado não comprova suporte a um teatro binacional; será necessário planejar malha, geometria e carregamento para vizinhos sem ampliar pools por antecipação. Nenhum desses pontos foi implementado nesta frente.

Central avisado sobre os artefatos e o congelamento. README.md e STATES.md permanecem sob responsabilidade da Central.
