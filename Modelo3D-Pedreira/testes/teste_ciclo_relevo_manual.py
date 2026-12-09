"""Confere o ciclo do relevo editado à mão sem precisar do Blender.

    .venv/Scripts/python.exe testes/teste_ciclo_relevo_manual.py

Requer saida/terreno_editavel.glb e saida/relevo_base.json (do
exportar_relevo_editavel.py). Fabrica uma escultura conhecida — morro de +4 m e
calota de -3 m — exporta girada -90° no X como o Blender faria, roda
aplicar_relevo_manual.py e cobra os deltas recuperados.
"""
import json
import os
import subprocess
import sys

import numpy as np
import trimesh

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(ROOT, "saida")
EDITAVEL = os.path.join(SAIDA, "terreno_editavel.glb")
BASE = os.path.join(SAIDA, "relevo_base.json")
# A escultura é inventada, então os artefatos vão para uma pasta de teste:
# nada de falso pode parar em saida/ e ser importado por --usar-relevo-manual.
TESTE = os.path.join(ROOT, "testes", "saida_ciclo_relevo")
DESTINO = os.path.join(TESTE, "terreno_editado.glb")
DELTA = os.path.join(TESTE, "relevo_manual.json")

MORRO = (-260.0, 210.0, 4.0, 45.0)
CALOTA = (120.0, -300.0, -3.0, 60.0)


def fabrica_escultura():
    c = trimesh.load(EDITAVEL, force="mesh")
    v = np.asarray(c.vertices, float).copy()
    for x0, y0, altura, sigma in (MORRO, CALOTA):
        d = np.hypot(v[:, 0] - x0, v[:, 1] - y0)
        v[:, 2] += altura * np.exp(-(d / sigma) ** 2)
    # Blender devolve o arquivo deitado: modelo (x, y, z) -> arquivo (x, -z, y)
    girado = np.column_stack([v[:, 0], -v[:, 2], v[:, 1]])
    trimesh.Trimesh(vertices=girado, faces=c.faces, process=False).export(DESTINO)
    return DESTINO


def cobranca(delta, g, nx, ny):
    xs = g["x0"] + np.arange(nx) * g["dx"]
    ys = g["y0"] + np.arange(ny) * g["dy"]
    falhas = []
    for x0, y0, altura, sigma in (MORRO, CALOTA):
        ma = np.hypot(xs[None, :] - x0, ys[:, None] - y0) < 4.0
        recuperado = float(delta[ma].max() if altura > 0 else delta[ma].min())
        ok = abs(recuperado - altura * 0.95) < 0.35
        print(f"{'OK ' if ok else 'ERRO'} {altura:+.0f} m em ({x0:.0f},{y0:.0f}): "
              f"recuperado {recuperado:+.2f} m")
        if not ok:
            falhas.append((x0, y0, altura, recuperado))

    longe = (np.hypot(xs[None, :] - MORRO[0], ys[:, None] - MORRO[1]) > 200) & \
            (np.hypot(xs[None, :] - CALOTA[0], ys[:, None] - CALOTA[1]) > 260)
    resto = float(np.max(np.abs(delta[longe])))
    limite = 0.05
    print(f"{'OK ' if resto < limite else 'ERRO'} fora das esculturas: |delta| máx {resto:.3f} m")
    if resto >= limite:
        falhas.append(("resto", resto))
    return falhas


def roda_aplicador(*args):
    r = subprocess.run([sys.executable, os.path.join(ROOT, "aplicar_relevo_manual.py"), *args],
                       cwd=ROOT)
    if r.returncode != 0:
        raise SystemExit(f"[-] aplicar_relevo_manual.py saiu com {r.returncode}")


def altura_do_png(nome):
    from PIL import Image
    meta = json.load(open(os.path.join(SAIDA, "relevo_base_h16.json"), encoding="utf-8"))
    g = meta["grade"]
    nx, ny = int(g["nx"]), int(g["ny"])
    xs = g["x0"] + np.arange(nx) * g["dx"]
    ys = g["y0"] + np.arange(ny) * g["dy"]
    zmin, zmax = meta["cota_min_m"], meta["cota_max_m"]
    cotas = zmin + (np.asarray(Image.open(nome), dtype=float) / 65535.0) * (zmax - zmin)
    for x0, y0, altura, sigma in (MORRO, CALOTA):
        d = np.hypot(xs[None, :] - x0, ys[:, None] - y0)
        cotas = cotas + altura * np.exp(-(d / sigma) ** 2)
    png = np.clip((cotas - zmin) / (zmax - zmin) * 65535.0, 0, 65535).astype(np.uint16)
    saida = os.path.join(TESTE, "relevo_editado_h16.png")
    Image.fromarray(png).save(saida)
    return saida


def main():
    for caminho in (EDITAVEL, BASE):
        if not os.path.exists(caminho):
            raise SystemExit(f"[-] Falta {caminho}. Rode antes: "
                             f".venv/Scripts/python.exe exportar_relevo_editavel.py")
    os.makedirs(TESTE, exist_ok=True)
    fabrica_escultura()
    roda_aplicador("--de", DESTINO, "--base", BASE, "--saida", TESTE)

    doc = json.load(open(DELTA, encoding="utf-8"))
    g = doc["grade"]
    nx, ny = int(g["nx"]), int(g["ny"])
    delta = np.asarray(doc["deltas_m"], float).reshape(ny, nx)
    print("[*] caminho malha exportada do Blender:")
    falhas = cobranca(delta, g, nx, ny)

    if os.path.exists(os.path.join(SAIDA, "relevo_base_h16.png")):
        png = altura_do_png(os.path.join(SAIDA, "relevo_base_h16.png"))
        roda_aplicador("--heightmap", png, "--saida", TESTE)
        doc = json.load(open(DELTA, encoding="utf-8"))
        delta = np.asarray(doc["deltas_m"], float).reshape(ny, nx)
        print("[*] caminho heightmap 16 bits:")
        falhas += cobranca(delta, g, nx, ny)
    else:
        print("[*] sem saida/relevo_base_h16.png: rode exportar_relevo_editavel.py "
              "--heightmap para cobrir esse caminho também.")

    if falhas:
        raise SystemExit(f"[-] {len(falhas)} cobrança(s) reprovada(s)")
    print("[+] Ciclo relevo manual íntegro: eixos, pareamento e deltas conferem.")


if __name__ == "__main__":
    main()
