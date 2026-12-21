// Pure spatial alignment helpers for snapping shifted OSM road centerlines
// onto official Geoportal 1:1000 ST_SISTEMA_VIARIO polygon corridors without
// breaking road junctions or creating kinks.

export function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function distPointToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function isInsideAnyPoly(x, y, polys, pad = 0) {
  for (let i = 0; i < polys.length; i++) {
    const p = polys[i];
    if (x < p.minX - pad || x > p.maxX + pad || y < p.minY - pad || y > p.maxY + pad) continue;
    if (pointInRing(x, y, p.ring)) return true;
  }
  return false;
}

export function subdivideLongSegments(pts, maxSegLen = 10) {
  if (!Array.isArray(pts) || pts.length < 2) return pts ? pts.slice() : [];
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(len / maxSegLen));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/**
 * Given a point (px, py) and unit perpendicular normal (nx, ny), scan the
 * Geoportal road polygons to find the center of the nearest road cross-section.
 * Returns { shift, spanWidth } or null when no valid corridor is found.
 */
export function findViarioCenterShift(px, py, nx, ny, viarioPolys, opts = {}) {
  const maxScan = opts.maxScan ?? 5.5;
  const step = opts.step ?? 0.25;
  const minWidth = opts.minWidth ?? 2.2;
  const maxWidth = opts.maxWidth ?? 9.5;

  const hits = [];
  for (let s = -maxScan; s <= maxScan + 1e-6; s += step) {
    if (isInsideAnyPoly(px + nx * s, py + ny * s, viarioPolys, 0)) {
      hits.push(s);
    }
  }
  if (!hits.length) return null;

  // Group contiguous runs along the perpendicular scanline
  const runs = [];
  let start = hits[0];
  let prev = hits[0];
  for (let i = 1; i < hits.length; i++) {
    if (hits[i] - prev <= step * 1.35) {
      prev = hits[i];
    } else {
      runs.push([start, prev]);
      start = hits[i];
      prev = hits[i];
    }
  }
  runs.push([start, prev]);

  // Pick the valid run closest to s = 0
  let best = null;
  let bestAbs = Infinity;
  for (const [r0, r1] of runs) {
    const span = r1 - r0 + step;
    if (span < minWidth || span > maxWidth) continue;
    const center = 0.5 * (r0 + r1);
    const absC = Math.abs(center);
    if (absC < bestAbs) {
      bestAbs = absC;
      best = { shift: center, spanWidth: span };
    }
  }
  return best;
}

/**
 * Align interior vertices of an OSM polyline toward the official Geoportal
 * ST_SISTEMA_VIARIO polygon centerline while keeping endpoints & junction
 * vertices locked so road topology remains airtight.
 */
export function alignRoadToViario(poly, viarioPolys, bldgPolys, opts = {}) {
  if (!Array.isArray(poly) || poly.length < 2 || !viarioPolys?.length) return poly;
  const maxShift = opts.maxShift ?? 4.8;
  const minTrigger = opts.minTrigger ?? 0.45;
  const isLockedFn = opts.isLockedFn || null;
  const maxSegLen = opts.maxSegLen ?? 10.0;

  // Subdivide long segments first so curved corridors don't cut chords through buildings
  const dense = subdivideLongSegments(poly, maxSegLen);
  const n = dense.length;
  if (n < 3) return poly;

  const shifts = new Float64Array(n);
  const normals = new Array(n);
  const locked = new Uint8Array(n);
  locked[0] = 1;
  locked[n - 1] = 1;

  for (let i = 1; i < n - 1; i++) {
    const p = dense[i];
    if (isLockedFn && isLockedFn(p[0], p[1], i, dense)) {
      locked[i] = 1;
      continue;
    }
    const prev = dense[i - 1];
    const next = dense[i + 1];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) continue;
    const nx = -dy / len;
    const ny = dx / len;
    normals[i] = [nx, ny];

    const res = findViarioCenterShift(p[0], p[1], nx, ny, viarioPolys, {
      maxScan: maxShift + 1.0,
      step: 0.25,
    });
    if (!res) continue;

    const clamped = Math.max(-maxShift, Math.min(maxShift, res.shift));
    const tx = p[0] + nx * clamped;
    const ty = p[1] + ny * clamped;
    const origInBldg = bldgPolys?.length ? isInsideAnyPoly(p[0], p[1], bldgPolys, 0) : false;
    const targetInBldg = bldgPolys?.length ? isInsideAnyPoly(tx, ty, bldgPolys, 0) : false;
    const origInViario = isInsideAnyPoly(p[0], p[1], viarioPolys, 0);

    // Only accept nudge if it avoids moving into a building AND either fixes an overlap/offset or meets minTrigger
    if (targetInBldg && !origInBldg) continue;
    if (origInBldg && !targetInBldg) {
      shifts[i] = clamped;
    } else if (!origInViario || Math.abs(clamped) >= minTrigger) {
      shifts[i] = clamped;
    }
  }

  // Smooth shift profile across neighboring unlocked vertices to prevent kinks
  const smooth = new Float64Array(shifts);
  for (let pass = 0; pass < 2; pass++) {
    const tmp = new Float64Array(smooth);
    for (let i = 1; i < n - 1; i++) {
      if (locked[i] || !normals[i]) {
        tmp[i] = 0;
        continue;
      }
      tmp[i] = smooth[i - 1] * 0.25 + smooth[i] * 0.5 + smooth[i + 1] * 0.25;
    }
    smooth.set(tmp);
  }

  let moved = 0;
  const out = dense.map((p, i) => {
    if (locked[i] || !normals[i]) return p;
    const s = smooth[i];
    if (Math.abs(s) < 0.08) return p;
    const tx = p[0] + normals[i][0] * s;
    const ty = p[1] + normals[i][1] * s;
    // Final safety check: never push an unblocked vertex into a building
    if (bldgPolys?.length && !isInsideAnyPoly(p[0], p[1], bldgPolys, 0) && isInsideAnyPoly(tx, ty, bldgPolys, 0)) {
      return p;
    }
    moved++;
    return [tx, ty];
  });

  // Preserve original compact array if nothing meaningful moved
  return moved > 0 ? out : poly;
}

/**
 * Count how many road sample points fall inside building polygons.
 */
export function countRoadBuildingHits(pts, bldgPolys, sampleStep = 2.0) {
  let hits = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(len / sampleStep));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = a[0] + (b[0] - a[0]) * t;
      const py = a[1] + (b[1] - a[1]) * t;
      if (isInsideAnyPoly(px, py, bldgPolys, 0)) hits++;
    }
  }
  return hits;
}

export function buildSpatialPolyIndex(polys) {
  return polys.map((ring) => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of ring) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { ring, minX, maxX, minY, maxY };
  });
}

/**
 * Build a fast vertex-lock helper identifying endpoints / segments shared
 * with any other OSM road way so realignments never disconnect intersections.
 */
export function buildRoadJunctionLockFn(allWayPolys, currentWayId, tol = 0.85) {
  const segs = [];
  for (const w of allWayPolys) {
    if (w.id === currentWayId || !w.pts || w.pts.length < 2) continue;
    for (let i = 0; i < w.pts.length - 1; i++) {
      const a = w.pts[i];
      const b = w.pts[i + 1];
      segs.push({
        ax: a[0],
        ay: a[1],
        bx: b[0],
        by: b[1],
        minX: Math.min(a[0], b[0]) - tol,
        maxX: Math.max(a[0], b[0]) + tol,
        minY: Math.min(a[1], b[1]) - tol,
        maxY: Math.max(a[1], b[1]) + tol,
      });
    }
  }
  return (x, y) => {
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (x < s.minX || x > s.maxX || y < s.minY || y > s.maxY) continue;
      if (distPointToSeg(x, y, s.ax, s.ay, s.bx, s.by) <= tol) return true;
    }
    return false;
  };
}

/**
 * Format Geoportal `edgv_1000_trecho_arruamento_linha` LAYER codes into
 * friendly Portuguese labels.
 */
export function formatArruamentoLayer(layer) {
  switch (String(layer || '').trim()) {
    case 'GE_VIA_PAVIMENTADA_COM_MEIO_FIO':
      return { label: 'Via pavimentada c/ meio-fio', pavimentado: true, meioFio: true, beco: false };
    case 'GE_VIA_PAVIMENTADA_SEM_MEIO_FIO':
      return { label: 'Via pavimentada s/ meio-fio', pavimentado: true, meioFio: false, beco: false };
    case 'GE_VIA_NAO_PAVIMENTADA_COM_MEIO_FIO':
      return { label: 'Via não pavimentada c/ meio-fio', pavimentado: false, meioFio: true, beco: false };
    case 'GE_VIA_NAO_PAVIMENTADA_SEM_MEIO_FIO':
      return { label: 'Via não pavimentada s/ meio-fio', pavimentado: false, meioFio: false, beco: false };
    case 'GE_BECO':
      return { label: 'Beco / Viela 1:1000', pavimentado: null, meioFio: false, beco: true };
    default:
      return null;
  }
}
