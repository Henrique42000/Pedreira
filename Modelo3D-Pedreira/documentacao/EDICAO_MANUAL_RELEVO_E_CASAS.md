# Edição manual do relevo e fachadas de casas reais — Pedreira

**Versão:** 1.0 · **Data:** 30/10/2026 · **Alvo:** `saida/bairro.glb` + `gerar_bairro_3d.py`
**Medições deste documento:** rodada em 30/10/2026 com `testes/teste_ciclo_relevo_manual.py` e com uma regeração completa em pasta separada (`--saida saida_relevo_teste`).
**Para executar, passo a passo:** `GUIA_PASSO_A_PASSO_RELEVO_E_COLISAO.md` (mesmas rotas com cada clique no Blender, as armadilhas de nome de arquivo e o resultado medido da colisão por impulso).

---

## 1. As duas perguntas

1. **"Quero editar o modelo 3D manualmente (Blender/Unity) para melhorar o relevo."** → tem ciclo fechado agora: exportar malha do terreno → esculpir → o script devolve um *delta* em metros → o gerador aplica o delta dentro de `alt_bruta()`. Rua, sarjeta, meio-fio, calçada, talude, casas e árvores todos seguem a escultura, sem criar degrau entre camadas.
2. **"Que ferramenta faz o modelo 3D da parte externa de casas reais?"** → fotogrametria (RealityCapture / RealityScan / Metashape / Meshroom) para o volume real, e projeção de foto na fachada no Blender quando só existe a fotografia. IA de imagem-para-3D **não** serve para retratar a casa do seu quarteirão (seção 6.4).

---

## 2. Por que não editar o `bairro.glb` direto

Editar o GLB e salvar por cima funciona por cinco minutos e é perdido no primeiro `gerar_bairro_3d.py`. Além disso o GLB tem asfalto, calçada e casas **separados** do terreno: mexer só na malha `terreno` deixa a rua flutuando ou enterrada. Por isso o caminho é *delta de cota aplicado na fonte*, que o gerador propaga para todas as camadas.

Medido hoje (regeração com um morro de +4 m e uma calota de −3 m):

| ponto | terreno | asfalto | calçada |
|---|---|---|---|
| morro inventado (+4 m) | **+3,94 m** | **+3,74 m** | **+3,72 m** |
| calota inventada (−3 m) | **−2,99 m** | **−2,86 m** | **−2,86 m** |
| local sem edição | −0,00 m | −0,00 m | +0,00 m |

Onde não escultpei, o modelo ficou byte a byte igual.

---

## 3. Ciclo completo no Blender

### 3.1 Exportar o terreno editável

```
.venv/Scripts/python.exe exportar_relevo_editavel.py
```

Gera, a partir do `bairro.glb` atual:

- `saida/terreno_editavel.glb` — só a malha `terreno`, 400 × 400 nós, célula de 3,509 m, cotas de −0,24 a 182,33 m, com a ortofoto embutida (53,3 MB). Use `--sem-textura` para um arquivo de 5,7 MB se a cena pesar.
- `saida/relevo_base.json` — as cotas originais na mesma ordem dos vértices.
- opcional `--heightmap` → `saida/relevo_base_h16.png` (16 bits) + `.json` com o min/max.

Se o terreno do GLB deixar de ser grade regular, o script **aborta** dizendo isso, em vez de produzir um delta torto.

### 3.2 Esculpir

1. Blender (gratuito, GPL) → `File > Import > glTF 2.0` → `saida/terreno_editavel.glb`.
2. `Ctrl+R` / girar **-90° no eixo X** para o modelo ficar deitado (`R X -90 Enter`). *Não é obrigatório*: o `aplicar_relevo_manual.py` reconhece sozinho as 24 rotações possíveis.
3. Confirmar `Scene Properties > Units > Metric`, `Unit Scale = 1.0` (o modelo é 1 unidade = 1 metro).
4. Selecionar a malha → `Mode > Sculpt`. Escovas úteis aqui: **Draw** (empurra ao longo da normal), **Grab** (puxa vértice), **Smooth** (tira o dente da escultura), **Crease**. Mantenha **Dyntopo desligado**: se você ligar, a malha ganha/ perde vértices e o pareamento volta a ser por vizinho mais próximo (funciona, mas com perda de ~1 cm).
5. Esculpa com pincel grande (raio 30–60 m, ou seja, 10–20 nós) — a grade tem célula de 3,5 m, detalhe menor que isso é apagado na regeração.
6. `File > Export > glTF 2.0` → **`saida/terreno_editado.glb`** (formato `.glb`, marque *Selected Objects* se a cena tiver mais coisas). Não precisa aplicar rotação nem escala.

### 3.3 Converter a escultura em delta e regerar

```
.venv/Scripts/python.exe aplicar_relevo_manual.py
.venv/Scripts/python.exe gerar_bairro_3d.py --usar-relevo-manual
```

`aplicar_relevo_manual.py` imprime a orientação que reconheceu e escreve:

- `saida/relevo_manual.json` — delta em metros por nó (só isso entra no gerador);
- `saida/relevo_manual_dif.png` — mapa azul/vermelho do que você mudou (azul = baixou, vermelho = subiu). **Olhe esse PNG antes de regerar** é a forma mais rápida de descobrir se a escultura saiu espelhada ou no lugar errado.

O gerador avisa no início: `[+] Relevo manual aplicado: ... delta máximo 3.993 m | nós alterados 7334`. Se `saida/relevo_manual.json` não existir, ele avisa e segue automático.

Cuidados:
- `--exag` precisa ficar em **1.0** (padrão). Delta é em metro absoluto; com exagero vertical a base muda e a edição perde o sentido (o script avisa).
- Se a mediana do deslocamento passar de 5 m em a malha toda, o `aplicar_relevo_manual.py` **aborta**: quase sempre é erro de escala/eixo, não escultura.
- A edição é persistente: `saida/relevo_manual.json` fica no projeto, então toda regeração futura pode usá-lo.

### 3.4 Alternativas sem abrir o Blender

| caminho | como | quando serve |
|---|---|---|
| heightmap 16 bits | `exportar_relevo_editavel.py --heightmap` → pintar no GIMP/QGIS → `aplicar_relevo_manual.py --heightmap <png>` | edição de cotas em programa de imagem; é também o que o Unity/Terrain pede |
| marcações azul/verde no mapa | `criar_mapa_relevo_editavel.py` + `gerar_bairro_3d.py --usar-marcacoes-relevo` | rabiscar no PNG de referência sem mexer em malha. **Está desligado por padrão** (`saida/relevo_ajustes_usuario.json` grava `enabled: false`) |
| tocar a malha direto no Three.js | não existe hoje | — |

---

## 4. Unity: como entrar nisso

O `bairro.glb` é o contrato entre o gerador e qualquer engine. Nada no Unity muda o arquivo do Blender.

**Importar.** `glTFast` (grátis, código aberto, via Package Manager do Unity ou GitHub) lê `.glb` e resolve Draco/Meshopt. Sem ele, o importador glTF da Unity Asset Store. Ao importar, confira escala 1.0 e **eixo**: o GLB do gerador é **Z-up** (trimesh), e o visualizador Three.js gira −90° no X para compensar. No Unity (Y-up) o prefab vai aparecer em pé/ deitado igual ao Three.js; se vier torto, aplique rotação X = −90° no pai, não nos vértices.

**Três formas de usar o relevo:**

1. **Malha direta + `MeshCollider` (recomendado para o kart).** Zero conversão, geometria idêntica ao navegador, e é o que o visualizador Three.js já faz. Ruim só para escavar/pintar terreno.
2. **Terrain da Unity a partir do heightmap.** `exportar_relevo_editavel.py --heightmap` gera PNG 16 bits, mas **o Terrain da Unity exige resolução 2ⁿ+1** (257, 513, 1025) e 400 × 400 não é válida → reamostrar para **513 × 513** (célula de ~2,73 m). Além disso a importação de heightmap do editor espera `.raw` little-endian ou `.r16`, não PNG 16 bits. *Não testei esse caminho no editor*; se for por aqui, eu gero o `.raw` já reamostrado num script.
3. **Assets que convertem malha em Terrain.** "Mesh to Terrain" e "Terrifier" na Asset Store fazem isso; preços que circulam (≈ US$ 39 e ≈ US$ 50) — **não confirmado**, confira na loja. Não é necessário para o kart.

**Física do kart.** Não tente escrever a física do zero dentro do Unity antes de validar no navegador: `Edy's Vehicle Physics` e `Kart Micro Vehicle Physics` são as escolhas comuns (preços **não confirmados**). Mas atenção: as regras G-01..G-09 da `ESPECIFICACAO_PISTA_CORRIDA.md` são agnósticas de engine — primeiro acerto a colisão por impulso no Three.js (tarefa 3), depois o Unity herda o desenho.

**Colisores das calçadas.** `saida/colisores_calcada.json` (278 trechos, 22 651 pontos, altura 0,14 m, mundo do visualizador `x = x do modelo`, `z = −y do modelo`) serve tanto ao Three.js quanto a um gerador de `MeshCollider` no Unity.

---

## 5. Antes de esculpir: a fonte do relevo é o problema

O terreno hoje é **SRTM 30 m** (`saida/elevacao.json`) + **curvas de nível do Geoportal de Itabira** (91 282 pontos, deslocamento vertical de alinhamento −718,66 m, influência até 90 m da curva). Célula final de 3,5 m. Esculpir a mão compensa erro de ~1 a 3 m em pontos-localizados; **substituir a fonte de dados** resolve o bairro inteiro de uma vez:

| fonte | resolução | custo | nota |
|---|---|---|---|
| MDE/LiDAR municipal de Itabira (Geoportal/CityServer) | 0,5–2 m | gratuito | **melhor opção**; vale checar se há MDE publicado, não confirmei cobertura |
| Copernicus DEM GLO-30 | 30 m | gratuito | substitui o SRTM por versão tratada, mesma malha |
| ALOS AW3D30 | 30 m | gratuito | equivalente |
| Drone ( orto + photogrametria) no bairro | 5–20 cm | equipamento/serviço | resolve relevo **e** fachadas de uma vez |
| BlenderGIS (add-on GPL) | — | gratuito | baixa DEM do SRTM/Mapzen e cria a malha direto no Blender |
| QGIS + plugin | — | gratuito | reamostra/grida e exporta GeoTIFF que o gerador pode ler |

Regra prática: se o erro é **sistêmico** (rua íngreme demais, talude deslocado), troque a fonte. Se é **pontual** (um lote que deveria estar plano, um espigão que não existe), esculpa.

---

## 6. Fachadas de casas reais

### 6.1 Fotogrametria (volume + textura reais)

| ferramenta | licença | plataforma |
|---|---|---|
| **RealityCapture** | gratuito para empresa com receita < US$ 1 mi; assento comercial ≈ US$ 1 250/ano (**não confirmado**) | Windows, rápido |
| **RealityScan** (Epic) | gratuito com conta Epic | iPhone/Android |
| **Metashape** | US$ 179 (base) / US$ 3 499 (pro) (**não confirmado**) | Win/Mac/Linux |
| **Meshroom / COLMAP** | gratuitos, código aberto | Linux/Win |

Protocolo de captura de fachada (vale para qualquer um deles): 40–80 fotos, 70 % de sobreposição, mover **em torno** da fachada em 2–3 linhas (base, meia-altura, topo) sem girar a câmera; luz difusa (nuvem ou fim de tarde); nada de zoom; EXIF preservado. Uma casa de esquina dá ~15 minutos de campo e ~20–60 minutos de processamento. Depois: limpar no Blender, reduzir para < 100 k triângulos, `UV unwrap`, `Bake` da textura em 2k.

### 6.2 Só tenho a foto da fachada (rota mais barata)

Para o nosso caso (uma casa por lote, ruas já no OSM), o volume realista **procedural + foto projetada** costuma render mais que fotogrametria:

1. Volume do lote já existe: o gerador faz paredes a partir do polígono OSM/Geoportal e telhado pela ortofoto (`[+] Coberturas pela ortofoto: planas=1346 | telha inclinada=172`).
2. No Blender, `Add > Camera`, posar a câmera com o mesmo ângulo/lente da foto (o `EXIF` da imagem resolve a lente), colar a foto como *film/backdrop*.
3. `Image > Texture Paint` no modo **Camera Project** (`Face Maps`/multires ou `Shading > Texture Paint` com projeção de câmera) e pintar a foto na parede.
4. Inpaint das janelas/portas que o fotógrafo tapou, se quiser reusar a textura em outra casa.
5. Exportar o lote como GLB e `aplicar_piloto_rua_pardal.py` já sabe embutir material no `bairro.glb` — é assim que a casa-piloto da Travessa do Pardal entrou.

Isso usa a **sua** foto (ou foto tirada por você), o que elimina o problema de licença da seção 6.5.

### 6.3 Caseado procedural

Archipack (base gratuita no Blender; variantes pagas **não confirmadas**) e Buildify geram casas completas por parâmetros (pavimentos, telhado, esquadrias, muro). Serve para preencher o fundo do cenário rápido; não reproduz **a** casa real do lote.

### 6.4 IA imagem-para-3D — por que não serve aqui

Meshy, Tripo, Rodin, Hunyuan3D, TRELLIS, SF3D: geram um objeto **plausível**, não o volume da casa. Eles trocam janelas, inventam recuos, fundem o muro com a fachada e não têm métrica (não há como saber a altura real do pé-direito). Para um jogo onde a pessoa conhece o bairro, isso é pior que um volume procedural correto. Usam bem para: **objeto isolado de adorno** (lixeira, banco, poste decorativo), nunca para edifício.

### 6.5 Bibliotecas e restrições legais

- **Sketchfab** e **Poly Haven**: modelos CC0/CC-BY prontos; checar licença de cada item antes de embutir no jogo.
- **Google Street View**: as imagens **não** podem ser usadas comercialmente nem redistribuídas (termos do Maps Platform). Servem como referência visual para você modelar/txturizar, não como textura no produto.
- **Cesium World Terrain / Google Photorealistic 3D Tiles**: uso offline/derivados não é liberado na faixa gratuita; a licença comercial do Cesium ion é ≈ US$ 149/mês (**não confirmado**). Não dá para extrair um `.glb` dessas bases legalmente para um jogo publicado.
- A **ortofoto municipal 2020** que já texturiza o modelo veio do Geoportal de Itabira (dados abertos do município) — confirmar termos antes de publicar.

---

## 7. O que eu faria nesta ordem (custo zero)

1. Rodar o ciclo do Blender numa área pequena (ex.: o entorno da Travessa do Pardal) para validar o fluxo na sua máquina e ver o `relevo_manual_dif.png`.
2. Pedir ao Geoportal de Itabira/CityServer um **MDE ou LiDAR** do bairro. Se existir, substitui meia tarde de escultura.
3. Escolher 2–3 casas visíveis da rua-piloto, fotografar a fachada (celular, 20–40 fotos) e rodar **RealityScan** (grátis) ou a rota 6.2 (foto projetada).
4. Sair do resultado para o GLB com `aplicar_piloto_rua_pardal.py`, que já patcheia material sem regerar tudo.

---

## 8. Verificação

```
.venv/Scripts/python.exe testes/teste_ciclo_relevo_manual.py
```

Saída de hoje (30/10/2026):

```
[*] caminho malha exportada do Blender:
OK  +4 m em (-260,210): recuperado +3.99 m
OK  -3 m em (120,-300): recuperado -3.00 m
OK  fora das esculturas: |delta| máx 0.001 m
[*] caminho heightmap 16 bits:
OK  +4 m em (-260,210): recuperado +3.99 m
OK  -3 m em (120,-300): recuperado -3.00 m
OK  fora das esculturas: |delta| máx 0.006 m
[+] Ciclo relevo manual íntegro: eixos, pareamento e deltas conferem.
```

E a regeração completa (`gerar_bairro_3d.py --saida saida_relevo_teste --usar-relevo-manual`) produziu o GLB com o morro nas camadas de terreno, asfalto e calçada (tabela da seção 2), com o resto do bairro idêntico.

---

## 9. Ainda aberto (para não parecer que sumiu)

1. **Dobra/degrau de relevo na rua.** As junções foram fechadas (0,0000 m de diferença máxima em 96 nós), mas ao tirar o corte duro de declive o diagnóstico achou **mais** triângulos íngremes que antes: `>25 % = 2826` (baseline era 187), máximo 113 %, e um salto de 8,24 m em (94,0; −232,0) na Rua Araponga. Precisamos de um limitador de declive **local**, que não desloque as cotas dos nós. Nada disso está consertado ainda.
2. **Colisão do meio-fio no `saida/index.html`** continua travando o carro (`carState.speed = 0`); a fórmula do guinada usa entre-eixos 2,55 m quando a geometria do kart é 1,77 m. Os colisores (`saida/colisores_calcada.json`) já saíram, o que faltou foi o consumo.
3. **Asfalto duplicado dentro das junções.** Cada via desenha a sua faixa, então no cruzamento duas superfícies ocupam o mesmo lugar. Medido no `vias_asfalto` do GLB atual (39 252 vértices): **316 pares** de vértices a menos de 5 cm no plano e com menos de 1 cm de desnível (z-fighting puro, e é isso que o *raycast* do visualizador resolve de forma ambígua) e 11 pares com desnível (mediana 0,105 m, p95 0,346 m). Precisamos recortar o asfalto de uma das vias na boca do cruzamento, como já foi feito com calçada/meio-fio/sarjeta.
