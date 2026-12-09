import requests, json

KEY = "AIzaSyCiXXqStOHg3I-TyCDXrjkwa8Q7vLhNGaY"
META_URL = "https://maps.googleapis.com/maps/api/streetview/metadata"

# Pontos de Travessa Pardal e Rua Pardal
pontos = [
    ("Tv Pardal W", -19.592662, -43.1959013),
    ("Tv Pardal E / Esquina", -19.5925446, -43.1955598),
    ("Rua Pardal Norte", -19.59216, -43.1955709),
    ("Rua Pardal Meio 1", -19.59284, -43.19551),
    ("Rua Pardal Meio 2", -19.59336, -43.19559),
    ("Rua Pardal Sul", -19.59401, -43.19582),
    ("Rodovia / BR proxima", -19.5925, -43.1970),
    ("Rodovia / BR curva", -19.5950, -43.1985),
]

print("=== VERIFICANDO COBERTURA STREET VIEW EM PARDAL E BR ===")
for nome, lat, lon in pontos:
    r = requests.get(META_URL, params={"location": f"{lat},{lon}", "radius": 50, "key": KEY}, timeout=10)
    d = r.json()
    status = d.get("status")
    if status == "OK":
        plat = d["location"]["lat"]
        plon = d["location"]["lng"]
        print(f"[OK] {nome}: pano={d.get('pano_id')} date={d.get('date')} dist={((lat-plat)**2+(lon-plon)**2)**0.5*111320:.1f}m")
    else:
        print(f"[--] {nome}: {status}")
