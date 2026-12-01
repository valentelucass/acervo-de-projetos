# Cenas e referências

O projeto está separado entre fonte, resultados gerados e arquivos temporários:

| Pasta | Conteúdo |
|---|---|
| [`src/`](src/README.md) | Projetos, prompts, referências, histórico e código da ferramenta. |
| [`dist/`](dist/README.md) | Banco de cenas, vídeos de cache, imagens, índices e demonstrações geradas. |
| [`temp/`](temp/README.md) | Ambiente Python, runtime, instaladores, caches e verificações locais. |

## Extrair cada segundo de um vídeo

Na raiz desta pasta, no PowerShell:

```powershell
& "./temp/venv-scene-bank/Scripts/python.exe" "./src/tools/extrair_cenas.py" "C:\Videos\meu_video.mp4"
```

Também aceita uma URL individual do YouTube. Cada execução fica em
`dist/banco_cenas/<video>/<execucao>/`. Abra `visualizador.html` na execução
para comparar as imagens e conferir a evolução das tomadas.

As pastas dos vídeos usam o título confirmado e o ID do YouTube. O banco mantém
os cinco vídeos mais recentes e remove o mais antigo, junto com o cache, quando
uma sexta extração termina com sucesso.

Para processar uma URL sem digitar o comando inteiro, use:

```powershell
.\iniciar.bat "https://www.youtube.com/watch?v=ID_DO_VIDEO"
```

O arquivo abre o visualizador da extração ao finalizar. A URL deve ficar entre
aspas, sem colchetes nem formatação Markdown.

Se a pasta do projeto foi movida e aparecer `No Python at`, execute novamente
o `iniciar.bat`: ele ajusta o caminho do ambiente usando o Python 3.12 portátil
em `temp/scene-bank-runtime/python/`, preservando as dependências instaladas.
Essa pasta precisa acompanhar o projeto.

O padrão é uma captura por segundo; use `--sample-interval 0.25` para quatro
capturas por segundo. As instruções completas estão em
[src/tools/scene_bank/README.md](src/tools/scene_bank/README.md).
