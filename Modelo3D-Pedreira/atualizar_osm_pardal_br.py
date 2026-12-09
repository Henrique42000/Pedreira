import json

with open('saida/osm_cache.json', encoding='utf-8') as f:
    elements = json.load(f)

# 1. Atualizar e estender Travessa Pardal
for el in elements:
    if el.get('id') == 485514441:  # Travessa Pardal
        el['tags']['name'] = 'Travessa Pardal'
        el['tags']['surface'] = 'asphalt'
        # Estende a travessa para cobrir todas as casas até o fim oeste
        el['geometry'] = [
            {"lat": -19.5925446, "lon": -43.1955598}, # Esquina com Rua Pardal
            {"lat": -19.5925700, "lon": -43.1956600},
            {"lat": -19.5926100, "lon": -43.1957800},
            {"lat": -19.5926620, "lon": -43.1959013},
            {"lat": -19.5926400, "lon": -43.1960200},
            {"lat": -19.5925900, "lon": -43.1961400},
            {"lat": -19.5925200, "lon": -43.1962000}, # Cul-de-sac / viradouro no fim oeste
        ]
        print("[+] Travessa Pardal estendida com 7 pontos (cobrindo até o viradouro oeste).")

    if el.get('id') == 485514435:  # Rua Pardal
        el['tags']['name'] = 'Rua Pardal'
        print("[+] Rua Pardal corrigida (sem typo).")

    # 2. Identificar e nomear a Rodovia / BR
    if el.get('tags', {}).get('ref') == 'MG-462' or el.get('id') in (663167526, 663167527, 663167532, 663167533):
        el['tags']['name'] = 'Rodovia MG-462 (Anel Rodoviário / BR)'
        el['tags']['highway'] = 'primary'
        print(f"[+] Rodovia BR ID {el.get('id')} nomeada como 'Rodovia MG-462 (Anel Rodoviário / BR)'.")

with open('saida/osm_cache.json', 'w', encoding='utf-8') as f:
    json.dump(elements, f, ensure_ascii=False, indent=2)

print("[+] osm_cache.json atualizado com sucesso!")
