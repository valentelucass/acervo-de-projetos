"""Auditoria estrutural dos artefatos, sem reclassificação automática de imagens."""
import json
import math
import re
from pathlib import Path
from PIL import Image

base=Path(__file__).resolve().parents[3]
run=base/'dist/banco_cenas/youtube-GtUfbKNR_vA/20260914T195357.599028Z-129a89b7'
md=(run/'analise_cenas.md').read_text(encoding='utf-8')
data=json.loads((run/'analise_cenas.json').read_text(encoding='utf-8'))
manifest=json.loads((run/'manifest.json').read_text(encoding='utf-8'))
ids=[s['id'] for s in data['cenas']]
assert ids==[s['id'] for s in manifest['scenes']]
assert re.findall(r'^#### (cena_\d{5})$',md,re.M)==ids
anchors=re.findall(r'<a id="([^"]+)"></a>',md)
assert len(anchors)==len(set(anchors))
targets=re.findall(r'\]\(([^)]+)\)',md)
for target in targets:
    if target.startswith('#'): assert target[1:] in anchors, target
    elif not target.startswith(('http://','https://')): assert (run/target).is_file(),target
assert md.count('```')==2
assert '\ufffd' not in md
assert not any(s in md for s in ['Ã§','Ã£','Â·'])
assert len(data['cenas'])==943
assert len(data['familias_visuais'])==16
assert len(data['padroes_combinacao'])==12
assert sum(s['inspecao']['jpg_individual_resolucao_original'] for s in data['cenas'])==28
assert set(data['metodologia']['jpgs_ampliados'])=={s['ordem'] for s in data['cenas'] if s['nota_ampliacao']}
assert all(s['observacao_visual'] in md for s in data['cenas'])
assert all(all(v is None for v in s['desconhecido'].values()) for s in data['cenas'])
assert all(not s['inspecao']['audio'] and not s['inspecao']['reproducao_continua_do_clipe'] for s in data['cenas'])
assert len({s['observacao_visual'] for s in data['cenas']})==943
for scene,original in zip(data['cenas'],manifest['scenes']):
    for key,value in scene['tempo_e_imagem_do_manifesto'].items(): assert value==original[key],(scene['id'],key)
for key in ['por_familia','por_escala','por_paleta','faixas_duracao']:
    rows=data['estatisticas'][key]
    assert sum(r['cenas'] for r in rows)==943
    assert math.isclose(sum(r['segundos'] for r in rows),manifest['technical']['duration_seconds'],abs_tol=1e-7)
assert sum(t['ocorrencias'] for t in data['estatisticas']['transicoes'])==942
for n in data['metodologia']['jpgs_ampliados']:
    with Image.open(run/f'frames/cena_{n:05}.jpg') as img: assert img.size==(1920,1080)
for sheet in manifest['contact_sheets']:
    with Image.open(run/sheet) as img: img.verify()
print(json.dumps({'resultado':'aprovado','fichas':len(ids),'observacoes_distintas':943,
 'links_conferidos':len(targets),'ancoras_unicas':len(anchors),
 'json_bytes':(run/'analise_cenas.json').stat().st_size,'markdown_bytes':(run/'analise_cenas.md').stat().st_size,
 'falhas':0},ensure_ascii=True))
