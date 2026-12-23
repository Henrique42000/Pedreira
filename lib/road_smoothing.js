export function smoothStations(stations, opts = {}) {
  const n = stations?.length || 0;
  if (n === 0) return [];
  if (n === 1) return [{ ...stations[0] }];

  const spikeRadius = opts.spikeRadius ?? 3;
  const spikeThreshold = opts.spikeThreshold ?? 0.30;
  const sigmaM = opts.sigmaM ?? 10.0;
  const passes = opts.passes ?? 6;

  // 1. Rejeição de picos isolados via mediana local
  let zs = stations.map((s) => Number(s.z) || 0);
  const despiked = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const win = [];
    const j0 = Math.max(0, i - spikeRadius);
    const j1 = Math.min(n - 1, i + spikeRadius);
    for (let j = j0; j <= j1; j++) win.push(zs[j]);
    win.sort((a, b) => a - b);
    const med = win[Math.floor(win.length / 2)];
    despiked[i] = Math.abs(zs[i] - med) > spikeThreshold ? med : zs[i];
  }
  zs = Array.from(despiked);

  // 2. Suavização Gaussiana iterativa ponderada pela distância longitudinal d
  const inv2Sig2 = 1.0 / (2.0 * sigmaM * sigmaM);
  const windowMaxDist = sigmaM * 2.6;

  for (let p = 0; p < passes; p++) {
    const next = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const di = stations[i].d;
      let wSum = 0;
      let zSum = 0;

      for (let j = i; j >= 0; j--) {
        const dd = Math.abs(di - stations[j].d);
        if (dd > windowMaxDist) break;
        const w = Math.exp(-(dd * dd) * inv2Sig2);
        wSum += w;
        zSum += w * zs[j];
      }
      for (let j = i + 1; j < n; j++) {
        const dd = Math.abs(stations[j].d - di);
        if (dd > windowMaxDist) break;
        const w = Math.exp(-(dd * dd) * inv2Sig2);
        wSum += w;
        zSum += w * zs[j];
      }
      next[i] = wSum > 0 ? zSum / wSum : zs[i];
    }
    zs = Array.from(next);
  }

  return stations.map((s, idx) => ({ ...s, z: zs[idx] }));
}

export function clampRoadGrade(stations, maxGrade = 0.25, passes = 2) {
  const n = stations?.length || 0;
  if (n < 2) return stations ? stations.map((s) => ({ ...s })) : [];
  const zs = stations.map((s) => Number(s.z) || 0);
  const ds = stations.map((s) => Number(s.d) || 0);
  for (let pass = 0; pass < passes; pass++) {
    // Forward pass
    for (let i = 1; i < n; i++) {
      const span = Math.max(0.01, Math.abs(ds[i] - ds[i - 1]));
      const maxDz = span * maxGrade;
      const diff = zs[i] - zs[i - 1];
      if (diff > maxDz) zs[i] = zs[i - 1] + maxDz;
      else if (diff < -maxDz) zs[i] = zs[i - 1] - maxDz;
    }
    // Backward pass (balances slope symmetrically without pushing error to one end)
    for (let i = n - 2; i >= 0; i--) {
      const span = Math.max(0.01, Math.abs(ds[i + 1] - ds[i]));
      const maxDz = span * maxGrade;
      const diff = zs[i] - zs[i + 1];
      if (diff > maxDz) zs[i] = zs[i + 1] + maxDz;
      else if (diff < -maxDz) zs[i] = zs[i + 1] - maxDz;
    }
  }
  return stations.map((s, idx) => ({ ...s, z: zs[idx] }));
}

function projectPointToSegment2D(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  if (len2 < 1e-8) {
    return { t: 0, qx: ax, qy: ay, dist: Math.hypot(px - ax, py - ay) };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2));
  const qx = ax + abx * t;
  const qy = ay + aby * t;
  return { t, qx, qy, dist: Math.hypot(px - qx, py - qy) };
}

function applyAnchorBlend(stations, anchors, blendSpanM) {
  if (!anchors.length) return;
  for (let i = 0; i < stations.length; i++) {
    let wSum = 0;
    let dSum = 0;
    let maxCurve = 0;
    for (let k = 0; k < anchors.length; k++) {
      const a = anchors[k];
      const span = a.spanM || blendSpanM;
      const dist = Math.abs(stations[i].d - stations[a.idx].d);
      if (dist < span) {
        const u = 1.0 - dist / span;
        const sCurve = u * u * (3 - 2 * u);
        if (sCurve > maxCurve) maxCurve = sCurve;
        const idw = sCurve / (dist * dist + 6.0);
        wSum += idw;
        dSum += idw * a.delta;
      }
    }
    if (wSum > 0) stations[i].z += (dSum / wSum) * maxCurve;
  }
}

export function applyRoadHeightSamples(roadWays, heightSamples, opts = {}) {
  if (!Array.isArray(roadWays) || !roadWays.length || !Array.isArray(heightSamples) || !heightSamples.length) {
    return roadWays;
  }
  const maxDistM = opts.maxDistM ?? 3.8;
  const maxDiffM = opts.maxDiffM ?? 1.8;
  const strength = opts.strength ?? 0.55;
  const cell = Math.max(4, maxDistM * 2);

  const grid = new Map();
  for (const hp of heightSamples) {
    if (!Number.isFinite(hp.x) || !Number.isFinite(hp.y) || !Number.isFinite(hp.z)) continue;
    const k = `${Math.floor(hp.x / cell)}_${Math.floor(hp.y / cell)}`;
    let arr = grid.get(k);
    if (!arr) {
      arr = [];
      grid.set(k, arr);
    }
    arr.push(hp);
  }

  for (const rw of roadWays) {
    const sts = rw.stations;
    if (!sts?.length) continue;
    const nextZ = new Float64Array(sts.length);
    for (let i = 0; i < sts.length; i++) {
      const s = sts[i];
      const cx = Math.floor(s.x / cell);
      const cy = Math.floor(s.y / cell);
      let wSum = 0;
      let zSum = 0;
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          const arr = grid.get(`${gx}_${gy}`);
          if (!arr) continue;
          for (let j = 0; j < arr.length; j++) {
            const hp = arr[j];
            const d = Math.hypot(hp.x - s.x, hp.y - s.y);
            if (d > maxDistM) continue;
            if (Math.abs(hp.z - s.z) > maxDiffM) continue;
            const w = 1.0 / (d * d + 0.35);
            wSum += w;
            zSum += w * hp.z;
          }
        }
      }
      if (wSum > 0) {
        const zGps = zSum / wSum;
        nextZ[i] = s.z * (1 - strength) + zGps * strength;
      } else {
        nextZ[i] = s.z;
      }
    }
    for (let i = 0; i < sts.length; i++) sts[i].z = nextZ[i];
  }
  return roadWays;
}

export function harmonizeRoadNodes(roadWays, snapCellSize = 1.5, blendSpanM = 28.0, opts = {}) {
  if (!Array.isArray(roadWays) || !roadWays.length) return [];

  // 1. Suavizar cada via individualmente antes de harmonizar nós e T-junções
  const smoothed = roadWays.map((rw) => ({
    ...rw,
    stations: smoothStations(rw.stations),
  }));

  // 2. Incorporar suavemente cotas GPS reais de rua (fotos_landrunner) se fornecidas
  if (Array.isArray(opts.heightSamples) && opts.heightSamples.length) {
    applyRoadHeightSamples(smoothed, opts.heightSamples, opts.heightOpts || {});
    for (const rw of smoothed) {
      rw.stations = smoothStations(rw.stations, { spikeThreshold: 0.45, sigmaM: 8.5, passes: 3 });
    }
  }

  const weightFor = (rw) => (rw.halfW >= 5.5 ? 2.6 : rw.halfW >= 3.5 ? 1.4 : 1.0);

  const runNodeAndTJunctionPass = (forceExactEnds = false) => {
    const keyFor = (x, y) => `${Math.floor(x / snapCellSize)}_${Math.floor(y / snapCellSize)}`;
    const nodeBuckets = new Map();
    for (const rw of smoothed) {
      const sts = rw.stations;
      if (!sts.length) continue;
      const stepIdx = Math.max(1, Math.floor(sts.length / 8));
      for (let i = 0; i < sts.length; i++) {
        const isEnd = i === 0 || i === sts.length - 1;
        if (!isEnd && i % stepIdx !== 0) continue;
        const k = keyFor(sts[i].x, sts[i].y);
        let bucket = nodeBuckets.get(k);
        if (!bucket) {
          bucket = [];
          nodeBuckets.set(k, bucket);
        }
        bucket.push({ wayId: rw.wayId, x: sts[i].x, y: sts[i].y, z: sts[i].z, weight: weightFor(rw) });
      }
    }

    const nodeDeltas = smoothed.map(() => []);
    for (let rIdx = 0; rIdx < smoothed.length; rIdx++) {
      const rw = smoothed[rIdx];
      const sts = rw.stations;
      for (let i = 0; i < sts.length; i++) {
        const isEnd = i === 0 || i === sts.length - 1;
        if (forceExactEnds && !isEnd) continue;
        const cx = Math.floor(sts[i].x / snapCellSize);
        const cy = Math.floor(sts[i].y / snapCellSize);
        let wSum = weightFor(rw);
        let wzSum = wSum * sts[i].z;
        let otherCount = 0;
        const tol = forceExactEnds && isEnd ? Math.max(0.85, snapCellSize * 0.75) : snapCellSize * 1.15;
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          for (let gy = cy - 1; gy <= cy + 1; gy++) {
            const items = nodeBuckets.get(`${gx}_${gy}`);
            if (!items) continue;
            for (let j = 0; j < items.length; j++) {
              const it = items[j];
              if (it.wayId === rw.wayId) continue;
              if (Math.hypot(it.x - sts[i].x, it.y - sts[i].y) <= tol) {
                wSum += it.weight;
                wzSum += it.weight * it.z;
                otherCount++;
              }
            }
          }
        }
        if (otherCount > 0) {
          const delta = wzSum / wSum - sts[i].z;
          const spanM = forceExactEnds ? Math.max(18.0, Math.min(55.0, Math.abs(delta) * 7.5)) : blendSpanM;
          nodeDeltas[rIdx].push({ idx: i, delta, spanM });
        }
      }
    }
    for (let rIdx = 0; rIdx < smoothed.length; rIdx++) {
      applyAnchorBlend(smoothed[rIdx].stations, nodeDeltas[rIdx], forceExactEnds ? Math.min(blendSpanM, 20.0) : blendSpanM);
    }

    const tJunctionDistM = opts.tJunctionDistM ?? 6.5;
    const tBlendSpanM = opts.tBlendSpanM ?? Math.min(blendSpanM, 24.0);
    const segCell = 14;
    const segIndex = buildRoadSegmentIndex(smoothed, segCell, tJunctionDistM + 2);
    const tDeltas = smoothed.map(() => []);

    for (let rIdx = 0; rIdx < smoothed.length; rIdx++) {
      const rw = smoothed[rIdx];
      const sts = rw.stations;
      if (sts.length < 2) continue;
      const myW = weightFor(rw);
      for (let i = 0; i < sts.length; i++) {
        const isEnd = i === 0 || i === sts.length - 1;
        if (!isEnd && (forceExactEnds || i % 3 !== 0)) continue;
        const sx = sts[i].x;
        const sy = sts[i].y;
        const cx = Math.floor(sx / segCell);
        const cy = Math.floor(sy / segCell);
        const list = segIndex.buckets.get((cx + 32768) * 65536 + (cy + 32768));
        if (!list) continue;

        let bestDist = Infinity;
        let bestSeg = null;
        let bestZ = sts[i].z;

        for (let j = 0; j < list.length; j++) {
          const seg = segIndex.segments[list[j]];
          if (seg.wayId === rw.wayId) continue;
          const proj = projectPointToSegment2D(sx, sy, seg.ax, seg.ay, seg.bx, seg.by);
          const reach = isEnd ? Math.max(tJunctionDistM, seg.halfW + 3.2) : Math.max(1.8, seg.halfW * 0.85);
          if (proj.dist <= reach && proj.dist < bestDist) {
            bestDist = proj.dist;
            bestSeg = seg;
            bestZ = seg.az + (seg.bz - seg.az) * proj.t;
          }
        }

        if (bestSeg) {
          const otherW = bestSeg.halfW >= 5.5 ? 4.0 : bestSeg.halfW >= 3.5 ? 2.2 : 1.3;
          const ratio = forceExactEnds && isEnd && bestDist <= 4.5
            ? (otherW >= myW ? 1.0 : otherW / (otherW + myW * 0.15))
            : isEnd
              ? otherW / (otherW + myW * 0.12)
              : otherW / (otherW + myW);
          const delta = (bestZ - sts[i].z) * ratio;
          if (Math.abs(delta) > 0.01) {
            const spanM = forceExactEnds ? Math.max(20.0, Math.min(60.0, Math.abs(delta) * 7.5)) : tBlendSpanM;
            tDeltas[rIdx].push({ idx: i, delta, spanM });
          }
        }
      }
    }
    for (let rIdx = 0; rIdx < smoothed.length; rIdx++) {
      applyAnchorBlend(smoothed[rIdx].stations, tDeltas[rIdx], forceExactEnds ? 20.0 : tBlendSpanM);
    }
  };

  // 3. Limitar rampas irrealistas (>25%) intercalado com convergência de cruzamentos
  const maxGrade = opts.maxGrade ?? 0.25;
  for (const rw of smoothed) {
    rw.stations = clampRoadGrade(rw.stations, maxGrade, 4);
  }

  // 4. Três passadas iterativas simultâneas de harmonização nó-a-nó e T-junções
  runNodeAndTJunctionPass(false);
  for (const rw of smoothed) {
    rw.stations = clampRoadGrade(rw.stations, maxGrade + 0.02, 2);
  }
  runNodeAndTJunctionPass(false);
  runNodeAndTJunctionPass(false);

  // 5. Passe final leve + corte de declividade antes do travamento das pontas
  for (const rw of smoothed) {
    const startZ = rw.stations[0]?.z ?? 0;
    const endZ = rw.stations[rw.stations.length - 1]?.z ?? 0;
    const outSts = smoothStations(rw.stations, { spikeThreshold: 1.5, sigmaM: 4.5, passes: 2 });
    if (outSts.length >= 2) {
      const endAnchors = [];
      if (Math.abs(startZ - outSts[0].z) > 0.005) endAnchors.push({ idx: 0, delta: startZ - outSts[0].z });
      if (Math.abs(endZ - outSts[outSts.length - 1].z) > 0.005) endAnchors.push({ idx: outSts.length - 1, delta: endZ - outSts[outSts.length - 1].z });
      applyAnchorBlend(outSts, endAnchors, 18.0);
    }
    rw.stations = clampRoadGrade(outSts, maxGrade + 0.02, 4);
  }

  // 6. Convergência final exata de pontas em T-junções e nós compartilhados (sem quebrar junções depois)
  runNodeAndTJunctionPass(true);
  runNodeAndTJunctionPass(true);

  return smoothed;
}

export function computeMiterNormals(pts, maxMiterScale = 1.45) {
  const n = pts?.length || 0;
  if (n === 0) return [];
  if (n === 1) return [{ nx: 0, ny: 1, scale: 1 }];

  const segNormals = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    const dy = pts[i + 1][1] - pts[i][1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) {
      segNormals.push(segNormals.length ? segNormals[segNormals.length - 1] : [0, 1]);
    } else {
      segNormals.push([-dy / len, dx / len]);
    }
  }

  const out = [];
  for (let i = 0; i < n; i++) {
    if (i === 0) {
      out.push({ nx: segNormals[0][0], ny: segNormals[0][1], scale: 1 });
      continue;
    }
    if (i === n - 1) {
      out.push({ nx: segNormals[n - 2][0], ny: segNormals[n - 2][1], scale: 1 });
      continue;
    }
    const n0 = segNormals[i - 1];
    const n1 = segNormals[i];
    const bx = n0[0] + n1[0];
    const by = n0[1] + n1[1];
    const blen = Math.hypot(bx, by);
    if (blen < 1e-4) {
      // Curva de 180° — evita inversão usando normal do segmento anterior
      out.push({ nx: n0[0], ny: n0[1], scale: 1 });
      continue;
    }
    const mx = bx / blen;
    const my = by / blen;
    const dot = mx * n0[0] + my * n0[1];
    const scale = dot > 0.25 ? Math.min(maxMiterScale, 1.0 / dot) : maxMiterScale;
    out.push({ nx: mx, ny: my, scale });
  }
  return out;
}

export function subdividePolylineForSlope(pts, maxStepM = 2.0, cornerThresholdDeg = 28) {
  if (!pts || pts.length < 2) return pts ? pts.slice() : [];
  const out = [pts[0]];
  const cosThresh = Math.cos((cornerThresholdDeg * Math.PI) / 180);

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (segLen < 0.15 && i < pts.length - 2) continue;

    // Inserir ponto extra antes/depois de curvas fechadas para chanfro suave
    let step = maxStepM;
    if (i > 0 && segLen > 0.2) {
      const prev = pts[i - 1];
      const v0x = a[0] - prev[0];
      const v0y = a[1] - prev[1];
      const v1x = b[0] - a[0];
      const v1y = b[1] - a[1];
      const l0 = Math.hypot(v0x, v0y) || 1;
      const l1 = Math.hypot(v1x, v1y) || 1;
      const dot = (v0x * v1x + v0y * v1y) / (l0 * l1);
      if (dot < cosThresh) step = Math.min(step, 1.15);
    }

    const parts = Math.max(1, Math.ceil(segLen / step));
    for (let k = 1; k <= parts; k++) {
      const t = k / parts;
      if (a.length >= 3 && b.length >= 3) {
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      } else {
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
  }
  return out;
}

export function subdivideRingForSlope(ring, maxStepM = 4.0) {
  if (!Array.isArray(ring) || ring.length < 3) return Array.isArray(ring) ? ring.slice() : [];
  const src = ring.slice();
  const last = src[src.length - 1];
  if (Math.hypot(src[0][0] - last[0], src[0][1] - last[1]) < 0.05) src.pop();
  if (src.length < 3) return src;
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const a = src[i];
    const b = src[(i + 1) % src.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05) continue;
    const steps = Math.max(1, Math.ceil(len / maxStepM));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

export function buildRoadSegmentIndex(roadWays, cellSize = 18, padM = 8.0) {
  const segments = [];
  const buckets = new Map();

  for (const rw of roadWays || []) {
    const sts = rw.stations || rw.pts || [];
    const halfW = Number(rw.halfW || 3.2);
    for (let i = 0; i < sts.length - 1; i++) {
      const a = sts[i];
      const b = sts[i + 1];
      const ax = Array.isArray(a) ? a[0] : a.x;
      const ay = Array.isArray(a) ? a[1] : a.y;
      const az = Array.isArray(a) ? a[2] : a.z;
      const bx = Array.isArray(b) ? b[0] : b.x;
      const by = Array.isArray(b) ? b[1] : b.y;
      const bz = Array.isArray(b) ? b[2] : b.z;
      const segIdx = segments.length;
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      const seg = {
        wayId: rw.wayId ?? null,
        ax,
        ay,
        az,
        bx,
        by,
        bz,
        dx,
        dy,
        dz: bz - az,
        invLenSq: lenSq > 1e-12 ? 1.0 / lenSq : 0,
        halfW,
        minX: Math.min(ax, bx),
        maxX: Math.max(ax, bx),
        minY: Math.min(ay, by),
        maxY: Math.max(ay, by),
      };
      segments.push(seg);

      const x0 = Math.floor((seg.minX - halfW - padM) / cellSize);
      const x1 = Math.ceil((seg.maxX + halfW + padM) / cellSize);
      const y0 = Math.floor((seg.minY - halfW - padM) / cellSize);
      const y1 = Math.ceil((seg.maxY + halfW + padM) / cellSize);
      for (let cx = x0; cx <= x1; cx++) {
        const cxKey = (cx + 32768) * 65536;
        for (let cy = y0; cy <= y1; cy++) {
          const k = cxKey + (cy + 32768);
          let arr = buckets.get(k);
          if (!arr) {
            arr = [];
            buckets.set(k, arr);
          }
          arr.push(segIdx);
        }
      }
    }
  }

  return { segments, buckets, cellSize };
}

const _tmpD = [];
const _tmpMargin = [];
const _tmpZ = [];

export function sampleSmoothRoadSurface(wx, wy, index, fallbackElevFn, blendMarginM = 3.2, flatMarginM = 0.85) {
  if (!index?.buckets?.size) return fallbackElevFn ? fallbackElevFn(wx, wy) : 0;
  const cx = Math.floor(wx / index.cellSize);
  const cy = Math.floor(wy / index.cellSize);
  const list = index.buckets.get((cx + 32768) * 65536 + (cy + 32768));
  if (!list || !list.length) return fallbackElevFn ? fallbackElevFn(wx, wy) : 0;

  const segs = index.segments;
  const n = list.length;
  let bestMargin = Infinity;
  let bestZ = 0;

  for (let i = 0; i < n; i++) {
    const seg = segs[list[i]];
    let t = seg.invLenSq > 0 ? ((wx - seg.ax) * seg.dx + (wy - seg.ay) * seg.dy) * seg.invLenSq : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const ex = wx - (seg.ax + seg.dx * t);
    const ey = wy - (seg.ay + seg.dy * t);
    const d = Math.sqrt(ex * ex + ey * ey);
    const margin = d - seg.halfW;
    const zSeg = seg.az + seg.dz * t;
    _tmpD[i] = d;
    _tmpMargin[i] = margin;
    _tmpZ[i] = zSeg;
    if (margin < bestMargin) {
      bestMargin = margin;
      bestZ = zSeg;
    }
  }

  if (bestMargin >= flatMarginM + blendMarginM) return fallbackElevFn ? fallbackElevFn(wx, wy) : bestZ;

  // Somente interpolar segmentos na mesma faixa altimétrica da pista mais próxima (evita puxar encosta paralela)
  const interpMargin = flatMarginM > 1.2 ? flatMarginM : 1.2;
  let wSum = 0;
  let wzSum = 0;
  for (let i = 0; i < n; i++) {
    const margin = _tmpMargin[i];
    const zSeg = _tmpZ[i];
    if (margin <= interpMargin && Math.abs(zSeg - bestZ) <= 1.25) {
      const d = _tmpD[i];
      const distEff = d > 0.25 ? d : 0.25;
      const wt = 1.0 / (distEff * distEff);
      wSum += wt;
      wzSum += wt * zSeg;
    }
  }

  const roadZ = wSum > 0 ? wzSum / wSum : bestZ;
  if (bestMargin <= flatMarginM) return roadZ;

  const alpha = (bestMargin - flatMarginM) / blendMarginM;
  const s = alpha * alpha * (3 - 2 * alpha);
  const terrZ = fallbackElevFn ? fallbackElevFn(wx, wy) : roadZ;
  return roadZ * (1.0 - s) + terrZ * s;
}
