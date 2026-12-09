# ============================================================================
#  Stable Fast 3D no Colab (G4 / sm_120)  --  foto -> GLB com textura
#  Ambiente alvo: Python 3.13 + CUDA 13.0 + torch 2.11 (imagem atual do Colab)
#  Cole tudo isto numa UNICA celula e execute.
# ============================================================================

# ---------------------------------------------------------------------------
# 0. CONFIGURACAO
# ---------------------------------------------------------------------------
HF_TOKEN = "hf_COLE_SEU_TOKEN_AQUI"   # https://huggingface.co/settings/tokens
TEXTURA  = 1024                       # resolucao do atlas (512 / 1024 / 2048)
ABRIR_UI = False                      # True = sobe Gradio + link cloudflared
BAIXAR   = True                       # True = baixa o GLB no fim

REPO    = "/content/stable-fast-3d"
REPO_URL = "https://github.com/Stability-AI/stable-fast-3d.git"
ENTRADA = "/content/entrada"
SAIDA   = "/content/saida"

# ---------------------------------------------------------------------------
# 1. INFRA
# ---------------------------------------------------------------------------
import os, re, sys, json, time, struct, shutil, subprocess
from pathlib import Path

T0 = time.time()


def titulo(txt):
    print("\n" + "=" * 72)
    print(f"  {txt}")
    print("=" * 72)


def rodar(cmd, cwd=None, env=None, quebrar=True, eco=8):
    """Roda um comando, mostra o fim do log e levanta erro se falhar."""
    print(f"\n$ {' '.join(str(c) for c in cmd)}")
    p = subprocess.run([str(c) for c in cmd], cwd=cwd, env=env,
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    linhas = [l for l in p.stdout.splitlines() if l.strip()]
    for l in linhas[-eco:]:
        print("   " + l[:400])
    if p.returncode != 0:
        print("\n   --- ultimas 40 linhas do log ---")
        for l in linhas[-40:]:
            print("   " + l[:400])
        if quebrar:
            raise RuntimeError(f"falhou: {' '.join(str(c) for c in cmd[:4])} ...")
        return False
    return True


def etapa(msg):
    print(f"\n>>> {msg}  [{time.time() - T0:5.1f}s]")


# ---------------------------------------------------------------------------
# 2. AMBIENTE
# ---------------------------------------------------------------------------
titulo("0/8  Ambiente")
print("python :", sys.version.split()[0])
print("exe    :", sys.executable)

try:
    import torch
except ImportError:
    torch = None

if torch is None or not torch.cuda.is_available():
    raise SystemExit("Sem GPU. Ambiente de execucao -> Alterar tipo -> G4 (ou superior).")

print("torch  :", torch.__version__)
print("cuda   :", torch.version.cuda)
print("gpu    :", torch.cuda.get_device_name(0))
VIVO, RESTO = torch.cuda.mem_get_info()
print(f"vram   : {RESTO / 1024 ** 2:.0f} MiB total, {VIVO / 1024 ** 2:.0f} MiB livres")
MAJOR, MINOR = torch.cuda.get_device_capability(0)
ARCH = f"{MAJOR}.{MINOR}"
print(f"sm     : sm_{MAJOR}{MINOR}  (TORCH_CUDA_ARCH_LIST={ARCH})")

if MINOR == 0 and MAJOR < 7:
    raise SystemExit("GPU antiga demais para o Stable Fast 3D.")

# Token do Hugging Face (o checkpoint e gated)
token = (HF_TOKEN or "").strip()
if "COLE_SEU" in token or not token.startswith("hf_"):
    try:
        from google.colab import userdata
        token = (userdata.get("HF_TOKEN") or "").strip()
        print("token  : lido do Secrets do Colab")
    except Exception as e:
        print("token  : nao consegui ler o Secret ->", str(e).splitlines()[0][:300])
        token = ""

if not token.startswith("hf_"):
    print(r"""
+-------------------------------------------------------------------+
|  FALTA O TOKEN DO HUGGING FACE                                    |
|                                                                   |
|  1. abra https://huggingface.co/stabilityai/stable-fast-3d        |
|  2. aceite a licenca (botao "Agree and access repository")        |
|  3. crie um token de LEITURA em                                    |
|     https://huggingface.co/settings/tokens                        |
|  4. cole no topo desta celula:  HF_TOKEN = "hf_..."               |
|     (ou cadastre em Secrets do Colab com o nome HF_TOKEN)         |
+-------------------------------------------------------------------+
""")
    raise SystemExit("token ausente")

# ---------------------------------------------------------------------------
# 3. CODIGO-FONTE
# ---------------------------------------------------------------------------
etapa("clonando o repositorio")
if not Path(REPO, "run.py").exists():
    rodar(["git", "clone", "--depth", "1", REPO_URL, REPO])
else:
    print("   ja existe:", REPO)

# Stubs: os dois modulos so sao chamados em --remesh_option triangle|quad.
# Com 'none' (nosso caso) nao precisam existir de verdade -- e nenhum dos dois
# tem wheel para Python 3.13. Ficam na raiz do repo, que e o sys.path do run.py.
Path(REPO, "pynanoinstantmeshes.py").write_text(
    'def remesh(*args, **kwargs):\n'
    '    raise NotImplementedError(\n'
    '        "pynanoinstantmeshes so e usado com --remesh_option quad")\n'
)

Path(REPO, "gpytoolbox.py").write_text(
    'def _nao_usado(nome):\n'
    '    def f(*args, **kwargs):\n'
    '        raise NotImplementedError(\n'
    '            f"gpytoolbox.{nome} so e usado com --remesh_option triangle")\n'
    '    return f\n'
    '\n'
    'subdivide = _nao_usado("subdivide")\n'
    'decimate = _nao_usado("decimate")\n'
    'remesh_botsch = _nao_usado("remesh_botsch")\n'
)

# ---------------------------------------------------------------------------
# 4. DEPENDENCIAS PYTHON
# ---------------------------------------------------------------------------
# NAO instalamos o transformers==4.42.3 do requirements.txt: ele arrasta
# tokenizers<0.20, sem wheel cp313, e a compilacao Rust falha.
# Mas tambem nao servimos com o transformers 5.x da imagem: ele removeu
# find_pruneable_heads_and_indices/prune_linear_layer de pytorch_utils, que o
# DINOv2 embutido no SF3D importa. 4.57.1 ainda tem os dois.
# NAO instalamos rembg==2.0.57: exige Python <3.13.
#
# ATENCAO: transformers 4.x derruba o huggingface_hub para 0.36.x. O kernel do
# Colab ja tem o hub 1.x importado, entao importar transformers AQUI estoura
# com "cannot import name 'refresh_xet_connection_info'". Por isso tudo que
# depende do hub roda em subprocesso (que le os arquivos do disco, sem cache).
etapa("instalando dependencias base")
PACOTES = [
    "einops", "jaxtyping", "omegaconf", "open_clip_torch", "trimesh",
    "rembg", "onnxruntime", "wheel", "ninja", "transformers<5",
]
rodar([sys.executable, "-m", "pip", "install", "--no-input", "-q", *PACOTES], eco=15)

# ---------------------------------------------------------------------------
# 5. EXTENSOES NATIVAS (compilam C++ e CUDA)
# ---------------------------------------------------------------------------
# O setup.py de cada uma faz glob("texture_baker/csrc/**/*.cpp") relativo ao
# DIRETORIO ATUAL, entao o build tem de rodar DENTRO da pasta do pacote.
# O build isolado do pip quebra porque o setup.py faz "import torch";
# por isso --no-build-isolation.

def compilar(pacote):
    etapa(f"compilando {pacote}")
    ja_tem = subprocess.run([sys.executable, "-c", f"import {pacote}"],
                            capture_output=True).returncode == 0
    if ja_tem:
        print(f"   {pacote} ja instalado neste runtime, pulando build")
        return

    destino = Path(f"/tmp/wheels_{pacote}")
    if destino.exists():
        shutil.rmtree(destino)
    destino.mkdir(parents=True)

    env = dict(os.environ)
    env.update({
        "USE_CUDA": "1",
        "FORCE_CUDA": "1",
        "TORCH_CUDA_ARCH_LIST": ARCH,
        "MAX_JOBS": "4",
    })

    ok = rodar([sys.executable, "setup.py", "bdist_wheel", "-d", str(destino)],
               cwd=os.path.join(REPO, pacote), env=env, quebrar=False, eco=6)

    if ok:
        wheels = sorted(destino.glob(f"{pacote}-*.whl"))
        if wheels:
            rodar([sys.executable, "-m", "pip", "install", "--no-input", "-q",
                   "--no-deps", str(wheels[-1])])
            print(f"   instalado: {wheels[-1].name}")
            return

    print(f"   bdist_wheel falhou para {pacote}; tentando pip --no-build-isolation")
    rodar([sys.executable, "-m", "pip", "install", "--no-input",
           "--no-build-isolation", "--no-deps", os.path.join(REPO, pacote)],
          env=env, eco=15)


compilar("texture_baker")
compilar("uv_unwrapper")

# ---------------------------------------------------------------------------
# 6. TESTE DE IMPORTACAO (a trava que faltava na primeira versao)
# ---------------------------------------------------------------------------
etapa("testando importacao do pipeline")
rodar([sys.executable, "-c",
       "import transformers, huggingface_hub, sf3d.system, sf3d.models.mesh\n"
       "import texture_baker, uv_unwrapper, rembg\n"
       "from sf3d.models.tokenizers.dinov2 import Dinov2Model\n"
       "print('imports ok | transformers', transformers.__version__,\n"
       "      '| hub', huggingface_hub.__version__)"],
      cwd=REPO, eco=20)

# ---------------------------------------------------------------------------
# 7. PESOS DO MODELO
# ---------------------------------------------------------------------------
# O token vai por variavel de ambiente: o huggingface_hub le HF_TOKEN sozinho,
# inclusive dentro do run.py. Nao logamos o valor nem o colocamos em argv.
etapa("autenticando no Hugging Face")
os.environ["HF_TOKEN"] = token
rodar([sys.executable, "-c",
       "from huggingface_hub import hf_hub_download\n"
       "p = hf_hub_download('stabilityai/stable-fast-3d', 'config.yaml')\n"
       "print('acesso ao gated ok:', p)"], cwd=REPO, eco=5)

# ---------------------------------------------------------------------------
# 8. ENTRADA
# ---------------------------------------------------------------------------
etapa("recebendo a imagem")
Path(ENTRADA).mkdir(parents=True, exist_ok=True)
enviados = 0
try:
    from google.colab import files
    print("   escolha a foto (fundo neutro, corpo inteiro, luz difusa)")
    up = files.upload()
    for nome_arq, conteudo in up.items():
        Path(ENTRADA, nome_arq).write_bytes(conteudo)
        print("   recebido:", nome_arq, f"({len(conteudo) / 1024:.0f} KB)")
        enviados += 1
except Exception as e:
    print("   upload nao disponivel:", e)

imagens = sorted(p for p in Path(ENTRADA).iterdir()
                 if p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"))
if not imagens:
    raise SystemExit(f"\nNenhuma imagem em {ENTRADA}. Rode a celula de novo e faca o upload.")
print("   entrada:", [p.name for p in imagens])

# ---------------------------------------------------------------------------
# 9. GERACAO
# ---------------------------------------------------------------------------
etapa("gerando o modelo 3D (leva ~1-3 min no G4)")
Path(SAIDA).mkdir(parents=True, exist_ok=True)
torch.cuda.reset_peak_memory_stats()

cmd = [sys.executable, "run.py", *[str(p) for p in imagens],
       "--output-dir", SAIDA,
       "--texture-resolution", str(TEXTURA),
       "--remesh_option", "none",
       "--device", "cuda"]
rodar(cmd, cwd=REPO, eco=30)

print(f"   pico de VRAM: {torch.cuda.max_memory_allocated() / 1024 ** 2:.0f} MiB")

# ---------------------------------------------------------------------------
# 10. VERIFICACAO DO GLB
# ---------------------------------------------------------------------------
def inspecionar(caminho):
    dados = Path(caminho).read_bytes()
    magic, versao, total = struct.unpack_from("<III", dados, 0)
    if magic != 0x46546C67:
        print("   !! nao e um GLB valido")
        return False
    print(f"   arquivo : {Path(caminho).name}  ({total / 1024 / 1024:.2f} MB)")

    gltf, binario, off = None, b"", 12
    while off < len(dados):
        tam, tipo = struct.unpack_from("<II", dados, off)
        corpo = dados[off + 8: off + 8 + tam]
        if tipo == 0x4E4F534A:
            gltf = json.loads(corpo.decode("utf-8"))
        elif tipo == 0x004E4942:
            binario = corpo
        off += 8 + tam + ((4 - tam % 4) % 4)

    if gltf is None:
        print("   !! chunk JSON ausente")
        return False

    TAM = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
    acc = gltf.get("accessors", [])
    primitivas = [p for m in gltf.get("meshes", []) for p in m.get("primitives", [])]
    print(f"   malhas  : {len(gltf.get('meshes', []))}  |  primitivas: {len(primitivas)}")

    for i, prim in enumerate(primitivas):
        attrs = prim.get("attributes", {})
        partes = []
        for nome, idx in attrs.items():
            a = acc[idx]
            n = a.get("count", 0)
            partes.append(f"{nome}={n}")
        print(f"   prim {i}: " + "  ".join(partes))
        faltando = [x for x in ("NORMAL", "TEXCOORD_0") if x not in attrs]
        if faltando:
            print(f"     aviso: sem {', '.join(faltando)}")

    mats = gltf.get("materials", [])
    imgs = gltf.get("images", [])
    print(f"   materiais: {len(mats)}  |  texturas: {len(gltf.get('textures', []))}"
          f"  |  imagens: {len(imgs)}")
    for m in mats:
        pbr = m.get("pbrMetallicRoughness", {})
        print(f"     material '{m.get('name', '?')}'"
              f" baseColorTexture={'sim' if 'baseColorTexture' in pbr else 'nao'}")
    return bool(imgs) and any("TEXCOORD_0" in p.get("attributes", {}) for p in primitivas)


etapa("conferindo a saida")
glbs = sorted(Path(SAIDA).glob("*/mesh.glb"))
if not glbs:
    raise SystemExit(f"Nada gerado em {SAIDA} -- veja o log da geracao acima.")

ok_tex = False
for g in glbs:
    ok_tex = inspecionar(g) or ok_tex

print("\n" + "-" * 72)
if ok_tex:
    print("  GLB COM TEXTURA E UV: pronto.")
else:
    print("  GLB gerado, mas SEM textura/UV -- algo saiu errado na etapa de bake.")
print("-" * 72)

if BAIXAR:
    from google.colab import files
    for g in glbs:
        files.download(str(g))

# ---------------------------------------------------------------------------
# 11. OPCIONAL: interface + link magico
# ---------------------------------------------------------------------------
if ABRIR_UI:
    etapa("subindo a interface")
    rodar([sys.executable, "-m", "pip", "install", "--no-input", "-q",
           "-r", os.path.join(REPO, "requirements-demo.txt")], eco=10)

    log = "/content/gradio.log"
    with open(log, "w") as fh:
        subprocess.Popen([sys.executable, "gradio_app.py"], cwd=REPO,
                         stdout=fh, stderr=subprocess.STDOUT)

    import socket
    pronto = False
    for _ in range(120):
        try:
            with socket.create_connection(("127.0.0.1", 7860), timeout=2):
                pronto = True
                break
        except OSError:
            time.sleep(2)
    if not pronto:
        print("   Gradio nao subiu em 7860. Veja:", log)
    else:
        if not Path("/usr/local/bin/cloudflared").exists():
            rodar(["bash", "-c",
                   "wget -q https://github.com/cloudflare/cloudflared/releases/latest/"
                   "download/cloudflared-linux-amd64 -O /usr/local/bin/cloudflared "
                   "&& chmod +x /usr/local/bin/cloudflared"], eco=5)
        rodar(["bash", "-c", "pkill -9 cloudflared || true"], quebrar=False, eco=2)
        with open("/content/cloudflared.log", "w") as fh:
            subprocess.Popen(["/usr/local/bin/cloudflared", "tunnel",
                              "--url", "http://127.0.0.1:7860"],
                             stdout=fh, stderr=subprocess.STDOUT)
        link = None
        for _ in range(60):
            texto = Path("/content/cloudflared.log").read_text(errors="ignore")
            achado = re.search(r"(https://[a-zA-Z0-9-]+\.trycloudflare\.com)", texto)
            if achado:
                link = achado.group(1)
                break
            time.sleep(2)
        if link:
            print("\n" + "*" * 68)
            print(f"  SEU LINK MAGICO E: {link}")
            print("*" * 68)
        else:
            print("   nao achei o link; veja /content/cloudflared.log")

print(f"\nTempo total: {time.time() - T0:.1f}s")
