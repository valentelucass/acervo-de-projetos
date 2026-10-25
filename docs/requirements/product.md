# Requisitos de produto — Atlas of Influence

## Premissa e experiência

Construir poder nacional por prosperidade, autonomia e influência. Economia, população e diplomacia devem sustentar uma campanha interessante mesmo sem conquista territorial. Guerra é uma possibilidade estratégica com custos internos, consequências externas e memória duradoura.

O projeto é desktop, 2D e offline, desenvolvido em código no VS Code. A escolha técnica atual é C++20 para o núcleo e shell, com React/TypeScript e PixiJS para a interface e o mapa. A apresentação é hospedada localmente por WebView2 no Windows. Uso de IA no desenvolvimento não exige um modelo generativo rodando durante a partida.

## Decisões já aceitas

- Nome de trabalho: **Atlas of Influence**.
- Frontend em **React + TypeScript**, com renderização do mapa em **PixiJS**; o backend C++ continua sendo a autoridade do estado.
- Quatro perfis iniciais: potência global; país desenvolvido; potência regional emergente; país menor.
- Primeiros casos de referência nas Américas: **Brasil, Estados Unidos, Canadá e Cuba**.
- Desenvolvimento, poder e autonomia são dimensões diferentes. O perfil não é uma personalidade permanente nem uma dificuldade calculada por um único número.
- Os países possuem capacidades, balanças internas, dependências, governo, relações por assunto e memória.
- Ações alteram oportunidades e consequências futuras do save. A mudança de governante pode abrir negociação, preservando responsabilidades e efeitos materiais.
- Pressões e intervenções dependem de interesses, compromissos, meios, custos, dissuasão e alternativas.
- O sistema deve aceitar expansão a outras regiões com configurações históricas próprias, sem inimigos fixos por nacionalidade.

## População e desenvolvimento

A população total é distinta da força de trabalho. Crianças, pessoas fora da atividade econômica e aposentados não se tornam trabalhadores disponíveis apenas porque o número nacional cresceu.

Para a primeira vertical, a força de trabalho será agrupada por região e em três níveis de qualificação: básica, técnica e superior. Trata-se de uma abstração de gameplay, não de uma classificação do valor das pessoas. Emprego, renda e patrimônio são informações separadas da qualificação.

Educação básica, formação técnica e universidades terão custos, capacidade e prazos distintos. Uma universidade concluída aumenta capacidade de formação; não cria profissionais prontos no mesmo instante. Produção e serviços também precisam de infraestrutura e vagas compatíveis.

Renda recebida e patrimônio acumulado serão tratados separadamente. Políticas de tributação, serviços, transferência de renda e investimento podem alterar sua distribuição. Concentração, acesso a serviços e condições materiais influenciam condições de vida e coesão social pelas regras documentadas; não haverá revolta automática por um indicador isolado.

O escopo inicial usa grupos agregados. Simular cada habitante individualmente não é requisito.

## Sete balanças internas propostas

Esta é a proposta inicial para discussão e teste. Nomes, composição e pesos ainda podem mudar. Valores de 0–100 apresentam situação melhor quando maiores; dados brutos e tendências permanecem consultáveis.

| Balança | Responsabilidade |
| --- | --- |
| Estabilidade econômica | Previsibilidade de preços, emprego e funcionamento econômico |
| Sustentabilidade fiscal | Condições de financiar serviços, investimentos e obrigações |
| Condições de vida | Renda disponível, pobreza, moradia e distribuição dos benefícios |
| Saúde coletiva | Saúde, acesso ao cuidado e danos sanitários, incluindo dependência de substâncias |
| Segurança pública | Violência, extorsão e coerção por organizações criminosas |
| Coesão social | Confiança entre grupos, convivência e polarização |
| Governabilidade | Condições políticas de executar decisões dentro das regras vigentes |

Cada balança deverá expor seus principais fatores e diferenças regionais relevantes. Não somar todas em uma única nota de força nacional. Crises precisam de persistência e fatores agravantes definidos; limiares e tempos ainda não estão calibrados.

## Capacidades e dependências

Capacidades são os meios: população, qualificação, produção, energia, infraestrutura, tecnologia, administração e forças militares. Balanças resumem resultados e condições. Exemplo: instalações e profissionais pertencem à capacidade de saúde; acesso ao cuidado e mortalidade evitável informam a balança de saúde coletiva.

Dependências registram parceiros e possibilidade de substituição: mercados compradores, fornecedores essenciais, crédito, tecnologia e proteção. Pressionar outro país também pode impor custo a quem exerce a pressão.

## Política, diplomacia e continuidade

O desenho proposto acompanha a continuidade do Estado através de governos. Formas de escolha e substituição de liderança, eleições e condições de derrota ainda precisam de decisão de produto.

Comércio, segurança e confiança diplomática não se reduzem a uma barra única de amizade. Cooperação em uma área pode coexistir com disputa em outra. Governos têm prioridades e tolerância a risco diferentes; o perfil de potência global permite caminhos de cooperação e coerção, sem obrigar uma guerra periódica.

Uma invasão pode gerar medo nos vizinhos, mediação, restrições econômicas, ajuda ao país atacado ou intervenção. Cada ator decide conforme seus próprios vínculos e capacidades. Tensão alta abre uma crise; o valor de uma barra não declara guerra sozinho.

História e dados estabelecem a fotografia inicial do cenário. Depois do início da campanha, os acontecimentos são simulados. A configuração regional considera tratados, fronteiras disputadas, integração comercial, recursos, presença externa e acontecimentos relevantes; não reduz um continente inteiro a um único conflito.

## Requisitos de entrega por marco

| Marco | Critério verificável |
| --- | --- |
| M0 — fundação | Build e testes podem executar sem janela; dependências respeitam as fronteiras; dados sintéticos estão identificados; decisões locais têm motivo; save de teste pode ser restaurado sem sobrescrever dados pessoais; contratos do bridge são verificáveis nos dois lados |
| M1 — mapa | Américas selecionáveis com câmera previsível; fronteiras e cores legíveis; nomes e ilhas relevantes conferidos; assets com origem/licença; QA visual registrada na aplicação |
| M2 — economia | Ao menos uma sequência de decisões conecta orçamento, educação, qualificação e resultados; custos e atrasos são perceptíveis; invariantes e salvar/reabrir passam nos cenários registrados |
| M3 — diplomacia | Uma crise demonstra respostas diferentes por interesse e custo; memória distingue líder/governo/Estado; troca de liderança não apaga ocupação ou obrigações; motivos aparecem ao jogador |

## Limites atuais e decisões pendentes

Os exemplos iniciais são **sintéticos e demonstrativos**. Não representam notas reais dos quatro países. Seus valores exigem definição de indicadores, data, fontes e escolhas de equilíbrio.

Não estão fechados: ano inicial exato, duração da campanha, condições de vitória/derrota, forma de troca de governo, recursos econômicos, tipos de edifícios, intensidade da simulação urbana e calibragem das balanças.

Relevo integrado, crescimento de cidades, combate, ocupação completa, outros continentes, multiplayer, Steamworks e modelos locais generativos não são requisitos concluídos da fundação. A integração do shell só é comprovada por execução registrada do aplicativo, não por uma prévia web. O estado de cada entrega fica em [`../../STATES.md`](../../STATES.md).
