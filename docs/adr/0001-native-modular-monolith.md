# ADR 0001 — Núcleo C++ e interface React em uma aplicação local modular

- **Data:** 21/10/2026
- **Estado:** adotado e implementado; build, testes e smoke nativo aprovados; QA final do HUD contextual em `STATES.md`

## Contexto

O usuário quer desenvolver pelo código no VS Code, com controle de desempenho e bibliotecas pequenas. O jogo será desktop 2D e offline. Também pediu organização explícita em `backend/`, `frontend/` e `database/` e, posteriormente, confirmou React + TypeScript na interface.

## Decisão

Usar **C++20** para domínio, IA, persistência e shell; **React 19.3.1 + TypeScript 6.0.3** para interface; **PixiJS 8.22.0** para mapa e câmera; **Vite 8.3.5** para gerar recursos estáticos. CMake + Ninja compilam os módulos C++. A versão de TypeScript respeita o peer range do typescript-eslint 8.72.0, sem instalar com `force` ou ignorar conflitos.

No Windows inicial, `frontend/native/` hospeda a apresentação por **WebView2**, usando o wrapper MIT **webview/webview 0.12.0**. O frontend web fica em `frontend/src/`. A partida final não precisa de Node, Vite servidor, SSR ou serviço HTTP. WebView2 continua sendo um runtime necessário, com processos e custos próprios.

O shell C++ faz a composição e depende de backend e database. A borda React/TypeScript conversa com ele por bridge JSON assíncrono, com schema em `shared/contracts/`, snapshots com versão de API e comandos permitidos. O envelope inicial é próprio, não JSON-RPC 2.0. Não expor execução arbitrária de JavaScript privilegiado, shell ou arquivos.

Database implementa persistência usando contratos do backend; a dependência inversa é proibida. O backend usa somente a biblioteca padrão e não depende da interface, SQLite, arquivos, rede ou relógio de parede no domínio.

React cuida dos painéis e estados de apresentação. PixiJS faz câmera, animação e desenho imperativo por quadro, sem `setState` ou renderização da árvore React a cada frame. Somente o backend aplica regras e altera o mundo autoritativo.

Simulação e testes permanecem compiláveis sem janela. O passo de jogo é independente do FPS. A primeira fundação usa uma thread; paralelismo só será introduzido mediante evidência de necessidade e contrato de snapshots/comandos.

A implementação atual inclui os módulos, a interface React/PixiJS, o host e o bridge. Build, testes C++/TypeScript e lint passaram. O carregamento final da interface no aplicativo e sua inspeção visual precisam de evidências próprias, acompanhadas em `STATES.md`.

## Alternativas consideradas

- **Godot/GDScript:** boa integração com editor, mas não corresponde à preferência pelo desenvolvimento sem editor de engine.
- **C++ + raylib:** foi a indicação inicial para interface inteiramente nativa; substituída pela decisão explícita de usar React/TypeScript.
- **C++ + SDL3:** alternativa nativa sólida, mas também exigiria outra solução para a interface React.
- **Tauri:** acrescentaria Rust ao host, enquanto o núcleo e a composição foram definidos em C++.
- **Backend HTTP + frontend web:** cria servidor e fronteiras de rede que não são necessários para a partida local.

## Consequências

Mantemos controle das estruturas e do processamento da simulação, com testes headless, e usamos o ecossistema React para a interface. Em contrapartida, precisamos validar contratos, isolamento de responsabilidades, carregamento local, ciclo de vida do mapa e integração do shell.

C++ no núcleo não significa interface sem overhead web. Memória, inicialização, GPU e distribuição do runtime WebView2 precisam de medição e QA próprias. Uma prévia no navegador não comprova a integração desktop. Portabilidade futura do wrapper não constitui suporte já validado a Linux ou macOS.

Versões e hashes/commits ficam fixados na configuração de dependências. A linguagem não garante sozinha FPS, consumo ou qualidade gráfica: esses resultados serão medidos.

## Referências

- [React](https://react.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [PixiJS](https://pixijs.com/)
- [Vite](https://vite.dev/)
- [webview/webview](https://github.com/webview/webview)
- [WebView2](https://learn.microsoft.com/microsoft-edge/webview2/)
- [CMake](https://cmake.org/about/)
- [Ninja](https://ninja-build.org/)
- [Arquitetura do projeto](../architecture.md)
