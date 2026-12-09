# Fachadas medidas a partir de fotos — ciclo multiview até o `bairro.glb`

**Versão:** 1.0 · **Data:** 31/10/2026 · **Alvo:** `saida/bairro.glb`
**Código:** `fachada_multiview.py` (aquisição) → `reconstruir_fachada.py` (retificação + altura + laudo) → `embutir_fachadas.py` (placas no GLB). Geometria de câmera em `fachada_foto.py`.
**Medições deste documento:** rodada em 31/10/2026 sobre as 11 casas já adquiridas em `saida/fachadas/`, sem gastar chamada nova de API (todas as imagens já estavam em disco). Registro do GLB: `saida/fachadas/embutidas.json`.
**Teste que segura o pipeline:** `testes/teste_fachada_multiview.py` (7 passos, caso sintético com verdade conhecida).

---

## 1. O que este ciclo faz — e o que ele **não** faz

Entra a aresta de fachada de uma casa (do footprint georreferenciado do OSM) e 2–3 fotos Street View do mesmo plano. Saem três coisas medidas, cada uma com um número de erro grudado:

1. **Textura retificada** — as vistas fundidas no plano da parede, em `px/m` conhecido, recortada exatamente na banda base→topo (`fachada.png`).
2. **Altura da parede por canto** — `altura_no_a_m` e `altura_no_b_m`, com incerteza e rugosidade separadas.
3. **Placa texturizada dentro do `bairro.glb`** — um quad vertical nos cantos reais da parede, com o nível ancorado no modelo e a inclinação vinda da foto.

O que ele **não** faz, e é bom dizer antes de confiar no resultado:

- **Não reconstroi volume.** Não há telhado, bay-window, recuo, portão nem profundidade: a saída é um plano. Fotogrametria de verdade (COLMAP/RealityCapture) é outro trabalho, e não roda neste ambiente.
- **Não mede nível absoluto.** Ver §4 — é um teorema, não uma limitação de ajuste.
- **Não reconhece objeto.** Não sabe se o que está na foto é muro, casa, tela de fundo ou mato. O único sinal de conteúdo disponível é a divergência entre vistas (§8).

**Veredito medido nesta rodada (11 casas adquiridas):**

| nível | o que significa | quantas |
|---|---|---|
| **A** | geometria e altura conferem por dois caminhos, sem ressalva | **0** |
| **B** | serve para o jogo, mas com o que está listado na ressalva | **2** — `5de92ba8` (Tv. Limeira), `dc7bef6f` (R. Juriti) |
| **C** | não serve | **9** |

Das 2 aprovadas, **2 entraram no `bairro.glb`** (`87.193.660 B`, 53 geometrias; backup do que era antes: `saida/bairro.glb.bak`, `86.086.152 B`). O caso sintético do teste sai A, com 0 motivos e 0 ressalvas — ou seja, o estimador está certo; o que falta é aquisição (§11).

---

## 2. Como rodar

```
# 1. aquisição: planeja vistas, baixa do Street View, escreve o manifesto
.venv/Scripts/python.exe fachada_multiview.py --rua "Rua Juriti" --top 6
.venv/Scripts/python.exe fachada_multiview.py --casa <building_id> --apenas-plano   # sem gastar chamada

# 2. retificação + altura + laudo (lê só o que está em disco, roda offline)
.venv/Scripts/python.exe reconstruir_fachada.py --todas
.venv/Scripts/python.exe reconstruir_fachada.py --casa <building_id> --px-metro 120

# 3. embutir no GLB (só A e B; --seco não grava nada)
.venv/Scripts/python.exe embutir_fachadas.py --seco
.venv/Scripts/python.exe embutir_fachadas.py --nivel AB --cota terreno
```

Duas ordens que importam:

- **`aplicar_piloto_rua_pardal.py` roda antes de `embutir_fachadas.py`.** O piloto chama `clear_old_details()`, que apaga todo nome começado por `fachadas_streetview_` — embutir antes é trabalho apagado.
- `reconstruir_fachada.py` **antes** de `embutir_fachadas.py`, sempre: o embutidor lê o `laudo.json` que o reconstrutor escreve e avisa (sem consertar) se o recorte não cobre o platô medido.

---

## 3. A geometria: um plano, uma homografia, e por que o quad sai exato

`eixos_parede(a, b, z_base, z_topo, declive)` monta o plano da parede a partir dos dois cantos da aresta:

- `eu` é o eixo horizontal **inclinado** — a parede acompanha o caimento da rua, então a largura do plano é `largura_planta · hypot(1, declive)`.
- `ev` é **exatamente vertical**. Isso não é um detalhe de bom gosto: é o que faz `v` do plano ser `z` do mundo. Por causa disso o quad escrito no GLB usa as cotas medidas direto nos vértices, sem projeção nem correção, e a textura fica na escala certa em qualquer ponto da parede.
- A homografia `H = K · [Rᵀeu, Rᵀev, Rᵀ(A−C)]` leva `(u,v)` do plano ao pixel da foto, com `K` da pinhole do Street View (quadro 640×640, FOV 50°). A inversa faz o caminho contrário e é usada tanto pela retificação quanto pela detecção de contorno.

O pano vem do manifesto com a pose **devolvida pela Metadata API** (não a pedida), que é a que vale. Por isso o `reconstruir_fachada.py` refaz a homografia exatamente como o planejador montou, dias depois e sem rede.

## 4. O resultado estrutural que manda em tudo

**Uma foto de um plano é invariante sob uma translação vertical comum da câmera e da parede.** Mover câmera e parede 3 m juntas dá exatamente a mesma imagem. Não é ruído nem aproximação: é simetria do modelo de imagem.

Consequência direta — o conjunto observável é:

- `b = z_cam − z_base`, **por pano** (medido, é o que `resolver_pose` ajusta);
- `h` da parede e a inclinação da linha do topo relativo à base (medidos);
- **não** `z_base` nem `z_cam` absolutos. Esses vêm de prior: o relevo modelado no pé da parede (`SIGMA_COTA_BASE_M = 0,40 m`) e a altura da câmera no carro do Street View (`ALTURA_CAMERA_PADRAO`, com `SIGMA_B_M = 0,60 m` porque o pé da parede pode estar um terraço acima ou abaixo).

O laudo grava `camera_sobre_a_base_m`, que é o número medido, e `cota_base_incerteza_m = 0,40`, que é o que se emprestou. Uma casa cujo `camera_fora_do_plausivel` acusou altura de câmera absurda (`< 1,20 m` ou `> 4,50 m`) recebe `aviso_relevo`: a **geometria** da fachada não depende daquele número, mas a **cota absoluta** escrita no GLB depende do relevo — e o relevo ali está errado.

É por isso também que a divisão feita no GLB é: **nível absoluto do modelo, inclinação da foto** (§9). Ancorar os dois cantos no terreno do GLB seria dar ao quad um pé torto com que a foto discorda — na `5de92ba8` o relevo modelado diz **+3,8%** e a varredura da foto, **−2,2%**, o que são 0,69 m de diferença entre os dois pés numa parede de 11,5 m.

---

## 5. Dois estimadores independentes, e a conferência entre eles

A altura não sai de um ajuste só. Saem dois, com ruídos diferentes:

| estimador | o que vê | o que pode errar |
|---|---|---|
| **grampos + `resolver_pose`** | 16 pontos de canto por vista (quinas de porta/janela/quina vertical da fachada), ajustados por mínimos quadrados com huber em 2σ e os priors do §4 | uma quina mal pareada, um plano não plano (bay, ar-condicionado, reboco) |
| **`medir_contorno`** | a linha do chão e a linha do topo detectadas **dentro do plano retificado**, coluna por coluna, por filtro casado | a testeira ondulada, mato no pé, muro vizinho no fundo da foto |

A rúgua que torna os dois possíveis é geográfica: o canto da fachada tem `u` conhecido de graça, porque o footprint é georreferenciado. É a única medição em metros que existe fora do modelo.

Se os dois discordam em mais de **0,30 m** (`|contorno − cantos|`), o laudo é C com o motivo "as duas medições da altura divergem". Essa é a conferência que pega erro sistemático — um único estimador bonito e torto passa, dois não.

**Antes dos dois:** o bootstrap. `alinhar_base` varre `b` de 15 em 15 cm (0,60–6,00 m) e vence o `b` que põe a *maioria* das amostras sobre uma linha nítida (`NIDEZ_MINIMA = 7,0`), não o que acha a linha mais nítida de todas — um lock numa soleira brilhante vale mais em média que seis locks numa fiada. `varrer_declive` faz o mesmo para o caimento da base, em passos de 1%, faixa ±`SIGMA_DECLIVE = 0,06`: o `dz/dx` que a **foto** diz, não o do relevo.

---

## 6. A altura: mediana por coluna, e as duas incertezas diferentes

`medir_contorno` devolve, por coluna do plano, a base e o topo detectados. O vão coluna a coluna (`ht − hb`) é o que se estatística:

- **`rugosidade_topo_m`** = 1,4826 · MAD dos vãos. É o **quanto a parede oscila** de uma coluna para a outra.
- **`incerteza_altura_m`** = 1,25 · MAD / √n. É o **erro da mediana** com `colunas_pareadas` ~1.000.

As duas não são a mesma coisa e a diferença importa para o jogo: uma parede pode ter altura média conhecida a 2,5 cm e, ao mesmo tempo, o topo passear 66 cm coluna a coluna. O quad escrito no GLB tem topo **reto**, então o erro geométrico efetivo da placa é a rugosidade, não a incerteza. Dizer "altura 3,21 ± 0,025 m" sem a rugosidade ao lado seria vender como medida de forma o que é só medida de média.

Os cantos vêm de `np.interp` de `v_topo − v_base` em `u = 0` e `u = largura`, e são o que o GLB usa — a platibanda não é paralela à rua, então uma altura só não descreve os dois lados do quad.

**Dois itens abertos, registrados aqui em vez de escondidos:**

1. Três casas (`5de92ba8`, `dc7bef6f`, `fd3cac65`) dão `rugosidade_topo_m` **exatamente** 0,6615 m. Três paredes diferentes não oscilam igual a quatro casas decimais; isso tem cheiro de saturar num degrau do detector (as três têm `ny = 594` no canvas), não de propriedade da parede. Não sei ainda qual das duas coisas — fica como item em aberto.
2. A fórmula do erro padrão divide por √n, e n é o número de colunas — mas as colunas **não são independentes** (a mesma linha de topo, amostrada em 1.000 lugares). O `±0,025 m` é, no melhor caso, o erro da mediana amostral sob um ruído que não é iid. Tratar como "a altura está certa a 2,5 cm" é ler demais no número.

**Um erro meu, documentado para não repetir:** a versão anterior do laudo usava como "incerteza" o desvio do vão medido entre as **duas retas ajustadas** (base e topo). Uma rampa entre duas retas tem desvio constante — a métrica media inclinação, não incerteza, e dava 0,17 m num lote tomado por mato: a linha estava errada e o número, bonito. Por isso hoje o desvio é calculado **coluna a coluna**, com as duas detecções pareadas na mesma coluna.

---

## 7. O laudo A/B/C: cada porta e de onde veio o número

Nada aqui foi chutado "de cabeça": as tolerâncias vêm ou da física do problema (pixels da foto, incerteza do relevo) ou da distribuição medida nas 11 fachadas desta rua.

| # | porta | condição | nível | de onde vem o limiar |
|---|---|---|---|---|
| 1 | convergência do ajuste | não convergiu | C | — |
| 2 | resíduo da pose | `rm > tol_pose = max(0,15; 6/px_foto)` | C | compara ao **erro do modelo** (parede real não é plana; aresta do OSM vale ±0,2 m), não ao ruído do detector. Cobrar 2,5σ com σ = 2 cm seria exigir parede plana a 5 cm — nenhuma das 11 o é |
| 2b | resíduo entre metade e a tolerância | `tol_pose/2 < rm ≤ tol_pose` | B | mesma grandeza, faixa de "passou raspando" |
| 3 | resolução da foto | `px_foto < 12` | C | abaixo disso um pixel da foto vale mais de 8 cm; não se mede linha nenhuma |
| 4 | linha do topo | não encontrada no plano | C | sem topo não há altura |
| 5 | plausível | `h` fora de 1,6–12,0 m | C | muro de casa e prédio baixo |
| 6 | vão oscila | `rugosidade > 0,80` | C | as duas linhas não delimitam a mesma parede |
| 6b | vão oscila um pouco | `rugosidade > max(0,25; 4/px_foto)` | B | 4 pixels da foto |
| 7 | linha do chão | `|base_erro_medio| > folga_linha = max(0,30; 8/px_foto)` | C | o nível absoluto **não** é observável (§4) e a cota já vale ±0,40 m; 30 cm é também o módulo de um bloco de vedação — a ambiguidade própria de fiada em fiada |
| 7b | chão deslocado | `> 0,15` | B | idem, faixa de aviso |
| 8 | os dois estimadores | `|contorno − cantos| > 0,30` | C | §5 |
| 9 | conferência independente | `n_topo < 2` | B | a altura veio de um só estimador |
| 10 | cobertura da foto | `cobertura_recorte < 0,35` | C | textura inventada é pior que textura ausente |
| 11 | conteúdo do plano | `disp > 45` / `> 25` | C / B | §8 |
| 12 | câmera implausível | `camera_fora_do_plausivel` | B + `aviso_relevo` | contamina a cota absoluta, não a forma |

`nivel = C` se sobrou qualquer motivo; `B` se sobrou qualquer ressalva; `A` se não sobrou nada. `aprovado = nivel ∈ {A, B}`. O nível vai escrito nos metadados do nó do GLB, para não vender como medido o que passou com ressalva.

<!--CHUNK3-->
