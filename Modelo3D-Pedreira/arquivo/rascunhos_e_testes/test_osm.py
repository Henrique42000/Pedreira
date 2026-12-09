import json
d = json.load(open('saida/labels.json', encoding='utf-8'))
ruas = [l for l in d['labels'] if l.get('tipo') == 'rua']
ruas.sort(key=lambda l: abs(l['x'])+abs(l['y']))
print('Rua mais central:')
for r in ruas[:8]:
    print(f"  {r['nome']}: x={r['x']:.1f}, y={r['y']:.1f}, z={r['z']:.1f}")
