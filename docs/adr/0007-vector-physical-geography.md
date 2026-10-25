# ADR 0007 — Autoridade física vetorial

- Data: 21/10/2026.
- Estado: implementado; validação e limites em [regressão de fidelidade](../evidence/map-fidelity-regression.md).
- Atualiza a autoridade de chão/água do [ADR 0006](0006-world-clouds-and-urban-scale.md), preservando arte, coordenadas e contratos políticos.

## Contexto

Usar classes da pintura como máscara física confundiu sombras verdes com água. Cada célula ampliada passou a abrir grandes buracos ortogonais no chão e a vetar árvores, vias e edifícios. A união de UFs também não representa necessariamente costa/estuários físicos.

## Decisão

Separar geometria física, limites administrativos e aparência. Terra/costa usa ADM0 detalhado Natural Earth v5.1.2. Água continental usa polígonos da mesma fonte e quatro relações OpenStreetMap pinadas para lacunas regionais confirmadas. Preservar ilhas, anéis e coordenadas; nunca criar água a partir de RGB, ampliar uma linha central em uma faixa física ou aplicar tolerância de clique à costa.

As fontes e hashes são verificados na autoria. Publicar arquivos locais, carregados sob demanda sem serviço remoto durante a partida. Conservar arquivos de origem, versões, licença e transformações. O complemento OpenStreetMap segue ODbL 1.0 e exige crédito visível e disponibilidade dos dados derivados.

O provider físico preparado é estável e compartilhado entre chão e elegibilidade de objetos. As máscaras densas rasterizam polígonos diretamente em preparo cooperativo. Cores, sombras, interpolação da paleta e árvores são decoração; não participam da classificação física. Rios sem polígonos são somente traços cartográficos de um pixel de tela.

O chão local pode substituir visualmente células grosseiras da base após completar o chunk, usando a máscara vetorial e cores da arte. A água original continua sendo reutilizada por repetição espelhada. A cena específica de Santos só substitui o detalhe genérico quando o centro da câmera está dentro de sua área, com fade antes da borda. As linhas de rios permanecem acima dos dois chãos.

## Consequências

Há assets e memória adicionais, ainda limitados a fontes locais conhecidas. A escala 1:10 milhões do Natural Earth é generalizada e não homologa margens urbanas; quatro suplementos não completam a hidrografia mundial. Ensaios de classificação, testes, WebGL headless, QA nativo e aprovação artística são evidências separadas. Não se infere precisão de dez metros, FPS ou consumo máximo da resolução de rasterização.
