# Validação da fundação

Data: 21/10/2026. Ambiente local Windows, C++20/Clang 23.1.4, CMake 4.4.4,
Ninja 1.13.2, Node 24.21.0; versões web fixadas no package-lock.

## Execução registrada

| Verificação | Resultado e alcance |
| --- | --- |
| `scripts/build.ps1 -Headless` | Build Debug com warnings como erros; simulação independente da janela |
| `scripts/test.ps1` | Build desktop, CTest, frontend, lint aprovados antes da alteração final de HUD |
| CTest desktop após patch webview | 5/5: contratos do backend, round-trip/rollback SQLite, CLI headless, contrato nativo, limpeza de Promises |
| Frontend após HUD contextual | Build TypeScript/Vite, 12/12 Vitest e ESLint aprovados |
| `iniciar-atlas-of-influence.bat -Smoke` | Compilação integrada e smoke: exit 0 |
| `.bat -Smoke -NoBuild` após HUD contextual | Exit 0; documento local, WebView2 e retorno da Promise JS→C++→JS |
| `.bat -NoBuild` | Janela nativa aberta pelo inicializador |
| PowerShell | Todos os scripts passaram pelo parser |

O smoke verifica carregamento do documento e bridge; ele não comprova que o mapa ou
cada componente React foi desenhado corretamente. A etapa visual é independente.

## Inspeção visual e interação

A primeira composição foi observada no host Windows. Os controles de simulação
estavam conectados: mês 0→1, recursos/indicadores atualizados e motivo da IA mostrado.
Salvar confirmou a gravação; avançar até 2 e carregar restaurou o mês 1. Antes desse
ensaio, o caminho de autosave ainda não existia. Os números são sintéticos.

A primeira renderização Pixi falhou porque a CSP bloqueava geração dinâmica de
funções. Foi incorporado o fallback oficial `pixi.js/unsafe-eval`, que substitui esse
mecanismo por funções estáticas. A CSP não foi enfraquecida. O mapa depois foi
observado renderizado. O zoom revelou nomes ampliados e borrados; a implementação
foi ajustada para manter tamanho em pixels de tela, com âncoras geográficas.

O usuário pediu remover o excesso de HUD. A composição foi refeita: mapa em tela
inteira, barra compacta, menus recolhidos, painel por seleção e fechamento X/Escape.
Essa última interface compilou e passou no smoke nativo. Ao iniciar a conferência
visual, Computer Use foi interrompido pelo Escape físico do usuário. Nenhuma nova
ação de controle da janela foi executada após essa interrupção. Ficam pendentes a
aprovação visual final, seleção pelo mapa, camadas, fechamento e janela menor.

## Correções de integração

- O launcher aguarda o executável GUI via Start-Process/Wait/PassThru e usa seu exit code.
- Dependências frontend são reinstaladas quando muda o hash do lockfile ou falta o compilador local.
- Downloads portáteis são verificados antes de sair de `.partial`; extração completa recebe marcador.
- webview 0.12.0 retinha resultados no registro privado de Promises. O patch fixado por hash
  remove a referência antes de resolver/rejeitar. Um teste extrai o JavaScript real da
  dependência e verifica 32 respostas, rejeição nativa e JSON inválido. O ensaio falha
  no upstream sem patch e passa com a correção. Reaplicação LF/CRLF foi validada.

## Limitações

- Os 51 elementos do mapa são contexto geográfico; apenas Brasil, EUA, Canadá e Cuba têm estado simulado.
- O filtro continental inicial exige revisão de territórios ultramarinos, ilhas e fronteiras do cenário.
- A IA atual escolhe investimentos mínimos por utilidade/orçamento. Economia completa, diplomacia,
  guerra, efeito da memória, relevo, crescimento urbano e construções não estão implementados.
- Save/load rodam na thread da janela; um bloqueio SQLite pode aguardar até 3 segundos.
- O benchmark inicial é um ensaio sintético de regras mínimas, sem desenho, banco ou campanha completa.
  Não há medição suficiente para prometer FPS, memória ou requisitos mínimos.
- A configuração de CI existe; nenhuma execução remota foi realizada.
- Empacotamento Steam, instalador, licenças completas do pacote e suporte a outros sistemas são próximos trabalhos.

As referências locais de Age of History 3 estão em `docs/research/age-of-history-3-assets.md`.
Elas não foram incorporadas ao build. Assets novos devem registrar origem e status no manifesto.
