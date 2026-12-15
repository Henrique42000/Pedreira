#!/usr/bin/env python3
"""
Gerador 3D Fiel à Realidade - Bairro Pedreira (Itabira/MG)
Todos os elementos são baseados em dados reais verificados:
  - Vias e traçados reais do OpenStreetMap com correção de nomes históricos de pássaros (Rua Pardal, Av. Luís Lott, etc.)
  - Campo de Futebol da Pedreira modelado no seu local real (leisure=pitch) com gramado e traves 3D
  - Edificações reais (1.521 pegadas do Overture Maps / satélite de alta precisão) com telhados 3D
  - Arborização 3D posicionada estritamente onde o satélite real (ArcGIS) comprova vegetação (ExG > 30), sem colidir com casas ou vias
  - Iluminação pública padronizada (padrão CEMIG em poste de concreto a cada 35m em lado único das vias)
  - Relevo topográfico real esculpido com corte e aterro e base sólida em diorama arquitetônico
"""
import argparse, json, math, os, sys, time, random

if sys.stdout and hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')
if sys.stderr and hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8')

import numpy as np
import requests
import trimesh
from PIL import Image, ImageDraw, ImageFont
from scipy.interpolate import RegularGridInterpolator
from scipy.ndimage import gaussian_filter, gaussian_filter1d, median_filter
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Polygon, box, MultiLineString, MultiPolygon, Point, MultiPoint
from shapely.ops import triangulate as triangulate_polygon, unary_union
from shapely.strtree import STRtree

OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
]
OPENTOPO = "https://api.opentopodata.org/v1/srtm30m"
HEADERS = {
    "User-Agent": "Modelo3D-Pedreira/3.1 (Mozilla/5.0 Windows NT 10.0; Win64; x64) OSM-3D-Builder",
    "Accept": "*/*",
}

# Largura real das vias em metros
LARGURA = {
    "motorway": 14.0, "trunk": 13.0, "primary": 12.0, "secondary": 9.0, "tertiary": 8.2,
    "residential": 7.2, "unclassified": 6.4, "living_street": 5.4, "service": 4.5,
    "track": 3.5, "pedestrian": 3.5, "footway": 2.0, "path": 1.6, "steps": 2.0,
    "cycleway": 2.2,
}

# Seção transversal das ruas urbanas, usada pelo asfalto e pelos recortes de
# junção para que a máscara bata exatamente com a pista modelada.
W_SARJETA = 0.30
W_MEIO_FIO = 0.13


def largura_asfalto(w, tipo):
    if tipo in ("primary", "trunk", "motorway"):
        return w
    calcada = 1.2 if w >= 6.0 else 0.75
    return max(2.8, w - 2 * (calcada + W_SARJETA + W_MEIO_FIO))

# Correção ortográfica de nomes de ruas com typos históricos no OSM
CORRECOES_NOMES = {
    "Rua Pardai": "Rua Pardal",
    "Travessa Pardai": "Travessa Pardal",
    "Rua Agui Branca": "Rua Águia Branca",
    "Rua Beija Flor": "Rua Beija-Flor",
    "Travessa Beja Flor": "Travessa Beija-Flor",
    "Rua João de Barro": "Rua João de Barro",
    "Rua Canário": "Rua Canário",
    "Rua Curió": "Rua Curió",
    "Rua Garça": "Rua Garça",
    "Rua Gavião": "Rua Gavião",
    "Rua Pássaro Preto": "Rua Pássaro Preto",
    "Rua Pássaro Verde": "Rua Pássaro Verde",
    "Travessa Pássaro Verde 2ª": "Travessa Pássaro Verde 2ª",
    "Rua Sabiá": "Rua Sabiá",
    "Travessa Canário": "Travessa Canário",
    "Travessa Gavião": "Travessa Gavião",
    "Travessa Luís Lott": "Travessa Luís Lott",
    "Avenida Luiz Lott": "Avenida Luís Lott",
    "MG-462": "Rodovia MG-462 (Anel Rodoviário / BR)",
}

CORES = {
    "saia": [36, 40, 48, 255],                  # Base de rocha / ardósia escura do diorama
    "asfalto": [40, 43, 48, 255],               # Asfalto viário escuro
    "calcadas": [196, 194, 186, 255],           # Concreto da calçada, já desgastado
    "meio_fio": [222, 218, 208, 255],           # Face vertical do meio-fio, concreto aparente
    "sarjeta": [176, 173, 164, 255],            # Sarjeta encardida junto ao asfalto
    "faixa_amarela": [245, 218, 55, 255],       # Linha de centro viária
    "faixa_branca": [250, 250, 250, 255],       # Linhas de bordo de acostamento da rodovia
    "vias_pedestres": [185, 168, 140, 255],     # Escadarias e vielas de pedestres
    "agua": [45, 120, 215, 255],                # Cursos d'água
    "paredes": [238, 234, 226, 255],            # Alvenaria residencial suave
    "telhados_colonial": [176, 70, 42, 255],    # Telha cerâmica colonial/terracota
    "telhados_lajes": [138, 142, 148, 255],     # Platibandas e lajes cinzas
    "arvores_tronco": [90, 62, 42, 255],        # Madeira escura
    "arvores_copa": [44, 128, 54, 255],         # Verde folhagem orgânica real
    "postes": [82, 86, 92, 255],                # Concreto / metal de poste CEMIG
    "campo_grama": [52, 138, 50, 255],          # Gramado do Campo da Pedreira
    "campo_linhas": [245, 245, 245, 255],       # Demarcação de cal branca
    "traves": [250, 250, 250, 255],             # Traves de futebol
}


def parse():
    p = argparse.ArgumentParser(description="Gerador 3D Real do Bairro Pedreira em Itabira/MG")
    p.add_argument("--lat", type=float, default=-19.5944, help="Latitude central (Pedreira, Itabira)")
    p.add_argument("--lon", type=float, default=-43.1938, help="Longitude central")
    p.add_argument("--raio", type=float, default=700, help="Metade do lado da área, em metros")
    p.add_argument("--grade", type=int, default=40, help="Pontos de elevação por lado na amostragem")
    p.add_argument("--exag", type=float, default=1.0, help="Escala vertical do relevo (1.0 = cotas sem exagero)")
    p.add_argument("--saida", default="saida", help="Pasta de saída")
    p.add_argument("--casas-geojson", default=None, help="Caminho opcional para arquivo GeoJSON com edificações")
    p.add_argument("--sem-arvores", action="store_true", help="Desativa vegetação 3D")
    p.add_argument("--sem-postes", action="store_true", help="Desativa postes de iluminação")
    p.add_argument("--usar-marcacoes-relevo", action="store_true",
                   help="Aplica temporariamente as marcações manuais azul/verde do usuário")
    p.add_argument("--usar-relevo-manual", action="store_true",
                   help="Aplica o delta do relevo editado à mão (saida/relevo_manual.json)")
    return p.parse_args()


class Proj:
    def __init__(s, lat0, lon0):
        s.lat0, s.lon0 = lat0, lon0
        s.kx = 111320 * math.cos(math.radians(lat0))
        s.ky = 110574

    def xy(s, lat, lon):
        return (lon - s.lon0) * s.kx, (lat - s.lat0) * s.ky

    def ll(s, x, y):
        return s.lat0 + y / s.ky, s.lon0 + x / s.kx


def utm23s_to_lonlat(x, y):
    """Inverse SIRGAS 2000 / UTM 23S for precise municipal WFS geometries."""
    a = 6378137.0
    e2 = 0.00669438002290
    ep2 = e2 / (1.0 - e2)
    k0 = 0.9996
    x = float(x) - 500000.0
    y = float(y) - 10000000.0
    m = y / k0
    mu = m / (a * (1-e2/4-3*e2**2/64-5*e2**3/256))
    e1 = (1.0 - math.sqrt(1.0-e2)) / (1.0 + math.sqrt(1.0-e2))
    phi1 = (mu + (3*e1/2-27*e1**3/32)*math.sin(2*mu)
            + (21*e1**2/16-55*e1**4/32)*math.sin(4*mu)
            + 151*e1**3/96*math.sin(6*mu)
            + 1097*e1**4/512*math.sin(8*mu))
    sin1, cos1, tan1 = math.sin(phi1), math.cos(phi1), math.tan(phi1)
    n1 = a / math.sqrt(1.0-e2*sin1*sin1)
    t1 = tan1*tan1
    c1 = ep2*cos1*cos1
    r1 = a*(1.0-e2)/(1.0-e2*sin1*sin1)**1.5
    d = x/(n1*k0)
    lat = phi1 - (n1*tan1/r1)*(d*d/2-(5+3*t1+10*c1-4*c1*c1-9*ep2)*d**4/24
            +(61+90*t1+298*c1+45*t1**2-252*ep2-3*c1*c1)*d**6/720)
    lon = math.radians(-45.0) + (d-(1+2*t1+c1)*d**3/6
            +(5-2*c1+28*t1-3*c1*c1+8*ep2+24*t1*t1)*d**5/120)/cos1
    return math.degrees(lon), math.degrees(lat)


def carregar_deltas_relevo(caminho):
    """Interpolador de delta (metros) para o relevo editado à mão.

    `aplicar_relevo_manual.py` grava a diferença entre a malha esculpida e a
    original. Somar essa diferença em `alt_bruta()` faz asfalto, sarjeta,
    meio-fio, calçada, talude, casas e árvores seguirem a edição juntos, sem
    criar degrau entre camadas.
    """
    doc = json.load(open(caminho, encoding="utf-8"))
    g = doc["grade"]
    nx, ny = int(g["nx"]), int(g["ny"])
    xs = float(g["x0"]) + np.arange(nx) * float(g["dx"])
    ys = float(g["y0"]) + np.arange(ny) * float(g["dy"])
    delta = np.asarray(doc["deltas_m"], dtype=float).reshape(ny, nx)
    interp = RegularGridInterpolator((ys, xs), delta, bounds_error=False, fill_value=0.0)
    resumo = doc.get("resumo", {})
    return interp, {"fonte": doc.get("fonte"), "grade": [nx, ny],
                    "delta_max_abs_m": resumo.get("delta_max_abs_m"),
                    "no_alterados": resumo.get("no_alterados")}


def suavizar_perfil_via(z_raw, station_m, highway):
    """Follow the mapped DEM, removing contour spikes without shifting the way.

    The former hard grade limiter clipped every sample against its neighbour.
    On a long steep street that integrates into metres of vertical drift: the
    same OSM node ended up 23.6 m below the crossing street. The profile now
    stays attached to the robust DEM and the junction nodes are equalised
    afterwards (exact node anchoring), so no 20 m cliff can appear.
    """
    limits = {
        "motorway": 0.06, "trunk": 0.06, "primary": 0.08,
        "secondary": 0.14, "tertiary": 0.16,
        "residential": 0.20, "unclassified": 0.20, "living_street": 0.18,
        "service": 0.18, "track": 0.20, "pedestrian": 0.18,
        "cycleway": 0.16, "footway": 0.22, "path": 0.24, "steps": 0.32,
    }
    smooth_span_m = {
        "motorway": 18.0, "trunk": 18.0, "primary": 18.0,
        "secondary": 14.0, "tertiary": 12.0,
        "residential": 12.0, "unclassified": 12.0, "living_street": 10.0,
        "service": 9.0, "track": 8.0, "pedestrian": 9.0,
        "cycleway": 9.0, "footway": 7.0, "path": 7.0, "steps": 2.0,
    }
    z_raw = np.asarray(z_raw, dtype=float)
    station_m = np.asarray(station_m, dtype=float)
    if len(z_raw) < 3:
        return z_raw.copy(), limits.get(highway, 0.10)
    ds = float(np.median(np.diff(station_m)))
    max_grade = limits.get(highway, 0.10)
    sigma = max(0.8, smooth_span_m.get(highway, 10.0) / (2.355 * max(ds, 0.1)))
    # Contour-to-contour interpolation leaves isolated one-sample spikes.
    # A wider median removes them; reflect padding keeps the ends on the DEM.
    robust = median_filter(z_raw, size=5, mode="nearest")
    smooth = gaussian_filter1d(robust, sigma=sigma, mode="reflect")
    # A road crossing a contour stack can inherit an impossible 100% wall.
    # Add smoothing until the 95th-percentile grade is plausible, stopping
    # before a genuinely steep hill is flattened.
    for _ in range(4):
        grade = np.abs(np.diff(smooth)) / np.maximum(np.diff(station_m), 1e-6)
        if np.percentile(grade, 95) <= 0.30:
            break
        sigma *= 1.6
        smooth = gaussian_filter1d(robust, sigma=sigma, mode="reflect")
    return smooth, max_grade


def concordar_curvas(line, raio=6.0, deflexao_min_graus=18.0):
    """Replace sharp vertices by tangent arcs so the ribbon offset never folds.

    A 110-degree vertex made the inner offset cross the outer one, producing
    near-vertical asphalt triangles and pushing curb/sidewalk over the lane.
    The arc is limited by the adjacent segment lengths and keeps the endpoints
    untouched, so shared OSM nodes and junction positions remain valid.
    """
    pts = []
    for c in line.coords:
        if not pts or math.hypot(c[0] - pts[-1][0], c[1] - pts[-1][1]) > 0.05:
            pts.append((float(c[0]), float(c[1])))
    if len(pts) < 3:
        return LineString(pts) if len(pts) >= 2 else line
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        ax, ay = pts[i - 1]
        bx, by = pts[i]
        cx, cy = pts[i + 1]
        v1 = np.array([ax - bx, ay - by])
        v2 = np.array([cx - bx, cy - by])
        l1 = float(np.linalg.norm(v1))
        l2 = float(np.linalg.norm(v2))
        if l1 < 1e-6 or l2 < 1e-6:
            continue
        cosang = float(np.clip(np.dot(v1, v2) / (l1 * l2), -1.0, 1.0))
        theta = math.acos(cosang)
        deflex = math.pi - theta
        if deflex < math.radians(deflexao_min_graus):
            if math.hypot(bx - out[-1][0], by - out[-1][1]) > 0.05:
                out.append((bx, by))
            continue
        tan_half = math.tan(theta / 2.0)
        t = raio / max(tan_half, 1e-6)
        t = min(t, 0.45 * min(l1, l2))
        if t < 0.05:
            out.append((bx, by))
            continue
        r_eff = t * tan_half
        center_dist = r_eff / max(math.sin(theta / 2.0), 1e-6)
        u1 = v1 / l1
        u2 = v2 / l2
        bis = u1 + u2
        nb = float(np.linalg.norm(bis))
        if nb < 1e-6:
            out.append((bx, by))
            continue
        center = np.array([bx, by]) + (bis / nb) * center_dist
        t1 = np.array([bx, by]) + u1 * t
        t2 = np.array([bx, by]) + u2 * t
        a1 = math.atan2(t1[1] - center[1], t1[0] - center[0])
        cross = v1[0] * v2[1] - v1[1] * v2[0]
        sweep = deflex if cross < 0 else -deflex
        nseg = max(2, int(math.ceil(abs(sweep) / math.radians(6.0))))
        out.append((float(t1[0]), float(t1[1])))
        for k in range(1, nseg):
            ang = a1 + sweep * k / nseg
            out.append((float(center[0] + r_eff * math.cos(ang)),
                        float(center[1] + r_eff * math.sin(ang))))
        out.append((float(t2[0]), float(t2[1])))
    out.append(pts[-1])
    return LineString(out)


def baixar_elevacao(proj, R, N, pasta):
    cache = os.path.join(pasta, "elevacao.json")
    xs = np.linspace(-R * 1.05, R * 1.05, N)
    ys = np.linspace(-R * 1.05, R * 1.05, N)
    chave = [proj.lat0, proj.lon0, R, N]
    if os.path.exists(cache):
        try:
            d = json.load(open(cache, "r", encoding="utf-8"))
            if d.get("chave") == chave:
                print("[+] Elevação topográfica real carregada do cache local.")
                return xs, ys, np.array(d["z"])
        except Exception:
            pass

    X, Y = np.meshgrid(xs, ys)
    pts = [proj.ll(x, y) for x, y in zip(X.ravel(), Y.ravel())]
    zs = []
    print(f"[*] Baixando {len(pts)} altitudes (~ {len(pts)//100} requisições)...")
    for i in range(0, len(pts), 100):
        lote = "|".join(f"{a:.6f},{b:.6f}" for a, b in pts[i:i + 100])
        for t in range(5):
            try:
                r = requests.get(OPENTOPO, params={"locations": lote}, headers=HEADERS, timeout=60)
                r.raise_for_status()
                res = r.json()["results"]
                zs += [(v["elevation"] if v["elevation"] is not None else np.nan) for v in res]
                break
            except Exception as ex:
                print("  erro na elevação, repetindo:", ex)
                time.sleep(3 * (t + 1))
        else:
            sys.exit("[-] Falha ao baixar elevação.")
        time.sleep(1.1)
    Z = np.array(zs, dtype=float).reshape(len(ys), len(xs))
    if np.isnan(Z).any():
        Z = np.where(np.isnan(Z), np.nanmean(Z), Z)
    json.dump({"chave": chave, "z": Z.tolist()}, open(cache, "w", encoding="utf-8"))
    return xs, ys, Z


def baixar_osm(proj, R, pasta):
    cache = os.path.join(pasta, "osm_cache.json")
    if os.path.exists(cache):
        try:
            elems = json.load(open(cache, "r", encoding="utf-8"))
            if len(elems) > 0:
                print("[+] Dados vetoriais do OpenStreetMap (ruas e campos) carregados do cache local.")
                return elems
        except Exception:
            pass

    m = R * 1.05
    s, w = proj.ll(-m, -m)
    n, e = proj.ll(m, m)
    bb = f"{s},{w},{n},{e}"
    q = f"""[out:json][timeout:90];(
    way["highway"]({bb}); way["building"]({bb}); way["waterway"]({bb});
    way["natural"="water"]({bb}); node["amenity"]({bb}); way["amenity"]({bb});
    way["leisure"]({bb}); node["place"]({bb});
    );out geom tags;"""

    for ep in OVERPASS_ENDPOINTS:
        print(f"[*] Consultando servidor OSM: {ep}...")
        for t in range(2):
            try:
                r = requests.post(ep, data={"data": q}, headers=HEADERS, timeout=120)
                r.raise_for_status()
                res = r.json().get("elements", [])
                json.dump(res, open(cache, "w", encoding="utf-8"))
                return res
            except Exception as ex:
                print(f"  erro ({ep}): {ex}")
                time.sleep(3 * (t + 1))
    sys.exit("[-] Não foi possível baixar dados do OpenStreetMap.")


def baixar_ortofoto(proj, R, pasta):
    sat_path = os.path.join(pasta, "satelite.png")
    if os.path.exists(sat_path) and os.path.getsize(sat_path) > 100000:
        print("[+] Ortofoto de satélite real carregada do cache local (2048x2048).")
        return sat_path

    s, w = proj.ll(-R, -R)
    n, e = proj.ll(R, R)
    url = (f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?"
           f"bbox={w:.6f},{s:.6f},{e:.6f},{n:.6f}&bboxSR=4326&imageSR=4326&size=2048,2048&format=png&f=image")
    print("[*] Baixando foto de satélite de alta resolução (2048x2048)...")
    try:
        r = requests.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=60)
        if r.status_code == 200 and "image" in r.headers.get("content-type", ""):
            with open(sat_path, "wb") as f:
                f.write(r.content)
            print(f"[+] Ortofoto de satélite salva com sucesso ({len(r.content) // 1024} KB).")
            return sat_path
    except Exception as ex:
        print("[-] Aviso: Não foi possível obter a ortofoto de satélite:", ex)
    return None


def criar_pbr_material(cor_rgba, metallic=0.05, roughness=0.85):
    return trimesh.visual.material.PBRMaterial(
        baseColorFactor=[c / 255.0 for c in cor_rgba],
        metallicFactor=metallic,
        roughnessFactor=roughness
    )


def aplicar_cor_material(mesh, cor_rgba, metallic=0.05, roughness=0.85):
    mesh.visual.vertex_colors = [cor_rgba] * len(mesh.vertices)
    mesh.visual.material = criar_pbr_material(cor_rgba, metallic, roughness)


def juntar_meshes(lista_vf):
    if not lista_vf:
        return None
    vs, fs, off = [], [], 0
    for v, f in lista_vf:
        vs.append(v)
        fs.append(f + off)
        off += len(v)
    return trimesh.Trimesh(np.vstack(vs), np.vstack(fs), process=False)


def main():
    a = parse()
    os.makedirs(a.saida, exist_ok=True)
    R = a.raio
    proj = Proj(a.lat, a.lon)

    random.seed(42)
    np.random.seed(42)

    # 1. Carregar altimetria real
    xs, ys, Z = baixar_elevacao(proj, R, a.grade, a.saida)
    Z = gaussian_filter(Z, sigma=1.0)
    zmin = Z.min()
    interp_dem = RegularGridInterpolator((ys, xs), (Z - zmin) * a.exag,
                                         bounds_error=False, fill_value=None)

    def alt_dem(x, y):
        x = np.atleast_1d(x); y = np.atleast_1d(y)
        return interp_dem(np.column_stack([y, x]))

    # The Geoportal contour layer carries surveyed 1 m elevation intervals.
    # Use it to build the local terrain surface; SRTM remains the fallback
    # where contours do not cover the model or their interpolation is unsupported.
    contour_file = os.path.join(a.saida, "referencias_satelite",
        "geoportal_leg_rel_curva_nivel_curva_nivel_pedreira.geojson")
    interp_curvas = None
    arvore_curvas = None
    deslocamento_curvas = 0.0
    if os.path.exists(contour_file):
        doc = json.load(open(contour_file, "r", encoding="utf-8"))
        pontos_xy, cotas = [], []
        curvas_rejeitadas_srtm = []
        margem = R * 1.25
        for feat in doc.get("features", []):
            prop = feat.get("properties") or {}
            cota = prop.get("cvr_cota")
            geom = feat.get("geometry") or {}
            if cota is None or geom.get("type") not in ("LineString", "MultiLineString"):
                continue
            lines = [geom["coordinates"]] if geom["type"] == "LineString" else geom["coordinates"]
            for coords_utm in lines:
                if len(coords_utm) < 2:
                    continue
                line_utm = LineString([(p[0], p[1]) for p in coords_utm])
                if line_utm.length < 1.0:
                    continue
                # Remove malformed contour records whose elevation is far
                # outside the local SRTM envelope. The Geoportal layer has
                # three isolated 937 m lines in terrain around 735–740 m;
                # feeding those into interpolation creates artificial cliffs.
                check_stations = np.linspace(0.0, line_utm.length,
                    min(9, max(2, int(line_utm.length / 30.0) + 1)))
                checks_xy = []
                for station in check_stations:
                    east, north = line_utm.interpolate(float(station)).coords[0]
                    lon, lat = utm23s_to_lonlat(east, north)
                    xx, yy = proj.xy(lat, lon)
                    if abs(xx) <= R and abs(yy) <= R:
                        checks_xy.append((xx, yy))
                if len(checks_xy) >= 2:
                    check_xy = np.asarray(checks_xy)
                    srtm_abs = alt_dem(check_xy[:, 0], check_xy[:, 1]) + zmin
                    residual = float(cota) - srtm_abs
                    if abs(float(np.median(residual))) > 60.0:
                        curvas_rejeitadas_srtm.append({"id":prop.get("id"),
                            "cota_m":float(cota),
                            "diferenca_mediana_srtm_m":round(float(np.median(residual)),2)})
                        continue
                # Sample along the contour at 4 m intervals to keep the TIN
                # manageable while retaining the mapped one-metre isolines.
                stations = np.arange(0.0, line_utm.length, 4.0)
                if not len(stations) or line_utm.length - stations[-1] > 1.0:
                    stations = np.append(stations, line_utm.length)
                for station in stations:
                    east, north = line_utm.interpolate(float(station)).coords[0]
                    lon, lat = utm23s_to_lonlat(east, north)
                    xx, yy = proj.xy(lat, lon)
                    if abs(xx) <= margem and abs(yy) <= margem:
                        pontos_xy.append((xx, yy))
                        cotas.append(float(cota))
        if len(pontos_xy) >= 100:
            xy = np.asarray(pontos_xy, dtype=np.float64)
            elev = np.asarray(cotas, dtype=np.float64)
            # Merge repeated contour vertices before Delaunay triangulation.
            rounded = np.round(xy, 1)
            unique_xy, inverse = np.unique(rounded, axis=0, return_inverse=True)
            sums = np.bincount(inverse, weights=elev)
            counts = np.bincount(inverse)
            unique_z = sums / counts
            # A global Delaunay triangulation across disconnected contour lines
            # can join unrelated mountain faces and create impossible vertical
            # spikes. Interpolate locally from nearby sampled isolines instead.
            interp_curvas = cKDTree(unique_xy)
            arvore_curvas = interp_curvas
            # Contour and SRTM vertical datums can have a constant offset.
            # Align their median levels before blending, preserving contour relief.
            stride = max(1, len(unique_xy) // 12000)
            sample_xy = unique_xy[::stride]
            sample_contour_z = unique_z[::stride] * a.exag
            offset_samples = alt_dem(sample_xy[:, 0], sample_xy[:, 1]) - sample_contour_z
            deslocamento_curvas = float(np.median(offset_samples[np.isfinite(offset_samples)]))
            print(f"[+] Curvas Geoportal: {len(unique_xy):,} pontos; cotas alinhadas ao SRTM por {deslocamento_curvas:.2f} m.")
            json.dump({"fonte_curvas":os.path.relpath(contour_file),
                       "fonte_preenchimento":"saida/elevacao.json (OpenTopoData SRTM30m)",
                       "metodo":"curvas municipais amostradas ao longo das linhas e interpoladas localmente por distancia inversa ponderada; mistura suave com SRTM longe das curvas",
                       "intervalo_amostragem_curvas_m":4.0,
                       "pontos_curvas_usados":int(len(unique_xy)),
                       "cota_geoportal_min_m":float(unique_z.min()),
                       "cota_geoportal_max_m":float(unique_z.max()),
                       "deslocamento_vertical_para_alinhamento_srtm_m":round(deslocamento_curvas,3),
                       "influencia_total_ate_distancia_curva_m":55.0,
                       "transicao_borda_m":35.0,
                       "escala_vertical_relevo":float(a.exag),
                       "datum_vertical_confirmado":False,
                       "curvas_rejeitadas_como_outliers_srtm":curvas_rejeitadas_srtm},
                      open(os.path.join(a.saida,"fonte_relevo_terreno.json"),"w",encoding="utf-8"),
                      ensure_ascii=False,indent=2)

    def alt_bruta(x, y):
        x = np.atleast_1d(x); y = np.atleast_1d(y)
        dem = alt_dem(x, y)
        if interp_curvas is None:
            return dem
        pts = np.column_stack([x, y])
        dist_k, idx_k = interp_curvas.query(pts, k=min(12, len(unique_xy)))
        if np.ndim(dist_k) == 1:
            dist_k = dist_k[:, None]
            idx_k = idx_k[:, None]
        weights = 1.0 / np.maximum(dist_k, 0.35) ** 2
        zc = np.sum(weights * (unique_z[idx_k] * a.exag), axis=1) / np.sum(weights, axis=1)
        zc += deslocamento_curvas
        dist = dist_k[:, 0]
        # Full contour influence near surveyed lines, then a 35 m feather to
        # avoid a hard terrain seam where the Geoportal coverage ends.
        t = np.clip((90.0 - dist) / 35.0, 0.0, 1.0)
        weight = t * t * (3.0 - 2.0 * t)
        return dem * (1.0 - weight) + zc * weight

    interp_delta = None
    if a.usar_relevo_manual:
        caminho_relevo_manual = os.path.join(a.saida, "relevo_manual.json")
        if os.path.exists(caminho_relevo_manual):
            interp_delta, resumo_delta = carregar_deltas_relevo(caminho_relevo_manual)
            print(f"[+] Relevo manual aplicado: {caminho_relevo_manual} | grade {resumo_delta['grade']} | "
                  f"delta máximo {resumo_delta['delta_max_abs_m']} m | nós alterados {resumo_delta['no_alterados']} "
                  f"| fonte {resumo_delta['fonte']}")
            if a.exag != 1.0:
                print("[!] O delta manual é medido em metros absolutos; com --exag != 1 a base muda "
                      "e a edição perde o sentido. Use --exag 1.0.")
        else:
            print(f"[!] --usar-relevo-manual: {caminho_relevo_manual} não existe; relevo segue automático.")

    alt_bruta_base = alt_bruta

    def alt_bruta(x, y):
        z = alt_bruta_base(x, y)
        if interp_delta is None:
            return z
        xa, ya = np.broadcast_arrays(np.atleast_1d(np.asarray(x, float)),
                                     np.atleast_1d(np.asarray(y, float)))
        delta = interp_delta(np.column_stack([ya.ravel(), xa.ravel()]))
        return z + delta.reshape(np.shape(z))

    # 2. Carregar dados vetoriais (OSM)
    elems = baixar_osm(proj, R, a.saida)
    print(f"[+] {len(elems)} elementos vetoriais carregados.")

    # 3. Baixar/Carregar Ortofoto de Satélite Real
    sat_path = baixar_ortofoto(proj, R, a.saida)

    area = box(-R, -R, R, R)

    def coords(el):
        return [proj.xy(g["lat"], g["lon"]) for g in el.get("geometry", [])]

    def partes_linha(g):
        g = g.intersection(area)
        if g.is_empty: return []
        if isinstance(g, LineString): return [g]
        if isinstance(g, MultiLineString): return list(g.geoms)
        return [x for x in getattr(g, "geoms", []) if isinstance(x, LineString)]

    def partes_poly(g):
        if not g.is_valid: g = g.buffer(0)
        g = g.intersection(area)
        if g.is_empty: return []
        if isinstance(g, Polygon): return [g]
        if isinstance(g, MultiPolygon): return list(g.geoms)
        return [x for x in getattr(g, "geoms", []) if isinstance(x, Polygon)]

    def geoportal_geom_local(geom):
        """Convert a Geoportal EPSG:31983 polygon/line geometry into model metres."""
        if not geom:
            return None
        gtype = geom.get("type")
        coords_geo = geom.get("coordinates", [])
        def ring_local(ring):
            return [proj.xy(*utm23s_to_lonlat(p[0], p[1])[::-1]) for p in ring]
        if gtype == "Polygon":
            if not coords_geo: return None
            return Polygon(ring_local(coords_geo[0]), [ring_local(r) for r in coords_geo[1:]])
        if gtype == "MultiPolygon":
            polygons = [Polygon(ring_local(p[0]), [ring_local(r) for r in p[1:]])
                        for p in coords_geo if p]
            return unary_union(polygons) if polygons else None
        if gtype == "LineString":
            return LineString(ring_local(coords_geo))
        if gtype == "MultiLineString":
            return unary_union([LineString(ring_local(line)) for line in coords_geo if len(line) >= 2])
        return None

    # -------------------------------------------------------------
    # 4. CARVING DE TERRENO (CORTE E ATERRO DAS VIAS COM TALUDES)
    # -------------------------------------------------------------
    print("[*] Calculando escavação e corte/aterro das vias reais de Pedreira...")
    road_pts = []
    road_widths = []
    road_zs = []
    road_profiles_audit = []
    vias_geoms = []
    vias_osm_id = []
    road_profile_by_geom = {}
    road_tags_by_geom = {}
    road_audit_by_geom = {}
    road_regular_stations = []

    vistos = set()
    for el in elems:
        if el["id"] in vistos and el["type"] == "way":
            continue
        vistos.add(el["id"])
        tags = el.get("tags", {})
        if "highway" not in tags:
            continue

        tipo = tags["highway"]
        w = LARGURA.get(tipo)
        if w is None:
            continue

        c = coords(el)
        if len(c) < 2:
            continue

        nome_original = tags.get("name") or tags.get("ref")
        nome_corrigido = CORRECOES_NOMES.get(nome_original, nome_original) if nome_original else None

        for parte in partes_linha(LineString(c)):
            p = concordar_curvas(parte)
            if p.is_empty or p.length < 2:
                continue
            vias_geoms.append((p, w, tipo, nome_corrigido))
            vias_osm_id.append(el["id"])
            road_tags_by_geom[id(p)] = dict(tags)

            n_samples = max(2, int(p.length / 3.0) + 1)
            dist_samples = np.linspace(0, p.length, n_samples)
            pts_line = np.array([p.interpolate(d).coords[0] for d in dist_samples])

            z_raw = alt_bruta(pts_line[:, 0], pts_line[:, 1])
            z_smooth, max_grade = suavizar_perfil_via(z_raw, dist_samples, tipo)
            road_profile_by_geom[id(p)] = (dist_samples, z_smooth)
            raw_grade = np.abs(np.diff(z_raw) / np.diff(dist_samples)) * 100.0
            final_grade = np.abs(np.diff(z_smooth) / np.diff(dist_samples)) * 100.0
            road_profiles_audit.append({
                "via": nome_corrigido, "tipo": tipo, "comprimento_m": round(float(p.length), 1),
                "limite_inclinacao_pct": round(max_grade * 100.0, 1),
                "inclinacao_p95_bruta_pct": round(float(np.percentile(raw_grade, 95)), 1) if len(raw_grade) else 0.0,
                "inclinacao_max_bruta_pct": round(float(np.max(raw_grade)), 1) if len(raw_grade) else 0.0,
                "inclinacao_p95_modelada_pct": round(float(np.percentile(final_grade, 95)), 1) if len(final_grade) else 0.0,
                "inclinacao_max_modelada_pct": round(float(np.max(final_grade)), 1) if len(final_grade) else 0.0,
                "desnivel_bruto_m": round(float(np.ptp(z_raw)), 2),
                "desnivel_modelado_m": round(float(np.ptp(z_smooth)), 2),
            })
            road_audit_by_geom[id(p)] = road_profiles_audit[-1]

            road_pts.append(pts_line)
            road_widths.append(np.full(len(pts_line), w))
            road_zs.append(z_smooth)
            road_regular_stations.append(dist_samples)

    # ── Rede de nós: todas as vias que compartilham um ponto recebem a mesma
    # cota. O método antigo reconciliava só pares com diferença ≤ 1,2 m e
    # preservava o resto; três vias num mesmo nó ficavam com até 23,6 m de
    # degrau. Agora a cota do nó é a média das bases e é ancorada exatamente
    # dentro do perfil de cada via, em ambas as direções, com interpolação
    # linear da correção entre nós vizinhos.
    junction_pairs = []
    junction_refs = []
    node_data = {}
    for i, (line_a, _, _, _) in enumerate(vias_geoms):
        tags_a = road_tags_by_geom.get(id(line_a), {})
        if tags_a.get("bridge") in ("yes", "true", "viaduct") or tags_a.get("tunnel") in ("yes", "true"):
            continue
        for j in range(i + 1, len(vias_geoms)):
            line_b = vias_geoms[j][0]
            tags_b = road_tags_by_geom.get(id(line_b), {})
            if tags_b.get("bridge") in ("yes", "true", "viaduct") or tags_b.get("tunnel") in ("yes", "true"):
                continue
            if str(tags_a.get("layer", "0")) != str(tags_b.get("layer", "0")) or not line_a.intersects(line_b):
                continue
            crossing = line_a.intersection(line_b)
            if isinstance(crossing, Point):
                points = [crossing]
            elif isinstance(crossing, MultiPoint):
                points = list(crossing.geoms)
            else:
                points = [g for g in getattr(crossing, "geoms", []) if isinstance(g, Point)]
            for point in points:
                key = (round(point.x, 2), round(point.y, 2))
                node = node_data.setdefault(key, {"xy": [round(point.x, 3), round(point.y, 3)],
                                                  "members": {}})
                da, db = float(line_a.project(point)), float(line_b.project(point))
                node["members"].setdefault(i, []).append(da)
                node["members"].setdefault(j, []).append(db)
                junction_refs.append((len(junction_pairs), i, j, key))
                za = float(np.interp(da, *road_profile_by_geom[id(line_a)]))
                zb = float(np.interp(db, *road_profile_by_geom[id(line_b)]))
                junction_pairs.append({
                    "diferenca_cotas_m": round(abs(za - zb), 3),
                    "xy": [round(point.x, 2), round(point.y, 2)],
                    "via_a": vias_geoms[i][3], "via_b": vias_geoms[j][3],
                    "ajustado": True,
                })

    # Altura-alvo de cada nó = média das bases de todas as vias que passam nele.
    # A média é robusta porque as bases seguem o mesmo DEM; o que divergia era
    # o recorte de inclinação antigo, já removido.
    node_targets = {}
    node_station_targets = {}
    for key, node in node_data.items():
        values = []
        for way_i, stations in node["members"].items():
            station = float(np.mean(stations))
            ps, pz = road_profile_by_geom[id(vias_geoms[way_i][0])]
            values.append(float(np.interp(station, ps, pz)))
        target = float(np.mean(values))
        node_targets[key] = target
        for way_i, stations in node["members"].items():
            station = float(np.mean(stations))
            node_station_targets.setdefault(way_i, []).append((station, target))

    junction_stations_by_geom = {}
    max_road_adjustment = 0.0
    for i, (line, _, _, _) in enumerate(vias_geoms):
        ps, old_profile = road_profile_by_geom[id(line)]
        entries = sorted(node_station_targets.get(i, []))
        if not entries:
            junction_stations_by_geom[id(line)] = np.array([])
            continue
        # Um nó por estaca; se dois nós caem na mesma estaca, usa a média.
        by_station = {}
        for station, target in entries:
            by_station.setdefault(round(station, 4), []).append(target)
        node_st = np.array(sorted(by_station), dtype=float)
        node_tg = np.array([float(np.mean(by_station[round(s, 4)])) for s in node_st])
        stations = np.unique(np.concatenate([ps, node_st]))
        base = np.interp(stations, ps, old_profile)
        base_at_nodes = np.interp(node_st, ps, old_profile)
        correction = np.interp(stations, node_st, node_tg - base_at_nodes)
        profile = base + correction
        max_road_adjustment = max(max_road_adjustment,
                                  float(np.max(np.abs(correction))))
        road_profile_by_geom[id(line)] = (stations, profile)
        # A malha usa estações de 1,25 m (com os nós forçados como vértices);
        # o carve do terreno continua usando as estações regulares de 3 m.
        road_zs[i] = np.interp(road_regular_stations[i], stations, profile)
        junction_stations_by_geom[id(line)] = node_st
        grades = np.abs(np.diff(road_zs[i]) / np.maximum(np.diff(road_regular_stations[i]), 1e-6)) * 100.0
        audit_row = road_audit_by_geom[id(line)]
        audit_row["inclinacao_p95_modelada_pct"] = round(float(np.percentile(grades, 95)), 2) if len(grades) else 0.0
        audit_row["inclinacao_max_modelada_pct"] = round(float(np.max(grades)), 2) if len(grades) else 0.0
        audit_row["estaca_maior_inclinacao_m"] = round(float(road_regular_stations[i][int(np.argmax(grades))]), 2) if len(grades) else 0.0
        audit_row["desnivel_modelado_m"] = round(float(np.ptp(profile)), 2)

    before = [pair["diferenca_cotas_m"] for pair in junction_pairs]
    after = []
    for pair_i, i, j, key in junction_refs:
        ps, pz = road_profile_by_geom[id(vias_geoms[i][0])]
        # A cota de ambos no nó agora é exatamente node_targets[key]; a
        # conferência reconstrói o valor no ponto para detectar erros de índice.
        za = float(np.interp(node_data[key]["members"][i][0], ps, pz))
        psk, pzk = road_profile_by_geom[id(vias_geoms[j][0])]
        zb = float(np.interp(node_data[key]["members"][j][0], psk, pzk))
        delta = abs(za - zb)
        after.append(delta)
        junction_pairs[pair_i]["diferenca_cotas_m_depois"] = round(delta, 4)
    junction_audit = {
        "cruzamentos_analisados": len(junction_pairs),
        "nos_compartilhados": len(node_data),
        "diferenca_maxima_antes_m": round(max(before, default=0.0), 3),
        "diferenca_p95_antes_m": round(float(np.percentile(before, 95)), 3) if before else 0.0,
        "diferenca_maxima_depois_m": round(max(after, default=0.0), 4),
        "diferenca_p95_depois_m": round(float(np.percentile(after, 95)), 4) if after else 0.0,
        "cruzamentos_ajustados": len(junction_pairs),
        "maior_ajuste_vertical_no_perfil_m": round(max_road_adjustment, 3),
        "metodo": "cota do nó = média das bases; correção linear ancorada em todos os nós compartilhados",
    }
    print(f"[+] Cruzamentos: {len(junction_pairs)} em {len(node_data)} nós; "
          f"degrau máx. antes {junction_audit['diferenca_maxima_antes_m']:.2f} m, "
          f"depois {junction_audit['diferenca_maxima_depois_m']:.4f} m; "
          f"maior correção {max_road_adjustment:.2f} m.")

    json.dump({"fonte_altimetria":"curvas do Geoportal com preenchimento SRTM",
               "metodo":"perfil sobre o DEM com picos removidos; cotas dos nós compartilhados ancoradas em rede",
               "ajuste_cruzamentos":junction_audit,
               "cruzamentos":junction_pairs,
               "perfis":road_profiles_audit},
              open(os.path.join(a.saida,"perfis_viarios_auditoria.json"),"w",encoding="utf-8"),
              ensure_ascii=False,indent=2)

    # Resolução da malha do terreno (260x260 = 67.600 células) — alta qualidade
    # A finer terrain grid lets mapped court/field pads meet their boundaries
    # without leaving large DEM triangles crossing the level surface.
    M = 400
    gx = np.linspace(-R, R, M)
    gy = np.linspace(-R, R, M)
    GX, GY = np.meshgrid(gx, gy)
    GZ_final = alt_bruta(GX.ravel(), GY.ravel()).reshape(M, M)

    tree_roads = None
    all_road_pts = None
    all_road_w = None

    if road_pts:
        all_road_pts = np.vstack(road_pts)
        all_road_w = np.concatenate(road_widths)
        all_road_z = np.concatenate(road_zs)

        tree_roads = cKDTree(all_road_pts)
        pts_grid = np.column_stack([GX.ravel(), GY.ravel()])

        blend_radius = 9.0  # metros de transição suave dos taludes (mais realista)
        max_dist_search = float(all_road_w.max() / 2.0 + blend_radius)

        dists, idxs = tree_roads.query(pts_grid, distance_upper_bound=max_dist_search)
        valid = dists < max_dist_search

        gz_flat = GZ_final.ravel()
        for i_pt in np.where(valid)[0]:
            d = dists[i_pt]
            idx_near = idxs[i_pt]
            half_w = all_road_w[idx_near] / 2.0
            z_road = all_road_z[idx_near]
            z_nat = gz_flat[i_pt]

            if d <= half_w:
                gz_flat[i_pt] = z_road
            else:
                # Cosine easing: suave entre asfalto e terreno natural
                alpha = min(1.0, (d - half_w) / blend_radius)
                s = 0.5 * (1.0 - math.cos(math.pi * alpha))
                gz_flat[i_pt] = z_road * (1.0 - s) + z_nat * s

        GZ_final = gz_flat.reshape(M, M)
        # Suavização final leve: remove artefatos angulosos do terreno esculpido
        GZ_final = gaussian_filter(GZ_final, sigma=0.4)
        # Reapply the road cut after smoothing, which otherwise pulls hillside
        # samples back up into the paved corridor.
        gz_flat = GZ_final.ravel()
        for i_pt in np.where(valid)[0]:
            if dists[i_pt] <= all_road_w[idxs[i_pt]] / 2.0:
                gz_flat[i_pt] = all_road_z[idxs[i_pt]] - 0.025
        GZ_final = gz_flat.reshape(M, M)

    # Sports courts and pitches are engineered level pads. The source terrain
    # is only SRTM, so it can slope across even these mapped flat surfaces.
    # Level them from the official municipal 1:1000 polygons and blend the
    # grade over a short apron outside each footprint.
    flat_sites_file = os.path.join(a.saida, "referencias_satelite",
        "geoportal_edgv_1000_campo_quadra_poligono_pedreira.geojson")
    flat_site_audit = []
    if os.path.exists(flat_sites_file):
        flat_sites = json.load(open(flat_sites_file, "r", encoding="utf-8")).get("features", [])
        for feat in flat_sites:
            props = feat.get("properties") or {}
            kind = props.get("LAYER")
            if kind not in ("CL_CAMPO_DE_FUTEBOL", "CL_QUADRA_DE_ESPORTE"):
                continue
            geom = feat.get("geometry") or {}
            polygons = geom.get("coordinates", [])
            if geom.get("type") == "Polygon":
                polygons = [polygons]
            elif geom.get("type") != "MultiPolygon":
                continue
            for polygon_coords in polygons:
                if not polygon_coords or not polygon_coords[0]:
                    continue
                local_rings = [[proj.xy(*utm23s_to_lonlat(east, north)[::-1])
                                for east, north, *_ in ring]
                               for ring in polygon_coords]
                site = Polygon(local_rings[0], local_rings[1:])
                if not site.is_valid:
                    site = site.buffer(0)
                if site.is_empty or site.area < 40.0:
                    continue
                apron = 7.0
                minx, miny, maxx, maxy = site.bounds
                ix = np.where((gx >= minx-apron) & (gx <= maxx+apron))[0]
                iy = np.where((gy >= miny-apron) & (gy <= maxy+apron))[0]
                if not len(ix) or not len(iy):
                    continue
                site_mask = np.zeros((len(iy), len(ix)), dtype=bool)
                natural = GZ_final[np.ix_(iy, ix)].copy()
                # The grid is 3.5 m; point-in-polygon tests keep the apron and
                # the actual level pad separate from nearby natural slopes.
                for jy, gj in enumerate(iy):
                    for jx, gi in enumerate(ix):
                        site_mask[jy, jx] = site.covers(Point(float(gx[gi]), float(gy[gj])))
                if not site_mask.any():
                    continue
                target_z = float(np.median(natural[site_mask]))
                updated = natural.copy()
                for jy, gj in enumerate(iy):
                    for jx, gi in enumerate(ix):
                        point = Point(float(gx[gi]), float(gy[gj]))
                        if site_mask[jy, jx]:
                            updated[jy, jx] = target_z
                        else:
                            distance = site.distance(point)
                            if distance >= apron:
                                continue
                            # Preserve a road cut if a mapped pitch happens to
                            # touch the carriageway.
                            flat_i = gj * M + gi
                            if road_pts and valid[flat_i] and dists[flat_i] <= all_road_w[idxs[flat_i]] / 2.0:
                                continue
                            t = distance / apron
                            blend = t*t*(3.0 - 2.0*t)
                            updated[jy, jx] = target_z*(1.0-blend) + natural[jy, jx]*blend
                GZ_final[np.ix_(iy, ix)] = updated
                flat_site_audit.append({
                    "source_id": feat.get("id"), "class": kind,
                    "name": (props.get("NOME") or "").strip(),
                    "area_m2": round(float(site.area), 2),
                    "target_z_model_m": round(target_z, 3),
                    "relief_removed_m": round(float(natural[site_mask].max()-natural[site_mask].min()), 3),
                    "grid_nodes_levelled": int(site_mask.sum()),
                    "transition_apron_m": apron
                })
        if flat_site_audit:
            json.dump({"source": os.path.relpath(flat_sites_file),
                       "method": "terrain grid set to median local elevation inside official sports footprint; smooth 7 m transition outside; road cut has priority",
                       "areas": flat_site_audit},
                      open(os.path.join(a.saida, "areas_planas_niveladas.json"), "w", encoding="utf-8"),
                      ensure_ascii=False, indent=2)
            print(f"[+] Superfícies esportivas niveladas: {len(flat_site_audit)} (campo/quadras municipais 1:1000).")

    # Flat sports-site pads are applied after the first road cut. Reassert the
    # road corridor as the final terrain operation so a court/pitch polygon
    # cannot raise DEM vertices through an asphalt surface.
    road_nodes_recut = 0
    if road_pts:
        candidate_nodes = np.flatnonzero(valid)
        inside_road = dists[candidate_nodes] <= all_road_w[idxs[candidate_nodes]] / 2.0
        road_nodes = candidate_nodes[inside_road]
        GZ_final.ravel()[road_nodes] = all_road_z[idxs[road_nodes]] - 0.025
        road_nodes_recut = int(len(road_nodes))
        print(f"[+] Corte viário reaplicado após nivelar campos/quadras: {road_nodes_recut} vértices do terreno.")

    # User-marked blue road segments are level pads; green segments preserve
    # the natural incline. The annotations are georeferenced from the supplied
    # satellite image and matched to nearby OSM road centerlines.
    user_flat_patches = []
    user_slope_corridors = []
    user_terrain_audit = []
    user_marks_path = os.path.join(a.saida, "referencias_satelite", "marcacao_usuario_relevo.geojson")
    if os.path.exists(user_marks_path) and a.usar_marcacoes_relevo:
        from shapely import contains_xy, points as shapely_points, distance as shapely_distance
        mark_doc = json.load(open(user_marks_path, "r", encoding="utf-8"))
        normalized_marks = []
        for feature in mark_doc.get("features", []):
            geom = feature.get("geometry", {})
            lines = geom.get("coordinates", [])
            if geom.get("type") == "MultiLineString":
                for n, line_coords in enumerate(lines):
                    copy = dict(feature); copy["id"] = f"{feature.get('id','mark')}_{n+1}"
                    copy["geometry"] = {"type":"LineString","coordinates":line_coords}
                    normalized_marks.append(copy)
            else:
                normalized_marks.append(feature)
        # The QGIS-editable GeoJSON can classify a complete mapped OSM way.
        # These entries are additive; the exact blue/green hand traces above
        # remain authoritative where both layers cover the same street.
        editable_roads_path = os.path.join(a.saida, "referencias_satelite", "ruas_area_marcacao.geojson")
        if os.path.exists(editable_roads_path):
            editable_doc = json.load(open(editable_roads_path, "r", encoding="utf-8"))
            for feature in editable_doc.get("features", []):
                if not str(feature.get("id", "")).startswith("R"):
                    continue
                props = feature.get("properties", {})
                cls = props.get("classe_relevo")
                if cls not in ("plano", "inclinacao"):
                    continue
                geom = feature.get("geometry", {})
                lines = geom.get("coordinates", [])
                if geom.get("type") == "MultiLineString":
                    line_parts = lines
                elif geom.get("type") == "LineString":
                    line_parts = [lines]
                else:
                    continue
                for n, line_coords in enumerate(line_parts):
                    normalized_marks.append({"id":f"{feature.get('id')}_edit_{n+1}",
                        "properties":{"classe":cls,"fonte":"ruas_area_marcacao.geojson",
                            "nome":props.get("nome")},
                        "geometry":{"type":"LineString","coordinates":line_coords}})
        pending = []
        for feature in normalized_marks:
            props = feature.get("properties", {})
            coords_ll = feature.get("geometry", {}).get("coordinates", [])
            if len(coords_ll) < 2:
                continue
            mark_line = LineString([proj.xy(lat, lon) for lon, lat in coords_ll]).simplify(0.8)
            if mark_line.length < 5.0:
                continue
            candidates = [(road.distance(mark_line), road, width, kind, name)
                          for road, width, kind, name in vias_geoms
                          if kind not in ("footway", "path", "steps", "pedestrian", "cycleway")]
            if not candidates:
                continue
            road_dist, road, width, kind, name = min(candidates, key=lambda item: item[0])
            if road_dist > 3.5:
                user_terrain_audit.append({"feature_id": feature.get("id"), "status": "sem_via_proxima",
                                          "distancia_m": round(float(road_dist), 2)})
                continue
            stations = [road.project(Point(xy)) for xy in mark_line.coords]
            start, end = min(stations), max(stations)
            if end - start < 5.0:
                continue
            sample_count = max(3, int((end-start)/1.0)+1)
            road_points = np.asarray([road.interpolate(d).coords[0] for d in np.linspace(start,end,sample_count)])
            segment = LineString(road_points)
            asphalt_width = largura_asfalto(width, kind)
            corridor = segment.buffer(asphalt_width/2.0+.20, cap_style="flat", join_style="round")
            color_class = props.get("classe")
            if color_class == "inclinacao":
                user_slope_corridors.append(corridor)
                user_terrain_audit.append({"feature_id":feature.get("id"),"classe":"inclinacao_preservada",
                    "via":name,"tipo_via":kind,"comprimento_m":round(end-start,1),"distancia_m":round(float(road_dist),2)})
            elif color_class == "plano":
                road_z = alt_bruta(road_points[:,0],road_points[:,1])
                level_z = float(np.median(road_z))
                pending.append({"corridor":corridor,"level_z":level_z,"segment":segment,
                    "name":name,"kind":kind,"length":end-start,"road_dist":road_dist,
                    "relief":float(np.ptp(road_z)),"samples":road_z})
        slope_guard = unary_union(user_slope_corridors).buffer(0.8) if user_slope_corridors else None
        # Merge neighboring blue marks on the same street before choosing a
        # level. The old per-stroke median created small vertical steps where
        # one painted segment met the next, especially with coarse SRTM data.
        flat_clusters = []
        for item in pending:
            joined = []
            for idx, cluster in enumerate(flat_clusters):
                same_road = (item["name"] == cluster["name"] and item["kind"] == cluster["kind"])
                separation = item["segment"].distance(cluster["segments"])
                if (same_road and separation <= 8.0) or separation <= 2.0:
                    joined.append(idx)
            if not joined:
                flat_clusters.append({"name":item["name"],"kind":item["kind"],
                    "segments":item["segment"],"corridors":[item["corridor"]],
                    "samples":[item["samples"]],"length":item["length"],
                    "max_relief":item["relief"],"distances":[item["road_dist"]]})
            else:
                base = flat_clusters[joined[0]]
                base["segments"] = unary_union([base["segments"],item["segment"]])
                base["corridors"].append(item["corridor"]); base["samples"].append(item["samples"])
                base["length"] += item["length"]; base["max_relief"] = max(base["max_relief"],item["relief"])
                base["distances"].append(item["road_dist"])
                for idx in reversed(joined[1:]):
                    other=flat_clusters.pop(idx)
                    base["segments"]=unary_union([base["segments"],other["segments"]])
                    base["corridors"].extend(other["corridors"]); base["samples"].extend(other["samples"])
                    base["length"]+=other["length"]; base["max_relief"]=max(base["max_relief"],other["max_relief"])
                    base["distances"].extend(other["distances"])
        for cluster in flat_clusters:
            corridor = unary_union(cluster["corridors"])
            level_z = float(np.median(np.concatenate(cluster["samples"])))
            flat_region = corridor.difference(slope_guard) if slope_guard is not None else corridor
            parts = [flat_region] if isinstance(flat_region, Polygon) else [q for q in getattr(flat_region,"geoms",[]) if isinstance(q,Polygon)]
            for part in parts:
                if part.area < 8.0: continue
                user_flat_patches.append({"area":part,"z":level_z,"transition_m":50.0,
                    "slope_guard":slope_guard})
            user_terrain_audit.append({"via":cluster["name"],"tipo_via":cluster["kind"],"classe":"plano_aplicado",
                "comprimento_m":round(cluster["length"],1),"area_plana_m2":round(float(flat_region.area),1),
                "cota_alvo_relativa_m":round(level_z,3),"relevo_original_m":round(cluster["max_relief"],2),
                "distancia_m":round(float(np.median(cluster["distances"])),2),"transicao_m":50.0,
                "trechos_unidos":len(cluster["corridors"])})
        # Blend each flat patch into the sampled terrain over a broad, smooth
        # transition. The green marks remain sloped, but may receive a gentle
        # elevation offset near a blue boundary so the grade has no hard step.
        if user_flat_patches:
            grid_x, grid_y = np.meshgrid(gx, gy)
            leveled_count = 0
            for patch in user_flat_patches:
                region, target_z, transition = patch["area"], patch["z"], patch["transition_m"]
                outer = region.buffer(transition)
                minx,miny,maxx,maxy=outer.bounds
                ix=np.where((gx>=minx)&(gx<=maxx))[0]; iy=np.where((gy>=miny)&(gy<=maxy))[0]
                if not len(ix) or not len(iy): continue
                xx,yy=np.meshgrid(gx[ix],gy[iy]); flat_values=GZ_final[np.ix_(iy,ix)].copy()
                mask=contains_xy(outer,xx,yy)
                if not mask.any(): continue
                pts=shapely_points(xx[mask],yy[mask]); d=shapely_distance(region,pts)
                t=np.clip(1.0-np.asarray(d)/transition,0.0,1.0)
                weight=t*t*t*(t*(t*6.0-15.0)+10.0)
                flat_values[mask]=flat_values[mask]*(1.0-weight)+target_z*weight
                core=contains_xy(region,xx,yy)
                leveled_count+=int(core.sum())
                GZ_final[np.ix_(iy,ix)]=flat_values
            print(f"[+] Marca??o azul aplicada em {len(user_flat_patches)} trechos planos; {leveled_count} n?s de terreno ajustados; verdes mantidos inclinados.")
        json.dump({"source_image":"saida/referencias_satelite/area_pedreira_marcada_usuario_2026-10-27.png",
                   "source_lines":os.path.relpath(user_marks_path),"method":"connected blue marks on the same OSM street are merged to a shared median SRTM level; quintic smoothstep blend over 50 m into surrounding terrain; green corridors keep their slope with a gentle vertical transition",
                   "blue_corridors_applied":sum(x.get("classe")=="plano_aplicado" for x in user_terrain_audit),
                   "green_corridors_preserved":sum(x.get("classe")=="inclinacao_preservada" for x in user_terrain_audit),
                   "grid_nodes_adjusted":int(leveled_count) if user_flat_patches else 0,"segments":user_terrain_audit},
                  open(os.path.join(a.saida,"relevo_ajustes_usuario.json"),"w",encoding="utf-8"),ensure_ascii=False,indent=2)
    else:
        json.dump({"enabled":False,
                   "source_lines":os.path.relpath(user_marks_path),
                   "note":"Marcações manuais azul/verde temporariamente ignoradas; relevo segue curvas do Geoportal e polígonos oficiais de quadras/campos.",
                   "blue_corridors_applied":0,"green_corridors_preserved":0,"grid_nodes_adjusted":0,"segments":[]},
                  open(os.path.join(a.saida,"relevo_ajustes_usuario.json"),"w",encoding="utf-8"),ensure_ascii=False,indent=2)

    interp_esculpida = RegularGridInterpolator((gy, gx), GZ_final,
                                              bounds_error=False, fill_value=None)

    def alt(x, y):
        x = np.atleast_1d(x); y = np.atleast_1d(y)
        # Match the actual terrain TIN, whose cells are split along the
        # (lower-left -> upper-right) diagonal below. Bilinear interpolation
        # can differ from that rendered surface by metres on steep slopes,
        # leaving apparent terrain ridges through the asphalt.
        col = (x - gx[0]) / (gx[1] - gx[0])
        row = (y - gy[0]) / (gy[1] - gy[0])
        inside = (col >= 0) & (col <= M - 1) & (row >= 0) & (row <= M - 1)
        c = np.clip(col, 0, M - 1 - 1e-9)
        r = np.clip(row, 0, M - 1 - 1e-9)
        j = np.floor(c).astype(int); i = np.floor(r).astype(int)
        fx = c - j; fy = r - i
        z00 = GZ_final[i, j]; z10 = GZ_final[i, j + 1]
        z01 = GZ_final[i + 1, j]; z11 = GZ_final[i + 1, j + 1]
        first = fx + fy <= 1.0
        z_tin = np.where(first,
            z00 + fx * (z10 - z00) + fy * (z01 - z00),
            z10 * (1.0 - fy) + z01 * (1.0 - fx) + z11 * (fx + fy - 1.0))
        if not np.all(inside):
            z_tin[~inside] = interp_esculpida(np.column_stack([y[~inside], x[~inside]]))
        # The same user-defined planar corridors also constrain road vertices
        # between terrain grid nodes, preventing the asphalt from keeping DEM ripples.
        if user_flat_patches:
            for patch in user_flat_patches:
                region, target_z, transition = patch["area"], patch["z"], patch["transition_m"]
                inside_region = contains_xy(region, x, y)
                if np.any(inside_region):
                    z_tin[inside_region] = target_z
                outer = region.buffer(transition)
                blend_mask = contains_xy(outer, x, y) & ~inside_region
                if np.any(blend_mask):
                    pts=shapely_points(x[blend_mask],y[blend_mask]); d=np.asarray(shapely_distance(region,pts))
                    t=np.clip(1.0-d/transition,0.0,1.0)
                    weight=t*t*t*(t*(t*6.0-15.0)+10.0)
                    z_tin[blend_mask]=z_tin[blend_mask]*(1.0-weight)+target_z*weight
        return z_tin

    scene = trimesh.Scene()

    # -------------------------------------------------------------
    # 5. TERRENO 3D COM TEXTURA DE SATÉLITE REAL
    # -------------------------------------------------------------
    V_terr = np.column_stack([GX.ravel(), GY.ravel(), GZ_final.ravel()])
    F_terr = []
    for i in range(M - 1):
        for j in range(M - 1):
            k = i * M + j
            F_terr += [[k, k + 1, k + M], [k + 1, k + M + 1, k + M]]

    terreno = trimesh.Trimesh(V_terr, np.array(F_terr), process=False)

    sat_img = None
    if sat_path and os.path.exists(sat_path):
        try:
            sat_img = Image.open(sat_path).convert("RGB")
            u = (GX.ravel() + R) / (2.0 * R)
            v = (GY.ravel() + R) / (2.0 * R)
            uv = np.column_stack([u, v])
            mat_terr = trimesh.visual.material.PBRMaterial(
                baseColorTexture=sat_img,
                metallicFactor=0.0,
                roughnessFactor=0.92
            )
            terreno.visual = trimesh.visual.TextureVisuals(uv=uv, material=mat_terr)
            print("[+] Terreno mapeado com ortofoto de satélite real de alta fidelidade.")
        except Exception as ex:
            print("[-] Falha ao aplicar textura, usando cor base:", ex)
            terreno.visual.vertex_colors = [120, 145, 90, 255]
    else:
        terreno.visual.vertex_colors = [120, 145, 90, 255]

    scene.add_geometry(terreno, node_name="terreno", geom_name="terreno")

    # -------------------------------------------------------------
    # 5.1 BASE SÓLIDA EM DIORAMA (SKIRT VERTICAL + PISO INFERIOR)
    # -------------------------------------------------------------
    z_floor = float(GZ_final.min()) - 25.0
    perimetro_idx = []
    for j in range(M - 1): perimetro_idx.append(0 * M + j)
    for i in range(M - 1): perimetro_idx.append(i * M + (M - 1))
    for j in range(M - 1, 0, -1): perimetro_idx.append((M - 1) * M + j)
    for i in range(M - 1, 0, -1): perimetro_idx.append(i * M + 0)

    n_perim = len(perimetro_idx)
    skirt_verts = []
    skirt_faces = []

    for idx in perimetro_idx:
        vx, vy, vz = V_terr[idx]
        skirt_verts.append([vx, vy, vz])
        skirt_verts.append([vx, vy, z_floor])

    for k in range(n_perim):
        k_next = (k + 1) % n_perim
        t_curr = 2 * k
        b_curr = 2 * k + 1
        t_next = 2 * k_next
        b_next = 2 * k_next + 1
        skirt_faces.append([t_curr, b_curr, t_next])
        skirt_faces.append([t_next, b_curr, b_next])

    idx_piso_start = len(skirt_verts)
    skirt_verts.append([-R, -R, z_floor])
    skirt_verts.append([R, -R, z_floor])
    skirt_verts.append([R, R, z_floor])
    skirt_verts.append([-R, R, z_floor])

    skirt_faces.append([idx_piso_start, idx_piso_start + 2, idx_piso_start + 1])
    skirt_faces.append([idx_piso_start, idx_piso_start + 3, idx_piso_start + 2])

    skirt_mesh = trimesh.Trimesh(np.array(skirt_verts), np.array(skirt_faces), process=False)
    aplicar_cor_material(skirt_mesh, CORES["saia"], metallic=0.1, roughness=0.8)
    scene.add_geometry(skirt_mesh, node_name="base_diorama", geom_name="base_diorama")

    # -------------------------------------------------------------
    # 6. ENGENHARIA DAS RUAS REAIS DA PEDREIRA
    # -------------------------------------------------------------
    print("[*] Modelando ruas reais de Pedreira (asfalto, meio-fio e calçadas)...")
    asfalto_meshes = []
    calcadas_meshes = []
    meio_fio_meshes = []   # face, chanfro e topo do meio-fio pré-moldado
    sarjetas_meshes = []   # sarjeta/valeta entre asfalto e calçada
    faixas_meshes = []
    faixas_brancas_meshes = []
    pedestres_meshes = []
    guard_rails_meshes = []  # barreiras laterais da BR
    agua_meshes = []
    labels = []

    pontos_postes_reais = []
    pontos_luminarias_br = []  # postes da BR (mais altos)

    # ── Máscaras de junção para calçada, meio-fio e sarjeta ─────────────────
    # Cada via modela a calçada até sua borda; na boca do cruzamento isso deixa
    # um degrau de 14 cm sobre a pista da outra via. A máscara de uma via é o
    # corredor asfáltico das OUTRAS vias (mesmo OSM way não conta, para não
    # abrir falha na emenda entre trechos) dilatado até a borda externa do
    # meio-fio: sarjeta 0,30 + meio-fio 0,13 + 3 cm de folga.
    faixas_asfalto = [None if kind in ("footway", "path", "steps", "pedestrian", "cycleway")
                      else line.buffer(largura_asfalto(w, kind) / 2.0, cap_style=2, join_style=2)
                      for line, w, kind, _ in vias_geoms]
    grupos_osm = {}
    for i, oid in enumerate(vias_osm_id):
        if faixas_asfalto[i] is not None:
            grupos_osm.setdefault(oid, []).append(faixas_asfalto[i])
    chaves_osm = list(grupos_osm)
    corredores_osm = {k: unary_union(grupos_osm[k]) for k in chaves_osm}
    territorios_osm = [corredores_osm[k] for k in chaves_osm]
    arvore_osm = STRtree(territorios_osm)
    mascaras_juncao = []
    for oid in vias_osm_id:
        if oid not in corredores_osm:
            mascaras_juncao.append(None)
            continue
        vizinhos = [territorios_osm[j] for j in arvore_osm.query(corredores_osm[oid])
                    if chaves_osm[j] != oid]
        mascaras_juncao.append(unary_union(vizinhos).buffer(0.46) if vizinhos else None)

    removidos_juncao = {"calcadas": 0, "meio_fio": 0, "sarjetas": 0}
    colisores_segmentos = []

    def registrar_colisor(pontos, mascara, via, lado):
        """Save the curb base polyline, broken at the junction mouths.

        Points are stored in viewer world coordinates (x, z = -model y), in
        travel order. The track lies to the right of the left-side polyline
        and to the left of the right-side one; the viewer derives the contact
        normal from that side flag.
        """
        runs = []
        atual = []
        for k in range(len(pontos) - 1):
            a, b = pontos[k], pontos[k + 1]
            mx, my = (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5
            bloqueado = mascara is not None and mascara.covers(Point(float(mx), float(my)))
            if bloqueado:
                if len(atual) >= 2:
                    runs.append(atual)
                atual = []
            elif not atual:
                atual = [a, b]
            else:
                atual.append(b)
        if len(atual) >= 2:
            runs.append(atual)
        for run in runs:
            comprimento = sum(math.hypot(run[k + 1][0] - run[k][0],
                                         run[k + 1][1] - run[k][1])
                              for k in range(len(run) - 1))
            if comprimento < 0.6:
                continue
            colisores_segmentos.append({
                "via": via or "via sem nome",
                "lado": lado,
                "pontos": [[round(float(x), 3), round(float(-y), 3)] for x, y in run],
            })

    def recortar_na_juncao(lista, inicio, mascara):
        if mascara is None:
            return 0
        mantidos = []
        removidos = 0
        for vertices, faces in lista[inicio:]:
            centros = vertices[faces, :2].mean(axis=1)
            keep = np.fromiter((not mascara.covers(Point(float(x), float(y)))
                                for x, y in centros), dtype=bool, count=len(faces))
            removidos += int((~keep).sum())
            if keep.any():
                mantidos.append((vertices, faces[keep]))
        del lista[inicio:]
        lista.extend(mantidos)
        return removidos

    for via_i, (p, w, tipo, nome) in enumerate(vias_geoms):
        calcadas_ini = len(calcadas_meshes)
        meio_fio_ini = len(meio_fio_meshes)
        sarjetas_ini = len(sarjetas_meshes)
        is_ped = tipo in ("footway", "path", "steps", "pedestrian", "cycleway")
        is_rodovia = tipo in ("primary", "trunk", "motorway")

        # Keep road facets smaller than terrain cells so the asphalt follows
        # steep TIN facets instead of bridging over them.
        n = max(2, int(p.length / 1.25) + 1)
        dist_arr = np.linspace(0, p.length, n)
        # A junction station must be a real ribbon vertex: otherwise the chord
        # between two vertices misses the anchored node height by up to a few
        # decimetres where the profile changes slope at the junction.
        node_st = junction_stations_by_geom.get(id(p), np.array([]))
        if len(node_st):
            extra = node_st[(node_st > 1e-6) & (node_st < p.length - 1e-6)]
            if len(extra):
                dist_arr = np.unique(np.concatenate([dist_arr, extra]))
                n = len(dist_arr)
        pts = np.array([p.interpolate(d).coords[0] for d in dist_arr])
        profile_station, profile_z = road_profile_by_geom.get(id(p), (dist_arr, alt(pts[:, 0], pts[:, 1])))
        z_center_profile = np.interp(dist_arr, profile_station, profile_z)

        t = np.gradient(pts, axis=0)
        norma = np.linalg.norm(t, axis=1, keepdims=True)
        norma[norma == 0] = 1.0
        t /= norma
        nrm = np.column_stack([-t[:, 1], t[:, 0]])

        if is_ped:
            # Escadarias e vielas de pedestres
            half_w = w / 2.0
            L = pts + nrm * half_w
            R_side = pts - nrm * half_w
            zL = alt(L[:, 0], L[:, 1]) + 0.10
            zR = alt(R_side[:, 0], R_side[:, 1]) + 0.10
            v_p = np.vstack([np.column_stack([L, zL]), np.column_stack([R_side, zR])])
            f_p = []
            for i in range(n - 1):
                f_p += [[i, i + 1, n + i], [i + 1, n + i + 1, n + i]]
            pedestres_meshes.append((v_p, np.array(f_p)))

        elif is_rodovia:
            # ── RODOVIA / BR (Pista dupla + Acostamentos asfaltados + Faixas regulamentares) ──
            # MG-462 Anel Rodoviário: pista de 7.4m + 2 acostamentos de 2.3m = 12m total
            half_total = w / 2.0
            half_pista = 3.7   # borda da pista antes do acostamento
            half_acost = 2.3   # largura do acostamento

            L_rod = pts + nrm * half_total
            R_rod = pts - nrm * half_total
            road_clearance = 0.12
            # The DEM may rise or fall abruptly beside a cut slope. Keep the
            # carriageway on its smoothed longitudinal profile and use only a
            # small engineered crown across the 12 m paved corridor.
            crossfall = 0.015
            z_rod_C = z_center_profile + road_clearance
            z_rod_L = z_rod_C - crossfall * half_total
            z_rod_R = z_rod_C - crossfall * half_total
            v_rod = np.vstack([np.column_stack([L_rod, z_rod_L]),
                               np.column_stack([pts, z_rod_C]),
                               np.column_stack([R_rod, z_rod_R])])
            f_rod = []
            for i in range(n - 1):
                f_rod += [[i, i + 1, n + i], [i + 1, n + i + 1, n + i],
                          [n + i, n + i + 1, 2*n + i],
                          [n + i + 1, 2*n + i + 1, 2*n + i]]
            asfalto_meshes.append((v_rod, np.array(f_rod)))

            # Faixa dupla contínua amarela no centro da rodovia (2 linhas de 12cm separadas por 14cm)
            w_fx = 0.13
            gap = 0.14
            for offset_fx in [-gap/2.0 - w_fx/2.0, gap/2.0 + w_fx/2.0]:
                L_fx = pts + nrm * (offset_fx + w_fx / 2.0)
                R_fx = pts + nrm * (offset_fx - w_fx / 2.0)
                z_fx = z_rod_C + 0.02
                v_fx = np.vstack([np.column_stack([L_fx, z_fx]), np.column_stack([R_fx, z_fx])])
                f_fx = []
                for i in range(n - 1):
                    f_fx += [[i, i + 1, n + i], [i + 1, n + i + 1, n + i]]
                faixas_meshes.append((v_fx, np.array(f_fx)))

            # Faixas brancas de bordo (delimitando a pista do acostamento)
            w_bordo = 0.18
            for side in [-1, 1]:
                b_center = pts + nrm * (side * half_pista)
                L_b = b_center + nrm * (w_bordo / 2.0)
                R_b = b_center - nrm * (w_bordo / 2.0)
                z_b = z_rod_C - crossfall * half_pista + 0.02
                v_b = np.vstack([np.column_stack([L_b, z_b]), np.column_stack([R_b, z_b])])
                f_b = []
                for i in range(n - 1):
                    f_b += [[i, i + 1, n + i], [i + 1, n + i + 1, n + i]]
                faixas_brancas_meshes.append((v_b, np.array(f_b)))

            # Postes de iluminação da BR a cada 50m (mais altos: 8m)
            if p.length > 50:
                poste_indices_br = sorted(set(int(round(d / p.length * (n - 1)))
                    for d in np.arange(20.0, p.length - 10.0, 50.0)))
                for idx_pt in poste_indices_br:
                    for side_br in [1]:
                        p_lum = pts[idx_pt] + nrm[idx_pt] * side_br * (half_total + 0.5)
                        ang_lum = math.atan2(nrm[idx_pt][0], -nrm[idx_pt][1])
                        if abs(p_lum[0]) < R * 0.95 and abs(p_lum[1]) < R * 0.95:
                            pontos_luminarias_br.append((p_lum[0], p_lum[1],
                                                         float(alt(p_lum[0], p_lum[1])[0]), ang_lum))

        else:
            # ── RUAS URBANAS (Travessa Pardal, Rua Pardal, Rua Juriti, etc.) ──
            # Asfalto + sarjeta + meio-fio pré-moldado (14 cm) + calçada.
            # Street View de Pedreira mostra o meio-fio como concreto aparente,
            # com topo de ~10 cm e chanfro no canto, sem pintura.
            w_calc = 1.2 if w >= 6.0 else 0.75
            w_sarj = W_SARJETA  # sarjeta/valeta de escoamento
            w_chanfro = 0.03  # quina arredondada do topo do meio-fio
            h_chanfro = 0.03
            w_mf = W_MEIO_FIO
            w_topo = w_mf - w_chanfro
            w_asf = largura_asfalto(w, tipo)
            half_asf = w_asf / 2.0
            half_sarj = half_asf + w_sarj
            half_mf = half_sarj + w_mf
            half_total = half_mf + w_calc

            # Asfalto da pista
            L_asf = pts + nrm * half_asf
            R_asf = pts - nrm * half_asf
            road_clearance = 0.12
            # Match the smoothed centerline profile; the former DEM samples at
            # the two pavement edges could differ by 10+ m on a hillside.
            crossfall = 0.02
            z_asf_C = z_center_profile + road_clearance
            z_asf_L = z_asf_C - crossfall * half_asf
            z_asf_R = z_asf_C - crossfall * half_asf

            v_asf = np.vstack([np.column_stack([L_asf, z_asf_L]),
                               np.column_stack([pts, z_asf_C]),
                               np.column_stack([R_asf, z_asf_R])])
            f_asf = []
            for i in range(n - 1):
                f_asf += [[i, i + 1, n + i], [i + 1, n + i + 1, n + i],
                          [n + i, n + i + 1, 2*n + i],
                          [n + i + 1, 2*n + i + 1, 2*n + i]]
            asfalto_meshes.append((v_asf, np.array(f_asf)))

            # Sarjeta de escoamento (levemente abaixo do asfalto, cor de concreto)
            L_sarj_out = pts + nrm * half_sarj
            R_sarj_out = pts - nrm * half_sarj
            # Let the outer gutter edge follow the actual carved terrain. On steep
            # cross-slopes the previous single-height strip was buried by the DEM.
            z_sarj_L = np.maximum(z_asf_L - 0.025, alt(L_sarj_out[:, 0], L_sarj_out[:, 1]) + 0.02)
            z_sarj_R = np.maximum(z_asf_R - 0.025, alt(R_sarj_out[:, 0], R_sarj_out[:, 1]) + 0.02)
            v_sarj_l = np.vstack([np.column_stack([L_asf,     z_asf_L]),
                                   np.column_stack([L_sarj_out, z_sarj_L])])
            f_sarj_l = []
            for i in range(n - 1):
                f_sarj_l += [[i, i + 1, n + i], [i + 1, n + i + 1, n + i]]
            sarjetas_meshes.append((v_sarj_l, np.array(f_sarj_l)))

            v_sarj_r = np.vstack([np.column_stack([R_asf,     z_asf_R]),
                                   np.column_stack([R_sarj_out, z_sarj_R])])
            f_sarj_r = []
            for i in range(n - 1):
                f_sarj_r += [[i, n + i, i + 1], [i + 1, n + i, n + i + 1]]
            sarjetas_meshes.append((v_sarj_r, np.array(f_sarj_r)))

            # Meio-fio pré-moldado de 14 cm: face vertical, chanfro de 3 cm e
            # topo levemente inclinado para a sarjeta (escoe para a via).
            h_mf = 0.14
            L_mf     = pts + nrm * half_sarj
            L_chanfr = pts + nrm * (half_sarj + w_chanfro)
            L_mf_out = pts + nrm * half_mf
            R_mf     = pts - nrm * half_sarj
            R_chanfr = pts - nrm * (half_sarj + w_chanfro)
            R_mf_out = pts - nrm * half_mf
            L_ext = pts + nrm * half_total
            R_ext = pts - nrm * half_total

            mascara_colisor = mascaras_juncao[via_i]
            registrar_colisor(L_mf, mascara_colisor, nome, "esquerda")
            registrar_colisor(R_mf, mascara_colisor, nome, "direita")

            z_mf_L = z_sarj_L + h_mf
            z_mf_R = z_sarj_R + h_mf
            z_topo_L = z_mf_L - 0.012
            z_topo_R = z_mf_R - 0.012
            L_mid = (L_mf_out + L_ext) * 0.5
            R_mid = (R_mf_out + R_ext) * 0.5
            z_calc_L_ext = np.maximum.reduce((z_topo_L,
                alt(L_mid[:, 0], L_mid[:, 1]) + 0.02,
                alt(L_ext[:, 0], L_ext[:, 1]) + 0.02))
            z_calc_R_ext = np.maximum.reduce((z_topo_R,
                alt(R_mid[:, 0], R_mid[:, 1]) + 0.02,
                alt(R_ext[:, 0], R_ext[:, 1]) + 0.02))

            # Três anéis (base da face, fim do chanfro, topo). O topo do
            # meio-fio entra na calçada para receber a mesma textura de concreto.
            v_mf_l = np.vstack([
                np.column_stack([L_mf,     z_sarj_L]),              # base, na sarjeta
                np.column_stack([L_mf,     z_mf_L - h_chanfro]),     # fim da face
                np.column_stack([L_chanfr, z_mf_L])                  # fim do chanfro
            ])
            f_mf_l = []
            for i in range(n - 1):
                for k in range(2):
                    r0, r1 = k * n + i, (k + 1) * n + i
                    f_mf_l += [[r0, r0 + 1, r1], [r0 + 1, r1 + 1, r1]]
            meio_fio_meshes.append((v_mf_l, np.array(f_mf_l)))

            v_mf_r = np.vstack([
                np.column_stack([R_mf,     z_sarj_R]),
                np.column_stack([R_mf,     z_mf_R - h_chanfro]),
                np.column_stack([R_chanfr, z_mf_R])
            ])
            f_mf_r = []
            for i in range(n - 1):
                for k in range(2):
                    r0, r1 = k * n + i, (k + 1) * n + i
                    f_mf_r += [[r0, r1, r0 + 1], [r0 + 1, r1, r1 + 1]]
            meio_fio_meshes.append((v_mf_r, np.array(f_mf_r)))

            # Calçada Esquerda: superfície do topo do meio-fio até o talude
            v_calc_l = np.vstack([
                np.column_stack([L_mf_out, z_topo_L]),
                np.column_stack([L_ext,    z_calc_L_ext])
            ])
            f_calc_l = []
            for i in range(n - 1):
                f_calc_l += [[i, i + 1, n + i], [i + 1, n + i + 1, n + i]]
            calcadas_meshes.append((v_calc_l, np.array(f_calc_l)))

            # Calçada Direita
            v_calc_r = np.vstack([
                np.column_stack([R_mf_out, z_topo_R]),
                np.column_stack([R_ext,    z_calc_R_ext])
            ])
            f_calc_r = []
            for i in range(n - 1):
                f_calc_r += [[i, n + i, i + 1], [i + 1, n + i, n + i + 1]]
            calcadas_meshes.append((v_calc_r, np.array(f_calc_r)))

            # Faixa central amarela nas vias arteriais (w >= 6.5m)
            if w >= 6.5 and p.length > 20:
                w_faixa = 0.18
                L_fx = pts + nrm * (w_faixa / 2.0)
                R_fx = pts - nrm * (w_faixa / 2.0)
                z_fx = z_asf_C + 0.02
                v_fx = np.vstack([np.column_stack([L_fx, z_fx]), np.column_stack([R_fx, z_fx])])
                f_fx = []
                for i in range(n - 1):
                    f_fx += [[i, i + 1, n + i], [i + 1, n + i + 1, n + i]]
                faixas_meshes.append((v_fx, np.array(f_fx)))

            # Postes de Iluminação CEMIG: Instalados em UM ÚNICO LADO da rua a cada 35 metros
            if tipo in ("residential", "secondary", "unclassified") and p.length > 30:
                poste_indices = sorted(set(int(round(d / p.length * (n - 1)))
                    for d in np.arange(10.0, p.length - 5.0, 35.0)))
                for idx_pt in poste_indices:
                    p_post = pts[idx_pt] + nrm[idx_pt] * (half_sarj + 0.4)
                    ang_post = math.atan2(-nrm[idx_pt][1], -nrm[idx_pt][0])
                    if abs(p_post[0]) < R * 0.95 and abs(p_post[1]) < R * 0.95:
                        pontos_postes_reais.append((p_post[0], p_post[1], float(alt(p_post[0], p_post[1])[0]), ang_post))


        mascara = mascaras_juncao[via_i]
        removidos_juncao["calcadas"] += recortar_na_juncao(calcadas_meshes, calcadas_ini, mascara)
        removidos_juncao["meio_fio"] += recortar_na_juncao(meio_fio_meshes, meio_fio_ini, mascara)
        removidos_juncao["sarjetas"] += recortar_na_juncao(sarjetas_meshes, sarjetas_ini, mascara)

        if nome:
            m_pt = p.interpolate(0.5, normalized=True)
            if abs(m_pt.x) <= R and abs(m_pt.y) <= R:
                labels.append({"tipo": "rua", "nome": nome, "x": m_pt.x, "y": m_pt.y,
                               "z": float(alt(m_pt.x, m_pt.y)[0]) + 0.5})

    # Cut the terrain TIN under the actual asphalt triangles. Lowering the four
    # terrain nodes of every crossed TIN cell prevents a steep terrain facet
    # from poking through a narrower road facet between sampled road vertices.
    asphalt_tin_cut_nodes = 0
    asphalt_surface = juntar_meshes(asfalto_meshes)
    if asphalt_surface is not None and len(asphalt_surface.faces):
        road_tri = asphalt_surface.vertices[asphalt_surface.faces]
        road_samples = np.concatenate([
            road_tri.reshape(-1, 3),
            (road_tri[:, 0] + road_tri[:, 1]) * 0.5,
            (road_tri[:, 1] + road_tri[:, 2]) * 0.5,
            (road_tri[:, 2] + road_tri[:, 0]) * 0.5,
            road_tri.mean(axis=1)
        ])
        inside = ((road_samples[:, 0] >= gx[0]) & (road_samples[:, 0] <= gx[-1]) &
                  (road_samples[:, 1] >= gy[0]) & (road_samples[:, 1] <= gy[-1]))
        samples = road_samples[inside]
        cols = np.clip(np.floor((samples[:, 0] - gx[0]) / (gx[1] - gx[0])).astype(int), 0, M - 2)
        rows = np.clip(np.floor((samples[:, 1] - gy[0]) / (gy[1] - gy[0])).astype(int), 0, M - 2)
        cell_floor = np.full((M - 1, M - 1), np.inf, dtype=np.float64)
        np.minimum.at(cell_floor.ravel(), rows * (M - 1) + cols, samples[:, 2])
        node_floor = np.full((M, M), np.inf, dtype=np.float64)
        np.minimum(node_floor[:-1, :-1], cell_floor, out=node_floor[:-1, :-1])
        np.minimum(node_floor[:-1, 1:], cell_floor, out=node_floor[:-1, 1:])
        np.minimum(node_floor[1:, :-1], cell_floor, out=node_floor[1:, :-1])
        np.minimum(node_floor[1:, 1:], cell_floor, out=node_floor[1:, 1:])
        cut_mask = np.isfinite(node_floor) & (GZ_final > node_floor - 0.06)
        asphalt_tin_cut_nodes = int(cut_mask.sum())
        GZ_final[cut_mask] = node_floor[cut_mask] - 0.06
        terreno.vertices[:, 2] = GZ_final.ravel()
        interp_esculpida = RegularGridInterpolator((gy, gx), GZ_final,
                                                  bounds_error=False, fill_value=None)
        print(f"[+] Terreno rebaixado sob o asfalto: {asphalt_tin_cut_nodes} vértices TIN ajustados.")

    # -------------------------------------------------------------
    # 7. CAMPO DE FUTEBOL DA PEDREIRA (leisure=pitch no local real)
    # -------------------------------------------------------------
    campo_grama_meshes = []
    campo_linhas_meshes = []
    traves_meshes = []
    quadra_superficie_meshes = []
    quadra_marcacao_meshes = []

    for el in elems:
        tags = el.get("tags", {})
        if tags.get("leisure") == "pitch" and el.get("type") == "way":
            c_p = coords(el)
            if len(c_p) >= 4:
                try:
                    poly_pitch = Polygon(c_p)
                    c_pt = poly_pitch.centroid
                    z_campo = float(alt(c_pt.x, c_pt.y)[0]) + 0.05
                    print(f"[+] Campo de Futebol da Pedreira localizado em ({c_pt.x:.1f}, {c_pt.y:.1f})")

                    # Gramado plano nivelado
                    pts_p = np.array(poly_pitch.exterior.coords)[:-1]
                    n_p = len(pts_p)
                    v_campo = [list(pt) + [z_campo] for pt in pts_p]
                    v_campo.append([c_pt.x, c_pt.y, z_campo])
                    idx_c = len(v_campo) - 1
                    f_campo = []
                    for ip in range(n_p):
                        f_campo.append([ip, (ip + 1) % n_p, idx_c])
                    campo_grama_meshes.append((np.array(v_campo), np.array(f_campo)))

                    # Linhas brancas de demarcação (retângulo externo)
                    line_pitch = LineString(poly_pitch.exterior.coords)
                    line_strip = line_pitch.buffer(0.12)
                    m_lin = trimesh.creation.extrude_polygon(line_strip, 0.02)
                    m_lin.apply_translation([0, 0, z_campo + 0.01])
                    campo_linhas_meshes.append((m_lin.vertices, m_lin.faces))

                    # Traves de futebol nos dois extremos do campo
                    # Localiza os 2 menores lados do polígono do campo
                    arestas = []
                    for i_a in range(n_p):
                        p1 = pts_p[i_a]
                        p2 = pts_p[(i_a + 1) % n_p]
                        comprimento = np.hypot(p2[0] - p1[0], p2[1] - p1[1])
                        arestas.append((comprimento, p1, p2))
                    arestas.sort(key=lambda x: x[0])

                    # 2 menores arestas são os fundos de gol
                    proto_trave_v = trimesh.creation.cylinder(radius=0.06, height=2.2, sections=6)
                    proto_trave_h = trimesh.creation.cylinder(radius=0.06, height=5.0, sections=6)

                    for _, p1, p2 in arestas[:2]:
                        meio_gol = (p1 + p2) / 2.0
                        vetor_aresta = (p2 - p1) / np.linalg.norm(p2 - p1)
                        # Postes verticais
                        pos_trave1 = meio_gol - vetor_aresta * 2.5
                        pos_trave2 = meio_gol + vetor_aresta * 2.5

                        t1 = proto_trave_v.copy(); t1.apply_translation([pos_trave1[0], pos_trave1[1], z_campo + 1.1])
                        t2 = proto_trave_v.copy(); t2.apply_translation([pos_trave2[0], pos_trave2[1], z_campo + 1.1])
                        traves_meshes.append((t1.vertices, t1.faces))
                        traves_meshes.append((t2.vertices, t2.faces))

                        # Travessão horizontal superior
                        ang_h = math.atan2(vetor_aresta[1], vetor_aresta[0])
                        th = proto_trave_h.copy()
                        th.apply_transform(trimesh.transformations.rotation_matrix(math.pi / 2.0, [1, 0, 0]))
                        th.apply_transform(trimesh.transformations.rotation_matrix(ang_h, [0, 0, 1]))
                        th.apply_translation([meio_gol[0], meio_gol[1], z_campo + 2.2])
                        traves_meshes.append((th.vertices, th.faces))

                    labels.append({
                        "tipo": "lazer",
                        "nome": "Campo de Futebol da Pedreira",
                        "x": c_pt.x,
                        "y": c_pt.y,
                        "z": z_campo + 1.5
                    })
                except Exception as ex:
                    print("[-] Aviso ao gerar campo de futebol:", ex)

    # A quadra poliesportiva perto da igreja aparece como edifício em algumas
    # bases automáticas. Use a feição oficial municipal como superfície plana.
    quadra_geoportal_nome = None
    sports_path = os.path.join(a.saida, "referencias_satelite",
        "geoportal_edgv_1000_campo_quadra_poligono_pedreira.geojson")
    if os.path.exists(sports_path):
        sports_doc = json.load(open(sports_path, "r", encoding="utf-8"))
        for feature in sports_doc.get("features", []):
            props = feature.get("properties") or {}
            if (props.get("LAYER") != "CL_QUADRA_DE_ESPORTE" or
                    (props.get("OBJECTID") != 213 and
                     "QUADRA DE ESPORTES DO BAIRRO PEDREIRA" not in (props.get("NOME") or ""))):
                continue
            official_site = geoportal_geom_local(feature.get("geometry"))
            if official_site is None or official_site.is_empty:
                continue
            quadra_geoportal_nome = props.get("NOME") or "Quadra esportiva"
            for site in partes_poly(official_site):
                z_quadra = float(alt(site.centroid.x, site.centroid.y)[0]) + 0.08
                for tri in triangulate_polygon(site):
                    if tri.area <= 0.01 or not site.covers(tri.representative_point()):
                        continue
                    # Clip triangles to the surveyed perimeter to avoid
                    # triangular caps protruding beyond a concave court.
                    clipped_tri = tri.intersection(site)
                    for face_poly in partes_poly(clipped_tri):
                        if face_poly.area <= 0.01:
                            continue
                        verts = np.asarray(face_poly.exterior.coords[:-1], dtype=float)
                        if len(verts) < 3:
                            continue
                        faces = [[0, i, i + 1] for i in range(1, len(verts) - 1)]
                        quadra_superficie_meshes.append((
                            np.column_stack([verts, np.full(len(verts), z_quadra)]),
                            np.asarray(faces, dtype=np.int64)))
                # Delimitação simples, baseada somente no contorno cadastral.
                edge = LineString(site.exterior.coords).buffer(0.09, cap_style=2, join_style=2)
                for edge_part in partes_poly(edge.intersection(site.buffer(0.4))):
                    try:
                        mark = trimesh.creation.extrude_polygon(edge_part, 0.018)
                        mark.apply_translation([0, 0, z_quadra + 0.015])
                        quadra_marcacao_meshes.append((mark.vertices, mark.faces))
                    except Exception as ex:
                        print("[-] Aviso ao gerar contorno da quadra:", ex)
                # Marca central genérica de quadra, alinhada ao retângulo
                # cadastral; evita inventar linhas de modalidades específicas.
                rect = list(site.minimum_rotated_rectangle.exterior.coords)[:-1]
                sides = [(np.hypot(rect[(i+1)%4][0]-rect[i][0], rect[(i+1)%4][1]-rect[i][1]), i)
                         for i in range(4)]
                long_len, long_i = max(sides)
                p0 = np.asarray(rect[long_i], dtype=float)
                p1 = np.asarray(rect[(long_i+1)%4], dtype=float)
                axis = (p1-p0) / max(long_len, 1e-6)
                center = np.asarray([site.centroid.x, site.centroid.y])
                short_len = min(length for length, _ in sides)
                cross_axis = np.asarray([-axis[1], axis[0]])
                center_line = LineString([center-cross_axis*(short_len/2), center+cross_axis*(short_len/2)]).buffer(0.055)
                circle = Point(float(center[0]), float(center[1])).buffer(1.35).boundary.buffer(0.055)
                for mark_poly in partes_poly(unary_union([center_line, circle]).intersection(site)):
                    try:
                        mark = trimesh.creation.extrude_polygon(mark_poly, 0.018)
                        mark.apply_translation([0, 0, z_quadra + 0.015])
                        quadra_marcacao_meshes.append((mark.vertices, mark.faces))
                    except Exception as ex:
                        print("[-] Aviso ao gerar marcação central da quadra:", ex)
                labels.append({"tipo": "lazer", "nome": quadra_geoportal_nome,
                               "x": site.centroid.x, "y": site.centroid.y,
                               "z": z_quadra + 0.12})
            print(f"[+] Quadra oficial do Geoportal modelada: {quadra_geoportal_nome}")
            break

    # -------------------------------------------------------------
    # 8. EDIFICAÇÕES REAIS COM TELHADOS COLONIAIS 3D
    # -------------------------------------------------------------
    casas_geojson_path = a.casas_geojson
    if not casas_geojson_path:
        for cand in ["overture_buildings.geojson", "casas.geojson"]:
            p_cand = os.path.join(a.saida, cand)
            if os.path.exists(p_cand):
                casas_geojson_path = p_cand
                break

    # Keep detected buildings off paved streets using both the generated
    # OSM carriageways and surveyed Geoportal road-surface polygons.
    edif_retirados_vias = 0
    area_retirada_vias = 0.0
    casas_removidas_quadras = 0
    area_retirada_quadras = 0.0
    geojson_modelado = os.path.join(a.saida, "overture_buildings_modelados.geojson")
    if casas_geojson_path and os.path.exists(casas_geojson_path):
        road_buffers = []
        for line, width, kind, _name in vias_geoms:
            if kind in ("footway", "path", "steps", "pedestrian", "cycleway"):
                continue
            if kind in ("primary", "trunk", "motorway"):
                asphalt_width = width
            else:
                asphalt_width = largura_asfalto(width, kind)
            road_buffers.append(line.buffer(asphalt_width / 2 + 0.30, cap_style=2, join_style=2))
        official_roads_path = os.path.join(a.saida, "referencias_satelite",
            "geoportal_edgv_1000_sistema_viario_poligono_pedreira.geojson")
        official_road_areas = []
        if os.path.exists(official_roads_path):
            official_doc = json.load(open(official_roads_path, "r", encoding="utf-8"))
            for road_feature in official_doc.get("features", []):
                if (road_feature.get("properties") or {}).get("LAYER") not in ("ST_SISTEMA_VIARIO", "GE_CRUZAMENTO"):
                    continue
                official_geom = geoportal_geom_local(road_feature.get("geometry"))
                if official_geom is not None and not official_geom.is_empty:
                    official_road_areas.append(official_geom.buffer(0.25))
        sports_keepout = []
        sports_path = os.path.join(a.saida, "referencias_satelite",
            "geoportal_edgv_1000_campo_quadra_poligono_pedreira.geojson")
        if os.path.exists(sports_path):
            sports_doc = json.load(open(sports_path, "r", encoding="utf-8"))
            for sports_feature in sports_doc.get("features", []):
                sports_props = sports_feature.get("properties") or {}
                if (sports_props.get("LAYER") != "CL_QUADRA_DE_ESPORTE" or
                        (sports_props.get("OBJECTID") != 213 and
                         "QUADRA DE ESPORTES DO BAIRRO PEDREIRA" not in (sports_props.get("NOME") or ""))):
                    continue
                sports_geom = geoportal_geom_local(sports_feature.get("geometry"))
                if sports_geom is not None and not sports_geom.is_empty:
                    sports_keepout.append(sports_geom.buffer(0.3))
        road_keepout = unary_union(road_buffers + official_road_areas) if road_buffers or official_road_areas else None
        sports_union = unary_union(sports_keepout) if sports_keepout else None
        road_and_sports_keepout = [g for g in (road_keepout, sports_union) if g is not None]
        building_keepout = unary_union(road_and_sports_keepout) if road_and_sports_keepout else None
        source_geo = json.load(open(casas_geojson_path, "r", encoding="utf-8"))
        manual_override_path = os.path.join(a.saida, "ajustes_manuais_edificacoes.geojson")
        manual_overrides = {}
        if os.path.exists(manual_override_path):
            manual_doc = json.load(open(manual_override_path, "r", encoding="utf-8"))
            manual_overrides = {str(f.get("id")): f for f in manual_doc.get("features", [])}
            print(f"[+] Pegadas manuais do usu?rio carregadas: {len(manual_overrides)}")
        modeled_features = []
        for feat in source_geo.get("features", []):
            user_override = manual_overrides.get(str(feat.get("id")))
            geom = (user_override.get("geometry") if user_override else feat.get("geometry")) or {}
            coords = geom.get("coordinates") or []
            source_polys = coords if geom.get("type") == "MultiPolygon" else [coords] if geom.get("type") == "Polygon" else []
            output_polys = []
            original_area = 0.0
            removed_area = 0.0
            for source_poly in source_polys:
                if not source_poly or not source_poly[0]: continue
                local = Polygon([proj.xy(lat, lon) for lon, lat, *_ in source_poly[0]],
                                [[proj.xy(lat, lon) for lon, lat, *_ in ring] for ring in source_poly[1:]])
                if not local.is_valid: local = local.buffer(0)
                local = local.intersection(area)
                if local.is_empty: continue
                original_area += local.area
                overlap = local.intersection(road_keepout).area if road_keepout is not None else 0.0
                court_overlap = local.intersection(sports_union).area if sports_union is not None else 0.0
                total_overlap = local.intersection(building_keepout).area if building_keepout is not None else 0.0
                clipped = local.difference(building_keepout) if total_overlap > 0.35 else local
                removed_area += overlap if overlap > 0.35 else 0.0
                if court_overlap > 0.35:
                    casas_removidas_quadras += 1
                    area_retirada_quadras += court_overlap
                pieces = [clipped] if isinstance(clipped, Polygon) else list(getattr(clipped, "geoms", []))
                for piece in pieces:
                    if not isinstance(piece, Polygon) or piece.area < 5.0: continue
                    rings = [list(piece.exterior.coords)] + [list(r.coords) for r in piece.interiors]
                    converted = []
                    for ring in rings:
                        coords_ll = []
                        for x, y in ring:
                            lat, lon = proj.ll(x, y)
                            coords_ll.append([lon, lat])
                        converted.append(coords_ll)
                    output_polys.append(converted)
            if removed_area > 0.35: edif_retirados_vias += 1
            area_retirada_vias += removed_area
            if not output_polys: continue
            props = dict(feat.get("properties") or {})
            props["source_id"] = str(feat.get("id", ""))
            if user_override:
                props["manual_geometry_override"] = True
                props["manual_geometry_source"] = "saida/ajustes_manuais_edificacoes.geojson"
            out_geom = {"type": "Polygon", "coordinates": output_polys[0]} if len(output_polys) == 1 else {"type": "MultiPolygon", "coordinates": output_polys}
            modeled_features.append({"type": "Feature", "id": feat.get("id"), "properties": props, "geometry": out_geom})
        json.dump({"type": "FeatureCollection", "name": "overture_buildings_modelados", "features": modeled_features},
                  open(geojson_modelado, "w", encoding="utf-8"), ensure_ascii=False)
        audit = {"source": os.path.relpath(casas_geojson_path), "output": os.path.relpath(geojson_modelado),
                 "road_cut_rule": "remove footprint intersecting generated OSM asphalt and official Geoportal road-surface/intersection polygons, with 0.25-0.30m clearance; sidewalks are preserved",
                 "road_widths_source": "OSM class widths plus Geoportal ST_SISTEMA_VIARIO and GE_CRUZAMENTO polygons",
                 "sports_area_rule": "only the official Geoportal court OBJECTID 213 (Quadra de Esportes do Bairro Pedreira) is protected from false-positive building footprints",
                 "sports_area_features_used": len(sports_keepout),
                 "buildings_input": len(source_geo.get("features", [])), "buildings_output": len(modeled_features),
                 "buildings_trimmed": edif_retirados_vias, "asphalt_overlap_area_removed_m2": round(area_retirada_vias, 2),
                 "buildings_intersecting_courts_removed": casas_removidas_quadras,
                 "court_area_overlap_removed_m2": round(area_retirada_quadras, 2),
                 "official_road_polygons_used": len(official_road_areas)}
        json.dump(audit, open(os.path.join(a.saida, "auditoria_edificacoes_ruas.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)
        casas_geojson_path = geojson_modelado

    predios_paredes = []
    predios_fundacoes = []
    predios_telhados_col = []
    predios_telhados_lajes = []
    predios_caixas_dagua = []
    casas_centroides = []
    roof_type_records = []
    roof_photo = np.asarray(sat_img, dtype=np.uint8) if sat_img is not None else None
    casa_alvo_id = "af70e86f-f306-46cd-a3ae-afa83517e829"
    casa_alvo_modelada = False
    casa_alvo_camadas = {
        "paredes": [], "azul": [], "concreto": [], "pilares": [],
        "portoes": [], "portao_pedestre": [], "vidros": [], "esquadrias": [],
        "cobertura": [], "muro": [], "letras_muro": []
    }

    def roof_evidence(poly):
        """Sample the actual overhead pixels inside a footprint to distinguish tile roofs from slabs."""
        if roof_photo is None: return 0.0, None, 0
        h_img, w_img = roof_photo.shape[:2]
        minx, miny, maxx, maxy = poly.bounds
        samples = []
        for sy in np.linspace(miny, maxy, 13)[1:-1]:
            for sx in np.linspace(minx, maxx, 13)[1:-1]:
                if not poly.contains(Point(float(sx), float(sy))): continue
                px = int(np.clip((sx + R) / (2.0 * R) * (w_img - 1), 0, w_img - 1))
                py = int(np.clip((R - sy) / (2.0 * R) * (h_img - 1), 0, h_img - 1))
                samples.append((float(sx), float(sy), roof_photo[py, px]))
        if not samples: return 0.0, None, 0
        rgb = np.asarray([q[2] for q in samples], dtype=np.int16)
        red_tile = (rgb[:, 0] > rgb[:, 1] * 1.13) & (rgb[:, 0] > rgb[:, 2] * 1.13) & (rgb[:, 0] > 78) & (rgb[:, 1] < 190)
        blue_tank = (rgb[:, 2] > rgb[:, 0] * 1.18) & (rgb[:, 2] > rgb[:, 1] * 1.06) & (rgb[:, 2] > 78) & ((rgb[:, 2] - rgb[:, 0]) > 28)
        tank_xy = None
        if int(blue_tank.sum()) >= 2:
            tank_xy = np.mean(np.asarray([[samples[i][0], samples[i][1]] for i in np.where(blue_tank)[0]]), axis=0)
        return float(red_tile.mean()), tank_xy, len(samples)

    def modelar_casa_alvo(poly, z_base):
        """Purpose-built two-storey model for the blue house on Travessa Pardal."""
        nonlocal casa_alvo_modelada
        if casa_alvo_modelada:
            return
        # Street View pano X45NYXK4HKMxhsR8QpeB2w and FBQRZM962dJDulUsIC3pPg
        # show the blue upper wall, pale columns and beige garage facing WNW.
        # Anchor the facade to the footprint edge nearest the close Street View
        # panorama. Using the bounding-box corner clipped away the garage
        # opening and pedestrian gate.
        ring = np.asarray(poly.exterior.coords[:-1], dtype=float)
        pano_front = np.asarray(proj.xy(-19.59259759946505, -43.19577246371641))
        edge_idx = min(range(len(ring)), key=lambda i: LineString(
            [ring[i], ring[(i+1) % len(ring)]]).distance(Point(pano_front)))
        front_start = ring[edge_idx]
        front_end = ring[(edge_idx+1) % len(ring)]
        tangent = (front_end-front_start) / np.linalg.norm(front_end-front_start)
        center = np.asarray(poly.centroid.coords[0])
        inward = np.array([-tangent[1], tangent[0]])
        if np.dot(center-(front_start+front_end)/2.0, inward) < 0:
            inward *= -1.0
        front_outward_bearing = (math.degrees(math.atan2(-inward[0], -inward[1]))+360.0) % 360.0
        p0 = front_start
        local_coords = (ring-p0) @ np.column_stack((tangent,inward))
        width = float(np.linalg.norm(front_end-front_start))
        depth = float(max(0.0, local_coords[:,1].max()))
        if width < 6.0 or depth < 5.5:
            return
        footprint_local = Polygon(local_coords)

        z_floor1 = z_base + 3.05
        z_roof = z_floor1 + 2.72
        angle = math.atan2(tangent[1], tangent[0])
        transform = trimesh.transformations.rotation_matrix(angle, [0,0,1])
        transform[:3,3] = [p0[0],p0[1],0.0]

        def box(layer, u0, u1, v0, v1, za, zb):
            if min(u1-u0,v1-v0,zb-za) <= 0.015: return
            # Clip every custom component to the corrected building footprint.
            # The Street View frontage angle differs slightly from the source
            # polygon, so unclipped boxes could protrude into the sidewalk.
            rectangle = Polygon([(u0,v0),(u1,v0),(u1,v1),(u0,v1)])
            # The masonry retaining wall and its lettering sit outside the
            # roof footprint, on the upper street as seen in pano dSGQyJrg.
            # Preserve that separately observed wall while clipping the house.
            boundary_wall = layer in ("muro", "letras_muro") or (layer == "concreto" and v0 >= depth)
            footprint = rectangle if boundary_wall else rectangle.intersection(footprint_local)
            parts = [footprint] if isinstance(footprint,Polygon) else [q for q in getattr(footprint,"geoms",[]) if isinstance(q,Polygon)]
            for part in parts:
                if part.area < 0.01: continue
                mesh = trimesh.creation.extrude_polygon(part, zb-za)
                mesh.apply_translation([0,0,za])
                mesh.apply_transform(transform)
                casa_alvo_camadas[layer].append((mesh.vertices,mesh.faces))

        wall = casa_alvo_camadas["paredes"]
        blue = casa_alvo_camadas["azul"]
        # Slab-on-grade and the two side walls give the shop a real interior
        # depth instead of a flat façade stuck onto the generic house mesh.
        box("concreto",0,width,0,depth,z_base-.12,z_base+.04)
        box("paredes",0,.24,0,depth,z_base,z_floor1)
        box("paredes",width-.24,width,0,depth,z_base,z_floor1)
        box("paredes",0,width,depth-.24,depth,z_base,z_floor1)

        # Ground floor: a separate pedestrian entrance and a beige garage gate.
        person_l, person_r = .62, 1.62
        gate_l, gate_r = min(4.25,width*.48), width-.48
        opening_top = z_base+2.36
        box("paredes",0,person_l,0,.26,z_base,z_floor1)
        box("paredes",person_l,person_r,0,.26,opening_top,z_floor1)
        box("paredes",person_r,gate_l,0,.26,z_base,z_floor1)
        box("paredes",gate_l,gate_r,0,.26,opening_top,z_floor1)
        box("paredes",gate_r,width,0,.26,z_base,z_floor1)

        # Recessed pedestrian gate and horizontal-panel garage door.
        box("esquadrias",person_l-.06,person_r+.06,.02,.20,z_base+.03,z_base+2.43)
        box("portao_pedestre",person_l,person_r,.12,.18,z_base+.08,z_base+2.31)
        for u in np.linspace(person_l+.12,person_r-.12,5):
            box("esquadrias",float(u)-.025,float(u)+.025,.095,.13,z_base+.12,z_base+2.26)
        box("esquadrias",gate_l-.08,gate_r+.08,.04,.20,z_base+.04,z_base+2.43)
        box("portoes",gate_l,gate_r,.13,.19,z_base+.08,z_base+2.31)
        for k in range(1,7):
            zz=z_base+.08+(2.23*k/7)
            box("concreto",gate_l+.05,gate_r-.05,.095,.13,zz-.014,zz+.014)

        # Continuous balcony deck, recessed upper living room, blue interior
        # walls, large glazing and the prominent pale concrete support columns.
        box("concreto",0,width,0,2.25,z_floor1-.12,z_floor1+.10)
        upper_front=2.25
        side_win_v0=min(4.1,depth*.34)
        side_win_v1=min(depth-1.25,side_win_v0+4.4)
        side_win_bot=z_floor1+.55; side_win_top=z_roof-.32
        for side in ("left","right"):
            if side == "left":
                u0,u1=0,.24; pane0,pane1=.07,.15; frame0,frame1=-.015,.08
            else:
                u0,u1=width-.24,width; pane0,pane1=width-.15,width-.07; frame0,frame1=width-.08,width+.015
            # The openings are omitted from the side wall and glazed within the reveal.
            box("paredes",u0,u1,upper_front,side_win_v0,z_floor1,z_roof)
            box("paredes",u0,u1,side_win_v1,depth,z_floor1,z_roof)
            box("azul",u0,u1,side_win_v0,side_win_v1,z_floor1,side_win_bot)
            box("azul",u0,u1,side_win_v0,side_win_v1,side_win_top,z_roof)
            box("vidros",pane0,pane1,side_win_v0+.08,side_win_v1-.08,
                side_win_bot+.08,side_win_top-.08)
            box("pilares",frame0,frame1,side_win_v0-.08,side_win_v0+.02,
                side_win_bot-.08,side_win_top+.08)
            box("pilares",frame0,frame1,side_win_v1-.02,side_win_v1+.08,
                side_win_bot-.08,side_win_top+.08)
            box("pilares",frame0,frame1,side_win_v0,side_win_v1,side_win_bot-.08,side_win_bot)
            box("pilares",frame0,frame1,side_win_v0,side_win_v1,side_win_top,side_win_top+.08)
        box("paredes",0,width,depth-.24,depth,z_floor1,z_roof)
        win_l,win_r=.85,width-.85
        win_bot=z_floor1+.54; win_top=z_roof-.30
        box("azul",0,win_l,upper_front,upper_front+.24,z_floor1,z_roof)
        box("azul",win_r,width,upper_front,upper_front+.24,z_floor1,z_roof)
        box("azul",win_l,win_r,upper_front,upper_front+.24,z_floor1,win_bot)
        box("azul",win_l,win_r,upper_front,upper_front+.24,win_top,z_roof)
        box("vidros",win_l+.10,win_r-.10,upper_front+.10,upper_front+.16,win_bot+.06,win_top-.06)
        for u in np.linspace(win_l+.20,win_r-.20,5)[1:-1]:
            box("pilares",float(u)-.045,float(u)+.045,upper_front+.045,upper_front+.20,
                win_bot,win_top)
        # Open porch guard wall and two full-height columns match the Street
        # View's recessed blue balcony and white structural frame.
        box("azul",.65,width-.65,.02,.22,z_floor1+.10,z_floor1+.88)
        box("pilares",.25,.53,.05,.34,z_floor1,z_roof+.10)
        box("pilares",width-.53,width-.25,.05,.34,z_floor1,z_roof+.10)
        box("pilares",.40,width-.40,.02,.34,z_floor1+.84,z_floor1+.96)

        # Flat concrete roof with a low parapet and modest overhang.
        box("cobertura",-.12,width+.12,-.12,depth+.12,z_roof,z_roof+.20)
        parapet_bottom=z_roof+.20; parapet_top=z_roof+.82
        box("paredes",0,.18,0,depth,parapet_bottom,parapet_top)
        box("paredes",width-.18,width,0,depth,parapet_bottom,parapet_top)
        box("paredes",0,width,depth-.18,depth,parapet_bottom,parapet_top)
        box("paredes",0,width,0,.18,parapet_bottom,parapet_top)

        # Upper-street block wall follows local grade and stays at a realistic
        # retaining height instead of inheriting the full DEM step to the house pad.
        wall_v=depth+1.0; wall_thickness=.36
        wall_segments=max(6,int(math.ceil(width/1.0)))
        wall_segment_tops=[]
        for seg in range(wall_segments):
            u0=width*seg/wall_segments; u1=width*(seg+1)/wall_segments
            probe=np.asarray([p0+t*u+inward*(wall_v+.16) for u in np.linspace(u0,u1,3)])
            wall_ground=float(np.mean(alt(probe[:,0],probe[:,1])))
            # The reference is a street-side block wall roughly person-height.
            # Keep it attached to the sampled ground and cap it below the house pad.
            seg_top=min(wall_ground+1.75,z_base+.15)
            seg_bottom=wall_ground-.04
            wall_segment_tops.append(seg_top)
            box("muro",u0,u1,wall_v-wall_thickness/2,wall_v+wall_thickness/2,seg_bottom,seg_top)
        wall_top=float(np.mean(wall_segment_tops))
        # Concrete courses and staggered joints are shallow modeled geometry.
        for seg in range(wall_segments):
            u0=width*seg/wall_segments; u1=width*(seg+1)/wall_segments
            seg_top=wall_segment_tops[seg]
            course_count=max(1,int((seg_top-(seg_top-1.45))/.36))
            for course in range(1,course_count+1):
                zz=seg_top-course*.36
                if zz>seg_top-1.55:
                    box("concreto",u0,u1,wall_v+.18,wall_v+.205,zz-.012,zz+.012)
            if seg:
                joint_top=min(seg_top,wall_segment_tops[seg-1])
                box("concreto",u0-.012,u0+.012,wall_v+.18,wall_v+.205,joint_top-1.55,joint_top)
        text_image=Image.new("L",(126,57),0)
        text_draw=ImageDraw.Draw(text_image)
        font_path=os.path.join(os.environ.get("WINDIR",r"C:\Windows"),"Fonts","arialbd.ttf")
        font=ImageFont.truetype(font_path,14)
        for row,label in enumerate(("NÃO","JOGUE","LIXO")):
            bbox=text_draw.textbbox((0,0),label,font=font)
            text_draw.text(((126-(bbox[2]-bbox[0]))/2,row*18-bbox[1]),label,font=font,fill=255)
        pixels=np.asarray(text_image)>0
        text_width=min(width*.68,4.4); text_height=1.0
        u_start=(width-text_width)/2; z_text_bottom=wall_top-.48-text_height
        v_text=wall_v+wall_thickness/2+.012
        for row in range(pixels.shape[0]):
            runs=np.where(np.diff(np.r_[False,pixels[row],False].astype(np.int8))!=0)[0].reshape(-1,2)
            for x0,x1 in runs:
                if x1-x0<2: continue
                u0=u_start+text_width*x0/pixels.shape[1]
                u1=u_start+text_width*x1/pixels.shape[1]
                z1=z_text_bottom+text_height*(1-row/pixels.shape[0])
                z0=z_text_bottom+text_height*(1-(row+1)/pixels.shape[0])
                box("letras_muro",u0,u1,v_text,v_text+.025,z0,z1)

        # Segmental retaining foundation follows the surveyed terrain under the
        # footprint and meets the wall base without a buried or floating house.
        boundary=np.asarray(poly.exterior.coords)
        for i in range(len(boundary)-1):
            a_pt,b_pt=boundary[i],boundary[i+1]
            steps=max(1,int(math.ceil(np.linalg.norm(b_pt-a_pt)/1.0)))
            edge_pts=np.linspace(a_pt,b_pt,steps+1)
            edge_z=alt(edge_pts[:,0],edge_pts[:,1])
            for j in range(steps):
                pa,pb=edge_pts[j],edge_pts[j+1]
                za=min(float(edge_z[j]),z_base-.02); zb=min(float(edge_z[j+1]),z_base-.02)
                if z_base-za<.20 and z_base-zb<.20: continue
                predios_fundacoes.append((np.asarray([[pa[0],pa[1],z_base],[pb[0],pb[1],z_base],
                    [pb[0],pb[1],zb],[pa[0],pa[1],za]]),np.asarray([[0,1,2],[0,2,3]],dtype=int)))
        casas_centroides.append((poly.centroid.x,poly.centroid.y))
        roof_type_records.append({"building_id":casa_alvo_id,"footprint_area_m2":round(poly.area,2),
            "roof_type":"flat_slab","custom_model":True,"floors":2,"water_tank_detected":False})
        casa_alvo_modelada=True
        print(f"[+] Casa de referência {casa_alvo_id} modelada em 3D detalhado: {width:.1f} x {depth:.1f} m, 2 pavimentos.")

    def processar_edificacao(p, h_sugerida, building_id=None):
        if p.area < 5.0 or not p.is_valid:
            return

        c_pt = p.centroid
        casas_centroides.append((c_pt.x, c_pt.y))

        pts_arr = np.array(p.exterior.coords)
        sample_xy = np.vstack((pts_arr, np.asarray([c_pt.coords[0], p.representative_point().coords[0]])))
        ground_at_house = alt(sample_xy[:, 0], sample_xy[:, 1])
        # Set the floor at the high side of the pad. The old minimum-minus-0.6
        # rule buried houses on the sloping lots throughout Pedreira.
        z_base = float(np.max(ground_at_house)) - 0.12

        if str(building_id or "") == casa_alvo_id:
            modelar_casa_alvo(p,z_base)
            return

        h_parede = max(2.8, h_sugerida)
        z_topo = z_base + h_parede

        try:
            m_parede = trimesh.creation.extrude_polygon(p, h_parede + 0.6)
            m_parede.apply_translation([0, 0, z_base])
            predios_paredes.append((m_parede.vertices, m_parede.faces))
        except Exception:
            return

        # Concrete retaining/foundation skirts close the space below the raised
        # floor at the downhill edges instead of letting the house float.
        for boundary in [p.exterior,*list(p.interiors)]:
            ring=np.asarray(boundary.coords)
            for i_edge in range(len(ring) - 1):
                a_pt, b_pt = ring[i_edge], ring[i_edge + 1]
                edge_len=float(np.linalg.norm(b_pt-a_pt))
                steps=max(1,int(math.ceil(edge_len/1.25)))
                edge_pts=np.linspace(a_pt,b_pt,steps+1)
                edge_z=alt(edge_pts[:,0],edge_pts[:,1])
                for j_edge in range(steps):
                    pa,pb=edge_pts[j_edge],edge_pts[j_edge+1]
                    za=min(float(edge_z[j_edge]),z_base-.02)
                    zb=min(float(edge_z[j_edge+1]),z_base-.02)
                    if (z_base-za)<.25 and (z_base-zb)<.25:continue
                    v_found=np.asarray([[pa[0],pa[1],z_base],[pb[0],pb[1],z_base],
                                        [pb[0],pb[1],zb],[pa[0],pa[1],za]])
                    predios_fundacoes.append((v_found,np.asarray([[0,1,2],[0,2,3]],dtype=int)))

        area_predio = p.area
        tile_ratio, tank_xy, roof_sample_count = roof_evidence(p)
        # Red/orange roof pixels identify ceramic tile. Most local homes have
        # exposed concrete slabs; keep those flat so the ortho aligns naturally.
        has_pitched_tile_roof = area_predio < 280.0 and roof_sample_count >= 12 and tile_ratio >= 0.18
        roof_type_records.append({
            "building_id": str(building_id or ""),
            "footprint_area_m2": round(float(area_predio), 2),
            "sample_count": roof_sample_count,
            "terracotta_pixel_ratio": round(tile_ratio, 4),
            "roof_type": "ceramic_pitched" if has_pitched_tile_roof else "flat_slab",
            "water_tank_detected": tank_xy is not None
        })
        if has_pitched_tile_roof:
            try:
                p_eaves = p.buffer(0.25, join_style=2)
                coords_eaves = np.array(p_eaves.exterior.coords)[:-1]
                if len(coords_eaves) >= 3:
                    h_telhado = min(2.4, max(1.1, 0.22 * math.sqrt(area_predio)))
                    # Fit a roof ridge to the actual footprint orientation instead of
                    # pinching every roof to an artificial point at its center.
                    rect = np.asarray(p_eaves.minimum_rotated_rectangle.exterior.coords)[:-1]
                    edges = np.roll(rect, -1, axis=0) - rect
                    lengths = np.linalg.norm(edges, axis=1)
                    long_i = int(np.argmax(lengths)); short_i = (long_i + 1) % len(rect)
                    axis = edges[long_i] / max(lengths[long_i], 1e-6)
                    side = edges[short_i] / max(lengths[short_i], 1e-6)
                    width = max(lengths[short_i], 1.0)
                    center_rect = rect.mean(axis=0)
                    ridge_start = center_rect - axis * lengths[long_i] * .48
                    ridge_end = center_rect + axis * lengths[long_i] * .48
                    pts = [Point(float(x),float(y)) for x,y in coords_eaves]
                    for interior in p_eaves.interiors:
                        pts.extend(Point(float(x),float(y)) for x,y in list(interior.coords)[:-1])
                    pts += [Point(*ridge_start),Point(*ridge_end)]
                    roof_triangles = [t for t in triangulate_polygon(MultiPoint(pts)) if p_eaves.covers(t)]
                    all_xy = []
                    faces = []
                    lookup_v = {}
                    def roof_vertex(point):
                        key=(round(point.x,5),round(point.y,5))
                        if key not in lookup_v:
                            delta=np.asarray([point.x,point.y])-center_rect
                            across=abs(float(np.dot(delta,side)))
                            z=z_topo+h_telhado*max(0.0,1.0-across/(width*.5))
                            lookup_v[key]=len(all_xy);all_xy.append([point.x,point.y,z])
                        return lookup_v[key]
                    for tri in roof_triangles:
                        ring=list(tri.exterior.coords)[:-1]
                        if len(ring)==3: faces.append([roof_vertex(Point(*q)) for q in ring])
                    if faces: predios_telhados_col.append((np.asarray(all_xy),np.asarray(faces)))
            except Exception:
                pass
        else:
            try:
                m_teto = trimesh.creation.extrude_polygon(p, 0.35)
                m_teto.apply_translation([0, 0, z_topo])
                predios_telhados_lajes.append((m_teto.vertices, m_teto.faces))
                if tank_xy is not None:
                    # Blue circular roof objects in the aerial image are modeled as
                    # individual plastic water tanks, not printed into the roof.
                    tanque = trimesh.creation.cylinder(radius=0.43, height=0.78, sections=16)
                    tanque.apply_translation([float(tank_xy[0]), float(tank_xy[1]), z_topo + 0.35 + 0.39])
                    predios_caixas_dagua.append((tanque.vertices, tanque.faces))
            except Exception:
                pass

    if casas_geojson_path and os.path.exists(casas_geojson_path):
        print(f"[*] Processando {casas_geojson_path} para modelagem de casas reais...")
        try:
            dados_geo = json.load(open(casas_geojson_path, "r", encoding="utf-8"))
            for feat in dados_geo.get("features", []):
                geom = feat.get("geometry", {})
                props = feat.get("properties", {})
                gtype = geom.get("type")
                coords_list = []
                if gtype == "Polygon":
                    coords_list = [geom.get("coordinates", [])]
                elif gtype == "MultiPolygon":
                    coords_list = [rings for rings in geom.get("coordinates", []) if rings]

                for polygon_rings in coords_list:
                    if not polygon_rings or len(polygon_rings[0]) < 4: continue
                    outer = [proj.xy(lat, lon) for lon, lat, *_ in polygon_rings[0]]
                    holes = [[proj.xy(lat, lon) for lon, lat, *_ in ring] for ring in polygon_rings[1:]]
                    try: poly = Polygon(outer, holes)
                    except Exception: continue
                    if not poly.is_empty:
                        try:
                            for p in partes_poly(poly):
                                h = float(props.get("height") or (props.get("levels", 1) * 3.2) or 3.8)
                                processar_edificacao(p, h, feat.get("id"))
                        except Exception as ex:
                            print("[-] Aviso ao recortar pegada de edificação:", ex)
            print(f"[+] {len(predios_paredes) + int(casa_alvo_modelada)} casas reais modeladas, incluindo a residência de referência.")
        except Exception as ex:
            print("[-] Erro ao processar GeoJSON de edificações:", ex)

    # -------------------------------------------------------------
    # 9. VEGETAÇÃO REAL (GEOPORTAL 1:1000 OU DETECÇÃO SATÉLITE)
    # -------------------------------------------------------------
    arvores_troncos = []
    arvores_copas = []

    gp_arv_path = os.path.join(a.saida, "referencias_satelite", "geoportal_edgv_1000_arvore_isolada_ponto_pedreira.geojson")
    if not a.sem_arvores and os.path.exists(gp_arv_path):
        print("[*] Carregando árvores isoladas oficiais 1:1000 do Geoportal...")
        gp_arv = json.load(open(gp_arv_path, "r", encoding="utf-8"))
        tree_bld = cKDTree(casas_centroides) if casas_centroides else None
        arvores_reais = []
        for feat in gp_arv.get("features", []):
            g = feat.get("geometry") or {}
            coords_g = g.get("coordinates") or []
            if g.get("type") == "Point" and len(coords_g) >= 2:
                vx, vy = proj.xy(*utm23s_to_lonlat(coords_g[0], coords_g[1])[::-1])
                if abs(vx) > R * 0.96 or abs(vy) > R * 0.96:
                    continue
                if tree_bld:
                    d_bld, _ = tree_bld.query([vx, vy])
                    if d_bld < 2.2:
                        continue
                if tree_roads:
                    d_rd, idx_rd = tree_roads.query([vx, vy])
                    if d_rd < (all_road_w[idx_rd] / 2.0 + 0.6):
                        continue
                arvores_reais.append((vx, vy, float(alt(vx, vy)[0])))

        proto_tronco = trimesh.creation.cylinder(radius=0.18, height=2.4, sections=6)
        proto_copa = trimesh.creation.icosphere(subdivisions=1, radius=1.6)
        rng_arv = random.Random(202612)
        for ax, ay, az in arvores_reais:
            escala = rng_arv.uniform(0.85, 1.25)
            t_mesh = proto_tronco.copy()
            t_mesh.apply_scale([escala, escala, escala * 1.1])
            t_mesh.apply_translation([ax, ay, az + 1.2 * escala])
            arvores_troncos.append((t_mesh.vertices, t_mesh.faces))

            c_mesh = proto_copa.copy()
            c_mesh.apply_scale([escala, escala, escala * 0.95])
            c_mesh.apply_translation([ax, ay, az + (2.4 + 1.2) * escala])
            arvores_copas.append((c_mesh.vertices, c_mesh.faces))
        print(f"[+] {len(arvores_reais)} árvores oficiais 1:1000 posicionadas no modelo.")
    elif not a.sem_arvores and sat_img is not None:
        print("[*] Detectando vegetação real a partir da ortofoto de satélite (ExG > 30)...")
        w_img, h_img = sat_img.size
        arr_img = np.array(sat_img, dtype=float)
        # Índice de Excesso de Verde (ExG = 2*G - R - B)
        exg_map = 2.0 * arr_img[:, :, 1] - arr_img[:, :, 0] - arr_img[:, :, 2]

        tree_bld = cKDTree(casas_centroides) if casas_centroides else None

        # Amostragem em grade de 14 em 14 metros
        step_veg = 14.0
        xs_veg = np.arange(-R * 0.92, R * 0.92, step_veg)
        ys_veg = np.arange(-R * 0.92, R * 0.92, step_veg)
        XV, YV = np.meshgrid(xs_veg, ys_veg)
        cand_x = XV.ravel()
        cand_y = YV.ravel()

        u_veg = (cand_x + R) / (2.0 * R)
        v_veg = (cand_y + R) / (2.0 * R)
        cols_veg = np.clip((u_veg * (w_img - 1)).astype(int), 0, w_img - 1)
        rows_veg = np.clip(((1.0 - v_veg) * (h_img - 1)).astype(int), 0, h_img - 1)

        scores_veg = exg_map[rows_veg, cols_veg]
        idx_green = np.where(scores_veg > 30.0)[0]

        arvores_reais = []
        for i_cand in idx_green:
            vx, vy = cand_x[i_cand], cand_y[i_cand]

            # 1. Não encostar em casas reais
            if tree_bld:
                d_bld, _ = tree_bld.query([vx, vy])
                if d_bld < 6.5:
                    continue

            # 2. Não invadir o leito das vias reais
            if tree_roads:
                d_rd, idx_rd = tree_roads.query([vx, vy])
                w_rd = all_road_w[idx_rd]
                if d_rd < (w_rd / 2.0 + 1.2):
                    continue

            vz = float(alt(vx, vy)[0])
            arvores_reais.append((vx, vy, vz))

        # Seleciona até 550 árvores reais para manter performance ultra-fluida
        random.shuffle(arvores_reais)
        arvores_reais = arvores_reais[:550]

        proto_tronco = trimesh.creation.cylinder(radius=0.18, height=2.4, sections=6)
        proto_copa = trimesh.creation.icosphere(subdivisions=1, radius=1.6)

        for ax, ay, az in arvores_reais:
            escala = random.uniform(0.85, 1.25)
            # Tronco
            t_mesh = proto_tronco.copy()
            t_mesh.apply_scale([escala, escala, escala * 1.1])
            t_mesh.apply_translation([ax, ay, az + 1.2 * escala])
            arvores_troncos.append((t_mesh.vertices, t_mesh.faces))

            # Copa
            c_mesh = proto_copa.copy()
            c_mesh.apply_scale([escala, escala, escala * 0.95])
            c_mesh.apply_translation([ax, ay, az + (2.4 + 1.2) * escala])
            arvores_copas.append((c_mesh.vertices, c_mesh.faces))

        print(f"[+] {len(arvores_reais)} árvores posicionadas estritamente em áreas verdes reais do satélite.")

    # -------------------------------------------------------------
    # 10. POSTES CEMIG (GEOPORTAL 1:1000 OU ALINHAMENTO VIÁRIO)
    # -------------------------------------------------------------
    gp_poste_path = os.path.join(a.saida, "referencias_satelite", "geoportal_edgv_1000_poste_ponto_pedreira.geojson")
    if not a.sem_postes and os.path.exists(gp_poste_path):
        gp_postes = json.load(open(gp_poste_path, "r", encoding="utf-8"))
        postes_geoportal = []
        for feat in gp_postes.get("features", []):
            g = feat.get("geometry") or {}
            coords_g = g.get("coordinates") or []
            if g.get("type") == "Point" and len(coords_g) >= 2:
                px, py = proj.xy(*utm23s_to_lonlat(coords_g[0], coords_g[1])[::-1])
                if abs(px) > R * 0.96 or abs(py) > R * 0.96:
                    continue
                pz = float(alt(px, py)[0])
                ang = 0.0
                if tree_roads is not None and len(all_road_pts):
                    _, idx_rd = tree_roads.query([px, py])
                    rx, ry = all_road_pts[idx_rd]
                    ang = math.atan2(ry - py, rx - px)
                postes_geoportal.append((px, py, pz, ang))
        if postes_geoportal:
            pontos_postes_reais = postes_geoportal
            print(f"[+] {len(pontos_postes_reais)} postes oficiais 1:1000 carregados do Geoportal.")

    postes_list = []
    if not a.sem_postes and pontos_postes_reais:
        print("[*] Instalando postes de energia CEMIG em alinhamento real na calçada...")
        proto_haste = trimesh.creation.cylinder(radius=0.075, height=6.0, sections=6)
        proto_braco = trimesh.creation.cylinder(radius=0.045, height=1.4, sections=5)
        proto_luminaria = trimesh.creation.box([0.6, 0.25, 0.15])  # cápsula da luminária

        for px, py, pz, ang in pontos_postes_reais:
            h_mesh = proto_haste.copy()
            h_mesh.apply_translation([px, py, pz + 3.0])
            postes_list.append((h_mesh.vertices, h_mesh.faces))

            b_mesh = proto_braco.copy()
            b_mesh.apply_transform(trimesh.transformations.rotation_matrix(math.pi / 2.2, [0, 1, 0]))
            b_mesh.apply_transform(trimesh.transformations.rotation_matrix(ang, [0, 0, 1]))
            b_mesh.apply_translation([px, py, pz + 5.6])
            postes_list.append((b_mesh.vertices, b_mesh.faces))

            # Luminária no topo do braço
            lum = proto_luminaria.copy()
            offs_x = math.cos(ang) * 0.9
            offs_y = math.sin(ang) * 0.9
            lum.apply_translation([px + offs_x, py + offs_y, pz + 5.55])
            postes_list.append((lum.vertices, lum.faces))

        print(f"[+] {len(pontos_postes_reais)} postes de iluminação (com luminária) instalados.")

    # Postes da BR (mais altos: 8m)
    if not a.sem_postes and pontos_luminarias_br:
        print("[*] Instalando iluminação viária da BR (postes de 8m)...")
        proto_br_haste = trimesh.creation.cylinder(radius=0.10, height=8.5, sections=6)
        proto_br_braco = trimesh.creation.cylinder(radius=0.06, height=2.0, sections=5)
        proto_br_lum = trimesh.creation.box([1.0, 0.35, 0.2])

        for px, py, pz, ang in pontos_luminarias_br:
            h_mesh = proto_br_haste.copy()
            h_mesh.apply_translation([px, py, pz + 4.25])
            postes_list.append((h_mesh.vertices, h_mesh.faces))

            b_mesh = proto_br_braco.copy()
            b_mesh.apply_transform(trimesh.transformations.rotation_matrix(math.pi / 2.15, [0, 1, 0]))
            b_mesh.apply_transform(trimesh.transformations.rotation_matrix(ang, [0, 0, 1]))
            b_mesh.apply_translation([px, py, pz + 8.2])
            postes_list.append((b_mesh.vertices, b_mesh.faces))

            lum = proto_br_lum.copy()
            offs_x = math.cos(ang) * 1.4
            offs_y = math.sin(ang) * 1.4
            lum.apply_translation([px + offs_x, py + offs_y, pz + 8.15])
            postes_list.append((lum.vertices, lum.faces))

        print(f"[+] {len(pontos_luminarias_br)} postes de iluminação da BR instalados.")

    # -------------------------------------------------------------
    # 10.5 CAMADAS URBANAS 1:1000 DO GEOPORTAL (CALÇADAS, MUROS, ROCHAS, ESCADARIAS)
    # -------------------------------------------------------------
    gp_calcadas = []
    gp_muros = []
    gp_muros_arrimo = []
    gp_cercas = []
    gp_rochas = []
    gp_escadarias = []

    def extrudir_poligono_terreno(poly, espessura=0.14, elev=0.04, destino=None):
        if poly.is_empty or poly.area < 0.25 or destino is None:
            return
        pts = np.asarray(poly.exterior.coords)
        zs = alt(pts[:, 0], pts[:, 1])
        z_top = float(np.median(zs)) + elev
        z_bot = float(np.min(zs)) - espessura
        h = max(0.08, z_top - z_bot)
        try:
            m = trimesh.creation.extrude_polygon(poly, h)
            m.apply_translation([0, 0, z_bot])
            destino.append((m.vertices, m.faces))
        except Exception:
            pass

    def extrudir_linha_terreno(line, largura, altura, destino):
        if line.is_empty or line.length < 0.5:
            return
        coords_l = list(line.coords)
        for i in range(len(coords_l) - 1):
            p1, p2 = np.asarray(coords_l[i][:2]), np.asarray(coords_l[i + 1][:2])
            seg_len = float(np.linalg.norm(p2 - p1))
            if seg_len < 0.25:
                continue
            n_sub = max(1, int(math.ceil(seg_len / 4.0)))
            pts_sub = np.linspace(p1, p2, n_sub + 1)
            for j in range(n_sub):
                a_pt, b_pt = pts_sub[j], pts_sub[j + 1]
                mid = (a_pt + b_pt) / 2.0
                if abs(mid[0]) > R * 0.96 or abs(mid[1]) > R * 0.96:
                    continue
                seg = LineString([a_pt, b_pt]).buffer(largura / 2.0, cap_style=2)
                if seg.is_empty:
                    continue
                z_g = float(alt(mid[0], mid[1])[0]) - 0.15
                try:
                    m = trimesh.creation.extrude_polygon(seg, altura + 0.15)
                    m.apply_translation([0, 0, z_g])
                    destino.append((m.vertices, m.faces))
                except Exception:
                    pass

    gp_passeio_path = os.path.join(a.saida, "referencias_satelite", "geoportal_edgv_1000_passeio_poligono_pedreira.geojson")
    if os.path.exists(gp_passeio_path):
        gp_pas = json.load(open(gp_passeio_path, "r", encoding="utf-8"))
        for feat in gp_pas.get("features", []):
            g_loc = geoportal_geom_local(feat.get("geometry"))
            if g_loc is None:
                continue
            for p_part in partes_poly(g_loc):
                extrudir_poligono_terreno(p_part, espessura=0.18, elev=0.10, destino=gp_calcadas)
        print(f"[+] Calçadas oficiais 1:1000 integradas: {len(gp_calcadas)} polígonos.")

    gp_delim_path = os.path.join(a.saida, "referencias_satelite", "geoportal_edgv_1000_delimitacao_fisica_linha_pedreira.geojson")
    if os.path.exists(gp_delim_path):
        gp_del = json.load(open(gp_delim_path, "r", encoding="utf-8"))
        for feat in gp_del.get("features", []):
            layer_name = str((feat.get("properties") or {}).get("LAYER", ""))
            g_loc = geoportal_geom_local(feat.get("geometry"))
            if g_loc is None:
                continue
            for l_part in partes_linha(g_loc):
                if layer_name == "GE_MURO":
                    extrudir_linha_terreno(l_part, 0.22, 1.75, gp_muros)
                elif layer_name == "GE_MURO_DE_ARRIMO":
                    extrudir_linha_terreno(l_part, 0.36, 2.30, gp_muros_arrimo)
                elif layer_name == "GE_CERCA":
                    extrudir_linha_terreno(l_part, 0.10, 1.25, gp_cercas)
        print(f"[+] Delimitações 1:1000: {len(gp_muros)} segs muro, {len(gp_muros_arrimo)} arrimo, {len(gp_cercas)} cerca.")

    gp_rocha_path = os.path.join(a.saida, "referencias_satelite", "geoportal_edgv_1000_rocha_poligono_pedreira.geojson")
    if os.path.exists(gp_rocha_path):
        for feat in json.load(open(gp_rocha_path, "r", encoding="utf-8")).get("features", []):
            g_loc = geoportal_geom_local(feat.get("geometry"))
            if g_loc is not None:
                for p_part in partes_poly(g_loc):
                    extrudir_poligono_terreno(p_part, espessura=0.40, elev=0.65, destino=gp_rochas)

    gp_esc_path = os.path.join(a.saida, "referencias_satelite", "geoportal_edgv_1000_escadaria_poligono_pedreira.geojson")
    if os.path.exists(gp_esc_path):
        for feat in json.load(open(gp_esc_path, "r", encoding="utf-8")).get("features", []):
            g_loc = geoportal_geom_local(feat.get("geometry"))
            if g_loc is not None:
                for p_part in partes_poly(g_loc):
                    extrudir_poligono_terreno(p_part, espessura=0.25, elev=0.20, destino=gp_escadarias)

    # -------------------------------------------------------------
    # 11. MONTAGEM DAS MALHAS NA CENA
    # -------------------------------------------------------------
    print("[*] Integrando malhas com materiais PBR...")

    # At street junctions, sidewalk, curb and gutter strips of one OSM way used
    # to continue through the intersecting carriageway. They were already cut
    # per way by recortar_na_juncao; report the totals.
    print(f"[+] Junções viárias: {removidos_juncao['calcadas']} triângulos de calçadas, "
          f"{removidos_juncao['meio_fio']} de meio-fio e {removidos_juncao['sarjetas']} "
          f"de sarjetas recortados nas bocas dos cruzamentos.")

    def adicionar_camada(nome, lista_vf, cor_rgba, metallic=0.05, roughness=0.85):
        m = juntar_meshes(lista_vf)
        if m is not None and len(m.faces) > 0:
            aplicar_cor_material(m, cor_rgba, metallic, roughness)
            scene.add_geometry(m, node_name=nome, geom_name=nome)
            print(f"  ✓ {nome:<22}: {len(m.faces):>7} triângulos")
            return m
        return None

    adicionar_camada("vias_asfalto",     asfalto_meshes,        CORES["asfalto"],       metallic=0.02, roughness=0.93)
    adicionar_camada("vias_calcadas",    calcadas_meshes,       CORES["calcadas"],      metallic=0.02, roughness=0.92)
    adicionar_camada("vias_meio_fio",    meio_fio_meshes,       CORES["meio_fio"],      metallic=0.01, roughness=0.95)
    adicionar_camada("vias_sarjetas",    sarjetas_meshes,       CORES["sarjeta"],       metallic=0.02, roughness=0.94)
    adicionar_camada("sinalizacao_faixas", faixas_meshes,       CORES["faixa_amarela"],metallic=0.05, roughness=0.58)
    if faixas_brancas_meshes:
        adicionar_camada("sinalizacao_bordo", faixas_brancas_meshes, CORES["faixa_branca"], metallic=0.05, roughness=0.58)
    adicionar_camada("vias_pedestres",   pedestres_meshes,      CORES["vias_pedestres"],metallic=0.02, roughness=0.9)

    if campo_grama_meshes:
        adicionar_camada("campo_futebol", campo_grama_meshes, CORES["campo_grama"], metallic=0.01, roughness=0.9)
    if campo_linhas_meshes:
        adicionar_camada("campo_linhas", campo_linhas_meshes, CORES["campo_linhas"], metallic=0.05, roughness=0.6)
    if traves_meshes:
        adicionar_camada("campo_traves", traves_meshes, CORES["traves"], metallic=0.4, roughness=0.4)
    if quadra_superficie_meshes:
        adicionar_camada("quadras_esportivas", quadra_superficie_meshes, [77, 112, 119, 255], metallic=0.01, roughness=0.92)
    if quadra_marcacao_meshes:
        adicionar_camada("quadras_contornos", quadra_marcacao_meshes, [225, 226, 214, 255], metallic=0.0, roughness=0.75)

    if predios_paredes:
        adicionar_camada("predios_paredes", predios_paredes, CORES["paredes"], metallic=0.02, roughness=0.88)
    if predios_fundacoes:
        adicionar_camada("predios_fundacoes", predios_fundacoes, [146, 143, 135, 255], metallic=0.0, roughness=0.96)
    if predios_telhados_col:
        adicionar_camada("predios_telhados", predios_telhados_col, CORES["telhados_colonial"], metallic=0.02, roughness=0.85)
    if predios_telhados_lajes:
        adicionar_camada("predios_lajes", predios_telhados_lajes, CORES["telhados_lajes"], metallic=0.05, roughness=0.9)
    if predios_caixas_dagua:
        adicionar_camada("predios_caixas_dagua", predios_caixas_dagua, [48, 125, 174, 255], metallic=0.03, roughness=0.62)
    casa_camada_cores = {
        "paredes": ([222, 211, 187, 255], .02, .90),
        "azul": ([46, 108, 146, 255], .02, .82),
        "concreto": ([174, 171, 160, 255], .02, .92),
        "pilares": ([177, 211, 223, 255], .02, .82),
        "portoes": ([206, 183, 143, 255], .04, .82),
        "portao_pedestre": ([84, 113, 126, 255], .10, .72),
        "vidros": ([30, 61, 71, 255], .22, .16),
        "esquadrias": ([43, 91, 72, 255], .18, .48),
        "cobertura": ([119, 125, 126, 255], .02, .91),
        "muro": ([151, 146, 134, 255], .01, .96),
        "letras_muro": ([232, 229, 214, 255], .0, .86),
    }
    for parte, bucket in casa_alvo_camadas.items():
        if bucket:
            cor,metallic,roughness=casa_camada_cores[parte]
            adicionar_camada(f"casa_referencia_{parte}",bucket,cor,metallic,roughness)

    if arvores_troncos:
        adicionar_camada("arvores_troncos", arvores_troncos, CORES["arvores_tronco"], metallic=0.02, roughness=0.95)
    if arvores_copas:
        adicionar_camada("arvores_copas", arvores_copas, CORES["arvores_copa"], metallic=0.01, roughness=0.8)

    if postes_list:
        adicionar_camada("postes_iluminacao", postes_list, CORES["postes"], metallic=0.35, roughness=0.6)
    if gp_calcadas:
        adicionar_camada("geoportal_calcadas", gp_calcadas, CORES["calcadas"], metallic=0.02, roughness=0.92)
    if gp_muros:
        adicionar_camada("geoportal_muros", gp_muros, [188, 182, 170, 255], metallic=0.02, roughness=0.94)
    if gp_muros_arrimo:
        adicionar_camada("geoportal_muros_arrimo", gp_muros_arrimo, [142, 140, 134, 255], metallic=0.02, roughness=0.95)
    if gp_cercas:
        adicionar_camada("geoportal_cercas", gp_cercas, [118, 92, 66, 255], metallic=0.04, roughness=0.88)
    if gp_rochas:
        adicionar_camada("geoportal_rochas", gp_rochas, [96, 94, 92, 255], metallic=0.03, roughness=0.96)
    if gp_escadarias:
        adicionar_camada("geoportal_escadarias", gp_escadarias, CORES["vias_pedestres"], metallic=0.02, roughness=0.92)

    # -------------------------------------------------------------
    # 12. EXPORTAÇÃO DOS ARQUIVOS FINAIS
    # -------------------------------------------------------------
    # POIs reais adicionais conhecidos da Pedreira
    # Escola Estadual da Fazenda da Betânia (Rua Pássaro Verde)
    labels.append({
        "tipo": "escola",
        "nome": "E.E. Fazenda da Betânia",
        "x": -82.2,
        "y": -26.8,
        "z": float(alt(-82.2, -26.8)[0]) + 4.0
    })

    json.dump({
        "centro": {"lat": a.lat, "lon": a.lon},
        "raio_m": R,
        "exagero_vertical": a.exag,
        "altitude_minima_m": float(zmin),
        "estatisticas": {
            "edificacoes_reais": len(predios_paredes) + int(casa_alvo_modelada),
            "telhados_laje_plana": sum(r["roof_type"] == "flat_slab" for r in roof_type_records),
            "telhados_telha_inclinada": sum(r["roof_type"] == "ceramic_pitched" for r in roof_type_records),
            "caixas_dagua_modeladas_em_3d": len(predios_caixas_dagua),
            "edificacoes_recortadas_para_nao_invadir_asfalto": edif_retirados_vias,
            "area_edificacoes_retirada_do_asfalto_m2": round(area_retirada_vias, 2),
            "segmentos_fundacao_em_lotes_inclinados": len(predios_fundacoes),
            "arvores_satelite": len(arvores_copas) if arvores_copas else 0,
            "postes_cemig": len(pontos_postes_reais) if not a.sem_postes else 0,
            "campo_futebol": True if campo_grama_meshes else False,
            "quadra_esportiva_geoportal": bool(quadra_superficie_meshes),
            "edificacoes_removidas_de_quadras": casas_removidas_quadras,
            "area_edificacoes_retirada_de_quadras_m2": round(area_retirada_quadras, 2)
        },
        "labels": labels
    }, open(os.path.join(a.saida, "labels.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    json.dump({"source_image": os.path.relpath(sat_path) if sat_path else None,
               "method": "terracotta roof-pixel ratio sampled inside each building footprint; blue aerial objects become 3D water tanks",
               "pitched_tile_threshold": 0.18,
               "buildings": roof_type_records},
              open(os.path.join(a.saida, "roof_types.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(f"[*] Coberturas pela ortofoto: planas={sum(r['roof_type']=='flat_slab' for r in roof_type_records)} | telha inclinada={sum(r['roof_type']=='ceramic_pitched' for r in roof_type_records)} | caixas d'agua 3D={len(predios_caixas_dagua)}")

    json.dump({"versao": 1,
               "altura_m": 0.14,
               "sistema": "mundo do visualizador: x = modelo x, z = -modelo y",
               "segmentos": colisores_segmentos},
              open(os.path.join(a.saida, "colisores_calcada.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print(f"[+] Colisores de meio-fio: {len(colisores_segmentos)} trechos exportados "
          f"({sum(len(s['pontos']) for s in colisores_segmentos)} pontos).")

    glb_out = os.path.join(a.saida, "bairro.glb")

    print("\n[*] Exportando modelo binário GLTF 2.0 (.glb)...")
    scene.export(glb_out)

    # Bake the Rua Pardal pilot geometry and PBR materials into the exported GLB.
    if math.isclose(a.lat, -19.5944, abs_tol=1e-7) and math.isclose(a.lon, -43.1938, abs_tol=1e-7):
        from aplicar_piloto_rua_pardal import enrich as enriquecer_modelo
        enriquecer_modelo(a.saida)
    else:
        print("[!] Piloto da Rua Pardal não aplicado: a área usa outro centro geográfico.")

    print(f"\n[+] Modelo 3D da Pedreira (Itabira/MG) Gerado com Fidelidade Real!")
    print(f"    - Arquivo GLB: ./{glb_out} ({os.path.getsize(glb_out) // 1024} KB)")
    print(f"    - Desnível topográfico real: {Z.max() - zmin:.0f} m")


if __name__ == "__main__":
    main()
