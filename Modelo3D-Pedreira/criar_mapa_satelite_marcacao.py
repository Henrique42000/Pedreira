"""Gera o mapa-satélite para marcação e o mapa de relevo/declives do bairro.

Saídas em saida/diagnosticos/:
  mapa_satelite_marcacao.png  base limpa (ortofoto + grade + ruas + referências)
  mapa_satelite_relevo.png    hillshade + curvas de nível + declives + pontos críticos
  mapa_satelite_marcacao.json metadados da grade, ruas, referências e achados
"""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter
from skimage.measure import find_contours

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "saida" / "diagnosticos"
OUT.mkdir(parents=True, exist_ok=True)

S = 4200
HEADER, FOOTER = 205, 330
W, H = S, HEADER + S + FOOTER
NAVY = (9, 18, 27)
WHITE = (255, 255, 255, 255)
GRID_STEP_M = 100.0
COLS, ROWS = 14, 14

PEDESTRIAN = {"footway", "path", "steps", "pedestrian", "cycleway", "bridleway", "corridor"}


def font(size, bold=False):
    path = "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf"
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


F_TITLE = font(62, True)
F_SUB = font(27)
F_SMALL = font(23)
F_TINY = font(19)
F_LABEL = font(26)
F_LABEL_BOLD = font(26, True)
F_GRID = font(22, True)
F_MARK = font(17, True)
F_LEGEND = font(24)
F_LEGEND_B = font(25, True)

img_doc = json.loads((ROOT / "saida" / "referencias_satelite" / "imagens_usadas.json").read_text(encoding="utf-8"))
bbox = img_doc["bbox_wgs84"]
west, east = bbox["west"], bbox["east"]
south, north = bbox["south"], bbox["north"]
lon0, lat0 = (west + east) / 2.0, (south + north) / 2.0
kx = 111320.0 * math.cos(math.radians(lat0))
ky = 110574.0


def ll_to_local(lon, lat):
    return (lon - lon0) * kx, (lat - lat0) * ky


def local_to_ll(x, y):
    return lon0 + x / kx, lat0 + y / ky


def ll_to_px(lon, lat):
    return ((lon - west) / (east - west) * (S - 1),
            (north - lat) / (north - south) * (S - 1))


def local_to_px(x, y):
    return ll_to_px(*local_to_ll(x, y))


def short_name(name):
    name = name.replace("Rodovia MG-462 (Anel Rodoviário / BR)", "MG-462")
    name = name.replace("Rodovia MG-462 (Anel Rodoviario / BR)", "MG-462")
    name = name.replace("Rodovia MG-462", "MG-462")
    return name


# ---------------------------------------------------------------- base image
sat = Image.open(ROOT / "saida" / "satelite.png").convert("RGB").resize((S, S), Image.Resampling.LANCZOS)
base = sat.convert("RGBA")

osm = json.loads((ROOT / "saida" / "osm_cache.json").read_text(encoding="utf-8"))
roads = []
for el in osm:
    tags = el.get("tags", {})
    kind = tags.get("highway")
    if not kind or kind in PEDESTRIAN or kind == "construction":
        continue
    geo = el.get("geometry", [])
    if len(geo) < 2:
        continue
    coords = [(p["lon"], p["lat"]) for p in geo]
    name = short_name(tags.get("name") or tags.get("ref") or "")
    roads.append({"id": el["id"], "kind": kind, "name": name, "coords": coords,
                  "len": sum(math.hypot(*(np.array(b) - np.array(a)) * [kx, ky])
                             for a, b in zip(coords[:-1], coords[1:]))})

name_length = {}
for r in roads:
    if r["name"]:
        name_length[r["name"]] = name_length.get(r["name"], 0.0) + r["len"]

# ---------------------------------------------------------------- terrain
scene = None
terrain = None
zgrid = None
try:
    import trimesh
    scene = trimesh.load(ROOT / "saida" / "bairro.glb", force="scene")
    terrain = scene.geometry.get("terreno")
    if terrain is not None:
        v = np.asarray(terrain.vertices)
        gx = np.unique(v[:, 0])
        gy = np.unique(v[:, 1])
        if len(gx) * len(gy) == len(v):
            zgrid = v[:, 2].reshape(len(gy), len(gx))
except Exception as exc:  # mapa base continua sem relevo
    print("AVISO: terreno não carregado:", exc)

altitude_base = json.loads((ROOT / "saida" / "labels.json").read_text(encoding="utf-8")).get(
    "altitude_minima_m", 0.0)
if zgrid is not None:
    z_abs = zgrid + (altitude_base if float(np.nanmin(zgrid)) < 100.0 else 0.0)
    z_min, z_max = float(np.nanmin(z_abs)), float(np.nanmax(z_abs))
else:
    z_abs = None
    z_min = z_max = 0.0

# ---------------------------------------------------------------- helpers
def new_layer():
    return Image.new("RGBA", (S, S), (0, 0, 0, 0))


occupied = []


def free(rect, margin=3):
    return all(rect[2] + margin < o[0] or rect[0] - margin > o[2]
               or rect[3] + margin < o[1] or rect[1] - margin > o[3] for o in occupied)


def chip(draw, text, x, y, fnt, fg=WHITE, bg=(8, 14, 20, 205), pad=(8, 4), radius=7,
         anchor="mm", offsets=((0, 0), (0, 20), (0, -20), (30, 0), (-30, 0), (0, 38), (0, -38))):
    for ox, oy in offsets:
        b = draw.textbbox((x + ox, y + oy), text, font=fnt, anchor=anchor)
        rect = (b[0] - pad[0], b[1] - pad[1], b[2] + pad[0], b[3] + pad[1])
        if rect[0] < 6 or rect[1] < 6 or rect[2] > S - 6 or rect[3] > S - 6:
            continue
        if free(rect):
            occupied.append(rect)
            draw.rounded_rectangle(rect, radius=radius, fill=bg)
            draw.text((x + ox, y + oy), text, font=fnt, fill=fg, anchor=anchor)
            return rect
    return None


def reserve(rect):
    occupied.append(rect)


def draw_roads(draw, relief=False, grades_by_road=None):
    order = {"primary": 0, "secondary": 1, "tertiary": 2, "unclassified": 3,
             "residential": 4, "service": 5, "track": 6}
    palette = {"plano": (45, 220, 255, 235), "inclinado": (255, 208, 56, 235),
               "forte": (255, 72, 50, 240)}
    for road in sorted(roads, key=lambda r: order.get(r["kind"], 9)):
        pts = [ll_to_px(lon, lat) for lon, lat in road["coords"]]
        if len(pts) < 2:
            continue
        if not relief:
            width = 7 if road["kind"] == "primary" else 3
            draw.line(pts, fill=(5, 10, 14, 135), width=width + 2, joint="curve")
            draw.line(pts, fill=(255, 255, 255, 195), width=width, joint="curve")
            continue
        segs = (grades_by_road or {}).get(road["id"], [])
        if not segs:
            draw.line(pts, fill=(0, 0, 0, 120), width=6, joint="curve")
            draw.line(pts, fill=(210, 210, 210, 170), width=3, joint="curve")
            continue
        for (ax, ay), (bx, by), cls in segs:
            pa, pb = local_to_px(ax, ay), local_to_px(bx, by)
            draw.line((pa, pb), fill=(5, 10, 14, 135), width=7, joint="curve")
            draw.line((pa, pb), fill=palette[cls], width=4, joint="curve")


def draw_grid(draw):
    for i in range(COLS + 1):
        p = i * (S - 1) / COLS
        major = i % 5 == 0
        draw.line((p, 0, p, S), fill=(255, 255, 255, 115 if major else 55), width=2 if major else 1)
        draw.line((0, p, S, p), fill=(255, 255, 255, 115 if major else 55), width=2 if major else 1)
    draw.rectangle((0, 0, S - 1, S - 1), outline=(255, 255, 255, 150), width=3)


def draw_edge_labels(draw):
    for i in range(COLS):
        letter = chr(65 + i)
        cx = (i + 0.5) * (S - 1) / COLS
        chip(draw, letter, cx, 22, F_GRID, bg=(8, 14, 20, 190), pad=(7, 2))
        chip(draw, letter, cx, S - 22, F_GRID, bg=(8, 14, 20, 190), pad=(7, 2))
    for j in range(ROWS):
        cy = (j + 0.5) * (S - 1) / ROWS
        chip(draw, str(j + 1), 24, cy, F_GRID, bg=(8, 14, 20, 190), pad=(7, 2))
        chip(draw, str(j + 1), S - 24, cy, F_GRID, bg=(8, 14, 20, 190), pad=(7, 2))


def draw_north_scale(draw):
    nx, ny = S - 82, 120
    draw.line((nx, ny + 34, nx, ny + 108), fill=WHITE, width=6)
    draw.polygon([(nx, ny + 6), (nx - 17, ny + 44), (nx + 17, ny + 44)], fill=WHITE)
    draw.text((nx - 11, ny + 114), "N", font=font(34, True), fill=WHITE)
    reserve((nx - 24, ny, nx + 24, ny + 152))
    sx, sy = 46, S - 48
    scale_px = 100.0 / ((east - west) * kx / S)
    draw.line((sx, sy, sx + scale_px, sy), fill=(5, 10, 14, 220), width=12)
    draw.line((sx, sy, sx + scale_px, sy), fill=WHITE, width=7)
    for tip in (sx, sx + scale_px):
        draw.line((tip, sy - 12, tip, sy + 12), fill=WHITE, width=4)
    draw.text((sx + scale_px + 14, sy - 16), "100 m", font=font(24, True), fill=WHITE,
              stroke_width=3, stroke_fill=(5, 10, 14))
    reserve((sx - 8, sy - 26, sx + scale_px + 122, sy + 18))


# ---------------------------------------------------------------- street labels
labels_doc = json.loads((ROOT / "saida" / "labels.json").read_text(encoding="utf-8"))
street_anchors = {}
for item in labels_doc.get("labels", []):
    if item.get("tipo") == "rua" and item.get("nome"):
        street_anchors.setdefault(short_name(item["nome"]), []).append((item["x"], item["y"]))

# fallback: midpoint of the longest way for names without an anchor
for name in name_length:
    if name not in street_anchors:
        longest = max((r for r in roads if r["name"] == name), key=lambda r: r["len"])
        mid = longest["coords"][len(longest["coords"]) // 2]
        x, y = ll_to_local(*mid)
        street_anchors[name] = [(x, y)]


def street_candidates():
    out = []
    for name, anchors in street_anchors.items():
        keep = []
        for x, y in anchors:
            if all(math.hypot(x - kx_, y - ky_) > 260 for kx_, ky_ in keep):
                keep.append((x, y))
            if len(keep) == 2:
                break
        for x, y in keep:
            out.append((name, x, y))
    out.sort(key=lambda item: -name_length.get(item[0], 0.0))
    return out


# ---------------------------------------------------------------- relief layers
def terrain_shade():
    zs = gaussian_filter(z_abs.astype(np.float64), 1.6)
    dy, dx = np.gradient(zs, 1.0, 1.0)
    slope = np.arctan(np.hypot(dx, dy))
    aspect = np.arctan2(-dx, dy)
    az, alt = np.radians(315.0), np.radians(45.0)
    shade = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect)
    shade = np.clip((shade + 1.0) / 2.0, 0.0, 1.0)
    img = Image.fromarray((shade * 255).astype(np.uint8)).resize((S, S), Image.Resampling.BILINEAR)
    return img.transpose(Image.Transpose.FLIP_TOP_BOTTOM)


def tint_image():
    znorm = np.clip((z_abs - z_min) / max(1e-6, z_max - z_min), 0, 1)
    stops = np.asarray([[52, 120, 180], [120, 180, 120], [230, 200, 90], [205, 75, 45]], dtype=float)
    pos = znorm * (len(stops) - 1)
    idx = np.minimum(pos.astype(int), len(stops) - 2)
    frac = (pos - idx)[..., None]
    rgb = (stops[idx] * (1 - frac) + stops[idx + 1] * frac).astype(np.uint8)
    img = Image.fromarray(rgb, "RGB").resize((S, S), Image.Resampling.BILINEAR)
    return img.transpose(Image.Transpose.FLIP_TOP_BOTTOM)


def relief_base():
    arr = np.asarray(base.convert("RGB")).astype(np.float32)
    t = np.asarray(tint_image()).astype(np.float32)
    arr = arr * 0.86 + t * 0.14
    sh = np.asarray(terrain_shade()).astype(np.float32) / 255.0
    fac = 0.82 + 0.36 * sh
    arr = np.clip(arr * fac + 12.0, 0, 255)
    return Image.fromarray(arr.astype(np.uint8)).convert("RGBA")


def grade_classes():
    ygrid = np.unique(np.asarray(terrain.vertices)[:, 1])
    xgrid = np.unique(np.asarray(terrain.vertices)[:, 0])
    from scipy.interpolate import RegularGridInterpolator
    interp = RegularGridInterpolator((ygrid, xgrid), z_abs, bounds_error=False, fill_value=None)
    result = {}
    max_by_name = {}
    for road in roads:
        local = np.asarray([ll_to_local(lon, lat) for lon, lat in road["coords"]])
        seg = np.linalg.norm(np.diff(local, axis=0), axis=1)
        total = float(seg.sum())
        if total < 8.0:
            continue
        cum = np.concatenate(([0.0], np.cumsum(seg)))
        stations = np.arange(0.0, total, 5.0)
        if total - stations[-1] > 1.0:
            stations = np.append(stations, total)
        xy = np.column_stack((np.interp(stations, cum, local[:, 0]),
                              np.interp(stations, cum, local[:, 1])))
        z = interp(np.column_stack((xy[:, 1], xy[:, 0])))
        grades = np.zeros(len(stations))
        for i, st in enumerate(stations):
            a, b = max(0.0, st - 15.0), min(total, st + 15.0)
            if b - a >= 5.0:
                grades[i] = abs(np.interp(b, stations, z) - np.interp(a, stations, z)) / (b - a) * 100.0
        segs = []
        for i in range(len(stations) - 1):
            g = float(grades[i])
            cls = "plano" if g <= 3.0 else ("inclinado" if g <= 8.0 else "forte")
            segs.append(((xy[i][0], xy[i][1]), (xy[i + 1][0], xy[i + 1][1]), cls))
        result[road["id"]] = segs
        if road["name"]:
            max_by_name[road["name"]] = max(max_by_name.get(road["name"], 0.0), float(grades.max()))
    return result, max_by_name


# ---------------------------------------------------------------- diagnóstico
vias = json.loads((ROOT / "saida" / "diagnosticos" / "vias_corrida.json").read_text(encoding="utf-8"))

p_points = []
for item in sorted(vias["cruzamentos"]["piores"], key=lambda r: -r["degrau_m"]):
    x, y = item["xy"]
    found = next((p for p in p_points if math.hypot(p["x"] - x, p["y"] - y) < 2.0), None)
    if found:
        for key in ("via_a", "via_b"):
            if item.get(key) and item[key] not in found["nomes"]:
                found["nomes"].append(item[key])
        found["degrau_m"] = max(found["degrau_m"], item["degrau_m"])
    else:
        p_points.append({"x": x, "y": y, "degrau_m": item["degrau_m"],
                         "nomes": [n for n in (item.get("via_a"), item.get("via_b")) if n],
                         "z_min": item.get("z_min"), "z_max": item.get("z_max")})
p_points.sort(key=lambda p: -p["degrau_m"])
p_points = p_points[:20]
for i, p in enumerate(p_points, 1):
    p["id"] = f"P{i:02d}"

d_points = []
for item in sorted(vias["dobras"]["piores"], key=lambda r: -r["tilt_graus"]):
    if item["tilt_graus"] < 25.0:
        continue
    if any(math.hypot(d["x"] - item["xy"][0], d["y"] - item["xy"][1]) < 6.0 for d in d_points):
        continue
    d_points.append({"x": item["xy"][0], "y": item["xy"][1], "tilt": item["tilt_graus"],
                     "inclinacao_pct": item["inclinacao_pct"], "via": item.get("via")})
d_points = d_points[:6]
for i, d in enumerate(d_points, 1):
    d["id"] = f"D{i:02d}"

x_points = []
for layer in vias.get("invasoes_no_asfalto", []):
    for ex in layer.get("exemplos", []):
        x, y = ex[0], ex[1]
        found = next((p for p in x_points if math.hypot(p["x"] - x, p["y"] - y) < 15.0), None)
        if found:
            if layer["camada"] not in found["camadas"]:
                found["camadas"].append(layer["camada"])
        else:
            x_points.append({"x": x, "y": y, "camadas": [layer["camada"]]})
for i, p in enumerate(x_points, 1):
    p["id"] = f"X{i:02d}"

# ---------------------------------------------------------------- clean map
clean = base.copy()
layer = new_layer()
d = ImageDraw.Draw(layer, "RGBA")
draw_roads(d, relief=False)
draw_grid(d)
clean = Image.alpha_composite(clean, layer)
d = ImageDraw.Draw(clean, "RGBA")

draw_edge_labels(d)

for name, x, y in street_candidates():
    px, py = local_to_px(x, y)
    chip(d, name, px, py, F_LABEL, fg=WHITE, bg=(8, 14, 20, 198))

landmark_short = {
    "Campo de Futebol da Pedreira": ("Campo de Futebol", (60, 200, 120)),
    "QUADRA DE ESPORTES DO BAIRRO PEDREIRA": ("Quadra de Esportes", (255, 170, 60)),
    "E.E. Fazenda da Betânia": ("Escola E.E. Fazenda da Betânia", (80, 150, 255)),
    "E.E. Fazenda da Betania": ("Escola E.E. Fazenda da Betânia", (80, 150, 255)),
}
for item in labels_doc.get("labels", []):
    if item.get("tipo") == "rua":
        continue
    label, color = landmark_short.get(item.get("nome"), (item.get("nome"), (255, 255, 255)))
    px, py = local_to_px(item["x"], item["y"])
    rect = chip(d, label, px, py - 34, F_LABEL_BOLD, fg=WHITE, bg=(8, 14, 20, 215))
    d.ellipse((px - 11, py - 11, px + 11, py + 11), fill=color + (255,), outline=WHITE, width=3)
    reserve((px - 13, py - 13, px + 13, py + 13))

draw_north_scale(d)

# ---------------------------------------------------------------- relief map
if z_abs is not None:
    relief = relief_base()
    layer = new_layer()
    dr = ImageDraw.Draw(layer, "RGBA")

    ny, nx = z_abs.shape
    levels = np.arange(math.ceil(z_min / 5.0) * 5.0, math.floor(z_max / 5.0) * 5.0 + 1, 5.0)
    contour_label_candidates = []
    for lev in levels:
        major = int(round(lev)) % 25 == 0
        for c in find_contours(z_abs, lev):
            if len(c) < 4:
                continue
            px = c[:, 1] / (nx - 1) * (S - 1)
            py = (1.0 - c[:, 0] / (ny - 1)) * (S - 1)
            pts = list(zip(px.tolist(), py.tolist()))
            dr.line(pts, fill=(15, 18, 20, 120 if major else 70), width=3 if major else 2, joint="curve")
            dr.line(pts, fill=(255, 255, 255, 165 if major else 95), width=1, joint="curve")
            if major and len(c) > 80:
                k = len(c) // 2
                contour_label_candidates.append((lev, float(px[k]), float(py[k]), len(c)))
    contour_label_candidates.sort(key=lambda t: -t[3])

    grades_by_road, max_grade_name = grade_classes()
    draw_roads(dr, relief=True, grades_by_road=grades_by_road)
    draw_grid(dr)

    relief = Image.alpha_composite(relief, layer)
    dr = ImageDraw.Draw(relief, "RGBA")
    draw_edge_labels(dr)

    for name, x, y in street_candidates():
        px, py = local_to_px(x, y)
        g = max_grade_name.get(name)
        text = f"{name} {g:.0f}%" if g and g >= 3.0 else name
        chip(dr, text, px, py, F_LABEL, fg=WHITE, bg=(8, 14, 20, 205))

    for item in labels_doc.get("labels", []):
        if item.get("tipo") == "rua":
            continue
        label, color = landmark_short.get(item.get("nome"), (item.get("nome"), (255, 255, 255)))
        px, py = local_to_px(item["x"], item["y"])
        chip(dr, label, px, py - 34, F_LABEL_BOLD, fg=WHITE, bg=(8, 14, 20, 215))
        dr.ellipse((px - 11, py - 11, px + 11, py + 11), fill=color + (255,), outline=WHITE, width=3)
        reserve((px - 13, py - 13, px + 13, py + 13))

    for lev, px, py, _ in contour_label_candidates[:26]:
        chip(dr, f"{int(round(lev))} m", px, py, F_TINY, fg=(255, 255, 255, 235),
             bg=(8, 14, 20, 165), pad=(6, 2))

    # degraus em cruzamentos
    for p in p_points:
        px, py = local_to_px(p["x"], p["y"])
        r = 14
        dr.ellipse((px - r, py - r, px + r, py + r), fill=(200, 26, 26, 245), outline=WHITE, width=3)
        dr.text((px, py - 1), p["id"][1:], font=F_MARK, fill=WHITE, anchor="mm")
        reserve((px - r - 2, py - r - 2, px + r + 2, py + r + 2))
        if p["degrau_m"] >= 2.5:
            chip(dr, f"{p['degrau_m']:.1f} m".replace(".", ","), px, py + 24, F_MARK,
                 fg=WHITE, bg=(120, 10, 10, 220), pad=(5, 2), offsets=((0, 0), (0, 16)))

    # dobras de malha
    for item in d_points:
        px, py = local_to_px(item["x"], item["y"])
        ox, oy = px + 20, py - 20
        dr.line((px, py, ox, oy), fill=(230, 230, 230, 220), width=2)
        dr.polygon([(ox, oy - 15), (ox + 15, oy), (ox, oy + 15), (ox - 15, oy)],
                   fill=(150, 60, 220, 245), outline=WHITE, width=2)
        dr.text((ox, oy - 1), item["id"][1:], font=F_MARK, fill=WHITE, anchor="mm")
        reserve((ox - 16, oy - 16, ox + 16, oy + 16))

    # calçada / meio-fio sobre asfalto
    for item in x_points:
        px, py = local_to_px(item["x"], item["y"])
        ox, oy = px - 24, py + 24
        dr.line((px, py, ox, oy), fill=(230, 230, 230, 220), width=2)
        dr.polygon([(ox, oy - 16), (ox + 16, oy), (ox, oy + 16), (ox - 16, oy)],
                   fill=(255, 140, 0, 245), outline=WHITE, width=2)
        dr.text((ox, oy - 1), item["id"][1:], font=F_MARK, fill=NAVY, anchor="mm")
        reserve((ox - 17, oy - 17, ox + 17, oy + 17))

    draw_north_scale(dr)
else:
    relief = clean.copy()

# ---------------------------------------------------------------- canvas / header / footer
def frame(map_img, title, subtitle, relief=False):
    canvas = Image.new("RGB", (W, H), NAVY)
    canvas.paste(map_img.convert("RGB"), (0, HEADER))
    d = ImageDraw.Draw(canvas, "RGBA")
    d.rectangle((0, HEADER - 5, W, HEADER), fill=(42, 196, 178, 255))
    d.text((72, 34), title, font=F_TITLE, fill=WHITE)
    d.text((74, 118), subtitle, font=F_SUB, fill=(205, 220, 230, 255))
    d.text((W - 72, 44), "PEDREIRA · ITABIRA/MG", font=font(26, True), fill=(205, 220, 230, 255), anchor="ra")
    d.text((W - 72, 86), "30/10/2026 · v1", font=F_SMALL, fill=(150, 168, 182, 255), anchor="ra")
    d.text((W - 72, 126), "0,33 m/px · norte para cima", font=F_SMALL, fill=(150, 168, 182, 255), anchor="ra")

    fy = HEADER + S + 18
    d.line((72, fy - 8, W - 72, fy - 8), fill=(70, 88, 102, 255), width=2)

    def legend_line(x, y, text, color, width=34):
        d.line((x, y + 13, x + width, y + 13), fill=color, width=7)
        d.text((x + width + 14, y - 2), text, font=F_LEGEND, fill=(225, 235, 242, 255))

    if not relief:
        legend_line(72, fy + 14, "Traçado das ruas (OSM)", WHITE)
        legend_line(72, fy + 56, "Grade de 100 m · colunas A–N, linhas 1–14", (140, 160, 175, 255))
        d.ellipse((76, fy + 94, 96, fy + 114), fill=(80, 150, 255, 255), outline=WHITE, width=2)
        d.text((110, fy + 89), "Escola", font=F_LEGEND, fill=(225, 235, 242, 255))
        d.ellipse((236, fy + 94, 256, fy + 114), fill=(60, 200, 120, 255), outline=WHITE, width=2)
        d.text((270, fy + 89), "Campo", font=F_LEGEND, fill=(225, 235, 242, 255))
        d.ellipse((396, fy + 94, 416, fy + 114), fill=(255, 170, 60, 255), outline=WHITE, width=2)
        d.text((430, fy + 89), "Quadra", font=F_LEGEND, fill=(225, 235, 242, 255))

        d.text((1710, fy + 10), "COMO MARCAR", font=F_LEGEND_B, fill=(42, 196, 178, 255))
        lines = [
            "1. Localize pelo cruzamento da célula com a rua (ex.: E7).",
            "2. Desenhe setas/linhas indicando sentido e trecho.",
            "3. Descreva: sobe/desce, plano, buraco, degrau, calçada.",
            "4. Pode marcar com texto livre e enviar a imagem.",
        ]
        for i, line in enumerate(lines):
            d.text((1710, fy + 48 + i * 40), line, font=F_SMALL, fill=(215, 226, 234, 255))

        d.text((3150, fy + 10), "ESCALA", font=F_LEGEND_B, fill=(42, 196, 178, 255))
        d.text((3150, fy + 48), "1 célula = 100 × 100 m = 1 ha", font=F_SMALL, fill=(215, 226, 234, 255))
        d.text((3150, fy + 86), "Área total = 1,4 × 1,4 km (196 ha)", font=F_SMALL, fill=(215, 226, 234, 255))
        d.text((3150, fy + 124), "Imagem: ortofoto Itabira 2020 + Esri 2023", font=F_SMALL, fill=(215, 226, 234, 255))
    else:
        legend_line(72, fy + 12, "Plano ≤ 3%", (45, 220, 255, 255))
        legend_line(300, fy + 12, "Inclinado 3–8%", (255, 208, 56, 255))
        legend_line(580, fy + 12, "Forte > 8%", (255, 72, 50, 255))
        d.line((800, fy + 15, 860, fy + 15), fill=(255, 255, 255, 200), width=2)
        d.text((874, fy + 1), "Curva de nível 5 m (25 m = grossa)", font=F_LEGEND, fill=(225, 235, 242, 255))

        d.ellipse((86, fy + 76, 108, fy + 98), fill=(200, 26, 26, 255), outline=WHITE, width=2)
        d.text((84, fy + 80), "P", font=F_MARK, fill=WHITE)
        d.text((124, fy + 70), "Degrau em cruzamento (metros)", font=F_LEGEND, fill=(225, 235, 242, 255))
        d.polygon([(560, fy + 66), (578, fy + 84), (560, fy + 102), (542, fy + 84)],
                  fill=(150, 60, 220, 255), outline=WHITE, width=2)
        d.text((522, fy + 130), "Dobra de malha viária", font=F_LEGEND, fill=(225, 235, 242, 255))
        d.polygon([(760, fy + 66), (778, fy + 84), (760, fy + 102), (742, fy + 84)],
                  fill=(255, 140, 0, 255), outline=WHITE, width=2)
        d.text((798, fy + 70), "Calçada/meio-fio sobre asfalto", font=F_LEGEND, fill=(225, 235, 242, 255))

        d.text((1710, fy + 10), "COTAS (m, altitude real)", font=F_LEGEND_B, fill=(42, 196, 178, 255))
        bar_x, bar_y, bar_w, bar_h = 1710, fy + 58, 900, 26
        stops = np.asarray([[52, 120, 180], [120, 180, 120], [230, 200, 90], [205, 75, 45]], dtype=float)
        for i in range(bar_w):
            t = i / max(1, bar_w - 1)
            pos = t * (len(stops) - 1)
            j = min(int(pos), len(stops) - 2)
            c = stops[j] * (1 - (pos - j)) + stops[j + 1] * (pos - j)
            d.line((bar_x + i, bar_y, bar_x + i, bar_y + bar_h), fill=tuple(int(v) for v in c))
        d.text((bar_x, bar_y + 36), f"{z_min:.0f} m", font=F_SMALL, fill=(215, 226, 234, 255))
        d.text((bar_x + bar_w, bar_y + 36), f"{z_max:.0f} m", font=F_SMALL, fill=(215, 226, 234, 255), anchor="ra")
        d.text((1710, fy + 148), "Cotas somadas à altitude mínima do modelo; exagero vertical 1:1.",
               font=F_SMALL, fill=(215, 226, 234, 255))
        d.text((1710, fy + 186), "Pontos P/D/X vêm de saida/diagnosticos/vias_corrida.json.",
               font=F_SMALL, fill=(215, 226, 234, 255))

        d.text((3150, fy + 10), "LEGENDA DE APOIO", font=F_LEGEND_B, fill=(42, 196, 178, 255))
        d.text((3150, fy + 48), "P = 20 piores degraus de cruzamento", font=F_SMALL, fill=(215, 226, 234, 255))
        d.text((3150, fy + 86), "D = dobra em curva acentuada (>25°)", font=F_SMALL, fill=(215, 226, 234, 255))
        d.text((3150, fy + 124), "X = calçada/meio-fio invadindo a pista", font=F_SMALL, fill=(215, 226, 234, 255))
        d.text((3150, fy + 162), "Rótulo da rua mostra o declive máximo", font=F_SMALL, fill=(215, 226, 234, 255))
        d.text((3150, fy + 200), "Fonte do relevo: malha terreno do GLB", font=F_SMALL, fill=(215, 226, 234, 255))

    canvas.save(OUT / ("mapa_satelite_relevo.png" if relief else "mapa_satelite_marcacao.png"),
                optimize=True)
    preview = canvas.resize((1800, int(H * 1800 / W)), Image.Resampling.LANCZOS)
    preview.save(OUT / ("preview_relevo.jpg" if relief else "preview_marcacao.jpg"), quality=88)
    print(("Relevo" if relief else "Marcação") + ":",
          OUT / ("mapa_satelite_relevo.png" if relief else "mapa_satelite_marcacao.png"))


frame(clean, "PEDREIRA · MAPA-SATÉLITE PARA MARCAÇÃO",
      "Ortofoto municipal 2020 + Esri 2023 · grade de 100 m · ruas nomeadas e pontos de referência", relief=False)
frame(relief, "PEDREIRA · RELEVO, DECLIVES E PONTOS CRÍTICOS",
      "Hillshade + curvas de nível de 5 m · declive por trecho de 5 m · diagnóstico do modelo 3D", relief=True)

# ---------------------------------------------------------------- metadata
cells = []
dx = (east - west) / COLS
dy = (north - south) / ROWS
for j in range(ROWS):
    for i in range(COLS):
        cw, ce = west + i * dx, west + (i + 1) * dx
        cn, cs = north - j * dy, north - (j + 1) * dy
        x, y = ll_to_local((cw + ce) / 2, (cn + cs) / 2)
        cells.append({"id": f"{chr(65 + i)}{j + 1}", "coluna": chr(65 + i), "linha": j + 1,
                      "centro_local_xy": [round(x, 1), round(y, 1)],
                      "centro_wgs84": [round((cw + ce) / 2, 7), round((cn + cs) / 2, 7)]})


def with_lonlat(item):
    lon, lat = local_to_ll(item["x"], item["y"])
    item["wgs84"] = [round(lon, 7), round(lat, 7)]
    return item


meta = {
    "arquivo_marcacao": "saida/diagnosticos/mapa_satelite_marcacao.png",
    "arquivo_relevo": "saida/diagnosticos/mapa_satelite_relevo.png",
    "fonte_imagem": "saida/satelite.png — ortofoto municipal Itabira 2020 + complemento Esri 2023",
    "fonte_relevo": "malha 'terreno' de saida/bairro.glb; altitude = cota do modelo + altitude_minima_m",
    "datum": "WGS84; projeção local em metros com kx=111320·cos(lat0), ky=110574",
    "bbox_wgs84": bbox,
    "centro_wgs84": [round(lon0, 7), round(lat0, 7)],
    "area_m": [round((east - west) * kx, 1), round((north - south) * ky, 1)],
    "mapa_px": [S, S],
    "resolucao_m_por_px": round((east - west) * kx / S, 3),
    "grade": {"passo_m": 100, "colunas": "A..N (oeste→leste)", "linhas": "1..14 (norte→sul)",
              "celulas": cells},
    "como_marcar": [
        "Cite a célula (ex.: E7) e o nome da rua; desenhe setas/linhas sobre a imagem.",
        "Descreva o trecho: sobe/desce, plano, degrau, buraco, calçada, estreitamento, cruzamento.",
        "Use a versão de relevo para conferir declive e os pontos P/D/X já medidos.",
    ],
    "ruas": [{"nome": name, "comprimento_m": round(length, 1)}
             for name, length in sorted(name_length.items(), key=lambda kv: -kv[1])],
    "pontos_de_referencia": [
        {"tipo": item["tipo"], "nome": item["nome"],
         "local_xy": [round(item["x"], 1), round(item["y"], 1)],
         "wgs84": [round(local_to_ll(item["x"], item["y"])[0], 7),
                   round(local_to_ll(item["x"], item["y"])[1], 7)]}
        for item in labels_doc.get("labels", []) if item.get("tipo") != "rua"],
    "achados": {
        "cruzamentos_degrau": [with_lonlat(p) for p in p_points],
        "dobras": [with_lonlat(p) for p in d_points],
        "invasoes": [with_lonlat(p) for p in x_points],
    },
    "ressalva": "Declives e cotas são derivados da malha do modelo 3D, não de levantamento de campo.",
}
(OUT / "mapa_satelite_marcacao.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
print("Metadados:", OUT / "mapa_satelite_marcacao.json")
print("Pontos: P", len(p_points), "D", len(d_points), "X", len(x_points))
