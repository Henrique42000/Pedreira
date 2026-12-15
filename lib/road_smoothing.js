export function smoothStations(stations, opts = {}) {
  const n = stations?.length || 0;
  if (n === 0) return [];
  if (n === 1) return [{ ...stations[0] }];

  const spikeRadius = opts.spikeRadius ?? 3;
  const spikeThreshold = opts.spikeThreshold ?? 0.32;
  const sigmaM = opts.sigmaM ?? 9.5;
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

export function harmonizeRoadNodes(roadWays, snapCellSize = 1.5, blendSpanM = 28.0) {
  if (!Array.isArray(roadWays) || !roadWays.length) return [];

  // Primeiro suavizar cada via individualmente antes de calcular nós de cruzamento
  const smoothed = roadWays.map((rw) => ({
    ...rw,
    stations: smoothStations(rw.stations),
  }));

  const nodeBuckets = new Map();
  const keyFor = (x, y) => `${Math.round(x * snapCellSize)}_${Math.round(y * snapCellSize)}`;

  for (const rw of smoothed) {
    const sts = rw.stations;
    if (!sts.length) continue;
    // Registrar estações-chave (vértices e extremos) após suavização inicial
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
      // Dar maior peso a rodovias/vias principais em cruzamentos
      const weight = rw.halfW >= 5.5 ? 2.2 : rw.halfW >= 3.5 ? 1.3 : 1.0;
      bucket.push({ wayId: rw.wayId, z: sts[i].z, weight });
    }
  }

  const nodeTarget = new Map();
  for (const [k, items] of nodeBuckets.entries()) {
    const distinctWays = new Set(items.map((it) => it.wayId));
    if (distinctWays.size < 2) continue;
    let wSum = 0;
    let wzSum = 0;
    for (const it of items) {
      wSum += it.weight;
      wzSum += it.weight * it.z;
    }
    if (wSum > 0) nodeTarget.set(k, wzSum / wSum);
  }

  for (const rw of smoothed) {
    const sts = rw.stations;
    const anchors = [];
    for (let i = 0; i < sts.length; i++) {
      const tgt = nodeTarget.get(keyFor(sts[i].x, sts[i].y));
      if (tgt !== undefined) {
        anchors.push({ idx: i, delta: tgt - sts[i].z });
      }
    }
    if (anchors.length) {
      for (let i = 0; i < sts.length; i++) {
        let wSum = 0;
        let dSum = 0;
        let maxCurve = 0;
        for (const a of anchors) {
          const dist = Math.abs(sts[i].d - sts[a.idx].d);
          if (dist < blendSpanM) {
            const u = 1.0 - dist / blendSpanM;
            const sCurve = u * u * (3 - 2 * u);
            if (sCurve > maxCurve) maxCurve = sCurve;
            const idw = sCurve / (dist * dist + 0.05);
            wSum += idw;
            dSum += idw * a.delta;
          }
        }
        if (wSum > 0) sts[i].z += (dSum / wSum) * maxCurve;
      }
    }
  }

  return smoothed;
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
      const seg = {
        ax,
        ay,
        az,
        bx,
        by,
        bz,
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
        for (let cy = y0; cy <= y1; cy++) {
          const k = `${cx}_${cy}`;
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

export function sampleSmoothRoadSurface(wx, wy, index, fallbackElevFn, blendMarginM = 3.2) {
  if (!index?.buckets?.size) return fallbackElevFn ? fallbackElevFn(wx, wy) : 0;
  const cx = Math.floor(wx / index.cellSize);
  const cy = Math.floor(wy / index.cellSize);
  const list = index.buckets.get(`${cx}_${cy}`);
  if (!list || !list.length) return fallbackElevFn ? fallbackElevFn(wx, wy) : 0;

  let bestMargin = Infinity;
  let bestZ = 0;
  let wSum = 0;
  let wzSum = 0;

  for (let i = 0; i < list.length; i++) {
    const seg = index.segments[list[i]];
    const abx = seg.bx - seg.ax;
    const aby = seg.by - seg.ay;
    const len2 = abx * abx + aby * aby;
    const t = len2 > 1e-8 ? Math.max(0, Math.min(1, ((wx - seg.ax) * abx + (wy - seg.ay) * aby) / len2)) : 0;
    const px = seg.ax + abx * t;
    const py = seg.ay + aby * t;
    const d = Math.hypot(wx - px, wy - py);
    const margin = d - seg.halfW;
    const zSeg = seg.az + (seg.bz - seg.az) * t;

    if (margin < bestMargin) {
      bestMargin = margin;
      bestZ = zSeg;
    }
    if (margin <= 1.2) {
      const distEff = Math.max(0.25, d);
      const wt = 1.0 / (distEff * distEff);
      wSum += wt;
      wzSum += wt * zSeg;
    }
  }

  const roadZ = wSum > 0 ? wzSum / wSum : bestZ;
  if (bestMargin <= 0.85) return roadZ;
  if (bestMargin >= 0.85 + blendMarginM) return fallbackElevFn ? fallbackElevFn(wx, wy) : roadZ;

  const alpha = (bestMargin - 0.85) / blendMarginM;
  const s = alpha * alpha * (3 - 2 * alpha);
  const terrZ = fallbackElevFn ? fallbackElevFn(wx, wy) : roadZ;
  return roadZ * (1.0 - s) + terrZ * s;
}
