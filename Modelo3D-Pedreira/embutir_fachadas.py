#!/usr/bin/env python3
"""Embutir no `bairro.glb` a textura retificada e a altura medida de cada fachada.

Fecha o ciclo foto → modelo: o que `reconstruir_fachada.py` mede (a textura da parede
no próprio plano, a cota da base, o vão da platibanda em cada canto) vira um quad
texturizado plantado sobre a aresta georreferenciada do footprint, na pose calibrada.

Por que um quad e não a parede gerada reescalada: `predios_paredes` foi fundido numa
malha só e redistribuído em `paredes_estilo_*`; mexer num canto de uma casa ali abriria
buraco na emenda com o telhado (`predios_telhados_orto_*`, que tem a cota própria). O
quad medido fica 5 cm à frente da parede procedural e conta a verdade da foto; a
diferença entre as duas alturas é impressa e registrada no JSON, não escondida.

Só entram no modelo as fachadas de nível A (medida conferida por dois caminhos) e B
(serve, com ressalva) do laudo. C fica de fora — inclusive quando a textura existe,
porque o laudo disse que o plano não é uma parede.

Ordem dos scripts importa: `clear_old_details()` de `aplicar_piloto_rua_pardal.py`
apaga o prefixo `fachadas_streetview_`, então rode o piloto primeiro e este depois.

Uso:
    python embutir_fachadas.py --seco
    python embutir_fachadas.py
    python embutir_fachadas.py --nivel A
"""
import argparse
import json
import math
import os
import sys
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image
from trimesh.visual.material import PBRMaterial
from trimesh.visual.texture import TextureVisuals

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from fachada_foto import KX, KY, LAT0, LON0   # o mesmo referencial do GLB e dos manifestos
OUT = ROOT / "saida"
GLB = OUT / "bairro.glb"
FACHADAS = OUT / "fachadas"
REGISTRO = FACHADAS / "embutidas.json"
PAREDE_DA_ARESTA = "paredes_estilo_"
# 5 cm para fora: o bastante para não brigar com a z da parede procedural no z-buffer
# do jogo, pouco para que a olho a fachada medida pareça flutuar.
RECUO_M = 0.05


def _aresta_do_manifesto(man):
    """(A, B) em metros locais — o mesmo referencial do GLB (fachada_foto.xy)."""
    a = np.asarray(man["aresta_local_m"][0], dtype=float)
    b = np.asarray(man["aresta_local_m"][1], dtype=float)
    return a, b


def _normal_para_a_rua(man, a, b):
    """Normal horizontal da aresta, apontando para o lado de onde a foto foi tirada."""
    t = b - a
    t = t / (np.linalg.norm(t) or 1.0)
    n = np.array([-t[1], t[0]], dtype=float)
    sinal = 0.0
    for p in man.get("panos", []):
        c = np.asarray([(p["lon"] - LON0) * KX, (p["lat"] - LAT0) * KY], dtype=float)
        sinal += float(np.dot(n, c - a))
    return n if sinal >= 0 else -n


def _quad(a, b, pf, n_rua, z_base):
    """Os 4 cantos do quad e seus UVs, no referencial do GLB.

    O plano da parede tem `eu` inclinado no declive medido e `ev` vertical — então a
    altura do plano é o próprio z do mundo, e o vão da platibanda entra como cotas
    diferentes nos dois cantos (`altura_no_a_m`, `altura_no_b_m`), não como um pé-
    direito único. O UV em v vai até o topo medido do canto, dentro da `banda_textura_m`
    que a imagem cobre: o que passa da platibanda na foto (morro, céu) fica de fora.

    `z_base` é o par (cota em A, cota em B) **do terreno do próprio GLB** por padrão: a
    foto de um plano não observa nível absoluto (ver `resolver_pose`), a cota do laudo
    vem de um relevo que difere do embutido no modelo em até 1,7 m, e plantar a fachada
    na cota do laudo sobre o terreno do jogo é o que faria a parede boiar. A do laudo
    continua registrada no metadados, com o delta.
    """
    planta = float(np.linalg.norm(b - a))
    largura = planta * math.hypot(1.0, pf["declive_m"])          # comprimento sobre o rampa
    z_a, z_b = float(z_base[0]), float(z_base[1])
    h_a = float(pf.get("altura_no_a_m") or pf["altura_m"])
    h_b = float(pf.get("altura_no_b_m") or pf["altura_m"])
    banda = float(pf.get("banda_textura_m") or pf["altura_m"])
    topo = max(h_a, h_b)
    v = np.array([a[0], a[1], z_a], dtype=float)
    vb = np.array([b[0], b[1], z_b], dtype=float)
    verts = np.array([v, vb, v + [0, 0, h_a], vb + [0, 0, h_b]], dtype=float)
    verts[:, :2] += RECUO_M * n_rua
    uvs = np.array([[0.0, 0.0], [1.0, 0.0], [0.0, topo / banda], [1.0, topo / banda]],
                   dtype=float)
    faces = np.array([[0, 1, 2], [1, 3, 2]], dtype=int)
    # o verso das faces é o que define a normal; sem isto o quad some quando a aresta
    # corre no sentido oposto ao do footprint
    normal = np.cross(verts[1] - verts[0], verts[2] - verts[0])
    if float(np.dot(normal[:2], n_rua)) < 0:
        faces = faces[:, ::-1]
    return verts, faces, uvs, {"largura_no_declive_m": largura, "altura_topo_m": topo,
                               "banda_m": banda, "cota_base_a_m": z_a, "cota_base_b_m": z_b}


def _parede_procedural(scene, a, b, raio=0.8):
    """Cotas da parede gerada que existem no pé desta aresta, para conferir a olho."""
    meio = 0.5 * (a + b)
    zs = []
    for nome, malha in scene.geometry.items():
        if not nome.startswith(PAREDE_DA_ARESTA):
            continue
        v = malha.vertices
        d = np.linalg.norm(v[:, :2] - meio, axis=1)
        zs.extend(v[d <= raio, 2].tolist())
    if not zs:
        return None
    return {"z_min_m": round(float(np.min(zs)), 3), "z_max_m": round(float(np.max(zs)), 3),
            "vertices": len(zs)}


def _interp_terreno(scene):
    """Altura do terreno *do modelo*, como o jogo vê o chão (grade regular em xy)."""
    from scipy.interpolate import RegularGridInterpolator
    v = scene.geometry["terreno"].vertices
    xs, ys = np.unique(v[:, 0]), np.unique(v[:, 1])
    z = v[:, 2].reshape(len(ys), len(xs))
    it = RegularGridInterpolator((ys, xs), z, bounds_error=False, fill_value=None)
    return lambda p: float(it([[p[1], p[0]]])[0])


def embutir(niveis="AB", escrever=True, verbose=True, cota="terreno"):
    if not GLB.exists():
        sys.exit(f"[ERRO] sem {GLB}; rode gerar_bairro_3d.py antes.")
    scene = trimesh.load(str(GLB), force="scene")
    if "terreno" not in scene.geometry:
        sys.exit("[ERRO] sem malha `terreno` no GLB; é ela que dá o nível do chão do jogo.")
    chao = _interp_terreno(scene)
    casos = []
    for laudo_path in sorted(FACHADAS.glob("*/laudo.json")):
        laudo = json.load(open(laudo_path, encoding="utf-8"))
        if laudo.get("nivel") not in niveis:
            continue
        pasta = laudo_path.parent
        textura = pasta / "fachada.png"
        man_path = pasta / "manifest.json"
        pf = laudo.get("parede_final") or {}
        if not textura.exists() or not man_path.exists() or not pf.get("altura_m"):
            if verbose:
                print(f"  {laudo['building_id'][:12]}  sem textura/manifesto; pulada")
            continue
        man = json.load(open(man_path, encoding="utf-8"))
        a, b = _aresta_do_manifesto(man)
        n_rua = _normal_para_a_rua(man, a, b)
        meio = 0.5 * (a + b)
        planta = float(np.linalg.norm(b - a))
        # o nível absoluto vem do modelo, a *inclinação* da base vem da foto: é a
        # divisão honesta — uma foto de plano não observa nível (resolver_pose), mas
        # observa o caimento. Ancorar os dois cantos no terreno do GLB daria ao quad um
        # pé torto com que a foto discorda: na 5de92ba8 o relevo modelado diz +3,8% e a
        # varredura da foto, -2,2% — 0,69 m de diferença entre os dois pés em 11,5 m.
        z_meio = chao(meio) if cota == "terreno" else pf["cota_base_m"] + \
            pf["declive_m"] * planta / 2.0
        z_base = (z_meio - pf["declive_m"] * planta / 2.0,
                  z_meio + pf["declive_m"] * planta / 2.0)
        verts, faces, uvs, extra = _quad(a, b, pf, n_rua, z_base)
        extra["pe_fora_do_chao_do_modelo_m"] = round(
            max(abs(extra["cota_base_a_m"] - chao(a)), abs(extra["cota_base_b_m"] - chao(b))), 3)
        if extra["altura_topo_m"] > extra["banda_m"] + 0.002:
            # textura não cobre o platô medido: o topo do quad amostraria fora da imagem
            print(f"  [aviso] {laudo['building_id'][:12]}: o recorte cobre "
                  f"{extra['banda_m']:.2f} m e o platô medido sobe a "
                  f"{extra['altura_topo_m']:.2f} m; rode reconstruir_fachada.py de novo")
        if abs(extra["largura_no_declive_m"] - pf["largura_m"]) > 0.02:
            if verbose:
                print(f"  [aviso] {laudo['building_id'][:12]}: largura do plano "
                      f"{extra['largura_no_declive_m']:.3f} m ≠ laudo {pf['largura_m']:.3f} m")
        casos.append({"id": laudo["building_id"], "laudo": laudo, "man": man,
                      "textura": textura, "verts": verts, "faces": faces, "uvs": uvs,
                      "extra": extra, "n_rua": n_rua, "a": a, "b": b})

    for nome in [g for g in scene.geometry if g.startswith("fachadas_streetview_")]:
        scene.delete_geometry(nome)
    registro = []
    for c in casos:
        img = Image.open(c["textura"]).convert("RGB")
        nome = f"fachadas_streetview_{c['id'][:8]}"
        malha = trimesh.Trimesh(vertices=c["verts"], faces=c["faces"], process=False)
        material = PBRMaterial(name=f"Fachada medida {c['id'][:8]} (Street View)",
                              baseColorFactor=[255, 255, 255, 255], baseColorTexture=img,
                              metallicFactor=0.0, roughnessFactor=0.92, doubleSided=True)
        malha.visual = TextureVisuals(uv=c["uvs"], material=material)
        malha.metadata["name"] = nome
        proc = _parede_procedural(scene, c["a"], c["b"])
        pf = c["laudo"]["parede_final"]
        malha.metadata.update({
            "building_id": c["id"], "nivel": pf["nivel"], "fonte": "foto Street View",
            "altura_medida_m": pf["altura_m"], "incerteza_altura_m": pf["incerteza_altura_m"],
            "rugosidade_topo_m": pf["rugosidade_topo_m"],
            "altura_no_a_m": pf["altura_no_a_m"], "altura_no_b_m": pf["altura_no_b_m"],
            "declive_m": pf["declive_m"],
            "largura_m": round(c["extra"]["largura_no_declive_m"], 3),
            "cota_base_no_modelo_m": round(c["extra"]["cota_base_a_m"], 3),
            "cota_base_do_laudo_m": pf["cota_base_m"],
            "pe_fora_do_chao_do_modelo_m": c["extra"]["pe_fora_do_chao_do_modelo_m"],
            "delta_cota_m": round(c["extra"]["cota_base_a_m"] - pf["cota_base_m"], 3),
            "textura_px": list(img.size), "parede_procedural": proc})
        scene.add_geometry(malha, geom_name=nome, node_name=nome)
        registro.append({"building_id": c["id"], "no": nome, "rua": c["laudo"].get("rua"),
                         "nivel": pf["nivel"], "cota_base_no_modelo_m":
                             round(c["extra"]["cota_base_a_m"], 3),
                         "cota_base_do_laudo_m": pf["cota_base_m"],
                         "altura_m": pf["altura_m"], "incerteza_m": pf["incerteza_altura_m"],
                         "rugosidade_m": pf["rugosidade_topo_m"],
                         "largura_m": round(c["extra"]["largura_no_declive_m"], 3),
                         "textura": str(c["textura"].relative_to(OUT)).replace("\\", "/"),
                         "pe_fora_do_chao_do_modelo_m": c["extra"]["pe_fora_do_chao_do_modelo_m"],
                         "parede_procedural": proc,
                         "ressalvas": c["laudo"].get("ressalvas", [])})
        if verbose:
            proc_s = (f"procedural {proc['z_min_m']:.2f}–{proc['z_max_m']:.2f} m" if proc
                      else "sem parede procedural ali")
            print(f"  {c['id'][:12]}  [{pf['nivel']}]  quad {c['extra']['largura_no_declive_m']:.2f} "
                  f"x {c['extra']['altura_topo_m']:.2f} m  base "
                  f"{c['extra']['cota_base_a_m']:.2f}/{c['extra']['cota_base_b_m']:.2f} m  "
                  f"(pé a {c['extra']['pe_fora_do_chao_do_modelo_m']:.2f} m do chão do modelo)  "
                  f"{img.size[0]}x{img.size[1]} px  {proc_s}")
    if escrever:
        temp = str(GLB) + ".tmp.glb"
        scene.export(temp)
        os.replace(temp, str(GLB))
        json.dump({"glb": GLB.name, "nivel_aceito": sorted(niveis), "recuo_m": RECUO_M,
                   "cota_usada": cota, "fachadas": registro},
                  open(REGISTRO, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    if verbose:
        print(f"[i] {len(registro)} fachadas medidas no modelo "
              f"({'gravado em ' + GLB.name if escrever else 'SECO, nada gravado'}); "
              f"o que sobrou de fora está no laudo de cada casa.")
    return registro


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--nivel", default="AB", help="níveis do laudo a embutir (A, B, AB)")
    ap.add_argument("--cota", choices=("terreno", "laudo"), default="terreno",
                    help="nível do pé da parede: o terreno do modelo (padrão) ou a cota "
                         "absoluta do laudo, que vale ±0,40 m e difere do modelo até 1,7 m")
    ap.add_argument("--seco", action="store_true", help="não grava o GLB")
    a = ap.parse_args()
    embutir(niveis=a.nivel.upper(), escrever=not a.seco, cota=a.cota)


if __name__ == "__main__":
    main()
