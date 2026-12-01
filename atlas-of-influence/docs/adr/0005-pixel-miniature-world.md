# ADR 0005 — Mundo pixel original com cidades em miniatura

- **Data:** 21/10/2026
- **Estado:** direção adotada; amostra implementada e revisada; inspeção no host e smoke aprovados; fidelidade integral ao conceito pendente
- **Substitui:** somente a escolha de Natural Earth II como fundo pronto no ADR 0004

## Contexto

O usuário escolheu a imagem 3, “Cidades em miniatura”, incluindo nuvens, e autorizou sua aplicação. A intenção é explorar um mundo geográfico reconhecível cujo zoom revele terreno e construções modernas com volume aparente. O atlas cartográfico pronto não atendia à direção artística escolhida.

## Decisão

Manter **C++20 + React/TypeScript + PixiJS + WebView2**, com renderização ortográfica 2D. Volume vem de sprites transparentes, sobreposição e sombras. A referência a 3D é atendida nesse sentido visual; não introduzimos malhas 3D, motor novo ou serviço generativo durante a partida.

Produzir terreno macro original por código, delimitado pelas geometrias Natural Earth. `tools/prepare-pixel-terrain.py`, seed 713029, publica base 2048 × 1024 e 72 tiles PNG 900 × 900. Campos, copas, picos e sombras são pintura procedural. Natural Earth II entra apenas como referência classificada de bioma/contraste, sem copiar seus pixels para o fundo. Máscaras físicas reais orientam relevo ilustrativo, sem prometer altitude medida. Manter metadados, hashes, origem e método em `terrain.json`.

Usar a água original `ocean-water-v1.png`, gerada com image_gen, como textura repetida em coordenadas mundiais e com amplitude de cor controlada. Como suas bordas não são perfeitamente idênticas, refletir os índices em **mirrored repeat**, com período 2W × 2H, sem editar o PNG original. Substituir manchas grandes e anéis costeiros duros por variação azul suave e água rasa misturada pela proximidade da costa. A entrada tem caminho, hash e modo de repetição obrigatórios em `method.oceanTexture`; o preparador deve falhar antes da publicação se faltar ou divergir. O manifesto registra a dependência. A costa continua geográfica, sem tratar o efeito turquesa como profundidade real.

Usar seis objetos individuais originais gerados com image_gen no atlas transparente **miniature-world-v2**, 1536 × 1024: árvore, pico, casa, torre, galpão e navio. O código os distribui na composição, em vez de colocar bairros prontos sobre plataformas. Frames são inferidos do alpha, com referências e prompts preservados; o PNG não é recortado nem alterado. A versão anterior fica preservada como estudo. Uma nuvem dedicada, também original image_gen, compõe camada separada. Recursos preparados são locais; o runtime não chama a ferramenta de geração.

Separar três escalas: mundo pixel, miniaturas genéricas por localidade e amostra costeira de Santos com composição própria. Na amostra, água original em 36 sprites compartilhados e espelhados sobre azul calmo; solo e transição costeira em Canvas, a partir da união de UFs. A união evita praias em limites administrativos internos. Ruas, vegetação e edifícios têm posições persistentes. UFs IBGE são usadas quando carregadas, com fallback ADM0 brasileiro. A cena aparece em zoom alto dentro da área preparada; não se estende automaticamente às demais cidades.

Manter controles de custo: oito tiles residentes e duas requisições; até 18 localidades genéricas com quatro sprites cada e quatro barcos; pool de onze nuvens com seis visíveis. Animação visual limitada a 30 Hz, pausada com página oculta ou movimento reduzido. Esses limites são parâmetros, não medições de FPS ou memória. React continua fora das atualizações por quadro.

Preservar o contrato global de países, carregamento de regiões e localidades do ADR 0004. O Brasil usa 27 UFs do snapshot da API oficial IBGE coletado em 21/10/2026, sem ano de referência declarado. O arquivo anual 2025 é referência separada. Nenhum asset de Age of History é copiado.

## Consequências e limites

A primeira base visual é reproduzível e pode ser avaliada no jogo. A revisão da água remove as manchas que motivaram a crítica, mas não comprova aprovação do usuário, fidelidade integral ao conceito, qualidade final, requisitos mínimos ou desempenho de campanha. Comparar mundo, região e Santos no host, conferir transparência, repetição da água, costa e transições, e medir tempo de quadro, carregamento e memória antes de ampliar a produção.

Geografia macro e identidade territorial são dados; ruas, construções, vegetação e porto da amostra são composição visual. Não representam cadastro urbano, tráfego, habitantes individuais ou crescimento econômico implementado. As nuvens não são um modelo de clima e não alteram a economia. A simulação inicial segue agregada e sintética.

O terreno mundial tem resolução finita; detalhe local precisa de camadas próprias. Estender a amostra a outras cidades exige composição, distribuição e regras. Mudanças de arte devem manter coerência de câmera, paleta, alpha, escala, procedência e contratos geográficos.

## Referências

- [Direção escolhida, conceito e prompt](../art-direction.md)
- [Autoria dos sprites e da nuvem](../../assets/art/miniatures/README.md)
- [Revisão da água e dos objetos individuais](../../assets/art/miniatures/revision-v2.md)
- [Terreno original e procedência](../assets/terrain.md)
- [Mapas e snapshot IBGE](../assets/maps.md)
- [Requisitos gráficos e critérios de M1](../requirements/graphics-and-assets.md)
- [Estado e evidências](../../STATES.md)
