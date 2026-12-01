# IA local e simulação

## Objetivo

Países controlados pelo jogo devem tomar decisões locais, compreensíveis e coerentes com recursos, interesses e consequências. Uma campanha básica funciona offline, sem API, serviço remoto ou modelo generativo instalado.

A primeira implementação usa **avaliação por utilidade em C++**. Para cada decisão, o país considera ações elegíveis, avalia benefícios e custos e escolhe conforme regras e desempates estáveis. O motivo precisa ser inspecionável e apresentável ao jogador.

## Contrato de decisão

Uma decisão recebe um estado válido e a informação que o país pode conhecer. A lista de candidatos é limitada pelo cenário e pelas pré-condições. A avaliação considera:

- objetivos do governo e necessidade interna;
- recursos e capacidade de execução;
- dependências e alternativas disponíveis;
- compromissos e interesses externos afetados;
- memória, credibilidade e ameaça percebida;
- custo, prazo, risco e expectativa de resultado.

A IA propõe comandos pelas mesmas fronteiras de domínio aplicáveis ao jogador. O backend verifica a ação antes de alterar o estado. Uma pontuação alta não dispensa orçamento, pré-condição ou regra de domínio. O frontend React/PixiJS lê snapshots e envia comandos por bridge tipado assíncrono; não executa uma segunda versão das regras.

Não haverá bônus oculto ilimitado para mascarar decisões ruins. Mudanças de dificuldade e informação disponível precisam ser explícitas e testáveis.

## Tempo, reprodução e custo

- O passo de simulação é explícito e independente do FPS.
- A primeira fundação é single-thread, com ordem de iteração e desempates estáveis.
- Qualquer sorteio usa um gerador com seed e estado persistíveis; não usa relógio de parede.
- População e economia usam grupos agregados por região.
- O planejamento de países deve ser distribuído por intervalos de jogo e ter orçamento de trabalho limitado conforme a escala aumentar.
- O mesmo estado e os mesmos comandos devem reproduzir decisões no ambiente e versão registrados. Não declarar determinismo bit a bit entre plataformas sem verificá-lo.

Não existe orçamento final de milissegundos, número de países ou requisito mínimo de hardware comprovado nesta fase. Benchmarks precisam registrar cenário, duração, versão, configuração e ambiente.

## Memória diplomática

O histórico guarda acontecimentos; cada observador pode lhes atribuir peso diferente. Um evento precisa permitir identificar autor, alvo, momento, governo/líder responsável e consequências que continuam presentes.

| Atribuição | Exemplos | Tratamento na troca de liderança |
| --- | --- | --- |
| Líder | Insulto pessoal, ameaça ou confiança em negociação | Pode abrir aproximação mais rápida |
| Governo/coalizão | Política externa, alinhamento e restrições | Exige revisão verificável das decisões |
| Estado | Invasão, ocupação, tratado e dívida | Obrigações e efeitos materiais persistem |

Tempo, negociação e reparação podem reduzir efeitos. Uma ocupação continua causando consequências enquanto existir. Trocar o presidente não limpa o histórico nem garante perdão.

O modelo completo de eventos e observadores é requisito de M3. A fundação não deve apresentá-lo como concluído se só possuir dados ou enums preparatórios.

## Tensão e intervenção

Uma escala de tensão pode resumir atritos, crise e risco elevado. Faixas numéricas e pesos são parâmetros de gameplay ainda sujeitos a teste.

Perdas repetidas de parceiros ou ameaças a interesses essenciais podem aumentar a percepção de cerco. A resposta pode ser negociação, formação de coalizão, apoio econômico, restrições, mobilização ou guerra.

Entrar em uma guerra exige avaliar objetivo, compromisso, alcance, capacidade, custo interno, dissuasão e alternativas. Não há gatilho universal do tipo `tensão = 100 → guerra`. Um país poderoso pode decidir não intervir quando a expectativa de resultado não compensa o custo.

## IA generativa opcional

Uma integração futura com **llama.cpp**, potencialmente usando Vulkan, pode auxiliar textos diplomáticos, explicações ou propostas de alto nível. Não pertence ao loop crítico de renderização ou ao passo obrigatório da simulação.

Condições para essa evolução:

1. A partida continua funcionando sem modelo instalado.
2. Nenhum peso é baixado automaticamente; tamanho, licença e requisitos são avaliados antes da inclusão.
3. Inferência tem limites de tempo e memória, cancelamento e fallback local previsível.
4. Saídas são propostas estruturadas e validadas. Texto do modelo não executa comandos nem altera o mundo diretamente.
5. O resultado aceito integra o histórico da partida quando necessário para reprodução. Um save não depende de gerar novamente o mesmo texto.
6. Benchmark separado compara custo e ganho de experiência com a IA de utilidade existente.

A integração, a escolha de modelo e a inferência Vulkan **não estão implementadas nem são pré-requisitos da fundação**. Não há pesos incluídos neste projeto inicial.

## Verificação

Os testes devem verificar elegibilidade, limites de recursos, motivo da decisão, desempates, repetição e invariantes. Também precisam cobrir recusa de comando inválido e persistência dos dados necessários para retomada.

Para M3, incluir cenários em que países respondem de forma diferente ao mesmo evento, uma crise termina sem guerra e uma troca de líder melhora a negociação sem apagar consequências do Estado.

Referências: [ADR 0002](../adr/0002-local-country-ai.md) e [requisitos de produto](product.md). Resultados executados e limitações pertencem a [`../../STATES.md`](../../STATES.md).
