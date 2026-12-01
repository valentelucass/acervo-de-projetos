# Revisão de desempenho urbano

Data: 21/10/2026, America/Sao_Paulo.

Escopo desta entrega: `frontend/src/pixel-city-layer.ts`, seu novo teste `frontend/src/pixel-city-layer.test.ts` e este relatório. Auditoria dos demais módulos somente por leitura. Fundação local sem commit preservada. Nenhuma janela nativa, publicação, instalação ou build completo executado nesta tarefa.

## Implementado e congelado para integração

**Arquivos de código congelados ao concluir esta revisão:** `pixel-city-layer.ts` e `pixel-city-layer.test.ts`. O central pode integrar a partir deste estado. `map-view.tsx`, câmera, `README.md`, `STATES.md`, geração em `urban-layout.ts`, chão, nuvens e Santos não foram alterados nesta entrega. A nova composição orgânica e a fumaça solicitadas depois continuam com os responsáveis definidos pelo central; não são parte da validação abaixo.

- `View` urbano recebe `bounds`, já disponível em `PixelWorldView` e transmitido diretamente pelo coordenador.
- Cada construção é selecionada pela interseção de sua textura completa com a área visível **antes de `slice(0, budget)`**. A caixa considera `piece.width`, proporção da textura, âncora e rotação; uma torre com o ponto de apoio fora da tela continua presente quando sua parte superior está em tela. Interseções na borda são inclusivas.
- `group.pieces` continua sendo o layout elegível por LOD e máscara de terra, sem recorte permanente pela câmera. Pan pode recuperar todas as peças sem regenerar o layout.
- Mantidos: limite de 2.400 sprites urbanos visíveis e retidos ao fim de cada atualização, trim de excedentes e grupos inativos, cache LRU de 32 layouts e ruas em um `Graphics` por cidade. O chamador continua limitando as localidades candidatas a 18.
- Sprites removidos e camada destruída preservam as texturas e fontes emprestadas do atlas. A densidade urbana, o chão, o mar, as árvores e o HUD não foram alterados.

Referências: `pixel-city-layer.ts:12` (contrato), `:15` (caixa transformada), `:92` (máscara), `:100` (visibilidade antes do orçamento), `:115` (trim) e `:143` (descarte).

## Validado nesta revisão

Comandos executados na raiz real do projeto:

```text
npm.cmd --prefix frontend run test -- src/pixel-city-layer.test.ts
npm.cmd --prefix frontend run test
npm.cmd --prefix frontend run lint
node frontend/node_modules/typescript/bin/tsc -p frontend/tsconfig.app.json --incremental false
node frontend/node_modules/typescript/bin/tsc -p frontend/tsconfig.test.json --incremental false
```

Resultados: **5/5 testes próprios**, **59/59 testes do frontend em oito arquivos**, lint e ambas as checagens de tipos com saída 0. A suíte completa inclui a versão final do teste de orçamento com excedente real. Esses resultados são o snapshot anterior à integração das novas cidades orgânicas/fumaça; o central deve validar novamente a composição integrada.

Os testes usam `Container`, `Sprite`, `Texture` e `TextureSource` reais do Pixi, sem renderer, DOM, imagens ou GPU. Verificam:

1. Construções cruzando as quatro bordas, textura alta com âncora assimétrica e peça rotacionada. O oráculo é `Sprite.getBounds()` do próprio Pixi, sem copiar a fórmula de culling.
2. Cidade real reduzida por uma vista parcial, zerada fora da tela e recuperada integralmente no retorno, com uma única geração do layout.
3. Orçamento com **2.401 peças em tela**, além de uma peça anterior fora da tela. O resultado é 2.400 alocadas/visíveis e a última vaga vai para a primeira peça elegível. Ao reduzir a lista, restam duas; ao limpar, zero. O descarte não destrói a textura/fonte emprestada.
4. Mancha de localidade pequena antes do LOD de edifícios.
5. Máscara de terra preservada durante pan e recuperação, sem materializar uma peça sobre o mar.

Não foram validados nesta tarefa: FPS, tempos de quadro, memória residente, latência visual, QA de bordas no host Windows, smoke desktop, CTest ou build completo. A geometria e a retenção testadas não substituem esses ensaios.

## Inventário de orçamentos e retenção

Limites estáticos do código lido; não são medições de uma partida.

| Camada/recurso | Limite ou comportamento | Implicação para o total |
| --- | --- | --- |
| Cidades genéricas | 18 candidatas; 2.400 sprites ao fim do update | Fora da tela não consomem vagas; grupos inativos liberam sprites |
| Dados urbanos | LRU de 32 layouts | Grupos ocultos podem conservar referências a layouts/peças e `Graphics` até reutilização/destruição; 32 não é um teto de todos os dados urbanos referenciados |
| Árvores do chão genérico | Pool de até 4.000 sprites | Excedentes são ocultados, sem trim; o pool fica retido ao entrar em Santos |
| Nuvens geográficas | Até 24 sprites visíveis e alocados | Compartilham o coordenador, mas têm textura/bitmap próprios |
| Chão genérico | Até 16 chunks, duas texturas/sprites por chunk; células de 1°, 2° ou 4° | 32 texturas de até 1.024²: **128 MiB de texels RGBA teóricos** no extremo; não é memória CPU/GPU medida |
| Água genérica | Pool sem constante própria de teto; peças de .65° | Plano central de até 4×4 células de 4° permite estimativa conservadora de até 26×26 = 676 peças, mais uma água base; sobras ficam ocultas |
| Modelos de clareira | Até 64 entradas | Cache de dados separado dos 32 layouts da camada urbana |
| Terreno mundial | Até oito tiles residentes e duas requisições simultâneas | Fontes/texturas separadas dos chunks locais; cancelamento fora da seleção |
| Subdivisões | Até dois países no cache regional | Incluem mapas preparados e `Graphics`; não entram na contagem de sprites urbanos |
| Santos | Aloca todas as `pieces`; culling apenas altera `visible` | Ao sair da amostra, seus objetos continuam retidos |

Os **6.424 sprites** de cidades + árvores + nuvens (2.400 + 4.000 + 24) são apenas um subtotal da cena genérica. Água, chunks, terreno e recursos costeiros não cabem nesse número.

Santos tem até 4.200 árvores florestais próprias, além das árvores/edifícios de São Paulo e dos bairros. Uma estimativa superior conservadora por leitura é: **4.200 + 397 posições candidatas dos cinco bairros + 600 do perfil máximo de São Paulo + seis montanhas + três indústrias + três barcos = 5.209 sprites de objetos**. A máscara de terra, a ocupação e o layout real reduzem esse número; não se trata de uma observação. Os 397 vêm dos retângulos candidatos dos bairros antes de rejeições: 105 + 91 + 75 + 63 + 63. O sexto distrito é substituído pelo layout de São Paulo.

Somam-se em Santos **36 tiles de água, uma água base e dois sprites de superfície/costa**, além de sete puffs em `Graphics`, máscaras, ruas, docks e outros contêineres. Referências: `coastal-sample-layer.ts:14`, `:289`, `:331`, `:363`, `:375`, `:436` e `:454`.

Ao ativar Santos, `PixelWorldLayer` passa lista urbana vazia e libera os sprites genéricos. O chão genérico é ocultado e cancela preparação, mas mantém pools e chunks. Ao voltar, Santos conserva seus objetos. Portanto o total **retido** após explorar ambas as cenas inclui recursos ocultos; as duas cenas não estão simultaneamente visíveis (`map-view.tsx:489`, `pixel-world-layer.ts:58`, `urban-ground-layer.ts:154`). Não existe um teto global de todos os objetos Pixi derivável apenas do limite de 2.400.

## Gargalos e prioridades restantes — somente leitura

### P1: medir e reduzir os picos de preparação do chão

`UrbanGroundLayer` agenda um chunk por RAF (`urban-ground-layer.ts:240`), mas `buildChunk` (`:277`) executa máscara, dois passes de distância, bioma, ruído e clareiras de até 1.024² pixels em uma chamada síncrona. Esse agendamento limita a frequência, não o tempo de bloqueio de cada chamada. O diagnóstico guarda a última duração, sem distribuição ou máximo. Prioridade: medir picos e percentis durante pan/zoom, depois decidir como fracionar o trabalho. Não adicionar concorrência por antecipação.

Santos também prepara superfície de aproximadamente 1.024×941 pixels e percorre 19.712 posições candidatas florestais, além de ordenar e construir arte, na thread principal (`coastal-sample-layer.ts:62`, `:261`, `:375`). Reexecuta ao trocar referências de mapa/regiões, incluindo chegada das UFs. Seu `prepareMilliseconds` termina em `buildGround`, excluindo `buildArt`, downloads e apresentação.

### P2: aplicar seleção antes da alocação também em Santos

`coastal-sample-layer.ts:436` cria um sprite para cada peça e `:237` somente muda visibilidade. A retenção é o mesmo tipo de trabalho evitável corrigido aqui para cidades genéricas. Próximo candidato: seleção pela área visível antes da alocação, preservando peças e embarcações/âncoras. Esta entrega não altera Santos.

### P2: incluir texturas e pools ocultos na medição de memória

O teto de 4.000 árvores evita crescimento ilimitado, mas ocultar o pool e os chunks não os libera. A água genérica também retém seu maior pool. A estimativa de 128 MiB acima não inclui canvases, buffers temporários, fontes carregadas ou cópias do driver.

Chão e Santos buscam e decodificam separadamente o mesmo `ocean-water-v1.png` (`urban-ground-layer.ts:521`, `coastal-sample-layer.ts:243`). Após visitar ambas as cenas, duas fontes próprias podem permanecer residentes. Compartilhar a fonte exige ownership no coordenador; não foi alterado nem foi medido ganho de memória.

### P3: completar diagnósticos e evitar animação sem mudança visual

`coastal.diagnostics()` conta somente `objects`, excluindo os 39 sprites do chão/água e os puffs/`Graphics`. `map-view.tsx:223` expõe árvores visíveis, mas não `ground.allocated`, embora a camada já o informe (`urban-ground-layer.ts:198`). Contagens atuais não representam toda a cena ou memória.

`pixel-world-layer.ts:102` mantém RAF e solicita renderização até 30 Hz sempre que há view, página visível e movimento permitido, inclusive sem nuvens visíveis ou com falha de textura. Medir esse caso antes de condicionar o ciclo à existência de animação útil.

## Controles de ciclo de vida conferidos por leitura

- Animação chama `requestRender()` sem invalidar a vista; `map-view.tsx:176` agrupa a apresentação e só recalcula seleção/layout quando `viewDirty` é verdadeiro. Vento não regenera cidades.
- RAF de animação, listeners de visibilidade/movimento reduzido e fetches são cancelados no descarte (`pixel-world-layer.ts:102`, `:117`). Preparação do chão é cancelada ao desativar/destruir (`urban-ground-layer.ts:154`, `:512`).
- Coordenador possui atlas/bitmap. Consumidores preservam a fonte emprestada; frames são destruídos sem destruir a fonte antes da liberação final do atlas (`pixel-world-layer.ts:86`, `:117`). Chão/Santos liberam suas próprias texturas geradas, água e bitmaps (`urban-ground-layer.ts:507`, `coastal-sample-layer.ts:497`).
- Terreno cancela requisições sem demanda e libera imagens; regiões descartam países excedentes e requisições abortadas (`map-view.tsx:274`, `:328`). Labels têm trim por recência (`:452`).

Os números históricos de 4.433 objetos alocados, 1.966 visíveis e 209,8 ms em `STATES.md` pertencem à revisão anterior. Não demonstram o resultado deste culling nem da nova geração urbana. Integração, atualização canônica do estado, smoke e QA nativo ficam com o central.
