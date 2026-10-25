# Dados de cenário

`scenarios/` é o destino dos cenários versionados. A fundação atual ainda cria quatro países sintéticos em `backend/src/world.cpp`; não há importador de cenários implementado.

Cada cenário futuro deve identificar data de referência, fontes, unidades, IDs estáveis e os ajustes feitos para equilíbrio de jogo. População, força de trabalho, qualificação e renda são grandezas diferentes. Nenhum valor demonstrativo deve ser publicado como estatística factual.

Geometria e licenças ficam em `assets/`; saves pessoais ficam no diretório local do aplicativo, fora do projeto. Não guardar bancos pessoais ou modelos de IA nesta pasta.
