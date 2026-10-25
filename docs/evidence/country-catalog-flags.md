# Catálogo geográfico e bandeiras locais

Data do snapshot: **21/10/2026, America/Sao_Paulo**. Implementação congelada para integração após verificações às aproximadamente 23h08. Projeto real: `C:/Users/lucas/OneDrive/Documentos/projetos/atlas-of-influence`.

## Implementado

Catálogo offline para **as mesmas 258 unidades selecionáveis** de `frontend/public/maps/world.json`, usando suas identidades ADM0. **246 unidades têm imagem de bandeira identificada; 12 áreas especiais têm marcador explicado; zero bandeiras indisponíveis por falta de arte.** Existem **233 desenhos principais distintos e uma variante histórica adicional**, totalizando **234 SVGs publicados**.

País, dependência, território e unidade especial não foram tratados como sinônimos de país simulado. O catálogo não contém população, PIB, tesouro, perfil estratégico ou balanças do jogo. Os quatro cenários sintéticos continuam sob responsabilidade da simulação e da integração de UI.

| Conteúdo | Cobertura |
| --- | ---: |
| Identidade, nome, região/sub-região e classificação de referência | 258 |
| Imagem principal de bandeira | 246 |
| Marcador de área sem estandarte nacional próprio aplicável | 12 |
| Perfis oficiais IBGE associados por identidade | 193 |
| Capital | 198: 193 perfis IBGE + 5 localidades capitais Natural Earth |
| Idiomas listados e códigos monetários conferidos | 193 |
| Área numérica | 0: omitida porque a fonte de perfil não declara ano |

Campos ausentes são omitidos. Não se herdaram capital, idioma ou moeda de outro país para preencher dependências. O único alias de perfil é **SDS → SSD**, entre o código do mapa e o ISO de Sudão do Sul.

## Arquivos e contrato combinado com Central

- `frontend/src/country-catalog.ts`: tipos `CountryCatalogEntry`, `CountryCatalogFlag`, `CountryCatalogSource`, `CountryCatalog`; `readCountryCatalog(unknown)`, `loadCountryCatalog(signal?)`, `cachedCountryCatalog()` e `countryFlagUrl(flag)`.
- `CountryCatalog` fornece `countries` e `byCode: ReadonlyMap<string, CountryCatalogEntry>`. A leitura valida 258 entradas, identidades únicas, procedência, listas e caminhos de imagens locais. Área exige ano; indicadores de simulação são recusados.
- `frontend/src/CountryFlag.tsx`: export nomeado e default `CountryFlag`, props `{code,country?,className?,decorative?}`. Usa a entrada recebida ou o catálogo compartilhado, sem emoji. Mudança de país não reutiliza a imagem antiga; falha usa código e identificação acessível. Imagens decorativas ficam ocultas para leitores de tela.
- `frontend/src/country-catalog.css`: estilo próprio, prefixo `aoi-country-flag`, proporção preservada por `object-fit: contain`; sem editar `styles.css`.
- `flag.file` é relativo a `country-catalog/`, por exemplo `flags/br.svg`. `flag.alt`, `flag.note` e `flag.sourceId` identificam o símbolo/versão; `flag.alternatives` contém a tricolor afegã histórica/diplomática explicitamente rotulada. Não há substituição silenciosa de versão.
- `assets/data/country-catalog/`: fontes de autoria, políticas explícitas, SVGs originais, licenças/notices, catálogo e manifesto preparados.
- `frontend/public/country-catalog/`: somente catálogo, manifesto, SVGs selecionados e atribuições para a partida. O texto histórico da API IBGE e o XML SIX não são distribuídos no runtime.
- `tools/prepare-country-catalog.mjs`: preparação e verificação **sem ramo de rede**, a partir dos snapshots locais pinados. A coleta externa foi feita na autoria; a partida não consulta provedores.

O carregador acessa somente `${BASE_URL}country-catalog/catalog.json`, reúne consumidores concorrentes em uma requisição e mantém o resultado validado em memória. Cancelar um consumidor não cancela os demais. Falha permite nova tentativa. SVGs são assets locais; não exigem cache prévio de CDN nem acesso à internet.

## Fontes, datas, hashes e licenças

**Natural Earth 5.1.2**, domínio público, já usado no projeto. Catálogo de países SHA-256 `239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255`; localidades `9b8e3de09048ef00dfc70357dbb9fa324493f214b5e0ae4daf1aa79a8d10116b`. As classificações políticas são descritas como cartográficas, não como decisões atuais sobre reconhecimento. [Fonte versionada](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2), [termos](https://www.naturalearthdata.com/about/terms-of-use/).

**IBGE — API Países 1.0.0**, endpoint oficial `paises/all`: 193 perfis, **415.286 bytes**, SHA-256 `8c77fb7e3c005f3afee1486fd7b02ca7ac990c54add14ed3526cc96d0e96b220`. Recuperado em 21/10/2026 local; o perfil **não declara período de referência**. Capital é a sede informada pela fonte, não uma lista exaustiva de co-capitais; idiomas não foram renomeados como idiomas oficiais. O ano de coleta não foi usado como ano da área. Licença específica da API não foi identificada na documentação revisada: esse limite está em `sources-ibge.json` e `license-ibge.md`, sem importar licenças de outros produtos IBGE. [Documentação oficial](https://servicodados.ibge.gov.br/api/docs/paises).

**SIX — agência mantenedora ISO 4217**, List One publicada em **17/09/2026**, **47.491 bytes**, SHA-256 `33139b438657d1cee116ba737807ea71d19d6de4b90f799a09c56f0cc6a1b0ff`. A auditoria associa 193 países às entidades corretas, com aliases documentados; não basta um código existir globalmente. Foram corrigidos **12 conjuntos monetários**: BGR/HRV→EUR; CUB→CUP; SLE→SLE; ZWE→ZWG; CAF/COG/CMR/GAB/GNQ/TCD→XAF; VEN→VED+VES. Códigos de fundos foram excluídos. A lista classifica códigos correntes, não comprova todo uso de fato de moedas. O XML fica na autoria/auditoria; não se atribuiu licença permissiva ao material SIX, cujos termos reservam direitos. Registro em `sources-six.json`, `six-currency-audit.json`, `currency-overrides.json` e `license-six.md`. [Fonte oficial](https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html), [termos](https://www.six-group.com/en/services/legal/terms-and-conditions/terms-of-use.html).

**flag-icons 7.5.0**, commit **`7aa5b2bdddd570ece62c812c0cb588ccdc099e2e`**, MIT. Pacote oficial pequeno com integridade npm validada; 239 SVGs originais coletados e comparados aos blobs do commit. O catálogo escolhe explicitamente os símbolos usados; a presença no pacote não basta para declarar uma bandeira oficial. Licença original preservada e publicada em `flag-icons-LICENSE.txt`. Cada imagem tem bytes/SHA-256, e `sources-flags.json` guarda também origem do pacote e pin do Git. [Coleção fixada](https://github.com/lipis/flag-icons/tree/7aa5b2bdddd570ece62c812c0cb588ccdc099e2e), [MIT original](https://github.com/lipis/flag-icons/blob/7aa5b2bdddd570ece62c812c0cb588ccdc099e2e/LICENSE).

**SVGs suplementares Commons, domínio público**, originais íntegros, sem redesenhar caligrafia. API/extmetadata e páginas de descrição preservadas em `supplemental-flags/` e `afghanistan-flags/`, com manifestos separados:

| Símbolo | Revisão da imagem | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| Norte de Chipre | 11/07/2021 | 348 | `414ee6b521d39f3679ffd1321bbfde1ca4288f8dac8cb951fae38667687beafc` |
| Somaliland | 01/06/2024 | 36.748 | `8457c77f4b50ed3980ac47fb355034ef8814b347d8bba8051b08b0e40a76b5d9` |
| Autoridades de facto do Afeganistão, branca | 31/03/2026 | 37.065 | `fc326ebb964d9a50e31984495d1cf94f810a8af2ecaac5615001358404a389be` |

[Norte de Chipre](https://commons.wikimedia.org/wiki/File:Flag_of_the_Turkish_Republic_of_Northern_Cyprus.svg), [Somaliland](https://commons.wikimedia.org/wiki/File:Flag_of_Somaliland.svg), [versão branca afegã](https://commons.wikimedia.org/wiki/File:Flag_of_the_Taliban.svg). A licença da imagem é registrada separadamente da licença editorial do texto/dados das páginas.

## Casos que exigem identificação explícita

O mapeamento tem **37 exceções documentadas** em `flag-overrides.json`, com fontes oficiais e de autoria por unidade. Não se usa `SOV_A3` como fallback automático.

- **AFG:** principal branca das autoridades de facto, versão restabelecida em 2021. A tricolor histórica da República Islâmica está publicada como alternativa identificada, com [uso diplomático documentado em Canberra em 2025](https://www.afghanembassy.au/events/commemoration-of-the-106th-anniversary-of-afghanistans-restoration-of-independence-in-canberra/). Nenhuma versão é trocada silenciosamente por outra.
- **SOL/CYN:** bandeiras próprias identificadas, com fonte de arte e contexto constitucional/institucional. Exibir o símbolo não foi usado para inventar estatuto soberano.
- **SAH:** símbolo da **República Árabe Saaraui Democrática**, explicitamente identificado como tal; não é rotulado como símbolo consensual de todas as partes nem substituído por Marrocos.
- **SYR:** verde/branco/preto e três estrelas vermelhas, compatível com a [bandeira hasteada na ONU em abril de 2025](https://webtv.un.org/en/asset/k1w/k1wk7g2zfp); não usa a versão vermelha com duas estrelas verdes.
- **FRA/NOR/TWN/PSX/KOS:** códigos do catálogo e ISO legado não são intercambiáveis. Kosovo usa `xk` com nota; Palestina usa `ps`, sem herdar `il`; Taiwan usa `tw`, não o texto `CN-TW` como nome de arquivo.
- **NCL/SPM/WLF/BLM/MAF/CLP:** representação nacional francesa indicada como tal; não se apresenta bandeira regional, brasão ou logotipo como bandeira nacional oficial.
- **CSI/ATC/HMD, IOA e UMI:** uso nacional australiano/americano é explícito e documentado; agregados não foram convertidos em países novos. Bases britânicas ESB/WSB usam Union Flag com contexto de base soberana.
- **SHN/IOT:** notas distinguem a bandeira de Santa Helena do conjunto de ilhas e preservam a representação documentada de IOT sem antecipar alteração de tratado.

Somente estas **12 áreas sem estandarte nacional próprio aplicável** mantêm marcador, conforme política solicitada:

| Código | Unidade/contexto |
| --- | --- |
| ATA | Antártida; proposta gráfica não promovida a bandeira nacional |
| BJN | Banco Bajo Nuevo; unidade insular especial |
| BRI | Ilha Brasileira; unidade territorial especial |
| BRT | Bir Tawil; área geográfica especial |
| CNM | Zona tampão de Chipre; emblema da ONU não tratado como bandeira territorial |
| KAB | Baikonur; unidade de arrendamento |
| KAS | Geleira de Siachen |
| PGA | Ilhas Spratly |
| SCR | Recife de Scarborough |
| SER | Banco Serranilla |
| SPI | Campo de Gelo Patagônico Sul |
| USG | Estação naval de Guantánamo; base arrendada |

Esses status descrevem a apresentação do catálogo. Não significam falta de bandeira no país responsável nem solução de uma questão territorial. Não restam AFG/SOL/CYN/SAH em fallback por limitação da coleção.

## Validado nesta área

- `npm.cmd --prefix frontend test -- country-catalog.test.ts`: **9/9 aprovados** após publicar as quatro imagens adicionais. Cobertura exata do mapa, casos especiais, bytes/hashes, inexistência de SVGs extras, ausência de conteúdo ativo/referências externas, moedas corrigidas, rejeição de paths remotos/traversal, procedência, ausência de indicadores sintéticos e áreas sem ano.
- Testes do carregador: uma requisição local para consumidores concorrentes, cancelamento isolado, reutilização do resultado e retry após 404. Renderização estática do componente confere alt, decoração e fallback acessível, inclusive prop de outro país.
- Revisão independente identificou e corrigiu duas condições no componente: cache concluído entre render e efeito agora publica a entrada; nova imagem recebe `key` pelo arquivo para não mostrar o bitmap anterior durante troca de país.
- ESLint somente dos três novos arquivos TypeScript/TSX: saída 0.
- `tsc --noEmit` de `tsconfig.app.json` e `tsconfig.test.json`: saída 0, no estado integrado encontrado às 23h05.
- `node tools/prepare-country-catalog.mjs` e `node tools/prepare-country-catalog.mjs --verify`: saída 0. A verificação lê snapshots e compara fonte/cópias/bytes/hashes **sem rede**. A preparação ainda confere todos os 193 conjuntos monetários contra a auditoria pinada.
- Publicados **258.711 bytes de catálogo** e **1.704.338 bytes de SVG**, cerca de 2 MB no total com manifesto/atribuições, em 238 arquivos. Isso é tamanho de arquivo, não consumo de memória ou latência medida.

SHA-256 final de `catalog.json`: **`18d754a2d73d628078343e89d075bcd4beb3b09b6c19f06d05f3baddb5e46cd0`**. `manifest.json` lista cada arquivo publicado e os hashes dos insumos, inclusive políticas, auditoria monetária e metadados suplementares. As cópias em assets e frontend foram comparadas.

## Integração e limites

Contrato e caminhos foram combinados cedo com Central; o componente e loader estão disponíveis para seus painéis. Encadear **`node tools/prepare-country-catalog.mjs` antes do build** e **`node tools/prepare-country-catalog.mjs --verify` nas verificações**. Scripts globais/manifesto antigo de assets não foram editados por esta área; o novo verificador cobre integralmente este pacote.

Sem instalação de dependências/serviços, build integral, controle da janela nativa, alteração de `app.tsx`, `styles.css`, `country-presentation.ts`, mapa/terreno, bridge/backend, nuvens ou branding. O central fará build e QA visual dos painéis/seleção no host. Testes de renderização estática e dos arquivos locais não substituem esse QA.

**Implementação, dados, política de bandeiras e relatório congelados.** Datas de coleta não foram convertidas em anos de referência. Campos ausentes e licenças não declaradas permanecem explícitos; nenhuma estimativa demográfica foi criada para preencher o catálogo.
