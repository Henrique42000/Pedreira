/**
 * Pure geometric helpers for street realism (offline, zero DOM/Three.js deps):
 * - Seeded PRNG (replaces periodic modulo speckling)
 * - 4-segment catenary wire sampling & building-clearance check
 * - Storm drain grate (boca de lobo) & manhole (tampa de bueiro) placement
 * - Accessible corner curb ramp placement flanking crosswalks
 * - Municipal corner street-name sign deduplication & placement
 * - Community trash bin placement beside poles and commercial fronts
 */

export function seededRng(seed = 1337) {
  let s = (Math.floor(seed) >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function hashStringSeed(str) {
  let h = 2166136261;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Sample a smooth parabolic catenary between 3D points a and b.
 * Returns (segments + 1) points [{x, y, z}, ...].
 */
export function sampleCatenarySpan(a, b, sag = 0.45, segments = 4) {
  const n = Math.max(2, Math.floor(segments));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // Parabolic sag peaks at t = 0.5 with value = sag
    const drop = 4 * sag * t * (1 - t);
    pts.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t - drop,
    });
  }
  return pts;
}

/**
 * Returns true if the interior of the overhead wire span (a -> b)
 * stays clear of building footprints according to isInsideBuildingFn(x, y, pad).
 */
export function isCableSpanClearOfBuildings(a, b, isInsideBuildingFn, options = {}) {
  if (typeof isInsideBuildingFn !== 'function') return true;
  const pad = options.pad ?? 0.22;
  const samples = options.samples ?? [0.18, 0.34, 0.5, 0.66, 0.82];
  for (const t of samples) {
    const px = a.x + (b.x - a.x) * t;
    const py = a.y + (b.y - a.y) * t;
    if (isInsideBuildingFn(px, py, pad)) return false;
  }
  return true;
}

/**
 * Compute storm drain grate (boca de lobo) placements along curb blocks.
 * Excludes driveway drops and blocks too close to crosswalk centers.
 */
export function computeStormDrainPlacements(curbBlocks, crosswalkCenters = [], options = {}) {
  const minSpacingM = options.minSpacingM ?? 28.0;
  const crossingClearM = options.crossingClearM ?? 4.5;
  const maxDrains = options.maxDrains ?? 140;
  const out = [];
  const cell = Math.max(8, minSpacingM);
  const grid = new Map();

  const isTooClose = (x, y) => {
    const gx = Math.floor(x / cell);
    const gy = Math.floor(y / cell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = grid.get(`${gx + dx},${gy + dy}`);
        if (!list) continue;
        for (const p of list) {
          if (Math.hypot(x - p.x, y - p.y) < minSpacingM) return true;
        }
      }
    }
    return false;
  };

  for (let i = 0; i < curbBlocks.length; i++) {
    const b = curbBlocks[i];
    if (!b || b.isDriveway || b.length < 0.72) continue;
    // Prefer deterministic spacing along the block stream without modulo stripes
    const hash = Math.imul((i + 1) ^ Math.floor(b.x * 13), 2654435761) >>> 0;
    if ((hash % 17) > 2) continue;

    let nearCross = false;
    for (const c of crosswalkCenters) {
      if (Math.hypot(b.x - c[0], b.y - c[1]) < crossingClearM) {
        nearCross = true;
        break;
      }
    }
    if (nearCross || isTooClose(b.x, b.y)) continue;

    const ox = b.ox ?? -Math.sin(b.yaw);
    const oy = b.oy ?? Math.cos(b.yaw);
    const oLen = Math.hypot(ox, oy) || 1;
    const unx = ox / oLen;
    const uny = oy / oLen;

    // Position the grate in the gutter, just in front of the curb toward the street (-outward)
    const entry = {
      x: b.x - unx * 0.34,
      y: b.y - uny * 0.34,
      z: b.zBase,
      yaw: b.yaw,
      ox: unx,
      oy: uny,
      slopeTilt: Math.max(-0.28, Math.min(0.28, b.slopeTilt || 0)),
    };
    out.push(entry);
    const key = `${Math.floor(b.x / cell)},${Math.floor(b.y / cell)}`;
    let list = grid.get(key);
    if (!list) {
      list = [];
      grid.set(key, list);
    }
    list.push({ x: b.x, y: b.y });
    if (out.length >= maxDrains) break;
  }
  return out;
}

/**
 * Compute asphalt manhole (tampa de bueiro) placements along urban road segments.
 */
export function computeManholePlacements(roads, options = {}) {
  const minSpacingM = options.minSpacingM ?? 42.0;
  const maxCount = options.maxCount ?? 110;
  const out = [];
  const seen = [];

  for (const road of roads || []) {
    if (!road || road.isBR || road.hw === 'service' || road.hw === 'track') continue;
    const pts = road.filteredPts || road.pts;
    if (!pts || pts.length < 2) continue;
    let distAcc = 18;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const segL = Math.hypot(bx - ax, by - ay);
      if (segL < 1) continue;
      const tx = (bx - ax) / segL;
      const ty = (by - ay) / segL;
      const nx = -ty;
      const ny = tx;
      let d = distAcc;
      while (d < segL) {
        // Subtle offset off centerline so manholes sit naturally inside a lane
        const side = ((out.length + i) % 2 === 0 ? 1 : -1) * Math.min(0.95, (road.halfAsph || 2.8) * 0.3);
        const mx = ax + tx * d + nx * side;
        const my = ay + ty * d + ny * side;
        if (!seen.some((p) => Math.hypot(p.x - mx, p.y - my) < minSpacingM)) {
          seen.push({ x: mx, y: my });
          out.push({ x: mx, y: my, yaw: Math.atan2(ty, tx) });
          if (out.length >= maxCount) return out;
        }
        d += minSpacingM * 1.15;
      }
      distAcc = Math.max(8, d - segL);
    }
  }
  return out;
}

/**
 * Compute accessible curb ramp placements on both sides of each crosswalk.
 */
export function computeCornerRampPlacements(crosswalkCenters, curbBlocks, options = {}) {
  const maxDistM = options.maxDistM ?? 6.5;
  const minSepM = options.minSepM ?? 3.2;
  const out = [];
  if (!crosswalkCenters?.length || !curbBlocks?.length) return out;

  // Spatial bucket curb blocks for fast O(1) lookup near crosswalks
  const CELL = 12;
  const buckets = new Map();
  for (const b of curbBlocks) {
    if (!b || b.isDriveway) continue;
    const k = `${Math.floor(b.x / CELL)},${Math.floor(b.y / CELL)}`;
    let list = buckets.get(k);
    if (!list) { list = []; buckets.set(k, list); }
    list.push(b);
  }

  for (const [cx, cy] of crosswalkCenters) {
    const gx = Math.floor(cx / CELL);
    const gy = Math.floor(cy / CELL);
    const candidates = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = buckets.get(`${gx + dx},${gy + dy}`);
        if (!list) continue;
        for (const b of list) {
          const d = Math.hypot(b.x - cx, b.y - cy);
          if (d <= maxDistM) candidates.push({ b, d });
        }
      }
    }
    candidates.sort((a, b) => a.d - b.d);

    let first = null;
    for (const c of candidates) {
      if (!first) {
        first = c.b;
        out.push({
          x: first.x,
          y: first.y,
          z: first.zBase,
          yaw: first.yaw,
          ox: first.ox ?? -Math.sin(first.yaw),
          oy: first.oy ?? Math.cos(first.yaw),
        });
      } else {
        // Pick second ramp on the opposite side of the crosswalk
        const distFromFirst = Math.hypot(c.b.x - first.x, c.b.y - first.y);
        if (distFromFirst >= minSepM) {
          out.push({
            x: c.b.x,
            y: c.b.y,
            z: c.b.zBase,
            yaw: c.b.yaw,
            ox: c.b.ox ?? -Math.sin(c.b.yaw),
            oy: c.b.oy ?? Math.cos(c.b.yaw),
          });
          break;
        }
      }
    }
  }
  return out;
}

/**
 * Compute deduplicated corner street-name sign placements at named intersections.
 */
export function computeStreetSignPlacements(roads, options = {}) {
  const minSpacingM = options.minSpacingM ?? 42.0;
  const maxSigns = options.maxSigns ?? 48;
  const hitDistM = options.hitDistM ?? 6.0;
  const out = [];

  const namedRoads = (roads || []).filter(
    (r) => r && !r.isBR && r.streetName && r.streetName.trim().length >= 4 && r.hw !== 'service' && r.hw !== 'track'
  );

  // Sample endpoints and interior vertices of named roads
  for (let i = 0; i < namedRoads.length; i++) {
    const rA = namedRoads[i];
    const ptsA = rA.filteredPts || rA.pts || [];
    if (ptsA.length < 2) continue;

    for (const endIdx of [0, ptsA.length - 1]) {
      const [vx, vy] = ptsA[endIdx];
      const nextPt = ptsA[endIdx === 0 ? 1 : ptsA.length - 2];
      const ddx = nextPt[0] - vx;
      const ddy = nextPt[1] - vy;
      const len = Math.hypot(ddx, ddy) || 1;
      const tx = ddx / len;
      const ty = ddy / len;

      let matched = null;
      for (let j = 0; j < namedRoads.length; j++) {
        if (i === j) continue;
        const rB = namedRoads[j];
        if (rB.streetName === rA.streetName) continue;
        const ptsB = rB.filteredPts || rB.pts || [];
        for (let k = 0; k < ptsB.length - 1; k++) {
          const [ax, ay] = ptsB[k];
          const [bx, by] = ptsB[k + 1];
          const sx = bx - ax;
          const sy = by - ay;
          const l2 = sx * sx + sy * sy;
          const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((vx - ax) * sx + (vy - ay) * sy) / l2)) : 0;
          const dist = Math.hypot(vx - (ax + t * sx), vy - (ay + t * sy));
          if (dist <= hitDistM) {
            matched = rB;
            break;
          }
        }
        if (matched) break;
      }
      if (!matched) continue;

      const offset = (rA.halfAsph || 2.8) + 0.95;
      const sx = vx + tx * Math.min(4.2, (matched.halfAsph || 2.8) + 1.4) + (-ty) * offset;
      const sy = vy + ty * Math.min(4.2, (matched.halfAsph || 2.8) + 1.4) + tx * offset;

      if (out.some((p) => Math.hypot(p.x - sx, p.y - sy) < minSpacingM)) continue;
      out.push({
        x: sx,
        y: sy,
        primaryName: rA.streetName.trim(),
        crossName: matched.streetName.trim(),
        yaw: Math.atan2(ty, tx),
      });
      if (out.length >= maxSigns) return out;
    }
  }
  return out;
}

/**
 * Compute community trash bin placements anchored near poles / commercial fronts.
 */
export function computeTrashBinPlacements(lampPositions, commercialPts = [], isInsideBuildingFn = null, options = {}) {
  const minSpacingM = options.minSpacingM ?? 32.0;
  const maxBins = options.maxBins ?? 90;
  const out = [];

  for (let i = 0; i < (lampPositions || []).length; i++) {
    const lp = lampPositions[i];
    if (!lp) continue;
    const isNearShop = commercialPts.some(([px, py]) => Math.hypot(px - lp.x, py - lp.y) < 38.0);
    // Keep all near-shop poles plus ~1 in 4 residential poles
    if (!isNearShop && (i % 4 !== 0)) continue;

    const nx = lp.nx || 0;
    const ny = lp.ny || 1;
    const bx = lp.x + nx * 0.62 - ny * 0.55;
    const by = lp.y + ny * 0.62 + nx * 0.55;
    if (typeof isInsideBuildingFn === 'function' && isInsideBuildingFn(bx, by, 0.35)) continue;
    if (out.some((p) => Math.hypot(p.x - bx, p.y - by) < minSpacingM)) continue;

    out.push({
      x: bx,
      y: by,
      z: lp.z ?? 0,
      yaw: Math.atan2(ny, nx),
    });
    if (out.length >= maxBins) break;
  }
  return out;
}
