# Estudos cartográficos das camadas — 22/10/2026

## Estado e finalidade

**Atualização posterior à entrega destas provas:** Lucas autorizou implementar os três estilos da prancha bitmap — Atlas Vivo, Operações e Cidades ao anoitecer — com ciclo visual automático e pausável e penumbra por longitude/latitude. Essa autorização ocorreu depois das provas abaixo; não significa que estes HTMLs ou seus materiais tenham sido aprovados como runtime. A implementação é uma frente nova, com relógio/iluminação puros registrados em [ciclo visual](visual-cycle-2026-10-22.md). Os snapshots de outputs e o `freeze-estudos.json` preservam os hashes e o estado da prova original, anteriores a esta atualização documental.

As seções seguintes descrevem as provas visuais isoladas no momento da entrega, sem implementação no jogo e sem operação da partida. Elas verificam legibilidade e significado dos dados sobre cartografia real; **não substituem a prancha bitmap de qualidade artística apresentada pelo chat Revisor**.

O pedido inicial abrangia oito camadas. O primeiro painel demonstrou o contraste com a implementação atual, mas a direção de recortes planos/pastéis foi reprovada. A tentativa seguinte, com materiais, também foi interrompida após a orientação humana de que personalidade não se resolve pela paleta. Ambas foram preservadas como histórico. A rodada final restringe o trabalho a **uma camada de economia em três linguagens completas**, para testar a integração de água, solo, relevo, fronteiras, tipografia e símbolo nacional antes de expandir a direção escolhida às oito camadas.

## Artefatos atuais

Diretório absoluto de entrega:

`C:/Users/lucas/Documents/Codex/2026-10-21/files-mentioned-by-the-user-codex/outputs/camadas-tematicas/`

| Arquivo | Conteúdo |
| --- | --- |
| `carta-gravada.png` | 1800 × 1200; água traçada em papel, relevo em tinta, serifas e selo nacional |
| `mundo-de-mesa.png` | 1800 × 1200; costa elevada com sombra, mar e terreno do jogo e medalhas nacionais |
| `gabinete-de-estrategia.png` | 1800 × 1200; relevo em negativo, retícula geográfica e registros nacionais |
| `tres-identidades-comparacao.png` | 2400 × 1800; as três provas no mesmo recorte e detalhes ampliados |
| `tres-identidades.html` | Página autossuficiente, recursos e biblioteca embutidos, três botões de escolha visual local |
| `validacao-tres-identidades.json` | Resultado observado do navegador, valores e troca de prova |
| `fontes-e-valores.json` | Fixtures extraídas do C++ e dez arquivos locais de origem com SHA-256 |
| `freeze-estudos.json` | Checksums finais das entregas, autoria e conferência das fontes |

`historico-primeiro-estudo/` contém o painel inicial de oito camadas, antes/depois reconstruído, oito previews grandes, testes locais/mundiais e HTML. `historico-materiais/` contém a tentativa intermediária. Os nomes equivalentes que permanecem na raiz de outputs são cópias históricas; **não são propostas atuais aprovadas**. `carta-do-tesouro.png` é uma versão anterior ao reenquadramento/nome Carta Gravada.

## Verdade dos dados

Os valores vêm diretamente de `make_demo_world()` em `backend/src/world.cpp`, na ordem de `Balance` em `backend/include/atlas/backend/world.hpp`:

| País | Economia | Fiscal | Vida | Saúde | Segurança | Coesão | Governabilidade |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Brasil | 55 | 48 | 52 | 58 | 50 | 54 | 60 |
| Estados Unidos | 72 | 45 | 68 | 50 | 65 | 44 | 58 |
| Canadá | 70 | 62 | 72 | 74 | 78 | 68 | 72 |
| Cuba | 42 | 40 | 46 | 60 | 58 | 55 | 50 |

São índices **nacionais sintéticos**, mês 000, escala fixa 0–100, maior favorável. Não são porcentagem, PIB, dívida, criminalidade, prevalência ou avaliação factual de instituições. Nas três provas atuais, o número e o arco/barra do **selo nacional** expressam o índice econômico. A paisagem/material não é uma escala quantitativa. A legenda de cor foi retirada para evitar essa interpretação.

Os demais países do catálogo não recebem índices: usam hachura e material neutro, com legenda “Sem dados de simulação”. Esse ramo é distinto de um país simulado com índice zero. Nenhum ponto, terreno, relevo ou padrão representa produção subnacional, hospital, ocorrência, fluxo ou infraestrutura medida. As árvores adicionais do Mundo de Mesa são decoração explicitamente identificada.

## Problema atual reproduzido no estudo histórico

`country-presentation.ts:61` interpola os mesmos extremos RGB `[201,116,108]` → `[77,175,158]` nas sete balanças. `map-view.tsx:274–286` aplica alpha 0,36. Em `map-view.tsx:559–561`, o país explorado perde fill/borda durante a transição de zoom 48 a 96. O antes/depois histórico reconstrói esse tratamento no mesmo tipo de cartografia; **não é uma captura da partida** e não comprova equivalência de cada pixel do host.

## Fontes e autoria

- Geometria local `frontend/public/maps/world.json`, Natural Earth v5.1.2, e UFs brasileiras IBGE de `regions/BRA.json` apenas nos estudos históricos locais. Geometrias simplificadas nas cópias de autoria, preservando topologia, sem regravar os mapas do jogo.
- Terreno original de `pixel-base-map.png`; tile `r3-c4.png` nos estudos históricos locais; recortes do atlas `miniature-world-v2.png`. Os originais são lidos e permanecem intactos. JPEGs reduzidos/recortes PNG são recursos internos das provas, não substituições de assets.
- D3 7.9.0 já disponível localmente foi embutido na página de autoria. Nenhuma consulta externa ou API é necessária para abrir o HTML.
- Fontes de autoria isoladas em `C:/Users/lucas/Documents/Codex/2026-10-21/files-mentioned-by-the-user-codex/work/camadas-tematicas/`: `prepare.py`, `studies.html`, `render.mjs`, `concepts.html`, `render-concepts.mjs`.

## Verificação e correções

- Chrome headless realmente renderizou os três PNGs e a comparação em Canvas. Foram inspecionados visualmente; números, legendas, títulos e rodapés inteiros.
- Troca Carta Gravada → Gabinete de Estratégia observada no HTML; estado e texto nacional correspondentes registrados no JSON. Nenhum erro JavaScript. Viewport de 390 px sem overflow horizontal; a imagem completa reduz de tamanho nessa largura, e os valores continuam disponíveis em texto fora da imagem. Isso não comprova legibilidade de cada detalhe do mapa no celular.
- Revisão independente identificou uma faixa lisa à esquerda, pois o enquadramento ultrapassava −180°. Corrigido o centro para −79°/13,5° nas três provas, mantendo a mesma escala/recorte entre elas. Mar foi reinspecionado sem a faixa externa. Título escuro da Carta na comparação foi trocado por marfim de contraste.
- Selo circular usa arco `valor/100`; registro editorial usa barra contínua `valor/100`, sem arredondamento em dez blocos. Domínio 0–100 e sentido favorável permanecem na legenda.
- Nenhuma compilação, alteração de dist, abertura nativa, comando de simulação ou save foi realizada por esta frente. A única escrita desta frente no repositório é este relatório. README/STATES ficam sob coordenação do Central.

## Limites e próximo passo

São provas de composição/semântica, com cartografia generalizada e raster de autoria reduzido. Extrusão, selo e material não são malhas, simulação econômica regional ou implementações PixiJS prontas. Não há medição de FPS, memória, latência ou hardware. O HTML de autoria usa Canvas e não comprova custo do runtime.

A qualidade artística-alvo é a prancha bitmap do Revisor, com “Atlas vivo”, “Carta de operações” e “Cidades ao anoitecer”. Na entrega original a escolha estava pendente; posteriormente Lucas autorizou os três estilos conforme a atualização acima. Aplicar a identidade aprovada aos oito temas com significados definidos e dados nacionais verdadeiros. Guerra, crises e indicadores locais não ganham regras ou dados por essa aprovação artística, e os HTMLs desta prova continuam históricos.
