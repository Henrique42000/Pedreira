# Manual do modelo 3D do bairro Pedreira

**Projeto:** Pedreira, Itabira (MG)  
**Modelo principal:** `saida/bairro.glb`  
**Atualizado em:** 28/10/2026

## 1. O que este modelo representa

O modelo reúne o terreno, ruas, áreas construídas e elementos urbanos da região de Pedreira. Ele foi montado a partir de dados geográficos e imagens aéreas e exportado como GLB, formato que preserva malhas, materiais e texturas em um único arquivo.

O arquivo principal tem cerca de 80.2 MiB. A área coberta e as fontes utilizadas estão registradas em `saida/referencias_satelite/reconstrucao_modelo_3d_2026-10-27.json`.

## 2. Fontes de dados

- **Ortofotos aéreas:** mosaico urbano de 2020 do Geoportal da Prefeitura de Itabira. Onde a ortofoto municipal não tinha imagem, o mosaico foi completado com imagens Esri World Imagery de 2023. A imagem final de trabalho tem 5120 × 5120 pixels.
- **Detalhe dos PDFs:** páginas impressas do Geoportal fornecidas pelo usuário foram comparadas visualmente com a ortofoto. A área correspondente foi estimada, baixada em blocos WMTS no nível z21 e montada numa imagem de 3328 × 3328 pixels. A posição é estimada, pois os PDFs não traziam georreferenciamento embutido.
- **Pegadas das construções:** camada Microsoft ML Buildings distribuída pelo Overture Maps, registrada no projeto como `saida/overture_buildings.geojson` (1.524 feições na origem).
- **Ruas e elementos viários:** dados do OpenStreetMap guardados em `saida/osm_cache.json`.
- **Elevação:** curvas de nível do Geoportal de Itabira (cotas de 1 m) em `saida/referencias_satelite/geoportal_leg_rel_curva_nivel_curva_nivel_pedreira.geojson`, combinadas com o SRTM do OpenTopoData em `saida/elevacao.json` para as áreas sem cobertura das curvas.
- **Perfis de ruas:** eixos do OpenStreetMap amostrados sobre o relevo do Geoportal e suavizados com limite máximo de inclinação por classe. A BR usa limite de 2%; ruas residenciais e não classificadas, 8%. O relatório está em `saida/perfis_viarios_auditoria.json`.
- **Street View:** 239 imagens disponíveis e seu índice estão em `saida/sv_textures/` e `saida/sv_map.json`. As fotos ajudam a estimar a cor e o acabamento das fachadas; não são coladas como painéis no modelo.
- **Detecção auxiliar de telhados:** modelo HOTOSM DINOv3-S Buildings executado sobre o mosaico para criar uma máscara de apoio à inspeção. A camada de pegadas Overture continuou sendo a base geométrica das construções.

Os arquivos de origem, imagens, coordenadas e observações de registro estão listados em `saida/referencias_satelite/imagens_usadas.json` e no manifesto de reconstrução.

## 3. Como o modelo foi construído

### 3.1 Preparação geográfica

As coordenadas geográficas foram convertidas para um sistema local em metros, centrado na área do projeto. Isso permite combinar terreno, imagens, ruas e edifícios na mesma escala. As imagens são associadas à área através dos limites geográficos e coordenadas dos tiles; os registros locais ficam em `saida/referencias_satelite/`.

### 3.2 Terreno e imagem aérea

O script `gerar_bairro_3d.py` amostra as curvas de nível municipais a cada 4 m e interpola cada ponto do terreno a partir das curvas próximas. Esse cálculo local evita que linhas de nível separadas sejam ligadas por triângulos artificiais. O SRTM é usado onde as curvas estão distantes, com uma faixa gradual de 35 m na borda da influência. Três registros isolados com cota incompatível com o SRTM local foram descartados. O relevo é gerado sem exagero vertical (escala 1,0), e a malha de saída tem 400 × 400 vértices. A ortofoto municipal z21 da área dos PDFs também é colocada como camada de detalhe local, alinhada ao terreno e sob os objetos 3D.

Os contornos municipais incluem a pedra perto da igreja e dão suporte para representar a quadra como área plana. As seis áreas oficiais de campo/quadra continuam niveladas dentro dos seus polígonos, com transição de 7 m; as ruas planas marcadas em azul também são niveladas, com transição gradual de 50 m. Os trechos verdes preservam a inclinação indicada.

A imagem de trabalho tem amostragem aproximada de 0,273 m por pixel; o trecho municipal z21 tem pixels de tile de aproximadamente 0,075 m no Web Mercator. Esses números descrevem o raster e os tiles, não garantem precisão de levantamento topográfico ou detalhe equivalente em toda a região.

### 3.3 Ruas, asfalto e calçadas

As linhas viárias do OpenStreetMap são convertidas em superfícies. O script gera asfalto, sarjetas, meio-fio/calçadas e sinalização, usando larguras definidas por classe de via e pelos dados disponíveis. O material de asfalto recebe uma textura própria.

As vias usam a mesma triangulação do terreno para calcular as alturas. As células da malha do terreno atravessadas pelo asfalto são rebaixadas para que o relevo não apareça sobre a pista. Na conferência do GLB atualizado, nenhum dos 90.386 pontos amostrados do asfalto ficou abaixo do terreno; a folga mínima medida foi de 0,09 m.

### 3.4 Casas e correção de conflitos

As pegadas das construções são convertidas em paredes e coberturas tridimensionais. Para evitar edifícios sobre o asfalto, as pegadas foram recortadas nas faixas de asfalto com uma folga de 0,30 m, mantendo as calçadas. O recorte afetou 170 feições e removeu aproximadamente 985,32 m² de sobreposição. O conjunto modelado resultante contém 1.520 feições, conforme `saida/auditoria_edificacoes_ruas.json`.

Em lotes inclinados, a base das paredes é posicionada perto da cota mais alta amostrada no lote. Fundações de concreto, segmentadas em trechos de até aproximadamente 1,25 m, descem pelas bordas para acompanhar o terreno e preencher o espaço visível sob a casa. A geometria evita paredes profundamente enterradas; a precisão do encaixe depende da resolução do terreno de elevação.

As coberturas têm geometria 3D. As ortofotos são projetadas por coordenadas sobre as malhas dos telhados: usa-se a imagem aérea geral e, quando o telhado está dentro da área coberta, a ortofoto municipal z21. Assim, a textura mostra a vista de cima do telhado. Isso não equivale a uma reconstrução fotogramétrica de cada telha.

As fotos Street View são referências para a aparência e a direção das fachadas. O modelo usa materiais procedurais de reboco, tijolo e bloco aparente; portas, janelas, portões e degraus são volumes 3D. A posição das faces voltadas para a rua é escolhida com a localização da câmera Street View. As fotografias não são coladas nas casas.

Os telhados são classificados usando pixels amostrados dentro de cada pegada na ortofoto. Predominância de tons vermelhos/terracota indica telhas e gera cobertura inclinada; superfícies sem essa evidência viram lajes planas. Marcas azuis detectadas sobre as lajes geram caixas d'água cilíndricas em 3D. O resumo por construção está em `saida/roof_types.json`.

### 3.5 Elementos adicionais e exportação

O gerador inclui elementos identificados nos dados e imagens, como árvores, postes e campo de futebol. Após a geração, `aplicar_piloto_rua_pardal.py` aplica materiais e detalhes ao trecho de referência, atualiza a imagem aérea local e exporta novamente `saida/bairro.glb`. O GLB é o formato de saída do projeto e mantém materiais e texturas em um arquivo.

## 4. Como abrir

1. Abra `saida/visualizador.html` em um navegador moderno.
2. Se o modelo não aparecer automaticamente, use o seletor ou arraste `saida/bairro.glb` para a página, conforme as instruções do visualizador.
3. Arraste para orbitar, use a roda do mouse para aproximar/afastar e mova a vista para deslocar a câmera.
4. Para inspecionar a geometria em um editor 3D, abra o GLB no Blender usando **Arquivo → Importar → glTF 2.0 (.glb/.gltf)**.

## 5. Arquivos principais

| Caminho | Conteúdo |
|---|---|
| `saida/bairro.glb` | Modelo 3D principal, com malhas e materiais/texturas incorporados. |
| `saida/visualizador.html` | Visualizador do projeto. |
| `saida/overture_buildings.geojson` | Pegadas originais das construções. |
| `saida/overture_buildings_modelados.geojson` | Pegadas após o recorte para afastar edifícios do asfalto. |
| `saida/auditoria_edificacoes_ruas.json` | Regra e estatísticas dos recortes nas ruas. |
| `saida/satelite.png` | Textura aérea do terreno em resolução de trabalho 5120 × 5120. |
| `saida/referencias_satelite/impressoes_geoportal/geoportal_ortofoto2020_area_impressao_z21.png` | Mosaico municipal z21 do trecho identificado nos PDFs. |
| `documentacao/referencias/impressoes_geoportal/` | PDFs originais recebidos e arquivados. |
| `saida/referencias_satelite/impressoes_geoportal/` | Páginas extraídas, registro geográfico, mosaico z21 e tiles derivados. |
| `saida/referencias_satelite/imagens_usadas.json` | Fontes, imagens, datas, usos e referências geográficas. |
| `saida/referencias_satelite/reconstrucao_modelo_3d_2026-10-27.json` | Limites, fontes e resumo da reconstrução; atualizado com o hash do GLB de 28/10/2026. |
| `saida/referencias_satelite/geoportal_leg_rel_curva_nivel_curva_nivel_pedreira.geojson` | Curvas municipais usadas para formar o terreno 3D. |
| `gerar_bairro_3d.py` | Geração principal das malhas. |
| `aplicar_piloto_rua_pardal.py` | Materiais, fachadas, telhados e detalhes do trecho piloto. |

## 6. Como regenerar

Na pasta do projeto, com o ambiente Python `.venv` instalado, execute no PowerShell:

```powershell
cd C:\Users\Henrique\Documents\Pedreira\Modelo3D-Pedreira
.\.venv\Scripts\python.exe .\gerar_bairro_3d.py
```

O gerador chama o pós-processamento do trecho Rua Pardal ao final. A geração depende dos dados armazenados em `saida/` e de bibliotecas Python do ambiente do projeto. Algumas fontes são baixadas da internet quando não há cache local; sem conexão, o resultado depende dos caches existentes.

## 7. Limitações conhecidas

- As curvas de nível têm melhor detalhe local que o SRTM, mas os metadados disponíveis não esclarecem completamente a data e o datum vertical. O SRTM é mantido como preenchimento onde faltam curvas; a junção e as cotas absolutas devem ser tratadas como aproximadas.
- As pegadas automáticas de edifícios podem ter erros de posição, formato, anexos ou omissões. O recorte remove a parte que invade a faixa calculada do asfalto, mas não é uma conferência cadastral individual de cada lote.
- As larguras de vias e calçadas são aproximadas e dependem da classificação e dos atributos disponíveis no OpenStreetMap.
- A ortofoto de detalhe dos PDFs foi registrada por correspondência visual; sua posição é estimada. A área detalhada é localizada, não cobre todo o bairro.
- Street View tem cobertura limitada e perspectiva ao nível da rua. As cores inferidas não recuperam detalhes arquitetônicos ou dimensões que não estejam nas pegadas dos edifícios.
- Telhados com textura aérea parecem mais próximos das imagens de cima, mas não representam telhas individualmente nem uma nuvem de pontos ou levantamento fotogramétrico.
- O modelo é uma reconstrução visual para navegação e apresentação. Não deve ser usado para medição legal, projeto de engenharia ou definição de limites de propriedade.

## 8. Registro de alterações

Na reconstrução de 27/10/2026, foram corrigidos conflitos entre edifícios e asfalto, elevada a posição das paredes em lotes inclinados, adicionadas fundações segmentadas e ortofotos nos telhados 3D. A geometria das coberturas foi revisada com a evidência aérea: 1.353 lajes planas, 168 telhados inclinados e 79 caixas d'água cilíndricas. O arquivo `saida/auditoria_edificacoes_ruas.json` registra os recortes e o manifesto em `saida/referencias_satelite/reconstrucao_modelo_3d_2026-10-27.json` guarda o hash SHA-256 do GLB.

Em 28/10/2026, o terreno foi reconstruído com 91.282 pontos amostrados das curvas municipais de nível, mantendo o SRTM como preenchimento e usando escala vertical 1,0. Três curvas isoladas com cotas incompatíveis com a elevação local foram descartadas para evitar picos artificiais. As curvas agora afetam a geometria do GLB, incluindo a pedra e as encostas, e as áreas esportivas municipais continuam niveladas dentro dos polígonos. A quadra oficial do bairro teve 0,83 m de variação local antes do nivelamento. O manifesto foi atualizado com as fontes, o tamanho e o hash do novo GLB.

Na correção de 27/10/2026, as vias passaram a usar a triangulação real do terreno, o asfalto foi subdividido para acompanhar melhor os declives e 14.030 vértices TIN foram rebaixados sob as células cruzadas pelo pavimento. A folga entre asfalto e terreno foi conferida no GLB e registrada no manifesto de reconstrução.


Na atualização de 27/10/2026, a residência identificada pelo usuário nas três vistas do Street View recebeu geometria 3D própria no GLB. Os portões, a varanda, as paredes, as janelas e o muro de blocos são peças modeladas; o muro acompanha o terreno e a inscrição é geometria em relevo. O manifesto registra as vistas e o hash SHA-256 do arquivo final.


Na revisão baseada na marcação aérea do usuário, a casa foi movida para o contorno vermelho. A fachada da casa foi alinhada à borda da pegada mais próxima do panorama da Travessa Pardal, com azimute externo calculado de aproximadamente 340.6 graus. O recorte final mede cerca de 9.7 x 6.6 m; garagem bege, portão social, parede azul, pilares e vidros são geometria própria. O terreno recebeu 20 traços azuis de trechos planos e 21 verdes de inclinação; as cotas planas entram e saem com curva smoothstep quintica em faixa de 50 m. As faixas verdes continuam inclinadas e recebem uma mudança gradual de cota nas bordas.


## 9. Mapa de relevo editável

A imagem `saida/referencias_satelite/area_pedreira_ruas_classificadas.png` mostra a ortofoto de cima com as ruas do OpenStreetMap. Azul indica somente os trechos planos que você marcou; verde indica os trechos de morro/inclinação; laranja identifica ruas mapeadas que ainda não têm classe; vermelho contorna a casa detalhada. As cores azuis e verdes terminam onde termina cada traço.

Para editar visualmente, abra `saida/referencias_satelite/area_pedreira_mapa_editavel.png` no Paint ou outro editor e desenhe novos trechos com azul ou verde. Mantenha o tamanho e o recorte da imagem para preservar as coordenadas. Para aplicar essas novas marcas no modelo, envie a imagem salva para atualizar a camada georreferenciada.

Para editar a camada geográfica, abra `saida/referencias_satelite/ruas_area_marcacao.geojson` no QGIS. As vias têm IDs `R001` a `R032` e o atributo `classe_relevo`: `sem_classificacao`, `plano` ou `inclinacao`. O arquivo `criar_mapa_relevo_editavel.py` recria as imagens e a camada vetorial usando o mesmo recorte e coordenadas. As marcações manuais azul/verde estão temporariamente desativadas na reconstrução padrão; para aplicá-las explicitamente, execute `gerar_bairro_3d.py --usar-marcacoes-relevo`.

O relevo agora usa as curvas municipais onde estão disponíveis. Nas áreas sem cobertura, o terreno ainda depende do SRTM, de resolução menor. Os eixos viários recebem suavização longitudinal e limites de inclinação por classe para evitar morros artificiais e mudanças abruptas causadas pela interpolação. As cotas absolutas continuam aproximadas.

Em 28/10/2026, foi corrigida a geração das pistas: o asfalto agora usa o perfil longitudinal da via e uma coroa transversal de drenagem de 1,5% na BR e 2% nas ruas. As bordas deixaram de copiar diretamente as cotas do morro ao lado, o que criava diferenças de até 17 m atravessando a pista. A rede também compartilha cotas nos cruzamentos e amostras a cada 30 m, com limites de inclinação por classe; o relatório `saida/perfis_viarios_auditoria.json` registra os 173 cruzamentos avaliados e as inclinações finais. Na MG-462/BR, o perfil longitudinal permanece limitado a aproximadamente 2%.
