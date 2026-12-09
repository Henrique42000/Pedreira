#!/usr/bin/env python3
"""Converte relevo editado à mão em delta aplicável pelo gerador.

Lê o terreno que você esculpiu no Blender (`saida/terreno_editado.glb`, `.obj`
ou `.ply`) ou um heightmap editado, alinha com a grade original mesmo se o
Blender tiver trocado os eixos, e escreve:

  saida/relevo_manual.json       deltas em metros por nó da grade
  saida/relevo_manual_dif.png    mapa da diferença (azul = baixou, vermelho = subiu)

Depois:  .venv/Scripts/python.exe gerar_bairro_3d.py --usar-relevo-manual

O delta entra dentro de `alt_bruta()`, então asfalto, sarjeta, meio-fio,
calçada, talude, casas e árvores todos seguem o relevo editado, sem criar
degrau entre camadas.

Uso:
  .venv/Scripts/python.exe aplicar_relevo_manual.py
  .venv/Scripts/python.exe aplicar_relevo_manual.py --de saida/terreno_editado.obj
  .venv/Scripts/python.exe aplicar_relevo_manual.py --heightmap saida/relevo_editado.png
"""
import argparse
import json
from itertools import permutations
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent


def parse():
    p = argparse.ArgumentParser(description="Aplicar relevo editado à mão")
    p.add_argument("--base", default=str(ROOT / "saida" / "relevo_base.json"))
    p.add_argument("--de", default=str(ROOT / "saida" / "terreno_editado.glb"),
                   help="Malha exportada do Blender (glb/obj/ply)")
    p.add_argument("--heightmap", default=None,
                   help="PNG do heightmap editado em vez de malha (usa a grade do --base)")
    p.add_argument("--heightmap-min", type=float, default=None)
    p.add_argument("--heightmap-max", type=float, default=None)
    p.add_argument("--saida", default=str(ROOT / "saida"))
    p.add_argument("--forcar", action="store_true",
                   help="Aceita mesmo se o deslocamento médio indicar erro de escala/eixo")
    return p.parse_args()


def _sinal_permutacao(p):
    inversoes = sum(1 for i in range(3) for j in range(i + 1, 3) if p[i] > p[j])
    return -1.0 if inversoes % 2 else 1.0


def eixo_candidatos():
    """Mapas eixo-arquivo -> eixo-modelo com sinal que o Blender pode gerar.

    6 escolhas de par horizontal x 4 sinais x 2 sinais da cota = 48. Girar a
    malha no Blender é uma rotação rígida (determinante +1), então essas 24
    vêm primeiro; as outras 24 (reflexão, se alguém espelhou no modo edição)
    ficam como último recurso. Sem essa prioridade, qualquer par horizontal
    bom empata com a cota de sinal invertido e o teste escolhe a errado.
    """
    candidatos = []
    for ia, ib in permutations(range(3), 2):
        iu = [k for k in range(3) if k not in (ia, ib)][0]
        for sa in (1.0, -1.0):
            for sb in (1.0, -1.0):
                for su in (1.0, -1.0):
                    rigida = _sinal_permutacao((ia, ib, iu)) * sa * sb * su > 0
                    candidatos.append((1 if rigida else 0, ia, sa, ib, sb, iu, su))
    return candidatos


def plano_horizontal(v, cand):
    _, ia, sa, ib, sb, iu, su = cand
    xy = np.column_stack([v[:, ia] * sa, v[:, ib] * sb])
    return xy, v[:, iu] * su


def melhor_alinhamento(v, base_xy, tol_m):
    """Escolhe a orientação que bate com a grade original e faz o pareamento."""
    melhor = None
    mesmo_total = len(v) == len(base_xy)
    for cand in eixo_candidatos():
        xy, z = plano_horizontal(v, cand)
        if mesmo_total:
            erro = float(np.mean(np.abs(xy - base_xy).sum(axis=1)))
            if not np.isfinite(erro):
                continue
            em_tolerancia = float(np.mean(np.abs(xy - base_xy).max(axis=1) < tol_m))
            alinhe = (-erro, em_tolerancia)
        else:
            arvore = cKDTree(xy)
            d, _ = arvore.query(base_xy, k=1)
            alinhe = (-float(np.median(d)), float(np.mean(d < tol_m)))
        score = (cand[0],) + alinhe
        if melhor is None or score > melhor[0]:
            melhor = (score, cand, xy, z)
    return melhor


def alturas_por_pareamento(v_xy, v_z, base_xy, tol_m):
    arvore = cKDTree(v_xy)
    dist, idx = arvore.query(base_xy, k=1)
    cotas = v_z[idx]
    validas = dist < tol_m
    return cotas, validas, dist


def main():
    a = parse()
    saida = Path(a.saida)
    base_doc = json.load(open(a.base, encoding="utf-8"))
    g = base_doc["grade"]
    nx, ny = int(g["nx"]), int(g["ny"])
    xs = g["x0"] + np.arange(nx) * g["dx"]
    ys = g["y0"] + np.arange(ny) * g["dy"]
    cotas_base = np.asarray(base_doc["cotas_m"], dtype=float).reshape(ny, nx)
    base_xy = np.column_stack([np.tile(xs, ny), np.repeat(ys, nx)])
    tol = float(max(g["dx"], g["dy"])) * 0.75

    if a.heightmap:
        from PIL import Image
        img = Image.open(a.heightmap)
        arr = np.asarray(img, dtype=float)
        if arr.max() <= 256.0:
            vmin = a.heightmap_min if a.heightmap_min is not None else float(base_doc["cota_min_m"])
            vmax = a.heightmap_max if a.heightmap_max is not None else float(base_doc["cota_max_m"])
            cotas = vmin + (arr / 255.0) * (vmax - vmin)
        else:
            vmin = a.heightmap_min if a.heightmap_min is not None else float(base_doc["cota_min_m"])
            vmax = a.heightmap_max if a.heightmap_max is not None else float(base_doc["cota_max_m"])
            cotas = vmin + (arr / 65535.0) * (vmax - vmin)
        cotas = np.asarray(cotas, dtype=float).reshape(ny, nx)
        origem = a.heightmap
        n_alterados = int(cotas.size)
        distancia_max = 0.0
    else:
        malha = trimesh.load(a.de, force="mesh")
        v = np.asarray(malha.vertices, dtype=float)
        score, cand, xy, z = melhor_alinhamento(v, base_xy, tol)
        _, ia, sa, ib, sb, iu, su = cand
        origem = a.de
        por_ordem = len(v) == len(base_xy) and score[2] > 0.999
        if por_ordem:
            cotas = z.reshape(ny, nx)
            n_alterados = int(cotas.size)
            distancia_max = float(np.max(np.abs(xy - base_xy)))
        else:
            cotas_flat, validas, dist = alturas_por_pareamento(xy, z, base_xy, tol)
            cotas = np.where(validas, cotas_flat, cotas_base.ravel()).reshape(ny, nx)
            n_alterados = int(validas.sum())
            distancia_max = float(np.max(dist[validas])) if validas.any() else float("inf")
            if n_alterados < 0.98 * cotas.size:
                print(f"[!] {cotas.size - n_alterados} nós sem vértice correspondente "
                      f"(mantidos da base).")
        letras = "XYZ"
        def _assina(k, s):
            return f"{'-' if s < 0 else ''}{letras[k]}"
        espelhada = "" if cand[0] else "  [!] a malha chegou espelhada (reflexão), não só girada"
        print(f"[+] Orientação reconhecida: modelo x = {_assina(ia, sa)} do arquivo, "
              f"modelo y = {_assina(ib, sb)}, cota = {_assina(iu, su)}. "
              f"Pareamento por {'ordem dos vértices' if por_ordem else 'vizinho mais próximo'}, "
              f"desvio horizontal máx. {distancia_max:.3f} m.{espelhada}")

    delta = cotas - cotas_base
    mediana = float(np.median(np.abs(delta)))
    alterados = int(np.sum(np.abs(delta) > 0.02))
    print(f"[+] Delta do relevo: mediana |d| {mediana*1000:.1f} mm, "
          f"máx. {np.max(np.abs(delta)):.2f} m, {alterados} nós movidos (>2 cm) "
          f"de {delta.size}.")

    if mediana > 5.0 and not a.forcar:
        raise SystemExit("[-] Deslocamento médio acima de 5 m em toda a malha: isso é "
                         "erro de escala/eixo, não escultura. Revise a exportação do "
                         "Blender (unidades em metros, escala 1.0) ou use --forcar.")

    doc = {
        "versao": 1,
        "fonte": origem,
        "aplicado_em": "alt_bruta() do gerar_bairro_3d.py, com --usar-relevo-manual",
        "grade": g,
        "ordem": base_doc["ordem"],
        "deltas_m": [round(float(d), 4) for d in delta.ravel()],
        "cotas_m": [round(float(c), 3) for c in cotas.ravel()],
        "resumo": {"no_alterados": alterados, "delta_max_abs_m": round(float(np.max(np.abs(delta))), 3),
                   "delta_mediano_abs_m": round(mediana, 4)},
    }
    caminho = saida / "relevo_manual.json"
    json.dump(doc, open(caminho, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"[+] {caminho}  ({caminho.stat().st_size/1e6:.1f} MB)")

    from PIL import Image, ImageDraw
    escala = max(float(np.percentile(np.abs(delta), 99.5)), 0.3)
    norm = np.clip(delta / escala, -1.0, 1.0)
    r = np.where(norm > 0, 128 + 127 * norm, 128).astype(np.uint8)
    b = np.where(norm < 0, 128 + 127 * (-norm), 128).astype(np.uint8)
    gcanal = np.where(np.abs(norm) < 0.08, 200, 60).astype(np.uint8)
    rgb = np.dstack([r, gcanal, b])
    imagem = Image.fromarray(rgb).resize((1100, 1100), Image.Resampling.NEAREST)
    d = ImageDraw.Draw(imagem)
    d.rectangle((14, 14, 470, 58), fill=(0, 0, 0))
    d.text((22, 22), f"diferenca de cota  -{escala:.2f} m (azul)  a  +{escala:.2f} m (vermelho)",
           fill=(255, 255, 255))
    caminho_png = saida / "relevo_manual_dif.png"
    imagem.save(caminho_png)
    print(f"[+] {caminho_png}")
    print("[*] Agora rode: .venv/Scripts/python.exe gerar_bairro_3d.py --usar-relevo-manual")


if __name__ == "__main__":
    main()
