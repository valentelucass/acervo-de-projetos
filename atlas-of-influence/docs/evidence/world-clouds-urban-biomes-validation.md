# Validação integrada — câmera, nuvens, cidades e biomas

Data: 21/10/2026, America/Sao_Paulo. Revisão local sem commit; código integrado pelo chat Central.

## Resultado técnico

- scripts/test.ps1 concluiu com saída 0 após a última mudança de runtime: build desktop Debug, CTest 5/5, IBGE 7/7, Vitest 69/69 em nove arquivos e ESLint.
- tools/verify-assets.mjs conferiu 704 arquivos, 298 entradas, 261 cópias publicadas e dois registros somente de proveniência.
- scripts/run.ps1 -Smoke -NoBuild: saída 0, handshake local WebView2/Promise/bridge confirmado.
- Executável recompilado e reaberto, simulação nativa conectada, mês 000. Panorama conferido em janela 1442×898 e maximizada 1920×1032, sem margens azuis.
- Brasília orgânica e Escape observados na versão final; clicar na cidade reabriu o painel. Atalho São Paulo abriu a metrópole orgânica na mesma geografia de Santos, sem a grade retangular anterior. Janela deixada aberta nessa cena; capturas finais salvas na pasta de outputs do chat Central.

## Mudanças e regressões

1. Câmera usa cover uniforme e zoom mínimo 1, máximo 256, foco 192. Sete testes cobrem janela mínima, retrato, paisagem, ultrawide e pan extremo. Na prévia 1280×720, dez afastamentos mantiveram zoom 1/escala 4; arraste extremo manteve a extensão cobrindo a janela. Maximizar o host manteve o mapa cobrindo a área de jogo.
2. Nuvens são filhas do mundo, com seed/identidade, dimensões geográficas, vento limitado e crossfade por escala. Testes cobrem independência da câmera, culling e limites. A nuvem local identificada conservou largura mundial em zoom 192/256; largura na tela passou de 94,227 para 125,637 px no ensaio anterior à mudança da escala mínima, razão 4/3. Esses pixels variam com a janela, não são nova resolução de asset.
3. Culling urbano considera a textura completa, anchor e rotação antes de consumir o teto 2.400. Testes usam bounds do próprio Pixi como oráculo, conferem retorno no pan, excedente real de orçamento, máscara de terra e descarte sem destruir atlas emprestado.
4. A separação de localidades deixou de saltar no zoom 64. Regressão real Aurora/Denver conserva as cidades presentes ao atravessar o limiar, abaixo do teto 18.
5. Escape limpa a seleção política, preservando exploredCountry, paisagem, cidades e chão local. Na prévia de Brasília, zoom 192, câmera/chunks/sprites permaneceram; depois da compilação final, o mesmo fluxo foi observado no host. A cidade pode ser clicada novamente para reabrir o painel do Brasil.
6. O gerador urbano remove a grade completa, usa vias sinuosas, ramificações e alguns fechamentos irregulares; peças do perímetro são redistribuídas no núcleo/subcentros sem aumentar contagem nessa etapa. Oito testes verificam determinismo, conectividade por LOD, limites, parques/indústria e diversidade geométrica. Referências completas: São Paulo 211 peças, Brasília 101, antes das máscaras/LOD/culling. São quantidades de arte desta revisão, não população.
7. Fumaça industrial genérica: até seis emissores/dezoito puffs, somente para edifícios alocados e zoom≥96. Sem novo RAF ou geometria refeita por quadro. Testes cobrem pool, movimento limitado, dt inválido, culling e recuperação. A pausa usa o relógio visual existente. Santos mantém seus barcos e fumaça próprios.

## Saara e terreno

O preparador confundia areia clara com neve por limiar de brilho. A revisão prioriza aridez/58 feições físicas Desert e conserva gelo polar; não implementa estações, precipitação ou altitude medida.

Autoria: 3.460.772 pixels áridos conferidos sem as nove cores de neve; 13 controles polares idênticos à revisão anterior. São 73 PNGs/49.767.222 bytes, mais índice de 15.494 bytes. Hash da base: 26cb60f7108def51405fb953d0618d8c14f7da35d0db533af8c89f2a24d07cb1. Hash do índice: 9a180bcd9d7bf50a8e31adfbdbaca95f83c9966f3ebd85611a05a58c19536fdd.

O revisor também encontrou sombras marrons do Saara classificadas como vegetação no chão local. O classificador agora exige evidência de verde e reconhece sombras áridas. Regressão inclui os pixels distribuídos e suas médias reduzidas perto de 15,6°E/25,1°N. Na prévia, LBY/zoom 221,4064 apresentou chão árido pronto, seis chunks em cache, zero árvores e nenhuma neve falsa; console capturado sem erros/avisos.

O rótulo Murzuq nessa vista é uma subdivisão. A cidade Marzuq/Murzuque da fonte fica fora da janela. Um candidato urbano fora da vista tinha dez peças, todas corretamente descartadas; não é uma cidade visível que desapareceu.

## Qualidade, equipe e arte

Os três achados da [revisão independente](independent-review.md) receberam correções delimitadas: Escape, transição de localidades em 64 e cor árida. O relatório preserva o snapshot original e distingue releitura de QA.

A [auditoria de código](../engineering/code-quality-review.md) produziu nove achados. CQ-01 e CQ-06 foram corrigidos: educação preserva proporções aceitas nas bordas e save v1 fixa valores/guardas/offsets sem mudar SQL. Build headless isolado e três testes passaram; repro antigo passou e 360 meses do cenário comum reproduziram o estado anterior. Outros achados estão registrados, sem alegação de limpeza integral.

Central está fixado; cinco chats especializados ficam na seção Atlas of Influence. Ownership está em [coordenação](../engineering/team-coordination.md). Quatro [estudos de nuvens](../../assets/art/cloud-studies/README.md) com alpha real estão prontos para avaliar, separados da cloud-v1 ativa; não foram integrados automaticamente.

## Limites

O usuário aprovou a direção de mar/cores/árvores e Santos como referência. A composição orgânica nova foi inspecionada, mas sua aprovação artística final não é presumida. M1 permanece em andamento.

Não houve benchmark de FPS, heap/VRAM, memória residente ou percentis de quadro. Teto 2.400 cobre apenas sprites urbanos genéricos; água, chunks, árvores e Santos possuem recursos próprios. Santos mantém objetos ocultos e o chão conserva caches. O primeiro carregamento próximo pode mostrar brevemente o macro ampliado enquanto chegam atlas/geometrias e os chunks são preparados; esta rodada não mede nem elimina essa latência.

Faltam ensaios prolongados de montagem/desmontagem, antimeridiano, territórios pequenos, erro de WebGL, movimento reduzido em UI e expansão do mundo. A revisão não valida clima, cadastro urbano, crescimento econômico, todas as regiões nem hardware mínimo.
