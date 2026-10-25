# Transição para terreno e cidades locais

Data: 21/10/2026, America/Sao_Paulo.

## Implementado nesta revisão

O relato do usuário descreve peso elevado durante a aproximação que revela chão local, árvores e várias cidades. Foi identificado um bloqueio concreto: o chão agendava um chunk por quadro, mas executava **todos os passes de até 1.024² pixels numa única chamada síncrona**. Agendar uma chamada por quadro não limitava a duração dessa chamada.

Arquivos desta área: `urban-ground-layer.ts`, `urban-ground-preparation.ts`, `urban-ground-preparation.test.ts`, `urban-ground-layer.test.ts`, `pixel-city-layer.ts`, `pixel-city-layer.test.ts` e este relatório. Os outros responsáveis conservam composição urbana, nuvens, Santos, câmera e integração. Fundação local preservada, sem publicação ou execução da janela nativa nesta subtarefa.

- O preparo é um gerador com etapas curtas: máscara, linhas da classificação/distância, pintura e bandas de candidatos de árvores. `advanceGroundPreparation` avança por aproximadamente **4 ms** e retorna ao navegador; o RAF seguinte retoma o progresso. Não foi criado worker, serviço ou relógio de animação adicional.
- O mapa macro permanece utilizável enquanto a cobertura local termina de preparar. Uma mudança que retira o chunk da seleção cancela o trabalho inacabado; sair do detalhe também cancela. Texturas e sprites do chunk são criados somente no commit, evitando alocações Pixi de trabalhos abandonados.
- Constantes de clareira são compiladas uma vez por chunk. O loop por pixel não revalida rank/raio de todas as cidades; pontos fora do alcance são descartados antes de calcular distância. A coordenada temporária também é reutilizada, evitando um array novo por pixel.
- Até 64 modelos de cidades já vistas no país conservam suas clareiras. A saída de uma cidade da lista visível não apaga sua clareira nem invalida todos os chunks correspondentes. O histórico continua limitado e é apagado ao mudar a geografia selecionada.
- O raio de clareira acompanha a arte atual: `max(0,08°, layout.radius + 0,035°)`. Retirados os pisos antigos de 0,63° para São Paulo, 0,45° para metrópoles e 0,33° para capitais. Esses pisos deixavam grandes vazios ao redor dos novos bairros compactos. A mudança da clareira é intencional; não é uma mudança no campo de floresta ou na classificação de biomas.
- Cidades conservam uma máscara incremental por identidade/origem/geografia, até 32 entradas: mudar de LOD só testa novas prioridades. Pan, retorno ao LOD anterior e reordenação de grupos reutilizam o resultado. Não se calculam todas as prioridades antecipadamente no primeiro LOD.
- Vias recortadas em terra são agrupadas em trechos contínuos e desenhadas com um stroke por trecho, em vez de repetir um stroke por pequeno segmento. Pontos compartilhados também reutilizam consultas geográficas. O orçamento de 2.400 sprites e o descarte das texturas emprestadas continuam preservados.
- Diagnóstico existente `prepareMilliseconds` conserva o tempo de CPU acumulado do último chunk completo. Acrescentados `prepareSliceMilliseconds` e `maxPrepareSliceMilliseconds`, para distinguir custo total e maior bloqueio de uma etapa. O alvo de 4 ms é cooperativo: operações Canvas indivisíveis, alocação e coleta de memória podem excedê-lo.

## Medição comparativa

Executada uma comparação em Node/Vitest com a cópia original de `urban-ground-layer.ts` salva antes das alterações e a implementação nova. Fixture: um chunk de **4°/1.024²**, máscara sintética inteiramente terrestre, paleta vegetal, dez cidades com raios de clareira definidos. Operações de desenho Canvas/GPU foram substituídas por buffers, mantendo os loops reais de máscara/distância, paleta, ruído, clareiras e árvores. Os tempos medem **CPU deste ambiente, não FPS, GPU ou fluidez no host Windows**.

Comando da medição: `npm.cmd --prefix frontend test -- urban-transition-benchmark.test.ts --reporter=verbose --disableConsoleIntercept`.

| Execução | Chamada síncrona original | CPU total novo preparo | Fatias | Maior fatia |
| --- | ---: | ---: | ---: | ---: |
| 1 | 597,22 ms | 398,23 ms | 85 | 9,94 ms |
| 2 | 606,51 ms | 402,92 ms | 86 | 7,49 ms |
| 3 | 606,72 ms | 430,40 ms | 92 | 7,58 ms |

Nos três casos, os **dois buffers RGBA resultaram idênticos byte a byte** (zero bytes diferentes) e foram retidos os mesmos **6.000 candidatos de árvores** no chunk. Essa comparação usa os mesmos campos e raios fornecidos à fixture, isolando as otimizações. Ela não afirma que a clareira final da cidade permaneceu idêntica: o novo layout tem raio menor e os pisos antigos foram removidos por intenção artística. A redução de CPU total vem das constantes de clareira compiladas e da menor criação de temporários; o fracionamento reduz o bloqueio contínuo, mas distribui o carregamento por mais quadros.

A fixture de benchmark e a cópia anterior foram conservadas em `work/` do chat Cidades e animações, fora dos arquivos de produção. Os dois arquivos usados temporariamente em `frontend/src/` foram removidos após a medição. Para repetir a comparação exata, copiar `work/urban-ground-layer-before.ts` para `frontend/src/urban-ground-layer-before-benchmark.ts` e `work/urban-transition-benchmark.test.ts` para `frontend/src/urban-transition-benchmark.test.ts`, executar o comando acima e remover somente essas duas cópias temporárias. O `work/` desta rodada fica em `C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-cidades-animacoes/work`.

## Verificações automatizadas

- `npm.cmd --prefix frontend test -- urban-ground-preparation.test.ts urban-ground-layer.test.ts pixel-city-layer.test.ts`: **12/12 testes aprovados** em três arquivos.
- `tsc --noEmit -p frontend/tsconfig.app.json`: saída 0.
- `npm.cmd --prefix frontend run lint`: saída 0.
- A checagem integrada de tipos dos testes coincidiu com edições paralelas em Santos/nuvens e encontrou inconsistências transitórias nesses arquivos, reportadas aos responsáveis. Não houve erro de tipos nos arquivos desta subtarefa. O central deve repetir a checagem ao concluir sua integração.

Os novos testes verificam controle devolvido entre etapas, conclusão sem perda de progresso, mapa macro preservado antes do commit, cancelamento sem criar texturas, recuperação ao voltar, mesma distribuição de árvores após dividir em bandas, clareiras equivalentes ao campo original incluindo fades/sobreposições, ausência de rebake quando uma cidade sai da lista visível e reuso de máscara entre LOD/pan/reordenação. Os testes de culling, recuperação da cidade, indústrias, orçamento, terra e texturas emprestadas continuam passando. Uma asserção antiga de mais de 100 peças foi removida do teste de recuperação: a arte pode reduzir o volume; o comportamento relevante é recuperar integralmente o mesmo conjunto.

## Limites e QA necessário

A preparação deixa de bloquear toda a janela por um chunk completo; isso não comprova a experiência final da transição. O central precisa medir pan/zoom no navegador e no host, inclusive os custos Canvas reais, upload de textura, primeiro desenho, cache frio/quente e troca entre Santos e chão genérico. O prazo para aparecer cobertura completa pode aumentar ao distribuir o trabalho entre quadros. Não foi medido consumo residente ou FPS, e não foram executados build desktop, CTest ou smoke nesta subtarefa.

Santos ainda pode preparar sua superfície e objetos de uma vez; o central está tratando a camada costeira nesta mesma rodada. Essa parte não foi alterada aqui. Também permanece uma geração de layout visual para as clareiras e outra para o renderer de cidades; o responsável pela arte está reduzindo seu custo, portanto não foi introduzido um cache global adicional nesta revisão.
