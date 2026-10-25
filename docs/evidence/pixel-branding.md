# Identidade em pixel art — Atlas of Influence

Data: 21/10/2026, America/Sao_Paulo. Responsável: subagente de branding do chat Cidades e animações.

## Implementado e pronto para integração

O usuário pediu uma logo melhor no estilo pixel art, favicon e ícone. Foram criados um símbolo original de globo/rosa dos ventos e um lockup horizontal com o texto **ATLAS OF INFLUENCE**. O azul-marinho, verde, marfim e ouro discreto seguem a paleta do projeto. As formas de continentes pertencem a uma marca simbólica; não são fonte cartográfica nem mapa preciso.

A arte foi gerada pela ferramenta integrada **image_gen.imagegen**, com `transparent_background=true`. Não houve CLI/API própria, chave fornecida, arte externa, serviço instalado ou nova dependência. O nome do modelo, seed e controles não expostos pela ferramenta não foram inferidos. A licença autoral do produto continua pendente conforme o README geral; este registro não concede uma licença nova.

São três chamadas de autoria: símbolo quadrado; primeira composição horizontal; revisão da proporção do símbolo em relação ao título. O texto foi conferido visualmente. A segunda composição horizontal foi selecionada. Os três PNGs originais permanecem intactos no cache e em `assets/art/branding/`; hashes das cópias foram comparados aos originais, três de três idênticos.

| Entrega de runtime | Dimensões / formato | Uso previsto |
| --- | --- | --- |
| `atlas-mark-v1.png` | 512×512, RGBA | Marca quadrada, telas e derivações |
| `atlas-logo-v1.png` | 1804×416, RGBA | Logo horizontal completa; proporção aproximada 4,34:1 |
| `favicon-v1.png` | 32×32, RGBA | Favicon, idêntico ao PNG de marca 32 px |
| `atlas-mark-{16,24,32,48,64,128,256}-v1.png` | Tamanhos indicados, RGBA | Tamanhos nativos, cabeçalho e atalhos |
| `atlas-icon-v1.ico` | Sete frames 16/24/32/48/64/128/256 | Recurso de ícone do Windows |

Fontes e índice estão em `assets/art/branding/`. As onze entregas de runtime e o índice foram publicados em `frontend/public/branding/`. O mesmo ICO está preparado em `frontend/native/resources/atlas-icon-v1.ico`. **Isso prepara os arquivos; não comprova consumo no cabeçalho, favicon ou executável.** App/CSS/index, recurso RC/CMake e build/QA pertencem aos responsáveis de integração.

O conjunto completo também está em `C:/Users/lucas/Documents/Codex/2026-10-21/atlas-of-influence-cidades-animacoes/outputs/branding/`, com `atlas-branding-v1.zip`, PNGs, ICO, índice, metadados e painel de exportação.

## Originais e prompts

Os prompts completos efetivamente enviados, sem paráfrase, estão em `assets/art/branding/generation-prompts.json` e `generation-metadata.json`, também copiados no pacote de entrega. O segundo prompt usa o símbolo como alvo de composição; o terceiro usa a primeira logo como alvo e altera a escala/layout. Os arquivos mantêm a diferença entre intenção do prompt e resultado inspecionado.

| Original preservado | Cache da ferramenta | Dimensões |
| --- | --- | --- |
| `atlas-mark-original-v1.png` | `C:/Users/lucas/.codex/generated_images/01a16149-a976-7cb3-8849-9d257247b99a/exec-eb5a4bfa-1658-48d2-bd19-d65e9eddea19.png` | 1254×1254 |
| `atlas-logo-original-v1.png` | `C:/Users/lucas/.codex/generated_images/01a16149-a976-7cb3-8849-9d257247b99a/exec-5723a903-562a-43d8-be94-5ec0435796a3.png` | 2079×756 |
| `atlas-logo-original-v2.png` | `C:/Users/lucas/.codex/generated_images/01a16149-a976-7cb3-8849-9d257247b99a/exec-63e3ea47-120f-4a80-aaef-38efc0d477eb.png` | 2079×756 |

O preview automático da primeira chamada apareceu em 1280 px, mas a dimensão real decodificada é **1254×1254**, registrada no índice. A aparência ampliada do retorno não foi usada como medida de arquivo.

## Derivações mecânicas solicitadas

Foi usado Pillow do runtime já disponível somente para os formatos derivados pedidos, sem redesenhar a arte:

- O símbolo usa a caixa de alpha ≥8 para localizar conteúdo, adiciona margem e faz crop quadrado `[34,35,1218,1219]`; depois redimensiona para 512 px por vizinho mais próximo.
- A logo selecionada usa crop `[145,168,1949,584]`, preservando o tamanho dos pixels, com margem de 16 px ao redor da caixa de alpha ≥8. O resultado é 1804×416.
- O limiar é usado **só para escolher a caixa de recorte**, sem substituir ou zerar alpha dos pixels retidos. Os PNGs originais não foram limpos, quantizados, pintados ou sobrescritos. Resíduos muito baixos de alpha fora da caixa útil são excluídos pelo recorte; essa é uma derivação declarada, não uma alteração silenciosa do original.
- Cada tamanho pequeno é uma redução por vizinho mais próximo do símbolo 512. O ICO é um diretório que empacota os sete PNGs RGBA já exportados, sem outro redimensionamento. Frames decodificados foram comparados pixel a pixel aos PNGs correspondentes: sete de sete idênticos.
- O painel `branding-export-preview.png` é uma apresentação sobre a cor do HUD para inspeção dos tamanhos nativos; não é screenshot do aplicativo nem novo asset de runtime.

## Verificado

- Todos os PNGs são RGBA de oito bits e possuem transparência real. Marca 512: **131.712 pixels alpha 0** e **125.758 alpha ≥240**. Logo: **425.308 alpha 0** e **288.212 alpha ≥240**.
- Inspectados os resultados da geração e o painel final em 16/24/32/48/64/128/256 px. O conjunto é identificável pela massa azul/verde e contorno dourado; o detalhe continental e a agulha interna ficam reduzidos em 16 px. Não se declarou legibilidade de detalhes finos nesse tamanho.
- `node --check tools/prepare-branding.mjs`: saída 0.
- `node tools/prepare-branding.mjs`: **11 assets de runtime, três originais e 13 cópias**, saída 0.
- `node tools/prepare-branding.mjs --verify`: mesmas contagens e saída 0, sem escrita.
- O helper valida esquema, nomes seguros/ids únicos, bytes/hashes, PNG/IHDR RGBA8, resoluções/offsets/payloads ICO. Valida todas as fontes antes de copiar e publica o índice por último. Não remove assets alheios nem publica os originais de autoria.
- Smoke isolado do helper em fixture temporária: publicação, verificação sem alterar mtime, preservação de arquivo alheio, rejeição de hash incorreto antes de qualquer cópia, traversal, dimensões PNG e resoluções ICO divergentes. A fixture não alterou o projeto de produção.

Índice `branding-v1.json`, SHA-256 **`8eb51b43f4abc3ed7c470d2009d8400eb421837a6a80bc7787108a63ff94de68`**. Bytes e SHA-256 de todos os PNGs/ICO constam nesse índice; não foram alterados os manifestos globais de mapas/nuvens em movimento.

## Integração e limites

O helper pode ser chamado pelo build antes de empacotar a interface, e o modo `--verify` pelos checks. Foram preservados `app.tsx`, `styles.css`, `frontend/index.html`, `frontend/native/main.cpp`, CMake/RC, README/STATES e as áreas de mapa, nuvens e simulação.

O responsável pela interface pode usar a logo completa a 40 px de altura (aproximadamente 173 px de largura) ou marca 40/48 px acompanhada de título HTML acessível, conforme a largura do menu. Conferir toolbar menor, contraste, recorte e texto alternativo. O root integra ICO no recurso nativo; conferir título da janela, taskbar, atalhos e eventuais caches de ícone do Windows após a compilação.

Não foram executados build integral, UI nativa ou smoke do host por esta subtarefa. Não se declarou aprovação artística final, instalação do ícone, mudança de cache do Windows ou ganho de desempenho. O preparo dos assets está congelado e disponível para integração.

## Integração nativa pelo chat Cidades e animações

O host agora inclui o ICO como recurso `IDI_ATLAS` (101). O CMake configura o RC com caminhos absolutos e compila os recursos em um target de objetos separado, para não passar flags C++ ao compilador de recursos. `main.cpp` carrega os tamanhos grande e pequeno do próprio executável e os associa à janela com `WM_SETICON`; os handles compartilhados continuam sob posse do Windows.

Verificação isolada em 21/10/2026: `windres` produziu o objeto COFF de 109.398 bytes sem erros; `clang++ -fsyntax-only` passou com os mesmos includes e warnings estritos do host (`-Werror`). Isso verifica recurso e sintaxe. Configuração CMake, link final, consumo do ícone e inspeção da janela pertencem ao build/QA integrado do Central após o congelamento das demais frentes.

O Central confirmou posteriormente o build integrado do checkpoint congelado: o recurso RC e o host C++ compilaram e linkaram sem reparos. Passaram CTest 5/5, Vitest 223/223 em 22 arquivos, sete verificações geográficas, lint e o smoke nativo de documento/bridge. Catálogo e branding foram preparados e verificados na cadeia do build. O bundle integrado de mapa é `map-view-2VZwaFsb.js`. A revisão por imagens confirmou a logo no cabeçalho. A inspeção interativa e a reabertura normal permanecem sob responsabilidade e registro do Central; a prévia de exportação acima não é uma captura nativa.

O root também inspecionou as capturas nativas `politica-aplicada-desktop.png`, `catalogo-mexico-desktop.png` e `interface-janela-reduzida-desktop.png` entregues pelo Central: a logo está legível em ambas as dimensões e a marca aparece como ícone da barra de título do Windows. Isso confirma o consumo no host observado; não é uma afirmação sobre caches de atalhos fixados ou outros dispositivos.

Fechamento em 22/10/2026: o Central concluiu o QA, atualizou README/STATES e deixou a versão normal aberta e observada, no panorama e mês 000, sem erro visível. O root inspecionou também essa captura final com a marca no cabeçalho e o ícone nativo. A evidência consolidada está no [checkpoint integrado](integrated-checkpoint-2026-10-22.md).
