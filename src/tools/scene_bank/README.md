# Extrator local de tomadas

Passe uma URL individual do YouTube ou um arquivo local. A CLI obtém a origem,
detecta mudanças visuais e salva **um JPG representativo por tomada e uma sequência
com capturas a cada segundo**, incluindo o primeiro e o último quadro de cada tomada.
Um visualizador HTML permite comparar e reproduzir as amostras. Não usa API de IA
nem envia imagens para análise. Os dois prompts mestres
do repositório são independentes desta ferramenta.

## Usar neste Windows

O ambiente preparado para este repositório fica em `temp/venv-scene-bank/`.
Na raiz do repositório, esta chamada direta dispensa a configuração do PATH:

```powershell
& "./temp/venv-scene-bank/Scripts/python.exe" "./src/tools/extrair_cenas.py" "https://www.youtube.com/watch?v=ID_DO_VIDEO"
```

Copie apenas o conteúdo do bloco. A URL deve ficar entre aspas, sem marcação
de link Markdown (`[texto](url)`); o nome do script é `extrair_cenas.py`, sem
barra antes do sublinhado.

Para usar o comando curto `python`, adicione o ambiente ao PATH **desta sessão**:

```powershell
$env:Path = (Join-Path $PWD "temp/venv-scene-bank/Scripts") + ";" + $env:Path
python src/tools/extrair_cenas.py --doctor
python src/tools/extrair_cenas.py "https://www.youtube.com/watch?v=ID_DO_VIDEO"
python src/tools/extrair_cenas.py "C:\Videos\meu documentário.mp4"
```

Substitua `ID_DO_VIDEO` pelo ID real. O comando por URL baixa o vídeo inteiro,
mesmo que o link contenha `t=`, `start=`, `end=` ou referência a playlist.
Também aceita `youtu.be`, `/shorts/`, `/live/` e `/embed/`. Playlists e canais
sem um vídeo individual são rejeitados. Uma transmissão ainda em andamento,
agendada ou em processamento após a transmissão é recusada.

Não é necessário modificar a política de execução de scripts do PowerShell.
FFmpeg e ffprobe são procurados primeiro em `temp/scene-bank-runtime/bin/`, depois
ao lado do Python e no PATH. Deno é instalado dentro do ambiente virtual.
Nada é procurado em perfis de navegador ou na instalação do Dark Planner.

## Instalar em outro ambiente

Use Python **3.11–3.13**; a instalação e os testes deste projeto usam **3.12.14**.
O lock contém dependências diretas e transitivas com versões exatas e hashes.
Não é necessário instalar bibliotecas globalmente.

Windows, com Python disponível pelo launcher `py`:

```powershell
py -3.12 -m venv temp/venv-scene-bank
.\temp\venv-scene-bank\Scripts\python.exe -m pip install --require-hashes -r src/tools/scene_bank/requirements.txt
$env:Path = "$PWD\temp\venv-scene-bank\Scripts;$env:Path"
```

Se o launcher não estiver disponível, use o caminho do Python 3.12 instalado
no primeiro comando. Um alias da Microsoft Store chamado `python` não é uma
instalação funcional. Neste workspace foi usado o Python portátil gerenciado
pelo [uv](https://docs.astral.sh/uv/concepts/python-versions/), sem registro de
Python no sistema; seu runtime está em `temp/scene-bank-runtime/python/`.
Mantenha essa pasta junto ao ambiente existente. Ambientes virtuais não são
portáteis: ao mover o repositório, recrie o ambiente.

FFmpeg/ffprobe precisam ser executáveis reais. A preparação usada aqui foi o
build Windows x64 **FFmpeg 9.0.1 essentials**, de um distribuidor indicado na
[página oficial do FFmpeg](https://www.ffmpeg.org/download.html). Para reproduzir
essa instalação portátil, na raiz de uma cópia nova:

```powershell
New-Item -ItemType Directory -Force temp/scene-bank-runtime/bin | Out-Null
Invoke-WebRequest "https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.0.1-essentials_build.zip" -OutFile temp/scene-bank-runtime/ffmpeg.zip
$sceneHash = (Get-FileHash temp/scene-bank-runtime/ffmpeg.zip -Algorithm SHA256).Hash
if ($sceneHash -ne "fec81ae03971d9dd4be3ebe02e263bd2ec1d789483f931bdba5f5715e65da2e9") { throw "Hash do FFmpeg divergente" }
Expand-Archive temp/scene-bank-runtime/ffmpeg.zip temp/scene-bank-runtime/ffmpeg-package
Copy-Item temp/scene-bank-runtime/ffmpeg-package/ffmpeg-9.0.1-essentials_build/bin/ffmpeg.exe temp/scene-bank-runtime/bin/
Copy-Item temp/scene-bank-runtime/ffmpeg-package/ffmpeg-9.0.1-essentials_build/bin/ffprobe.exe temp/scene-bank-runtime/bin/
python src/tools/extrair_cenas.py --doctor
```

Em Linux/macOS, use o FFmpeg/ffprobe do gerenciador de pacotes do sistema
(`sudo apt install ffmpeg` em Debian/Ubuntu; `brew install ffmpeg` com Homebrew)
e prepare somente os pacotes Python no ambiente virtual:

```sh
python3.12 -m venv temp/venv-scene-bank
. temp/venv-scene-bank/bin/activate
python -m pip install --require-hashes -r src/tools/scene_bank/requirements.txt
python src/tools/extrair_cenas.py --doctor
```

Os comandos dessas outras plataformas estão documentados; a execução foi
validada em Windows x64. Não instale o pacote Python chamado `ffmpeg` como
substituto dos executáveis.

## Opções e sensibilidade

```powershell
python src/tools/extrair_cenas.py "video.mp4" --output dist/banco_cenas --threshold 3.0 --min-scene-len 0.3
python src/tools/extrair_cenas.py "video.mp4" --max-width 1280 --no-contact-sheets
python src/tools/extrair_cenas.py "video.mp4" --sample-interval 0.25
python src/tools/extrair_cenas.py "video.mp4" --no-timeline
python src/tools/extrair_cenas.py --help
```

| Opção | Comportamento |
|---|---|
| `--output` | Pasta base; padrão `dist/banco_cenas/`. |
| `--threshold` | Razão do detector adaptativo; padrão 3.0. Menor aumenta a sensibilidade e pode criar falsos cortes. Maior pode perder cortes. |
| `--min-scene-len` | Mínimo entre cortes em segundos, padrão 0.3. Arredondado para cima para quadros inteiros; pode agrupar tomadas mais curtas. A última tomada pode ser menor. |
| `--max-width` | Largura máxima do JPG, padrão 1920; preserva a proporção, sem ampliar. |
| `--no-contact-sheets` | Não gerar folhas de contato. |
| `--sample-interval` | Intervalo entre capturas, padrão 1 s. Use `0.25` para quatro capturas por segundo. Inclui as bordas das tomadas; não duplica o mesmo quadro dentro da sequência. |
| `--no-timeline` | Desativar sequências e visualizador, mantendo só a imagem representativa por tomada. Não combinar com `--sample-interval`. |
| `--doctor` | Verificar imports, versões, executáveis e runtime JavaScript; não testar acesso ao YouTube. |

Sem entrada em terminal interativo, há uma única pergunta. Sem entrada em
execução não interativa, imprime ajuda e retorna 2, sem aguardar.

## Saídas e análise posterior

Cada execução usa uma pasta nova, por exemplo:

```text
dist/banco_cenas/
  _cache/youtube-ID/                  # vídeo baixado e source.json
  titulo-legivel-do-video-ID/AAAAMMDDTHHMMSS.../
    frames/cena_00001.jpg             # imagem representativa por tomada
    sequencias/cena_00001/            # quadros por segundo + bordas da tomada
      quadro_00000000.jpg
    visualizador.html                # comparação, reprodução de amostras e vídeo original
    sequencia.csv                    # tomada, quadro, PTS e arquivo de cada amostra
    manifest.json
    cenas.csv
    catalogo.md
    contatos/contato_001.jpg           # até 16 tomadas por página
    ANALISAR.md
    processamento.log
```

Arquivos locais usam uma pasta com nome sanitizado e hash do caminho absoluto.
Vídeos do YouTube usam o título confirmado, sanitizado, seguido pelo ID imutável.
Durante o primeiro download a pasta pode começar como `youtube-ID`; ao concluir,
ela recebe o nome legível. O cache técnico continua sob `_cache/youtube-ID/`.
O manifesto também guarda SHA-256 integral, tamanho, modificação e caminho da
origem. Arquivos locais são lidos sem alteração. O vídeo baixado é preservado
no cache; seu hash é conferido antes da reutilização. Um cache íntegro permite
repetir a extração sem rede, inclusive com outro limiar. Falha no download
mantém tentativas incompletas identificadas, sem substituir cache anterior.

Os links dos índices são relativos. Mover a pasta da execução preserva a
navegação das imagens; mover também a pasta base mantém as referências ao
cache. Se a origem local estiver fora da pasta movida, seu caminho poderá
precisar ser relocalizado pelo fingerprint. Os resultados anteriores nunca
são misturados com a nova execução.

O banco mantém no máximo **cinco bibliotecas de vídeo**. Depois de uma nova
extração completa, se entrar a sexta, a biblioteca com a execução mais antiga e
o cache daquele vídeo são removidos. Cada biblioteca pode conter várias execuções
do mesmo vídeo; elas contam como uma só. `_cache/`, `_exemplos/` e `demonstracao/`
não entram no limite. Uma extração parcial ou falha não apaga nenhuma biblioteca.

Abra `catalogo.md` ou peça ao Codex: **“Leia o ANALISAR.md desta execução e
analise as tomadas.”** Essa etapa é posterior e depende da inspeção efetiva
das imagens. O extrator não preenche descrições visuais nem chama modelos.

Para acompanhar a animação, abra **`visualizador.html`** no navegador. Escolha
a tomada, clique nas miniaturas ou avance quadro a quadro; a reprodução respeita
os intervalos entre os PTS das amostras e permite 0,5×, 1× e 2×. Não exige servidor
nem conexão. O painel do vídeo original permite conferir o trecho contínuo quando
o navegador suporta o formato; também aceita selecionar manualmente a origem local.
Buscas e o ponto de parada do vídeo dependem da precisão do navegador.

As capturas seguem uma grade global em 0, 1, 2… segundos (ou o intervalo escolhido).
Para cada instante, salva o quadro que estava sendo exibido, identificado pelo PTS
real, sem interpolação. Por isso um pedido em 1 s pode corresponder, por exemplo,
ao quadro em 0,968 s num vídeo de 29,97 fps. Primeiro e último quadros de cada tomada
são acrescentados, inclusive quando ela dura menos de um segundo. Esses quadros
não passam pela escolha de nitidez: preto, transições e borrões também são evidência
da sequência. Os arquivos ficam separados das imagens representativas em `frames/`.

Um segundo é útil para visão geral; 0,25 s ajuda a examinar mudanças mais rápidas.
Nenhuma amostragem esparsa registra tudo que ocorre entre quadros. Para julgar
suavidade, aceleração ou deformações breves, confira o vídeo original. Não há
classificação automática de zoom, câmera ou objetos: isso exige inspeção.
Mais capturas aumentam tempo e disco: uma hora tem aproximadamente 3.600 amostras
a 1 s ou 14.400 a 0,25 s, além das bordas das tomadas e das imagens representativas.

O `.gitignore` ignora apenas o banco padrão, runtimes, ambiente virtual e
caches Python desta ferramenta. Se escolher outra pasta dentro do repositório
com `--output`, inclua essa pasta no seu `.gitignore` antes de versionar.

## Tempos, qualidade e limitações

- Sem corte, o vídeo inteiro vira uma tomada, com sua sequência temporal.
  A → B → A mantém três registros. Não há deduplicação global.
- PySceneDetect 0.7.1/AdaptiveDetector e OpenCV 4.12.0 processam todos os
  quadros. A detecção reduz a largura para até 640; a exportação usa a origem.
  Há três leituras sequenciais (verificação, detecção, exportação), com poucos
  frames em memória e oito bytes por timestamp.
- Intervalos: início inclusivo, fim exclusivo, índices desde zero. Segundos
  usam PTS medidos relativos ao primeiro quadro; o PTS inicial original fica
  no manifesto. O fim final inclui um período CFR após o último quadro.
  Timecodes arredondam para milissegundos. Não presume 30 fps.
- Todos os PTS são verificados contra a cadência racional: tolerância de dois
  ticks, limitada a 1/10 de quadro, mínimo 1 µs. VFR, lacunas, truncamento e
  divergências entre backends impedem sucesso integral. Não altera velocidade
  nem converte fps automaticamente. HDR, pixels não quadrados, rotação em
  metadados e dimensões variáveis também são recusados nesta versão.
- Mantém o frame central quando legível. Avalia até cinco candidatos internos
  (25%, 37,5%, 50%, 62,5%, 75%) por luminância, contraste e variância do
  Laplaciano. Nitidez é uma heurística; baixo contraste pode ser transição ou
  conteúdo uniforme. Grava o escolhido em `frames/`. Tomadas realmente escuras ou
  desfocadas permanecem com alertas, sem usar imagens da vizinha.
- Flashes, movimentos bruscos, legendas, fades, dissolvências e cortes nos
  primeiros/últimos dois quadros podem produzir erros. Confira a origem.
  Um print não comprova movimento, som ou função narrativa.
- Download prefere AVC/MP4 até 1080p, com fallback limitado a 1080p, mantendo
  áudio quando disponível. Não lê cookies/credenciais nem baixa componentes
  JavaScript durante a extração. Acesso restrito continua sujeito ao YouTube.

## Erros e atualização

Código 0 exige todos os JPGs e índices esperados. Falha operacional ou resultado
parcial retorna 1; erro de uso retorna 2; Ctrl+C retorna 130. O manifesto usa
`completo`, `parcial`, `cancelado` ou `falhou`; durante o trabalho aparece
`em_andamento`. Resultados parciais ficam preservados e não são anunciados como
completos. Detalhes ficam em `processamento.log`, sem URLs temporárias assinadas.
Uma falha de escrita pode impedir a própria atualização do log/manifesto.

| Problema | Ação |
|---|---|
| `python` abre a Store ou não é encontrado | Ative o ambiente preparado ou use seu `python.exe` pelo caminho completo. |
| Import ausente/inválido | Instale `requirements.txt` no mesmo Python mostrado pelo doctor. |
| FFmpeg/ffprobe ausente | Instale os executáveis acima ou coloque-os no PATH; confira `--doctor`. |
| EJS/JavaScript ausente ou incompatível | Reinstale o lock; ele inclui Deno e a versão EJS exigida pelo yt-dlp. |
| URL indisponível/restrita | Consulte o motivo apresentado ou processe uma cópia local disponível. |
| VFR ou timestamps inconsistentes | Esta versão não suporta essa origem; não apresenta índices aproximados como exatos. |
| Escrita negada | Use `--output` apontando para uma pasta gravável e confira espaço em disco. |

Não há atualização automática. Para atualizar manualmente o downloader neste
ambiente isolado, mantendo seu EJS correspondente:

```powershell
python -m pip install --upgrade "yt-dlp[default]" deno
python src/tools/extrair_cenas.py --doctor
```

Isso altera as versões locais do lock: para tornar a atualização reproduzível,
atualize as versões em `requirements.in`, regenere `requirements.txt` com
`uv pip compile --universal --generate-hashes` e execute os testes. Reinstalar
o lock restaura o conjunto fixado. Não avance PySceneDetect para 0.8 sem revisar
as interfaces. O projeto segue a recomendação de limitar a próxima mudança
incompatível da [API oficial](https://www.scenedetect.com/docs/latest/api.html).

Referências consultadas: [detector adaptativo](https://www.scenedetect.com/docs/latest/api/detectors.html),
[detecção e exportação](https://www.scenedetect.com/docs/latest/api/scene_manager.html),
[instalação e integração do yt-dlp](https://github.com/yt-dlp/yt-dlp),
[requisitos de JavaScript/EJS](https://github.com/yt-dlp/yt-dlp/wiki/EJS).

## Testar

```powershell
python -m unittest discover -s src/tools/scene_bank/tests -v
```

A suíte executa a CLI em vídeos sintéticos: planos contínuos de 6/20 s, três
planos de 2 s, A → B → A, movimento, extremos, fps fracionário, VFR/truncamento,
seleção, índices e isolamento. Falhas e download/cache usam mocks; a detecção
decodifica vídeos reais.

Em 14/09/2026, também foi validada a execução completa por URL com o vídeo
`GtUfbKNR_vA`, fornecido pelo usuário: download, conferência dos 114.565 quadros,
detecção de 943 tomadas, exportação de 943 JPGs e 59 folhas de contato, com
status `completo`. Esse teste confirma o funcionamento para esse vídeo e
ambiente; outros links continuam sujeitos à disponibilidade e ao acesso do YouTube.

Em 21/09/2026, a versão 1.1 passou em 30 testes, incluindo sequências por segundo,
intervalo de 0,25 s, bordas de tomadas curtas, PTS fracionários, desativação da
sequência e falhas de escrita sem sucesso indevido. O visualizador foi conferido
em Chrome headless: imagens, troca de tomada, navegação, controle de posição e
reprodução temporizada das amostras. Não houve nova extração do vídeo de Yungay:
a cópia local e os resultados antigos estavam ausentes. Há uma demonstração
sintética em [dist/banco_cenas](../../../dist/banco_cenas/README.md).
