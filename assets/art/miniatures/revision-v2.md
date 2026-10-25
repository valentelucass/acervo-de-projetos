# Revisão visual 2 — água e objetos individuais

Gerados com a ferramenta integrada image_gen, usando o conceito pixel-miniature-cities-v1.png como referência de estilo. Os PNGs originais foram copiados sem alteração. Não há assets de Age of History.

- ocean-water-v1.png: exec-cebe3c50-677a-42ca-8a13-7e4e8e38fd8f.png; textura opaca original, usada na autoria do mundo e no detalhe local.
- miniature-world-v2.png: exec-a0697357-59e1-4b13-9f0a-7976a552f46b.png; seis objetos individuais com alpha real. Frames descrevem as silhuetas; o galpão usa janela mais larga que uma célula, sem recortar o PNG. O atlas v1 permanece preservado como estudo anterior.
- miniature-world-v2.json: metadados de alpha e coordenadas; pipeline opcional: python tools/prepare-miniature-art.py --version v2. Runtime usa o PNG e JSON locais.

## Prompt da água

Use case: stylized-concept. Production game texture for Atlas of Influence. Input image is STYLE REFERENCE ONLY: match the beautifully hand-painted pixel-art sea in image 3 Cidades em miniatura, especially the deep blue and restrained sparkling water at the right. Generate ONLY one square seamless ocean-water texture, filling the entire image edge to edge, top-down orthographic. Rich saturated but natural deep cerulean/Atlantic blue, nuanced broad organic currents with very subtle tonal variation, occasional tiny grouped cyan pixel ripple glints. Fine intentional pixel clusters, hand-crafted strategy game art, calm sunlit sea. Tileable seamlessly horizontally and vertically. No coasts, land, islands, boats, clouds, labels, objects, gradients to a shore or borders. No uniform horizontal dashes, no rows, no noisy stippling, no camouflage patches, no checkerboard. Large calm areas; waves low contrast and sparse. The texture must remain attractive and quiet when repeated beneath a strategy map. Opaque background.

## Prompt dos objetos

Use case: stylized-concept. Production pixel-art sprite sheet for Atlas of Influence. Use supplied image ONLY as STYLE REFERENCE, matching the roof-dominant miniature city in its right panel, fine intentional pixel clusters, warm terracotta roofs and restrained white walls with blue-gray shadows. Create six isolated individual objects on genuine transparent alpha, organized strictly 3 columns by 2 rows in a 1536x1024 landscape sheet, each object centered with at least 45px transparent padding to its cell edges. Top row left: ONE lush broadleaf tree crown with tiny trunk. Top middle: ONE rocky forested mountain peak. Top right: ONE small Brazilian detached house, terracotta tiled roof, white walls. Bottom left: ONE contemporary midrise residential tower, broad pale rooftop, short shallow visible facades. Bottom middle: ONE industrial warehouse, elongated gray roof with small loading detail, no entire factory. Bottom right: ONE small container cargo ship seen almost from directly overhead. CAMERA: near-top-down orthographic, 80 degrees elevation, roof-dominant, shallow side walls, north consistent, short lower-right soft pixel shadows. Each cell is ONE modular object which code will arrange into a continuous world. NO complete neighborhood, NO clusters of houses/towers, NO roads, NO streets, NO lawns or gardens around building bases, NO square or diamond ground platforms, NO isometric diorama pedestals. Crisp detailed illustrative pixel art, consistent object scale within each type. No text, grid lines, labels, frame, watermark. Preserve true transparency all around each individual object.

## Limites

2D com volume aparente; câmera dos sprites ainda requer avaliação artística na composição final. O prompt solicitou água repetível; repetição e costuras devem ser verificadas no contexto de uso. Ruas e bairros ilustrativos, sem cadastro urbano. A revisão não equivale à aprovação do usuário nem à fidelidade integral ao conceito.

