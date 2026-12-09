"""Analyse the relief and the street network of saida/bairro.glb.

Reads the terrain grid and the asphalt/sidewalk meshes straight from the GLB
(no trimesh dependency), measures the banks along the OSM ways, and joins the
results with saida/perfis_viarios_auditoria.json. Writes an audit JSON and an
inspection map into saida/diagnosticos/.
"""
import json
import math
import struct
from pathlib import Path

import numpy as np
from scipy.interpolate import RegularGridInterpolator

ROOT = Path(__file__).resolve().parent
SAIDA = ROOT / "saida"
OUT = SAIDA / "diagnosticos"
GLB = SAIDA / "bairro.glb"
AUDIT_JSON = OUT / "analise_relevo_ruas.json"
MAP_PNG = OUT / "analise_relevo_ruas.png"

LAT0, LON0 = -19.5944, -43.1938
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110574.0
# gerar_bairro_3d.py aligned the contour datum to SRTM with this offset, so the
# absolute elevation of a model vertex is y + 718.664.
DATUM_LIFT = 718.664
HUD_LIFT = 690.0  # constant used by visualizador.html for the altitude readout

COMPONENT = {5120: "i1", 5121: "u1", 5122: "i2", 5123: "u2", 5125: "u4", 5126: "f4"}
NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def ler_glb(caminho):
    with open(caminho, "rb") as f:
        magic, _, _ = struct.unpack("<III", f.read(12))
        if magic != 0x46546C67:
            raise RuntimeError(f"{caminho} não é um GLB")
        chunks = {}
        while True:
            head = f.read(8)
            if len(head) < 8:
                break
            ln, typ = struct.unpack("<II", head)
            chunks[typ] = f.read(ln)
    return json.loads(chunks[0x4E4F534A]), chunks[0x004E4942]


def acessor(js, binario, idx):
    acc = js["accessors"][idx]
    view = js["bufferViews"][acc["bufferView"]]
    dtype = COMPONENT[acc["componentType"]]
    ncomp = NCOMP[acc["type"]]
    inicio = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    bruto = np.frombuffer(binario, dtype=np.dtype("<" + dtype), count=acc["count"] * ncomp, offset=inicio)
    if acc["componentType"] in (5121, 5123, 5125):
        bruto = bruto.astype(np.int64)
    return bruto.reshape(-1, ncomp) if ncomp > 1 else bruto


def malha(js, binario, nome):
    for node in js["nodes"]:
        if node.get("name") != nome:
            continue
        prim = js["meshes"][node["mesh"]]["primitives"][0]
        pos = acessor(js, binario, prim["attributes"]["POSITION"]).astype(np.float64)
        idx = acessor(js, binario, prim["indices"]).reshape(-1, 3)
        # All scene nodes are untransformed, so local positions are world ones.
        return pos, idx
    raise KeyError(nome)


def pct(valores, *qs):
    return {str(q): round(float(np.percentile(valores, q)), 2) for q in qs}


def main():
    js, binario = ler_glb(GLB)

    # trimesh exported the scene Z-up: x/y are the ground plane and z is height.
    # visualizador.html rotates the whole scene -90 deg on X to show it upright.
    terreno, _ = malha(js, binario, "terreno")
    xs = np.unique(terreno[:, 0])
    ys = np.unique(terreno[:, 1])
    H = np.full((len(ys), len(xs)), np.nan)
    H[np.searchsorted(ys, terreno[:, 1]), np.searchsorted(xs, terreno[:, 0])] = terreno[:, 2]
    if np.isnan(H).any():
        raise RuntimeError("malha do terreno com buracos")
    dx = float(np.median(np.diff(xs)))
    dy = float(np.median(np.diff(ys)))
    area_celula = dx * dy
    area_total = area_celula * H.size

    ddy, ddx = np.gradient(H, dy, dx)
    declive = np.hypot(ddx, ddy) * 100.0
    declive_graus = np.degrees(np.arctan(np.hypot(ddx, ddy)))
    # Downhill aspect in degrees clockwise from north (+y local).
    azimute = (np.degrees(np.arctan2(-ddx, -ddy)) + 360.0) % 360.0

    alt_min = float(H.min())
    alt_max = float(H.max())
    i_min = np.unravel_index(np.argmin(H), H.shape)
    i_max = np.unravel_index(np.argmax(H), H.shape)

    def ll(i, j):
        return {
            "lat": round(LAT0 + float(ys[i]) / KY, 6),
            "lon": round(LON0 + float(xs[j]) / KX, 6),
            "xy_local": [round(float(xs[j]), 1), round(float(ys[i]), 1)],
        }

    classes = [
        ("plano_ate_3", 0.0, 3.0),
        ("suave_3_8", 3.0, 8.0),
        ("medio_8_15", 8.0, 15.0),
        ("forte_15_25", 15.0, 25.0),
        ("muito_forte_25", 25.0, 1e9),
    ]
    area_por_classe = {}
    for nome, lo, hi in classes:
        m = (declive >= lo) & (declive < hi)
        area_por_classe[nome] = {
            "m2": round(float(m.sum() * area_celula), 1),
            "ha": round(float(m.sum() * area_celula) / 10000.0, 2),
            "pct": round(100.0 * float(m.mean()), 2),
        }

    quadrantes = {
        "N": ((azimute >= 315) | (azimute < 45)) & (declive >= 3),
        "L": ((azimute >= 45) & (azimute < 135)) & (declive >= 3),
        "S": ((azimute >= 135) & (azimute < 225)) & (declive >= 3),
        "O": ((azimute >= 225) & (azimute < 315)) & (declive >= 3),
    }
    base_aspecto = sum(float(m.sum()) for m in quadrantes.values())
    aspecto = {k: round(100.0 * float(m.sum()) / base_aspecto, 1) for k, m in quadrantes.items()}

    relevo = {
        "malha": {"nx": len(xs), "ny": len(ys), "dx_m": round(dx, 3), "dy_m": round(dy, 3)},
        "area_m2": round(area_total, 1),
        "area_ha": round(area_total / 10000.0, 2),
        "cota_local_m": {**pct(H.ravel(), 1, 5, 50, 95, 99), "min": round(alt_min, 2), "max": round(alt_max, 2)},
        "cota_absoluta_m": {
            "min": round(alt_min + DATUM_LIFT, 2),
            "max": round(alt_max + DATUM_LIFT, 2),
            "desnivel_total": round(alt_max - alt_min, 2),
        },
        "ponto_mais_baixo": ll(*i_min),
        "ponto_mais_alto": ll(*i_max),
        "declive_pct": {
            "mediana": round(float(np.median(declive)), 2),
            "p90": round(float(np.percentile(declive, 90)), 2),
            "p95": round(float(np.percentile(declive, 95)), 2),
            "p99": round(float(np.percentile(declive, 99)), 2),
            "max": round(float(declive.max()), 2),
        },
        "declive_graus": {
            "mediana": round(float(np.median(declive_graus)), 2),
            "p95": round(float(np.percentile(declive_graus, 95)), 2),
            "max": round(float(declive_graus.max()), 2),
        },
        "declive_extremo": {
            "area_acima_45graus_pct": round(100.0 * float((declive > 100).mean()), 2),
            "area_acima_60graus_pct": round(100.0 * float((declive > 173).mean()), 2),
        },
        "area_por_classe": area_por_classe,
        "aspecto_pct": aspecto,
    }

    # ── Asfalto, calçadas e sarjetas contra a malha do terreno ───────────────
    asfalto, tri_asf = malha(js, binario, "vias_asfalto")
    calcadas, _ = malha(js, binario, "vias_calcadas")
    sarjetas, _ = malha(js, binario, "vias_sarjetas")

    alt = RegularGridInterpolator((ys, xs), H, bounds_error=False, fill_value=np.nan)

    def folga(pos):
        z = alt(np.column_stack([pos[:, 1], pos[:, 0]]))
        d = pos[:, 2] - z
        d = d[np.isfinite(d)]
        return {
            "vertices": int(len(d)),
            "min": round(float(d.min()), 3),
            "p1": round(float(np.percentile(d, 1)), 3),
            "mediana": round(float(np.median(d)), 3),
            "p99": round(float(np.percentile(d, 99)), 3),
            "abaixo_do_terreno_pct": round(100.0 * float((d < 0).mean()), 2),
        }

    p0, p1, p2 = asfalto[tri_asf[:, 0]], asfalto[tri_asf[:, 1]], asfalto[tri_asf[:, 2]]
    area_plano = 0.5 * np.abs((p1[:, 0] - p0[:, 0]) * (p2[:, 1] - p0[:, 1]) - (p2[:, 0] - p0[:, 0]) * (p1[:, 1] - p0[:, 1]))
    area_3d = 0.5 * np.linalg.norm(np.cross(p1 - p0, p2 - p0), axis=1)

    malhas = {
        "asfalto": {
            "vertices": int(len(asfalto)),
            "triangulos": int(len(tri_asf)),
            "area_plano_m2": round(float(area_plano.sum()), 1),
            "area_3d_m2": round(float(area_3d.sum()), 1),
            "folga_sobre_terreno_m": folga(asfalto),
        },
        "calcadas": {"vertices": int(len(calcadas)), "folga_sobre_terreno_m": folga(calcadas)},
        "sarjetas": {"vertices": int(len(sarjetas)), "folga_sobre_terreno_m": folga(sarjetas)},
    }

    # ── Perfis viários ───────────────────────────────────────────────────────
    perfis_doc = json.loads((SAIDA / "perfis_viarios_auditoria.json").read_text(encoding="utf-8"))
    perfis = perfis_doc["perfis"]

    por_tipo = {}
    for p in perfis:
        d = por_tipo.setdefault(p["tipo"], {"vias": 0, "comprimento_m": 0.0, "ganho_m": 0.0,
                                            "max_modelado_pct": 0.0, "max_bruto_pct": 0.0})
        d["vias"] += 1
        d["comprimento_m"] += p["comprimento_m"] or 0.0
        d["ganho_m"] += p["desnivel_modelado_m"] or 0.0
        d["max_modelado_pct"] = max(d["max_modelado_pct"], p["inclinacao_max_modelada_pct"] or 0.0)
        d["max_bruto_pct"] = max(d["max_bruto_pct"], p["inclinacao_max_bruta_pct"] or 0.0)
    for d in por_tipo.values():
        d["comprimento_m"] = round(d["comprimento_m"], 1)
        d["ganho_m"] = round(d["ganho_m"], 1)

    ordenado = sorted(perfis, key=lambda p: p["inclinacao_max_modelada_pct"] or 0.0, reverse=True)
    mais_ingremes = [
        {
            "via": p["via"],
            "tipo": p["tipo"],
            "comprimento_m": p["comprimento_m"],
            "declive_max_modelado_pct": p["inclinacao_max_modelada_pct"],
            "declive_max_bruto_pct": p["inclinacao_max_bruta_pct"],
            "desnivel_m": p["desnivel_modelado_m"],
            "limite_pct": p["limite_inclinacao_pct"],
            "estaca_m": p["estaca_maior_inclinacao_m"],
        }
        for p in ordenado[:10]
    ]

    def conta(limite, campo="inclinacao_max_modelada_pct"):
        return sum(1 for p in perfis if (p[campo] or 0.0) > limite)

    p95_modelado = np.array([p["inclinacao_p95_modelada_pct"] or 0.0 for p in perfis])
    vias_perfis = {
        "vias": len(perfis),
        "declive_p95_modelado_mediana_pct": round(float(np.median(p95_modelado)), 2),
        "vias_p95_acima_8pct": int((p95_modelado > 8).sum()),
        "vias_p95_acima_15pct": int((p95_modelado > 15).sum()),
        "vias_p95_acima_20pct": int((p95_modelado > 20).sum()),
        "declive_medio_ponderado_pct": round(100.0 * sum(p["desnivel_modelado_m"] or 0.0 for p in perfis)
                                             / max(1.0, sum(p["comprimento_m"] or 0.0 for p in perfis)), 2),
        "comprimento_total_m": round(sum(p["comprimento_m"] or 0.0 for p in perfis), 1),
        "ganho_total_m": round(sum(p["desnivel_modelado_m"] or 0.0 for p in perfis), 1),
        "declive_max_modelado_pct": round(max(p["inclinacao_max_modelada_pct"] or 0 for p in perfis), 2),
        "declive_max_bruto_pct": round(max(p["inclinacao_max_bruta_pct"] or 0 for p in perfis), 2),
        "vias_acima_8pct": conta(8.0),
        "vias_acima_15pct": conta(15.0),
        "vias_acima_20pct": conta(20.0),
        "vias_acima_8pct_bruto": conta(8.0, "inclinacao_max_bruta_pct"),
        "vias_acima_15pct_bruto": conta(15.0, "inclinacao_max_bruta_pct"),
        "por_tipo": por_tipo,
        "mais_ingremes": mais_ingremes,
    }

    cruzamentos = perfis_doc["cruzamentos"]
    difs = [abs(c["diferenca_cotas_m"]) for c in cruzamentos]
    piores = sorted(cruzamentos, key=lambda c: -abs(c["diferenca_cotas_m"]))[:6]
    cruz = {
        "total": len(cruzamentos),
        "ajustados": sum(1 for c in cruzamentos if c.get("ajustado")),
        "diferenca_max_m": round(float(max(difs)), 3),
        "diferenca_p95_m": round(float(np.percentile(difs, 95)), 3),
        "diferenca_mediana_m": round(float(np.median(difs)), 3),
        "acima_1m": sum(1 for d in difs if d > 1.0),
        "piores": [
            {
                "via_a": c["via_a"],
                "via_b": c["via_b"],
                "diferenca_m": round(abs(c["diferenca_cotas_m"]), 2),
                "ajustado": c["ajustado"],
                "xy_local": c["xy"],
            }
            for c in piores
        ],
    }

    # ── Bancos de corte/aterro a 8 m do eixo das vias ────────────────────────
    osm = json.loads((SAIDA / "osm_cache.json").read_text(encoding="utf-8"))
    vias = [e for e in osm if e["type"] == "way" and "highway" in e.get("tags", {})]

    comprimento_osm = {}
    vias_dentro = set()
    bancos = []
    declive_sob_vias = []
    for way in vias:
        tipo = way["tags"]["highway"]
        pts = [(p["lat"], p["lon"]) for p in way["geometry"]]
        if len(pts) < 2:
            continue
        xy = np.array([[(lon - LON0) * KX, (lat - LAT0) * KY] for lat, lon in pts])
        seg = np.linalg.norm(np.diff(xy, axis=0), axis=1)
        meio = (xy[1:] + xy[:-1]) / 2.0
        dentro = ((meio[:, 0] >= xs[0]) & (meio[:, 0] <= xs[-1]) &
                  (meio[:, 1] >= ys[0]) & (meio[:, 1] <= ys[-1]))
        if dentro.any():
            vias_dentro.add(way["id"])
        comprimento_osm[tipo] = comprimento_osm.get(tipo, 0.0) + float(seg[dentro].sum())
        for i in range(len(xy) - 1):
            comp = float(seg[i])
            if comp < 1e-6:
                continue
            d = (xy[i + 1] - xy[i]) / comp
            nrm = np.array([-d[1], d[0]])
            for s in np.arange(0.0, comp, 10.0):
                p = xy[i] + d * s
                if not (xs[0] <= p[0] <= xs[-1] and ys[0] <= p[1] <= ys[-1]):
                    continue
                z_centro = float(alt([[p[1], p[0]]])[0])
                if np.isfinite(z_centro):
                    zx = float(alt([[p[1], p[0] + 5.0]])[0])
                    zx0 = float(alt([[p[1], p[0] - 5.0]])[0])
                    zy = float(alt([[p[1] + 5.0, p[0]]])[0])
                    zy0 = float(alt([[p[1] - 5.0, p[0]]])[0])
                    if np.isfinite([zx, zx0, zy, zy0]).all():
                        declive_sob_vias.append(math.hypot((zx - zx0) / 10.0, (zy - zy0) / 10.0) * 100.0)
                for lado in (1.0, -1.0):
                    q = p + nrm * 8.0 * lado
                    if not (xs[0] <= q[0] <= xs[-1] and ys[0] <= q[1] <= ys[-1]):
                        continue
                    z_lado = float(alt([[q[1], q[0]]])[0])
                    if np.isfinite(z_centro) and np.isfinite(z_lado):
                        bancos.append(abs(z_lado - z_centro) / 8.0 * 100.0)
    bancos = np.asarray(bancos)

    declive_sob_vias = np.asarray(declive_sob_vias)
    vias_osm = {
        "ways": len(vias),
        "declive_terreno_sob_vias_pct": {
            "amostras": int(len(declive_sob_vias)),
            "mediana": round(float(np.median(declive_sob_vias)), 1),
            "p90": round(float(np.percentile(declive_sob_vias, 90)), 1),
            "p95": round(float(np.percentile(declive_sob_vias, 95)), 1),
            "acima_8pct_pct": round(100.0 * float((declive_sob_vias > 8).mean()), 1),
            "acima_20pct_pct": round(100.0 * float((declive_sob_vias > 20).mean()), 1),
        },
        "ways_dentro_da_area_modelada": len(vias_dentro),
        "comprimento_por_classe_m": {k: round(v, 1) for k, v in sorted(comprimento_osm.items(), key=lambda kv: -kv[1])},
        "comprimento_total_m": round(sum(comprimento_osm.values()), 1),
        "bancos_8m": {
            "amostras": int(len(bancos)),
            "mediana_pct": round(float(np.median(bancos)), 1),
            "p90_pct": round(float(np.percentile(bancos, 90)), 1),
            "p99_pct": round(float(np.percentile(bancos, 99)), 1),
            "acima_20pct_pct": round(100.0 * float((bancos > 20).mean()), 1),
            "acima_50pct_pct": round(100.0 * float((bancos > 50).mean()), 1),
            "acima_100pct_pct": round(100.0 * float((bancos > 100).mean()), 1),
        },
    }

    audit = {
        "fonte_relevo": "malha terreno de saida/bairro.glb",
        "fonte_vias": "saida/perfis_viarios_auditoria.json + saida/osm_cache.json",
        "datum": {
            "deslocamento_modelo_para_srtm_m": -DATUM_LIFT,
            "altitude_absoluta_m": "y + 718,66",
            "altitude_hud_visualizador_m": "y + 690 (constante do visualizador)",
            "erro_hud_m": round(HUD_LIFT - DATUM_LIFT, 2),
        },
        "relevo": relevo,
        "malhas": malhas,
        "vias_perfis": vias_perfis,
        "cruzamentos": cruz,
        "vias_osm": vias_osm,
    }
    AUDIT_JSON.write_text(json.dumps(audit, ensure_ascii=False, indent=2), encoding="utf-8")

    geometrias = xy_vias(vias)
    desenhar_mapa(xs, ys, H, geometrias, perfis)

    print("relevo:", json.dumps(relevo["declive_pct"]), "|", relevo["cota_absoluta_m"])
    print("classes:", {k: v["pct"] for k, v in relevo["area_por_classe"].items()})
    print("vias:", vias_perfis["vias"], "| comprimento", vias_perfis["comprimento_total_m"], "m | ganho", vias_perfis["ganho_total_m"], "m")
    print("acima de 8%:", vias_perfis["vias_acima_8pct"], "| 15%:", vias_perfis["vias_acima_15pct"], "| 20%:", vias_perfis["vias_acima_20pct"])
    print("bancos 8 m:", vias_osm["bancos_8m"])
    print("asfalto:", malhas["asfalto"]["folga_sobre_terreno_m"], "area", malhas["asfalto"]["area_plano_m2"], "m2")
    print("cruzamentos:", cruz)
    print("saída:", AUDIT_JSON.relative_to(ROOT), "|", MAP_PNG.relative_to(ROOT))


def xy_vias(vias):
    saida = []
    for way in vias:
        pts = [(p["lat"], p["lon"]) for p in way["geometry"]]
        if len(pts) < 2:
            continue
        xy = np.array([[(lon - LON0) * KX, (lat - LAT0) * KY] for lat, lon in pts])
        saida.append({"nome": way["tags"].get("name"), "tipo": way["tags"]["highway"], "xy": xy})
    return saida


def desenhar_mapa(xs, ys, H, vias, perfis):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.collections import LineCollection
    from matplotlib.lines import Line2D
    

    from scipy.ndimage import gaussian_filter
    H_suave = gaussian_filter(H, 1.1)
    gy, gx = np.gradient(H_suave, ys, xs)
    normal = np.dstack((-gx, -gy, np.ones_like(H)))
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    luz = np.array([-0.5, -0.6, 0.72])
    luz /= np.linalg.norm(luz)
    sombra = np.clip((normal * luz).sum(axis=2), 0.35, 1.0)

    relevo_rel = H + DATUM_LIFT
    fig_w = 16.0
    fig_h = fig_w * (ys[-1] - ys[0]) / (xs[-1] - xs[0])
    fig, ax = plt.subplots(figsize=(fig_w, fig_h), dpi=150)
    ax.set_facecolor("#0d1620")

    lo, hi = np.percentile(relevo_rel, [1, 99])
    t = np.clip((relevo_rel - lo) / max(1e-6, hi - lo), 0, 1)
    paradas = np.asarray([[58, 122, 150], [128, 168, 118], [206, 190, 132], [196, 148, 106], [166, 118, 96]], float)
    pos = t * (len(paradas) - 1)
    i0 = np.floor(pos).astype(int).clip(0, len(paradas) - 2)
    f = (pos - i0)[..., None]
    base = paradas[i0] * (1 - f) + paradas[i0 + 1] * f
    rgb = np.clip(base * (0.45 + 0.62 * sombra[..., None]), 0, 255).astype(np.uint8)
    ax.imshow(rgb, extent=[xs[0], xs[-1], ys[0], ys[-1]], origin="lower", alpha=0.95)
    cont = ax.contour(xs, ys, relevo_rel, levels=np.arange(720, 910, 10), colors="#e8eef5", linewidths=0.45, alpha=0.45)
    ax.clabel(cont, levels=np.arange(740, 910, 50), fmt="%d m", fontsize=7, colors="#dfe8f2")

    inclinacao = {}
    for p in perfis:
        nome = (p["via"] or "").strip().lower()
        inclinacao[nome] = max(p["inclinacao_max_modelada_pct"] or 0.0, inclinacao.get(nome, 0.0))

    def cor(g, tipo, nome):
        if tipo == "motorway" or "br-462" in (nome or "").lower():
            return "#8fb4e8"
        if g is None:
            return "#b9c2cc"
        if g <= 8:
            return "#2ecc71"
        if g <= 15:
            return "#f4d03f"
        if g <= 20:
            return "#e67e22"
        return "#e74c3c"

    grupos = {}
    for via in vias:
        g = inclinacao.get((via["nome"] or "").strip().lower())
        c = cor(g, via["tipo"], via["nome"])
        grupos.setdefault(c, []).append(via["xy"])
    for c, linhas in grupos.items():
        ax.add_collection(LineCollection(linhas, colors=c, linewidths=1.9, alpha=0.95, capstyle="round", joinstyle="round"))

    for p in sorted(perfis, key=lambda x: x["inclinacao_max_modelada_pct"] or 0, reverse=True)[:5]:
        alvo = next((v for v in vias if (v["nome"] or "").strip().lower() == (p["via"] or "").strip().lower()), None)
        if alvo is None:
            continue
        x, y = alvo["xy"][int(len(alvo["xy"]) / 2)]
        ax.annotate(f'{p["via"]} {p["inclinacao_max_modelada_pct"]:.0f}%', (x, y), xytext=(8, 10),
                    textcoords="offset points", fontsize=8.5, color="white",
                    bbox=dict(boxstyle="round,pad=0.25", fc="#0f172a", ec="#475569", alpha=0.9))

    ax.set_xlim(xs[0], xs[-1])
    ax.set_ylim(ys[0], ys[-1])
    ax.set_aspect("equal")
    ax.set_xticks([])
    ax.set_yticks([])
    for sp in ax.spines.values():
        sp.set_color("#334155")

    ax.set_title("Pedreira — relevo e declive das ruas", loc="left", fontsize=17, color="white", pad=34)
    ax.text(0.0, 1.004, "Terreno de bairro.glb · curvas a cada 10 m · cor da via = declive máximo modelado",
            transform=ax.transAxes, fontsize=9.5, color="#cbd5e1", va="bottom")

    legenda = [
        Line2D([0], [0], color="#2ecc71", lw=3, label="≤ 8%"),
        Line2D([0], [0], color="#f4d03f", lw=3, label="8–15%"),
        Line2D([0], [0], color="#e67e22", lw=3, label="15–20%"),
        Line2D([0], [0], color="#e74c3c", lw=3, label="> 20%"),
        Line2D([0], [0], color="#8fb4e8", lw=3, label="BR-462"),
    ]
    leg = ax.legend(handles=legenda, loc="lower left", framealpha=0.85, facecolor="#0f172a", edgecolor="#475569",
                    labelcolor="white", fontsize=9, ncol=5, columnspacing=1.1, handlelength=1.6)
    leg.set_zorder(20)

    # Norte e escala.
    ax.annotate("N", xy=(0.975, 0.955), xytext=(0.975, 0.90), xycoords="axes fraction", ha="center",
                fontsize=13, color="white", fontweight="bold",
                arrowprops=dict(facecolor="white", width=2.0, headwidth=8, headlength=9))
    largura_m = 200.0
    x0 = 0.055
    ax.plot([x0, x0 + largura_m / (xs[-1] - xs[0]) * 0.9], [0.045, 0.045], transform=ax.transAxes,
            color="white", lw=3, solid_capstyle="butt")
    ax.text(x0 + largura_m / (xs[-1] - xs[0]) * 0.45, 0.058, "200 m", transform=ax.transAxes,
            color="white", fontsize=9, ha="center", fontweight="bold")

    fig.patch.set_facecolor("#0d1620")
    fig.tight_layout(pad=0.6)
    fig.savefig(MAP_PNG, facecolor=fig.get_facecolor())
    plt.close(fig)


if __name__ == "__main__":
    main()
