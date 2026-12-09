#!/usr/bin/env python3
"""Exporta o relevo do bairro para edição manual (Blender, QGIS ou GIMP).

O `bairro.glb` é gerado por script, então editar a malha direto nele é perdido na
próxima execução. Este script separa o terreno em dois formatos de trabalho:

  saida/terreno_editavel.glb  grade 400x400 de cotas reais (metros), com a
                               ortofoto, para esculpir no Blender
  saida/relevo_base.json      a mesma grade como números, para editar altura
                               em planilha/QGIS ou gerar heightmap

Depois de editar, rode `aplicar_relevo_manual.py` para calcular o delta e
`gerar_bairro_3d.py --usar-relevo-manual` para aplicar o delta em ruas,
calçadas, meio-fio, terreno, casas e árvores ao mesmo tempo.

Uso:
  .venv/Scripts/python.exe exportar_relevo_editavel.py
  .venv/Scripts/python.exe exportar_relevo_editavel.py --sem-textura --heightmap
"""
import argparse
import json
import os
from pathlib import Path

import numpy as np
import trimesh

ROOT = Path(__file__).resolve().parent


def parse():
    p = argparse.ArgumentParser(description="Exportar relevo editável do bairro")
    p.add_argument("--glb", default=str(ROOT / "saida" / "bairro.glb"))
    p.add_argument("--saida", default=str(ROOT / "saida"))
    p.add_argument("--sem-textura", action="store_true",
                   help="Exporta o terreno sem a ortofoto (arquivo muito menor e mais rápido no Blender)")
    p.add_argument("--heightmap", action="store_true",
                   help="Também escreve relevo_base_h16.png (16 bits) para editar em GIMP/Photoshop/QGIS")
    return p.parse_args()


def main():
    a = parse()
    saida = Path(a.saida)
    saida.mkdir(parents=True, exist_ok=True)

    cena = trimesh.load(a.glb, force="scene")
    terreno = cena.geometry.get("terreno")
    if terreno is None:
        raise SystemExit("[-] Malha 'terreno' não encontrada no GLB.")

    v = np.asarray(terreno.vertices, dtype=float)
    xs = np.unique(v[:, 0])
    ys = np.unique(v[:, 1])
    nx, ny = len(xs), len(ys)
    if nx * ny != len(v):
        raise SystemExit(f"[-] Terreno não é uma grade regular ({len(v)} vértices, "
                         f"{nx} x {ny} valores únicos).")

    # A malha do gerador é salva em ordem de linha (y externo, x interno), com
    # x e y crescentes. Confere antes de assumir, senão o delta sai espelhado.
    esperado = np.column_stack([np.tile(xs, ny), np.repeat(ys, nx)])
    if not np.allclose(v[:, :2], esperado, atol=1e-4):
        raise SystemExit("[-] Ordem dos vértices do terreno mudou no GLB; "
                         "atualizar este script para reconstruir a grade.")

    cotas = v[:, 2].reshape(ny, nx)
    dx = float(xs[1] - xs[0]) if nx > 1 else 1.0
    dy = float(ys[1] - ys[0]) if ny > 1 else 1.0
    rotulo = os.path.basename(a.glb)
    centro = json.load(open(saida / "labels.json", encoding="utf-8")).get("centro", {}) if \
        (saida / "labels.json").exists() else {}

    doc = {
        "versao": 1,
        "origem": rotulo,
        "sistema": "modelo Z-up: x = leste (m), y = norte (m), z = cota (m); origem no centro do modelo",
        "centro_lat_lon": [centro.get("lat"), centro.get("lon")],
        "grade": {"nx": nx, "ny": ny, "x0": float(xs[0]), "y0": float(ys[0]),
                  "dx": dx, "dy": dy,
                  "x_min": float(xs[0]), "x_max": float(xs[-1]),
                  "y_min": float(ys[0]), "y_max": float(ys[-1])},
        "ordem": "linha a linha de y crescente, dentro da linha x crescente (identica ao GLB)",
        "cota_min_m": round(float(cotas.min()), 3),
        "cota_max_m": round(float(cotas.max()), 3),
        "cotas_m": [round(float(z), 3) for z in cotas.ravel()],
    }
    caminho_base = saida / "relevo_base.json"
    json.dump(doc, open(caminho_base, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

    malha = trimesh.Trimesh(vertices=v, faces=np.asarray(terreno.faces), process=False)
    if not a.sem_textura and getattr(terreno.visual, "material", None) is not None:
        malha.visual = terreno.visual
    caminho_glb = saida / "terreno_editavel.glb"
    malha.export(caminho_glb)

    print(f"[+] Grade do terreno: {nx} x {ny} (célula {dx:.3f} x {dy:.3f} m), "
          f"cotas {cotas.min():.2f} a {cotas.max():.2f} m.")
    print(f"[+] {caminho_base}  ({caminho_base.stat().st_size/1e6:.1f} MB)")
    print(f"[+] {caminho_glb}  ({caminho_glb.stat().st_size/1e6:.1f} MB, "
          f"{'sem textura' if a.sem_textura else 'com ortofoto'})")

    if a.heightmap:
        from PIL import Image
        h = np.clip(cotas, cotas.min(), cotas.max())
        norm = (h - cotas.min()) / max(float(np.ptp(cotas)), 1e-6)
        png = (norm * 65535.0).astype(np.uint16)
        # PNG 16 bits exige o modo inferido pelo dtype (uint16 -> I;16). Passar
        # mode="I;16" explicitamente quebra no Pillow >= 10, e mode="I" não é
        # gravável em PNG. O viewer comum mostra preto, então a leitura de volta
        # é sempre pelo JSON ao lado (min/max).
        caminho_png = saida / "relevo_base_h16.png"
        Image.fromarray(png).save(caminho_png)
        json.dump({"grade": doc["grade"], "cota_min_m": doc["cota_min_m"],
                   "cota_max_m": doc["cota_max_m"],
                   "normalizacao": "cota = min + (pixel/65535) * (max - min)"},
                  open(saida / "relevo_base_h16.json", "w", encoding="utf-8"),
                  ensure_ascii=False, indent=2)
        print(f"[+] {caminho_png}  (16 bits, cota {doc['cota_min_m']} a {doc['cota_max_m']} m)")

    print("[*] No Blender: File > Import > glTF, gire o objeto -90 no eixo X para ele "
          "ficar deitado, esculpa e exporte como saida/terreno_editado.glb.")


if __name__ == "__main__":
    main()
