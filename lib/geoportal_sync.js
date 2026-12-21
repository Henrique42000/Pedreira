import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';

export const GEOPORTAL_WFS_BASE = 'https://sit.itabira.mg.gov.br/geoserver/ows';
export const GEOPORTAL_TMS_BASE = 'https://sit.itabira.mg.gov.br/geoserver/gwc/service/tms/1.0.0';
export const PEDREIRA_BBOX_31983 = '688500,7831600,690100,7833200,EPSG:31983';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Escopo exclusivo para sit.itabira.mg.gov.br (cadeia intermediaria Let's Encrypt incompleta no servidor municipal)
const itabiraHttpsAgent = new https.Agent({
  rejectUnauthorized: false,
  keepAlive: true,
  maxSockets: 6,
});

export const GEOPORTAL_LAYER_SPECS = [
  // Energia & Postes
  { layer: 'edgv_1000_poste_ponto', grupo: 'energia', label: 'Postes 1:1000 (GE_POSTE)' },
  { layer: 'edgv_1000_trecho_energia_linha', grupo: 'energia', label: 'Linhas de Energia 1:1000' },
  { layer: 'edgv_1000_torre_energia_ponto', grupo: 'energia', label: 'Torres de Energia 1:1000' },
  { layer: 'edgv_10000_trecho_energia_linha', grupo: 'energia', label: 'Linhas de Energia 1:10000' },
  { layer: 'edgv_10000_torre_energia_ponto', grupo: 'energia', label: 'Torres de Energia 1:10000' },

  // Vias, Calcadas, Muros, Escadarias & Topografia GPS
  { layer: 'edgv_1000_passeio_poligono', grupo: 'vias', label: 'Calçadas / Passeios 1:1000' },
  { layer: 'edgv_1000_delimitacao_fisica_linha', grupo: 'vias', label: 'Muros e Alinhamentos Prediais 1:1000' },
  { layer: 'edgv_1000_trecho_arruamento_linha', grupo: 'vias', label: 'Arruamento / Becos 1:1000' },
  { layer: 'gvw_trechos_urbano', grupo: 'vias', label: 'Trechos Urbanos (Pavimento/Iluminação)' },
  { layer: 'edgv_1000_canteiro_central_poligono', grupo: 'vias', label: 'Canteiros Centrais 1:1000' },
  { layer: 'edgv_1000_escadaria_poligono', grupo: 'vias', label: 'Escadarias 1:1000' },
  { layer: 'edgv_1000_trecho_rodoviario_linha', grupo: 'vias', label: 'Eixos Rodoviários 1:1000' },
  { layer: 'edgv_1000_corte_poligono', grupo: 'relevo', label: 'Cortes de Terreno 1:1000' },
  { layer: 'edgv_1000_aterro_poligono', grupo: 'relevo', label: 'Aterros 1:1000' },
  { layer: 'edgv_1000_trilha_picada_linha', grupo: 'vias', label: 'Trilhas e Passagens 1:1000' },
  { layer: 'marcos_rrcm', grupo: 'relevo', label: 'Marcos Geodésicos RRCM' },
  { layer: 'fotos_landrunner', grupo: 'relevo', label: 'Cotas GPS de Rua (LandRunner 2021)' },

  // SAAE Agua, Esgoto & Hidrometros
  { layer: 'sig_saae_rede_agua_ln_a', grupo: 'saae', label: 'SAAE Rede de Água' },
  { layer: 'sig_saae_rede_esgoto_ln_a', grupo: 'saae', label: 'SAAE Rede de Esgoto' },
  { layer: 'sig_saae_pv_pt_a', grupo: 'saae', label: 'SAAE Poços de Visita (Tampões)' },
  { layer: 'sig_saae_registros_pt_a', grupo: 'saae', label: 'SAAE Registros' },
  { layer: 'registro_pedreira_a', grupo: 'saae', label: 'SAAE Registros da Pedreira' },
  { layer: 'sig_saae_reservatorio_pt_a', grupo: 'saae', label: 'SAAE Reservatórios (Pontos)' },
  { layer: 'sig_saae_reservatorio_pl_a', grupo: 'saae', label: 'SAAE Reservatórios (Polígonos)' },
  { layer: 'sig_saae_vias_ln_a', grupo: 'saae', label: 'SAAE Vias Nomeadas' },
  { layer: 'sig_saae_cadastro_pt_a', grupo: 'saae', label: 'SAAE Cadastros / Hidrômetros' },
  { layer: 'sig_saae_lotes_pl_a', grupo: 'saae', label: 'SAAE Lotes' },

  // Lotes, Quadras, Zoneamento 2024 & Equipamentos
  { layer: 'lotes_completo', grupo: 'cadastro', label: 'Lotes Completos' },
  { layer: 'leg_cbge_lotes_2016_a', grupo: 'cadastro', label: 'Lotes CBGE 2016' },
  { layer: 'leg_cbge_lotes_ajustados', grupo: 'cadastro', label: 'Lotes Ajustados (Pavimento/Rua)' },
  { layer: 'testadas', grupo: 'cadastro', label: 'Testadas de Lotes' },
  { layer: 'Zoneamento_Urbano_2024', grupo: 'zoneamento', label: 'Zoneamento Urbano 2024' },
  { layer: 'leg_zoneamento_quadra', grupo: 'zoneamento', label: 'Zoneamento por Quadra' },
  { layer: 'leg_zoneamento_macrozoneamento_rev01', grupo: 'zoneamento', label: 'Macrozoneamento' },
  { layer: 'gvw_quadras', grupo: 'cadastro', label: 'Quadras Fiscais' },
  { layer: 'gvw_bairros', grupo: 'zoneamento', label: 'Limite Oficial Bairro Pedreira' },
  { layer: 'leg_cbge_equip_publico', grupo: 'equipamentos', label: 'Equipamentos Públicos' },
  { layer: 'edgv_1000_edif_ensino_poligono', grupo: 'equipamentos', label: 'Escolas / Ensino 1:1000' },
  { layer: 'edgv_1000_edif_religiosa_poligono', grupo: 'equipamentos', label: 'Templos / Igrejas 1:1000' },
  { layer: 'edgv_1000_edif_saude_poligono', grupo: 'equipamentos', label: 'Saúde 1:1000' },
  { layer: 'edgv_1000_edif_desenv_social_poligono', grupo: 'equipamentos', label: 'Desenvolvimento Social 1:1000' },
  { layer: 'edgv_1000_praca_poligono', grupo: 'equipamentos', label: 'Praças 1:1000' },
  { layer: 'edgv_1000_campo_poligono', grupo: 'equipamentos', label: 'Campos e Áreas Abertas 1:1000' },
  { layer: 'edgv_1000_piscina_poligono', grupo: 'equipamentos', label: 'Piscinas 1:1000' },
  { layer: 'edgv_1000_dep_abast_agua_poligono', grupo: 'equipamentos', label: 'Depósito de Água 1:1000' },

  // Drenagem, Hidrografia & Vegetacao 1:1000
  { layer: 'edgv_1000_trecho_drenagem_linha', grupo: 'drenagem', label: 'Drenagem / Córregos 1:1000' },
  { layer: 'edgv_1000_vala_linha', grupo: 'drenagem', label: 'Valas de Drenagem 1:1000' },
  { layer: 'edgv_10000_galeria_bueiro_linha', grupo: 'drenagem', label: 'Galerias / Bueiros 1:10000' },
  { layer: 'edgv_1000_galeria_bueiro_linha', grupo: 'drenagem', label: 'Galerias / Bueiros 1:1000' },
  { layer: 'edgv_1000_massa_dagua_poligono', grupo: 'drenagem', label: 'Massas d’Água 1:1000' },
  { layer: 'edgv_1000_arvore_isolada_ponto', grupo: 'vegetacao', label: 'Árvores Isoladas 1:1000' },
  { layer: 'edgv_1000_veg_area_contato_poligono', grupo: 'vegetacao', label: 'Vegetação / Áreas de Contato 1:1000' },
  { layer: 'edgv_1000_veg_cultivada_poligono', grupo: 'vegetacao', label: 'Vegetação Cultivada 1:1000' },
  { layer: 'edgv_1000_floresta_poligono', grupo: 'vegetacao', label: 'Florestas / Matas 1:1000' },
  { layer: 'edgv_1000_rocha_poligono', grupo: 'relevo', label: 'Afloramentos Rochosos 1:1000' },

  // Cadastro Imobiliário Oficial (Numeração de Casas, Pavimentos, Calçada e Meio-Fio Reais)
  { layer: 'edificacoes_230310', grupo: 'cadastro', label: 'Edificações Oficiais (Nº / Pavimentos / Calçada / Meio-Fio)' },
  { layer: 'edificacoes_por_entrega_230310', grupo: 'cadastro', label: 'Edificações por Entrega (Cadastro)' },
  { layer: 'trechos_230310', grupo: 'vias', label: 'Trechos de Rua Oficiais (Infraestrutura)' },
  { layer: 'gvw_trechos', grupo: 'vias', label: 'Trechos Cadastrais (GVW)' },
  { layer: 'gvw_territoriais', grupo: 'cadastro', label: 'Lotes Territoriais (GVW)' },
  { layer: 'gvw_trechos_logradouro_geocodificacao', grupo: 'vias', label: 'Geocodificação de Logradouros' },
];

export const GEOPORTAL_ORTHOPHOTO_LAYERS = [
  { id: '01_mosaico_urbano', layer: 'Itabira:01_mosaico_urbano', label: 'Mosaico Urbano (Geoportal)' },
  { id: 'Hosted_Itabira_Ortofotos', layer: 'Itabira:Hosted_Itabira_Ortofotos', label: 'Ortofotos Itabira (Geoportal)' },
  { id: 'mosaico_2013', layer: 'Itabira:mosaico_2013', label: 'Mosaico Histórico 2013 (Geoportal)' },
  { id: 'mosaico_AE', layer: 'Itabira:mosaico_AE', label: 'Mosaico AE (Geoportal)' },
];

export function fetchItabiraBuffer(url, timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        agent: itabiraHttpsAgent,
        timeout: timeoutMs,
        headers: {
          'User-Agent': BROWSER_UA,
          Referer: 'https://geoportal.itabira.mg.gov.br/',
          Accept: 'application/json,image/*,*/*;q=0.8',
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            resolve({ buf, contentType: res.headers['content-type'] || '', status: res.statusCode });
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${buf.toString('utf8').slice(0, 120)}`));
          }
        });
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error(`Timeout after ${timeoutMs}ms`));
    });
    req.on('error', reject);
  });
}

function roundCoords(coords, precision = 3) {
  if (typeof coords === 'number') {
    const p = 10 ** precision;
    return Math.round(coords * p) / p;
  }
  if (Array.isArray(coords)) return coords.map((c) => roundCoords(c, precision));
  return coords;
}

function compactFeatureCollection(fc) {
  if (!fc || !Array.isArray(fc.features)) return null;
  return {
    type: 'FeatureCollection',
    crs: fc.crs || { type: 'name', properties: { name: 'EPSG:31983' } },
    totalFeatures: fc.totalFeatures ?? fc.features.length,
    features: fc.features.map((f) => ({
      type: 'Feature',
      id: f.id,
      properties: f.properties || {},
      geometry: f.geometry
        ? { type: f.geometry.type, coordinates: roundCoords(f.geometry.coordinates, 2) }
        : null,
    })),
  };
}

export async function syncGeoportalLayers(outDir, opts = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const bbox = opts.bbox || PEDREIRA_BBOX_31983;
  const conc = Math.max(1, Math.min(6, opts.concurrency || 4));
  const specs = opts.specs || GEOPORTAL_LAYER_SPECS;

  const results = [];
  for (let i = 0; i < specs.length; i += conc) {
    const batch = specs.slice(i, i + conc);
    const settled = await Promise.all(
      batch.map(async (spec) => {
        const outPath = path.join(outDir, `${spec.layer}.geojson`);
        if (opts.skipExisting && fs.existsSync(outPath)) {
          try {
            const existing = JSON.parse(fs.readFileSync(outPath, 'utf8'));
            return {
              ...spec,
              arquivo: path.basename(outPath),
              feature_count: existing.features?.length || 0,
              bytes: fs.statSync(outPath).size,
              status: 'cached',
            };
          } catch {
            // Re-download corrupted cache file
          }
        }
        const typeName = encodeURIComponent(`itabira_producao:${spec.layer}`);
        const url = `${GEOPORTAL_WFS_BASE}?service=WFS&version=1.0.0&request=GetFeature&typeName=${typeName}&outputFormat=application/json&bbox=${bbox}`;
        let lastErr = null;
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const { buf } = await fetchItabiraBuffer(url, 35000);
            const txt = buf.toString('utf8');
            if (!txt.trim().startsWith('{')) {
              throw new Error(`Resposta não-JSON: ${txt.slice(0, 100)}`);
            }
            const rawJson = JSON.parse(txt);
            const compact = compactFeatureCollection(rawJson);
            if (!compact) throw new Error('GeoJSON inválido');
            const outTxt = JSON.stringify(compact);
            const tmp = `${outPath}.tmp`;
            fs.writeFileSync(tmp, outTxt, 'utf8');
            fs.renameSync(tmp, outPath);
            return {
              ...spec,
              arquivo: path.basename(outPath),
              feature_count: compact.features.length,
              bytes: Buffer.byteLength(outTxt),
              status: 'ok',
            };
          } catch (err) {
            lastErr = err;
          }
        }
        return {
          ...spec,
          arquivo: path.basename(outPath),
          feature_count: 0,
          bytes: 0,
          status: 'error',
          error: String(lastErr?.message || lastErr).slice(0, 120),
        };
      }),
    );
    results.push(...settled);
    if (opts.onProgress) opts.onProgress(results.length, specs.length, settled);
  }

  const manifest = {
    fonte: 'Geoportal da Prefeitura Municipal de Itabira (GeoServer WFS 1.0.0 ao vivo)',
    base_servico: GEOPORTAL_WFS_BASE,
    data_consulta: new Date().toISOString(),
    crs_saida: 'EPSG:31983 (SIRGAS 2000 / UTM zone 23S)',
    bbox_31983: bbox,
    total_camadas: results.length,
    camadas_ok: results.filter((r) => r.status === 'ok' || r.status === 'cached').length,
    total_feicoes: results.reduce((acc, r) => acc + (r.feature_count || 0), 0),
    ortofotos_tms: GEOPORTAL_ORTHOPHOTO_LAYERS,
    camadas: results,
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return manifest;
}
