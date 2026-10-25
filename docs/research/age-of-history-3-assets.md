# Referências de assets — Age of History 3

Inspeção local em 21/10/2026, somente leitura, na instalação indicada pelo usuário:
`C:\Program Files (x86)\Steam\steamapps\common\Age of History 3`.

O usuário pediu estudar os recursos e melhorar a solução do Atlas, sem copiar e colar o jogo. Este catálogo registra referências técnicas e visuais. Os arquivos da instalação não foram incorporados ao repositório ou ao pacote do Atlas.

## O que existe na instalação

Todos os caminhos abaixo são relativos à instalação de Age of History 3.

| Categoria | Caminho e quantidade observada | O que foi verificado |
| --- | --- | --- |
| Fundo geográfico | `map/Earth3/background/main/`: 32 PNGs | `1_2.png` e `0_0.png`: 2.220 × 2.150 pixels; o primeiro foi inspecionado visualmente |
| Fundo distante | `map/Earth3/background/zoomOut/`: 8 PNGs | `0_0.png`: 2.442 × 2.365; a configuração consultada desabilita essa alternativa, portanto a presença dos arquivos não comprova seu uso atual |
| Texturas de terreno | `map/Earth3/background/overlays/` | Floresta, planície, agricultura, deserto, montanhas e mar; `mountains_tile.png`: 512 × 512, inspecionado visualmente |
| Máscaras de terreno | `map/Earth3/background/overlays/high/` e `low/` | `high/mountains_mask.png`: 4.440 × 2.150; máscara e textura são recursos diferentes |
| Cidades | `gfx/cities/`: 76 PNGs | Conjuntos urbanos vistos de cima; `0.png`: 202 × 162, inspecionado visualmente |
| Cidades fortificadas | `gfx/cities/fort/`: 76 PNGs | Variantes visuais; não demonstram por si só um sistema de evolução urbana |
| Marcadores urbanos | `gfx/cities2/`: 4 PNGs | `city_0.png`: 18 × 18 |
| Ilustrações de edifícios | `game/buildings/buildingsImages/XH/`: 94 PNGs | `79.png`: 180 × 106, inspecionado visualmente; são imagens para cards, não todos os prédios individuais do mapa |
| Elementos de edifícios | `ui/interface/XH/buildings/`: 27 PNGs | Ícones, molduras e ilustrações, incluindo academia, capital e reator |
| Ícones | `ui/interface/{H,XH,XXH}/icons/`: 180 em cada variante | Economia, diplomacia, construção e indicadores, com alternativas de resolução |
| UI e exemplos | `ui/interface/XH/menus/`, `top/`; `ui/tutorial/`: 43 PNGs | Recursos de painéis contextuais e recortes de telas |
| Geometria e posições | `map/Earth3/data/ProvincePoints/`, `cities/cities.json` | Dados separados das imagens; cidades consultadas usam posições no espaço do mapa do jogo |

Os recursos observados são imagens 2D. Não foram encontrados OBJ, FBX, glTF, GLB, Blend ou DAE nos diretórios de arte inspecionados. Isso não prova a ausência desses formatos em qualquer outra instalação ou mod.

## Técnicas que orientam o Atlas

1. Separar geometria política, fundo físico, máscaras, texturas e objetos urbanos. Uma textura de montanhas não informa a altitude real de um local.
2. Dividir fundos grandes em blocos e preparar variantes de detalhe. O carregamento deve considerar o que a câmera vê; copiar o tamanho ou a projeção de outro jogo não é requisito.
3. Manter nomes e fronteiras legíveis ao alterar a câmera. Nomes do Atlas já usam tamanho constante na tela.
4. Usar sprites urbanos com posição, variante e estágio persistentes. A quantidade de sprites disponíveis não substitui as regras de crescimento, os requisitos econômicos ou a ligação com a população.
5. Separar a ilustração de um card da representação de um edifício no mapa.
6. Mostrar informação pelo contexto: clicar no país abre seu painel; camadas e legendas aparecem quando solicitadas. O mapa ocupa a tela principal.

## Aplicação no projeto

| Recurso do Atlas | Origem e próxima ação |
| --- | --- |
| Geometria dos países | Natural Earth v5.1.2 já incorporado, com procedência em `assets/manifest.json` |
| Relevo geográfico | Preparar uma camada própria a partir de dados documentados; Natural Earth shaded relief continua candidato, ainda não integrado |
| Terreno e vegetação | Desenvolver uma família visual própria e máscaras coerentes com a geografia; evitar a repetição visível de uma textura única |
| Cidades | Primeiro estudo original salvo em `assets/art/cities/contemporary-district-v1.png`; exige refinamento de câmera/halo e teste de escala, sem integração ao mapa |
| Edifícios | Definir tipos e função na vertical econômica; arte autoral ou fontes licenciadas selecionadas |
| Interface | HUD compacto, menus recolhidos e painel fechável aberto por seleção |

`game/_FAQ/Terms of Use.txt` contém termos relativos a mods. Não foi localizada uma licença aberta para incorporar as artes da instalação em outro jogo. A produção do Atlas usa recursos próprios ou com origem/licença registradas; este catálogo serve para orientar a criação, não como entrada do build.
