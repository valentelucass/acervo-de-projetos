# Regressão de fidelidade física do mapa

Rodada de 21/10/2026. **Código congelado e liberado à integração central após a conferência final do Saara.** O horário e os hashes estão no checkpoint anexado. Nenhum build integral ou host nativo foi aberto por esta frente. Este relatório separa correção física, apresentação local, testes, renderizador WebGL e limites remanescentes.

## Falha anterior reconhecida

A solução anterior desta frente promoveu a pintura a autoridade física: `UrbanGroundLayer.isPaintedWater` alimentava chão, árvores, vias, edifícios e a cena costeira. Isso foi um erro. A cor de uma célula artística não comprova a existência nem a extensão de um corpo de água.

Havia também um erro no classificador: a condição `blue > green * .87` identificava sombras verdes escuras como água. O tile/base em Taubaté nos controles `[-45.60,-22.97]` e `[-45.65,-22.96]` contém `[0,25,22]`; em Santos `[-46.33,-23.96]`, `[16,36,32]`. ADM0 e UFs indicam terra nesses controles. Essas sombras passavam a ser pintadas de azul pela cena local. O tamanho das células ampliadas explicava os grandes recortes ortogonais nas capturas rejeitadas.

Os probes anteriores de [transição entre escalas](world-scale-transitions.md) usavam a própria classificação RGB como oráculo. Confirmavam a preservação da classificação, inclusive dos falsos positivos; **não validavam fidelidade física**. As conclusões geográficas daquele ensaio estão superadas por esta rodada. Manter o resultado antigo como evidência histórica não o torna uma aprovação da correção anterior.

## Autoridade implementada

- Costa/terra: ADM0 detalhado Natural Earth, preservando polígonos, partes, anéis e recortes. A união das UFs continua administrativa e não define a costa física.
- Água continental: 1.355 feições poligonais Natural Earth, acrescidas de quatro relações primárias OpenStreetMap para lacunas confirmadas: Billings, Guarapiranga, Paraibuna e Baía de Havana. Ilhas nos anéis internos são preservadas.
- Rios: linhas da fonte separadas da máscara, desenhadas como traço cartográfico de um pixel de tela. Nenhuma largura física ou polígono é inferido de uma linha central.
- Arte: cores, sombras, microtextura e árvores não alteram a topologia. Sombras verdes reais deixam de ser classificadas como água. A extensão/interpolação da paleta de terra serve exclusivamente para colorir terra já comprovada por vetor.

`MapView` carrega os arquivos locais sob demanda e prepara um provider físico estável. Chão genérico, cena costeira e filtros de ruas/edifícios recebem esse provider; a revisão não depende de entrada/saída de tiles artísticos do cache. O detalhe físico aguarda ADM0 detalhado e água vetorial prontos. Não há consulta externa durante a partida.

O chão genérico rasteriza diretamente a união ADM0, subtrai lagos por seus polígonos e publica chunks completos de 256 pixels por grau. A superfície local opaca evita que uma célula grosseira da base continue visível como um falso recorte físico. Esse número é uma resolução de desenho, não a precisão da fonte. A pintura macro original continua no panorama; ela não decide a elegibilidade física de objetos.

O PNG original do mar permanece intacto. Tanto o chão genérico quanto Santos o reutilizam com repetição espelhada e mistura no renderizador. Os 73 PNGs do terreno, atlas, nuvens e dados de países não foram reescritos nesta correção.

A primeira rodada vetorial ainda ampliava RGB bruto da pintura no chão local: as mesmas sombras que deixaram de ser água continuavam como enormes massas quase pretas com contornos de células. A revisão visual rejeitou esse material mesmo com a máscara correta. A versão final normaliza **somente a cópia local `landColors`, antes do BFS e da interpolação**: usa a família verde existente em Santos, âncoras próprias para seco/rocha/deserto e desvio de luminância limitado a ±6. Gelo conserva suas cores. Sombras verdes extremas recebem fallback oliva, mantendo sua classe original; esse ajuste não altera a máscara nem o campo de árvores. O mesmo campo orgânico mundial de Santos modula o material verde, sem dependência de chunk/câmera. Não se usa apenas um blur sobre os blocos escuros.

A revisão estendeu a mesma compressão ao deserto após identificar barras marrons quase pretas no Saara: a família arenosa usa `[194,169,114]` com desvio moderado e relevo orgânico de baixa intensidade. Não se conserva RGB bruto escuro só por pertencer à classe desértica. Areia continua quente, gelo continua distinto e nenhuma classe de vegetação/spawn é alterada por essa apresentação.

## Fontes, resolução e limites

| Fonte física | Versão / escala | Uso e limite |
| --- | --- | --- |
| [Natural Earth ADM0](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson) | Tag v5.1.2; 1:10.000.000 | Costa mundial generalizada. Não homologa canais urbanos, aterros, cais ou margens atuais. |
| [Natural Earth lagos](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-lakes/) | Fonte pinada na mesma tag; 1:10.000.000 | Inventário cartográfico seletivo. Omissões locais foram confirmadas, incluindo Billings antes do complemento. |
| [Natural Earth rios](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/) | Fonte pinada na mesma tag; 1:10.000.000 | Centerlines generalizadas, sem largura ou margem física. |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Quatro relações e seus nós/ways, snapshot 21/10/2026, versões e SHA-256 pinados | Complemento regional de polígonos reais, licença ODbL 1.0 e crédito visível. Não completa o inventário mundial nem mede o nível atual de água. |

**10m significa escala 1:10 milhões, não dez metros de resolução.** A máscara mundial ainda herda generalizações e omissões dessas fontes. As quatro relações regionais preservam coordenadas e topologia da fonte, sem simplificação ou contornos inventados. Referências, hashes, bytes e etapas de autoria estão em [fontes globais](physical-geography-sources.md) e no [complemento regional](physical-geography-regional.md). O manifesto principal registra fontes e cópias locais verificáveis.

Os três JSONs físicos publicados somam **11.526.113 bytes**, carregados sob demanda; os rios iniciam em zoom 8. O custo de parsing, índices e snapshots de cores aumenta a memória frente ao checkpoint anterior. Não foi medido o pico de memória no host. As referências artísticas continuam limitadas a oito tiles, chão a 16 chunks, árvores a 4.000 e objetos urbanos genéricos a 2.400 sprites retidos. A cena costeira tem orçamento separado, preservado nesta rodada.

Em zoom 32/64, o panorama ainda usa o raster artístico original; pequenos corpos regionais acrescentados ao vetor podem não aparecer azuis nesse raster. O chão físico aparece progressivamente entre 64 e 96. Portanto a existência do provider em todas as escalas não é uma alegação de que o panorama mostre todo reservatório ou baía detalhada. A generalização visual macro está preservada e a ausência desses detalhes é um limite conhecido do LOD, separado dos falsos buracos azuis locais corrigidos.

## Conferência independente

A auditoria de referência consultou mapas/documentação primários de Santos, IBGE, CETESB, CENSIPAM, NASA e GEUS, além das geometrias primárias locais. Essa conferência não foi uma homologação georreferenciada de todas as margens. A comparação separa o que os controles regionais sustentam de lacunas e limites da fonte; não estima uma acurácia mundial.

| Área | Controle físico |
| --- | --- |
| Santos | Cidade em terra, baía e oceano em água; recortes preservados por ADM0, sem veto das sombras RGB. |
| São Paulo | Centro em terra; Billings e Guarapiranga precisam dos polígonos regionais, não de pixels ou buffers. |
| Taubaté | Sede em terra, sombras `[0,25,22]` terrestres; Paraíba do Sul como centerline cartográfica, Paraibuna por polígono regional. |
| Belém | Controle urbano `[-48.49,-1.455]` em terra; estuário `[-48.55,-1.4]` e `[-48.705,-1.405]` em água apesar das UFs. A âncora de catálogo `[-48.50444,-1.45583]` cai na água da fonte detalhada e não é um controle de terra. |
| Global | Superior, Vitória, Baikal, Cáspio, mares e antimeridiano; amostras de Saara, Groenlândia e Havana. Gelo e biomas continuam aparência artística, não classificação da máscara física. |

## QA e regressões adicionais

O QA usa o código real de `MapView`/PixiJS compilado isoladamente e o renderizador WebGL2 em Chrome headless/ANGLE SwiftShader. Playwright entrega os arquivos locais por interceptação em memória; nenhum servidor, jogo nativo ou serviço foi aberto. O bundle de produção integrado fica a cargo do Central.

Capturas só de fallback não bastaram: ao aguardar o término da cena costeira, o QA revelou que a interseção do viewport com a área de Santos ativava a cena também sobre Taubaté. Quando totalmente opaca, ela escondia cidades, floresta e o rio. Restringir somente o centro da câmera também foi insuficiente no pan intermediário `[-46,-23.3]`, zoom 192, viewport 1280×720.

A versão final limita a própria cena por uma **máscara alfa suave no foco** (textura 256×256, cobertura zero nas bordas e completa a 0,12° para dentro). O chão genérico permanece ativo abaixo dela. Somente Santos, São Paulo, São Vicente, Praia Grande, Guarujá e Cubatão têm substituição individual, por nome e posição; outras localidades e sua fumaça continuam visíveis. Os rios passam acima dos dois chãos. Isso conserva Taubaté e São José no mesmo enquadramento em que a cena costeira está opaca à esquerda.

O preparo costeiro rasteriza polígonos de lagos diretamente, evitando repetir a consulta geográfica para cada pixel. O mapa de base permanece disponível enquanto o detalhe é preparado; a latência fria medida está registrada abaixo e não foi declarada resolvida.

A ida e volta quente revelou ainda um despertar ausente do relógio: `advanceTransition` precedia `updateView`, e uma costa em cache podia reentrar pronta com alpha zero sem novo quadro. A reentrada pronta agora solicita o relógio existente uma vez. A regressão reproduz Santos pronto → 32 → pan `[-46.028496,-23.961836]` em 192 e revela alpha 0 → 0,5 → 1 sem refazer o chão. Não foi criado outro RAF.

## Validação final e evidências

| Verificação | Resultado observado |
| --- | --- |
| `npm test`, frontend, 23:31 | **223/223 testes em 22 arquivos**. Inclui 12 testes físicos globais/regionais, 16 da costa, RGBs reais, máscara independente, substituição individual, retorno quente e contraste local da areia. |
| `npm run lint` e `npx tsc -b --pretty false` | Saída 0 na árvore compartilhada. |
| `node tools/verify-assets.mjs`, após todos os novos assets | Saída 0: **312 entradas, 269 cópias e 726 arquivos**; dois registros históricos somente de proveniência. |
| Grade WebGL antes da normalização final de cor | **50 capturas**: mundo, Santos/SP/Taubaté/Belém, três represas, Saara, Groenlândia, Havana, zooms 32/64/128/192/256 e retornos. Zero erros JS ou requisições falhas; 8.721 chamadas de desenho observadas. |
| Regresso exato quente de Santos | 192 → 32 → pan 192 → retorno: pronto/alpha 1, sem reconstrução; retorno idêntico pixel a pixel. |
| Material normalizado verde/rocha | **8 capturas**, zero erros JS ou requisições falhas, 3.805 chamadas de desenho observadas. Taubaté 256 frio/retorno: **0/1.036.800 pixels alterados**, mesmas 12 localidades e 951 árvores. |
| Última correção do material desértico | **1 nova captura Saara 192**, barras escuras ausentes, areia preservada, chão pronto, zero árvores, zero azul em 136 amostras. **Zero erros, avisos ou requisições falhas**, 1.437 chamadas de desenho. Os hashes dos três dados físicos não mudaram. |
| São Paulo dedicado no checkpoint congelado | **1 captura SP 192**, costa pronta/alpha 1 e chão genérico pronto; SP, Santo André, Santos e reservatórios visíveis. Zero erros, avisos ou requisições falhas; 1.951 chamadas de desenho. Crédito OpenStreetMap visível no CSS normal, fora do modo só mapa da captura. |
| Globais após a apresentação | Groenlândia idêntica à captura anterior por SHA-256, **zero árvores**, gelo preservado. Havana conserva água no controle da baía regional e terra oliva. O Saara dessa rodada de oito ainda tinha barras escuras, foi rejeitado e substituído pela captura final de areia comprimida abaixo. |

Os termos “frio” dos nomes significam primeira visita àquele foco na sessão, não um novo processo/contexto do navegador para cada local. Movimento reduzido fixa as fases de nuvens/navios para comparação. O oráculo geométrico lê diretamente os polígonos de ADM0 + água global/regional; a detecção de azul na imagem é apenas diagnóstico. Sprites, copas, nuvens e centerlines podem ocupar o pixel amostrado e não redefinem o resultado físico.

Na grade antes da paleta, seis dos sete retornos 192 foram idênticos pixel a pixel. Paraibuna, com fade costeiro parcial, apresentou diferença máxima de 4/255 por canal, média de 0,427 e contagens/câmera iguais; não houve diferença acima de 30/255. A origem exata dessa pequena diferença de quantização/fade não foi determinada. Não foi reclassificada como prova de identidade perfeita.

No ensaio final SwiftShader, Taubaté 256 demorou 5,038 s do foco até o gate pronto e 0,646 s no retorno; Santos 192, 11,353 s frio. `urbanGroundPrepareMs` mediu a **última preparação de chunk**, 57,50 ms em Taubaté e 72,80 ms em Santos, não a soma do viewport. `coastalPrepareMs` somou o gerador costeiro: 1.806,60 ms de CPU fracionada nessa execução. Os tempos incluem um ambiente de QA com renderização por software e não são FPS, benchmark controlado ou garantia de latência no host.

Há **quatro avisos Pixi BindGroup**, em dois pares `textureSource`/`textureSampler`, durante Santos → pan intermediário e pan → Belém. Indicam recurso destruído ainda vinculado a shader. Não houve erro, requisição falha ou corrupção visível nas capturas; a causa/ownership exatos não foram isolados. Permanecem registrados para inspeção de descarte no host, sem afirmar console limpo ou gestão gráfica inteiramente validada.

Evidências finais copiadas para `docs/evidence/map-fidelity/`:

- [Taubaté 256](map-fidelity/qa-palette-taubate-256-cold.png), [retorno](map-fidelity/qa-palette-taubate-256-return.png).
- [Pan intermediário 1280×720](map-fidelity/qa-palette-transition-mid-192-cold.png), [São Paulo 192](map-fidelity/qa-palette-sao-paulo-192-final.png), [Santos 192](map-fidelity/qa-palette-santos-192-cold.png), [Belém 192](map-fidelity/qa-palette-belem-192-cold.png).
- [Saara final](map-fidelity/qa-desert-sahara-192-final.png), [Groenlândia](map-fidelity/qa-palette-greenland-192-cold.png), [Havana](map-fidelity/qa-palette-havana-192-cold.png).
- [Resumo de QA](map-fidelity/qa-renderer-summary.json), [dados verdes/gelo](map-fidelity/qa-renderer-results-palette.json), [dados finais do Saara](map-fidelity/qa-renderer-results-desert.json), [dados SP dedicado](map-fidelity/qa-renderer-results-sao-paulo.json), [comparação da paleta](map-fidelity/qa-renderer-analysis-palette.json), [regresso quente](map-fidelity/qa-renderer-analysis-warm.json), [conferência primária e divergência Billings](map-fidelity/qa-reference-audit.md), [hashes do checkpoint](map-fidelity/checkpoint.json).

A grade histórica de 50 PNGs, seus JSONs e o harness reproduzível permanecem na pasta de trabalho desta frente, identificados como pré-paleta. Ela comprova geometria/transições do mesmo provider físico, mas não deve ser apresentada como aparência final. A captura do Saara da rodada de oito também foi superada; o link acima aponta para sua revisão final específica. Os recortes verdes e o gelo não foram modificados pela última correção arenosa.

Build/CTest integrais, bundle de produção, smoke e QA no WebView2 nativo ficam com a integração central. Persistem generalização cartográfica, omissões hidrográficas fora das quatro áreas, pixelização da máscara em alto zoom, variações cinza/terra pontuais da pintura, detalhe macro incompleto, latência fria, avisos gráficos e memória ainda sem pico medido. Não há promessa de FPS, acurácia cadastral, fidelidade visual integral do planeta ou aprovação artística final pelo usuário.
