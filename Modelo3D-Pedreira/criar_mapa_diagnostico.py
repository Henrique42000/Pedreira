import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).parent
OUT = ROOT / "saida" / "mapa_aereo_identificacao_ruas_casas_relevo.png"
IMG = ROOT / "saida" / "satelite.png"
REF = ROOT / "saida" / "referencias_satelite"

meta = json.loads((REF / "imagens_usadas.json").read_text(encoding="utf-8"))
bbox = meta["bbox_wgs84"]
image = Image.open(IMG).convert("RGBA")
w, h = image.size
draw = ImageDraw.Draw(image, "RGBA")

def px(lon, lat):
    return ((lon - bbox["west"]) / (bbox["east"] - bbox["west"]) * w,
            (bbox["north"] - lat) / (bbox["north"] - bbox["south"]) * h)

def line_coords(coords):
    return [px(*p[:2]) for p in coords]

def read_geo(name):
    return json.loads((REF / name).read_text(encoding="utf-8"))

def utm23s_to_lonlat(x, y):
    # Inverse SIRGAS 2000 / UTM 23S (same projection used by the model builder).
    a, e2, k0 = 6378137.0, 0.00669438002290, 0.9996
    ep2 = e2 / (1.0 - e2)
    x, y = float(x) - 500000.0, float(y) - 10000000.0
    m = y / k0
    mu = m / (a * (1-e2/4-3*e2**2/64-5*e2**3/256))
    e1 = (1.0 - math.sqrt(1.0-e2)) / (1.0 + math.sqrt(1.0-e2))
    p1 = (mu + (3*e1/2-27*e1**3/32)*math.sin(2*mu)
          + (21*e1**2/16-55*e1**4/32)*math.sin(4*mu)
          + 151*e1**3/96*math.sin(6*mu) + 1097*e1**4/512*math.sin(8*mu))
    s, c, t = math.sin(p1), math.cos(p1), math.tan(p1)
    n = a / math.sqrt(1-e2*s*s)
    t2, c1 = t*t, ep2*c*c
    r = a*(1-e2)/(1-e2*s*s)**1.5
    d = x/(n*k0)
    lat = p1-(n*t/r)*(d*d/2-(5+3*t2+10*c1-4*c1*c1-9*ep2)*d**4/24
          +(61+90*t2+298*c1+45*t2*t2-252*ep2-3*c1*c1)*d**6/720)
    lon = math.radians(-45)+(d-(1+2*t2+c1)*d**3/6
          +(5-2*c1+28*t2-3*c1*c1+8*ep2+24*t2*t2)*d**5/120)/c
    return math.degrees(lon), math.degrees(lat)

# City road centerlines from OSM, rendered with a casing so they remain legible over roofs.
roads = read_geo("ruas_area_marcacao.geojson")["features"]
for feature in roads:
    props = feature.get("properties", {})
    geom = feature["geometry"]
    if geom["type"] == "LineString":
        paths = [geom["coordinates"]]
    elif geom["type"] == "MultiLineString":
        paths = geom["coordinates"]
    else:
        continue
    for coords in paths:
        pts = line_coords(coords)
        if len(pts) < 2:
            continue
        is_br = "Rodovia" in str(props.get("nome", "")) or "MG-462" in str(props.get("nome", ""))
        draw.line(pts, fill=(8, 22, 35, 225), width=18 if is_br else 12, joint="curve")
        draw.line(pts, fill=(42, 220, 245, 245), width=10 if is_br else 6, joint="curve")

# Building footprints: outlined individually, lightly tinted so the source image remains visible.
buildings = json.loads((ROOT / "saida" / "overture_buildings.geojson").read_text(encoding="utf-8"))["features"]
for feature in buildings:
    geom = feature.get("geometry") or {}
    if geom.get("type") != "Polygon":
        continue
    for ring in geom["coordinates"][:1]:
        pts = line_coords(ring)
        if len(pts) >= 4:
            draw.polygon(pts, fill=(255, 188, 61, 28), outline=(255, 218, 104, 220), width=2)

# User-identified terrain categories: blue marks are flat, green marks are inclined.
marks = read_geo("marcacao_usuario_relevo.geojson")["features"]
for feature in marks:
    props, geom = feature.get("properties", {}), feature.get("geometry", {})
    if geom.get("type") not in ("LineString", "MultiLineString"):
        continue
    cls = str(props.get("classe", ""))
    color = (48, 135, 255, 255) if cls == "plano" else (49, 235, 120, 255)
    paths = [geom["coordinates"]] if geom["type"] == "LineString" else geom["coordinates"]
    for coords in paths:
        pts = line_coords(coords)
        if len(pts) >= 2:
            draw.line(pts, fill=(0, 0, 0, 210), width=18, joint="curve")
            draw.line(pts, fill=color, width=11, joint="curve")

# Geoportal contour lines help locate the hill landforms; values are elevations in metres.
contours_path = REF / "geoportal_leg_rel_curva_nivel_curva_nivel_pedreira.geojson"
if contours_path.exists():
    contours = json.loads(contours_path.read_text(encoding="utf-8"))["features"]
    for feature in contours:
        # Show every fifth metre so the one-metre source lines do not hide the imagery.
        if int(feature.get("properties", {}).get("cvr_cota", 0)) % 5 != 0:
            continue
        geom = feature.get("geometry") or {}
        if geom.get("type") not in ("LineString", "MultiLineString"):
            continue
        paths = [geom["coordinates"]] if geom["type"] == "LineString" else geom["coordinates"]
        for coords in paths:
            pts = []
            # Decimate long polylines for a crisp, light reference overlay.
            for x, y, *rest in coords[::max(1, len(coords)//300)]:
                lon, lat = utm23s_to_lonlat(x, y)
                if bbox["west"] <= lon <= bbox["east"] and bbox["south"] <= lat <= bbox["north"]:
                    pts.append(px(lon, lat))
            if len(pts) >= 2:
                draw.line(pts, fill=(255, 110, 60, 145), width=2)

# Header and compact legend, kept in the image instead of obscuring the central neighborhood.
font_path = Path("C:/Windows/Fonts/arial.ttf")
font = ImageFont.truetype(str(font_path), 39) if font_path.exists() else ImageFont.load_default()
small = ImageFont.truetype(str(font_path), 30) if font_path.exists() else ImageFont.load_default()
draw.rectangle((0, 0, w, 195), fill=(8, 17, 28, 225))
draw.text((45, 24), "PEDREIRA — LEITURA DA IMAGEM AÉREA", font=font, fill=(255, 255, 255, 255))
draw.text((48, 86), "Ortofoto municipal 2020 + Esri 2023 · sobreposições geográficas", font=small, fill=(207, 222, 234, 255))

ly = h - 175
draw.rounded_rectangle((25, ly - 22, 1300, h - 20), radius=20, fill=(8, 17, 28, 220), outline=(255, 255, 255, 120), width=2)
items = [
    ((42, 220, 245, 255), "Ruas identificadas (OSM)"),
    ((255, 218, 104, 255), "Pegadas de casas (Overture/Microsoft)"),
    ((48, 135, 255, 255), "Trechos planos marcados em azul"),
    ((49, 235, 120, 255), "Trechos inclinados marcados em verde"),
    ((255, 110, 60, 220), "Curvas de nível do Geoportal"),
]
for i, (color, label) in enumerate(items):
    x = 52 + (i // 3) * 650
    y = ly + (i % 3) * 47
    draw.line((x, y + 16, x + 65, y + 16), fill=color, width=9)
    draw.text((x + 83, y), label, font=small, fill=(255, 255, 255, 255))

image.convert("RGB").save(OUT, quality=95, optimize=True)
print(OUT)
