#!/usr/bin/env python3
"""Reconstrói a fachada de uma casa a partir das fotos Street View do manifesto.

Entra o que `fachada_multiview.py` deixou em `saida/fachadas/<id>/` (imagens +
pose de cada vista + aresta georreferenciada) e saem três coisas **medidas**, não
supostas:

1. **pose calibrada** — a altura da câmera sobre o piso e a cota real da base da
   parede. O canto da fachada tem `u` conhecido de graça porque o footprint é
   georreferenciado: é a única régua que existe fora do modelo. Mas a foto de um
   **plano** só fixa a geometria relativa — `b = z_cam - z_base` por pano e a altura
   `h` da parede; o nível absoluto das duas coisas não é observável na imagem e vem
   dos priors (relevo modelado no pé da parede, altura fixa da câmera no carro do
   Street View). O laudo grava `camera_sobre_a_base_m`, que é o número medido.
2. **textura retificada** — as vistas fundidas no plano da parede, em pixels por
   metro reais, sem emenda de perspectiva. `fachada.png` é o recorte exato
   base→platibanda, pronto para ir na malha.
3. **altura medida da parede** — duas medições independentes, a linha do topo menos a
   linha da base no plano retificado e os cantos do topo no ajuste de pose; têm de
   bater dentro de 30 cm ou o laudo reprova. É o número que substitui o
   `wall_h = 3,8` que o gerador chuta.

A detecção trabalha no referencial da parede: a homografia dá, em cada ponto, as
direções locais û (ao longo da parede) e v̂ (para cima), então a quina do canto é
vertical e a linha do chão é horizontal *no frame métrico* — o filtro casado em
cruz fica insensível à perspectiva e ao roll da câmera.

Uso:
    python reconstruir_fachada.py --casa <building_id>
    python reconstruir_fachada.py --todas
"""
import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

if sys.stdout and hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from fachada_foto import (ALTURA_CAMERA_PADRAO, camera_de_vista, eixos_parede,
                          homografia_parede_imagem, parede_para_pixel, pixel_parede_para,
                          retificar_multiview, resolucao_local_pxl_por_metro,
                          _amostrar_bilinear)

ROOT = Path(__file__).resolve().parent
FACHADAS = ROOT / "saida" / "fachadas"

BUSCA_PX = 26          # raio em torno do canto previsto onde o detector procura
BRACO_PX = 16          # comprimento de cada braço da cruz do filtro casado
NIDEZ_MINIMA = 7.0     # |gradiente| médio (0..255) nos braços para aceitar o canto
FOLGA_TOPO_M = 1.6     # sobra do canvas acima da altura suposta, para achar a platibanda
FOLGA_BASE_M = 0.6     # sobra do canvas abaixo da base: sem ela o degradê da linha do
                       # chão metade fora do quadro e o pico do filtro escorrega para a
                       # primeira fiada, dando uma base "errada" de ~0,4 m
RECUO_QUINA_M = 0.35   # distância abaixo do canto de topo onde a quina vertical se mede
                       # (a cornija tem o mesmo tom dos dois lados)
SIGMA_OBS_M = 0.02     # precisão de um canto, em metros do plano, quando não se sabe px/m
SIGMA_OBS_PX = 1.5     # precisão de um canto em pixels; convertida em metros pelo px/m local
SIGMA_B_M = 0.60       # o que se sabe de z_cam - z_base: a câmera vai no carro a 2,45 m do
                       # asfalto, mas o pé da parede pode estar um terraço acima ou abaixo
SIGMA_COTA_BASE_M = 0.40       # erro típico do relevo modelado no pé da parede
SIGMA_ALTURA_PAREDE_M = 1.50   # prior fraco na altura, só para não escapulir sem topo
SIGMA_DECLIVE = 0.06           # dz/dx da rua: o relevo modelado acerta a ordem de grandeza
                               # (na Juriti deu 0,156 para uma ladeira de 8,9°), mas o pé da
                               # parede segue o passeio, não a calha, e isso mexe alguns %
SIGMA_TOPO_DECLIVE = 0.10      # dz/dx da linha do topo *relativo à base*: prior em zero
                               # (platibanda seguindo a rua), mas um parapeito de nível na
                               # mesma ladeira vale -0,154 por metro e o ajuste é que decide
MAX_CORRIDA_M = 0.60   # canto cujo pixel retroprojetado cai a mais que isto do metro
                       # previsto não é o canto: é a sombra, a quina do vizinho, o vidraço
AMOSTRAS_LINHA = (0.12, 0.28, 0.44, 0.60, 0.76, 0.90)
                       # frações da largura onde se procura a linha do chão e a da
                       # platibanda; 6 amostras por linha, 12 por foto
MIN_PX_POR_M_LINHA = 14.0  # abaixo disto a linha âncora é ilustração, não medida


# ── imagem ────────────────────────────────────────────────────────────────────
def luminancia(M):
    M = np.asarray(M, dtype=float)
    if M.ndim == 3:
        return M[..., 0] * 0.299 + M[..., 1] * 0.587 + M[..., 2] * 0.114
    return M


def gradientes(Y):
    """Diferenças centrais — bastam e são mais estáveis que Sobel 3x3 na borda do quadro."""
    gx = np.zeros_like(Y)
    gy = np.zeros_like(Y)
    gx[:, 1:-1] = (Y[:, 2:] - Y[:, :-2]) * 0.5
    gy[1:-1, :] = (Y[2:, :] - Y[:-2, :]) * 0.5
    return gx, gy


def _colher(arr, xs, ys):
    h, w = arr.shape
    xi, yi = np.round(xs).astype(int), np.round(ys).astype(int)
    ok = (xi >= 0) & (xi < w) & (yi >= 0) & (yi < h)
    out = np.zeros(xs.shape, dtype=float)
    out[ok] = arr[yi[ok], xi[ok]]
    return out, ok


def directions_locais(H, u_m, v_m, eps=0.05):
    """û e v̂: unitários em espaço de pixel nas direções métricas da parede."""
    p0 = parede_para_pixel(H, [u_m], [v_m])
    pu = parede_para_pixel(H, [u_m + eps], [v_m])
    pv = parede_para_pixel(H, [u_m], [v_m + eps])
    if not (p0[2][0] and pu[2][0] and pv[2][0]):
        return None, None
    du = np.array([float(pu[0][0] - p0[0][0]), float(pu[1][0] - p0[1][0])])
    dv = np.array([float(pv[0][0] - p0[0][0]), float(pv[1][0] - p0[1][0])])
    nu, nv = np.linalg.norm(du), np.linalg.norm(dv)
    if nu < 1e-6 or nv < 1e-6:
        return None, None
    return du / nu, dv / nv


def detectar_canto(gx, gy, x_prev, y_prev, uh, vh, sinal_u=1.0, sinal_v=1.0,
                   braco=BRACO_PX, busca=BUSCA_PX, recuo=0):
    """Refina a posição do canto da parede com um filtro casado em cruz.

    O braço que corre ao longo de v̂ mede o gradiente em û (a quina vertical do
    canto); o que corre ao longo de û mede o gradiente em v̂ (a linha da base ou da
    platibanda). `sinal_u`/`sinal_v` dizem para que lado o parede existe a partir
    do canto, então o mesmo código serve aos quatro cantos do retângulo.

    `recuo` desloca o braço vertical para longe do canto, em pixels. No canto de
    topo é preciso: na faixa da própria cornija os dois lados da quina têm o mesmo
    tom (a moldura continua a parede), então sem recuo o filtro trava na quina *da
    cornija* — que é 0,15 m mais larga que a parede e 0,25 m mais baixa que a linha
    do céu — em vez da quina da parede.
    """
    h, w = gx.shape
    if not (0 <= x_prev < w and 0 <= y_prev < h):
        return None
    d = np.arange(-busca, busca + 1, dtype=float)
    DX, DY = np.meshgrid(d, d)
    xs, ys = x_prev + DX, y_prev + DY
    score = np.zeros_like(DX)
    n = 0
    for k in range(1, braco + 1):
        kk = k + recuo
        v, ok = _colher(gx * uh[0] + gy * uh[1], xs + kk * sinal_v * vh[0],
                       ys + kk * sinal_v * vh[1])
        score += np.where(ok, np.abs(v), 0.0)
        v, ok = _colher(gx * vh[0] + gy * vh[1], xs + k * sinal_u * uh[0], ys + k * sinal_u * uh[1])
        score += np.where(ok, np.abs(v), 0.0)
        n += 2
    score /= max(n, 1)
    j, i = np.unravel_index(int(np.argmax(score)), score.shape)
    nitidez = float(score[j, i])
    if nitidez < NIDEZ_MINIMA:
        return None
    dx, dy = float(d[i]), float(d[j])
    if 0 < i < len(d) - 1:                              # sub-pixel por parábola
        a, b, c = score[j, i - 1], score[j, i], score[j, i + 1]
        den = a - 2 * b + c
        if abs(den) > 1e-9:
            dx += float(np.clip(0.5 * (a - c) / den, -0.5, 0.5))
    if 0 < j < len(d) - 1:
        a, b, c = score[j - 1, i], score[j, i], score[j + 1, i]
        den = a - 2 * b + c
        if abs(den) > 1e-9:
            dy += float(np.clip(0.5 * (a - c) / den, -0.5, 0.5))
    return {"u_px": float(x_prev + dx), "v_px": float(y_prev + dy), "nitidez": nitidez,
            "desvio_px": math.hypot(dx, dy)}


def detectar_linha(gx, gy, x_prev, y_prev, uh, vh, braco=BRACO_PX, busca=BUSCA_PX):
    """Posição sub-pixel da **linha horizontal** do plano que passa em (x_prev, y_prev).

    É o grampo das casas geminadas: a parede encosta na do vizinho, não existe quina
    nem empena para ancorar o canto, mas a linha do chão e a da platibanda correm
    visíveis de um lado ao outro. O filtro casado aqui é só o braço ao longo de û,
    somado **com sinal** — numa linha reta de verdade todas as amostras vêem o mesmo
    degrau, o que descarta o ruído e as fiadas que o detector em cruz aceitaria.

    O retorno é o deslocamento em v̂ (`desvio_px`): ao longo da linha a abscissa é
    livre, o que se mede é a ordenada.
    """
    h, w = gx.shape
    if not (0 <= x_prev < w and 0 <= y_prev < h):
        return None
    ts = np.arange(-busca, busca + 1, dtype=float)
    ks = np.arange(-braco, braco + 1, dtype=float)
    T, K = np.meshgrid(ts, ks, indexing="ij")
    xs = x_prev + T * vh[0] + K * uh[0]
    ys = y_prev + T * vh[1] + K * uh[1]
    val, ok = _colher(gx * vh[0] + gy * vh[1], xs, ys)
    soma = np.where(ok, val, 0.0).sum(axis=1)
    qtd = ok.sum(axis=1)
    score = np.where(qtd >= max(4, int(0.5 * ks.size)),
                     np.abs(soma / np.maximum(qtd, 1)), 0.0)
    i = int(np.argmax(score))
    nitidez = float(score[i])
    if nitidez < NIDEZ_MINIMA or i in (0, len(ts) - 1):     # grudou na beira da busca
        return None
    t = float(ts[i])
    if 0 < i < len(ts) - 1:                                 # sub-pixel por parábola
        a, b, c = score[i - 1], score[i], score[i + 1]
        den = a - 2 * b + c
        if abs(den) > 1e-9:
            t += float(np.clip(0.5 * (a - c) / den, -0.5, 0.5))
    return {"u_px": float(x_prev + t * vh[0]), "v_px": float(y_prev + t * vh[1]),
            "nitidez": nitidez, "desvio_px": abs(t)}


def _eh_topo(tipo):
    return tipo in ("topo", "linha_topo")


def cantos_da_parede(imagem, H, parede, largura, altura_suposta, incluir_topo=True,
                     amostras_linha=AMOSTRAS_LINHA, topo_declive=0.0):
    """Observações (u_m, v_m, u_px, v_px, tipo) do que a foto realmente mostra.

    Dois tipos de grampo. O **canto** (`base`, `topo`) conhece a abscissa pelo
    footprint georreferenciado e a ordenada da base é 0 — é o que dá escala e nível
    relativo quando a empena existe. A **linha** (`linha_base`, `linha_topo`) não
    conhece a abscissa nenhuma: é um ponto da linha do chão ou da platibanda, com a
    ordenada conhecida (0 e `h`) e a abscissa livre, e serve justamente à casa
    geminada, que tem as duas quinas encostadas na parede do vizinho e nenhum canto
    para detectar. A do topo usa a altura da parede, que é o que se mede — por isso
    vai para `resolver_pose` como `h` incógnita compartilhada, nunca como o chute do
    gerador travado.
    """
    gx, gy = gradientes(luminancia(imagem))
    alvos = [(0.0, 0.0, +1.0, +1.0, "base"), (largura, 0.0, -1.0, +1.0, "base")]
    if incluir_topo:
        alvos += [(0.0, altura_suposta, +1.0, -1.0, "topo"),
                  (largura, altura_suposta, -1.0, -1.0, "topo")]
    for f in amostras_linha:
        alvos.append((f * largura, 0.0, +1.0, +1.0, "linha_base"))
        if incluir_topo:
            alvos.append((f * largura, altura_suposta, +1.0, -1.0, "linha_topo"))
    obs = []
    for (u_m, v_m, su, sv, tipo) in alvos:
        uh, vh = directions_locais(H, u_m, v_m)
        if uh is None:
            continue
        x, y, ok = parede_para_pixel(H, [u_m], [v_m])
        if not ok[0]:
            continue
        px_m = float(np.ravel(resolucao_local_pxl_por_metro(H, u_m, v_m))[0])
        recuo = 0
        if tipo in ("topo", "linha_topo"):       # a quina se mede abaixo da cornija
            if np.isfinite(px_m):
                recuo = int(round(min(RECUO_QUINA_M, 0.4 * altura_suposta) * px_m))
        if tipo.startswith("linha"):
            if not (np.isfinite(px_m) and px_m >= MIN_PX_POR_M_LINHA):
                continue                         # linha a 4 px/m não é medida, é ilustração
            r = detectar_linha(gx, gy, float(x[0]), float(y[0]), uh, vh)
        else:
            r = detectar_canto(gx, gy, float(x[0]), float(y[0]), uh, vh, sinal_u=su,
                               sinal_v=sv, recuo=recuo)
        if r is None:
            continue
        # o canto só vale se o pixel detectado retroprojetar no metro previsto; sem esta
        # peia um vidraço a 21 px virou observação a 8,7 m do canto, e o ajuste foi atrás
        u2, v2, ok2 = pixel_parede_para(H, [r["u_px"]], [r["v_px"]])
        corrida = None
        if ok2[0]:
            if tipo.startswith("linha"):
                # a abscissa de uma linha é livre: cobra-se que o ponto caia no vão da
                # parede; a ordenada não precisa de peia, o detector já busca só
                # BUSCA_PX pixels em v̂
                corrida = 0.0 if 0.02 * largura <= float(u2[0]) <= 0.98 * largura else 9.9
            else:
                corrida = abs(float(u2[0]) - u_m)
                if tipo == "base":               # a ordenada da base é conhecida (v=0)
                    corrida = max(corrida, abs(float(v2[0])))
        if corrida is not None and corrida > MAX_CORRIDA_M:
            continue
        obs.append({"tipo": tipo, "u_m": u_m, "v_m": v_m, "u_px": r["u_px"], "v_px": r["v_px"],
                    "nitidez": r["nitidez"], "desvio_px": r["desvio_px"],
                    "du_livre": tipo.startswith("linha"),
                    "px_metro": px_m if np.isfinite(px_m) else None,
                    "corrida_m": None if corrida is None else round(corrida, 4)})
    return obs


# ── calibração da pose ────────────────────────────────────────────────────────
B_VARREDURA = (0.60, 6.00, 0.15)   # b = z_cam - z_base varrido de 15 cm, os mesmos limites
                                   # do ajuste: a câmera vai no carro, o pé da parede não
SIGMA_ALINHAMENTO_M = 0.25         # o lock só conta como "a linha do chão" se estiver a
SIGMA_ALINHAMENTO_PX = 9.0         # esta distância do previsto — em metros ou pixels, o que
                                   # for mais folgado: a 15 px/m 25 cm são 4 px, e o detector
                                   # nunca acha a linha com 4 px de janela útil


def alinhar_base(vistas, A, B, z_base, altura_parede, declive=0.0, amostras=AMOSTRAS_LINHA,
                 px_min=MIN_PX_POR_M_LINHA, grade=B_VARREDURA):
    """Pré-alinhamento vertical: o `b = z_cam − z_base` de cada pano que faz a linha do
    chão aparecer onde o plano diz que ela está.

    Sem isto a pipeline não arranca na rua. `z_chao` do manifesto é o relevo **do
    projeto**, interpolado da grade exportada do GLB, e a cota da base vem do mesmo
    relevo: numa ladeira os dois erros se somam, e o resultado medido aqui foi de mais
    de um metro. A 25 px/m isso é o dobro da janela de busca do detector — ele não vê a
    linha, devolve zero âncoras de base, e `resolver_pose` fica sem nada que o segure.
    Então `b` deixa de ser um chute do relevo e vira hipótese varrida: para cada valor
    corre-se a linha do chão e soma-se a nitidez dos locks que caem perto do previsto;
    o pico é a medida. É correlação, não triangulação — refine o `resolver_pose`.
    """
    parede = eixos_parede(A, B, z_base, z_base + altura_parede, declive=declive)
    largura = parede[3]
    out = {}
    for k, v in enumerate(vistas):
        gx, gy = gradientes(luminancia(v["imagem"]))
        pid = v.get("pano_id") or f"v{k}"
        melhor = None
        for b in np.arange(grade[0], grade[1] + 1e-9, grade[2]):
            cam = camera_de_vista(v, altura_camera=float(b) + z_base - float(v["z_chao"]))
            H = homografia_parede_imagem(cam, parede)
            nitidos, vistos = [], 0
            for f in amostras:
                u_m = f * largura
                uh, vh = directions_locais(H, u_m, 0.0)
                if uh is None:
                    continue
                px_m = float(np.ravel(resolucao_local_pxl_por_metro(H, u_m, 0.0))[0])
                x, y, ok = parede_para_pixel(H, [u_m], [0.0])
                if not (ok[0] and np.isfinite(px_m) and px_m >= px_min
                        and cam.esta_no_quadro(float(x[0]), float(y[0]), margem=4.0)):
                    continue
                r = detectar_linha(gx, gy, float(x[0]), float(y[0]), uh, vh)
                if r is None:
                    continue
                vistos += 1
                if r["desvio_px"] <= max(SIGMA_ALINHAMENTO_PX, SIGMA_ALINHAMENTO_M * px_m):
                    nitidos.append(r["nitidez"])
            # vence o b que põe a *maioria* das amostras sobre uma linha nítida, e não o
            # que acha a linha mais nítida de todas: um lock numa soleira brilhante vale
            # mais em média que seis locks numa fiada, e são os seis que dizem onde é o
            # chão. Com parede texturizada a busca é periódica (fiada a cada 30 cm dá
            # picos em b e b±0,30) — por isso isto é pré-alinhamento, não medida.
            if vistos and len(nitidos) >= max(2, int(np.ceil(0.5 * vistos))):
                score = float(np.mean(nitidos))
                if melhor is None or (len(nitidos), score) > (melhor["n"], melhor["nitidez"]):
                    melhor = {"b_m": round(float(b), 3), "nitidez": round(score, 1),
                              "n": len(nitidos), "linhas_na_parede": vistos}
        out[pid] = melhor
    return out


def resolver_pose(vistas, observacoes, A, B, z_base0, altura_inicial, resolver_altura=False,
                  declive=0.0, b_prior=None, resolver_declive=False, topo_inicial=0.0):
    """Mínimos quadrados: `b = z_cam − z_base` por pano (+ a altura da parede).

    O que uma foto de uma **parede plana** determina é só a geometria relativa: o
    pixel de um ponto do plano não muda se a câmera e a parede subirem juntas. As
    grandezas observáveis são `b = z_cam − z_base` (por pano) e `h` (a altura da
    parede); o nível absoluto delas não. Por isso `b` é a incógnita, e não a altura
    da câmera sobre o relevo modelado: esta última só se recupera *depois* como
    `x = b + z_base − z_chao`, e um erro do relevo no pano — medimos 4,8 m entre dois
    panos a 30 m um do outro na mesma rua — passa a ser um dado de saída, não uma
    travada no ajuste. A cota da base em si fica o que o relevo disse: nada na foto
    a corrige, e fingir que corrige é o que dava resíduo 0,006 m com erro de 0,18 m.

    Cada canto detectado é um ponto do plano cujo metro é conhecido: a abscissa
    sempre, porque o footprint é georreferenciado; a ordenada é 0 na base e `h` no
    topo — por isso `resolver_altura` trata o topo como desconhecida compartilhada
    em vez do chute do gerador, e os cantos do topo passam a restringir `h`.
    Numa casa geminada não há quina em nenhuma das duas pontas, e aí quem segura o
    ajuste são as `linha_base`/`linha_topo`: pontos da linha do chão e da platibanda
    cuja ordenada é conhecida e a abscissa é livre (`du_livre`), cada um dando um só
    resíduo em vez de dois.

    Os resíduos vêm em unidades de sigma (métrica / SIGMA_OBS_M, priors / seu sigma),
    com huber em 2 sigma para o grampo que pegou a sombra errada.
    """
    from scipy.optimize import least_squares

    panos, pano_de_vista = [], []
    for k, v in enumerate(vistas):
        pid = v.get("pano_id") or f"v{k}"
        if pid not in panos:
            panos.append(pid)
        pano_de_vista.append(panos.index(pid))
    n = len(panos)
    z_chao_de_pano = [None] * n
    for k, i in enumerate(pano_de_vista):
        if z_chao_de_pano[i] is None:
            z_chao_de_pano[i] = float(vistas[k]["z_chao"])
    # `topo_inicial` vem da linha do topo já medida no plano: sem ele o ajuste começa
    # com platibanda paralela à base, e num declive de 15% esse erro é de 3 m numa
    # ponta — os cantos do topo caem fora da janela do detector e não restringem nada.
    x0 = np.array([(b_prior or {}).get(pid, ALTURA_CAMERA_PADRAO) for pid in panos]
                  + ([float(altura_inicial), float(topo_inicial)] if resolver_altura else [])
                  + ([float(declive)] if resolver_declive else []))
    centro = np.array([(b_prior or {}).get(pid, ALTURA_CAMERA_PADRAO) for pid in panos])

    # o sigma de um canto é o pixel com que ele foi achado, convertido em metros pelo
    # px/m daquele lugar do plano: uma parede vista de raspão vale menos que de frente
    sigmas = []
    for ob in observacoes:
        px_m = ob.get("px_metro")
        sigmas.append(float(np.clip(SIGMA_OBS_PX / px_m, SIGMA_OBS_M, 0.30)) if px_m
                      else SIGMA_OBS_M)

    def residuo(x):
        h_parede = float(x[n]) if resolver_altura else float(altura_inicial)
        topo_d = float(x[n + 1]) if resolver_altura else 0.0
        d = float(x[n + (2 if resolver_altura else 0)]) if resolver_declive else declive
        parede = eixos_parede(A, B, z_base0, z_base0 + h_parede, declive=d)
        meio = 0.5 * parede[3]
        out, metrico, norm = [], [], []
        for ob, sg in zip(observacoes, sigmas):
            k = ob["vista"]
            cam = camera_de_vista(vistas[k], altura_camera=float(x[pano_de_vista[k]] + z_base0
                                                                - vistas[k]["z_chao"]))
            H = homografia_parede_imagem(cam, parede)
            # a base é v=0 por construção (o `eu` do plano é a linha do chão); o topo não:
            # numa ladeira de 15% a platibanda pode ser horizontal — e então cai
            # -declive/√(1+declive²) por metro de parede, 3 m nas costas deste pano
            alvo_v = (h_parede + topo_d * (ob["u_m"] - meio)) if _eh_topo(ob["tipo"]) else 0.0
            u, v, ok = pixel_parede_para(H, [ob["u_px"]], [ob["v_px"]])
            if not ok[0]:
                # retroprojeção inválida (o pixel saiu do plano infinito): não se
                # descarta a observação nem se põe um resto constante — um constante
                # tem Jacobiana nula e o otimizador não anda naquela direção. Vai
                # pelo caminho direto, projetando o metro previsto no pixel observado.
                xp, yp, okp = parede_para_pixel(H, [ob["u_m"]], [alvo_v])
                if not okp[0]:
                    out.extend([8.0, 8.0])
                    norm.extend([8.0, 8.0])
                    metrico.extend([8.0 * sg] * 2)
                    continue
                dx = float(xp[0][0]) - ob["u_px"]
                dy = float(yp[0][0]) - ob["v_px"]
                if ob.get("du_livre"):
                    out.append(dy / SIGMA_OBS_PX)
                    norm.append(dy / SIGMA_OBS_PX)
                    metrico.append(dy * sg / SIGMA_OBS_PX)
                    continue
                out += [dx / SIGMA_OBS_PX, dy / SIGMA_OBS_PX]
                norm += [dx / SIGMA_OBS_PX, dy / SIGMA_OBS_PX]
                metrico += [dx * sg / SIGMA_OBS_PX, dy * sg / SIGMA_OBS_PX]
                continue
            du, dv = float(u[0]) - ob["u_m"], float(v[0]) - alvo_v
            if ob.get("du_livre"):               # ponto de linha: só a ordenada mede
                out.append(dv / sg)
                norm.append(dv / sg)
                metrico.append(dv)
                continue
            out += [du / sg, dv / sg]
            norm += [du / sg, dv / sg]
            metrico += [du, dv]
        out += [(float(x[i]) - centro[i]) / SIGMA_B_M for i in range(n)]
        if resolver_altura:
            out.append((float(x[n]) - altura_inicial) / SIGMA_ALTURA_PAREDE_M)
            out.append((float(x[n + 1]) - topo_inicial) / SIGMA_TOPO_DECLIVE)
        if resolver_declive:
            out.append((d - declive) / SIGMA_DECLIVE)
        return np.asarray(out + metrico, dtype=float), (np.asarray(metrico, dtype=float),
                                                        np.asarray(norm, dtype=float))

    def r2(x):
        return residuo(x)[0]

    lo = [0.60] * n + ([1.50, -0.35] if resolver_altura else []) + ([-0.40] if resolver_declive
                                                                    else [])
    hi = [6.00] * n + ([12.0, 0.35] if resolver_altura else []) + ([0.40] if resolver_declive
                                                                   else [])
    r = least_squares(r2, np.clip(x0, lo, hi), bounds=(lo, hi),
                      loss="huber", f_scale=2.0, xtol=1e-12, ftol=1e-12)
    metrico, norm = residuo(r.x)[1]
    h = float(r.x[n]) if resolver_altura else float(altura_inicial)
    topo_d = float(r.x[n + 1]) if resolver_altura else 0.0
    d_final = (float(r.x[n + (2 if resolver_altura else 0)]) if resolver_declive
               else declive)
    larg = float(np.linalg.norm(np.asarray(B) - np.asarray(A))) * math.hypot(1.0, d_final)
    alturas = {panos[i]: float(r.x[i] + z_base0 - z_chao_de_pano[i]) for i in range(n)}
    saida = {"camera_sobre_a_base_m": {panos[i]: float(r.x[i]) for i in range(n)},
             "alturas_camera_m": alturas,
             "cota_base_m": float(z_base0), "d_cota_base_m": 0.0,
             "cota_base_incerteza_m": SIGMA_COTA_BASE_M,
             "altura_parede_m": h, "d_altura_parede_m": float(h - altura_inicial),
             "topo_declive_m": topo_d,
             "altura_canto_a_m": h - 0.5 * topo_d * larg,
             "altura_canto_b_m": h + 0.5 * topo_d * larg,
             "declive_m": d_final, "d_declive_m": float(d_final - declive),
             "declive_graus_medido": round(math.degrees(math.atan(d_final)), 2),
             "residuo_rms_m": float(np.sqrt(np.mean(metrico ** 2))) if metrico.size else 0.0,
             "residuo_rms_sigma": float(np.sqrt(np.mean(norm ** 2))) if norm.size else 0.0,
             "n_observacoes": len(observacoes),
             "n_cantos_topo": sum(1 for o in observacoes if _eh_topo(o["tipo"])),
             "n_linhas": sum(1 for o in observacoes if o["tipo"].startswith("linha")),
             "n_panogramas": n, "convergiu": bool(r.success),
             "cota_absoluta": "a foto de um plano não observa nível absoluto; a cota fica "
                              "a do relevo modelado, com sigma de "
                              f"{SIGMA_COTA_BASE_M:.2f} m",
             "camera_fora_do_plausivel": {p: round(x, 2) for p, x in alturas.items()
                                          if not (1.20 <= x <= 4.50)}}
    return saida


def varrer_declive(vistas, observacoes, A, B, z_base0, altura, declive0, b_prior=None,
                   faixa=SIGMA_DECLIVE, passo=0.01):
    """Varredura do declive da base: o dz/dx que a **foto** diz, não o do relevo.

    A rua tem 15% de caimento na Juriti, e o `eixos_parede` só sabe disso porque o
    relevo modelado contou. Se o valor vier alguns por cento errado, a linha do chão
    do canvas não é paralela ao `eu` do plano: a retificação cisalha a parede e o
    detector de linha perde o lock na metade do vão. O declive é observável (uma
    translação vertical da câmera move todos os v igualmente; uma inclinação move-os
    conforme u), então vale medí-lo em vez de aceitar o do relevo. Varre-se
    `declive0 ± faixa` em passos de 1% e fica o menor resíduo robusto.
    """
    ds = np.arange(declive0 - faixa, declive0 + faixa + 1e-9, passo)
    melhor, curva = None, []
    for d in ds:
        cal = resolver_pose(vistas, observacoes, A, B, z_base0, altura, declive=float(d),
                            b_prior=b_prior)
        rs = cal["residuo_rms_sigma"]
        curva.append([round(float(d), 3), round(rs, 3)])
        if melhor is None or rs < melhor[1]:
            melhor = (float(d), rs, cal)
    return melhor[2], {"declive_varrido": [round(float(d), 3) for d in ds],
                       "curva": curva, "declive_melhor_m": round(melhor[0], 4),
                       "declive_graus_melhor": round(math.degrees(math.atan(melhor[0])), 2)}


# ── medição no plano retificado ───────────────────────────────────────────────
def _faixa_de_linhas(ny, altura_canvas, v0, v1):
    """Linhas da imagem cujo v_m cai em [v0, v1] (linha 0 = topo do canvas)."""
    i0 = int(round((altura_canvas - v1) / altura_canvas * (ny - 1)))
    i1 = int(round((altura_canvas - v0) / altura_canvas * (ny - 1))) + 1
    return max(0, min(i0, ny - 1)), max(0, min(i1, ny))


def linha_das_picos(uu, vv):
    """Reta robusta v = a·u + b pelos picos, com corte por MAD iterado."""
    uu = np.asarray(uu, dtype=float)
    vv = np.asarray(vv, dtype=float)
    sel = np.isfinite(uu) & np.isfinite(vv)
    uu, vv = uu[sel], vv[sel]
    if uu.size < 6:
        return None
    a, b = np.polyfit(uu, vv, 1)
    r = vv - (a * uu + b)
    for _ in range(4):
        s = 1.4826 * np.median(np.abs(r - np.median(r))) + 1e-6
        keep = np.abs(r - np.median(r)) < max(2.5 * s, 0.02)
        if keep.sum() < 6:
            break
        a, b = np.polyfit(uu[keep], vv[keep], 1)
        r = vv - (a * uu + b)
    return {"a": float(a), "b": float(b), "n": int(uu.size),
            "n_usados": int(np.sum(np.abs(r) < max(2.5 * (1.4826 * np.median(np.abs(r)) + 1e-6),
                                                  0.02))),
            "espalhamento_m": float(1.4826 * np.median(np.abs(r - np.median(r))))}


def medir_contorno(M, mask, parede, px_m, altura_suposta, v_base=0.0, topo_prev=None,
                   topo_amp=0.55):
    """Altura da parede medida no plano retificado: linha do topo menos linha da base.

    `v_base` é onde a linha do chão cai dentro do canvas (com FOLGA_BASE_M embaixo,
    vale FOLGA_BASE_M). Os números devolvidos já vêm descontados dele, então base a
    zero é a calibração batendo com a foto.

    `topo_prev` é a altura que os grampos da foto já resolveram. Com ela a varredura
    do topo se limita a ±0,55 m daquele lugar: na Pedreira o fundo da parede é o
    morro, e varrer o canvas inteiro achava o degrau do relevo atrás da casa — a
    re-medição deixava de ser uma conferência independente e virava outra parede.
    """
    _, _, _, largura, altura_canvas = parede
    Y = luminancia(M)
    ny, nx = Y.shape
    gy = np.zeros_like(Y)
    gy[1:-1, :] = (Y[2:, :] - Y[:-2, :]) * 0.5 * px_m
    vv_de_linha = altura_canvas * (1.0 - np.arange(ny) / max(ny - 1, 1)) - v_base
    uu_de_coluna = np.arange(nx) * (largura / max(nx - 1, 1))
    col_ok = mask.sum(axis=0) >= max(4, int(0.15 * ny))

    def picos(v0, v1):
        """Pico do filtro casado em cada coluna dentro da faixa [v0, v1] do plano.

        Devolve (u, v, índice da coluna): o índice é o que permite casar base e topo
        *na mesma coluna* e medir o vão coluna a coluna, em vez de medir a diferença
        entre as duas retas ajustadas — que é uma rampa, não uma dispersão.
        """
        i0, i1 = _faixa_de_linhas(ny, altura_canvas, v0 + v_base, v1 + v_base)
        if i1 - i0 < 3 or not col_ok.any():
            return np.zeros(0), np.zeros(0), np.zeros(0, dtype=int)
        m = np.where(mask[i0:i1, :], np.abs(gy[i0:i1, :]), 0.0)
        m[:, ~col_ok] = 0.0
        k = np.argmax(m, axis=0)
        forca = m[k, np.arange(nx)]
        limiar = max(6.0, float(np.percentile(forca[col_ok], 90.0)) * 0.25)
        val = (forca > limiar) & col_ok
        return uu_de_coluna[val], vv_de_linha[i0 + k][val], np.nonzero(val)[0]

    ub, vb, ib = picos(-0.55, 1.25)
    if topo_prev is not None:
        ut, vt, it = picos(max(0.8, topo_prev - topo_amp), topo_prev + topo_amp)
    else:
        ut, vt, it = picos(max(1.3, 0.35 * altura_suposta), altura_canvas - v_base)
    base = linha_das_picos(ub, vb)
    topo = linha_das_picos(ut, vt)
    saida = {"base": base, "topo": topo, "colunas_base": int(ub.size),
             "colunas_topo": int(ut.size), "cobertura": float(mask.mean())}
    if base and topo:
        interior = (uu_de_coluna > 0.05 * largura) & (uu_de_coluna < 0.95 * largura)
        v_base = base["a"] * uu_de_coluna + base["b"]
        v_topo = topo["a"] * uu_de_coluna + topo["b"]
        saida["base_erro_medio_m"] = float(np.median(v_base[interior]))
        saida["topo_inclinacao_m"] = float((topo["a"] - base["a"]) * largura)
        # vão medido coluna a coluna: onde as duas linhas têm pico, a altura é a
        # diferença dos dois — sem passar pela reta ajustada. É daí que sai a
        # incerteza real da altura (testeira ondulada, vegetação no pé da parede).
        hb = np.full(nx, np.nan)
        ht = np.full(nx, np.nan)
        hb[ib] = vb
        ht[it] = vt
        par = np.isfinite(hb) & np.isfinite(ht) & interior
        hp = (ht - hb)[par]
        if hp.size >= 8:
            med_hp = float(np.median(hp))
            mad = float(1.4826 * np.median(np.abs(hp - med_hp)))
            saida["altura_medida_coluna_m"] = med_hp
            saida["altura_desvio_m"] = mad
            saida["colunas_pareadas"] = int(hp.size)
            # o desvio por coluna é a rugosidade do topo (testeira ondulada), não o erro
            # da mediana: com mil colunas pareadas o erro padrão da mediana é ~1,25·MAD/√n
            # — é esse o número que vai no GLB, e a rugosidade fica como ressalva.
            saida["erro_padrao_mediana_m"] = float(1.25 * mad / math.sqrt(hp.size))
        hs = (v_topo - v_base)[interior]
        hs = hs[np.isfinite(hs)]
        if hs.size:
            saida["altura_medida_m"] = float(np.median(hs))
            saida["colunas_altura"] = int(hs.size)
            # numa ladeira a parede não tem um "pé-direito": vale o vão entre as duas
            # linhas em cada canto, e é isso que o GLB precisa subir. Avaliado nas
            # retas ajustadas em u=0 e u=largura, e não na primeira/última coluna
            # *interior* (que ficam a 5% das pontas, e num muro de testeira ondulada
            # isso é 10% do vão de diferença).
            v_canto = (v_topo - v_base)
            saida["altura_no_a_m"] = float(np.interp(0.0, uu_de_coluna, v_canto))
            saida["altura_no_b_m"] = float(np.interp(largura, uu_de_coluna, v_canto))
            saida["altura_max_m"] = float(hs.max())
    return saida


# ── sobreposições para conferir a olho ────────────────────────────────────────
def _poly(draw, xs, ys, ok, cor, largura=1):
    pts = [(float(a), float(b)) for a, b, k in zip(xs, ys, ok) if k]
    if len(pts) >= 2:
        draw.line(pts, fill=cor, width=largura)


def desenhar_vista(imagem, H, parede, obs, rotulo=""):
    """Foto com o retângulo da parede, a grade de 1 m e os cantos detectados."""
    _, _, _, largura, altura = parede
    img = Image.fromarray(np.uint8(np.clip(np.asarray(imagem), 0, 255))).convert("RGB")
    d = ImageDraw.Draw(img)
    for v in np.arange(0.0, altura + 0.01, 1.0):
        uu = np.linspace(0.0, largura, 60)
        u_px, v_px, ok = parede_para_pixel(H, uu, np.full_like(uu, v))
        _poly(d, u_px, v_px, ok, (0, 200, 0))
    for u in np.arange(0.0, largura + 0.01, 1.0):
        vv = np.linspace(0.0, altura, 40)
        u_px, v_px, ok = parede_para_pixel(H, np.full_like(vv, u), vv)
        _poly(d, u_px, v_px, ok, (0, 150, 0))
    u_px, v_px, ok = parede_para_pixel(H, np.array([0, largura, largura, 0, 0]),
                                       np.array([0, 0, altura, altura, 0]))
    _poly(d, u_px, v_px, ok, (255, 255, 0), 2)
    for o in obs:
        x, y = o["u_px"], o["v_px"]
        cor = (255, 60, 60) if o["tipo"] == "base" else (255, 170, 60)
        d.line((x - 8, y, x + 8, y), fill=cor, width=2)
        d.line((x, y - 8, x, y + 8), fill=cor, width=2)
    n_base = sum(1 for o in obs if o["tipo"] == "base")
    d.text((4, 3), f"{rotulo} parede {largura:.1f}x{altura:.1f} m  "
                   f"cantos de base {n_base}/2 (vermelho), topo (laranja)",
           fill=(255, 255, 255))
    return np.asarray(img)


def desenhar_contorno(M, mask, parede, medicao, px_m, altura_suposta, v_base=0.0):
    """Textura retificada com as linhas detectadas de base e topo e a grade de 1 m."""
    _, _, _, largura, altura = parede
    arr = np.uint8(np.clip(np.asarray(M), 0, 255))
    img = Image.fromarray(arr).convert("RGBA")
    ny, nx = mask.shape
    no_escopo = np.uint8(np.where(mask, 0, 110))
    alpha = np.uint8(np.where(mask, 0, 120))
    buraco = Image.fromarray(np.dstack([no_escopo, no_escopo, no_escopo, alpha])).convert("RGBA")
    img = Image.alpha_composite(img, buraco)
    d = ImageDraw.Draw(img)
    for u in np.arange(0.0, largura + 0.01, 1.0):
        x = int(round(u / largura * (nx - 1)))
        d.line((x, 0, x, ny - 1), fill=(0, 220, 0, 130))
    for k in range(int(np.ceil(-v_base)), int(np.floor(altura - v_base)) + 1):
        y = int(round((altura - (k + v_base)) / altura * (ny - 1)))
        d.line((0, y, nx - 1, y), fill=(0, 80, 255, 150) if k == 0 else (0, 180, 0, 130))
    uu = np.linspace(0.05 * largura, 0.95 * largura, 40)

    def traca(vv, cor):
        pts = [(int(round(u / largura * (nx - 1))),
                int(round((altura - (v + v_base)) / altura * (ny - 1))))
               for u, v in zip(uu, vv)]
        d.line(pts, fill=cor, width=3)

    if medicao.get("base"):
        traca(medicao["base"]["a"] * uu + medicao["base"]["b"], (30, 140, 255, 255))
    if medicao.get("topo"):
        traca(medicao["topo"]["a"] * uu + medicao["topo"]["b"], (255, 230, 40, 255))
    alt = medicao.get("altura_medida_m")
    d.text((6, 4), f"altura medida {alt if alt else float('nan'):.2f} m   "
                   f"suposta {altura_suposta:.2f} m   {px_m:.0f} px/m", fill=(255, 255, 255, 255))
    return np.asarray(img.convert("RGB"))


# ── orquestração ──────────────────────────────────────────────────────────────
def carregar_casa(bid):
    pasta = FACHADAS / bid
    mp = pasta / "manifest.json"
    if not mp.exists():
        raise FileNotFoundError(f"{mp} não existe; rode fachada_multiview.py --casa {bid}")
    man = json.load(open(mp, encoding="utf-8"))
    vistas = []
    for v in man.get("vistas", []):
        p = ROOT / v["arquivo"]
        if not v.get("baixada") or not p.exists():
            continue
        vistas.append({**v, "caminho": str(p),
                       "imagem": np.asarray(Image.open(p).convert("RGB"), dtype=float)})
    return man, vistas


def _round(v):
    return round(v, 4) if isinstance(v, float) else v


def _pose_nominal(vistas, z0, n_obs, aviso, declive=0.0, b_prior=None):
    panos = {}
    for k, v in enumerate(vistas):
        pid = v.get("pano_id") or f"v{k}"
        if pid not in panos:
            panos[pid] = float(v["z_chao"])
    b = {p: float((b_prior or {}).get(p) or ALTURA_CAMERA_PADRAO) for p in panos}
    return {"alturas_camera_m": {p: round(b[p] + z0 - zc, 3) for p, zc in panos.items()},
            "camera_sobre_a_base_m": b,
            "cota_base_m": z0, "d_cota_base_m": 0.0,
            "cota_base_incerteza_m": SIGMA_COTA_BASE_M,
            "altura_parede_m": None, "d_altura_parede_m": 0.0,
            "declive_m": declive, "d_declive_m": 0.0, "residuo_rms_m": None,
            "residuo_rms_sigma": None, "n_linhas": 0,
            "n_observacoes": n_obs, "n_cantos_topo": 0, "n_panogramas": len(panos),
            "convergiu": False, "camera_fora_do_plausivel": {}, "aviso": aviso}


def _detecta_cantos(vistas, cams, parede, altura_alvo, topo_declive=0.0):
    """Cantos e linhas de cada vista, no frame métrico do plano `parede`."""
    obs, resumo = [], []
    for k, v in enumerate(vistas):
        H = homografia_parede_imagem(cams[k], parede)
        o = cantos_da_parede(v["imagem"], H, parede, parede[3], altura_alvo,
                             topo_declive=topo_declive)
        for ob in o:
            ob["vista"] = k
        obs += o
        por_tipo = {t: sum(1 for x in o if x["tipo"] == t)
                    for t in ("base", "topo", "linha_base", "linha_topo")}
        resumo.append({"vista": k, "pano_id": v.get("pano_id"), "dist_parede_m":
                       v.get("dist_parede_m"), **por_tipo,
                       "nitidez": {t: [round(x["nitidez"], 1) for x in o if x["tipo"] == t]
                                   for t in por_tipo if por_tipo[t]},
                       "desvio_px": {t: [round(x["desvio_px"], 1) for x in o if x["tipo"] == t]
                                     for t in ("base", "topo") if por_tipo[t]},
                       "px_metro_alvo": round(float(np.median(
                           [x["px_metro"] for x in o if x["px_metro"]] or [0])), 1)})
    return obs, resumo


def _funde_e_medir(vistas, alturas, A, B, z_base, h_alvo, px_metro, declive=0.0,
                   margem_topo=0.0, topo_prev=None):
    """Retificação multiview + medição das duas linhas, com folga dos dois lados.

    O canvas vai de `z_base - FOLGA_BASE_M` até `h_alvo + FOLGA_TOPO_M` acima da base:
    sem a folga de baixo o degradê da linha do chão nasce metade fora do quadro e o
    pico do filtro pula para a primeira fiada, dando uma base falsa de ~0,4 m. A
    `margem_topo` é para a platibanda inclinada: se o topo não corre paralelo à base,
    uma das pontas sobe mais que `h_alvo` e o canvas cortaria o resto da parede.
    """
    def cam_de(k):
        v = vistas[k]
        return camera_de_vista(v, altura_camera=float(
            alturas.get(v.get("pano_id") or f"v{k}", ALTURA_CAMERA_PADRAO)))

    parede = eixos_parede(A, B, z_base - FOLGA_BASE_M,
                          z_base + h_alvo + FOLGA_TOPO_M + margem_topo, declive=declive)
    pares = [(vistas[k]["imagem"], cam_de(k), homografia_parede_imagem(cam_de(k), parede))
             for k in range(len(vistas))]
    textura, mask, info = retificar_multiview(pares, parede, alvo_px_m=px_metro)
    med = medir_contorno(np.asarray(textura, dtype=float), mask, parede,
                         info["px_por_metro"], h_alvo, FOLGA_BASE_M,
                         topo_prev=topo_prev, topo_amp=0.55 + margem_topo)
    cams = [cam_de(k) for k in range(len(vistas))]
    return parede, textura, mask, info, med, cams


def _resolucao_efetiva(cams, parede, grade=(48, 24)):
    """px/m da **foto** em cada célula do plano, pela melhor vista que a cobre.

    Não é a resolução do canvas retificado (essa é `px_metro`, escolhida por nós): é
    quanta parede de verdade cabe num pixel da imagem. Uma vista de raspão cobre o
    retângulo inteiro e o canvas sai lindo, mas cada pixel do fundo são 20 cm de
    parede — medida que nenhum detector de canto sustenta.
    """
    _, _, _, largura, altura = parede
    us = np.linspace(0.05 * largura, 0.95 * largura, grade[0])
    vs = np.linspace(0.15 * altura, 0.95 * altura, grade[1])
    UU, VV = np.meshgrid(us, vs)
    melhor = np.full(UU.shape, np.nan)
    visto = np.zeros(UU.shape, dtype=bool)
    for cam in cams:
        H = homografia_parede_imagem(cam, parede)
        x, y, ok = parede_para_pixel(H, UU.ravel(), VV.ravel())
        dentro = ok & cam.esta_no_quadro(x, y, margem=2.0)
        px = np.asarray(resolucao_local_pxl_por_metro(H, UU.ravel(), VV.ravel()),
                        dtype=float).reshape(UU.shape)
        px = np.where(dentro.reshape(UU.shape), px, np.nan)
        melhor = np.fmax(melhor, px)
        visto |= dentro.reshape(UU.shape)
    val = melhor[visto & np.isfinite(melhor)]
    if val.size == 0:
        return {"mediana": 0.0, "p10": 0.0, "cells_cobertas": 0, "cells": int(visto.size)}
    return {"mediana": round(float(np.median(val)), 1),
            "p10": round(float(np.percentile(val, 10)), 1),
            "minimo": round(float(np.min(val)), 1),
            "cells_cobertas": int(val.size), "cells": int(UU.size),
            "frag_coberta": round(float(val.size / max(np.isfinite(melhor).size, 1)), 3)}


def _disparidade_fusao(vistas, cams, parede, h_final, grade=(60, 24)):
    """O quanto as vistas concordam sobre o que existe no plano — a checagem de conteúdo.

    A geometria não sabe se o plano da aresta é uma fachada: um muro de tela em frente
    a lote vazio também retifica, também dá linha do chão, e o fundo (morro, carro,
    vegetação) entra no canvas como se fosse parede. Duas fotos do **mesmo plano opaco**
    concordam pixel a pixel, ressalvada a exposição do Street View; um plano que corta
    cenas de profundidades diferentes não pode concordar. É o único sinal independente
    de conteúdo que se obtém sem reconhecimento de objeto — e é o que separa a parede
    da 5de92ba8 (concreto liso, as duas vistas mostram o mesmo concreto) do lote da
    0be77219 (tela + morro, a fusão sai fantasma).

    Devolve a diferença média de RGB (0..255) por célula da grade, sobre as células que
    pelo menos duas vistas cobrem.
    """
    _, _, _, largura, _ = parede
    if h_final <= 0.5 or largura <= 0.5:
        return {"celulas": 0}
    us = np.linspace(0.05 * largura, 0.95 * largura, grade[0])
    vs = np.linspace(0.15 * h_final, 0.95 * h_final, grade[1])
    UU, VV = np.meshgrid(us, vs)
    uu_m, vv_m = UU.ravel(), VV.ravel()
    rgb, vista_de = [], []
    for v, cam in zip(vistas, cams):
        H = homografia_parede_imagem(cam, parede)
        x, y, ok = parede_para_pixel(H, uu_m, vv_m)
        ok = ok & cam.esta_no_quadro(x, y, margem=6.0)
        amo = np.zeros((uu_m.size, 3))
        if ok.any():
            amo[ok] = _amostrar_bilinear(np.asarray(v["imagem"], dtype=float), x[ok], y[ok])
        rgb.append(amo)
        vista_de.append(ok)
    A, D = np.stack(rgb), np.stack(vista_de)
    diffs, n_pares = [], np.zeros(uu_m.size, dtype=int)
    for i in range(len(A)):
        for j in range(i + 1, len(A)):
            m = D[i] & D[j]
            n_pares += m
            if m.sum() < 0.2 * m.size:
                continue
            diffs.append(np.abs(A[i] - A[j]).mean(axis=1)[m])
    if not diffs:
        return {"celulas": 0, "vistas": len(A)}
    d = np.concatenate(diffs)
    return {"mediana": round(float(np.median(d)), 1), "p90": round(float(np.percentile(d, 90)), 1),
            "celulas": int(d.size), "vistas": len(A),
            "celulas_em_pares": int((n_pares >= 2).sum()), "celulas_totais": int(uu_m.size)}


def _recorta_fachada(textura, mask, parede, h_final):
    """Apenas a parede (base..topo) do canvas, com a cobertura desse recorte."""
    _, _, _, largura, altura_canvas = parede
    ny, nx = mask.shape

    def linha(v):
        return int(round((altura_canvas - v) / altura_canvas * (ny - 1)))

    i_topo = max(0, min(linha(FOLGA_BASE_M + h_final), ny - 1))
    i_base = max(i_topo + 1, min(linha(FOLGA_BASE_M) + 1, ny))
    recorte_img = textura.crop((0, i_topo, nx, i_base))
    mi = mask[i_topo:i_base, :]
    return recorte_img, mi, {"largura_px": int(nx), "altura_px": int(i_base - i_topo),
                             "cobertura_recorte": float(mi.mean()),
                             "v_base_no_canvas_m": FOLGA_BASE_M,
                             "v_topo_no_canvas_m": FOLGA_BASE_M + h_final}


def reconstruir(bid, px_metro=110.0, escrever=True, verbose=True):
    man, vistas = carregar_casa(bid)
    A = np.asarray(man["aresta_local_m"][0], dtype=float)
    B = np.asarray(man["aresta_local_m"][1], dtype=float)
    z0 = float(man["cota_base_m"])
    h_sup = float(man["altura_parede_suposta_m"])
    declive = float(man.get("declive_parede") or 0.0)   # a rua é rampa: a base também
    parede0 = eixos_parede(A, B, z0, z0 + h_sup, declive=declive)
    largura = parede0[3]
    laudo = {"building_id": bid, "rua": man.get("rua"), "comprimento_aresta_m": round(largura, 3),
             "altura_parede_suposta_m": h_sup, "cota_base_inicial_m": z0,
             "declive_parede": declive,
             "vistas_no_manifesto": len(man.get("vistas", [])), "vistas_usadas": len(vistas),
             "px_por_metro_pedidos": px_metro}
    if len(vistas) < 2:
        laudo.update(nivel="C", aprovado=False, motivos=[f"{len(vistas)} vista(s) baixada(s); "
                                                        "precisa de 2"], ressalvas=[])
        return laudo

    # 1) pré-alinhamento vertical por correlação: o relevo do projeto não é o asfalto
    #    da foto, e com mais de um metro de diferença a linha do chão nem entra na
    #    janela de busca do detector — sem âncora, não há o que ajustar
    alinhado = alinhar_base(vistas, A, B, z0, h_sup, declive=declive)
    b_prior = {p: (x or {"b_m": ALTURA_CAMERA_PADRAO})["b_m"] for p, x in alinhado.items()}
    cams0 = [camera_de_vista(v, altura_camera=b_prior[v.get("pano_id") or f"v{j}"] + z0
                             - float(v["z_chao"])) for j, v in enumerate(vistas)]
    obs0, deteccao = _detecta_cantos(vistas, cams0, parede0, h_sup)
    obs_base = [o for o in obs0 if not _eh_topo(o["tipo"])]
    laudo["pre_alinhamento"] = {"b_por_pano": alinhado, "sigma_m": SIGMA_ALINHAMENTO_M,
                                "passo_m": B_VARREDURA[2]}

    # 2) pose ancorada nos priors: a foto de um plano só fixa b = z_cam - z_base, e o
    #    caimento da base se mede na própria foto em vez de engolir o do relevo
    if len(obs_base) >= 3:
        cal, var = varrer_declive(vistas, obs_base, A, B, z0, h_sup, declive, b_prior=b_prior)
    else:
        cal = _pose_nominal(vistas, z0, len(obs_base),
                            "âncoras de base insuficientes para calibrar; pose nominal usada",
                            declive=declive, b_prior=b_prior)
        var = None
    laudo["varredura_declive"] = var
    d_cal = float(cal["declive_m"])
    z_base, alturas = float(cal["cota_base_m"]), cal["alturas_camera_m"]

    # 3) primeira medição: a linha do topo é procurada até o topo do canvas, então o
    #    chute do gerador (h_sup) é substituído por um número vindo da foto. O canvas
    #    já leva a folga do topo inclinado: sem ela a platibanda de nível, que na
    #    ladeira sobe 1,6 m numa das pontas, seria cortada antes de ser medida
    margem = 0.5 * abs(d_cal) * largura
    parede_busca, textura, mask, info, med, cams = _funde_e_medir(
        vistas, alturas, A, B, z_base, h_sup, px_metro, d_cal, margem)
    h_alvo = med.get("altura_medida_m") or h_sup
    t_semente = (float(med["topo"]["a"]) - float(med["base"]["a"])
                 if med.get("topo") and med.get("base") else 0.0)

    # 4) segunda passada com o topo já no lugar certo: h vira incógnita do ajuste, e
    #    os grampos do topo (canto com u do footprint, linha com v = h) é que tiram a
    #    altura do chute do gerador
    obs1, det1 = _detecta_cantos(vistas, cams,
                                 eixos_parede(A, B, z_base, z_base + h_alvo, declive=d_cal),
                                 h_alvo, topo_declive=t_semente)
    n_topo = sum(1 for o in obs1 if _eh_topo(o["tipo"]))
    obs_fit, cal2 = obs_base, None
    if n_topo >= 2:
        cal2 = resolver_pose(vistas, obs1, A, B, z0, h_alvo, resolver_altura=True,
                             declive=d_cal, b_prior=cal["camera_sobre_a_base_m"],
                             topo_inicial=t_semente)
        # só vale se o h resolvido for plausível e o encaixe dos cantos de base — a
        # medida firme, conhecida de antemão pelo footprint — não tiver piorado
        if (cal2["convergiu"] and 1.6 <= cal2["altura_parede_m"] <= 12.0
                and cal2["residuo_rms_sigma"] <= 1.5 * (cal["residuo_rms_sigma"] or 1.0) + 0.5):
            cal, obs_fit = cal2, obs1
    laudo["deteccao"] = deteccao
    laudo["deteccao_topo"] = det1
    laudo["calibracao"] = {k: _round(v) for k, v in cal.items()}
    laudo["calibracao_cantos_topo"] = {k: _round(v) for k, v in (cal2 or {}).items()}
    laudo["aviso_altura"] = ("nenhum grampo de topo detectado; altura só pela linha do "
                             "contorno, sem a segunda medição independente") if n_topo < 2 else None
    laudo["ancoras"] = {"base": len(obs_base), "topo": n_topo,
                        "por_tipo": {t: sum(1 for o in obs1 if o["tipo"] == t)
                                     for t in ("base", "topo", "linha_base", "linha_topo")}}
    z_base, alturas = float(cal["cota_base_m"]), cal["alturas_camera_m"]
    d_cal = float(cal["declive_m"])
    altura_ajustada = cal.get("altura_parede_m") is not None and cal is cal2

    # 5) retificação final na pose calibrada e re-medição, laudo independente do passo 4
    h_cantos = float(cal.get("altura_parede_m") or h_alvo)
    topo_d = float(cal.get("topo_declive_m") or 0.0)
    margem = 0.5 * abs(topo_d) * largura
    parede_busca, textura, mask, info, med, cams = _funde_e_medir(
        vistas, alturas, A, B, z_base, h_cantos, px_metro, d_cal, margem, topo_prev=h_cantos)
    h_contorno = med.get("altura_medida_m")
    h_final = h_contorno or h_cantos
    # a banda tem de cobrir o platô nos dois cantos: `altura_no_b_m` vem das retas
    # ajustadas e pode passar do maior vão coluna a coluna — recortar por baixo disso
    # faria o GLB esticar a textura além de 1,0 no V (o topo amostraria fora da imagem)
    h_banda = max(float(med.get("altura_max_m") or 0.0), h_final,
                  float(med.get("altura_no_a_m") or 0.0), float(med.get("altura_no_b_m") or 0.0))
    parede_cal = eixos_parede(A, B, z_base, z_base + h_banda, declive=d_cal)
    fachada, mask_fachada, recorte = _recorta_fachada(textura, mask, parede_busca, h_banda)

    ef = _resolucao_efetiva(cams, parede_cal)
    disp = _disparidade_fusao(vistas, cams, parede_busca, h_final)
    laudo["disparidade_fusao"] = disp
    laudo["medicao"] = {k: _round(v) for k, v in med.items()}
    laudo["resolucao_px_por_metro"] = ef
    laudo["retificacao"] = {"nx": info["nx"], "ny": info["ny"],
                            "px_por_metro": round(info["px_por_metro"], 1),
                            "cobertura_final": round(info["cobertura_final"], 4),
                            "peso_medio": round(info["peso_medio"], 4), **recorte}

    motivos, ressalvas = [], []
    if not cal.get("convergiu", True):
        motivos.append(cal.get("aviso", "calibração não convergiu"))
    rs = cal.get("residuo_rms_sigma")
    # as tolerâncias das duas linhas vêm dos pixels da **foto**, não do canvas: a 5 px/m
    # um pixel são 20 cm, e cobrar 15 cm ali seria reprovar a geometria da rua
    px_foto = float(ef["mediana"])
    # o resíduo se compara ao **erro do modelo** (parede de verdade não é plana: bay,
    # ar-condicionado, reboco; e a aresta do OSM vale ±0,2 m), não ao ruído do detector
    # que está em SIGMA_OBS_M. Cobrar 2,5 sigma com sigma de 2 cm é exigir parede plana
    # a 5 cm — nenhuma das 11 fachadas reais o é, e as que passam a textura sai boa.
    tol_pose = max(0.15, 6.0 / max(px_foto, 1e-6))
    rm = cal.get("residuo_rms_m")
    if rm is not None and rm > tol_pose:
        motivos.append(f"o plano não encaixa nas âncoras: resíduo {rm:.2f} m > {tol_pose:.2f} m "
                       f"({rs:.1f} sigma do detector de {SIGMA_OBS_M*100:.0f} cm)")
    # o nível absoluto da base não se vê numa foto de plano (ver resolver_pose); a cota
    # vem do relevo com ±0,40 m. Logo um desacordo de 30 cm entre as duas detecções do
    # chão é do tamanho da incerteza que já aceitamos na cota — e é também o módulo de
    # um bloco de vedação, a ambiguidade própria de fiada em fiada.
    folga_linha = max(0.30, 8.0 / max(px_foto, 1e-6))
    if px_foto < 12.0:
        motivos.append(f"parede vista de raspão: {px_foto:.0f} px/m na foto "
                       f"(precisa de 12 para medir)")
    if h_contorno is None:
        motivos.append("linha do topo não encontrada no plano retificado")
    else:
        if not (1.6 <= h_contorno <= 12.0):
            motivos.append(f"altura medida {h_contorno:.2f} m fora do plausível")
        # a incerteza da altura vem do vão medido **coluna a coluna** nas duas linhas,
        # não da diferença entre as retas ajustadas (isso é uma rampa, e dava 0,17 m
        # num lote tomado por mato: a linha estava errada e o número, bonito).
        desvio_altura = med.get("altura_desvio_m")
        if desvio_altura is not None and desvio_altura > 0.80:
            motivos.append(f"as duas linhas não delimitam a mesma parede: o vão oscila "
                           f"{desvio_altura:.2f} m coluna a coluna")
        elif desvio_altura is not None and desvio_altura > max(0.25, 4.0 / max(px_foto, 1e-6)):
            ressalvas.append(f"altura com incerteza de ±{desvio_altura:.2f} m: o vão oscila de "
                             f"uma coluna para a outra (testeira ondulada, vegetação no pé da "
                             f"parede ou muro vizinho no fundo)")
        if abs(med.get("base_erro_medio_m", 0.0)) > folga_linha:
            motivos.append(f"base detectada a {med['base_erro_medio_m']:+.2f} m da calibrada "
                           f"(folga {folga_linha:.2f} m a {px_foto:.0f} px/m)")
        elif abs(med.get("base_erro_medio_m", 0.0)) > 0.15:
            ressalvas.append(f"a linha do chão detectada no contorno está "
                             f"{med['base_erro_medio_m']:+.2f} m da que as âncoras calibraram "
                             f"(o plano sobe ou desce isso; a cota absoluta já vale ±"
                             f"{SIGMA_COTA_BASE_M:.2f} m do relevo)")
    if altura_ajustada and h_contorno is not None and abs(h_contorno - h_cantos) > 0.30:
        motivos.append(f"as duas medições da altura divergem: contorno {h_contorno:.2f} m "
                        f"vs cantos {h_cantos:.2f} m")
    if n_topo < 2:
        ressalvas.append("nenhum par de grampos de topo: a altura vem de um só estimador "
                         "(a linha do contorno), sem a conferência independente")
    if rm is not None and max(0.15, tol_pose / 2) < rm <= tol_pose:
        ressalvas.append(f"o plano encaixa nas âncoras a {rm:.2f} m (tolerância "
                         f"{tol_pose:.2f} m): parede não perfeitamente plana ou aresta do "
                         f"footprint deslocada")
    if recorte["cobertura_recorte"] < 0.35:
        motivos.append(f"parede coberta pela foto {recorte['cobertura_recorte']*100:.0f}% < 35%")
    # limiar medido nas 11 fachadas desta rua, não chutado: o muro de concreto da
    # 5de92ba8 dá 21/255 (as duas vistas vêem o mesmo concreto), o lote telado da
    # 0be77219 dá 83 e a casa geminada da de9a4bc5, 81 — os dois piores são justamente
    # os dois canvas que a olho parecem fantasma. O 33 do dc7bef6f (lote com mato) fica
    # na faixa de ressalva.
    if disp.get("mediana", 0) > 45:
        motivos.append(f"o plano não é uma superfície: as vistas discordam sobre o que está "
                       f"nele em {disp['mediana']:.0f}/255 de RGB (acima de 45 o canvas é "
                       f"fantasma de tela, carro ou morro no fundo)")
    elif disp.get("mediana", 0) > 25:
        ressalvas.append(f"as vistas discordam {disp['mediana']:.0f}/255 no plano "
                         f"(p90 {disp.get('p90', 0):.0f}): conteúdo atrás ou na frente da "
                         f"parede entra na textura")
    if cal.get("camera_fora_do_plausivel"):
        laudo["aviso_relevo"] = {
            "camera_sobre_o_relevo_modelado_m": cal["camera_fora_do_plausivel"],
            "texto": ("a altura de câmera que sobra do relevo modelado no pano é absurda; a "
                      "geometria da fachada não depende dela (só de b = z_cam - z_base), mas "
                      "a **cota absoluta** escrita no GLB depende do relevo, que está errado "
                      "aí")}
        ressalvas.append("relevo modelado errado no pé da parede (ver aviso_relevo): a cota "
                         "absoluta escrita no GLB não é confiável, a altura relativa é")
    # A = geometria e altura conferem por dois caminhos; B = serve, mas com o que está
    # listado; C = não serve. O GLB embute A e B; o nível vai junto na metadados para
    # não vender como medido o que só passou com ressalva.
    laudo["nivel"] = "C" if motivos else ("B" if ressalvas else "A")
    laudo["aprovado"] = laudo["nivel"] in ("A", "B")
    laudo["motivos"] = motivos
    laudo["ressalvas"] = ressalvas
    laudo["parede_final"] = {"cota_base_m": round(z_base, 3),
                             "cota_topo_m": round(z_base + h_final, 3),
                             "altura_m": round(h_final, 3),
                             "altura_no_a_m": _round(med.get("altura_no_a_m")),
                             "altura_no_b_m": _round(med.get("altura_no_b_m")),
                             "incerteza_altura_m": _round(med.get("erro_padrao_mediana_m")),
                             "rugosidade_topo_m": _round(med.get("altura_desvio_m")),
                             "declive_m": round(d_cal, 4),
                             "altura_por_cantos_m": round(h_cantos, 3) if altura_ajustada else None,
                             "largura_m": round(largura, 3),
                             # o recorte vai da linha do chão até `h_banda`, não até a
                             # altura mediana: é a faixa que a textura cobre de fato, e é
                             # ela que o GLB tem de esticar no plano (a platibanda ondulada
                             # sobe acima da mediana, e sem isto o topo ficaria encolhido)
                             "banda_textura_m": round(float(h_banda), 3),
                             "nivel": laudo["nivel"],
                             "arquivo_textura": "fachada.png" if escrever else None}

    if escrever:
        pasta = FACHADAS / bid
        pasta.mkdir(parents=True, exist_ok=True)
        textura.save(pasta / "retificada.png")
        fachada.save(pasta / "fachada.png")
        Image.fromarray(np.uint8(np.where(mask, 255, 0))).save(pasta / "mascara.png")
        Image.fromarray(np.uint8(np.where(mask_fachada, 255, 0))).save(
            pasta / "mascara_fachada.png")
        Image.fromarray(desenhar_contorno(np.asarray(textura, dtype=float), mask, parede_busca,
                                          med, info["px_por_metro"], h_sup,
                                          FOLGA_BASE_M)).save(pasta / "contorno.png")
        for k, v in enumerate(vistas):
            H = homografia_parede_imagem(cams[k], parede_cal)
            Image.fromarray(desenhar_vista(v["imagem"], H, parede_cal,
                                           [o for o in obs_fit if o["vista"] == k],
                                           rotulo=f"v{k:02d} {v.get('dist_parede_m', 0):.1f} m"
                                           )).save(pasta / f"sobreposta_v{k:02d}.png")
        json.dump(laudo, open(pasta / "laudo.json", "w", encoding="utf-8"),
                  ensure_ascii=False, indent=1)
    if verbose:
        b = list(cal.get("camera_sobre_a_base_m", {}).values())
        print(f"  {bid[:12]}  vistas {len(vistas)}  cantos {len(obs_base)} base+{n_topo} topo  "
              f"residuo {(rs if rs is not None else float('nan')):.1f} sigma/"
              f"{(cal.get('residuo_rms_m') or float('nan')):.3f} m  "
              f"base {z_base:+.2f} m  b {(np.mean(b) if b else float('nan')):.2f} m  "
              f"{px_foto:.0f} px/m  "
              f"altura cantos {h_cantos:.2f} / contorno "
              f"{(h_contorno if h_contorno else float('nan')):.2f} m (suposta {h_sup:.2f})  "
              f"parede {recorte['cobertura_recorte']*100:.0f}%  "
              f"disp {disp.get('mediana', 0):.0f}/255  "
              + (f"[{laudo['nivel']}] OK" if laudo["nivel"] == "A" else
                 f"[{laudo['nivel']}] " + ("; ".join(ressalvas) if laudo["nivel"] == "B"
                                            else "REPROVADO: " + "; ".join(motivos)))
              + (f"  (+{len(ressalvas)} ressalva(s))" if motivos and ressalvas else ""))
    return laudo


def ids_disponiveis():
    return sorted(p.parent.name for p in FACHADAS.glob("*/manifest.json")) if FACHADAS.exists() else []


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--casa", help="source_id da edificação (ou prefixo)")
    ap.add_argument("--todas", action="store_true", help="processar todos os manifestos")
    ap.add_argument("--px-metro", type=float, default=110.0, help="resolução da textura")
    ap.add_argument("--sem-escrita", action="store_true", help="só mede, não grava nada")
    a = ap.parse_args()
    disponiveis = ids_disponiveis()
    if a.todas:
        ids = disponiveis
    elif a.casa:
        ids = [p for p in disponiveis if p.startswith(a.casa)] or [a.casa]
    else:
        sys.exit("[ERRO] diga --casa <id> ou --todas.")
    if not ids:
        sys.exit("[ERRO] nenhum manifesto; rode fachada_multiview.py primeiro.")
    niveis = {"A": 0, "B": 0, "C": 0}
    for bid in ids:
        try:
            laudo = reconstruir(bid, px_metro=a.px_metro, escrever=not a.sem_escrita)
        except FileNotFoundError as e:
            print(f"  {bid[:12]}  {e}")
            continue
        niveis[laudo.get("nivel", "C")] += 1
    print(f"[i] {len(ids)} fachadas: A (medido e conferido por dois caminhos) {niveis['A']}, "
          f"B (serve, com ressalva) {niveis['B']}, C (reprovado) {niveis['C']}")


if __name__ == "__main__":
    main()
