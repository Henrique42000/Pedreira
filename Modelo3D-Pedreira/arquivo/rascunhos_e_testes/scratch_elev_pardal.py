import json, numpy as np
from scipy.interpolate import RegularGridInterpolator

# Carrega elevacao.json
with open('saida/elevacao.json', encoding='utf-8') as f:
    elev_data = json.load(f)

chave = elev_data['chave']
lat0, lon0, R, N = chave
Z = np.array(elev_data['z'])

xs = np.linspace(-R * 1.05, R * 1.05, N)
ys = np.linspace(-R * 1.05, R * 1.05, N)
interp = RegularGridInterpolator((ys, xs), Z, bounds_error=False, fill_value=None)

kx = 111320 * np.cos(np.radians(lat0))
ky = 110574

def get_z(lat, lon):
    mx = (lon - lon0) * kx
    my = (lat - lat0) * ky
    return float(interp([[my, mx]])[0])

print("=== ELEVAÇÃO DE TRAVESSA PARDAL ===")
pts_tv = [
    ("Tv Pardal Esquina Rua Pardal", -19.5925446, -43.1955598),
    ("Tv Pardal Meio", -19.59260, -43.19572),
    ("Tv Pardal Oeste", -19.592662, -43.1959013),
    ("Tv Pardal Fim Oeste", -19.59268, -43.19605),
]
for nome, lat, lon in pts_tv:
    z = get_z(lat, lon)
    print(f"  {nome}: alt = {z:.1f} m")

print("\n=== ELEVAÇÃO DE RUA PARDAL (Norte a Sul) ===")
pts_rua = [
    ("Rua Pardal Norte (esq Beija-Flor)", -19.59216, -43.19557),
    ("Rua Pardal esq Tv Pardal", -19.59254, -43.19556),
    ("Rua Pardal Centro", -19.59315, -43.19559),
    ("Rua Pardal Sul (esq Gaivota)", -19.59401, -43.19582),
]
for nome, lat, lon in pts_rua:
    z = get_z(lat, lon)
    print(f"  {nome}: alt = {z:.1f} m")

print("\n=== ELEVAÇÃO DA RODOVIA / BR ===")
pts_br = [
    ("BR Norte", -19.58925, -43.19554),
    ("BR altura Pardal", -19.59250, -43.19700),
    ("BR Sul", -19.59723, -43.19966),
]
for nome, lat, lon in pts_br:
    z = get_z(lat, lon)
    print(f"  {nome}: alt = {z:.1f} m")
