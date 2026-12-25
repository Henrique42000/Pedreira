# Modelo 3D do Bairro Pedreira

Projeto de reconstru??o 3D de Pedreira, Itabira (MG), com o modelo principal em `saida/bairro.glb`.

## Onde encontrar os arquivos

- `saida/bairro.glb` ? modelo final recomendado.
- `saida/visualizador.html` ? visualizador; abrir por um servidor local na pasta `saida` para carregar o GLB e `labels.json`.
- `gerar_bairro_3d.py` ? gera??o do relevo, vias, edifica??es e elementos urbanos; tamb?m executa o enriquecimento final.
- `aplicar_piloto_rua_pardal.py` ? materiais de rua e fachadas do trecho piloto.
- `casas_pardal_utils.py` ? utilit?rio importado pelos scripts de coleta ligados ? Rua/Travessa Pardal.
- `saida/referencias_satelite/` ? imagens, recortes WFS, coordenadas, dados de origem e manifestos. Consulte `saida/referencias_satelite/README_REFERENCIAS.md` para tamanho, arquivos opcionais e limpeza.
- `saida/diagnosticos/` ? imagens de inspe??o do modelo; capturas de teste descart?veis foram removidas.
- `MANUAL_MODELO_3D.md` ? explica??o do pipeline e do conte?do do modelo.
- `ESPECIFICACAO_COLETA_MODELO_3D_PEDREIRA.md` ? diagn?stico das lacunas e plano de coleta.
- `documentacao/AUDITORIA_CAMADAS_GEOPORTAL.md` ? invent?rio das camadas municipais j? baixadas e oportunidades de integra??o.
- `documentacao/referencias/` ? documentos-fonte; os PDFs de impress?o est?o em `documentacao/referencias/impressoes_geoportal/`.
- `saida/referencias_satelite/impressoes_geoportal/` ? p?ginas extra?das, georreferenciamento estimado, mosaico z21 e seus tiles.
- `arquivo/rascunhos_e_testes/` ? scripts explorat?rios e c?pia antiga do gerador, arquivados e n?o usados na gera??o atual.

`saida/index.html` ? a entrada padr?o quando o servidor aponta para `saida`; ele carrega o visualizador e ? id?ntico a `saida/visualizador.html`, que tamb?m pode ser aberto diretamente. O `index.html` em `C:/Users/Henrique/Documents/Pedreira/` redireciona para a pasta publicada do projeto. Abra `http://localhost:8765/` ou `/visualizador.html`.

## Regenerar o modelo

No PowerShell, a partir desta pasta:

```powershell
.\.venv\Scripts\python.exe .\gerar_bairro_3d.py
```

Para atualizar o invent?rio das camadas Geoportal j? presentes em `saida/referencias_satelite/`:

```powershell
node .\auditar_camadas_geoportal.mjs
```

Os dados intermedi?rios e artefatos regener?veis ficam em `saida/`. As fontes e metadados usados est?o catalogados em `saida/referencias_satelite/imagens_usadas.json` e `saida/referencias_satelite/reconstrucao_modelo_3d_2026-10-27.json`.

## Revisão vertical de calçadas

No visualizador servido pela raiz do projeto (http://localhost:3000/), abra **Mapas & Terreno** e escolha **Revisar calçadas de cima**. Alterne entre **3D vertical** e **Satélite 2D** para comparar a mesma área; escolha um setor, selecione o tipo de problema, escreva uma observação opcional e use **Marcar problema no mapa** antes de clicar no ponto. As marcações ficam em saida/sidewalk_audit_marks.geojson e podem ser removidas pela lista da revisão.


A revisão vertical também compara casas por quarteirão com os controles **Aproximar quarteirão** e **Ver mais área**. A análise de camadas e o primeiro caso marcado estão documentados em documentacao/COMPARACAO_CASAS_QUARTEIROES_CAMADAS.md.

