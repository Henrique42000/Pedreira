# Especifica??o de dados para melhorar o modelo 3D de Pedreira

**Pesquisa e diagn?stico:** 27/10/2026  
**?rea de refer?ncia:** modelo atual, raio de 700 m em torno do centro do projeto  
**Objetivo:** melhorar a geometria real de casas, ruas e relevo; n?o apenas deixar a imagem mais bonita.

## Resumo executivo

O pr?ximo salto de qualidade depende de obter medidas tridimensionais recentes e controladas. O projeto j? tem boa cobertura visual a?rea e milhares de pegadas, mas n?o tem medi??es locais confi?veis de altura de casas, formato de telhado, borda de asfalto, cotas de meio-fio ou terreno sob ?rvores e constru??es.

A ordem recomendada ?: **(1) pedir ? Prefeitura os dados geoespaciais originais; (2) fazer levantamento fotogr?fico a?reo e de rua, com coordenadas e pontos de controle, come?ando por uma ?nica rua; (3) corrigir e medir as pegadas e os perfis de rua nessa rua; (4) aprovar o piloto antes de estender o m?todo ao bairro.**

## 1. Diagn?stico do que existe no projeto

| Tema | Existe hoje | Limite para reconstru??o fiel |
|---|---|---|
| Edifica??es | 1.524 pegadas Overture na origem; 1.520 ap?s o recorte de conflito com as ruas | Nos arquivos locais n?o h? atributos de altura, pavimentos, formato/dire??o do telhado ou material de fachada. O modelo estima essas caracter?sticas. |
| Imagem a?rea | Ortofoto municipal de 2020, complementada por imagem de 2023; mosaico de trabalho 5120 ? 5120; detalhe local z21 de 3328 ? 3328 | ? adequada para posi??o e apar?ncia de cima, mas n?o revela altura de fachada nem garante contorno exato sob beirais/sombra. J? tem alguns anos. |
| Relevo | OpenTopoData SRTM30m como entrada; exagero vertical 1,2; malha final de 260 ? 260 sobre 1,4 km, cerca de 5,4 m entre v?rtices | A malha ? interpolada. O espa?amento de 5,4 m n?o transforma o SRTM de ~30 m numa medi??o de 5,4 m. N?o resolve meio-fio, degrau, muro ou afloramento estreito. |
| Ruas | 107 elementos vetoriais OSM; eixo de via e largura aproximada por classe | O eixo n?o informa necessariamente bordas reais, guias, sarjetas, largura vari?vel, entradas de garagem, rampas ou cotas transversais. |
| N?vel da rua | 239 imagens Street View indexadas no projeto | Cobertura, posi??o, dire??o e data variam; foto de rua n?o substitui levantamento m?trico de fachada. Imagem de fornecedor n?o deve ser tratada como dado export?vel sem licen?a adequada. |
| Telhados | Classifica??o por cor na ortofoto; 168 telhados inclinados e 1.353 lajes no resultado atual | Cor n?o prova forma. ?rvores, sombra e pixels mistos geram erros; faltam cumeeira, inclina??o, beiral e altura. |

A documenta??o Overture explica que as pegadas podem representar o contorno visto de cima e que `height`, `num_floors`, `roof_shape`, `roof_direction` e `roof_height` s?o atributos opcionais; tamb?m alerta que parte importante dos dados ? derivada de ML e pode ter menor precis?o de contorno em regi?es do Sul Global. Isso corresponde ao vazio encontrado nos atributos locais. [Overture: edif?cios e qualidade](https://docs.overturemaps.org/guides/buildings/) ? [Esquema de edif?cios](https://docs.overturemaps.org/schema/v1.18.0/reference/buildings/building/)

### Corre??o j? aplicada ?s ?reas planas conhecidas

A camada municipal **Campo/Quadra 1:1000** trouxe seis pol?gonos no recorte: um campo de futebol (5.941,95 m? no atributo municipal) e cinco quadras. A primeira consulta em EPSG:4326 arredondou os v?rtices e reduziu visivelmente algumas ?reas; descartei essa vers?o e refiz a captura em EPSG:31983. O gerador converte essas coordenadas para o sistema local mantendo a forma m?trica.

As seis superf?cies agora s?o niveladas no terreno por um plat? local e uma transi??o de 7 m. A maior corre??o dentro de um pol?gono retirou cerca de 16,3 m de varia??o do relevo exagerado gerado a partir do SRTM. O corte das vias tem prioridade. A grade do terreno foi aumentada de 260 ? 260 para 400 ? 400 para reduzir tri?ngulos grandes sobre essas ?reas; ela continua sendo uma interpola??o do SRTM, n?o uma nova medi??o altim?trica. Resultado por fei??o: `saida/areas_planas_niveladas.json`.

### Novas camadas SIG verificadas no Geoportal

A p?gina de camadas SIG alimenta servi?os WFS. Consultei e guardei recortes da ?rea do projeto no sistema **SIRGAS 2000 / UTM 23S (EPSG:31983)**:

- **Edifica??o 1:1000:** 2.828 fei??es `ED_EDIFICACAO` e 121 fei??es `ED_CONSTRUCAO_FUNDACAO_RUINA`. A geometria municipal ? uma fonte candidata importante para revisar/substituir a base Overture de 1.524 pegadas, mas seus atributos consultados s?o essencialmente identificador, classe e ?reas/comprimentos; n?o encontrei alturas, pisos ou telhado.
- **Sistema Vi?rio 1:1000:** 163 pol?gonos `ST_SISTEMA_VIARIO` e 93 geometrias `GE_CRUZAMENTO`. Isso pode resolver melhor a extens?o das ruas e as jun??es do que os eixos OSM sozinhos. Ainda ? preciso conferir visualmente se o pol?gono representa a pista, a ?rea vi?ria completa ou outra delimita??o cartogr?fica antes de us?-lo como asfalto/cal?ada.
- **Trecho Arruamento 1:1000:** 140 linhas, potencialmente ?teis para alinhar nomes/eixos e comparar o tra?ado OSM.
- **Curvas de N?vel (Base Cartogr?fica - Legado):** 3.516 fei??es no recorte, atributo `cvr_cota` entre 718 e 937 m. ? uma melhoria potencial em rela??o ao SRTM para o relevo geral, mas o servi?o n?o mostrou data/intervalo vertical no WMS; curvas de n?vel n?o substituem pontos cotados nem levantam meio-fio.
- **Ortofoto 2020 1:1000 - Urbano e 1:5000 - Geral:** j? identificadas no Geoportal e parte da ortofoto municipal 2020 usada no projeto. O cat?logo tamb?m lista ortofoto 2013?2014, ?til para mudan?as temporais, n?o como substituta da imagem mais recente.

Fiz uma compara??o preliminar espacial entre cada pegada Overture e sua fei??o municipal com maior interse??o sobre uni?o (IoU). Das 1.524 pegadas Overture, 697 tiveram IoU ? 0,50; 1.214 tiveram IoU ? 0,25; 171 ficaram abaixo de 0,10. Isso aponta onde revisar contornos, mas n?o ? uma taxa de acerto: as 2.828 fei??es municipais podem dividir casas em anexos/partes e as datas das camadas n?o foram confirmadas. **Recomenda??o:** comparar a ortofoto por cima, classificar aus?ncias/fus?es/divis?es e s? ent?o escolher a geometria de cada casa.

Os quatro recortes GeoJSON e a consulta documentada est?o em `saida/referencias_satelite/geoportal_camadas_sig_pedreira.json`. Os arquivos s?o `geoportal_edgv_1000_edificacao_poligono_pedreira.geojson`, `geoportal_edgv_1000_sistema_viario_poligono_pedreira.geojson`, `geoportal_edgv_1000_trecho_arruamento_linha_pedreira.geojson` e `geoportal_leg_rel_curva_nivel_curva_nivel_pedreira.geojson`. A data de produ??o, atualiza??o e licen?a derivada n?o apareceu nos metadados WMS consultados; confirmar com a Prefeitura antes de redistribuir modelos derivados. A consulta do cat?logo vis?vel n?o encontrou camada nomeada LiDAR/MDT/MDE, mas isso n?o confirma que esses dados n?o existam fora do cat?logo publicado.

## 2. O que coletar, em prioridade

### P0 ? Pedir os dados originais ? Prefeitura de Itabira

Solicitar ao Geoportal/Secretaria respons?vel, para Pedreira e arredores:

- Ortofotos a?reas originais, n?o p?ginas impressas nem capturas de tela; ano/data de voo, resolu??o no terreno, CRS/datum, acur?cia declarada e licen?a de reutiliza??o.
- Nuvem de pontos LiDAR (LAS/LAZ), se existir, com classes de solo, edifica??es, vegeta??o e pontos de retorno; junto com DSM e DTM derivados.
- Modelo digital de terreno e superf?cie em sua resolu??o nativa, curvas de n?vel, pontos cotados, linhas de quebra e sistema vertical/geoidal.
- Cadastro t?cnico municipal de lotes e edifica??es: pegadas, alturas ou pavimentos, uso, data de atualiza??o e restri??es de publica??o.
- Eixo e bordas de vias, largura de pista/passeio, meio-fio, sarjeta, rampas, drenagem, muros de conten??o e nomes oficiais.
- Metadados e termos/licen?as de cada camada. Confirmar autoriza??o para gerar malha/texturas derivadas e publicar o GLB.

O Geoportal municipal tem uma p?gina p?blica de downloads, mas a exist?ncia de uma p?gina n?o confirma que LiDAR ou cadastro de alta precis?o estejam dispon?veis. O pedido deve perguntar explicitamente por arquivos vetoriais/raster originais, metadados e licen?a. [Geoportal de Itabira](https://geoportal.itabira.mg.gov.br/downloads)

### P1 ? Levantamento da rua piloto

Escolher um trecho cont?nuo de uma rua, idealmente incluindo um cruzamento, casas em diferentes cotas, entradas de garagem e um trecho pr?ximo ao afloramento de rocha. Para esse trecho, coletar:

**A?reo**

- Fotografias nadirais em grade, cobrindo telhados e toda a faixa da rua; imagens obl?quas em pelo menos quatro dire??es para capturar fachadas, beirais, muros e desn?veis.
- Fotos n?tidas, com foco/exposi??o est?veis, sobreposi??o suficiente para fotogrametria e sem pessoas/placas leg?veis quando poss?vel.
- GNSS RTK/PPK nas imagens ou pontos de controle medidos no terreno. Distribuir os pontos pelo come?o, meio, fim, bordas e diferentes cotas; reservar pontos independentes como **checkpoints**, n?o usados no ajuste.
- Registrar c?mera/lente, hora, coordenadas, orienta??o, altura de voo, GSD estimado, clima, sequ?ncia e identifica??o do arquivo original.

**Solo e rua**

- Se??es transversais medidas em cada mudan?a de largura ou inclina??o: borda do asfalto, fundo e topo de sarjeta/guia, passeio, limite de lote e p?/topo de taludes.
- Cotas em cruzamentos, bocas de lobo, entradas de garagem, rampas, escadas existentes, lombadas e transi??es de pavimento.
- Perfil longitudinal do eixo da pista e de cada borda, com pontos adicionais nas quebras de declive.
- Largura de passeio e pista em cada se??o; material e condi??o superficial; localizar tampas/drenos e obst?culos fixos.
- Fotos georreferenciadas a partir de via p?blica, caminhando em ambos os sentidos, incluindo frente, laterais vis?veis e contexto da casa. N?o entrar em propriedade privada sem autoriza??o.

**Casas e telhados**

Para cada edif?cio da rua piloto, registrar: ID ligado ? pegada, n?mero de pavimentos, altura aproximada do terreno ? platibanda/beiral e ao ponto mais alto, tipo de telhado (laje, uma ?gua, duas ?guas, quatro ?guas), dire??o da cumeeira, inclina??o aproximada, beiral, varanda, garagem/port?o, portas/janelas e degraus. Anotar confian?a e fonte de cada medida. Uma medi??o por amostragem n?o deve ser propagada como se fosse certa para toda casa.

**Rocha/relevo**

- Fotos nadirais e obl?quas do afloramento, pontos de contorno, linha de topo e p?, quebras de inclina??o e limites onde rocha encontra asfalto/cal?ada.
- Distinguir campo/rocha/solo/vegeta??o em uma camada vetorial; marcar a ?rea como afloramento rochoso, n?o como morro gen?rico, com base em observa??o e posi??o medidas.

### P2 ? Ampliar a cobertura ao bairro

Depois de aprovar o piloto, repetir o mesmo padr?o de voo e cat?logo de medi??es para ruas adjacentes. Complementar ?reas sem cobertura com campanha terrestre de fotos, priorizando cruzamentos, ruas ?ngremes, muros e casas cuja forma do telhado n?o seja leg?vel de cima.

## 3. Precis?o e produtos que a coleta deve entregar

Especifica??o de trabalho proposta para uma maquete visual urbana, a confirmar com quem executar o levantamento:

- **Ortofoto do piloto:** GSD alvo de 2?3 cm/pixel, sem confundir GSD com acur?cia posicional.
- **Georreferenciamento:** usar RTK/PPK e/ou pontos de controle bem distribu?dos. A especifica??o final deve declarar erro horizontal e vertical medido em checkpoints independentes; n?o aceitar apenas o erro interno do ajuste fotogram?trico.
- **Geometria de rua:** bordas e cotas amostradas com precis?o suficiente para distinguir cal?ada/asfalto e evitar pe?as atravessando a pista; registrar acur?cia observada.
- **Casas:** cada contorno confirmado em imagem recente; altura e telhado medidos ou explicitamente identificados como estimativa.
- **Sa?das:** originais preservados; relat?rio de voo/campo; GCP e checkpoints em CSV; GeoTIFF ortorretificado; DSM e DTM; nuvem de pontos LAS/LAZ; malha/textura 3D; GeoJSON de edif?cios/ruas com atributos e fonte; tabela de incerteza e licen?a.

Um produto global de 30 m como o Copernicus DEM ? explicitamente um **modelo de superf?cie** que inclui edif?cios, infraestrutura e vegeta??o, com acur?cia vertical absoluta declarada inferior a 4 m em 90% dos casos; serve para contexto regional, n?o para acertar guia, escada ou rua em escala de casa. [Copernicus DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)

Para fotogrametria de drone, OpenDroneMap distingue acur?cia relativa da posi??o absoluta e recomenda GCPs bem distribu?dos, incluindo ?reas altas e baixas; a documenta??o indica pelo menos cinco como ponto de partida e sugere verificar a georrefer?ncia com pontos de controle. O n?mero final deve ser decidido conforme formato/declive/cobertura e medi??o de campo. [OpenDroneMap: precis?o e GCP](https://docs.opendronemap.org/te/map-accuracy/)

## 4. Fluxo t?cnico para produzir e aprovar o piloto

1. Fechar a lista de camadas, datas, licen?as e sistema de coordenadas; identificar quais lacunas a rua escolhida cobre.
2. Fazer miss?o de levantamento e coleta terrestre, mantendo os originais com EXIF e nomes est?veis; medir GCPs e checkpoints independentes.
3. Processar ortofoto, DSM/DTM, nuvem classificada e malha fotogram?trica; conferir costuras, paredes inclinadas, ?reas sem textura e alinhamento com checkpoints.
4. Revisar manualmente cada pegada da rua contra a ortofoto: dividir edif?cios fundidos, corrigir omiss?es, recortar beirais conforme regra e associar ID ?nico.
5. Modelar superf?cie cont?nua da rua a partir das bordas e se??es medidas. Construir pista, sarjeta, meio-fio, cal?ada e rampas como superf?cies que se encontram em cruzamentos; verificar cotas e interse??es.
6. Gerar casas usando medidas locais: paredes e volumes, telhado conforme cumeeira/inclina??o, platibandas, aberturas e varandas. Onde faltarem medi??es, sinalizar como aproxima??o em vez de inventar detalhe.
7. Revisar o trecho no visualizador em vista a?rea e altura de pedestre. Aprovar com uma lista objetiva de falhas: casa ausente/duplicada, telhado errado, janela solta, degrau sobre a pista, relevo sobre asfalto, guia atravessando cruzamento, sombra/textura desalinhada.
8. Congelar a vers?o e par?metros aprovados; s? ent?o repetir o pipeline para outra rua.

OpenDroneMap pode produzir ortofoto, DSM/DTM, nuvem de pontos e modelo texturizado a partir de fotografias, e aceita GCPs/geolocaliza??o precisa. Isso fornece uma rota aberta para o processamento, desde que haja imagens e controle de campo adequados. [OpenDroneMap](https://docs.opendronemap.org/)

## 5. Fontes de imagem de rua e limites de uso

- **Melhor refer?ncia geom?trica:** campanha pr?pria com c?mera posicionada por GNSS e rumo registrado, capturada de espa?o p?blico; tamb?m permite atualizar a apar?ncia atual do bairro.
- **Mapillary:** pode complementar a inspe??o se houver cobertura no trecho e as condi??es de uso forem atendidas. A empresa informa licen?a CC BY-SA para imagens compartilhadas e exige atribui??o; conferir a licen?a e os termos da API para cada reutiliza??o. [Licen?a Mapillary](https://help.mapillary.com/hc/en-us/articles/115001770409-CC-BY-SA-license-for-open-data) ? [API/SDK Mapillary](https://mapillary.github.io/mapillary-python-sdk/docs/mapillary/mapillary.interface/)
- **Street View/Google:** ?til para visualizar uma ?rea dentro dos servi?os autorizados, mas a pol?tica da Map Tiles API pro?be usar conte?do para an?lise de imagem, extra??o de geodados e uso offline, salvo condi??es espec?ficas; tamb?m restringe pr?-busca/armazenamento. Portanto n?o ? a fonte apropriada para baixar pain?is, medir automaticamente telhados ou compor texturas exportadas no GLB. [Pol?ticas oficiais do Google Maps Platform](https://developers.google.com/maps/documentation/tile/policies)
- **Google Photorealistic 3D Tiles:** ? uma visualiza??o 3D de servi?o, sujeita a cobran?a, atribui??o e termos; o Google permite sobrepor objetos pr?prios, mas pro?be deriv?-los manualmente ou por m?quina dos tiles. Assim, n?o deve ser tratado como malha export?vel para este GLB. [Documenta??o Map Tiles API](https://developers.google.com/maps/documentation/tile)
- **Ortofotos e mapas de terceiros:** registrar provedor, data, resolu??o, licen?a e se a licen?a permite derivados/publica??o. A possibilidade de ver uma imagem no navegador n?o implica direito de salvar, treinar modelo ou embutir textura.

## 6. Prioridade de investimento de esfor?o

| Prioridade | Trabalho | Resultado esperado |
|---|---|---|
| 1 | Solicitar ortofoto, LiDAR/DTM, cadastro e vias ? Prefeitura | Descobrir se j? existe dado m?trico recente antes de levantar tudo novamente |
| 2 | Piloto de uma rua com drone/fotogrametria + GCP/checkpoints e se??es de rua | Resolver as falhas de meio-fio, relevo e telhado com medidas observ?veis |
| 3 | Revis?o manual das pegadas e atributos no piloto | Substituir a altura e tipo de telhado adivinhados por informa??o marcada com confian?a |
| 4 | Fotos terrestres georreferenciadas e cat?logo de fachada | Modelar volumes e posi??o de aberturas conforme casas reais |
| 5 | Ampliar por blocos e manter data/licen?a/proveni?ncia | Evitar que a qualidade varie sem controle pelo bairro |

### Crit?rio para expandir do piloto

S? repetir para outras ruas quando o piloto estiver visualmente aprovado em vista superior e a p?, os checkpoints estiverem dentro do erro acordado, e a lista de verifica??o n?o mostrar cruzamento de malhas, terreno aparecendo sobre pista, casa afundada/flutuante ou abertura desconectada da parede. Guardar junto da aprova??o a vers?o do GLB, fontes, datas, coordenadas de controle e par?metros do processamento.

## Refer?ncias consultadas

- Prefeitura Municipal de Itabira, [Geoportal](https://geoportal.itabira.mg.gov.br/), [camadas em SIG](https://geoportal.itabira.mg.gov.br/downloads/camadas-em-sig-do-mapa) e WFS GeoServer. Os recortes consultados e a compara??o preliminar est?o registrados em `saida/referencias_satelite/geoportal_camadas_sig_pedreira.json`.
- Overture Maps Foundation, [Buildings Guide](https://docs.overturemaps.org/guides/buildings/) e [schema Building](https://docs.overturemaps.org/schema/v1.18.0/reference/buildings/building/).
- Copernicus Data Space Ecosystem, [Copernicus DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM).
- OpenDroneMap, [High Precision Workflows / Map Accuracy](https://docs.opendronemap.org/te/map-accuracy/) e [documenta??o](https://docs.opendronemap.org/).
- Google Maps Platform, [Map Tiles API policies](https://developers.google.com/maps/documentation/tile/policies) e [Map Tiles API](https://developers.google.com/maps/documentation/tile).
- Mapillary, [licen?a CC BY-SA](https://help.mapillary.com/hc/en-us/articles/115001770409-CC-BY-SA-license-for-open-data) e [API/SDK](https://mapillary.github.io/mapillary-python-sdk/docs/mapillary/mapillary.interface/).
- Governo Federal/DECEA, [solicita??o de voo de RPAS pelo SARPAS](https://www.gov.br/pt-br/servicos/solicitar-autorizacao-para-voo-de-aeronaves-remotamente-pilotadas); a opera??o tamb?m deve observar os requisitos aplic?veis de ANAC/ANATEL e espa?o a?reo. As regras vigentes devem ser confirmadas antes de qualquer voo.
