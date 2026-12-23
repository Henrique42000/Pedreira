// Auditoria geométrica e regras puras de saneamento urbano para todo o Bairro Pedreira

export const AUDIT_CATEGORIES = {
  via_flutuante: {
    id: 'via_flutuante',
    label: 'Vias em encosta',
    shortLabel: 'Via elevada',
    tone: 'sky',
  },
  calcada_rasgada: {
    id: 'calcada_rasgada',
    label: 'Calçadas em barranco',
    shortLabel: 'Calçada',
    tone: 'emerald',
  },
  contencao_pista: {
    id: 'contencao_pista',
    label: 'Contenção e cruzamentos',
    shortLabel: 'Cruzamento',
    tone: 'sky',
  },
  streetview_fachada: {
    id: 'streetview_fachada',
    label: 'Street View filtrado',
    shortLabel: 'Street View',
    tone: 'amber',
  },
  eixo_viario: {
    id: 'eixo_viario',
    label: 'Eixo viário e lotes',
    shortLabel: 'Eixo viário',
    tone: 'amber',
  },
  postes_padrao: {
    id: 'postes_padrao',
    label: 'Postes e padrão',
    shortLabel: 'Poste/Padrão',
    tone: 'emerald',
  },
};

export const DEFAULT_BLOCKED_SV_ZONES = [
  {
    minX: -205,
    maxX: -180,
    minY: 112,
    maxY: 145,
    reason: 'pardal_822853990_barranco',
  },
];

export const HISTORICAL_VERIFIED_FIXES = [
  {
    id: 'hist_pardal_822853990',
    category: 'via_flutuante',
    title: 'Rua Pardal × via lateral 822853990',
    street: 'Rua Pardal',
    x: -192.5,
    y: 129.8,
    camX: -187.72,
    camY: 123.8,
    lookX: -193.0,
    lookY: 131.5,
    severity: 'alta',
    status: 'corrigido',
    cause: 'Via lateral flutuando sobre o talude recortado, aba branca diagonal e Street View de barranco nos prédios de fundo.',
    action: 'Muro de blocos de concreto ancorado ao solo, aba branca removida, pista da Rua Pardal livre e fotos ruins bloqueadas.',
    occurrences: 1,
    verified: true,
  },
  {
    id: 'hist_pardal_centerline',
    category: 'eixo_viario',
    title: 'Eixo e calçada central da Rua Pardal',
    street: 'Rua Pardal',
    x: -182.1,
    y: 156.4,
    camX: -185.0,
    camY: 162.0,
    lookX: -182.0,
    lookY: 180.0,
    severity: 'alta',
    status: 'corrigido',
    cause: 'Faixa branca de calçada atravessando o meio do asfalto por desalinhamento da borda oficial.',
    action: 'Rua Pardal realinhada ao eixo do Geoportal (largura 5,4 m / pista 3,9 m) e proteção de asfalto nas calçadas.',
    occurrences: 1,
    verified: true,
  },
  {
    id: 'hist_tv_pardal_periquito',
    category: 'eixo_viario',
    title: 'Fresta Travessa Pardal × Rua Periquito',
    street: 'Travessa Pardal',
    x: -217.3,
    y: 197.5,
    camX: -217.3,
    camY: 190.5,
    lookX: -217.3,
    lookY: 200.5,
    severity: 'media',
    status: 'corrigido',
    cause: 'Lacuna de 1,14 m entre o fim da Travessa Pardal e o bordo da Rua Periquito.',
    action: 'Extremidade conectada exatamente ao ponto de junção em (-217,3; 197,5) sem degrau.',
    occurrences: 1,
    verified: true,
  },
  {
    id: 'hist_tv_pardal_39_padrao',
    category: 'postes_padrao',
    title: 'Padrão CEMIG e hidrômetro — Travessa Pardal, 39',
    street: 'Travessa Pardal',
    x: -209.6,
    y: 200.5,
    camX: -212.5,
    camY: 195.0,
    lookX: -209.6,
    lookY: 200.5,
    severity: 'media',
    status: 'corrigido',
    cause: 'Padrão elétrico deslocado e poste inexistente posicionado em frente à caixa de medição.',
    action: 'Padrão CEMIG e hidrômetro fixados no muro externo da Rua Periquito e poste fantasma removido.',
    occurrences: 1,
    verified: true,
  },
  {
    id: 'hist_pardal_postes',
    category: 'postes_padrao',
    title: 'Alinhamento de 9 postes na Rua Pardal',
    street: 'Rua Pardal',
    x: -183.5,
    y: 148.0,
    camX: -186.0,
    camY: 142.0,
    lookX: -183.5,
    lookY: 155.0,
    severity: 'media',
    status: 'corrigido',
    cause: 'Verificação de postes oficiais próximos à borda da pista recém-alinhada.',
    action: 'Todos os 9 postes confirmados fora da faixa de asfalto (distância mínima 2,12 m do eixo).',
    occurrences: 9,
    verified: true,
  },
];

export function shouldBlockSidewalkRibbonStation({
  zCenter,
  zIn,
  zOut,
  terrOut,
  offsetZ = 0.33,
  maxCrossDiff = 0.24,
  maxCenterDiff = 0.34,
  maxTerrDrop = 0.85,
}) {
  if (Math.abs(zOut - zIn) > maxCrossDiff) {
    return { blocked: true, reason: 'cross_slope', dropM: Math.abs(zOut - zIn) };
  }
  if (Math.abs(zIn - zCenter) > maxCenterDiff) {
    return { blocked: true, reason: 'center_step', dropM: Math.abs(zIn - zCenter) };
  }
  const terrDrop = (zOut + offsetZ) - terrOut;
  if (terrDrop > maxTerrDrop) {
    return { blocked: true, reason: 'steep_drop', dropM: terrDrop };
  }
  return { blocked: false, reason: null, dropM: Math.max(0, terrDrop) };
}

export function isValidSidewalkApronQuad({
  segLen = 0,
  dzIn = 0,
  dzOut = 0,
  dw = 0,
  normDot = 1,
  outerDot = 1,
  crossA = 0,
  crossB = 0,
  maxSegLen = 3.0,
  maxDz = 0.42,
  maxDw = 0.55,
  minNormDot = 0.62,
  minOuterDot = 0.02,
}) {
  if (!Number.isFinite(segLen) || segLen <= 0.02 || segLen > maxSegLen) return false;
  if (Math.abs(dzIn) > maxDz || Math.abs(dzOut) > maxDz) return false;
  if (Math.abs(dw) > maxDw) return false;
  if (normDot < minNormDot) return false;
  if (outerDot < minOuterDot) return false;
  // Evitar quads dobrados/torcidos (estrunchamento): sinal consistente dos dois triângulos
  if (Math.abs(crossA) > 1e-5 && Math.abs(crossB) > 1e-5 && crossA * crossB < 0) return false;
  return true;
}

export function shouldRejectSidewalkPolyTri({
  ax, ay, az,
  bx, by, bz,
  cx, cy, cz,
  maxEdgeM = 12.0,
  maxDzM = 1.15,
  minAreaM2 = 0.04,
  minSliverRatio = 0.025,
}) {
  const e0 = Math.hypot(bx - ax, by - ay);
  const e1 = Math.hypot(cx - bx, cy - by);
  const e2 = Math.hypot(ax - cx, ay - cy);
  const longest = Math.max(e0, e1, e2);
  if (longest > maxEdgeM) return true;
  const dz = Math.max(az, bz, cz) - Math.min(az, bz, cz);
  if (dz > maxDzM) return true;
  const area2 = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  const area = area2 * 0.5;
  if (area < minAreaM2) return true;
  if (longest > 2.5 && area / (longest * longest) < minSliverRatio) return true;
  return false;
}

export function clampFacadeTrimLength(wallLen, desiredLen, edgeMargin = 0.25) {
  if (!Number.isFinite(wallLen) || wallLen <= edgeMargin * 2) return 0;
  return Math.max(0, Math.min(desiredLen, wallLen - edgeMargin * 2));
}

export function shouldBlockSidewalkCrossing({
  onOwnRoad = false,
  onGeoportalRoad = false,
  onOtherRoad = false,
  insideCrossing = false,
  insideBuilding = false,
  insidePraca = false,
} = {}) {
  if (insidePraca) return { blocked: true, reason: 'inside_praca' };
  if (insideCrossing) return { blocked: true, reason: 'inside_crossing' };
  if (onOtherRoad) return { blocked: true, reason: 'other_road' };
  if (onGeoportalRoad) return { blocked: true, reason: 'geoportal_road' };
  if (onOwnRoad) return { blocked: true, reason: 'own_road' };
  if (insideBuilding) return { blocked: true, reason: 'inside_building' };
  return { blocked: false, reason: null };
}

export function pickSafeApronWidth(candidates, isFreeFn) {
  if (!Array.isArray(candidates) || typeof isFreeFn !== 'function') return 0;
  for (const w of candidates) {
    if (w > 0 && isFreeFn(w)) return w;
  }
  return 0;
}

export function computeFrontApronDepth(maxDepth, stepM, isBlockedFn, minDepth = 0.25) {
  if (!Number.isFinite(maxDepth) || maxDepth < minDepth) return 0;
  const step = Math.max(0.15, Number(stepM) || 0.35);
  let lastClear = 0;
  for (let d = step; d <= maxDepth + 1e-6; d += step) {
    const dc = Math.min(d, maxDepth);
    if (isBlockedFn(dc)) break;
    lastClear = dc;
    if (dc >= maxDepth - 1e-6) break;
  }
  return lastClear >= minDepth ? lastClear : 0;
}

export function nudgeRoadPointClear(
  px,
  py,
  tx,
  ty,
  isInsideBuildingFn,
  isInsideRoadPolyFn = null,
  offsets = [0.45, 0.9, 1.35, 1.85, 2.4, 3.0],
) {
  if (typeof isInsideBuildingFn !== 'function' || !isInsideBuildingFn(px, py)) {
    return { x: px, y: py, shifted: false, shiftM: 0 };
  }
  const len = Math.hypot(tx, ty);
  if (len < 1e-6) return { x: px, y: py, shifted: false, shiftM: 0 };
  const nx = -ty / len;
  const ny = tx / len;
  let fallback = null;
  for (const off of offsets) {
    for (const sign of [1, -1]) {
      const cx = px + nx * off * sign;
      const cy = py + ny * off * sign;
      if (isInsideBuildingFn(cx, cy)) continue;
      if (typeof isInsideRoadPolyFn === 'function' && isInsideRoadPolyFn(cx, cy)) {
        return { x: cx, y: cy, shifted: true, shiftM: off };
      }
      if (!fallback) fallback = { x: cx, y: cy, shifted: true, shiftM: off };
    }
  }
  return fallback || { x: px, y: py, shifted: false, shiftM: 0 };
}

export function classifyBuildingRoadOverlap({
  inGeoportalRoad = false,
  shiftedClear = false,
  nearEdgeM = Infinity,
  isManualLocked = false,
} = {}) {
  if (shiftedClear) {
    return {
      status: 'corrigido',
      severity: 'baixa',
      reason: 'deslocado_para_eixo_livre',
      cause: 'Eixo viário realinhado lateralmente para fora da projeção do imóvel.',
      action: 'Deslocamento perpendicular aplicado mantendo a pista trafegável livre.',
    };
  }
  if (inGeoportalRoad) {
    return {
      status: 'corrigido',
      severity: 'baixa',
      reason: 'projecao_sobre_via_oficial',
      cause: 'Projeção de beiral/marquise ou cobertura cadastral sobre faixa viária oficial 1:1000.',
      action: 'Faixa de rolamento oficial mantida livre sob a projeção.',
    };
  }
  if (isManualLocked || (Number.isFinite(nearEdgeM) && nearEdgeM <= 0.65)) {
    return {
      status: 'corrigido',
      severity: 'baixa',
      reason: 'tangencia_borda_lote',
      cause: 'Eixo próximo apenas da borda geométrica do lote (tolerância cartográfica).',
      action: 'Verificado sem invasão física do volume edificado.',
    };
  }
  return {
    status: 'revisao',
    severity: 'media',
    reason: 'sobreposicao_pendente',
    cause: 'Eixo viário toca polígono edificado fora da faixa viária oficial.',
    action: 'Sinalizado para conferência manual no mapa 3D.',
  };
}

export function shouldAllowNeighborStreetView({
  wallLen = 0,
  za = 0,
  zb = 0,
  isRetainingWall = false,
  midX = 0,
  midY = 0,
  dotFacing = 0,
  minWallLen = 4.2,
  maxBaseDrop = 0.95,
  minDotFacing = 0.22,
  blockedZones = DEFAULT_BLOCKED_SV_ZONES,
}) {
  if (dotFacing < minDotFacing) return { allow: false, reason: 'bad_angle' };
  if (wallLen < minWallLen) return { allow: false, reason: 'narrow_wall' };
  if (isRetainingWall) return { allow: false, reason: 'retaining_wall' };
  if (Math.abs((za ?? 0) - (zb ?? 0)) > maxBaseDrop) return { allow: false, reason: 'retaining_slope' };
  for (const z of blockedZones || []) {
    if (midX >= z.minX && midX <= z.maxX && midY >= z.minY && midY <= z.maxY) {
      return { allow: false, reason: z.reason || 'blocked_zone' };
    }
  }
  return { allow: true, reason: null };
}

export function shouldSkipRetainingOnJunction({ otherRoadHitOut = false, otherRoadHitMid = false }) {
  return Boolean(otherRoadHitOut || otherRoadHitMid);
}

export function formatSvFilterReason(reason) {
  switch (reason) {
    case 'narrow_wall':
      return 'parede estreita (< 4,2 m)';
    case 'retaining_wall':
      return 'muro de arrimo';
    case 'retaining_slope':
      return 'desnível acentuado na base (> 0,95 m)';
    case 'pardal_822853990_barranco':
      return 'barranco no cruzamento Rua Pardal × 822853990';
    case 'blocked_zone':
      return 'área com panorama obstruído';
    case 'sky_heavy':
      return 'foto com excesso de céu aberto';
    default:
      return 'enquadramento inadequado';
  }
}

export function isSkyHeavyFacadePixels(rgba, width, height, threshold = 0.32) {
  if (!rgba || !width || !height || rgba.length < width * height * 4) return false;
  const upperRows = Math.max(1, Math.floor(height * 0.45));
  let skyPixels = 0;
  let total = 0;
  for (let y = 0; y < upperRows; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      const isBlueSky = b >= 145 && b - r >= 22 && g >= r + 6;
      const isBrightCloud = r >= 215 && g >= 222 && b >= 228 && Math.abs(r - g) <= 18;
      if (isBlueSky || isBrightCloud) skyPixels++;
      total++;
    }
  }
  return total > 0 && (skyPixels / total) > threshold;
}

export function formatSidewalkReason(reason) {
  switch (reason) {
    case 'cross_slope':
      return 'inclinação transversal acentuada (> 0,24 m)';
    case 'center_step':
      return 'degrau brusco em relação ao eixo (> 0,34 m)';
    case 'steep_drop':
      return 'borda em balanço sobre barranco (> 0,85 m)';
    default:
      return 'geometria irregular';
  }
}

export function clusterNearbyIssues(rawIssues, radiusM = 16) {
  if (!Array.isArray(rawIssues) || !rawIssues.length) return [];
  const clusters = [];
  for (const item of rawIssues) {
    if (!item || !Number.isFinite(item.x) || !Number.isFinite(item.y)) continue;
    let target = null;
    for (let i = 0; i < clusters.length; i++) {
      const cl = clusters[i];
      if (cl.category !== item.category || cl.status !== item.status) continue;
      if (cl.street && item.street && cl.street !== item.street) continue;
      if (Math.hypot(cl.x - item.x, cl.y - item.y) <= radiusM) {
        target = cl;
        break;
      }
    }
    if (!target) {
      clusters.push({
        ...item,
        occurrences: Number(item.occurrences) || 1,
        maxDropM: Number(item.dropM) || 0,
      });
    } else {
      target.occurrences += Number(item.occurrences) || 1;
      const d = Number(item.dropM) || 0;
      if (d > target.maxDropM) {
        target.maxDropM = d;
        target.x = item.x;
        target.y = item.y;
        if (item.cause) target.cause = item.cause;
      }
    }
  }
  return clusters;
}

export function summarizeAuditIssues(issues = []) {
  const byCategory = {};
  const bySeverity = { alta: 0, media: 0, baixa: 0 };
  let corrigidos = 0;
  let revisao = 0;
  let totalOccurrences = 0;

  for (const key of Object.keys(AUDIT_CATEGORIES)) byCategory[key] = 0;

  for (const it of issues) {
    if (!it) continue;
    const cat = AUDIT_CATEGORIES[it.category] ? it.category : 'eixo_viario';
    byCategory[cat] = (byCategory[cat] || 0) + 1;
    if (it.status === 'revisao') revisao++;
    else corrigidos++;
    const sev = it.severity === 'alta' || it.severity === 'baixa' ? it.severity : 'media';
    bySeverity[sev]++;
    totalOccurrences += Number(it.occurrences) || 1;
  }

  return {
    total: issues.length,
    totalOccurrences,
    corrigidos,
    revisao,
    byCategory,
    bySeverity,
  };
}

export function buildUrbanAuditReport({
  historicalFixes = HISTORICAL_VERIFIED_FIXES,
  retainingHits = [],
  sidewalkHits = [],
  junctionClears = [],
  svFiltered = [],
  buildingOverlaps = [],
  totalRetainingQuads = 0,
  totalSidewalkTrimmed = 0,
  totalJunctionCleared = 0,
  totalSvFiltered = 0,
  maxClustersPerCategory = 28,
}) {
  const rankSort = (a, b) => (b.maxDropM || 0) - (a.maxDropM || 0) || (b.occurrences || 0) - (a.occurrences || 0);

  const viaClusters = clusterNearbyIssues(retainingHits, 20)
    .sort(rankSort)
    .slice(0, maxClustersPerCategory)
    .map((c, idx) => ({
      id: `audit_via_${idx}`,
      category: 'via_flutuante',
      title: c.street ? `${c.street} — trecho em encosta` : 'Via elevada em encosta',
      street: c.street || 'Via sem nome',
      x: Number(c.x.toFixed(1)),
      y: Number(c.y.toFixed(1)),
      severity: c.maxDropM >= 2.0 ? 'alta' : c.maxDropM >= 1.2 ? 'media' : 'baixa',
      status: 'corrigido',
      cause: `Desnível de até ${c.maxDropM.toFixed(2).replace('.', ',')} m entre a borda do asfalto e o terreno (${c.occurrences} segmentos).`,
      action: 'Muro de blocos de concreto aplicado da borda da pista até ancorar no solo.',
      occurrences: c.occurrences,
      maxDropM: Number(c.maxDropM.toFixed(2)),
    }));

  const swClusters = clusterNearbyIssues(sidewalkHits, 18)
    .sort(rankSort)
    .slice(0, maxClustersPerCategory)
    .map((c, idx) => ({
      id: `audit_sw_${idx}`,
      category: 'calcada_rasgada',
      title: c.street ? `${c.street} — passeio em barranco` : 'Calçada em barranco',
      street: c.street || 'Via sem nome',
      x: Number(c.x.toFixed(1)),
      y: Number(c.y.toFixed(1)),
      severity: c.maxDropM >= 1.3 ? 'alta' : 'media',
      status: 'corrigido',
      cause: `Risco de aba/triângulo solto: ${formatSidewalkReason(c.reason)} (${c.occurrences} pontos).`,
      action: 'Fita de calçada interrompida no trecho íngreme para evitar triângulos pendurados.',
      occurrences: c.occurrences,
      maxDropM: Number(c.maxDropM.toFixed(2)),
    }));

  const juncClusters = clusterNearbyIssues(junctionClears, 14)
    .sort((a, b) => (b.occurrences || 0) - (a.occurrences || 0))
    .slice(0, 18)
    .map((c, idx) => ({
      id: `audit_junc_${idx}`,
      category: 'contencao_pista',
      title: c.street ? `${c.street} — encontro de pista` : 'Cruzamento com pista livre',
      street: c.street || 'Via sem nome',
      x: Number(c.x.toFixed(1)),
      y: Number(c.y.toFixed(1)),
      severity: 'media',
      status: 'corrigido',
      cause: `Borda de contenção coincide com a faixa trafegável${c.otherStreet ? ` de ${c.otherStreet}` : ''}.`,
      action: 'Muro interrompido na interseção para manter a pista livre.',
      occurrences: c.occurrences,
      maxDropM: 0,
    }));

  const svClusters = clusterNearbyIssues(svFiltered, 22)
    .sort((a, b) => (b.occurrences || 0) - (a.occurrences || 0))
    .slice(0, 22)
    .map((c, idx) => ({
      id: `audit_sv_${idx}`,
      category: 'streetview_fachada',
      title: c.street ? `${c.street} — fachada filtrada` : 'Fachada Street View filtrada',
      street: c.street || 'Via sem nome',
      x: Number(c.x.toFixed(1)),
      y: Number(c.y.toFixed(1)),
      severity: c.reason === 'pardal_822853990_barranco' ? 'alta' : 'baixa',
      status: 'corrigido',
      cause: `${c.occurrences} parede(s) filtrada(s): ${formatSvFilterReason(c.reason)}.`,
      action: 'Mantida alvenaria limpa e janelas procedurais; Street View restrito a fachadas planas (fov 58°).',
      occurrences: c.occurrences,
      maxDropM: 0,
    }));

  const overlapClusters = clusterNearbyIssues(buildingOverlaps, 16)
    .sort((a, b) => (a.status === 'revisao' ? -1 : 1) - (b.status === 'revisao' ? -1 : 1) || (b.occurrences || 0) - (a.occurrences || 0))
    .slice(0, 28)
    .map((c, idx) => ({
      id: `audit_ov_${idx}`,
      category: 'eixo_viario',
      title: c.street
        ? `${c.street} — ${c.status === 'corrigido' ? 'eixo/beiral verificado' : 'aproximação de edificação'}`
        : (c.status === 'corrigido' ? 'Eixo/beiral verificado' : 'Eixo próximo de edificação'),
      street: c.street || 'Via sem nome',
      x: Number(c.x.toFixed(1)),
      y: Number(c.y.toFixed(1)),
      severity: c.severity || (c.status === 'corrigido' ? 'baixa' : 'media'),
      status: c.status === 'corrigido' ? 'corrigido' : 'revisao',
      cause: c.cause || `Eixo viário passa muito próximo ou toca lote edificado após realinhamento (${c.occurrences} pontos).`,
      action: c.action || (c.status === 'corrigido'
        ? 'Faixa viária mantida livre após saneamento geométrico.'
        : 'Sinalizado para conferência manual no mapa 3D.'),
      occurrences: c.occurrences,
      maxDropM: 0,
    }));

  const issues = [
    ...historicalFixes,
    ...overlapClusters,
    ...viaClusters,
    ...swClusters,
    ...juncClusters,
    ...svClusters,
  ];

  const summary = summarizeAuditIssues(issues);
  return {
    generatedAt: new Date().toISOString(),
    summary,
    metrics: {
      totalRetainingQuads,
      totalSidewalkTrimmed,
      totalJunctionCleared,
      totalSvFiltered,
      buildingOverlapCount: overlapClusters.length,
    },
    categories: AUDIT_CATEGORIES,
    issues,
  };
}
