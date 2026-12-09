import json

with open('saida/osm_cache.json', encoding='utf-8') as f:
    elements = json.load(f)

print("=== DETALHES DE PARDAL ===")
for el in elements:
    name = el.get('tags', {}).get('name', '')
    if 'parda' in name.lower():
        print(f"ID {el['id']}: name='{name}', type={el.get('type')}, tags={el.get('tags')}")
        geom = el.get('geometry', [])
        for i, pt in enumerate(geom):
            print(f"  pt[{i}]: lat={pt['lat']}, lon={pt['lon']}")

print("\n=== DETALHES DA RODOVIA / BR ===")
for el in elements:
    tags = el.get('tags', {})
    ref = tags.get('ref', '')
    hwy = tags.get('highway', '')
    if hwy in ('primary', 'trunk', 'motorway', 'secondary') or 'mg' in ref.lower() or 'br' in ref.lower():
        print(f"ID {el['id']}: hwy={hwy}, ref='{ref}', name='{tags.get('name')}', tags={tags}")
        geom = el.get('geometry', [])
        if geom:
            print(f"  Inicio: lat={geom[0]['lat']}, lon={geom[0]['lon']}")
            print(f"  Fim   : lat={geom[-1]['lat']}, lon={geom[-1]['lon']}")
            print(f"  Total pts: {len(geom)}")
