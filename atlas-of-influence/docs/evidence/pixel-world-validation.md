# Validação da amostra pixel — 21/10/2026

## Escopo e resultado

A direção é o conceito 3, Cidades em miniatura. A primeira implementação foi rejeitada pelo usuário, especialmente a água. A revisão substitui o mar de traços repetidos, remove três contornos costeiros rígidos e troca os bairros prontos por objetos individuais. Mata mais contínua, ruas discretas e três navios em posições diferentes completam a revisão.

Foi observada no jogo, mas não está declarada como reprodução integral do conceito ou arte final aprovada. Desenho urbano, praias, relevo e transições ainda exigem refinamento. Ruas, construções, vegetação e galpões são composição ilustrativa, não cadastro urbano.

## Verificações técnicas finais

- `scripts/test.ps1`: saída 0 após a última mudança de código. Build desktop Debug, CTest 5/5, testes IBGE 7/7, Vitest 26/26 e ESLint aprovados.
- `tools/verify-assets.mjs`: 704 arquivos únicos; 298 entradas verificadas, 261 cópias publicadas. Dois registros de fontes de autoria são somente proveniência; o cache não é distribuído.
- `scripts/run.ps1 -Smoke -NoBuild`: saída 0, documento local e bridge nativa conectados.
- `scripts/run.ps1 -NoBuild`: janela Windows aberta e observada com mundo, catálogo, Brasil e botão Explorar litoral de Santos. A aproximação abriu a amostra e fechou o painel; botão de zoom ampliou a cidade. Janela mantida aberta.

## Inspeção visual

Prévia de produção em 1280×720 e janela nativa capturada em 1442×898 pixels. O panorama usa o oceano novo, gelo branco em Groenlândia/Antártida e nenhum nome permanente no início. Nuvens, costa, casas individuais, torres e galpões foram observados em Santos, em foco 384 e aproximação 512.

O primeiro ensaio da nova água esticava uma textura por toda a extensão, criando brilhos muito grandes. A revisão final usa 36 sprites de 0,65 grau, textura compartilhada, espelhamento alternado X/Y e alpha 0,54 sobre azul calmo. Isso controla escala e contraste sem alterar o PNG. A textura gerada não é perfeitamente repetível por si só; a continuidade é obtida pela aplicação espelhada.

A máscara local une as UFs antes de calcular a distância à terra. Assim, arestas administrativas internas não produzem praias. O chão é preparado uma vez por geometria, com limpeza ao substituir recursos. Fonte local observada: IBGE-UF-snapshot; não o ZIP anual 2025. As geometrias oficiais continuam intactas; recortes só atendem à renderização da amostra.

Escape, com o painel já fechado, limpou a seleção e os rótulos sem apagar a cena. A máscara IBGE em cache permaneceu na amostra. Console da prévia sem erros ou avisos capturados ao final.

Caso final observado no zoom 512: 4.433 objetos alocados, 1.966 visíveis, cinco nuvens, um tile residente e um país no cache regional. Antes de Escape, 27 UFs visíveis; depois, zero regiões exibidas, paisagem ainda ativa e mesma fonte IBGE. A preparação do chão marcou 209,8 ms nesse caso (uma revisão anterior marcou 191,6 ms). Isso não é medição de FPS, tempo de quadro, memória ou inicialização completa. Há trabalho de preparação perceptível a medir/otimizar antes da expansão.

## Autoria e integridade

PNG original copiado sem edição, ferramenta integrada image_gen. Prompts e referência estão em `assets/art/miniatures/revision-v2.md` e no README vizinho.

| Arquivo | SHA-256 |
| --- | --- |
| miniature-world-v2.png | 23b17ed4ecce5451685f441b31575c4b7af79a523250146a8c6778db70da962a |
| miniature-world-v2.json | 7be6920e95573e3ddc724ae6f5303645bd47c2ce9d14fbf2c56cfb0bbc6a43e4 |
| ocean-water-v1.png | 24a8394cd8773854d5fe0328819f2fd98f6af5b5d39bda36495e7f36dfdad775 |
| cloud-v1.png | f09e9e49f35e7e4b87aa6a1c44094ef8bfadfba250d8a2d4d80973db8109e6bb |
| pixel-base-map.png | a221d13c66627f286d30679b4b449f673eb9236423b4fde62f9d5cb661f8ab9b |
| terrain.json | 1028ec4d49631dd9b12d147462aeebb1ab4e3eedffe2395221f5ee7bc3f4196c |
| prepare-pixel-terrain.py | 1fa76c354108aef02d590ab86625372f1d167dc724c19cf2caa9241591004368 |

Atlas RGBA 1536×1024: 901.113 pixels alpha zero e 492.274 pixels alpha≥240, em 1.572.864 pixels. Seis frames medidos com Pillow sem alterar o PNG; janela do galpão mais larga que a célula nominal, evitando cortar sua silhueta. Atlas v1 preservado como estudo, fora do diretório público ativo.

Terreno: 73 PNGs RGB (base e 72 blocos), 49.897.779 bytes. Autoria Python 3.12.14, Pillow 12.3.0 e NumPy 2.3.5, sem requisitos de runtime. PNG oceânico obrigatório com hash fixo; ausência ou hash incorreto interrompem a autoria antes da escrita. Metadados registram textura, fonte geográfica, classificador de bioma, script e seed.

QA de autoria: cópias, dimensões e hashes exatos; textura refletida com bordas LR/TB idênticas, inclusive índices negativos; overlaps da água exatos. Em um repaint de faixa de terra, um pixel variou um nível RGB por janela numérica; não foi emenda na água. Os 6.063.023 pixels polares conferidos permaneceram sem vegetação. O verificador normal confere hashes/metadados; decodificação RGB e comparações foram verificações adicionais de autoria.

## Capturas e limites

Capturas brutas desta conversa foram salvas no diretório outputs da tarefa: `mundo-pixel-revisado.png`, `santos-mar-revisado.png`, `santos-mar-revisado-desktop.png` e `santos-antes-revisao.png`. Não são imagens conceituais apresentadas como execução.

M1 continua aberto. Não foram medidos FPS/RAM/VRAM, requisitos mínimos ou campanha completa. Cobertura de outras cidades, transições da borda local, janela menor e inspeções geográficas ampliadas seguem pendentes. Crescimento urbano ligado à economia e clima simulado não existem nesta revisão. Nenhuma arte proprietária de Age of History foi integrada.
