# Interface contextual e decisões de governo

Rodada de 21–22/10/2026. Estado: integrada, compilada e conferida no host WebView2. [Checkpoint completo](integrated-checkpoint-2026-10-22.md).

## Recorte

- O mundo permanece como superfície principal. Selecionar país abre um dossier lateral e uma barra inferior com seis assuntos: visão geral, economia, população, desenvolvimento, território e relações.
- Fechar o dossier conserva seleção, barra inferior e exploração. Abrir outro assunto reabre o painel. Escape fecha interfaces antes de limpar a seleção; o país explorado permanece sob responsabilidade do renderer.
- O navegador usa busca por nome, código e capital, bandeiras locais e filtro dos quatro países do cenário. Catálogo documentado cobre os territórios geográficos; cenário sintético continua restrito a Brasil, Estados Unidos, Canadá e Cuba.
- Valores de campanha aparecem identificados como sintéticos. Áreas sem simulação mostram apenas referências documentadas e disponibilidade explícita. Acordos e crises diplomáticas ainda não são simulados; a interface não oferece ações fictícias de guerra ou comércio.
- Políticas são opções enviadas pelo C++, com custo, descrição e disponibilidade. Aplicar uma política avança exatamente um mês: o país escolhido usa a decisão do jogador, os outros seguem a IA. `expectedMonth` protege contra requisições obsoletas. Frontend não calcula efeitos ou custos. Sessão desconectada, processamento ou host sem opções bloqueiam aplicação.
- Identidade em PNG pixel art tem fallback textual; o nome permanece acessível como h1. Bandeiras ausentes usam código neutro.

## Verificação

- Testes do dossier: oito casos sobre disponibilidade, orçamento exposto, avanço do turno, decisões do jogador, host antigo e referências geográficas. Busca/fallback: três casos de seleção, acentos e preservação de fatos.
- Prévia de desenvolvimento em 1280×720: painel Brasil, navegação Desenvolvimento, políticas desabilitadas sem bridge e fechamento do painel preservando barra e seleção observados.
- Build desktop Debug, CTest 5/5, IBGE 7/7, Vitest 223/223 em22 arquivos e lint aprovados; smoke nativo saída 0. Catálogo/branding preparados e verificados offline na cadeia local e na configuração de CI; execução remota da CI não foi registrada.
- No host: os seis assuntos abriram, X preservou seleção/barra, zoom ficou fora do dossier e México exibiu bandeira/capital/limitação da simulação. Menu e dossier também foram observados em captura994×633, com lista rolável e rodapé inteiro.
- Aplicar educação no Brasil avançou 0→1, debitou4u (36→32), alterou economia55→55,3 e vida52→52,4, e exibiu trabalho59,8%/25,1%/15,1%. Save1→advance2→load1 e fechar/reabrir→load1 restauraram os efeitos. Tudo ocorreu com LOCALAPPDATA específico do processo, em perfil temporário; save pessoal idêntico por SHA-256 antes/depois.
- Santos pronto/retorno, São Paulo, Taubaté, pan intermediário, Belém e Saara conferidos no executável integrado. Capturas reais ficam nos outputs do chat Central; hashes e nomes no checkpoint. A versão normal foi reaberta sem mutação do save pessoal.
- Revisão independente detectou e levou à correção de zoom oculto pelo dossier, perda de foco ao fechar/selecionar e altura total do popover. O crédito OSM possui faixa visível abaixo do dock.

## Limites

Não há economia completa, diplomacia completa, campanha concluída ou medição de FPS nesta entrega. O catálogo não transforma dados de referência em indicadores de jogo. Testes de componentes não substituem as jornadas visuais no aplicativo.
