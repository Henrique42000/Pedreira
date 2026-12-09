import json

with open('saida/sv_map.json', encoding='utf-8') as f:
    sv_map = json.load(f)

# Importa lista de casas da Pardal do scratch
import casas_pardal_utils as scp

baixadas = 0
faltam = 0
print(f"Verificando {len(scp.casas_pardal)} casas em um raio de 120m de Tv Pardal:")
for dist, feat, blat, blon in scp.casas_pardal:
    bid = feat['id']
    if bid in sv_map:
        baixadas += 1
        if dist < 45:
            print(f"  [JA BAIXADA] {bid[:8]} dist={dist:.1f}m foto={sv_map[bid]['file']}")
    else:
        faltam += 1
        if dist < 45:
            print(f"  [FALTA] {bid[:8]} dist={dist:.1f}m lat={blat:.6f}, lon={blon:.6f}")

print(f"\nResumo: {baixadas} já baixadas | {faltam} precisam ser baixadas!")
