#!/usr/bin/env python3
"""
Baixa fotos Street View com heading otimizado para todas as casas de Travessa Pardal e Rua Pardal.
"""
import json, math, os, time, requests
from pathlib import Path

def carregar_google_api_key():
    value = os.getenv("GOOGLE_API_KEY", "").strip()
    if value:
        return value
    env_file = Path(__file__).resolve().parent / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            if line.strip().startswith("GOOGLE_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise RuntimeError("GOOGLE_API_KEY ausente; configure a chave em .env ou no ambiente.")

KEY = carregar_google_api_key()
OUT_DIR = Path("saida/sv_textures")
MAP_FILE = Path("saida/sv_map.json")
OUT_DIR.mkdir(parents=True, exist_ok=True)

with open(MAP_FILE, encoding="utf-8") as f:
    sv_map = json.load(f)

# Carrega casas da Pardal
import casas_pardal_utils as scp

# Filtra casas mais proximas da Travessa Pardal (< 75 metros)
alvo = [item for item in scp.casas_pardal if item[0] < 75.0]
print(f"Total de casas alvo na Travessa Pardal / entorno imediato: {len(alvo)}")

def bearing(lat1, lon1, lat2, lon2):
    dlon = math.radians(lon2 - lon1)
    la1  = math.radians(lat1)
    la2  = math.radians(lat2)
    x = math.sin(dlon) * math.cos(la2)
    y = math.cos(la1)*math.sin(la2) - math.sin(la1)*math.cos(la2)*math.cos(dlon)
    return (math.degrees(math.atan2(x, y)) + 360) % 360

novas = 0
puladas = 0

for dist, feat, blat, blon in alvo:
    bid = feat['id']
    coords = feat['geometry']['coordinates'][0]
    out_file = OUT_DIR / f"{bid}.jpg"

    if out_file.exists() and bid in sv_map and "coords" in sv_map[bid]:
        puladas += 1
        continue

    # Consulta Street View metadata
    r = requests.get("https://maps.googleapis.com/maps/api/streetview/metadata",
                     params={"location": f"{blat},{blon}", "radius": 45, "key": KEY},
                     timeout=8)
    d = r.json()
    if d.get("status") != "OK":
        # Tenta raio um pouco maior (65m) para pegar a rua
        r = requests.get("https://maps.googleapis.com/maps/api/streetview/metadata",
                         params={"location": f"{blat},{blon}", "radius": 65, "key": KEY},
                         timeout=8)
        d = r.json()

    if d.get("status") != "OK":
        print(f"[-] Sem cobertura para casa {bid[:8]} em ({blat:.5f}, {blon:.5f})")
        continue

    plat = d["location"]["lat"]
    plon = d["location"]["lng"]
    hdg = bearing(plat, plon, blat, blon)

    # Baixa imagem da fachada
    img_resp = requests.get("https://maps.googleapis.com/maps/api/streetview",
                            params={
                                "size": "640x480",
                                "location": f"{plat},{plon}",
                                "heading": round(hdg, 1),
                                "fov": 80,
                                "pitch": 8,
                                "key": KEY
                            }, timeout=12)

    if img_resp.status_code == 200 and img_resp.headers.get("content-type", "").startswith("image"):
        out_file.write_bytes(img_resp.content)
        sv_map[bid] = {
            "file": f"sv_textures/{bid}.jpg",
            "pano_id": d.get("pano_id"),
            "date": d.get("date"),
            "cam_lat": plat,
            "cam_lon": plon,
            "heading": hdg,
            "blat": blat,
            "blon": blon,
            "coords": coords,
            "rua": "Travessa Pardal / Rua Pardal"
        }
        novas += 1
        print(f"[OK] {bid[:8]} baixada ({d.get('date')}) - {dist:.1f}m da Tv Pardal")
        time.sleep(0.15)

# Salva mapa atualizado
with open(MAP_FILE, "w", encoding="utf-8") as f:
    json.dump(sv_map, f, ensure_ascii=False, indent=2)

print(f"\n[+] Concluído: {novas} novas texturas baixadas na Travessa Pardal! (Total agora: {len(sv_map)})")
