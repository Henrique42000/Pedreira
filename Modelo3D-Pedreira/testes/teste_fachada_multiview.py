#!/usr/bin/env python3
"""Teste sintético do ciclo foto -> fachada 3D, sem rede e sem foto real.

Cenário: uma parede de 9,00 x 4,30 m com a base na cota exata 100,00, fotografada
por dois panos cuja altura de câmera **não** é a que o pipeline assume (2,35 e
2,60 m contra os 2,45 m nominal), com um erro de 0,30 m na cota da base que vem do
relevo modelado. A foto é gerada pela própria homografia, então cada aresta desenhada
está no pixel previsto — o que permite cobrar do detector precisão em sub-pixel e da
calibração a recuperação das alturas.

O que é cobrado:
  1. o canto detectado bate com o canto projetado a < 1,2 px;
  2. `resolver_pose` recupera `b = z_cam - z_base` de cada pano, que é o que a foto de
     um plano realmente determina; o nível absoluto **não** é observável, então a cota
     fica a do relevo modelado (errada de propósito aqui) e a altura de câmera herda
     esse erro 1:1, sem contaminar a geometria da parede;
  3. a textura fundida está **registrada** em metros: a porta e a janela aparecem
     onde o plano diz, não só "uma textura parecida";
  4. a altura medida da parede sai de dentro da foto (4,30 m), não do chute 3,90 m, e
     as duas medições (linha do contorno e cantos do topo) concordam;
  5. o laudo reprova sozinho quando resta uma única vista (multiview inviável);
  6. o planejador de aquisição cobre a parede com poucas vistas e sempre enquadra a
     linha da base.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import fachada_multiview as FM            # noqa: E402
import reconstruir_fachada as RF          # noqa: E402
from fachada_foto import (Camera, bearing_para, camera_de_vista, eixos_parede,  # noqa: E402
                          homografia_parede_imagem, latlon, parede_para_pixel,
                          pixel_parede_para)

PASTA = Path(__file__).resolve().parent / "saida_fachada_multiview"
BID = "casa-sintetica-0001"

L_TRUE = 9.00
H_TRUE = 4.30
Z_BASE_TRUE = 100.00
Z_CAM_TRUE = {"panoA": 2.35, "panoB": 2.60}
Z_CHAO = {"panoA": 99.75, "panoB": 99.80}
H_SUP = 3.90                 # o chute do gerador, que a medição tem de desfazer
Z_BASE_ASSUMIDA = Z_BASE_TRUE + 0.30


def parede_true():
    return eixos_parede([0.0, 0.0], [L_TRUE, 0.0], Z_BASE_TRUE, Z_BASE_TRUE + H_TRUE)


def cam_pano(nome, alvo, pitch):
    c = CAM_XY[nome]
    lat, lon = latlon(c[0], c[1])
    return Camera.streetview(lat, lon, Z_CHAO[nome], heading=bearing_para(c, alvo), pitch=pitch,
                             fov=50.0, tamanho=(640, 640), altura_camera=Z_CAM_TRUE[nome])


CAM_XY = {"panoA": np.array([2.0, -12.0]), "panoB": np.array([8.0, -13.0])}


def sintetizar(cam, semente=7):
    """Foto sintética: cada região é definida pelas coordenadas métricas do plano."""
    parede = parede_true()
    H = homografia_parede_imagem(cam, parede)
    W, Hh = cam.largura, cam.altura
    xs, ys = np.meshgrid(np.arange(W, dtype=float), np.arange(Hh, dtype=float))
    u, v, ok = pixel_parede_para(H, xs.ravel(), ys.ravel())
    u = np.where(ok, u, np.nan)
    v = np.where(ok, v, np.nan)
    img = np.full((v.size, 3), 210.0)
    # céu acima da cornija
    img[v > H_TRUE] = (206, 214, 224)
    # rua/passeio abaixo da base: só juntas verticais, para não criar linha horizontal
    rua = v <= 0.0
    img[rua] = (112, 112, 114)
    img[rua & (np.mod(u, 1.2) < 0.022)] = (96, 96, 99)
    # parede: reboco claro com fiadas a cada 0,30 m (contraste menor que a base)
    parede_ok = (~rua) & (v <= H_TRUE - 0.25) & (u >= 0.0) & (u <= L_TRUE)
    img[parede_ok] = (186, 176, 160)
    img[parede_ok & (np.mod(v, 0.30) < 0.018)] = (152, 142, 130)
    # topos de empena e paredes de volta, para as quinas dos cantos serem reais
    volta = (~rua) & (v <= H_TRUE) & ((u < 0.0) | (u > L_TRUE))
    img[volta] = (122, 116, 108)
    # cornija escura encimada por céu claro: a linha do topo que queremos medir
    cornija = (v > H_TRUE - 0.25) & (v <= H_TRUE) & (u >= -0.15) & (u <= L_TRUE + 0.15)
    img[cornija] = (98, 92, 86)
    # porta e janela em posições métricas exatas (cobradas no registro da textura)
    porta = (u >= 3.40) & (u <= 4.40) & (v >= 0.0) & (v <= 2.05)
    img[porta] = (74, 52, 36)
    caixilho = (u >= 6.00) & (u <= 7.40) & (v >= 1.60) & (v <= 2.60)
    img[caixilho] = (48, 66, 78)
    img[caixilho & ((np.abs(u - 6.00) < 0.05) | (np.abs(u - 7.40) < 0.05) |
                    (np.abs(v - 1.60) < 0.05) | (np.abs(v - 2.60) < 0.05))] = (232, 230, 224)
    rng = np.random.default_rng(semente)
    img = np.clip(img + rng.normal(0, 2.2, img.shape), 0, 255)
    return img.reshape(Hh, W, 3)


def montar_casa(n_vistas=2):
    PASTA.mkdir(parents=True, exist_ok=True)
    (PASTA / BID).mkdir(parents=True, exist_ok=True)
    RF.FACHADAS = PASTA
    alvo = np.array([L_TRUE / 2.0, 0.0])
    panos, vistas = [], []
    nomes = ["panoA", "panoB"][:n_vistas]
    for i, nome in enumerate(nomes):
        c = CAM_XY[nome]
        lat, lon = latlon(c[0], c[1])
        cam = cam_pano(nome, alvo, pitch=3.0 if nome == "panoA" else -1.0)
        nome_arq = f"v{i:02d}_{nome}.jpg"
        Image.fromarray(np.uint8(sintetizar(cam, semente=11 + i))).save(PASTA / BID / nome_arq)
        panos.append({"pano_id": nome, "lat": lat, "lon": lon, "xy": c, "z_chao": Z_CHAO[nome],
                      "dist_aresta": float(np.linalg.norm(c - alvo)), "date": "2025-08"})
        vistas.append({"arquivo": f"testes/saida_fachada_multiview/{BID}/{nome_arq}",
                      "pano_id": nome, "lat": lat, "lon": lon, "z_chao": Z_CHAO[nome],
                      "heading": cam.params["heading"], "pitch": cam.params["pitch"],
                      "fov": 50.0, "tamanho": [640, 640], "baixada": True,
                      "dist_parede_m": float(np.linalg.norm(c - alvo))})
    man = {"building_id": BID, "rua": "Rua Sintética",
           "aresta_local_m": [[0.0, 0.0], [L_TRUE, 0.0]],
           "comprimento_aresta_m": L_TRUE, "altura_parede_suposta_m": H_SUP,
           "cota_base_m": Z_BASE_ASSUMIDA,
           "panos": [{k: v for k, v in p.items() if k != "xy"} for p in panos],
           "vistas": vistas}
    json.dump(man, open(PASTA / BID / "manifest.json", "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    return man, panos


def checar_detector(panos, folga=1.2):
    parede = parede_true()
    pior = 0.0
    for i, nome in enumerate(["panoA", "panoB"]):
        cam = cam_pano(nome, np.array([L_TRUE / 2.0, 0.0]), pitch=3.0 if nome == "panoA" else -1.0)
        H_true = homografia_parede_imagem(cam, parede)
        # pose nominal (2,45 m) é o que o pipeline usa na primeira passada
        lat, lon = latlon(CAM_XY[nome][0], CAM_XY[nome][1])
        cam_nom = camera_de_vista({"lat": lat, "lon": lon, "z_chao": Z_CHAO[nome],
                                   "heading": cam.params["heading"], "pitch": cam.params["pitch"],
                                   "fov": 50.0, "tamanho": [640, 640]})
        H_nom = homografia_parede_imagem(cam_nom, parede)
        img = sintetizar(cam, semente=11 + i)
        gx, gy = RF.gradientes(RF.luminancia(img))
        for (u_m, v_m, su, sv) in [(0.0, 0.0, 1, 1), (L_TRUE, 0.0, -1, 1)]:
            uh, vh = RF.directions_locais(H_nom, u_m, v_m)
            x, y, ok = parede_para_pixel(H_nom, [u_m], [v_m])
            r = RF.detectar_canto(gx, gy, float(x[0]), float(y[0]), uh, vh, su, sv)
            assert r is not None, f"canto ({u_m},{v_m}) não detectado na vista {nome}"
            xt, yt, okt = parede_para_pixel(H_true, [u_m], [v_m])
            d = math.hypot(r["u_px"] - float(xt[0]), r["v_px"] - float(yt[0]))
            pior = max(pior, d)
            print(f"    {nome} canto u={u_m:.2f}: ({r['u_px']:.1f},{r['v_px']:.1f}) px "
                  f"previsto ({float(xt[0]):.1f},{float(yt[0]):.1f})  erro {d:.2f} px  "
                  f"nitidez {r['nitidez']:.1f}")
    assert pior < folga, f"detector errou {pior:.2f} px (> {folga})"
    return pior


def main():
    man, panos = montar_casa()
    print(f"[*] casa sintética {BID}: parede {L_TRUE} x {H_TRUE} m, base {Z_BASE_TRUE} m, "
          f"câmeras reais {Z_CAM_TRUE['panoA']} e {Z_CAM_TRUE['panoB']} m, "
          f"cota da base assumida {Z_BASE_ASSUMIDA} m")

    print("[*] 1 — detector de cantos contra o pixel previsto pela homografia")
    pior_px = checar_detector(panos)
    print(f"    pior erro {pior_px:.2f} px")

    print("[*] 2 — ciclo completo (calibração + retificação + medição)")
    laudo = RF.reconstruir(BID, px_metro=110.0)
    cal, med = laudo["calibracao"], laudo["medicao"]
    b_true = {"panoA": Z_CHAO["panoA"] + Z_CAM_TRUE["panoA"] - Z_BASE_TRUE,
              "panoB": Z_CHAO["panoB"] + Z_CAM_TRUE["panoB"] - Z_BASE_TRUE}
    for nome, alvo in Z_CAM_TRUE.items():
        z = cal["alturas_camera_m"][nome]
        b = cal["camera_sobre_a_base_m"][nome]
        z_esperada = alvo + (Z_BASE_ASSUMIDA - Z_BASE_TRUE)   # o erro de nível passa 1:1
        print(f"    {nome}: b=z_cam-z_base recuperado {b:.3f} m (verdade {b_true[nome]:.2f}) "
              f"erro {b - b_true[nome]:+.3f} m  |  altura de câmera {z:.3f} m "
              f"(verdade {alvo:.2f} + o {Z_BASE_ASSUMIDA - Z_BASE_TRUE:+.2f} m do relevo)")
        assert abs(b - b_true[nome]) < 0.03, f"observável b de {nome} errado"
        assert abs(z - z_esperada) < 0.06, f"altura de {nome} fora de 6 cm do esperado"
    print(f"    cota da base: {cal['cota_base_m']:.3f} m (verdade {Z_BASE_TRUE:.2f}) "
          f"· resíduo rms {cal['residuo_rms_m']:.4f} m / {cal['residuo_rms_sigma']:.2f} sigma "
          f"· {cal['n_observacoes']} cantos ({cal['n_cantos_topo']} de topo)")
    # o nível absoluto NÃO é observável numa foto de plano: a cota fica a do relevo
    # modelado (aqui errada de propósito em 0,30 m) e o que importa é a geometria
    # relativa — b por pano e a altura — que tem de bater apesar do erro de nível.
    assert cal["cota_base_m"] == Z_BASE_ASSUMIDA, "a cota não pode ser inventada pelo ajuste"
    assert abs(abs(cal["cota_base_m"] - Z_BASE_TRUE) - 0.30) < 0.01, \
        "esperado: a cota fica o erro do relevo, não corrigida"
    assert cal["cota_base_incerteza_m"] == RF.SIGMA_COTA_BASE_M
    assert cal["residuo_rms_sigma"] < 1.5, "resíduo de pose alto demais"
    assert cal["residuo_rms_m"] < 0.03, "resíduo métrico alto demais"
    assert abs(cal["altura_parede_m"] - H_TRUE) < 0.10, "os cantos do topo não deram a altura"

    print(f"[*] 3 — altura medida dentro da foto: contorno {med['altura_medida_m']:.3f} m, "
          f"cantos {cal['altura_parede_m']:.3f} m (verdade {H_TRUE:.2f}, chute {H_SUP:.2f}) "
          f"· espalhamento {med['altura_desvio_m']:.3f} m "
          f"· base a {med['base_erro_medio_m']:+.3f} m da calibrada")
    assert abs(med["altura_medida_m"] - H_TRUE) < 0.12, "a altura medida não bate com a verdade"
    assert abs(med["base_erro_medio_m"]) < 0.06, "a linha da base detectada não é v=0"

    print("[*] 4 — registro métrico da textura fundida (porta, janela, reboco)")
    txt = np.asarray(Image.open(PASTA / BID / "fachada.png").convert("RGB"), dtype=float)
    ny, nx = txt.shape[:2]
    altura_fachada = laudo["parede_final"]["altura_m"]
    ret = laudo["retificacao"]
    print(f"    fachada.png {nx}x{ny} px para {laudo['comprimento_aresta_m']:.2f} x "
          f"{altura_fachada:.2f} m  ({nx / laudo['comprimento_aresta_m']:.0f} px/m)  "
          f"cobertura do recorte {ret['cobertura_recorte']*100:.0f}%")

    def amostra(u_m, v_m, raio=3):
        i = int(round((altura_fachada - v_m) / altura_fachada * (ny - 1)))
        j = int(round(u_m / laudo["comprimento_aresta_m"] * (nx - 1)))
        bloco = txt[max(i - raio, 0):i + raio + 1, max(j - raio, 0):j + raio + 1]
        return bloco.reshape(-1, 3).mean(axis=0)

    porta, janela, reboco = amostra(3.9, 1.0), amostra(6.7, 2.1), amostra(1.5, 3.2)
    print(f"    porta (3,90;1,00) rgb {porta.round(0)} · janela (6,70;2,10) {janela.round(0)} "
          f"· reboco (1,50;3,20) {reboco.round(0)}")
    assert porta[0] < 120 and porta[0] > porta[2], "a porta não caiu no lugar métrico"
    assert janela[2] > janela[0], "a janela não caiu no lugar métrico"
    assert reboco[0] > 150 and reboco[0] > porta[0] + 40, "o reboco não ficou claro como a foto"

    print(f"[*] 5 — laudo: nível {laudo['nivel']} aprovado={laudo['aprovado']} "
          f"motivos={laudo['motivos']} ressalvas={laudo['ressalvas']} "
          f"· resolução {laudo['resolucao_px_por_metro']['mediana']} px/m "
          f"· cobertura {laudo['retificacao']['cobertura_final']*100:.0f}%")
    # o caso controlado tem de sair A: se ele descer a B, as tolerâncias novas estão
    # pegando ruído que não existe e o laudo deixou de dizer o que é medido
    assert laudo["nivel"] == "A", (f"o caso controlado não é de nível A: "
                                   f"{laudo['motivos']} | {laudo['ressalvas']}")

    print("[*] 6 — reprovamento: uma única vista baixada não é multiview")
    montar_casa(n_vistas=1)
    laudo1 = RF.reconstruir(BID, px_metro=110.0, escrever=False)
    print(f"    aprovado={laudo1['aprovado']} motivos={laudo1['motivos']}")
    assert not laudo1["aprovado"], "uma vista só não deveria ser aceita"

    print("[*] 7 — planejador de aquisição: cobertura da parede com vistas mínimas")
    chao = lambda p: Z_BASE_TRUE - 0.4                                       # noqa: E731
    aresta = {"a": np.array([0.0, 0.0]), "b": np.array([L_TRUE, 0.0]),
              "mid": np.array([L_TRUE / 2.0, 0.0]), "L": L_TRUE, "q": np.array([L_TRUE / 2, -9.0]),
              "u": np.array([1.0, 0.0]), "rua": 9.0, "rua_nome": "Rua Sintética", "i": 0,
              "abertura": 1.0}
    vistas_p, parede_p, cov = FM.planejar_vistas(aresta, panos, chao, H_SUP, z_base=Z_BASE_TRUE)
    print(f"    {len(vistas_p)} vistas para {cov*100:.0f}% do plano "
          f"(parede {parede_p[3]:.1f} x {parede_p[4]:.1f} m)")
    assert cov > 0.6, "o planejador cobriu pouco do plano"
    assert len(vistas_p) <= 6, f"vistas demais para uma parede de {L_TRUE} m"
    for v in vistas_p:
        cam = camera_de_vista(FM.vista_de(v["pano"], v["heading"], v["pitch"], v["z_chao"]))
        H = homografia_parede_imagem(cam, parede_p)
        base, _, _ = FM.mascara_cobertura(cam, H, parede_p, grade=(26, 3), margem=8.0)
        assert base[0].any(), "vista aceita sem a linha da base no quadro"

    montar_casa()
    print(f"[+] Ciclo foto->fachada íntegro: detector {pior_px:.2f} px, pose recuperada, "
          f"altura medida {med['altura_medida_m']:.2f} m e textura registrada em metros.")
    print(f"    artefatos em {PASTA / BID}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
