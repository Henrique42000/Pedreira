# Auditoria das camadas do Geoportal de Itabira

Inventário gerado em 2026-12-23 a partir dos 18 GeoJSON municipais já guardados no projeto (12.496 feições). Coordenadas em EPSG:31983. Os arquivos registram consultas entre 2026-10-27 e 2026-12-15; a extensão combinada inclui a camada de lotes completa, portanto não representa apenas a caixa do modelo.

## O que já entra no modelo

- Curvas de nível: terreno, com SRTM como preenchimento em lacunas.
- Sistema viário e cruzamentos: suporte às superfícies de rua e junções.
- Edificações: há arquivo municipal disponível para comparação; a base de pegadas do modelo continua sendo Overture.
- Campos e quadras: seis áreas niveladas.

## Inventário e avaliação

| Camada (arquivo) | Feições | Geometria | Classes/nomes principais | Situação / oportunidade |
|---|---:|---|---|---|
| `geoportal_edgv_1000_arvore_isolada_ponto_pedreira.geojson` | 1.959 | Point (1959) | AV_ARVORE_ISOLADA: 1959 | Árvores isoladas: comparar com detecção aérea e evitar duplicatas; coordenadas pontuais são boas para localização, não copa/altura. |
| `geoportal_edgv_1000_aterro_poligono_pedreira.geojson` | 8 | MultiPolygon (8) | RE_ATERRO: 8 | Aterros: incorporar como indício de forma do terreno; cotas/altura não estão garantidas pelos polígonos. |
| `geoportal_edgv_1000_campo_quadra_poligono_pedreira.geojson` | 6 | MultiPolygon (6) | CL_QUADRA_DE_ESPORTE: 5; CL_CAMPO_DE_FUTEBOL: 1 | Campos e quadras: já usados para nivelar seis superfícies. |
| `geoportal_edgv_1000_canteiro_central_poligono_pedreira.geojson` | 6 | MultiPolygon (6) | GE_CANTEIRO_CENTRAL: 6 | Canteiros: separar ilhas e divisores do pavimento nas vias largas. |
| `geoportal_edgv_1000_corte_poligono_pedreira.geojson` | 33 | MultiPolygon (33) | RE_CORTE: 33 | Cortes: candidato para modelar taludes e escarpas junto às vias. |
| `geoportal_edgv_1000_delimitacao_fisica_linha_pedreira.geojson` | 1.914 | MultiLineString (1914) | GE_MURO: 1180; GE_CERCA: 383; GE_ALINHAMENTO_PREDIAL: 189; GE_ALINHAMENTO_PREDIAL_POR_PROLONGAMENTO: 120; GE_MURO_DE_ARRIMO: 42 | Delimitações: conferir muros/limites físicos; só elevar onde houver altura observável. |
| `geoportal_edgv_1000_edificacao_poligono_pedreira.geojson` | 2.949 | MultiPolygon (2949) | ED_EDIFICACAO: 2828; ED_CONSTRUCAO_FUNDACAO_RUINA: 121 | Edificações: comparar com Overture e ortofoto; não substituir automaticamente, pois pode haver anexos e divisões. |
| `geoportal_edgv_1000_escadaria_poligono_pedreira.geojson` | 3 | MultiPolygon (3) | MU_ESCADARIA: 3 | Escadarias: usar footprint e posição; levantar cotas para modelar degraus sem invadir passeio/pista. |
| `geoportal_edgv_1000_passeio_poligono_pedreira.geojson` | 274 | MultiPolygon (274) | GE_PASSEIO: 274 | Passeios: candidato prioritário para calçadas, encontros e conflito com asfalto. |
| `geoportal_edgv_1000_poste_ponto_pedreira.geojson` | 466 | Point (466) | GE_POSTE: 466 | Postes: validar posição frente a CEMIG/satélite; verificar risco de duplicatas. |
| `geoportal_edgv_1000_praca_poligono_pedreira.geojson` | 3 | MultiPolygon (3) | GE_PRACA: 3 | Praças: demarcar áreas públicas e apoiar materiais/vegetação. |
| `geoportal_edgv_1000_rocha_poligono_pedreira.geojson` | 4 | MultiPolygon (4) | RE_ROCHA: 4 | Rocha: classificar afloramentos e cruzar com relevo/satélite. |
| `geoportal_edgv_1000_sistema_viario_poligono_pedreira.geojson` | 256 | MultiPolygon (256) | ST_SISTEMA_VIARIO: 163; GE_CRUZAMENTO: 93 | Sistema viário e cruzamentos: já usados para apoio de ruas e junções. |
| `geoportal_edgv_1000_trecho_arruamento_linha_pedreira.geojson` | 140 | MultiLineString (140) | GE_VIA_PAVIMENTADA_COM_MEIO_FIO: 60; GE_VIA_PAVIMENTADA_SEM_MEIO_FIO: 32; GE_BECO: 30; GE_VIA_NAO_PAVIMENTADA_SEM_MEIO_FIO: 17; GE_VIA_NAO_PAVIMENTADA_COM_MEIO_FIO: 1 | Arruamento: conferir alinhamento/nome de rua; não define sozinho borda ou cota da pista. |
| `geoportal_edgv_1000_trecho_drenagem_linha_pedreira.geojson` | 74 | MultiLineString (74) | HD_CURSO_DAGUA_INTERMITENTE: 58; HD_CURSO_DAGUA_PERENE_MARGEM_SIMPLES: 8; HD_TRECHO_DE_DRENAGEM: 5; HD_SEGMENTO_DE_HIDROGRAFIA: 3 | Drenagem: localizar linhas/canais; validar resolução e significado antes de criar geometria 3D. |
| `geoportal_leg_lim_bairros_2016_pedreira.geojson` | 1 | MultiPolygon (1) | NomeA, NomeM, area, descricao, distrito, doc_legal, escala, id_0, nome_bairr, populac, titulo_descricao | Limite de bairro: útil para recorte e rótulos, sem efeito geométrico no bairro. |
| `geoportal_leg_rel_curva_nivel_curva_nivel_pedreira.geojson` | 3.516 | MultiLineString (3516) | cvr_cota, cvr_tipo, escala, id, objectid, shape_leng, titulo_descricao | Curvas: já usadas para terreno; referência de altura vertical ainda precisa confirmação. |
| `geoportal_lotes_completo_pedreira.geojson` | 884 | MultiPolygon (884) | alinhapre, areacarto, areapmi, descricao, dif_testad, difearea, entrega, geom_area, geom_lengt, id_seq, inscricao, lote, objectid, obs_eg, obs_eg2, obs_eg_1, obs_eg_3, obs_pmi, obs_pmi_1, obs_pmi_2, obs_pmi_3, quadra_cuz, replic_eg2, rev_obs_pm, status, tec_eg, tec_pmi, testada_eg, testada_pm | Lotes: apoiar associação casa-lote e detecção de pegadas fora de parcela; cuidado com dados cadastrais restritos. |

## Próximos passos técnicos

1. Priorizar passeio, rocha, corte/aterro, árvore isolada e poste. Essas camadas têm uso potencial direto, mas precisam de conferência sobre ortofoto antes de virar geometria final.
2. Comparar edificações municipais e Overture por interseção espacial, inspecionando casos de divisão/fusão. A camada municipal não traz atributos de altura/telhado identificados no inventário.
3. Revisar metadados, datas e licença de cada camada; a escala nominal 1:1000 não garante acurácia vertical ou atualização uniforme.
4. Incorporar primeiro um trecho piloto, com uma camada de QA visual e um relatório de feições em conflito; só depois regenerar o bairro completo.

## Comparação com a cena 3D e correção aplicada

Abri o visualizador em vista aérea e conferi as camadas municipais carregadas em tempo real. O painel mostrou **66 camadas e 25.537 feições**; na cena, as calçadas municipais apareciam em 191 polígonos renderizados e 3 escadarias.

Encontrei que o recorte das calçadas removia triângulos sobre a pista, mas aceitava triângulos quando só um dos vértices caía na pegada de uma construção. Como as calçadas chegam até as fachadas e os limites podem se sobrepor, isso podia deixar uma ponta de passeio atravessando a parede. Atualizei `saida/js/geoportal_layers.js` para também bloquear as pegadas de edifícios e fazer o recorte estrito dos triângulos. Na recarga da cena, o contador de calçadas passou de 191 para **172 polígonos sobreviventes**, além das 3 escadarias. Os 19 polígonos a menos foram descartados pelo recorte geométrico; não têm altura suficiente na fonte para modelar degraus ou soleiras.

Rochas, cortes e aterros continuam como superfícies de referência ligáveis no painel, pois a camada municipal delimita áreas, mas não traz cotas de topo/pé ou altura de talude. Alterar o relevo com esses polígonos sem essas medidas poderia inventar uma forma. A verificação visual da vista aérea confirmou que a cena e o painel abrem e que o filtro novo entra em vigor após recarregar.

Esta correção está no visualizador 3D servido pelo app. O arquivo estático `saida/bairro.glb` não foi regenerado nesta etapa.

## Limites desta auditoria

Este relatório inventaria geometria, CRS e atributos e classifica candidatos de integração. Ele não certifica acurácia posicional nem atualização da base. A verificação visual contra a ortofoto e a análise de interseção casa a casa ainda são etapas necessárias.

O inventário detalhado, incluindo bbox, distribuição de classes, contagem de vértices e atributos preenchidos, está em `../saida/referencias_satelite/auditoria_camadas_geoportal.json`.
