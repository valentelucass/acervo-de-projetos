# ADR 0002 — IA local dos países por utilidade

- **Data:** 21/10/2026
- **Estado:** adotado; IA demonstrativa implementada e testada; interesses externos e memória estratégica permanecem planejados

## Contexto

Os países precisam avaliar economia, pressões internas, relações, memória e risco de conflito. A partida deve funcionar offline e permanecer acessível em hardware modesto. O comportamento precisa ter motivos compreensíveis.

## Decisão

Usar IA estratégica local em C++ por **utilidade, interesses, pré-condições e custos**. O país considera ações elegíveis e produz comandos validados pelo domínio, com motivo auditável. Ordem e desempates são estáveis; sorteios, quando necessários, usam estado persistível. O frontend React/PixiJS só apresenta snapshots e motivos recebidos pelo bridge; não replica a simulação em JavaScript.

Não exigir modelo generativo para a simulação. Uma integração futura com **llama.cpp**, com Vulkan como opção de aceleração, ficará fora do loop crítico. Ela poderá auxiliar conteúdo ou propor ações estruturadas, sempre sujeitas à validação das regras e com fallback local.

Nenhum peso de modelo é incluído ou baixado automaticamente na fundação. Modelo, licença, memória, tempo de inferência e qualidade precisarão de avaliação própria.

Na implementação atual, cada país compara investimentos demonstrativos em educação, saúde, administração fiscal e desenvolvimento, além de preservar recursos. Necessidades internas, perfil, custo e disponibilidade no tesouro determinam a escolha, com desempate estável e motivo registrado. Os testes cobrem essa base sintética; ainda não há decisões diplomáticas ou militares, nem um modelo econômico calibrado.

## Alternativas consideradas

- **Um LLM para cada decisão de cada país:** custo e variabilidade difíceis de controlar; reproduzir o estado e explicar o resultado ficam mais complexos.
- **IA remota obrigatória:** introduz rede, custo operacional e disponibilidade externa na partida.
- **Roteiros fixos por país:** úteis para eventos específicos, mas insuficientes para decisões dinâmicas por interesses.

## Consequências

A experiência inicial é local, testável e explicável. O trabalho principal será definir candidatos, funções de avaliação e consequências; chamar uma função de pontuação não demonstra inteligência estratégica por si só.

O mesmo sistema permite objetivos distintos por governo e cenário. Países não possuem inimigos imutáveis. Tensão elevada abre uma crise; capacidade, custo, compromisso e alternativas continuam determinando a resposta.

O histórico deverá distinguir líder, governo e Estado. Troca de liderança poderá melhorar negociação, preservando ocupações, obrigações e efeitos materiais. Essa dinâmica ainda não está implementada na IA inicial.

## Referências

- [llama.cpp](https://github.com/ggml-org/llama.cpp)
- [Requisitos de IA e simulação](../requirements/ai-and-simulation.md)
- [Requisitos de produto](../requirements/product.md)
