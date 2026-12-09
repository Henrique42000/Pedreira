"""Audita a pista do jogo (vias_asfalto de saida/bairro.glb).

Mede tres coisas que o piloto sente ao volante:
  1. inclinacao e dobra de triangulos do asfalto;
  2. degrau entre superficies sobrepostas nas bocas de cruzamento;
  3. rampa abrupta do campo de altura da pista (caroços e degraus).

Escreve saida/diagnosticos/vias_corrida.json e imprime um resumo.
"""
import json
import math
from pathlib import Path

import numpy as np
from scipy.interpolate import RegularGridInterpolator

from analisar_relevo_ruas import GLB, LAT0, LON0, KX, KY, ler_glb, malha

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "saida" / "diagnosticos"
OUT.mkdir(parents=True, exist_ok=True)
DESTINO = OUT / "vias_corrida.json"

LARGURA = {
    "motorway": 14.0, "trunk": 13.0, "primary": 12.0, "secondary": 9.0, "tertiary": 8.2,
    "residential": 7.2, "unclassified": 6.4, "living_street": 5.4, "service": 4.5,
    "track": 3.5, "pedestrian": 3.5, "footway": 2.0, "path": 1.6, "steps": 2.0,
    "cycleway": 2.2,
}
PED = {"footway", "path", "steps", "pedestrian", "cycleway"}


def limites_xy(pos, tri):
    p0 = pos[tri[:, 0]]
    p1 = pos[tri[:, 1]]
    p2 = pos[tri[:, 2]]
    lo = np.minimum(np.minimum(p0, p1), p2)
    hi = np.maximum(np.maximum(p0, p1), p2)
    return p0, p1, p2, lo, hi


def z_em_ponto_2d(p0, p1, p2, x, y):
    """Z baricentrico dos triangulos que cobrem (x, y); NaN onde nao cobre."""
    d = (p1[:, 0] - p0[:, 0]) * (p2[:, 1] - p0[:, 1]) - (p2[:, 0] - p0[:, 0]) * (p1[:, 1] - p0[:, 1])
    ok = np.abs(d) > 1e-12
    w0 = ((p1[:, 0] - x) * (p2[:, 1] - y) - (p2[:, 0] - x) * (p1[:, 1] - y)) / np.where(ok, d, 1.0)
    w1 = ((p2[:, 0] - x) * (p0[:, 1] - y) - (p0[:, 0] - x) * (p2[:, 1] - y)) / np.where(ok, d, 1.0)
    w2 = 1.0 - w0 - w1
    dentro = ok & (w0 >= -1e-9) & (w1 >= -1e-9) & (w2 >= -1e-9)
    z = np.full(len(p0), np.nan)
    z[dentro] = w0[dentro] * p0[dentro, 2] + w1[dentro] * p1[dentro, 2] + w2[dentro] * p2[dentro, 2]
    return z


def campo_altura(pos, tri, passo=1.0):
    """Altura da superficie de asfalto mais alta em cada celula de 1 m."""
    xmin, ymin = np.floor(pos[:, :2].min(axis=0))
    xmax, ymax = np.ceil(pos[:, :2].max(axis=0))
    nx = int(round((xmax - xmin) / passo)) + 1
    ny = int(round((ymax - ymin) / passo)) + 1
    H = np.full((ny, nx), -np.inf)
    for i in range(len(tri)):
        a, b, c = pos[tri[i]]
        lo = np.minimum(np.minimum(a, b), c)[:2]
        hi = np.maximum(np.maximum(a, b), c)[:2]
        j0 = max(0, int(math.floor((lo[0] - xmin) / passo)))
        j1 = min(nx - 1, int(math.ceil((hi[0] - xmin) / passo)))
        k0 = max(0, int(math.floor((lo[1] - ymin) / passo)))
        k1 = min(ny - 1, int(math.ceil((hi[1] - ymin) / passo)))
        if j1 < j0 or k1 < k0:
            continue
        xs = xmin + np.arange(j0, j1 + 1) * passo
        ys = ymin + np.arange(k0, k1 + 1) * passo
        X, Y = np.meshgrid(xs, ys)
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-12:
            continue
        w0 = ((b[0] - X) * (c[1] - Y) - (c[0] - X) * (b[1] - Y)) / d
        w1 = ((c[0] - X) * (a[1] - Y) - (a[0] - X) * (c[1] - Y)) / d
        w2 = 1.0 - w0 - w1
        dentro = (w0 >= -1e-9) & (w1 >= -1e-9) & (w2 >= -1e-9)
        if not dentro.any():
            continue
        z = w0 * a[2] + w1 * b[2] + w2 * c[2]
        bloco = H[k0:k1 + 1, j0:j1 + 1]
        np.maximum(bloco, np.where(dentro, z, -np.inf), out=bloco)
    H[~np.isfinite(H)] = np.nan
    return H, (xmin, ymin, passo)


def rampas_do_campo(H):
    """Maior diferenca de altura entre celulas vizinhas validas."""
    candidatos = []
    for dz, dy, dx, nome in ((H[:, 1:] - H[:, :-1], 0, 1, "x"),
                              (H[1:, :] - H[:-1, :], 1, 0, "y")):
        m = np.isfinite(dz)
        if not m.any():
            continue
        val = np.abs(dz[m])
        idx = np.argmax(val)
        candidatos.append((float(val[idx]), nome, tuple(np.argwhere(m)[idx])))
    return max(candidatos, key=lambda t: t[0]) if candidatos else (0.0, "x", (0, 0))


def estradas():
    osm = json.loads((ROOT / "saida" / "osm_cache.json").read_text(encoding="utf-8"))
    saida = []
    for way in osm:
        tags = way.get("tags", {})
        if way.get("type") != "way" or "highway" not in tags:
            continue
        tipo = tags["highway"]
        if tipo not in LARGURA:
            continue
        xy = np.array([[(p["lon"] - LON0) * KX, (p["lat"] - LAT0) * KY] for p in way["geometry"]])
        if len(xy) >= 2:
            saida.append({"nome": tags.get("name"), "tipo": tipo, "xy": xy})
    return saida


def nome_proximo(vias, x, y):
    melhor, dist = None, 1e9
    for v in vias:
        seg = v["xy"]
        d = np.hypot(seg[:, 0] - x, seg[:, 1] - y).min()
        if d < dist:
            melhor, dist = v["nome"] or "(sem nome)", d
    return {"via": melhor, "dist_m": round(float(dist), 1)}


def campo_terreno(js, binario):
    verts, _ = malha(js, binario, "terreno")
    xs = np.unique(verts[:, 0])
    ys = np.unique(verts[:, 1])
    H = np.full((len(ys), len(xs)), np.nan)
    H[np.searchsorted(ys, verts[:, 1]), np.searchsorted(xs, verts[:, 0])] = verts[:, 2]
    return RegularGridInterpolator((ys, xs), H, bounds_error=False, fill_value=np.nan)


def folga_terreno(pos, alt):
    z = alt(np.column_stack([pos[:, 1], pos[:, 0]]))
    d = pos[:, 2] - z
    d = d[np.isfinite(d)]
    return {
        "vertices": int(len(d)),
        "min_m": round(float(d.min()), 3),
        "mediana_m": round(float(np.median(d)), 3),
        "p95_m": round(float(np.percentile(d, 95)), 2),
        "p99_m": round(float(np.percentile(d, 99)), 2),
        "max_m": round(float(d.max()), 2),
        "acima_1m_pct": round(100.0 * float((d > 1.0).mean()), 2),
    }


def invasoes_no_asfalto(js, binario, p0, p1, p2, lo, hi, camada, tolerancia=0.35):
    """Triangulos de calcada/meio-fio/sarjeta cujo centro cai sobre o asfalto."""
    verts, tri = malha(js, binario, camada)
    centro = verts[tri].mean(axis=1)
    passo = 2.0
    grade = {}
    for i in range(len(lo)):
        j0 = int(math.floor(lo[i, 0] / passo)); j1 = int(math.ceil(hi[i, 0] / passo))
        k0 = int(math.floor(lo[i, 1] / passo)); k1 = int(math.ceil(hi[i, 1] / passo))
        for j in range(j0, j1 + 1):
            for k in range(k0, k1 + 1):
                grade.setdefault((j, k), []).append(i)
    achados = []
    for v in centro:
        x, y, z = v
        celula = (int(math.floor(x / passo)), int(math.floor(y / passo)))
        for i in grade.get(celula, ()):
            a, b, c = p0[i], p1[i], p2[i]
            if not (lo[i, 0] - 1e-9 <= x <= hi[i, 0] + 1e-9 and lo[i, 1] - 1e-9 <= y <= hi[i, 1] + 1e-9):
                continue
            d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-12:
                continue
            w0 = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / d
            w1 = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / d
            w2 = 1.0 - w0 - w1
            if min(w0, w1, w2) < -1e-9:
                continue
            zasf = w0 * a[2] + w1 * b[2] + w2 * c[2]
            if abs(zasf - z) < tolerancia:
                achados.append([round(float(x), 1), round(float(y), 1), round(float(z), 2)])
                break
    return {
        "camada": camada,
        "triangulos": int(len(tri)),
        "triangulos_sobre_asfalto": len(achados),
        "exemplos": achados[:8],
    }


def inventario_vias(vias, raio=700.0):
    por_tipo = {}
    for v in vias:
        xy = v["xy"]
        seg = np.linalg.norm(np.diff(xy, axis=0), axis=1)
        meio = (xy[1:] + xy[:-1]) / 2.0
        dentro = (np.abs(meio[:, 0]) <= raio) & (np.abs(meio[:, 1]) <= raio)
        comp = float(seg[dentro].sum())
        if comp <= 0:
            continue
        d = por_tipo.setdefault(v["tipo"], {"vias": 0, "comprimento_m": 0.0})
        d["vias"] += 1
        d["comprimento_m"] += comp

    def calcada(w):
        return 1.2 if w >= 6.0 else 0.75

    def pista(w, tipo):
        if tipo in ("primary", "trunk", "motorway"):
            return w
        return max(2.8, w - 2 * (calcada(w) + 0.30 + 0.13))

    tabela = {}
    for tipo, d in sorted(por_tipo.items(), key=lambda kv: -kv[1]["comprimento_m"]):
        w = LARGURA[tipo]
        rodovia = tipo in ("primary", "trunk", "motorway")
        calc = 0.0 if rodovia else calcada(w)
        tabela[tipo] = {
            "vias": d["vias"],
            "comprimento_m": round(d["comprimento_m"], 1),
            "corredor_osm_m": w,
            "pista_m": round(pista(w, tipo), 2),
            "calcada_m": calc,
            "sarjeta_m": 0.0 if rodovia else 0.30,
            "meio_fio_m": 0.0 if rodovia else 0.13,
            "altura_meio_fio_m": 0.0 if rodovia else 0.14,
            "corredor_modelado_m": round(pista(w, tipo) + 2 * (calc + (0.0 if rodovia else 0.43)), 2),
        }
    return tabela


def main():
    js, binario = ler_glb(GLB)
    pos, tri = malha(js, binario, "vias_asfalto")
    p0, p1, p2, lo, hi = limites_xy(pos, tri)

    normal = np.cross(p1 - p0, p2 - p0)
    area = 0.5 * np.linalg.norm(normal, axis=1)
    nz = np.abs(normal[:, 2])
    horiz = np.hypot(normal[:, 0], normal[:, 1])
    inclinacao = 100.0 * horiz / np.maximum(nz, 1e-9)
    tilt = np.degrees(np.arctan2(horiz, np.maximum(nz, 1e-9)))
    centro = (p0 + p1 + p2) / 3.0

    vias = estradas()
    ordem = np.argsort(-inclinacao)
    piores = []
    for i in ordem[:12]:
        piores.append({
            "xy": [round(float(centro[i, 0]), 1), round(float(centro[i, 1]), 1)],
            "z": round(float(centro[i, 2]), 2),
            "inclinacao_pct": round(float(inclinacao[i]), 1),
            "tilt_graus": round(float(tilt[i]), 1),
            "area_m2": round(float(area[i]), 3),
            **nome_proximo(vias, centro[i, 0], centro[i, 1]),
        })

    def acima(lim):
        return int((inclinacao > lim).sum())

    dobras = {
        "triangulos": int(len(tri)),
        "acima_15pct": acima(15), "acima_22pct": acima(22), "acima_25pct": acima(25),
        "acima_40pct": acima(40), "acima_60pct": acima(60),
        "tilt_acima_20graus": int((tilt > 20).sum()),
        "tilt_acima_30graus": int((tilt > 30).sum()),
        "inclinacao_max_pct": round(float(inclinacao.max()), 1),
        "tilt_max_graus": round(float(tilt.max()), 1),
        "piores": piores,
    }

    # Degrau entre superficies sobrepostas no eixo dos cruzamentos.
    perfis = json.loads((ROOT / "saida" / "perfis_viarios_auditoria.json").read_text(encoding="utf-8"))
    por_nome = {}
    for v in vias:
        por_nome.setdefault((v["nome"] or "").strip().lower(), []).append(v)
    cruzamentos = []
    for c in perfis["cruzamentos"]:
        nomes = [(c.get("via_a") or "").strip().lower(), (c.get("via_b") or "").strip().lower()]
        tipos = []
        for nome in nomes:
            opcoes = por_nome.get(nome, [])
            tipos.append(opcoes[0]["tipo"] if opcoes else None)
        if any(t in PED for t in tipos):
            continue
        x, y = c["xy"]
        zs = z_em_ponto_2d(p0, p1, p2, float(x), float(y))
        zs = zs[np.isfinite(zs)]
        if len(zs) < 2:
            continue
        delta = float(zs.max() - zs.min())
        cruzamentos.append({
            "xy": [round(float(x), 1), round(float(y), 1)],
            "via_a": c.get("via_a"), "via_b": c.get("via_b"),
            "tipos": tipos,
            "superficies": int(len(zs)),
            "degrau_m": round(delta, 3),
            "z_min": round(float(zs.min()), 2), "z_max": round(float(zs.max()), 2),
        })
    degraus = sorted([c["degrau_m"] for c in cruzamentos], reverse=True)
    cruz_resumo = {
        "cruzamentos_com_asfalto": len(cruzamentos),
        "degrau_max_m": round(degraus[0], 3) if degraus else 0.0,
        "degrau_p95_m": round(float(np.percentile(degraus, 95)), 3) if degraus else 0.0,
        "acima_2cm": sum(d > 0.02 for d in degraus),
        "acima_5cm": sum(d > 0.05 for d in degraus),
        "acima_10cm": sum(d > 0.10 for d in degraus),
        "piores": sorted(cruzamentos, key=lambda c: -c["degrau_m"])[:10],
    }

    # Rampa do campo de altura (detecta carocos e degraus na pista).
    H, grade = campo_altura(pos, tri, passo=1.0)
    dx_max, eixo, celula = rampas_do_campo(H)
    xmin, ymin, passo = grade
    lin, col = celula
    rampa = {
        "resolucao_m": passo,
        "celulas_com_asfalto": int(np.isfinite(H).sum()),
        "maior_salto_entre_celulas_m": round(float(dx_max), 3),
        "eixo": eixo,
        "xy_salto": [round(float(xmin + col * passo), 1), round(float(ymin + lin * passo), 1)],
        "vianal": nome_proximo(vias, xmin + col * passo, ymin + lin * passo),
    }

    # Estatistica do modulo da rampa (celulas com 2+ vizinhos validos).
    gx = np.full_like(H, np.nan)
    gy = np.full_like(H, np.nan)
    gx[:, 1:-1] = (H[:, 2:] - H[:, :-2]) / 2.0
    gy[1:-1, :] = (H[2:, :] - H[:-2, :]) / 2.0
    rampa_pct = np.hypot(gx, gy) * 100.0
    validos = np.isfinite(rampa_pct)
    rampa["rampa_p95_pct"] = round(float(np.percentile(rampa_pct[validos], 95)), 1)
    rampa["rampa_max_pct"] = round(float(np.nanmax(rampa_pct)), 1)

    alt = campo_terreno(js, binario)
    invasoes = []
    for camada in ("vias_calcadas", "vias_meio_fio", "vias_sarjetas"):
        try:
            invasoes.append(invasoes_no_asfalto(js, binario, p0, p1, p2, lo, hi, camada))
        except KeyError:
            pass
    rel = {
        "arquivo": str(GLB.relative_to(ROOT)),
        "asfalto": {
            "triangulos": int(len(tri)),
            "area_m2": round(float(area.sum()), 1),
            "folga_sobre_terreno": folga_terreno(pos, alt),
        },
        "ruas": inventario_vias(vias),
        "dobras": dobras,
        "cruzamentos": cruz_resumo,
        "rampas": rampa,
        "invasoes_no_asfalto": invasoes,
    }
    DESTINO.write_text(json.dumps(rel, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"Asfalto: {len(tri)} triangulos, {area.sum():.0f} m2 | folga terreno "
          f"min {rel['asfalto']['folga_sobre_terreno']['min_m']} m, "
          f"mediana {rel['asfalto']['folga_sobre_terreno']['mediana_m']} m, "
          f"max {rel['asfalto']['folga_sobre_terreno']['max_m']} m")
    print(f"Dobras: >15% {dobras['acima_15pct']} | >22% {dobras['acima_22pct']} | "
          f">25% {dobras['acima_25pct']} | >40% {dobras['acima_40pct']} | "
          f">60% {dobras['acima_60pct']} | max {dobras['inclinacao_max_pct']}%")
    print(f"Cruzamentos com asfalto: {len(cruzamentos)} | degrau max {cruz_resumo['degrau_max_m']} m | "
          f"p95 {cruz_resumo['degrau_p95_m']} m | >5 cm {cruz_resumo['acima_5cm']} | >10 cm {cruz_resumo['acima_10cm']}")
    print(f"Rampa: p95 {rampa['rampa_p95_pct']}% | max {rampa['rampa_max_pct']}% | "
          f"maior salto {rampa['maior_salto_entre_celulas_m']} m em {rampa['xy_salto']} ({rampa['vianal']['via']})")
    print("Piores triangulos:")
    for p in piores[:6]:
        print(f"  {p['inclinacao_pct']:6.1f}% tilt {p['tilt_graus']:5.1f}deg em {p['xy']} z={p['z']} {p['via']}")
    print("Saida:", DESTINO.relative_to(ROOT))


if __name__ == "__main__":
    main()
