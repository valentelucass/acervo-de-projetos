# Host desktop e bridge local

O host C++ abre a distribuição React/PixiJS em uma janela WebView2. O backend C++
continua sendo a única autoridade sobre simulação e decisões dos países. Não há
servidor HTTP, Node ou Vite em execução na partida.

## Conteúdo da aplicação

O WebView2 mapeia `https://atlas.local/` para `frontend/dist`. Para empacotamento,
o host prefere uma pasta `frontend/` ao lado do executável; durante desenvolvimento,
usa o caminho definido por `ATLAS_FRONTEND_DIST` na compilação. A distribuição deve
conter `index.html`, os bundles e uma política CSP. Assets usam o mesmo host local.

Navegação para outras origens, navegação de frames externos e novas janelas são
bloqueadas. O host também verifica a origem antes de aceitar comandos. A segurança
do navegador não é desabilitada. DevTools ficam desligadas no host de distribuição.

## Contrato

`window.atlas_command({apiVersion: 1, command: 'get_snapshot'})` retorna uma Promise
com `{ok: true, snapshot: ...}` ou `{ok: false, error: '...'}`. O contrato completo
fica em `shared/contracts/bridge.schema.json`.

Comandos aceitos: `get_snapshot`, `advance_month`, `save`, `load`. Campos extras e
versões desconhecidas são recusados. O transporte aceita exatamente um argumento,
limita o payload a 64 KiB e limita a profundidade de JSON. Caminhos de arquivos,
código JavaScript e comandos de shell não fazem parte da API.

`seed`, `month` e `population` são strings decimais, preservando `uint64_t` além do
limite de inteiros exatos do JavaScript. O estado inicial e todos os números da
fundação são sintéticos, identificados por `synthetic: true`.

## Arquivos locais

O único slot da fundação fica em
`%LOCALAPPDATA%/atlas-of-influence/saves/autosave.sqlite`. O cache do navegador fica
em `%LOCALAPPDATA%/atlas-of-influence/webview`. Ler snapshots não cria banco; carregar
um save ausente retorna erro sem redefinir o mundo. Salvar/carregar usa o adaptador
SQLite, mantendo o domínio livre de acesso a disco.

## Verificações

`atlas_bridge_tests` cobre whitelist, versão, limites de payload, preservação de
estado após erros, saves temporários e inteiros maiores que `Number.MAX_SAFE_INTEGER`.
Os testes nunca usam o slot pessoal.

`atlas_desktop.exe --smoke` valida presença da distribuição, criação de janela,
carregamento do documento local e retorno de um comando pela Promise JS/C++/JS. Encerra
automaticamente ou falha após 15 segundos; save/load ficam desabilitados nesse modo.
Esse smoke não substitui QA visual da interface React/PixiJS nem mede FPS/memória.

O host Windows requer Microsoft Edge WebView2 Runtime. Um erro de criação é
reportado explicitamente; não existe fallback silencioso para uma simulação em JS.
