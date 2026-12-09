# Análise do relevo e das ruas — Pedreira, Itabira/MG

**Data:** 29/10/2026
**Base:** malha `terreno` e malhas viárias de `saida/bairro.glb`, cruzadas com `saida/perfis_viarios_auditoria.json` e `saida/osm_cache.json`
**Script:** `analisar_relevo_ruas.py` (regenera `saida/diagnosticos/analise_relevo_ruas.json` e `analise_relevo_ruas.png`)

## 1. Relevo

A malha tem 400 × 400 vértices (3,51 m de espaçamento) e cobre **196,98 ha** (1,97 km²), de **718,4 m a 901,0 m** — **182,6 m de desnível**. O ponto mais baixo fica na borda norte (lat −19,5881, lon −43,1927); o mais alto é o morro a sudoeste (lat −19,5984, lon −43,1965).

| declive | área | % |
|---|---|---|
| ≤ 3% (plano) | 7,2 ha | 3,7% |
| 3–8% (suave) | 14,7 ha | 7,5% |
| 8–15% (médio) | 29,2 ha | 14,8% |
| 15–25% (forte) | 55,9 ha | 28,4% |
| > 25% (muito forte) | 90,0 ha | 45,7% |

- Declive mediano **23,5%** (13,2°); p90 51,4%, p95 64,9%, p99 112,8%.
- **1,4% da área está acima de 45°** e 0,25% acima de 60° — são paredes quase verticais, não encostas.
- Nas encostas (declive ≥ 3%), a exposição é N 32,3%, L 31,1%, O 24,4%, S 12,3%: o bairro está voltado para norte/leste, coerente com o vale ao norte e o morro ao sul.
- Sob as ruas, o terreno natural tem mediana **9,0%**, p90 21,4%, p95 24,5%; **54,8% das amostras passam de 8%** e 18,8% de 20%.

## 2. Ruas

**16,18 km** de eixos modelados em 107 perfis, com **1.271 m de desnível acumulado** e declive médio ponderado de **7,86%**. O asfalto soma 77.704 m², ou seja ~4,8 m de largura média.

| classe | extensão |
|---|---|
| residential | 13,19 km |
| primary (BR-462 / anel) | 1,50 km |
| unclassified | 0,82 km |
| track | 0,62 km |
| service | 0,11 km |

Declive máximo por via: mediana do p95 **16,1%**. O limite de projeto usado pelo gerador é 20% para residenciais e não classificadas, 16% para terciárias, 14% para secundárias e 8% para primárias.

- 87 vias passam de 8% em algum ponto, **65 passam de 15%** e **25 batem no teto de 20%**.
- Pelo p95 (a via “de modo geral”): 84 acima de 8%, 57 acima de 15%, 20 acima de 20%.
- O bruto medido nas curvas chegava a **134,2% de declive máximo**; a suavização derruba para no máximo 26,6%.

Mais íngremes (declive máximo modelado):

| via | compr. | desnível | máx. |
|---|---|---|---|
| Travessa Luís Lott | 18,0 m | 3,8 m | 26,6% |
| Rua Gaivota | 566,1 m | 90,8 m | 25,6% |
| Rua Pica Pau | 170,7 m | 22,2 m | 25,5% |
| Rua Curió | 139,5 m | 22,3 m | 25,4% |
| Rua Sabiá | 744,5 m | 69,0 m | 25,4% |

## 3. Relevo × ruas

**Bancos laterais** (terreno a 8 m do eixo, 4.208 amostras): mediana 9,6%, p90 31,9%, p99 76,7%. Em **22,3% dos lados o banco passa de 20%**, 3,7% passam de 50% e 0,5% de 100% — são os cortes/aterros que aparecem como parede nas laterais.

**Folga do asfalto sobre o terreno:** mínimo 0,06 m, mediana **0,37 m**, p99 **3,23 m**; nenhum vértice abaixo da malha (0,0%). A calçada fica com mediana 0,44 m e p99 3,93 m; uma única vértice desce 0,73 m abaixo do terreno. Ou seja, o corte do terreno sob a rua funciona, mas nas encostas o pavimento vira um aterro de até ~3 m.

**Cruzamentos:** 173, dos quais 146 foram ajustados. Mediana da diferença de cota **0,245 m**, p95 5,28 m; **28 passam de 1 m**. Os piores:

| cruzamento | diferença | ajustado |
|---|---|---|
| via sem nome × via sem nome | 23,86 m | não |
| Rua Gavião × via sem nome (mesmo ponto) | 23,63 m | não |
| Rua Araponga × via sem nome | 10,47 m | não |
| Rua Garça × via sem nome | 6,99 m | não |
| Rua Garça × Rua Canarinho | 6,96 m | não |
| via sem nome × Rua Águia Branca | 6,92 m | não |

## 4. Leituras e pendências

1. **O relevo é o dado mais fiel do modelo.** 183 m de desnível com classes de declive plausíveis para encosta urbanizada; o problema não é o terreno em si, é o que foi construído em cima dele.
2. **O teto de 20% é o que segura a rede viária.** 25 vias encostam no limite; é ali que aparecem as rampas longas e retas demais para o relevo — candidatas a kink visível.
3. **Cruzamentos acima de 1 m são o defeito mais visível.** O ajuste de cotas cobre 146 de 173, mas 28 ficam com degrau — inclusive dois casos de ~24 m no morro sul (Rua Gavião e uma via sem nome), onde o asfalto simplesmente não se encontra. Isso precisa de revisão na detecção de cruzamento (raio de busca maior em encostas) ou de junção explícita entre os eixos.
4. **Cortes e aterros:** 22% dos lados de rua têm banco acima de 20% a 8 m. É o que dá o aspecto de “rua encaixada na encosta” e explica as faixas escuras na malha; não é erro, mas convém conferir os 0,5% acima de 100% (parede vertical).
5. **Aterro do pavimento:** mediana de 0,37 m e p99 de 3,2 m acima do terreno. Nada do asfalto afunda, mas nas encostas o degrau entre a borda da calçada e o terreno pode aparecer; alargar a faixa de corte sob a via resolveria.
6. **HUD de altitude está 28,7 m abaixo do real.** O visualizador soma 690 m, mas o datum do modelo (curvas do Geoportal alinhadas ao SRTM) é **718,66 m**. Corrigido no `visualizador.html`.

## 5. Como reproduzir

```
python analisar_relevo_ruas.py
```

Saídas: `saida/diagnosticos/analise_relevo_ruas.json` (todas as medidas) e `saida/diagnosticos/analise_relevo_ruas.png` (mapa hipsométrico com curvas de 10 m e vias coloridas pelo declive máximo).
