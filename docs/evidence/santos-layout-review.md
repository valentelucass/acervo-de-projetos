# Revisão independente — novo layout pela referência Santos

Data: 21/10/2026, America/Sao_Paulo, aproximadamente 22h02–22h07; releitura restrita das correções às 22h08. Projeto: `C:/Users/lucas/OneDrive/Documentos/projetos/atlas-of-influence`.

**Resultado: nenhum defeito confirmado na função pública do layout; o achado P2 de integração com as clareiras foi tratado pelos responsáveis e conferido por leitura. Revisão congelada; QA visual final pendente.** A proximidade residencial e a simplificação das ruas avançam concretamente em relação à imagem rejeitada. Isso não constitui aprovação artística nem validação no renderer/host. As descrições do problema abaixo preservam o snapshot anterior e não representam falha atual.

Somente este relatório foi escrito. Runtime, arquivos de outros responsáveis e janela nativa foram preservados. A revisão não reabriu nuvens, fumaça, desempenho geral ou a auditoria anterior.

## Achado por gravidade

### [P2 tratado] A clareira herdada era maior que o novo layout compacto

- **Estado após releitura:** **tratado no código pelos responsáveis; QA visual final pendente**. `urban-ground-layer.ts:191` agora usa `Math.max(.08, layout.radius + .035)`, removendo os mínimos `.63/.45/.33`. Com o raio de São Paulo usado nesta revisão, isso resulta em `0,385343°`, em vez de `0,63°`. `coastal-sample-layer.ts:31` também reduz somente o envelope de São Paulo de `.60/.27` para `.28/.13`; as cinco manchas de Santos nas linhas 29–31 foram preservadas.
- **Execução informada pelos responsáveis:** no ajuste do chão, 12 testes alvo, lint e `tsc.app` aprovados; no envelope costeiro, cinco testes, lint e `tsc.app/test` aprovados. O revisor conferiu os parâmetros no código atual, sem repetir essas execuções ou alegar QA visual final. Os oito testes e os ensaios independentes registrados adiante pertencem à revisão original do layout.
- **Hashes da releitura restrita:** `urban-ground-layer.ts` = `23fe02e3f2de4074eb16704375e71e1cbc0b4a4dc5554160d104dac8d7e97bc2`; `coastal-sample-layer.ts` = `dcf40721f5cdc6dc1307ba30bc81a241afee747a08b53820f6d0d6bec51039fd`. Os hashes da tabela final continuam identificando o snapshot original.
- **Leitura histórica:** gatilho, efeito, radii e recomendações a seguir descrevem o estado anterior à correção, mantido para rastreabilidade.

- **Origem da mudança:** `frontend/src/urban-layout.ts:75–89` aproxima e reduz as manchas dos bairros. São Paulo agora possui raio conservador de **0,350343°**, incluindo ruas, indústria e largura dos sprites; residências ocupam aproximadamente `x=-0,232099..0,238219` e `y=-0,083476..0,110725` nos offsets do layout.
- **Vínculo desatualizado:** `frontend/src/urban-ground-layer.ts:191–193` ainda impõe raio mínimo **0,63°** para São Paulo, mesmo com `layout.radius + .035` inferior a esse valor. `frontend/src/urban-ground-preparation.ts:20–22,31–35` mantém clareira plena até esse raio.
- **Gatilho concreto:** selecionar Brasil e enquadrar São Paulo em **zoom 96**, por exemplo numa prévia 1280×720, aguardando os chunks locais. A cena costeira só entra a partir de 128 (`coastal-sample-layer.ts:244–247`); nesse caso o chão genérico está ativo e já tem alpha 1.
- **Efeito verificável:** o anel entre os raios **0,350343° e 0,63°** fica fora de todos os objetos da composição e permanece totalmente sem árvores do chão. A largura radial é **0,279657°**. A elegibilidade de árvores usa `densidade − clareira × .65` em `urban-ground-layer.ts:431–433`: com clareira 1, até o máximo teórico do ruído dá `1 − .65 = .35`, abaixo do limiar mínimo `.40`. As árvores do próprio layout também ficam dentro do bound menor.
- **Diferença concreta do alvo:** o recorte aprovado de Santos mostra mata chegando perto das construções; a nova composição compacta, integrada à clareira antiga, conserva uma faixa externa vazia. A prévia esquemática sobre fundo plano não permite avaliar esse descompasso. O achado decorre da geometria e do filtro de árvores, não de preferência por maior contagem de casas.
- **Correção recomendada:** recalibrar a clareira para o footprint atual ou para suas manchas de bairros, com margem suficiente para proteger sprites/ruas. Conferir o chão completo e a passagem para a cena costeira; não aumentar o número de peças para preencher artificialmente o vazio. Ajuste fica com o responsável do chão/integração, sem intervenção desta revisão.
- **Limite e conexão com transições:** confirmação por matemática e rastreamento do código; não foi observado o anel no host. O footprint novo e as duas máscaras de clareira herdadas devem ser conferidos também na passagem genérico → costeiro, pois a borda de mata pode mudar junto da troca de camada. Isso é um risco de integração deste layout, não uma reprodução dos problemas de rios/estuários. O chão está em movimento e deve ser conferido novamente no snapshot final.

**Ramo costeiro no snapshot original, sem classificá-lo como segundo defeito:** em São Paulo centralizada a zoom 192, a cena costeira pode assumir o desenho. Ela conservava a máscara antiga de São Paulo com raios **0,60° × 0,27°** em `coastal-sample-layer.ts:31,54–60,431`, enquanto as peças já vinham do layout novo (`:413–422`). Essa máscara elíptica era diferente do disco genérico de 0,63°; o gatilho e a prova do anel acima não devem ser atribuídos à cena costeira. O envelope atual `.28/.13` foi conferido na releitura indicada acima; a observação visual final fica com a integração.

## Comparação com as referências

Foram visualizadas as três imagens locais fornecidas:

1. Rejeitada: `C:/Users/lucas/AppData/Local/Temp/codex-clipboard-2255b26a-45a0-40cd-bf2e-95554e7b0b54.png`.
2. Alvo Santos: `C:/Users/lucas/AppData/Local/Temp/codex-clipboard-a1d435f3-99fc-4da4-a6cf-c656ad6a2bd7.png`.
3. Prévia nova: `C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-cidades-animacoes/work/layout-santos-preview.png`.

A versão rejeitada tem grupos distantes cercados por grandes contornos de vias, com ramificações formando pétalas/teias. Esses contornos não aparecem na nova prévia: os grupos são próximos, as vias internas cruzam manchas habitadas e os conectores são curtos. O código corresponde à diferença vista: não há construção de contorno de bairro; as ruas usam seções internas da elipse e conectores entre centros (`urban-layout.ts:136–161`).

O gerador usa espaçamento **0,0158°**, jitter de até **0,003°** e pitch viário **0,0474°**, equivalente a três faixas de peças (`:143,200–206`). Santos usa **0,017°**, jitter equivalente e ruas a cada três faixas (`coastal-sample-layer.ts:387–409`). A variação angular e as bordas incompletas estão presentes. A proximidade residencial é semelhante em unidades do mundo:

| Métrica, antes de máscara e LOD | São Paulo novo | Santos: cinco manchas originais |
| --- | ---: | ---: |
| Casas | 110 | 123 |
| Torres | 16 | 34 |
| Residenciais | 126 | 157 |
| Mediana de largura residencial | 0,013106° | 0,014323° |
| Mediana da distância ao vizinho residencial | 0,015014° | 0,015740° |

O cálculo de Santos reproduz as cinco manchas originais e exclui a própria São Paulo, como faz o ramo de geração em `coastal-sample-layer.ts:381–409`; não representa contagem de sprites visíveis na captura. A nova São Paulo possui mais casas em proporção e menos torres que essa referência de Santos. Essa diferença é concreta, mas não configura defeito por si só nem exige arte futura. Escalas, enquadramentos e terrenos diferentes impedem comparar as imagens pixel a pixel.

As ruas internas novas têm largura **0,0008–0,00085°** e conectores **0,0011°**, próximos aos **0,0009°** das ruas internas de Santos. Santos desenha também uma borda escura sob as ruas; a prévia e o renderer genérico não são imagens equivalentes a esse tratamento. Permanecem necessárias a observação das vias na escala real e a conferência de cortes na costa. Não encontrei base para reprovar o agrupamento residencial novo apenas por gosto.

## Contrato, seed, cartografia e LOD

Não foi confirmada regressão nestes pontos:

- `UrbanLayoutInput`, `UrbanLayout`, peças, vias e prioridades 0–3 preservam a API (`urban-layout.ts:6–46`). A origem é o ponto recebido; todo o restante usa offsets equiretangulares. A entrada não é modificada.
- Seed deriva da identidade (`:55–61`); repetir a entrada reproduz peças e vias. Mudar somente `point` muda somente `origin` (`:275`). Alterar a geometria desenhada por uma mesma identidade nesta revisão é intencional; não é perda de determinismo.
- Identidades reais e nomes brasileiros normalizados ainda distinguem São Paulo e Brasília (`:64–72`). Brasília conserva os dois eixos em `:139–142`; São Paulo conserva sete centros/bairros habitados e maior extensão que a metrópole genérica.
- Tetos públicos 600/280/100/30, orçamento artístico interno e laços limitados permanecem (`:50,182–186,234–269`). Não há geração infinita ao rejeitar candidatos.
- Interseções deformadas compartilham vértices e conectores usam centros (`:126–161`). A prioridade da construção considera a rua de acesso (`:224`), preservando acesso nos níveis revelados. As oito verificações existentes não foram tomadas como prova suficiente isoladamente.
- A função recebe importância cartográfica e indicação de capital, sem inferir população, produção, cadastro, tráfego ou estado econômico. Máscara geográfica e seleção de localidades continuam nos consumidores; este layout não muda fronteiras ou coordenadas da fonte.

Foto da geometria pura inspecionada:

| Referência | Peças totais | Casas | Torres | Indústria | Árvores | Vias | Raio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Menor | 9 | 5 | 0 | 1 | 3 | 4 | 0,110154° |
| Regional | 26 | 13 | 4 | 2 | 7 | 10 | 0,167917° |
| Capital genérica | 52 | 29 | 6 | 3 | 14 | 16 | 0,220541° |
| Metrópole genérica | 117 | 73 | 11 | 7 | 26 | 26 | 0,266940° |
| São Paulo | 159 | 110 | 16 | 7 | 26 | 36 | 0,350343° |
| Brasília | 77 | 48 | 11 | 3 | 15 | 18 | 0,241355° |

## Verificações executadas

- `npm.cmd --prefix frontend test -- urban-layout.test.ts`: **8/8 aprovados** no snapshot registrado. Não foi executada a suíte geral.
- Ensaio independente em memória com **700 layouts**, incluindo amostra determinística do catálogo, capitais, localidades de maior importância e 180 variações de identidade/perfil: caps, geometria finita/bounds, conectividade e acesso em quatro prioridades, **zero falhas na amostra**. Repetição idêntica conferida em 25 casos.
- Inspeção das **7.342 localidades reais** quanto ao contrato de entrada: nenhum rank negativo/não finito nem ponto inválido para a API. Isso não significa que as 7.342 composições foram renderizadas ou geradas nesse ensaio.
- Cálculos da proximidade residencial e dos limites acima usando as funções atuais, sem DOM/GPU. As contagens são anteriores a máscara, culling e orçamento de desenho.
- Leitura das três referências visuais e do código dos consumidores somente onde necessário para identificar o efeito do novo layout.

Sem build integral, smoke, controle de UI nativa, captura de tela nova, alteração de arte, medição de FPS/memória ou benchmark de preparação. A prévia esquemática não comprova sobreposição visual final de sprites, fidelidade artística, comportamento da costa ou transições no host. O central mantém o QA integrado.

## Snapshot e arquivos em movimento

`urban-layout.ts/test.ts` permaneceram com os mesmos hashes durante a revisão; são os arquivos congelando sob responsabilidade de Cidades e animações. Atualização recebida durante o fechamento: Desempenho assumiu `map-view.tsx` e `urban-ground*` para as transições de terreno/água, e o central integra/build. O achado de clareira e o risco de passagem entre camadas ficam para esse responsável, sem edição desses arquivos pelo revisor. Chão e consumidores podem mudar simultaneamente; os números acima não aprovam futuras gravações. Foram lidos AGENTS/STATES/README e ADR 0006; os relatos de QA anteriores não substituem o QA deste layout novo.

| Arquivo inspecionado | SHA-256 |
| --- | --- |
| `frontend/src/urban-layout.ts` | `4cf1b1fac8fa3eaa404da89760c052c49a3d2a4ea6db11f6889a16cecc33dbdf` |
| `frontend/src/urban-layout.test.ts` | `29cca8992e45195719c19528e7fd117b611ec5eaad550d76d066a550c5c5f4d3` |
| `frontend/src/urban-ground-layer.ts` | `f78d09e00524126aa8fb35f37a2f698ea4b2bdadadb10fc6379f36b19c1f2445` |
| `frontend/src/urban-ground-preparation.ts` | `39d8500088523c7134bc8018debe2ad09ae71f83d32a87d2e408c93571352139` |
| `frontend/src/urban-ground-geometry.ts` | `362edfee347b900db8be5fc54381e745b6d9e0e379747fc8b7b8d3940cef5f07` |
| `frontend/src/coastal-sample-layer.ts` | `D2A852F6724738C8B7365517CF04CFA7D11B0EC6ECDBA105825C6BCD6FA8BD75` |
| `frontend/src/pixel-city-layer.ts` | `75d633a527fbf7fc056936c2b9d1c3fc85f108c3779574947d3a13d7f214872a` |

Hashes das imagens, na ordem rejeitada/alvo/prévia: `717917756b5485925f26ffc371e41de1794578fab9bb811a6b9f870b21af0153`, `0430bc00104b414e12141760c71a70bb1f814d2418f115433191af8f15dfba8d`, `6eb080fc9fddd039a804cc2f9184b213876e973235396eb02199ed19a53ef07b`.

**Revisão congelada após registrar o tratamento do achado.** A recalibração solicitada está no código e os responsáveis informaram verificações aprovadas; QA visual final do terreno completo permanece com a integração. Desempenho trabalha nas transições globais a partir das novas referências de Belém, com `map-view.tsx` e `urban-ground*` em movimento. Esta revisão não reabre esse escopo nem apresenta o snapshot antigo como defeito vigente. Nenhuma reprovação da densidade nova ou exigência de arte futura decorre deste relatório.
