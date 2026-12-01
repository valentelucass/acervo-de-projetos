# Ruas e agrupamentos: revisão pela referência Santos

Atualizado em 21/10/2026, America/Sao_Paulo. Responsável: chat Cidades e animações.

## Estado desta revisão

**Implementado e congelado para integração; QA visual final pendente.** A versão anterior de ruas sinuosas/ramificadas foi rejeitada pelo usuário: as polilinhas viraram teias, com bairros espaçados demais. Este relatório substitui a descrição anterior dessa composição; aprovação de Santos não significa aprovação da versão nova.

Arquivos desta área: `frontend/src/urban-layout.ts`, `urban-layout.test.ts` e este relatório. A animação e seus tipos são tratados pelo chat Nuvens; desempenho de chão/cidades por subagente desta rodada; cena costeira pelo chat Desempenho; integração, host e README/STATES pelo central. Fundação local sem commit preservada.

## Implementado

A referência direta é a composição existente de Santos em `coastal-sample-layer.ts`, comparada às imagens fornecidas pelo usuário (`codex-clipboard-2255b26a-45a0-40cd-bf2e-95554e7b0b54.png` e `codex-clipboard-a1d435f3-99fc-4da4-a6cf-c656ad6a2bd7.png`).

- Removidos os ramos longos, fechamentos em forma de pétalas, contornos de bairros e o preenchimento polar posterior. O gerador passa a usar manchas elípticas próximas/sobrepostas, espaçamento local de 0,0158 graus, pequenas variações de posição e bordas incompletas, como em Santos.
- Poucas ruas internas finas, a cada três faixas de construções. Interseções compartilham os mesmos vértices deformados. Os centros são ligados por trechos curtos e discretos; não há malha retangular completa de lotes nem grandes linhas delimitando a mancha.
- Casas e torres misturadas em grupos compactos, com variação de largura, jitter, vacâncias e orientação discreta. O contato no chão é tratado separadamente da largura total do frame transparente do sprite, permitindo torres próximas de suas quadras.
- São Paulo mantém sete centros/bairros habitados e extensão maior que a metrópole genérica, com 159 peças observadas nesta referência. A revisão anterior tinha 211 peças. O limite artístico interno é teto, não meta de preenchimento; não houve aumento de contagem para compensar o desenho.
- Brasília preserva dois eixos reconhecíveis e bairros laterais menores. Parques reservados têm árvores, e outras árvores preenchem lacunas. Indústria permanece em mancha periférica conectada.
- API pública, origem cartográfica, offsets em graus equiretangulares, seed/identidade determinística, prioridades 0–3 e limites públicos 600/280/100/30 mantidos. Nenhuma rua, parcela, população ou uso do solo real é inferido.
- A busca de ocupação usa células espaciais pequenas. A geração de preenchimento polar, com múltiplas tentativas por peça, foi removida.

## Validado nesta área

- `npm.cmd --prefix frontend test -- urban-layout.test.ts`: **8 testes aprovados**.
- `npm.cmd --prefix frontend run lint`: saída 0.
- `frontend/node_modules/.bin/tsc.cmd --noEmit -p frontend/tsconfig.app.json`: saída 0.
- `frontend/node_modules/.bin/tsc.cmd --noEmit -p frontend/tsconfig.test.json`: saída 0.

Testes cobrem geometria finita/bounds, entrada preservada, translação somente da origem, determinismo independente da ordem, arquétipos, tetos públicos, parques/indústria, conectividade por junções em cada prioridade, acesso às peças reveladas e diversidade. A maioria das residências tem vizinho próximo: a mediana da distância ao vizinho residencial mais próximo é inferior a 0,022 graus nas referências maiores. Há 72 composições adicionais variando identidade/perfil. As contagens exatas não são fixadas nos testes.

Foto dos layouts antes de máscara de terra, LOD e culling:

| Referência | Peças | Casas | Torres | Indústria | Árvores | Polilinhas |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Menor | 9 | 5 | 0 | 1 | 3 | 4 |
| Regional | 26 | 13 | 4 | 2 | 7 | 10 |
| Capital genérica | 52 | 29 | 6 | 3 | 14 | 16 |
| Metrópole genérica | 117 | 73 | 11 | 7 | 26 | 26 |
| São Paulo | 159 | 110 | 16 | 7 | 26 | 36 |
| Brasília | 77 | 48 | 11 | 3 | 15 | 18 |

Medição isolada da função pura em Node nesta máquina: dez aquecimentos e cem gerações de São Paulo, comparando a cópia anterior à revisão atual, sem renderer/DOM/GPU. Anterior: mediana 9,76 ms, p95 11,28 ms, total 1.004,45 ms. Atual: mediana 2,08 ms, p95 2,74 ms, total 216,20 ms. Essa medição descreve só a geração do layout; não é FPS ou tempo total da transição.

Foi produzida e inspecionada uma prévia de composição com os sprites existentes sobre fundo plano, usada somente para conferir agrupamento e desenho das ruas. Ela não substitui o renderer PixiJS, suas máscaras, escala real ou a janela nativa.

## Limites e validação integrada

A máscara costeira ainda descarta uma polilinha inteira se algum vértice sair da terra; o renderer genérico recorta por segmentos. As ruas menores reduzem a extensão potencial da perda, mas a costa precisa ser conferida na cena final.

O central recebeu o erro de abertura relatado pelo usuário e está registrando a reprodução separadamente. Build completo, CTest, smoke, QA do host e atualização canônica do estado ficam para a integração depois de congelar também nuvens e desempenho. Nenhuma promessa de FPS, memória, qualidade artística final ou hardware mínimo decorre dos testes desta área.
