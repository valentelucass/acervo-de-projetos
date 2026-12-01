# DocVision

Processador local de fotos de comprovantes/NFAs. O fluxo corrige a perspectiva,
preserva conteúdo quando a foto já encosta na borda do documento, normaliza a
orientação, elimina anotações coloridas somente no campo autorizado de
**DOCUMENTOS ORIGINÁRIOS** e amplia em 2x por interpolação cúbica determinística.
Não usa IA para redesenhar letras.

## Uso

```powershell
.\venv\Scripts\python.exe src\main.py data\imagem.jpg data\saida.png
```

## Interface desktop

Após instalar as dependências, abra a interface com:

```powershell
.\venv\Scripts\python.exe src\gui.py
```

Ela permite selecionar uma ou várias fotos, visualizar a fila em miniaturas,
definir a pasta de saída, processar todos os arquivos e acompanhar cada etapa
nos logs. Ao fim da fila, a pasta de destino é aberta uma única vez por sessão.
A tela usa os ativos em `public/`, incluindo `logo.png`, Manrope e
`rpa_icon_5.png` (usado como ícone da janela/aplicativo), e abre maximizada para
concentrar os controles sem rolagem desnecessária.

Instale as dependências antes com:

```powershell
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

## Limites intencionais

A remoção de anotação não procura nem remove assinaturas, carimbos ou marcas no
documento inteiro. Ela funciona apenas na área em branco abaixo de “DOCUMENTOS
ORIGINÁRIOS” após a imagem estar retificada. Esse limite protege assinaturas e
demais registros válidos.

O projeto não promete criar detalhe real a partir de imagens desfocadas ou
recuperar um campo que já foi cortado na foto original. A qualidade final
depende da foto de entrada.

## Verificação

```powershell
.\venv\Scripts\python.exe -m unittest discover -s tests -v
```

As regras de arquitetura, segurança visual e critérios de aceite estão em
[`AGENTS.md`](AGENTS.md).
