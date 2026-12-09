#!/usr/bin/env python3
"""
Extrator de Texturas Street View — Bairro Pedreira (Itabira/MG)
================================================================
Para cada edificação real do Overture Maps:
  1. Calcula a posição lat/lng da fachada (centroide do footprint)
  2. Encontra o ponto na rua mais próxima (onde o carro passa)
  3. Consulta o Street View Metadata para verificar cobertura
  4. Baixa a foto da fachada (heading calculado da rua → edificação)
  5. Salva as texturas em saida/sv_textures/<building_id>.jpg
  6. Gera um JSON de mapeamento id → arquivo de textura

Uso:
    python baixar_texturas_sv.py
    python baixar_texturas_sv.py --max 200    # só as 200 primeiras casas
    python baixar_texturas_sv.py --rua "Rua Sabia"  # só uma rua
"""
import argparse, json, math, os, sys, time
import requests
from pathlib import Path

if sys.stdout and hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')
if sys.stderr and hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8')

# ── Configuração ──────────────────────────────────────────────────────────────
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
CENTER_LAT = -19.5944
CENTER_LON = -43.1938
# Metros por grau (aproximação para latitude de Itabira)
M_PER_DEG_LAT = 111_320.0
M_PER_DEG_LON = 111_320.0 * math.cos(math.radians(CENTER_LAT))

SV_BASE    = "https://maps.googleapis.com/maps/api/streetview"
META_BASE  = SV_BASE + "/metadata"
IMG_W, IMG_H = 640, 480
FOV = 80  # graus de campo visual

OUT_DIR = Path("saida/sv_textures")
MAP_FILE = Path("saida/sv_map.json")

# ── Helpers de coordenadas ────────────────────────────────────────────────────
def model_to_latlon(mx, my):
    """Converte coordenadas do modelo (metros do centro) para lat/lon."""
    lat = CENTER_LAT + my / M_PER_DEG_LAT
    lon = CENTER_LON + mx / M_PER_DEG_LON
    return lat, lon

def bearing(lat1, lon1, lat2, lon2):
    """Azimute em graus de (lat1,lon1) para (lat2,lon2)."""
    dlon = math.radians(lon2 - lon1)
    la1  = math.radians(lat1)
    la2  = math.radians(lat2)
    x = math.sin(dlon) * math.cos(la2)
    y = math.cos(la1)*math.sin(la2) - math.sin(la1)*math.cos(la2)*math.cos(dlon)
    return (math.degrees(math.atan2(x, y)) + 360) % 360

def geojson_centroid(coords_ring):
    """Centroide de um polígono (lista de [lon, lat])."""
    xs = [c[0] for c in coords_ring]
    ys = [c[1] for c in coords_ring]
    return sum(ys)/len(ys), sum(xs)/len(xs)  # lat, lon

# ── Carregar dados ────────────────────────────────────────────────────────────
def load_buildings(max_count=None, rua_filter=None):
    path = Path("saida/overture_buildings.geojson")
    if not path.exists():
        sys.exit("[ERRO] saida/overture_buildings.geojson nao encontrado.")
    with open(path, encoding="utf-8") as f:
        gj = json.load(f)
    feats = gj.get("features", [])
    if rua_filter:
        feats = [f for f in feats if rua_filter.lower() in
                 str(f.get("properties", {}).get("addr:street", "")).lower()]

    def dist_sq(f):
        try:
            c = f["geometry"]["coordinates"][0]
            blat, blon = geojson_centroid(c)
            return (blat - CENTER_LAT)**2 + (blon - CENTER_LON)**2
        except Exception:
            return 999
    feats.sort(key=dist_sq)

    if max_count:
        feats = feats[:max_count]
    return feats

def load_osm_streets():
    """Carrega pontos das vias do cache OSM para calcular heading."""
    path = Path("saida/osm_cache.json")
    if not path.exists():
        return []
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    # osm_cache.json é uma lista de elementos OSM
    elements = data if isinstance(data, list) else data.get("elements", [])
    points = []
    for el in elements:
        tags = el.get("tags", {})
        if "highway" in tags:
            # elementos way têm geometry, nodes têm lat/lon direto
            for nd in el.get("geometry", []):
                if nd and "lat" in nd:
                    points.append((nd["lat"], nd["lon"]))
            if "lat" in el:
                points.append((el["lat"], el["lon"]))
    return points

# ── Consulta Street View ──────────────────────────────────────────────────────
def sv_metadata(lat, lon, radius=50):
    """Retorna metadados do pano mais próximo. None se não houver."""
    params = {"location": f"{lat},{lon}", "radius": radius, "key": KEY}
    try:
        r = requests.get(META_BASE, params=params, timeout=8)
        d = r.json()
        if d.get("status") == "OK":
            return d
    except Exception:
        pass
    return None

def sv_image(lat, lon, heading, pitch=5):
    """Baixa a imagem Street View. Retorna bytes ou None."""
    params = {
        "size":    f"{IMG_W}x{IMG_H}",
        "location": f"{lat},{lon}",
        "heading": round(heading, 1),
        "fov":     FOV,
        "pitch":   pitch,
        "key":     KEY,
    }
    try:
        r = requests.get(SV_BASE, params=params, timeout=15)
        if r.status_code == 200 and r.headers.get("content-type", "").startswith("image"):
            return r.content
    except Exception:
        pass
    return None

# ── Loop principal ────────────────────────────────────────────────────────────
def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--max",  type=int, default=None, help="Máx. de edificações")
    parser.add_argument("--rua",  type=str, default=None, help="Filtrar por nome de rua")
    parser.add_argument("--skip-existing", action="store_true", default=True,
                        help="Pular casas já baixadas")
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # Carrega mapa já existente (retomada)
    sv_map = {}
    if MAP_FILE.exists():
        with open(MAP_FILE, encoding="utf-8") as f:
            sv_map = json.load(f)

    buildings = load_buildings(args.max, args.rua)
    street_pts = load_osm_streets()
    print(f"[+] {len(buildings)} edificacoes a processar | {len(street_pts)} pontos de rua carregados")

    ok = skip = fail = 0

    for i, feat in enumerate(buildings):
        bid = feat.get("id") or f"b{i}"
        out_file = OUT_DIR / f"{bid}.jpg"

        # Centroide da edificação
        try:
            coords = feat["geometry"]["coordinates"][0]
            blat, blon = geojson_centroid(coords)
        except Exception:
            fail += 1
            continue

        # Pula já baixado (mas garante que sv_map tem coords e path relativo)
        if out_file.exists() and bid in sv_map:
            sv_map[bid]["file"] = f"sv_textures/{bid}.jpg"
            sv_map[bid]["blat"] = blat
            sv_map[bid]["blon"] = blon
            sv_map[bid]["coords"] = coords
            skip += 1
            continue

        # Ponto na rua mais próximo
        if street_pts:
            dist2 = [(p, (p[0]-blat)**2 + (p[1]-blon)**2) for p in street_pts]
            dist2.sort(key=lambda x: x[1])
            slat, slon = dist2[0][0]
        else:
            slat, slon = blat, blon  # fallback: próprio ponto

        # Heading: de onde a câmera na rua aponta para a fachada
        hdg = bearing(slat, slon, blat, blon)

        # Verifica cobertura
        meta = sv_metadata(slat, slon, radius=40)
        if not meta:
            # tenta no centroide da casa
            meta = sv_metadata(blat, blon, radius=60)
        if not meta:
            fail += 1
            continue

        # Usa lat/lon do pano real (mais precisão)
        plat = meta["location"]["lat"]
        plon = meta["location"]["lng"]
        hdg  = bearing(plat, plon, blat, blon)

        # Baixa imagem com pitch leve para cima (+8) para focar na fachada
        img = sv_image(plat, plon, hdg, pitch=8)
        if img is None:
            fail += 1
            continue

        out_file.write_bytes(img)
        sv_map[bid] = {
            "file":    f"sv_textures/{bid}.jpg",
            "pano_id": meta.get("pano_id"),
            "date":    meta.get("date"),
            "cam_lat": plat,
            "cam_lon": plon,
            "heading": hdg,
            "blat":    blat,
            "blon":    blon,
            "coords":  coords,
        }
        ok += 1

        # Salva o mapa parcialmente a cada 25 casas
        if ok % 25 == 0:
            with open(MAP_FILE, "w", encoding="utf-8") as f:
                json.dump(sv_map, f, ensure_ascii=False, indent=2)
            print(f"  [{i+1}/{len(buildings)}] OK={ok} skip={skip} fail={fail}")

        # Rate limit gentil (5 req/s para não ultrapassar cota)
        time.sleep(0.2)

    # Salva mapa final
    with open(MAP_FILE, "w", encoding="utf-8") as f:
        json.dump(sv_map, f, ensure_ascii=False, indent=2)

    print(f"\n[+] Concluido!")
    print(f"    OK      : {ok} texturas baixadas")
    print(f"    Pulados : {skip} (ja existiam)")
    print(f"    Falhas  : {fail} (sem cobertura SV ou erro)")
    print(f"    Mapa    : {MAP_FILE}")

if __name__ == "__main__":
    main()
