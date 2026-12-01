# Luzes civis locais — 22/10/2026

**Histórico RC2:** o fallback macro profundo descrito abaixo foi substituído pelo novo pedido de campo regional que desaparece no detalhe. Contrato corrente em [campo regional e ruas](regional-night-light-field-2026-10-22.md).

Código RC2 congelado para integração do Central. A autorização humana desta rodada aprovou os três modos visuais e o ciclo geográfico. Após a captura RC1 mostrar noite clara e núcleos quase invisíveis, o usuário reforçou que os países precisam parecer escuros e apresentar luzes também à distância. Esta frente implementa luzes decorativas de estruturas já renderizadas e pontos de localidades do catálogo geográfico existente; não altera calendário, save, economia, consumo elétrico, população ou ações do país.

## Resultado e contrato

- `CityNightLayer` recebe o mesmo `MapVisualFrame` das demais camadas. Para cada âncora mundial, usa `localIllumination(phase01, x - 180, 85 - y)`. Regiões em lados opostos do mundo podem ter iluminação diferente no mesmo quadro. Pausar mantém exatamente a fase fornecida; não apaga luzes.
- `cityLightNightAmount` faz a entrada gradual com um limiar estável por identidade. Não há piscar aleatório ou oscilação de posição. Dia completo apaga todas as luzes.
- Cor do núcleo, cor do halo e intensidades são consumidas de `map-visual-presets.ts`; não há uma paleta paralela. Atlas Vivo e Cidades ao anoitecer usam pequenos halos pixelados. Operações usa pontos sólidos de até 2 pixels, sem halo. O brilho local também passa por `sampleMapVisualLighting`.
- Uma única fonte GPU de 21 × 7 pixels, 588 bytes de texels RGBA, contém três quadros de material. Esses 588 bytes não estimam o custo total do renderer ou do driver. Até 512 sprites físicos são reaproveitados; não são 512 por cidade.
- RC2 torna o núcleo de 3 × 3 texels sólido dentro de cada quadro, sem aumentar a textura. Fachadas já alocadas têm um diâmetro mínimo controlado de 3 pixels, limitado a 5; a opacidade do prédio/LOD permanece obrigatória. Indústria/porto e balizas continuam pequenos; Operações limita a marca sólida a 2 pixels e não tem halo. Isso responde ao núcleo subpixel observado no RC1, mas legibilidade artística depende da nova conferência no host.
- `cityLightScreenWidth` é compartilhado pelo culling e desenho. O raio final, incluindo o limite em pixels do modo, é aplicado antes de gastar o orçamento. A regressão de 512 luzes de prioridade alta inteiramente fora da tela e uma interior de prioridade baixa mantém a interior.
- O tick solar modifica material, alpha e visibilidade. Não cria sprites, não consulta geometria da costa, não gera bairros, não inicia RAF/timer e não atualiza estado React. Uma troca explícita de modo pode refazer a seleção, pois Operações tem footprint menor.

## Fontes efetivamente visíveis

`PixelCityLayer.visibleNightLights()` expõe somente casas, torres e indústria que receberam um sprite após máscara geográfica, água física, LOD, viewport e orçamento urbano existentes. Árvores não emitem luz. Os pontos da fachada são cacheados por estrutura, dimensões, âncora e rotação da textura; não são recalculados pelo ciclo solar.

`CoastalSampleLayer.visibleNightLights()` usa as peças de Santos realmente alocadas. Pontos de porto existem somente em armazéns para os quais a composição costeira desenhou um cais; não são inventados sobre mar aberto. Barcos e árvores não emitem luz nesta frente. O recorte artístico, entrada da cena, visibilidade dos objetos e alpha da peça são respeitados.

Ambos os getters retornam **opacidade efetiva**. A integração deve concatená-los diretamente, sem multiplicar de novo o alpha do pai. Desempenho confirmou esse ajuste no MapView. `CityNightLayer.container` deve usar a transformação mundial comum, acima da penumbra e abaixo de nuvens/rótulos. O dono da integração dirige `setVisualFrame` com o relógio existente e chama `update` quando câmera, fontes, LOD ou fades mudam.

## Localidades na escala mundial e de país — extensão RC2

`prepareCityLocalityLights(PlaceData)` valida, deduplica, projeta e ordena uma vez a fonte `world-places.json`, que contém 7.342 feições. A preparação não instancia construções nem sprites. `.visible({bounds, scale, zoom, haloAllowed?, detailOpacity?})` faz culling pelo tamanho final do modo antes de selecionar até 128 pontos. Há somente um centro por feição existente, com ID estável; não se gera uma malha fictícia. Rank, minZoom e indicação de capital são metadados cartográficos, não medidas de eletrificação ou população. Posição e precedência não dependem da distância à câmera.

As marcas macro têm diâmetro de 5 pixels nos modos com halo, ou 2 em Operações, e entram na **mesma camada/fonte/pool total de 512** das fachadas. O limite de 128 não é um segundo pool de GPU. A fase solar e os materiais locais são aplicados pelo CityNightLayer existente, de modo que um ponto diurno apaga mesmo se estiver entre os candidatos preparados.

O ranking prioriza a escala mínima de exibição da fonte (`minZoom × 2 + labelRank × .2`, com pequeno bônus estável de capital). Uma inspeção do catálogo real detectou que o peso anterior de labelRank colocava Londres na posição 4.493, Paris na 3.000 e São Paulo na 154, todas fora dos 128 mundiais; esse metadado isolado é heterogêneo. A correção usa somente saliência cartográfica e a regressão mantém Londres, Nova Iorque, Paris, São Paulo, Tóquio e Pequim no conjunto mundial limitado, sem uma lista especial de cidades no runtime.

O handoff não usa um corte global de zoom: `detailOpacity(sourceId, pointReadonly)` recebe o ID original da feição e a posição mundial preparada/congelada. Cada marca tem alpha `1 - coberturaReal`. Ausência de seleção, atlas indisponível ou localidade vizinha não representada mantém a marca, inclusive acima de zoom 32. Uma cobertura inválida mantém a marca; valores finitos são limitados a 0–1. Candidatas totalmente substituídas são descartadas antes do teto de 128.

`PixelCityLayer.visibleNightLightCoverage()` fornece o máximo alpha efetivo de uma fachada realmente alocada, por city.id, antes de fatores solares. A cobertura já contém LOD/água/substituição/alpha dos pais. Na integração de Desempenho, essa cobertura é somada à cobertura costeira pronta por ponto e limitada a 1; não se usa somente a existência de uma cityPlacement. Onde existe fachada, a primeira coorte introduzida entre zoom 24–32 faz o fade complementar. Onde não existe, nenhum corte arbitrário apaga a macro.

O carregamento antecipado único do arquivo de localidades, independente de seleção/zoom, e a agregação dos callbacks pertencem a MapView/PixelWorld sob responsabilidade de Desempenho. Sem isso, o panorama frio não teria luzes até uma visita local anterior. Essa ligação foi confirmada pelo dono e será conferida no QA RC2 separado.

## Validação desta frente

- RC2 final das fontes: 76/76 testes focais passaram em seis arquivos, incluindo fonte macro e integração do catálogo real com o renderer e fachadas. Incluem longitude/localidade, país dia/penumbra/noite, pausa, troca de modos, fonte mundial sem seleção, saliência mundial, vizinhas preservadas acima de zoom 32, handoff por ID de São Paulo, cobertura real, cache de fachada, água, LOD, porto, pan, rotação/âncora não padrão, culling antes dos limites de 128/512, reutilização e destruição idempotente.
- ESLint dos onze arquivos envolvidos passou.
- TypeScript strict do projeto, sem emissão, passou após o congelamento.
- Revisão independente identificou e motivou as correções de footprint limitado, alpha costeiro duplicado e handoff efetivo. A revisão do provider macro por subagente passou; revalidação final do chat Qualidade solicitada.

## Limites e entrega

O catálogo de lugares não foi interpretado como população, energia ou densidade real. Os pontos macro são uma indicação ilustrativa limitada de localidades, não uma reprodução de luzes noturnas observadas por satélite. Não há iluminação individual de todas as ruas nem tráfego novo; casas têm no máximo duas âncoras, torres três, indústria duas e portos três.

Os bairros atuais continuam com a organização de Santos já integrada: manchas próximas, jitter, ruas internas curtas/finas e conectores discretos. Não houve alteração de layout, aumento do teto urbano ou mudança da marca nesta rodada.

Nenhum build/dist, pacote nativo, bridge, save ou sessão pessoal foi alterado por esta frente. O Central já havia compilado o RC2a antes do último ajuste de ranking; usa esse pacote para conferir Santos dia/penumbra/noite, cujo LOD não depende dos pontos macro. Um build posterior precisa conter o ranking corrigido e ser conferido na escala mundial. O pacote RC2a não comprova essa correção final. Testes de geometria/recursos não comprovam FPS, latência ou aprovação artística no host.
