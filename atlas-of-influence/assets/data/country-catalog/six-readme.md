# Auditoria pontual de moedas IBGE × SIX

Coleta local em 21/10/2026, America/Sao_Paulo. Foram usados somente os dois snapshots oficiais nesta pasta: ibge-countries.json e [SIX List One](https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml). A [página do mantenedor](https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html) classifica List One como tabela corrente de moedas e fundos.

## Integridade e método

six-list-one.xml foi preservado em bytes: 47.491 bytes, SHA-256 33139b438657d1cee116ba737807ea71d19d6de4b90f799a09c56f0cc6a1b0ff; Pblshd=2026-09-17; recuperação UTC 2026-10-22T01:49:00.252Z. A resposta contém 280 CcyNtry e 178 códigos não vazios distintos, incluindo fundos/metais/unidades especiais; esses 178 não são tratados como 178 moedas nacionais.

As 193 entidades IBGE foram comparadas pelo nome em inglês, normalizando diacríticos, caixa e espaços. Há 167 correspondências normalizadas e 26 aliases explícitos ISO alpha-3→nome de entidade SIX, preservados em six-currency-audit.json. Cada alias exige igualdade exata com CtryNm do XML; não há busca aproximada, associação por moeda global nem herança do país controlador. O alias separado SSD→SDS liga o Sudão do Sul ao código já existente no mapa. Nenhuma área externa aos 193 perfis IBGE recebe moeda por esta auditoria.

Foram excluídos registros IsFund=true da seleção de moedas do perfil. Fundos excluídos permanecem documentados em cada correspondência no relatório JSON. Compararam-se conjuntos ordenados de códigos; currency-overrides.json contém somente as 12 divergências, com schemaVersion=1 e entries indexadas pelo código ADM0. Cada entrada tem codes, sourceId=six-currencies e note. O raw IBGE e o XML continuam intactos.

## Resultado

Códigos presentes no IBGE e ausentes da List One corrente: **BGN, CUC, HRK, SLL, ZWL**. MRO não aparece neste snapshot IBGE: MRT já informa MRU. A auditoria não consultou List Three nem atribuiu datas de retirada.

| País/código ADM0 | Códigos IBGE | Moedas na List One, sem fundos |
| --- | --- | --- |
| BGR | BGN | EUR |
| CAF | XOF | XAF |
| COG | XOF | XAF |
| CMR | XOF | XAF |
| CUB | CUC, CUP | CUP |
| GAB | XOF | XAF |
| GNQ | XOF | XAF |
| HRV | HRK | EUR |
| SLE | SLL | SLE |
| TCD | XOF | XAF |
| VEN | VES | VED, VES |
| ZWE | ZWL | ZWG |

O caso XOF→XAF não é resolvido apenas descartando códigos inativos: XOF e XAF são ambos correntes, mas estão associados a entidades diferentes. Por isso CAF, COG, CMR, GAB, GNQ e TCD têm overrides explícitos. VEN acrescenta VED junto de VES porque ambos constam na entidade exata da tabela SIX; isso descreve códigos classificados pela tabela, sem afirmar regime econômico, conversibilidade ou uso cotidiano.

## Limites e licença

List One classifica códigos correntes; não comprova todo curso legal ou uso de fato, nem taxas de câmbio. Publicação da tabela, coleta e anos estatísticos não são intercambiáveis. Não foram coletados população/PIB ou inventados anos de área.

SIX fornece acesso gratuito, mas os termos gerais reservam direitos e a licença específica do XML para redistribuição não foi confirmada. Ver license-six.md. O XML permanece insumo local de autoria/auditoria; o preparador não deve copiá-lo como payload de runtime. Os arquivos derivados não representam autorização para redistribuição comercial do raw.
