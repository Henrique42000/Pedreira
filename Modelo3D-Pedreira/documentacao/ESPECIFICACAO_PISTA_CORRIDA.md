# Especificação — Pista de corrida do bairro (Pedreira)

**Versão:** 1.0 · **Data:** 30/10/2026 · **Alvo:** `saida/bairro.glb` + `visualizador.html`
**Fonte das medidas:** `diagnosticar_vias_corrida.py` → `saida/diagnosticos/vias_corrida.json`
**Dados de apoio:** `saida/perfis_viarios_auditoria.json`, `saida/osm_cache.json`, `saida/diagnosticos/sv_sheet.jpg` (Street View)

---

## 1. Objetivo

Transformar o bairro modelado em uma pista de corrida jogável, mantendo as dimensões reais das ruas:

1. **Dimensões reais** — pista, sarjeta, meio-fio e calçada com as medidas levantadas em campo/OSM (seção 2).
2. **Pista limpa** — sem calçada cruzando o asfalto, sem degrau ou dobra de relevo no meio da rua (seção 3).
3. **Colisão crível** — bater de raspão no meio-fio desvia o carro, preserva a velocidade e gera ângulo de saída; nunca trava o carro em batidas laterais pequenas (seção 4).

Fora de escopo desta versão: adversários de IA, cronometragem, voltas, áudio e interface de corrida.

---

## 2. Tamanho das ruas

### 2.1 Seção transversal modelada

```
 calçada   meio-fio   sarjeta        pista         sarjeta   meio-fio   calçada
  1,20       0,13       0,30          3,94           0,30       0,13       1,20     = 7,20 m
 (0,75 em vias estreitas)
```

| Elemento | Medida | Observação |
|---|---|---|
| Pista (asfalto) | 3,94 m (residential) | coroa central de 2% para as sarjetas |
| Sarjeta | 0,30 m | concreto, 2,5 cm abaixo da borda do asfalto |
| Meio-fio | 0,13 m de largura × 0,14 m de altura | topo com chanfro de 3 cm; faixa superior de 10 cm recebe textura de calçada |
| Calçada | 1,20 m (vias ≥ 6,0 m) / 0,75 m (vias < 6,0 m) | 12,8 cm acima da sarjeta, caimento de 2% para o meio-fio |
| Corredor total | 7,20 m (residential) | idêntico à largura OSM |

Referência visual: Street View de Pedreira — meio-fio de concreto aparente, sem pintura, topo chanfrado, sarjeta rasa e calçada de concreto com juntas a cada ~1 m. É esse o perfil implementado.

### 2.2 Inventário por classe (dentro de ±700 m do modelo)

| Classe OSM | Vias | Extensão | Corredor | Pista | Calçada (cada) | Sarjeta | Meio-fio |
|---|---:|---:|---:|---:|---:|---:|---:|
| `residential` | 89 | 13.186,7 m | 7,20 m | 3,94 m | 1,20 m | 0,30 m | 0,13 × 0,14 m |
| `unclassified` | 6 | 817,6 m | 6,40 m | 3,14 m | 1,20 m | 0,30 m | 0,13 × 0,14 m |
| `service` | 2 | 107,2 m | 4,50 m | 2,80 m¹ | 0,75 m | 0,30 m | 0,13 × 0,14 m |
| `track` | 1 | 624,8 m | 3,50 m | 2,80 m¹ | 0,75 m | 0,30 m | 0,13 × 0,14 m |
| `primary` (MG-462) | 4 | 1.503,5 m | 12,00 m | 12,00 m² | — | — | — |
| **Total** | **102** | **16.239,8 m** | | | | | |

¹ Piso mínimo de 2,8 m aplicado pela fórmula; nesses casos o corredor modelado (5,16 m) fica maior que o OSM (3,5/4,5 m).
² MG-462: 7,4 m de pista + 2 × 2,3 m de acostamento asfaltado; caimento de 1,5%; sem calçada/meio-fio.
Vias de pedestre (`footway`, `path`, `steps`, `pedestrian`, `cycleway`) não geram asfalto e não entram na pista.

### 2.3 Escala do carro

| Item | Medida | Fonte |
|---|---|---|
| Kart (carroceria) | 1,16 × 2,08 m | `createKart()` em `visualizador.html` |
| Bitola externa (com pneus) | **1,62 m** | rodas em ±0,70 m + 0,22 m de largura |
| Distância entre eixos | 1,77 m | eixos em −0,93 m e +0,84 m |
| Raio da roda | 0,27 m | — |
| Altura do assoalho | 0,08 m | — |
| Massa adotada | 180 kg (kart + piloto) | parâmetro desta spec |
| Inércia de guinada | ≈ 85 kg·m² | `m·(w²+l²)/12` |

**Folga lateral:** uma rua `residential` tem 3,94 m de asfalto, ou **2,4 larguras externas do kart**. Dois karts lado a lado (2 × 1,62 m) deixam 0,70 m de folga — cabe, mas exige precisão. É a largura real do bairro e será mantida.

---

## 3. Regras geométricas da pista

### 3.1 Regras e critérios de aceite

| ID | Regra | Critério verificável | Situação atual |
|---|---|---|---|
| **G-01** | Superfície contínua: uma única face de asfalto em cada cruzamento; a via de menor prioridade é recortada dentro do polígono da junção | 0 triângulos sobrepostos com desnível > 2 cm | **Falha** — 90 cruzamentos com asfalto, 20 com degrau > 10 cm |
| **G-02** | Caimento transversal: coroa central de 2% (ruas) e 1,5% (MG-462), sem contra-caimento | desvio ≤ 0,5 ponto percentual | Passa |
| **G-03** | Inclinação longitudinal máxima: MG-462 8%; ruas locais 20%; service/track 18%; tolerância de +2 pontos | 0 triângulos acima do limite + 2% | **Falha** — 737 triângulos > 22%, 187 > 25%, 11 > 40%, 4 > 60%, máximo 173,5% |
| **G-04** | Curvas: raio mínimo de 6 m no eixo; concordância (fillet) em vértices com deflexão > 30°; miter limit 2,0; proibida autointerseção da faixa | 0 triângulo com tilt > 20°; 0 autointerseção | **Falha** — vértices de 110° (Beija-Flor) e 94,5° (Gaivota) geram dobras de até 173,5% |
| **G-05** | Cruzamentos de nível: cotas iguais nos dois eixos, resolvidas em rede (não só par a par) | \|Δz\| ≤ 2 cm em todos os cruzamentos | **Falha** — máximo 23,746 m; p95 5,891 m; 29 acima de 5 cm |
| **G-06** | Boca de cruzamento: calçada, meio-fio e sarjeta recortados no corredor da outra via; retorno de guia com raio ≥ 2,5 m | 0 triângulo dessas camadas com centro sobre o asfalto | **Parcial** — recorte implementado (2.114 + 4.445 + 2.253 triângulos); restam 35, todos nas dobras da G-04 |
| **G-07** | Aterro/corte: pavimento entre 0,10 e 0,30 m acima do terreno compactado no corredor; terreno nunca aflora | folga máx. ≤ 0,30 m; 0 vértice abaixo do terreno | **Falha** — máx. 24,8 m; 3,58% dos vértices > 1 m; mínimo 0,06 m (não aflora) |
| **G-08** | Sem caroços: variação entre células vizinhas de 1 m ≤ 5 cm; rampa local ≤ limite da classe + 3% | 0 salto > 5 cm; rampa máx. ≤ 25% | **Falha** — salto máximo 24,172 m; rampa máxima 1.690% |
| **G-09** | Rede jogável: só entra na corrida a via que cumpre G-01 a G-08; as demais são cenário com barreira física | 100% da rede jogável aprovada nos testes | A definir após correções |

### 3.2 Causas medidas dos defeitos

**A. Relevo elevado do nada.** Cada via tem o perfil suavizado isoladamente (sigma de 12 m e teto de inclinação por classe). Quando duas vias se cruzam, a reconcilição só é aplicada se a diferença for ≤ 1,2 m; acima disso o perfil é preservado. Resultado: **27 cruzamentos ficaram com cotas incompatíveis** (contando vias de pedestre) e, só entre asfalto, **20 têm degrau acima de 10 cm** — o pior com **23,746 m** em `(-298,1, -510,5)` (Rua Gavião). Ao dirigir, a rua "sobe do nada" porque a segunda superfície começa vários metros acima da primeira.

**B. Dobras nas curvas fechadas.** Os vértices de 110° (Beija-Flor, em `-184, 249`) e 94,5° (Gaivota, em `-21, -242`) fazem o offset interno da faixa cruzar o externo. Isso cria triângulos quase verticais (até 60° de tilt), caroços na pista e, como efeito colateral, empurra 35 triângulos de calçada/meio-fio/sarjeta para cima do asfalto. Corrigir a G-04 elimina os dois sintomas de uma vez.

**C. Recorte de junção — já corrigido.** O recorte antigo usava largura de asfalto de 4,2 m contra 3,94 m reais, o que removia metade das sarjetas ao longo de todas as ruas (23.214 de 46.884 triângulos). O novo recorte é por way, com máscara de 0,46 m e exclusão do próprio way (para não abrir entalhes nas emendas de segmento). Isso resolveu a calçada atravessando a boca do cruzamento; o que resta são as dobras da G-04.

### 3.3 Correção exigida do gerador

1. **Perfil em rede (G-03, G-05, G-07):** montar um grafo de nós de cruzamento e resolver as cotas de todas as vias em conjunto (mínimos quadrados com três termos: aderência ao DEM, suavidade/inclinação máxima e igualdade nos nós). Nenhum cruzamento pode ser excluído por ter diferença grande; se a igualdade exigir inclinação acima do limite, a via é reclassificada como cenário (G-09) ou vira passagem em desnível com rampa de 30 m — decisão de projeto, nunca um degrau.
2. **Fillet nos vértices (G-04):** substituir cada vértice por arco de raio ≥ 6 m antes de gerar a faixa; limitar o miter a 2,0; validar com shapely que a faixa não se autointersecta.
3. **Junção única (G-01, G-06):** no polígono da junção (interseção dos dois corredores + 0,5 m), manter só a superfície da via prioritária (MG-462 > coletora > local) e recortar a outra; unir as bordas com o mesmo perfil. Retorno de guia de 2,5 m para o carro não enroscar na quina.
4. **Aterro/corte (G-07):** o terreno deve acompanhar o perfil da via no corredor (folga nominal de 0,12 m) e só cair para o talude fora da calçada; conferir a folga máxima, não só a mínima.
5. **Exportar colisores (seção 4.4):** as mesmas polilinhas de meio-fio que sobraram do recorte, com aberturas nas bocas.

### 3.4 Rede jogável

- A corrida usa apenas vias aprovadas na G-09. As demais ficam fechadas com barreira visível (não invisível).
- Largura real mantida: a corrida é em fila indiana na maioria das ruas; ultrapassagem na MG-462 (12 m) e nos trechos retos com folga lateral.
- O percurso deve ser um circuito fechado com pelo menos 1,5 km, usando as vias aprovadas; a escolha do traçado é decisão de level design e não altera as regras acima.

---

## 4. Colisão com meio-fio e calçada

### 4.1 Defeito atual

Em `visualizador.html:1018-1026`, `roadHeightAt()` só consulta a malha `vias_asfalto`. Quando o próximo ponto não é asfalto (sarjeta, meio-fio ou calçada), o código faz `carState.speed = 0`. Consequências:

- o carro para na **borda do asfalto**, sem poder usar a sarjeta; a face do meio-fio fica 0,30 m além dessa borda (parede invisível);
- qualquer encostão lateral, mesmo a 10° e 12 m/s, zera a velocidade;
- não existe impulso, torque de guinada nem ângulo de saída — o carro não é desviado.

### 4.2 Superfícies e barreiras

| Superfície | Papel na corrida | Altura | Atrito |
|---|---|---|---|
| Asfalto (`vias_asfalto`) | rolável | — | 1,0 (referência) |
| Sarjeta (`vias_sarjetas`) | rolável (0,30 m de cada lado) | −2,5 cm | 1,05 |
| Meio-fio (`vias_meio_fio`) | **barreira** de 0,14 m | +0,14 m | — |
| Calçada (`vias_calcadas`) | não rolável no modo corrida | +0,128 m | 3,5 (se liberada) |

A largura útil para o carro numa rua `residential` passa a ser **4,54 m** (3,94 de asfalto + 2 × 0,30 de sarjeta). A barreira física é a face vertical do meio-fio, a 2,27 m do eixo.

### 4.3 Modelo de resposta exigido

O carro deixa de ser cinemático puro e passa a ter vetor de velocidade:

```text
estado: pos (x,z), vel (vx,vz), heading ψ, yawRate ω, steer δ
m = 180 kg,  I = 85 kg·m²
```

Detecção por OBB de **1,62 × 2,10 m** (inclui os pneus) contra as polilinhas de meio-fio, com varredura (swept) e subpasso máximo de 1/120 s. Para cada contato:

```text
n = normal do meio-fio (aponta para a pista)
t = tangente do meio-fio
vn = vel · n          (negativo = entrando no meio-fio)
vt = vel · t
r  = ponto de contato − centro de massa

jn = −(1 + e) · vn / (1/m + (r × n)²/I)
jt = clamp(−vt / (1/m + (r × t)²/I), −μ·jn, μ·jn)

vel += (jn·n + jt·t) / m
ω   += (r × (jn·n + jt·t)) / I
pos += n · penetração · 0,8
```

Classificação do impacto (o que define a sensação):

| Classe | Condição | e | μ | Guinada | Resultado exigido |
|---|---|---:|---:|---|---|
| **Roçar** | α ≤ 8° e \|vn\| ≤ 0,5 m/s | 0 | 0,25 | alinhar 3°/s à tangente | desliza junto ao meio-fio, perde ≤ 4% da velocidade |
| **Raspão** | α ≤ 20° | 0,20 | 0,30 | impulso real, limitado a 1,0 rad/s | desvia, mantém ≥ 85% da velocidade (12 m/s, 10°) |
| **Batida** | 20° < α ≤ 60° | 0,25 | 0,35 | impulso real, limitado a 2,0 rad/s | perde 30–60% da velocidade, sai em ângulo |
| **Choque** | α > 60° e vn > 5 m/s | 0,10 | 0,45 | limitado a 2,5 rad/s | pode parar; nunca atravessa a calçada |

com `α = atan2(−vn, |vt|)` e a velocidade após o contato medida na direção tangente.

**Proibições explícitas:**

- `speed = 0` **nunca** pode ocorrer em impacto de raspão (α ≤ 20°) ou roçar, em nenhuma velocidade;
- a velocidade tangente não pode ser zerada pelo impulso normal — só o atrito pode reduzi-la;
- o carro não pode atravessar o meio-fio nem "teleportar" para cima da calçada no modo corrida;
- com 60 fps e com 15 fps, o resultado deve ser o mesmo (subpassos fixos, sem tunneling).

**Subir no meio-fio** fica desligado no modo corrida. No modo livre (passeio), é permitido quando α ≤ 20° e \|vn\| ≤ 1,2 m/s, com perda de 15% da velocidade e tremor de câmera; a calçada aplica desaceleração de 3,5 m/s² e limita a 8 m/s.

### 4.4 Como foi implementado (rascunho revisado — ver 4.6 para os números)

Quatro itens do modelo acima precisaram de correção além do texto, medidos no cenário C-01:

1. **Detecção** — `contatoKartOBB()` testa os **quatro cantos** da caixa contra o segmento de meio-fio e usa como ponto de contato o canto que atravessou a linha. A primeira versão usava uma cápsula de dois círculos (raio 0,81 m, centros a ±0,24 m), que é uma aproximação conservadora da caixa: funciona para detecção, mas o braço de momento saía de só 0,24 m, o kart não guinava, ficava prensado raspando e perdia 46% da velocidade em vez de 12%. Com a caixa, o braço vai até 1,05 m.
2. **Sinal de ω** — `Ω × r` no plano (x, z) com `heading += ω·h` é `(ω·rZ, 0, −ω·rX)`, e o torque é `τ_y = rZ·Fx − rX·Fz`. Usar os sinais trocados em *ambos* os pontos produz um solver autofacente, mas que gira o bico **para dentro** do meio-fio. Corrigido em `saida/visualizador.html:1212` (velocidade do ponto) e `:1232` (torque → ω).
3. **Pneu com teto de força** — a aderência lateral era `vLat *= exp(−10·h)`, ou seja, até 120 m/s² (12 g) cortados num subpasso. Agora a força lateral é limitada a 6,0 m/s² na pista e 3,5 m/s² na calçada, o que dá ~0,15 s para limpar 1 m/s de derrapagem. É isso que permite ao kart atravessar o impacto em "caranguejo" e guinar para fora em vez de ser re-arremessado contra a pedra a cada subpasso.
4. **Roda livre** — o arrasto por inércia era `vLong *= exp(−1,1·h)` (11 m/s² a 10 m/s), que sozinho tirava 28% da velocidade na janela de 0,3 s da medição. Passou para `0,45 + 0,0055·|v|` m/s² (1,1 m/s² a 12 m/s, 2,2 m/s² a 18 m/s).

Os testes C-01..C-07 medem a **retenção contra uma corrida de referência** — o mesmo kart, no mesmo ponto, com a mesma velocidade, rodando paralelo ao meio-fio sem encostar em nada — para que o arrasto de rolamento não entre na conta do impacto. A retenção bruta (antes/depois diretos) também é impressa. A guinada é medida como **variação do ângulo de aproximação α** (positivo = fechando sobre a parede), porque o sinal do `Δheading` puro depende de a rua curvar para a esquerda ou para a direita.

### 4.5 Colisores exportados

O gerador passa a gravar `saida/colisores_calcada.json` com as polilinhas que sobreviveram ao recorte de junção:

```json
{
  "versao": 1,
  "altura_m": 0.14,
  "segmentos": [
    {"via": "Rua Pardal", "lado": "esquerda",
     "pontos": [[x, z], [x, z], ...]}
  ]
}
```

Regras: uma polilinha por lado de via, quebrada nas bocas de cruzamento; sem lacunas; normais calculadas pela ordem dos pontos; mesmo traçado do meio-fio renderizado. Coordenadas em metros, no plano (x, z) do mundo do visualizador — o gerador converte do modelo Z-up com `z = −y`.

### 4.6 Testes de aceite da colisão

| # | Cenário | Critério |
|---|---|---|
| **C-01** | 10° contra o meio-fio a 12 m/s | mantém ≥ 85% da velocidade; ≥ 2° de guinada para fora; nenhum quadro com speed = 0; separação lateral cresce |
| **C-02** | 20° a 10 m/s | mantém ≥ 70%; desvia; não atravessa a calçada |
| **C-03** | 45° a 8 m/s | mantém ≥ 40%; sai em ângulo; pode subir no modo livre |
| **C-04** | 90° a 5 m/s | para em ≤ 1,5 m; sem atravessar; sem tremer |
| **C-05** | Roçar a 2 m/s | desliza em contato; perda ≤ 10%; sem parada |
| **C-06** | 100 contatos repetidos, 60 e 15 fps | sem jitter; penetração máx. ≤ 2 cm; sem tunneling |
| **C-07** | Sarjeta | carro roda até o meio-fio (4,54 m úteis), não para na borda do asfalto |

**Emenda a C-01 (o critério estava mal escrito).** "Separação lateral cresce" não é o que a física faz nem o que o piloto quer: depois de raspar o meio-fio o kart continua **colado** nele, deslizando, porque a parede devolve só o componente normal e o pneu segura o resto. O que importa e passa a ser cobrado é (a) não atravessar a linha, (b) reduzir o ângulo de aproximação e (c) manter a velocidade. O campo `ladoDaLinha` mede (a), `alphaAntes → alphaDepois` mede (b).

### 4.7 Resultado medido — 30/10/2026

Executado duas vezes sobre o mesmo código: no navegador (`saida/visualizador.html` com `bairro.glb` + `saida/colisores_calcada.json`, parede = **Rua Sabiá, lado esquerda, 47,54 m, desvio 0,001 m**, centro em x = −263,172, z = 83,508) e no harness Node (`testes/harness_kart_node.mjs`, parede sintética de 120 m com chão plano), que extrai a física do próprio HTML. As retenções coincidiram ao milésimo (0,892 / 0,747 / 0,412 / 0,970 nos dois), os contatos diferem em no máximo 1 (93 × 94 em C-03) e a penetração em no máximo 0,2 mm — a rua real tem declive e a parede do harness é plana, é dessa diferença que se trata.

| # | Retenção (ref.) | Retenção bruta | α antes → depois | Guinada para fora | v mínima | Contatos | Penetração máx. | Resultado |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| C-01 | **0,892** | 0,878 | 10,00° → 2,98° | **+7,02°** | 9,63 m/s | 49 | 1,34 cm | aprovado (≥0,85; ≥2°; sem parada) |
| C-02 | **0,747** | 0,734 | 20,00° → 12,15° | +7,85° | 5,63 m/s | 105 | 1,96 cm | aprovado (≥0,70) |
| C-03 | **0,412** | 0,403 | 45,00° → 25,37° | +19,64° | 0,99 m/s | 94 | 2,65 cm | aprovado (≥0,40; classe batida) |
| C-04 | — | — | 90° de frente | — | parou a **0,06 m** do contato (0,41 m no total) | — | 3,26 cm | aprovado (≤1,5 m; lado 1,07 m, não atravessou) |
| C-05 | **0,970** | 0,883 | 4,00° → 2,43° | +1,57° | 1,00 m/s | 44 | 0,06 mm | aprovado (perda ≤ 10%; sem parada) |
| C-06 | — | — | — | — | — | — | 1,31 cm | aprovado: 25 repetições a 60 fps e a 15 fps deram **desvio 0,000 m** entre as duas taxas e espalhamento 0,000 m |
| C-07 | — | — | paralelo, 2 cm do meio-fio | — | termina a 18 m/s | **0** | 0 | aprovado: roda colado na sarjeta sem ser travado pelo meio-fio |

Baseline antes destas correções, na mesma parede e no mesmo cenário C-01: retenção 0,54, guinada −0,7° (para *dentro*), velocidade mínima 0,55 m/s e 197 dos 220 subpassos em contato — o quadro que motivou a seção 4.4.

C-03 chega a 0,99 m/s no fundo do impacto: a classe *batida* (45°, \|vn\| = 5,7 m/s) é a única que pode quase parar o kart, e a proibição de `speed = 0` da seção 4.3 continua valendo só para roçar e raspão — C-01, C-02 e C-05 não tiveram nenhum quadro parado (`paradas = 0`, v mínima 9,63 / 5,63 / 1,00 m/s).

---

## 5. Modelo do veículo

| Parâmetro | Valor atual | Exigência |
|---|---|---|
| Aceleração | 8,5 m/s² (13 com Shift) | manter |
| Velocidade máxima | 18 m/s (28 com Shift) | manter (65/101 km/h) |
| Ré | 7 m/s | manter |
| Frenagem | 18 m/s² | manter |
| Ângulo de esterço | 0,55 rad | manter |
| Entre-eixos na guinada | 2,55 m no código | **1,77 m** — feito; a malha do kart tem eixos em z = −0,93 e +0,84 |
| Estado de velocidade | escalar `speed` | **vetor (vx, vz)** — feito |
| Passo de simulação | variável (dt do quadro) | fixo em 1/120 s, acumulador, máx. 8 subpassos (cobre 15 fps) — feito, C-06 dá desvio 0,000 m |
| Arrasto de roda livre | `exp(−1,1·t)` = 11 m/s² a 10 m/s | `0,45 + 0,0055·\|v\|` m/s² (1,1 a 12 m/s, 2,2 a 18 m/s) |
| Aderência lateral | cortada por exp(−10·t), sem teto de força | teto de 6,0 m/s² na pista, 3,5 m/s² na calçada |
| Braço do contato | cápsula de 2 círculos: 0,24 m | caixa 1,62 × 2,10 m: até 1,05 m no canto |
| Sentido de ω | `Ω × r` com os sinais trocados no ponto e no torque | `pV = v + (ω·rZ, −ω·rX)`, `τ_y = rZ·Fx − rX·Fz` |

---

## 6. Validação

### 6.1 Automática

```bash
.venv/Scripts/python.exe diagnosticar_vias_corrida.py
```

O script mede asfalto, dobras, degraus de cruzamento, rampas, folga de terreno e invasões de calçada. Critérios de aprovação:

- `dobras.tilt_acima_20graus = 0` e `dobras.acima_22pct = 0`;
- `cruzamentos.degrau_max_m ≤ 0,02` e `cruzamentos.acima_2cm = 0`;
- `rampas.maior_salto_entre_celulas_m ≤ 0,05`;
- `asfalto.folga_sobre_terreno.max_m ≤ 0,30` e mínimo ≥ 0,10;
- todas as camadas com `triangulos_sobre_asfalto = 0` em `invasoes_no_asfalto`.

Os testes C-01 a C-07 rodam em uma cena de teste determinística no visualizador (flag `?teste=colisao`), que imprime velocidade, guinada e separação antes/depois.

### 6.2 Visual

Capturas obrigatórias nos quatro pontos hoje defeituosos:
`(-184, 249)`, `(-185, 258)`, `(-21, -242)` e `(158, -167)`, em vista aérea e ao nível do carro. Critério: nenhuma dobra, degrau ou calçada sobre o asfalto.

Evidências da correção de junção já aplicada: `saida/diagnosticos/verificacao_juncao_curbs.jpg` (vista aérea) e `saida/diagnosticos/verificacao_meiofio.jpg` (nível do carro).

### 6.3 Estado atual medido (baseline)

| Métrica | Valor |
|---|---|
| Asfalto | 51.560 triângulos · 74.511 m² |
| Dobras > 22% / > 25% / > 60% | 737 / 187 / 4 (máx. 173,5%, Rua Gaivota) |
| Cruzamentos com asfalto | 90 · degrau máx. 23,746 m · 20 acima de 10 cm |
| Salto de altura em 1 m | 24,172 m (Rua Gavião) |
| Folga sobre o terreno | mín. 0,06 m · mediana 0,371 m · máx. 24,8 m |
| Calçada/meio-fio/sarjeta sobre asfalto | 8 / 21 / 6 triângulos (todos nas dobras) |

---

## 7. Fases de implementação

1. **Gerador** — perfil em rede, fillet de vértices, junção única, ajuste de aterro e exportação dos colisores. Reprocessar o GLB e rodar a seção 6.1 até passar.
2. **Visualizador** — vetor de velocidade, leitura dos colisores, resposta por impulso, tipos de superfície, subpassos fixos. Implementar os testes C-01 a C-07.
3. **Pista** — definir o circuito fechado sobre a rede aprovada, barreiras visuais nas vias fora da G-09, volta cronometrada.

## 8. Decisões abertas

- **Cruzamentos com 23 m de diferença:** reconciliar em rede pode exigir inclinação acima de 20% em trechos curtos. Proposta: priorizar aderência ao DEM, aceitar até 25% em ruas locais e transformar em cenário o que passar disso. Requer aprovação.
- **Subida no meio-fio:** desligada na corrida; confirmar se o modo livre deve permitir.
- **Traçado do circuito:** escolher entre os eixos aprovados depois da fase 1.

## 9. Reprodução das medidas

```bash
.venv/Scripts/python.exe diagnosticar_vias_corrida.py
# saídas: saida/diagnosticos/vias_corrida.json
```

O diagnóstico lê o GLB sem depender de renderização (acessores glTF diretos) e usa o mesmo datum do modelo. As referências de Street View que orientaram a seção 2 estão em `saida/diagnosticos/sv_sheet.jpg`.

Testes de colisão C-01..C-07 (seção 4.7):

```bash
# 1) Offline, parede sintética, ~0,1 s por rodada. Extrai a física do HTML.
node testes/harness_kart_node.mjs
node testes/harness_kart_node.mjs 10 12 0,35 --traco   # histórico subpasso a subpasso

# 2) No navegador, com bairro.glb e os colisores reais da Rua Sabiá.
.venv/Scripts/python.exe servidor_teste.py     # threading + daemon threads em 127.0.0.1:8765
# abrir http://127.0.0.1:8765/saida/visualizador.html e no console:
#   await (await fetch('/testes/cenarios_colisao_kart.js')).text().then(eval)
#   console.table(window.cenariosColisao.todos())
```

O servidor usado nos testes é `servidor_teste.py`: `ThreadingTCPServer` com `daemon_threads = True`, porque o carregamento abre várias conexões concorrentes (o GLB de 84 MB, o `saida/colisores_calcada.json` e as texturas do avatar) e o `Ctrl+C` precisa liberar uma conexão pendente. `python -m http.server` também é threading desde o Python 3.7 (confirmando no `Lib/http/server.py` do interpretador do venv, 3.11.9), mas não ajusta `daemon_threads` — se ele for usado, confira no console do navegador se `colisores_calcada.json` respondeu 200 antes de confiar em qualquer medida de colisão.

`testes/cenarios_colisao_kart.js` é o único lugar onde os cenários existem — o harness Node lê o arquivo e chama `montarCenarios(gancho, parede)`, então navegador e Node avaliam os mesmos critérios.
