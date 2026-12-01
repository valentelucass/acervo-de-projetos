# Assets

`manifest.json` registra fonte, versão, licença, hash, transformações e limitações.

- `maps/source/`: fonte original versionada; `maps/generated/`: recorte reproduzível.
- `textures/`, `sprites/`, `fonts/`: conteúdo incorporado e revisado; não são uma promessa de arte já disponível.
- `licenses/`: avisos das fontes incorporadas.
- Candidatos ainda não incorporados ficam identificados no manifesto.

Executar `node tools/prepare-maps.mjs` para reconstruir o mapa servido pelo frontend.
O primeiro recorte usa países classificados nas Américas pela fonte. Fronteiras, territórios ultramarinos,
ilhas pequenas e representação política do cenário precisam ser revisados antes de uso como mapa final.
Não usar os metadados históricos da fonte como população ou economia atuais.

Antes de integrar arte nova: verificar uso comercial e redistribuição, registrar licença e origem,
escolher escala e perspectiva coerentes e preparar tamanhos apropriados para cada nível de zoom.
