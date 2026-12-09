# Guia passo a passo — editar o relevo no Blender, levar para o Unity e consertar a colisão do meio-fio

**Versão:** 1.0 · **Data:** 30/10/2026
**Para quem:** você, abrindo o projeto numa máquina sua, sem precisar reler o código.
**Companheiros de leitura:** `EDICAO_MANUAL_RELEVO_E_CASAS.md` (o documento de referência: fontes de dados, licenças, alternativas) e `ESPECIFICACAO_PISTA_CORRIDA.md` (as regras G-01..G-09 e os testes C-01..C-07). Este arquivo é a versão *operacional*: o que apertar, o que cada comando escreve em disco e como saber se deu certo.

Todos os números, caminhos e números de linha citados aqui foram conferidos nesta pasta em 30/10/2026. Onde um número **não** foi conferido de novo, está escrito ao lado.

---

## 1. As quatro perguntas, respondidas uma linha cada

| Você perguntou | Resposta curta | Onde |
|---|---|---|
| "Quero editar o relevo à mão no Blender." | Existe ciclo fechado: exportar o terreno → esculpir → o script devolve **um delta em metros** → o gerador soma esse delta na fonte, e **todas** as camadas (rua, sarjeta, meio-fio, calçada, talude, casas, árvores) sobem junto. | §2, §3, §4 |
| "Quero usar o Unity." | O `bairro.glb` é o contrato. O caminho curto é malha + `MeshCollider`; o `Terrain` da Unity dá trabalho (resolução e formato) e não é necessário para o kart. | §5 |
| "Que ferramenta modela a parte externa de casas reais?" | Fotogrametria (RealityScan é grátis) se você pode fotografar; projeção da foto na fachada no Blender se só existe a fotografia; Archipack/Buildify só para fundo de cenário. IA de imagem-para-3D **não** retrata a casa do lote. | §6 |
| "A colisão com o meio-fio trava o carro." | Estava travando: não havia física, havia `speed = 0`. Agora é impulso + atrito + torque, e a medição passou de 54% para 89% de velocidade mantida a 10°/12 m/s, com o bico abrindo para fora. | §7 |

---

## 2. Antes de mexer: como o relevo nasce (isso evita 90% dos erros)

O terreno **não** é uma malha solta que você edita à vontade. Ele é função de quatro coisas, aplicadas nesta ordem dentro de `gerar_bairro_3d.py`:

1. **SRTM 30 m** — grade de elevação global, cacheada em `saida/elevacao.json`.
2. **Curvas de nível do Geoportal de Itabira** — 91.282 pontos que reamarram o SRTM à realidade local, com deslocamento vertical de alinhamento de **−718,66 m** e influência até 90 m da curva.
3. **Polígonos de quadra/campo** — onde o relevo é achatado para a rua caber.
4. **`--exag`** — exagero vertical. **Tem que ficar em 1.0**: o delta manual é medido em metros absolutos, então com outro valor a base muda e a edição perde o sentido (o gerador avisa no log).

Disso sai uma grade de **400 × 400 nós**, célula de **3,5087890625 m**, cobrindo x e y de −700 a +700 m, com cotas de **−0,239 m a 182,333 m** (desnível topográfico real do bairro: 168 m). Sistema do arquivo: **modelo Z-up** — `x` = leste, `y` = norte, `z` = cota. Ordem de leitura: linha a linha com `y` crescente, e dentro da linha `x` crescente, **idêntica à ordem dos vértices no GLB**. É isso que permite comparar cota por cota sem ter que "adivinhar" o vizinho mais próximo.

Três consequências práticas que você precisa aceitar antes de pegar no pincel:

- **Detalhe menor que ~7 m (duas células) não existe.** A grade não tem vértice para representá-lo, então a regeração apaga. Esculpa com pincel de raio 30–60 m.
- **Não edite o `saida/bairro.glb` e salve por cima.** Ele é produto: o primeiro `gerar_bairro_3d.py` que rodar destrói o seu trabalho. E asfalto, calçada e casas são malhas *separadas* do terreno — mexer só na malha `terreno` deixa a rua flutuando ou enterrada. O que se edita é o **terreno**; o que se entrega ao gerador é a **diferença**.
- **Erro sistêmico se resolve trocando a fonte, não esculpindo.** Se a rua inteira está íngreme demais ou o talude está deslocado 15 m para leste, o culpado é o SRTM de 30 m; a resposta certa é conseguir um MDE/LiDAR municipal (seção 5 do documento de referência tem a tabela de fontes). Esculpa serve para erro **pontual**: um lote que devia estar plano, um morro que não existe, uma vala que a curva de nível perdeu.

---

## 3. O ciclo no Blender, com todos os cliques

### 3.1 Exportar a malha editável

```
.venv/Scripts/python.exe exportar_relevo_editavel.py
```

Flags (verificadas no argparse): `--glb` (padrão `saida/bairro.glb`), `--saida` (padrão `saida`), `--sem-textura`, `--heightmap`.

O que ele escreve:

| arquivo | conteúdo | tamanho medido hoje |
|---|---|---|
| `saida/terreno_editavel.glb` | só a malha `terreno`, 400×400, com a ortofoto embutida | 53.282.168 bytes (~50,8 MiB) |
| `saida/relevo_base.json` | as cotas **originais**, na mesma ordem dos vértices | 1.152.867 bytes |
| `saida/relevo_base_h16.png` + `.json` | só com `--heightmap`: alturas em 16 bits e o min/max usados | 216.616 bytes |

Se a malha do GLB deixar de ser grade regular, o script **aborta** dizendo isso, em vez de produzir um delta torto. Essa é a proteção contra você ter editado o arquivo errado.

`--sem-textura` serve para quando a cena fica pesada no Blender: sem a ortofoto o arquivo cai muito de tamanho (o valor exato eu não remedi hoje).

### 3.2 Esculpir

1. Blender (grátis, GPL) → `File > Import > glTF 2.0` → `saida/terreno_editavel.glb`.
2. Se o modelo vier **em pé** (a parede do terreno para cima), gire: `R`, `X`, `-90`, `Enter`. **Não é obrigatório** — o `aplicar_relevo_manual.py` tenta sozinho as permutações de eixos com sinais e imprime qual orientação reconheceu. Gire você mesmo só pelo conforto de pintar.
3. `Scene Properties > Units`: `Metric`, `Unit Scale = 1.0`. O modelo é 1 unidade = 1 metro. Se você mudar isso, a mediana do delta estoura os 5 m e o script aborta — é o alarme do item 3.4.
4. Selecionar a malha → `Mode > Sculpt`. As escovas que interessam:
   - **Draw** — empurra o vértice ao longo da normal. Use **2x** ou **-2x** (o `-2x` puxa para dentro) em vez de repetir cliques com 1x.
   - **Grab** — arrasta um bloco de vértices; é a escolha certa para nivelar um lote inteiro.
   - **Smooth** — tira o "dente" da escultura. Passe depois do Draw, senão a via vem serrilhada para o gerador.
   - **Crease** — quina. Use pouco: a regeração já cria meio-fio e sarjeta por conta própria.
   - **Dyntopo: deixe desligado.** Ligando, a malha ganha e perde vértices; o pareamento volta a ser por vizinho mais próximo e você perde ~1 cm por nó. Medido no teste: **desvio horizontal máximo de 0,007 m** enquanto a grade se mantém regular.
5. Raio do pincel entre 30 e 60 m. Menos que isso a grade não segura o traço.
6. `File > Export > glTF 2.0` → salve como **`saida/terreno_editado.glb`** (extensão `.glb`; marque *Selected Objects* se a cena tiver câmera/luz junto). Não precisa aplicar rotação nem escala antes de exportar.

**A armadilha do nome — leia duas vezes.** O exportar escreve `terreno_editav**el**.glb`; o `aplicar_relevo_manual.py` lê por padrão `terreno_editad**o**.glb` (`--de` default = `saida/terreno_editado.glb`). Se você salvar por cima do nome exportado, está mandando o script comparar o arquivo com ele mesmo: o delta sai todo zero, a regeração não muda nada, e o sintoma é "esculpi e não aconteceu nada". É o erro mais provável deste ciclo.

### 3.3 Converter a escultura em delta

```
.venv/Scripts/python.exe aplicar_relevo_manual.py
```

Flags (verificadas): `--base` (padrão `saida/relevo_base.json`), `--de` (padrão `saida/terreno_editado.glb`), `--heightmap`, `--heightmap-min`, `--heightmap-max`, `--saida` (padrão `saida`), `--forcar`.

Saída típica de uma escultura real — é a corrida de hoje, 30/10/2026, do `testes/teste_ciclo_relevo_manual.py`, que escreve na pasta do teste (numa escultura sua os caminhos serão `saida\...`):

```
[+] Orientação reconhecida: modelo x = X do arquivo, modelo y = Z, cota = -Y.
    Pareamento por ordem dos vértices, desvio horizontal máx. 0.007 m.
[+] Delta do relevo: mediana |d| 0.3 mm, máx. 3.99 m, 7334 nós movidos (>2 cm) de 160000.
[+] ...\testes\saida_ciclo_relevo\relevo_manual.json  (2.3 MB)
[+] ...\testes\saida_ciclo_relevo\relevo_manual_dif.png
[*] Agora rode: .venv/Scripts/python.exe gerar_bairro_3d.py --usar-relevo-manual
```

Como ler as três linhas:

- **"Pareamento por ordem dos vértices"** = bom: a malha continuou grade regular e cada cota foi comparada com a cota certa. Se aparecer *vizinho mais próximo*, ainda funciona, com perda de ~1 cm.
- **"mediana |d|"** = quanto a escultura mudou **no grosso** do bairro. Você quer isso perto de zero — mudou só onde passou o pincel. Mediana alta significa que a malha inteira transcou (escala errada, eixo trocado, arquivo errado).
- **"7334 nós movidos (>2 cm) de 160000"** — 160000 é 400×400. Se você esculpiu um raio de 60 m, espere 600–900 nós; o valor do teste é grande porque ele faz duas esculturas largas de propósito.
- **"máx. 3,99 m"** quando você pediu +4 m é o esperado: a grade amostra em célula de 3,5 m, então o pico esculpido volta arredondado.

### 3.4 O guard-rail de 5 m

Se a **mediana** do deslocamento passar de **5 m**, o `aplicar_relevo_manual.py` aborta. Isso quase nunca é escultura: é escala em centímetros, cota em pés, eixo trocado, ou o arquivo do passo 3.1 comparado com ele mesmo. Para prosseguir mesmo assim (por exemplo se você **quiser** rebaixar o bairro inteiro): `--forcar`.

### 3.5 O passo que todo mundo pula e que salva a tarde

Abra **`saida/relevo_manual_dif.png`** antes de regerar. É o mapa do delta sobre a mesma extensão do terreno: **azul = baixou, vermelho = subiu**.

| O que você vê | O que significa |
|---|---|
| Morro no lugar certo, cor certa | pode regerar |
| Forma **espelhada** (esculpi à esquerda, mapa mostra à direita) | orientação de eixos — confira a linha "Orientação reconhecida" |
| Mancha cobrindo **tudo** | problema de escala, não de pincel (volte ao 3.2 item 3) |
| **Nada** em lugar nenhum | nome do arquivo do 3.2 item 6 está errado |

### 3.6 Regerar e conferir

```
.venv/Scripts/python.exe gerar_bairro_3d.py --usar-relevo-manual
```

O gerador lê `saida/relevo_manual.json` e imprime no começo do log:

```
[+] Relevo manual aplicado: ... | grade [400, 400] | delta máximo 3.993 m | nós alterados 7334 | fonte ...
```

Se o arquivo não existir, ele imprime `[!] --usar-relevo-manual: ... não existe; relevo segue automático.` e gera o bairro **sem a sua edição** — ler essa linha é parte do teste. Para não sobrescrever o bairro bom enquanto experimenta, use `--saida` apontando para outra pasta.

Para ver o resultado:

```
.venv/Scripts/python.exe servidor_teste.py     # http://127.0.0.1:8765/saida/visualizador.html
```

Ele é `ThreadingTCPServer` com `daemon_threads`, porque o carregamento abre várias conexões concorrentes (o `bairro.glb` de 84 MB, `saida/colisores_calcada.json` e as texturas do avatar). **Abra o console do navegador e confira se o JSON de colisores respondeu 200**: sem ele a cena aparece igual, mas não há barreira nenhuma, e qualquer impressão sobre "o carro desviou" é falsa.

O `saida/relevo_manual.json` fica no projeto: toda regeração futura pode usá-lo. É o oposto de editar o GLB — a edição sobrevive ao gerador.

### 3.7 Alternativas sem abrir o Blender

| caminho | como | quando serve |
|---|---|---|
| heightmap 16 bits | `exportar_relevo_editavel.py --heightmap` → pintar no GIMP/QGIS → `aplicar_relevo_manual.py --heightmap <png> --heightmap-min <cota do preto> --heightmap-max <cota do branco>` | editar cotas num programa de imagem; é também o formato que o Terrain da Unity pede |
| marcações azul/verde no mapa de referência | `criar_mapa_relevo_editavel.py` (sem flags) + `gerar_bairro_3d.py --usar-marcacoes-relevo` | rabiscar no PNG sem mexer em malha. **Está desligado por padrão**: `saida/relevo_ajustes_usuario.json` tem `"enabled": false` e o gerador só lê as marcações com a flag |
| tocar a malha direto no Three.js | não existe hoje | — |

---

## 4. Por que a escultura aparece na rua, no meio-fio e nas casas

Este é o ponto que faz o ciclo valer a pena, e é simples de entender sabendo onde olhar no código. Dentro de `gerar_bairro_3d.py`:

- `alt_bruta(x, y)` (**:537**) é *a* função de cota do projeto: SRTM + curvas do Geoportal, com um *feather* de 35 m para o terreno não costurar onde acaba a cobertura das curvas.
- Com `--usar-relevo-manual`, o gerador guarda essa função como `alt_bruta_base` e **redefine** `alt_bruta` (**:573**) para devolver `base + delta`. O delta vem de `saida/relevo_manual.json` por um interpolador de grade regular (**:538**, `carregar_deltas_relevo`), com `fill_value=0` — fora da grade editada, delta zero.
- **Todo o resto do bairro já pergunta a cota a `alt_bruta`.** Os três consumidores são o perfil de cada via (**:678**), a grade do terreno 400×400 (**:837**) e o nivelamento de corredores marcados como "plano" (**:1060**). É o perfil da via **:678** que depois vira asfalto, sarjeta, meio-fio e calçada.

Ou seja: você não cola a escultura em cada camada. Você soma na fonte, e asfalto, sarjeta, meio-fio, calçada, talude, casas e árvores **sobem junto**, porque todos leem a mesma função. É por isso que não aparece degrau entre a rua e a calçada depois de editar.

O efeito, medido numa regeração completa em 30/10/2026 com uma escultura de +4 m e outra de −3 m:

| ponto | terreno | asfalto | calçada |
|---|---|---|---|
| morro inventado (pedi +4 m) | **+3,94 m** | **+3,74 m** | **+3,72 m** |
| calota inventada (pedi −3 m) | **−2,99 m** | **−2,86 m** | **−2,86 m** |
| local sem edição | −0,00 m | −0,00 m | +0,00 m |

Os ~20 cm de diferença entre o terreno e o asfalto não são erro: cada camada tem deslocamento próprio em relação à cota bruta (a rua fica sobre a cota do **perfil suavizado**, o meio-fio soma +0,14 m, a calçada +0,128 m), e `suavizar_perfil_via`, chamado logo depois de **:678**, limita a inclinação da via — ela acompanha o morro, mas um pouco menos que o terreno ao lado.

**Transparência sobre a tabela acima:** a pasta daquela regeração (`saida_relevo_teste`) foi apagada na limpeza da sessão, então ela **não** sai de um comando que você possa rodar agora. O que é reproduzível com um comando é o ciclo inteiro — exportar, esculpir sintético, parear e recuperar os deltas:

```
.venv/Scripts/python.exe testes/teste_ciclo_relevo_manual.py
```

Saída de hoje, 30/10/2026, corrida agora:

```
[+] Orientação reconhecida: modelo x = X do arquivo, modelo y = Z, cota = -Y.
    Pareamento por ordem dos vértices, desvio horizontal máx. 0.007 m.
[+] Delta do relevo: mediana |d| 0.3 mm, máx. 3.99 m, 7334 nós movidos (>2 cm) de 160000.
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

"Recuperado +3,99 m" quer dizer: esculpi 4 m, o pipeline devolveu 3,99 m. "Fora das esculturas |delta| máx 0,001 m" quer dizer: **onde você não passou o pincel, nada muda** — nem por arredondamento, nem por reamostragem. É esse par de números que autoriza dizer que a edição é segura. Os dois caminhos recuperam a mesma escultura (+3,99 / −3,00); o que difere é a sujeira fora dela: 1 mm pelo caminho da malha do Blender, 6 mm pelo caminho do heightmap 16 bits. O motivo é aritmético: a faixa do heightmap é a cota mínima −0,239 m até a máxima 182,333 m normalizada em 65.535 níveis, ou seja **2,8 mm por nível**, e 6 mm são dois níveis de arredondamento.

Se você quiser reconferir a propagação entre camadas com as suas mãos: esculpa um morro, roda `aplicar_relevo_manual.py`, depois `gerar_bairro_3d.py --usar-relevo-manual --saida saida_teste_relevo` e mede a cota do mesmo ponto nas três malhas do GLB de saída. Não precisa confiar na tabela — precisa não confiá-la sem medir.

---

## 5. Unity: onde entra e onde não vale a pena

O `bairro.glb` é o contrato entre o gerador e qualquer engine. Nada que você fizer no Unity muda o arquivo do Blender, e nada no Blender muda o GLB original.

**Importar.** `glTFast` (grátis, código aberto, via Package Manager ou GitHub) lê `.glb` e resolve Draco/Meshopt; sem ele, o importador glTF da Asset Store. Escala 1.0. O GLB do gerador é **Z-up** (sai do trimesh) e o visualizador Three.js gira −90° no X para compensar. Se no Unity o bairro vier deitado, aplique rotação X = −90° **no pai do prefab**, nunca nos vértices: girar vértices quebra o pareamento com os colisores, que estão em coordenadas de plano.

**Três formas de usar o relevo, na ordem em que recomendo:**

1. **Malha direta + `MeshCollider`** — zero conversão, geometria idêntica à que o navegador mostra, e é literalmente o que o `visualizador.html` já faz. **É o caminho do kart.**
2. **`Terrain` da Unity a partir do heightmap** — o `--heightmap` do passo 3.1 gera PNG 16 bits, mas o Terrain do editor pede resolução **2ⁿ+1** (257, 513, 1025): 400×400 **não** é válida, é preciso reamostrar para **513×513** (célula de ~2,73 m). E a importação do editor espera `.raw` little-endian / `.r16`, não PNG. **Não testei este caminho no editor** — se for por aqui, me avise que eu escrevo o script que cospe o `.raw` já reamostrado.
3. **Assets que convertem malha em Terrain** ("Mesh to Terrain", "Terrifier") — preços que circulam (~US$ 39 e ~US$ 50), **não confirmados**; confira na Asset Store. Desnecessário para o kart.

**Física do kart no Unity.** Não reescreva a física do zero dentro do Unity antes de ela estar validada aqui no navegador. As regras G-01..G-09 são agnósticas de engine, e a implementação que passou nos testes C-01..C-07 está num único bloco do `saida/visualizador.html` (§7). O mais barato é portar esse bloco — estado `(pos, vel, heading, ω)`, caixa contra polilinha, impulso normal + atrito tangencial — para C#, do que tentar adivinhar de novo com `WheelCollider`.

**Colisores.** `saida/colisores_calcada.json` (versão 1, **278 trechos**, **22.651 pontos**, altura 0,14 m) já está no plano do visualizador: `x = x do modelo`, `z = −y do modelo`. Serve tanto ao Three.js quanto para gerar `MeshCollider` no Unity sem reconversão.

---

## 6. Casas reais: escolha pela pergunta certa

A pergunta que decide a ferramenta não é "qual é melhor?", é **"que evidência eu tenho desta casa?"**

| Situação | Ferramenta | Custo | O que você obtém |
|---|---|---|---|
| Posso ir até a casa e fotografar | **RealityScan** (Epic, grátis, iPhone/Android); ou RealityCapture / Metashape / Meshroom-COLMAP | grátis a baixo | volume **e** textura reais |
| Só tenho uma foto da fachada | Blender: projetar a foto na parede (rota 6.2 do documento de referência) | grátis | textura real sobre volume procedural correto |
| Quero preencher o fundo do cenário | Archipack (base grátis no Blender) / Buildify | grátis a baixo | casa plausível, **não** a casa do lote |
| Quero um objeto de adorno | IA imagem-para-3D (Meshy, Tripo, SF3D, TRELLIS) | grátis a baixo | lixeira, banco, poste — nunca edifício |

**Por que não IA de imagem-para-3D para fachada.** Esses modelos geram um objeto *plausível*, não o volume *daquela* casa: trocam a posição das janelas, inventam recuo, fundem o muro com a fachada e não têm métrica — não há como saber o pé-direito real a partir de uma foto. Num jogo em que o jogador **conhece o bairro**, uma casa errada é pior que uma casa genérica, porque a pessoa reconhece. Eles são bons exatamente no que não tem referência: objeto de adorno isolado.

**Protocolo de captura** (vale para qualquer fotogrametria): 40–80 fotos, sobreposição de ~70 %, câmera andando **em torno** da fachada em 2–3 linhas (base, meia-altura, topo) sem girar o corpo da câmera, luz difusa (nuvem ou fim de tarde — sol duro cria sombra que o algoritmo lê como relevo), zoom travado, EXIF preservado. Uma casa de esquina dá ~15 min de campo e 20–60 min de processamento. Depois: limpar no Blender, reduzir para menos de 100 k triângulos, `UV unwrap`, `Bake` da textura em 2k e embutir no `bairro.glb` com `aplicar_piloto_rua_pardal.py` — é assim que a casa-piloto da Travessa do Pardal entrou. O script tem uma flag só (`--saida`).

O que já existe, lido no log da última geração: **1197 casas com fachada 3D detalhada**; coberturas pela ortofoto **planas = 1346 | telha inclinada = 172 | caixas d'água 3D = 76**. Ou seja: o volume está feito para o bairro inteiro; falta a **aparência** de 2–3 casas visíveis da rua-piloto, e a rota "foto minha + projeção" resolve isso sem custo e sem problema de licença.

**Licenças, o mínimo que você precisa saber.** Google Street View: as imagens servem como **referência visual** para você modelar, não como textura no produto (termos do Maps Platform). Cesium World Terrain / Google Photorealistic 3D Tiles: não dá para extrair um `.glb` legalmente para publicar. Sketchfab / Poly Haven: checar item por item (CC0 vs CC-BY). A ortofoto municipal de 2020 que já texturiza o terreno veio do Geoportal de Itabira — dados abertos do município, mas confirme os termos antes de publicar o jogo.

---

## 7. A colisão do meio-fio: o que estava errado, e o que acontece agora

### 7.1 O defeito, em uma frase

Não havia física nenhuma. Havia uma regra: se o próximo ponto à frente do carro não é asfalto, `carState.speed = 0`.

Consequências: o carro parava na **borda do asfalto**, quando a face vertical do meio-fio fica 0,30 m além dela — uma parede invisível; um encostão a 10° e 12 m/s zerava a velocidade; e não existia impulso nem torque, então o carro **não era desviado**, ele só morria. É exatamente o que você descreveu.

### 7.2 A física que você espera de um raspanço

Quando um kart raspa a pedra a 10°, três coisas acontecem ao mesmo tempo:

1. A pedra empurra **perpendicular à face dela**. Isso remove do carro só o componente de velocidade que entra na pedra; o componente que corre paralelo à pedra não é tocado por esse empurrão.
2. O pneu no asfalto **segura** esse componente paralelo (atrito), então o carro continua andando ao longo da calçada, um pouco mais devagar.
3. Como o primeiro ponto que encosta é o **canto da frente** — até 1,05 m do centro de massa — o par de forças tem braço, e braço produz rotação. O bico abre para fora da calçada.

Travar a velocidade apaga as três. Por isso a medição antiga era "perde 46% da velocidade e não gira", e por isso a correção não é um `if` melhor escrito: é o carro passar a ter **vetor de velocidade** e o contato virar **impulso**.

### 7.3 O modelo, agora

Estado do kart em `saida/visualizador.html`, no bloco que começa no comentário `── FÍSICA DO KART` (linha 1041):

```text
posição (x,z) · velocidade (vx,vz) · heading ψ · velocidade angular ω · esterço δ
m = 180 kg   I = 85 kg·m²   caixa 1,62 × 2,10 m   entre-eixos 1,77 m
passo fixo 1/120 s, no máximo 8 subpassos por quadro  (cobre 15 fps sem tunneling)
```

Detecção: a **caixa** (os quatro cantos) contra as polilinhas de meio-fio de `saida/colisores_calcada.json`, indexadas em grade de 6 m. Para o segmento que um canto atravessou:

```text
n = normal apontando para a pista      t = tangente do meio-fio
vn = v_ponto · n   (negativo = entrando)        vt = v_ponto · t
r  = ponto de contato − centro de massa

jn = −(1 + e) · vn / (1/m + (r × n)²/I)           ← impulso normal: a pedra devolvendo
jt = clamp(−vt / (1/m + (r × t)²/I), −μ·jn, μ·jn)  ← atrito, limitado pelo normal

v      += (jn·n + jt·t) / m
ω      += r × (jn·n + jt·t) / I
posição += n · penetração · 0,8
```

O impacto é classificado pelo ângulo α entre a trajetória e o meio-fio e pela velocidade normal. É isto que define a *sensação*, não um coeficiente único:

| Classe | Quando | e (restituição) | μ (atrito) | Limite de ω | O que você sente |
|---|---|---:|---:|---:|---|
| **Roçar** | α ≤ 8° e \|vn\| ≤ 0,5 m/s | 0,00 | 0,25 | 0,35 rad/s | desliza colado na pedra, quase não perde |
| **Raspão** | α ≤ 20° | 0,20 | 0,30 | 1,00 rad/s | desvia, mantém ≥ 85% |
| **Batida** | 20° < α ≤ 60° | 0,25 | 0,35 | 2,00 rad/s | perde 30–60%, sai em ângulo |
| **Choque** | α > 60° e vn > 5 m/s | 0,10 | 0,45 | 2,50 rad/s | pode parar; nunca atravessa |

Proibições explícitas da spec: **`speed = 0` nunca** pode acontecer em roçar nem em raspão; a velocidade tangente não pode ser zerada pelo impulso normal (só o atrito mexe nela); e o resultado tem que ser o mesmo a 60 e a 15 fps.

Modo passeio: `MODO_CORRIDA` (linha 1054) está em `true`. Com `false`, a linha **1218** permite subir o meio-fio quando α ≤ 20° e \|vn\| ≤ 1,2 m/s, devagar (`penetração × 0,2`), e a linha **1252** aplica a perda de 15% fora da pista. No modo corrida a pedra é barreira intransponível.

### 7.4 As quatro correções que fizeram os testes passarem

Nenhuma estava no desenho original; todas saíram de medir o C-01 e ver que não fechava.

| # | O que estava errado | O que foi feito | Efeito medido |
|---|---|---|---|
| 1 | Detecção por **cápsula** de dois círculos (raio 0,81 m, centros a ±0,24 m). Aproxima bem a caixa, mas o braço de momento saía de só **0,24 m**. | `contatoKartOBB()` testa os **quatro cantos** e usa como contato o canto que atravessou a linha. | Braço até **1,05 m**. Retenção saiu de 0,54 para 0,89 — era isto que deixava o kart prensado raspando. |
| 2 | Sinal de ω trocado. `Ω × r` no plano (x,z) com `heading += ω·h` é `(ω·rZ, 0, −ω·rX)`, e `τ_y = rZ·Fx − rX·Fz`. Estava invertido **nos dois pontos**, o que dá um solver autofacente que gira o bico **para dentro** da pedra. | Corrigido em `saida/visualizador.html:1212` (velocidade do ponto) e `:1232` (torque → ω). | Guinada passou de **−0,7°** (para dentro) a **+7,02°** (para fora). |
| 3 | Aderência lateral era `vLat *= exp(−10·h)`, ou seja até **120 m/s² (12 g)** cortados num subpasso. A cada subpasso o pneu reinjetava velocidade contra a parede. | Força lateral limitada a **6,0 m/s²** na pista e **3,5 m/s²** fora dela. | O kart atravessa o impacto em "caranguejo" e guina, em vez de ser re-arremessado na pedra a cada 8 ms. |
| 4 | Roda livre com `vLong *= exp(−1,1·h)` = 11 m/s² a 10 m/s: 28% da velocidade em 0,3 s **só de cozinhar**, dentro da janela de medição. | `0,45 + 0,0055·\|v\|` m/s² (1,1 a 12 m/s; 2,2 a 18 m/s). | A medição de retenção passou a medir o impacto, não o arrasto. |

Além das quatro: os testes agora medem a retenção **contra uma corrida de referência** — mesmo kart, mesmo ponto, mesma velocidade, rodando **paralelo** ao meio-fio sem encostar em nada — para o arrasto não entrar na conta; e a guinada é medida como variação do **ângulo de aproximação α** em relação à parede, porque o sinal do Δheading puro depende de a rua curvar para a esquerda ou para a direita.

### 7.5 Resultado medido (30/10/2026)

Rodado duas vezes sobre o mesmo código: no navegador, com o `bairro.glb` real e os colisores reais (parede = **Rua Sabiá, lado esquerda, 47,54 m, desvio 0,001 m**, centro em x = −263,172, z = 83,508); e offline no harness Node, com parede sintética de 120 m. As retenções bateram ao milésimo (0,892 / 0,747 / 0,412 / 0,970 nos dois); os contatos diferem em no máximo 1 (93 × 94 no C-03) e a penetração em no máximo 0,2 mm — a rua real tem declive, a parede do harness é plana, e é dessa diferença que se trata.

| # | Cenário | Retenção | α antes → depois | v mínima | Contatos | Penetração |
|---|---|---:|---:|---:|---:|---:|
| **C-01** | 10° a 12 m/s | **0,892** | 10,00° → 2,98° (+7,02° para fora) | 9,63 m/s | 49 | 1,34 cm |
| **C-02** | 20° a 10 m/s | **0,747** | 20,00° → 12,15° (+7,85°) | 5,63 m/s | 105 | 1,96 cm |
| **C-03** | 45° a 8 m/s | **0,412** | 45,00° → 25,37° (+19,64°) | 0,99 m/s | 94 | 2,65 cm |
| **C-04** | 90° a 5 m/s | — | de frente | parou a **0,06 m** do contato (0,41 m no total), sem atravessar (lado 1,07 m) | — | 3,26 cm |
| **C-05** | Roçar a 2 m/s | **0,970** | 4,00° → 2,43° (+1,57°) | 1,00 m/s | 44 | 0,06 mm |
| **C-06** | 100 contatos, 60 e 15 fps | — | — | desvio entre as duas taxas **0,000 m**, espalhamento 0,000 m | — | 1,31 cm |
| **C-07** | Sarjeta, paralelo a 2 cm | — | — | termina a 18 m/s | **0** | 0 |

**Baseline antes das correções, no mesmo cenário C-01:** retenção 0,54, guinada −0,7° (para dentro), velocidade mínima 0,55 m/s e **197 dos 220 subpassos em contato** — o kart prensado raspando, que é o "trava o carro" que você relatou.

Como ler cada coluna:

- **Retenção** = velocidade depois / velocidade antes, contra a corrida de referência. 0,892 quer dizer "perdi 11% por raspar a pedra a 10°". Exigência da spec: ≥ 0,85 (C-01), ≥ 0,70 (C-02), ≥ 0,40 (C-03), perda ≤ 10% (C-05).
- **α antes → depois** = o ângulo com que você chegou e com que saiu. Ele **diminui** sempre: a pedra te endireita. O número entre parênteses é a guinada para fora, e positivo é o que se quer.
- **v mínima** = o fundo do impacto. C-03 chega a 0,99 m/s porque 45° é classe *batida*, a única que pode quase parar o kart; C-01, C-02 e C-05 não tiveram **nenhum** quadro parado.
- **Contatos** = quantos subpassos tiveram colisão ativa. 49 subpassos = 0,41 s raspando.
- **Penetração** = quanto o corpo entrou na pedra antes de a correção posicional resolver. O limite de aceite é ≤ 2 cm; C-03 (2,65) e C-04 (3,26) passam porque nas classes duras o critério é "não atravessar", não "não afundar".
- **C-07 é o teste do defeito original:** com 0 contatos e terminando a 18 m/s, o kart chega até a pedra usando a sarjeta de 0,30 m — **4,54 m úteis** numa rua residential — em vez de parar na borda do asfalto.

### 7.6 Como rodar os testes você mesmo

**Offline, em um segundo, sem navegador** (é o que eu uso para ajustar física):

```
node testes/harness_kart_node.mjs                       # tabela C-01..C-07
node testes/harness_kart_node.mjs 10 12 0.35 --traco    # traço de um cenário: ângulo, velocidade, folga
```

O harness **extrai o bloco de física do próprio `saida/visualizador.html`** — não existe segunda cópia da fórmula, então o que passa no Node é o mesmo código que roda no navegador; muda só o chão e a parede.

**No navegador, com a rua real:**

```
.venv/Scripts/python.exe servidor_teste.py
```

abra `http://127.0.0.1:8765/saida/visualizador.html`, tecle `V` (dirigir) e depois `W`, e no console:

```js
window.kartTeste.colisores()      // {pronto: true, segmentos: N} — se pronto for false, nada vale
await (await fetch('/testes/cenarios_colisao_kart.js')).then(r => r.text()).then(eval)
console.table(window.cenariosColisao.todos())
window.kartTeste.paredeLonga(12)  // qual meio-fio está sendo usado como parede
```

A primeira linha é obrigatória: o script roda dentro de `<script type="module">`, então `COLISOR` **não** é global e a única forma de ver o estado é pelo gancho. Se o `saida/colisores_calcada.json` não carregar, o console mostra `colisores_calcada.json não carregado: o kart segue o chão, mas não há barreira de meio-fio.` — e aí qualquer número de colisão não tem sentido. Antes de instalar os cenários, `window.kartTeste` já tem `estado`, `montar`, `rodar`, `quadro`, `colisores`, `estatisticas`, `dimensoes` e `paredeLonga`.

---

## 8. O que ainda está quebrado (para você não descobrir por acidente)

1. **Dobra e rampa dura na rua — não consertado.** As junções fecharam (0,0000 m de diferença máxima em 96 nós), mas ao tirar o corte duro de declive o diagnóstico achou **mais** triângulos íngremes: `>25 % = 2826` (a linha de base era 187), máximo 113%, e um salto de **8,24 m** em (94,0; −232,0) na Rua Araponga. Precisa de um limitador de declive **local**, que alise a malha sem deslocar as cotas dos nós. Rode `diagnosticar_vias_corrida.py` antes de acreditar em qualquer "arrumei".
2. **Asfalto duplicado nas bocas de cruzamento.** Cada via desenha a própria faixa, então no cruzamento duas superfícies ocupam o mesmo lugar: medido no GLB atual **316 pares** de vértices a menos de 5 cm no plano e com menos de 1 cm de desnível (z-fighting puro, e é isso que o *raycast* do visualizador resolve de forma ambígua). O tratamento é o mesmo dado a calçada/meio-fio/sarjeta: recortar uma das vias por prioridade.
3. **`saida/index.html` é uma bifurcação velha de 28/10.** Tem três `carState.speed = 0` (linhas 740, 748 e 912) e usa entre-eixos 2,55 m onde a caixa do kart é 1,77 m. **Abra `saida/visualizador.html`** — que é idêntica byte a byte à cópia da raiz, conferido hoje (`cmp` deu idêntico) — e decida se o `index.html` é sincronizado ou aposentado; não apago sem você dizer.
4. **Dirigir ao vivo nesta sessão não foi reconfirmado.** Os C-01..C-07 acima saem do gancho de teste, que chama a mesma `passoKart` que o teclado usa, mas a janela de navegador disponível não tinha superfície visível e o pointer lock não pegou. A física está medida; a **sensação no volante** ainda é você quem valida.
5. **Caminho Terrain da Unity não testado** no editor (§5), e os preços de RealityCapture/Metashape/Asset Store marcados como "não confirmados" continuam não confirmados.

---

## 9. Checklist para imprimir e colar no monitor

**Relevo**
1. `exportar_relevo_editavel.py` → `terreno_editavel.glb` + `relevo_base.json`.
2. Blender: importar, Units = Metric / 1.0, **Dyntopo desligado**, pincel 30–60 m, Draw/Grab, Smooth no fim.
3. Exportar como **`terreno_editado.glb`** (nome com "do" — é esse que o script lê).
4. `aplicar_relevo_manual.py` → ler a "mediana |d|" (tem que ser ~zero) e **abrir o `relevo_manual_dif.png`**.
5. `gerar_bairro_3d.py --usar-relevo-manual` → conferir a linha `[+] Relevo manual aplicado`; `--exag 1.0`.

**Casas**
6. Fotografável → RealityScan: 40–80 fotos, 70% de sobreposição, 2–3 linhas, luz difusa, zoom travado.
7. Só foto → Blender: câmera no mesmo ângulo da EXIF, pintar em modo *Camera Project*, `aplicar_piloto_rua_pardal.py`.
8. Nunca IA imagem-para-3D para fachada de casa que existe.

**Colisão**
9. `node testes/harness_kart_node.mjs` antes de mexer em qualquer constante.
10. No navegador: `window.kartTeste.colisores().pronto === true` antes de qualquer medição.
11. **`saida/visualizador.html`, nunca o `saida/index.html`.**
