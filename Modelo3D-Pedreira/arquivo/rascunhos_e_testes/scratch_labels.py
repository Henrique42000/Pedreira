import json

with open('saida/labels.json', encoding='utf-8') as f:
    d = json.load(f)

print("=== LABELS ENCONTRADOS DE PARDAL E BR ===")
for l in d.get('labels', []):
    nome = l.get('nome', '')
    if any(k in nome.lower() for k in ['parda', 'br', 'rodovia', '462']):
        print(f"{l.get('tipo')}: '{nome}' em ({l.get('x'):.1f}, {l.get('y'):.1f}, {l.get('z'):.1f})")
