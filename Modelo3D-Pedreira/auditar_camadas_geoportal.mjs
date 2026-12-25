import fs from 'node:fs';
import path from 'node:path';

const root = path.dirname(new URL(import.meta.url).pathname).replace(/^\//, '').replaceAll('%20', ' ');
const refDir = path.join(root, 'saida', 'referencias_satelite');
const outJson = path.join(refDir, 'auditoria_camadas_geoportal.json');
const outMd = path.join(root, 'documentacao', 'AUDITORIA_CAMADAS_GEOPORTAL.md');
const bounds = [Infinity, Infinity, -Infinity, -Infinity];
const catalogs = {
  'arvore_isolada': ['Árvores isoladas: comparar com detecção aérea e evitar duplicatas; coordenadas pontuais são boas para localização, não copa/altura.'],
  'aterro': ['Aterros: incorporar como indício de forma do terreno; cotas/altura não estão garantidas pelos polígonos.'],
  'campo_quadra': ['Campos e quadras: já usados para nivelar seis superfícies.'],
  'canteiro_central': ['Canteiros: separar ilhas e divisores do pavimento nas vias largas.'],
  'corte': ['Cortes: candidato para modelar taludes e escarpas junto às vias.'],
  'delimitacao_fisica': ['Delimitações: conferir muros/limites físicos; só elevar onde houver altura observável.'],
  'edificacao': ['Edificações: comparar com Overture e ortofoto; não substituir automaticamente, pois pode haver anexos e divisões.'],
  'escadaria': ['Escadarias: usar footprint e posição; levantar cotas para modelar degraus sem invadir passeio/pista.'],
  'passeio': ['Passeios: candidato prioritário para calçadas, encontros e conflito com asfalto.'],
  'poste': ['Postes: validar posição frente a CEMIG/satélite; verificar risco de duplicatas.'],
  'praca': ['Praças: demarcar áreas públicas e apoiar materiais/vegetação.'],
  'rocha': ['Rocha: classificar afloramentos e cruzar com relevo/satélite.'],
  'sistema_viario': ['Sistema viário e cruzamentos: já usados para apoio de ruas e junções.'],
  'trecho_arruamento': ['Arruamento: conferir alinhamento/nome de rua; não define sozinho borda ou cota da pista.'],
  'trecho_drenagem': ['Drenagem: localizar linhas/canais; validar resolução e significado antes de criar geometria 3D.'],
  'lim_bairros': ['Limite de bairro: útil para recorte e rótulos, sem efeito geométrico no bairro.'],
  'curva_nivel': ['Curvas: já usadas para terreno; referência de altura vertical ainda precisa confirmação.'],
  'lotes_completo': ['Lotes: apoiar associação casa-lote e detecção de pegadas fora de parcela; cuidado com dados cadastrais restritos.'],
};

function walkCoords(value, fn) {
  if (!Array.isArray(value)) return;
  if (value.length >= 2 && Number.isFinite(value[0]) && Number.isFinite(value[1])) fn(value[0], value[1]);
  else for (const item of value) walkCoords(item, fn);
}
function countVertices(value) {
  let n = 0;
  walkCoords(value, () => n++);
  return n;
}
function geomTypes(features) {
  const c = {};
  for (const f of features) c[f.geometry?.type ?? 'sem_geometria'] = (c[f.geometry?.type ?? 'sem_geometria'] ?? 0) + 1;
  return c;
}
function topValues(features, key) {
  const c = new Map();
  for (const f of features) {
    const v = f.properties?.[key];
    if (v !== undefined && v !== null && v !== '') c.set(String(v), (c.get(String(v)) ?? 0) + 1);
  }
  return [...c.entries()].sort((a,b) => b[1]-a[1]).slice(0, 12).map(([valor, quantidade]) => ({ valor, quantidade }));
}
const files = fs.readdirSync(refDir).filter(n => n.startsWith('geoportal_') && n.endsWith('.geojson')).sort();
const layers = [];
for (const name of files) {
  const file = path.join(refDir, name);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const features = data.features ?? [];
  const localBounds = [Infinity, Infinity, -Infinity, -Infinity];
  const keys = new Set();
  let vertices = 0;
  const attrNonNull = {};
  for (const f of features) {
    for (const [k,v] of Object.entries(f.properties ?? {})) { keys.add(k); if (v !== null && v !== '') attrNonNull[k] = (attrNonNull[k] ?? 0) + 1; }
    vertices += countVertices(f.geometry?.coordinates);
    walkCoords(f.geometry?.coordinates, (x,y) => {
      localBounds[0] = Math.min(localBounds[0],x); localBounds[1] = Math.min(localBounds[1],y);
      localBounds[2] = Math.max(localBounds[2],x); localBounds[3] = Math.max(localBounds[3],y);
    });
  }
  for (let i=0;i<4;i++) bounds[i] = i < 2 ? Math.min(bounds[i],localBounds[i]) : Math.max(bounds[i],localBounds[i]);
  const topic = name.replace(/^geoportal_/, '').replace(/\.geojson$/, '');
  const reason = Object.entries(catalogs).find(([k]) => topic.includes(k))?.[1]?.[0] ?? 'Revisar atributos, geometria e adequação antes da integração.';
  const normalizedKeys = [...keys].reduce((m,k)=>{m[k.toLowerCase()]=k;return m;},{});
  const typeAttr = normalizedKeys.layer ?? normalizedKeys.tipo ?? normalizedKeys.nome ?? null;
  const dates = [...fs.readFileSync(file,'utf8').matchAll(/\"timeStamp\":\"([^\"]+)/g)].map(m=>m[1]);
  layers.push({ arquivo: name, feicoes: features.length, tipo_geometria: geomTypes(features), crs: data.crs?.properties?.name ?? 'não declarado no GeoJSON', data_consulta: dates[0] ?? null, atributos: [...keys].sort(), atributos_com_valor: attrNonNull, distribuicao_tema: typeAttr ? topValues(features,typeAttr) : [], vertices: vertices, bbox_utm23s: localBounds.every(Number.isFinite) ? localBounds.map(v=>Number(v.toFixed(2))) : null, bytes: fs.statSync(file).size, uso_atual: ['edificacao','sistema_viario','campo_quadra','curva_nivel'].some(k=>topic.includes(k)) ? 'usada em parte do pipeline' : 'não localizada como entrada do gerador', avaliacao: reason });
}
const result = { gerado_em: new Date().toISOString(), fonte: 'arquivos GeoJSON municipais já presentes no projeto', crs_geral: 'EPSG:31983 (SIRGAS 2000 / UTM 23S)', extent_utm23s: bounds.map(v=>Number(v.toFixed(2))), quantidade_camadas: layers.length, total_feicoes: layers.reduce((s,l)=>s+l.feicoes,0), layers };
const sourceDates = layers.map(l=>l.data_consulta?.slice(0,10)).filter(Boolean).sort();
fs.writeFileSync(outJson, JSON.stringify(result,null,2)+'\n');
const lines = [
  '# Auditoria das camadas do Geoportal de Itabira', '',
  `Inventário gerado em ${result.gerado_em.slice(0,10)} a partir dos ${layers.length} GeoJSON municipais já guardados no projeto (${result.total_feicoes.toLocaleString('pt-BR')} feições). Coordenadas em EPSG:31983. Os arquivos registram consultas entre ${sourceDates[0]} e ${sourceDates.at(-1)}; a extensão combinada inclui a camada de lotes completa, portanto não representa apenas a caixa do modelo.`, '',
  '## O que já entra no modelo', '',
  '- Curvas de nível: terreno, com SRTM como preenchimento em lacunas.',
  '- Sistema viário e cruzamentos: suporte às superfícies de rua e junções.',
  '- Edificações: há arquivo municipal disponível para comparação; a base de pegadas do modelo continua sendo Overture.',
  '- Campos e quadras: seis áreas niveladas.', '',
  '## Inventário e avaliação', '',
  '| Camada (arquivo) | Feições | Geometria | Classes/nomes principais | Situação / oportunidade |',
  '|---|---:|---|---|---|',
  ...layers.map(l=>`| \`${l.arquivo}\` | ${l.feicoes.toLocaleString('pt-BR')} | ${Object.entries(l.tipo_geometria).map(([k,v])=>`${k} (${v})`).join(', ')} | ${l.distribuicao_tema.map(v=>`${v.valor}: ${v.quantidade}`).join('; ') || l.atributos.join(', ') || 'nenhum'} | ${l.avaliacao} |`), '',
  '## Próximos passos técnicos', '',
  '1. Priorizar passeio, rocha, corte/aterro, árvore isolada e poste. Essas camadas têm uso potencial direto, mas precisam de conferência sobre ortofoto antes de virar geometria final.',
  '2. Comparar edificações municipais e Overture por interseção espacial, inspecionando casos de divisão/fusão. A camada municipal não traz atributos de altura/telhado identificados no inventário.',
  '3. Revisar metadados, datas e licença de cada camada; a escala nominal 1:1000 não garante acurácia vertical ou atualização uniforme.',
  '4. Incorporar primeiro um trecho piloto, com uma camada de QA visual e um relatório de feições em conflito; só depois regenerar o bairro completo.', '',
  '## Limites desta auditoria', '',
  'Este relatório inventaria geometria, CRS e atributos e classifica candidatos de integração. Ele não certifica acurácia posicional nem atualização da base. A verificação visual contra a ortofoto e a análise de interseção casa a casa ainda são etapas necessárias.', '',
  'O inventário detalhado, incluindo bbox, distribuição de classes, contagem de vértices e atributos preenchidos, está em `../saida/referencias_satelite/auditoria_camadas_geoportal.json`.'
];
fs.writeFileSync(outMd, lines.join('\n')+'\n');
console.log(`Auditoria concluída: ${layers.length} camadas, ${result.total_feicoes} feições.`);
console.log(outMd);
