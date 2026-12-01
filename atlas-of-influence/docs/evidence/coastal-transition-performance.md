# Transição costeira: preparo, culling e retenção

Data: 21/10/2026, America/Sao_Paulo.

**Implementado, validado nos limites abaixo e congelado para integração.** Ownership desta entrega: `frontend/src/coastal-sample-layer.ts`, novo `frontend/src/coastal-sample-layer.test.ts` e este relatório. Não foram alterados chão genérico, cidades genéricas, geração de layout, nuvens, câmera, host, README ou STATES. Trabalho local preservado; nenhum serviço, instalação, push, build integral ou janela nativa executado.

## Diagnóstico da faixa relatada

Santos já exige zoom **≥128**, interseção com a área de foco e viewport contido na extensão costeira. O retorno quando inativo ocorre antes de buscar água, preparar a superfície ou construir arte. `setTextures` também só atualiza a cena visível. Portanto **a preparação inicial de Santos não explica o pico em 64–96**. Esse achado foi enviado ao chat solicitante, que coordena o preparo fracionado dos chunks do chão genérico em outra área.

O custo reproduzido nesta área era outro: depois de visitar Santos, todos os seus sprites continuavam alocados ao afastar; na entrada, eram alocadas peças de toda a composição, mesmo fora da tela. Além disso, trocar a referência do mapa mundial reconstruía chão e arte, inclusive quando a mesma referência de UFs continuava sendo a fonte efetiva da máscara.

## Implementado

- O culling preserva a lista completa `pieces`, os pixels das superfícies, as ruas e a água. Não altera densidade, ativação por zoom ou posição das peças. A única alteração artística posterior, solicitada pela coordenação, é o envelope de clareira de São Paulo descrito abaixo.
- `buildArt` prepara caixas de interseção das texturas completas uma vez, considerando largura, proporção, âncora e rotação. Pan compara essas caixas com a vista; cria um sprite somente para cada peça que a intersecta. Borda inclusiva conserva as partes de edifícios/árvores que entram na tela com o ponto de apoio fora dela.
- Cada peça conserva o próprio sprite enquanto visível, sem reconfigurar propriedades em cada atualização. Ao sair da vista, o sprite é destruído preservando textura e fonte emprestadas. Ao retornar, o sprite é reconstruído da mesma peça, na ordem original de desenho. Barcos permanecem depois das peças estáticas.
- Ao desativar Santos, todos os sprites estáticos são liberados; o chão já preparado e os dados de peças continuam em cache, evitando novo raster no retorno. Os três barcos possíveis e os sete puffs pequenos conservam identidade/fase. O relógio existente continua responsável pela animação; nenhum RAF foi acrescentado.
- A chave efetiva do preparo é `regions ?? land`. Trocar coarse/detail com as mesmas UFs não refaz costa, chão ou arte. Uma troca real da fonte da máscara continua invalidando o preparo.
- O descarte final mantém a separação de ownership: atlas emprestado preservado; água, superfícies e bitmaps próprios liberados.

### Correspondência com São Paulo compacta

A antiga mancha de São Paulo em `districts`, `[-46.626966, -23.556734, .60, .27, 0]`, ainda alimentava `urbanInfluence` mesmo com a geração de casas desse distrito substituída pelo layout próprio. Isso removia floresta em uma área muito maior que a nova composição urbana. Por solicitação explícita da coordenação, somente essa entrada passou a **`.28 × .13`**, com folga em torno do envelope compacto informado pela equipe de layout (aproximadamente `.24 × .11`). As outras cinco manchas costeiras aprovadas de Santos foram preservadas integralmente.

Esse ajuste intencional permite floresta no entorno da nova São Paulo e muda o raster de clareiras e a seleção espacial das árvores. Não pretende manter os pixels da antiga clareira gigante. A comparação de desempenho abaixo foi refeita com **o mesmo envelope compacto nas duas estratégias**, aplicando apenas essa constante em memória à baseline antiga; assim, os hashes de equivalência isolam o culling, sem confundir a correção artística com diferenças de alocação.

## Medição reproduzida

Ensaio local **sem renderer/GPU ou janela**, com Node, PixiJS 8.22.0 e Canvas real do runtime existente (`@napi-rs/canvas`). Sem instalação de dependências. Usa os mapas preparados reais (`world-detail.json`, `world.json`, `regions/BRA.json`), o gerador urbano carregado uma vez para ambas as versões e dimensões/âncoras reais dos frames do atlas. Texturas de objetos não carregam pixels/GPU neste ensaio; o raster da costa usa Canvas real.

Comparadas a cópia da camada anterior à alteração e a camada final no mesmo processo. Um ciclo de aquecimento descartado e três amostras por versão, com coleta de lixo antes de cada ciclo. Câmera de referência: 1280×720, escala base 4, centro em Santos `[-46.328496, -23.961836]`; zooms 64/80/96, entrada em 128, aproximação em 192, cem pequenos pans, saída para 96 e retorno. Troca coarse/detail exercitada em 192 com a mesma referência de UFs.

| Medida | Antes | Depois |
| --- | ---: | ---: |
| 300 atualizações alternando 64/80/96, sem visita prévia | 0 canvases grandes, 0 fetches, 0 objetos | Idêntico |
| Objetos alocados na entrada em 128 | 4.483 | 4.125 |
| Objetos alocados na aproximação em 192 | 4.483 | 2.658 |
| Objetos retidos após sair para 96 | 4.483 | 3 |
| Troca de mapa mundial com UFs inalteradas, mediana | 262,91 ms | 0,56 ms |
| Canvases recriados nessa troca | 3 | 0 |
| Primeira entrada em 128, mediana | 267,27 ms | 282,17 ms |
| Cem pans, tempo acumulado mediano | 20,43 ms | 18,47 ms |
| Saída para 96, mediana | 0,005 ms | 4,06 ms |
| Retorno para 192, mediana | 0,05 ms | 7,94 ms |

Os 4.480 dados de peças, três barcos e sete puffs permaneceram iguais nas duas versões deste snapshot. A contagem inclui árvores e objetos da amostra; **não é o total da cena inteira**. Os 39 sprites de chão/água, máscaras, Graphics, fontes/texturas e recursos das outras camadas ficam fora dessa coluna.

O ganho comprovado é a eliminação do raster redundante e a redução de objetos alocados/retidos. O trim e a recuperação transferem algum trabalho para saída/retorno; pequenos pans ficaram na mesma ordem de grandeza. **O primeiro preparo síncrono continua custoso e não teve ganho medido.** Os tempos variam com aquecimento, GC, carga concorrente e diferenças entre Canvas do ensaio e WebView2. Não representam FPS, tempo de quadro, memória residente ou latência na aplicação desktop.

Rastreabilidade local: harness `C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-desempenho/work/measure-coastal.cjs`, baseline `coastal-sample-layer.before.ts` e resultado bruto `coastal-measurement.json` na mesma pasta. Execução: `node --expose-gc <caminho-do-harness>`. O harness transforma TypeScript apenas em memória; não compila/publica a interface nem chama servidor. O fetch de água retorna indisponível de forma controlada; o PNG não é alterado.

## Aparência e invariantes validados

O comparativo com o mesmo envelope compacto calculou hashes SHA-256 dos pixels RGBA das duas superfícies geradas, dos dados completos de peças e da sequência de atributos dos sprites que realmente intersectam a tela, usando `Sprite.getBounds()` do Pixi como oráculo. **Todos foram idênticos entre estratégias**, também após pan, saída/retorno e troca de mapa. É equivalência dos dados de desenho e do raster no ensaio, não QA visual do host.

Cinco testes próprios cobrem:

1. Nenhum preparo, fetch de água ou alocação de arte em zoom 64–96 ou fora da extensão costeira.
2. Seleção antes da alocação, quatro bordas, textura alta/âncora assimétrica e rotação, sem mutilar a lista de peças.
3. Reuso de sprites que continuam visíveis, ordem e atributos recuperados no pan, liberação ao afastar e identidade/movimento dos barcos e da fumaça preservados.
4. Ausência de rebuild na troca do mapa com UFs iguais e invalidação quando muda a fonte efetiva da máscara.
5. Destruição de sprites e recursos próprios sem destruir o atlas emprestado.

Comandos finais e resultados:

```text
npm.cmd --prefix frontend run test -- src/coastal-sample-layer.test.ts
  5/5 testes; saída 0
npm.cmd --prefix frontend run lint
  saída 0
node frontend/node_modules/typescript/bin/tsc -p frontend/tsconfig.app.json --incremental false
  saída 0
node frontend/node_modules/typescript/bin/tsc -p frontend/tsconfig.test.json --incremental false
  saída 0
```

Revisão independente por leitura conferiu caixa transformada, ordem de inserção/remoção, chave da máscara, recuperação e ownership; sem achados acionáveis. O import de tipo não utilizado apontado durante a colaboração foi removido antes das checagens finais.

## Limites e integração

O raster inicial continua síncrono na primeira ativação de Santos e quando a máscara real muda. Fracioná-lo com publicação somente ao terminar exigiria coordenar um estado de prontidão com `map-view`, que hoje usa `coastal.container.visible` para suprimir o chão/cidades genéricos. Proposta ao central: separar demanda local de cobertura pronta antes de tornar esse preparo assíncrono; manter o terreno/cidades anteriores durante a preparação. Não se mudou esse contrato nesta entrega.

Superfícies, água e dados de peças continuam retidos ao sair, para evitar repetir o pico no retorno. A água ainda é carregada separadamente por Santos e pelo chão genérico. Essas retenções não foram medidas em bytes e não são resolvidas pelo trim dos sprites. `prepareMilliseconds` histórico continua medindo somente `buildGround`, enquanto a coluna de primeira entrada acima mede a chamada completa de `update`.

Sem smoke nativo, QA visual, build/CTest ou suíte integral nesta tarefa, conforme divisão entre chats. O central valida o conjunto após integrar chão, nuvens, layout e host. O pico relatado em 64–96 precisa ser reavaliado no conjunto; esta entrega não afirma tê-lo resolvido sozinha.

Arquivos de código congelados:

```text
coastal-sample-layer.ts
SHA-256 DCF40721F5CDC6DC1307BA30BC81A241AFEE747A08B53820F6D0D6BEC51039FD
coastal-sample-layer.test.ts
SHA-256 869AAF975FC1124C90648B0C0AFC83470EF28B9B613E45D155EAC16B02DD0445
```
