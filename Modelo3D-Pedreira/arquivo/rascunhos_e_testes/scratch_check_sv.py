import json, os

sv_map = json.load(open('saida/sv_map.json', encoding='utf-8'))
print(f"Total de casas com texturas Street View: {len(sv_map)}")

# Verifica quais arquivos de textura existem
sv_dir = 'saida/sv_textures'
files = os.listdir(sv_dir) if os.path.exists(sv_dir) else []
print(f"Arquivos de textura em sv_textures/: {len(files)}")

# Mostra as primeiras 10 entradas
for i, (bid, b) in enumerate(list(sv_map.items())[:10]):
    lat = b.get('blat','?')
    lon = b.get('blon','?')
    fname = b.get('file','?')
    fexists = os.path.exists(fname) if fname else False
    print(f"  [{i}] bid={bid} lat={lat:.5f} lon={lon:.5f} file={fname} exists={fexists}")
