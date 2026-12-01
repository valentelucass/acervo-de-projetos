# Contemporary district v1

- Status: candidato de estilo / protótipo, não integrado ao jogo.
- Criado em: 21/10/2026.
- Origem: geração original com a ferramenta integrada `image_gen`, seguida de uma correção pela mesma ferramenta.
- Imagens externas usadas como input: nenhuma. A correção recebeu somente a primeira imagem gerada para este asset.
- Arquivo: `contemporary-district-v1.png`.
- Dimensões: 1536 × 1024 pixels; PNG com canal alpha real (ARGB).
- SHA-256: `76BD29D957D88CCF9A41FD29ABD5FEE64824CECBB12CED7A82B683AD4ABEA743`.
- Ferramenta: built-in image generation; nenhum CLI, API key ou script de desenho externo.
- Modelo específico: não informado pelo retorno da ferramenta.
- Uso previsto: estudo de família visual de cidades contemporâneas para o mapa.
- Integração: nenhuma posição geográfica, regra de crescimento, estágio urbano ou carregamento no frontend foi criado por esta entrega.

## QA visual e limites

A imagem mostra quadras modernas, ruas, vegetação e um parque, com paleta clara, telhados de cerâmica e pavimento cinza. A primeira saída foi corrigida para aproximar as ruas de uma composição horizontal/vertical. A inspeção do PNG confirmou transparência real nas bordas e nos cantos.

A câmera continua ligeiramente inclinada em alguns edifícios, com fachadas visíveis; há suavidade/halo no entorno. Portanto, **não está aprovado como sprite final de mapa em projeção ortográfica estrita**. Exige outra etapa artística e teste de composição a 120–180 pixels antes de entrar no pacote de produção. Este arquivo é um candidato, não uma comprovação do sistema de cidades.

## Prompt original

```text
Use case: stylized-concept
Asset type: original transparent 2D urban sprite for the contemporary geopolitical strategy game Atlas of Influence.
Primary request: one isolated compact contemporary Latin American urban district, strictly top-down orthographic cartographic view, ready to place on a strategic map.
Subject: an irregular, noncircular cluster of roughly twelve rectangular city blocks; low and medium-rise buildings, a few taller contemporary buildings represented by rooftops from directly overhead; pale roofs mixed with muted terracotta, readable asphalt streets, green street trees, one modest park. Distinct modern urban planning.
Style/medium: premium hand-painted 2D cartographic game art; crisp readable silhouettes and controlled detail that remains legible when reduced to 120–180 pixels on screen.
Composition: single centered urban sprite with generous clear transparent padding, no ground rectangle or enclosing circular island; roads terminate naturally at the cluster edge. Strict 90-degree overhead camera, no visible building facades, horizon, perspective or isometric projection.
Lighting: restrained midday light, very subtle consistent short shadows.
Palette: refined pale sand, slate gray, warm ceramic roofs and muted teal/green foliage, compatible with a dark navy atlas UI.
Constraints: completely new original composition. No input image, no recreation of an existing game asset. Genuine alpha transparent background. No text, labels, numbers, symbols, UI, logos, watermark, borders, medieval walls or historic castle.
Output: one sprite, not a sheet or presentation.
```

## Prompt de correção aplicado

```text
Use case: precise-object-edit
Asset type: game sprite with genuine transparency.
Edit target: the referenced original modern Latin American urban district.
Primary request: correct the camera and cutout to make this a truly TOP-DOWN ORTHOGRAPHIC MAP SPRITE. Rotate/reconstruct the view to a camera aimed vertically straight down at 90 degrees to the ground. Show ROOFS ONLY: no front, rear or side building facades anywhere, no isometric/perspective view. Streets should form roughly horizontal/vertical rectangular blocks on the image, not a diagonally tilted scene.
Keep the modern neighborhood character, approximate block count, pale flat rooftops, a few terracotta roofs, slate streets, central green park and trees. Premium crisp hand-painted 2D cartographic illustration.
Remove ALL background haze, vignette, blurry glows, diffuse ground washes, ambient backdrop and broad cast shadows. Outside the exact irregular edges of roads/buildings/trees must be fully alpha transparent. Keep fully transparent padding on every side.
No text, labels, UI, logos, watermark, frame, medieval city or enclosing terrain tile.
One isolated sprite suitable for strategic-map placement, readable at 120–180px.
```

A primeira saída descartada para integração permanece somente no diretório de imagens geradas do usuário. O PNG deste diretório corresponde à saída após a correção.

