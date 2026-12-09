# Métodos do avatar 3D — registro

Data: 2026-10-28. Cobre (1) o que foi usado até agora, (2) os defeitos medidos e (3) as rotas viáveis no Google Colab, com requisitos oficiais.

## 1. O que foi feito até agora

Cadeia executada em sessão, **sem nenhum script salvo** (grep em todo o projeto não encontra `.py` tocando em avatar/Hunyuan/Trellis):

1. **Folha de vistas** — `pedreira_avatar.jpg` (2400×1792), gerada por modelo de imagem, com frente, perfil e costas na mesma prancha e fundo cinza uniforme (98,98,98).
2. **Recorte** — `pedreira_avatar_{frente,lado,costas}.png` (710/750/760 × 1595), cada um é um *bounding box justo* da figura. Offsets na fonte: (70,116), (834,114), (1610,116). **RGB, sem canal alfa** — o fundo não foi removido.
3. **Malha** — Hunyuan3D (rota online), resultado `white_mesh.glb`: 24.897 vértices, 63.958 triângulos, **só `POSITION`** (sem `NORMAL`, sem `TEXCOORD_0`). `pedreira_avatar_hunyuan3d_base.glb` é cópia byte-idêntica (sha256 `12165f4a…`).
4. **Cor** — projeção das três vistas sobre os vértices, gravada como `COLOR_0` (uint8 RGBA) em `pedreira_avatar_hunyuan3d_cores_projetadas.glb`, material único `cores_projetadas_das_referencias`, `doubleSided`, sem textura.
5. **Visualizador** — `visualizar_avatar_gerado.html` (three@0.167.1 via CDN, OrbitControls, carrega o GLB por caminho relativo).

## 2. Defeitos medidos no resultado atual

| Defeito | Evidência |
|---|---|
| Sem `NORMAL` | primitivas só com `POSITION` (+`COLOR_0`). `GLTFLoader` do three@0.167.1 não gera normais (0 ocorrências de `computeVertexNormals`) → luz direcional morta, modelo chapado |
| Fundo pintado no corpo | 5,98% dos vértices com `R==G==B` exato; 1.268 (5,09%) na faixa 95–110; cor mais frequente do modelo é `(103,103,103)` em 735 vértices |
| Silhueta desalinhada | razão aspecto malha/figura: frente 0,917 · costas 0,855 → borda do fundo cai sobre o corpo |
| Vistas contraditórias | pés: frente/costas com 1 chinelo, perfil com 2 |
| Sem textura | sem `TEXCOORD_0`, sem imagem embutida, sem PBR; detalhe limitado à densidade de vértices (~1 cm) |
| Irreprodutível | nenhum script; parâmetros de projeção perdidos |

## 3. Requisitos oficiais por rota

T4 do Colab tem 16 GB nominais (~15 GB utilizáveis).

| Rota | VRAM | T4 | L4 (24 GB) | A100 40 GB | Saída | Licença |
|---|---|---|---|---|---|---|
| **Stable Fast 3D** | ~6 GB | ✅ | ✅ | ✅ | GLB com UV + textura, ~1 s | Stability Community (grátis < US$1M/ano; exige "Powered by Stability AI" e token HF) |
| **Hunyuan3D 2.1 — shape** | 10 GB | ✅ | ✅ | ✅ | malha sem textura | tencent-hunyuan-community |
| **Hunyuan3D 2.1 — paint** | 21 GB | ❌ | ⚠️ no limite (`--low_vram_mode`) | ✅ | PBR texturizado | tencent-hunyuan-community |
| **Hunyuan3D 2.1 — total** | 29 GB | ❌ | ❌ | ✅ | PBR texturizado | tencent-hunyuan-community |
| **TRELLIS v1** | ≥16 GB | ❌ (16 GB mín. > 15 úteis; flash-attn sem Turing, precisa xformers) | ✅ | ✅ | GLB texturizado, `texture_size=1024` | MIT |
| **TRELLIS.2-4B** | ≥24 GB | ❌ | ❌ | ✅ | GLB PBR, textura 4096 WebP | MIT |

Fontes: [Hunyuan3D-2.1](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1) · [TRELLIS](https://github.com/microsoft/TRELLIS) · [TRELLIS.2-4B](https://huggingface.co/microsoft/TRELLIS.2-4B) · [Stable Fast 3D](https://github.com/Stability-AI/stable-fast-3d)

## 4. Comandos por rota

### Stable Fast 3D (notebook pronto em `colab_avatar_sf3d.ipynb`)
Ambiente real do Colab em 2026-10-28 (G4): **Python 3.13, CUDA 13.0, torch 2.11.0+cu130, sm_120**. Isso invalida boa parte dos pins do repositório:

| pin do repo | problema |
|---|---|
| `transformers==4.42.3` | arrasta `tokenizers<0.20`, que não tem wheel cp313 e falha compilando (Rust) |
| transformers **5.x** (o da imagem) | removeu `find_pruneable_heads_and_indices` e `prune_linear_layer` de `pytorch_utils`; o DINOv2 embutido no SF3D importa os dois → `ImportError`. Solução: `pip install "transformers<5"` (4.57.1 ainda tem ambos, verificado) |
| `rembg[gpu]==2.0.57` | declara `Requires-Python >=3.8,<3.13` → "No matching distribution" |
| `pynanoinstantmeshes 0.0.3` | só cp310/cp311 |
| `gpytoolbox 0.2.0` e `0.3.8` | sem wheel cp313 (e exige CGAL para compilar) |

Os dois últimos só são chamados em `--remesh_option triangle|quad` (`sf3d/models/mesh.py`); com `none` basta um stub. Para o `transformers`, a aposta é usar o da própria imagem (DINOv2 do SF3D importa só `ACT2FN`, `PreTrainedModel`, `Dinov2Config`, `pytorch_utils` e `BackboneMixin`, que existem nas versões recentes) — **não testado ainda**; a checagem de import antes da inferência é o que confirma.

```bash
git clone --depth 1 https://github.com/Stability-AI/stable-fast-3d /content/stable-fast-3d
cd /content/stable-fast-3d
# stubs (nunca chamados com --remesh_option none)
printf 'def remesh(*a, **k):\n    raise NotImplementedError("so com --remesh_option quad")\n' > pynanoinstantmeshes.py
printf 'def _f(n):\n    def g(*a, **k):\n        raise NotImplementedError("so com --remesh_option triangle")\n    return g\nsubdivide=_f("subdivide")\ndecimate=_f("decimate")\nremesh_botsch=_f("remesh_botsch")\n' > gpytoolbox.py
pip install einops jaxtyping omegaconf open_clip_torch trimesh rembg onnxruntime wheel ninja "transformers<5"

# O setup.py das duas extensões faz glob("texture_baker/csrc/**") relativo ao CWD,
# então o build tem de rodar DENTRO da pasta do pacote. E o build isolado do pip
# quebra porque o setup.py faz "import torch" -> --no-build-isolation.
export USE_CUDA=1 FORCE_CUDA=1 TORCH_CUDA_ARCH_LIST=12.0 MAX_JOBS=4
cd texture_baker && python setup.py bdist_wheel -d /tmp/wb && cd ..
pip install --no-deps /tmp/wb/texture_baker-0.0.1-*.whl
cd uv_unwrapper && python setup.py bdist_wheel -d /tmp/wu && cd ..
pip install --no-deps /tmp/wu/uv_unwrapper-0.0.1-*.whl

python -c "import sf3d.system, sf3d.models.mesh, texture_baker, uv_unwrapper"  # trava
export HF_TOKEN=hf_...   # modelo gated: aceitar licença no HF antes
python run.py imagem.png --output-dir saida --texture-resolution 1024 --remesh_option none
```

Se o `bdist_wheel` falhar, o caminho alternativo é `pip install --no-build-isolation --no-deps ./texture_baker` (o pip executa o setup.py com o CWD na pasta do pacote).

**Pegadinha do kernel:** instalar `transformers<5` derruba o `huggingface_hub` para 0.36.x (4.x exige `<1.0`). O kernel do Colab já traz o hub 1.x carregado em memória; qualquer `import transformers` **dentro do notebook** estoura com `cannot import name 'refresh_xet_connection_info'`. O disco fica correto — só o processo do kernel mistura versões. Solução: fazer todo o trabalho em subprocesso e passar a credencial por `HF_TOKEN` no ambiente, nunca importar `transformers`/`huggingface_hub` na célula.

### Hunyuan3D 2.1 (shape no T4; paint só em L4/A100)
```bash
git clone https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1 && cd Hunyuan3D-2.1
pip install torch==2.5.1 torchvision==0.20.1 torchaudio==2.5.1 --index-url https://download.pytorch.org/whl/cu124
pip install -r requirements.txt
cd hy3dpaint/custom_rasterizer && pip install -e . && cd ../..
cd hy3dpaint/DifferentiableRenderer && bash compile_mesh_painter.sh && cd ../..
python gradio_app.py --model_path tencent/Hunyuan3D-2.1 --subfolder hunyuan3d-dit-v2-1 \
  --texgen_model_path tencent/Hunyuan3D-2.1 --low_vram_mode
```
API: `Hunyuan3DDiTFlowMatchingPipeline.from_pretrained('tencent/Hunyuan3D-2.1')` gera a malha a partir de **1 imagem**; `Hunyuan3DPaintPipeline(Hunyuan3DPaintConfig(max_num_view=6, resolution=512))` texturiza essa malha (as 6 vistas são renderizadas internamente — não são as nossas).

### TRELLIS v1 (L4/A100; MIT — a licença mais permissiva)
```bash
git clone https://github.com/microsoft/TRELLIS && cd TRELLIS
. ./setup.sh --new-env --basic --xformers --flash-attn --diffoctreerast --spconv --mipgaussian --kaolin --nvdiffrast
```
```python
pipeline = TrellisImageTo3DPipeline.from_pretrained("microsoft/TRELLIS-image-large").cuda()
outputs = pipeline.run(Image.open("frente.png"), seed=1)
glb = postprocessing_utils.to_glb(outputs['gaussian'][0], outputs['mesh'][0], simplify=0.95, texture_size=1024)
glb.export("avatar.glb")
```

## 5. Colab G4 — RTX PRO 6000 Blackwell

Especificação oficial NVIDIA: **96 GB GDDR7 com ECC, 1792 GB/s, 600 W**, arquitetura Blackwell (compute capability 12.0 / `sm_120`). No Colab, disponível como acelerador "GPUs: G4".

Consequência: **nenhuma rota fica limitada por VRAM** — Hunyuan3D completo (29 GB), TRELLIS.2-4B (24 GB) e TRELLIS v1 (16 GB) cabem com folga, e dá para gerar várias variações em sequência sem recarregar modelo.

O risco é de toolchain, não de memória:

- `sm_120` exige CUDA 12.8+ e PyTorch 2.7+. O README do Hunyuan3D 2.1 fixa `torch==2.5.1+cu124` — **não instalar essa versão no G4**; usar o torch que já vem na imagem do Colab e compilar as extensões contra ele (`custom_rasterizer`, `DifferentiableRenderer`), conferindo `torch.cuda.get_device_capability()` na primeira célula.
- Extensões compiladas precisam ser construídas para `sm_120` (definir `TORCH_CUDA_ARCH_LIST=12.0` se o build não detectar). spconv, kaolin, nvdiffrast, diffoctreerast e flash-attn são os pontos frágeis do TRELLIS.
- Stable Fast 3D é a rota mais leve (~6 GB de 96), mas **não é livre de compilação**: o `pip install -r requirements.txt` compila `texture_baker` (CUDA, com `-march=native`) e `uv_unwrapper` (só C++). No G4, exportar `TORCH_CUDA_ARCH_LIST=12.0` antes de instalar.

## 6. Leitura prática

- **Entrada de 1 imagem em todas as rotas.** Nem Hunyuan3D 2.1 nem TRELLIS documentam condicionamento multi-vista no README; a prancha de 3 vistas não é aproveitada como tal. O caminho com melhor uso das 3 vistas continua sendo projeção manual — só que com máscara e calibração (item 2 do plano anterior), que roda em CPU.
- **Malha texturizada resolve de uma vez** os defeitos 1, 2 e 5 (normais, fundo pintado, ausência de textura). Vale mais que remendar a projeção.
- **Persistência no Colab:** runtime é efêmero. Salvar o notebook em `Modelo3D-Pedreira/` (ou Drive) a cada rodada; pesos do Hunyuan3D somam ~20 GB e são rebaixados a cada sessão.
- **T4 não faz textura PBR do Hunyuan3D** (21 GB). Se a conta tem L4 no seletor, é a menor instância que fecha o pipeline completo.

## 7. Do GLB ao avatar animável (Mixamo)

`mesh.glb` (saída do SF3D, 814 KB) medido em 2026-10-28:

| propriedade | valor |
|---|---|
| vértices / triângulos | 11.194 / 13.548 |
| atributos | POSITION, NORMAL, TEXCOORD_0 |
| material | baseColorTexture + normalTexture (2 JPEG ~145 KB) |
| skins / animações | **0 / 0** — malha estática |
| altura | 0,952 unidade; AABB Y −0,469..+0,483 (pivô no centro) |
| ilhas | 1.003 brutas, **1 após soldar por posição** (6.739 posições únicas) — casca contínua, braços encostados no tronco |
| frente | pés apontam para **−Z** (dedos −0,166, calcanhar +0,012) |

Consequência: rigar é viável, mas auto-weight vai vazar entre braço e tronco e a pose sentada (quadril a 90°) vai pinçar virilha/axila — não há loops de topologia nas juntas.

Mixamo aceita **FBX, OBJ ou ZIP** (não aceita GLB); textura só sobrevive se o `.mtl` e as imagens estiverem dentro do ZIP. Por isso o pacote `mixamo_ze/ze_mixamo.zip` foi gerado direto do GLB, sem Blender:

- escala 1,891× → altura 1,80 m, pés em y=0, centro em x=z=0;
- giro de 180° em Y para ficar de frente para +Z;
- `vt` com `v = 1 − v` (glTF usa topo-esquerda, OBJ usa base-esquerda);
- 2 JPEG embutidos; faces reindexadas 1-based, winding preservado (rotação em Y tem determinante +1).

## 8. Resultado do rig e integração no jogo

O Mixamo devolveu `ze_mixamo.fbx` (1,1 MB): esqueleto `mixamorig` com 42 ossos — **sem polegares**, então as trilhas de thumb geram só um aviso e não animam —, malha skinned com UV preservada, 1,80 m, pés em y=0 e rosto em +Z. Baixados no mesmo pacote: `Walking.fbx` (1,633 s, 35 trilhas) e `Driving.fbx` (5,0 s, 35 trilhas). O clipe de 0,03 s que o Mixamo embute é a T-pose e precisa ser descartado: filtrar `duration > 0.2`, senão ele sobrescreve a pose de repouso.

Pose `Driving` medida (osso → altura acima da raiz, com o modelo em 1,80 m):

| osso | y | z |
|---|---|---|
| Hips | 0,507 | +0,032 |
| Head | 1,131 | −0,059 |
| LeftHand / RightHand | 0,819 / 0,839 | +0,244 / +0,222 |
| LeftToeBase / RightToeBase | 0,053 / 0,117 | +0,473 / +0,692 |

Foi essa medição que definiu o assento: o kart passou para escala 1:1 (antes 0,72), assoalho em y 0,12 (topo 0,16), almofada em 0,58 e encosto em z 0,34. O volante desceu para y 0,96/z −0,12 e o avatar é ancorado em **(0; 0,16; 0,20)** no espaço do kart, com rotação `heading + π`; assim os dedos dos pés encostam no assoalho e as mãos caem no aro.

No `visualizador.html`:

- a pé: terceira pessoa com câmera 4,2 m atrás, alvo no peito (1,35 m) e órbita por yaw/pitch; oclusão por raycast a cada 4 quadros com distância mínima de 1,6 m (o cenário tem ~1M triângulos, um raycast por quadro já é o custo do snap de terreno);
- passada: `timeScale = clamp((velocidade / WALK_SPEED) × 1,35, 1, 1,9)` → 1,35 andando, 1,9 com Shift (4,2 m/s andando, 8,0 m/s com Shift); ao parar a ação é pausada e a pose congela;
- troca de modo: `V` alterna `Walking` ↔ `Driving` com crossfade de 0,25 s; no kart o mesmo avatar é reposicionado a cada quadro;
- spawn: o lat/lon original cai dentro de uma casa (raycast horizontal a 0,03 m). O pedestre é ancorado no asfalto encontrado por `placeCarOnRoad` e o rumo inicial é o de maior folga medida em 8 direções.

Capturas de validação: `prototipo_rig/cap_jogo_final_ape.jpg` (a pé na rua), `cap_jogo_kart_tras.jpg` e `cap_jogo_kart_lado.jpg` (sentado, mãos no volante, pés no assoalho).

## 9. Costura do ciclo de caminhada (2026-10-28)

Sintoma relatado: a cada volta do `Walking` o Zé "pula quadros". Medido em `prototipo_rig/analisar_walking.html` e `teste_rig.html`:

- 50 keyframes de 0 a 1,633 s (30 fps). O painel do Mixamo conta em 60 fps, então **Trim 53→150 = 98 quadros = 1 ciclo completo** — o recorte está certo e não precisa ser refeito.
- Rotações: diferença entre o primeiro e o último keyframe tem média **0,15°** e máxima **2,58°** (RightLeg). O clipe fecha o ciclo.
- Translação: `mixamorigHips.position` sai de z −0,010 e chega a **+0,753** de forma monotônica, enquanto x e y voltam ao valor inicial. Sobrou **root motion** no FBX (o In Place do Mixamo não pegou nesse download): o corpo andava 0,76 m por ciclo e o mixer devolvia ao zero na volta — o salto de ~0,76 m era isso. O pé direito fica plantado em z 0,496 de t=0,08 a t=1,39, confirmando deslocamento real.

Correção no `visualizador.html`: `tornarNoLugar(clipe)` subtrai do Hips a deriva linear (último menos primeiro keyframe) nos três eixos, antes do `clipAction`. Balanço lateral (x ±0,05) e sobe-desce (y 0,72–0,77) ficam preservados; se o FBX vier com In Place de verdade a deriva é zero e a função não mexe em nada. Depois da correção, a maior distância entre o primeiro e o último quadro caiu para **1,1 cm** (joelho direito, 2,58°), invisível a 4 m de câmera — `cap_walk_corrigido_inicio.jpg` e `cap_walk_corrigido_fim.jpg` saem idênticas.

O `Driving` já é simétrico (primeiro keyframe = último), então a função é inócua nele.

Outros dois ajustes de fluidez:

- `dt = min(clock.getDelta(), 0,05)`: um travamento do raycast (cenário de ~1M triângulos) gerava dt grande e o mixer pulava meio ciclo de uma vez.
- ritmo: `timeScale` ia a **2,7** na caminhada (`velocidade / 1,55`) e a passada ficava frenética; agora é `clamp((velocidade / WALK_SPEED) × 1,35, 1, 1,9)`.

Ritmo real do clipe: 0,762 m em 1,633 s = **0,47 m/s**. Para os pés não patinarem a velocidade de deslocamento teria de ser `0,47 × timeScale`; com os 4,2 m/s atuais há patinação (o clipe tem passada curta, ~0,38 m por passo). Se isso incomodar, baixar `WALK_SPEED` ou reexportar um Walking mais rápido no Mixamo.


