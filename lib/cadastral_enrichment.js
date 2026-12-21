// Pure cadastral enrichment, multi-front sidewalk/curb extraction, and confidence scoring
// Uses real attributes already synced in Geoportal Itabira's `edificacoes_230310` layer.

export function parseBuildingFloors(props = {}) {
  const candidates = [
    ['n_total_pa', props.n_total_pa],
    ['n_paviment', props.n_paviment],
    ['pavimento', props.pavimento],
    ['NUMERO_PAVIMENTOS', props.NUMERO_PAVIMENTOS],
  ];
  for (const [source, raw] of candidates) {
    const n = Number.parseInt(String(raw ?? '').trim(), 10);
    if (Number.isFinite(n) && n >= 1 && n <= 12) {
      return { floors: n, source };
    }
  }
  return { floors: null, source: null };
}

export function extractMultiFrontFlags(props = {}) {
  const fronts = [];
  let hasAnyCurb = null;
  let hasAnySidewalk = null;
  for (let i = 1; i <= 5; i++) {
    const testada = Number(props[`testada_${i}`]) || 0;
    const mfRaw = String(props[`meio_fio_${i}`] ?? '').trim().toLowerCase();
    const psRaw = String(props[`passeio_${i}`] ?? '').trim().toLowerCase();
    const calc = String(props[`calcada_${i}`] ?? '').trim();
    const mf = mfRaw === 'sim' ? true : mfRaw === 'não' || mfRaw === 'nao' ? false : null;
    const ps = psRaw === 'sim' ? true : psRaw === 'não' || psRaw === 'nao' ? false : null;
    if (testada > 0.1 || mf !== null || ps !== null || (calc && calc !== 'Não Preenchido' && calc !== 'Sem')) {
      fronts.push({
        index: i,
        testada: Math.round(testada * 100) / 100,
        meioFio: mf,
        passeio: ps,
        calcada: calc && calc !== 'Não Preenchido' ? calc : '',
      });
      if (hasAnyCurb === null && mf !== null) hasAnyCurb = mf;
      else if (mf === true) hasAnyCurb = true;
      if (hasAnySidewalk === null && ps !== null) hasAnySidewalk = ps;
      else if (ps === true) hasAnySidewalk = true;
    }
  }
  return { fronts, count: fronts.length, hasAnyCurb, hasAnySidewalk };
}

export function deriveBuildingStyleProfile(entry = {}) {
  const tip = String(entry.tipologia || '').trim().toLowerCase();
  const uso = String(entry.uso || '').trim().toLowerCase();
  const cons = String(entry.conservacao || '').trim().toLowerCase();
  const pad = String(entry.padrao || '').trim().toLowerCase();
  const imp = String(entry.implantacao || '').trim().toLowerCase();
  const dem = String(entry.demarcFrente || '').trim().toLowerCase();
  const calc = String(entry.tipoCalcada || '').trim().toLowerCase();

  const isCommercial =
    tip === 'loja' || tip === 'sala' || uso.includes('comerc') || uso.includes('servi');
  const isLowUtility =
    tip === 'garagem' || tip === 'barracão' || tip === 'barracao' || tip === 'porão' || tip === 'porao';
  const isTerrace = tip === 'terraço' || tip === 'terraco';

  const floors = Number.isFinite(entry.pavimentos) && entry.pavimentos >= 1
    ? Math.min(10, Math.max(1, Math.round(entry.pavimentos)))
    : null;

  let targetHeight = null;
  if (floors !== null) {
    if (isLowUtility && floors === 1) targetHeight = 2.75;
    else if (isCommercial && floors === 1) targetHeight = 3.45;
    else if (isCommercial) targetHeight = 3.45 + (floors - 1) * 2.92;
    else targetHeight = floors * 2.95;
  } else if (isLowUtility) {
    targetHeight = 2.75;
  } else if (isCommercial) {
    targetHeight = 3.45;
  }

  let roofPreference = 'default';
  if (isTerrace) roofPreference = 'flat_slab';
  else if (isLowUtility) roofPreference = 'fibrocimento';
  else if (isCommercial && floors && floors >= 2) roofPreference = 'parapet_slab';

  let wallFinish = 'standard';
  if (cons.includes('péssimo') || cons.includes('pessimo') || cons === 'ruim' || pad === 'baixo') {
    wallFinish = 'brick_or_weathered';
  } else if (cons === 'ótimo' || cons === 'otimo' || cons === 'bom' || pad.includes('alto')) {
    wallFinish = 'clean_plaster';
  }

  let frontEnclosure = 'none';
  if (dem.includes('muro')) frontEnclosure = 'muro';
  else if (dem.includes('cerca') || dem.includes('arame')) frontEnclosure = 'cerca';
  else if (dem.includes('madeira')) frontEnclosure = 'madeira';

  let sidewalkMaterial = 'concrete';
  if (calc.includes('mosaico')) sidewalkMaterial = 'mosaico';
  else if (calc.includes('pedra')) sidewalkMaterial = 'pedra';
  else if (calc.includes('sem')) sidewalkMaterial = 'none';

  return {
    floors,
    targetHeight,
    isCommercial,
    isLowUtility,
    isTerrace,
    roofPreference,
    wallFinish,
    frontEnclosure,
    sidewalkMaterial,
    setbackType: imp.includes('recu') ? 'recuada' : imp.includes('avan') ? 'avancada' : 'alinhada',
  };
}

export function buildCadastralConfidence(entry = {}) {
  let score = 15;
  const hasPhoto = (entry.fotosCount || 0) > 0;
  const hasNum = Boolean(entry.numeroOficial && entry.numeroOficial !== 'S/N');
  const src = String(entry.fonteCadastro || '');

  if (entry.isRefHouse || entry.defaultStatus === 'fiel' || entry.defaultStatus === 'restaurada') {
    score = 95;
  } else {
    if (src === 'edificacoes_230310') score += 45;
    else if (src === 'cbge_lotes_ajustados') score += 30;
    else if (src === 'cbge_lotes_2016') score += 22;

    if (hasNum) score += 12;
    if (entry.pavimentos) score += 10;
    if (entry.temMeioFioReal !== null && entry.temMeioFioReal !== undefined) score += 5;
    if (hasPhoto) score += 13;
  }

  score = Math.max(0, Math.min(100, score));
  let badge = 'Heurística';
  let tone = 'slate';
  if (score >= 90) {
    badge = 'Verificado Foto';
    tone = 'emerald';
  } else if (score >= 65) {
    badge = 'Cadastro Oficial';
    tone = 'sky';
  } else if (score >= 40) {
    badge = 'Lote CBGE';
    tone = 'amber';
  }
  return { score, badge, tone };
}
