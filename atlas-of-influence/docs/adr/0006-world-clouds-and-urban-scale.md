# ADR 0006 — Nuvens geográficas e porte urbano por escala

- **Data:** 21/10/2026
- **Estado:** adotado e integrado; build, smoke e inspeções desta rodada registrados na [validação integrada](../evidence/world-clouds-urban-biomes-validation.md). M1 e medições em [STATES.md](../../STATES.md).
- **Atualiza:** câmera, nuvens e miniaturas genéricas do [ADR 0005](0005-pixel-miniature-world.md). Mantém a direção artística, os PNGs originais e os contratos geográficos.

## Contexto

O usuário aprovou as cores, o mar e as árvores desta direção. Pediu que as nuvens pertençam ao mundo, se desloquem com vento e acompanhem a aproximação, e que grandes cidades tenham porte e organização reconhecíveis, incluindo Brasília. Essa aprovação não encerra a avaliação artística de todas as escalas nem M1.

Miniaturas de poucas peças iguais não distinguiam metrópoles de localidades menores. Nuvens posicionadas em pixels da janela, com parallax de pan, também não davam continuidade geográfica. A ampliação excessiva do raster macro exigia uma camada de terreno local que preservasse a paleta já aprovada.

## Decisão

Manter PixiJS ortográfico 2D, com sprites que sugerem volume. `PixelWorldLayer` coordena `PixelCityLayer` e `WorldCloudLayer`; `UrbanGroundLayer` prepara o chão genérico, enquanto Santos conserva sua composição costeira. React controla a interface, sem estado ou renderização por quadro para câmera, vento ou sprites.

Limitar o multiplicador de zoom ao intervalo **1–256**, com foco local padrão **192**. A escala mínima é `max(largura/360, altura/180)`, preenchendo a janela sem distorcer a projeção. Pan não revela área fora da extensão mundial. Janelas com proporção diferente de 2:1 recortam uma pequena parte do panorama, acessível por pan; não há margens planas externas. Esses valores são parâmetros da câmera, não resoluções geográficas ou resultados de desempenho.

### Nuvens pertencem ao mundo

`WorldCloudLayer.container` é filho do mesmo contêiner mundial que terreno e cidades. Cada nuvem tem identidade, posição de origem e dimensões em graus do mapa, determinadas por seed. Pan muda o enquadramento; zoom aplica a transformação da câmera. Não usar coordenadas de tela, parallax de pan ou reposicionamento ao cruzar a borda da janela.

O vento depende do tempo visual e da identidade da nuvem, com deslocamento limitado em coordenadas mundiais. Campos macro, regional e local se alternam por crossfade de LOD; não se trata de trocar aleatoriamente a mesma nuvem a cada movimento da câmera. Culling e seleção por prioridade limitam o pool a **24 sprites visíveis e alocados**. Atualização visual de até 30 Hz, pausa com página oculta ou movimento reduzido e liberação de requisições, sprites, textura e bitmap continuam obrigatórios.

As nuvens são decoração atmosférica. Não implementam previsão do tempo, estações, precipitação ou efeitos econômicos.

### Porte urbano é composição artística

`buildUrbanLayout` recebe identidade, nome, ponto, importância cartográfica e indicação de capital da fonte. Produz offsets locais determinísticos, em graus equiretangulares: x cresce para leste, y para sul; o renderer soma a origem geográfica. Casas usam largura próxima de 0,012° e torres de 0,018°. Não há população real inferida a partir do número de sprites.

Os perfis são metrópole, capital, regional e menor, com limites de **600, 280, 100 e 30 objetos**, respectivamente. Esses limites são tetos, não metas de preenchimento. Bairros usam vias encadeadas e ramificações, bordas incompletas e agrupamentos com variação de escala, recuo e intervalo, seguindo a organização aprovada em Santos. Evitar malhas retangulares completas. Parques são reservados e indústria periférica. Prioridades de arte permitem mostrar partes do layout por LOD.

São Paulo e Brasília têm arquétipos explícitos, reconhecidos por identidade da fonte ou nome brasileiro normalizado. São Paulo é policêntrica e mais extensa; Brasília conserva eixos e bairros de capital planejada, sem impor uma grade rígida a toda a composição. Quantidades finais variam com a arte, máscara de terra, LOD e enquadramento. Essas composições não reproduzem cadastro, ruas reais, edifícios específicos ou habitantes.

`PixelCityLayer` admite até 18 localidades candidatas e **2.400 sprites urbanos visíveis e retidos ao concluir cada atualização**. A interseção da textura transformada com a área visível é avaliada antes de consumir o orçamento, preservando o layout para recuperar edifícios ao voltar a câmera. O trim libera excedentes e sprites de grupos inativos, sem destruir as texturas emprestadas do atlas. O orçamento não inclui as árvores do terreno, as nuvens ou os objetos da amostra costeira. Localidades pequenas conservam sua mancha enquanto o LOD ainda não oferece edifícios, evitando desaparecer entre níveis. A separação de localidades não salta ao atravessar zoom 64.

`UrbanSmokeLayer` reutiliza até seis emissores e dezoito puffs de chaminés industriais efetivamente alocadas, a partir de zoom 96. Usa o mesmo relógio visual de até 30 Hz, posição mundial e descarte próprio, sem RAF adicional nem reconstruir geometria por quadro. Santos conserva barcos e fumaça da amostra. Limpar a seleção política preserva o país explorado e a paisagem local.

### Chão genérico mantém continuidade da paleta

`UrbanGroundLayer` revela detalhe local a partir de zoom 64, fora da amostra costeira. Usa células mundiais estáveis de **1°, 2° ou 4°**, com **256 pixels por grau**, cache de até **16 chunks** e preparo de **um chunk por quadro de animação**. Só publica cobertura pronta; enquanto prepara uma nova área, o mapa macro continua utilizável. O pool de árvores tem limite próprio de **4.000 sprites visíveis**.

As classes de vegetação, terreno seco, deserto, gelo, rocha e água vêm da paleta da própria base original já distribuída. Não adicionar uma nova referência externa no runtime nem transformar esse classificador visual em um inventário climático. Deserto e gelo não recebem árvores; áreas secas têm menor densidade. Areia clara e superfícies frias devem ser distinguidas por suas cores, sem interpretar brilho alto isoladamente como neve.

A água original permanece imutável. O mecanismo reutiliza o PNG e aplica repetição espelhada, escala e mistura no renderer/preparador; não pinta correções sobre a imagem de autoria. Procedência e hashes continuam nos metadados e no manifesto.

## Consequências e validação

O zoom passa a revelar terreno e organizações urbanas próprias, preservando posições e a paleta aprovada. Em contrapartida, cada camada precisa de limites e ownership explícitos: atlas e bitmap pertencem ao coordenador; camadas consumidoras liberam seus sprites sem destruir fontes compartilhadas. Chunks gerados e água carregada pela camada local têm descarte próprio.

Os limites acima controlam trabalho e retenção previstos. Não comprovam FPS, consumo de memória ou latência de preparação. O fechamento desta revisão precisa conferir mundo, cidade pequena, São Paulo, Brasília, Santos, deserto e gelo; pan/zoom das nuvens; transições e caches; preferências de movimento reduzido e execução no host Windows. Testes e inspeções anteriores não substituem esse QA final.

Crescimento urbano ligado à economia permanece planejado. A simulação C++ continua autoritativa; a composição visual não altera população, produção ou decisões dos países. M1 segue em andamento, com medições e evidências registradas em [STATES.md](../../STATES.md).

## Referências

- [Requisitos gráficos](../requirements/graphics-and-assets.md)
- [Stack e responsabilidades](../stack.md)
- [Terreno e procedência](../assets/terrain.md)
- [Cartografia e snapshot IBGE](../assets/maps.md)
- [Autoria de sprites, água e nuvem](../../assets/art/miniatures/README.md)
- [Gerador urbano](../../frontend/src/urban-layout.ts), [cidades](../../frontend/src/pixel-city-layer.ts), [nuvens](../../frontend/src/world-cloud-layer.ts) e [chão local](../../frontend/src/urban-ground-layer.ts)
