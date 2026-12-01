# Guia de contribuição — DocVision

## Objetivo do produto

O projeto processa fotos de comprovantes para entregar uma imagem bem enquadrada,
retificada e legível. A melhoria de resolução é auxiliar: não se deve prometer
recuperação de detalhes que não existem na foto original.

Além do recorte do documento, o único conteúdo que pode ser removido é uma
anotação manuscrita colorida dentro do campo em branco **DOCUMENTOS
ORIGINÁRIOS**, logo abaixo do respectivo título. Assinaturas, carimbos e
anotações em qualquer outro local são conteúdo do documento e devem ser
preservados.

## Regras invioláveis

- Nunca aplique remoção de cor, máscara ou inpainting à imagem toda.
- A remoção deve ocorrer como última etapa, após correção de perspectiva, corte
  de borda, normalização de orientação e realce; nitidez posterior não pode
  reintroduzir o halo da tinta removida.
- Defina a área autorizada por coordenadas normalizadas (`0..1`) no documento
  já orientado; não use pixels fixos ou coordenadas da foto bruta.
- Detecte tinta manuscrita pela saturação, para abranger azul, vermelho e outras
  cores. Não remova texto/linhas pretas impressos.
- Posição e cor não bastam para autorizar remoção. Antes do inpainting, valide
  que existe uma anotação confiável; assinatura, linha longa isolada ou dúvida
  devem fazer a etapa devolver a imagem sem alterações.
- Fora da área autorizada, os pixels de saída devem ser idênticos aos pixels de
  entrada daquela etapa. Esse comportamento precisa continuar coberto por teste.
- Preserve o perfil padrão em cores. P&B e variações agressivas são apenas
  experimentos explícitos.
- Não aumente a área de remoção, nem habilite remoção global, sem exemplos
  representativos e aprovação visual explícita.

## Arquitetura e responsabilidades

- `src/main.py`: interface de linha de comando, logs e códigos de saída.
- `src/core/pipeline.py`: somente orquestra as etapas, sem heurísticas visuais.
- `src/core/transformer.py`: detecção, perspectiva, bordas e orientação.
- `src/core/mark_remover.py`: máscara e reconstrução exclusivamente da região
  autorizada.
- `src/core/faithful_upscaler.py`: ampliação cúbica determinística usada em
  produção. Ela não infere detalhes nem redesenha letras.
- O fluxo padrão pode corrigir iluminação para reduzir sombras, mas deve usar
  `gamma=1`, sem máscara de nitidez e com contraste local baixo; nunca troque
  esse perfil por super-resolução ou nitidez agressiva sem validação visual.
- `src/core/super_resolution.py` e `src/core/enhancer.py`: experimentos de
  super-resolução e realce; não devem ser habilitados no fluxo padrão sem
  validação visual de fidelidade em documentos reais.
- `src/utils/file_handler.py`: leitura e gravação de imagens.
- `src/gui.py`: bootstrap da interface PySide6 (Fusion e fonte Manrope).
- `src/ui/`: componentes e janela; processamento pesado deve sempre rodar em
  `QThread`, nunca na thread da interface.
- `src/experiments/`: ferramentas de avaliação; não são fonte de comportamento
  de produção.

## Como alterar com segurança

1. Mantenha funções pequenas, tipadas e com docstrings em português.
2. Valide entradas públicas e não mutile o array recebido.
3. Para mudanças de processamento visual, adicione ou atualize teste sintético
   e execute-o; compare também uma imagem real em `data/`.
4. Não sobrescreva os artefatos de referência em `data/` sem pedido explícito.
   Resultados temporários devem ir para um diretório de teste ignorável ou ser
   removidos ao fim.
5. Antes de concluir, execute os testes e o comando CLI sobre uma imagem de
   exemplo, verificando que o arquivo de saída foi criado.

## Versionamento e dados locais

- Nunca versione comprovantes de entrada, resultados processados, logs ou
  imagens de diagnóstico. `data/` e `output/` devem permanecer locais.
- `models/` e `src/experiments/` são pesquisa local da antiga super-resolução e
  não pertencem ao produto atual nem ao repositório de produção.
- Versione somente ativos visuais usados: logo, Manrope com sua licença e
  `public/rpa-icons/rpa_icon_5.png`.

## Interface desktop

- Use os ativos de `public/`: `logo.png`, `fonts/Manrope-Variable.ttf` e
  `rpa-icons/rpa_icon_5.png` para esta aplicação.
- Siga os tokens em `public/identidade_visual.md`: fundo claro, cards brancos,
  azul `#21478A` e componentes discretos. A interface pode ser simples; não
  replique controles de RPA que não pertencem ao produto.
- A tela deve oferecer seleção de imagem, pasta de saída, abertura da pasta e
  logs de todas as etapas, incluindo erros.
- A seleção deve aceitar múltiplas fotos. Mostre uma fila compacta com
  miniaturas e o status de cada item; a execução deve continuar quando apenas
  um arquivo falhar.
- Ao concluir uma fila, abra a pasta de saída somente se ela ainda não tiver
  sido aberta pela aplicação naquela sessão e registre essa decisão no log.

## Critérios de aceite visuais

- Laterais/fundo da foto são removidos quando há contorno confiável; se não
  houver, a imagem original é preservada em vez de um corte arriscado.
- A anotação colorida no campo autorizado desaparece sem danificar suas bordas
  ou a tabela ao redor; a região padrão é `x=0,50..0,995` e
  `y=0,750..0,940` no documento normalizado.
- Assinaturas e anotações coloridas fora desse campo permanecem visíveis.
- Não introduza halos, texto artificial ou uma alegação de "melhor resolução".
- A foto de entrada é o limite da informação disponível. Não prometa recuperar
  campos que já estejam cortados, desfocados ou fora do enquadramento original.
