# Dependências e assets externos

“Elementary”, Scott Buckley (2017), é distribuída sob **CC BY 4.0**.
Crédito: 'Elementary' by Scott Buckley - released under CC-BY 4.0. www.scottbuckley.com.au.
[Faixa e download oficiais](https://www.scottbuckley.com.au/library/elementary/),
[licença](https://creativecommons.org/licenses/by/4.0/).
O MP3 é preservado integralmente; a reprodução aplica volume e fades nas extremidades.
Créditos locais e procedência: `assets/audio/music/credits.txt` e `provenance.json`.

| Componente | Licença/origem | Uso |
| --- | --- | --- |
| React / ReactDOM | MIT, https://github.com/facebook/react | Interface |
| TypeScript | Apache-2.0, https://github.com/microsoft/TypeScript | Build |
| Vite | MIT, https://github.com/vitejs/vite | Build |
| PixiJS | MIT, https://github.com/pixijs/pixijs | Renderização2D |
| webview | MIT, https://github.com/webview/webview | Host nativo |
| Microsoft WebView2 | TermosMicrosoft, https://www.nuget.org/packages/Microsoft.Web.WebView2 | Runtime/SDKWindows |
| nlohmann/json | MIT, https://github.com/nlohmann/json | Serialização na borda |
| SQLite | Domínio público, https://www.sqlite.org/copyright.html | Persistência |
| Natural Earth | Domínio público, assets/licenses/natural-earth.md | Fronteiras, regiões e pontos de cidades |
| Natural Earth II, Tom Patterson | [Domínio público](https://www.naturalearthdata.com/about/terms-of-use/), [coleção oficial](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-2/) | Referência de classes amplas de bioma/contraste para autoria procedural; seus pixels não são usados como fundo do mapa atual |
| IBGE — API de Malhas e Localidades | [Documentação oficial](https://servicodados.ibge.gov.br/api/docs/malhas?versao=3); atribuição IBGE e termos oficiais, sem licença SPDX presumida | Snapshot das 27 UF coletado em 21/10/2026, com proveniência em assets/maps/source/ibge/; o ZIP anual 2025 é referência separada |
| The World Bank — World Development Indicators | [CC BY 4.0 e termos](https://data.worldbank.org/summary-terms-of-use) | Referências de população, PIB e área; fornecedores originais, ano de cada observação e exclusões de qualidade preservados no JSON |
| IBGE — PNAD Contínua 2025 | [Publicação oficial](https://www.ibge.gov.br/biblioteca/visualizacao/periodicos/3100/rdpc_2025.pdf); atribuição IBGE, sem licença SPDX presumida | Renda domiciliar per capita das 27 UFs, reais nominais por pessoa por mês; publicação em 27/02/2026 |
| NASA Earth Observatory — Black Marble 2016 | [NASA media usage guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) | Referência histórica de intensidade visual noturna; Joshua Stevens, com dados Suomi NPP VIIRS de Miguel Roman/NASA GSFC. Grade derivada e apresentação Atlas of Influence, sem endosso da NASA |

Esta lista é o inventário inicial, não substitui os textos de licença exigidos ao distribuir o jogo.
As licenças completas das bibliotecas permanecem nos pacotes de dependência e devem acompanhar
o pacote de distribuição quando aplicável. Revisar também as dependências transitivas do lockfile.
Assets Kenney ainda são candidatos; não fazem parte do pacote atual.

As quatro gravações locais de ambiência são cópias MP3 públicas do Freesound,
declaradas CC0 1.0 pelos autores: [henner1964](https://freesound.org/people/henner1964/sounds/699979/),
[AlienXXX](https://freesound.org/people/AlienXXX/sounds/798340/),
[Magnesus](https://freesound.org/people/Magnesus/sounds/723913/) e
[shelbyshark](https://freesound.org/people/shelbyshark/sounds/505195/).
Os arquivos permanecem byte a byte como recebidos; URLs, licença, bytes e SHA-256
estão em `assets/audio/provenance.json` e no manifesto. A paisagem sonora é artística,
sem promessa de identificar fauna local. Vento, água e folhagem de fundo são ruídos
procedurais do projeto. [Fontes e limites](docs/audio/sources.md).

O terreno pixel atual e as miniaturas são arte do projeto. As miniaturas e a nuvem
foram geradas com a ferramenta integrada image_gen; prompts e procedência estão em
`assets/art/miniatures/README.md`. O terreno usa pintura procedural própria sobre
máscaras geográficas Natural Earth; detalhes de altura, ruas e construções são
ilustrativos. A arte de Age of History 3 não faz parte desses recursos.

O webview 0.12.0, commit `3ab4b5d722438fc8a13e6ca830c5e2372d19a01d`, recebe
uma alteração local em `cmake/patch-webview.cmake`: `onReply` remove a entrada de
`_promises` após obter seus callbacks, antes de resolver ou rejeitar a chamada.
Isso libera a referência que retinha cada resultado da bridge durante toda a sessão.
O patch é idempotente, normaliza quebras LF/CRLF e verifica o SHA-256 do cabeçalho original e do resultado esperado
e modifica somente a cópia da dependência dentro da pasta de build. A licença MIT
original permanece aplicável; esta alteração deve acompanhar o código distribuído.

Nenhuma licença de código aberto foi atribuída automaticamente ao código e à arte autorais do produto.
