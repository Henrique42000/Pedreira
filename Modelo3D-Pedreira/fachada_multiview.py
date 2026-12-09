#!/usr/bin/env python3
"""Aquisição multiview de uma fachada real pelo Street View.

O `baixar_texturas_sv.py` antigo pedia **uma** foto por casa e o que sobrava dela
era a cor mediana da parede. Para retificar textura e medir altura em metros é
preciso ver o mesmo plano de mais de um ponto: aqui a aresta de fachada sai do
footprint georreferenciado, os panos da rua em frente dela saem da Metadata API,
e os recortes (heading/pitch) são planejados para cobrir o retângulo da parede —
só então as imagens são baixadas.

O manifesto (`saida/fachadas/<id>/manifest.json`) grava a **pose do pano** (o
lat/lon devolvido pela Metadata, não o location pedido) com heading, pitch, fov e
tamanho. É isso que permite a `reconstruir_fachada.py` refazer a homografia
exatamente como foi planejada, dias depois e sem rede.

Uso:
    python fachada_multiview.py --procurar --rua "Rua Pardal"   # ordena candidates
    python fachada_multiview.py --casa <building_id>            # baixa 1 casa
    python fachada_multiview.py --casa <id> --apenas-plano      # planeja, custo zero
"""
import argparse
import json
import math
import os
import sys
import time
from pathlib import Path

import numpy as np
import requests
from scipy.interpolate import RegularGridInterpolator

if sys.stdout and hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from fachada_foto import (bearing_para, camera_de_vista, eixos_parede, homografia_parede_imagem,
                          latlon, mascara_cobertura, resolucao_local_pxl_por_metro, xy)

ROOT = Path(__file__).resolve().parent
SAIDA = ROOT / "saida"
SV_BASE = "https://maps.googleapis.com/maps/api/streetview"
META_BASE = SV_BASE + "/metadata"

FOV = 50.0                 # graus, horizontal (640x640 => o mesmo em vertical)
TAMANHO = (640, 640)       # quadrado: sem "menor lado" limitando o fov
PITCHS = (0.0, 9.0)        # 0 enquadra a base da parede, +9 pega platibanda de sobrado
DIST_MNIMA_PAREDE = 5.0    # m: mais perto que isso a vista fica rasante
DIST_MAXIMA_PAREDE = 22.0  # m: além disso o pano rende menos de 40 px/m
ABRACO_RUA = 16.0          # m: quanto da rua se varre em busca de panos
PASSO_RUA = 4.0            # m: espaçamento das sondagens de Metadata
GRADE_COBERTURA = (26, 16)
MIN_PX_POR_M = 14.0        # px/m ao longo da parede para a célula contar: a 14 px/m um
                           # pixel são 7 cm do plano, e abaixo disso a foto não mede, só
                           # ilustra. Uma parede comprida vista de raspão "cobre" 100% do
                           # retângulo com metros que nenhum canto consegue precisar.


# ── chave e HTTP ──────────────────────────────────────────────────────────────
def carregar_google_api_key():
    valor = os.getenv("GOOGLE_API_KEY", "").strip()
    if valor:
        return valor
    env = ROOT / ".env"
    if env.exists():
        for linha in env.read_text(encoding="utf-8").splitlines():
            if linha.strip().startswith("GOOGLE_API_KEY="):
                return linha.split("=", 1)[1].strip().strip('"').strip("'")
    raise RuntimeError("GOOGLE_API_KEY ausente (variável de ambiente ou .env).")


def sessao():
    """Session que aceita o CA do inspetor de SSL instalado na máquina.

    O `certifi` do venv não conhece a raiz do proxy de antivírus, e sem isto todo
    pedido morre em CERTIFICATE_VERIFY_FAILED. Usar a loja Windows continua
    rejeitando certificado inválido de verdade.
    """
    import ssl
    from requests.adapters import HTTPAdapter

    contexto = ssl.create_default_context()
    try:
        contexto.load_default_certs()
    except Exception:
        pass

    class Adapter(HTTPAdapter):
        def init_poolmanager(self, *args, **kwargs):
            kwargs["ssl_context"] = contexto
            return super().init_poolmanager(*args, **kwargs)

    s = requests.Session()
    s.mount("https://", Adapter())
    return s


class Custo:
    """Conta chamadas: o plano gratuito do Static Street View é 10 000/mês."""

    def __init__(self, limite=40):
        self.meta = 0
        self.img = 0
        self.erros = 0
        self.limite = limite

    def cheio(self):
        return (self.meta + self.img) >= self.limite

    def total(self):
        return self.meta + self.img


def metadata(s, key, lat, lon, custo):
    """Pano mais próximo de (lat,lon), ou None. A posição devolvida é a do pano."""
    custo.meta += 1
    try:
        r = s.get(META_BASE, params={"location": f"{lat:.7f},{lon:.7f}", "radius": 50,
                                     "key": key}, timeout=12)
        d = r.json()
    except Exception as e:
        custo.erros += 1
        raise RuntimeError(f"Metadata falhou ({type(e).__name__}) em {META_BASE.split('?')[0]}")
    if d.get("status") != "OK":
        return None
    return {"pano_id": d.get("pano_id"), "lat": float(d["location"]["lat"]),
            "lon": float(d["location"]["lng"]), "date": d.get("date")}


def baixar(s, key, vista, destino, custo):
    custo.img += 1
    params = {"size": f"{vista['tamanho'][0]}x{vista['tamanho'][1]}",
              "location": f"{vista['lat']:.7f},{vista['lon']:.7f}",
              "heading": round(vista["heading"], 1), "pitch": round(vista["pitch"], 1),
              "fov": vista["fov"], "key": key}
    try:
        r = s.get(SV_BASE, params=params, timeout=20)
    except Exception as e:
        custo.erros += 1
        raise RuntimeError(f"Image falhou ({type(e).__name__}) em {SV_BASE.split('?')[0]}")
    if r.status_code != 200 or not r.headers.get("content-type", "").startswith("image"):
        custo.erros += 1
        return False
    destino.write_bytes(r.content)
    return True


# ── dados do projeto ──────────────────────────────────────────────────────────
def relevo():
    """Interpolador de cota do terreno (grade 400x400 exportada do GLB)."""
    path = SAIDA / "relevo_base.json"
    if not path.exists():
        raise RuntimeError("saida/relevo_base.json ausente; rode exportar_relevo_editavel.py")
    d = json.load(open(path, encoding="utf-8"))
    g = d["grade"]
    z = np.asarray(d["cotas_m"], dtype=float).reshape(g["ny"], g["nx"])
    xs = g["x0"] + np.arange(g["nx"]) * g["dx"]
    ys = g["y0"] + np.arange(g["ny"]) * g["dy"]
    itp = RegularGridInterpolator((ys, xs), z, bounds_error=False, fill_value=None)
    return lambda ponto: float(itp([[ponto[1], ponto[0]]])[0])


def edificacoes():
    """Edificações do geojson, **ordenadas da mais perto do centro para fora**.

    A ordem do arquivo é a do Overture, arbitrária; sem cobertura de Street View
    na frente da casa não há o que baixar, e os panos do bairro concentram-se nas
    ruas por onde o carro passou — o núcleo é sempre o melhor ponto de partida.
    """
    for nome in ("overture_buildings_modelados.geojson", "overture_buildings.geojson"):
        path = SAIDA / nome
        if path.exists():
            feats = json.load(open(path, encoding="utf-8")).get("features", [])
            break
    else:
        raise RuntimeError("nenhum geojson de edificações em saida/")

    def raio(f):
        ring = anel(f)
        if len(ring) < 4:
            return 1e9
        p = np.asarray([xy(float(c[1]), float(c[0])) for c in ring], dtype=float)
        return float(np.linalg.norm(p.mean(axis=0)))

    feats.sort(key=raio)
    return feats


def anel(feature):
    geom = feature.get("geometry") or {}
    c = geom.get("coordinates") or []
    if geom.get("type") == "Polygon":
        return c[0] if c else []
    if geom.get("type") == "MultiPolygon":
        return max((p[0] for p in c if p), key=len, default=[])
    return []


def rua_segments():
    """Segmentos de via em metros locais, com o nome da via de cada segmento."""
    path = SAIDA / "osm_cache.json"
    if not path.exists():
        raise RuntimeError("saida/osm_cache.json ausente")
    segs, nomes = [], []
    for el in json.load(open(path, encoding="utf-8")):
        tags = el.get("tags", {}) or {}
        geo = el.get("geometry", [])
        if el.get("type") != "way" or "highway" not in tags or len(geo) < 2:
            continue
        line = np.asarray([xy(p["lat"], p["lon"]) for p in geo])
        for a, b in zip(line[:-1], line[1:]):
            if np.linalg.norm(b - a) > 0.25:
                segs.append((a[0], a[1], b[0], b[1]))
                nomes.append(tags.get("name", "") or "")
    if not segs:
        raise RuntimeError("nenhuma via no osm_cache.json")
    return np.asarray(segs, dtype=float), nomes


def mais_proxima(segs, ponto):
    """(distância, ponto da via, unitário da via) do segmento mais próximo."""
    p = np.asarray(ponto, dtype=float)[:2]
    a, b = segs[:, :2], segs[:, 2:4]
    v = b - a
    L2 = np.einsum("ij,ij->i", v, v)
    L2s = np.where(L2 > 0, L2, 1.0)
    t = np.clip(((p[0] - a[:, 0]) * v[:, 0] + (p[1] - a[:, 1]) * v[:, 1]) / L2s, 0.0, 1.0)
    q = a + v * t[:, None]
    d = np.linalg.norm(q - p, axis=1)
    k = int(np.argmin(d))
    u = v[k] / math.sqrt(L2[k]) if L2[k] > 0 else np.array([1.0, 0.0])
    return float(d[k]), q[k], u, k


def arestas(coords):
    """Arestas do anel (sem o ponto final repetido) com comprimento >= 1,6 m."""
    out = []
    for i in range(len(coords) - 2):
        a, b = coords[i], coords[i + 1]
        L = float(np.linalg.norm(b - a))
        if L >= 1.6:
            out.append((i, a, b, (a + b) / 2.0, L))
    return out


def escolher_aresta(coords, segs, nomes, rua=None, indice=None):
    """Aresta comprida, voltada para fora e de frente para a via (a pedida, se dada)."""
    centro = coords[:-1].mean(axis=0)
    candidatas = []
    for i, a, b, mid, L in arestas(coords):
        d, q, u, k = mais_proxima(segs, mid)
        para_fora = mid - centro
        n = np.linalg.norm(para_fora)
        if n < 1e-6:
            continue
        para_fora = para_fora / n
        rumo_ruas = q - mid
        nr = np.linalg.norm(rumo_ruas)
        if nr < 1e-6:
            continue
        abertura = float(np.dot(para_fora, rumo_ruas / nr))     # 1 = parede de frente para a rua
        nome = nomes[k]
        if d < 2.0 or d > 26.0 or abertura < 0.25:
            continue
        if rua and rua.lower() not in nome.lower():
            continue
        if indice is not None and i != indice:
            continue
        candidatas.append({"i": i, "a": a, "b": b, "mid": mid, "L": L, "rua": d,
                           "rua_nome": nome, "q": q, "u": u, "abertura": abertura})
    if not candidatas:
        return None
    candidatas.sort(key=lambda c: -(c["L"] * c["abertura"] - 0.02 * c["rua"]))
    return candidatas[0]


# ── panos e planejamento ──────────────────────────────────────────────────────
def pontos_de_sondagem(aresta):
    """Pontos na pista, em frente à parede, onde vale a pena perguntar por pano."""
    q, u = aresta["q"], aresta["u"]
    return [q + u * t for t in np.arange(-ABRACO_RUA, ABRACO_RUA + 0.01, PASSO_RUA)]


def panos_na_frente(s, key, aresta, custo, chao=None, fora=None):
    """Panos distintos encontrados na rua em frente à parede, por distância."""
    panos = {}
    for p in pontos_de_sondagem(aresta):
        if custo.cheio():
            break
        lat, lon = latlon(p[0], p[1])
        try:
            m = metadata(s, key, lat, lon, custo) if fora is None else None
        except RuntimeError:
            continue
        if m is None and fora is not None:
            m = fora(len(panos))
        if not m:
            time.sleep(0.1)
            continue
        c = xy(m["lat"], m["lon"])
        m["xy"] = c
        m["dist_aresta"] = float(np.linalg.norm(c - aresta["mid"]))
        m["z_chao"] = float(chao(c)) if chao is not None else 0.0
        panos.setdefault(m["pano_id"], m)
        time.sleep(0.1)
    return sorted(panos.values(), key=lambda m: m["dist_aresta"])


def vista_de(pano, heading, pitch, z_chao):
    return {"lat": pano["lat"], "lon": pano["lon"], "z_chao": z_chao, "heading": heading,
            "pitch": pitch, "fov": FOV, "tamanho": list(TAMANHO)}


def geometria_base_da_parede(aresta, chao, amostras=11):
    """Cota da base no canto `a` e o declive da rua ao longo da parede.

    A regra antiga (`max(terreno dos pontos do lote) - 0,12`, igual à do piloto) pega
    o topo do barranco no *fundo* do lote. Numa rua em rampa isso não é o pé da
    fachada que a foto vê: na Juriti mediu-se 31,34 m numa ponta e 34,47 m na outra,
    e a parede de 20,5 m sobe 3,13 m (15%). Aqui varre-se o terreno **sob a aresta**
    e ajusta-se uma reta z = z_a + s·u — com rampa de inclinação constante a fachada é
    um paralelogramo e o plano da parede continua sendo um plano exato, com `eu`
    inclinado em vez de horizontal.
    """
    A, B = np.asarray(aresta["a"], dtype=float), np.asarray(aresta["b"], dtype=float)
    uu = np.linspace(0.0, float(aresta["L"]), amostras)
    zz = np.array([float(chao(A + (B - A) * f)) for f in np.linspace(0.0, 1.0, amostras)])
    ok = np.isfinite(zz)
    if ok.sum() < 3:
        return float(np.max([chao(A), chao(B)])) - 0.12, 0.0
    s, z_a = np.polyfit(uu[ok], zz[ok], 1)
    return float(z_a) - 0.12, float(s)


def cota_base_da_parede(coords, aresta, chao):
    """Compatível com a assinatura antiga: só a cota no canto `a`, sem o declive."""
    return geometria_base_da_parede(aresta, chao)[0]


def planejar_vistas(aresta, panos, chao, altura_parede, grade=GRADE_COBERTURA, max_vistas=12,
                   z_base=None, min_vistas=2, declive=0.0):
    """Seleção gulosa pela área métrica inédita de cada recorte.

    Só entra uma vista se a **linha da base** (v_m = 0) cair no quadro: sem a base
    não há amarra de escala, e uma foto só do topo da parede não mede altura.

    Conta como coberta só a célula onde a foto resolve a parede a `MIN_PX_POR_M` ou
    mais. Uma parede de 20 m vista ao longo da rua cabe inteira no quadro e a
    cobertura daria 100%, mas no fundo são 4 px/m: o canto retroprojetado cai a 8 m
    do lugar e o ajuste persegue o fantasma. Quando nenhum recorte chega ao mínimo —
    rua estreita, parede longa — a gulosa volta a usar a cobertura crua e marca
    `incidenca: "raspao"` na vista, para o laudo saber que a culpa é da geometria da
    rua, não da foto.

    `min_vistas` é o piso de redundância, não o de cobertura: uma parede comprida
    vista de raspão cabe inteira num único recorte de 50° e a gulosa pararia ali,
    deixando a reconstrução sem segunda visão — sem parallaxe não há fusão nem
    verificação. Além do piso, a segunda vista tem de vir de outro pano.

    Devolve (vistas, parede, cobertura).
    """
    if z_base is None:
        z_base = float(chao(aresta["mid"])) + 0.02
    parede = eixos_parede(aresta["a"], aresta["b"], z_base, z_base + altura_parede,
                          declive=declive)
    if parede is None:
        return [], None, 0.0
    A, eu, ev, largura, altura = parede
    A2, eu2 = A[:2], eu[:2]                     # o plano é 3D; a planta é 2D
    candidatas = []
    for pano in panos:
        c = pano["xy"]
        d = float(np.linalg.norm(c - (A2 + eu2 * (largura / 2.0))))
        if d < DIST_MNIMA_PAREDE or d > DIST_MAXIMA_PAREDE:
            continue
        for frac in (0.12, 0.30, 0.50, 0.70, 0.88):
            alvo = A2 + eu2 * (frac * largura)
            hdg = bearing_para(c, alvo)
            for pitch in PITCHS:
                cam = camera_de_vista(vista_de(pano, hdg, pitch, float(chao(c))))
                H = homografia_parede_imagem(cam, parede)
                crua, us, vs = mascara_cobertura(cam, H, parede, grade=grade, margem=8.0)
                base, _, _ = mascara_cobertura(cam, H, parede, grade=(grade[0], 3), margem=8.0)
                if not base[0].any():                       # v_m = 0 fora do quadro
                    continue
                UU, VV = np.meshgrid(us, vs)
                px_m = np.asarray(resolucao_local_pxl_por_metro(H, UU.ravel(), VV.ravel()),
                                  dtype=float).reshape(UU.shape)
                candidatas.append({"pano": pano, "heading": hdg, "pitch": pitch,
                                   "z_chao": float(chao(c)), "crua": crua,
                                   "usavel": crua & (px_m >= MIN_PX_POR_M),
                                   "px_medio": float(np.median(px_m[crua])) if crua.any()
                                   else 0.0, "dist": d, "frac": frac})
    cobertas = np.zeros((grade[1], grade[0]), dtype=bool)   # mascara_cobertura devolve (v, u)
    vistas = []
    # a máscara que a gulosa soma: a mensurável, menos quando a rua não dá nenhuma
    n_crua = max((int(c["crua"].sum()) for c in candidatas), default=0)
    n_usavel = max((int(c["usavel"].sum()) for c in candidatas), default=0)
    raspao = n_usavel < 0.25 * max(n_crua, 1)
    chave = "crua" if raspao else "usavel"
    candidatas = [c for c in candidatas if int(c[chave].sum()) >= 0.10 * grade[0] * grade[1]]
    restantes = sorted(candidatas, key=lambda c: -int(c[chave].sum()))
    while restantes and len(vistas) < max_vistas:
        melhor = max(restantes, key=lambda c: int((c[chave] & ~cobertas).sum()))
        ganho = int((melhor[chave] & ~cobertas).sum())
        restantes.remove(melhor)
        de_outro_pano = melhor["pano"]["pano_id"] not in {v["pano"]["pano_id"] for v in vistas}
        if ganho <= 0 and not (len(vistas) < min_vistas and de_outro_pano):
            continue                          # já não agrega área nem cumpre o piso
        cobertas |= melhor[chave]
        vistas.append({"pano": melhor["pano"], "heading": melhor["heading"],
                       "pitch": melhor["pitch"], "z_chao": melhor["z_chao"],
                       "dist": melhor["dist"], "frac": melhor["frac"],
                       "px_por_metro": round(melhor["px_medio"], 1),
                       "incidenca": "raspao" if raspao else "medivel",
                       "cobertura_acumulada": float(cobertas.mean())})
        if cobertas.mean() >= 0.90 and len(vistas) >= min_vistas:
            break
    return vistas, parede, float(cobertas.mean())


# ── por casa ──────────────────────────────────────────────────────────────────
def altura_suposta(feature):
    props = feature.get("properties") or {}
    try:
        h = float(props["height"]) if props.get("height") else None
    except (TypeError, ValueError, KeyError):
        h = None
    if h:
        return max(2.6, h)
    try:
        n = float(props.get("levels") or props.get("building:levels") or 1)
    except (TypeError, ValueError):
        n = 1.0
    return max(2.8, n * 3.2)


def processo_casa(s, key, feature, chao, segs, nomes, custo, rua=None, aresta_i=None,
                  baixar_imagens=True, verbose=True, panos_fora=None):
    props = feature.get("properties") or {}
    bid = str(props.get("source_id", feature.get("id", "")))
    ring = anel(feature)
    if len(ring) < 4:
        return {"id": bid, "erro": "anel do footprint insuficiente"}
    coords = np.asarray([xy(float(p[1]), float(p[0])) for p in ring], dtype=float)
    aresta = escolher_aresta(coords, segs, nomes, rua=rua, indice=aresta_i)
    if aresta is None:
        return {"id": bid, "erro": "nenhuma aresta de fachada voltada para a rua"}
    panos = panos_fora if panos_fora is not None else panos_na_frente(s, key, aresta, custo, chao)
    if len(panos) < 2:
        return {"id": bid, "erro": f"{len(panos)} pano(s) na rua — multiview inviável",
                "aresta": aresta}
    h_parede = altura_suposta(feature)
    z_base, declive = geometria_base_da_parede(aresta, chao)
    vistas, parede, cobertura = planejar_vistas(aresta, panos, chao, h_parede, z_base=z_base,
                                                declive=declive)
    if parede is None:
        return {"id": bid, "erro": "aresta curta demais para dar escala"}
    registro = {
        "building_id": bid,
        "rua": aresta["rua_nome"],
        "distancia_aresta_ao_eixo_da_rua_m": round(aresta["rua"], 2),
        "aresta_indice": aresta["i"],
        "aresta_local_m": [[round(float(aresta["a"][0]), 3), round(float(aresta["a"][1]), 3)],
                           [round(float(aresta["b"][0]), 3), round(float(aresta["b"][1]), 3)]],
        "aresta_latlon": [[round(float(v), 7) for v in latlon(*aresta["a"])],
                          [round(float(v), 7) for v in latlon(*aresta["b"])]],
        "comprimento_aresta_m": round(float(aresta["L"]), 3),
        "altura_parede_suposta_m": round(float(h_parede), 3),
        "cota_base_m": round(float(parede[0][2]), 3),
        "declive_parede": round(float(declive), 4),
        "declive_graus": round(math.degrees(math.atan(declive)), 2),
        "largura_sobre_o_declive_m": round(float(parede[3]), 3),
        "fov_graus": FOV, "tamanho_px": list(TAMANHO),
        "panos": [{"pano_id": p["pano_id"], "lat": p["lat"], "lon": p["lon"],
                   "date": p.get("date"), "dist_aresta_m": round(p["dist_aresta"], 2)}
                  for p in panos],
        "cobertura_planejada": round(cobertura, 4),
        "min_px_por_metro": MIN_PX_POR_M,
        "vistas": [],
    }
    pasta = SAIDA / "fachadas" / bid
    pasta.mkdir(parents=True, exist_ok=True)
    for k, v in enumerate(vistas):
        nome = f"v{k:02d}_{v['pano']['pano_id'][:8]}_{v['heading']:.0f}h_{v['pitch']:.0f}p.jpg"
        vista = dict(vista_de(v["pano"], v["heading"], v["pitch"], v["z_chao"]))
        vista.update({"arquivo": f"saida/fachadas/{bid}/{nome}", "pano_id": v["pano"]["pano_id"],
                      "z_chao": round(v["z_chao"], 3), "heading": round(v["heading"], 2),
                      "pitch": round(v["pitch"], 2), "tamanho": list(TAMANHO),
                      "dist_parede_m": round(v["dist"], 2), "frac_alvo": v["frac"],
                      "px_por_metro": v.get("px_por_metro"),
                      "incidenca": v.get("incidenca"),
                      "cobertura_acumulada": round(v["cobertura_acumulada"], 4)})
        if (pasta / nome).exists():
            # replanejar não paga de novo: a vista que já está em disco é dada como baixada
            vista.update({"baixada": True, "motivo": "já estava em disco",
                          "bytes": (pasta / nome).stat().st_size})
        elif not baixar_imagens:
            vista.update({"baixada": False, "motivo": "--apenas-plano"})
        elif custo.cheio():
            vista.update({"baixada": False, "motivo": "limite de pedidos atingido"})
        else:
            try:
                ok = baixar(s, key, vista, pasta / nome, custo)
            except RuntimeError as e:
                ok, vista["motivo"] = False, str(e)
            time.sleep(0.2)
            vista["baixada"] = bool(ok)
        registro["vistas"].append(vista)
    registro["custo"] = {"metadata": custo.meta, "imagens": sum(1 for v in registro["vistas"]
                                                                if v.get("baixada")),
                         "falhas": custo.erros, "limite": custo.limite}
    json.dump(registro, open(pasta / "manifest.json", "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    if verbose:
        inc = registro["vistas"][0].get("incidenca") or "-"
        pxm = registro["vistas"][0].get("px_por_metro") or 0
        print(f"  {bid[:12]}  aresta {aresta['L']:.1f} m  {(aresta['rua_nome'] or '?')[:22]:22s}"
              f" panos {len(panos):2d}  vistas {len(registro['vistas']):2d}  "
              f"cobertura {cobertura*100:3.0f}%  {pxm:.0f} px/m {inc}  pedidos {custo.total()}")
    return registro


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--casa", help="source_id (ou prefixo) da edificação")
    ap.add_argument("--rua", help='filtrar por nome de rua, ex. "Rua Pardal"')
    ap.add_argument("--aresta", type=int, default=None, help="índice da aresta do footprint")
    ap.add_argument("--top", type=int, default=1, help="baixar as N primeiras da lista")
    ap.add_argument("--procurar", action="store_true", help="só ordena candidates (Metadata)")
    ap.add_argument("--apenas-plano", action="store_true", help="manifesto sem imagens")
    ap.add_argument("--limite-pedidos", type=int, default=40,
                    help="teto de chamadas do Google nesta execução (padrão 40)")
    a = ap.parse_args()

    feats = edificacoes()
    if a.casa:
        feats = [f for f in feats
                 if str((f.get("properties") or {}).get("source_id", f.get("id", ""))).startswith(a.casa)]
    if a.rua:
        feats = [f for f in feats
                 if a.rua.lower() in str((f.get("properties") or {}).get("addr:street", "")).lower()]
    if not feats:
        sys.exit("[ERRO] nenhuma edificação bate com o filtro.")
    chao = relevo()
    segs, nomes = rua_segments()
    s = sessao()
    try:
        key = carregar_google_api_key()
    except RuntimeError as e:
        sys.exit(f"[ERRO] {e}")            # sem chave não há como descobrir panos
    custo = Custo(a.limite_pedidos)

    if a.procurar:
        print(f"[*] planejando {len(feats)} edificações (só Metadata, sem imagem):")
        resultado = []
        for f in feats:
            if custo.cheio():
                break
            props = f.get("properties") or {}
            bid = str(props.get("source_id", f.get("id", "")))
            ring = anel(f)
            if len(ring) < 4:
                continue
            coords = np.asarray([xy(float(p[1]), float(p[0])) for p in ring], dtype=float)
            aresta = escolher_aresta(coords, segs, nomes, rua=a.rua, indice=a.aresta)
            if aresta is None:
                continue
            panos = panos_na_frente(s, key, aresta, custo, chao)
            if len(panos) < 2:
                continue
            z_base, declive = geometria_base_da_parede(aresta, chao)
            vistas, _, cov = planejar_vistas(aresta, panos, chao, altura_suposta(f),
                                             z_base=z_base, declive=declive)
            resultado.append({"id": bid, "rua": aresta["rua_nome"], "L": aresta["L"],
                              "panos": len(panos), "vistas": len(vistas), "cobertura": cov,
                              "declive": declive,
                              "px_m": float(np.median([v.get("px_por_metro") or 0.0
                                                       for v in vistas])) if vistas else 0.0})
        resultado.sort(key=lambda r: -(r["L"] * r["cobertura"]))
        for r in resultado[:12]:
            print(f"  {r['id'][:12]}  aresta {r['L']:5.1f} m  panos {r['panos']:2d}  "
                  f"vistas {r['vistas']:2d}  cobertura {r['cobertura']*100:3.0f}%  "
                  f"declive {r['declive']:+.3f}  "
                  f"{(r['px_m'] or 0):5.0f} px/m  {r['rua'][:24]}")
        print(f"[i] pedidos: metadata {custo.meta} · imagens {custo.img} · falhas {custo.erros}")
        return

    n = 0
    for f in feats:
        if custo.cheio():
            print(f"[!] limite de {a.limite_pedidos} pedidos atingido; parei.")
            break
        processo_casa(s, key, f, chao, segs, nomes, custo, rua=a.rua, aresta_i=a.aresta,
                      baixar_imagens=not a.apenas_plano)
        n += 1
        if a.top and n >= a.top:
            break
    print(f"[i] pedidos: metadata {custo.meta} · imagens {custo.img} · falhas {custo.erros} "
          f"(plano gratuito: 10 000/mês)")


if __name__ == "__main__":
    main()
