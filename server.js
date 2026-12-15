import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import {
  computeBearingDeg,
  wrapYawDeg,
  parsePhotometaRoot,
  buildHistoryItems,
  distMetersApprox,
} from './lib/streetview_helpers.js';
import { harmonizeRoadNodes } from './lib/road_smoothing.js';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const HOST = '0.0.0.0';

const saidaDir = path.join(__dirname, 'Modelo3D-Pedreira', 'saida');
const z20Dir = path.join(saidaDir, 'referencias_satelite', 'itabira_ortofoto2020_tiles_z20');
const z21Dir = path.join(saidaDir, 'referencias_satelite', 'impressoes_geoportal', 'geoportal_ortofoto2020_z21_tiles');
const fachadasDir = path.join(saidaDir, 'fachadas');

const LAT0 = -19.5944;
const LON0 = -43.1938;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const KY = 110574;
const GRID_N = 480;
const MIN_C = -735;
const MAX_C = 735;

const ROAD_WIDTH = {
  motorway: 14.0,
  trunk: 13.0,
  primary: 12.5,
  secondary: 9.0,
  tertiary: 8.2,
  residential: 7.2,
  unclassified: 6.4,
  living_street: 5.4,
  service: 4.5,
  track: 3.6,
};

express.static.mime.define({
  'model/gltf-binary': ['glb'],
  'application/geo+json': ['geojson'],
});

// ── Conversão SIRGAS 2000 / UTM 23S -> Local (mx, my) ─────────────────────────
function utm23sToLonLat(x, y) {
  const a = 6378137.0;
  const e2 = 0.006694380022901;
  const ep2 = e2 / (1.0 - e2);
  const k0 = 0.9996;
  const dx = x - 500000.0;
  const dy = y - 10000000.0;
  const m = dy / k0;
  const mu = m / (a * (1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 * e2 * e2) / 256));
  const e1 = (1.0 - Math.sqrt(1.0 - e2)) / (1.0 + Math.sqrt(1.0 - e2));
  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const sin1 = Math.sin(phi1);
  const cos1 = Math.cos(phi1);
  const tan1 = Math.tan(phi1);
  const n1 = a / Math.sqrt(1.0 - e2 * sin1 * sin1);
  const t1 = tan1 * tan1;
  const c1 = ep2 * cos1 * cos1;
  const r1 = (a * (1.0 - e2)) / Math.pow(1.0 - e2 * sin1 * sin1, 1.5);
  const d = dx / (n1 * k0);
  const lat =
    phi1 -
    ((n1 * tan1) / r1) *
      ((d * d) / 2 -
        ((5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * ep2) * d ** 4) / 24 +
        ((61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * ep2 - 3 * c1 * c1) * d ** 6) / 720);
  const lon =
    (-45.0 * Math.PI) / 180 +
    (d -
      ((1 + 2 * t1 + c1) * d ** 3) / 6 +
      ((5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * ep2 + 24 * t1 * t1) * d ** 5) / 120) /
      cos1;
  return [(lon * 180) / Math.PI, (lat * 180) / Math.PI];
}

function utmToLocal(east, north) {
  const [lon, lat] = utm23sToLonLat(east, north);
  return [(lon - LON0) * KX, (lat - LAT0) * KY];
}

function lonLatToLocal(lon, lat) {
  return [(lon - LON0) * KX, (lat - LAT0) * KY];
}

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function pointInRing(px, py, ring) {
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

function distPointToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-12) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function distToPolygon(px, py, rings) {
  if (!rings.length) return Infinity;
  if (pointInRing(px, py, rings[0])) {
    let inHole = false;
    for (let h = 1; h < rings.length; h++) {
      if (pointInRing(px, py, rings[h])) {
        inHole = true;
        break;
      }
    }
    if (!inHole) return 0;
  }
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 0; i < ring.length - 1; i++) {
      const d = distPointToSeg(px, py, ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

// ── Grade de Relevo 400×400 com Corte/Aterro Viário + Quadras pela Mediana ───
let cachedTerrain = null;

function buildTerrainGrid() {
  if (cachedTerrain) return cachedTerrain;
  const t0 = Date.now();

  const elevData = JSON.parse(fs.readFileSync(path.join(saidaDir, 'elevacao.json'), 'utf8'));
  const rawZ = elevData.z;
  const nyDem = rawZ.length;
  const nxDem = rawZ[0].length;
  const rElev = Number(elevData.chave?.[2] || 700);
  const marginDem = rElev * 1.05;
  const xsDem = Array.from({ length: nxDem }, (_, i) => -marginDem + (i / (nxDem - 1)) * (2 * marginDem));
  const ysDem = Array.from({ length: nyDem }, (_, j) => -marginDem + (j / (nyDem - 1)) * (2 * marginDem));

  const zDem = Array.from({ length: nyDem }, (_, j) =>
    Array.from({ length: nxDem }, (__, i) => {
      let sum = 0;
      let wSum = 0;
      for (let dj = -1; dj <= 1; dj++) {
        const jj = Math.max(0, Math.min(nyDem - 1, j + dj));
        for (let di = -1; di <= 1; di++) {
          const ii = Math.max(0, Math.min(nxDem - 1, i + di));
          const w = di === 0 && dj === 0 ? 4 : di === 0 || dj === 0 ? 2 : 1;
          sum += rawZ[jj][ii] * w;
          wSum += w;
        }
      }
      return sum / wSum;
    })
  );

  let zmin = Infinity;
  for (let j = 0; j < nyDem; j++) {
    for (let i = 0; i < nxDem; i++) {
      if (zDem[j][i] < zmin) zmin = zDem[j][i];
    }
  }

  const x0Dem = xsDem[0];
  const y0Dem = ysDem[0];
  const dxDem = xsDem[1] - xsDem[0];
  const dyDem = ysDem[1] - ysDem[0];

  function altDem(x, y) {
    const fx = Math.max(0, Math.min(nxDem - 1.0001, (x - x0Dem) / dxDem));
    const fy = Math.max(0, Math.min(nyDem - 1.0001, (y - y0Dem) / dyDem));
    const i0 = Math.floor(fx);
    const j0 = Math.floor(fy);
    const i1 = Math.min(nxDem - 1, i0 + 1);
    const j1 = Math.min(nyDem - 1, j0 + 1);
    const tx = fx - i0;
    const ty = fy - j0;
    const v00 = zDem[j0][i0];
    const v10 = zDem[j0][i1];
    const v01 = zDem[j1][i0];
    const v11 = zDem[j1][i1];
    return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty - zmin;
  }

  // 1. Curvas de nível 1m do Geoportal
  const contourPath = path.join(
    saidaDir,
    'referencias_satelite',
    'geoportal_leg_rel_curva_nivel_curva_nivel_pedreira.geojson'
  );
  const contourMap = new Map();
  const margin = 875;

  if (fs.existsSync(contourPath)) {
    const doc = JSON.parse(fs.readFileSync(contourPath, 'utf8'));
    for (const feat of doc.features || []) {
      const cota = feat?.properties?.cvr_cota;
      const geom = feat?.geometry;
      if (cota == null || !geom || (geom.type !== 'LineString' && geom.type !== 'MultiLineString')) continue;
      const lines = geom.type === 'LineString' ? [geom.coordinates] : geom.coordinates;
      for (const coordsUtm of lines) {
        if (!coordsUtm || coordsUtm.length < 2) continue;
        const localPts = coordsUtm.map((c) => utmToLocal(c[0], c[1]));
        const residuals = [];
        const stepCheck = Math.max(1, Math.floor(localPts.length / 8));
        for (let i = 0; i < localPts.length; i += stepCheck) {
          const [px, py] = localPts[i];
          if (Math.abs(px) <= 700 && Math.abs(py) <= 700) {
            residuals.push(Number(cota) - (altDem(px, py) + zmin));
          }
        }
        if (residuals.length >= 2) {
          residuals.sort((a, b) => a - b);
          if (Math.abs(residuals[Math.floor(residuals.length / 2)]) > 60.0) continue;
        }
        for (let i = 0; i < localPts.length - 1; i++) {
          const [ax, ay] = localPts[i];
          const [bx, by] = localPts[i + 1];
          const segLen = Math.hypot(bx - ax, by - ay);
          if (segLen < 0.1) continue;
          const steps = Math.max(1, Math.ceil(segLen / 4.0));
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const px = ax + (bx - ax) * t;
            const py = ay + (by - ay) * t;
            if (Math.abs(px) <= margin && Math.abs(py) <= margin) {
              const key = `${Math.round(px * 10)}_${Math.round(py * 10)}`;
              let entry = contourMap.get(key);
              if (!entry) {
                entry = { x: Math.round(px * 10) / 10, y: Math.round(py * 10) / 10, sum: 0, count: 0 };
                contourMap.set(key, entry);
              }
              entry.sum += Number(cota);
              entry.count += 1;
            }
          }
        }
      }
    }
  }

  const pts = [];
  const offsets = [];
  for (const e of contourMap.values()) {
    const zVal = e.sum / e.count;
    pts.push(e.x, e.y, zVal);
    offsets.push(altDem(e.x, e.y) - zVal);
  }
  let datumShift = 0;
  if (offsets.length) {
    offsets.sort((a, b) => a - b);
    datumShift = offsets[Math.floor(offsets.length / 2)];
  }

  const CELL = 25;
  const buckets = new Map();
  const nPts = pts.length / 3;
  for (let i = 0; i < nPts; i++) {
    const bKey = `${Math.floor(pts[i * 3] / CELL)}_${Math.floor(pts[i * 3 + 1] / CELL)}`;
    let arr = buckets.get(bKey);
    if (!arr) {
      arr = [];
      buckets.set(bKey, arr);
    }
    arr.push(i);
  }

  function altBruta(wx, wy) {
    const demZ = altDem(wx, wy);
    if (nPts < 100) return demZ;
    const ccx = Math.floor(wx / CELL);
    const ccy = Math.floor(wy / CELL);
    const topDists = new Float64Array(10);
    const topZs = new Float64Array(10);
    let foundCount = 0;

    for (let ring = 0; ring <= 4; ring++) {
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
          const bucket = buckets.get(`${ccx + dx}_${ccy + dy}`);
          if (!bucket) continue;
          for (let k = 0; k < bucket.length; k++) {
            const idx = bucket[k];
            const ddx = pts[idx * 3] - wx;
            const ddy = pts[idx * 3 + 1] - wy;
            const d2 = ddx * ddx + ddy * ddy;
            if (foundCount < 10) {
              topDists[foundCount] = d2;
              topZs[foundCount] = pts[idx * 3 + 2];
              foundCount++;
            } else {
              let maxIdx = 0;
              for (let m = 1; m < 10; m++) {
                if (topDists[m] > topDists[maxIdx]) maxIdx = m;
              }
              if (d2 < topDists[maxIdx]) {
                topDists[maxIdx] = d2;
                topZs[maxIdx] = pts[idx * 3 + 2];
              }
            }
          }
        }
      }
      if (foundCount >= 10 && ring >= 1) break;
    }

    if (foundCount === 0) return demZ;
    let wSum = 0;
    let wzSum = 0;
    let minD2 = Infinity;
    for (let m = 0; m < foundCount; m++) {
      const d2 = topDists[m];
      if (d2 < minD2) minD2 = d2;
      const w = 1.0 / Math.max(d2, 0.1225);
      wSum += w;
      wzSum += w * topZs[m];
    }
    const zc = wzSum / wSum + datumShift;
    const blend = smoothstep((90.0 - Math.sqrt(minD2)) / 35.0);
    return demZ * (1.0 - blend) + zc * blend;
  }

  let grid = new Float32Array(GRID_N * GRID_N);
  for (let row = 0; row < GRID_N; row++) {
    const wy = MIN_C + (row / (GRID_N - 1)) * (MAX_C - MIN_C);
    for (let col = 0; col < GRID_N; col++) {
      const wx = MIN_C + (col / (GRID_N - 1)) * (MAX_C - MIN_C);
      grid[row * GRID_N + col] = altBruta(wx, wy);
    }
  }

  // 2. Corte & Aterro Viário Profundo por Segmento Exato (evita triângulos de relevo na pista)
  const IGNORED_OSM_WAYS = new Set([822853991, 822853993]);
  const IGNORED_VIARIO_OIDS = new Set([3485, 7311]);
  const realignRoadPolyLocal = (wayId, poly) => {
    if (wayId === 485514441) {
      // Travessa Pardal realinhada ao polígono municipal (OID 3489) e capturas Street View
      return [
        [-184.6, 206.6],
        [-194.5, 204.75],
        [-202.1, 202.45],
        [-210.5, 198.7],
        [-216.2, 197.8],
      ];
    }
    if (wayId === 756122191 && poly.length >= 16) {
      // Rua Periquito realinhada entre OID 3487 -> OID 6734 -> OID 7895
      const head = poly.slice(0, 7);
      const mid = [
        [-234.2, 224.8],
        [-232.0, 217.0],
        [-227.6, 209.5],
        [-222.5, 203.2],
        [-217.3, 197.5],
        [-216.2, 190.5],
        [-215.3, 184.5],
        [-215.1, 177.5],
        [-216.5, 169.5],
      ];
      const tail = poly.slice(15);
      return [...head, ...mid, ...tail];
    }
    return poly;
  };

  const osmPath = path.join(saidaDir, 'osm_cache.json');
  const roadSegments = []; // { ax, ay, az, bx, by, bz, halfW, minX, maxX, minY, maxY }
  let smoothedRoadWays = [];
  if (fs.existsSync(osmPath)) {
    const rawOsm = JSON.parse(fs.readFileSync(osmPath, 'utf8'));
    const osmEls = Array.isArray(rawOsm) ? rawOsm : rawOsm.elements || Object.values(rawOsm);
    const rawRoadWays = [];

    for (const el of osmEls) {
      if (el?.type !== 'way' || !el.tags?.highway || !Array.isArray(el.geometry)) continue;
      if (IGNORED_OSM_WAYS.has(el.id)) continue;
      let w = ROAD_WIDTH[el.tags.highway];
      if (!w) continue;
      if (el.id === 485514441) w = 3.5;
      else if (el.id === 756122191) w = 4.8;
      let geomArr = el.geometry;
      if (el.id === 485514441 && geomArr.length > 4) geomArr = geomArr.slice(0, 4);
      const poly = realignRoadPolyLocal(
        el.id,
        geomArr.map((g) => lonLatToLocal(g.lon, g.lat))
      );
      if (poly.length < 2) continue;

      const stations = [];
      let distAcc = 0;
      for (let i = 0; i < poly.length - 1; i++) {
        const [ax, ay] = poly[i];
        const [bx, by] = poly[i + 1];
        const segLen = Math.hypot(bx - ax, by - ay);
        if (segLen < 0.2) continue;
        const steps = Math.max(1, Math.ceil(segLen / 2.0));
        for (let s = 0; s < steps; s++) {
          const t = s / steps;
          const sx = ax + (bx - ax) * t;
          const sy = ay + (by - ay) * t;
          stations.push({ x: sx, y: sy, d: distAcc + segLen * t, z: altBruta(sx, sy) });
        }
        distAcc += segLen;
      }
      const lastP = poly[poly.length - 1];
      stations.push({ x: lastP[0], y: lastP[1], d: distAcc, z: altBruta(lastP[0], lastP[1]) });

      rawRoadWays.push({ wayId: el.id, hw: el.tags.highway, stations, halfW: w * 0.5 });
    }

    const roadWays = harmonizeRoadNodes(rawRoadWays, 1.5, 28.0);
    smoothedRoadWays = roadWays.map((rw) => ({
      wayId: rw.wayId,
      hw: rw.hw,
      halfW: rw.halfW,
      pts: rw.stations.map((s) => [
        Math.round(s.x * 100) / 100,
        Math.round(s.y * 100) / 100,
        Math.round(s.z * 1000) / 1000,
      ]),
    }));

    for (const rw of roadWays) {
      for (let i = 0; i < rw.stations.length - 1; i++) {
        const a = rw.stations[i];
        const b = rw.stations[i + 1];
        if (Math.abs(a.x) > 745 && Math.abs(b.x) > 745) continue;
        if (Math.abs(a.y) > 745 && Math.abs(b.y) > 745) continue;
        roadSegments.push({
          ax: a.x,
          ay: a.y,
          az: a.z,
          bx: b.x,
          by: b.y,
          bz: b.z,
          halfW: rw.halfW,
          minX: Math.min(a.x, b.x),
          maxX: Math.max(a.x, b.x),
          minY: Math.min(a.y, b.y),
          maxY: Math.max(a.y, b.y),
        });
      }
    }
  }

  // Índice espacial de segmentos viários para corte exato nos nós da grade
  const R_CELL = 18;
  const roadSegBuckets = new Map();
  const shoulderPad = 2.4;
  const blendRadius = 11.5;
  const maxInfluence = 7.5 + shoulderPad + blendRadius;
  for (let i = 0; i < roadSegments.length; i++) {
    const seg = roadSegments[i];
    const x0 = Math.floor((seg.minX - maxInfluence) / R_CELL);
    const x1 = Math.ceil((seg.maxX + maxInfluence) / R_CELL);
    const y0 = Math.floor((seg.minY - maxInfluence) / R_CELL);
    const y1 = Math.ceil((seg.maxY + maxInfluence) / R_CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const k = `${cx}_${cy}`;
        let arr = roadSegBuckets.get(k);
        if (!arr) {
          arr = [];
          roadSegBuckets.set(k, arr);
        }
        arr.push(i);
      }
    }
  }

  const roadMask = new Uint8Array(GRID_N * GRID_N);
  const roadBedZ = new Float32Array(GRID_N * GRID_N);
  const ROAD_BED_DEPTH = 0.34;

  if (roadSegments.length) {
    for (let row = 0; row < GRID_N; row++) {
      const wy = MIN_C + (row / (GRID_N - 1)) * (MAX_C - MIN_C);
      const cy = Math.floor(wy / R_CELL);
      for (let col = 0; col < GRID_N; col++) {
        const wx = MIN_C + (col / (GRID_N - 1)) * (MAX_C - MIN_C);
        const cx = Math.floor(wx / R_CELL);
        const list = roadSegBuckets.get(`${cx}_${cy}`);
        if (!list) continue;

        let bestSignedMargin = Infinity;
        let bestD = Infinity;
        let bestRoadZ = 0;
        let bestCutHalf = 0;
        let wSum = 0;
        let wzSum = 0;

        for (let m = 0; m < list.length; m++) {
          const seg = roadSegments[list[m]];
          const abx = seg.bx - seg.ax;
          const aby = seg.by - seg.ay;
          const len2 = abx * abx + aby * aby;
          const t = len2 > 1e-8 ? Math.max(0, Math.min(1, ((wx - seg.ax) * abx + (wy - seg.ay) * aby) / len2)) : 0;
          const px = seg.ax + abx * t;
          const py = seg.ay + aby * t;
          const d = Math.hypot(wx - px, wy - py);
          const cutHalf = seg.halfW + shoulderPad;
          const signedMargin = d - cutHalf;
          const segZ = seg.az + (seg.bz - seg.az) * t;
          if (signedMargin < bestSignedMargin) {
            bestSignedMargin = signedMargin;
            bestD = d;
            bestCutHalf = cutHalf;
            bestRoadZ = segZ;
          }
          if (signedMargin <= 0.8) {
            const wt = 1.0 / Math.max(0.15, d * d);
            wSum += wt;
            wzSum += wt * segZ;
          }
        }

        if (!Number.isFinite(bestSignedMargin)) continue;
        const idx = row * GRID_N + col;
        const smoothRoadZ = wSum > 0 ? wzSum / wSum : bestRoadZ;
        const bedZ = smoothRoadZ - ROAD_BED_DEPTH;

        if (bestD <= bestCutHalf) {
          grid[idx] = bedZ;
          roadMask[idx] = 1;
          roadBedZ[idx] = bedZ;
        } else if (bestD < bestCutHalf + blendRadius) {
          const distOut = bestD - bestCutHalf;
          const alpha = distOut / blendRadius;
          const s = 0.5 * (1.0 - Math.cos(Math.PI * alpha));
          let target = bedZ * (1.0 - s) + grid[idx] * s;
          if (distOut < 4.8) {
            const maxSlopeZ = bedZ + Math.max(0, distOut - 0.5) * 0.28;
            if (target > maxSlopeZ) target = maxSlopeZ;
          }
          grid[idx] = target;
        }
      }
    }

    // 2B. Garantir que polígonos viários oficiais do Geoportal também escavem o terreno
    const viarioPath = path.join(saidaDir, 'referencias_satelite', 'geoportal_edgv_1000_sistema_viario_poligono_pedreira.geojson');
    if (fs.existsSync(viarioPath)) {
      const vJson = JSON.parse(fs.readFileSync(viarioPath, 'utf8'));
      for (const feat of vJson.features || []) {
        if (IGNORED_VIARIO_OIDS.has(feat?.properties?.OBJECTID)) continue;
        const geom = feat?.geometry;
        if (!geom) continue;
        const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates || [];
        for (const poly of polys) {
          const localRings = poly.map((ring) => ring.map((c) => utmToLocal(c[0], c[1])));
          if (!localRings[0] || localRings[0].length < 3) continue;
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          for (const p of localRings[0]) {
            if (p[0] < minX) minX = p[0];
            if (p[0] > maxX) maxX = p[0];
            if (p[1] < minY) minY = p[1];
            if (p[1] > maxY) maxY = p[1];
          }
          const r0 = Math.max(0, Math.floor(((minY - 1.5 - MIN_C) / (MAX_C - MIN_C)) * (GRID_N - 1)));
          const r1 = Math.min(GRID_N - 1, Math.ceil(((maxY + 1.5 - MIN_C) / (MAX_C - MIN_C)) * (GRID_N - 1)));
          const c0 = Math.max(0, Math.floor(((minX - 1.5 - MIN_C) / (MAX_C - MIN_C)) * (GRID_N - 1)));
          const c1 = Math.min(GRID_N - 1, Math.ceil(((maxX + 1.5 - MIN_C) / (MAX_C - MIN_C)) * (GRID_N - 1)));
          for (let r = r0; r <= r1; r++) {
            const wy = MIN_C + (r / (GRID_N - 1)) * (MAX_C - MIN_C);
            for (let c = c0; c <= c1; c++) {
              const idx = r * GRID_N + c;
              if (roadMask[idx]) continue;
              const wx = MIN_C + (c / (GRID_N - 1)) * (MAX_C - MIN_C);
              const d = distToPolygon(wx, wy, localRings);
              if (d <= 0.9) {
                const list = roadSegBuckets.get(`${Math.floor(wx / R_CELL)}_${Math.floor(wy / R_CELL)}`);
                if (!list) continue;
                let nearZ = grid[idx];
                let minD = Infinity;
                for (let m = 0; m < list.length; m++) {
                  const seg = roadSegments[list[m]];
                  const abx = seg.bx - seg.ax;
                  const aby = seg.by - seg.ay;
                  const len2 = abx * abx + aby * aby;
                  const t = len2 > 1e-8 ? Math.max(0, Math.min(1, ((wx - seg.ax) * abx + (wy - seg.ay) * aby) / len2)) : 0;
                  const sd = Math.hypot(wx - (seg.ax + abx * t), wy - (seg.ay + aby * t));
                  if (sd < minD) {
                    minD = sd;
                    nearZ = seg.az + (seg.bz - seg.az) * t;
                  }
                }
                if (minD < 18) {
                  const bedZ = nearZ - ROAD_BED_DEPTH;
                  grid[idx] = bedZ;
                  roadMask[idx] = 1;
                  roadBedZ[idx] = bedZ;
                }
              }
            }
          }
        }
      }
    }

    // Duas passadas de suavização dos taludes preservando o leito escavado
    for (let pass = 0; pass < 2; pass++) {
      const smoothed = new Float32Array(GRID_N * GRID_N);
      for (let row = 0; row < GRID_N; row++) {
        for (let col = 0; col < GRID_N; col++) {
          const idx = row * GRID_N + col;
          if (roadMask[idx]) {
            smoothed[idx] = roadBedZ[idx];
            continue;
          }
          let sum = 0;
          let wSum = 0;
          for (let dj = -1; dj <= 1; dj++) {
            const r = Math.max(0, Math.min(GRID_N - 1, row + dj));
            for (let di = -1; di <= 1; di++) {
              const c = Math.max(0, Math.min(GRID_N - 1, col + di));
              const w = di === 0 && dj === 0 ? 5 : 1;
              sum += grid[r * GRID_N + c] * w;
              wSum += w;
            }
          }
          smoothed[idx] = sum / wSum;
        }
      }
      grid = smoothed;
    }
  }

  // 3. Nivelar as 6 quadras e o Campo do Pedreira pela MEDIANA REAL do terreno local (sem afundar!)
  const cqPath = path.join(saidaDir, 'referencias_satelite', 'geoportal_edgv_1000_campo_quadra_poligono_pedreira.geojson');
  const courtLevels = {};
  if (fs.existsSync(cqPath)) {
    const cqJson = JSON.parse(fs.readFileSync(cqPath, 'utf8'));
    const apron = 12.0;

    for (const feat of cqJson.features || []) {
      const objId = feat?.properties?.OBJECTID;
      if (!feat?.geometry) continue;
      const polys =
        feat.geometry.type === 'Polygon' ? [feat.geometry.coordinates] : feat.geometry.coordinates || [];

      for (const poly of polys) {
        const localRings = poly.map((ring) => ring.map((c) => utmToLocal(c[0], c[1])));
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const pt of localRings[0]) {
          if (pt[0] < minX) minX = pt[0];
          if (pt[0] > maxX) maxX = pt[0];
          if (pt[1] < minY) minY = pt[1];
          if (pt[1] > maxY) maxY = pt[1];
        }
        const rowStart = Math.max(0, Math.floor(((minY - apron - MIN_C) / (MAX_C - MIN_C)) * (GRID_N - 1)));
        const rowEnd = Math.min(GRID_N - 1, Math.ceil(((maxY + apron - MIN_C) / (MAX_C - MIN_C)) * (GRID_N - 1)));
        const colStart = Math.max(0, Math.floor(((minX - apron - MIN_C) / (MAX_C - MIN_C)) * (GRID_N - 1)));
        const colEnd = Math.min(GRID_N - 1, Math.ceil(((maxX + apron - MIN_C) / (MAX_C - MIN_C)) * (GRID_N - 1)));

        const insideSamples = [];
        for (let r = rowStart; r <= rowEnd; r++) {
          const wy = MIN_C + (r / (GRID_N - 1)) * (MAX_C - MIN_C);
          for (let c = colStart; c <= colEnd; c++) {
            const wx = MIN_C + (c / (GRID_N - 1)) * (MAX_C - MIN_C);
            if (distToPolygon(wx, wy, localRings) <= 0) {
              insideSamples.push(grid[r * GRID_N + c]);
            }
          }
        }
        if (!insideSamples.length) continue;
        insideSamples.sort((a, b) => a - b);
        const targetZ = insideSamples[Math.floor(insideSamples.length / 2)];
        if (objId != null) courtLevels[objId] = targetZ;

        for (let r = rowStart; r <= rowEnd; r++) {
          const wy = MIN_C + (r / (GRID_N - 1)) * (MAX_C - MIN_C);
          for (let c = colStart; c <= colEnd; c++) {
            const idx = r * GRID_N + c;
            if (roadMask[idx]) continue; // A pista escavada sempre tem prioridade
            const wx = MIN_C + (c / (GRID_N - 1)) * (MAX_C - MIN_C);
            const d = distToPolygon(wx, wy, localRings);
            if (d <= 0) {
              grid[idx] = targetZ;
            } else if (d < apron) {
              const t = smoothstep(1 - d / apron);
              grid[idx] = grid[idx] * (1 - t) + targetZ * t;
            }
          }
        }
      }
    }
  }

  // Reaplicar leito viário escavado como passo final absoluto
  for (let i = 0; i < grid.length; i++) {
    if (roadMask[i]) grid[i] = roadBedZ[i];
  }

  cachedTerrain = {
    buffer: Buffer.from(grid.buffer),
    grid,
    zmin,
    nPts,
    courtLevels,
    smoothedRoadWays,
    ms: Date.now() - t0,
  };
  console.log(`[terrain] ${GRID_N}x${GRID_N} deep-carved 1m grid ready (${nPts} contour pts, ${roadSegments.length} road segs) in ${cachedTerrain.ms}ms`);
  return cachedTerrain;
}

// ── Manifesto de Tiles Locais da Ortofoto ─────────────────────────────────────
let cachedOrthoManifest = null;
function getOrthoManifest() {
  if (cachedOrthoManifest) return cachedOrthoManifest;
  const listTiles = (dir) => {
    if (!fs.existsSync(dir)) return [];
    const out = [];
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.png')) continue;
      const m = file.match(/^(\d+)_(\d+)\.png$/);
      if (!m) continue;
      const st = fs.statSync(path.join(dir, file));
      if (st.size > 5000) out.push([Number(m[1]), Number(m[2])]);
    }
    return out;
  };
  cachedOrthoManifest = {
    z20: listTiles(z20Dir),
    z21: listTiles(z21Dir),
  };
  return cachedOrthoManifest;
}

const remoteTileCache = new Map();

// ── Proxy em Memória Google Places API (New), OSM Overpass, Mapillary & Config ───
const PLACE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const OSM_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const MAPILLARY_CACHE_TTL_MS = 2 * 60 * 60 * 1000;
const KARTAVIEW_CACHE_TTL_MS = 2 * 60 * 60 * 1000;
const GIS_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const placePhotoCache = new Map(); // name -> { status, type?, buf?, ts }
const waybackTileCache = new Map(); // key -> { buf, type } | null
let cachedPlaces = null; // { ts, places }
let cachedOsmPois = null; // { ts, pois, source }
let cachedMapillary = null; // { ts, images }
let cachedKartaView = null; // { ts, images }
let cachedGisLayers = null; // { ts, data }
let cachedWaybackReleases = null; // { ts, releases }
let placesQuotaExceeded = false;
let placesBlockedError = false;
let streetViewDeniedUntil = 0;

function getGoogleMapsKey() {
  return (
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();
}

function getMapillaryToken() {
  return (process.env.MAPILLARY_ACCESS_TOKEN || process.env.VITE_MAPILLARY_TOKEN || '').trim();
}

function normalizePlacePayload(p) {
  const photos = Array.isArray(p?.photos)
    ? p.photos
        .slice(0, 4)
        .filter((ph) => ph?.name)
        .map((ph) => ({
          photoName: ph.name,
          authorAttributions: (ph.authorAttributions || []).map((a) => ({
            displayName: String(a.displayName || '').slice(0, 80),
            uri: String(a.uri || '').startsWith('//') ? `https:${a.uri}` : String(a.uri || ''),
          })),
        }))
    : [];
  const firstPhoto = photos[0] || null;
  return {
    id: p.id,
    name: p.displayName?.text || '',
    type: p.primaryTypeDisplayName?.text || '',
    address: p.formattedAddress || '',
    googleMapsUri: p.googleMapsUri || '',
    lat: Number(p.location.latitude),
    lon: Number(p.location.longitude),
    photoName: firstPhoto?.photoName || '',
    authorAttributions: firstPhoto?.authorAttributions || [],
    photos,
  };
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/terrain-grid', (_req, res) => {
  try {
    const t = buildTerrainGrid();
    res.set({
      'Content-Type': 'application/octet-stream',
      'X-Grid-N': String(GRID_N),
      'X-Min-C': String(MIN_C),
      'X-Max-C': String(MAX_C),
      'X-Z-Min': t.zmin.toFixed(4),
      'Cache-Control': 'public, max-age=86400',
    });
    res.send(t.buffer);
  } catch (err) {
    console.error('Erro ao gerar grade de relevo:', err);
    res.status(500).json({ error: 'Falha ao gerar grade de relevo' });
  }
});

app.get('/api/court-levels', (_req, res) => {
  try {
    const t = buildTerrainGrid();
    res.json(t.courtLevels || {});
  } catch {
    res.json({});
  }
});

app.get('/api/road-profiles', (_req, res) => {
  try {
    const t = buildTerrainGrid();
    res.set('Cache-Control', 'public, max-age=86400');
    res.json({ ways: t.smoothedRoadWays || [] });
  } catch {
    res.json({ ways: [] });
  }
});

app.get('/api/ortho-manifest', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=86400');
  res.json(getOrthoManifest());
});

app.get('/api/ortho-tile/:z/:x/:y', async (req, res) => {
  const z = Number(req.params.z);
  const x = Number(req.params.x);
  const y = Number(req.params.y);
  if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y) || z < 16 || z > 22) {
    res.status(400).end();
    return;
  }

  res.set('Access-Control-Allow-Origin', '*');

  if (z === 21 || z === 20) {
    const dir = z === 21 ? z21Dir : z20Dir;
    const fp = path.join(dir, `${x}_${y}.png`);
    if (fs.existsSync(fp)) {
      const st = fs.statSync(fp);
      if (st.size > 5000) {
        res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
        res.sendFile(fp);
        return;
      }
    }
    res.status(404).end();
    return;
  }

  const key = `${z}/${x}/${y}`;
  if (remoteTileCache.has(key)) {
    const cached = remoteTileCache.get(key);
    if (!cached) {
      res.status(404).end();
      return;
    }
    res.set({ 'Content-Type': cached.type, 'Cache-Control': 'public, max-age=86400' });
    res.send(cached.buf);
    return;
  }

  try {
    const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!resp.ok) {
      remoteTileCache.set(key, null);
      res.status(404).end();
      return;
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length <= 3200) {
      remoteTileCache.set(key, null);
      res.status(404).end();
      return;
    }
    const type = resp.headers.get('content-type') || 'image/jpeg';
    if (remoteTileCache.size < 250) remoteTileCache.set(key, { buf, type });
    res.set({ 'Content-Type': type, 'Cache-Control': 'public, max-age=86400' });
    res.send(buf);
  } catch {
    res.status(504).end();
  }
});

app.get('/api/maps-client-config', (_req, res) => {
  const apiKey = getGoogleMapsKey();
  res.set('Cache-Control', 'no-store');
  res.json({
    enabled: Boolean(apiKey) && !placesQuotaExceeded,
    apiKey: apiKey || '',
  });
});

app.get('/api/places-pedreira', async (_req, res) => {
  const apiKey = getGoogleMapsKey();
  if (!apiKey) {
    res.json({ enabled: false, quotaExceeded: false, places: [] });
    return;
  }
  if (cachedPlaces && Date.now() - cachedPlaces.ts < PLACE_CACHE_TTL_MS) {
    res.json({ enabled: !placesQuotaExceeded, quotaExceeded: placesQuotaExceeded, places: cachedPlaces.places });
    return;
  }
  if (placesQuotaExceeded) {
    res.status(429).json({ enabled: false, quotaExceeded: true, error: 'RESOURCE_EXHAUSTED', places: cachedPlaces?.places || [] });
    return;
  }
  if (placesBlockedError) {
    res.json({ enabled: false, quotaExceeded: false, places: [] });
    return;
  }

  const fieldMask =
    'places.id,places.displayName,places.location,places.photos,places.primaryTypeDisplayName,places.formattedAddress,places.googleMapsUri';
  const circles = [
    { latitude: -19.5926, longitude: -43.1957, radius: 340.0 },
    { latitude: -19.5956, longitude: -43.1948, radius: 360.0 },
    { latitude: -19.5912, longitude: -43.1920, radius: 380.0 },
    { latitude: -19.5955, longitude: -43.1905, radius: 380.0 },
  ];
  const textQueries = [
    'comercio loja mercado restaurante farmacia Bairro Pedreira Itabira MG',
    'escola igreja oficina bar padaria MG-462 Pedreira Itabira MG',
  ];
  const byId = new Map();

  const ingestPayload = (payload) => {
    for (const p of payload?.places || []) {
      if (!p?.id || !p?.location) continue;
      if (!byId.has(p.id)) {
        byId.set(p.id, normalizePlacePayload(p));
      }
    }
  };

  try {
    for (const c of circles) {
      const resp = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': fieldMask,
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
        body: JSON.stringify({
          locationRestriction: {
            circle: {
              center: { latitude: c.latitude, longitude: c.longitude },
              radius: c.radius,
            },
          },
          maxResultCount: 20,
          languageCode: 'pt-BR',
          regionCode: 'BR',
        }),
        signal: AbortSignal.timeout(6500),
      });

      const payload = await resp.json().catch(() => ({}));
      if (resp.status === 429 || payload?.error?.status === 'RESOURCE_EXHAUSTED') {
        placesQuotaExceeded = true;
        const partial = Array.from(byId.values());
        if (partial.length) cachedPlaces = { ts: Date.now(), places: partial };
        res.status(429).json({ enabled: false, quotaExceeded: true, error: 'RESOURCE_EXHAUSTED', places: partial });
        return;
      }
      if (resp.status === 403 || resp.status === 400) {
        placesBlockedError = true;
        res.status(resp.status).json({ enabled: false, quotaExceeded: false, error: payload?.error?.message || 'PLACES_ERROR', places: [] });
        return;
      }
      if (resp.ok) ingestPayload(payload);
    }

    for (const query of textQueries) {
      const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': fieldMask,
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
        body: JSON.stringify({
          textQuery: query,
          locationBias: {
            circle: {
              center: { latitude: LAT0, longitude: LON0 },
              radius: 750.0,
            },
          },
          maxResultCount: 20,
          languageCode: 'pt-BR',
          regionCode: 'BR',
        }),
        signal: AbortSignal.timeout(6500),
      });

      const payload = await resp.json().catch(() => ({}));
      if (resp.status === 429 || payload?.error?.status === 'RESOURCE_EXHAUSTED') {
        placesQuotaExceeded = true;
        const partial = Array.from(byId.values());
        if (partial.length) cachedPlaces = { ts: Date.now(), places: partial };
        res.status(429).json({ enabled: false, quotaExceeded: true, error: 'RESOURCE_EXHAUSTED', places: partial });
        return;
      }
      if (resp.status === 403 || resp.status === 400) {
        break;
      }
      if (resp.ok) ingestPayload(payload);
    }

    const places = Array.from(byId.values());
    cachedPlaces = { ts: Date.now(), places };
    res.json({ enabled: true, quotaExceeded: false, places });
  } catch {
    res.status(504).json({ enabled: false, quotaExceeded: false, places: cachedPlaces?.places || [] });
  }
});

app.get('/api/place-photo', async (req, res) => {
  const apiKey = getGoogleMapsKey();
  if (!apiKey) {
    res.status(503).json({ error: 'GOOGLE_MAPS_KEY_UNAVAILABLE' });
    return;
  }

  const photoName = String(req.query.name || '').trim();
  if (!/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(photoName)) {
    res.status(400).json({ error: 'INVALID_PHOTO_NAME' });
    return;
  }

  const maxW = Math.max(240, Math.min(800, Number(req.query.w) || 640));
  const cacheKey = `${photoName}@${maxW}`;
  const cached = placePhotoCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < PLACE_CACHE_TTL_MS) {
    if (cached.status !== 200) {
      res.status(cached.status).end();
      return;
    }
    res.set({
      'Content-Type': cached.type,
      'Cache-Control': 'private, max-age=1800',
    });
    res.send(cached.buf);
    return;
  }

  if (placesQuotaExceeded) {
    res.status(429).json({ error: 'RESOURCE_EXHAUSTED' });
    return;
  }

  try {
    const mediaUrl = `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${maxW}`;
    const resp = await fetch(mediaUrl, {
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(7500),
    });

    if (resp.status === 429) {
      placesQuotaExceeded = true;
      res.status(429).json({ error: 'RESOURCE_EXHAUSTED' });
      return;
    }
    if (resp.status === 403) {
      placesQuotaExceeded = true;
      res.status(429).json({ error: 'QUOTA_EXCEEDED' });
      return;
    }
    if (!resp.ok) {
      placePhotoCache.set(cacheKey, { status: 404, ts: Date.now() });
      res.status(404).end();
      return;
    }

    const buf = Buffer.from(await resp.arrayBuffer());
    const type = resp.headers.get('content-type') || 'image/jpeg';
    if (placePhotoCache.size >= 160) {
      const oldestKey = placePhotoCache.keys().next().value;
      placePhotoCache.delete(oldestKey);
    }
    placePhotoCache.set(cacheKey, { status: 200, type, buf, ts: Date.now() });
    res.set({
      'Content-Type': type,
      'Cache-Control': 'private, max-age=1800',
    });
    res.send(buf);
  } catch {
    res.status(504).end();
  }
});

const streetViewFacadeCache = new Map(); // key -> { status, type?, buf?, panoLat?, panoLon?, heading?, ts }
const streetViewMetaCache = new Map(); // key -> { status, panoLat?, panoLon?, panoId?, h0?, date?, hist?, neighbors?, ts }
const svEquirectFileCache = new Map(); // panoId -> { path, ts }
const SV_BROWSER_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SV_TMP_DIR = path.join(os.tmpdir(), 'pedreira_sv_tiles');
fs.mkdirSync(SV_TMP_DIR, { recursive: true });
let svRenderQueue = Promise.resolve();

async function fetchSvPhotometa({ lat, lon, panoId = '', radiusM = 55 }) {
  const safePano = /^[A-Za-z0-9_-]{8,80}$/.test(String(panoId || '').trim()) ? String(panoId).trim() : '';
  const metaKey = safePano ? `tm:pano:${safePano}` : `tm:ll:${Number(lat).toFixed(4)},${Number(lon).toFixed(4)}`;
  const cached = streetViewMetaCache.get(metaKey);
  if (cached && cached.source === 'tactile' && Date.now() - cached.ts < PLACE_CACHE_TTL_MS) {
    return cached;
  }

  let parsed = null;
  if (safePano) {
    const url = `https://www.google.com/maps/photometa/v1?authuser=0&hl=pt-BR&gl=br&pb=!1m4!1smaps_sv.tactile!11m2!2m1!1b1!2m2!1spt-BR!2sbr!3m3!1m2!1e2!2s${safePano}!4m57!1e1!1e2!1e3!1e4!1e5!1e6!1e8!1e12!2m1!1e1!4m1!1i48!5m1!1e1!5m1!1e2!6m1!1e1!6m1!1e2!9m36!1m3!1e2!2b1!3e2!1m3!1e2!2b0!3e3!1m3!1e3!2b1!3e2!1m3!1e3!2b0!3e3!1m3!1e8!2b0!3e3!1m3!1e1!2b0!3e3!1m3!1e4!2b0!3e3!1m3!1e10!2b1!3e2!1m3!1e10!2b0!3e3!2b1!4b1`;
    const r = await fetch(url, { headers: { 'User-Agent': SV_BROWSER_UA }, signal: AbortSignal.timeout(6000) });
    if (r.ok) {
      const txt = await r.text();
      if (txt.startsWith(")]}'")) {
        const doc = JSON.parse(txt.replace(/^\)\]\}'\n?/, ''));
        parsed = parsePhotometaRoot(doc?.[1]?.[0]);
      }
    }
  } else {
    const radii = radiusM > 20 ? [18, radiusM] : [radiusM];
    for (const rM of radii) {
      const r = await fetch(
        'https://maps.googleapis.com/$rpc/google.internal.maps.mapsjs.v1.MapsJsInternalService/SingleImageSearch',
        {
          method: 'POST',
          headers: { 'User-Agent': SV_BROWSER_UA, 'Content-Type': 'application/json+protobuf' },
          body: JSON.stringify([['apiv3'], [[null, null, Number(lat), Number(lon)], rM], null, [[1, 2, 3, 4, 8, 6]]]),
          signal: AbortSignal.timeout(6000),
        }
      );
      if (r.ok) {
        const doc = await r.json().catch(() => null);
        const cand = parsePhotometaRoot(doc?.[1]);
        if (cand && !cand.panoId.startsWith('CIHM')) {
          parsed = cand;
          break;
        }
        if (cand && !parsed) parsed = cand;
      }
    }
    if (parsed?.panoId?.startsWith('CIHM') && Array.isArray(parsed.neighbors)) {
      const roadNb = parsed.neighbors.find((n) => n.pid && !n.pid.startsWith('CIHM'));
      if (roadNb) {
        const nbMeta = await fetchSvPhotometa({ panoId: roadNb.pid }).catch(() => null);
        if (nbMeta?.status === 200) parsed = nbMeta;
      }
    }
  }

  const entry = parsed
    ? { status: 200, source: 'tactile', ...parsed, panoLat: parsed.plat, panoLon: parsed.plon, ts: Date.now() }
    : { status: 404, source: 'tactile', ts: Date.now() };
  if (streetViewMetaCache.size >= 400) {
    streetViewMetaCache.delete(streetViewMetaCache.keys().next().value);
  }
  streetViewMetaCache.set(metaKey, entry);
  return entry;
}

async function ensureSvEquirectFile(panoId) {
  const cached = svEquirectFileCache.get(panoId);
  if (cached && fs.existsSync(cached.path)) return cached.path;

  const eqPath = path.join(SV_TMP_DIR, `eq_${panoId}.jpg`);
  if (!fs.existsSync(eqPath)) {
    const tileCoords = [];
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 4; x++) tileCoords.push({ x, y });
    }
    const tilePaths = await Promise.all(
      tileCoords.map(async ({ x, y }) => {
        const u = `https://streetviewpixels-pa.googleapis.com/v1/tile?cb_client=maps_sv.tactile&panoid=${encodeURIComponent(panoId)}&x=${x}&y=${y}&zoom=2&nbt=1&fover=2`;
        const resp = await fetch(u, { headers: { 'User-Agent': SV_BROWSER_UA }, signal: AbortSignal.timeout(5500) });
        if (!resp.ok) throw new Error(`TILE_${resp.status}`);
        const tp = path.join(SV_TMP_DIR, `t_${panoId}_${x}_${y}.jpg`);
        fs.writeFileSync(tp, Buffer.from(await resp.arrayBuffer()));
        return tp;
      })
    );
    try {
      const args = [
        '-y',
        ...tilePaths.flatMap((t) => ['-i', t]),
        '-filter_complex',
        '[0][1][2][3]hstack=inputs=4[top];[4][5][6][7]hstack=inputs=4[bot];[top][bot]vstack=inputs=2',
        '-q:v',
        '2',
        eqPath,
      ];
      await execFileAsync('ffmpeg', args, { timeout: 10000 });
    } finally {
      for (const tp of tilePaths) {
        try { fs.unlinkSync(tp); } catch { /* ignore */ }
      }
    }
  }

  if (svEquirectFileCache.size >= 24) {
    const oldestKey = svEquirectFileCache.keys().next().value;
    const oldEnt = svEquirectFileCache.get(oldestKey);
    svEquirectFileCache.delete(oldestKey);
    if (oldEnt?.path && fs.existsSync(oldEnt.path)) {
      try { fs.unlinkSync(oldEnt.path); } catch { /* ignore */ }
    }
  }
  svEquirectFileCache.set(panoId, { path: eqPath, ts: Date.now() });
  return eqPath;
}

function enqueueSvRender(fn) {
  const next = svRenderQueue.then(fn, fn);
  svRenderQueue = next.catch(() => {});
  return next;
}

async function renderSvTileCrop({ panoId, headingDeg, h0Deg, pitchDeg = 6, hFov = 74, w = 640, h = 400 }) {
  return enqueueSvRender(async () => {
    const eqPath = await ensureSvEquirectFile(panoId);
    const yawDeg = wrapYawDeg(headingDeg, h0Deg);
    const vFov = Math.max(30, Math.min(82, Math.round((hFov * h) / w)));
    const outPath = path.join(SV_TMP_DIR, `crop_${panoId}_${Math.round(yawDeg)}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.jpg`);
    try {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          eqPath,
          '-vf',
          `v360=input=equirect:output=flat:yaw=${yawDeg.toFixed(2)}:pitch=${Number(pitchDeg).toFixed(1)}:h_fov=${hFov}:v_fov=${vFov}:w=${w}:h=${h}`,
          '-q:v',
          '3',
          outPath,
        ],
        { timeout: 8000 }
      );
      return fs.readFileSync(outPath);
    } finally {
      try { fs.unlinkSync(outPath); } catch { /* ignore */ }
    }
  });
}

app.get('/api/streetview-history', async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    res.status(400).json({ error: 'INVALID_COORDS' });
    return;
  }
  const targetLat = Number.isFinite(Number(req.query.targetLat)) ? Number(req.query.targetLat) : lat;
  const targetLon = Number.isFinite(Number(req.query.targetLon)) ? Number(req.query.targetLon) : lon;
  const maxDist = Math.max(20, Math.min(85, Number.isFinite(Number(req.query.maxDist)) ? Number(req.query.maxDist) : 48));

  try {
    const primary = await fetchSvPhotometa({ lat, lon, radiusM: Math.min(60, maxDist) });
    if (!primary || primary.status !== 200) {
      res.json({ panoId: '', items: [] });
      return;
    }
    // Incluir até 3 vizinhos laterais mais próximos ao alvo na mesma rua para ângulos oblíquos + anos históricos
    const nearbyNeighbors = (primary.neighbors || [])
      .filter((nb) => nb.pid !== primary.panoId)
      .map((nb) => ({ ...nb, dTarget: distMetersApprox(targetLat, targetLon, nb.lat, nb.lon) }))
      .filter((nb) => nb.dTarget <= maxDist)
      .sort((a, b) => a.dTarget - b.dTarget)
      .slice(0, 3);
    const neighborMetas = await Promise.all(
      nearbyNeighbors.map((nb) => fetchSvPhotometa({ panoId: nb.pid }).catch(() => null))
    );
    const items = buildHistoryItems(primary, neighborMetas, targetLat, targetLon, maxDist);
    res.set('Cache-Control', 'private, max-age=1800');
    res.json({ panoId: primary.panoId, date: primary.date, items });
  } catch {
    res.status(504).json({ panoId: '', items: [] });
  }
});

app.get('/api/streetview-facade', async (req, res) => {
  const apiKey = getGoogleMapsKey();
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    res.status(400).json({ error: 'INVALID_COORDS' });
    return;
  }
  const reqPanoId = String(req.query.pano || '').trim();
  const safePanoId = /^[A-Za-z0-9_-]{8,80}$/.test(reqPanoId) ? reqPanoId : '';
  const targetLat = Number.isFinite(Number(req.query.targetLat)) ? Number(req.query.targetLat) : lat;
  const targetLon = Number.isFinite(Number(req.query.targetLon)) ? Number(req.query.targetLon) : lon;
  const fallbackHeading = Number.isFinite(Number(req.query.heading)) ? Math.round(Number(req.query.heading)) : 0;
  const fov = Math.max(48, Math.min(100, Number.isFinite(Number(req.query.fov)) ? Math.round(Number(req.query.fov)) : 74));
  const pitch = Math.max(-12, Math.min(22, Number.isFinite(Number(req.query.pitch)) ? Math.round(Number(req.query.pitch)) : 6));
  const maxPanoDist = Math.max(18, Math.min(85, Number.isFinite(Number(req.query.maxDist)) ? Number(req.query.maxDist) : 62));
  const headBucket = Math.round(((fallbackHeading % 360) + 360) % 360 / 6) * 6;

  const cacheKey = safePanoId
    ? `pano:${safePanoId}:${targetLat.toFixed(5)},${targetLon.toFixed(5)}@${headBucket}:${fov}:${pitch}`
    : `${lat.toFixed(5)},${lon.toFixed(5)}->${targetLat.toFixed(5)},${targetLon.toFixed(5)}@${headBucket}:${fov}:${pitch}`;
  const cached = streetViewFacadeCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < PLACE_CACHE_TTL_MS) {
    if (cached.status !== 200) {
      res.status(cached.status).end();
      return;
    }
    res.set({
      'Content-Type': cached.type,
      'Cache-Control': 'private, max-age=1800',
      'X-SV-Heading': String(cached.heading ?? fallbackHeading),
      'X-SV-Date': String(cached.date || ''),
      'X-SV-Pano-Id': String(cached.panoId || ''),
    });
    res.send(cached.buf);
    return;
  }

  try {
    // Tenta Static Street View API apenas se habilitada e sem pano específico; caso contrário usa fluxo de tiles + projeção
    if (apiKey && !placesQuotaExceeded && Date.now() >= streetViewDeniedUntil && !safePanoId) {
      const metaKey = `${lat.toFixed(4)},${lon.toFixed(4)}`;
      let meta = streetViewMetaCache.get(metaKey);
      if (!meta || Date.now() - meta.ts >= PLACE_CACHE_TTL_MS) {
        const metaParams = new URLSearchParams({
          location: `${lat},${lon}`,
          radius: '55',
          source: 'outdoor',
          key: apiKey,
          solution_id: 'gmp_mcp_codeassist_v1_aistudio',
        });
        const metaResp = await fetch(`https://maps.googleapis.com/maps/api/streetview/metadata?${metaParams.toString()}`, {
          signal: AbortSignal.timeout(4500),
        });
        const rawMeta = await metaResp.json().catch(() => null);
        if (rawMeta?.status === 'REQUEST_DENIED') {
          streetViewDeniedUntil = Date.now() + 60 * 60 * 1000;
        } else if (rawMeta?.status === 'OVER_QUERY_LIMIT') {
          placesQuotaExceeded = true;
        } else if (rawMeta?.status === 'OK' && rawMeta.location) {
          meta = {
            status: 200,
            panoId: rawMeta.pano_id || '',
            date: rawMeta.date || '',
            panoLat: Number(rawMeta.location.lat),
            panoLon: Number(rawMeta.location.lng),
            ts: Date.now(),
          };
          streetViewMetaCache.set(metaKey, meta);
        }
      }
      if (meta?.status === 200) {
        const pLat = meta.panoLat;
        const pLon = meta.panoLon;
        const distFromPano = distMetersApprox(pLat, pLon, targetLat, targetLon);
        if (distFromPano <= maxPanoDist) {
          const heading = distFromPano > 2.2 ? computeBearingDeg(pLat, pLon, targetLat, targetLon) : fallbackHeading;
          const imgLocation = meta.panoId ? { pano: meta.panoId } : { location: `${pLat},${pLon}` };
          const imgParams = new URLSearchParams({
            size: '640x400',
            ...imgLocation,
            heading: String(Math.round(heading)),
            fov: String(fov),
            pitch: String(pitch),
            source: 'outdoor',
            return_error_code: 'true',
            key: apiKey,
            solution_id: 'gmp_mcp_codeassist_v1_aistudio',
          });
          const imgResp = await fetch(`https://maps.googleapis.com/maps/api/streetview?${imgParams.toString()}`, {
            signal: AbortSignal.timeout(6500),
          });
          if (imgResp.ok) {
            const buf = Buffer.from(await imgResp.arrayBuffer());
            const type = imgResp.headers.get('content-type') || 'image/jpeg';
            if (streetViewFacadeCache.size >= 280) {
              streetViewFacadeCache.delete(streetViewFacadeCache.keys().next().value);
            }
            streetViewFacadeCache.set(cacheKey, {
              status: 200,
              type,
              buf,
              panoLat: pLat,
              panoLon: pLon,
              panoId: meta.panoId || '',
              date: meta.date || '',
              heading: Math.round(heading),
              ts: Date.now(),
            });
            res.set({
              'Content-Type': type,
              'Cache-Control': 'private, max-age=1800',
              'X-SV-Heading': String(Math.round(heading)),
              'X-SV-Date': String(meta.date || ''),
              'X-SV-Pano-Id': String(meta.panoId || ''),
            });
            res.send(buf);
            return;
          }
        }
      }
    }

    // Fallback de alta qualidade via panorama equiretangular oficial (suporta ?pano= histórico e ângulos exatos)
    const meta = await fetchSvPhotometa({ lat, lon, panoId: safePanoId, radiusM: 55 });
    if (!meta || meta.status !== 200 || !meta.panoId) {
      streetViewFacadeCache.set(cacheKey, { status: 404, ts: Date.now() });
      res.status(404).end();
      return;
    }

    const pLat = meta.panoLat;
    const pLon = meta.panoLon;
    const distFromPano = distMetersApprox(pLat, pLon, targetLat, targetLon);
    if (!safePanoId && distFromPano > maxPanoDist) {
      streetViewFacadeCache.set(cacheKey, { status: 404, ts: Date.now() });
      res.status(404).end();
      return;
    }

    const heading = distFromPano > 2.2 ? computeBearingDeg(pLat, pLon, targetLat, targetLon) : fallbackHeading;
    const buf = await renderSvTileCrop({
      panoId: meta.panoId,
      headingDeg: heading,
      h0Deg: meta.h0 || 0,
      pitchDeg: pitch,
      hFov: fov,
    });
    const type = 'image/jpeg';
    if (streetViewFacadeCache.size >= 280) {
      streetViewFacadeCache.delete(streetViewFacadeCache.keys().next().value);
    }
    streetViewFacadeCache.set(cacheKey, {
      status: 200,
      type,
      buf,
      panoLat: pLat,
      panoLon: pLon,
      panoId: meta.panoId,
      date: meta.date || '',
      heading: Math.round(heading),
      ts: Date.now(),
    });
    res.set({
      'Content-Type': type,
      'Cache-Control': 'private, max-age=1800',
      'X-SV-Heading': String(Math.round(heading)),
      'X-SV-Date': String(meta.date || ''),
      'X-SV-Pano-Id': String(meta.panoId),
      'X-SV-Source': 'tiles-v360',
    });
    res.send(buf);
  } catch (err) {
    const code = /^TILE_4\d\d$/.test(String(err?.message || '')) ? 404 : 504;
    res.status(code).end();
  }
});

app.get('/api/osm-pois', async (_req, res) => {
  if (cachedOsmPois && Date.now() - cachedOsmPois.ts < OSM_CACHE_TTL_MS) {
    res.json({ pois: cachedOsmPois.pois, source: cachedOsmPois.source });
    return;
  }

  const bbox = '-19.6015,-43.2015,-19.5875,-43.1865';
  const query = `[out:json][timeout:8];(node["name"](${bbox});way["name"](${bbox});node["shop"](${bbox});way["shop"](${bbox});node["amenity"](${bbox});way["amenity"](${bbox}););out center tags;`;
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ];

  const byKey = new Map();
  let source = 'local';

  for (const ep of endpoints) {
    try {
      const resp = await fetch(ep, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'Pedreira3D-Itabira/1.0',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(7500),
      });
      if (!resp.ok) continue;
      const data = await resp.json().catch(() => null);
      if (!data || !Array.isArray(data.elements)) continue;
      source = 'overpass';

      for (const el of data.elements) {
        const tags = el?.tags || {};
        if (tags.highway && !tags.bus && tags.highway !== 'bus_stop') continue;
        if (!tags.name && !tags.shop && !tags.amenity && !tags.craft && !tags.office && !tags.leisure) continue;
        if (tags.place === 'suburb' || tags.place === 'neighbourhood') continue;
        const lat = Number(el.lat ?? el.center?.lat);
        const lon = Number(el.lon ?? el.center?.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        const cat =
          tags.shop ||
          tags.amenity ||
          tags.craft ||
          tags.office ||
          tags.tourism ||
          tags.leisure ||
          (tags.highway === 'bus_stop' ? 'Ponto de Ônibus' : 'Local');
        const name = tags.name || `${cat} (OSM)`;
        const key = `${el.type}_${el.id}`;
        const addrParts = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean);
        byKey.set(key, {
          id: `osm_${key}`,
          name,
          category: String(cat).replace(/_/g, ' '),
          address: addrParts.join(', '),
          lat,
          lon,
          source: 'osm',
          wikimedia: tags.wikimedia_commons || tags.image || '',
        });
      }
      if (byKey.size > 0) break;
    } catch {
      // Tenta próximo servidor Overpass ou segue com fallback local
    }
  }

  const pois = Array.from(byKey.values());
  cachedOsmPois = { ts: Date.now(), pois, source };
  res.json({ pois, source });
});

app.get('/api/mapillary-images', async (_req, res) => {
  const token = getMapillaryToken();
  if (!token) {
    res.json({ enabled: false, configured: false, images: [] });
    return;
  }
  if (cachedMapillary && Date.now() - cachedMapillary.ts < MAPILLARY_CACHE_TTL_MS) {
    res.json({ enabled: true, configured: true, images: cachedMapillary.images });
    return;
  }

  const bboxes = [
    '-43.2008,-19.6008,-43.1938,-19.5880',
    '-43.1938,-19.6008,-43.1868,-19.5880',
  ];
  const byId = new Map();
  try {
    for (const bbox of bboxes) {
      const url = `https://graph.mapillary.com/images?access_token=${encodeURIComponent(token)}&bbox=${bbox}&fields=id,captured_at,compass_angle,computed_geometry,thumb_1024_url,thumb_256_url&limit=80`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!resp.ok) continue;
      const json = await resp.json().catch(() => null);
      for (const item of json?.data || []) {
        const coords = item?.computed_geometry?.coordinates;
        if (!item?.id || !Array.isArray(coords) || coords.length < 2) continue;
        byId.set(item.id, {
          id: `mly_${item.id}`,
          lon: Number(coords[0]),
          lat: Number(coords[1]),
          compassAngle: Number(item.compass_angle || 0),
          capturedAt: item.captured_at || null,
          thumbUrl: item.thumb_1024_url || item.thumb_256_url || '',
          thumbSmallUrl: item.thumb_256_url || item.thumb_1024_url || '',
        });
      }
    }
    const images = Array.from(byId.values());
    cachedMapillary = { ts: Date.now(), images };
    res.json({ enabled: true, configured: true, images });
  } catch {
    res.json({ enabled: false, configured: true, images: cachedMapillary?.images || [] });
  }
});

app.get('/api/kartaview-images', async (_req, res) => {
  if (cachedKartaView && Date.now() - cachedKartaView.ts < KARTAVIEW_CACHE_TTL_MS) {
    res.json({ enabled: true, images: cachedKartaView.images });
    return;
  }

  const circles = [
    { lat: -19.5926, lng: -43.1958, radius: 500 },
    { lat: -19.5948, lng: -43.1938, radius: 500 },
    { lat: -19.5912, lng: -43.1916, radius: 500 },
  ];
  const byId = new Map();

  try {
    await Promise.all(
      circles.map(async (c) => {
        try {
          const url = `https://api.kartaview.org/2.0/photo/?lat=${c.lat}&lng=${c.lng}&radius=${c.radius}&zoomLevel=16&join=sequence`;
          const resp = await fetch(url, { signal: AbortSignal.timeout(5500) });
          if (!resp.ok) return;
          const json = await resp.json().catch(() => null);
          const list = json?.result?.data;
          if (!Array.isArray(list)) return;

          for (const item of list) {
            const pLat = Number(item?.lat ?? item?.latan);
            const pLon = Number(item?.lng ?? item?.lon);
            const thumbUrl = item?.photoLowResUrl || item?.photoHighResUrl || item?.fileurlLTh || item?.fileurlProc || '';
            if (!item?.id || !Number.isFinite(pLat) || !Number.isFinite(pLon) || !thumbUrl) continue;
            byId.set(String(item.id), {
              id: `kv_${item.id}`,
              sequenceId: item.sequenceId || null,
              lat: pLat,
              lon: pLon,
              compassAngle: Number(item.heading ?? item.compassAngle ?? 0),
              capturedAt: item.capturedAt || item.shotDate || null,
              thumbUrl,
              fullUrl: item.photoHighResUrl || item.fileurlProc || thumbUrl,
              viewerUrl: `https://kartaview.org/details/${item.sequenceId || ''}/${item.sequenceIndex || 0}`,
              source: 'KartaView',
            });
          }
        } catch {
          // Segue com os demais círculos de busca
        }
      })
    );

    const images = Array.from(byId.values());
    cachedKartaView = { ts: Date.now(), images };
    res.json({ enabled: true, images });
  } catch {
    res.json({ enabled: false, images: cachedKartaView?.images || [] });
  }
});

app.get('/api/fachadas', (_req, res) => {
  try {
    if (!fs.existsSync(fachadasDir)) {
      res.json([]);
      return;
    }
    const out = [];
    for (const entry of fs.readdirSync(fachadasDir)) {
      const dir = path.join(fachadasDir, entry);
      if (!fs.statSync(dir).isDirectory()) continue;
      const manPath = path.join(dir, 'manifest.json');
      const laudoPath = path.join(dir, 'laudo.json');
      const texPath = path.join(dir, 'fachada.png');
      if (!fs.existsSync(manPath) || !fs.existsSync(laudoPath) || !fs.existsSync(texPath)) continue;
      const man = JSON.parse(fs.readFileSync(manPath, 'utf8'));
      const laudo = JSON.parse(fs.readFileSync(laudoPath, 'utf8'));
      const pf = laudo.parede_final || {};
      const dirFiles = fs.readdirSync(dir);
      const panos = (man.panos || []).map((p) => ({
        pano_id: p.pano_id || '',
        lat: Number(p.lat),
        lon: Number(p.lon),
        date: p.date || '',
        dist_aresta_m: p.dist_aresta_m ?? null,
      }));
      const defaultDate = panos.find((p) => p.date)?.date || '2025-08';
      const vistas = [];
      for (const fname of dirFiles.sort()) {
        const vm = fname.match(/^v(\d+)_([^_]+)_(-?\d+)h_(-?\d+)p\.(jpe?g|png)$/i);
        if (vm) {
          const matchedPano = panos.find((p) => p.pano_id && p.pano_id.startsWith(vm[2]));
          vistas.push({
            file: fname,
            url: `fachadas/${entry}/${fname}`,
            panoIdPrefix: vm[2],
            panoId: matchedPano?.pano_id || '',
            heading: Number(vm[3]),
            pitch: Number(vm[4]),
            date: matchedPano?.date || defaultDate,
          });
        }
      }
      if (dirFiles.includes('retificada.png')) {
        vistas.push({
          file: 'retificada.png',
          url: `fachadas/${entry}/retificada.png`,
          panoId: panos[0]?.pano_id || '',
          heading: 0,
          pitch: 0,
          date: defaultDate,
          isRectified: true,
        });
      }
      out.push({
        building_id: man.building_id || entry,
        rua: man.rua || 'Rua do Bairro',
        nivel: pf.nivel || laudo.nivel || 'C',
        aresta_local_m: man.aresta_local_m,
        comprimento_aresta_m: man.comprimento_aresta_m,
        altura_m: pf.altura_m || man.altura_parede_suposta_m || 3.2,
        altura_no_a_m: pf.altura_no_a_m || pf.altura_m || 3.2,
        altura_no_b_m: pf.altura_no_b_m || pf.altura_m || 3.2,
        banda_textura_m: pf.banda_textura_m || pf.altura_m || 3.2,
        declive_m: pf.declive_m || 0,
        cota_base_m: pf.cota_base_m ?? man.cota_base_m ?? 0,
        captureDate: defaultDate,
        panos,
        vistas,
        textura: `fachadas/${entry}/fachada.png`,
      });
    }
    out.sort((a, b) => (a.nivel === b.nivel ? a.rua.localeCompare(b.rua, 'pt-BR') : a.nivel.localeCompare(b.nivel)));
    res.json(out);
  } catch (err) {
    console.error('Erro ao ler fachadas:', err);
    res.status(500).json({ error: 'Falha ao carregar fachadas' });
  }
});

// ── Multi-Map GIS (IDE-Sisema MG: CEMIG/ONS, SAAE/DO2 Hidrografia, Geologia, Solos, Wayback) ──
const WFS_BASE = 'https://geoserver.meioambiente.mg.gov.br/IDE/ows';
const PEDREIRA_BBOX_WFS = '-43.214,-19.612,-43.176,-19.578';

async function fetchWfsFeatures(typeName, bbox = PEDREIRA_BBOX_WFS, maxFeatures = 60) {
  const url =
    `${WFS_BASE}?service=WFS&version=1.1.0&request=GetFeature` +
    `&typeName=${encodeURIComponent(typeName)}` +
    `&outputFormat=application/json&srsName=EPSG:4326` +
    `&bbox=${bbox},EPSG:4326&maxFeatures=${maxFeatures}`;
  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(8500) });
    if (!resp.ok) return [];
    const json = await resp.json().catch(() => null);
    return Array.isArray(json?.features) ? json.features : [];
  } catch {
    return [];
  }
}

function wgsRingToLocal(ring) {
  if (!Array.isArray(ring)) return [];
  const out = [];
  for (const pt of ring) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const [mx, my] = lonLatToLocal(Number(pt[0]), Number(pt[1]));
    if (Number.isFinite(mx) && Number.isFinite(my)) {
      out.push([Math.round(mx * 100) / 100, Math.round(my * 100) / 100]);
    }
  }
  return out;
}

function extractLocalLines(geom) {
  if (!geom) return [];
  if (geom.type === 'LineString') return [wgsRingToLocal(geom.coordinates)].filter((l) => l.length >= 2);
  if (geom.type === 'MultiLineString') return (geom.coordinates || []).map(wgsRingToLocal).filter((l) => l.length >= 2);
  return [];
}

function extractLocalPolygons(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return [(geom.coordinates || []).map(wgsRingToLocal).filter((r) => r.length >= 3)].filter((p) => p.length);
  if (geom.type === 'MultiPolygon') {
    return (geom.coordinates || []).map((poly) => poly.map(wgsRingToLocal).filter((r) => r.length >= 3)).filter((p) => p.length);
  }
  return [];
}

function extractPointLonLat(geom) {
  if (!geom) return null;
  if (geom.type === 'Point' && Array.isArray(geom.coordinates)) return [Number(geom.coordinates[0]), Number(geom.coordinates[1])];
  if (geom.type === 'MultiPoint' && Array.isArray(geom.coordinates?.[0])) return [Number(geom.coordinates[0][0]), Number(geom.coordinates[0][1])];
  return null;
}

async function getWaybackReleases() {
  if (cachedWaybackReleases && Date.now() - cachedWaybackReleases.ts < GIS_CACHE_TTL_MS) {
    return cachedWaybackReleases.releases;
  }
  try {
    const resp = await fetch('https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json', {
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) return [];
    const cfg = await resp.json();
    const byYear = new Map();
    for (const [releaseId, info] of Object.entries(cfg || {})) {
      const title = String(info?.itemTitle || '');
      const ym = title.match(/(20\d{2})-(\d{2})-(\d{2})/);
      if (!ym || !info?.itemURL) continue;
      const year = ym[1];
      const dateStr = `${ym[1]}-${ym[2]}-${ym[3]}`;
      const existing = byYear.get(year);
      if (!existing || dateStr > existing.date) {
        byYear.set(year, {
          releaseId: String(releaseId),
          year,
          date: dateStr,
          title: `Satélite Histórico ${dateStr}`,
          itemURL: String(info.itemURL),
        });
      }
    }
    const releases = Array.from(byYear.values()).sort((a, b) => b.year.localeCompare(a.year));
    cachedWaybackReleases = { ts: Date.now(), releases };
    return releases;
  } catch {
    return cachedWaybackReleases?.releases || [];
  }
}

async function buildGisLayersPayload() {
  if (cachedGisLayers && Date.now() - cachedGisLayers.ts < GIS_CACHE_TTL_MS) {
    return cachedGisLayers.data;
  }

  let geoportalSig = null;
  try {
    const gpPath = path.join(saidaDir, 'referencias_satelite', 'geoportal_camadas_sig_pedreira.json');
    if (fs.existsSync(gpPath)) {
      const raw = JSON.parse(fs.readFileSync(gpPath, 'utf8'));
      geoportalSig = {
        fonte: raw.fonte || 'Geoportal Itabira 1:1000',
        dataConsulta: raw.data_consulta || '',
        camadas: (raw.camadas || []).map((c) => ({
          layer: c.layer,
          descricao: c.descricao || c.layer,
          feicoes: c.feicoes ?? c.count ?? 0,
        })),
      };
    }
  } catch {
    // Segue sem metadados extras
  }

  const [
    distribuidoraFeats,
    linhasTransFeats,
    mapcarTransLinFeats,
    mapcarTransPolFeats,
    hidroLinFeats,
    drenagemMapcarFeats,
    nascentesFeats,
    appsPolFeats,
    recHidricosFeats,
    baciaFeats,
    geologiaFeats,
    geomorfFeats,
    solosFeats,
    erosaoFeats,
    altimetriaFeats,
    waybackReleases,
  ] = await Promise.all([
    fetchWfsFeatures('IDE:ide_0501_mg_distribuidoras_energia_pol', PEDREIRA_BBOX_WFS, 8),
    fetchWfsFeatures('IDE:ide_0501_mg_linhas_transmissao_ons_lin', '-43.25,-19.63,-43.14,-19.55', 25),
    fetchWfsFeatures('IDE:ide_210603_mg_svm_linha_transmissao_mapcar_os11_lin', PEDREIRA_BBOX_WFS, 35),
    fetchWfsFeatures('IDE:ide_210603_mg_svm_faixa_linha_transmissao_mapcar_os11_pol', PEDREIRA_BBOX_WFS, 15),
    fetchWfsFeatures('IDE:ide_240901_do2_hidrografia_fbds_lin', PEDREIRA_BBOX_WFS, 60),
    fetchWfsFeatures('IDE:ide_210603_mg_hid_trecho_drenagem_mapcar_os12_lin', PEDREIRA_BBOX_WFS, 60),
    fetchWfsFeatures('IDE:ide_240903_mg_nascentes_fbds_pto', PEDREIRA_BBOX_WFS, 60),
    fetchWfsFeatures('IDE:ide_240905_do2_apps_fbds_pol', PEDREIRA_BBOX_WFS, 35),
    fetchWfsFeatures('IDE:ide_2103_mg_uso_insignificante_recursos_hidricos_pto', '-43.24,-19.62,-43.16,-19.56', 25),
    fetchWfsFeatures('IDE:ide_1108_mg_circunscricoes_hidrograficas_pol', PEDREIRA_BBOX_WFS, 6),
    fetchWfsFeatures('IDE:ide_1701_mg_mapa_geologico_pol', PEDREIRA_BBOX_WFS, 18),
    fetchWfsFeatures('IDE:ide_0203_mg_geomorfologia_ibge_pol', PEDREIRA_BBOX_WFS, 8),
    fetchWfsFeatures('IDE:ide_1502_mg_mapa_solos_pol', PEDREIRA_BBOX_WFS, 12),
    fetchWfsFeatures('IDE:ide_1705_mg_risco_erosao_pol', PEDREIRA_BBOX_WFS, 8),
    fetchWfsFeatures('IDE:ide_1001_mg_rede_altimetrica_pto', '-43.26,-19.66,-43.14,-19.54', 12),
    getWaybackReleases(),
  ]);

  // Infraestrutura elétrica real OSM mapeada no Bairro Pedreira (Subestação Itabira 2, LTs 230kV/69kV, torres & pórticos)
  let osmSubstation = null;
  const osmPowerLines = [];
  const osmPowerTowers = [];
  try {
    const infraPath = path.join(saidaDir, 'referencias_satelite', 'osm_infra_pedreira.json');
    if (fs.existsSync(infraPath)) {
      const infraDoc = JSON.parse(fs.readFileSync(infraPath, 'utf8'));
      const infraEls = Array.isArray(infraDoc) ? infraDoc : infraDoc.elements || [];
      for (const el of infraEls) {
        if (el?.type === 'way' && el.tags?.power === 'substation' && Array.isArray(el.geometry)) {
          const pts = el.geometry.map((g) => {
            const [mx, my] = lonLatToLocal(g.lon, g.lat);
            return [Math.round(mx * 100) / 100, Math.round(my * 100) / 100];
          });
          if (pts.length >= 3) {
            osmSubstation = {
              id: el.id,
              name: el.tags.name || 'Subestação Itabira 2',
              operator: el.tags.operator || 'CEMIG',
              voltageKv: Math.round(Number(el.tags.voltage || 230000) / 1000),
              pts,
            };
          }
        } else if (el?.type === 'way' && (el.tags?.power === 'line' || el.tags?.power === 'minor_line') && Array.isArray(el.geometry)) {
          const pts = el.geometry.map((g) => {
            const [mx, my] = lonLatToLocal(g.lon, g.lat);
            return [Math.round(mx * 100) / 100, Math.round(my * 100) / 100];
          });
          if (pts.length >= 2) {
            const vNum = Number(String(el.tags.voltage || '').split(';')[0]);
            osmPowerLines.push({
              id: el.id,
              name: el.tags.name || `Linha CEMIG #${el.id}`,
              voltageKv: Number.isFinite(vNum) && vNum > 0 ? Math.round(vNum / 1000) : 69,
              pts,
            });
          }
        } else if (el?.type === 'node' && (el.tags?.power === 'tower' || el.tags?.power === 'portal') && el.lat != null && el.lon != null) {
          const [mx, my] = lonLatToLocal(el.lon, el.lat);
          osmPowerTowers.push({
            id: el.id,
            kind: el.tags.power,
            mx: Math.round(mx * 100) / 100,
            my: Math.round(my * 100) / 100,
          });
        }
      }
    }
  } catch {
    // Segue sem cache OSM local de alta tensão
  }

  const distribuidora = distribuidoraFeats.map((f) => ({
    empresa: f.properties?.nom_agente || f.properties?.sigla_agen || f.properties?.concession || 'CEMIG Distribuição',
    municipio: f.properties?.municipio || f.properties?.nom_munic || 'Itabira',
    sigla: f.properties?.sigla || 'CEMIG-D',
  }));

  const transmissionLines = linhasTransFeats.map((f) => {
    const p = f.properties || {};
    return {
      nome: p.nom_linhad || p.nome || p.lin_trans || 'Linha de Transmissão ONS',
      concessionaria: p.concession || p.nom_conces || 'CEMIG / ONS',
      tensaoKv: Number(p.tensao || p.vl_tensao || 0) || null,
      lines: extractLocalLines(f.geometry),
    };
  });

  const mapcarLines = mapcarTransLinFeats.map((f) => {
    const p = f.properties || {};
    return {
      nome: p.nome || p.descr || 'Linha MAPCAR 1:25k',
      tensaoKv: Number(p.tensao_kv || p.tensao || 230) || 230,
      lines: extractLocalLines(f.geometry),
    };
  });

  const mapcarCorridors = mapcarTransPolFeats.map((f) => ({
    faixaM: Number(f.properties?.faixa_ || 35) || 35,
    polygons: extractLocalPolygons(f.geometry),
  }));

  const drenagemMapcar = drenagemMapcarFeats.map((f) => ({
    nome: f.properties?.nome || 'Drenagem Natural (IDE-MG)',
    lines: extractLocalLines(f.geometry),
  }));

  const hydroLines = hidroLinFeats.map((f) => {
    const p = f.properties || {};
    return {
      tipo: p.hidrografia || p.tipo || "Curso d'água (FBDS)",
      compM: Number(p.comp_m || 0) || 0,
      lines: extractLocalLines(f.geometry),
    };
  });

  const nascentes = nascentesFeats
    .map((f) => {
      const pt = extractPointLonLat(f.geometry);
      if (!pt) return null;
      const [mx, my] = lonLatToLocal(pt[0], pt[1]);
      return {
        lon: pt[0],
        lat: pt[1],
        mx: Math.round(mx * 100) / 100,
        my: Math.round(my * 100) / 100,
        municipio: f.properties?.municipio || 'Itabira',
      };
    })
    .filter(Boolean);

  const appZones = appsPolFeats.map((f) => ({
    appM: Number(f.properties?.app_m || 30),
    areaHa: Number(f.properties?.area_ha || 0),
    polygons: extractLocalPolygons(f.geometry),
  }));

  const recursosHidricos = recHidricosFeats
    .map((f) => {
      const pt = extractPointLonLat(f.geometry);
      if (!pt) return null;
      const [mx, my] = lonLatToLocal(pt[0], pt[1]);
      const p = f.properties || {};
      return {
        lon: pt[0],
        lat: pt[1],
        mx: Math.round(mx * 100) / 100,
        my: Math.round(my * 100) / 100,
        certificado: p.numcert_4 || p.num_certif || 'Uso cadastrado IGAM',
        data: p.dtpub_4 || '',
        municipio: p.municipio || 'Itabira',
      };
    })
    .filter(Boolean);

  const bacia = baciaFeats.map((f) => ({
    codigo: f.properties?.cod_ch || f.properties?.sigla || 'DO2',
    nome: f.properties?.nom_ch || f.properties?.nome || 'Bacia do Rio Piracicaba (DO2)',
  }));

  const geologia = geologiaFeats.map((f) => {
    const p = f.properties || {};
    return {
      sigla: p.sigla_unid || '',
      unidade: p.nome_unid || p.unidade || p.litologia || 'Unidade Geológica',
      era: p.era_max || p.idade_max || '',
      litologia: p.litol_1 || p.rocha || '',
    };
  });

  const geomorfologia = geomorfFeats.map((f) => {
    const p = f.properties || {};
    return {
      dominio: p.nom_domi || p.dominio || p.nome_unid || '',
      unidade: p.nom_unid || p.compart || p.relevo || '',
    };
  });

  const solos = solosFeats.map((f) => {
    const p = f.properties || {};
    return {
      classe: p.desc_solo || p.legenda || p.classe || p.nom_solo || 'Latossolo / Argissolo',
      sigla: p.sigla || p.cod_solo || '',
    };
  });

  const erosao = erosaoFeats.map((f) => {
    const p = f.properties || {};
    return {
      risco: p.classe || p.risco || p.grau || p.descricao || 'Suscetibilidade mapeada',
    };
  });

  const altimetriaRefs = altimetriaFeats
    .map((f) => {
      const pt = extractPointLonLat(f.geometry);
      if (!pt) return null;
      const p = f.properties || {};
      return {
        codigo: p.estacao || p.codigo || p.nome || 'RN-IBGE',
        altitudeM: Number(p.altitude || p.cota || p.alt_orto || 0) || null,
        lat: pt[1],
        lon: pt[0],
      };
    })
    .filter(Boolean);

  const data = {
    source: 'IDE-Sisema MG (WFS + MAPCAR) + OpenStreetMap Power Grid + Geoportal Itabira 1:1000',
    fetchedAt: new Date().toISOString(),
    geoportalSig,
    energia: {
      concessionaria: distribuidora[0] || { empresa: 'CEMIG Distribuição S.A.', municipio: 'Itabira', sigla: 'CEMIG-D' },
      transmissionLines,
      substation: osmSubstation,
      osmLines: osmPowerLines,
      osmTowers: osmPowerTowers,
      mapcarLines,
      mapcarCorridors,
    },
    saaeHidro: {
      operadoraMunicipal: 'SAAE Itabira (Água & Esgoto) · Comitê Bacia DO2 Rio Piracicaba',
      bacia: bacia[0] || { codigo: 'DO2', nome: 'Rio Piracicaba (DO2)' },
      hydroLines,
      drenagemMapcar,
      nascentes,
      appZones,
      recursosHidricos,
    },
    terrenoInfo: {
      geologia,
      geomorfologia,
      solos,
      erosao,
      altimetriaRefs,
    },
    waybackReleases: waybackReleases.slice(0, 10),
  };

  cachedGisLayers = { ts: Date.now(), data };
  return data;
}

app.get('/api/gis-layers', async (_req, res) => {
  try {
    const data = await buildGisLayersPayload();
    res.set('Cache-Control', 'public, max-age=3600');
    res.json(data);
  } catch (err) {
    console.error('Erro em /api/gis-layers:', err);
    res.status(500).json({ error: 'GIS_LAYERS_UNAVAILABLE' });
  }
});

app.get('/api/wayback-tile/:releaseId/:z/:x/:y', async (req, res) => {
  const releaseId = String(req.params.releaseId || '').trim();
  const z = Number(req.params.z);
  const x = Number(req.params.x);
  const y = Number(req.params.y);
  if (!/^\d{1,8}$/.test(releaseId) || !Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y) || z < 15 || z > 20) {
    res.status(400).end();
    return;
  }

  const cacheKey = `${releaseId}/${z}/${x}/${y}`;
  if (waybackTileCache.has(cacheKey)) {
    const cached = waybackTileCache.get(cacheKey);
    if (!cached) {
      res.status(404).end();
      return;
    }
    res.set({ 'Content-Type': cached.type, 'Cache-Control': 'public, max-age=86400' });
    res.send(cached.buf);
    return;
  }

  try {
    const releases = await getWaybackReleases();
    const rel = releases.find((r) => r.releaseId === releaseId);
    const tileUrl = rel?.itemURL
      ? rel.itemURL.replace('{level}', String(z)).replace('{row}', String(y)).replace('{col}', String(x))
      : `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${releaseId}/${z}/${y}/${x}`;
    const resp = await fetch(tileUrl, { signal: AbortSignal.timeout(6500) });
    if (!resp.ok) {
      waybackTileCache.set(cacheKey, null);
      res.status(404).end();
      return;
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    const type = resp.headers.get('content-type') || 'image/jpeg';
    if (waybackTileCache.size >= 300) {
      waybackTileCache.delete(waybackTileCache.keys().next().value);
    }
    waybackTileCache.set(cacheKey, { buf, type });
    res.set({ 'Content-Type': type, 'Cache-Control': 'public, max-age=86400' });
    res.send(buf);
  } catch {
    res.status(504).end();
  }
});

// Decodificador PNG 8-bit puro em Node para tiles AWS Terrarium DEM
function samplePngRgbPixel(pngBuf, px, py) {
  if (!pngBuf || pngBuf.length < 33 || pngBuf.readUInt32BE(0) !== 0x89504e47) return null;
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 2;
  const idatChunks = [];
  while (offset + 8 <= pngBuf.length) {
    const len = pngBuf.readUInt32BE(offset);
    const type = pngBuf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    if (type === 'IHDR' && len >= 13) {
      width = pngBuf.readUInt32BE(dataStart);
      height = pngBuf.readUInt32BE(dataStart + 4);
      const bitDepth = pngBuf[dataStart + 8];
      colorType = pngBuf[dataStart + 9];
      if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) return null;
    } else if (type === 'IDAT') {
      idatChunks.push(pngBuf.subarray(dataStart, dataStart + len));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataStart + len + 4;
  }
  if (!width || !height || !idatChunks.length) return null;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const targetY = Math.max(0, Math.min(height - 1, py));
  const targetX = Math.max(0, Math.min(width - 1, px));
  const prevRow = new Uint8Array(stride);
  const currRow = new Uint8Array(stride);

  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };

  for (let y = 0; y <= targetY; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    for (let i = 0; i < stride; i++) {
      const val = raw[rowStart + 1 + i];
      const left = i >= bpp ? currRow[i - bpp] : 0;
      const up = prevRow[i];
      const upLeft = i >= bpp ? prevRow[i - bpp] : 0;
      if (filter === 0) currRow[i] = val;
      else if (filter === 1) currRow[i] = (val + left) & 255;
      else if (filter === 2) currRow[i] = (val + up) & 255;
      else if (filter === 3) currRow[i] = (val + ((left + up) >> 1)) & 255;
      else currRow[i] = (val + paeth(left, up, upLeft)) & 255;
    }
    if (y === targetY) {
      const idx = targetX * bpp;
      return [currRow[idx], currRow[idx + 1], currRow[idx + 2]];
    }
    prevRow.set(currRow);
  }
  return null;
}

async function queryTerrariumElevation(lat, lon) {
  const z = 15;
  const n = 2 ** z;
  const xFloat = ((lon + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const yFloat = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const tx = Math.floor(xFloat);
  const ty = Math.floor(yFloat);
  const px = Math.floor((xFloat - tx) * 256);
  const py = Math.floor((yFloat - ty) * 256);
  const resp = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`, {
    signal: AbortSignal.timeout(5500),
  });
  if (!resp.ok) return null;
  const rgb = samplePngRgbPixel(Buffer.from(await resp.arrayBuffer()), px, py);
  if (!rgb) return null;
  return Math.round(((rgb[0] * 256 + rgb[1] + rgb[2] / 256) - 32768) * 10) / 10;
}

app.get('/api/terrain-probe', async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    res.status(400).json({ error: 'INVALID_COORDS' });
    return;
  }

  const t = buildTerrainGrid();
  const [mx, my] = lonLatToLocal(lon, lat);
  const span = MAX_C - MIN_C;
  const fx = Math.max(0, Math.min(GRID_N - 1.0001, ((mx - MIN_C) / span) * (GRID_N - 1)));
  const fy = Math.max(0, Math.min(GRID_N - 1.0001, ((my - MIN_C) / span) * (GRID_N - 1)));
  const i0 = Math.floor(fx);
  const j0 = Math.floor(fy);
  const i1 = Math.min(GRID_N - 1, i0 + 1);
  const j1 = Math.min(GRID_N - 1, j0 + 1);
  const tx = fx - i0;
  const ty = fy - j0;
  const g = t.grid;
  const zLocal =
    (g[j0 * GRID_N + i0] * (1 - tx) + g[j0 * GRID_N + i1] * tx) * (1 - ty) +
    (g[j1 * GRID_N + i0] * (1 - tx) + g[j1 * GRID_N + i1] * tx) * ty;
  const geoportalElev = Math.round((t.zmin + zLocal) * 10) / 10;

  const [srtmRes, openElevRes, terrariumRes, gisPayload] = await Promise.allSettled([
    fetch(`https://api.opentopodata.org/v1/srtm30m?locations=${lat.toFixed(6)},${lon.toFixed(6)}`, {
      signal: AbortSignal.timeout(5000),
    }).then((r) => (r.ok ? r.json() : null)),
    fetch(`https://api.open-elevation.com/api/v1/lookup?locations=${lat.toFixed(6)},${lon.toFixed(6)}`, {
      signal: AbortSignal.timeout(5000),
    }).then((r) => (r.ok ? r.json() : null)),
    queryTerrariumElevation(lat, lon),
    buildGisLayersPayload(),
  ]);

  const srtmVal = srtmRes.status === 'fulfilled' ? srtmRes.value?.results?.[0]?.elevation ?? null : null;
  const openElevVal = openElevRes.status === 'fulfilled' ? openElevRes.value?.results?.[0]?.elevation ?? null : null;
  const terrariumVal = terrariumRes.status === 'fulfilled' ? terrariumRes.value : null;
  const gis = gisPayload.status === 'fulfilled' ? gisPayload.value : null;

  res.json({
    lat,
    lon,
    elevations: {
      geoportal1m: geoportalElev,
      srtm30m: Number.isFinite(Number(srtmVal)) ? Math.round(Number(srtmVal) * 10) / 10 : null,
      openElevation: Number.isFinite(Number(openElevVal)) ? Math.round(Number(openElevVal) * 10) / 10 : null,
      awsTerrarium: Number.isFinite(Number(terrariumVal)) ? Number(terrariumVal) : null,
    },
    context: gis
      ? {
          concessionariaEnergia: gis.energia?.concessionaria?.empresa || 'CEMIG-D',
          baciaHidrografica: gis.saaeHidro?.bacia?.nome || 'DO2 - Rio Piracicaba',
          geologia: gis.terrenoInfo?.geologia?.[0]?.unidade || 'Grupo Piracicaba',
          geomorfologia: gis.terrenoInfo?.geomorfologia?.[0]?.unidade || 'Planaltos do Leste de Minas',
          solo: gis.terrenoInfo?.solos?.[0]?.classe || '',
          erosao: gis.terrenoInfo?.erosao?.[0]?.risco || '',
        }
      : null,
  });
});

app.use('/lib', express.static(path.join(__dirname, 'lib')));
app.use('/saida', express.static(saidaDir));
app.use(express.static(saidaDir));

app.get('/', (_req, res) => {
  res.sendFile(path.join(saidaDir, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Pedreira 3D viewer listening at http://${HOST}:${PORT}`);
  setTimeout(() => {
    try {
      buildTerrainGrid();
      getOrthoManifest();
    } catch (err) {
      console.error('Erro no pré-aquecimento do terreno:', err);
    }
  }, 50);
});
