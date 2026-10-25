# Nuvens finas: pontas niveladas para espelhamento

Data: 22/10/2026. Estado: **asset revisado e inspeção estática concluída; integração no host coordenada pela Central**.

## Causa e escopo

Lucas apontou as “pontas levantadas” na referência `work/user-cloud-reference/raised-tips-mirrored-clouds-2026-10-22.png`, com nuvens sobre o mar a leste da Tanzânia. A comparação visual identificou o sprite **thin-sparse v2**: quatro faixas esparsas com eixos diagonais e terminações assimétricas já desenhadas no raster.

`WorldCloudLayer` não adiciona rotação, skew ou inversão vertical. Usa `scale.x = flipX * width / texture.width` e `scale.y = height / texture.height`, positiva. Portanto a inversão horizontal evidencia a inclinação original; corrigir a transformação mudaria uma regra que já está correta. O retoque foi feito no bitmap, mantendo o id lógico `thin-sparse`.

## Asset selecionado e autoria

- Novo arquivo: `assets/art/cloud-studies/cloud-study-03-thin-sparse-v3.png`.
- Saída integrada de **image_gen.imagegen**, modo edição, `transparent_background=true`. Houve duas tentativas; a primeira ainda mantinha inclinação e foi refinada antes da publicação.
- PNG selecionado copiado byte a byte, sem pintura posterior, recorte, redimensionamento, remoção de alpha ou quantização.
- Dimensões **2100 × 749**, RGBA, **426.658 bytes**.
- SHA-256: `976f66b59c6bf92aa4efd781b61c874209f337e07e5937454085b016631127f8`.
- Cache original: `C:/Users/lucas/.codex/generated_images/01a160da-f79b-7b33-8430-355f46f6b081/exec-6e95079f-74a1-4396-aff8-b2f91ecdc087.png`.
- A v2 permanece intacta, SHA-256 `d970c0c5d745fddc4313b76a6697f204fc7c8c491cfab5f0d0b0c36cdcb57269`, assim como v1, painéis históricos e demais estilos. Não foram substituídos por cópias retocadas com o mesmo nome.
- Prompts exatos, inputs e as duas tentativas estão em `thin-sparse-v3-prompts.json`, entregue nos outputs da conversa Nuvens e arte e incorporado à proveniência local do asset.

O retoque mantém quatro faixas finas e separadas, mas nivela seus eixos e as duas terminações, retirando o aspecto de cauda levantada quando espelhadas. O topo branco e a base azul permanecem na mesma posição vertical nas duas orientações; o flip horizontal conserva esse contraste vertical.

## Composição e alpha

A inspeção usou os PNGs reais em uma página HTML isolada, com `transform: scaleX(-1)` apenas na coluna espelhada. Foram comparadas v2/v3 sobre `ocean-water-v1.png` e o recorte histórico de Santos, além de leitura a **140 px**. A captura `thin-sparse-v3-comparison.jpg`, 1280 × 720, e a página autossuficiente `thin-sparse-v3-comparison.html` estão nos outputs da conversa. A página não executa o jogo nem modifica a sessão aberta.

A Central e o revisor independente conferiram a composição: pontas niveladas nas duas orientações, silhueta fina legível, topo/base coerentes e ausência de halo neon ou pontos coloridos perceptíveis nas escalas apresentadas. Esta é aprovação da inspeção estática, separada do QA no host e da avaliação final de Lucas.

A prévia raw do PNG mostra ciano ao redor das faixas. A leitura dos bytes explica esse efeito: pelo critério `alpha > 0`, `G-R > 60`, `B-R > 60`, `G > 130`, há **16.048 pixels**; 15.561 têm alpha de 1–4/255, 486 têm 5–16/255 e somente um tem 24/255. Nenhum supera 24/255. São resíduos de opacidade muito baixa; não foi alegado que os canais RGB são inexistentes. Não produziram contorno neon perceptível na composição inspecionada. A saída original foi preservada, sem limpeza destrutiva.

Alpha geral: 1.313.479 pixels zero, 1.945 opacos e 257.476 parciais. Bbox com alpha positivo `[65,0,2050,749]`; bbox com alpha >127 `[73,205,2042,649]`. A diferença vem dos resíduos de baixa opacidade. Não há fundo opaco.

## Integração e invariantes

Somente a entrada `thin-sparse` do índice passou a apontar para v3. Dimensões e id lógico permanecem, portanto não é necessária alteração de geometria, culling, cache ou decoder. O índice original/publicado tem SHA-256 `43eff3e74f6fc77d0ffa355ea6b86534ceaa82696fb6443cb63c9581c7256198`, correspondente ao novo pin em `tools/verify-assets.mjs`.

Permanecem os contratos do freeze anterior: compacto desativado, três estilos ativos, espelhamento alternado estável, tamanho local 2×, vento leste, crossfade 40–90, 24 sprites físicos e seis grupos. Os quatro arquivos de código/testes não foram alterados nesta revisão:

| Arquivo | SHA-256 |
|---|---|
| `frontend/src/world-cloud-geometry.ts` | `d4c33a192aaa8c73ba3f4750aa5327f3dc75ba8342c9007b3419000dfb5deeae` |
| `frontend/src/world-cloud-geometry.test.ts` | `b82e554c7db4df6e81610c200f19118097122c322079efc3c9cc17a0d620d999` |
| `frontend/src/world-cloud-layer.ts` | `8357f3e333784fca44716a164e27626ef72f376886e8dd91aa1838aba84e32b2` |
| `frontend/src/world-cloud-layer.test.ts` | `fe2b479d00599688428bd178b8e7ad8b94646d3cd8f6f9752565690d943b419c` |

Os 29 testes focais e lint/typecheck do freeze anterior permanecem associados a esses hashes. A Central informou também **229 testes gerais e lint aprovados** com o mesmo código. `node tools/prepare-maps.mjs --clouds-only` e `node tools/verify-assets.mjs` passaram nesta revisão, saída 0: **726 arquivos, 312 entradas, 269 cópias e dois registros somente de proveniência**. Os **13 checksums** locais também passaram, incluindo versões e painéis históricos. A reconstrução do índice anterior conferiu seu SHA original e preservação das outras três entradas. A verificação específica desta revisão cobre PNG, alpha, dimensões, hash, índice/pin, preparação das cópias e composição estática; resultados do pipeline constam em `assets/art/cloud-studies/thin-sparse-v3-metadata.json`.

Nenhum build frontend/desktop, escrita em `frontend/dist`, operação da partida, save, script de inicialização ou map-view foi executado por esta frente. A Central recebeu o novo freeze para empacotar e conferir em sessão QA isolada, preservando a partida pessoal aberta.
