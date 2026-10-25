# Dossier com referências documentadas

Entrega de interface congelada em **22/10/2026 às 16:31, America/Sao_Paulo**. Este registro distingue a validação do componente da publicação dos assets e do QA integrado do aplicativo.

## Implementado e verificado nesta frente

- `frontend/src/country-reference.ts`: leitura tipada do snapshot nacional, validação de fonte, unidade, ano, identidades e cobertura; uma requisição local compartilhada, cancelamento por consumidor e nova tentativa após falha. O endpoint é `data/country-reference.json` relativo ao aplicativo.
- As 258 identidades do mapa usam a associação explícita da fonte. Há referências para 216 unidades, com aliases somente KOS→XKX, PSX→PSE e SDS→SSD. Não há herança por soberania nem conversão de ausência em zero.
- `frontend/src/country-dossier.tsx` e `.css`: população, PIB, PIB por habitante e área aparecem antes da campanha, com unidade, ano individual e link para a série. O Brasil apresenta **212.812.405 habitantes, referência 2025**. O PIB por habitante vem de sua própria série e não é recalculado com anos diferentes.
- Campanha sintética recolhida por padrão em Visão geral, Economia e População. Desenvolvimento conserva custos e disponibilidade recebidos da simulação, com identificação de cenário sintético. Não foram alterados domínio, bridge, valores simulados ou save.
- Área de CAN/BMU permanece ausente com motivo de retenção; notas estatísticas da fonte são preservadas. A cláusula interna `provenance.qualityExclusions` é retirada apenas da apresentação do texto, sem alterar o arquivo fonte.
- Seis assuntos dentro do painel, foco no título apenas ao abrir ou trocar país, foco de teclado preservado ao trocar assunto e enquadramento horizontal do assunto ativo. Cabeçalho compacto abaixo de 500 px de altura; corpo permanece rolável. Fechar painel, indicadores, políticas e exploração de Santos/São Paulo/Brasília/Recife conservam seus callbacks.
- Props de integração: `factualReference`, `onSection` e `cabinetContent`. O conteúdo de gabinete é um ponto de composição apresentado somente em Desenvolvimento, antes das políticas.

Fonte e limites estatísticos: [documentação do dataset nacional](../assets/country-reference.md). A coleta e a auditoria de fontes pertencem à frente de dados. Esta frente consome o snapshot validado e não modificou o JSON, o preparador ou suas imagens/fontes.

## Evidência executada

Às **16:30:45**, os testes `country-reference.test.ts` e `country-dossier.test.tsx` passaram: **21/21 em dois arquivos**. Cobrem fonte/ano/unidade, Brasil factual, anos distintos de Cuba, aliases, territórios sem cobertura, retenção de CAN, zero versus ausência, referência de país incorreto, campanha recolhida, políticas indisponíveis, pontos de exploração e ponto de composição do gabinete.

O ESLint dos quatro arquivos TypeScript/TSX de autoria terminou com saída **0** no mesmo gate. Uma execução global de TypeScript às aproximadamente 16:27 não aprovou o conjunto porque havia alterações concorrentes em App/MapView: `visualCycleEnabled`, `localityLights` e `localityReplacementOpacity`. Nenhum desses arquivos foi modificado por esta frente; o resultado não substitui o gate global posterior da integração.

## Limites de comprovação

O gate desta frente é de parser/componente e lint. Não foi realizado smoke nativo, screenshot, medição de desempenho ou validação visual em 540×420 nesta entrega. A altura compacta e o comportamento de foco foram implementados; a comprovação visual e interativa cabe ao QA integrado. Assets publicados, manifesto, build final, distribuição e revisão de saves são responsabilidades da integração. Nenhuma janela pessoal, save ou `frontend/dist` foi modificado por esta frente.

## Liderança real: integração validada às 16:45

Após o freeze, foi autorizado um bloco de liderança real com foto atribuída e fontes, separado do gabinete fictício da campanha. Esta extensão depende de `leadership-reference.json` preparado pela frente de arte. O conteúdo factual só será apresentado após leitura/validação desse snapshot; a autorização e este registro não constituem comprovação da identidade de líderes nem da licença de imagens ainda não entregues.

Às **16:39**, o componente e `leadership-reference.ts` estavam implementados. O helper carrega apenas `data/leadership-reference.json`, mantém cache compartilhado e valida datas, fontes HTTPS, caminho de imagem local e metadados de licença. A prop `leadershipReference` é exibida somente em Visão geral e para o país correspondente, após as estatísticas. Nome, cargo e data consultada permanecem quando não há fotografia; erro no carregamento troca somente a imagem por marcador neutro. Fonte, autoria, atribuição e licença ficam em detalhes. Não há atributos de personalidade ou avaliações dos líderes reais.

O gate de **16:39:10** passou **29/29 testes em três arquivos**, incluindo `leadership-reference.test.ts`, e o ESLint dos seis arquivos TypeScript/TSX passou com saída 0. Os testes de liderança nesse gate usam uma identidade explicitamente fictícia de teste; o catálogo real ainda não havia sido entregue. Portanto esse resultado verifica o contrato e a apresentação, não a veracidade de nomes/cargos nem o carregamento das fotos finais. A falha de imagem por evento `onError` foi implementada, mas o gate usa renderização estática e não comprova esse evento em navegador.

O catálogo real entregue posteriormente foi aceito sem alteração de schema pelo parser: **12 entradas**, `missing: []`, consulta em **22/10/2026** e fontes no formato `{title, url}`. A cobertura desta rodada é ARG, BRA, CAN, CHN, CUB, DEU, FRA, GBR, IND, JPN, RUS e USA. Cada foto tem arquivo local, autoria, atribuição, licença/link, dimensões, MIME e SHA-256. `missing: []` descreve apenas a lista explícita do asset; não significa que todos os países do mapa tenham referência de liderança. A UI não mostra um bloco inventado onde não há entrada.

Às **16:43:47**, o gate foi ampliado para ler o snapshot real, verificar o SHA-256 dos **12 arquivos de fotografia** e renderizar uma liderança documentada de país fora da campanha inicial. Resultado: **31/31 testes em três arquivos**. O ESLint dos seis arquivos TypeScript/TSX e o **TypeScript global** terminaram com saída **0** no gate concluído às aproximadamente **16:45**; os erros globais da execução anterior estavam resolvidos nesse momento.

As fontes de cargo do snapshot foram reabertas nesta revisão. Perfis e documentos oficiais de Brasil, EUA, Canadá, Argentina, França, Reino Unido, Alemanha e Índia confirmaram as identidades apresentadas; China foi conferida em comunicado governamental de outubro e Cuba no perfil diplomático do Ministério das Relações Exteriores chinês. A [biografia no GOV.UK](https://www.gov.uk/government/people/andy-burnham) identificava Andy Burnham como primeiro-ministro, com início em 20/07/2026; nenhuma suposição de memória substituiu a página consultada.

Dois acessos precisaram de alternativa: a página do Kremlin não respondeu nesta ferramenta, mas a [publicação da Embaixada do Turcomenistão em Paris, de 08/10/2026](https://france.tmembassy.gov.tm/en/news/166477), já incluída no snapshot, identificou Vladimir Putin como presidente. O endereço japonês com `index.html` apresentou timeout; a [página canônica do Cabinet Office](https://www.cao.go.jp/en/minister/) abriu e identificou Takaichi Sanae como primeira-ministra. A alternativa canônica foi comunicada à integração, sem edição do JSON de outra autoria.

Os direitos e a proveniência das fotografias continuam documentados pelo asset de arte; o teste desta frente confere correspondência dos bytes com os hashes, presença de créditos e apresentação das fontes. Não houve alteração dos originais, publicação de imagens ou execução de janela pessoal. O bloco do líder real fica em Visão geral, enquanto `cabinetContent` e as políticas da campanha permanecem em Desenvolvimento. QA visual/interativo integrado e publicação dos arquivos seguem com Central.
