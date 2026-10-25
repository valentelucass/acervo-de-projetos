"""Compila anotações visuais manuais; não identifica conteúdo das imagens."""
import csv
import hashlib
import json
import math
import statistics
from collections import Counter, defaultdict
from pathlib import Path

BASE = Path(__file__).resolve().parents[3]
RUN = BASE / 'dist/banco_cenas/youtube-GtUfbKNR_vA/20260914T195357.599028Z-129a89b7'
WORK = Path(__file__).parent
manifest = json.loads((RUN / 'manifest.json').read_text(encoding='utf-8'))
with (WORK / 'observacoes.tsv').open(encoding='utf-8', newline='') as stream:
    observations = list(csv.DictReader(stream, delimiter='|'))
assert len(observations) == len(manifest['scenes']) == 943
assert [int(r['id']) for r in observations] == list(range(1, 944))
assert all(None not in r and all(r.values()) for r in observations)

families_raw = [
 ('V01','territorio','Território e relação de escala',[1,7,257,547,754,939],
  'Localizar a área, comparar ocupação e relevo ou devolver escala a um detalhe.',
  'Compor primeiro plano identificável, área principal no plano intermediário e horizonte legível. Quando houver vale, preservar suas laterais e o caminho visual entre a base e o fundo. A cidade deve ocupar posição e proporção sustentadas pela pesquisa.',
  'Vista fixa para observação ou deslocamento curto que revele uma relação espacial; escolher apenas um. Não acrescentar destruição a terreno estável.',
  'Fixar orientação, perfil do relevo, curso d’água, ocupação, clima e estado da vegetação. Trocar o local exige nova pesquisa, não apenas novo nome.'),
 ('V02','gelo','Montanha, neve e gelo',[3,104,349,785,838,943],
  'Apresentar massa, estrutura ou detalhe do ambiente que participa da explicação.',
  'Escolher entre cume completo, parede glacial ou fissura próxima. Separar branco da neve, translucidez azul do gelo e rocha escura. A posição da fissura deve estar clara antes de qualquer desenvolvimento da ação.',
  'Plano fixo ou aproximação curta para textura. Fratura e deslocamento só entram se o roteiro e o mecanismo pesquisado os sustentarem; não criar derretimento automático.',
  'Manter forma do cume, contatos gelo–rocha, direção das fendas e estado de cobertura. O equivalente em outro episódio pode ser água, estrutura ou solo; não transportar neve sem pertinência.'),
 ('V03','agua_cultivo','Paisagem produtiva e água no território',[27,40,285,438,612,935],
  'Relacionar água, ocupação, produção e caminho pelo terreno.',
  'Usar canal, rio ou limites de parcelas como linhas de leitura. Mostrar margens, cultivos e relevo em planos distintos. Escolher material e vegetação do lugar pesquisado.',
  'Observar o curso d’água de ponto fixo ou acompanhar um trecho curto sem alterar sua direção. Para campo estável, movimento ambiental discreto pode bastar.',
  'Fixar margens, montante e jusante, posição das parcelas e estágio do cultivo. A direção do fluxo precisa de fonte própria.'),
 ('V04','agua','Água, canais e escoamento',[303,449,464,509,511,895],
  'Tornar legíveis superfície, confinamento e relação da água com margens e obstáculos.',
  'Escolher a escala pelo assunto: detalhe de superfície, canal entre pedras ou rio no cânion. Tornar visível ao menos uma referência estável de margem, profundidade relativa ou obstáculo.',
  'Manter câmera fixa enquanto a água passa ou acompanhar trecho limitado. Definir direção e comportamento pela física pesquisada, sem deduzir velocidade do quadro de referência.',
  'Preservar leito, margens, nível, aspecto da água e obstáculos. Não substituir lama espessa por água transparente para intensificar o efeito.'),
 ('V05','arquitetura','Ruas, fachadas e espaços construídos',[5,58,232,327,475,567],
  'Dar forma concreta ao lugar e preparar acesso, percurso ou comparação de estado.',
  'Escolher fachada frontal ou rua em perspectiva. Tornar legíveis pavimento, esquadrias, cobertura e esquina ou ponto de fuga. Pessoas pequenas podem fornecer escala sem dominar a cena.',
  'Plano fixo ou deslocamento pela rua com início e término definidos. Se houver pessoas, limitar a uma ação principal e preservar a circulação.',
  'Fixar número de torres, portas e janelas relevantes, proporções, materiais, escrita e danos. Pesquisar arquitetura da época.'),
 ('V06','interior','Interiores e objetos em contexto',[94,255,286,473,501,615],
  'Construir ambiente por relações entre espaço, luz e objetos de uso.',
  'Organizar mesa, cama, altar ou bancada como assunto, mantendo uma fonte de luz reconhecível e limites do cômodo. Escolher poucos objetos pertinentes e profundidade coerente.',
  'Vista fixa ou mudança de enquadramento curta. Se houver manipulação, mãos e objeto começam em contato compatível com a tarefa.',
  'Fixar planta do cômodo, posição de janela, portas, móveis e objetos; preservar o estado entre tomadas.'),
 ('V07','cotidiano','Pessoas em atividade e grupos',[63,76,268,415,608,805,842],
  'Mostrar atividade coletiva, trabalho, aprendizado, encontro ou ocupação do espaço.',
  'Escolher um grupo principal com gesto legível e fundo contextual. Usar roupa, utensílio e posição corporal específicos. Em grandes grupos, hierarquizar primeiro plano e fundo sem exigir dezenas de ações independentes.',
  'Dirigir uma tarefa principal: jogar, organizar, examinar, caminhar ou reunir-se, conforme o roteiro. Câmera fixa ou acompanhamento curto compatível com a tarefa.',
  'Definir figurinos e objetos recorrentes; manter posições relativas e caminho livre. Grupo genérico não recebe biografia factual inventada.'),
 ('V08','pessoa','Retrato, gesto e reação corporal',[198,436,441,587,621,901,911],
  'Aproximar uma reação visível ou uma pessoa em relação ao contexto.',
  'Escolher rosto, busto, corpo ou gesto. Definir direção do olhar e espaço para ela, com fundo simplificado. Luz e textura devem conservar aparência humana plausível.',
  'Gesto simples e delimitado ou permanência no instante para fotografia. Respiração e olhar podem ser propostas quando pertinentes; não inventar fala ou sincronização labial.',
  'Fixar identidade visual quando reaparecer, roupa, cabelo, acessórios e marcas de sujeira. Não atribuir pensamentos, falas ou nomes a uma figura apenas pela aparência.'),
 ('V09','objeto','Detalhe material ou objeto significativo',[2,143,287,426,595,637,756,930],
  'Concentrar informação numa superfície, instrumento, vestígio ou objeto de uso.',
  'Definir material e ponto de interesse: rachadura, desgaste, ponta de registro, fibra ou contato. Usar contexto suficiente para reconhecer a função e foco raso quando ele melhorar a leitura.',
  'Imagem fixa para observação ou uma única manipulação visível. Se o objeto deve mudar, definir antes seu estado e o agente da mudança.',
  'Preservar forma, material, escala e relação com a mão ou suporte. Uma régua ou inscrição no quadro não fornece medida validada automaticamente.'),
 ('V10','documento','Papel, fotografia e registro visual',[162,279,422,623,774,877],
  'Sugerir consulta, memória ou explicação apoiada em registro, sem autenticar o conteúdo.',
  'Organizar documento, suporte e mão quando necessária; preservar bordas, dobras e luz. Para fotografia dentro da cena, mostrar a relação física com quem a observa ou com o lugar.',
  'Fotografia fixa, exame de página ou gesto único de apontar. Texto necessário à compreensão precisa de conteúdo verificado e apresentação legível.',
  'Fixar página, orientação, conteúdo relevante e procedência editorial. Uma reconstrução de papel não se torna documento histórico por receber textura antiga.'),
 ('V11','processo','Ruptura, fragmentos e massa em contato',[6,322,366,375,439,503],
  'Representar mecanismo ou consequência física por contato entre materiais e território.',
  'Escolher uma fase específica, com origem, contato e direção legíveis. Na ruptura de parede, mostrar apoio remanescente e fragmentos; no fluxo, distinguir matriz, blocos, leito e material suspenso.',
  'Preparar a ação já em fase coerente com o primeiro quadro e dirigir uma evolução possível até o corte. Câmera deve conservar o mecanismo legível; não exigir colapso total em toda tomada.',
  'Registrar volume relativo, materiais, percurso, obstáculos e estado posterior. Nunca usar o efeito da referência como validação física do evento novo.'),
 ('V12','destrocos','Danos e vestígios no espaço',[310,317,414,485,611,636],
  'Mostrar consequência concreta, perda de função ou escala do território atingido.',
  'Escolher um dano inteligível: ponte interrompida, parede aberta, telhado perdido ou área coberta. Manter estrutura de referência ou objeto reconhecível para explicar o que deixou de funcionar.',
  'Observação fixa ou aproximação curta. Movimento ambiental só quando fizer sentido; destroço pode permanecer estável durante toda a cena.',
  'Fixar geometria do dano, detritos, acessos e elementos que resistiram. Um estado posterior não deve surgir numa cena anterior sem marcação temporal.'),
 ('V13','transporte','Veículo e acesso',[261,386,625,644,648,736],
  'Relacionar deslocamento, distância, acesso ou meio de transporte ao território.',
  'Escolher veículo em contexto, interior de cabine ou ponto de acesso. Tornar visível estrada, terreno, água ou posição no espaço, conforme o meio.',
  'Um percurso curto ou ação de entrar, sair ou permanecer. Definir direção e apoios; câmera compatível com o meio e com a informação necessária.',
  'Pesquisar modelo e época, fixar cor, portas, cabine, trajetória e condições do terreno. Vista aérea da paisagem não prova que foi filmada do veículo.'),
 ('V14','resgate','Assistência, embarque e suprimentos',[682,699,702,703],
  'Mostrar uma etapa observável de ajuda, embarque, atendimento ou logística.',
  'Dar prioridade ao contato e à tarefa: quem ajuda, o que transporta e onde deve chegar. Manter porta, rampa, maca ou caminho visíveis quando relevantes.',
  'Uma etapa por tomada, com apoios corporais e objetos coerentes. Evitar várias operações simultâneas que impeçam compreender a ação principal.',
  'Fixar equipe, roupa, equipamento, volume transportado e condição de quem recebe ajuda. Pesquisar a operação e o equipamento usados no episódio.'),
 ('V15','memoria','Memorial, permanência e homenagem',[537,540,714,743,819,832,913],
  'Relacionar um vestígio ou gesto de memória ao espaço e às pessoas.',
  'Escolher monumento no território ou detalhe de flor, cruz, inscrição e desgaste. Trabalhar a proporção entre objeto vertical, horizonte e espaço vazio.',
  'Fotografia ou observação fixa; se houver gesto de homenagem, manter uma ação simples. Luz pode favorecer leitura sem inventar passagem de tempo.',
  'Fixar forma do monumento, posição, inscrições verificadas e estado do entorno. Não fabricar nomes de vítimas nem presumir mesma estátua em imagens diferentes.'),
 ('V16','cartela','Vinheta, capítulo e frase gráfica',[21,22,23,24,527,543,727,811],
  'Separar uma etapa ou destacar uma frase por hierarquia tipográfica.',
  'Definir um título curto e conteúdo validado. Os exemplos usam fundo escurecido ou desfocado, título branco, elemento amarelo menor e linha fina; criar identidade gráfica própria no projeto novo.',
  'Entrada ou permanência gráfica apenas se escolhida e disponível na montagem. O quadro não revela a animação do título nem seu som.',
  'Manter fonte, alinhamento, margens e hierarquia no projeto novo. Não copiar logotipo, nome de canal ou atribuição de fonte da referência.')
]
families = []
for fid, key, name, examples, purpose, composition, direction, continuity in families_raw:
    families.append(dict(id=fid, chave=key, nome=name, exemplos=examples,
                         funcao_possivel=purpose, composicao_proposta=composition,
                         direcao_proposta_nao_observada=direction, continuidade_no_projeto_novo=continuity))
by_type = {f['chave']: f for f in families}

patterns_raw = [
 ('P01','Território → detalhe → território',[257,258,259,260,360,361,362],
  'As sequências aproximam rua, grupo, pedra ou canal entre vistas gerais. O detalhe muda a escala da atenção.',
  'Selecionar detalhe que explique a paisagem e retornar com informação adicional. Pedra sem relação com o fenômeno não substitui explicação.'),
 ('P02','Contexto → pessoa → gesto ou objeto',[274,275,276,277,591,592,593,897,899,900,901],
  'Câmera fotográfica, papel, rosto e mão encadeiam escalas próximas, com retornos ao ambiente.',
  'Fixar identidade e objeto; planejar o conjunto antes de aproximar. A ligação temática não comprova que todos os quadros mostram a mesma pessoa.'),
 ('P03','Luz dourada e ambiente frio em alternância',[340,341,342,343,344,345,346,435,436,437,438,439,440,441,442],
  'Campos ou rostos quentes aparecem entre gelo e massa cinzenta frios. A troca de paleta distingue matérias e ambientes.',
  'Aplicar cor conforme luz, local e função. Não usar cor como única indicação de antes/depois nem impor alternância automática.'),
 ('P04','Ruptura → contato → material',[344,350,352,357,366,367,368,369,370,371,372,375,379,380],
  'O conjunto passa de placas e fissuras a fragmentos, nuvens, blocos e lama. Detalhes tornam a matéria um assunto recorrente.',
  'Escrever cadeia física verificável e escolher um contato por tomada. Não inventar explosão radial, escala ou velocidade para imitar a referência.'),
 ('P05','Sinal pequeno diante de espaço muito grande',[427,544,547,548,550,710,927,937],
  'Palmeiras, grupo, monumento ou figura isolada ocupam pequena fração do vale ou do terreno vazio.',
  'Manter ao menos uma referência reconhecível e a área que ela dimensiona. Não fazer a pessoa desaparecer só para aumentar monumentalidade.'),
 ('P06','Motivo recorrente em estados diferentes',[405,413,414,423,427,528,529,531,533,534,769,770,773,827],
  'Palmeiras reaparecem com cidade, detritos, planície e vegetação. A recorrência é temática; correspondência geométrica não foi validada.',
  'Usar base comum e estados datados no projeto novo. Registrar número, posição e entorno; comparar tomadas sem depender de transformação generativa.'),
 ('P07','Atividade coletiva com um gesto principal',[76,268,334,559,608,676,805,806,922],
  'Grupos são organizados por bola, braço apontando, artista, mesa, professor ou visitante que olha a montanha.',
  'Dar ao grupo uma tarefa dominante, com figura ou objeto focal. Evitar uma lista de ações independentes para cada figurante.'),
 ('P08','Objetos que retornam e condensam memória',[234,235,236,274,275,276,492,499,500,501,629,930,931,932,933,934,938],
  'Rádio, fotografia, cama, alimento e objetos de uso reaparecem em diferentes trechos; o final retoma vários desses motivos.',
  'Introduzir objeto antes de cobrar seu reconhecimento. Retomar a mesma referência quando a história exigir identidade; sem fonte, tratá-lo como encenação genérica.'),
 ('P09','Problema de acesso → meio → tarefa',[634,635,636,637,638,639,640,642,643,644,648,651,655,681,682,699,702,703],
  'Estrada, ponte, cabo, comunicação, aeronave e carga formam uma sequência temática de acesso e resposta.',
  'Fazer cada imagem responder a uma necessidade concreta: atravessar, comunicar, chegar, embarcar ou abastecer. A relação causal precisa do roteiro pesquisado.'),
 ('P10','Terreno → exame → registro',[415,416,417,418,419,420,421,422,764,765,766,876,877,879,880,893,894,895],
  'Pessoas com instrumentos ou papéis alternam com cortes de terreno e detalhes de amostra.',
  'Ligar material, método e registro realmente pertinentes ao episódio. Não usar mapas e instrumentos como aparência de autoridade sem conteúdo verificável.'),
 ('P11','Paisagem ao redor de marcador gráfico',[23,24,25,541,542,543,544,725,726,727,728,810,811,812],
  'Capítulos e frases centrais surgem próximos de paisagens; branco e amarelo se destacam sobre fundo reduzido em contraste.',
  'Usar marcador apenas quando ajudar a mudança de etapa. Definir identidade própria e texto legível; não deduzir pausa de locução pela cartela.'),
 ('P12','Retorno final: pessoa → objeto → território',[929,930,931,932,933,934,935,936,937,938,939,940,941,942,943],
  'O encerramento visual retoma pessoas e objetos antes de terminar em terreno, cordilheira e noite.',
  'Retomar elementos já apresentados que respondam à questão do filme. Mostrar consequência específica antes da vista final; não concluir qualquer episódio com montanha por rotina.')
]
patterns = [dict(id=p, nome=n, exemplos=e, observado=o, aplicacao_proposta=a)
            for p,n,e,o,a in patterns_raw]

blocks_raw = [
 (1,24,'Abertura, contraste de escala e apresentação gráfica'),
 (25,96,'Ocupação, água, ruas e atividades'),
 (97,174,'Montanha, superfícies e referências de matéria'),
 (175,233,'Papéis, pesquisa e retorno à cidade'),
 (234,298,'Rádio, circo, esporte e instrumentos'),
 (299,340,'Poeira, danos urbanos e grupos no estádio'),
 (341,400,'Gelo fraturado, fragmentos e vale'),
 (401,448,'Contato físico, palmeiras, pesquisa e reações'),
 (449,527,'Água, lama, arquitetura, objetos e desaparecimento visual'),
 (528,576,'Palmeiras, cruzes, grupos e encosta'),
 (577,640,'Pessoas, registros e danos nos acessos'),
 (641,704,'Comunicação, aeronaves, grupos e assistência'),
 (705,768,'Memória, ocupação, plantio e exame do terreno'),
 (769,832,'Palmeiras, papéis, monitoramento e memorial'),
 (833,896,'Gelo, lago, instrumentos, camadas e objetos'),
 (897,943,'Retratos, homenagens, objetos retomados e montanha')
]

details = {
 1:'Igreja clara e praça gramada ancoram o eixo inferior central; fachadas pequenas contrastam com língua glacial e cume. Luz quente na ocupação e gelo azulado no fundo.',
 6:'A frente ocupa o lado esquerdo; quarteirões, igreja, jardim e estádio ainda distinguíveis à direita dão escala. Não medir altura ou velocidade dessa massa pela imagem.',
 11:'Torres inclinadas e telhados rompidos aparecem na base; blocos escuros e paredão glacial dominam quase toda a área. A relação física e geográfica permanece não verificada.',
 58:'Portas e janelas de madeira abertas, cestos de pão, duas mulheres de chapéu e manta. PADARIA e CORREIO estão legíveis; não transferir essas palavras como referência histórica peruana.',
 24:'Título branco alto e estreito, letras espaçadas, indicação de capítulo amarela e linha horizontal. O fundo quente está escurecido e desfocado; a entrada do título não foi examinada em vídeo.',
 76:'Meninos descalços, camisas e malhas, bola em frente ao grupo; igreja e fonte no fundo. Sombras longas e poeira próxima aos pés. Movimento contínuo não avaliado.',
 143:'Rocha laminada com manchas ocres. Caixa inferior escura, linha amarela, rótulo e texto em branco. A atribuição bibliográfica está dentro da imagem e não foi verificada nesta pesquisa.',
 162:'Luminária à esquerda, mapa ao fundo, caderno aberto e caneta diagonal na frente. Huascarán aparece repetido em posições diferentes e outras grafias são irregulares; mapa inadequado como evidência cartográfica.',
 198:'Homem de óculos e paletó escuro segura pasta clara na mesa; janela à direita produz luz lateral e destaca partículas suspensas. Identidade e função institucional desconhecidas.',
 234:'Microfone vertical à esquerda do gravador de dois rolos; mãos e folhas em primeiro plano; cabine através do vidro ao fundo. A disposição oferece contexto de comunicação, sem confirmar equipamentos da época.',
 287:'Ponta de registro encosta no papel do tambor e encontra linha escura; metal gasto, foco raso e luz dourada. O quadro não fornece magnitude, medição ou funcionamento validado.',
 322:'Fragmentos de telha suspensos diante da cobertura parcialmente rompida; parede de terra permanece à esquerda, rua livre à direita. Luz intensa destaca poeira, sem comprovar sua trajetória.',
 349:'Faixa opaca horizontal dentro do gelo azul, bolhas, faces translúcidas e fissura quase vertical. Não há régua ou referência que permita medir o material.',
 375:'Blocos angulosos distribuídos sobre massa cinza com sulcos; paredão à esquerda e material suspenso no fundo. Direção e regime de escoamento precisam ser definidos por fonte externa ao quadro.',
 426:'Ruptura do tronco expõe fibras claras e lascas longas; casca cinza permanece nas bordas. Fundo pouco nítido isola a ligação entre material intacto e material partido.',
 441:'Rosto recortado em perfil, olhos baixos ou fechados, luz lateral dourada e fundo uniforme desfocado. Não é possível atribuir pensamento ou depoimento à pessoa.',
 527:'Frase central em branco sobre vale cinza de detritos, com palmeiras. A frase é elemento da edição; não foi tratada como conclusão histórica verificada por esta análise.',
 543:'Título branco central, indicação de capítulo e linha amarela; paisagem escurecida e desfocada. O intervalo técnico não mede eventual silêncio de locução.',
 563:'Fila em diagonal da parte alta esquerda à parte baixa direita; corpos inclinados, mochilas e poeira. Vale iluminado abaixo. Inclinação e sentido real do percurso não estão medidos.',
 621:'A ampliação identifica pé e tornozelo, junto à barra rasgada da calça; poeira clara e grãos sobre a pele, sem identificação da pessoa. Corrige a leitura inicial ambígua da miniatura.',
 636:'Dois segmentos inclinados entre pilares, ferragens expostas, pista interrompida e água na base. A geometria visível explica interrupção de acesso; não valida o projeto estrutural.',
 682:'Pessoa com pé no esqui de pouso e mão na borda da porta; outra apoia suas costas. Cabine e piloto à direita. A imagem permite preparar contatos, sem comprovar duração do embarque.',
 723:'Placa frontal com duas linhas de letras irregulares sobre poste fissurado. A inscrição não foi reconhecida como topônimo ou informação verificável.',
 756:'Aparelho laranja e cinza com alça, painel, rodas e cabo, junto às pernas do operador no gramado. A aparência não permite identificar com segurança sua função ou modelo.',
 799:'Pessoa ajoelhada de laranja junto à caixa inferior e pessoa de azul segurando cabo à direita; haste, dispositivos e base de pedra no centro. Função e modelo dos sensores não confirmados.',
 819:'Placas presas por parafusos, inscrições irregulares, flores secas na base e perspectiva lateral com fundo desfocado. Não usar o texto como lista confiável de nomes e datas.',
 930:'Bilhete amarelo de borda serrilhada em primeiro plano e cartaz com tenda ao fundo. As sequências impressas contêm grafias incoerentes; usar o arranjo visual, não transcrever como ingresso autêntico.',
 943:'Cume branco central entre encostas negras, amplo céu azul noturno e ponto lunar à direita; pequenas luzes no vale. Mudança de noite ou time-lapse não foram verificados.'
}
assert len(details) == 28

scale_names = {'PG':'plano geral','PCJ':'plano de conjunto / assunto com contexto',
               'PM':'plano médio','PP':'primeiro plano','PD':'plano de detalhe'}
view_names = {'alto':'ponto elevado','baixo':'ponto baixo','nivel':'aproximadamente ao nível do assunto',
              'frontal':'orientação frontal','lateral':'orientação lateral','obliquo':'orientação oblíqua'}
fps = manifest['technical']['fps']
def sid(n): return f'cena_{n:05d}'
def link(n): return f'[{n:05d}](#{sid(n)})'
def links(nums): return ', '.join(link(n) for n in nums)
def num(v, decimals=3): return f'{v:.{decimals}f}'.replace('.', ',')
def tc(seconds):
    ms = round(seconds * 1000)
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f'{h:02}:{m:02}:{s:02}.{ms:03}'

blocks = []
for i,(first,last,name) in enumerate(blocks_raw,1):
    subset = manifest['scenes'][first-1:last]
    blocks.append(dict(id=f'B{i:02}', nome=name, primeira_cena=first, ultima_cena=last,
        inicio=subset[0]['start_timecode'], fim=subset[-1]['end_timecode'],
        duracao_segundos=sum(s['end_frame_exclusive']-s['start_frame'] for s in subset)/fps))
assert [n for b in blocks for n in range(b['primeira_cena'],b['ultima_cena']+1)] == list(range(1,944))

scenes = []
for obs,src in zip(observations,manifest['scenes']):
    n=int(obs['id']); family=by_type[obs['tipo']]
    assert src['position']==n and src['id']==sid(n)
    assert (RUN/src['image_path']).is_file()
    sheet=f'contatos/contato_{(n-1)//16+1:03d}.jpg'
    assert (RUN/sheet).is_file()
    scale = 'PCJ' if obs['escala']=='PA' else obs['escala']
    block=next(b['id'] for b in blocks if b['primeira_cena']<=n<=b['ultima_cena'])
    source_fields={k:src[k] for k in ['start_frame','end_frame_exclusive','start_seconds',
        'end_seconds','start_timecode','end_timecode','duration_seconds','selected_frame',
        'selected_seconds','selected_timecode','image_path']}
    scenes.append(dict(id=src['id'],ordem=n,tempo_e_imagem_do_manifesto=source_fields,
        duracao_por_quadros_segundos=(src['end_frame_exclusive']-src['start_frame'])/fps,
        folha_contato=sheet,bloco_analitico=block,
        inspecao={'folha_contato':True,'jpg_individual_resolucao_original':n in details,
                  'reproducao_continua_do_clipe':False,'audio':False},
        observacao_visual=obs['observacao'],familia_visual=family['id'],
        escala_aproximada=scale,ponto_de_vista_aproximado=obs['ponto'],paleta_aproximada=obs['paleta'],
        nota_ampliacao=details.get(n),
        funcao_possivel_inferida_da_familia=family['funcao_possivel'],
        padroes_em_que_e_exemplo=[p['id'] for p in patterns if n in p['exemplos']],
        aplicacao_proposta={'receita':family['id'],'continuidade':family['continuidade_no_projeto_novo']},
        anterior=sid(n-1) if n>1 else None,proxima=sid(n+1) if n<943 else None,
        desconhecido={'movimento_camera':None,'velocidade_acao':None,'som':None,
          'palavras_locucao':None,'pausa_locucao':None,'modalidade_original_foto_ou_video':None,
          'identidade_pessoa_real':None,'local_historico_exato':None,'data_historica':None,
          'lente_e_abertura':None,'procedencia_documental':None,'metodo_geracao':None}))

duration = manifest['technical']['duration_seconds']
assert math.isclose(sum(s['duracao_por_quadros_segundos'] for s in scenes),duration,abs_tol=1e-8)
for left,right in zip(scenes,scenes[1:]):
    assert left['tempo_e_imagem_do_manifesto']['end_frame_exclusive']==right['tempo_e_imagem_do_manifesto']['start_frame']
for obj in families+patterns:
    assert all(1<=n<=943 for n in obj['exemplos'])

def distribution(key):
    counts=Counter(s[key] for s in scenes)
    seconds=defaultdict(float)
    for scene in scenes: seconds[scene[key]]+=scene['duracao_por_quadros_segundos']
    return [dict(valor=k,cenas=counts[k],percentual_cenas=counts[k]/943*100,
                 segundos=seconds[k],percentual_tempo=seconds[k]/duration*100)
            for k in counts]

duration_bands=[('menos de 2 s',0,2),('2 a menos de 4 s',2,4),
                ('4 a 8 s',4,8+1e-9),('mais de 8 s',8+1e-9,float('inf'))]
bands=[]
for label,lo,hi in duration_bands:
    ss=[s for s in scenes if lo<=s['duracao_por_quadros_segundos']<hi]
    total=sum(s['duracao_por_quadros_segundos'] for s in ss)
    bands.append(dict(faixa=label,cenas=len(ss),percentual_cenas=len(ss)/943*100,
                      segundos=total,percentual_tempo=total/duration*100))
assert sum(b['cenas'] for b in bands)==943
transitions=Counter((a['familia_visual'],b['familia_visual']) for a,b in zip(scenes,scenes[1:]))
stats=dict(duracao_video_segundos=duration,cenas=943,
  media_segundos=duration/943,mediana_segundos=statistics.median(s['duracao_por_quadros_segundos'] for s in scenes),
  minimo_segundos=min(s['duracao_por_quadros_segundos'] for s in scenes),
  maximo_segundos=max(s['duracao_por_quadros_segundos'] for s in scenes),
  por_familia=distribution('familia_visual'),por_escala=distribution('escala_aproximada'),
  por_paleta=distribution('paleta_aproximada'),faixas_duracao=bands,
  transicoes=[dict(de=a,para=b,ocorrencias=n) for (a,b),n in transitions.most_common()])

summary=(WORK/'sintese.md').read_text(encoding='utf-8')
out = [summary,'\n## Fonte, cobertura e estatísticas\n']
out += [f"Vídeo: **{manifest['source']['title']}**, canal **{manifest['source']['channel']}**. "
        f"[Link da referência]({manifest['source']['url']}). A análise usou os arquivos locais já extraídos.\n",
        f"Execução: `{manifest['run_id']}`. Fontes técnicas: [manifesto](manifest.json), [CSV](cenas.csv), "
        "[catálogo original](catalogo.md) e [instruções da análise](ANALISAR.md).\n",
        f"Vídeo medido: **{tc(duration)}**, 1920 × 1080, {fps:g} quadros/s, "
        f"{manifest['technical']['frame_count']} quadros. SHA-256: `{manifest['source']['fingerprint']['sha256']}`.\n",
        "Cobertura: **943/943** quadros nas folhas; **59/59** folhas; **28** JPGs ampliados; "
        "**0** clipes examinados em reprodução contínua e **0** faixas de áudio examinadas nesta análise.\n",
        "JPGs ampliados: "+links(sorted(details))+'.\n',
        f"Duração média dos intervalos: **{num(stats['media_segundos'])} s**; mediana: "
        f"**{num(stats['mediana_segundos'])} s**; mínimo: **{num(stats['minimo_segundos'])} s**; "
        f"máximo: **{num(stats['maximo_segundos'])} s**.\n",
        "As somas usam contagens de quadros divididas pela taxa de 30 quadros/s. Timecodes e durações exibidos "
        "têm arredondamento de milissegundos. Quantidade é percentual dos 943 registros; tempo é percentual "
        "dos 3818,833 segundos do vídeo.\n",
        '| Família primária | Cenas | % cenas | Tempo somado (s) | % tempo |',
        '|---|---:|---:|---:|---:|']
family_by_id={f['id']:f for f in families}
for r in stats['por_familia']:
    f=family_by_id[r['valor']]
    out.append(f"| [{f['id']} — {f['nome']}](#{f['id'].lower()}) | {r['cenas']} | {num(r['percentual_cenas'],1)} | {num(r['segundos'])} | {num(r['percentual_tempo'],1)} |")
for title,key in [('Distribuição das durações detectadas','faixas_duracao'),('Escalas aproximadas','por_escala'),('Paletas aproximadas','por_paleta')]:
    out+=['\n### '+title+'\n','| Grupo | Cenas | % cenas | Tempo (s) | % tempo |','|---|---:|---:|---:|---:|']
    for r in stats[key]:
        value=r.get('faixa',r.get('valor'))
        label=scale_names.get(value,value)
        out.append(f"| {label} | {r['cenas']} | {num(r['percentual_cenas'],1)} | {num(r['segundos'])} | {num(r['percentual_tempo'],1)} |")

out+=['\n### Primeiros trinta segundos\n',
      'A oitava linha está limitada à janela; sua ficha conserva o intervalo integral.\n',
      '| Cena | Trecho dentro da janela | Tempo na janela | Conteúdo observado |',
      '|---|---|---:|---|']
opening=[]
for s in scenes:
    t=s['tempo_e_imagem_do_manifesto']
    start=t['start_frame']/fps; end=min(t['end_frame_exclusive']/fps,30)
    if start>=30: break
    opening.append(dict(id=s['id'],inicio_segundos=start,fim_na_janela_segundos=end,duracao_na_janela=end-start))
    out.append(f"| {link(s['ordem'])} | {tc(start)} → {tc(end)} | {num(end-start)} s | {s['observacao_visual']} |")
assert math.isclose(sum(s['duracao_na_janela'] for s in opening),30)

out+=['\n### Transições de família mais frequentes\n',
      'Cada par adjacente conta uma vez. Repetição da mesma família também conta. Isso descreve a sequência do catálogo; não mede qualidade, causalidade narrativa ou retenção.\n',
      '| De | Para | Ocorrências |','|---|---|---:|']
for t in stats['transicoes'][:12]:
    out.append(f"| {family_by_id[t['de']]['nome']} | {family_by_id[t['para']]['nome']} | {t['ocorrencias']} |")

out+=['\n## Mapa da sequência completa\n',
      'Os 16 blocos abaixo foram criados para navegar nesta análise. Não reproduzem os capítulos oficiais e não afirmam cronologia histórica. Seus limites são intervalos do vídeo.\n',
      '| Bloco | Intervalo do vídeo | Cenas | Assuntos visíveis |','|---|---|---|---|']
for b in blocks:
    out.append(f"| [{b['id']}](#{b['id'].lower()}) | {b['inicio']} → {b['fim']} | {link(b['primeira_cena'])}–{link(b['ultima_cena'])} | {b['nome']} |")

out+=['\n## Famílias visuais e receitas de adaptação\n',
      'As receitas são propostas para o projeto novo. Não são transcrições dos prompts originais nem movimentos observados. Combine-as com a observação específica da ficha escolhida.\n']
for f in families:
    out += [f"<a id=\"{f['id'].lower()}\"></a>\n### {f['id']} — {f['nome']}\n",
            '**Referências:** '+links(f['exemplos'])+'.\n',
            '**Função possível:** '+f['funcao_possivel']+'\n',
            '**Composição proposta:** '+f['composicao_proposta']+'\n',
            '**Direção proposta:** '+f['direcao_proposta_nao_observada']+'\n',
            '**Continuidade:** '+f['continuidade_no_projeto_novo']+'\n']

out+=['\n## Padrões de combinação entre cenas\n',
      'Os exemplos listados fundamentam cada padrão. São seleções, não marcação exaustiva de todas as ocorrências. IDs separados por lacunas não são apresentados como cortes adjacentes.\n']
for p in patterns:
    out += [f"<a id=\"{p['id'].lower()}\"></a>\n### {p['id']} — {p['nome']}\n",
            '**Exemplos:** '+links(p['exemplos'])+'.\n',
            '**Observação do conjunto:** '+p['observado']+'\n',
            '**Aplicação proposta:** '+p['aplicacao_proposta']+'\n']

out+=['\n## Catálogo individual completo\n',
      'Cada registro contém uma descrição do quadro, classificação visual e função possível. A receita e a continuidade estão na família vinculada. '
      'Os [limites gerais](#limites) valem para todas as fichas: movimento, áudio, modalidade original e identificação histórica não foram confirmados. '
      'O tempo do quadro amostrado é diferente do início da cena. Abra a imagem antes de depender de um detalhe fino.\n']
for block in blocks:
    out.append(f"<a id=\"{block['id'].lower()}\"></a>\n### {block['id']} — {block['nome']}\n")
    out.append(f"{block['inicio']} → {block['fim']}.\n")
    for s in scenes[block['primeira_cena']-1:block['ultima_cena']]:
        t=s['tempo_e_imagem_do_manifesto']; f=family_by_id[s['familia_visual']]
        out += [f"<a id=\"{s['id']}\"></a>\n#### {s['id']}\n",
                f"**Tempo:** {t['start_timecode']} → {t['end_timecode']} · {num(s['duracao_por_quadros_segundos'])} s. "
                f"**Quadro amostrado:** {t['selected_timecode']}.\n",
                f"[Abrir JPG]({t['image_path']}) · [Folha de contato]({s['folha_contato']}) · "
                f"[Receita e continuidade {f['id']}](#{f['id'].lower()})\n",
                '**Observado:** '+s['observacao_visual']+'\n',
                f"**Leitura visual:** {f['nome']}; {scale_names[s['escala_aproximada']]}; "
                f"{view_names[s['ponto_de_vista_aproximado']]}; paleta {s['paleta_aproximada']}.\n",
                '**Função possível, inferida pela família:** '+s['funcao_possivel_inferida_da_familia']+'\n']
        if s['nota_ampliacao']:
            out.append('**Conferido também no JPG individual:** '+s['nota_ampliacao']+'\n')
        else:
            out.append('**Inspeção:** quadro examinado na folha de contato; detalhes finos não ampliados.\n')
        if s['padroes_em_que_e_exemplo']:
            out.append('**Exemplo nos padrões:** '+', '.join(f'[{p}](#{p.lower()})' for p in s['padroes_em_que_e_exemplo'])+'.\n')

out+=['\n## Registro de cobertura e validação\n',
      'Cobertura visual nas folhas: 00001–00943, sem intervalo pendente. Cobertura individual ampliada: os 28 IDs listados na seção de fonte e marcados nas respectivas fichas. '
      'Pendente fora deste escopo: análise temporal contínua, áudio e validação histórica.\n',
      'Verificação estrutural: 943 IDs únicos em ordem; cada observação ligada à imagem e ao intervalo correspondente; '
      '59 folhas existentes; blocos cobrem toda a sequência; referências de famílias e padrões válidas; '
      'soma das durações por quadros igual ao vídeo; texto e JSON gerados da mesma base de anotações. '
      'Essa conferência valida a organização dos arquivos, não transforma interpretação visual em fato histórico.\n']

markdown='\n'.join(out)
payload=dict(schema_version='1.0',idioma='pt-BR',data_analise='2026-09-14',
    finalidade='Biblioteca de linguagem visual para adaptação em novo projeto',
    fonte={'titulo':manifest['source']['title'],'canal':manifest['source']['channel'],
      'url':manifest['source']['url'],'run_id':manifest['run_id'],
      'sha256_video':manifest['source']['fingerprint']['sha256'],
      'manifesto':'manifest.json','video_relativo':manifest['source']['relative_path']},
    metodologia={'anotacoes':'Inspeção visual manual; script apenas compila dados e estatísticas.',
      'unidade':'Um quadro selecionado por intervalo detectado; não equivale a análise contínua de vídeo.',
      'cobertura_folhas':list(range(1,60)),'cenas_examinadas_em_folhas':943,
      'jpgs_ampliados':sorted(details),'clipes_em_reproducao_continua':0,'audios_examinados':0,
      'null_significa':'Não avaliado ou desconhecido; nunca ausência comprovada.'},
    sintese_e_protocolo_markdown=summary,legenda={'escala':scale_names,'ponto':view_names},
    estatisticas=stats,abertura_30_segundos=opening,blocos_analiticos=blocks,
    familias_visuais=families,padroes_combinacao=patterns,cenas=scenes,
    validacao={'ids_unicos_e_completos':True,'imagens_existentes':True,'folhas_existentes':True,
      'cobertura_temporal_sem_lacunas_por_quadros':True,'fatos_historicos_validados':False})

# Escrita apenas dos dois artefatos desta análise; extração original permanece intacta.
(RUN/'analise_cenas.md').write_text(markdown,encoding='utf-8')
(RUN/'analise_cenas.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'documentos':['analise_cenas.md','analise_cenas.json'],
 'cenas':len(scenes),'familias':len(families),'padroes':len(patterns),'ampliadas':len(details),
 'duracao_segundos':duration,'faixas':bands,'bytes_markdown':len(markdown.encode('utf-8'))},ensure_ascii=True))
