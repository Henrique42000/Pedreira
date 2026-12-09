import json

with open('saida/osm_cache.json', encoding='utf-8') as f:
    elements = json.load(f)

print(f"Total elementos no cache: {len(elements)}")
ruas = {}
for el in elements:
    tags = el.get('tags', {})
    name = tags.get('name')
    hwy = tags.get('highway')
    ref = tags.get('ref')
    if hwy:
        ruas[el['id']] = (name, hwy, ref, len(el.get('geometry', [])))

print("--- Todas as vias com nome no OSM Cache ---")
for eid, (nome, hwy, ref, npts) in sorted(ruas.items(), key=lambda x: str(x[1][0])):
    if nome or ref:
        print(f"ID {eid}: {nome} ({hwy}, ref={ref}, {npts} pts)")
