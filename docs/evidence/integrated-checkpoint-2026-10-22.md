# Checkpoint integrado de 21–22/10/2026

## Resultado

Build desktop Debug produzido a partir das frentes congeladas. O frontend/dist foi regenerado em 21/10/2026 às 23:37:14 de São Paulo; host, bridge e recurso ICO foram compilados e linkados sem reparos adicionais. QA nativo concluído em perfil temporário; versão normal reaberta no panorama, mês 000, janela 49417260, sem erro visível. Nenhuma política ou gravação foi executada no perfil pessoal.

## Verificação automatizada

| Etapa | Resultado |
| --- | --- |
| scripts/test.ps1 | Saída 0, incluindo build desktop |
| CTest | 5/5 |
| Geografia oficial IBGE | 7/7 |
| Vitest | 223/223,22 arquivos |
| ESLint e TypeScript | Saída 0 |
| Manifesto principal de assets | 726 arquivos,312 entradas,269 cópias;2registros só de proveniência |
| Catálogo offline | 258 unidades,246 símbolos,12 marcadores explicados; helper integrado |
| Branding | 11 assets,3 originais,13 cópias; helper integrado |
| run.ps1 -NoBuild -Smoke | Saída 0 |
| Identidade da integração | 24 fontes do freeze de mapa idênticos;8 cópias public/dist comparadas por hash |

CI recebeu os helpers de catálogo e marca; sua execução remota não foi registrada. Preparação local e teste da cadeia não equivalem a uma execução do GitHub Actions.

## Jornadas reais no host

- Navegador de países com busca, bandeiras e referências locais; seleção pelo catálogo e clique direto no mapa. México mostra capital e limitação da simulação, sem população/tesouro inventados.
- Seis assuntos observados: visão geral, economia, população, desenvolvimento, território e relações. Relações informa o recorte atual, sem ações diplomáticas fictícias. X preserva seleção/barra; zoom permanece acessível fora do dossier.
- Janela reduzida capturada em 994×633: toolbar, país/barra e controles acessíveis; popover com lista rolável e rodapé inteiro. Essa é a dimensão da captura retornada pelo Windows, não uma inferência da área CSS útil. O host configura limite mínimo 1000×640.
- Brasil/educação: mês0→1; recursos36→32; economia55→55,3; condições de vida52→52,4; força de trabalho59,8%/25,1%/15,1%. Custo/descrição/resultado vieram do C++. UI exibiu autoria do jogador.
- Salvar no mês1, avançar ao2 e carregar restaurou mês1/efeitos. Depois de fechar e reabrir o processo, carregar também restaurou mês1,32 recursos e indicadores. Decisões transitórias são limpas no load conforme o contrato existente.
- Sessão recebeu LOCALAPPDATA próprio somente no ambiente do processo. Save pessoal comparado por SHA-256 antes/depois: idêntico. As duas sessões temporárias encerraram com saída 0. O diretório de QA permanece separado dos saves pessoais.
- Santos pronto, retorno do panorama com cache, São Paulo, Taubaté, pan intermediário com São José, estuário de Belém e Saara conferidos no executável atual. Cidades/rios permaneceram visíveis; não reapareceram as enormes massas falsas de água ou sombra nas cenas prontas observadas. Nuvens em grupos, barcos e fumaça visual presentes em Santos.
- Versão normal reaberta pelo inicializador depois do QA, sem avançar ou salvar a campanha pessoal.

## Artefatos

SHA-256 de `frontend/dist/index.html`: `6c0fac446177b77dfaf65da15335fd4c5e429cff395e76b7ba5dda2276e8d443`.

Bundle `assets/map-view-2VZwaFsb.js`: `8c3593f3d41e0d3a7ddb3b3a4835d00971e8f52330ecb5e3b244df12c038d87c`.

Capturas reais no diretório outputs do chat Central:

- `politica-aplicada-desktop.png`, `save-restaurado-desktop.png`;
- `catalogo-mexico-desktop.png`, `interface-janela-reduzida-desktop.png`, `catalogo-janela-reduzida-desktop.png`;
- `santos-integrado-desktop.png`, `santos-retorno-cache-desktop.png`, `sao-paulo-integrado-desktop.png`;
- `taubate-integrado-desktop.png`, `pan-intermediario-desktop.png`, `belem-integrado-desktop.png`, `saara-integrado-desktop.png`;
- `mundo-interface-integrada-desktop.png`, abertura final no perfil normal.

[Metadados e hashes das capturas](integrated-checkpoint-2026-10-22.json). As imagens foram capturadas da janela Windows após a compilação.

## Limites observados

O primeiro preparo local pode mostrar o raster macro ampliado até as camadas ficarem prontas. O retorno de Santos foi observado com cena pronta, mas não houve medição de latência, FPS ou memória do host. O custo frio de 11,353 s registrado pela frente de mapa pertence ao SwiftShader headless, não a uma medição do WebView2.

Natural Earth 1:10 milhões é cartografia generalizada, com omissões; quatro relações OSM complementam áreas específicas. Não há precisão cadastral planetária. O panorama 32/64 ainda usa o raster artístico e a transição física ocorre 64→96. Os quatro avisos Pixi BindGroup do ensaio headless permanecem documentados no relatório de mapa; a sessão nativa não auditou o console nem isolou essa causa. Não houve corrupção visível nas cenas nativas observadas.

Saves continuam síncronos na thread da janela. Economia, diplomacia, memória estratégica, crescimento urbano ligado ao estado e campanha completa permanecem em desenvolvimento. A auditoria de qualidade inteira não está encerrada, e esta inspeção técnica não substitui a aprovação artística do usuário.

## Referências da rodada

[Fidelidade e limites](map-fidelity-regression.md), [ADR0007](../adr/0007-vector-physical-geography.md), [nuvens](cloud-group-composition.md), [interface](product-interface-revision.md), [políticas](player-policy-actions.md), [catálogo/bandeiras](country-catalog-flags.md).
