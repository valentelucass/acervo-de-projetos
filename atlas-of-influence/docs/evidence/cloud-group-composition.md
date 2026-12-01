# Nuvens em grupos — composição de 21/10/2026

## Implementado

Lucas pediu várias nuvens juntas, do mesmo tipo em cada mancha, conservando os quatro estilos já integrados. A composição individual anterior foi substituída por **formações de 3–5 peças**, ancoradas nas células do mundo.

- Cada célula tem um `groupId` estável por tier/coluna/linha. Tipo, vento, opacidade e prioridade são do grupo. Cada membro recebe identidade própria, escala e pequeno offset determinísticos; não há sorteio de tipos independentes dentro da mancha.
- Formação alongada e escalonada, com variação de escala de 0,78–1,12 da largura base, jitter horizontal de até 0,10 largura e vertical de até 0,08 altura. O espaçamento permite sobreposições discretas e evita uma fila rígida de clones.
- Células macro/regional/local de 65° / 4,8° / 0,48°. As peças foram reduzidas em relação à composição solitária, enquanto a mancha ocupa uma área conjunta maior. As proporções dos quatro PNGs permanecem intactas.
- Vento contínuo para leste em 0,15 / 0,03 / 0,006 graus por segundo visual, latitude fixa. Os offsets relativos permanecem iguais enquanto o grupo se move. Pan, zoom e tempo não reagrupam nem trocam o tipo de suas peças.
- Consulta inversa pelo vento inclui o alcance inteiro da formação. Mantém entrada de novas manchas e continuidade geográfica, inclusive células parciais macro e antimeridiano.
- Culling inicial pelo AABB do grupo, seguido de culling dos membros/cópias fora da viewport. Uma caixa vazia não consome o orçamento. Na borda da janela, só parte de uma formação pode estar naturalmente visível.
- O orçamento admite **todos os membros e cópias visíveis de um grupo, ou nenhum**. Limite simultâneo de **seis grupos globais** e **24 sprites físicos no total**, somando estilos, LODs e antimeridiano. Pode sobrar orçamento para não cortar uma formação.
- A prioridade favorece manchas com maior proporção da área visível; fragmentos nas bordas deixam de tomar o lugar de grupos completos. Essa escolha não desloca a geometria nem altera sua seed.
- Quatro texturas compartilhadas e loader/descarte anteriores preservados. Sem imagem nova, relógio/RAF, serviço, novas texturas, mudanças em schemas/assets, manifesto, câmera, UI, mapa, coastal, cidades ou backend.

### Cache da consulta

O custo de gerar os membros a cada atualização cresceu com a formação. Foi adicionado somente `candidateKey?: string`, reutilizando a lista de candidatos já existente.

A chave inclui seed, tiers ativos e índices das linhas/colunas de origem, calculados pela mesma função interna da geração. **Chave igual implica os mesmos anchors completos**; a lista é substituída quando vento, pan ou LOD mudam as células. Posição, culling e pesos de crossfade continuam recalculados com tempo/bounds atuais a cada tick. Não há cache crescente nem atraso por uma janela de tempo arbitrária; destroy limpa chave e lista.

## Validado

- `npm.cmd --prefix frontend test -- world-cloud-geometry.test.ts world-cloud-layer.test.ts`: **23/23 testes**, dois arquivos, saída 0.
- ESLint e typecheck estrito alvo dos quatro TypeScript, ES2023/DOM/bundler e `--noEmit`: saídas 0. Não foi um build integral.
- Testes cobrem 3–5 membros completos por grupo, tipo/vento comuns, escalas/offsets determinísticos, diversidade dos quatro estilos entre grupos, proporções, culling, preferência por formações legíveis, limite 24/seis grupos, admissão atômica, seam, consulta inversa, seed e direção positiva até 86.400 s.
- Cache: ticks e pan dentro das mesmas células reutilizam a lista; mudança de células pelo vento, pan e LOD regenera. Culling e movimento continuam ativos com chave igual. Não surgem fetches ou texturas extras.
- Loader/descarte continuam testados: índice + quatro PNGs carregados uma vez, texturas compartilhadas, reuso do pool, abort e fechamento de bitmaps inclusive em decode tardio.
- Revisão independente somente leitura conferiu margens, consulta e culling em 252 combinações de zoom/seed/tempo/seam/polos/enquadramentos, sem divergência. A revisão final confirmou a chave compartilhada e as margens conservadoras: alcance horizontal máximo ≤1,68 largura base contra margem 1,95; vertical ≤0,98 altura base contra margem 1,10 da maior proporção.
- A última etapa foi limitada aos quatro arquivos de nuvens e a este registro. Não executei build desktop, scripts/test.ps1 ou smoke; são do Central.

### Densidade medida

Funções reais, seed 713029, viewport 1280 × 720, escala base 4 px/grau; centro mundial [180,85] e centro de Santos [133.671504,108.961836] nos demais casos. Contagens são geometria com culling/orçamento, não leitura de FPS.

| Campo / zoom | Grupos em t=0 | Sprites físicos em t=0 | Grupos nas sete amostras de tempo |
| --- | ---: | ---: | --- |
| Macro / 1 | 6 | 21 | 6 |
| Regional / 16 | 6 | 22 | 6 |
| Local / 192 | 6 | 21 | 6 |
| Local / 256 | 3 | 12 | 2–4 |

Amostras em 0, 5, 10, 60, 600, 3.600 e 86.400 segundos visuais. O alvo é 3–6 manchas legíveis, **sem garantir três em toda viewport/tempo** ou preencher o teto. A amostra de 256 em 86.400 s tem duas; orçamento, bordas e recorte podem reduzir a quantidade. Todos os grupos lógicos continuam tendo 3–5 peças.

### Perfil isolado da consulta

Node 24.21.0/Windows, 150 aquecimentos e 500 consultas por modo/zoom, mesmas funções/dados, câmera parada e tempo avançando a 30 passos/s. Inclui chave/candidatos/visibleWorldClouds; **não inclui Pixi, upload, WebView2, carregamento nem o quadro inteiro**.

| Zoom | Candidatos máximos | Mediana direta → cache | p95 direto → cache | Reconstruções com cache nas 500 consultas |
| --- | ---: | --- | --- | ---: |
| 1 | 66 | 0,134 → 0,018 ms | 0,222 → 0,027 ms | 0 |
| 4 | 788 | 1,724 → 0,151 ms | 2,145 → 0,200 ms | 0 |
| 64 | 363 | 0,764 → 0,065 ms | 0,875 → 0,071 ms | 1 |
| 192 | 58 | 0,120 → 0,011 ms | 0,126 → 0,011 ms | 0 |
| 256 | 58 | 0,118 → 0,009 ms | 0,193 → 0,023 ms | 0 |

A lista já estava aquecida antes dessas amostras; zero reconstruções não significa ausência de preparo inicial. Cruzamento de célula e pan podem voltar a pagar a geração. Isso comprova apenas a redução do trabalho isolado medido, sem promessa de FPS, memória ou desempenho do host.

Hash da geometria medida: `096cc5c1167508269e0cd93bf9980afed7255144970f01bfb4ab4b11b5da5189`. Hash da camada: `b223040e20488de913e3cc3cf008b1441c084b2bffa12944dff976cabe6ebab1`.

## Prévia visual e evidências

Prévia separada em navegador, 1280 × 720, aberta localmente a partir das fontes atuais. Após o último ajuste, a página foi recarregada para descartar instâncias antigas conservadas pelo hot reload. Mundo e Santos foram observados; as capturas mostram a aplicação das mesmas peças em manchas homogêneas. Não são montagens desenhadas nem execução nativa.

Capturas e dados no diretório de outputs deste chat:

- `C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-nuvens-arte/outputs/cloud-groups-world-preview.jpg`
- `C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-nuvens-arte/outputs/cloud-groups-santos-preview.jpg`
- `cloud-groups-measurements.json`, com contagens/velocidades, inputs e hash da geometria.
- `cloud-groups-query-cost.json`, com perfil completo e limites.
- `cloud-groups-browser-probes.json`, snapshots dos atributos DOM da prévia.

Na captura final de Santos, zoom 192/escala 768, DOM registrou **23 sprites visíveis e 23 alocados**, animação marcada ativa e grupo `local:279:237` do estilo low-banks. Os atributos de diagnóstico não são um relógio de quadro nem medição temporal de movimento. Os quatro tipos permanecem disponíveis; não se força a presença de todos em cada enquadramento.

A sessão de desenvolvimento registrou dois avisos Pixi de textura/sampler ligados ao hot reload anterior, às 23:00:57; nenhum erro de console foi retornado na inspeção final. Isso não foi tratado como prova de que toda troca de cena ou liberação no host esteja validada.

## Limites e entrega

Código congelado para o Central integrar, compilar e fazer smoke/QA nativo. Não toquei na janela nativa. Os PNGs originais, os quatro estilos e seus hashes foram preservados, sem geração ou publicação de arte.

Ainda conferir a leitura artística em janela menor, todos os LODs, bordas e antimeridiano; possíveis trocas de prioridade sob orçamento; movimento reduzido e ocultação; custo completo do renderer/host. Parte de um grupo pode ficar sob HUD ou fora da viewport. Nenhuma aprovação artística, FPS, memória máxima ou suporte de hardware foi alegado.

Os tempos de vento seguem sendo **visuais**, com o clamp anterior de 0,05 s por avanço. Baixa cadência pode fazê-los divergir do tempo real. Nuvens continuam decorativas, sem meteorologia ou efeito econômico.

