# Origem e publicação dos sons

Conferido em 22/10/2026. Quatro cópias públicas HQ MP3 do Freesound, **1.760.329 bytes** no total. Arquivos publicados sem transformação; não são os masters WAV originais. Cada página primária declara **CC0 1.0**; autoria e crédito opcional permanecem em `frontend/public/audio/provenance.json`. Não há indicação de gravação gerada por IA nas fontes consultadas.

| Arquivo | Autoria / página primária | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| gull-harbour-henner1964.mp3 | [henner1964 — Seagull](https://freesound.org/people/henner1964/sounds/699979/) | 336222 | c049d03b1b48ad21ac7ecdc9a70fea54e60534efece82685f30e5df9ada64b27 |
| gull-overhead-alienxxx.mp3 | [AlienXXX — Seagull](https://freesound.org/people/AlienXXX/sounds/798340/) | 299194 | fa88dd19e69712da746d686b9cb6d2c25e1cbc31348a62612dc2db8ef1f81471 |
| forest-magnesus.mp3 | [Magnesus — Forest birds](https://freesound.org/people/Magnesus/sounds/723913/) | 637824 | 9aebcb869cf37040c4588fc05d72bed197951aaa1beacb6874b379c69e379dbb |
| forest-shelbyshark.mp3 | [shelbyshark — ForestBirds](https://freesound.org/people/shelbyshark/sounds/505195/) | 487089 | da0831e412ae3b319fbcad2e4311b074778af8e3f3d1cc2961c998113601fda6 |

URLs diretas, metadados, licença, duração declarada na fonte e hash em `provenance.json`; as durações podem conter padding do codec. [Texto da CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). HTML de aquisição e relatório da pesquisa preservados em `work/audio-assets` do chat de ambiência, sem dependência em runtime.

henner1964 identifica porto alemão; AlienXXX, sobrevoo em jardim no Reino Unido e redução de ruído pelo autor; Magnesus, floresta polonesa. As gravações são ilustração sonora natural, sem fidelidade de espécies/localização prometida para cada lugar do mapa. Candidata speakingmusic/586831 excluída por dúvida de origem registrada na própria página. Candidata de terceiros no OpenGameArt excluída por cadeia de permissão menos clara.

Vento, ondulação de mar, rebentação e folhagem são **síntese procedural original**, não gravações. Ruído filtrado seeded, envelopes lentos e variação espacial no próprio Web Audio; nenhum modelo, serviço, geração remota ou biblioteca de DSP externa durante a partida. Não há pássaros sintetizados por bipes.

## Proposta de manifesto para Central

Não alteramos o manifesto global. O fragmento pronto está em `docs/audio/manifest-entries.json`: quatro gravações com fonte em `assets/audio/` e `deployedPath` em `frontend/public/audio/`, mais uma entrada para o JSON de proveniência. As duas cópias de cada arquivo são byte-idênticas, conferidas pelo teste de assets. São cópias públicas de entrega, não masters. Preservar texto/link de crédito nas referências do jogo; CC0 não exige crédito, mas o registro de origem deve continuar verificável.

Registrar separadamente as quatro camadas procedurais como código autoral, não assets de terceiros ou gravações. O teste `assets.test.ts` e o builder verificam hashes/bytes dos MP3. Central incorporou as cinco entradas no manifesto global e os créditos em THIRD-PARTY-NOTICES; nova execução do verificador confirmou **736 arquivos, 317 entradas verificadas e 274 cópias**, incluindo estes sons e a proveniência.

`provenance.json`: 5.423 bytes, SHA-256 `2466a9ab723632cb3cd57e190fdf530b0528b4b0dbe23f8f2ebf93b050f57ec1`. As duas cópias têm o mesmo hash.
