"""Create an aerial review map of road grades and modeled terrain elevations."""
import json
import math
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, label
from scipy.interpolate import RegularGridInterpolator

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "saida" / "diagnosticos"
OUT.mkdir(parents=True, exist_ok=True)
REF = ROOT / "saida" / "referencias_satelite"
IMAGE_PATH = ROOT / "saida" / "satelite.png"
GLB_PATH = ROOT / "saida" / "bairro.glb"
MAP_PATH = OUT / "mapa_aereo_ruas_planas_morros_altitude.png"
AUDIT_PATH = OUT / "auditoria_classificacao_relevo_ruas.json"

# Match the geographic projection and terrain mesh of gerar_bairro_3d.py.
lat0, lon0, radius = -19.5944, -43.1938, 700.0
kx, ky = 111320 * math.cos(math.radians(lat0)), 110574.0
scene = trimesh.load(GLB_PATH, force="scene")
terrain = scene.geometry.get("terreno")
if terrain is None:
    raise RuntimeError("A malha 'terreno' não foi encontrada no bairro.glb")
vertices = np.asarray(terrain.vertices)
gx = np.unique(vertices[:, 0])
gy = np.unique(vertices[:, 1])
zgrid = vertices[:, 2].reshape(len(gy), len(gx))
z_interp = RegularGridInterpolator((gy, gx), zgrid, bounds_error=False, fill_value=None)

img_doc = json.loads((REF / "imagens_usadas.json").read_text(encoding="utf-8"))
bbox = img_doc["bbox_wgs84"]
source = Image.open(IMAGE_PATH).convert("RGB")
W = H = 3200
base = source.resize((W, H), Image.Resampling.LANCZOS)

def to_local(lon, lat):
    return (lon - lon0) * kx, (lat - lat0) * ky

def to_pixel(lon, lat):
    x = (lon - bbox["west"]) / (bbox["east"] - bbox["west"]) * (W - 1)
    y = (bbox["north"] - lat) / (bbox["north"] - bbox["south"]) * (H - 1)
    return (x, y)

def sample_z(xy):
    xy = np.asarray(xy, dtype=float)
    return z_interp(np.column_stack((xy[:, 1], xy[:, 0])))

def line_parts(geom):
    if geom.get("type") == "LineString":
        return [geom["coordinates"]]
    if geom.get("type") == "MultiLineString":
        return geom["coordinates"]
    return []

def font(size, bold=False):
    candidates = ["C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/arial.ttf"] if bold else ["C:/Windows/Fonts/arial.ttf"]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()

# Elevation tint: low ground is faint and blue-green; higher ground becomes
# more saturated and opaque. The numeric values are relative model elevations.
zmin, zmax = np.percentile(zgrid, [1, 99])
znorm = np.clip((zgrid - zmin) / max(1e-6, zmax - zmin), 0, 1)
stops = np.asarray([[65, 155, 190], [142, 190, 115], [235, 177, 67], [205, 55, 45]], dtype=float)
pos = znorm * (len(stops) - 1)
idx = np.minimum(pos.astype(int), len(stops) - 2)
frac = (pos - idx)[..., None]
elev_rgb = np.asarray(stops[idx] * (1 - frac) + stops[idx + 1] * frac, dtype=np.uint8)
elev_alpha = (15 + 105 * znorm).astype(np.uint8)
elev_overlay = Image.fromarray(np.dstack((elev_rgb, elev_alpha)), "RGBA").resize((W, H), Image.Resampling.BILINEAR)
canvas = base.convert("RGBA")
canvas = Image.alpha_composite(canvas, elev_overlay)

# Broadly flat land: derive a macro slope surface to avoid labelling individual
# mesh-cell noise as hills. Road classification below uses its own centerline.
zmacro = gaussian_filter(zgrid, sigma=1.6)
dz_dy, dz_dx = np.gradient(zmacro, gy, gx)
slope_pct = np.hypot(dz_dx, dz_dy) * 100.0
flat_mask = slope_pct <= 2.5
components, count = label(flat_mask)
sizes = np.bincount(components.ravel())
keep = sizes >= 8  # about 100 m² at the current terrain grid spacing
keep[0] = False
flat_mask = keep[components]
flat_rgba = np.zeros((len(gy), len(gx), 4), dtype=np.uint8)
flat_rgba[flat_mask] = [40, 205, 235, 94]
flat_overlay = Image.fromarray(flat_rgba, "RGBA").resize((W, H), Image.Resampling.BILINEAR)
canvas = Image.alpha_composite(canvas, flat_overlay)
draw = ImageDraw.Draw(canvas, "RGBA")

# Road grade is sampled from the final terrain mesh at 5 m stations. A 30 m
# centred grade window filters local raster noise while retaining hill segments.
osm = json.loads((ROOT / "saida" / "osm_cache.json").read_text(encoding="utf-8"))
road_records = []
grade_counts = {"plano": 0, "inclinacao": 0, "declive_forte": 0}
grade_lengths = {"plano": 0.0, "inclinacao": 0.0, "declive_forte": 0.0}
all_road_lines = []
for el in osm:
    tags = el.get("tags", {})
    if el.get("type") != "way" or "highway" not in tags:
        continue
    coords = [(p["lon"], p["lat"]) for p in el.get("geometry", [])]
    if len(coords) < 2:
        continue
    local = np.asarray([to_local(lon, lat) for lon, lat in coords])
    seglens = np.linalg.norm(np.diff(local, axis=0), axis=1)
    cumulative = np.concatenate(([0.0], np.cumsum(seglens)))
    total = float(cumulative[-1])
    if total < 8:
        continue
    stations = np.arange(0.0, total, 5.0)
    if not len(stations) or total - stations[-1] > 1:
        stations = np.append(stations, total)
    xy = np.column_stack((np.interp(stations, cumulative, local[:, 0]),
                          np.interp(stations, cumulative, local[:, 1])))
    z = sample_z(xy)
    grades = np.zeros(len(stations), dtype=float)
    for i, station in enumerate(stations):
        a, b = max(0.0, station - 15.0), min(total, station + 15.0)
        if b - a < 5.0:
            continue
        za = float(np.interp(a, stations, z))
        zb = float(np.interp(b, stations, z))
        grades[i] = abs(zb - za) / (b - a) * 100.0

# <=3% is treated as practically flat; 3-8% as inclined; >8% as a strong grade.
    classes = np.where(grades <= 3.0, "plano", np.where(grades <= 8.0, "inclinacao", "declive_forte"))
    name = tags.get("name") or tags.get("ref") or "Via sem nome"
    colors = {"plano": (35, 220, 255, 255), "inclinacao": (255, 211, 55, 255), "declive_forte": (255, 74, 52, 255)}
    segments = []
    for i in range(len(stations) - 1):
        cls = str(classes[i])
        axy, bxy = xy[i], xy[i + 1]
        a_ll = (lon0 + axy[0] / kx, lat0 + axy[1] / ky)
        b_ll = (lon0 + bxy[0] / kx, lat0 + bxy[1] / ky)
        pa, pb = to_pixel(*a_ll), to_pixel(*b_ll)
        if not (-50 <= pa[0] <= W + 50 and -50 <= pa[1] <= H + 50 and -50 <= pb[0] <= W + 50 and -50 <= pb[1] <= H + 50):
            continue
        draw.line((pa, pb), fill=(5, 16, 28, 205), width=15, joint="curve")
        draw.line((pa, pb), fill=colors[cls], width=9, joint="curve")
        seglen = float(stations[i + 1] - stations[i])
        segments.append({"classe": cls, "declive_pct": round(float(grades[i]), 2), "comprimento_m": round(seglen, 1)})
        grade_counts[cls] += 1
        grade_lengths[cls] += seglen
    road_records.append({"osm_way_id": el["id"], "nome": name, "tipo": tags.get("highway"),
                         "comprimento_modelado_m": round(total, 1), "trechos": segments})
    all_road_lines.append((name, total, coords))

# Label only one representative segment for each road name to keep the map legible.
representatives = {}
for name, total, coords in all_road_lines:
    if name not in representatives or total > representatives[name][0]:
        representatives[name] = (total, coords)
for name, (_, coords) in representatives.items():
    if len(coords) < 2:
        continue
    mid = coords[len(coords) // 2]
    x, y = to_pixel(mid[0], mid[1])
    if 30 < x < W - 160 and 250 < y < H - 140:
        text = str(name)
        draw.rounded_rectangle((x - 5, y - 4, x + 5 + len(text) * 9, y + 28), radius=7, fill=(7, 15, 23, 205))
        draw.text((x, y), text, font=font(22, True), fill=(255, 255, 255, 255), stroke_width=1, stroke_fill=(0, 0, 0, 255))

# Header and legend.
draw.rectangle((0, 0, W, 230), fill=(8, 17, 28, 225))
draw.text((48, 28), "PEDREIRA | RUAS PLANAS, INCLINADAS E RELEVO", font=font(46, True), fill="white")
draw.text((50, 100), "Base: ortofoto municipal + terreno do Geoportal; cota e declive amostrados da malha 3D", font=font(27), fill=(222, 233, 240, 255))
draw.text((50, 148), "Classificação local: plano ≤3% | inclinado 3–8% | declive forte >8% (janela de 30 m)", font=font(25), fill=(222, 233, 240, 255))

panel = (32, H - 235, 1530, H - 35)
draw.rounded_rectangle(panel, radius=18, fill=(8, 17, 28, 220), outline=(255, 255, 255, 150), width=2)
legend_items = [
    ((35, 220, 255, 255), "Rua plana (declive ≤ 3%)"),
    ((255, 211, 55, 255), "Rua inclinada (3–8%)"),
    ((255, 74, 52, 255), "Trecho com declive forte (> 8%)"),
    ((40, 205, 235, 150), "Área ampla plana (≤ 2,5% declive)"),
]
for i, (color, label_text) in enumerate(legend_items):
    x, y = 58, H - 202 + i * 38
    draw.line((x, y + 12, x + 70, y + 12), fill=color, width=12)
    draw.text((x + 88, y - 2), label_text, font=font(23), fill=(255, 255, 255, 255))

# Elevation color bar, from faint/low to strong/high.
bar_x, bar_y, bar_w, bar_h = 1070, H - 185, 360, 24
for i in range(bar_w):
    t = i / max(1, bar_w - 1)
    p = t * (len(stops) - 1)
    j = min(int(p), len(stops) - 2)
    c = stops[j] * (1 - (p - j)) + stops[j + 1] * (p - j)
    draw.line((bar_x + i, bar_y, bar_x + i, bar_y + bar_h), fill=tuple(int(v) for v in c) + (int(35 + 210 * t),), width=1)
draw.text((bar_x, bar_y - 35), f"Cota relativa do modelo (m): {zmin:.0f} baixa", font=font(18), fill="white")
draw.text((bar_x + bar_w - 152, bar_y + 35), f"{zmax:.0f} alta", font=font(18), fill="white")

# North arrow and 100 m scale.
draw.line((W - 85, 300, W - 85, 390), fill="white", width=6)
draw.polygon([(W - 85, 275), (W - 103, 310), (W - 67, 310)], fill="white")
draw.text((W - 95, 395), "N", font=font(30, True), fill="white", stroke_width=2, stroke_fill="black")
scale_px = 100.0 / (kx * (bbox["east"] - bbox["west"]) / W)
sx, sy = 65, 275
draw.line((sx, sy, sx + scale_px, sy), fill="white", width=8)
draw.line((sx, sy - 10, sx, sy + 10), fill="white", width=4)
draw.line((sx + scale_px, sy - 10, sx + scale_px, sy + 10), fill="white", width=4)
draw.text((sx + scale_px + 14, sy - 20), "100 m", font=font(22, True), fill="white", stroke_width=2, stroke_fill="black")

canvas.convert("RGB").save(MAP_PATH, quality=94, optimize=True)
audit = {
    "source_ortho": "saida/satelite.png (Geoportal municipal + complemento Esri)",
    "source_elevation": "malha terreno do saida/bairro.glb, reconstruida principalmente das curvas Geoportal",
    "model_crs_local": "plano local derivado de WGS84; centro -19.5944,-43.1938",
    "elevation_values": "cotas relativas do terreno no GLB; escala de cor p01-p99 para reduzir efeito de outliers",
    "road_grade_method": "amostras a cada 5m ao longo de vias OSM; declive absoluto em janela longitudinal de 30m",
    "thresholds": {"plano_max_percent": 3.0, "inclinacao_max_percent": 8.0, "declive_forte_min_percent": 8.0,
                   "area_plana_max_percent": 2.5, "area_plana_min_pixels": 8},
    "slope_class_counts_segments": grade_counts,
    "slope_class_lengths_m": {k: round(v, 1) for k, v in grade_lengths.items()},
    "terrain_flat_grid_fraction": round(float(flat_mask.mean()), 4),
    "terrain_elevation_relative_m_percentiles": {"p01": round(float(zmin), 2), "p99": round(float(zmax), 2)},
    "image": str(MAP_PATH.relative_to(ROOT)),
    "warnings": ["Classificação é derivada da malha 3D atual, não de levantamento de campo.",
                  "O raster municipal do modelo suaviza e ajusta trechos viários; conferir pontos controversos com cotas/levantamento local."]
}
AUDIT_PATH.write_text(json.dumps(audit, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Mapa: {MAP_PATH}")
print("Segmentos/metros por classe:", json.dumps({k:{"segmentos":grade_counts[k],"metros":round(grade_lengths[k],1)} for k in grade_counts}, ensure_ascii=False))
