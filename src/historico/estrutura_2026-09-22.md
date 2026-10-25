# Reorganização da estrutura — 22/09/2026

| Antes | Agora |
|---|---|
| `projetos/`, `referencias/`, `historico/`, `tools/` | `src/` |
| `01_prompt_mestre_roteiro.md`, `02_prompt_mestre_cenas.md` | `src/prompts/` |
| `banco_cenas/` | `dist/banco_cenas/` |
| `.venv-scene-bank/`, `.scene-bank-runtime/` | `temp/` |

O extrator passou a usar `dist/banco_cenas/` como saída padrão e encontra o
FFmpeg em `temp/scene-bank-runtime/bin/`. O ambiente virtual foi reparado após
a mudança de caminho, sem reinstalar seus pacotes.

Validação: diagnóstico completo, 30 testes automatizados e uma extração local
de demonstração concluída em `dist/banco_cenas/movimento-67eafa016594/`.
