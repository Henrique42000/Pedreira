// Pure, testable helpers for:
// 1. Protected Travessa Pardal #39 showcase zone (keeps user's reference house clean)
// 2. Road clearance sanitization for poles, walls, and sidewalk triangles
// 3. Segmented precast beveled concrete curbstone block (meio-fio em blocos) generation
// 4. Official street & house-number catalog normalization and grouping

export const REF_HOUSE_LOCAL_BOX = {
  minX: -214.0,
  maxX: -195.6,
  minY: 187.2,
  maxY: 202.0,
};

// Rotated footprint approximating Travessa Pardal, 39 (EX=0.930, EY=0.368)
export const REF_HOUSE_PROTECTED_POLY = [
  [-211.6, 196.4],
  [-203.0, 199.8],
  [-196.2, 201.9],
  [-194.2, 195.0],
  [-200.4, 190.2],
  [-212.8, 187.8],
];

export function pointInPoly(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function distPointToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-12) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function isPointInProtectedRefZone(x, y, margin = 1.6) {
  if (
    x < REF_HOUSE_LOCAL_BOX.minX - margin ||
    x > REF_HOUSE_LOCAL_BOX.maxX + margin ||
    y < REF_HOUSE_LOCAL_BOX.minY - margin ||
    y > REF_HOUSE_LOCAL_BOX.maxY + margin
  ) {
    return false;
  }
  if (pointInPoly(x, y, REF_HOUSE_PROTECTED_POLY)) return true;
  if (margin <= 0) return false;
  for (let i = 0; i < REF_HOUSE_PROTECTED_POLY.length; i++) {
    const a = REF_HOUSE_PROTECTED_POLY[i];
    const b = REF_HOUSE_PROTECTED_POLY[(i + 1) % REF_HOUSE_PROTECTED_POLY.length];
    if (distPointToSeg(x, y, a[0], a[1], b[0], b[1]) <= margin) return true;
  }
  return false;
}

/**
 * Ensures a utility pole never stands in the middle of a roadway or inside the protected showcase lot.
 * Returns { x, y, moved, distMoved } or null if the pole cannot be safely snapped outside asphalt.
 */
export function sanitizePolePosition(px, py, isOnRoadFn, options = {}) {
  const maxSnapM = options.maxSnapM ?? 5.5;
  const stepM = options.stepM ?? 0.65;
  const angles = options.angles ?? 16;
  const isProtectedFn = options.isProtectedFn || null;
  const isBlockedFn = options.isBlockedFn || null;

  if (isProtectedFn && isProtectedFn(px, py)) return null;

  const onRoad = Boolean(isOnRoadFn && isOnRoadFn(px, py));
  if (!onRoad) {
    return { x: px, y: py, moved: false, distMoved: 0 };
  }

  for (let r = stepM; r <= maxSnapM + 1e-6; r += stepM) {
    let best = null;
    for (let k = 0; k < angles; k++) {
      const ang = (k / angles) * Math.PI * 2;
      const cx = px + Math.cos(ang) * r;
      const cy = py + Math.sin(ang) * r;
      if (isOnRoadFn(cx, cy)) continue;
      if (isProtectedFn && isProtectedFn(cx, cy)) continue;
      if (isBlockedFn && isBlockedFn(cx, cy)) continue;
      // Add a tiny curb clearance buffer (0.35m further out) if still safe
      const ox = cx + Math.cos(ang) * 0.35;
      const oy = cy + Math.sin(ang) * 0.35;
      const safeOut =
        !isOnRoadFn(ox, oy) &&
        !(isProtectedFn && isProtectedFn(ox, oy)) &&
        !(isBlockedFn && isBlockedFn(ox, oy));
      const tx = safeOut ? ox : cx;
      const ty = safeOut ? oy : cy;
      best = { x: tx, y: ty, moved: true, distMoved: Math.hypot(tx - px, ty - py) };
      break;
    }
    if (best) return best;
  }

  return null;
}

/**
 * Splits a wall polyline into contiguous runs, dropping any sub-segment that overlaps
 * a roadway or protected showcase lot (e.g., Travessa Pardal #39).
 */
export function filterNonRoadWallSegments(pts, isOnRoadFn, isProtectedFn = null, sampleStepM = 1.4) {
  if (!Array.isArray(pts) || pts.length < 2) return [];
  const isBadPt = (x, y) => Boolean((isOnRoadFn && isOnRoadFn(x, y)) || (isProtectedFn && isProtectedFn(x, y)));

  const runs = [];
  let current = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (segLen < 0.08) continue;
    const steps = Math.max(2, Math.ceil(segLen / sampleStepM));
    let segBlocked = false;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const sx = a[0] + (b[0] - a[0]) * t;
      const sy = a[1] + (b[1] - a[1]) * t;
      if (isBadPt(sx, sy)) {
        segBlocked = true;
        break;
      }
    }
    if (segBlocked) {
      if (current.length >= 2) runs.push(current);
      current = [];
    } else {
      if (!current.length) current.push(a);
      current.push(b);
    }
  }
  if (current.length >= 2) runs.push(current);
  return runs;
}

/**
 * Generates discrete precast beveled concrete curbstone blocks (guias de concreto) along a run
 * of curb edge stations: [{ x, y, ox, oy, zRoad, ch }].
 * Each block keeps tangent alignment and longitudinal hillside slope pitch with expansion gaps.
 */
export function generateCurbBlocksFromRun(stations, opts = {}) {
  if (!Array.isArray(stations) || stations.length < 2) return [];
  const blockLen = opts.blockLengthM ?? 0.94;
  const gapLen = opts.gapM ?? 0.06;
  const pitch = blockLen + gapLen;
  const minRemainLen = opts.minBlockLen ?? 0.45;
  const curbWidth = opts.widthM ?? 0.16;
  const sampleRoadZ = opts.sampleRoadZ || null;
  const curbHeightAt = opts.curbHeightAt || null;
  const shouldEmitAt = opts.shouldEmitAt || null;

  // Build cumulative arc length table
  const cum = new Float64Array(stations.length);
  for (let i = 1; i < stations.length; i++) {
    cum[i] = cum[i - 1] + Math.hypot(stations[i].x - stations[i - 1].x, stations[i].y - stations[i - 1].y);
  }
  const totalLen = cum[stations.length - 1];
  if (totalLen < minRemainLen) return [];

  const sampleAt = (s) => {
    const clamped = Math.max(0, Math.min(totalLen, s));
    let lo = 0;
    let hi = stations.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= clamped) lo = mid;
      else hi = mid;
    }
    const segLen = Math.max(1e-6, cum[hi] - cum[lo]);
    const t = (clamped - cum[lo]) / segLen;
    const a = stations[lo];
    const b = stations[hi];
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    let ox = a.ox + (b.ox - a.ox) * t;
    let oy = a.oy + (b.oy - a.oy) * t;
    const ol = Math.hypot(ox, oy) || 1;
    ox /= ol;
    oy /= ol;
    const zRoad = sampleRoadZ
      ? sampleRoadZ(x, y)
      : (a.zRoad ?? 0) + ((b.zRoad ?? 0) - (a.zRoad ?? 0)) * t;
    return { x, y, ox, oy, zRoad };
  };

  const blocks = [];
  let cursor = 0.02;
  while (cursor + minRemainLen <= totalLen) {
    const remain = totalLen - cursor;
    const len = remain < blockLen ? remain - 0.02 : blockLen;
    if (len < minRemainLen) break;

    const pStart = sampleAt(cursor);
    const pMid = sampleAt(cursor + len * 0.5);
    const pEnd = sampleAt(cursor + len);

    if (shouldEmitAt && !shouldEmitAt(pMid.x, pMid.y)) {
      cursor += pitch;
      continue;
    }

    const dx = pEnd.x - pStart.x;
    const dy = pEnd.y - pStart.y;
    const horiz = Math.hypot(dx, dy);
    if (horiz < 0.25) {
      cursor += pitch;
      continue;
    }
    const dz = pEnd.zRoad - pStart.zRoad;
    const yaw = Math.atan2(dy, dx);
    // Right-handed slope angle around local Y so X-axis tilts from pStart to pEnd
    const slopeTilt = -Math.atan2(dz, horiz);
    const ch = curbHeightAt ? curbHeightAt(pMid.x, pMid.y) : 0.145;
    // Center block slightly behind curb edge so front beveled face aligns cleanly with the gutter line
    const offsetOut = curbWidth * 0.42;
    blocks.push({
      x: pMid.x + pMid.ox * offsetOut,
      y: pMid.y + pMid.oy * offsetOut,
      ox: pMid.ox,
      oy: pMid.oy,
      zBase: pMid.zRoad,
      height: ch,
      length: len,
      width: curbWidth,
      yaw,
      slopeTilt,
      isDriveway: ch < 0.09,
    });

    cursor += pitch;
  }

  return blocks;
}

const SMALL_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

/**
 * Normalizes messy municipal street names (e.g. "R. SABIA", "TV. PARDAL", "BEC DO PARDAL")
 * into consistent Portuguese display names while preserving accents when present.
 */
const STREET_CANONICAL_ALIASES = new Map([
  ['RUA PERIQUITO', 'Rua Periquito'],
  ['RUA TICO TICO', 'Rua Tico-Tico'],
  ['RUA DAS GAIVOTAS', 'Rua das Gaivotas'],
  ['BEIJA FLOR 2', 'Rua Beija-Flor II'],
  ['PASSARO VERDE DOIS', 'Rua Pássaro Verde II'],
  ['RODOVIA MG 462', 'Rodovia MG-462'],
  ['RODOVIA MG 120', 'Rodovia MG-120'],
]);

export function normalizeStreetName(tipoLog, nomeLog, titulo = '') {
  const rawNome = String(nomeLog || '').trim().replace(/\s+/g, ' ');
  const rawTipo = String(tipoLog || '').trim().replace(/\./g, '').toUpperCase();
  const rawTitulo = String(titulo || '').trim();

  if (!rawNome || /^(NAO LOCALIZADO|NÃO LOCALIZADO|S\/?D|SEM DENOMINA[CÇ][AÃ]O)$/i.test(rawNome)) {
    return 'Sem Denominação Oficial';
  }

  const combinedKey = streetMatchKey([rawTipo, rawTitulo, rawNome].filter(Boolean).join(' '));
  if (STREET_CANONICAL_ALIASES.has(combinedKey)) {
    return STREET_CANONICAL_ALIASES.get(combinedKey);
  }
  const nomeOnlyKey = streetMatchKey(rawNome);
  if (!rawTipo && !rawTitulo && STREET_CANONICAL_ALIASES.has(nomeOnlyKey)) {
    return STREET_CANONICAL_ALIASES.get(nomeOnlyKey);
  }

  // Strip duplicate leading type inside nomeLog if present
  let tipo = '';
  if (rawTipo === 'R' || rawTipo === 'RUA') tipo = 'Rua';
  else if (rawTipo === 'TV' || rawTipo === 'TRAV' || rawTipo === 'TRAVESSA') tipo = 'Travessa';
  else if (rawTipo === 'AV' || rawTipo === 'AVENIDA') tipo = 'Avenida';
  else if (rawTipo === 'BEC' || rawTipo === 'BECO') tipo = 'Beco';
  else if (rawTipo === 'PC' || rawTipo === 'PCA' || rawTipo === 'PRACA' || rawTipo === 'PRAÇA') tipo = 'Praça';
  else if (rawTipo === 'ROD' || rawTipo === 'RODOVIA') tipo = 'Rodovia';
  else if (rawTipo === 'AL' || rawTipo === 'ALAMEDA') tipo = 'Alameda';
  else if (rawTipo === 'EST' || rawTipo === 'ESTRADA') tipo = 'Estrada';
  else if (rawTipo) tipo = titleCasePt(rawTipo);

  let cleanedName = rawNome.replace(/^BEC\s+/i, '');
  if (/^RUA\s+/i.test(cleanedName)) {
    if (!tipo) tipo = 'Rua';
    cleanedName = cleanedName.replace(/^RUA\s+/i, '');
  } else if (/^TRAVESSA\s+/i.test(cleanedName)) {
    if (!tipo) tipo = 'Travessa';
    cleanedName = cleanedName.replace(/^TRAVESSA\s+/i, '');
  } else if (/^AVENIDA\s+/i.test(cleanedName)) {
    if (!tipo) tipo = 'Avenida';
    cleanedName = cleanedName.replace(/^AVENIDA\s+/i, '');
  } else if (/^BECO\s+/i.test(cleanedName)) {
    if (!tipo) tipo = 'Beco';
    cleanedName = cleanedName.replace(/^BECO\s+/i, '');
  }

  if (tipo === 'Rua' && /^SEM DENOMINA/i.test(cleanedName)) {
    return 'Sem Denominação Oficial';
  }

  const parts = [];
  if (tipo) parts.push(tipo);
  if (rawTitulo) parts.push(titleCasePt(rawTitulo));
  parts.push(titleCasePt(cleanedName));
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function titleCasePt(str) {
  return String(str || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w, idx) => {
      if (idx > 0 && SMALL_WORDS.has(w)) return w;
      if (/^mg-?\d+$/i.test(w)) return w.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

export function streetMatchKey(streetName) {
  const key = String(streetName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
  if (key === 'PERIQUITO') return 'RUA PERIQUITO';
  if (key === 'RUA GAIVOTA' || key === 'RUA DAS GAIVOTA') return 'RUA DAS GAIVOTAS';
  if (key === 'TICO TICO') return 'RUA TICO TICO';
  if (key === 'MG 462') return 'RODOVIA MG 462';
  if (key === 'MG C 120') return 'RODOVIA MG 120';
  return key;
}

/**
 * Groups sub-polygons sharing the same official non-S/N house number on a street.
 * Keeps the largest polygon as the primary record and attaches annexes to `anexos`.
 */
export function consolidateSameNumberSubPolygons(items) {
  const grouped = new Map();
  const passthrough = [];
  for (const item of items || []) {
    const num = String(item?.numeroOficial || '').trim().toUpperCase();
    if (!num || num === 'S/N') {
      passthrough.push({ ...item, anexos: [], anexosCount: 0 });
      continue;
    }
    let list = grouped.get(num);
    if (!list) {
      list = [];
      grouped.set(num, list);
    }
    list.push(item);
  }
  const consolidated = [];
  for (const list of grouped.values()) {
    list.sort((a, b) => (Number(b.areaM2) || 0) - (Number(a.areaM2) || 0));
    const primary = list[0];
    const anexos = list.slice(1);
    consolidated.push({
      ...primary,
      anexos,
      anexosCount: anexos.length,
    });
  }
  return [...consolidated, ...passthrough];
}

/**
 * Parses an official municipal house number for natural numeric sorting.
 */
export function parseHouseNumberValue(numStr) {
  const s = String(numStr || '').trim();
  const m = s.match(/^(\d+)/);
  if (!m) return Number.POSITIVE_INFINITY;
  return Number.parseInt(m[1], 10);
}

/**
 * Groups catalog entries by normalized official street name, naturally sorted by house number.
 */
export function groupCatalogByStreet(entries) {
  const byKey = new Map();
  for (const e of entries || []) {
    const label = e.rua || 'Sem Denominação Oficial';
    const key = streetMatchKey(label) || 'SEM DENOMINACAO OFICIAL';
    let grp = byKey.get(key);
    if (!grp) {
      grp = { key, rua: label, items: [], withOfficialNumber: 0, withSidewalk: 0, withCurb: 0 };
      byKey.set(key, grp);
    }
    // Prefer accented display version when encountering duplicates
    if (label.length >= grp.rua.length && /[^\x00-\x7F]/.test(label) && !/[^\x00-\x7F]/.test(grp.rua)) {
      grp.rua = label;
    }
    grp.items.push(e);
    if (e.numeroOficial && e.numeroOficial !== 'S/N') grp.withOfficialNumber++;
    if (e.temCalcadaReal === true) grp.withSidewalk++;
    if (e.temMeioFioReal === true) grp.withCurb++;
  }

  const streets = Array.from(byKey.values());
  for (const s of streets) {
    s.totalSubPolygons = s.items.length;
    const consolidated = consolidateSameNumberSubPolygons(s.items);
    consolidated.sort((a, b) => {
      const na = parseHouseNumberValue(a.numeroOficial);
      const nb = parseHouseNumberValue(b.numeroOficial);
      if (na !== nb) return na - nb;
      const sa = String(a.numeroOficial || '');
      const sb = String(b.numeroOficial || '');
      if (sa !== sb) return sa.localeCompare(sb, 'pt-BR');
      return String(a.id || '').localeCompare(String(b.id || ''));
    });
    s.items = consolidated;
    s.uniqueHouses = consolidated.length;
    s.total = consolidated.length;
  }

  streets.sort((a, b) => {
    // Always keep Travessa Pardal & Rua Periquito right at the top for quick inspection
    const prio = (k) => {
      if (k === 'TRAVESSA PARDAL') return 0;
      if (k === 'RUA PERIQUITO') return 1;
      if (k === 'RUA PARDAL') return 2;
      if (k === 'SEM DENOMINACAO OFICIAL') return 999;
      return 10;
    };
    const pa = prio(a.key);
    const pb = prio(b.key);
    if (pa !== pb) return pa - pb;
    return a.rua.localeCompare(b.rua, 'pt-BR');
  });

  return streets;
}
