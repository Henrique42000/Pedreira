# Arquivo de refer?ncias geoespaciais

**Tamanho ap?s limpeza:** cerca de 574,6 MB (1.740 arquivos). Nem tudo ? necess?rio para abrir ou regenerar o GLB.

## Dados usados pelo modelo

- `../satelite.png` ? mosaico composto final, textura a?rea usada no terreno. Esta ? a c?pia oficial; foi conferida como pixel-id?ntica ao antigo `pedreira_imagem_composta_2020_2023.png`, que foi removido.
- `pedreira_ortofoto_municipal_2020.png` e `itabira_ortofoto2020_tiles_z20/` ? ortofoto municipal e tiles com coordenadas, ?teis para refazer o mosaico.
- `impressoes_geoportal/` ? PDFs originais est?o em `documentacao/referencias/impressoes_geoportal/`; aqui ficam as p?ginas renderizadas, o mosaico z21, tiles e coordenadas usados como detalhe local no GLB.
- `geoportal_*_pedreira.geojson` ? edifica??es, vias, curvas de n?vel e quadras municipais usados para revisar/geometrizar ?reas.
- `pedreira_satelite_usada_no_modelo.png`, `pedreira_satelite_nivel18.png` e `modelos/pedreira_hotosm_telhas.geojson` ? fontes e resultados auxiliares das an?lises de imagem.

## Arquivos opcionais grandes

- `modelos/hotosm_dinov3s_buildings.onnx` (209,4 MB) ? o peso do modelo HOTOSM DINOv3-S. N?o ? usado na gera??o normal do GLB; ? necess?rio para repetir a infer?ncia local de telhados.
- `modelos/hotosm_probabilidades.npz` (25,3 MB) ? uma sa?da intermedi?ria usada por `posprocessar_telhas_hotosm.py` para reconstruir o GeoJSON DINOv3 sem repetir a infer?ncia.
- `itabira_ortofoto2020_tiles_z20/` ocupa cerca de 98,6 MB e conserva os tiles municipais com coordenadas para permitir remontar o mosaico sem baix?-los de novo.

Esses arquivos foram mantidos porque permitem repetir an?lises e preservar as imagens-fonte. Eles podem ser removidos se o objetivo for arquivar apenas o GLB final, mas seria necess?rio baixar ou reconstruir parte dos dados para repetir esses processos.

## Limpeza feita em 27/10/2026

Foram removidos 151,2 MB: uma c?pia do mosaico que era pixel-id?ntica a `saida/satelite.png`, o array de probabilidades de 106,8 MB da infer?ncia de 2020 (sem consumidor posterior) e 121 tiles tempor?rios sem refer?ncia. Os scripts/manifestos foram atualizados para n?o recriar ou procurar esses arquivos. O invent?rio removido e seus hashes est?o em `limpeza_arquivos_2026-10-27.json`.
