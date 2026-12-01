# Revisão das bandeiras do catálogo mundial

Snapshot consultado em **21/10/2026, America/Sao_Paulo**. Esta revisão define seleção de símbolos e exceções, sem alterar cartografia, nomes canônicos, simulação ou runtime. A decisão explícita do usuário na revisão final é identificar as versões de AFG/SOL/CYN/SAH com imagens e notas, sem omiti-las por questões de reconhecimento.

## Fontes fixadas e contagem

- Geografia: Natural Earth **v5.1.2**, `assets/maps/source/ne-10m-admin-0-countries.geojson`, SHA-256 `239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255`. Foram parseadas somente as propriedades necessárias, sem despejar ou transformar coordenadas. [Fonte primária](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson).
- Arte: **lipis/flag-icons v7.5.0**, commit `7aa5b2bdddd570ece62c812c0cb588ccdc099e2e`, licença MIT. Os originais, hashes e licença foram coletados por outro responsável em `flags-source/` e `sources-flags.json`. Esta revisão não modificou esses arquivos. [Coleção fixada](https://github.com/lipis/flag-icons/tree/7aa5b2bdddd570ece62c812c0cb588ccdc099e2e).
- Há **258 features e 258 ADM0_A3 únicos**. Não equivalem a 258 Estados soberanos. Há **245 ocorrências de ISO_A2_EH com duas letras**, correspondendo a **239 códigos distintos**. Essa contagem sintática inclui `XK`, que é extensão de uso atribuído pelo utilizador, não ISO oficialmente atribuído. [Explicação do Publications Office da UE](https://op.europa.eu/da/web/eu-vocabularies/countries-and-territories).
- Os **13 casos sem EH de duas letras** são `ESB, SOL, USG, CYN, CNM, KAS, WSB, SPI, BRT, PGA, BJN, SER, SCR`.
- As **10 divergências entre ISO_A2 e ISO_A2_EH** são `FRA -99→FR`, `NOR -99→NO`, `KOS -99→XK`, `BRI -99→BR`, `KAB -99→KZ`, `TWN CN-TW→TW`, `IOA -99→AU`, `CSI -99→AU`, `CLP -99→FR`, `ATC -99→AU`.
- Os códigos EH repetidos são `FR: FRA/CLP`, `KZ: KAZ/KAB`, `BR: BRA/BRI`, `AU: AUS/IOA/CSI/ATC`. Repetição não é autorização para apresentar todos como países independentes ou com bandeiras locais próprias.

## Contrato de seleção

`flag-overrides.json` contém exatamente `{schemaVersion: 1, entries: Record<ADM0_A3, {flagCode?, status?, note, sourceUrls, assetFile?, sourceId?, alt?}>}`. Há **37 entradas**, identificadas pelo código ADM0 da geografia, sem renomeá-las para ISO. A revisão final acrescenta `assetFile`, `sourceId` e `alt` para os três SVGs suplementares, e `alt` para explicitar a versão de SAH; `flagCode` aceita os identificadores `afghanistan-emirate`, `somaliland` e `cy-north`, além dos códigos de duas letras. O integrador deve permitir esses campos explicitamente.

A precedência é: consultar a entrada explícita; se ela indicar `unavailable` ou `not-applicable`, mostrar marcador neutro e a nota, sem voltar ao EH; se indicar `available`, usar seu `flagCode`. Apenas na ausência de entrada, usar ISO_A2_EH válido e minúsculo quando houver SVG local correspondente. Nunca inferir de SOV_A3, nome do país ou código de três letras. `ISO_A2=-99` não invalida um EH corrigido; `CN-TW` não é nome de arquivo.

- `available`: existe símbolo selecionado e arte local; pode ser nacional, territorial ou representação administrativa explicitada na nota. Não significa reconhecimento diplomático.
- `unavailable`: não há seleção gráfica adequada validada para este snapshot, mesmo que exista desenho histórico ou símbolo de uma das partes.
- `not-applicable`: esta unidade recebe marcador neutro na política do catálogo; não é uma afirmação de que nenhuma bandeira seja hasteada fisicamente na área.

**Resultado final das 258 unidades: 246 available, 0 unavailable, 12 not-applicable.** Os 246 usos selecionam **233 códigos visuais distintos**, todos com SVG local: 230 da coleção pinada e três suplementos. As 12 áreas com status not-applicable continuam presentes, selecionáveis e com dados geográficos; não são falha de cobertura do catálogo.

## Exceções de desenho e contexto

| ADM0 | Seleção | Critério e evidência |
| --- | --- | --- |
| SYR | sy, available | SVG pinado tem faixa verde, branca e preta e três estrelas vermelhas. A ONU registrou a mudança e realizou o hasteamento em 25/04/2025. [Briefing de 24/04](https://www.un.org/sg/en/content/highlight/2025-04-24.html), [cerimônia](https://webtv.un.org/en/asset/k1w/k1wk7g2zfp). |
| AFG | afghanistan-emirate, available; versão identificada | Bandeira branca das autoridades de facto, versão restabelecida em 2021. Original Commons PD, 37.065 bytes, sem redesenho de caligrafia. A tricolor da República permanece como alternativa histórica/diplomática identificada, com registro de uso em 2025. [Original e descrição](https://commons.wikimedia.org/wiki/File:Flag_of_the_Taliban.svg), [registro da embaixada](https://www.afghanembassy.au/events/commemoration-of-the-106th-anniversary-of-afghanistans-restoration-of-independence-in-canberra/), [contexto ONU de 2026](https://dppa.un.org/en/press-releases/note-to-correspondents-under-secretary-general-for-political-and-peacebuilding). |
| ATA | not-applicable | `aq.svg` é proposta gráfica azul com silhueta, não bandeira nacional única da unidade continental. O Tratado preserva posições sobre reivindicações; não fornece autorização para escolher bandeira de um reclamante. [Secretariado do Tratado](https://www.ats.aq/e/antarctictreaty.html), [estudo primário FIAV sobre propostas](https://fiav.org/wp-content/uploads/2021/06/ICV20-20-Kaye-E-.pdf). |
| SAH | eh, available; RASD identificada | O desenho da RASD aparece com nome/nota, sem alegação de consenso, soberania ou reconhecimento pelo produto. [União Africana](https://auunmission.au.int/docroot/index.php/en/member-states), [contexto ONU](https://www.un.org/dppa/decolonization/en/nsgt/western-sahara). |
| SOL | somaliland, available | SVG original Commons, 36.748 bytes, declarado domínio público, com origem/autor Governo do Somaliland e versão de 01/06/2024. Símbolo identificado, sem substituir SO ou resolver reconhecimento. [Arquivo/descrição](https://commons.wikimedia.org/wiki/File:Flag_of_Somaliland.svg), [Constituição, artigo 7](https://media.unesco.org/sites/default/files/webform/r2e002/ce893bd10051255cb75937a2d5da02daef0728fc.pdf). |
| CYN | cy-north, available | SVG Commons de 348 bytes, PD-shape na descrição e API, versão de 11/07/2021. Identificação do símbolo não equivale a reconhecimento. A especificação oficial citada no Commons não respondeu durante a consulta. [Arquivo/descrição](https://commons.wikimedia.org/wiki/File:Flag_of_the_Turkish_Republic_of_Northern_Cyprus.svg), [resolução 550](https://docs.un.org/S/RES/550). |
| KOS | xk, available | Extensão XK explícita, com nota sobre sua natureza não ISO; sem conclusão sobre reconhecimento. [UE](https://op.europa.eu/da/web/eu-vocabularies/countries-and-territories). |
| PSX, TWN | ps / tw, available | Usar a unidade geográfica e EH correspondente; não seguir SOV_A3 nem CN-TW. A nota mantém a representação distinta de fronteira/reconhecimento. [Geografia fixada](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson). |
| FRA, NOR | fr / no, available | EH corrige o campo ISO legado -99. Não inventar `fra.svg` ou `nor.svg`. [Geografia fixada](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson). |

## Territórios, bases e agregações

| ADM0 | Seleção | Natureza da representação |
| --- | --- | --- |
| NCL | fr | Bandeira nacional francesa. O SVG nc é kanak/FLNKS: uso ao lado do tricolor não equivale à adoção legal como signo identitário territorial. [Resposta ministerial de 29/04/2025](https://questions.assemblee-nationale.fr/q17/17-3732QE.htm). |
| SPM, WLF, BLM, MAF | fr | Emblema nacional francês, sem chamar brasão, logotipo ou desenho regional de bandeira local oficial. PM/WF/BL já são tricolores na coleção fixada; o override torna a política explícita. [Constituição, artigos 2 e 72-3](https://www.assemblee-nationale.fr/dyn/17/divers/texte_reference/01_constitution.html), [estatutos descritos pelo Insee](https://www.insee.fr/fr/information/7929495). |
| CLP | fr | Representação nacional francesa da ilha, sem criar bandeira territorial própria. [Ministério da Defesa francês](https://www.defense.gouv.fr/sites/default/files/cesm/BM_276_Clipperton.pdf). |
| ESB, WSB | gb | Representação explícita britânica das áreas de base soberana. Regras RAF determinam Union Flag no quartel-general/residência do comandante e administrador das bases; não usar a bandeira de Chipre por proximidade. [Administração das bases](https://www.gov.uk/government/publications/permanent-joint-operating-bases-pjobs/fd), [regras RAF](https://assets.publishing.service.gov.uk/media/65560debd03a8d001207fa68/FOI2023-06300_.pdf). |
| CSI, ATC, HMD | au | Símbolo nacional australiano indicado expressamente pelo governo para esses territórios, sem alegação de desenho local separado. [Australian Symbols](https://www.pmc.gov.au/resources/australian-symbols-booklet/state-and-territory-symbols/symbols-other-territories-australia). |
| IOA | au | Unidade agregada de Christmas/Cocos. A escolha administrativa australiana não apaga a existência de duas bandeiras insulares distintas e evita selecionar uma só ilha. [Governo da Austrália Ocidental](https://www.wa.gov.au/government/document-collections/indian-ocean-territories-regional-planning), [símbolos das ilhas](https://www.pmc.gov.au/resources/australian-symbols-booklet/state-and-territory-symbols/symbols-other-territories-australia). |
| UMI | us | Bandeira nacional dos EUA como representação explícita da agregação. `um.svg` também contém esse desenho; não representa um pavilhão independente do conjunto. [Arte fixada um](https://raw.githubusercontent.com/lipis/flag-icons/7aa5b2bdddd570ece62c812c0cb588ccdc099e2e/flags/4x3/um.svg). |
| IOT | io | Bandeira da administração BIOT, sem resolver a disputa. Em 08/10/2026 o Parlamento britânico registrava tratado de 2025 ainda sem entrada em vigor; não trocar preventivamente por MU. [Parlamento, snapshot de outubro de 2026](https://commonslibrary.parliament.uk/research-briefings/cbp-10512/). |
| SHN | sh | Bandeira de Santa Helena, conforme nome Natural Earth; não chamar de bandeira única oficial de Ascensão/Tristão. O código SH é agregado e as partes possuem símbolos distintos. [Publicação NGA com as bandeiras de Santa Helena e Ascensão](https://msi.nga.mil/api/publications/download?key=16694492%2FSFH00000%2FPub160bk.pdf&type=view), [nomenclatura britânica](https://www.gov.uk/csv-preview/6aa9384ff1f8d2a39605f801/FCDO_UK_Overseas_Territories_-_11_Sep_2026.csv). |
| USG | not-applicable | A base arrendada de Guantánamo tem jurisdição dos EUA e soberania de Cuba segundo a própria Marinha; marcador neutro evita tratar qualquer dos vínculos como bandeira nacional própria da base. [Marinha dos EUA](https://cnrse.cnic.navy.mil/Installations/NS-Guantanamo-Bay/). |
| KAB | not-applicable | Baikonur é complexo no Cazaquistão arrendado à Rússia, não país adicional. [Agência espacial cazaque](https://www.gov.kz/org/kazcosmos/activities/801?lang=ru&parentId=5). |
| CNM | not-applicable | Zona tampão, não país com bandeira nacional. Não converter símbolo operacional ONU em bandeira territorial. [UNFICYP](https://unficyp.unmissions.org/en/about-buffer-zone). |
| BRI, BRT, KAS, SPI, PGA, SCR | not-applicable | Unidades geográficas especiais do catálogo; símbolo neutro é política editorial, não decisão de soberania. BR no EH de BRI não é autorização para inventar bandeira própria. [Propriedades Natural Earth](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson). |
| BJN, SER | not-applicable | A CIJ decidiu sobre soberania entre as partes em 2012; isso não cria código ISO ou pavilhão territorial próprio. O catálogo mantém marcador neutro. [CIJ, caso 124](https://icj-cij.org/case/124). |

As escolhas francesas não estabelecem regra de substituir todo território pelo soberano: bandeiras locais legítimas continuam pelo EH quando não houver override. A Polinésia Francesa, por exemplo, possui símbolos próprios documentados por sua assembleia. [Assembleia da Polinésia Francesa](https://www.assemblee.pf/actualite/article/la-polynesie-francaise-celebrera-le-29-juin-prochain-le-34e-anniversaire-de-notr/7315).

## Verificado e limites

Verificados: contagens das propriedades das 258 unidades; chaves e campos das 37 exceções; precedência dos status no ensaio de resolução; 233 SVGs usados existentes; desenho estrutural de SY/AF/AQ/NC e distinção de PM/WF/BL; fontes primárias citadas para os casos especiais. Não houve revisão visual exaustiva da correção vexilológica de todos os 239 originais, nem QA da interface ou alteração do runtime. Existência, licença e hash de um SVG não demonstram oficialidade de uma bandeira.

O integrador deve preservar as notas e oferecer rótulo geral **país/território** (ou **unidade geográfica** para as áreas especiais). `available` sem a nota não distingue bandeira nacional usada como representação de bandeira territorial própria. `unavailable` não significa país ausente, sem identidade ou sem bandeira histórica. Nenhum desses estados indica simulação econômica ativa.

URLs e data de consulta registram o contexto observado; páginas externas podem mudar. Mudança de governo, pavilhão ou estatuto territorial requer nova decisão explícita e revisão do snapshot, sem atualização remota durante a partida.

## Suplementos coletados na revisão final

`supplemental-flags.json` registra os dois originais, URLs, artista/crédito, descrição, timestamp, SHA-1 fornecido pela API e SHA-256 local. As respostas integrais da API foram preservadas em `supplemental-flags/cyn-metadata.json` e `supplemental-flags/sol-metadata.json`. Total: **37.096 bytes de SVG**.

- `cy-north.svg`: SHA-256 `414ee6b521d39f3679ffd1321bbfde1ca4288f8dac8cb951fae38667687beafc`.
- `somaliland.svg`: SHA-256 `8457c77f4b50ed3980ac47fb355034ef8814b347d8bba8051b08b0e40a76b5d9`.

Conferidos tamanho e SHA-1 contra a API, raiz XML/SVG, ausência de script, animação, foreignObject, handlers de evento e referências externas. Os bytes originais e a caligrafia foram preservados. A licença da imagem na descrição/API é domínio público; licença editorial do texto ou dos dados estruturados da página não deve ser atribuída automaticamente ao SVG. Essa documentação refere-se às duas imagens selecionadas, sem emitir parecer geral de licenças.

A bandeira branca afegã foi coletada pelo integrador em `afghanistan-flags/afghanistan-emirate.svg`, com API integral e `sources-afghanistan-flags.json`. A versão de 31/03/2026 possui 37.065 bytes e SHA-256 `fc326ebb964d9a50e31984495d1cf94f810a8af2ecaac5615001358404a389be`. O hash e a ausência de conteúdo SVG ativo também foram conferidos nesta revisão. Ela é a seleção padrão de AFG, identificada como versão das autoridades de facto restabelecida em 2021; a tricolor pinada fica como alternativa histórica/diplomática documentada. Os três SVGs adicionais somam 74.161 bytes. Nenhuma caligrafia foi redesenhada.
