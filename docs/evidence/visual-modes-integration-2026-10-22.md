# Modos, ruas, iluminação e ambiência — integração de 22/10/2026

Responsável: Atlas of Influence | Central. Horários de America/Sao_Paulo.

## Resultado aplicado

Distribuição principal recompilada a partir do checkpoint RC2b, com Atlas Vivo, Operações e Cidades ao anoitecer. O menu contextual reúne estilos, indicadores e som. A troca de modo preserva a câmera, seleção e fase. Escape fecha o popover antes de limpar a seleção; o botão precede o painel na ordem de teclado.

Um relógio visual de 480 s dirige a penumbra geográfica, nuvens e luzes. Ocultação/movimento reduzido/pausa não acumulam avanço a recuperar; a campanha permanece autoritativa no C++. Cada lugar recebe luz por suas coordenadas. Preenchimentos nacionais ficam sob o campo solar; bordas/rótulos e HUD continuam legíveis. Núcleos de fachada usam piso de três pixels quando o edifício já está alocado, com LOD; Operações mantém até dois pixels sem halo.

Até 128 marcas de localidades existentes dividem o pool de 512 luzes com as estruturas. Preparação/projeção/ordenação são únicas por fonte; culling precede o orçamento. A marca só cede lugar quando sua própria localidade possui representação urbana efetiva. O suplemento costeiro substitui somente identidades representadas; não apaga Itanhaém/Santo André por estarem dentro de uma máscara ampla. Ranking usa importância cartográfica/minZoom, sem inferir população ou eletrificação.

São Paulo mantém sete manchas habitadas, 159 peças e 36 vias. O probe de layout encontrou 85/86 segmentos fora dos eixos e nenhuma via fechando retângulo; isso demonstra composição não ortogonal, não fidelidade cadastral. Indústrias genéricas já alocadas após água/LOD/culling alimentam seis emissores e 18 puffs reutilizados. Santos conserva sete puffs próprios, portanto 18 não é teto mundial de toda fumaça. Todas as animações visuais usam o relógio do mapa.

Sete balanças têm gradientes/padrões/símbolos diferentes. São índices nacionais sintéticos de 0 a 100 para Brasil/EUA/Canadá/Cuba; ausência é cinza/hachura, distinta de zero. Nenhuma informação por estado/cidade foi inventada. Guerra/ocupação continuam planejadas no domínio.

Som ambiente possui quatro bases procedurais e quatro MP3 locais CC0, 1.760.329 bytes. O engine só cria AudioContext após o clique de ativação. Loader cancelável, volume/mute/ocultação e descarte têm ownership único no App; fechar controles não redefine preferências. O sampler lê geografia preparada em até nove pontos/4 Hz, com centro projetado e luz local. Não consulta serviços durante a partida.

## Checks da distribuição final

`scripts/test.ps1` saiu **0** após o último freeze, em 22/10 às 15:56:

| Verificação | Resultado |
| --- | --- |
| Ferramentas/inicialização | 13 verificações |
| Reabertura/inicializador | 76 verificações |
| Build desktop e frontend | aprovado, TypeScript incluído |
| CTest | 5/5 |
| Preparação IBGE | 7/7 |
| Frontend Vitest | 401/401, 40 arquivos |
| ESLint | aprovado |
| Assets | 736 arquivos, 317 entradas, 274 cópias; dois registros só de procedência |
| Smoke de cópia isolada final | exit 0 às 15:58 |
| Save pessoal | SHA-256 inalterado |

Index final: `c346d0a652b788eb00f48d32717a70d3ef34e9aee242ced1e74c574102de150c`.
Bundle: `map-view-CZVYsKy-.js`, SHA-256 `57fa5d1acafe90aea0821744916de78387da7a74ae3455c6bf0850479a149650`.
EXE da cópia final: `91d74638cb02f06b96c2b77ec92be7ca78187733926431bdc13869b806fc0b4e`.

O primeiro CTest manual desta rodada foi invocado sem o PATH das DLLs da toolchain. Seus dois processos de teste foram interrompidos após verificar identidade/parentesco; os avisos residuais libc++/libunwind foram dispensados. A repetição com o ambiente correto passou 5/5; o pipeline final também passou. Não foi falha da partida ou alteração de save.

## QA nativo e versões observadas

- **RC1:** build isolado/smoke 0. Santos, São Paulo orgânico, três materiais, câmera/fase preservadas, pausa, tema econômico no zoom local e legenda sem dados conferidos. Escape→Enter reabriu o menu e Tab entrou em Visual, com foco visível. Ativar som produziu “Som ativado” e o estado WebView2 “Áudio em reprodução”. Silenciar→fechar/reabrir manteve “Retomar som” e 45%. Mês 000. A noite às 19:50 era clara demais e as fachadas subpixel; esse aceite foi reaberto, não declarado concluído.
- **RC2a:** mesmo recorte de Santos em Cidades ao anoitecer às 16:25 (dia) e 18:19 (penumbra), com tempo visual real, sem avançar campanha. A captura noturna seguinte mostra terreno/mar escuros, fachadas pontuais e HUD legível. Entre capturas houve ação externa: janela ampliada de 1442×932 para 1920×1032 e painel aberto. Os inputs foram suspensos e a janela própria PID 8224 mantida aberta, para não disputar a navegação. A captura noturna não é apresentada como terceiro quadro de câmera idêntica.
- **RC2b final:** corrige exclusivamente ranking das localidades e handoff costeiro por identidade sobre a iluminação/material já observados. Pipeline completo e smoke final aprovados. QA WebGL direcionado **11/11**, sem erros/avisos/assets faltando: panorama pós-ranking, cap/culling/pan-retorno, três modos com Brasil selecionado/indicador ativo e preservação efetiva de Itanhaém/Santo André na cena de Santos pronta. Checkpoint 25/25 hashes conferido; revisão independente concluída sem bloqueador. Essas provas GPU com tempo virtual são separadas da execução nativa; não se atribuem as capturas RC2a ao bundle final.

O save pessoal `autosave.sqlite` manteve SHA-256 `20e057733845c79655fb7cb2262f05dd9d2851b2937f7557a8b04c7509275d59`. Perfis de QA ficam fora do projeto/OneDrive. O dist principal só foi substituído pelo build final, após os ensaios isolados; a janela de teste aberta utiliza sua própria cópia, não muda de versão durante a navegação.

## Evidências relacionadas e limites

[Renderer/campo solar e provas GPU](map-visual-presentation.md), [checkpoint RC2b](map-visual-presentation-checkpoint.json), [revisão independente](visual-modes-quality-review.md), [luzes e handoff](city-night-lights-2026-10-22.md), [ciclo puro](visual-cycle-2026-10-22.md), [balanças](map-balance-style-2026-10-22.md), [cores nacionais](national-map-colors-2026-10-22.md), [presets/nuvens](map-visual-materials-local-clouds-2026-10-22.md), [áudio](../audio/validation.md).

As provas GPU com tempo virtual e mocks de lifecycle não equivalem a QA WebView2. Não houve medição de FPS/VRAM/memória/latência, validação auditiva humana ou comprovação de decodificação de cada MP3 no host. A prévia de áudio recebeu bloqueio explícito da ferramenta e não foi executada por rota alternativa; somente o produto integrado foi operado. Intensidade artística das luzes e fidelidade integral ao conceito continuam sujeitas à avaliação do usuário. A campanha diplomática/econômica completa e crescimento urbano simulado permanecem planejados.
