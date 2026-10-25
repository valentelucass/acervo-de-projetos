# Validação do mapa mundial cartográfico

Data: 21/10/2026, America/Sao_Paulo. Escopo: apresentação do mundo, zoom progressivo, seleção e interface contextual. Este registro complementa a validação da fundação; não conclui todos os critérios de M1.

## Alteração avaliada

O panorama agora usa Natural Earth II com relevo sombreado e cores ajustadas, cobrindo o mundo completo. A composição de satélite anterior foi retirada dos assets de produção. A visão inicial não possui nomes. A interface permanece recolhida até uma ação do jogador; a seleção geográfica independe da abertura de seu painel.

O catálogo contém 258 unidades geográficas, incluindo territórios e áreas especiais. Há 4.596 subdivisões e 7.342 localidades. Isso não transforma essas áreas em países simulados: somente Brasil, EUA, Canadá e Cuba têm o estado demonstrativo atual.

## Verificação automatizada

- `scripts/test.ps1`: build desktop Debug aprovado; CTest **5/5**; Vitest **21/21**; lint aprovado.
- Após a última alteração de fechamento do painel: repetidos build TypeScript/Vite, os **21** testes do frontend e lint; todos aprovados.
- `tools/verify-assets.mjs`: **663 arquivos** únicos conferidos; 262 entradas de arquivo, 257 cópias declaradas e os blocos de terreno. Um registro de procedência aponta ao ZIP de autoria em cache opcional; ele não foi contado como arquivo distribuído ou revalidado pelo verificador normal.
- Terreno: base 2.048 × 1.024, 72 blocos de 900 × 900, grade mundial 6 × 12; IDs, dimensões, cobertura e hashes aprovados.
- `scripts/run.ps1 -Smoke -NoBuild`: saída **0** com a versão cartográfica final. O smoke comprova documento local e ida/volta da Promise na bridge; a renderização foi inspecionada separadamente.

## Inspeção da prévia de produção

Viewport web: **1.280 × 720**, usando a saída de produção do frontend.

- Panorama: mundo completo e relevo cartográfico visíveis, com **zero nomes** e painel de país fechado.
- Clique direto em França e Brasil: abriu o painel correspondente. França apresentou somente referência geográfica, sem indicadores inventados; Brasil apresentou os valores explicitamente sintéticos da simulação.
- Fechamento pelo X: o painel desapareceu e a seleção permaneceu. Ao aproximar a França, suas 101 subdivisões disponíveis ficaram carregadas e as divisões apareceram.
- Aproximação no Brasil com o painel fechado: relevo detalhado, estados e localidades visíveis. Nomes observados incluíram Amazonas, Pará, Maranhão, Bahia, Minas Gerais, Manaus, Brasília e Salvador.
- Diagnóstico DOM no Brasil: geometria `fine`, **27** regiões, regiões `visible`, **2** países no cache regional, **8** blocos residentes e **49** textos em cache. Cache de texto inclui rótulos ocultos; não equivale a 49 nomes simultâneos. São observações deste caso, não um benchmark geral.
- Busca por `china`: catálogo indicou **258 áreas** e retornou China/CHN; a seleção abriu seu painel geográfico.
- Primeiro Escape com painel aberto: fechou o painel mantendo o destaque e nome da China. Segundo Escape: removeu a seleção, restaurando o panorama sem nomes.
- Enquadrar mapa: restaurou a visão mundial após a aproximação.
- Console da aba ao final da inspeção: nenhum erro ou aviso capturado.

## Aplicativo nativo

O host Windows foi aberto após o smoke. A janela de 1.442 × 932, incluindo moldura, exibiu o mundo cartográfico completo e a barra com ações nativas habilitadas. A janela foi deixada aberta para avaliação do usuário. A imagem comprova a renderização observada; não há medição de FPS, RAM, VRAM ou tempo de carregamento.

Capturas entregues na pasta de outputs da conversa:

- `atlas-of-influence-native-world.png`: janela nativa com o panorama atual.
- `atlas-of-influence-world-map.png`: panorama na prévia de produção.
- `atlas-of-influence-brazil-detail.png`: aproximação com estados e localidades, painel fechado.

## Limites e pendências

- A resolução da textura é finita; a troca de blocos melhora a nitidez dentro da fonte disponível. Ruas, edifícios e crescimento urbano ainda não existem.
- A inspeção não cobre individualmente as 258 áreas, ilhas minúsculas, todo o antimeridiano ou disputas territoriais. A cobertura foi conferida estruturalmente; a revisão geográfica e de legibilidade de M1 continua.
- Repetir QA em janela menor e medir memória, fluidez e inicialização antes de definir requisitos de hardware.
- O cenário econômico e a IA permanecem demonstrativos. A cartografia mundial não implementa economia ou diplomacia completas.
