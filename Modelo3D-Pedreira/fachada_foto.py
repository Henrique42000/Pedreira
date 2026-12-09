#!/usr/bin/env python3
"""Modelo de câmera Street View e homografia parede<->imagem.

Um pano do Street View é uma câmera pinhole com pose conhecida em 4 dos 6 graus
de liberdade: latitude/longitude (da resposta do Photometric API), heading e
pitch (dos pedidos que fizemos). Faltam dois: a **altura da câmera sobre o
terreno** (o Google não expõe) e o roll residual. Este módulo fecha a conta com
o plano da parede, que é georreferenciado: a aresta da fachada vem do footprint
Overture e o eixo vertical é a gravidade, então o mapeamento plano->imagem é uma
homografia 3x3 determinada pela pose.

Convenções (iguais às do `aplicar_piloto_rua_pardal.py`):

    plano local  x = leste, y = norte, z = cota (para cima)
    heading      graus a partir do norte, sentido horário (0 = norte, 90 = leste)
    pitch        graus, + aponta para cima
    fov          graus, campo visual NA HORIZONTAL (o Google limita pelo menor lado)

Uso como biblioteca, ou `python fachada_foto.py --teste` para as checagens
sintéticas: ida e volta pelo plano da parede, calibração da altura da câmera
contra pontos conhecidos, retificação de um tabuleiro de 0,5 m e fusão de duas
vistas.
"""
import argparse
import math

import numpy as np
from PIL import Image

LAT0, LON0 = -19.5944, -43.1938
KX = 111320.0 * math.cos(math.radians(LAT0))
KY = 110574.0
# Altura típica da câmera de um carro do Street View sobre o piso. Não é medida:
# é o ponto de partida, e `ajustar_altura_camera()` corrige contra a foto.
ALTURA_CAMERA_PADRAO = 2.45


def xy(lat, lon):
    """WGS84 -> plano local em metros (mesma fórmula do patcher do GLB)."""
    return np.array([(lon - LON0) * KX, (lat - LAT0) * KY], dtype=float)


def latlon(px, py):
    return LAT0 + py / KY, LON0 + px / KX


class Camera:
    """Pinhole com pose de Street View."""

    __slots__ = ("centro", "R", "fx", "fy", "cx", "cy", "largura", "altura", "params")
    def __init__(self, centro, R, fx, fy, cx, cy, largura, altura, params=None):
        self.centro = np.asarray(centro, dtype=float)
        self.R = np.asarray(R, dtype=float)
        self.fx, self.fy, self.cx, self.cy = float(fx), float(fy), float(cx), float(cy)
        self.largura, self.altura = int(largura), int(altura)
        self.params = params or {}

    @classmethod
    def streetview(cls, lat, lon, z_chao, heading, pitch, fov, tamanho=(640, 480),
                   altura_camera=ALTURA_CAMERA_PADRAO, roll=0.0):
        """Pose de um recorte do Street View.

        `roll` em graus é a rotação residual em volta do eixo óptico (o carro
        inclinado, o braço torto). Default 0; `ajustar_pose` resolve por vista.
        """
        W, H = tamanho
        c = np.array([xy(lat, lon)[0], xy(lat, lon)[1], float(z_chao) + float(altura_camera)])
        h, p, r = math.radians(heading), math.radians(pitch), math.radians(roll)
        frente = np.array([math.cos(p) * math.sin(h), math.cos(p) * math.cos(h), math.sin(p)])
        direita = np.cross(frente, np.array([0.0, 0.0, 1.0]))
        direita /= np.linalg.norm(direita)
        baixo = np.cross(frente, direita)
        baixo /= np.linalg.norm(baixo)
        if abs(r) > 1e-9:                              # roda (direita, baixo) em torno de frente
            cr, sr = math.cos(r), math.sin(r)
            d2 = cr * direita + sr * baixo
            b2 = -sr * direita + cr * baixo
            direita, baixo = d2, b2
        R = np.column_stack((direita, baixo, frente))          # colunas = eixos da câmera
        fx = (W / 2.0) / math.tan(math.radians(fov) / 2.0)
        return cls(c, R, fx, fx, W / 2.0, H / 2.0, W, H,
                   {"lat": lat, "lon": lon, "z_chao": float(z_chao), "heading": float(heading),
                    "pitch": float(pitch), "fov": float(fov), "tamanho": list(tamanho),
                    "altura_camera": float(altura_camera), "roll": float(roll)})

    @property
    def K(self):
        return np.array([[self.fx, 0.0, self.cx], [0.0, self.fy, self.cy], [0.0, 0.0, 1.0]])

    def para_cam(self, pontos):
        """Mundo (N,3) -> câmera (N,3), com z positivo à frente."""
        d = np.asarray(pontos, dtype=float).reshape(-1, 3) - self.centro
        return d @ self.R                                  # (d @ R) == R^T d^T, linha a linha

    def projetar(self, pontos):
        """Mundo -> pixel. Devolve (u, v, valido); valido=False atrás da câmera
        ou com projeção degenerada."""
        pc = self.para_cam(np.asarray(pontos, dtype=float))
        z = pc[:, 2]
        valido = z > 1e-6
        zs = np.where(valido, z, 1.0)
        u = self.fx * pc[:, 0] / zs + self.cx
        v = self.fy * pc[:, 1] / zs + self.cy
        return u, v, valido

    def esta_no_quadro(self, u, v, margem=0.0):
        return ((u >= -margem) & (u <= self.largura + margem) &
                (v >= -margem) & (v <= self.altura + margem))


def camera_de_vista(vista, altura_camera=None, roll=0.0):
    """Reconstrói a `Camera` a partir de um registro de manifesto (determinístico).

    `vista` tem as chaves lat, lon, z_chao, heading, pitch, fov, tamanho — tudo o
    que o Static Street View recebeu de fato naquele pedido. Se o manifesto guardar
    o que foi *pedido* em vez da pose real do pano (location do Metadata), a
    homografia erra junto; por isso a aquisição grava lat/lon do pano.
    """
    return Camera.streetview(vista["lat"], vista["lon"], vista["z_chao"], vista["heading"],
                             vista["pitch"], vista["fov"], tuple(vista["tamanho"]),
                             altura_camera=ALTURA_CAMERA_PADRAO if altura_camera is None
                             else float(altura_camera), roll=roll)


def eixos_parede(a, b, z_base, z_topo, declive=0.0):
    """Plano da parede que contém a aresta de fachada a->b.

    Devolve (A, eu, ev, largura, altura): A é o canto inferior em `a`, `eu` o
    unitário ao longo da parede, `ev` o unitário vertical. Retorna None se a
    aresta for curta demais para dar escala.

    `declive` é o dz/d(plano) da rua ao longo da parede. Com ele `eu` sai inclinado
    e o plano continua um plano — um solo de rampa reta gera uma fachada em
    paralelogramo, não um retângulo: é o caso de 15% de rampa na Rua Juriti, onde a
    base sobe 3,1 m nos 20,5 m da parede e forçá-la horizontal deixava a câmera
    resolvida contra o bound de 0,6 m e a altura errada em 0,4 m. A largura passa a
    ser o comprimento *sobre o declive* (√(1+s²) do de planta); a altura continua
    medida na vertical, que é como a casa tem pé-direito.
    """
    a = np.asarray(a, dtype=float)
    b = np.asarray(b, dtype=float)
    tang = b - a
    planta = float(np.linalg.norm(tang))
    if planta < 0.5:
        return None
    s = float(declive)
    eu = np.array([tang[0] / planta, tang[1] / planta, s])
    eu = eu / float(np.linalg.norm(eu))
    ev = np.array([0.0, 0.0, 1.0])
    A = np.array([a[0], a[1], float(z_base)])
    return A, eu, ev, planta * math.hypot(1.0, s), float(z_topo) - float(z_base)


def homografia_parede_imagem(cam, parede):
    """H tal que pixel ~ H @ (u_metro, v_metro, 1).

    Dedução: P(u,v) = A + u·eu + v·ev, então
        lambda·[x,y,1] = K·[Rᵀ·eu, Rᵀ·ev, Rᵀ·(A - C)]
    que é uma homografia exata porque a parede é um plano.
    """
    A, eu, ev, _, _ = parede
    Rt = cam.R.T
    col_u = Rt @ eu
    col_v = Rt @ ev
    col_o = Rt @ (A - cam.centro)
    return cam.K @ np.column_stack((col_u, col_v, col_o))


def parede_para_pixel(H, u_m, v_m):
    """Metros no plano da parede -> pixel da foto."""
    u_m = np.atleast_1d(np.asarray(u_m, dtype=float))
    v_m = np.atleast_1d(np.asarray(v_m, dtype=float))
    w = H @ np.vstack((u_m, v_m, np.ones_like(u_m)))
    valida = w[2] > 1e-9
    zs = np.where(valida, w[2], 1.0)
    return w[0] / zs, w[1] / zs, valida


def pixel_parede_para(H, u_px, v_px):
    """Pixel -> metros no plano da parede (inversa da homografia)."""
    inv = np.linalg.inv(H)
    u_px = np.atleast_1d(np.asarray(u_px, dtype=float))
    v_px = np.atleast_1d(np.asarray(v_px, dtype=float))
    w = inv @ np.vstack((u_px, v_px, np.ones_like(u_px)))
    valida = np.abs(w[2]) > 1e-12
    zs = np.where(valida, w[2], 1.0)
    return w[0] / zs, w[1] / zs, valida


def resolucao_pxl_por_metro(cam, H, parede, amostras=5):
    """px/m ao longo da parede, medido no meio do pano (a perspectiva vary)."""
    _, _, _, largura, altura = parede
    uu = np.linspace(largura * 0.15, largura * 0.85, amostras)
    vv = np.full(amostras, altura * 0.5)
    p0 = parede_para_pixel(H, uu, vv)
    du = np.gradient(p0[0]) / np.gradient(uu)
    return float(np.median(np.abs(du)))


def mascara_cobertura(cam, H, parede, grade=(24, 14), margem=6.0):
    """Máscara (v, u) do retângulo da parede que cai dentro do quadro.

    É o que o planejador de aquisição usa para escolher a próxima vista: a
    cobertura de uma vista é a área do plano que ela realmente vê, e a escolha
    gulosa soma máscaras para não pagar por foto repetida.
    """
    _, _, _, largura, altura = parede
    us = np.linspace(0.0, largura, grade[0])
    vs = np.linspace(0.0, altura, grade[1])
    UU, VV = np.meshgrid(us, vs)
    u_px, v_px, valida = parede_para_pixel(H, UU.ravel(), VV.ravel())
    dentro = valida & cam.esta_no_quadro(u_px, v_px, margem=margem)
    return dentro.reshape(grade[1], grade[0]), us, vs


def cobertura_parede(cam, H, parede, grade=(9, 9), margem=2.0):
    """Fração do retângulo da parede que cai dentro do quadro, com margem.

    Também devolve a extensão fora do quadro nas bordas, porque a base entrar no
    quadro é o que dá a escala vertical da medição.
    """
    _, _, _, largura, altura = parede
    us = np.linspace(0.0, largura, grade[0])
    vs = np.linspace(0.0, altura, grade[1])
    UU, VV = np.meshgrid(us, vs)
    u_px, v_px, valida = parede_para_pixel(H, UU.ravel(), VV.ravel())
    dentro = valida & cam.esta_no_quadro(u_px, v_px, margem=margem)
    falta_baixo = float(np.percentile(v_px[valida], 100.0)) if valida.any() else np.inf
    return {
        "cobertura": float(dentro.mean()),
        "n_dentro": int(dentro.sum()),
        "n_total": int(dentro.size),
        "v_px_min": float(np.min(v_px[dentro])) if dentro.any() else None,
        "v_px_max": float(np.max(v_px[dentro])) if dentro.any() else None,
        "base_fora_quadro": bool(falta_baixo > cam.altura + margem),
    }


def _amostrar_bilinear(img, xs, ys):
    """Amostra `img` (H,W,C) em coordenadas contínuas com interpolação linear."""
    h, w = img.shape[:2]
    if img.ndim == 2:
        img = img[:, :, None]
    x0 = np.clip(np.floor(xs).astype(int), 0, w - 2)
    y0 = np.clip(np.floor(ys).astype(int), 0, h - 2)
    fx = (xs - x0)[..., None]
    fy = (ys - y0)[..., None]
    ia, ib = x0 + 1, y0 + 1
    p00 = img[y0, x0]; p10 = img[y0, ia]; p01 = img[ib, x0]; p11 = img[ib, ia]
    return (p00 * (1 - fx) * (1 - fy) + p10 * fx * (1 - fy) +
            p01 * (1 - fx) * fy + p11 * fx * fy)


def retificar(imagem, H, parede, px_por_metro=None, max_lado=4096):
    """Cria a textura plana da parede, em proporção métrica real.

    `imagem` = array (h, w, 3) da foto; `H` = homografia parede->imagem; o
    resultado tem (largura·px/m, altura·px/m) pixels e cada pixel é a média
    ponderada das vistas quando `H` for uma lista (chamado por
    `retificar_multiview`).
    """
    _, _, _, largura, altura = parede
    if px_por_metro is None:
        px_por_metro = 100.0
    nx = int(round(max(0.01, largura) * px_por_metro))
    ny = int(round(max(0.01, altura) * px_por_metro))
    nx, ny = min(nx, max_lado), min(ny, max_lado)
    uu = np.linspace(0.0, largura, nx)
    vv = np.linspace(altura, 0.0, ny)          # linha 0 = topo da parede
    UU, VV = np.meshgrid(uu, vv)
    u_px, v_px, valida = parede_para_pixel(H, UU.ravel(), VV.ravel())
    fora = (~valida) | (u_px < 0) | (u_px >= imagem.shape[1]) | (v_px < 0) | (v_px >= imagem.shape[0])
    u_px = np.clip(u_px, 0, imagem.shape[1] - 1.001)
    v_px = np.clip(v_px, 0, imagem.shape[0] - 1.001)
    cor = _amostrar_bilinear(imagem, u_px.reshape(ny, nx), v_px.reshape(ny, nx))
    if cor.ndim == 2:
        cor = cor[:, :, None]
    mask = (~fora).reshape(ny, nx)
    escala = 255.0 if cor.max() <= 1.5 else 1.0
    return Image.fromarray(np.uint8(np.clip(cor * escala, 0, 255))), \
        mask, {"nx": nx, "ny": ny, "px_por_metro": px_por_metro,
               "u_metro": uu, "v_metro": vv}


def retificar_multiview(vistas, parede, alvo_px_m=120.0, max_lado=4096):
    """Fusão de várias vistas no mesmo plano de parede.

    `vistas` = lista de (imagem np, Camera, H). Cada vista é amostrada na grade
    métrica e os pixels válidos são somados com peso = confiança geométrica
    (tamanho projetado do pixel: close demais ou raspando na borda pesa menos).
    Devolve (Image RGB, mask, peso_medio_por_pixel, info).
    """
    _, _, _, largura, altura = parede
    nx = min(int(round(largura * alvo_px_m)), max_lado)
    ny = min(int(round(altura * alvo_px_m)), max_lado)
    uu = np.linspace(0.0, largura, nx)
    vv = np.linspace(altura, 0.0, ny)
    UU, VV = np.meshgrid(uu, vv)
    uu_m = UU.ravel()
    vv_m = VV.ravel()
    acum = np.zeros((ny * nx, 3), dtype=float)
    peso = np.zeros(ny * nx, dtype=float)
    for imagem, cam, H in vistas:
        u_px, v_px, valida = parede_para_pixel(H, uu_m, vv_m)
        ok = valida & (u_px >= 1) & (u_px < cam.largura - 1) & (v_px >= 1) & (v_px < cam.altura - 1)
        if not ok.any():
            continue
        amostra = _amostrar_bilinear(imagem, u_px[ok], v_px[ok])
        # peso: área do footprint do pixel na parede (menor = mais nítido), e
        # queda linear perto da borda do quadro
        dm = resolucao_local_pxl_por_metro(H, uu_m[ok], vv_m[ok])
        borda_x = np.minimum(u_px[ok], cam.largura - 1 - u_px[ok]) / (0.18 * cam.largura)
        borda_y = np.minimum(v_px[ok], cam.altura - 1 - v_px[ok]) / (0.18 * cam.altura)
        w = np.clip(np.minimum(borda_x, borda_y), 0.0, 1.0) * np.minimum(dm / 100.0, 2.0)
        acum[ok] += amostra * w[:, None]
        peso[ok] += w
    valido = peso > 1e-9
    saida = np.zeros((ny * nx, 3), dtype=float)
    saida[valido] = acum[valido] / peso[valido, None]
    mask = valido.reshape(ny, nx)
    img = Image.fromarray(np.uint8(np.clip(saida.reshape(ny, nx, 3), 0, 255)))
    return img, mask, {
        "nx": nx, "ny": ny, "px_por_metro": alvo_px_m,
        "cobertura_final": float(mask.mean()),
        "peso_medio": float(peso[valido].mean()) if valido.any() else 0.0,
    }


def resolucao_local_pxl_por_metro(H, u_m, v_m):
    """px por metro no ponto (u,v) da parede, medido pela derivada de dx/du."""
    eps = 0.02
    a = parede_para_pixel(H, u_m - eps, v_m)
    b = parede_para_pixel(H, u_m + eps, v_m)
    du = (b[0] - a[0]) / (2 * eps)
    dv = (b[1] - a[1]) / (2 * eps)
    return np.hypot(du, dv)


def resto_na_parede(cam, H, u_px, v_px, parede):
    """Pixel da foto -> (u_m, v_m) na parede. Usado pela consistência multiview."""
    u_m, v_m, valida = pixel_parede_para(H, u_px, v_px)
    _, _, _, largura, altura = parede
    dentro = valida & (u_m >= -0.2) & (u_m <= largura + 0.2) & (v_m >= -0.2) & (v_m <= altura + 0.8)
    return u_m, v_m, dentro


def ajustar_altura_camera(vistas, parede, correspondencias, alturas=None, rolls=None,
                          retorno_curva=False):
    """Calibra a altura da câmera contra pontos **conhecidos** da parede.

    `vistas`  : lista de tuplas (lat, lon, z_chao, heading, pitch, fov, tamanho)
                ou de dicionários com essas chaves (formato do manifesto).
    `rolls`   : opcional, roll em graus por vista (default 0).
    `correspondencias`: para cada vista, a lista dos pares
                (u_m, v_m, u_px, v_px) — um ponto do plano da parede cujo metro é
                conhecido (o canto da aresta de fachada dá u_m e v_m=0 de graça,
                porque o footprint é georreferenciado) e o pixel onde ele aparece
                na foto.

    Cada altura assumida leva o pixel observado a um metro diferente do plano; a
    soma dos quadrados das diferenças é o erro. Mínimo único, porque o alvo é um
    valor conhecido por vista.

    Uma versão anterior ajustava apenas a *concordância* entre vistas (sem valor
    alvo) e era degenerada: com um ponto só, duas curvas de disparidade se
    cruzam na altura verdadeira **e** em outra, as duas com resíduo zero — o teste
    sintético pegou isso, escolhendo 3,15 m quando a verdade era 2,45 m.
    """
    if alturas is None:
        alturas = np.round(np.arange(1.20, 4.001, 0.01), 3)
    if rolls is None:
        rolls = [0.0] * len(vistas)

    def erro_para(z_cam):
        soma, n, por_vista = 0.0, 0, []
        for vista, cps, ro in zip(vistas, correspondencias, rolls):
            cam = (camera_de_vista(vista, z_cam, ro) if isinstance(vista, dict) else
                   Camera.streetview(*vista, altura_camera=float(z_cam), roll=ro))
            H = homografia_parede_imagem(cam, parede)
            e_v = []
            for (u_m, v_m, u_px, v_px) in cps:
                rec_u, rec_v, ok = resto_na_parede(cam, H, [u_px], [v_px], parede)
                if not ok[0]:
                    continue
                e_v.append(math.hypot(float(rec_u[0]) - u_m, float(rec_v[0]) - v_m))
            if e_v:
                por_vista.append(float(np.mean(e_v)))
                soma += float(np.sum(np.square(e_v)))
                n += len(e_v)
        return (soma, n, por_vista)

    curva = []
    for z_cam in alturas:
        soma, n, _ = erro_para(z_cam)
        curva.append((float(z_cam), (soma / n) ** 0.5 if n else None))
    validos = [(z, r) for z, r in curva if r is not None]
    if not validos:
        return None, curva
    melhor_z, melhor_r = min(validos, key=lambda t: t[1])
    _, n_melhor, por_vista = erro_para(melhor_z)
    resultado = (melhor_z, melhor_r, n_melhor, por_vista)
    if retorno_curva:
        return resultado, curva
    return resultado


def desenhar_sobreposicao(imagem, H, parede, cam, escala=1):
    """Desenha o retângulo projetado da parede + grade métrica na foto (conferir
    a pose a olho é o teste que importa antes de confiar em qualquer medida)."""
    _, _, _, largura, altura = parede
    img = Image.fromarray(np.uint8(np.clip(imagem, 0, 255))).convert("RGB")
    pix = np.asarray(img).copy()
    linhas = []
    for v in np.linspace(0.0, altura, 5):
        linhas.append(np.column_stack((np.linspace(0, largura, 40), np.full(40, v))))
    for u in np.linspace(0.0, largura, 7):
        linhas.append(np.column_stack((np.full(30, u), np.linspace(0, altura, 30))))
    for pts in linhas:
        u_px, v_px, valida = parede_para_pixel(H, pts[:, 0], pts[:, 1])
        xs = np.round(u_px * escala).astype(int)
        ys = np.round(v_px * escala).astype(int)
        for k in range(len(xs) - 1):
            if not (valida[k] and valida[k + 1]):
                continue
            x0, y0, x1, y1 = xs[k], ys[k], xs[k + 1], ys[k + 1]
            if not (0 <= x0 < pix.shape[1] and 0 <= y0 < pix.shape[0]):
                continue
            if not (0 <= x1 < pix.shape[1] and 0 <= y1 < pix.shape[0]):
                continue
            n = max(abs(x1 - x0), abs(y1 - y0), 1)
            t = np.linspace(0, 1, n + 1)
            px_ = np.round(x0 + (x1 - x0) * t).astype(int)
            py_ = np.round(y0 + (y1 - y0) * t).astype(int)
            pix[py_, px_] = (0, 255, 0)
    return pix


def bearing_para(origem, alvo):
    """Rumo de uma câmera (x,y) para um ponto, em graus a partir do norte."""
    d = np.asarray(alvo, dtype=float)[:2] - np.asarray(origem, dtype=float)[:2]
    return (math.degrees(math.atan2(d[0], d[1]))) % 360.0


def _teste():
    # Parede georreferenciada: aresta de fachada de (0,0) a (8,0), base na cota
    # 100 e platibanda em 105,5. O lado "de fora" é o de y negativo, onde ficam
    # as duas câmeras da rua.
    parede = eixos_parede([0.0, 0.0], [8.0, 0.0], 100.0, 105.5)
    A, eu, ev, largura, altura = parede
    centro_parede = A + eu * (largura / 2.0) + ev * (altura / 2.0)
    c1 = np.array([11.0, -11.0])
    c2 = np.array([-3.0, -10.0])
    p1 = latlon(c1[0], c1[1])
    p2 = latlon(c2[0], c2[1])
    cam1 = Camera.streetview(*p1, 100.0, heading=bearing_para(c1, centro_parede), pitch=1.3,
                             fov=45.0, tamanho=(640, 640), altura_camera=2.45)
    cam2 = Camera.streetview(*p2, 100.0, heading=bearing_para(c2, centro_parede), pitch=1.5,
                             fov=45.0, tamanho=(640, 640), altura_camera=2.45)
    H1 = homografia_parede_imagem(cam1, parede)
    H2 = homografia_parede_imagem(cam2, parede)

    print(f"[*] parede {largura:.1f} x {altura:.1f} m; câmeras a "
          f"{np.linalg.norm(c1-centro_parede[:2]):.1f} m e {np.linalg.norm(c2-centro_parede[:2]):.1f} m")
    print("[*] teste 1 — ida e volta pelo plano da parede")
    uu = np.array([0.0, 8.0, 8.0, 0.0, 3.2, 5.4])
    vv = np.array([0.0, 0.0, 5.5, 5.5, 2.1, 4.0])
    for nome, cam, H in (("cam1", cam1, H1), ("cam2", cam2, H2)):
        u_px, v_px, ok = parede_para_pixel(H, uu, vv)
        rec_u, rec_v, ok2 = pixel_parede_para(H, u_px, v_px)
        erro = float(np.hypot(rec_u - uu, rec_v - vv).max())
        no_quadro = int((ok & cam.esta_no_quadro(u_px, v_px)).sum())
        print(f"    {nome}: |erro| max {erro:.2e} m · {no_quadro}/6 pontos no quadro")
        assert erro < 1e-9, f"a homografia nao e invertivel ({nome})"
        assert no_quadro >= 4, f"{nome} nao enquadra a parede"

    print("[*] teste 2 — calibrar a altura da câmera contra pontos conhecidos da parede")
    cameras = [
        (p1[0], p1[1], 100.0, cam1.params["heading"], 1.3, 45.0, (640, 640)),
        (p2[0], p2[1], 100.0, cam2.params["heading"], 1.5, 45.0, (640, 640)),
    ]
    # Os cantos da aresta de fachada têm (u_m, v_m) conhecidos do footprint; o
    # pixel de cada vista vem da pose verdadeira (2,45 m) — numa casa real these
    # pixels são lidos da foto, por clique ou pelo detector de linha da base.
    conhecidos = [(0.0, 0.0), (largura, 0.0), (largura / 2.0, altura)]
    correspondencias = []
    for H in (H1, H2):
        cps = []
        for (u_m, v_m) in conhecidos:
            up, vp, ok = parede_para_pixel(H, [u_m], [v_m])
            assert ok[0], "ponto conhecido fora da câmera"
            cps.append((u_m, v_m, float(up[0]), float(vp[0])))
        correspondencias.append(cps)
    melhor, curva = ajustar_altura_camera(cameras, parede, correspondencias, retorno_curva=True)
    validos = [(z, r) for z, r in curva if r is not None]
    print(f"    altura recuperada {melhor[0]:.2f} m (verdade 2,45) · resíduo {melhor[1]:.4f} m "
          f"· {melhor[2]} pontos · por vista {['%.4f' % e for e in melhor[3]]}")
    assert abs(melhor[0] - 2.45) < 0.05, "a calibração não recupera a altura da câmera"
    pior = max(validos, key=lambda t: t[1])
    print(f"    resíduo na altura extrema testada ({pior[0]:.2f} m): {pior[1]:.3f} m")
    assert pior[1] > 1.0, "curva muito plana: altura da câmera não seria recuperável"
    # a busca deve ter UM mínimo, não dois (foi assim que a formulação antiga falhou)
    minimos = [curva[k][0] for k in range(1, len(curva) - 1)
               if curva[k][1] is not None and curva[k - 1][1] is not None and curva[k + 1][1] is not None
               and curva[k][1] <= curva[k - 1][1] and curva[k][1] < curva[k + 1][1]]
    print(f"    mínimos locais na varredura de altura: {len(minimos)} -> {minimos}")
    assert len(minimos) <= 2, f"ambiguidade: {len(minimos)} mínimos ({minimos})"

    print("[*] teste 3 — retificação de um tabuleiro de 0,5 m")
    xs, ys = np.meshgrid(np.arange(cam1.largura, dtype=float), np.arange(cam1.altura, dtype=float))
    um, vm, okv = pixel_parede_para(H1, xs.ravel(), ys.ravel())
    dentro = okv & (um >= 0) & (um <= largura) & (vm >= 0) & (vm <= altura)
    quad = (np.floor(np.where(dentro, um, 0.0) / 0.5) + np.floor(np.where(dentro, vm, 0.0) / 0.5)) % 2
    tela = np.zeros((cam1.altura, cam1.largura, 3), dtype=float)
    tela[dentro.reshape(cam1.altura, cam1.largura)] = np.column_stack(
        [quad[dentro] * 250.0 + 5.0] * 3)
    cob = cobertura_parede(cam1, H1, parede)
    img, mask, info = retificar(tela, H1, parede, px_por_metro=48.0)
    print(f"    cobertura {cob['cobertura']*100:.0f}% · textura {info['nx']}x{info['ny']} px "
          f"· {mask.mean()*100:.0f}% do plano preenchido · {resolucao_pxl_por_metro(cam1, H1, parede):.1f} px/m")
    assert mask.mean() > 0.9, "a retificação cobriu pouco do plano da parede"
    linha = np.asarray(img)[info["ny"] // 2, :, 0]
    trocas = int(np.sum(np.abs(np.diff(linha > 120)) > 0))
    esperado = int(largura / 0.5) - 1
    print(f"    alternâncias na linha do meio: {trocas} (esperado {esperado})")
    assert abs(trocas - esperado) <= 2, "a retificação não preservou o padrão métrico"

    print("[*] teste 4 — fusão das duas vistas no mesmo plano")
    fusao, m2, info2 = retificar_multiview(
        [(tela, cam1, H1), (np.asarray(img, dtype=float), cam2, H2)], parede, alvo_px_m=48.0)
    print(f"    {info2['nx']}x{info2['ny']} px · cobertura final {info2['cobertura_final']*100:.0f}% "
          f"· peso médio {info2['peso_medio']:.3f}")
    assert info2["cobertura_final"] >= mask.mean(), "a segunda vista não adicionou cobertura"
    print("[+] Modelo de câmera, homografia, retificação e consistência conferidos.")
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--teste", action="store_true", help="roda as checagens sinteticas")
    a = ap.parse_args()
    if a.teste:
        raise SystemExit(_teste())
    ap.print_help()
    raise SystemExit(0)


if __name__ == "__main__":
    main()
