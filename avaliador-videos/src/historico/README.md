# Histórico preservado

`revisao_1_9/` contém a base JSON e os diffs da revisão anterior dos prompts mestres.
`testes/` contém registros das validações. Esses arquivos foram retirados da pasta
de runtime para não serem confundidos com temporários.

Consulte `organizacao_2026-09-21.json` para os caminhos reorganizados e
`limpeza_2026-09-21.json` para o inventário dos caches e instaladores separados.
A exclusão automática foi bloqueada por política. Os candidatos permanecem em
`temp/scene-bank-runtime/descartaveis/`; não houve liberação de espaço nesta manutenção.
Tamanhos somados são lógicos; caches com hardlinks ou compressão podem liberar
menos espaço físico do que a soma indica.

Veja também [a reorganização atual](estrutura_2026-09-22.md), que separou fonte,
resultados e arquivos temporários em `src/`, `dist/` e `temp/`.
