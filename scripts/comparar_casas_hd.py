import json
import math
import os
import re
import unicodedata
from collections import defaultdict

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from shapely.geometry import Point, Polygon, shape
from shapely.ops import unary_union

Image.MAX_IMAGE_PIXELS = None

ROOT = os.getcwd()
SAIDA = os.path.join(ROOT, "Modelo3D-Pedreira", "saida")
LIVE = os.path.join(SAIDA, "referencias_satelite", "geoportal_live")
Z20_DIR = os.path.join(SAIDA, "referencias_satelite", "itabira_ortofoto2020_tiles_z20")
Z21_DIR = os.path.join(SAIDA, "referencias_satelite", "impressoes_geoportal", "geoportal_ortofoto2020_z21_tiles")
SAT_PATH = os.path.join(SAIDA, "satelite.png")

OUT_DIR = r"C:\Users\Henrique\.gemini\antigravity\brain\da4b4523-903c-4e0b-aa43-53de0bd09199\comparacao_hd"
os.makedirs(OUT_DIR, exist_ok=True)

LAT0, LON0 = -19.5944, -43.1938
KX = 111320.0 * math.cos(math.radians(LAT0))
KY = 110574.0
R_SAT = 700.0


def utm23s_to_lonlat(x, y):
    a = 6378137.0
    e2 = 0.006694380022901
    ep2 = e2 / (1.0 - e2)
    k0 = 0.9996
    dx = x - 500000.0
    dy = y - 10000000.0
    m = dy / k0
    mu = m / (a * (1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 * e2 * e2) / 256))
    e1 = (1.0 - math.sqrt(1.0 - e2)) / (1.0 + math.sqrt(1.0 - e2))
    phi1 = (
        mu
        + ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * math.sin(2 * mu)
        + ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * math.sin(4 * mu)
        + ((151 * e1 ** 3) / 96) * math.sin(6 * mu)
        + ((1097 * e1 ** 4) / 512) * math.sin(8 * mu)
    )
    sin1 = math.sin(phi1)
    cos1 = math.cos(phi1)
    tan1 = math.tan(phi1)
    n1 = a / math.sqrt(1.0 - e2 * sin1 * sin1)
    t1 = tan1 * tan1
    c1 = ep2 * cos1 * cos1
    r1 = (a * (1.0 - e2)) / ((1.0 - e2 * sin1 * sin1) ** 1.5)
    d = dx / (n1 * k0)
    lat = phi1 - ((n1 * tan1) / r1) * (
        (d * d) / 2
        - ((5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * ep2) * d ** 4) / 24
        + ((61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * ep2 - 3 * c1 * c1) * d ** 6) / 720
    )
    lon = (-45.0 * math.pi) / 180.0 + (
        d
        - ((1 + 2 * t1 + c1) * d ** 3) / 6
        + ((5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * ep2 + 24 * t1 * t1) * d ** 5) / 120
    ) / cos1
    return math.degrees(lon), math.degrees(lat)


def utm_to_local(east, north):
    lon, lat = utm23s_to_lonlat(east, north)
    return (lon - LON0) * KX, (lat - LAT0) * KY


def local_to_lonlat(lx, ly):
    return LON0 + lx / KX, LAT0 + ly / KY


def lonlat_to_tile_f(lon, lat, z):
    n = 2 ** z
    x = (lon + 180.0) / 360.0 * n
    rad = math.radians(lat)
    y = (1.0 - math.log(math.tan(rad) + 1.0 / math.cos(rad)) / math.pi) / 2.0 * n
    return x, y


def slugify(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-zA-Z0-9]+", "_", s).strip("_").lower()
    return s or "sem_nome"


def load_font(size):
    for fp in [
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\arial.ttf",
    ]:
        if os.path.exists(fp):
            return ImageFont.truetype(fp, size)
    return ImageFont.load_default()


def stitch_tiles(tile_dir, z, minx, miny, maxx, maxy, min_size=5000):
    west, south = local_to_lonlat(minx, miny)
    east, north = local_to_lonlat(maxx, maxy)
    tx0_f, ty0_f = lonlat_to_tile_f(west, north, z)
    tx1_f, ty1_f = lonlat_to_tile_f(east, south, z)
    tx0, tx1 = int(math.floor(tx0_f)), int(math.floor(tx1_f))
    ty0, ty1 = int(math.floor(ty0_f)), int(math.floor(ty1_f))
    total = (tx1 - tx0 + 1) * (ty1 - ty0 + 1)
    if total <= 0 or total > 144:
        return None, 0.0, 0

    found = 0
    canvas = Image.new("RGB", ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256), (48, 56, 48))
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            fp = os.path.join(tile_dir, f"{tx}_{ty}.png")
            if os.path.exists(fp) and os.path.getsize(fp) > min_size:
                try:
                    t = Image.open(fp).convert("RGB")
                    canvas.paste(t, ((tx - tx0) * 256, (ty - ty0) * 256))
                    found += 1
                except Exception:
                    pass
    if found == 0:
        return None, 0.0, 0

    coverage = found / total
    px0 = int(round((tx0_f - tx0) * 256))
    py0 = int(round((ty0_f - ty0) * 256))
    px1 = int(round((tx1_f - tx0) * 256))
    py1 = int(round((ty1_f - ty0) * 256))
    if px1 <= px0 or py1 <= py0:
        return None, 0.0, 0
    crop = canvas.crop((px0, py0, px1, py1))
    cm_per_px = ((maxx - minx) * 100.0) / max(1, crop.width)
    return crop, cm_per_px, coverage


print("[*] Carregando satelite.png (fallback)...")
sat_img = Image.open(SAT_PATH).convert("RGB")
sat_w, sat_h = sat_img.size


def crop_best_ortho(minx, miny, maxx, maxy):
    c21, cm21, cov21 = stitch_tiles(Z21_DIR, 21, minx, miny, maxx, maxy)
    if c21 is not None and cov21 >= 0.70:
        return c21, f"Geoportal z21", cm21
    c20, cm20, cov20 = stitch_tiles(Z20_DIR, 20, minx, miny, maxx, maxy)
    if c20 is not None and cov20 >= 0.50:
        return c20, f"Geoportal z20", cm20
    # Fallback: satelite.png
    px0 = max(0, min(sat_w - 1, int((minx + R_SAT) / (2 * R_SAT) * sat_w)))
    px1 = max(px0 + 1, min(sat_w, int((maxx + R_SAT) / (2 * R_SAT) * sat_w)))
    py0 = max(0, min(sat_h - 1, int((R_SAT - maxy) / (2 * R_SAT) * sat_h)))
    py1 = max(py0 + 1, min(sat_h, int((R_SAT - miny) / (2 * R_SAT) * sat_h)))
    crop = sat_img.crop((px0, py0, px1, py1))
    cm = ((maxx - minx) * 100.0) / max(1, crop.width)
    return crop, "satelite.png (fallback)", cm


REF = os.path.join(SAIDA, "referencias_satelite")

def load_local_geoms(filename, convert_utm=True, base_dir=LIVE):
    fp = os.path.join(base_dir, filename)
    gj = json.load(open(fp, encoding="utf-8"))
    out = []
    for f in gj.get("features", []):
        g = f.get("geometry")
        if not g:
            continue
        def tx(coords):
            if isinstance(coords[0], (int, float)):
                return utm_to_local(coords[0], coords[1]) if convert_utm else (coords[0], coords[1])
            return [tx(c) for c in coords]
        try:
            g2 = {"type": g["type"], "coordinates": tx(g["coordinates"])}
            sh = shape(g2)
            if not sh.is_valid:
                sh = sh.buffer(0)
            if not sh.is_empty:
                out.append((sh, f.get("properties") or {}))
        except Exception:
            pass
    return out


print("[*] Carregando camadas EPSG:31983...")
edif_230310 = load_local_geoms("edificacoes_230310.geojson")
edif_1k = load_local_geoms("geoportal_edgv_1000_edificacao_poligono_pedreira.geojson", base_dir=REF)
passeios = load_local_geoms("edgv_1000_passeio_poligono.geojson")
vias = load_local_geoms("geoportal_edgv_1000_sistema_viario_poligono_pedreira.geojson", base_dir=REF)
muros = load_local_geoms("edgv_1000_delimitacao_fisica_linha.geojson")
postes = load_local_geoms("edgv_1000_poste_ponto.geojson")
arvores = load_local_geoms("edgv_1000_arvore_isolada_ponto.geojson")

via_union = unary_union([g for g, _ in vias if g.geom_type in ("Polygon", "MultiPolygon")])
edif1k_polys = [g for g, _ in edif_1k if g.geom_type in ("Polygon", "MultiPolygon")]

# Agrupar edificacoes_230310 por rua
streets = defaultdict(list)
for sh, p in edif_230310:
    rua = " ".join(
        str(x).strip()
        for x in (p.get("loc_tipo_l"), p.get("loc_titulo"), p.get("loc_nome_l"))
        if x and str(x).strip()
    )
    rua = re.sub(r"\s+", " ", rua).upper() or "SEM LOGRADOURO"
    num = str(p.get("loc_numero") or "").strip()
    letra = str(p.get("loc_letra") or "").strip()
    label = f"{num}{letra}".strip() or "S/N"
    streets[rua].append((sh, p, label))


def draw_geom(draw, sh, to_px, outline=None, fill=None, width=2):
    if sh.is_empty:
        return
    gt = sh.geom_type
    if gt == "Polygon":
        pts = [to_px(x, y) for x, y in sh.exterior.coords]
        if len(pts) >= 3:
            draw.polygon(pts, fill=fill, outline=outline, width=width)
    elif gt == "MultiPolygon":
        for p in sh.geoms:
            draw_geom(draw, p, to_px, outline, fill, width)
    elif gt == "LineString":
        pts = [to_px(x, y) for x, y in sh.coords]
        if len(pts) >= 2:
            draw.line(pts, fill=outline or fill, width=width)
    elif gt == "MultiLineString":
        for l in sh.geoms:
            draw_geom(draw, l, to_px, outline, fill, width)


font_hdr = load_font(20)
font_sub = load_font(14)
font_num = load_font(13)


def make_plate(title, subtitle, minx, miny, maxx, maxy, street_items, out_file, panel_size=900):
    base, source_name, cm_px = crop_best_ortho(minx, miny, maxx, maxy)
    # Manter proporção quadrada ajustando bbox se necessário
    left_img = base.resize((panel_size, panel_size), Image.Resampling.LANCZOS)
    right_img = left_img.copy().convert("RGBA")
    overlay = Image.new("RGBA", (panel_size, panel_size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    bw = max(1e-3, maxx - minx)
    bh = max(1e-3, maxy - miny)

    def to_px(x, y):
        return (int(round((x - minx) / bw * panel_size)), int(round((maxy - y) / bh * panel_size)))

    box_poly = Polygon([(minx, miny), (maxx, miny), (maxx, maxy), (minx, maxy)])

    # Camadas de contexto
    for g, _ in vias:
        if g.intersects(box_poly):
            draw_geom(draw, g, to_px, outline=(255, 214, 10, 220), fill=(255, 214, 10, 48), width=2)
    for g, _ in passeios:
        if g.intersects(box_poly):
            draw_geom(draw, g, to_px, outline=(0, 245, 255, 235), fill=(0, 245, 255, 70), width=2)
    for g, _ in muros:
        if g.intersects(box_poly):
            draw_geom(draw, g, to_px, outline=(255, 80, 220, 175), width=1)
    for g, _ in edif_1k:
        if g.intersects(box_poly):
            draw_geom(draw, g, to_px, outline=(255, 80, 80, 230), fill=(255, 80, 80, 40), width=2)

    # Casas da rua analisada em destaque + número oficial
    for sh, _p, label in street_items:
        if sh.intersects(box_poly):
            draw_geom(draw, sh, to_px, outline=(255, 255, 255, 255), fill=(255, 165, 0, 65), width=3)
            c = sh.centroid
            cx, cy = to_px(c.x, c.y)
            draw.rectangle((cx - 16, cy - 9, cx + 16, cy + 9), fill=(15, 23, 42, 220))
            draw.text((cx, cy), label[:6], fill=(255, 255, 255, 255), font=font_num, anchor="mm")

    # Postes e árvores
    for g, _ in postes:
        if box_poly.contains(g):
            px, py = to_px(g.x, g.y)
            draw.ellipse((px - 4, py - 4, px + 4, py + 4), fill=(255, 120, 0, 255), outline=(0, 0, 0, 255))
    for g, _ in arvores:
        if box_poly.contains(g):
            px, py = to_px(g.x, g.y)
            draw.ellipse((px - 3, py - 3, px + 3, py + 3), fill=(34, 197, 94, 210))

    comp = Image.alpha_composite(right_img, overlay).convert("RGB")
    hdr_h = 56
    plate = Image.new("RGB", (panel_size * 2 + 12, panel_size + hdr_h), (15, 23, 42))
    plate.paste(left_img, (0, hdr_h))
    plate.paste(comp, (panel_size + 12, hdr_h))

    pd = ImageDraw.Draw(plate)
    pd.text((16, 10), f"{title}", fill=(248, 250, 252), font=font_hdr)
    pd.text((16, 34), f"{subtitle}  |  Fonte: {source_name} ({cm_px:.1f} cm/px)", fill=(148, 163, 184), font=font_sub)
    pd.text((panel_size + 28, 34), "Legenda: Verm=Edif 1:1000 · Ciano=Calçada · Amar=Via · Rosa=Muro · Lar=Poste · Verd=Árvore", fill=(203, 213, 225), font=font_sub)
    plate.save(out_file, quality=92)
    return source_name, round(cm_px, 1)


def pad_square_bbox(minx, miny, maxx, maxy, pad=18.0, min_span=48.0):
    cx = 0.5 * (minx + maxx)
    cy = 0.5 * (miny + maxy)
    span = max(min_span, (maxx - minx) + pad * 2, (maxy - miny) + pad * 2)
    half = span * 0.5
    return cx - half, cy - half, cx + half, cy + half


# Calcular métricas de todas as 35 ruas e gerar pranchas
report = []
for rua, items in sorted(streets.items(), key=lambda kv: -len(kv[1])):
    u = unary_union([sh for sh, _, _ in items])
    b = u.bounds
    minx, miny, maxx, maxy = pad_square_bbox(b[0], b[1], b[2], b[3], pad=16.0, min_span=64.0)
    box_poly = Polygon([(minx, miny), (maxx, miny), (maxx, maxy), (minx, maxy)])

    nums = sorted({lbl for _, _, lbl in items if lbl != "S/N"})
    sn = sum(1 for _, _, lbl in items if lbl == "S/N")

    casas_via = 0
    casas_via_m2 = 0.0
    for sh, _, _ in items:
        ov = sh.intersection(via_union).area
        if ov > 0.5:
            casas_via += 1
            casas_via_m2 += ov

    calc_via = 0
    calc_via_m2 = 0.0
    for g, _ in passeios:
        if g.intersects(box_poly):
            ov = g.intersection(via_union).area
            if ov > 0.5:
                calc_via += 1
                calc_via_m2 += ov

    postes_via = sum(1 for g, _ in postes if box_poly.contains(g) and via_union.contains(g))

    slug = slugify(rua)
    out_file = os.path.join(OUT_DIR, f"rua_{slug}.png")
    src, cm_px = make_plate(
        f"{rua} ({len(items)} cadastros)",
        f"Nº únicos: {len(nums)} · S/N: {sn} · Casa×Via: {casas_via} ({casas_via_m2:.1f} m²) · Calç×Via: {calc_via} ({calc_via_m2:.1f} m²) · Postes×Via: {postes_via}",
        minx, miny, maxx, maxy, items, out_file, panel_size=900
    )

    report.append({
        "rua": rua,
        "slug": slug,
        "file": out_file,
        "source": src,
        "cm_per_px": cm_px,
        "cadastros": len(items),
        "numeros_unicos": len(nums),
        "sem_numero": sn,
        "casas_via_count": casas_via,
        "casas_via_m2": round(casas_via_m2, 1),
        "calcadas_via_count": calc_via,
        "calcadas_via_m2": round(calc_via_m2, 1),
        "postes_via_count": postes_via,
    })

# Close-up super-HD 40x40m da Casa de Referência (Travessa Pardal, 39) em z21
ref_x, ref_y = (-43.1957392 - LON0) * KX, (-19.5926497 - LAT0) * KY
ref_out = os.path.join(OUT_DIR, "zoom_casa_travessa_pardal_39.png")
ref_src, ref_cm = make_plate(
    "ZOOM HD — Casa de Referência · Travessa Pardal, 39",
    "Recorte 44×44 m para conferência de telhado, muro, portão e esquina",
    ref_x - 22, ref_y - 22, ref_x + 22, ref_y + 22, [], ref_out, panel_size=900
)

summary_path = os.path.join(OUT_DIR, "relatorio_hd.json")
with open(summary_path, "w", encoding="utf-8") as f:
    json.dump({"streets": report, "ref_zoom": {"file": ref_out, "source": ref_src, "cm_per_px": ref_cm}}, f, ensure_ascii=False, indent=2)

print(f"[+] Concluído: {len(report)} pranchas de rua + 1 zoom HD em {OUT_DIR}")
top = sorted(report, key=lambda r: (r["casas_via_m2"] + r["calcadas_via_m2"], r["postes_via_count"]), reverse=True)[:10]
for r in top:
    print(f"  {r['rua']:26s} | {r['source']:13s} {r['cm_per_px']:4.1f}cm/px | casa×via={r['casas_via_count']:2d} ({r['casas_via_m2']:5.1f}m²) | calç×via={r['calcadas_via_count']:2d} ({r['calcadas_via_m2']:5.1f}m²) | poste×via={r['postes_via_count']:2d}")
