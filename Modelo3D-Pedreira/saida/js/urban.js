import * as THREE from 'three';
import {
  LAT0,
  LON0,
  KX,
  KY,
  MIN_C,
  MAX_C,
  SPAN_C,
  SPAWN_X,
  SPAWN_Z,
  fixStreetName,
  utmToLocal,
  lonLatToLocal,
  pointInRing,
  pointInRings,
  distPointToSeg2D,
  buildGeometryFromBuffers,
} from './geo.js';
import {
  makeAsphaltPbrMaps,
  makeSidewalkPbrMaps,
  makeCurbPbrMaps,
  makeRoofPbrMaps,
  makeCorrugatedRoofPbrMaps,
  makeFoundationPbrMaps,
  makeFacadePbrMaps,
  makeWallFencePbrMaps,
} from './materials_pbr.js';
import { makeLampGlowTexture } from './atmosphere.js';
import { buildRoadGraph } from './traffic.js';
import { createBuildingEditor } from './editor.js';
import {
  CUSTOM_TV_PARDAL_BIDS,
  TV_PARDAL_PHOTO_SETS,
  buildTravessaPardalShowcase,
} from './tv_pardal_detail.js';
import {
  buildRoadSegmentIndex,
  sampleSmoothRoadSurface,
  computeMiterNormals,
  subdividePolylineForSlope,
} from '/lib/road_smoothing.js';
import { createGeoportalLiveLayers } from './geoportal_layers.js';
import {
  generateCurbBlocksFromRun,
  isPointInProtectedRefZone,
} from '/lib/street_cleanup_and_catalog.js';
import {
  CUSTOM_EXPANSAO_BIDS,
  EXPANSAO_PHOTO_SETS,
  buildExpansaoBrPeriquito,
} from './expansao_br_periquito.js';
import {
  CUSTOM_RUA_HAITI_BIDS,
  buildRuaHaitiShowcase,
} from './rua_haiti_detail.js';
import {
  CUSTOM_RUA_PERIQUITO_BIDS,
  buildRuaPeriquitoShowcase,
} from './rua_periquito_detail.js';
import {
  CUSTOM_PRACA_TUCANO_BIDS,
  buildPracaTucanoShowcase,
} from './praca_tucano_detail.js';
import {
  sampleCatenarySpan,
  isCableSpanClearOfBuildings,
  computeStormDrainPlacements,
  computeManholePlacements,
  computeCornerRampPlacements,
  computeStreetSignPlacements,
  computeTrashBinPlacements,
} from '/lib/street_realism.js';
import { deriveBuildingStyleProfile } from '/lib/cadastral_enrichment.js';
import {
  alignRoadToViario,
  buildSpatialPolyIndex,
  buildRoadJunctionLockFn,
} from '/lib/spatial_realign.js';
import {
  shouldBlockSidewalkRibbonStation,
  shouldAllowNeighborStreetView,
  shouldSkipRetainingOnJunction,
  buildUrbanAuditReport,
  isSkyHeavyFacadePixels,
  isValidSidewalkApronQuad,
  clampFacadeTrimLength,
  shouldBlockSidewalkCrossing,
  pickSafeApronWidth,
  computeFrontApronDepth,
  nudgeRoadPointClear,
  classifyBuildingRoadOverlap,
} from '/lib/urban_audit.js';
import { isInsidePracaJoaoDeBarro } from '/lib/praca_joao_de_barro.js';
import {
  isInsidePracaLuizLott,
  isInsidePracaPintassilgo,
} from '/lib/pedreira_landmarks.js';
import {
  isInsideCustomPublicLandmark,
  REBUILT_SPORTS_OBJECT_IDS,
} from '/lib/pedreira_public_landmarks.js';
import { buildCustomPublicLandmarks } from './public_landmarks_3d.js';
import { buildInstancedForestGroup } from './foliage_3d.js';

const LARGURA_TOTAL = {
  motorway: 14.0,
  trunk: 13.0,
  primary: 12.5, // Rodovia MG-462 / BR
  secondary: 9.0,
  tertiary: 8.2,
  residential: 7.2,
  unclassified: 6.4,
  living_street: 5.4,
  service: 4.5,
  track: 3.4,
  pedestrian: 3.2,
  footway: 2.0,
  path: 1.6,
  steps: 2.0,
};

const IGNORED_OSM_WAYS = new Set([822853991, 822853993]);
const IGNORED_VIARIO_OIDS = new Set([3485, 3489, 7311]);

function realignRoadPolyLocal(wayId, poly) {
  if (wayId === 485514441) {
    return [
      [-184.6, 206.6],
      [-194.5, 204.75],
      [-202.1, 202.45],
      [-210.5, 198.7],
      [-216.2, 197.8],
    ];
  }
  if (wayId === 756122191 && poly.length >= 16) {
    const head = poly.slice(0, 6);
    const mid = [
      [-234.7, 230.0],
      [-234.2, 224.8],
      [-232.0, 217.0],
      [-227.6, 209.5],
      [-222.5, 203.2],
      [-219.6, 200.0],
      [-217.3, 197.5],
      [-216.5, 194.0],
      [-216.2, 190.5],
      [-215.3, 184.5],
      [-215.1, 177.5],
      [-216.5, 169.5],
    ];
    const tail = poly.slice(15);
    return [...head, ...mid, ...tail];
  }
  if (wayId === 485514435 && poly.length >= 2) {
    // Rua Pardal realinhada ao eixo oficial Geoportal (OIDs 3484/7308/3490/7310/3503/7309/3505)
    // mantendo exatos os nós de conexão com MG-462, Travessa Pardal, 822853990 e Travessa Beija Flor
    return [
      poly[0],
      [-187.4, 240.0],
      [-187.7, 233.0],
      [-186.4, 225.0],
      [-184.9, 215.0],
      [-184.6, 206.6],
      [-182.6, 202.5],
      [-179.4, 195.0],
      [-177.8, 185.0],
      [-177.6, 175.0],
      [-179.1, 165.0],
      [-181.6, 155.0],
      [-184.6, 145.0],
      [-187.8, 136.0],
      [-188.42, 130.86],
      [-187.8, 123.0],
      [-187.86, 114.61],
      [-188.0, 105.0],
      [-191.5, 95.0],
      [-197.1, 85.0],
      [-203.5, 75.0],
      [-208.5, 65.0],
      [-211.0, 55.0],
      poly[poly.length - 1],
    ];
  }
  return poly;
}

function larguraAsfalto(totalW, tipo) {
  if (tipo === 'primary' || tipo === 'trunk' || tipo === 'motorway') return totalW;
  const calcada = totalW >= 6.8 ? 1.15 : 0.75;
  return Math.max(3.3, totalW - 2 * calcada);
}

// ── Texturas Procedurais Urbanas (Alambrado; PBR completo em materials_pbr.js) ─

function makeChainLinkTexture(renderer) {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  for (let i = -s; i <= s * 2; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + s, s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, s);
    ctx.lineTo(i + s, 0);
    ctx.stroke();
  }
  // Borda horizontal superior e inferior do alambrado
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, s, 5);
  ctx.fillRect(0, s - 5, s, 5);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

// ── Utilitários de Geometria sobre o Relevo ───────────────────────────────────
function resamplePolyline(pts, maxStep = 2.5) {
  if (!pts || pts.length < 2) return pts || [];
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(len / maxStep));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

function resampleRing(ring, maxStep = 3.2) {
  if (!ring || ring.length < 3) return [];
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05) continue;
    const steps = Math.max(1, Math.ceil(len / maxStep));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

function appendTriangulatedPolygon(rings, elevFn, zOffset, posOut, uvOut, idxOut, uvScale = 0.14, subdivideOpts = null) {
  if (!rings || !rings.length) return;
  const maxRingStep = Number(subdivideOpts?.maxRingStep) || 3.2;
  const cleanOuter = resampleRing(rings[0], maxRingStep);
  if (cleanOuter.length < 3) return;
  const contourVec2 = cleanOuter.map((p) => new THREE.Vector2(p[0], p[1]));
  const holesVec2 = [];
  const flatPts = [...cleanOuter];

  for (let h = 1; h < rings.length; h++) {
    const ch = resampleRing(rings[h], maxRingStep);
    if (ch.length < 3) continue;
    holesVec2.push(ch.map((p) => new THREE.Vector2(p[0], p[1])));
    for (const pt of ch) flatPts.push(pt);
  }

  const tris = THREE.ShapeUtils.triangulateShape(contourVec2, holesVec2);
  if (!tris.length) return;

  if (!subdivideOpts) {
    const base = posOut.length / 3;
    for (const pt of flatPts) {
      posOut.push(pt[0], pt[1], elevFn(pt[0], pt[1]) + zOffset);
      if (uvOut) uvOut.push(pt[0] * uvScale, pt[1] * uvScale);
    }
    for (const [ia, ib, ic] of tris) {
      const pa = flatPts[ia];
      const pb = flatPts[ib];
      const pc = flatPts[ic];
      const cross = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]);
      if (cross >= 0) idxOut.push(base + ia, base + ib, base + ic);
      else idxOut.push(base + ia, base + ic, base + ib);
    }
    return;
  }

  // Subdivisão adaptativa por ponto médio: evita triângulos longos em "barraca" sobre curvas e ladeiras (ex: Rua Haiti)
  const maxEdge = Number(subdivideOpts.maxEdgeM) || 4.5;
  const maxDz = Number(subdivideOpts.maxDzM) || 0.28;
  const maxDepth = Number(subdivideOpts.maxDepth) || 3;
  const zCache = flatPts.map((pt) => elevFn(pt[0], pt[1]) + zOffset);
  const midCache = new Map();
  const sampleMidZ = (mx, my) => {
    const k = `${Math.round(mx * 10)},${Math.round(my * 10)}`;
    let v = midCache.get(k);
    if (v === undefined) {
      v = elevFn(mx, my) + zOffset;
      midCache.set(k, v);
    }
    return v;
  };
  const emitTri = (ax, ay, az, bx, by, bz, cx, cy, cz, depth) => {
    const eAB = Math.hypot(bx - ax, by - ay);
    const eBC = Math.hypot(cx - bx, cy - by);
    const eCA = Math.hypot(ax - cx, ay - cy);
    const maxE = Math.max(eAB, eBC, eCA);
    const dz = Math.max(az, bz, cz) - Math.min(az, bz, cz);
    if (depth < maxDepth && (maxE > maxEdge || (dz > maxDz && maxE > 2.2))) {
      const mabx = 0.5 * (ax + bx), maby = 0.5 * (ay + by), mabz = sampleMidZ(mabx, maby);
      const mbcx = 0.5 * (bx + cx), mbcy = 0.5 * (by + cy), mbcz = sampleMidZ(mbcx, mbcy);
      const mcax = 0.5 * (cx + ax), mcay = 0.5 * (cy + ay), mcaz = sampleMidZ(mcax, mcay);
      emitTri(ax, ay, az, mabx, maby, mabz, mcax, mcay, mcaz, depth + 1);
      emitTri(mabx, maby, mabz, bx, by, bz, mbcx, mbcy, mbcz, depth + 1);
      emitTri(mcax, mcay, mcaz, mbcx, mbcy, mbcz, cx, cy, cz, depth + 1);
      emitTri(mabx, maby, mabz, mbcx, mbcy, mbcz, mcax, mcay, mcaz, depth + 1);
      return;
    }
    const base = posOut.length / 3;
    posOut.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    if (uvOut) {
      uvOut.push(ax * uvScale, ay * uvScale, bx * uvScale, by * uvScale, cx * uvScale, cy * uvScale);
    }
    const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (cross >= 0) idxOut.push(base, base + 1, base + 2);
    else idxOut.push(base, base + 2, base + 1);
  };
  for (const [ia, ib, ic] of tris) {
    const pa = flatPts[ia], pb = flatPts[ib], pc = flatPts[ic];
    emitTri(pa[0], pa[1], zCache[ia], pb[0], pb[1], zCache[ib], pc[0], pc[1], zCache[ic], 0);
  }
}

function appendRibbon(pts, halfW, elevFn, zOffset, posOut, uvOut, idxOut, uvScale = 0.15, offsetSide = 0) {
  if (!pts || pts.length < 2) return;
  const smoothPts = pts.length >= 3 ? subdividePolylineForSlope(pts, 2.2, 28) : pts;
  const miters = computeMiterNormals(smoothPts, 1.55);
  const base = posOut.length / 3;
  let distAcc = 0;
  for (let i = 0; i < smoothPts.length; i++) {
    const [px, py] = smoothPts[i];
    if (i > 0) distAcc += Math.hypot(px - smoothPts[i - 1][0], py - smoothPts[i - 1][1]);
    const { nx, ny, scale } = miters[i];
    const effScale = Math.min(scale, 1.45);
    const cx = px + nx * offsetSide * effScale;
    const cy = py + ny * offsetSide * effScale;
    const hw = halfW * Math.min(effScale, 1.35);
    const lx = cx + nx * hw;
    const ly = cy + ny * hw;
    const rx = cx - nx * hw;
    const ry = cy - ny * hw;
    posOut.push(lx, ly, elevFn(lx, ly) + zOffset);
    posOut.push(rx, ry, elevFn(rx, ry) + zOffset);
    if (uvOut) {
      uvOut.push(0, distAcc * uvScale);
      uvOut.push(1, distAcc * uvScale);
    }
  }
  for (let i = 0; i < smoothPts.length - 1; i++) {
    const a = base + i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    idxOut.push(a, b, c, b, d, c);
  }
}

function appendRoadRibbon3(pts, halfW, elevFn, zOffset, posOut, uvOut, idxOut, uvScale = 0.15) {
  if (!pts || pts.length < 2) return;
  // Subdividir curvas fechadas e trechos íngremes para eliminar dobras ("bowties") e degraus
  const smoothPts = subdividePolylineForSlope(pts, 1.85, 26);
  const miters = computeMiterNormals(smoothPts, 1.5);
  const base = posOut.length / 3;
  const maxCrossDrop = Math.min(0.14, halfW * 0.032);
  let distAcc = 0;
  for (let i = 0; i < smoothPts.length; i++) {
    const [cx, cy] = smoothPts[i];
    if (i > 0) distAcc += Math.hypot(cx - smoothPts[i - 1][0], cy - smoothPts[i - 1][1]);
    const { nx, ny, scale } = miters[i];
    // Em curvas fechadas, manter meia-largura controlada evita inversão de vértices internos
    const hw = halfW * Math.min(scale, 1.32);
    const lx = cx + nx * hw;
    const ly = cy + ny * hw;
    const rx = cx - nx * hw;
    const ry = cy - ny * hw;
    const zC = elevFn(cx, cy) + zOffset;
    const zLRaw = elevFn(lx, ly) + zOffset;
    const zRRaw = elevFn(rx, ry) + zOffset;
    const zL = zC + Math.max(-maxCrossDrop, Math.min(maxCrossDrop, (zLRaw - zC) * 0.55)) - 0.012;
    const zR = zC + Math.max(-maxCrossDrop, Math.min(maxCrossDrop, (zRRaw - zC) * 0.55)) - 0.012;
    posOut.push(lx, ly, zL, cx, cy, zC + 0.018, rx, ry, zR);
    if (uvOut) {
      const v = distAcc * uvScale;
      uvOut.push(0, v, 0.5, v, 1, v);
    }
  }
  for (let i = 0; i < smoothPts.length - 1; i++) {
    const l0 = base + i * 3;
    const c0 = l0 + 1;
    const r0 = l0 + 2;
    const l1 = l0 + 3;
    const c1 = l0 + 4;
    const r1 = l0 + 5;
    idxOut.push(l0, c0, l1, c0, c1, l1);
    idxOut.push(c0, r0, c1, r0, r1, c1);
  }
}

function getPolygonMajorAxis(ring) {
  let pts = ring;
  if (ring.length > 3) {
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.05) {
      pts = ring.slice(0, -1);
    }
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let sumX = 0, sumY = 0;
  const n = pts.length || 1;
  for (const p of pts) {
    sumX += p[0];
    sumY += p[1];
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  const cx = sumX / n;
  const cy = sumY / n;

  let ux = 1;
  let uy = 0;
  if (pts.length === 4) {
    // Retângulos reais (quadras e campo): alinhar eixo diretamente às arestas maiores paralelas
    const e0x = pts[1][0] - pts[0][0], e0y = pts[1][1] - pts[0][1];
    const e1x = pts[2][0] - pts[1][0], e1y = pts[2][1] - pts[1][1];
    const e2x = pts[2][0] - pts[3][0], e2y = pts[2][1] - pts[3][1];
    const e3x = pts[3][0] - pts[0][0], e3y = pts[3][1] - pts[0][1];
    const l0 = Math.hypot(e0x, e0y);
    const l1 = Math.hypot(e1x, e1y);
    const ax = l0 >= l1 ? e0x + e2x : e1x + e3x;
    const ay = l0 >= l1 ? e0y + e2y : e1y + e3y;
    const al = Math.hypot(ax, ay) || 1;
    ux = ax / al;
    uy = ay / al;
  } else {
    let sxx = 0, syy = 0, sxy = 0;
    for (const p of pts) {
      const dx = p[0] - cx;
      const dy = p[1] - cy;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    ux = Math.cos(angle);
    uy = Math.sin(angle);
  }
  const vx = -uy;
  const vy = ux;

  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const p of pts) {
    const dx = p[0] - cx;
    const dy = p[1] - cy;
    const u = dx * ux + dy * uy;
    const v = dx * vx + dy * vy;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  return {
    cx, cy, ux, uy, vx, vy,
    lenU: maxU - minU,
    lenV: maxV - minV,
    bbox: [minX, minY, maxX, maxY],
  };
}

// ── Reconstrução Arquitetônica Fiel da Casa de Referência (Travessa Pardal, 39) ──
function buildReferenceHouse({ group, furnitureGroup, sampleElev, sampleRoadElev = sampleElev, renderer, allFrontWalls, bId }) {
  const houseGroup = new THREE.Group();
  houseGroup.name = 'casa_referencia_travessa_pardal';

  const OX = -210.2;
  const OY = 195.8;
  const EX = 0.930;
  const EY = 0.368;
  const SX = 0.368;
  const SY = -0.930;
  const uvToXY = (u, v) => [OX + u * EX + v * SX, OY + u * EY + v * SY];
  const yawAngle = Math.atan2(EY, EX);

  const zCorner = sampleElev(-211.2, 196.2);
  const zMidN = sampleElev(-203.5, 199.3);
  const zGar = sampleElev(-197.0, 201.2);
  const zSW = sampleElev(-212.4, 188.6);

  const zBaseMin = Math.min(zCorner, zMidN, zGar) - 2.6;
  const zGround = zMidN + 0.14;
  const zUpperSlab = Math.max(zGround + 3.05, zSW - 0.08);
  const zMainRoof = zUpperSlab + 3.02;
  const zWingBase = Math.max(zSW + 0.12, zUpperSlab - 0.32);
  const zGarFloor = zGar + 0.10;

  const makeMat = (hex, rough = 0.85, metal = 0.0) =>
    new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });

  const makeCanvasTex = (w, h, drawFn, repeatX = 1, repeatY = 1) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    drawFn(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tex;
  };

  // Texturas fiéis às 3 capturas do Street View
  const stuccoBeigeTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d3c6b4';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3600; i++) {
      const rx = Math.floor(((Math.sin(i * 12.9898 + 1.2) * 43758.5453) % 1 + 1) % 1 * w);
      const ry = Math.floor(((Math.sin(i * 78.233 + 3.7) * 43758.5453) % 1 + 1) % 1 * h);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(65,55,45,0.035)';
      ctx.fillRect(rx, ry, 2, 2);
    }
    ctx.fillStyle = 'rgba(90,82,70,0.16)';
    ctx.fillRect(0, h - 18, w, 18);
  });

  const garageGateTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ceb37a';
    ctx.fillRect(0, 0, w, h);
    for (let y = 18; y < h - 48; y += 36) {
      ctx.fillStyle = '#9a804f';
      ctx.fillRect(0, y, w, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(0, y + 4, w, 3);
    }
    ctx.fillStyle = '#535d68';
    ctx.fillRect(0, h - 46, w, 46);
    ctx.fillStyle = '#7c6b46';
    ctx.fillRect(0, 0, 10, h);
    ctx.fillRect(w - 10, 0, 10, h);
  });

  const ceramicBrickTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b95333';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 28) {
      const shift = ((y / 28) % 2) * 32;
      for (let x = -32 + shift; x < w; x += 64) {
        ctx.fillStyle = ((x + y) % 56 === 0) ? '#c8603c' : '#ae4b2c';
        ctx.fillRect(x + 2, y + 2, 58, 22);
      }
      ctx.fillStyle = 'rgba(218,205,190,0.45)';
      ctx.fillRect(0, y, w, 4);
    }
  }, 2, 2);

  const concreteBlockTex = makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#a7a299';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 26) {
      const sh = ((y / 26) % 2) * 30;
      for (let x = -30 + sh; x < w; x += 60) {
        const shade = ((x * 3 + y * 5) % 14) - 7;
        ctx.fillStyle = `rgb(${164 + shade},${159 + shade},${150 + shade})`;
        ctx.fillRect(x + 2, y + 2, 56, 22);
      }
      ctx.fillStyle = 'rgba(70,66,60,0.45)';
      ctx.fillRect(0, y, w, 3);
    }
    // Inscrição real pintada à mão no muro ("NÃO JOGUE LIXO")
    ctx.fillStyle = 'rgba(246, 248, 250, 0.90)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 28px sans-serif';
    ctx.fillText('NÃO', 112, 74);
    ctx.font = '700 26px sans-serif';
    ctx.fillText('JOGUE', 112, 112);
    ctx.fillText('LIXO', 112, 150);
  });

  const windowPanTex = makeCanvasTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1e2c3c';
    ctx.fillRect(0, 0, w, h);
    const cols = 3;
    const cw = w / cols;
    for (let i = 0; i < cols; i++) {
      const gx = i * cw;
      ctx.fillStyle = 'rgba(130, 185, 232, 0.34)';
      ctx.fillRect(gx + 5, 6, cw - 10, h - 12);
      ctx.fillStyle = 'rgba(225, 242, 255, 0.25)';
      ctx.beginPath();
      ctx.moveTo(gx + 8, 8);
      ctx.lineTo(gx + cw * 0.55, 8);
      ctx.lineTo(gx + 22, h - 10);
      ctx.lineTo(gx + 8, h - 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(gx, 0, 5, h);
    }
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(w - 5, 0, 5, h);
    ctx.fillRect(0, 0, w, 5);
    ctx.fillRect(0, h - 5, w, 5);
  });

  const corrugatedTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6f747a';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x, 0, 6, h);
      ctx.fillStyle = 'rgba(15,20,25,0.28)';
      ctx.fillRect(x + 8, 0, 6, h);
    }
  }, 3, 2);

  const matFoundation = makeMat(0x8e877c, 0.94);
  const matStuccoBeige = new THREE.MeshStandardMaterial({ map: stuccoBeigeTex, roughness: 0.88 });
  const matWhiteWall = makeMat(0xf3f5f8, 0.80);
  const matBluePorch = makeMat(0x5c8dc4, 0.84);
  const matSlabDark = makeMat(0x666d76, 0.90);
  const matConcrete = makeMat(0x9ca3af, 0.90);
  const matBrick = new THREE.MeshStandardMaterial({ map: ceramicBrickTex, roughness: 0.88 });
  const matGarageGate = new THREE.MeshStandardMaterial({ map: garageGateTex, roughness: 0.65, metalness: 0.20 });
  const matWindow = new THREE.MeshStandardMaterial({ map: windowPanTex, roughness: 0.25, metalness: 0.35 });
  const matCorrugated = new THREE.MeshStandardMaterial({ map: corrugatedTex, roughness: 0.78, side: THREE.DoubleSide });
  const matBlockWall = new THREE.MeshStandardMaterial({ map: concreteBlockTex, roughness: 0.92 });
  const matMetalGrey = makeMat(0xb8c0c8, 0.45, 0.55);
  const matBlueDoor = makeMat(0x18417a, 0.48, 0.40);
  const matWoodDark = makeMat(0x4b3526, 0.85);

  const addLocalBox = (u0, u1, v0, v1, z0, z1, mat, cast = true) => {
    const cu = 0.5 * (u0 + u1);
    const cv = 0.5 * (v0 + v1);
    const [wx, wy] = uvToXY(cu, cv);
    const geo = new THREE.BoxGeometry(Math.abs(u1 - u0), Math.abs(v1 - v0), Math.abs(z1 - z0));
    const m = new THREE.Mesh(geo, mat);
    m.position.set(wx, wy, 0.5 * (z0 + z1));
    m.rotation.z = yawAngle;
    m.castShadow = cast;
    m.receiveShadow = true;
    houseGroup.add(m);
    return m;
  };
  const addSlopedLocalBox = (u0, u1, v0, v1, z0, z1, tiltX, mat, cast = true) => {
    const cu = 0.5 * (u0 + u1);
    const cv = 0.5 * (v0 + v1);
    const [wx, wy] = uvToXY(cu, cv);
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, 0.5 * (z0 + z1));
    pivot.rotation.z = yawAngle;
    const geo = new THREE.BoxGeometry(Math.abs(u1 - u0), Math.abs(v1 - v0), Math.abs(z1 - z0));
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = tiltX;
    m.castShadow = cast;
    m.receiveShadow = true;
    pivot.add(m);
    houseGroup.add(pivot);
    return m;
  };

  // 1. Volume Principal (2 pavimentos na esquina: varanda azul c/ pilares brancos + sobrado bege panorâmico)
  addLocalBox(0.3, 8.7, 0.3, 6.1, zBaseMin, zGround + 0.08, matFoundation); // Base aterrada no declive
  addLocalBox(0.3, 8.7, 1.55, 6.1, zGround, zUpperSlab + 0.04, matBluePorch); // Corpo recuado azul do térreo
  addLocalBox(0.28, 8.72, 0.28, 1.58, zUpperSlab - 0.36, zUpperSlab + 0.04, matWhiteWall); // Viga/laje branca frontal
  // 3 pilares brancos na frente da varanda azul
  addLocalBox(0.28, 0.58, 0.28, 0.58, zGround, zUpperSlab, matWhiteWall);
  addLocalBox(4.25, 4.55, 0.28, 0.58, zGround, zUpperSlab, matWhiteWall);
  addLocalBox(8.42, 8.72, 0.28, 0.58, zGround, zUpperSlab, matWhiteWall);
  // Porta e janelinha dentro da varanda azul + lâmpada no teto
  addLocalBox(2.2, 3.1, 1.48, 1.60, zGround + 0.10, zGround + 2.25, matWoodDark);
  addLocalBox(5.2, 6.5, 1.48, 1.60, zGround + 1.05, zGround + 2.05, matWindow);
  const [bulbX, bulbY] = uvToXY(4.4, 0.95);
  const porchBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffe4a0, emissiveIntensity: 0.45 })
  );
  porchBulb.position.set(bulbX, bulbY, zUpperSlab - 0.44);
  houseGroup.add(porchBulb);

  // 2º pavimento bege texturizado + platibanda + laje superior (recuada dentro da platibanda para evitar z-fighting)
  addLocalBox(0.25, 8.75, 0.25, 6.15, zUpperSlab, zMainRoof, matStuccoBeige);
  addLocalBox(0.49, 8.51, 0.49, 5.91, zMainRoof + 0.02, zMainRoof + 0.14, matSlabDark);
  addLocalBox(0.25, 8.75, 0.25, 0.48, zMainRoof, zMainRoof + 0.44, matStuccoBeige); // Platibanda Norte
  addLocalBox(0.25, 8.75, 5.92, 6.15, zMainRoof, zMainRoof + 0.44, matStuccoBeige); // Platibanda Sul
  addLocalBox(0.25, 0.48, 0.25, 6.15, zMainRoof, zMainRoof + 0.44, matStuccoBeige); // Platibanda Oeste
  addLocalBox(8.52, 8.75, 0.25, 6.15, zMainRoof, zMainRoof + 0.44, matStuccoBeige); // Platibanda Leste

  // 2 grandes janelões panorâmicos na face da Travessa Pardal + janela de esquina oeste
  addLocalBox(0.85, 4.15, 0.21, 0.30, zUpperSlab + 0.95, zUpperSlab + 2.38, matWindow);
  addLocalBox(4.55, 8.10, 0.21, 0.30, zUpperSlab + 0.95, zUpperSlab + 2.38, matWindow);
  addLocalBox(0.21, 0.30, 0.58, 2.75, zUpperSlab + 0.95, zUpperSlab + 2.38, matWindow);

  // Caixa d'água azul 1000L na laje + antena parabólica + tubo de elétrica
  const [tkX, tkY] = uvToXY(5.6, 4.2);
  const tank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.60, 1.05, 14),
    makeMat(0x1b6db2, 0.48, 0.08)
  );
  tank.rotation.x = Math.PI / 2;
  tank.position.set(tkX, tkY, zMainRoof + 0.56);
  tank.castShadow = true;
  houseGroup.add(tank);

  const [dishX, dishY] = uvToXY(-2.55, 2.75);
  const dish = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.08, 0.16, 16),
    makeMat(0xdce2e8, 0.5, 0.3)
  );
  dish.position.set(dishX, dishY, zWingBase + 2.42);
  dish.rotation.set(0.75, -0.45, yawAngle);
  houseGroup.add(dish);

  // (Padrão CEMIG com eletroduto e caixa do medidor posicionado no muro externo da Rua Periquito, conforme Street View)

  // 2. Ala Leste: Garagem estreita encostada no sobrado principal sem colidir com gp1k_79417 (evita sobreposição/viga flutuando)
  addLocalBox(8.68, 11.15, 0.35, 5.95, zBaseMin, zGarFloor + 0.04, matFoundation);
  addLocalBox(8.68, 11.15, 0.35, 5.95, zGarFloor, zGarFloor + 2.82, matStuccoBeige);
  // Portão bege da garagem voltado para a Travessa Pardal
  addLocalBox(8.92, 10.90, 0.27, 0.40, zGarFloor, zGarFloor + 2.48, matGarageGate);
  // Telhado inclinado da garagem no eixo local da casa (zero fresta abaixo do tijolo)
  addSlopedLocalBox(8.66, 11.20, 0.16, 6.02, zGarFloor + 2.84, zGarFloor + 2.98, -0.06, matCorrugated);
  // Pavimento superior em tijolo cerâmico alaranjado apoiado direto sobre a laje da garagem + pilares e cinta
  addLocalBox(8.72, 11.15, 1.35, 5.90, zGarFloor + 2.74, zGarFloor + 5.65, matBrick);
  addLocalBox(8.70, 11.20, 1.30, 5.95, zGarFloor + 5.55, zGarFloor + 5.78, matConcrete);
  addLocalBox(8.70, 8.98, 1.30, 1.58, zGarFloor + 2.74, zGarFloor + 5.75, matConcrete);
  addLocalBox(10.88, 11.18, 1.30, 1.58, zGarFloor + 2.74, zGarFloor + 5.75, matConcrete);

  // 3. Ala Sul Superior (1 pavimento branco para a Rua Periquito + parede sul bege c/ portão azul + calha)
  addLocalBox(-2.25, 0.35, 2.55, 7.15, zBaseMin, zWingBase - 0.01, matFoundation);
  addLocalBox(-2.25, 0.35, 2.55, 7.15, zWingBase, zWingBase + 3.00, matWhiteWall);
  addLocalBox(-2.28, -2.18, 2.55, 4.95, zWingBase + 3.00, zWingBase + 3.42, matWhiteWall); // Platibanda degrau
  addLocalBox(-2.30, -2.20, 3.25, 5.10, zWingBase + 1.05, zWingBase + 2.15, matWindow); // Janela 4 folhas Rua Periquito
  // Corpo sul anexo com reboco bege, porta azul c/ grade diagonal e telhado inclinado no eixo local sem z-fighting
  addLocalBox(0.30, 6.20, 5.95, 7.15, zBaseMin, zWingBase + 0.05, matFoundation);
  addLocalBox(0.30, 6.20, 5.95, 7.15, zWingBase, zWingBase + 3.00, matStuccoBeige);
  addLocalBox(3.85, 4.90, 7.10, 7.20, zWingBase + 0.05, zWingBase + 2.15, matBlueDoor); // Porta azul dos fundos
  addSlopedLocalBox(-2.38, 6.32, 2.56, 7.42, zWingBase + 3.22, zWingBase + 3.36, 0.045, matCorrugated);
  // Duas vigas de concreto salientes do beiral sul + calha horizontal galvanizada
  addLocalBox(-2.38, -2.14, 6.85, 7.50, zWingBase + 2.75, zWingBase + 3.14, matConcrete);
  addLocalBox(6.05, 6.30, 6.85, 7.50, zWingBase + 2.75, zWingBase + 3.14, matConcrete);
  addLocalBox(-2.34, 6.25, 7.36, 7.50, zWingBase + 2.86, zWingBase + 3.00, matMetalGrey);

  // 4. Muro Contínuo em Declive (bege c/ portão social na Travessa Pardal -> bloco cinza "NÃO JOGUE LIXO" na Rua Periquito)
  const buildWallRun = (ax, ay, bx, by, thick, zTopOffA, zTopOffB, mat, zBaseDrop = 0.85) => {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 0.08) return;
    const ang = Math.atan2(dy, dx);
    const nx = (-dy / len) * (thick * 0.5);
    const ny = (dx / len) * (thick * 0.5);
    const za = Math.max(sampleElev(ax, ay) + 0.14, sampleRoadElev(ax, ay) + 0.22);
    const zb = Math.max(sampleElev(bx, by) + 0.14, sampleRoadElev(bx, by) + 0.22);
    const zBotA = za - zBaseDrop;
    const zBotB = zb - zBaseDrop;
    const zTopA = za + zTopOffA;
    const zTopB = zb + zTopOffB;

    const pos = [
      ax + nx, ay + ny, zBotA, bx + nx, by + ny, zBotB, bx + nx, by + ny, zTopB, ax + nx, ay + ny, zTopA,
      ax - nx, ay - ny, zBotA, bx - nx, by - ny, zBotB, bx - nx, by - ny, zTopB, ax - nx, ay - ny, zTopA,
      ax + nx, ay + ny, zTopA, bx + nx, by + ny, zTopB, bx - nx, by - ny, zTopB, ax - nx, ay - ny, zTopA,
    ];
    const uRep = Math.max(0.25, len / 4.0);
    const uvs = [
      0, 0, uRep, 0, uRep, 1, 0, 1,
      0, 0, uRep, 0, uRep, 1, 0, 1,
      0, 0, uRep, 0, uRep, 0.1, 0, 0.1,
    ];
    const idx = [
      0, 1, 2, 0, 2, 3,
      4, 5, 6, 4, 6, 7,
      8, 9, 10, 8, 10, 11,
    ];
    const m = new THREE.Mesh(buildGeometryFromBuffers(pos, uvs, null, idx), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    houseGroup.add(m);
    void ang;
  };

  // Trecho Travessa Pardal (entre portão da garagem e portão social até a esquina)
  buildWallRun(-194.2, 201.6, -196.4, 200.9, 0.22, 1.95, 1.95, matStuccoBeige, 1.35);
  buildWallRun(-201.2, 199.4, -208.9, 196.7, 0.22, 1.85, 1.82, matStuccoBeige, 1.35);
  // Portão social bege/metal perto da esquina noroeste
  buildWallRun(-208.9, 196.7, -210.0, 196.3, 0.10, 1.90, 1.90, makeMat(0x8e795e, 0.65, 0.35), 0.45);
  // Curva da esquina até início da subida da Rua Periquito (ancorada ao relevo)
  buildWallRun(-210.0, 196.3, -211.7, 195.7, 0.22, 1.82, 1.82, matStuccoBeige, 1.35);
  buildWallRun(-211.7, 195.7, -212.8, 194.3, 0.22, 1.82, 1.82, matStuccoBeige, 1.35);
  buildWallRun(-212.8, 194.3, -212.9, 191.7, 0.22, 1.82, 1.85, matStuccoBeige, 1.35);
  // Trecho superior em blocos de concreto aparentes com "NÃO JOGUE LIXO" (Vista 1 & 2)
  buildWallRun(-212.9, 191.7, -212.4, 187.8, 0.24, 2.08, 2.08, matBlockWall, 1.45);
  // Portão metálico cinza estriado com pilares de concreto (substitui placa cinza lisa flutuante na Rua Periquito)
  const matSlidingGate = new THREE.MeshStandardMaterial({
    map: corrugatedTex,
    color: 0xa2abb6,
    roughness: 0.48,
    metalness: 0.38,
    side: THREE.DoubleSide,
  });
  buildWallRun(-212.4, 187.8, -212.34, 187.58, 0.26, 2.18, 2.18, matConcrete, 1.45);
  buildWallRun(-212.34, 187.58, -211.86, 185.82, 0.12, 2.05, 2.05, matSlidingGate, 1.35);
  buildWallRun(-211.86, 185.82, -211.8, 185.6, 0.26, 2.18, 2.18, matConcrete, 1.45);
  buildWallRun(-212.4, 187.8, -211.8, 185.6, 0.22, 2.16, 2.16, matConcrete, -1.96);

  // Calçada contínua real em concreto fechando 100% da fenda entre a pista oficial (Geoportal 3489/7895) e o muro da esquina
  {
    const cornerWalkPairs = [
      [[-208.90, 198.78], [-208.70, 196.48]],
      [[-211.20, 197.76], [-210.00, 196.08]],
      [[-213.20, 196.68], [-211.65, 195.48]],
      [[-213.86, 195.88], [-212.60, 194.25]],
      [[-214.48, 194.84], [-212.65, 193.10]],
      [[-214.84, 193.70], [-212.68, 191.68]],
      [[-214.74, 192.26], [-212.50, 190.10]],
      [[-214.26, 189.78], [-212.22, 187.78]],
      [[-213.76, 187.20], [-211.80, 185.60]],
      [[-213.48, 184.50], [-211.55, 184.30]],
    ];
    const swTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#bcb9b2';
      ctx.fillRect(0, 0, w, h);
      // Granulação orgânica sem padrão diagonal regular
      for (let i = 0; i < 3200; i++) {
        const s1 = Math.sin(i * 12.9898 + 4.13) * 43758.5453;
        const s2 = Math.sin(i * 78.233 + 1.91) * 43758.5453;
        const rx = Math.floor((s1 - Math.floor(s1)) * w);
        const ry = Math.floor((s2 - Math.floor(s2)) * h);
        const sz = (i % 7 === 0) ? 2 : 1;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(56,52,46,0.055)';
        ctx.fillRect(rx, ry, sz, sz);
      }
      ctx.strokeStyle = 'rgba(72,68,62,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.lineTo(w, h * 0.5);
      ctx.moveTo(w * 0.5, 0);
      ctx.lineTo(w * 0.5, h);
      ctx.stroke();
    }, 1, 1);
    const swMat = new THREE.MeshStandardMaterial({
      map: swTex,
      roughness: 0.93,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x9b9890,
      roughness: 0.95,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const swPos = [];
    const swUv = [];
    const swIdx = [];
    const cbPos = [];
    const cbUv = [];
    const cbIdx = [];
    const pushQuadTo = (posArr, uvArr, idxArr, a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1) => {
      const base = posArr.length / 3;
      posArr.push(...a, ...b, ...c, ...d);
      uvArr.push(u0, v0, u1, v0, u1, v1, u0, v1);
      idxArr.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    let sDist = 0;
    const prevR = cornerWalkPairs.map(([r, w], idx) => {
      if (idx > 0) sDist += Math.hypot(r[0] - cornerWalkPairs[idx - 1][0][0], r[1] - cornerWalkPairs[idx - 1][0][1]);
      const zRoadTop = sampleRoadElev(r[0], r[1]) + 0.355;
      const zWallTop = Math.max(zRoadTop + 0.04, sampleElev(w[0], w[1]) + 0.28);
      return { r, w, zRoadTop, zRoadBot: zRoadTop - 3.2, zWallTop, zWallBot: zWallTop - 3.2, d: sDist };
    });
    for (let i = 0; i < prevR.length - 1; i++) {
      const p0 = prevR[i];
      const p1 = prevR[i + 1];
      const u0 = p0.d * 0.65;
      const u1 = p1.d * 0.65;
      // Topo do passeio contínuo (da guia até o muro)
      pushQuadTo(
        swPos, swUv, swIdx,
        [p0.r[0], p0.r[1], p0.zRoadTop],
        [p1.r[0], p1.r[1], p1.zRoadTop],
        [p1.w[0], p1.w[1], p1.zWallTop],
        [p0.w[0], p0.w[1], p0.zWallTop],
        u0, 0, u1, 1
      );
      // Espelho frontal do meio-fio em concreto fosco limpo (elimina listras/pontinhos verticais)
      pushQuadTo(
        cbPos, cbUv, cbIdx,
        [p0.r[0], p0.r[1], p0.zRoadBot],
        [p1.r[0], p1.r[1], p1.zRoadBot],
        [p1.r[0], p1.r[1], p1.zRoadTop],
        [p0.r[0], p0.r[1], p0.zRoadTop],
        u0, 0, u1, 0.45
      );
    }
    // Tampas das extremidades (norte e sul) em concreto fosco para fechar o sólido
    const first = prevR[0];
    pushQuadTo(
      cbPos, cbUv, cbIdx,
      [first.r[0], first.r[1], first.zRoadBot],
      [first.w[0], first.w[1], first.zWallBot],
      [first.w[0], first.w[1], first.zWallTop],
      [first.r[0], first.r[1], first.zRoadTop]
    );
    const last = prevR[prevR.length - 1];
    pushQuadTo(
      cbPos, cbUv, cbIdx,
      [last.r[0], last.r[1], last.zRoadBot],
      [last.w[0], last.w[1], last.zWallBot],
      [last.w[0], last.w[1], last.zWallTop],
      [last.r[0], last.r[1], last.zRoadTop]
    );
    const cornerWalkMesh = new THREE.Mesh(buildGeometryFromBuffers(swPos, swUv, null, swIdx), swMat);
    cornerWalkMesh.name = 'calcada_esquina_periquito_tv_pardal';
    cornerWalkMesh.receiveShadow = true;
    cornerWalkMesh.castShadow = true;
    houseGroup.add(cornerWalkMesh);

    const cornerCurbMesh = new THREE.Mesh(buildGeometryFromBuffers(cbPos, cbUv, null, cbIdx), curbMat);
    cornerCurbMesh.name = 'meiofio_esquina_periquito_tv_pardal';
    cornerCurbMesh.receiveShadow = true;
    cornerCurbMesh.castShadow = true;
    houseGroup.add(cornerCurbMesh);
  }

  // Padrão de entrada CEMIG real (Rua Periquito, face externa do muro entre portão social e antena parabólica)
  // Ref.: streetview_X45NYXK4HKMxhsR8QpeB2w_yaw114.jpg (eletroduto metálico + caixa de medidor embutida)
  {
    const px = -212.25;
    const py = 195.00;
    const wdx = -212.8 - (-211.7);
    const wdy = 194.3 - 195.7;
    const wlen = Math.hypot(wdx, wdy) || 1;
    // Normal externa voltada para a Rua Periquito (WNW)
    const onx = wdy / wlen;
    const ony = -wdx / wlen;
    const wallAng = Math.atan2(wdy, wdx);
    const zSidewalk = Math.max(sampleElev(px, py) + 0.14, sampleRoadElev(px, py) + 0.36);
    const zMeterBot = zSidewalk + 1.05;
    const zMeterTop = zSidewalk + 1.48;
    const zMastTop = Math.max(zSidewalk + 4.35, zMainRoof + 0.08);
    const matMastSteel = makeMat(0x6e7882, 0.42, 0.55);

    const meterBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.40, 0.13, zMeterTop - zMeterBot),
      makeMat(0xcfd6de, 0.55, 0.25)
    );
    meterBox.position.set(px + onx * 0.125, py + ony * 0.125, 0.5 * (zMeterBot + zMeterTop));
    meterBox.rotation.z = wallAng;
    meterBox.castShadow = true;
    meterBox.receiveShadow = true;
    houseGroup.add(meterBox);

    const meterGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.04, 0.19),
      makeMat(0x1f2937, 0.25, 0.45)
    );
    meterGlass.position.set(px + onx * 0.18, py + ony * 0.18, zMeterBot + 0.24);
    meterGlass.rotation.z = wallAng;
    houseGroup.add(meterGlass);

    // Eletroduto contínuo da calçada até o topo com braçadeiras no muro
    const mastBot = zSidewalk + 0.04;
    const mastH = Math.max(2.6, zMastTop - mastBot);
    const mastGeo = new THREE.CylinderGeometry(0.036, 0.040, mastH, 8);
    mastGeo.rotateX(Math.PI / 2);
    const mast = new THREE.Mesh(mastGeo, matMastSteel);
    mast.position.set(px + onx * 0.15, py + ony * 0.15, mastBot + mastH * 0.5);
    mast.castShadow = true;
    houseGroup.add(mast);

    for (const cz of [zSidewalk + 0.55, zSidewalk + 1.72]) {
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.05), matMastSteel);
      clamp.position.set(px + onx * 0.14, py + ony * 0.14, cz);
      clamp.rotation.z = wallAng;
      houseGroup.add(clamp);
    }

    // Bengala/cabeçote no topo do eletroduto
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.20, 0.09), matMastSteel);
    head.position.set(px + onx * 0.21, py + ony * 0.21, zMastTop);
    head.rotation.z = wallAng;
    houseGroup.add(head);

    // Ramal de entrada aéreo discreto até o poste Duplo-T da Rua Periquito (-219.4, 194.2)
    const dropPts = [];
    const ax = px + onx * 0.23;
    const ay = py + ony * 0.23;
    const az = zMastTop;
    const bx = -219.4;
    const by = 194.2;
    const bz = sampleElev(bx, by) + 6.95;
    for (let s = 0; s <= 6; s++) {
      const t = s / 6;
      const sag = -0.35 * 4 * t * (1 - t);
      dropPts.push(new THREE.Vector3(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t + sag));
    }
    const dropGeo = new THREE.BufferGeometry().setFromPoints(dropPts);
    houseGroup.add(new THREE.Line(dropGeo, new THREE.LineBasicMaterial({ color: 0x1f2937, transparent: true, opacity: 0.65 })));

    // Hidrômetro / caixa baixa visível acima do meio-fio junto ao portão social na Travessa Pardal
    const hx = -208.45;
    const hy = 196.86;
    const hz = sampleElev(hx, hy) + 0.14;
    const hBox = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.09, 0.28), makeMat(0xcbd2d9, 0.58, 0.22));
    hBox.position.set(hx - 0.33 * 0.13, hy + 0.94 * 0.13, hz + 0.90);
    hBox.rotation.z = Math.atan2(2.7, 7.7);
    houseGroup.add(hBox);
  }

  group.add(houseGroup);

  // Registrar fachada norte principal para teleporte/referência sem sobrescrever com painel genérico
  const [faX, faY] = uvToXY(0.3, 0.3);
  const [fbX, fbY] = uvToXY(8.7, 0.3);
  allFrontWalls.push({
    id: bId,
    a: [faX, faY],
    b: [fbX, fbY],
    nx: -SX,
    ny: -SY,
    midX: 0.5 * (faX + fbX),
    midY: 0.5 * (faY + fbY),
    za: zCorner,
    zb: zGar,
    zSill: zGround,
    h: 6.1,
    streetName: 'Travessa Pardal',
    isCustom3D: true,
  });
  void furnitureGroup;
}

// ── Construtor Principal do Bairro 3D Realista ────────────────────────────────
export async function buildUrbanWorld({ renderer, terrain, onProgress }) {
  const { sampleElev } = terrain;
  const group = new THREE.Group();
  group.name = 'bairro_pedreira_realista';

  const furnitureGroup = new THREE.Group();
  furnitureGroup.name = 'mobiliario_urbano';

  const yieldUi = () => new Promise((r) => setTimeout(r, 0));
  onProgress?.('Carregando malha viária contínua, MG-462, quadras e fachadas...', 34);

  const [
    osmResp,
    viarioResp,
    cqResp,
    courtLevelsResp,
    bldResp,
    geoBldResp,
    adjResp,
    labelsResp,
    fachadasResp,
    placesResp,
    osmPoisResp,
    mapillaryResp,
    kartaviewResp,
    gisResp,
    roadProfilesResp,
    houseCatalogResp,
    religResp,
    saudeResp,
  ] = await Promise.all([
    fetch('osm_cache.json'),
    fetch('referencias_satelite/geoportal_edgv_1000_sistema_viario_poligono_pedreira.geojson'),
    fetch('referencias_satelite/geoportal_edgv_1000_campo_quadra_poligono_pedreira.geojson'),
    fetch('/api/court-levels').catch(() => null),
    fetch('overture_buildings_modelados.geojson'),
    fetch('referencias_satelite/geoportal_edgv_1000_edificacao_poligono_pedreira.geojson').catch(() => null),
    fetch('ajustes_manuais_edificacoes.geojson').catch(() => null),
    fetch('labels.json'),
    fetch('/api/fachadas').catch(() => null),
    fetch('/api/places-pedreira').catch(() => null),
    fetch('/api/osm-pois').catch(() => null),
    fetch('/api/mapillary-images').catch(() => null),
    fetch('/api/kartaview-images').catch(() => null),
    fetch('/api/gis-layers').catch(() => null),
    fetch('/api/road-profiles').catch(() => null),
    fetch('/api/house-catalog').catch(() => null),
    fetch('referencias_satelite/geoportal_live/edgv_1000_edif_religiosa_poligono.geojson').catch(() => null),
    fetch('referencias_satelite/geoportal_live/edgv_1000_edif_saude_poligono.geojson').catch(() => null),
  ]);

  const [
    osmData,
    viarioGeo,
    cqGeo,
    courtLevels,
    bldGeo,
    geoBldGeo,
    adjGeo,
    labelsJson,
    fachadasList,
    placesData,
    osmPoisData,
    mapillaryData,
    kartaviewData,
    gisData,
    roadProfilesData,
    houseCatalog,
    religGeo,
    saudeGeo,
  ] = await Promise.all([
    osmResp.json(),
    viarioResp.json(),
    cqResp.json(),
    courtLevelsResp && courtLevelsResp.ok ? courtLevelsResp.json() : {},
    bldResp.json(),
    geoBldResp && geoBldResp.ok ? geoBldResp.json().catch(() => null) : null,
    adjResp && adjResp.ok ? adjResp.json() : null,
    labelsResp.json(),
    fachadasResp && fachadasResp.ok ? fachadasResp.json() : [],
    placesResp ? placesResp.json().catch(() => ({ enabled: false, places: [] })) : { enabled: false, places: [] },
    osmPoisResp && osmPoisResp.ok ? osmPoisResp.json().catch(() => ({ pois: [] })) : { pois: [] },
    mapillaryResp && mapillaryResp.ok ? mapillaryResp.json().catch(() => ({ enabled: false, images: [] })) : { enabled: false, images: [] },
    kartaviewResp && kartaviewResp.ok ? kartaviewResp.json().catch(() => ({ enabled: false, images: [] })) : { enabled: false, images: [] },
    gisResp && gisResp.ok ? gisResp.json().catch(() => null) : null,
    roadProfilesResp && roadProfilesResp.ok ? roadProfilesResp.json().catch(() => null) : null,
    houseCatalogResp && houseCatalogResp.ok ? houseCatalogResp.json().catch(() => null) : null,
    religResp && religResp.ok ? religResp.json().catch(() => null) : null,
    saudeResp && saudeResp.ok ? saudeResp.json().catch(() => null) : null,
  ]);
  const initialQuotaExceeded = Boolean(placesResp && placesResp.status === 429) || Boolean(placesData?.quotaExceeded);

  const roadProfileIndex = buildRoadSegmentIndex(roadProfilesData?.ways || []);
  const sampleRoadElev = (mx, my, flatMarginM = 0.85) =>
    roadProfileIndex.segments.length
      ? sampleSmoothRoadSurface(mx, my, roadProfileIndex, sampleElev, 3.2, flatMarginM)
      : sampleElev(mx, my);
  const sampleGeoRoadElev = (mx, my) => sampleRoadElev(mx, my, 1.95);

  const R = 700;
  const clampXY = (x, y) => Math.abs(x) <= R + 35 && Math.abs(y) <= R + 35;

  const BLOCK_CELL = 2.0;
  const blockedCells = new Set();
  const markBlockedBox = (minX, minY, maxX, maxY, pad = 1.5) => {
    const x0 = Math.floor((minX - pad) / BLOCK_CELL);
    const x1 = Math.ceil((maxX + pad) / BLOCK_CELL);
    const y0 = Math.floor((minY - pad) / BLOCK_CELL);
    const y1 = Math.ceil((maxY + pad) / BLOCK_CELL);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) blockedCells.add(`${gx},${gy}`);
    }
  };
  const markBlockedSeg = (ax, ay, bx, by, halfW = 3.5) => {
    const len = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(len / 1.5));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      markBlockedBox(px, py, px, py, halfW);
    }
  };
  const isSpotBlocked = (mx, my) => blockedCells.has(`${Math.floor(mx / BLOCK_CELL)},${Math.floor(my / BLOCK_CELL)}`);

  // ── 0. Pré-indexação Completa de Edificações (Geoportal 1:1000 em Todo o Bairro + Overture) ──
  const REF_HOUSE_ID = 'af70e86f-f306-46cd-a3ae-afa83517e829';
  const CORRIDOR_CX = -205.0;
  const CORRIDOR_CY = 195.0;
  const CORRIDOR_RADIUS = 115.0;

  let refHouseSpot = null;
  let refHouseRingLocal = null;
  const manualEntries = [];
  if (adjGeo?.features?.length) {
    for (const af of adjGeo.features) {
      if (af?.id === REF_HOUSE_ID || af?.properties?.tipo === 'pegada_casa_indicada_pelo_usuario') {
        refHouseSpot = {
          nome: 'Casa de Referência · Travessa Pardal, 39',
          x: -218.5,
          z: -198.0,
          lookX: -204.5,
          lookZ: -193.8,
        };
        const ring = af.geometry?.coordinates?.[0];
        if (Array.isArray(ring) && ring.length >= 3) {
          refHouseRingLocal = ring.map((c) => lonLatToLocal(c[0], c[1]));
        }
      }
      manualEntries.push({ feat: af, coordType: 'lonlat' });
    }
  }

  // Pré-indexar polígonos de vias e quadras para impedir edificações sobre pista, cruzamentos ou campos
  const preViarioPolys = [];
  for (const feat of viarioGeo?.features || []) {
    if (IGNORED_VIARIO_OIDS.has(feat?.properties?.OBJECTID)) continue;
    const geom = feat?.geometry;
    if (!geom) continue;
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates || [];
    for (const poly of polys) {
      const rings = poly.map((ring) => ring.map((c) => utmToLocal(c[0], c[1])));
      if (!rings[0] || rings[0].length < 3) continue;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of rings[0]) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
      }
      if (maxX < MIN_C || minX > MAX_C || maxY < MIN_C || minY > MAX_C) continue;
      preViarioPolys.push({ rings, bbox: [minX, minY, maxX, maxY] });
    }
  }
  const preCourtPolys = [];
  for (const feat of cqGeo?.features || []) {
    const geom = feat?.geometry;
    if (!geom) continue;
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates || [];
    for (const poly of polys) {
      const rings = poly.map((ring) => ring.map((c) => utmToLocal(c[0], c[1])));
      if (!rings[0] || rings[0].length < 3) continue;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of rings[0]) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
      }
      preCourtPolys.push({ rings, bbox: [minX, minY, maxX, maxY] });
    }
  }
  const preInstitutionalPolys = [];
  for (const instGeo of [religGeo, saudeGeo]) {
    for (const feat of instGeo?.features || []) {
      const geom = feat?.geometry;
      if (!geom) continue;
      const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates || [];
      for (const poly of polys) {
        const rings = poly.map((ring) => ring.map((c) => utmToLocal(c[0], c[1])));
        if (!rings[0] || rings[0].length < 3) continue;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of rings[0]) {
          if (p[0] < minX) minX = p[0];
          if (p[0] > maxX) maxX = p[0];
          if (p[1] < minY) minY = p[1];
          if (p[1] > maxY) maxY = p[1];
        }
        preInstitutionalPolys.push({ rings, bbox: [minX - 1.5, minY - 1.5, maxX + 1.5, maxY + 1.5] });
      }
    }
  }

  const isInsidePrePoly = (px, py, list) => {
    for (const item of list) {
      const [x0, y0, x1, y1] = item.bbox;
      if (px < x0 || px > x1 || py < y0 || py > y1) continue;
      if (pointInRings(px, py, item.rings)) return true;
    }
    return false;
  };
  const overlapsPrePoly = (pts, cx, cy, list) => {
    if (isInsidePrePoly(cx, cy, list)) return true;
    let hits = 0;
    for (let i = 0; i < pts.length; i++) {
      if (isInsidePrePoly(pts[i][0], pts[i][1], list)) {
        hits++;
        if (hits >= 2) return true;
      }
    }
    return false;
  };

  // Pré-indexar dicas de altura, comércios e escolas (Google Places, OSM, labels, laudos SV)
  const laudoHeightById = new Map();
  for (const f of fachadasList || []) {
    if (f?.building_id && Number.isFinite(Number(f.altura_m))) {
      laudoHeightById.set(f.building_id, Number(f.altura_m));
    }
  }
  const commercialPts = [];
  for (const p of placesData?.places || []) {
    if (Number.isFinite(p.lat) && Number.isFinite(p.lon)) {
      const [lx, ly] = lonLatToLocal(p.lon, p.lat);
      if (clampXY(lx, ly)) commercialPts.push([lx, ly]);
    }
  }
  for (const poi of osmPoisData?.pois || []) {
    if (Number.isFinite(poi.lat) && Number.isFinite(poi.lon)) {
      const [lx, ly] = lonLatToLocal(poi.lon, poi.lat);
      if (clampXY(lx, ly)) commercialPts.push([lx, ly]);
    }
  }
  const schoolPts = [];
  for (const lbl of labelsJson?.labels || []) {
    if (lbl?.tipo === 'escola' && Number.isFinite(lbl.x) && Number.isFinite(lbl.y)) {
      schoolPts.push([lbl.x, lbl.y]);
    }
  }

  const snapStoryHeight = (rawH, isRuin = false, isCommercial = false) => {
    if (isRuin) return 2.85;
    if (rawH >= 8.2) return 9.30;
    if (rawH >= 4.9) return 6.20;
    if (isCommercial) return 3.55;
    if (rawH < 2.95) return 2.85;
    return 3.15;
  };

  const overlapsRefHouse = (pts, ax) => {
    if (!refHouseRingLocal) return false;
    if (pointInRing(ax.cx, ax.cy, refHouseRingLocal)) return true;
    for (const p of pts) {
      if (pointInRing(p[0], p[1], refHouseRingLocal)) return true;
      for (let i = 0; i < refHouseRingLocal.length; i++) {
        const a = refHouseRingLocal[i];
        const b = refHouseRingLocal[(i + 1) % refHouseRingLocal.length];
        if (distPointToSeg2D(p[0], p[1], a[0], a[1], b[0], b[1]) < 1.35) return true;
      }
    }
    return false;
  };

  const simplifyRingClean = (pts) => {
    if (pts.length <= 4) return pts;
    const dedup = [];
    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i];
      const prev = dedup[dedup.length - 1];
      if (!prev || Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) >= 0.24) {
        dedup.push(cur);
      }
    }
    if (dedup.length > 3 && Math.hypot(dedup[0][0] - dedup[dedup.length - 1][0], dedup[0][1] - dedup[dedup.length - 1][1]) < 0.24) {
      dedup.pop();
    }
    if (dedup.length <= 4) return dedup;
    const out = [];
    const n = dedup.length;
    for (let i = 0; i < n; i++) {
      const a = dedup[(i - 1 + n) % n];
      const b = dedup[i];
      const c = dedup[(i + 1) % n];
      const d = distPointToSeg2D(b[0], b[1], a[0], a[1], c[0], c[1]);
      if (d >= 0.11 || out.length + (n - i) <= 3) out.push(b);
    }
    return out.length >= 3 ? out : dedup;
  };

  const normalizePolygonPts = (ringRaw, coordType) => {
    if (!ringRaw || ringRaw.length < 3) return null;
    const raw = [];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const c of ringRaw) {
      const [x, y] = coordType === 'utm' ? utmToLocal(c[0], c[1]) : lonLatToLocal(c[0], c[1]);
      raw.push([x, y]);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (raw.length < 3 || !clampXY(0.5 * (minX + maxX), 0.5 * (minY + maxY))) return null;
    if (raw.length > 3 && Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]) < 0.05) {
      raw.pop();
    }
    const pts = simplifyRingClean(raw);
    if (pts.length < 3) return null;

    let area2 = 0;
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % pts.length];
      area2 += p0[0] * p1[1] - p1[0] * p0[1];
    }
    if (area2 < 0) pts.reverse();
    const ax = getPolygonMajorAxis(pts);
    return { pts, minX, maxX, minY, maxY, ax, areaM2: Math.abs(area2) * 0.5 };
  };

  // Coletar TODAS as edificações Geoportal 1:1000 dentro do recorte do bairro (com grade espacial rápida)
  const GP_CELL = 24;
  const gpBuckets = new Map();
  const geoportalEntries = [];
  for (const feat of geoBldGeo?.features || []) {
    const geom = feat?.geometry;
    if (!geom) continue;
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates || [];
    const prop = feat.properties || {};
    const oid = prop.OBJECTID;
    const isRuinOrBrick = prop.LAYER === 'ED_CONSTRUCAO_FUNDACAO_RUINA';
    for (const poly of polys) {
      const norm = normalizePolygonPts(poly[0], 'utm');
      if (!norm || norm.areaM2 < 4.0) continue;
      if (overlapsRefHouse(norm.pts, norm.ax)) continue;
      if (isInsidePrePoly(norm.ax.cx, norm.ax.cy, preViarioPolys)) continue;
      if (overlapsPrePoly(norm.pts, norm.ax.cx, norm.ax.cy, preCourtPolys)) continue;
      if (overlapsPrePoly(norm.pts, norm.ax.cx, norm.ax.cy, preInstitutionalPolys)) continue;

      const distCorridor = Math.hypot(norm.ax.cx - CORRIDOR_CX, norm.ax.cy - CORRIDOR_CY);
      const isCommercialPoi = commercialPts.some(([px, py]) => Math.hypot(px - norm.ax.cx, py - norm.ax.cy) < 16.5);
      const isSchool = schoolPts.some(([px, py]) => Math.hypot(px - norm.ax.cx, py - norm.ax.cy) < 42.0) && norm.areaM2 > 75;
      const entry = {
        bId: `gp1k_${oid || geoportalEntries.length}`,
        prop,
        isRefHouse: false,
        isGeoportal: true,
        isPriorityNeighborhood: distCorridor <= CORRIDOR_RADIUS,
        isRuinOrBrick,
        isCommercialPoi,
        isSchool,
        distCorridor,
        ...norm,
      };
      geoportalEntries.push(entry);
      const cx0 = Math.floor((norm.minX - 2) / GP_CELL);
      const cx1 = Math.ceil((norm.maxX + 2) / GP_CELL);
      const cy0 = Math.floor((norm.minY - 2) / GP_CELL);
      const cy1 = Math.ceil((norm.maxY + 2) / GP_CELL);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cy = cy0; cy <= cy1; cy++) {
          const k = `${cx},${cy}`;
          let list = gpBuckets.get(k);
          if (!list) { list = []; gpBuckets.set(k, list); }
          list.push(entry);
        }
      }
    }
  }

  const findNearbyGeoportal = (px, py, pad = 2) => {
    const out = [];
    const cx0 = Math.floor((px - pad) / GP_CELL);
    const cx1 = Math.ceil((px + pad) / GP_CELL);
    const cy0 = Math.floor((py - pad) / GP_CELL);
    const cy1 = Math.ceil((py + pad) / GP_CELL);
    const seen = new Set();
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const list = gpBuckets.get(`${cx},${cy}`);
        if (!list) continue;
        for (const gp of list) {
          if (!seen.has(gp.bId)) {
            seen.add(gp.bId);
            out.push(gp);
          }
        }
      }
    }
    return out;
  };

  // Filtrar Overture apenas para áreas fora da cobertura Geoportal 1:1000 (preservando dicas de altura)
  const ovRaw = (bldGeo?.features || []).filter(
    (f) => f?.id !== REF_HOUSE_ID && f?.properties?.source_id !== REF_HOUSE_ID
  );
  const ovHints = [];
  const overtureEntries = [];
  let bParseCounter = 0;

  for (const feat of ovRaw) {
    const geom = feat?.geometry;
    if (!geom) continue;
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates || [];
    const prop = feat.properties || {};
    const bId = feat.id || prop.source_id || `bld_${bParseCounter}`;
    for (const poly of polys) {
      const norm = normalizePolygonPts(poly[0], 'lonlat');
      if (!norm) continue;
      if (overlapsRefHouse(norm.pts, norm.ax)) continue;
      if (isInsidePrePoly(norm.ax.cx, norm.ax.cy, preViarioPolys)) continue;
      if (overlapsPrePoly(norm.pts, norm.ax.cx, norm.ax.cy, preCourtPolys)) continue;
      if (overlapsPrePoly(norm.pts, norm.ax.cx, norm.ax.cy, preInstitutionalPolys)) continue;

      const distC = Math.hypot(norm.ax.cx - CORRIDOR_CX, norm.ax.cy - CORRIDOR_CY);
      const areaApprox = norm.ax.lenU * norm.ax.lenV;
      const ovHash = Math.abs(Math.round(norm.ax.cx * 17 + norm.ax.cy * 31));
      const isCommercialPoi = commercialPts.some(([px, py]) => Math.hypot(px - norm.ax.cx, py - norm.ax.cy) < 18.0);
      const isSchool = schoolPts.some(([px, py]) => Math.hypot(px - norm.ax.cx, py - norm.ax.cy) < 42.0) && norm.areaM2 > 75;
      const rawOvH = Number(prop.height || prop.altura_m || laudoHeightById.get(bId) || 0);
      const baseH = rawOvH > 0
        ? snapStoryHeight(rawOvH, false, isCommercialPoi)
        : (isSchool ? 6.20 : areaApprox > 195 ? 6.20 : areaApprox > 95 && ovHash % 3 === 0 ? 6.20 : isCommercialPoi ? 3.55 : 3.15);

      const nearGp = findNearbyGeoportal(norm.ax.cx, norm.ax.cy, Math.max(8, norm.ax.lenU * 0.6));
      let replacedByGeoportal = false;
      for (const gp of nearGp) {
        if (
          pointInRing(gp.ax.cx, gp.ax.cy, norm.pts) ||
          pointInRing(norm.ax.cx, norm.ax.cy, gp.pts) ||
          Math.hypot(gp.ax.cx - norm.ax.cx, gp.ax.cy - norm.ax.cy) < 7.0
        ) {
          replacedByGeoportal = true;
          break;
        }
      }
      if (replacedByGeoportal) {
        ovHints.push({ cx: norm.ax.cx, cy: norm.ax.cy, h: baseH });
      } else {
        overtureEntries.push({
          bId,
          prop,
          isRefHouse: false,
          isGeoportal: false,
          isPriorityNeighborhood: distC <= CORRIDOR_RADIUS + 8,
          isRuinOrBrick: false,
          isCommercialPoi,
          isSchool,
          inheritedHeight: baseH,
          ...norm,
        });
      }
      bParseCounter++;
    }
  }

  // Calibrar alturas arquitetônicas reais (pavimentos fechados) para as 2.900+ feições Geoportal 1:1000
  for (const gp of geoportalEntries) {
    const nearGp = findNearbyGeoportal(gp.ax.cx, gp.ax.cy, 11.0);
    let clusterCount = 0;
    let clusterMaxArea = gp.areaM2;
    for (const other of nearGp) {
      if (Math.hypot(other.ax.cx - gp.ax.cx, other.ax.cy - gp.ax.cy) <= 10.5) {
        clusterCount++;
        if (other.areaM2 > clusterMaxArea) clusterMaxArea = other.areaM2;
      }
    }
    const gHash = Math.abs(Math.round(gp.ax.cx * 17 + gp.ax.cy * 31));
    const laudoH = laudoHeightById.get(gp.bId);
    if (gp.isRuinOrBrick) {
      gp.inheritedHeight = 2.85;
    } else if (laudoH != null) {
      gp.inheritedHeight = snapStoryHeight(laudoH, false, gp.isCommercialPoi);
    } else if (gp.isSchool) {
      gp.inheritedHeight = 6.20;
    } else if (gp.areaM2 < 24 && clusterCount > 1 && gp.areaM2 < clusterMaxArea * 0.55) {
      // Puxado / garagem / varanda lateral térrea escalonada
      gp.inheritedHeight = 2.85;
      gp.isAnnex = true;
    } else if (gp.areaM2 > 240 && gHash % 4 === 0) {
      gp.inheritedHeight = 9.30; // 3 pavimentos (pequeno prédio residencial/misto)
    } else if (gp.areaM2 > 135 || (gp.areaM2 > 68 && gHash % 3 === 0)) {
      gp.inheritedHeight = 6.20; // 2 pavimentos (sobrado)
    } else if (gp.isCommercialPoi) {
      gp.inheritedHeight = gp.areaM2 > 95 ? 6.20 : 3.55;
    } else {
      gp.inheritedHeight = 3.15; // 1 pavimento residencial padrão
    }
  }

  // Injetar igrejas e posto de saúde oficiais (Geoportal 1:1000) com nomes e geometria deduplicada
  const officialInstitutionalAnchors = [];
  const pushOfficialInst = (geo, kind, allowedOids, defaultH) => {
    for (const feat of geo?.features || []) {
      const prop = feat?.properties || {};
      const oid = Number(prop.OBJECTID);
      if (allowedOids && !allowedOids.has(oid)) continue;
      const geom = feat?.geometry;
      if (!geom) continue;
      const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates || [];
      for (const poly of polys) {
        const norm = normalizePolygonPts(poly[0], 'utm');
        if (!norm || norm.areaM2 < 20) continue;
        const bId = `inst_${kind}_${oid}`;
        const nome = String(prop.NOME || '').trim();
        const isMainChurch = kind === 'relig' && oid === 122;
        const entry = {
          bId,
          prop,
          isRefHouse: false,
          isGeoportal: true,
          isPriorityNeighborhood: true,
          isRuinOrBrick: false,
          isCommercialPoi: false,
          isSchool: false,
          isChurch: kind === 'relig',
          isMainChurch,
          isHealthClinic: kind === 'saude',
          institutionalName: nome,
          inheritedHeight: kind === 'relig' ? (isMainChurch ? 6.8 : oid === 121 ? 5.2 : 4.2) : defaultH,
          ...norm,
        };
        geoportalEntries.push(entry);
        officialInstitutionalAnchors.push({
          bId,
          kind,
          nome,
          normName: nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
          cx: norm.ax.cx,
          cy: norm.ax.cy,
          oid,
        });
      }
    }
  };
  pushOfficialInst(religGeo, 'relig', new Set([120, 121, 122]), 5.2);
  pushOfficialInst(saudeGeo, 'saude', new Set([57]), 4.2);

  const parsedBuildings = [];
  for (const me of manualEntries) {
    const geom = me.feat?.geometry;
    if (!geom) continue;
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates || [];
    const prop = me.feat.properties || {};
    const bId = me.feat.id || prop.source_id || `adj_${bParseCounter++}`;
    const isRefHouse = prop.tipo === 'pegada_casa_indicada_pelo_usuario';
    for (const poly of polys) {
      const norm = normalizePolygonPts(poly[0], 'lonlat');
      if (!norm) continue;
      parsedBuildings.push({
        bId,
        prop,
        isRefHouse,
        isGeoportal: false,
        isPriorityNeighborhood: true,
        isRuinOrBrick: false,
        isCommercialPoi: false,
        isSchool: false,
        inheritedHeight: 3.15,
        ...norm,
      });
    }
  }
  parsedBuildings.push(...geoportalEntries, ...overtureEntries);

  const BLD_CELL = 24;
  const bldBuckets = new Map();
  for (const bEntry of parsedBuildings) {
    markBlockedBox(bEntry.minX, bEntry.minY, bEntry.maxX, bEntry.maxY, 1.4);
    const cx0 = Math.floor((bEntry.minX - 2) / BLD_CELL);
    const cx1 = Math.ceil((bEntry.maxX + 2) / BLD_CELL);
    const cy0 = Math.floor((bEntry.minY - 2) / BLD_CELL);
    const cy1 = Math.ceil((bEntry.maxY + 2) / BLD_CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const k = `${cx},${cy}`;
        let list = bldBuckets.get(k);
        if (!list) { list = []; bldBuckets.set(k, list); }
        list.push(bEntry);
      }
    }
  }

  function isInsideBuilding(px, py, pad = 0.45) {
    const list = bldBuckets.get(`${Math.floor(px / BLD_CELL)},${Math.floor(py / BLD_CELL)}`);
    if (!list) return false;
    for (const b of list) {
      if (px < b.minX - pad || px > b.maxX + pad || py < b.minY - pad || py > b.maxY + pad) continue;
      if (pointInRing(px, py, b.pts)) return true;
      if (pad > 0) {
        for (let i = 0; i < b.pts.length; i++) {
          const a = b.pts[i];
          const c = b.pts[(i + 1) % b.pts.length];
          if (distPointToSeg2D(px, py, a[0], a[1], c[0], c[1]) < pad) return true;
        }
      }
    }
    return false;
  }

  function distanceToNearestBuilding(px, py) {
    const cx0 = Math.floor(px / BLD_CELL);
    const cy0 = Math.floor(py / BLD_CELL);
    let best = Infinity;
    const seen = new Set();
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = bldBuckets.get(`${cx0 + dx},${cy0 + dy}`);
        if (!list) continue;
        for (const b of list) {
          if (seen.has(b)) continue;
          seen.add(b);
          if (pointInRing(px, py, b.pts)) return 0;
          const bx = Math.max(0, b.minX - px, px - b.maxX);
          const by = Math.max(0, b.minY - py, py - b.maxY);
          if (Math.hypot(bx, by) >= best) continue;
          for (let i = 0; i < b.pts.length; i++) {
            const a = b.pts[i];
            const c = b.pts[(i + 1) % b.pts.length];
            const d = distPointToSeg2D(px, py, a[0], a[1], c[0], c[1]);
            if (d < best) best = d;
          }
        }
      }
    }
    return best;
  }

  // ── 1. Vias Contínuas OSM + Rodovia MG-462 + Cruzamentos Limpos Geoportal ─────
  onProgress?.('Construindo ruas contínuas, cruzamentos limpos, calçadas e MG-462...', 48);
  await yieldUi();

  const roadPos = [];
  const roadUv = [];
  const roadIdx = [];
  const brRoadPos = [];
  const brRoadUv = [];
  const brRoadIdx = [];
  const geoRoadPos = [];
  const geoRoadUv = [];
  const geoRoadIdx = [];
  const roadSkirtPos = [];
  const roadSkirtUv = [];
  const roadSkirtIdx = [];
  const sidewalkPos = [];
  const sidewalkUv = [];
  const sidewalkIdx = [];
  const pedPos = [];
  const pedUv = [];
  const pedIdx = [];
  const yellowPos = [];
  const yellowIdx = [];
  const whitePos = [];
  const whiteIdx = [];
  const railPos = [];
  const railIdx = [];
  const auditRetainingHits = [];
  const auditSidewalkHits = [];
  const auditJunctionClears = [];
  const auditSvFiltered = [];
  const auditBuildingOverlaps = [];
  let totalRetainingQuads = 0;
  let totalSidewalkTrimmed = 0;
  let totalJunctionCleared = 0;
  let totalSvFiltered = 0;

  const radarStreets = [];
  const roadPoints = [];
  const lampPositions = [];
  const lampSeen = new Set();
  const polesByWay = new Map();
  const drivableSegments = []; // { wayId, hw, ax, ay, bx, by, halfAsph, streetName }
  const urbanWayRoads = [];

  // 1A. Coleta e indexação completa da malha OSM antes de gerar calçadas, faixas e postes
  const osmList = Array.isArray(osmData) ? osmData : osmData.elements || Object.values(osmData);
  const nodeLookup = {};
  for (const el of osmList) {
    if (el?.type === 'node' && el.lat != null && el.lon != null) nodeLookup[el.id] = [el.lat, el.lon];
  }

  const LOCKED_MANUAL_WAYS = new Set([485514441, 756122191, 485514435]);
  const preBldRings = [];
  for (const feat of geoBldGeo?.features || []) {
    const geom = feat?.geometry;
    if (!geom) continue;
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates || [];
    for (const p of polys) {
      if (!p?.[0] || p[0].length < 3) continue;
      const r = p[0].map((c) => utmToLocal(c[0], c[1]));
      if (r.some(([x, y]) => Math.abs(x) <= 740 && Math.abs(y) <= 740)) preBldRings.push(r);
    }
  }
  const realignViarioIdx = buildSpatialPolyIndex(preViarioPolys.map((p) => p.rings[0]));
  const realignBldgIdx = buildSpatialPolyIndex(preBldRings);

  const preCollectedWays = [];
  for (const el of osmList) {
    if (el?.type !== 'way' || !el.tags?.highway) continue;
    if (IGNORED_OSM_WAYS.has(el.id)) continue;
    const hw = el.tags.highway;
    let rawPts = [];
    if (Array.isArray(el.geometry)) {
      let geomArr = el.geometry;
      // Guarda defensiva: remover ponta inexistente da Travessa Pardal além da Rua Periquito
      if (el.id === 485514441 && geomArr.length > 4) geomArr = geomArr.slice(0, 4);
      rawPts = geomArr.map((g) => lonLatToLocal(g.lon, g.lat));
    } else if (Array.isArray(el.nodes)) {
      let nodeIds = el.nodes;
      if (el.id === 485514441 && nodeIds.length > 4) nodeIds = nodeIds.slice(0, 4);
      for (const nid of nodeIds) {
        const ll = nodeLookup[nid];
        if (ll) rawPts.push(lonLatToLocal(ll[1], ll[0]));
      }
    }
    rawPts = realignRoadPolyLocal(el.id, rawPts);
    if (el.id === 485514441 && rawPts.length >= 2) {
      rawPts[rawPts.length - 1] = [-217.3, 197.5];
    }
    preCollectedWays.push({ el, hw, rawPts });
  }
  const lockInputWays = preCollectedWays
    .filter((w) => w.rawPts.length >= 2)
    .map((w) => ({ id: w.el.id, pts: w.rawPts }));

  const travessaPeriquitoWays = [];
  for (const entry of preCollectedWays) {
    const { el, hw } = entry;
    let rawPts = entry.rawPts;
    const isBRPre = hw === 'primary' || hw === 'trunk' || hw === 'motorway';
    const isPedPre = hw === 'footway' || hw === 'path' || hw === 'steps' || hw === 'pedestrian';
    if (!isBRPre && !isPedPre && !LOCKED_MANUAL_WAYS.has(el.id) && realignViarioIdx.length && rawPts.some((p) => Math.abs(p[0]) <= 720 && Math.abs(p[1]) <= 720)) {
      const lockFn = buildRoadJunctionLockFn(lockInputWays, el.id, 0.85);
      rawPts = alignRoadToViario(rawPts, realignViarioIdx, realignBldgIdx, {
        isLockedFn: lockFn,
        maxShift: 4.8,
        minTrigger: 0.45,
        maxSegLen: 10.0,
      });
      // Deslocar vértices internos que ainda tocam polígonos de edificações para o eixo viário livre mais próximo
      rawPts = rawPts.map((pt, idx) => {
        if (idx === 0 || idx === rawPts.length - 1 || lockFn(pt[0], pt[1])) return pt;
        if (!isInsideBuilding(pt[0], pt[1], -0.15)) return pt;
        const prev = rawPts[Math.max(0, idx - 1)];
        const next = rawPts[Math.min(rawPts.length - 1, idx + 1)];
        const nudged = nudgeRoadPointClear(
          pt[0],
          pt[1],
          next[0] - prev[0],
          next[1] - prev[1],
          (x, y) => isInsideBuilding(x, y, -0.05),
          (x, y) => preViarioPolys.some((vp) => pointInRings(x, y, vp.rings)),
        );
        return nudged.shifted ? [nudged.x, nudged.y] : pt;
      });
    }
    const clipLimit = R - 22; // 728m, evita picos/degraus na borda externa do terreno (±750m)
    const clippedPolys = [];
    let curRun = [];
    const clipSegBox = (p0, p1) => {
      let t0 = 0, t1 = 1;
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
      const checks = [[-dx, p0[0] + clipLimit], [dx, clipLimit - p0[0]], [-dy, p0[1] + clipLimit], [dy, clipLimit - p0[1]]];
      for (const [p, q] of checks) {
        if (Math.abs(p) < 1e-9) { if (q < 0) return null; }
        else {
          const r = q / p;
          if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
          else { if (r < t0) return null; if (r < t1) t1 = r; }
        }
      }
      return [
        [p0[0] + t0 * dx, p0[1] + t0 * dy],
        [p0[0] + t1 * dx, p0[1] + t1 * dy],
      ];
    };
    for (let pi = 0; pi < rawPts.length - 1; pi++) {
      const clipped = clipSegBox(rawPts[pi], rawPts[pi + 1]);
      if (!clipped) {
        if (curRun.length >= 2) clippedPolys.push(curRun);
        curRun = [];
        continue;
      }
      if (!curRun.length) {
        curRun.push(clipped[0], clipped[1]);
      } else {
        const last = curRun[curRun.length - 1];
        if (Math.hypot(clipped[0][0] - last[0], clipped[0][1] - last[1]) > 0.4) {
          if (curRun.length >= 2) clippedPolys.push(curRun);
          curRun = [clipped[0], clipped[1]];
        } else if (Math.hypot(clipped[1][0] - last[0], clipped[1][1] - last[1]) > 0.25) {
          curRun.push(clipped[1]);
        }
      }
    }
    if (curRun.length >= 2) clippedPolys.push(curRun);

    const isPed = hw === 'footway' || hw === 'path' || hw === 'steps' || hw === 'pedestrian';
    const isBR = hw === 'primary' || hw === 'trunk' || hw === 'motorway';
    let totalW = LARGURA_TOTAL[hw] || 6.4;
    if (el.id === 485514441) totalW = 3.5;
    else if (el.id === 756122191) totalW = 4.8;
    else if (el.id === 485514435) totalW = 5.4;
    const streetName = fixStreetName(el.tags.name || el.tags.ref || '');

    for (const filteredPts of clippedPolys) {
      if (filteredPts.length < 2) continue;
      const pts = resamplePolyline(filteredPts, 2.0);
      if (isPed) {
        appendRibbon(pts, totalW * 0.5, sampleRoadElev, 0.27, pedPos, pedUv, pedIdx, 0.4);
        continue;
      }

      let asphW = larguraAsfalto(totalW, hw);
      if (el.id === 485514441) asphW = 3.5;
      else if (el.id === 756122191) asphW = 4.5;
      else if (el.id === 485514435) asphW = 3.9;
      const halfAsph = asphW * 0.5;
      radarStreets.push(filteredPts);
      urbanWayRoads.push({ wayId: el.id, hw, isBR, totalW, asphW, halfAsph, streetName, filteredPts, pts });

      for (let i = 0; i < filteredPts.length - 1; i++) {
        const [ax, ay] = filteredPts[i];
        const [bx, by] = filteredPts[i + 1];
        markBlockedSeg(ax, ay, bx, by, totalW * 0.55 + 1.1);
        const segObj = { wayId: el.id, hw, ax, ay, bx, by, halfAsph, streetName };
        drivableSegments.push(segObj);
        if (el.id === 485514441 || el.id === 756122191) travessaPeriquitoWays.push(segObj);

        const segLen = Math.hypot(bx - ax, by - ay);
        const hdg = Math.atan2(-(bx - ax), by - ay);
        const steps = Math.max(1, Math.ceil(segLen / 7));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const rx = ax + (bx - ax) * t;
          const ry = ay + (by - ay) * t;
          roadPoints.push({ x: rx, z: -ry, heading: hdg, name: streetName, isBR });
        }
      }

      // Faixa contínua de asfalto assentada sobre perfil viário alisado longitudinal e transversalmente
      if (isBR) {
        appendRoadRibbon3(pts, halfAsph, sampleRoadElev, 0.315, brRoadPos, brRoadUv, brRoadIdx, 0.14);
      } else {
        appendRoadRibbon3(pts, halfAsph, sampleRoadElev, 0.295, roadPos, roadUv, roadIdx, 0.15);
      }
    }
  }
  void travessaPeriquitoWays;

  // Índice espacial de segmentos viários (usado em calçadas, faixas, meio-fio, postes, placas e kart)
  const DR_CELL = 24;
  const drBuckets = new Map();
  for (const s of drivableSegments) {
    const x0 = Math.floor(Math.min(s.ax, s.bx) / DR_CELL);
    const x1 = Math.ceil(Math.max(s.ax, s.bx) / DR_CELL);
    const y0 = Math.floor(Math.min(s.ay, s.by) / DR_CELL);
    const y1 = Math.ceil(Math.max(s.ay, s.by) / DR_CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const k = `${cx},${cy}`;
        let list = drBuckets.get(k);
        if (!list) { list = []; drBuckets.set(k, list); }
        list.push(s);
      }
    }
  }

  // Garantia global no mesh do terreno: nenhum pico/triângulo de relevo fura qualquer rua do bairro
  if (terrain?.terrainMesh?.geometry && drivableSegments.length) {
    const tPos = terrain.terrainMesh.geometry.attributes.position;
    let touched = false;
    for (let i = 0; i < tPos.count; i++) {
      const vx = tPos.getX(i);
      const vy = tPos.getY(i);
      const cx = Math.floor(vx / DR_CELL);
      const cy = Math.floor(vy / DR_CELL);
      let bestMargin = Infinity;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const list = drBuckets.get(`${cx + dx},${cy + dy}`);
          if (!list) continue;
          for (const s of list) {
            const d = distPointToSeg2D(vx, vy, s.ax, s.ay, s.bx, s.by);
            const margin = d - s.halfAsph;
            if (margin < bestMargin) bestMargin = margin;
          }
        }
      }
      if (bestMargin <= 2.4) {
        const bestRoadZ = sampleRoadElev(vx, vy);
        const capZ = bestRoadZ - (bestMargin <= 0.6 ? 0.08 : 0.04);
        if (tPos.getZ(i) > capZ) {
          tPos.setZ(i, capZ);
          touched = true;
        }
      }
    }
    if (touched) {
      tPos.needsUpdate = true;
      terrain.terrainMesh.geometry.computeVertexNormals();
    }
  }

  function findNearestRoadForPoint(px, py) {
    const cx = Math.floor(px / DR_CELL);
    const cy = Math.floor(py / DR_CELL);
    let bestD = Infinity;
    let bestPt = null;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = drBuckets.get(`${cx + dx},${cy + dy}`);
        if (!list) continue;
        for (const s of list) {
          const abx = s.bx - s.ax;
          const aby = s.by - s.ay;
          const len2 = abx * abx + aby * aby;
          const t = len2 > 1e-8 ? Math.max(0, Math.min(1, ((px - s.ax) * abx + (py - s.ay) * aby) / len2)) : 0;
          const rx = s.ax + abx * t;
          const ry = s.ay + aby * t;
          const d = Math.hypot(px - rx, py - ry);
          if (d < bestD) {
            bestD = d;
            const segLen = Math.sqrt(len2) || 1;
            const tx = abx / segLen;
            const ty = aby / segLen;
            bestPt = {
              wayId: s.wayId,
              hw: s.hw,
              x: rx,
              y: ry,
              d,
              tx,
              ty,
              nx: -ty,
              ny: tx,
              halfAsph: s.halfAsph,
              streetName: s.streetName,
            };
          }
        }
      }
    }
    return bestPt;
  }

  function findOtherRoadHit(px, py, excludeWayId, pad = 0.65) {
    const cx = Math.floor(px / DR_CELL);
    const cy = Math.floor(py / DR_CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = drBuckets.get(`${cx + dx},${cy + dy}`);
        if (!list) continue;
        for (const s of list) {
          if (s.wayId === excludeWayId) continue;
          const d = distPointToSeg2D(px, py, s.ax, s.ay, s.bx, s.by);
          if (d < s.halfAsph + pad) return s;
        }
      }
    }
    return null;
  }

  function isOnAnyRoadAsphalt(px, py, extraPad = 0.2) {
    const cx = Math.floor(px / DR_CELL);
    const cy = Math.floor(py / DR_CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = drBuckets.get(`${cx + dx},${cy + dy}`);
        if (!list) continue;
        for (const s of list) {
          const d = distPointToSeg2D(px, py, s.ax, s.ay, s.bx, s.by);
          if (d < s.halfAsph + extraPad) return true;
        }
      }
    }
    return false;
  }

  // 1B. Polígonos oficiais de asfalto do Geoportal (alargamentos, esquinas e cruzamentos)
  const geoportalRoadPolys = [];
  const geoportalCrossings = [];
  for (const feat of viarioGeo.features || []) {
    if (IGNORED_VIARIO_OIDS.has(feat?.properties?.OBJECTID)) continue;
    const geom = feat?.geometry;
    if (!geom) continue;
    const isCrossing = feat?.properties?.LAYER === 'GE_CRUZAMENTO';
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
      if (maxX < MIN_C || minX > MAX_C || maxY < MIN_C || minY > MAX_C) continue;
      const entry = { rings: localRings, bbox: [minX, minY, maxX, maxY], isCrossing };
      geoportalRoadPolys.push(entry);
      if (isCrossing) geoportalCrossings.push(entry);
      const idxStart = geoRoadIdx.length;
      appendTriangulatedPolygon(
        localRings,
        sampleGeoRoadElev,
        isCrossing ? 0.258 : 0.242,
        geoRoadPos,
        geoRoadUv,
        geoRoadIdx,
        0.15,
        { maxRingStep: 3.5, maxEdgeM: 5.5, maxDzM: 0.30, maxDepth: 3 },
      );
      // Rasterizar apenas os triângulos efetivamente emitidos em blockedCells (evita varrer bboxes inteiras)
      for (let ti = idxStart; ti < geoRoadIdx.length; ti += 3) {
        const ia = geoRoadIdx[ti] * 3;
        const ib = geoRoadIdx[ti + 1] * 3;
        const ic = geoRoadIdx[ti + 2] * 3;
        const ax = geoRoadPos[ia], ay = geoRoadPos[ia + 1];
        const bx = geoRoadPos[ib], by = geoRoadPos[ib + 1];
        const cx = geoRoadPos[ic], cy = geoRoadPos[ic + 1];
        const gx0 = Math.floor(Math.min(ax, bx, cx) / BLOCK_CELL);
        const gx1 = Math.floor(Math.max(ax, bx, cx) / BLOCK_CELL);
        const gy0 = Math.floor(Math.min(ay, by, cy) / BLOCK_CELL);
        const gy1 = Math.floor(Math.max(ay, by, cy) / BLOCK_CELL);
        for (let gx = gx0; gx <= gx1; gx++) {
          const px = (gx + 0.5) * BLOCK_CELL;
          for (let gy = gy0; gy <= gy1; gy++) {
            const py = (gy + 0.5) * BLOCK_CELL;
            const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
            const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
            const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
            const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
            const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
            if (!(hasNeg && hasPos)) blockedCells.add(`${gx},${gy}`);
          }
        }
      }
    }
  }

  // Indexar polígonos viários e cruzamentos oficiais do Geoportal em buckets espaciais O(1)
  const VIARIO_CELL = 24;
  const viarioPolyBuckets = new Map();
  const crossingBuckets = new Map();
  for (const gp of geoportalRoadPolys) {
    const [x0, y0, x1, y1] = gp.bbox;
    for (let cx = Math.floor((x0 - 2) / VIARIO_CELL); cx <= Math.ceil((x1 + 2) / VIARIO_CELL); cx++) {
      for (let cy = Math.floor((y0 - 2) / VIARIO_CELL); cy <= Math.ceil((y1 + 2) / VIARIO_CELL); cy++) {
        const k = `${cx},${cy}`;
        let list = viarioPolyBuckets.get(k);
        if (!list) { list = []; viarioPolyBuckets.set(k, list); }
        list.push(gp);
        if (gp.isCrossing) {
          let cList = crossingBuckets.get(k);
          if (!cList) { cList = []; crossingBuckets.set(k, cList); }
          cList.push(gp);
        }
      }
    }
  }

  function isInsideCrossing(px, py) {
    const list = crossingBuckets.get(`${Math.floor(px / VIARIO_CELL)},${Math.floor(py / VIARIO_CELL)}`);
    if (!list) return false;
    for (const cr of list) {
      const [x0, y0, x1, y1] = cr.bbox;
      if (px < x0 || px > x1 || py < y0 || py > y1) continue;
      if (pointInRings(px, py, cr.rings)) return true;
    }
    return false;
  }

  const isInsideAnyGeoportalRoad = (px, py) => {
    const list = viarioPolyBuckets.get(`${Math.floor(px / VIARIO_CELL)},${Math.floor(py / VIARIO_CELL)}`);
    if (!list) return false;
    for (const gp of list) {
      const [x0, y0, x1, y1] = gp.bbox;
      if (px < x0 || px > x1 || py < y0 || py > y1) continue;
      if (pointInRings(px, py, gp.rings)) return true;
    }
    return false;
  };

  // 1C. Calçadas Recortadas nos Cruzamentos, Sinalização, Defensas MG-462 e Postes Validados
  for (const road of urbanWayRoads) {
    if (road.isBR) {
      // Rodovia MG-462 (BR): faixas brancas de bordo + faixa amarela dupla central + defensas metálicas
      appendRibbon(road.pts, 0.09, sampleRoadElev, 0.335, whitePos, null, whiteIdx, 0.15, road.halfAsph - 1.45);
      appendRibbon(road.pts, 0.09, sampleRoadElev, 0.335, whitePos, null, whiteIdx, 0.15, -(road.halfAsph - 1.45));
      appendRibbon(road.pts, 0.075, sampleRoadElev, 0.335, yellowPos, null, yellowIdx, 0.15, 0.15);
      appendRibbon(road.pts, 0.075, sampleRoadElev, 0.335, yellowPos, null, yellowIdx, 0.15, -0.15);

      for (const side of [-1, 1]) {
        const off = side * (road.halfAsph + 0.22);
        for (let i = 0; i < road.pts.length - 1; i += 2) {
          const p0 = road.pts[i];
          const p1 = road.pts[Math.min(road.pts.length - 1, i + 2)];
          const dx = p1[0] - p0[0];
          const dy = p1[1] - p0[1];
          const len = Math.hypot(dx, dy) || 1;
          const nx = (-dy / len) * off;
          const ny = (dx / len) * off;
          const ax = p0[0] + nx;
          const ay = p0[1] + ny;
          const bx = p1[0] + nx;
          const by = p1[1] + ny;
          if (
            findOtherRoadHit(ax, ay, road.wayId, 0.9) ||
            findOtherRoadHit(bx, by, road.wayId, 0.9) ||
            isInsideBuilding(ax, ay, 8.5) ||
            isInsideBuilding(bx, by, 8.5)
          ) continue;
          const za = sampleRoadElev(ax, ay) + 0.22;
          const zb = sampleRoadElev(bx, by) + 0.22;
          const rBase = railPos.length / 3;
          railPos.push(
            ax, ay, za + 0.35,
            bx, by, zb + 0.35,
            bx, by, zb + 0.72,
            ax, ay, za + 0.72
          );
          railIdx.push(rBase, rBase + 1, rBase + 2, rBase, rBase + 2, rBase + 3);
        }
      }
    } else {
      // Calçadas laterais recortadas rigorosamente fora da própria pista, vias cruzadas e polígonos Geoportal
      if (road.totalW >= 5.2 && road.hw !== 'service' && road.hw !== 'track' && road.wayId !== 485514441) {
        const baseSwHalf = Math.max(0.42, (road.totalW - road.asphW) * 0.25);
        const finePts = resamplePolyline(road.filteredPts, 1.65);
        const swWidthCands = [...new Set([baseSwHalf * 2, Math.min(baseSwHalf * 2, 1.15), 0.72])].filter((w) => w >= 0.65);
        for (const side of [-1, 1]) {
          const stations = new Array(finePts.length).fill(null);
          let distAcc = 0;
          for (let i = 0; i < finePts.length; i++) {
            if (i > 0) distAcc += Math.hypot(finePts[i][0] - finePts[i - 1][0], finePts[i][1] - finePts[i - 1][1]);
            const p0 = finePts[Math.max(0, i - 1)];
            const p1 = finePts[Math.min(finePts.length - 1, i + 1)];
            const dx = p1[0] - p0[0];
            const dy = p1[1] - p0[1];
            const len = Math.hypot(dx, dy) || 1;
            const nx = (-dy / len) * side;
            const ny = (dx / len) * side;
            const baseInX = finePts[i][0] + nx * (road.halfAsph + 0.08);
            const baseInY = finePts[i][1] + ny * (road.halfAsph + 0.08);

            const baseOwnRoad = isOnAnyRoadAsphalt(baseInX, baseInY, -0.02);
            const baseGeoRoad = !baseOwnRoad && isInsideAnyGeoportalRoad(baseInX, baseInY);
            const baseOtherRoad = !baseOwnRoad && !baseGeoRoad && Boolean(findOtherRoadHit(baseInX, baseInY, road.wayId, 0.30));
            const baseCrossing = !baseOwnRoad && !baseGeoRoad && !baseOtherRoad && isInsideCrossing(baseInX, baseInY);
            if (baseOwnRoad || baseGeoRoad || baseOtherRoad || baseCrossing) {
              if (baseOwnRoad || baseGeoRoad || baseOtherRoad) totalSidewalkTrimmed++;
              continue;
            }

            const isClearForW = (w) => {
              const mx = baseInX + nx * (w * 0.5);
              const my = baseInY + ny * (w * 0.5);
              const ox = baseInX + nx * w;
              const oy = baseInY + ny * w;
              if (isInsidePracaJoaoDeBarro(mx, my, 1.3) || isInsidePracaJoaoDeBarro(ox, oy, 1.1)) return false;
              if (isInsideCrossing(mx, my) || isInsideCrossing(ox, oy)) return false;
              if (isInsideBuilding(mx, my, 0.06) || isInsideBuilding(ox, oy, 0.06)) return false;
              if (isOnAnyRoadAsphalt(mx, my, 0.04) || isOnAnyRoadAsphalt(ox, oy, 0.04)) return false;
              if (isInsideAnyGeoportalRoad(mx, my) || isInsideAnyGeoportalRoad(ox, oy)) return false;
              if (findOtherRoadHit(mx, my, road.wayId, 0.45) || findOtherRoadHit(ox, oy, road.wayId, 0.35)) return false;
              return true;
            };

            const effW = pickSafeApronWidth(swWidthCands, isClearForW);
            if (effW <= 0) continue;

            const cx = baseInX + nx * (effW * 0.5);
            const cy = baseInY + ny * (effW * 0.5);
            const outerX = baseInX + nx * effW;
            const outerY = baseInY + ny * effW;
            const zCenter = sampleRoadElev(finePts[i][0], finePts[i][1]);
            const zSwIn = sampleRoadElev(baseInX, baseInY);
            const zSwOut = sampleRoadElev(outerX, outerY);
            const terrOut = sampleElev(outerX, outerY);
            const swCheck = shouldBlockSidewalkRibbonStation({
              zCenter,
              zIn: zSwIn,
              zOut: zSwOut,
              terrOut,
              offsetZ: 0.33,
              maxCrossDiff: 0.42,
              maxCenterDiff: 0.55,
              maxTerrDrop: 1.45,
            });
            if (swCheck.blocked) {
              totalSidewalkTrimmed++;
              auditSidewalkHits.push({
                category: 'calcada_rasgada',
                status: 'corrigido',
                street: road.streetName || `Via ${road.wayId}`,
                x: cx,
                y: cy,
                reason: swCheck.reason,
                dropM: swCheck.dropM,
              });
              continue;
            }

            const zInFinal = zSwIn + 0.33;
            const zOutFinal = Math.max(zInFinal - 0.06, Math.min(zInFinal + 0.08, zSwOut + 0.33));
            const zSkirt = Math.min(zOutFinal - 0.16, terrOut - 0.12);
            stations[i] = {
              ix: baseInX, iy: baseInY, zIn: zInFinal,
              ox: outerX, oy: outerY, zOut: zOutFinal,
              zSkirt, nx, ny, w: effW, d: distAcc, terrOut,
            };
          }

          for (let i = 0; i < stations.length - 1; i++) {
            const a = stations[i];
            const b = stations[i + 1];
            if (!a || !b) continue;
            const segLen = Math.hypot(b.ix - a.ix, b.iy - a.iy);
            const normDot = a.nx * b.nx + a.ny * b.ny;
            const outerDot = (b.ox - a.ox) * (b.ix - a.ix) + (b.oy - a.oy) * (b.iy - a.iy);
            const crossA = (b.ix - a.ix) * (b.oy - a.iy) - (b.iy - a.iy) * (b.ox - a.ix);
            const crossB = (b.ox - a.ix) * (a.oy - a.iy) - (b.oy - a.iy) * (a.ox - a.ix);
            if (!isValidSidewalkApronQuad({
              segLen,
              dzIn: b.zIn - a.zIn,
              dzOut: b.zOut - a.zOut,
              dw: b.w - a.w,
              normDot,
              outerDot,
              crossA,
              crossB,
              maxSegLen: 2.9,
              maxDz: 0.55,
              maxDw: 0.9,
            })) continue;
            const qmx = 0.25 * (a.ix + a.ox + b.ix + b.ox);
            const qmy = 0.25 * (a.iy + a.oy + b.iy + b.oy);
            const imx = 0.5 * (a.ix + b.ix);
            const imy = 0.5 * (a.iy + b.iy);
            const omx = 0.5 * (a.ox + b.ox);
            const omy = 0.5 * (a.oy + b.oy);
            if (
              isOnAnyRoadAsphalt(qmx, qmy, 0.02) ||
              isOnAnyRoadAsphalt(imx, imy, 0.0) ||
              isOnAnyRoadAsphalt(omx, omy, 0.02) ||
              isInsideAnyGeoportalRoad(qmx, qmy) ||
              isInsideAnyGeoportalRoad(imx, imy) ||
              isInsideAnyGeoportalRoad(omx, omy) ||
              isInsideCrossing(qmx, qmy) ||
              Boolean(findOtherRoadHit(qmx, qmy, road.wayId, 0.30)) ||
              Math.hypot(qmx + 214.2, qmy - 195.8) < 5.3
            ) continue;

            const sb = sidewalkPos.length / 3;
            sidewalkPos.push(
              a.ix, a.iy, a.zIn,
              a.ox, a.oy, a.zOut,
              b.ix, b.iy, b.zIn,
              b.ox, b.oy, b.zOut,
            );
            sidewalkUv.push(
              0.0, a.d * 0.36,
              a.w * 0.36, a.d * 0.36,
              0.0, b.d * 0.36,
              b.w * 0.36, b.d * 0.36,
            );
            sidewalkIdx.push(sb, sb + 1, sb + 2, sb + 1, sb + 3, sb + 2);

            if (a.zOut - a.terrOut > 0.16 || b.zOut - b.terrOut > 0.16) {
              const skb = sidewalkPos.length / 3;
              sidewalkPos.push(
                a.ox, a.oy, a.zSkirt,
                b.ox, b.oy, b.zSkirt,
                b.ox, b.oy, b.zOut,
                a.ox, a.oy, a.zOut,
              );
              sidewalkUv.push(
                a.d * 0.36, 0,
                b.d * 0.36, 0,
                b.d * 0.36, 0.25,
                a.d * 0.36, 0.25,
              );
              sidewalkIdx.push(skb, skb + 1, skb + 2, skb, skb + 2, skb + 3);
            }
          }
        }
      }

      // Faixa amarela tracejada no centro das vias (interrompida dentro de cruzamentos)
      if (road.hw === 'secondary' || road.hw === 'tertiary' || road.hw === 'residential') {
        for (let i = 0; i < road.filteredPts.length - 1; i++) {
          const [ax, ay] = road.filteredPts[i];
          const [bx, by] = road.filteredPts[i + 1];
          const len = Math.hypot(bx - ax, by - ay);
          if (len < 3) continue;
          for (let d = 1.4; d + 2.2 < len; d += 6.0) {
            const p0 = [ax + ((bx - ax) * d) / len, ay + ((by - ay) * d) / len];
            const p1 = [ax + ((bx - ax) * (d + 2.2)) / len, ay + ((by - ay) * (d + 2.2)) / len];
            const mx = 0.5 * (p0[0] + p1[0]);
            const my = 0.5 * (p0[1] + p1[1]);
            if (isInsideCrossing(mx, my)) continue;
            if (findOtherRoadHit(p0[0], p0[1], road.wayId, 1.3) || findOtherRoadHit(p1[0], p1[1], road.wayId, 1.3)) continue;
            appendRibbon([p0, p1], 0.065, sampleRoadElev, 0.315, yellowPos, null, yellowIdx);
          }
        }
      }
    }

    // Postes CEMIG fora de casas, cruzamentos e outras vias (Travessa Pardal possui postes fiéis próprios)
    if (road.hw !== 'service' && road.hw !== 'track' && road.wayId !== 485514441) {
      const hwSide = road.halfAsph + 0.52;
      let acc = 12;
      const wayPoles = [];
      for (let i = 0; i < road.filteredPts.length - 1; i++) {
        const [ax, ay] = road.filteredPts[i];
        const [bx, by] = road.filteredPts[i + 1];
        const dx = bx - ax;
        const dy = by - ay;
        const segLen = Math.hypot(dx, dy);
        if (segLen < 1) continue;
        const nx = -dy / segLen;
        const ny = dx / segLen;
        let d = acc;
        while (d < segLen && lampPositions.length < 400) {
          let sidePick = 1;
          let lx = ax + (dx * d) / segLen + nx * hwSide;
          let ly = ay + (dy * d) / segLen + ny * hwSide;
          const invalidPos = (px, py) =>
            isInsideBuilding(px, py, 0.45) ||
            isInsideCrossing(px, py) ||
            Boolean(findOtherRoadHit(px, py, road.wayId, 0.95));

          if (invalidPos(lx, ly)) {
            sidePick = -1;
            lx = ax + (dx * d) / segLen - nx * hwSide;
            ly = ay + (dy * d) / segLen - ny * hwSide;
          }
          const lKey = `${Math.round(lx / 20)},${Math.round(ly / 20)}`;
          if (!lampSeen.has(lKey) && !invalidPos(lx, ly)) {
            lampSeen.add(lKey);
            const poleObj = { x: lx, y: ly, z: sampleElev(lx, ly) + 0.22, nx: nx * sidePick, ny: ny * sidePick };
            lampPositions.push(poleObj);
            wayPoles.push(poleObj);
          }
          d += 35;
        }
        acc = Math.max(4, d - segLen);
      }
      if (wayPoles.length >= 2) polesByWay.set(road.wayId, wayPoles);
    }
  }

  // 1D. Faixas de Pedestre (Zebra) nas aproximações de cruzamentos principais
  const crosswalkCenters = [];
  for (const road of urbanWayRoads) {
    if (road.isBR) continue;
    if (road.hw !== 'secondary' && road.hw !== 'tertiary' && road.hw !== 'residential') continue;
    const fPts = road.filteredPts;
    for (let i = 0; i < fPts.length - 1; i++) {
      const [ax, ay] = fPts[i];
      const [bx, by] = fPts[i + 1];
      const segLen = Math.hypot(bx - ax, by - ay);
      if (segLen < 12) continue;
      const tx = (bx - ax) / segLen;
      const ty = (by - ay) / segLen;

      for (const endIdx of [0, 1]) {
        const vx = endIdx === 0 ? ax : bx;
        const vy = endIdx === 0 ? ay : by;
        const hit = findOtherRoadHit(vx, vy, road.wayId, 2.0);
        if (!hit || (hit.hw !== 'secondary' && hit.hw !== 'tertiary' && hit.hw !== 'residential' && hit.hw !== 'primary')) {
          continue;
        }
        const distBack = Math.min(segLen * 0.42, (hit.halfAsph || 3.2) + 2.8);
        const dirSign = endIdx === 0 ? 1 : -1;
        const cx = vx + tx * dirSign * distBack;
        const cy = vy + ty * dirSign * distBack;
        if (isInsideCrossing(cx, cy)) continue;
        if (findOtherRoadHit(cx, cy, road.wayId, 1.1)) continue;
        if (isInsideBuilding(cx, cy, 1.0)) continue;
        if (crosswalkCenters.some((c) => Math.hypot(c[0] - cx, c[1] - cy) < 9.5)) continue;
        crosswalkCenters.push([cx, cy]);

        const nx = -ty;
        const ny = tx;
        const usableHalf = road.halfAsph - 0.55;
        const stripeCount = usableHalf >= 2.3 ? 5 : 4;
        for (let s = 0; s < stripeCount; s++) {
          const lat = -usableHalf + ((s + 0.5) / stripeCount) * (2 * usableHalf);
          const sx = cx + nx * lat;
          const sy = cy + ny * lat;
          const p0 = [sx - tx * 1.0, sy - ty * 1.0];
          const p1 = [sx + tx * 1.0, sy + ty * 1.0];
          appendRibbon([p0, p1], 0.21, sampleRoadElev, 0.315, whitePos, null, whiteIdx);
        }
      }
    }
  }

  const asphaltMaps = makeAsphaltPbrMaps(renderer);
  const sidewalkMaps = makeSidewalkPbrMaps(renderer);
  const foundationMaps = makeFoundationPbrMaps(renderer);

  const appendRetainingSkirtQuad = (x0, y0, z0Top, x1, y1, z1Top, t0, t1, d0, d1, maxDrop = 7.5, street = '') => {
    const drop0 = z0Top - t0;
    const drop1 = z1Top - t1;
    if (drop0 <= 0.18 && drop1 <= 0.18) return;
    const b0 = Math.max(z0Top - maxDrop, Math.min(z0Top - 0.38, t0 - 1.15));
    const b1 = Math.max(z1Top - maxDrop, Math.min(z1Top - 0.38, t1 - 1.15));
    const base = roadSkirtPos.length / 3;
    roadSkirtPos.push(x0, y0, z0Top, x1, y1, z1Top, x1, y1, b1, x0, y0, b0);
    const u0 = d0 * 0.28;
    const u1 = d1 * 0.28;
    roadSkirtUv.push(u0, z0Top * 0.35, u1, z1Top * 0.35, u1, b1 * 0.35, u0, b0 * 0.35);
    roadSkirtIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    totalRetainingQuads++;
    const peakDrop = Math.max(drop0, drop1);
    if (peakDrop >= 0.85) {
      auditRetainingHits.push({
        category: 'via_flutuante',
        status: 'corrigido',
        street: street || '',
        x: 0.5 * (x0 + x1),
        y: 0.5 * (y0 + y1),
        dropM: peakDrop,
      });
    }
  };

  // Emitir paredes/muros de contenção sob bordas elevadas de vias OSM (impede "pista flutuando como tábua" em encostas)
  for (const road of urbanWayRoads) {
    if (road.pts.length < 2) continue;
    // Auditar pontos do eixo viário que ainda tocam edificações após realinhamento
    if (!road.isBR) {
      for (const [rx, ry] of road.pts) {
        if (isInsideBuilding(rx, ry, -0.15)) {
          const nearEdgeM = distanceToNearestBuilding(rx, ry);
          const cls = classifyBuildingRoadOverlap({
            inGeoportalRoad: isInsideAnyGeoportalRoad(rx, ry),
            nearEdgeM,
            isManualLocked: LOCKED_MANUAL_WAYS.has(road.wayId),
          });
          auditBuildingOverlaps.push({
            category: 'eixo_viario',
            status: cls.status,
            severity: cls.severity,
            cause: cls.cause,
            action: cls.action,
            street: road.streetName || `Via ${road.wayId}`,
            x: rx,
            y: ry,
          });
        }
      }
    }
    const zOffset = road.isBR ? 0.315 : 0.295;
    const smoothPts = subdividePolylineForSlope(road.pts, 1.85, 26);
    const miters = computeMiterNormals(smoothPts, 1.5);
    const maxCrossDrop = Math.min(0.14, road.halfAsph * 0.032);
    const edgeL = [];
    const edgeR = [];
    let distAcc = 0;
    for (let i = 0; i < smoothPts.length; i++) {
      const [cx, cy] = smoothPts[i];
      if (i > 0) distAcc += Math.hypot(cx - smoothPts[i - 1][0], cy - smoothPts[i - 1][1]);
      const { nx, ny, scale } = miters[i];
      const hw = road.halfAsph * Math.min(scale, 1.32);
      const lx = cx + nx * hw;
      const ly = cy + ny * hw;
      const rx = cx - nx * hw;
      const ry = cy - ny * hw;
      const zC = sampleRoadElev(cx, cy) + zOffset;
      const zLRaw = sampleRoadElev(lx, ly) + zOffset;
      const zRRaw = sampleRoadElev(rx, ry) + zOffset;
      const zL = zC + Math.max(-maxCrossDrop, Math.min(maxCrossDrop, (zLRaw - zC) * 0.55)) - 0.012;
      const zR = zC + Math.max(-maxCrossDrop, Math.min(maxCrossDrop, (zRRaw - zC) * 0.55)) - 0.012;
      edgeL.push({ x: lx, y: ly, z: zL, nx, ny, d: distAcc });
      edgeR.push({ x: rx, y: ry, z: zR, nx: -nx, ny: -ny, d: distAcc });
    }
    for (const edge of [edgeL, edgeR]) {
      for (let i = 0; i < edge.length - 1; i++) {
        const a = edge[i];
        const b = edge[i + 1];
        const mx = 0.5 * (a.x + b.x);
        const my = 0.5 * (a.y + b.y);
        const ox = 0.5 * (a.nx + b.nx);
        const oy = 0.5 * (a.ny + b.ny);
        const px = mx + ox * 0.55;
        const py = my + oy * 0.55;
        const tA = sampleElev(a.x, a.y);
        const tB = sampleElev(b.x, b.y);
        const hitOut = findOtherRoadHit(px, py, road.wayId, 0.25);
        const hitMid = findOtherRoadHit(mx, my, road.wayId, 0.15);
        if (shouldSkipRetainingOnJunction({ otherRoadHitOut: Boolean(hitOut), otherRoadHitMid: Boolean(hitMid) })) {
          const peakDrop = Math.max(a.z - tA, b.z - tB);
          if (peakDrop >= 0.45) {
            totalJunctionCleared++;
            auditJunctionClears.push({
              category: 'contencao_pista',
              status: 'corrigido',
              street: road.streetName || `Via ${road.wayId}`,
              otherStreet: (hitOut || hitMid)?.streetName || '',
              x: mx,
              y: my,
            });
          }
          continue;
        }
        appendRetainingSkirtQuad(a.x, a.y, a.z, b.x, b.y, b.z, tA, tB, a.d, b.d, 7.5, road.streetName || `Via ${road.wayId}`);
      }
    }
  }

  if (geoRoadPos.length) {
    const geoRoadMesh = new THREE.Mesh(
      buildGeometryFromBuffers(geoRoadPos, geoRoadUv, null, geoRoadIdx),
      new THREE.MeshStandardMaterial({
        map: asphaltMaps.map,
        normalMap: asphaltMaps.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: asphaltMaps.roughnessMap,
        roughness: 0.92,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    geoRoadMesh.name = 'vias_asfalto_geoportal';
    geoRoadMesh.receiveShadow = true;
    group.add(geoRoadMesh);
  }
  if (roadPos.length) {
    const roadMesh = new THREE.Mesh(
      buildGeometryFromBuffers(roadPos, roadUv, null, roadIdx),
      new THREE.MeshStandardMaterial({
        map: asphaltMaps.map,
        normalMap: asphaltMaps.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: asphaltMaps.roughnessMap,
        roughness: 0.90,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    roadMesh.name = 'vias_asfalto';
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
  }
  if (brRoadPos.length) {
    const brMesh = new THREE.Mesh(
      buildGeometryFromBuffers(brRoadPos, brRoadUv, null, brRoadIdx),
      new THREE.MeshStandardMaterial({
        map: asphaltMaps.map,
        normalMap: asphaltMaps.normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: asphaltMaps.roughnessMap,
        color: 0xd9dde2,
        roughness: 0.88,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      })
    );
    brMesh.name = 'vias_asfalto_mg462';
    brMesh.receiveShadow = true;
    group.add(brMesh);
  }
  if (pedPos.length) {
    const pedMesh = new THREE.Mesh(
      buildGeometryFromBuffers(pedPos, pedUv, null, pedIdx),
      new THREE.MeshStandardMaterial({
        color: 0xb8a68a,
        roughness: 0.92,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    pedMesh.name = 'vias_pedestres';
    group.add(pedMesh);
  }
  if (yellowPos.length) {
    const yellowMesh = new THREE.Mesh(
      buildGeometryFromBuffers(yellowPos, null, null, yellowIdx),
      new THREE.MeshStandardMaterial({
        color: 0xdcb336,
        roughness: 0.72,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
      })
    );
    yellowMesh.name = 'vias_faixas_amarelas';
    group.add(yellowMesh);
  }
  if (whitePos.length) {
    const whiteMesh = new THREE.Mesh(
      buildGeometryFromBuffers(whitePos, null, null, whiteIdx),
      new THREE.MeshStandardMaterial({
        color: 0xdce1e5,
        roughness: 0.72,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
      })
    );
    whiteMesh.name = 'vias_faixas_brancas';
    group.add(whiteMesh);
  }
  if (railPos.length) {
    const railMesh = new THREE.Mesh(
      buildGeometryFromBuffers(railPos, null, null, railIdx),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.35, side: THREE.DoubleSide })
    );
    railMesh.name = 'vias_defensas_mg462';
    group.add(railMesh);
  }

  // ── 2. Meio-fios Reais com Sarjeta e Rebaixamento de Garagem (Geoportal 1:1000 + OSM) ──
  const curbPos = [];
  const curbUv = [];
  const curbIdx = [];
  const curbWorldSegments = [];
  const curbMaps = makeCurbPbrMaps(renderer);

  // (viarioPolyBuckets e isInsideAnyGeoportalRoad já foram inicializados após geoportalRoadPolys)

  const isNearBrHighway = (px, py) => {
    const near = findNearestRoadForPoint(px, py);
    return Boolean(near && (near.hw === 'primary' || near.hw === 'trunk' || near.hw === 'motorway') && near.d < near.halfAsph + 4.8);
  };

  // Zonas de rebaixamento de garagem/acesso próximas à entrada das edificações
  const drivewayZones = [];
  const DRIVEWAY_CELL = 24;
  const drivewayBuckets = new Map();
  for (const b of parsedBuildings) {
    if (b.isRuinOrBrick || (b.areaM2 || 0) < 12) continue;
    const hit = findNearestRoadForPoint(b.ax.cx, b.ax.cy);
    if (!hit || hit.d > hit.halfAsph + 14.0 || hit.hw === 'primary') continue;
    const dz = { x: hit.x, y: hit.y, r2: Math.pow(hit.halfAsph + 2.6, 2) };
    drivewayZones.push(dz);
    const k = `${Math.floor(dz.x / DRIVEWAY_CELL)},${Math.floor(dz.y / DRIVEWAY_CELL)}`;
    let list = drivewayBuckets.get(k);
    if (!list) { list = []; drivewayBuckets.set(k, list); }
    list.push(dz);
  }

  const curbHeightAt = (px, py) => {
    const cx = Math.floor(px / DRIVEWAY_CELL);
    const cy = Math.floor(py / DRIVEWAY_CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = drivewayBuckets.get(`${cx + dx},${cy + dy}`);
        if (!list) continue;
        for (const dz of list) {
          const d2 = (px - dz.x) * (px - dz.x) + (py - dz.y) * (py - dz.y);
          if (d2 <= dz.r2) return 0.048; // guia rebaixada para entrada de garagem
        }
      }
    }
    return 0.145;
  };

  // Índice espacial de presença real de meio-fio / passeio vindo de edificacoes_230310
  const MF_CELL = 18;
  const realCurbBuckets = new Map();
  for (const cz of houseCatalog?.curbZones || []) {
    const k = `${Math.floor(cz.x / MF_CELL)},${Math.floor(cz.y / MF_CELL)}`;
    let list = realCurbBuckets.get(k);
    if (!list) { list = []; realCurbBuckets.set(k, list); }
    list.push(cz);
  }
  const hasRealCurbAt = (px, py) => {
    if (!realCurbBuckets.size) return true;
    const cx = Math.floor(px / MF_CELL);
    const cy = Math.floor(py / MF_CELL);
    let bestD = 12.5;
    let bestMf = true;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = realCurbBuckets.get(`${cx + dx},${cy + dy}`);
        if (!list) continue;
        for (const z of list) {
          const d = Math.hypot(px - z.x, py - z.y);
          if (d < bestD) {
            bestD = d;
            bestMf = Boolean(z.mf);
          }
        }
      }
    }
    return bestMf;
  };

  // Índice cadastral enriquecido (edificacoes_230310 + CBGE) por ID e por posição (para lotes Overture)
  const catalogById = new Map();
  const CAT_CELL = 16;
  const catalogBuckets = new Map();
  for (const st of houseCatalog?.streets || []) {
    for (const it of st.items || []) {
      if (it?.id) catalogById.set(it.id, it);
      if (it?.fonteCadastro === 'edificacoes_230310' || it?.pavimentos || it?.tipologia) {
        const k = `${Math.floor(it.x / CAT_CELL)},${Math.floor(it.y / CAT_CELL)}`;
        let list = catalogBuckets.get(k);
        if (!list) { list = []; catalogBuckets.set(k, list); }
        list.push(it);
      }
    }
  }
  const findCatalogEntryForBuilding = (id, cx, cy) => {
    const direct = catalogById.get(id);
    if (direct && (direct.fonteCadastro === 'edificacoes_230310' || direct.pavimentos || direct.tipologia)) {
      return direct;
    }
    const bx = Math.floor(cx / CAT_CELL);
    const by = Math.floor(cy / CAT_CELL);
    let best = direct || null;
    let bestD = 5.0;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = catalogBuckets.get(`${bx + dx},${by + dy}`);
        if (!list) continue;
        for (const it of list) {
          const d = Math.hypot(cx - it.x, cy - it.y);
          if (d < bestD) {
            bestD = d;
            best = it;
          }
        }
      }
    }
    return best;
  };

  // Coleta runs para emitir blocos pré-moldados chanfrados (InstancedMesh) + sarjeta rasa separada da calçada
  const allCurbBlocks = [];
  const emitSurveyedCurbRun = (ptsWithOutward, emitApron = false) => {
    const cleanPts = ptsWithOutward.filter((pt) => !isInsidePracaJoaoDeBarro(pt.x, pt.y, 1.2));
    if (cleanPts.length < 2) return;
    ptsWithOutward = cleanPts;
    const nStations = ptsWithOutward.length;
    const stationOffsets = new Array(nStations);
    const apronStations = emitApron ? new Array(nStations) : null;
    const runStations = [];
    let distAcc = 0;

    for (let i = 0; i < nStations; i++) {
      const curr = ptsWithOutward[i];
      if (i > 0) {
        const prev = ptsWithOutward[i - 1];
        const segLen = Math.hypot(curr.x - prev.x, curr.y - prev.y);
        distAcc += segLen;
        if (segLen >= 0.08) {
          curbWorldSegments.push([prev.x, -prev.y, curr.x, -curr.y]);
          markBlockedSeg(prev.x, prev.y, curr.x, curr.y, 1.0);
        }
      }
      const ox = curr.ox;
      const oy = curr.oy;
      const zRoad = sampleRoadElev(curr.x, curr.y) + 0.258;
      const zGutter = zRoad + 0.014;
      const zTop = zRoad + curbHeightAt(curr.x, curr.y);
      runStations.push({ x: curr.x, y: curr.y, ox, oy, zRoad });

      // Sarjeta rasa (faixa cinza-escura de drenagem sobre o bordo da pista, separada da guia em blocos)
      const baseIdx = curbPos.length / 3;
      curbPos.push(curr.x - ox * 0.26, curr.y - oy * 0.26, zGutter);
      curbUv.push(distAcc, 0.0);
      curbPos.push(curr.x + ox * 0.06, curr.y + oy * 0.06, zGutter + 0.008);
      curbUv.push(distAcc, 0.35);
      stationOffsets[i] = baseIdx;

      if (emitApron) {
        const inX = curr.x + ox * 0.20;
        const inY = curr.y + oy * 0.20;
        const isFreeApron = (w) => {
          const px = curr.x + ox * (0.20 + w);
          const py = curr.y + oy * (0.20 + w);
          const mx = curr.x + ox * (0.20 + w * 0.52);
          const my = curr.y + oy * (0.20 + w * 0.52);
          if (!clampXY(px, py)) return false;
          const gate = shouldBlockSidewalkCrossing({
            onOwnRoad: isOnAnyRoadAsphalt(inX, inY, 0.04) || isOnAnyRoadAsphalt(mx, my, 0.10) || isOnAnyRoadAsphalt(px, py, 0.12),
            onGeoportalRoad: isInsideAnyGeoportalRoad(inX, inY) || isInsideAnyGeoportalRoad(mx, my) || isInsideAnyGeoportalRoad(px, py),
            insideCrossing: isInsideCrossing(inX, inY) || isInsideCrossing(mx, my) || isInsideCrossing(px, py),
            insideBuilding: isInsideBuilding(mx, my, 0.06) || isInsideBuilding(px, py, 0.06),
            insidePraca: isPointInProtectedRefZone(mx, my, 0.8) || isPointInProtectedRefZone(px, py, 0.8),
          });
          return !gate.blocked;
        };
        const apronW = pickSafeApronWidth([1.65, 1.25, 0.85, 0.50], isFreeApron);

        if (apronW > 0.05 && Math.hypot(curr.x + 214.2, curr.y - 195.8) >= 5.3) {
          const ax = curr.x + ox * (0.18 + apronW);
          const ay = curr.y + oy * (0.18 + apronW);
          const zApronIn = zTop + 0.004;
          const zApronOut = Math.max(zApronIn - 0.015, Math.min(zApronIn + 0.05, sampleRoadElev(ax, ay) + 0.285));
          // Não projetar passeio branco flutuando em balanço sobre barranco muito profundo (desníveis médios recebem muro de contenção abaixo)
          const terrOut = sampleElev(ax, ay);
          if (zApronOut - terrOut > 1.85) {
            apronStations[i] = null;
          } else {
            // Manter a saia branca da calçada curta (14–22 cm); desníveis maiores usam contenção de concreto
            const zSkirt = Math.max(zApronOut - 0.22, Math.min(zApronOut - 0.14, sampleRoadElev(ax, ay) - 0.10));
            const sBase = sidewalkPos.length / 3;
            // Calçada começa ATRÁS da guia de concreto (ox * 0.18) para não cobrir o bloco chanfrado
            sidewalkPos.push(
              curr.x + ox * 0.18, curr.y + oy * 0.18, zApronIn,
              ax, ay, zApronOut,
              ax, ay, zSkirt
            );
            sidewalkUv.push(
              distAcc * 0.45, 0.0,
              distAcc * 0.45, apronW * 0.45,
              distAcc * 0.45, apronW * 0.45 + 0.18
            );
            apronStations[i] = { sBase, apronW, x: curr.x, y: curr.y, ax, ay, zIn: zApronIn, zOut: zApronOut, zSkirt, ox, oy, d: distAcc };
          }
        } else {
          apronStations[i] = null;
        }
      }
    }

    // Fechar micro-falhas de 1 estação no passeio (evita dente de serra em trechos estreitos)
    if (apronStations) {
      for (let i = 1; i < nStations - 1; i++) {
        if (apronStations[i] || !apronStations[i - 1] || !apronStations[i + 1]) continue;
        const curr = ptsWithOutward[i];
        const ox = curr.ox;
        const oy = curr.oy;
        const bridgeW = 0.42;
        const ax = curr.x + ox * (0.18 + bridgeW);
        const ay = curr.y + oy * (0.18 + bridgeW);
        const inX = curr.x + ox * 0.20;
        const inY = curr.y + oy * 0.20;
        const mx = curr.x + ox * (0.18 + bridgeW * 0.5);
        const my = curr.y + oy * (0.18 + bridgeW * 0.5);
        if (
          !clampXY(ax, ay) ||
          isInsideAnyGeoportalRoad(inX, inY) ||
          isInsideAnyGeoportalRoad(mx, my) ||
          isInsideAnyGeoportalRoad(ax, ay) ||
          isOnAnyRoadAsphalt(inX, inY, 0.04) ||
          isOnAnyRoadAsphalt(mx, my, 0.06) ||
          isOnAnyRoadAsphalt(ax, ay, 0.08) ||
          isInsideCrossing(mx, my) ||
          isInsideCrossing(ax, ay) ||
          isInsideBuilding(ax, ay, 0.06) ||
          isPointInProtectedRefZone(curr.x, curr.y, 0.8) ||
          isPointInProtectedRefZone(mx, my, 0.8) ||
          isPointInProtectedRefZone(ax, ay, 0.8) ||
          Math.hypot(curr.x + 214.2, curr.y - 195.8) < 5.3
        ) continue;
        const zRoad = sampleRoadElev(curr.x, curr.y) + 0.258;
        const zApronIn = zRoad + curbHeightAt(curr.x, curr.y) + 0.004;
        const zApronOut = Math.max(zApronIn - 0.015, Math.min(zApronIn + 0.05, sampleRoadElev(ax, ay) + 0.285));
        if (zApronOut - sampleElev(ax, ay) > 2.85) continue;
        const zSkirt = Math.max(zApronOut - 0.22, Math.min(zApronOut - 0.14, sampleRoadElev(ax, ay) - 0.10));
        const sBase = sidewalkPos.length / 3;
        sidewalkPos.push(
          curr.x + ox * 0.18, curr.y + oy * 0.18, zApronIn,
          ax, ay, zApronOut,
          ax, ay, zSkirt
        );
        const dEst = Math.hypot(curr.x - ptsWithOutward[0].x, curr.y - ptsWithOutward[0].y);
        sidewalkUv.push(
          dEst * 0.45, 0.0,
          dEst * 0.45, bridgeW * 0.45,
          dEst * 0.45, bridgeW * 0.45 + 0.18
        );
        apronStations[i] = { sBase, apronW: bridgeW, x: curr.x, y: curr.y, ax, ay, zIn: zApronIn, zOut: zApronOut, zSkirt, ox, oy, d: dEst };
      }
    }

    for (let i = 0; i < nStations - 1; i++) {
      const ra = runStations[i];
      const rb = runStations[i + 1];
      const segLen = Math.hypot(rb.x - ra.x, rb.y - ra.y);
      const dzRoad = Math.abs(rb.zRoad - ra.zRoad);
      if (segLen <= 3.2 && dzRoad <= 0.65) {
        const a = stationOffsets[i];
        const b = stationOffsets[i + 1];
        curbIdx.push(a, b, b + 1, a, b + 1, a + 1);
      }
      if (apronStations && apronStations[i] && apronStations[i + 1]) {
        const apA = apronStations[i];
        const apB = apronStations[i + 1];
        const normDot = apA.ox * apB.ox + apA.oy * apB.oy;
        const innerDx = apB.x - apA.x;
        const innerDy = apB.y - apA.y;
        const outerDot = (apB.ax - apA.ax) * innerDx + (apB.ay - apA.ay) * innerDy;
        const crossA = (apB.x - apA.x) * (apB.ay - apA.y) - (apB.y - apA.y) * (apB.ax - apA.x);
        const crossB = (apB.ax - apA.x) * (apA.ay - apA.y) - (apB.ay - apA.y) * (apA.ax - apA.x);
        if (isValidSidewalkApronQuad({
          segLen,
          dzIn: apB.zIn - apA.zIn,
          dzOut: apB.zOut - apA.zOut,
          dw: apB.apronW - apA.apronW,
          normDot,
          outerDot,
          crossA,
          crossB,
        })) {
          const sa = apA.sBase;
          const sb = apB.sBase;
          sidewalkIdx.push(sa, sb, sb + 1, sa, sb + 1, sa + 1);
          sidewalkIdx.push(sa + 1, sb + 1, sb + 2, sa + 1, sb + 2, sa + 2);
          // Contenção de concreto sob borda de calçada elevada em encosta
          const tA = sampleElev(apA.ax, apA.ay) - 0.55;
          const tB = sampleElev(apB.ax, apB.ay) - 0.55;
          if (apA.zSkirt - tA > 0.18 || apB.zSkirt - tB > 0.18) {
            const nearRoad = findNearestRoadForPoint(apA.ax, apA.ay);
            appendRetainingSkirtQuad(apA.ax, apA.ay, apA.zSkirt, apB.ax, apB.ay, apB.zSkirt, tA, tB, apA.d, apB.d, 7.5, nearRoad?.streetName || '');
          }
        }
      }
    }

    // Emitir blocos individuais pré-moldados chanfrados contínuos com a sarjeta (sem invadir pistas nem bocas de cruzamento)
    const blocks = generateCurbBlocksFromRun(runStations, {
      blockLengthM: 0.94,
      gapM: 0.06,
      widthM: 0.17,
      minBlockLen: 0.45,
      sampleRoadZ: (x, y) => sampleRoadElev(x, y) + 0.258,
      curbHeightAt,
      shouldEmitAt: (mx, my) => {
        if (isOnAnyRoadAsphalt(mx, my, 0.02)) return false;
        if (isInsideCrossing(mx, my)) return false;
        // Boca da Travessa Pardal × Rua Periquito (coberta pela calçada sólida da esquina, evita blocos soltos na pista)
        if (Math.hypot(mx + 215.2, my - 196.4) < 6.8) return false;
        return true;
      },
    });
    for (const blk of blocks) {
      allCurbBlocks.push(blk);
    }
  };

  // Pass A: Bordas externas reais dos polígonos Geoportal 1:1000 (ruas + curvas das esquinas GE_CRUZAMENTO)
  for (const gp of geoportalRoadPolys) {
    const outer = gp.rings?.[0];
    if (!outer || outer.length < 3) continue;
    let ring = outer.map((p) => [p[0], p[1]]);
    if (ring.length > 3 && Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) < 0.05) {
      ring.pop();
    }
    if (ring.length < 3) continue;

    // Garantir orientação anti-horária para que (dy/L, -dx/L) aponte sempre para FORA da pista
    let area2 = 0;
    for (let i = 0; i < ring.length; i++) {
      const p0 = ring[i];
      const p1 = ring[(i + 1) % ring.length];
      area2 += p0[0] * p1[1] - p1[0] * p0[1];
    }
    if (area2 < 0) ring = [...ring].reverse();

    const denseRing = resampleRing(ring, 1.5);
    if (denseRing.length < 3) continue;

    const validEdge = new Array(denseRing.length).fill(false);
    const edgeOutward = new Array(denseRing.length);
    for (let i = 0; i < denseRing.length; i++) {
      const a = denseRing[i];
      const b = denseRing[(i + 1) % denseRing.length];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 0.08) continue;
      const ox = dy / len;
      const oy = -dx / len;
      edgeOutward[i] = [ox, oy];
      const mx = 0.5 * (a[0] + b[0]);
      const my = 0.5 * (a[1] + b[1]);
      const probeX = mx + ox * 0.58;
      const probeY = my + oy * 0.58;

      if (!clampXY(mx, my)) continue;
      if (isNearBrHighway(mx, my)) continue;
      if (isInsideAnyGeoportalRoad(probeX, probeY)) continue; // costura interna entre rua e cruzamento
      if (isOnAnyRoadAsphalt(mx, my, -0.04)) continue; // borda deslocada dentro da pista OSM
      if (isOnAnyRoadAsphalt(probeX, probeY, 0.08)) continue; // junção com via OSM contínua
      if (isOnAnyRoadAsphalt(mx + ox * 1.15, my + oy * 1.15, 0.08)) continue; // passeio invadindo via OSM adjacente
      if (isInsideBuilding(mx + ox * 0.42, my + oy * 0.42, 0.05)) continue;
      validEdge[i] = true;
    }

    // Extrair trechos contínuos respeitando fechamento circular do polígono
    const nE = denseRing.length;
    let firstInvalid = validEdge.indexOf(false);
    if (firstInvalid < 0) firstInvalid = 0;

    let run = [];
    const flushGeoRun = () => {
      if (run.length >= 2) emitSurveyedCurbRun(run, true);
      run = [];
    };

    for (let step = 0; step < nE; step++) {
      const idx = (firstInvalid + step) % nE;
      if (!validEdge[idx]) {
        flushGeoRun();
        continue;
      }
      const a = denseRing[idx];
      const b = denseRing[(idx + 1) % nE];
      const [ox, oy] = edgeOutward[idx];
      if (!run.length) {
        run.push({ x: a[0], y: a[1], ox, oy });
      } else {
        const last = run[run.length - 1];
        const nxSum = last.ox + ox;
        const nySum = last.oy + oy;
        const nLen = Math.hypot(nxSum, nySum) || 1;
        last.ox = nxSum / nLen;
        last.oy = nySum / nLen;
      }
      run.push({ x: b[0], y: b[1], ox, oy });
    }
    flushGeoRun();

    // Contenção sob bordas externas elevadas dos polígonos viários Geoportal
    const zGeoOff = gp.isCrossing ? 0.265 : 0.255;
    let geoDist = 0;
    for (let i = 0; i < nE; i++) {
      const a = denseRing[i];
      const b = denseRing[(i + 1) % nE];
      const segL = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (segL < 0.08) continue;
      const out = edgeOutward[i];
      if (!out) { geoDist += segL; continue; }
      const mx = 0.5 * (a[0] + b[0]);
      const my = 0.5 * (a[1] + b[1]);
      const px = mx + out[0] * 0.58;
      const py = my + out[1] * 0.58;
      const za = sampleRoadElev(a[0], a[1]) + zGeoOff;
      const zb = sampleRoadElev(b[0], b[1]) + zGeoOff;
      const tA = sampleElev(a[0], a[1]);
      const tB = sampleElev(b[0], b[1]);
      const isSameLevelRoad =
        isInsideAnyGeoportalRoad(px, py) ||
        isOnAnyRoadAsphalt(px, py, 0.15) ||
        isOnAnyRoadAsphalt(mx, my, 0.08);
      if (clampXY(mx, my) && !isSameLevelRoad) {
        const nearRoad = findNearestRoadForPoint(mx, my);
        appendRetainingSkirtQuad(a[0], a[1], za, b[0], b[1], zb, tA, tB, geoDist, geoDist + segL, 7.5, nearRoad?.streetName || 'Polígono Geoportal');
      }
      geoDist += segL;
    }
  }

  // Pass B: Complementar guias e passeios nas vias OSM externas à cobertura Geoportal 1:1000
  for (const road of urbanWayRoads) {
    if (road.isBR || road.hw === 'service' || road.hw === 'track' || road.wayId === 485514441 || (road.totalW < 5.0 && road.wayId !== 756122191)) continue;
    const finePts = resamplePolyline(road.filteredPts, 1.6);
    if (finePts.length < 2) continue;
    const curbOff = road.halfAsph + 0.06;
    const needsApron = road.totalW < 6.4 || !isInsideAnyGeoportalRoad(finePts[0][0], finePts[0][1]);

    for (const side of [-1, 1]) {
      let runPts = [];
      for (let i = 0; i < finePts.length; i++) {
        const p0 = finePts[Math.max(0, i - 1)];
        const p1 = finePts[Math.min(finePts.length - 1, i + 1)];
        const dx = p1[0] - p0[0];
        const dy = p1[1] - p0[1];
        const len = Math.hypot(dx, dy) || 1;
        const ox = (-dy / len) * side;
        const oy = (dx / len) * side;
        const cx = finePts[i][0] + ox * curbOff;
        const cy = finePts[i][1] + oy * curbOff;
        const inX = finePts[i][0] + ox * (curbOff - 0.8);
        const inY = finePts[i][1] + oy * (curbOff - 0.8);

        const blocked =
          isInsideAnyGeoportalRoad(inX, inY) ||
          isInsideAnyGeoportalRoad(cx, cy) ||
          isInsideAnyGeoportalRoad(cx + ox * 0.35, cy + oy * 0.35) ||
          isInsideCrossing(cx, cy) ||
          Boolean(findOtherRoadHit(cx, cy, road.wayId, 0.65)) ||
          isInsideBuilding(cx, cy, 0.16);

        if (blocked) {
          if (runPts.length >= 2) emitSurveyedCurbRun(runPts, needsApron);
          runPts = [];
        } else {
          runPts.push({ x: cx, y: cy, ox, oy });
        }
      }
      if (runPts.length >= 2) emitSurveyedCurbRun(runPts, needsApron);
    }
  }

  const curbGroup = new THREE.Group();
  curbGroup.name = 'vias_meio_fio';
  let curbMesh = curbGroup;
  if (curbPos.length) {
    const gutterMesh = new THREE.Mesh(
      buildGeometryFromBuffers(curbPos, curbUv, null, curbIdx),
      new THREE.MeshStandardMaterial({
        color: 0x6f6e6a,
        roughness: 0.94,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        side: THREE.DoubleSide,
      })
    );
    gutterMesh.name = 'vias_sarjeta';
    gutterMesh.receiveShadow = true;
    curbGroup.add(gutterMesh);
  }
  if (allCurbBlocks.length) {
    // Geometria unitária de guia pré-moldada chanfrada (paralelepípedo reto com chanfro 45° na face voltada à pista)
    const blockShape = new THREE.Shape();
    blockShape.moveTo(-0.5, -0.35); // pé frontal enterrado na sarjeta (-Y = rua)
    blockShape.lineTo(0.5, -0.35);  // pé traseiro enterrado na calçada (+Y = passeio)
    blockShape.lineTo(0.5, 1.0);    // topo traseiro
    blockShape.lineTo(-0.18, 1.0);  // topo frontal antes do chanfro
    blockShape.lineTo(-0.5, 0.62);  // quina chanfrada voltada à rua
    blockShape.closePath();

    const blockGeo = new THREE.ExtrudeGeometry(blockShape, {
      depth: 1.0,
      bevelEnabled: false,
    });
    // Permutação cíclica par (det = +1, preserva normais!): (x=largura, y=altura, z=comprimento) -> (X=comprimento, Y=largura, Z=altura)
    blockGeo.translate(0, 0, -0.5);
    const posAttr = blockGeo.attributes.position;
    for (let vi = 0; vi < posAttr.count; vi++) {
      const oldX = posAttr.getX(vi);
      const oldY = posAttr.getY(vi);
      const oldZ = posAttr.getZ(vi);
      posAttr.setXYZ(vi, oldZ, oldX, oldY);
    }
    posAttr.needsUpdate = true;
    blockGeo.computeVertexNormals();

    const blockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.02,
    });
    const blockInst = new THREE.InstancedMesh(blockGeo, blockMat, allCurbBlocks.length);
    blockInst.name = 'vias_meio_fio_blocos';
    blockInst.castShadow = true;
    blockInst.receiveShadow = true;

    const mat4 = new THREE.Matrix4();
    const vT = new THREE.Vector3();
    const vO = new THREE.Vector3();
    const vOrigO = new THREE.Vector3();
    const vU = new THREE.Vector3();
    const vPos = new THREE.Vector3();
    const color = new THREE.Color();
    for (let i = 0; i < allCurbBlocks.length; i++) {
      const b = allCurbBlocks[i];
      const safeTilt = Math.max(-0.34, Math.min(0.34, b.slopeTilt));
      const cosS = Math.cos(-safeTilt);
      const sinS = Math.sin(-safeTilt);
      // vT: direção ao longo da guia (inclinação real do morro)
      vT.set(Math.cos(b.yaw) * cosS, Math.sin(b.yaw) * cosS, sinS).normalize();
      // vOrigO: direção horizontal apontando para FORA da pista (calçada)
      vOrigO.set(b.ox ?? -Math.sin(b.yaw), b.oy ?? Math.cos(b.yaw), 0).normalize();
      // Ortogonalizar vU (quase vertical) e vO (rigorosamente perpendicular a vT e vU) -> zero distorção/cisalhamento
      vU.set(0, 0, 1).addScaledVector(vT, -vT.z).normalize();
      vO.crossVectors(vU, vT).normalize();
      if (vO.dot(vOrigO) < 0) vO.negate();
      // Garantir det > 0 apenas se quisermos flip sem inverter face — se vO foi invertido, invertemos vT junto
      if (vT.clone().cross(vO).dot(vU) < 0) vT.negate();

      vT.multiplyScalar(b.length);
      vO.multiplyScalar(b.width);
      vU.multiplyScalar(b.height);
      mat4.makeBasis(vT, vO, vU);
      vPos.set(b.x, b.y, b.zBase);
      mat4.setPosition(vPos);
      blockInst.setMatrixAt(i, mat4);

      // Microvariação tonal realista entre blocos individuais pré-moldados (guias de concreto)
      const jitter = 0.87 + ((i * 73) % 100) / 560;
      const driveTint = b.isDriveway ? 0.90 : 1.0;
      color.setRGB(0.79 * jitter * driveTint, 0.77 * jitter * driveTint, 0.73 * jitter * driveTint);
      blockInst.setColorAt(i, color);
    }
    blockInst.instanceMatrix.needsUpdate = true;
    if (blockInst.instanceColor) blockInst.instanceColor.needsUpdate = true;
    curbGroup.add(blockInst);
  }
  group.add(curbGroup);
  if (sidewalkPos.length) {
    const swMesh = new THREE.Mesh(
      buildGeometryFromBuffers(sidewalkPos, sidewalkUv, null, sidewalkIdx),
      new THREE.MeshStandardMaterial({
        map: sidewalkMaps.map,
        normalMap: sidewalkMaps.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.90,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        side: THREE.DoubleSide,
      })
    );
    swMesh.name = 'vias_calcadas';
    swMesh.receiveShadow = true;
    group.add(swMesh);
  }
  if (roadSkirtPos.length) {
    const roadRetainMesh = new THREE.Mesh(
      buildGeometryFromBuffers(roadSkirtPos, roadSkirtUv, null, roadSkirtIdx),
      new THREE.MeshStandardMaterial({
        map: foundationMaps.map,
        normalMap: foundationMaps.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        color: 0x9b9891,
        roughness: 0.94,
        side: THREE.DoubleSide,
      })
    );
    roadRetainMesh.name = 'vias_contencao';
    roadRetainMesh.receiveShadow = true;
    roadRetainMesh.castShadow = true;
    group.add(roadRetainMesh);
  }

  // ── 3. 6 Quadras Esportivas & Campo do Pedreira (Alambrados e Refletores) ───
  onProgress?.('Nivelando quadras esportivas, alambrados e Campo do Pedreira...', 60);
  await yieldUi();

  const fieldPos = [];
  const fieldIdx = [];
  const courtBluePos = [];
  const courtBlueIdx = [];
  const courtRetainPos = [];
  const courtRetainIdx = [];
  const linePos = [];
  const lineIdx = [];
  const goalPos = [];
  const goalIdx = [];
  const fenceChainPos = [];
  const fenceChainUv = [];
  const fenceChainIdx = [];
  const fencePostPos = [];
  const fencePostIdx = [];
  const floodTowers = [];
  const sportsLocations = [];

  const pushBoxBar = (ax, ay, az, bx, by, bz, radius, posArr, idxArr) => {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.01) return;
    const vBase = posArr.length / 3;
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    const ref = Math.abs(dir.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const u = new THREE.Vector3().crossVectors(dir, ref).normalize().multiplyScalar(radius);
    const v = new THREE.Vector3().crossVectors(dir, u).normalize().multiplyScalar(radius);
    const corners = [
      [u.x + v.x, u.y + v.y, u.z + v.z],
      [-u.x + v.x, -u.y + v.y, -u.z + v.z],
      [-u.x - v.x, -u.y - v.y, -u.z - v.z],
      [u.x - v.x, u.y - v.y, u.z - v.z],
    ];
    for (const c of corners) posArr.push(ax + c[0], ay + c[1], az + c[2]);
    for (const c of corners) posArr.push(bx + c[0], by + c[1], bz + c[2]);
    for (let k = 0; k < 4; k++) {
      const k1 = (k + 1) % 4;
      idxArr.push(vBase + k, vBase + k1, vBase + 4 + k, vBase + k1, vBase + 4 + k1, vBase + 4 + k);
    }
  };

  const pushChainFenceSegment = (ax, ay, bx, by, zBase, height) => {
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 0.4) return;
    const fBase = fenceChainPos.length / 3;
    fenceChainPos.push(
      ax, ay, zBase,
      bx, by, zBase,
      bx, by, zBase + height,
      ax, ay, zBase + height
    );
    const uRep = len / 1.1;
    const vRep = height / 1.1;
    fenceChainUv.push(0, 0, uRep, 0, uRep, vRep, 0, vRep);
    fenceChainIdx.push(fBase, fBase + 1, fBase + 2, fBase, fBase + 2, fBase + 3);

    const posts = Math.max(1, Math.round(len / 3.4));
    for (let p = 0; p <= posts; p++) {
      const t = p / posts;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      pushBoxBar(px, py, zBase, px, py, zBase + height + 0.12, 0.045, fencePostPos, fencePostIdx);
    }
  };

  for (const feat of cqGeo?.features || []) {
    const props = feat?.properties || {};
    const objId = props.OBJECTID;
    const cls = props.LAYER;
    const geom = feat?.geometry;
    if (!geom) continue;
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates || [];

    for (const poly of polys) {
      const localRings = poly.map((ring) => ring.map((c) => utmToLocal(c[0], c[1])));
      if (!localRings[0] || localRings[0].length < 3) continue;
      const axInfo = getPolygonMajorAxis(localRings[0]);
      // A quadra Geoportal OBJECTID 215 sobrepõe a Praça Rua Pintassilgo atual (academia aberta sem alambrado)
      if (objId === 215 && isInsidePracaPintassilgo(axInfo.cx, axInfo.cy, 25.0)) continue;
      const zLevel = courtLevels[objId] != null ? Number(courtLevels[objId]) : sampleElev(axInfo.cx, axInfo.cy);
      const flatElev = () => zLevel;

      markBlockedBox(axInfo.bbox[0], axInfo.bbox[1], axInfo.bbox[2], axInfo.bbox[3], 2.5);

      if (props.NOME && props.NOME.trim()) {
        sportsLocations.push({ nome: props.NOME.trim(), x: axInfo.cx, z: -axInfo.cy, y: zLevel });
      }

      // Quadras e campo reconstruídos com geometria detalhada em public_landmarks_3d.js
      if (REBUILT_SPORTS_OBJECT_IDS.has(objId)) continue;

      const outerRing = localRings[0];
      let longestIdx = 0;
      let longestLen = 0;
      for (let i = 0; i < outerRing.length; i++) {
        const [p0x, p0y] = outerRing[i];
        const [p1x, p1y] = outerRing[(i + 1) % outerRing.length];
        const segLen = Math.hypot(p1x - p0x, p1y - p0y);
        if (segLen > longestLen) { longestLen = segLen; longestIdx = i; }

        // Muro de arrimo subdividido descendo sempre até o terreno real abaixo (elimina quadras flutuando)
        const steps = Math.max(1, Math.ceil(segLen / 2.5));
        for (let k = 0; k < steps; k++) {
          const t0 = k / steps;
          const t1 = (k + 1) / steps;
          const ax = p0x + (p1x - p0x) * t0;
          const ay = p0y + (p1y - p0y) * t0;
          const bx = p0x + (p1x - p0x) * t1;
          const by = p0y + (p1y - p0y) * t1;
          const botA = Math.min(zLevel - 1.1, sampleElev(ax, ay) - 0.85);
          const botB = Math.min(zLevel - 1.1, sampleElev(bx, by) - 0.85);
          const rBase = courtRetainPos.length / 3;
          courtRetainPos.push(
            ax, ay, botA,
            bx, by, botB,
            bx, by, zLevel + 0.10,
            ax, ay, zLevel + 0.10
          );
          courtRetainIdx.push(rBase, rBase + 1, rBase + 2, rBase, rBase + 2, rBase + 3);
        }
      }

      if (cls === 'CL_CAMPO_DE_FUTEBOL') {
        appendTriangulatedPolygon(localRings, flatElev, 0.06, fieldPos, null, fieldIdx);

        const halfL = Math.min(46, axInfo.lenU * 0.42);
        const halfW = Math.min(30, axInfo.lenV * 0.39);
        const toWorld = (u, v) => [
          axInfo.cx + u * axInfo.ux + v * axInfo.vx,
          axInfo.cy + u * axInfo.uy + v * axInfo.vy,
        ];
        const zLine = zLevel + 0.09;
        const lineElev = () => zLine;

        appendRibbon(
          [toWorld(-halfL, -halfW), toWorld(halfL, -halfW), toWorld(halfL, halfW), toWorld(-halfL, halfW), toWorld(-halfL, -halfW)],
          0.16, lineElev, 0, linePos, null, lineIdx
        );
        appendRibbon([toWorld(0, -halfW), toWorld(0, halfW)], 0.15, lineElev, 0, linePos, null, lineIdx);

        const circlePts = [];
        for (let s = 0; s <= 24; s++) {
          const ang = (s / 24) * Math.PI * 2;
          circlePts.push(toWorld(Math.cos(ang) * 8.2, Math.sin(ang) * 8.2));
        }
        appendRibbon(circlePts, 0.14, lineElev, 0, linePos, null, lineIdx);

        const boxD = Math.min(14, halfL * 0.32);
        const boxW = Math.min(16, halfW * 0.56);
        for (const sign of [-1, 1]) {
          const goalU = sign * halfL;
          const inU = sign * (halfL - boxD);
          appendRibbon(
            [toWorld(goalU, -boxW), toWorld(inU, -boxW), toWorld(inU, boxW), toWorld(goalU, boxW)],
            0.14, lineElev, 0, linePos, null, lineIdx
          );

          const gw = 3.66;
          const gh = 2.44;
          const gd = sign * 1.7;
          const [pL0x, pL0y] = toWorld(goalU, -gw);
          const [pR0x, pR0y] = toWorld(goalU, gw);
          const [pL1x, pL1y] = toWorld(goalU + gd, -gw);
          const [pR1x, pR1y] = toWorld(goalU + gd, gw);

          pushBoxBar(pL0x, pL0y, zLine, pL0x, pL0y, zLine + gh, 0.08, goalPos, goalIdx);
          pushBoxBar(pR0x, pR0y, zLine, pR0x, pR0y, zLine + gh, 0.08, goalPos, goalIdx);
          pushBoxBar(pL0x, pL0y, zLine + gh, pR0x, pR0y, zLine + gh, 0.08, goalPos, goalIdx);
          pushBoxBar(pL0x, pL0y, zLine + gh, pL1x, pL1y, zLine, 0.05, goalPos, goalIdx);
          pushBoxBar(pR0x, pR0y, zLine + gh, pR1x, pR1y, zLine, 0.05, goalPos, goalIdx);
          pushBoxBar(pL1x, pL1y, zLine, pR1x, pR1y, zLine, 0.05, goalPos, goalIdx);

          // Alambrado atrás de cada gol
          const [fAx, fAy] = toWorld(sign * (halfL + 3.4), -halfW * 0.85);
          const [fBx, fBy] = toWorld(sign * (halfL + 3.4), halfW * 0.85);
          pushChainFenceSegment(fAx, fAy, fBx, fBy, zLevel + 0.06, 3.1);
        }

        // 4 Torres de Refletores nos cantos do Campo do Pedreira
        for (const su of [-1, 1]) {
          for (const sv of [-1, 1]) {
            const [tx, ty] = toWorld(su * (halfL + 2.4), sv * (halfW + 2.4));
            const aimAng = Math.atan2(axInfo.cy - ty, axInfo.cx - tx);
            floodTowers.push({ x: tx, y: ty, z: zLevel, aimAng });
          }
        }
      } else {
        appendTriangulatedPolygon(localRings, flatElev, 0.06, courtBluePos, null, courtBlueIdx);
        const halfL = Math.max(4, axInfo.lenU * 0.40);
        const halfW = Math.max(3, axInfo.lenV * 0.38);
        const toWorld = (u, v) => [
          axInfo.cx + u * axInfo.ux + v * axInfo.vx,
          axInfo.cy + u * axInfo.uy + v * axInfo.vy,
        ];
        const lineElev = () => zLevel + 0.09;
        appendRibbon(
          [toWorld(-halfL, -halfW), toWorld(halfL, -halfW), toWorld(halfL, halfW), toWorld(-halfL, halfW), toWorld(-halfL, -halfW)],
          0.11, lineElev, 0, linePos, null, lineIdx
        );
        appendRibbon([toWorld(0, -halfW), toWorld(0, halfW)], 0.10, lineElev, 0, linePos, null, lineIdx);

        // Alambrado de 3m ao redor das quadras com abertura de entrada de 2,4m no lado maior
        for (let i = 0; i < outerRing.length; i++) {
          const [p0x, p0y] = outerRing[i];
          const [p1x, p1y] = outerRing[(i + 1) % outerRing.length];
          const segL = Math.hypot(p1x - p0x, p1y - p0y);
          if (i === longestIdx && segL > 8.0) {
            const g0 = (segL * 0.5 - 1.2) / segL;
            const g1 = (segL * 0.5 + 1.2) / segL;
            pushChainFenceSegment(p0x, p0y, p0x + (p1x - p0x) * g0, p0y + (p1y - p0y) * g0, zLevel + 0.08, 2.95);
            pushChainFenceSegment(p0x + (p1x - p0x) * g1, p0y + (p1y - p0y) * g1, p1x, p1y, zLevel + 0.08, 2.95);
          } else {
            pushChainFenceSegment(p0x, p0y, p1x, p1y, zLevel + 0.08, 2.95);
          }
        }
      }
    }
  }

  if (fieldPos.length) {
    const fieldMesh = new THREE.Mesh(
      buildGeometryFromBuffers(fieldPos, null, null, fieldIdx),
      new THREE.MeshStandardMaterial({ color: 0x348234, roughness: 0.90, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
    );
    fieldMesh.name = 'campo_gramado';
    fieldMesh.receiveShadow = true;
    group.add(fieldMesh);
  }
  if (courtBluePos.length) {
    const courtMesh = new THREE.Mesh(
      buildGeometryFromBuffers(courtBluePos, null, null, courtBlueIdx),
      new THREE.MeshStandardMaterial({ color: 0x2a5480, roughness: 0.80, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
    );
    courtMesh.name = 'quadras_esportivas';
    courtMesh.receiveShadow = true;
    group.add(courtMesh);
  }
  if (courtRetainPos.length) {
    const retainMesh = new THREE.Mesh(
      buildGeometryFromBuffers(courtRetainPos, null, null, courtRetainIdx),
      new THREE.MeshStandardMaterial({ color: 0x9c988e, roughness: 0.92, side: THREE.DoubleSide })
    );
    retainMesh.name = 'quadras_mureta';
    group.add(retainMesh);
  }
  if (linePos.length) {
    const lineMesh = new THREE.Mesh(
      buildGeometryFromBuffers(linePos, null, null, lineIdx),
      new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 })
    );
    lineMesh.name = 'campo_linhas';
    group.add(lineMesh);
  }
  if (goalPos.length) {
    const goalMesh = new THREE.Mesh(
      buildGeometryFromBuffers(goalPos, null, null, goalIdx),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.25 })
    );
    goalMesh.name = 'campo_traves';
    goalMesh.castShadow = true;
    group.add(goalMesh);
  }

  if (fenceChainPos.length) {
    const chainTex = makeChainLinkTexture(renderer);
    const chainMesh = new THREE.Mesh(
      buildGeometryFromBuffers(fenceChainPos, fenceChainUv, null, fenceChainIdx),
      new THREE.MeshStandardMaterial({
        map: chainTex,
        alphaTest: 0.32,
        side: THREE.DoubleSide,
        roughness: 0.55,
      })
    );
    chainMesh.name = 'quadras_alambrado';
    furnitureGroup.add(chainMesh);
  }
  if (fencePostPos.length) {
    const fPostMesh = new THREE.Mesh(
      buildGeometryFromBuffers(fencePostPos, null, null, fencePostIdx),
      new THREE.MeshStandardMaterial({ color: 0x3f4c58, metalness: 0.45, roughness: 0.5 })
    );
    fPostMesh.name = 'quadras_alambrado_postes';
    furnitureGroup.add(fPostMesh);
  }

  let floodLightMat = null;
  if (floodTowers.length) {
    const towerPoleGeo = new THREE.CylinderGeometry(0.11, 0.16, 11.2, 8);
    towerPoleGeo.rotateX(Math.PI / 2);
    const towerPoleInst = new THREE.InstancedMesh(
      towerPoleGeo,
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.55, roughness: 0.42 }),
      floodTowers.length
    );
    towerPoleInst.name = 'campo_refletores_postes';

    const floodHeadGeo = new THREE.BoxGeometry(0.32, 1.45, 0.46);
    floodLightMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: new THREE.Color(0xfff3c4),
      emissiveIntensity: 0.0,
      roughness: 0.3,
    });
    const floodHeadInst = new THREE.InstancedMesh(floodHeadGeo, floodLightMat, floodTowers.length);
    floodHeadInst.name = 'campo_refletores_luzes';

    const dt = new THREE.Object3D();
    floodTowers.forEach((ft, i) => {
      dt.position.set(ft.x, ft.y, ft.z + 5.6);
      dt.rotation.set(0, 0, ft.aimAng);
      dt.updateMatrix();
      towerPoleInst.setMatrixAt(i, dt.matrix);

      dt.position.set(ft.x + Math.cos(ft.aimAng) * 0.2, ft.y + Math.sin(ft.aimAng) * 0.2, ft.z + 11.1);
      dt.rotation.set(0, 0.28, ft.aimAng);
      dt.updateMatrix();
      floodHeadInst.setMatrixAt(i, dt.matrix);
    });
    towerPoleInst.instanceMatrix.needsUpdate = true;
    floodHeadInst.instanceMatrix.needsUpdate = true;
    furnitureGroup.add(towerPoleInst, floodHeadInst);
  }

  // ── 4. Casas Realistas 1:1000 + Ortofoto 0,27m/px + Fundações em Arrimo ────
  onProgress?.('Construindo casas 1:1000, telhados, fundações em alvenaria e fachadas reais...', 74);
  await yieldUi();

  const wallPos = [];
  const wallUv = [];
  const wallIdx = [];
  const foundPos = [];
  const foundUv = [];
  const foundIdx = [];
  const fencePos = [];
  const fenceUv = [];
  const fenceIdx = [];
  const lotApronPos = [];
  const lotApronUv = [];
  const lotApronIdx = [];
  const tilePos = [];
  const tileUv = [];
  const tileCol = [];
  const tileIdx = [];
  const fibroPos = [];
  const fibroUv = [];
  const fibroCol = [];
  const fibroIdx = [];
  const slabPos = [];
  const slabCol = [];
  const slabIdx = [];
  const parapetPos = [];
  const parapetIdx = [];
  const trimPos = [];
  const trimIdx = [];
  const metalPos = [];
  const metalIdx = [];
  const waterTanks = [];
  const antennas = [];
  const colonialRoofMeta = [];
  const fibroRoofMeta = [];
  const slabRoofMeta = [];
  const allFrontWalls = [];

  const facadeAtlas = makeFacadePbrMaps(renderer);
  const wallFenceMaps = makeWallFencePbrMaps(renderer);
  const roofMaps = makeRoofPbrMaps(renderer);
  const fibroMaps = makeCorrugatedRoofPbrMaps(renderer);
  const buildingRegistry = new Map();
  const pickEntries = [];

  const orthoSample = terrain?.getOrthoSamplePixels?.() || null;
  const orthoCanvas = terrain?.orthoCanvas || null;
  const orthoRes = orthoSample ? orthoSample.res : (orthoCanvas?.width || 1024);
  const orthoImgData = orthoSample
    ? orthoSample.data
    : (orthoCanvas ? orthoCanvas.getContext?.('2d', { willReadFrequently: true })?.getImageData(0, 0, orthoRes, orthoRes).data : null);
  const hasLocalOrthoAt = terrain?.hasLocalOrthoAt || (() => false);

  function analyzeFootprintFromOrtho(pts, ax, isRuinOrBrick, isCommercialPoi, bHash, areaApprox) {
    const hasOrtho = Boolean(orthoImgData && hasLocalOrthoAt(ax.cx, ax.cy));
    let sr = 0, sg = 0, sb = 0, cnt = 0;
    let terracottaVotes = 0;
    let concreteVotes = 0;
    let blueTank = null;
    let bestBlueScore = 22;

    if (hasOrtho) {
      const samplePts = [[ax.cx, ax.cy]];
      for (const fu of [-0.28, 0.28]) {
        for (const fv of [-0.28, 0.28]) {
          const sx = ax.cx + ax.ux * (ax.lenU * fu) - ax.uy * (ax.lenV * fv);
          const sy = ax.cy + ax.uy * (ax.lenU * fu) + ax.ux * (ax.lenV * fv);
          if (pointInRing(sx, sy, pts)) samplePts.push([sx, sy]);
        }
      }
      for (const p of pts) {
        samplePts.push([0.65 * ax.cx + 0.35 * p[0], 0.65 * ax.cy + 0.35 * p[1]]);
      }

      for (const [sx, sy] of samplePts) {
        const px = Math.max(0, Math.min(orthoRes - 1, Math.round(((sx - MIN_C) / SPAN_C) * orthoRes)));
        const py = Math.max(0, Math.min(orthoRes - 1, Math.round(((MAX_C - sy) / SPAN_C) * orthoRes)));
        const idx = (py * orthoRes + px) * 4;
        const r = orthoImgData[idx];
        const g = orthoImgData[idx + 1];
        const b = orthoImgData[idx + 2];
        if (r + g + b < 72) continue;
        // Ignorar copa de árvore verde sobrepondo beiral
        if (2 * g - r - b > 36) continue;

        const blueScore = b - Math.max(r, g);
        if (blueScore > bestBlueScore && b > 82) {
          bestBlueScore = blueScore;
          blueTank = { x: sx, y: sy };
          continue;
        }
        sr += r; sg += g; sb += b; cnt++;
        if (r > b + 20 && r >= g * 0.96 && r > 88) terracottaVotes++;
        else if (Math.max(r, g, b) - Math.min(r, g, b) < 28) concreteVotes++;
      }
    }

    let tintRgb = null;
    if (cnt > 0) {
      tintRgb = [sr / (cnt * 255), sg / (cnt * 255), sb / (cnt * 255)];
    }

    let roofType;
    if (isRuinOrBrick) {
      roofType = terracottaVotes >= 2 ? 'colonial' : 'slab';
    } else if (cnt >= 2) {
      if (terracottaVotes >= Math.max(2, Math.ceil(cnt * 0.42))) {
        roofType = 'colonial';
      } else {
        const [r, g, b] = tintRgb;
        const lum = (r + g + b) / 3;
        if (isCommercialPoi && areaApprox > 85) {
          roofType = lum > 0.56 ? 'slab' : 'fibrocimento';
        } else if (concreteVotes >= cnt * 0.5 && lum > 0.58 && bHash % 3 === 0) {
          roofType = 'slab';
        } else {
          roofType = 'fibrocimento';
        }
      }
    } else {
      if (bHash % 5 <= 1 && areaApprox < 280) roofType = 'colonial';
      else if (bHash % 5 === 2) roofType = 'slab';
      else roofType = 'fibrocimento';
    }

    return { roofType, tintRgb, tankXY: blueTank };
  }

  const pushBoxPrism = (cx, cy, zBot, dirX, dirY, lenAlong, halfThick, heightZ, posArr, idxArr) => {
    const nx = -dirY;
    const ny = dirX;
    const hl = lenAlong * 0.5;
    const corners = [
      [cx - dirX * hl - nx * halfThick, cy - dirY * hl - ny * halfThick],
      [cx + dirX * hl - nx * halfThick, cy + dirY * hl - ny * halfThick],
      [cx + dirX * hl + nx * halfThick, cy + dirY * hl + ny * halfThick],
      [cx - dirX * hl + nx * halfThick, cy - dirY * hl + ny * halfThick],
    ];
    const zTop = zBot + heightZ;
    const b0 = posArr.length / 3;
    for (const [x, y] of corners) posArr.push(x, y, zBot);
    for (const [x, y] of corners) posArr.push(x, y, zTop);
    idxArr.push(
      b0 + 0, b0 + 1, b0 + 5, b0 + 0, b0 + 5, b0 + 4,
      b0 + 1, b0 + 2, b0 + 6, b0 + 1, b0 + 6, b0 + 5,
      b0 + 2, b0 + 3, b0 + 7, b0 + 2, b0 + 7, b0 + 6,
      b0 + 3, b0 + 0, b0 + 4, b0 + 3, b0 + 4, b0 + 7,
      b0 + 4, b0 + 5, b0 + 6, b0 + 4, b0 + 6, b0 + 7
    );
  };

  const emitPitchedRoof = (
    targetPos, targetUv, targetCol, targetIdx,
    pts, ax, zTop, eaveExpand, ridgeMin, ridgeMax, ridgeScale, defRGB, ridgeRGB, tintRgb
  ) => {
    const startV = targetPos.length / 3;
    const eavePts = pts.map(([px, py]) => {
      const dx = px - ax.cx;
      const dy = py - ax.cy;
      const d = Math.hypot(dx, dy) || 1;
      return [px + (dx / d) * eaveExpand, py + (dy / d) * eaveExpand];
    });
    const ridgeLen = Math.max(0.2, (ax.lenU - ax.lenV) * 0.42);
    const ridgeZ = zTop + Math.min(ridgeMax, Math.max(ridgeMin, ax.lenV * ridgeScale));
    const rA = [ax.cx - ax.ux * ridgeLen * 0.5, ax.cy - ax.uy * ridgeLen * 0.5];
    const rB = [ax.cx + ax.ux * ridgeLen * 0.5, ax.cy + ax.uy * ridgeLen * 0.5];

    const colRGB = tintRgb || defRGB;
    for (let i = 0; i < eavePts.length; i++) {
      const [p0x, p0y] = eavePts[i];
      const [p1x, p1y] = eavePts[(i + 1) % eavePts.length];
      const mx = 0.5 * (p0x + p1x);
      const my = 0.5 * (p0y + p1y);
      const dA = Math.hypot(mx - rA[0], my - rA[1]);
      const dB = Math.hypot(mx - rB[0], my - rB[1]);

      const tBase = targetPos.length / 3;
      const segL = Math.hypot(p1x - p0x, p1y - p0y);
      if (Math.abs(dA - dB) < segL * 0.35 && ridgeLen > 0.6) {
        const pickFirstA =
          Math.hypot(p0x - rA[0], p0y - rA[1]) + Math.hypot(p1x - rB[0], p1y - rB[1]) <=
          Math.hypot(p0x - rB[0], p0y - rB[1]) + Math.hypot(p1x - rA[0], p1y - rA[1]);
        const vNear = pickFirstA ? rA : rB;
        const vFar = pickFirstA ? rB : rA;
        targetPos.push(
          p0x, p0y, zTop - 0.06,
          p1x, p1y, zTop - 0.06,
          vFar[0], vFar[1], ridgeZ,
          vNear[0], vNear[1], ridgeZ
        );
        targetUv.push(0, 0, segL * 0.28, 0, segL * 0.28, 1, 0, 1);
        for (let k = 0; k < 4; k++) targetCol.push(colRGB[0], colRGB[1], colRGB[2]);
        targetIdx.push(tBase, tBase + 1, tBase + 2, tBase, tBase + 2, tBase + 3);
      } else {
        const apex = dA <= dB ? rA : rB;
        targetPos.push(p0x, p0y, zTop - 0.06, p1x, p1y, zTop - 0.06, apex[0], apex[1], ridgeZ);
        targetUv.push(0, 0, segL * 0.28, 0, segL * 0.14, 1);
        for (let k = 0; k < 3; k++) targetCol.push(colRGB[0], colRGB[1], colRGB[2]);
        targetIdx.push(tBase, tBase + 1, tBase + 2);
      }
    }
    if (ridgeLen > 0.35) {
      const rxN = -ax.uy * 0.14;
      const ryN = ax.ux * 0.14;
      const cBase = targetPos.length / 3;
      targetPos.push(
        rA[0] - rxN, rA[1] - ryN, ridgeZ + 0.07,
        rB[0] - rxN, rB[1] - ryN, ridgeZ + 0.07,
        rB[0] + rxN, rB[1] + ryN, ridgeZ + 0.07,
        rA[0] + rxN, rA[1] + ryN, ridgeZ + 0.07
      );
      targetUv.push(0, 0, ridgeLen * 0.4, 0, ridgeLen * 0.4, 0.25, 0, 0.25);
      for (let k = 0; k < 4; k++) targetCol.push(ridgeRGB[0], ridgeRGB[1], ridgeRGB[2]);
      targetIdx.push(cBase, cBase + 1, cBase + 2, cBase, cBase + 2, cBase + 3);
    }
    return { startV, endV: targetPos.length / 3, rA, ridgeZ, colRGB };
  };

  const localSvBuildingIds = new Set((fachadasList || []).map((f) => f.building_id));
  const svCandidates = [];

  function findBestRoadFacingNormal(mx, my, enx, eny, maxDist = 34) {
    const cx = Math.floor(mx / DR_CELL);
    const cy = Math.floor(my / DR_CELL);
    let bestScore = Infinity;
    let bestHit = null;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = drBuckets.get(`${cx + dx},${cy + dy}`);
        if (!list) continue;
        for (const s of list) {
          const abx = s.bx - s.ax;
          const aby = s.by - s.ay;
          const len2 = abx * abx + aby * aby;
          const t = len2 > 1e-8 ? Math.max(0, Math.min(1, ((mx - s.ax) * abx + (my - s.ay) * aby) / len2)) : 0;
          const rx = s.ax + abx * t;
          const ry = s.ay + aby * t;
          const d = Math.hypot(rx - mx, ry - my);
          if (d > maxDist || d < 0.8) continue;
          const dot = (enx * (rx - mx) + eny * (ry - my)) / d;
          if (dot < 0.30) continue;
          const score = d / Math.max(0.45, dot);
          if (score < bestScore) {
            bestScore = score;
            const segLen = Math.sqrt(len2) || 1;
            const tx = abx / segLen;
            const ty = aby / segLen;
            bestHit = {
              wayId: s.wayId,
              hw: s.hw,
              x: rx,
              y: ry,
              d,
              dot,
              tx,
              ty,
              nx: -ty,
              ny: tx,
              halfAsph: s.halfAsph,
              streetName: s.streetName,
            };
          }
        }
      }
    }
    return bestHit;
  }

  const RES_BAYS = [0, 1, 2, 3, 4, 5, 7, 0];
  const customTvPardalEntries = new Map();
  const customExpansaoEntries = new Map();
  const customRuaHaitiEntries = new Map();
  const customRuaPeriquitoEntries = new Map();
  const customPracaTucanoEntries = new Map();
  let bIdxCounter = 0;
  for (const bEntry of parsedBuildings) {
    const {
      bId,
      prop,
      isRefHouse,
      isPriorityNeighborhood,
      isRuinOrBrick,
      isCommercialPoi,
      isSchool,
      inheritedHeight,
      pts,
      ax,
    } = bEntry;
    if (isRefHouse) {
      buildReferenceHouse({
        group,
        furnitureGroup,
        sampleElev,
        sampleRoadElev,
        renderer,
        allFrontWalls,
        bId,
      });
      bIdxCounter++;
      continue;
    }
    if (CUSTOM_TV_PARDAL_BIDS.has(bId)) {
      customTvPardalEntries.set(bId, bEntry);
      bIdxCounter++;
      continue;
    }
    if (CUSTOM_EXPANSAO_BIDS.has(bId)) {
      customExpansaoEntries.set(bId, bEntry);
      bIdxCounter++;
      continue;
    }
    if (CUSTOM_RUA_HAITI_BIDS.has(bId)) {
      customRuaHaitiEntries.set(bId, bEntry);
      bIdxCounter++;
      continue;
    }
    if (CUSTOM_RUA_PERIQUITO_BIDS.has(bId)) {
      customRuaPeriquitoEntries.set(bId, bEntry);
      bIdxCounter++;
      continue;
    }
    if (CUSTOM_PRACA_TUCANO_BIDS.has(bId)) {
      customPracaTucanoEntries.set(bId, bEntry);
      bIdxCounter++;
      continue;
    }
    if (isInsideCustomPublicLandmark(ax.cx, ax.cy, 0.4)) {
      bIdxCounter++;
      continue;
    }
    const startFoundV = foundPos.length / 3;
    const startWallV = wallPos.length / 3;
    const startFenceV = fencePos.length / 3;
    const startTrimV = trimPos.length / 3;
    const startMetalV = metalPos.length / 3;
    const startTileV = tilePos.length / 3;
    const startFibroV = fibroPos.length / 3;
    const startSlabV = slabPos.length / 3;
    const startParapetV = parapetPos.length / 3;
    let primaryFrontWall = null;
    let emittedFence = false;
    let zMinC = Infinity;
    let zMaxC = -Infinity;
    for (const p of pts) {
      const z = sampleElev(p[0], p[1]);
      if (z < zMinC) zMinC = z;
      if (z > zMaxC) zMaxC = z;
    }
    const zCent = sampleElev(ax.cx, ax.cy);

    const bHash = Math.abs(Math.round(ax.cx * 17 + ax.cy * 31));
    const areaApprox = bEntry.areaM2 || ax.lenU * ax.lenV;
    const catEntry = findCatalogEntryForBuilding(bId, ax.cx, ax.cy);
    const styleProfile = catEntry ? deriveBuildingStyleProfile(catEntry) : null;
    const h = (styleProfile?.targetHeight && !inheritedHeight)
      ? styleProfile.targetHeight
      : (inheritedHeight || prop.height || prop.altura_m || styleProfile?.targetHeight || (areaApprox > 150 ? 6.2 : 3.15));

    // 1) Identificar fachada principal e esquina ANTES do nivelamento em encosta
    let frontEdgeIdx = -1;
    let bestFrontScore = Infinity;
    let bestRoadHit = null;
    const nearRoad = findNearestRoadForPoint(ax.cx, ax.cy);
    const minWallLen = isPriorityNeighborhood ? 2.4 : 3.2;

    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      const segLen = Math.hypot(x1 - x0, y1 - y0);
      if (segLen < 0.05) continue;

      if (nearRoad && nearRoad.d <= 44 && segLen >= minWallLen) {
        const mx = 0.5 * (x0 + x1);
        const my = 0.5 * (y0 + y1);
        const enx = (y1 - y0) / segLen;
        const eny = -(x1 - x0) / segLen;
        const facedRoad = isPriorityNeighborhood
          ? findBestRoadFacingNormal(mx, my, enx, eny, 34)
          : null;
        const targetRoad = facedRoad || nearRoad;
        const dRoad = Math.hypot(targetRoad.x - mx, targetRoad.y - my);
        const dotRoad = (enx * (targetRoad.x - mx) + eny * (targetRoad.y - my)) / Math.max(0.5, dRoad);
        if (dotRoad > 0.20 && dRoad < bestFrontScore) {
          bestFrontScore = dRoad;
          frontEdgeIdx = i;
          bestRoadHit = targetRoad;
        }
      }
    }

    // 2) Nivelamento inteligente em encosta (evita sobrado artificial atrás e casa enterrada na frente)
    let zFront = zCent;
    if (frontEdgeIdx >= 0) {
      const [fx0, fy0] = pts[frontEdgeIdx];
      const [fx1, fy1] = pts[(frontEdgeIdx + 1) % pts.length];
      zFront = sampleElev(0.5 * (fx0 + fx1), 0.5 * (fy0 + fy1));
    }
    const zAnchor = bestRoadHit ? Math.max(zFront + 0.16, zCent - 0.12) : zCent;
    const slopeDelta = zMaxC - zMinC;
    // Em paredões/encostas extremas (ex: Igreja N. Sra. das Graças), ancorar soleira na rua/platô baixo sem extrudar torre de 25m
    const zSill = slopeDelta > 6.0
      ? Math.min(zMaxC, zAnchor + 2.8)
      : slopeDelta > 1.25
        ? Math.max(zAnchor, zMaxC - Math.min(1.45, slopeDelta * 0.42))
        : zMaxC;
    const zFound = zMinC - 2.6;
    const zTop = slopeDelta > 6.0
      ? zSill + h
      : Math.max(zMaxC + 2.05, zSill + h);
    const wallH = Math.max(2.0, zTop - zSill);
    const floors = styleProfile?.floors
      ? styleProfile.floors
      : Math.max(1, Math.round(wallH / 3.1));

    const isChurch = Boolean(bEntry.isChurch);
    const isHealthClinic = Boolean(bEntry.isHealthClinic);
    const isOfficialCommercial = Boolean(isCommercialPoi || styleProfile?.isCommercial);
    const isWeatheredWall = Boolean(!isChurch && !isHealthClinic && (isRuinOrBrick || styleProfile?.wallFinish === 'brick_or_weathered'));
    const colBay = (isChurch || isHealthClinic)
      ? 0
      : isWeatheredWall
        ? 2
        : isOfficialCommercial
          ? (bHash % 3 === 0 ? 7 : 6)
          : isSchool
            ? (bHash % 2 === 0 ? 0 : 7)
            : styleProfile?.wallFinish === 'clean_plaster'
              ? (bHash % 2 === 0 ? 0 : 4)
              : RES_BAYS[bHash % RES_BAYS.length];
    const uBayOffset = colBay * 0.125;

    // 3) Emitir fundações em alvenaria estrutural + paredes subdivididas por vão sem cortar janelas
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      const segLen = Math.hypot(x1 - x0, y1 - y0);
      if (segLen < 0.05) continue;

      const fBase = foundPos.length / 3;
      const fH = Math.max(0.25, zSill + 0.12 - zFound);
      foundPos.push(x0, y0, zFound, x1, y1, zFound, x1, y1, zSill + 0.12, x0, y0, zSill + 0.12);
      foundUv.push(0, 0, segLen * 0.45, 0, segLen * 0.45, fH * 0.45, 0, fH * 0.45);
      foundIdx.push(fBase, fBase + 1, fBase + 2, fBase, fBase + 2, fBase + 3);

      const nU = Math.max(1, Math.round(segLen / 4.2));
      for (let su = 0; su < nU; su++) {
        const t0 = su / nU;
        const t1 = (su + 1) / nU;
        const sx0 = x0 + (x1 - x0) * t0;
        const sy0 = y0 + (y1 - y0) * t0;
        const sx1 = x0 + (x1 - x0) * t1;
        const sy1 = y0 + (y1 - y0) * t1;

        for (let fl = 0; fl < floors; fl++) {
          const fz0 = zSill + (fl / floors) * wallH;
          const fz1 = zSill + ((fl + 1) / floors) * wallH;
          const v0 = fl === 0 ? 0.0 : 0.5;
          const v1 = fl === 0 ? 0.5 : 1.0;
          const wBase = wallPos.length / 3;
          wallPos.push(sx0, sy0, fz0, sx1, sy1, fz0, sx1, sy1, fz1, sx0, sy0, fz1);
          wallUv.push(uBayOffset, v0, uBayOffset + 0.125, v0, uBayOffset + 0.125, v1, uBayOffset, v1);
          wallIdx.push(wBase, wBase + 1, wBase + 2, wBase, wBase + 2, wBase + 3);
        }
      }
    }

    // Buscar segunda fachada pública (lotes de esquina na Travessa Pardal & Rua Periquito)
    let cornerEdgeIdx = -1;
    let cornerRoadHit = null;
    if (isPriorityNeighborhood && frontEdgeIdx >= 0) {
      const [fx0, fy0] = pts[frontEdgeIdx];
      const [fx1, fy1] = pts[(frontEdgeIdx + 1) % pts.length];
      const flenP = Math.hypot(fx1 - fx0, fy1 - fy0) || 1;
      const fnxP = (fy1 - fy0) / flenP;
      const fnyP = -(fx1 - fx0) / flenP;
      let bestCornerD = 22;
      for (let i = 0; i < pts.length; i++) {
        if (i === frontEdgeIdx) continue;
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[(i + 1) % pts.length];
        const segLen = Math.hypot(x1 - x0, y1 - y0);
        if (segLen < 2.8) continue;
        const enx = (y1 - y0) / segLen;
        const eny = -(x1 - x0) / segLen;
        if (Math.abs(enx * fnxP + eny * fnyP) > 0.65) continue;
        const mx = 0.5 * (x0 + x1);
        const my = 0.5 * (y0 + y1);
        const hit = findBestRoadFacingNormal(mx, my, enx, eny, bestCornerD);
        if (hit && hit.d < bestCornerD) {
          bestCornerD = hit.d;
          cornerEdgeIdx = i;
          cornerRoadHit = hit;
        }
      }
    }

    const publicEdges = [];
    if (frontEdgeIdx >= 0 && bestRoadHit) {
      publicEdges.push({ edgeIdx: frontEdgeIdx, roadHit: bestRoadHit, edgeTag: 'front', dRoad: bestFrontScore, isPrimary: true });
    }
    if (cornerEdgeIdx >= 0 && cornerRoadHit) {
      publicEdges.push({ edgeIdx: cornerEdgeIdx, roadHit: cornerRoadHit, edgeTag: 'corner', dRoad: cornerRoadHit.d, isPrimary: false });
    }

    for (const pe of publicEdges) {
      const [fx0, fy0] = pts[pe.edgeIdx];
      const [fx1, fy1] = pts[(pe.edgeIdx + 1) % pts.length];
      const flen = Math.hypot(fx1 - fx0, fy1 - fy0) || 1;
      const ftx = (fx1 - fx0) / flen;
      const fty = (fy1 - fy0) / flen;
      let fnx = (fy1 - fy0) / flen;
      let fny = -(fx1 - fx0) / flen;
      const fmx = 0.5 * (fx0 + fx1);
      const fmy = 0.5 * (fy0 + fy1);
      if (fnx * (pe.roadHit.x - fmx) + fny * (pe.roadHit.y - fmy) < 0) {
        fnx = -fnx;
        fny = -fny;
      }
      const zfa = sampleElev(fx0, fy0);
      const zfb = sampleElev(fx1, fy1);
      const wallKey = `${bId}_${pe.edgeTag}`;

      const wallMeta = {
        id: pe.isPrimary ? bId : wallKey,
        wallKey,
        buildingId: bId,
        isCorner: !pe.isPrimary,
        isPriorityNeighborhood: Boolean(isPriorityNeighborhood),
        a: [fx0, fy0],
        b: [fx1, fy1],
        nx: fnx,
        ny: fny,
        midX: fmx,
        midY: fmy,
        za: zfa,
        zb: zfb,
        zSill,
        h: wallH,
        streetName: pe.roadHit.streetName || 'Pedreira',
      };
      allFrontWalls.push(wallMeta);
      if (pe.isPrimary) primaryFrontWall = wallMeta;

      // Torre sineira/cruz discreta na fachada da Igreja N. Sra. das Graças e faixa institucional no PSF
      if (pe.isPrimary && bEntry.isMainChurch) {
        const crossBaseZ = zTop;
        const tx = fmx - fnx * 0.9;
        const ty = fmy - fny * 0.9;
        const ang = Math.atan2(fny, fnx) - Math.PI * 0.5;
        const churchWhite = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.82 });
        const crossMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2a, roughness: 0.55, metalness: 0.25 });
        const bellTower = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 3.6), churchWhite);
        bellTower.position.set(tx, ty, crossBaseZ + 1.8);
        bellTower.rotation.z = ang;
        bellTower.castShadow = true;
        bellTower.receiveShadow = true;
        group.add(bellTower);
        const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 2.3), crossMat);
        crossV.position.set(tx, ty, crossBaseZ + 4.75);
        crossV.rotation.z = ang;
        group.add(crossV);
        const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.18, 0.18), crossMat);
        crossH.position.set(tx, ty, crossBaseZ + 5.2);
        crossH.rotation.z = ang;
        group.add(crossH);
      } else if (pe.isPrimary && isHealthClinic) {
        const ang = Math.atan2(fny, fnx) - Math.PI * 0.5;
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(flen * 0.85, 16), 0.12, 0.42),
          new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 }),
        );
        stripe.position.set(fmx + fnx * 0.08, fmy + fny * 0.08, zSill + Math.max(2.9, wallH - 0.55));
        stripe.rotation.z = ang;
        group.add(stripe);
      }

      // Muro frontal segmentado sem vazamento de baia (respeita distância mínima do asfalto)
      const clearanceToRoad = pe.dRoad - (pe.roadHit.halfAsph || 2.8);
      const isShopBay = colBay === 6;
      const officialNoFrontWall = catEntry?.fonteCadastro === 'edificacoes_230310'
        && catEntry?.demarcFrente
        && styleProfile?.frontEnclosure === 'none';
      const officialHasWall = styleProfile?.frontEnclosure === 'muro';
      const shouldEmitFrontWall = pe.isPrimary
        && !isShopBay
        && !isRuinOrBrick
        && !isSchool
        && !isChurch
        && !isHealthClinic
        && !officialNoFrontWall
        && areaApprox < 280
        && (officialHasWall || bHash % 10 < 7)
        && clearanceToRoad > 1.35;
      if (shouldEmitFrontWall) {
        const setback = Math.min(0.95, clearanceToRoad - 0.55);
        const wx0 = fx0 + fnx * setback;
        const wy0 = fy0 + fny * setback;
        const wx1 = fx1 + fnx * setback;
        const wy1 = fy1 + fny * setback;
        if (!isInsideBuilding(wx0, wy0, 0.1) && !isInsideBuilding(wx1, wy1, 0.1)) {
          const zw0 = sampleElev(wx0, wy0);
          const zw1 = sampleElev(wx1, wy1);
          const mBay = (bHash % 4) * 0.25;
          const fnU = Math.max(1, Math.round(flen / 4.8));
          for (let fu = 0; fu < fnU; fu++) {
            const ft0 = fu / fnU;
            const ft1 = (fu + 1) / fnU;
            const sx0 = wx0 + (wx1 - wx0) * ft0;
            const sy0 = wy0 + (wy1 - wy0) * ft0;
            const sx1 = wx0 + (wx1 - wx0) * ft1;
            const sy1 = wy0 + (wy1 - wy0) * ft1;
            const sz0 = zw0 + (zw1 - zw0) * ft0;
            const sz1 = zw0 + (zw1 - zw0) * ft1;
            const mBase = fencePos.length / 3;
            fencePos.push(
              sx0, sy0, sz0 - 0.14,
              sx1, sy1, sz1 - 0.14,
              sx1, sy1, sz1 + 1.48,
              sx0, sy0, sz0 + 1.48
            );
            fenceUv.push(mBay, 0, mBay + 0.25, 0, mBay + 0.25, 1, mBay, 1);
            fenceIdx.push(mBase, mBase + 1, mBase + 2, mBase, mBase + 2, mBase + 3);
          }
          emittedFence = true;
        }
      }

      // Relevos 3D reais na fachada frontal (friso de laje discreto, toldo comercial, sacada e escada)
      if (!isRuinOrBrick && flen >= 3.2) {
        if (floors >= 2) {
          const beltLen = clampFacadeTrimLength(flen, flen * 0.88, 0.25);
          if (beltLen >= 2.0) {
            pushBoxPrism(
              fmx + fnx * 0.04,
              fmy + fny * 0.04,
              zSill + wallH / floors - 0.06,
              ftx,
              fty,
              beltLen,
              0.045,
              0.045,
              trimPos,
              trimIdx
            );
          }
        }

        if (pe.isPrimary && isShopBay && clearanceToRoad > 1.5) {
          const awningLen = clampFacadeTrimLength(flen, Math.min(flen * 0.8, 4.6), 0.25);
          if (awningLen >= 1.6) {
            pushBoxPrism(
              fmx + fnx * 0.48,
              fmy + fny * 0.48,
              zSill + 2.45,
              ftx,
              fty,
              awningLen,
              0.46,
              0.16,
              metalPos,
              metalIdx
            );
          }
        }

        if (pe.isPrimary && wallH >= 5.2 && areaApprox >= 46 && clearanceToRoad > 1.5) {
          const balLen = clampFacadeTrimLength(flen, Math.min(4.0, flen * 0.52), 0.3);
          if (balLen >= 1.8) {
            const balD = 0.45;
            const zBal = zSill + 2.92;
            pushBoxPrism(fmx + fnx * balD, fmy + fny * balD, zBal, ftx, fty, balLen, balD, 0.14, trimPos, trimIdx);
            pushBoxPrism(fmx + fnx * (balD * 2 - 0.05), fmy + fny * (balD * 2 - 0.05), zBal + 0.14, ftx, fty, balLen, 0.04, 0.85, metalPos, metalIdx);
            pushBoxPrism(fmx - ftx * (balLen * 0.48) + fnx * balD, fmy - fty * (balLen * 0.48) + fny * balD, zBal + 0.14, fnx, fny, balD * 2, 0.04, 0.85, metalPos, metalIdx);
            pushBoxPrism(fmx + ftx * (balLen * 0.48) + fnx * balD, fmy + fty * (balLen * 0.48) + fny * balD, zBal + 0.14, fnx, fny, balD * 2, 0.04, 0.85, metalPos, metalIdx);
            pushBoxPrism(fmx - ftx * (balLen * 0.42) + fnx * (balD * 1.7), fmy - fty * (balLen * 0.42) + fny * (balD * 1.7), zSill, ftx, fty, 0.16, 0.08, 2.95, trimPos, trimIdx);
            pushBoxPrism(fmx + ftx * (balLen * 0.42) + fnx * (balD * 1.7), fmy + fty * (balLen * 0.42) + fny * (balD * 1.7), zSill, ftx, fty, 0.16, 0.08, 2.95, trimPos, trimIdx);
          }
        }

        const zStreet = sampleElev(pe.roadHit.x, pe.roadHit.y);
        if (pe.isPrimary && zSill - zStreet > 0.35 && clearanceToRoad > 1.6) {
          pushBoxPrism(fmx + fnx * 0.42, fmy + fny * 0.42, zSill - 0.28, ftx, fty, 1.35, 0.38, 0.28, trimPos, trimIdx);
          pushBoxPrism(fmx + fnx * 0.72, fmy + fny * 0.72, zSill - 0.50, ftx, fty, 1.35, 0.25, 0.24, trimPos, trimIdx);
        }
      }

      // Passeio contínuo de lote fechando o vão casa → rua/calçada sem invadir pista ou lote vizinho
      if (
        clearanceToRoad >= 0.22 &&
        clearanceToRoad <= 6.8 &&
        flen >= 1.6 &&
        !isRuinOrBrick &&
        !isInsidePracaJoaoDeBarro(fmx, fmy, 1.0) &&
        !isInsideCustomPublicLandmark(fmx, fmy, 0.4) &&
        !isPointInProtectedRefZone(fmx, fmy, 1.0)
      ) {
        const nSt = Math.max(1, Math.ceil(flen / 2.2));
        const maxD = Math.min(clearanceToRoad - 0.14, 6.2);
        const apronPts = new Array(nSt + 1);
        let dAcc = 0;
        for (let si = 0; si <= nSt; si++) {
          const t = si / nSt;
          const sx = fx0 + (fx1 - fx0) * t;
          const sy = fy0 + (fy1 - fy0) * t;
          if (si > 0) dAcc += Math.hypot((fx1 - fx0) / nSt, (fy1 - fy0) / nSt);
          const depth = computeFrontApronDepth(maxD, 0.35, (d) => {
            const px = sx + fnx * d;
            const py = sy + fny * d;
            return (
              !clampXY(px, py) ||
              isOnAnyRoadAsphalt(px, py, 0.08) ||
              isInsideAnyGeoportalRoad(px, py) ||
              isInsideCrossing(px, py) ||
              isInsideBuilding(px, py, 0.06) ||
              isInsidePracaJoaoDeBarro(px, py, 0.9) ||
              isPointInProtectedRefZone(px, py, 0.6) ||
              Math.hypot(px + 214.2, py - 195.8) < 5.2
            );
          }, 0.25);
          if (depth <= 0) {
            apronPts[si] = null;
            continue;
          }
          const ox = sx + fnx * depth;
          const oy = sy + fny * depth;
          const terrIn = sampleElev(sx, sy);
          const terrOut = sampleElev(ox, oy);
          const zRoadOut = sampleRoadElev(ox, oy) + 0.286;
          const reachedRoad = depth >= maxD - 0.45;
          const zIn = Math.max(terrIn + 0.05, Math.min(zSill + 0.02, zRoadOut + 0.42));
          const zOut = reachedRoad
            ? Math.max(terrOut + 0.06, zRoadOut)
            : Math.max(terrOut + 0.06, Math.min(zIn, zRoadOut + 0.10));
          apronPts[si] = { sx, sy, ox, oy, zIn, zOut, terrOut, depth, d: dAcc };
        }
        for (let si = 0; si < nSt; si++) {
          const a = apronPts[si];
          const b = apronPts[si + 1];
          if (!a || !b) continue;
          if (Math.abs(b.zIn - a.zIn) > 0.75 || Math.abs(b.zOut - a.zOut) > 0.75) continue;
          const segLen = Math.hypot(b.sx - a.sx, b.sy - a.sy);
          const omx = 0.5 * (a.ox + b.ox);
          const omy = 0.5 * (a.oy + b.oy);
          const qmx = 0.25 * (a.sx + a.ox + b.sx + b.ox);
          const qmy = 0.25 * (a.sy + a.oy + b.sy + b.oy);
          const crossA = (b.sx - a.sx) * (b.oy - a.sy) - (b.sy - a.sy) * (b.ox - a.sx);
          const crossB = (b.ox - a.sx) * (a.oy - a.sy) - (b.oy - a.sy) * (a.ox - a.sx);
          if (
            !isValidSidewalkApronQuad({
              segLen,
              dzIn: b.zIn - a.zIn,
              dzOut: b.zOut - a.zOut,
              dw: b.depth - a.depth,
              normDot: 1,
              outerDot: (b.ox - a.ox) * (b.sx - a.sx) + (b.oy - a.oy) * (b.sy - a.sy),
              crossA,
              crossB,
              maxSegLen: 3.2,
              maxDz: 0.75,
              maxDw: 2.2,
            }) ||
            isOnAnyRoadAsphalt(omx, omy, 0.04) ||
            isOnAnyRoadAsphalt(qmx, qmy, 0.04) ||
            isInsideAnyGeoportalRoad(omx, omy) ||
            isInsideAnyGeoportalRoad(qmx, qmy) ||
            isInsideCrossing(omx, omy) ||
            isInsideCrossing(qmx, qmy)
          ) continue;
          const ab = lotApronPos.length / 3;
          lotApronPos.push(
            a.sx, a.sy, a.zIn,
            a.ox, a.oy, a.zOut,
            b.sx, b.sy, b.zIn,
            b.ox, b.oy, b.zOut,
          );
          lotApronUv.push(
            a.d * 0.38, 0.0,
            a.d * 0.38, a.depth * 0.38,
            b.d * 0.38, 0.0,
            b.d * 0.38, b.depth * 0.38,
          );
          lotApronIdx.push(ab, ab + 1, ab + 2, ab + 1, ab + 3, ab + 2);
          const zSkA = Math.min(a.zOut - 0.18, a.terrOut - 0.35);
          const zSkB = Math.min(b.zOut - 0.18, b.terrOut - 0.35);
          if (a.zOut - a.terrOut > 0.16 || b.zOut - b.terrOut > 0.16) {
            const sb = lotApronPos.length / 3;
            lotApronPos.push(
              a.ox, a.oy, zSkA,
              b.ox, b.oy, zSkB,
              b.ox, b.oy, b.zOut,
              a.ox, a.oy, a.zOut,
            );
            lotApronUv.push(
              a.d * 0.38, 0.0,
              b.d * 0.38, 0.0,
              b.d * 0.38, 0.22,
              a.d * 0.38, 0.22,
            );
            lotApronIdx.push(sb, sb + 1, sb + 2, sb, sb + 2, sb + 3);
          }
        }
      }

      // Candidato a fachada real (comércios Google Places + residências vizinhas da Travessa Pardal & Rua Periquito)
      if (!localSvBuildingIds.has(bId) && !isRuinOrBrick && (areaApprox >= 16 || isPriorityNeighborhood)) {
        const dx = fmx - pe.roadHit.x;
        const dy = fmy - pe.roadHit.y;
        const distR = Math.hypot(dx, dy) || 1;
        const headingDeg = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
        const dotFacing = -(dx * fnx + dy * fny) / distR;
        svCandidates.push({
          ...wallMeta,
          roadLat: LAT0 + pe.roadHit.y / KY,
          roadLon: LON0 + pe.roadHit.x / KX,
          wallLat: LAT0 + fmy / KY,
          wallLon: LON0 + fmx / KX,
          headingDeg,
          dotFacing,
          wallLen: flen,
          status: 'pending',
        });
      }
    }

    // 4) Classificação real de cobertura via ortofoto 0,27 m/px (colonial, fibrocimento ondulado ou laje)
    const orthoInfo = analyzeFootprintFromOrtho(pts, ax, isRuinOrBrick, isOfficialCommercial, bHash, areaApprox);
    const roofType = styleProfile?.roofPreference === 'flat_slab' || styleProfile?.roofPreference === 'parapet_slab'
      ? 'slab'
      : styleProfile?.roofPreference === 'fibrocimento'
        ? 'fibrocimento'
        : orthoInfo.roofType;
    let defaultRoofHex = '#8f949c';
    const tmpC = new THREE.Color();

    if (roofType === 'colonial') {
      const tint = orthoInfo.tintRgb
        ? [
            Math.min(0.92, orthoInfo.tintRgb[0] * 1.1),
            Math.max(0.24, orthoInfo.tintRgb[1] * 0.92),
            Math.max(0.16, orthoInfo.tintRgb[2] * 0.85),
          ]
        : null;
      const resRoof = emitPitchedRoof(
        tilePos, tileUv, tileCol, tileIdx,
        pts, ax, zTop,
        0.38, 1.15, 2.25, 0.19,
        [0.76, 0.36, 0.23], [0.58, 0.26, 0.17],
        tint
      );
      colonialRoofMeta.push({ bId, cx: ax.cx, cy: ax.cy, startV: resRoof.startV, endV: resRoof.endV });
      defaultRoofHex = `#${tmpC.setRGB(resRoof.colRGB[0], resRoof.colRGB[1], resRoof.colRGB[2]).getHexString()}`;
      if (orthoInfo.tankXY && waterTanks.length < 480) {
        waterTanks.push({ x: orthoInfo.tankXY.x, y: orthoInfo.tankXY.y, z: zTop + 0.35 });
      }
      if (antennas.length < 240 && bHash % 3 === 0) {
        antennas.push({ x: resRoof.rA[0], y: resRoof.rA[1], z: resRoof.ridgeZ });
      }
    } else if (roofType === 'fibrocimento') {
      const tint = orthoInfo.tintRgb
        ? [
            THREE.MathUtils.clamp(orthoInfo.tintRgb[0], 0.38, 0.84),
            THREE.MathUtils.clamp(orthoInfo.tintRgb[1], 0.38, 0.84),
            THREE.MathUtils.clamp(orthoInfo.tintRgb[2], 0.38, 0.84),
          ]
        : null;
      const resRoof = emitPitchedRoof(
        fibroPos, fibroUv, fibroCol, fibroIdx,
        pts, ax, zTop,
        0.24, 0.42, 0.95, 0.085,
        [0.64, 0.66, 0.69], [0.52, 0.54, 0.57],
        tint
      );
      fibroRoofMeta.push({ bId, cx: ax.cx, cy: ax.cy, startV: resRoof.startV, endV: resRoof.endV });
      defaultRoofHex = `#${tmpC.setRGB(resRoof.colRGB[0], resRoof.colRGB[1], resRoof.colRGB[2]).getHexString()}`;
      if ((orthoInfo.tankXY || (areaApprox > 34 && bIdxCounter % 5 === 1)) && waterTanks.length < 480) {
        waterTanks.push({
          x: orthoInfo.tankXY ? orthoInfo.tankXY.x : ax.cx,
          y: orthoInfo.tankXY ? orthoInfo.tankXY.y : ax.cy,
          z: zTop + 0.25,
        });
      }
      if (antennas.length < 240 && bHash % 4 === 2) {
        antennas.push({ x: resRoof.rA[0], y: resRoof.rA[1], z: resRoof.ridgeZ });
      }
    } else {
      const startV = slabPos.length / 3;
      const vecPts = pts.map((p) => new THREE.Vector2(p[0], p[1]));
      const tris = THREE.ShapeUtils.triangulateShape(vecPts, []);
      const sBase = slabPos.length / 3;
      const sCol = orthoInfo.tintRgb
        ? [
            THREE.MathUtils.clamp(orthoInfo.tintRgb[0], 0.34, 0.86),
            THREE.MathUtils.clamp(orthoInfo.tintRgb[1], 0.34, 0.86),
            THREE.MathUtils.clamp(orthoInfo.tintRgb[2], 0.34, 0.86),
          ]
        : [0.56, 0.58, 0.61];
      for (const p of pts) {
        slabPos.push(p[0], p[1], zTop);
        slabCol.push(sCol[0], sCol[1], sCol[2]);
      }
      for (const [a, b, c] of tris) slabIdx.push(sBase + a, sBase + b, sBase + c);
      slabRoofMeta.push({ bId, cx: ax.cx, cy: ax.cy, startV, endV: slabPos.length / 3 });
      defaultRoofHex = `#${tmpC.setRGB(sCol[0], sCol[1], sCol[2]).getHexString()}`;

      for (let i = 0; i < pts.length; i++) {
        const [p0x, p0y] = pts[i];
        const [p1x, p1y] = pts[(i + 1) % pts.length];
        const pBase = parapetPos.length / 3;
        parapetPos.push(p0x, p0y, zTop, p1x, p1y, zTop, p1x, p1y, zTop + 0.45, p0x, p0y, zTop + 0.45);
        parapetIdx.push(pBase, pBase + 1, pBase + 2, pBase, pBase + 2, pBase + 3);
      }

      if ((orthoInfo.tankXY || (areaApprox > 28 && bIdxCounter % 4 === 1)) && waterTanks.length < 480) {
        waterTanks.push({
          x: orthoInfo.tankXY ? orthoInfo.tankXY.x : ax.cx,
          y: orthoInfo.tankXY ? orthoInfo.tankXY.y : ax.cy,
          z: zTop,
        });
      }
      if (antennas.length < 240 && bHash % 4 === 2 && pts.length) {
        antennas.push({ x: pts[0][0], y: pts[0][1], z: zTop + 0.45 });
      }
    }

    const bSlices = [];
    if (foundPos.length / 3 > startFoundV) bSlices.push({ meshKey: 'found', startV: startFoundV, endV: foundPos.length / 3 });
    if (wallPos.length / 3 > startWallV) bSlices.push({ meshKey: 'wall', startV: startWallV, endV: wallPos.length / 3 });
    if (fencePos.length / 3 > startFenceV) bSlices.push({ meshKey: 'fence', startV: startFenceV, endV: fencePos.length / 3 });
    if (trimPos.length / 3 > startTrimV) bSlices.push({ meshKey: 'trim', startV: startTrimV, endV: trimPos.length / 3 });
    if (metalPos.length / 3 > startMetalV) bSlices.push({ meshKey: 'metal', startV: startMetalV, endV: metalPos.length / 3 });
    if (tilePos.length / 3 > startTileV) bSlices.push({ meshKey: 'tile', startV: startTileV, endV: tilePos.length / 3 });
    if (fibroPos.length / 3 > startFibroV) bSlices.push({ meshKey: 'fibro', startV: startFibroV, endV: fibroPos.length / 3 });
    if (slabPos.length / 3 > startSlabV) bSlices.push({ meshKey: 'slab', startV: startSlabV, endV: slabPos.length / 3 });
    if (parapetPos.length / 3 > startParapetV) bSlices.push({ meshKey: 'parapet', startV: startParapetV, endV: parapetPos.length / 3 });

    buildingRegistry.set(bId, {
      bId,
      pts,
      ax,
      zFound,
      zSill,
      defaultH: wallH,
      defaultBay: colBay,
      defaultIsColonial: roofType === 'colonial',
      defaultRoofType: roofType,
      defaultRoofHex,
      defaultHasFence: emittedFence,
      streetName: primaryFrontWall?.streetName || nearRoad?.streetName || 'Pedreira',
      areaM2: bEntry.areaM2 || areaApprox,
      isGeoportal: Boolean(bEntry.isGeoportal),
      frontWall: primaryFrontWall,
      slices: bSlices,
    });
    pickEntries.push({
      bId,
      cx: ax.cx,
      cy: ax.cy,
      zSill,
      h: wallH,
      lenU: Math.max(2.2, ax.lenU),
      lenV: Math.max(2.2, ax.lenV),
      yaw: Math.atan2(ax.uy, ax.ux),
    });

    bIdxCounter++;
  }

  buildTravessaPardalShowcase({
    group,
    furnitureGroup,
    sampleElev: sampleRoadElev,
    renderer,
    allFrontWalls,
    buildingRegistry,
    pickEntries,
    entryByBid: customTvPardalEntries,
  });

  buildExpansaoBrPeriquito({
    group,
    sampleElev: sampleRoadElev,
    renderer,
    allFrontWalls,
    buildingRegistry,
    pickEntries,
    entryByBid: customExpansaoEntries,
  });

  onProgress?.('Detalhando Rua Haiti e marcos públicos...', 82);
  await yieldUi();
  buildRuaHaitiShowcase({
    group,
    sampleElev: sampleRoadElev,
    allFrontWalls,
    buildingRegistry,
    pickEntries,
    entryByBid: customRuaHaitiEntries,
  });

  onProgress?.('Detalhando Rua Periquito, Praça João de Barro e Rua Tucano...', 84);
  await yieldUi();
  buildRuaPeriquitoShowcase({
    group,
    sampleElev: sampleRoadElev,
    allFrontWalls,
    buildingRegistry,
    pickEntries,
    entryByBid: customRuaPeriquitoEntries,
  });
  buildPracaTucanoShowcase({
    group,
    sampleElev: sampleRoadElev,
    allFrontWalls,
    buildingRegistry,
    pickEntries,
    entryByBid: customPracaTucanoEntries,
  });

  const wallMat = new THREE.MeshStandardMaterial({
    map: facadeAtlas.map,
    normalMap: facadeAtlas.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: facadeAtlas.roughnessMap,
    emissiveMap: facadeAtlas.emissiveMap,
    emissive: new THREE.Color(0xffb85c),
    emissiveIntensity: 0.0,
    roughness: 0.86,
  });
  let wallMesh = null;
  let foundMesh = null;
  let fenceMesh = null;
  let trimMesh = null;
  let metalMesh = null;
  let tileMesh = null;
  let fibroMesh = null;
  let slabMesh = null;
  let parapetMesh = null;

  if (wallPos.length) {
    wallMesh = new THREE.Mesh(buildGeometryFromBuffers(wallPos, wallUv, null, wallIdx), wallMat);
    wallMesh.name = 'predios_paredes';
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    group.add(wallMesh);
  }
  if (foundPos.length) {
    foundMesh = new THREE.Mesh(
      buildGeometryFromBuffers(foundPos, foundUv, null, foundIdx),
      new THREE.MeshStandardMaterial({
        map: foundationMaps.map,
        normalMap: foundationMaps.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.94,
      })
    );
    foundMesh.name = 'predios_fundacoes';
    foundMesh.receiveShadow = true;
    group.add(foundMesh);
  }
  if (fencePos.length) {
    fenceMesh = new THREE.Mesh(
      buildGeometryFromBuffers(fencePos, fenceUv, null, fenceIdx),
      new THREE.MeshStandardMaterial({
        map: wallFenceMaps.map,
        normalMap: wallFenceMaps.normalMap,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 0.90,
        side: THREE.DoubleSide,
      })
    );
    fenceMesh.name = 'predios_muros';
    fenceMesh.castShadow = true;
    group.add(fenceMesh);
  }
  if (trimPos.length) {
    trimMesh = new THREE.Mesh(
      buildGeometryFromBuffers(trimPos, null, null, trimIdx),
      new THREE.MeshStandardMaterial({ color: 0xd6cfc4, roughness: 0.86 })
    );
    trimMesh.name = 'predios_relevo_molduras';
    trimMesh.castShadow = true;
    group.add(trimMesh);
  }
  if (lotApronPos.length) {
    const lotApronMesh = new THREE.Mesh(
      buildGeometryFromBuffers(lotApronPos, lotApronUv, null, lotApronIdx),
      new THREE.MeshStandardMaterial({
        map: sidewalkMaps.map,
        normalMap: sidewalkMaps.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        color: 0xd8d3ca,
        roughness: 0.92,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        side: THREE.DoubleSide,
      })
    );
    lotApronMesh.name = 'predios_calcada_lote';
    lotApronMesh.receiveShadow = true;
    group.add(lotApronMesh);
  }
  if (metalPos.length) {
    metalMesh = new THREE.Mesh(
      buildGeometryFromBuffers(metalPos, null, null, metalIdx),
      new THREE.MeshStandardMaterial({ color: 0x2c3542, metalness: 0.45, roughness: 0.5 })
    );
    metalMesh.name = 'predios_relevo_serralheria';
    group.add(metalMesh);
  }

  let tileGeo = null;
  if (tilePos.length) {
    tileGeo = buildGeometryFromBuffers(tilePos, tileUv, tileCol, tileIdx);
    tileMesh = new THREE.Mesh(
      tileGeo,
      new THREE.MeshStandardMaterial({
        map: roofMaps.map,
        normalMap: roofMaps.normalMap,
        normalScale: new THREE.Vector2(1.05, 1.05),
        vertexColors: true,
        roughness: 0.74,
        side: THREE.DoubleSide,
      })
    );
    tileMesh.name = 'predios_telhados_colonial';
    tileMesh.castShadow = true;
    tileMesh.receiveShadow = true;
    group.add(tileMesh);
  }

  let fibroGeo = null;
  if (fibroPos.length) {
    fibroGeo = buildGeometryFromBuffers(fibroPos, fibroUv, fibroCol, fibroIdx);
    fibroMesh = new THREE.Mesh(
      fibroGeo,
      new THREE.MeshStandardMaterial({
        map: fibroMaps.map,
        normalMap: fibroMaps.normalMap,
        normalScale: new THREE.Vector2(1.05, 1.05),
        vertexColors: true,
        roughness: 0.80,
        side: THREE.DoubleSide,
      })
    );
    fibroMesh.name = 'predios_telhados_fibrocimento';
    fibroMesh.castShadow = true;
    fibroMesh.receiveShadow = true;
    group.add(fibroMesh);
  }

  let slabGeo = null;
  if (slabPos.length) {
    slabGeo = buildGeometryFromBuffers(slabPos, null, slabCol, slabIdx);
    slabMesh = new THREE.Mesh(
      slabGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
    );
    slabMesh.name = 'predios_telhados_laje';
    slabMesh.receiveShadow = true;
    group.add(slabMesh);
  }
  if (parapetPos.length) {
    parapetMesh = new THREE.Mesh(
      buildGeometryFromBuffers(parapetPos, null, null, parapetIdx),
      new THREE.MeshStandardMaterial({ color: 0xc8c4ba, roughness: 0.88, side: THREE.DoubleSide })
    );
    parapetMesh.name = 'predios_platibandas';
    group.add(parapetMesh);
  }

  // Malha invisível (layer 2) para seleção e edição visual direta de qualquer casa em 3D
  let buildingPickMesh = null;
  if (pickEntries.length) {
    buildingPickMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
      pickEntries.length
    );
    buildingPickMesh.name = 'predios_selecao_hitbox';
    buildingPickMesh.layers.set(2);
    buildingPickMesh.frustumCulled = false;
    buildingPickMesh.userData.buildingIds = pickEntries.map((p) => p.bId);
    const dp = new THREE.Object3D();
    pickEntries.forEach((pe, i) => {
      const boxH = pe.h + 1.6;
      dp.position.set(pe.cx, pe.cy, pe.zSill + boxH * 0.5);
      dp.rotation.set(0, 0, pe.yaw);
      dp.scale.set(pe.lenU, pe.lenV, boxH);
      dp.updateMatrix();
      buildingPickMesh.setMatrixAt(i, dp.matrix);
    });
    buildingPickMesh.instanceMatrix.needsUpdate = true;
    group.add(buildingPickMesh);
  }

  // 4 Marcos Públicos Fiéis (Igreja Quadrangular, CEI Irmã Maria Clara I, CRAS III Pedreira, Centro Comunitário)
  const publicLandmarksGroup = buildCustomPublicLandmarks(sampleElev, { courtLevels });
  group.add(publicLandmarksGroup);

  const buildingEditor = createBuildingEditor({
    group,
    renderer,
    sampleElev,
    buildingRegistry,
    batchMeshes: {
      wall: wallMesh,
      wallMat,
      found: foundMesh,
      fence: fenceMesh,
      trim: trimMesh,
      metal: metalMesh,
      tile: tileMesh,
      fibro: fibroMesh,
      slab: slabMesh,
      parapet: parapetMesh,
    },
    facadeMaps: facadeAtlas,
    roofMaps,
    fibroMaps,
    foundationMaps,
    wallFenceMaps,
  });

  if (waterTanks.length) {
    const tankBaseGeo = new THREE.BoxGeometry(1.12, 1.12, 0.30);
    const tankBaseInst = new THREE.InstancedMesh(
      tankBaseGeo,
      new THREE.MeshStandardMaterial({ color: 0xb6b0a6, roughness: 0.92 }),
      waterTanks.length
    );
    tankBaseInst.name = 'predios_bases_caixas';

    const tankGeo = new THREE.CylinderGeometry(0.62, 0.56, 0.95, 10);
    tankGeo.rotateX(Math.PI / 2);
    const tankInst = new THREE.InstancedMesh(
      tankGeo,
      new THREE.MeshStandardMaterial({ color: 0x2979b0, roughness: 0.52 }),
      waterTanks.length
    );
    tankInst.name = 'predios_caixas_dagua';
    const dummy = new THREE.Object3D();
    waterTanks.forEach((wt, i) => {
      dummy.position.set(wt.x, wt.y, wt.z + 0.15);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      tankBaseInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(wt.x, wt.y, wt.z + 0.74);
      dummy.updateMatrix();
      tankInst.setMatrixAt(i, dummy.matrix);
    });
    tankBaseInst.instanceMatrix.needsUpdate = true;
    tankInst.instanceMatrix.needsUpdate = true;
    tankBaseInst.computeBoundingSphere();
    tankInst.computeBoundingSphere();
    group.add(tankBaseInst, tankInst);
  }
  if (antennas.length) {
    const antGeo = new THREE.CylinderGeometry(0.02, 0.035, 1.55, 5);
    antGeo.rotateX(Math.PI / 2);
    const antInst = new THREE.InstancedMesh(
      antGeo,
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.4 }),
      antennas.length
    );
    antInst.name = 'predios_antenas';
    const da = new THREE.Object3D();
    antennas.forEach((at, i) => {
      da.position.set(at.x, at.y, at.z + 0.72);
      da.updateMatrix();
      antInst.setMatrixAt(i, da.matrix);
    });
    antInst.instanceMatrix.needsUpdate = true;
    antInst.computeBoundingSphere();
    group.add(antInst);
  }

  // Atualizar coloração real de telhados, fibrocimentos e lajes pela ortofoto (inclusive troca de ano Wayback)
  function applyOrthoRoofRealism(targetOrthoCanvas) {
    if (!targetOrthoCanvas || (!tileGeo && !fibroGeo && !slabGeo)) return;
    const pre = targetOrthoCanvas === terrain?.orthoCanvas ? terrain?.getOrthoSamplePixels?.() : null;
    let res;
    let imgData;
    if (pre?.data && pre?.res) {
      res = pre.res;
      imgData = pre.data;
    } else {
      res = Math.min(1024, targetOrthoCanvas.width || 1024);
      const tmp = document.createElement('canvas');
      tmp.width = res;
      tmp.height = res;
      const ctx = tmp.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(targetOrthoCanvas, 0, 0, res, res);
      imgData = ctx.getImageData(0, 0, res, res).data;
    }
    const offsets = [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]];
    const tmpRoofCol = new THREE.Color();

    const sampleFootprintRgb = (cx, cy) => {
      let sr = 0, sg = 0, sb = 0, cnt = 0;
      for (const [ox, oy] of offsets) {
        const px = Math.max(0, Math.min(res - 1, Math.round(((cx + ox - MIN_C) / SPAN_C) * res)));
        const py = Math.max(0, Math.min(res - 1, Math.round(((MAX_C - (cy + oy)) / SPAN_C) * res)));
        const idx = (py * res + px) * 4;
        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];
        if (r + g + b < 75) continue;
        if (2 * g - r - b > 36) continue;
        sr += r; sg += g; sb += b; cnt++;
      }
      if (!cnt) return null;
      return [sr / (cnt * 255), sg / (cnt * 255), sb / (cnt * 255)];
    };

    if (tileGeo) {
      const colAttr = tileGeo.attributes.color;
      for (const m of colonialRoofMeta) {
        const rgb = sampleFootprintRgb(m.cx, m.cy);
        if (!rgb) continue;
        let [r, g, b] = rgb;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        if (r > b + 0.08 && r >= g * 0.96) {
          r = Math.min(0.92, r * 1.12);
          g = Math.max(0.24, g * 0.92);
          b = Math.max(0.16, b * 0.85);
        } else if (maxC - minC < 0.08) {
          const lum = THREE.MathUtils.clamp((r + g + b) / 3, 0.42, 0.80);
          r = lum * 1.02; g = lum; b = lum * 0.98;
        }
        for (let v = m.startV; v < m.endV; v++) colAttr.setXYZ(v, r, g, b);
        const reg = m.bId && buildingRegistry.get(m.bId);
        if (reg) reg.defaultRoofHex = `#${tmpRoofCol.setRGB(r, g, b).getHexString()}`;
      }
      colAttr.needsUpdate = true;
    }

    if (fibroGeo) {
      const colAttr = fibroGeo.attributes.color;
      for (const m of fibroRoofMeta) {
        const rgb = sampleFootprintRgb(m.cx, m.cy);
        if (!rgb) continue;
        const r = THREE.MathUtils.clamp(rgb[0], 0.36, 0.84);
        const g = THREE.MathUtils.clamp(rgb[1], 0.36, 0.84);
        const b = THREE.MathUtils.clamp(rgb[2], 0.36, 0.84);
        for (let v = m.startV; v < m.endV; v++) colAttr.setXYZ(v, r, g, b);
        const reg = m.bId && buildingRegistry.get(m.bId);
        if (reg) reg.defaultRoofHex = `#${tmpRoofCol.setRGB(r, g, b).getHexString()}`;
      }
      colAttr.needsUpdate = true;
    }

    if (slabGeo) {
      const colAttr = slabGeo.attributes.color;
      for (const m of slabRoofMeta) {
        const rgb = sampleFootprintRgb(m.cx, m.cy);
        if (!rgb) continue;
        const r = THREE.MathUtils.clamp(rgb[0], 0.34, 0.86);
        const g = THREE.MathUtils.clamp(rgb[1], 0.34, 0.86);
        const b = THREE.MathUtils.clamp(rgb[2], 0.34, 0.86);
        for (let v = m.startV; v < m.endV; v++) colAttr.setXYZ(v, r, g, b);
        const reg = m.bId && buildingRegistry.get(m.bId);
        if (reg) reg.defaultRoofHex = `#${tmpRoofCol.setRGB(r, g, b).getHexString()}`;
      }
      colAttr.needsUpdate = true;
    }
  }

  // ── 5. 11 Fachadas Locais + Streaming Google Street View ───────────────────
  const svGroup = new THREE.Group();
  svGroup.name = 'fachadas_streetview';
  const texLoader = new THREE.TextureLoader();
  const svTeleports = [];

  for (const f of fachadasList || []) {
    if (!f.aresta_local_m || f.aresta_local_m.length < 2) continue;
    const [ax, ay] = f.aresta_local_m[0];
    const [bx, by] = f.aresta_local_m[1];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len;
    let ny = dx / len;
    let dotSum = 0;
    for (const p of f.panos || []) {
      const [px, py] = lonLatToLocal(p.lon, p.lat);
      dotSum += nx * (px - ax) + ny * (py - ay);
    }
    if (dotSum < 0) {
      nx = -nx;
      ny = -ny;
    }
    const recuo = 0.08;
    const za = sampleElev(ax, ay);
    const zb = sampleElev(bx, by);
    const ha = Number(f.altura_no_a_m || f.altura_m || 3.0);
    const hb = Number(f.altura_no_b_m || f.altura_m || 3.0);
    const banda = Math.max(0.5, Number(f.banda_textura_m || Math.max(ha, hb)));
    const vTopA = Math.min(1.0, ha / banda);
    const vTopB = Math.min(1.0, hb / banda);

    const verts = new Float32Array([
      ax + nx * recuo, ay + ny * recuo, za - 0.15,
      bx + nx * recuo, by + ny * recuo, zb - 0.15,
      ax + nx * recuo, ay + ny * recuo, za + ha,
      bx + nx * recuo, by + ny * recuo, zb + hb,
    ]);
    const uvs = new Float32Array([0, 0, 1, 0, 0, vTopA, 1, vTopB]);
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    fGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    fGeo.setIndex([0, 1, 2, 1, 3, 2]);
    fGeo.computeVertexNormals();

    const tex = texLoader.load(f.textura);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const fMesh = new THREE.Mesh(
      fGeo,
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.85,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -3,
      })
    );
    fMesh.name = `fachada_${f.building_id.slice(0, 8)}`;
    svGroup.add(fMesh);

    const mx = 0.5 * (ax + bx);
    const my = 0.5 * (ay + by);
    svTeleports.push({
      nome: `${fixStreetName(f.rua)} · Fachada SV (${f.nivel})`,
      x: mx + nx * 6.5,
      z: -(my + ny * 6.5),
      lookX: mx,
      lookZ: -my,
    });
  }
  group.add(svGroup);

  // ── 5A. Banco Histórico de Fotos por Casa (Diferentes Anos & Fontes) ────────
  const PHOTO_ARCHIVE_KEY = 'pedreira3d_house_photo_archive_v1';
  const loadSavedPhotoArchive = () => {
    try {
      const raw = localStorage.getItem(PHOTO_ARCHIVE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  };
  const savedPhotoArchive = loadSavedPhotoArchive();
  const persistSavedPhotoArchive = () => {
    try {
      localStorage.setItem(PHOTO_ARCHIVE_KEY, JSON.stringify(savedPhotoArchive));
    } catch {
      // ignora se cota do navegador estiver cheia
    }
  };

  const housePhotoBank = new Map(); // bId -> Array<{ id, url, year, dateLabel, source, panoId, heading, note, isUserSaved }>
  const parsePhotoYear = (rawDate) => {
    const m = String(rawDate || '').match(/(19|20)\d{2}/);
    return m ? m[0] : 'Atual';
  };
  const registerHousePhoto = (bId, entry) => {
    if (!bId || !entry?.url) return null;
    let list = housePhotoBank.get(bId);
    if (!list) {
      list = [];
      housePhotoBank.set(bId, list);
    }
    const year = parsePhotoYear(entry.year || entry.dateLabel);
    const keyPano = entry.panoId ? `${entry.panoId}|${entry.heading ?? ''}` : '';
    const existing = list.find(
      (item) => item.url === entry.url || (keyPano && item.panoId && `${item.panoId}|${item.heading ?? ''}` === keyPano)
    );
    if (existing) {
      if (entry.dateLabel && !existing.dateLabel) existing.dateLabel = entry.dateLabel;
      if (year !== 'Atual' && existing.year === 'Atual') existing.year = year;
      return existing;
    }
    const record = {
      id: entry.id || `ph_${bId.slice(0, 8)}_${list.length}_${Math.random().toString(36).slice(2, 6)}`,
      url: entry.url,
      fullUrl: entry.fullUrl || entry.url,
      year,
      dateLabel: entry.dateLabel || year,
      source: entry.source || 'Street View',
      panoId: entry.panoId || '',
      heading: Number.isFinite(Number(entry.heading)) ? Number(entry.heading) : null,
      note: entry.note || '',
      isUserSaved: Boolean(entry.isUserSaved),
    };
    list.push(record);
    list.sort((a, b) => String(b.dateLabel || b.year).localeCompare(String(a.dateLabel || a.year)));
    return record;
  };

  // Restaurar fotos históricas salvas pelo usuário
  for (const [bId, entries] of Object.entries(savedPhotoArchive)) {
    if (!Array.isArray(entries)) continue;
    for (const ent of entries) {
      registerHousePhoto(bId, { ...ent, isUserSaved: true });
    }
  }

  // Vincular todas as vistas multi-ângulo e datas das fachadas locais SV
  for (const f of fachadasList || []) {
    const mx = f.aresta_local_m?.length >= 2 ? 0.5 * (f.aresta_local_m[0][0] + f.aresta_local_m[1][0]) : null;
    const my = f.aresta_local_m?.length >= 2 ? 0.5 * (f.aresta_local_m[0][1] + f.aresta_local_m[1][1]) : null;
    let targetBid = buildingRegistry.has(f.building_id) ? f.building_id : null;
    if (!targetBid && mx != null && my != null) {
      let bestD = 24;
      for (const [id, reg] of buildingRegistry.entries()) {
        const d = Math.hypot(reg.ax.cx - mx, reg.ax.cy - my);
        if (d < bestD) { bestD = d; targetBid = id; }
      }
    }
    if (!targetBid) continue;
    const capDate = f.captureDate || f.panos?.[0]?.date || '2025-08';
    registerHousePhoto(targetBid, {
      url: f.textura,
      dateLabel: capDate,
      source: 'Street View · Fachada Recortada',
      panoId: f.panos?.[0]?.pano_id || '',
    });
    for (const v of f.vistas || []) {
      registerHousePhoto(targetBid, {
        url: v.url,
        dateLabel: v.date || capDate,
        source: v.isRectified ? 'Street View · Retificada' : `Street View · Rua (${v.heading}°)`,
        panoId: v.panoId || '',
        heading: v.heading,
      });
    }
  }

  // Vincular 3 capturas 2025-08 da Casa de Referência (Travessa Pardal, 39)
  const refHouseBankEntries = [
    {
      url: 'referencias_satelite/casa_referencia_travessa_pardal/streetview_FBQRZM962dJDulUsIC3pPg_yaw106.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Travessa Pardal, 39',
      panoId: 'FBQRZM962dJDulUsIC3pPg',
      heading: 106,
    },
    {
      url: 'referencias_satelite/casa_referencia_travessa_pardal/streetview_X45NYXK4HKMxhsR8QpeB2w_yaw114.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Esquina Rua Periquito',
      panoId: 'X45NYXK4HKMxhsR8QpeB2w',
      heading: 114,
    },
    {
      url: 'referencias_satelite/casa_referencia_travessa_pardal/streetview_dSGQyJrg-70LLrDJjC-dQA_yaw74.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Rua Periquito, 146',
      panoId: 'dSGQyJrg-70LLrDJjC-dQA',
      heading: 74,
    },
  ];
  for (const rEnt of refHouseBankEntries) registerHousePhoto(REF_HOUSE_ID, rEnt);

  // Registrar banco multi-ano / multi-ângulo (2012–2025) de todas as casas da Travessa Pardal e Expansão BR / Periquito
  for (const [tvBid, tvList] of Object.entries(TV_PARDAL_PHOTO_SETS)) {
    for (const ent of tvList) registerHousePhoto(tvBid, ent);
  }
  for (const [expBid, expList] of Object.entries(EXPANSAO_PHOTO_SETS)) {
    for (const ent of expList) registerHousePhoto(expBid, ent);
  }

  const getBuildingPhotos = (bId) => (bId && housePhotoBank.get(bId) ? [...housePhotoBank.get(bId)] : []);
  const addBuildingHistoricalPhoto = (bId, entry) => {
    const rec = registerHousePhoto(bId, entry);
    if (!rec) return null;
    if (entry.persist !== false) {
      if (!Array.isArray(savedPhotoArchive[bId])) savedPhotoArchive[bId] = [];
      if (!savedPhotoArchive[bId].some((x) => x.url === rec.url && x.dateLabel === rec.dateLabel)) {
        savedPhotoArchive[bId].push({
          id: rec.id,
          url: rec.url,
          year: rec.year,
          dateLabel: rec.dateLabel,
          source: rec.source,
          panoId: rec.panoId,
          heading: rec.heading,
          note: rec.note,
        });
        persistSavedPhotoArchive();
      }
    }
    return rec;
  };
  const removeBuildingHistoricalPhoto = (bId, photoId) => {
    const list = housePhotoBank.get(bId);
    if (list) {
      housePhotoBank.set(bId, list.filter((p) => p.id !== photoId));
    }
    if (Array.isArray(savedPhotoArchive[bId])) {
      savedPhotoArchive[bId] = savedPhotoArchive[bId].filter((p) => p.id !== photoId);
      if (!savedPhotoArchive[bId].length) delete savedPhotoArchive[bId];
      persistSavedPhotoArchive();
    }
  };

  // ── 5B. Unificação de Estabelecimentos e Fotos Reais (Places, OSM, SV, Mapillary) ──
  const normalizeNameKey = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  function findNearestFrontWall(px, py, maxDist = 48, usedWallIds = null) {
    let bestWall = null;
    let bestD = maxDist;
    for (const w of allFrontWalls) {
      if (w.isCustom3D) continue;
      if (usedWallIds && usedWallIds.has(w.id)) continue;
      const d = Math.hypot(w.midX - px, w.midY - py);
      if (d < bestD) {
        bestD = d;
        bestWall = w;
      }
    }
    return bestWall;
  }

  function applyImageToFrontWall(c, img, prefix = 'custom') {
    if (!c || !img) return false;
    const meshKey = c.wallKey || c.id;
    const meshName = `fachada_${prefix}_${meshKey}`;
    const oldMesh = svGroup.getObjectByName(meshName);
    if (oldMesh) {
      svGroup.remove(oldMesh);
      oldMesh.geometry?.dispose();
      oldMesh.material?.map?.dispose();
      oldMesh.material?.dispose();
    }
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;

    const baseZ = Number.isFinite(c.zSill) ? c.zSill : Math.max(c.za, c.zb);
    const recuo = 0.068;
    const verts = new Float32Array([
      c.a[0] + c.nx * recuo, c.a[1] + c.ny * recuo, baseZ - 0.12,
      c.b[0] + c.nx * recuo, c.b[1] + c.ny * recuo, baseZ - 0.12,
      c.a[0] + c.nx * recuo, c.a[1] + c.ny * recuo, baseZ + c.h,
      c.b[0] + c.nx * recuo, c.b[1] + c.ny * recuo, baseZ + c.h,
    ]);
    const uvs = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    const crossZDot = (c.b[1] - c.a[1]) * c.nx - (c.b[0] - c.a[0]) * c.ny;
    geo.setIndex(crossZDot >= 0 ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3]);
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.85,
        side: THREE.FrontSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      })
    );
    mesh.name = meshName;
    svGroup.add(mesh);
    svGroup.visible = true;
    return true;
  }

  const unifiedPlaces = [];
  const placeLocations = [];
  const placeFacadeQueue = [];
  const usedCandidateIds = new Set();
  const usedWallSignIds = new Set();

  const findExistingPlaceNear = (px, py, normName, radiusM = 34) => {
    for (const up of unifiedPlaces) {
      const d = Math.hypot(up.localX - px, up.localY - py);
      if (d <= radiusM && (up.normName === normName || up.normName.includes(normName) || normName.includes(up.normName))) {
        return up;
      }
      if (d <= 14) return up;
    }
    return null;
  };

  // 5B-1. Google Places (New) com múltiplas fotos reais (reancorando igreja/posto às feições oficiais 1:1000)
  for (const p of placesData?.places || []) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon) || !p.name) continue;
    let [px, py] = lonLatToLocal(p.lon, p.lat);
    if (!clampXY(px, py)) continue;

    const pNorm = normalizeNameKey(p.name);
    let forcedWall = null;
    const instMatch = officialInstitutionalAnchors.find((a) => {
      if (a.kind === 'relig' && pNorm.includes('gracas') && a.oid === 122) return true;
      if (a.kind === 'relig' && pNorm.includes('evangelho') && pNorm.includes('quadrangular') && a.oid === 121) return true;
      if (a.kind === 'saude' && pNorm.includes('psf') && a.oid === 57) return true;
      return false;
    });
    if (instMatch) {
      px = instMatch.cx;
      py = instMatch.cy;
      forcedWall = allFrontWalls.find((w) => w.buildingId === instMatch.bId && !w.isCorner) || null;
    }

    let bestCand = null;
    let bestD = 48;
    for (const c of svCandidates) {
      if (usedCandidateIds.has(c.id)) continue;
      const d = Math.hypot(c.midX - px, c.midY - py);
      if (d < bestD) {
        bestD = d;
        bestCand = c;
      }
    }
    const wall = forcedWall || findNearestFrontWall(px, py, 48, usedWallSignIds) || findNearestFrontWall(px, py, 48, null);
    if (wall) usedWallSignIds.add(wall.id);

    const spawnX = wall ? wall.midX + wall.nx * 7.5 : bestCand ? bestCand.midX + bestCand.nx * 7.5 : px;
    const spawnY = wall ? wall.midY + wall.ny * 7.5 : bestCand ? bestCand.midY + bestCand.ny * 7.5 : py;
    const lookX = wall ? wall.midX : bestCand ? bestCand.midX : px;
    const lookZ = wall ? -wall.midY : bestCand ? -bestCand.midY : -py;

    const rawPhotos = Array.isArray(p.photos) && p.photos.length
      ? p.photos
      : p.photoName
        ? [{ photoName: p.photoName, authorAttributions: p.authorAttributions || [] }]
        : [];
    const photos = rawPhotos
      .filter((ph) => ph?.photoName || ph?.name)
      .slice(0, 4)
      .map((ph) => ({
        url: `/api/place-photo?name=${encodeURIComponent(ph.photoName || ph.name)}&w=640`,
        source: 'Google Places',
        authorAttributions: ph.authorAttributions || p.authorAttributions || [],
      }));

    if (placesData?.enabled && !initialQuotaExceeded && photos.length < 2) {
      const svLat = wall ? LAT0 + wall.midY / KY : p.lat;
      const svLon = wall ? LON0 + wall.midX / KX : p.lon;
      const svHead = bestCand ? Math.round(bestCand.headingDeg) : 0;
      photos.push({
        url: `/api/streetview-facade?lat=${svLat.toFixed(6)}&lon=${svLon.toFixed(6)}&heading=${svHead}`,
        source: 'Google Street View',
        authorAttributions: [{ displayName: 'Google Street View', uri: p.googleMapsUri || '' }],
      });
    }

    // Anexar capturas ao Banco de Fotos da Casa associada
    if (wall?.buildingId) {
      for (const ph of photos) {
        registerHousePhoto(wall.buildingId, {
          url: ph.url,
          dateLabel: ph.source.includes('Street View') ? 'Street View' : 'Atual',
          source: `${p.name} · ${ph.source}`,
        });
      }
    }

    const placeEntry = {
      id: `gp_${p.id || unifiedPlaces.length}`,
      name: p.name,
      normName: normalizeNameKey(p.name),
      category: p.type || 'Estabelecimento',
      address: p.address || (wall ? `${wall.streetName} · Pedreira` : 'Pedreira, Itabira - MG'),
      googleMapsUri: p.googleMapsUri || '',
      source: 'google_places',
      sourceLabel: 'Google Places',
      lat: p.lat,
      lon: p.lon,
      localX: px,
      localY: py,
      x: spawnX,
      z: -spawnY,
      lookX,
      lookZ,
      wall,
      photos,
    };
    unifiedPlaces.push(placeEntry);

    placeLocations.push({
      nome: p.type ? `${p.name} (${p.type})` : p.name,
      x: spawnX,
      z: -spawnY,
      lookX: wall ? wall.midX : bestCand ? bestCand.midX : undefined,
      lookZ: wall ? -wall.midY : bestCand ? -bestCand.midY : undefined,
    });

    if (bestCand && (p.photoName || placesData?.enabled)) {
      usedCandidateIds.add(bestCand.id);
      bestCand.place = p;
      bestCand.status = 'pending_place';
      placeFacadeQueue.push(bestCand);
    }
  }
  placeLocations.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  // 5B-2. Pontos OpenStreetMap (/api/osm-pois) + Escolas + Esportes + Fachadas SV locais
  const resolveWikimediaUrl = (raw) => {
    const val = String(raw || '').trim();
    if (!val) return '';
    if (/^https?:\/\//i.test(val)) return val;
    if (/^(File|Image):/i.test(val) || /\.(jpe?g|png|webp)$/i.test(val)) {
      const clean = val.replace(/^(File|Image):/i, '').trim();
      return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(clean)}?width=640`;
    }
    return '';
  };

  for (const poi of osmPoisData?.pois || []) {
    if (!Number.isFinite(poi.lat) || !Number.isFinite(poi.lon) || !poi.name) continue;
    const [px, py] = lonLatToLocal(poi.lon, poi.lat);
    if (!clampXY(px, py)) continue;
    const norm = normalizeNameKey(poi.name);
    if (!norm) continue;
    const wikiUrl = resolveWikimediaUrl(poi.wikimedia);
    const dup = findExistingPlaceNear(px, py, norm, 38);
    if (dup) {
      if (!dup.phone && poi.phone) dup.phone = poi.phone;
      if (!dup.openingHours && poi.openingHours) dup.openingHours = poi.openingHours;
      if (wikiUrl && dup.photos.length < 4 && !dup.photos.some((ph) => ph.url === wikiUrl)) {
        dup.photos.push({
          url: wikiUrl,
          source: 'Wikimedia / OSM',
          authorAttributions: [{ displayName: 'Wikimedia Commons / OpenStreetMap', uri: '' }],
        });
      }
      continue;
    }
    const wall = findNearestFrontWall(px, py, 46, null);
    const spawnX = wall ? wall.midX + wall.nx * 7.5 : px;
    const spawnY = wall ? wall.midY + wall.ny * 7.5 : py;
    const osmPhotos = wikiUrl
      ? [{
          url: wikiUrl,
          source: 'Wikimedia / OSM',
          authorAttributions: [{ displayName: 'Wikimedia Commons / OpenStreetMap', uri: '' }],
        }]
      : [];
    unifiedPlaces.push({
      id: `osm_${poi.id || unifiedPlaces.length}`,
      name: poi.name,
      normName: norm,
      category: poi.category || 'Comércio / Serviço',
      address: poi.address || (wall ? `${wall.streetName} · Pedreira` : 'Pedreira, Itabira - MG'),
      phone: poi.phone || '',
      website: poi.website || '',
      openingHours: poi.openingHours || '',
      source: 'osm',
      sourceLabel: 'OpenStreetMap',
      lat: poi.lat,
      lon: poi.lon,
      localX: px,
      localY: py,
      x: spawnX,
      z: -spawnY,
      lookX: wall ? wall.midX : px,
      lookZ: wall ? -wall.midY : -py,
      wall,
      photos: osmPhotos,
    });
  }

  for (const lbl of labelsJson?.labels || []) {
    if (!lbl?.nome || lbl.tipo === 'rua') continue;
    if (!clampXY(lbl.x, lbl.y)) continue;
    const norm = normalizeNameKey(lbl.nome);
    if (!norm || findExistingPlaceNear(lbl.x, lbl.y, norm, 45)) continue;
    const wall = findNearestFrontWall(lbl.x, lbl.y, 48, null);
    unifiedPlaces.push({
      id: `lbl_${unifiedPlaces.length}`,
      name: lbl.nome,
      normName: norm,
      category: lbl.tipo === 'escola' ? 'Escola' : 'Referência do Bairro',
      address: wall ? `${wall.streetName} · Pedreira` : 'Pedreira, Itabira - MG',
      source: 'osm',
      sourceLabel: 'Mapa Base Pedreira',
      lat: LAT0 + lbl.y / KY,
      lon: LON0 + lbl.x / KX,
      localX: lbl.x,
      localY: lbl.y,
      x: wall ? wall.midX + wall.nx * 7.5 : lbl.x,
      z: -(wall ? wall.midY + wall.ny * 7.5 : lbl.y),
      lookX: wall ? wall.midX : lbl.x,
      lookZ: wall ? -wall.midY : -lbl.y,
      wall,
      photos: [],
    });
  }

  for (const sp of sportsLocations) {
    const lx = sp.x;
    const ly = -sp.z;
    const norm = normalizeNameKey(sp.nome);
    if (!norm || findExistingPlaceNear(lx, ly, norm, 45)) continue;
    unifiedPlaces.push({
      id: `sport_${unifiedPlaces.length}`,
      name: sp.nome,
      normName: norm,
      category: 'Esporte e Lazer',
      address: 'Bairro Pedreira · Itabira, MG',
      source: 'osm',
      sourceLabel: 'Geoportal Itabira',
      lat: LAT0 + ly / KY,
      lon: LON0 + lx / KX,
      localX: lx,
      localY: ly,
      x: sp.x,
      z: sp.z,
      lookX: sp.lookX,
      lookZ: sp.lookZ,
      wall: null,
      photos: [],
    });
  }

  // Anexar fotos e múltiplas vistas locais das fachadas Street View aos locais próximos (ou criar entrada)
  for (const f of fachadasList || []) {
    if (!f.aresta_local_m || f.aresta_local_m.length < 2 || !f.textura) continue;
    const mx = 0.5 * (f.aresta_local_m[0][0] + f.aresta_local_m[1][0]);
    const my = 0.5 * (f.aresta_local_m[0][1] + f.aresta_local_m[1][1]);
    const nearPlace = unifiedPlaces.find((up) => Math.hypot(up.localX - mx, up.localY - my) < 26);
    const capDate = f.captureDate || '2025-08';
    const svPhotos = [
      {
        url: f.textura,
        year: parsePhotoYear(capDate),
        dateLabel: capDate,
        source: `Street View (${capDate})`,
        authorAttributions: [{ displayName: `Google Street View ${capDate}`, uri: '' }],
      },
      ...(f.vistas || []).slice(0, 3).map((v) => ({
        url: v.url,
        year: parsePhotoYear(v.date || capDate),
        dateLabel: v.date || capDate,
        panoId: v.panoId || '',
        source: v.isRectified ? `Street View Retificada (${v.date || capDate})` : `Street View Rua ${v.heading}° (${v.date || capDate})`,
        authorAttributions: [{ displayName: `Google Street View ${v.date || capDate}`, uri: '' }],
      })),
    ];
    if (nearPlace) {
      for (const svPh of svPhotos) {
        if (!nearPlace.photos.some((ph) => ph.url === svPh.url)) {
          nearPlace.photos.push(svPh);
        }
      }
    } else {
      const wall = findNearestFrontWall(mx, my, 24, null);
      unifiedPlaces.push({
        id: `svlocal_${f.building_id.slice(0, 8)}`,
        name: `Fachada ${fixStreetName(f.rua)}`,
        normName: normalizeNameKey(f.rua),
        category: 'Fachada Street View',
        address: `${fixStreetName(f.rua)} · Pedreira`,
        source: 'street_view',
        sourceLabel: `Street View (${capDate})`,
        lat: LAT0 + my / KY,
        lon: LON0 + mx / KX,
        localX: mx,
        localY: my,
        x: wall ? wall.midX + wall.nx * 7.2 : mx,
        z: -(wall ? wall.midY + wall.ny * 7.2 : my),
        lookX: mx,
        lookZ: -my,
        wall,
        photos: svPhotos,
      });
    }
  }

  // Incluir Casa de Referência com suas 3 capturas reais do Street View (2025-08)
  unifiedPlaces.push({
    id: 'ref_casa_travessa_pardal',
    name: 'Casa de Referência · Travessa Pardal, 39',
    normName: normalizeNameKey('Casa de Referencia Travessa Pardal 39'),
    category: 'Residência de Referência (3D Fiel)',
    address: 'Travessa Pardal, 39 · Pedreira, Itabira - MG',
    source: 'street_view',
    sourceLabel: 'Street View Local (2025-08)',
    lat: -19.59264967,
    lon: -43.1957392,
    localX: -204.5,
    localY: 193.8,
    x: -218.5,
    z: -198.0,
    lookX: -204.5,
    lookZ: -193.8,
    wall: { buildingId: REF_HOUSE_ID, streetName: 'Travessa Pardal', midX: -204.5, midY: 193.8 },
    photos: refHouseBankEntries.map((ent) => ({
      url: ent.url,
      year: '2025',
      dateLabel: ent.dateLabel,
      panoId: ent.panoId,
      source: `${ent.source} (${ent.dateLabel})`,
      authorAttributions: [{ displayName: 'Google Street View (2025-08)', uri: '' }],
    })),
  });

  // Incluir as 6 edificações reconstruídas em 3D fiel na Travessa Pardal (BR até Rua Periquito)
  const tvPardalPlaceSpecs = [
    {
      bId: 'gp1k_28720',
      name: 'Esquina MG-462 × Tv. Pardal (Norte)',
      category: 'Sobrado Misto 3D Fiel',
      address: 'Av. Cristina Gazire × Travessa Pardal · Pedreira',
      localX: -186.5,
      localY: 214.0,
      x: -183.0,
      z: -206.0,
      lookX: -187.5,
      lookZ: -214.0,
    },
    {
      bId: 'gp1k_28703',
      name: 'Bar Sinuca & Sobrado · Tv. Pardal, 20',
      category: 'Comércio & Residência 3D Fiel',
      address: 'Travessa Pardal, 20 · Pedreira, Itabira - MG',
      localX: -199.0,
      localY: 210.5,
      x: -199.5,
      z: -202.8,
      lookX: -199.0,
      lookZ: -210.5,
    },
    {
      bId: 'gp1k_28705',
      name: 'Sobrado Reboco Cinza & Varanda · Tv. Pardal',
      category: 'Residência 2 Pavimentos 3D Fiel',
      address: 'Travessa Pardal (Alto Norte) · Pedreira, Itabira - MG',
      localX: -208.5,
      localY: 207.2,
      x: -208.5,
      z: -199.8,
      lookX: -208.5,
      lookZ: -207.2,
    },
    {
      bId: 'gp1k_28706',
      name: 'Esquina Rua Periquito × Tv. Pardal (Oratório)',
      category: 'Residência de Esquina 3D Fiel',
      address: 'Rua Periquito × Travessa Pardal · Pedreira, Itabira - MG',
      localX: -216.5,
      localY: 205.5,
      x: -214.5,
      z: -198.2,
      lookX: -216.5,
      lookZ: -205.5,
    },
    {
      bId: 'gp1k_28678',
      name: 'Esquina MG-462 × Tv. Pardal (Sul)',
      category: 'Residência de Esquina 3D Fiel',
      address: 'Av. Cristina Gazire × Travessa Pardal (Sul) · Pedreira',
      localX: -186.8,
      localY: 199.0,
      x: -182.2,
      z: -205.5,
      lookX: -187.0,
      lookZ: -199.0,
    },
    {
      bId: 'gp1k_79417',
      name: 'Sobrado Tijolo & Grades · Tv. Pardal (Sul)',
      category: 'Residência 2 Pavimentos 3D Fiel',
      address: 'Travessa Pardal (Meio Sul) · Pedreira, Itabira - MG',
      localX: -195.8,
      localY: 197.8,
      x: -196.2,
      z: -204.6,
      lookX: -195.8,
      lookZ: -197.8,
    },
  ];
  for (const spec of tvPardalPlaceSpecs) {
    const customWall = allFrontWalls.find((w) => w.buildingId === spec.bId) || {
      buildingId: spec.bId,
      streetName: 'Travessa Pardal',
      midX: spec.localX,
      midY: spec.localY,
      isCustom3D: true,
    };
    const tvPhotos = (TV_PARDAL_PHOTO_SETS[spec.bId] || []).map((ent) => ({
      url: ent.url,
      year: String(ent.dateLabel || '').slice(0, 4) || '2025',
      dateLabel: ent.dateLabel,
      panoId: ent.panoId,
      source: `${ent.source} (${ent.dateLabel})`,
      authorAttributions: [{ displayName: `Google Street View (${ent.dateLabel})`, uri: '' }],
    }));
    unifiedPlaces.push({
      id: `tv_pardal_${spec.bId}`,
      name: spec.name,
      normName: normalizeNameKey(spec.name),
      category: spec.category,
      address: spec.address,
      source: 'street_view',
      sourceLabel: 'Street View Multi-Ano (2012–2025)',
      lat: LAT0 + spec.localY / KY,
      lon: LON0 + spec.localX / KX,
      localX: spec.localX,
      localY: spec.localY,
      x: spec.x,
      z: spec.z,
      lookX: spec.lookX,
      lookZ: spec.lookZ,
      wall: customWall,
      photos: tvPhotos,
    });
  }

  // Expansão 3D Fiel: Rua Periquito & Início Rodovia MG-462 (BR)
  const expansaoPlaceSpecs = [
    {
      bId: 'gp1k_28637',
      name: 'Casa Chapiscada & Venezianas · Rua Periquito',
      category: 'Residência 3D Fiel',
      address: 'Rua Periquito, 126 (Oeste) · Pedreira, Itabira - MG',
      localX: -228.7,
      localY: 201.9,
      x: -220.2,
      z: -201.0,
      lookX: -227.0,
      lookZ: -201.9,
    },
    {
      bId: 'gp1k_28640',
      name: 'Sobrado Portões Cinzas nº 39 · Rua Periquito',
      category: 'Residência 2 Pavimentos 3D Fiel',
      address: 'Rua Periquito, 39 (Sul) · Pedreira, Itabira - MG',
      localX: -222.9,
      localY: 189.3,
      x: -214.0,
      z: -191.2,
      lookX: -222.0,
      lookZ: -189.8,
    },
    {
      bId: 'gp1k_28679',
      name: 'Sobrado Tijolo & Portão Azul #12 · MG-462 Sul',
      category: 'Residência 2 Pavimentos 3D Fiel',
      address: 'Rodovia MG-462, 12 (Início Sul) · Pedreira, Itabira - MG',
      localX: -184.6,
      localY: 188.9,
      x: -175.8,
      z: -188.1,
      lookX: -184.6,
      lookZ: -188.9,
    },
    {
      bId: 'gp1k_28718',
      name: 'Casa Pórtico Concreto #183 · MG-462 Norte',
      category: 'Residência 2 Pavimentos 3D Fiel',
      address: 'Rodovia MG-462, 183 (Oeste) · Pedreira, Itabira - MG',
      localX: -193.9,
      localY: 219.2,
      x: -183.5,
      z: -220.2,
      lookX: -193.0,
      lookZ: -219.8,
    },
    {
      bId: 'gp1k_28778',
      name: 'Sobrado Leste & Marquise · MG-462 × Rua Pardal',
      category: 'Residência de Esquina 3D Fiel',
      address: 'Rodovia MG-462 × Rua Pardal (Leste) · Pedreira, Itabira - MG',
      localX: -177.1,
      localY: 213.5,
      x: -186.5,
      z: -213.5,
      lookX: -178.0,
      lookZ: -213.5,
    },
  ];
  for (const spec of expansaoPlaceSpecs) {
    const customWall = allFrontWalls.find((w) => w.buildingId === spec.bId) || {
      buildingId: spec.bId,
      streetName: spec.address.includes('Periquito') ? 'Rua Periquito' : 'Rodovia MG-462',
      midX: spec.localX,
      midY: spec.localY,
      isCustom3D: true,
    };
    const expPhotos = (EXPANSAO_PHOTO_SETS[spec.bId] || []).map((ent) => ({
      url: ent.url,
      year: String(ent.dateLabel || '').slice(0, 4) || '2025',
      dateLabel: ent.dateLabel,
      panoId: ent.panoId,
      source: `${ent.source} (${ent.dateLabel})`,
      authorAttributions: [{ displayName: `Google Street View (${ent.dateLabel})`, uri: '' }],
    }));
    unifiedPlaces.push({
      id: `expansao_${spec.bId}`,
      name: spec.name,
      normName: normalizeNameKey(spec.name),
      category: spec.category,
      address: spec.address,
      source: 'street_view',
      sourceLabel: 'Street View Multi-Ano (2012–2025)',
      lat: LAT0 + spec.localY / KY,
      lon: LON0 + spec.localX / KX,
      localX: spec.localX,
      localY: spec.localY,
      x: spec.x,
      z: spec.z,
      lookX: spec.lookX,
      lookZ: spec.lookZ,
      wall: customWall,
      photos: expPhotos,
    });
  }

  // 5B-3. Enriquecer locais e banco de casas com imagens colaborativas multi-ano (Mapillary + KartaView)
  const mapillaryImages = [];
  if (mapillaryData?.enabled && Array.isArray(mapillaryData.images)) {
    for (const img of mapillaryData.images) {
      if (!Number.isFinite(img.lat) || !Number.isFinite(img.lon) || !img.thumbUrl) continue;
      const [mx, my] = lonLatToLocal(img.lon, img.lat);
      if (!clampXY(mx, my)) continue;
      const mYear = parsePhotoYear(img.capturedAt);
      const mObj = { ...img, localX: mx, localY: my, year: mYear, provider: 'Mapillary' };
      mapillaryImages.push(mObj);

      const nearW = findNearestFrontWall(mx, my, 32, null);
      if (nearW?.buildingId) {
        registerHousePhoto(nearW.buildingId, {
          url: img.thumbUrl,
          fullUrl: img.fullUrl || img.thumbUrl,
          year: mYear,
          dateLabel: img.capturedAt ? String(img.capturedAt).slice(0, 10) : mYear,
          source: 'Mapillary',
        });
      }

      for (const up of unifiedPlaces) {
        if (up.photos.length >= 6) continue;
        if (Math.hypot(up.localX - mx, up.localY - my) <= 32) {
          if (!up.photos.some((ph) => ph.url === img.thumbUrl)) {
            up.photos.push({
              url: img.thumbUrl,
              fullUrl: img.fullUrl || img.thumbUrl,
              year: mYear,
              dateLabel: img.capturedAt ? String(img.capturedAt).slice(0, 10) : mYear,
              source: `Mapillary (${mYear})`,
              authorAttributions: [{ displayName: 'Mapillary CC-BY-SA', uri: img.viewerUrl || '' }],
            });
          }
          break;
        }
      }
    }
  }

  const kartaViewImages = [];
  if (kartaviewData?.enabled && Array.isArray(kartaviewData.images)) {
    for (const img of kartaviewData.images) {
      if (!Number.isFinite(img.lat) || !Number.isFinite(img.lon) || !img.thumbUrl) continue;
      const [kx, ky] = lonLatToLocal(img.lon, img.lat);
      if (!clampXY(kx, ky)) continue;
      const kYear = parsePhotoYear(img.capturedAt);
      const kvObj = { ...img, localX: kx, localY: ky, year: kYear, provider: 'KartaView' };
      kartaViewImages.push(kvObj);

      const nearW = findNearestFrontWall(kx, ky, 32, null);
      if (nearW?.buildingId) {
        registerHousePhoto(nearW.buildingId, {
          url: img.thumbUrl,
          fullUrl: img.fullUrl || img.thumbUrl,
          year: kYear,
          dateLabel: img.capturedAt ? String(img.capturedAt).slice(0, 10) : kYear,
          source: 'KartaView',
        });
      }

      for (const up of unifiedPlaces) {
        if (up.photos.length >= 6) continue;
        if (Math.hypot(up.localX - kx, up.localY - ky) <= 32) {
          if (!up.photos.some((ph) => ph.url === img.thumbUrl)) {
            up.photos.push({
              url: img.thumbUrl,
              fullUrl: img.fullUrl || img.thumbUrl,
              year: kYear,
              dateLabel: img.capturedAt ? String(img.capturedAt).slice(0, 10) : kYear,
              source: `KartaView (${kYear})`,
              authorAttributions: [{ displayName: 'KartaView Contributors (CC-BY-SA)', uri: img.viewerUrl || '' }],
            });
          }
          break;
        }
      }
    }
  }
  const collaborativeStreetImages = [...kartaViewImages, ...mapillaryImages];

  // 5C. Letreiros 3D nas Fachadas dos Estabelecimentos (1 Draw Call via Atlas 2K)
  const storeSignsGroup = new THREE.Group();
  storeSignsGroup.name = 'letreiros_estabelecimentos';
  const signPlaces = [];
  const usedStoreWall = new Set();
  const customSignedStoreKeys = new Set([
    'acougue pedreira',
    'comercial moraes',
    'espaco fashion',
    'panificadora bom gosto',
  ]);
  for (const up of unifiedPlaces) {
    if (signPlaces.length >= 64) break;
    if (!up.wall || usedStoreWall.has(up.wall.id)) continue;
    if (up.source === 'street_view' || up.wall?.isCustom3D) continue;
    if (customSignedStoreKeys.has(normalizeNameKey(up.name))) continue;
    usedStoreWall.add(up.wall.id);
    signPlaces.push(up);
  }

  if (signPlaces.length) {
    const sAtlas = document.createElement('canvas');
    sAtlas.width = 2048;
    sAtlas.height = 1024;
    const sCtx = sAtlas.getContext('2d');
    const slotW = 256;
    const slotH = 128;

    const ssPos = [];
    const ssUv = [];
    const ssIdx = [];
    const headerColors = ['#0f172a', '#1e293b', '#172554', '#31102f', '#14332a', '#292524'];
    const accentColors = ['#f59e0b', '#38bdf8', '#22c55e', '#fb7185', '#a78bfa', '#f97316'];

    signPlaces.forEach((up, idx) => {
      const col = idx % 8;
      const row = Math.floor(idx / 8);
      const sx = col * slotW;
      const sy = row * slotH;

      const bgHex = headerColors[idx % headerColors.length];
      const acHex = accentColors[idx % accentColors.length];
      sCtx.fillStyle = bgHex;
      sCtx.fillRect(sx + 2, sy + 2, slotW - 4, slotH - 4);
      sCtx.fillStyle = acHex;
      sCtx.fillRect(sx + 2, sy + 2, slotW - 4, 10);
      sCtx.strokeStyle = 'rgba(255,255,255,0.22)';
      sCtx.lineWidth = 3;
      sCtx.strokeRect(sx + 5, sy + 5, slotW - 10, slotH - 10);

      sCtx.fillStyle = '#f8fafc';
      sCtx.textAlign = 'center';
      sCtx.textBaseline = 'middle';
      const title = up.name.slice(0, 24);
      const fontSize = title.length > 18 ? 19 : 23;
      sCtx.font = `700 ${fontSize}px sans-serif`;
      sCtx.fillText(title, sx + slotW * 0.5, sy + slotH * 0.45);

      sCtx.fillStyle = acHex;
      sCtx.font = '600 13px sans-serif';
      sCtx.fillText((up.category || 'Comércio Local').slice(0, 26).toUpperCase(), sx + slotW * 0.5, sy + slotH * 0.77);

      const w = up.wall;
      const dx = w.b[0] - w.a[0];
      const dy = w.b[1] - w.a[1];
      const wallLen = Math.hypot(dx, dy) || 1;
      const tx = dx / wallLen;
      const ty = dy / wallLen;
      const halfSignW = Math.min(wallLen * 0.36, 1.85);
      const recuo = 0.17;
      const zSillWall = Number.isFinite(w.zSill) ? w.zSill : Math.max(w.za, w.zb);
      const zBot = zSillWall + Math.min(Math.max(1.85, w.h - 1.15), 2.55);
      const zTop = zBot + 0.76;

      const cx = w.midX + w.nx * recuo;
      const cy = w.midY + w.ny * recuo;
      const x0 = cx - tx * halfSignW;
      const y0 = cy - ty * halfSignW;
      const x1 = cx + tx * halfSignW;
      const y1 = cy + ty * halfSignW;

      const u0 = col / 8;
      const u1 = (col + 1) / 8;
      const vTop = 1 - row / 8;
      const vBot = 1 - (row + 1) / 8;

      const vBase = ssPos.length / 3;
      ssPos.push(x0, y0, zBot, x1, y1, zBot, x1, y1, zTop, x0, y0, zTop);
      ssUv.push(u0, vBot, u1, vBot, u1, vTop, u0, vTop);
      ssIdx.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);
    });

    const ssTex = new THREE.CanvasTexture(sAtlas);
    ssTex.colorSpace = THREE.SRGBColorSpace;
    ssTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const ssMesh = new THREE.Mesh(
      buildGeometryFromBuffers(ssPos, ssUv, null, ssIdx),
      new THREE.MeshStandardMaterial({
        map: ssTex,
        roughness: 0.42,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      })
    );
    ssMesh.name = 'letreiros_placas';
    storeSignsGroup.add(ssMesh);
  }
  group.add(storeSignsGroup);

  // 5D. Pinos 3D flutuantes removidos por padrão conforme solicitação do usuário (cena física limpa)
  const placePinsGroup = new THREE.Group();
  placePinsGroup.name = 'marcadores_estabelecimentos';
  placePinsGroup.visible = false;
  const pinMeshes = [];
  group.add(placePinsGroup);

  function getPlaceByPinHit(hit) {
    if (!hit) return null;
    if (Number.isInteger(hit.instanceId)) {
      return unifiedPlaces[hit.instanceId] || null;
    }
    if (hit.object?.userData?.placeIndex != null) {
      return unifiedPlaces[hit.object.userData.placeIndex] || null;
    }
    return null;
  }

  // Fila de fachadas residenciais/esquinas (prioridade máxima em Travessa Pardal & Periquito, estendida ao bairro todo)
  const neighborFacadeQueue = [];
  for (const c of svCandidates) {
    if (usedCandidateIds.has(c.id)) continue;
    const svGate = shouldAllowNeighborStreetView({
      wallLen: c.wallLen,
      za: c.za,
      zb: c.zb,
      isRetainingWall: c.isRetainingWall,
      midX: c.midX,
      midY: c.midY,
      dotFacing: c.dotFacing,
      minWallLen: 4.2,
      maxBaseDrop: 0.95,
      minDotFacing: 0.22,
    });
    if (!svGate.allow) {
      if (svGate.reason !== 'bad_angle') {
        totalSvFiltered++;
        auditSvFiltered.push({
          category: 'streetview_fachada',
          status: 'corrigido',
          street: c.streetName || 'Via sem nome',
          x: c.midX,
          y: c.midY,
          reason: svGate.reason,
        });
      }
      continue;
    }
    const isPardalOrPeriquito = c.streetName === 'Travessa Pardal' || c.streetName === 'Rua Periquito' || c.streetName === 'Rua Haiti';
    const dCenter = Math.hypot(c.midX - CORRIDOR_CX, c.midY - CORRIDOR_CY);
    const tierPenalty = isPardalOrPeriquito ? 0 : c.isPriorityNeighborhood ? 30 : 120;
    c.priorityScore = tierPenalty + (c.isCorner ? 4 : 0) + dCenter * 0.45;
    c.status = 'pending_neighbor';
    neighborFacadeQueue.push(c);
  }
  neighborFacadeQueue.sort((a, b) => a.priorityScore - b.priorityScore);

  const findCollaborativePhotoForWall = (c) => {
    let best = null;
    let bestScore = Infinity;
    for (const img of collaborativeStreetImages) {
      const d = Math.hypot(img.localX - c.midX, img.localY - c.midY);
      if (d > 28 || d < 1.5) continue;
      // Verifica se o ângulo da câmera aponta para a parede
      const dx = c.midX - img.localX;
      const dy = c.midY - img.localY;
      const bearingToWall = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
      const diff = Math.abs(((img.compassAngle - bearingToWall + 540) % 360) - 180);
      if (diff > 58) continue;
      if (d + diff * 0.25 < bestScore) {
        bestScore = d + diff * 0.25;
        best = img;
      }
    }
    return best;
  };

  // Carregamento sob demanda das fotos reais (Google Places + Vizinhança + KartaView/Mapillary + datas)
  let svStreamingBusy = false;
  let svLoadedLiveCount = 0;
  let neighborLoadedCount = 0;
  let svStopAll = initialQuotaExceeded || !placesData?.enabled;
  let svDirectDisabled = svStopAll;
  const MAX_LIVE_PLACE_FACADES = 32;
  const MAX_LIVE_NEIGHBOR_FACADES = 96;

  async function streamStreetViewNear(wx, wz, onQuotaExceeded, onAttribution, onNeighborLoaded) {
    if (svStreamingBusy || !svGroup.visible) return;
    const mx = wx;
    const my = -wz;

    const batch = [];
    if (!svStopAll && svLoadedLiveCount < MAX_LIVE_PLACE_FACADES) {
      const nearPlaces = [];
      for (const c of placeFacadeQueue) {
        if (c.status !== 'pending_place') continue;
        if (!c.place?.photoName && svDirectDisabled) continue;
        const d = Math.hypot(c.midX - mx, c.midY - my);
        if (d <= 240) nearPlaces.push({ c, d, kind: 'place' });
      }
      nearPlaces.sort((a, b) => a.d - b.d);
      for (const item of nearPlaces.slice(0, 2)) batch.push(item);
    }

    if (neighborLoadedCount < MAX_LIVE_NEIGHBOR_FACADES && (!svDirectDisabled || collaborativeStreetImages.length > 0)) {
      const nearNeighbors = [];
      for (const c of neighborFacadeQueue) {
        if (c.status !== 'pending_neighbor') continue;
        const d = Math.hypot(c.midX - mx, c.midY - my);
        if (d <= 185) nearNeighbors.push({ c, d: d + (c.priorityScore || 0) * 0.2, kind: 'neighbor' });
      }
      nearNeighbors.sort((a, b) => a.d - b.d);
      const slotsLeft = Math.max(1, 3 - batch.length);
      for (const item of nearNeighbors.slice(0, slotsLeft)) batch.push(item);
    }

    if (!batch.length) return;
    svStreamingBusy = true;
    let addedAnyNeighbor = false;

    const loadImageFromUrl = async (url, crossOriginAnon = false) => {
      const resp = await fetch(url);
      if (resp.status === 429) return { status: 429 };
      if (resp.status === 503) return { status: 503 };
      if (!resp.ok) return { status: resp.status };
      const svDate = resp.headers.get('X-SV-Date') || '';
      const svPanoId = resp.headers.get('X-SV-Pano-Id') || '';
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const img = new Image();
      if (crossOriginAnon) img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = objUrl;
      });
      URL.revokeObjectURL(objUrl);
      return { status: 200, img, svDate, svPanoId };
    };

    try {
      await Promise.all(
        batch.map(async ({ c, kind }) => {
          c.status = 'loading';
          try {
            if (kind === 'place') {
              const url = c.place?.photoName
                ? `/api/place-photo?name=${encodeURIComponent(c.place.photoName)}&w=640`
                : `/api/streetview-facade?lat=${Number(c.roadLat || c.place.lat).toFixed(6)}&lon=${Number(c.roadLon || c.place.lon).toFixed(6)}&targetLat=${Number(c.wallLat || c.place.lat).toFixed(6)}&targetLon=${Number(c.wallLon || c.place.lon).toFixed(6)}&heading=${Math.round(c.headingDeg || 0)}`;
              const res = await loadImageFromUrl(url);
              if (res.status === 429) {
                svStopAll = true;
                svDirectDisabled = true;
                c.status = 'quota';
                onQuotaExceeded?.();
                return;
              }
              if (res.status === 503) {
                svDirectDisabled = true;
                c.status = 'unavailable';
                return;
              }
              if (res.status !== 200 || !res.img) {
                c.status = 'unavailable';
                return;
              }
              applyImageToFrontWall(c, res.img, `place_${svLoadedLiveCount}`);
              if (c.buildingId) {
                registerHousePhoto(c.buildingId, {
                  url,
                  dateLabel: res.svDate || 'Atual',
                  source: c.place?.name ? `${c.place.name} (Street View)` : 'Google Street View',
                  panoId: res.svPanoId || '',
                  heading: Math.round(c.headingDeg || 0),
                });
              }
              c.status = 'loaded';
              svLoadedLiveCount++;
              if (Array.isArray(c.place.authorAttributions) && c.place.authorAttributions.length) {
                onAttribution?.(c.place.name, c.place.authorAttributions);
              }
              return;
            }

            // Vizinhança: tenta Street View direto por fachada/esquina e fallback colaborativo
            let loadedImg = null;
            let photoMeta = null;
            if (!svStopAll && !svDirectDisabled) {
              const svUrl = `/api/streetview-facade?lat=${Number(c.roadLat).toFixed(6)}&lon=${Number(c.roadLon).toFixed(6)}&targetLat=${Number(c.wallLat).toFixed(6)}&targetLon=${Number(c.wallLon).toFixed(6)}&heading=${Math.round(c.headingDeg || 0)}&fov=58&pitch=4&maxDist=38`;
              const res = await loadImageFromUrl(svUrl);
              if (res.status === 429) {
                svStopAll = true;
                svDirectDisabled = true;
                onQuotaExceeded?.();
              } else if (res.status === 503) {
                svDirectDisabled = true;
              } else if (res.status === 200 && res.img) {
                loadedImg = res.img;
                const dLbl = res.svDate || 'Street View';
                photoMeta = {
                  url: svUrl,
                  year: parsePhotoYear(res.svDate),
                  dateLabel: dLbl,
                  panoId: res.svPanoId || '',
                  source: `${c.isCorner ? 'Street View · Esquina' : 'Street View · Fachada'} (${dLbl})`,
                  authorAttributions: [{ displayName: `Google Street View ${res.svDate || ''}`.trim(), uri: '' }],
                };
              }
            }

            if (!loadedImg) {
              const collab = findCollaborativePhotoForWall(c);
              if (collab?.thumbUrl) {
                const res = await loadImageFromUrl(collab.thumbUrl, true).catch(() => ({ status: 0 }));
                if (res.status === 200 && res.img) {
                  loadedImg = res.img;
                  const cYear = parsePhotoYear(collab.capturedAt);
                  photoMeta = {
                    url: collab.thumbUrl,
                    year: cYear,
                    dateLabel: collab.capturedAt ? String(collab.capturedAt).slice(0, 10) : cYear,
                    source: `${collab.provider || collab.source || 'Foto Colaborativa'} (${cYear})`,
                    authorAttributions: [{
                      displayName: `${collab.provider || 'Contribuidor'} CC-BY-SA`,
                      uri: collab.viewerUrl || '',
                    }],
                  };
                }
              }
            }

            if (!loadedImg || !photoMeta) {
              c.status = 'unavailable';
              return;
            }

            // Rejeita fotos inclinadas com excesso de céu aberto antes de colar em paredes vizinhas
            try {
              const probeC = document.createElement('canvas');
              probeC.width = 32;
              probeC.height = 32;
              const pCtx = probeC.getContext('2d', { willReadFrequently: true });
              if (pCtx) {
                pCtx.drawImage(loadedImg, 0, 0, 32, 32);
                const pxData = pCtx.getImageData(0, 0, 32, 32).data;
                if (isSkyHeavyFacadePixels(pxData, 32, 32, 0.30)) {
                  totalSvFiltered++;
                  auditSvFiltered.push({
                    category: 'streetview_fachada',
                    status: 'corrigido',
                    street: c.streetName || 'Via sem nome',
                    x: c.midX,
                    y: c.midY,
                    reason: 'sky_heavy',
                  });
                  c.status = 'unavailable';
                  return;
                }
              }
            } catch {
              // Ignora se canvas estiver tainted por CORS em foto colaborativa externa
            }

            applyImageToFrontWall(c, loadedImg, 'neighbor');
            if (c.buildingId) {
              registerHousePhoto(c.buildingId, {
                url: photoMeta.url,
                year: photoMeta.year,
                dateLabel: photoMeta.dateLabel,
                source: photoMeta.source,
                panoId: photoMeta.panoId || '',
                heading: Math.round(c.headingDeg || 0),
              });
            }
            c.status = 'loaded';
            neighborLoadedCount++;
            addedAnyNeighbor = true;

            const streetLabel = fixStreetName(c.streetName) || 'Pedreira';
            const placeId = `nb_${c.wallKey || c.id}`;
            if (!unifiedPlaces.some((up) => up.id === placeId)) {
              unifiedPlaces.push({
                id: placeId,
                name: c.isCorner ? `Esquina · ${streetLabel}` : `Casa Vizinha · ${streetLabel}`,
                normName: normalizeNameKey(`${streetLabel} ${c.isCorner ? 'esquina' : 'casa vizinha'}`),
                category: c.isCorner ? 'Fachada de Esquina (Híbrida 3D)' : 'Residência Vizinha (Híbrida 3D)',
                address: `${streetLabel} · Geoportal 1:1000`,
                source: 'neighbor_sv',
                sourceLabel: photoMeta.source,
                lat: c.wallLat,
                lon: c.wallLon,
                localX: c.midX,
                localY: c.midY,
                x: c.midX + c.nx * 7.2,
                z: -(c.midY + c.ny * 7.2),
                lookX: c.midX,
                lookZ: -c.midY,
                wall: c,
                photos: [photoMeta],
              });
            }
          } catch {
            c.status = 'unavailable';
          }
        })
      );
      if (addedAnyNeighbor) onNeighborLoaded?.();
    } finally {
      svStreamingBusy = false;
    }
  }

  function applyCustomPhotoToNearestHouse(wx, wz, yawRad, img) {
    if (!img || !allFrontWalls.length) return { ok: false };
    const px = wx;
    const py = -wz;
    const fx = -Math.sin(yawRad);
    const fy = Math.cos(yawRad);

    let bestWall = null;
    let bestScore = Infinity;
    for (const w of allFrontWalls) {
      const dx = w.midX - px;
      const dy = w.midY - py;
      const dist = Math.hypot(dx, dy);
      if (dist > 45) continue;
      const dotLook = (dx * fx + dy * fy) / Math.max(0.5, dist);
      if (dotLook < 0.05 && dist > 12) continue;
      const score = dist - dotLook * 14;
      if (score < bestScore) {
        bestScore = score;
        bestWall = { w, dist };
      }
    }
    if (!bestWall) return { ok: false };
    applyImageToFrontWall(bestWall.w, img, 'custom');
    return { ok: true, streetName: bestWall.w.streetName, dist: Math.round(bestWall.dist) };
  }

  async function applyPhotoUrlToBuilding(place, photoUrl) {
    if (!photoUrl || !allFrontWalls.length) return { ok: false, reason: 'NO_URL' };
    const targetWall = place?.wall || findNearestFrontWall(place?.localX ?? 0, place?.localY ?? 0, 52, null);
    if (!targetWall) return { ok: false, reason: 'NO_WALL' };
    try {
      const img = new Image();
      if (!photoUrl.startsWith('/') && !photoUrl.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = photoUrl;
      });
      applyImageToFrontWall(targetWall, img, 'gallery');
      return { ok: true, streetName: targetWall.streetName, buildingId: targetWall.buildingId || null };
    } catch {
      return { ok: false, reason: 'LOAD_ERROR' };
    }
  }

  // ── 6. Postes CEMIG (~360) com Cruzetas, Transformadores e Halos Noturnos ────
  let bulbMat = null;
  let lampHaloMat = null;
  if (lampPositions.length) {
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 6.2, 6);
    poleGeo.rotateX(Math.PI / 2);
    const poleInst = new THREE.InstancedMesh(
      poleGeo,
      new THREE.MeshStandardMaterial({ color: 0x565c64, roughness: 0.85 }),
      lampPositions.length
    );
    poleInst.name = 'postes_concreto';

    const crossarmGeo = new THREE.BoxGeometry(1.45, 0.10, 0.10);
    const crossarmInst = new THREE.InstancedMesh(
      crossarmGeo,
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 }),
      lampPositions.length
    );
    crossarmInst.name = 'postes_cruzetas';

    const bulbGeo = new THREE.BoxGeometry(0.46, 0.20, 0.12);
    bulbMat = new THREE.MeshStandardMaterial({
      color: 0xe6e8ee,
      emissive: new THREE.Color(0xffd27d),
      emissiveIntensity: 0.0,
      roughness: 0.4,
    });
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPositions.length);
    bulbInst.name = 'postes_luminarias';

    const xfmrList = lampPositions.filter((_, i) => i % 7 === 0);
    let xfmrInst = null;
    if (xfmrList.length) {
      const xfmrGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.68, 10);
      xfmrGeo.rotateX(Math.PI / 2);
      xfmrInst = new THREE.InstancedMesh(
        xfmrGeo,
        new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.35, roughness: 0.62 }),
        xfmrList.length
      );
      xfmrInst.name = 'postes_transformadores';
    }

    const haloTex = makeLampGlowTexture();
    lampHaloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      color: 0xffd27d,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    });
    const haloPts = [
      ...lampPositions.map((lp) => ({ x: lp.x - lp.nx * 0.6, y: lp.y - lp.ny * 0.6, z: lp.z + 0.32, s: 5.2 })),
      ...floodTowers.map((ft) => ({ x: ft.x + Math.cos(ft.aimAng) * 4, y: ft.y + Math.sin(ft.aimAng) * 4, z: ft.z + 0.35, s: 12.0 })),
    ];
    const haloInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), lampHaloMat, haloPts.length);
    haloInst.name = 'postes_halos_luz';

    const d = new THREE.Object3D();
    lampPositions.forEach((lp, i) => {
      const yawP = Math.atan2(lp.ny, lp.nx);
      d.position.set(lp.x, lp.y, lp.z + 3.1);
      d.rotation.set(0, 0, yawP);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      poleInst.setMatrixAt(i, d.matrix);

      d.position.set(lp.x, lp.y, lp.z + 5.95);
      d.updateMatrix();
      crossarmInst.setMatrixAt(i, d.matrix);

      d.position.set(lp.x - lp.nx * 0.58, lp.y - lp.ny * 0.58, lp.z + 5.95);
      d.updateMatrix();
      bulbInst.setMatrixAt(i, d.matrix);
    });
    if (xfmrInst) {
      xfmrList.forEach((lp, i) => {
        d.position.set(lp.x - lp.nx * 0.28, lp.y - lp.ny * 0.28, lp.z + 4.35);
        d.rotation.set(0, 0, Math.atan2(lp.ny, lp.nx));
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        xfmrInst.setMatrixAt(i, d.matrix);
      });
      xfmrInst.instanceMatrix.needsUpdate = true;
      xfmrInst.computeBoundingSphere();
    }
    haloPts.forEach((hp, i) => {
      d.position.set(hp.x, hp.y, hp.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(hp.s, hp.s, 1);
      d.updateMatrix();
      haloInst.setMatrixAt(i, d.matrix);
    });

    poleInst.instanceMatrix.needsUpdate = true;
    crossarmInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    haloInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();
    crossarmInst.computeBoundingSphere();
    bulbInst.computeBoundingSphere();
    haloInst.computeBoundingSphere();
    furnitureGroup.add(poleInst, crossarmInst, bulbInst, haloInst);
    if (xfmrInst) furnitureGroup.add(xfmrInst);

    // Fiação Aérea em catenária suave (4 segmentos) sem atravessar edificações
    const cableVerts = [];
    const wireTiers = [
      { zOff: 5.82, side: 0.44, sag: 0.42 },
      { zOff: 5.82, side: -0.44, sag: 0.42 },
      { zOff: 5.10, side: 0.0, sag: 0.56 },
    ];
    for (const wayPoles of polesByWay.values()) {
      for (let i = 0; i < wayPoles.length - 1; i++) {
        const a = wayPoles[i];
        const b = wayPoles[i + 1];
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        if (dist < 4 || dist > 62) continue;
        if (!isCableSpanClearOfBuildings(a, b, isInsideBuilding, { pad: 0.25 })) continue;
        for (const wt of wireTiers) {
          const pts = sampleCatenarySpan(
            { x: a.x + a.nx * wt.side, y: a.y + a.ny * wt.side, z: a.z + wt.zOff },
            { x: b.x + b.nx * wt.side, y: b.y + b.ny * wt.side, z: b.z + wt.zOff },
            wt.sag,
            4
          );
          for (let s = 0; s < pts.length - 1; s++) {
            cableVerts.push(pts[s].x, pts[s].y, pts[s].z, pts[s + 1].x, pts[s + 1].y, pts[s + 1].z);
          }
        }
      }
    }
    if (cableVerts.length) {
      const cableGeo = new THREE.BufferGeometry();
      cableGeo.setAttribute('position', new THREE.Float32BufferAttribute(cableVerts, 3));
      const cableLines = new THREE.LineSegments(
        cableGeo,
        new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.55 })
      );
      cableLines.name = 'fios_energia';
      furnitureGroup.add(cableLines);
    }
  }

  // ── 6B-2. Realismo Viário Instanciado: Bocas de Lobo, Bueiros, Rampas, Placas & Lixeiras ──
  {
    const dummy = new THREE.Object3D();

    // 1. Bocas de lobo / grelhas de drenagem pluvial junto às sarjetas
    const drainSpecs = computeStormDrainPlacements(allCurbBlocks, crosswalkCenters, {
      minSpacingM: 28,
      crossingClearM: 4.5,
      maxDrains: 140,
    });
    if (drainSpecs.length) {
      const grateCanvas = document.createElement('canvas');
      grateCanvas.width = 128;
      grateCanvas.height = 64;
      const gCtx = grateCanvas.getContext('2d');
      gCtx.fillStyle = '#1b1f24';
      gCtx.fillRect(0, 0, 128, 64);
      gCtx.fillStyle = '#4e555e';
      gCtx.fillRect(0, 0, 128, 6);
      gCtx.fillRect(0, 58, 128, 6);
      for (let x = 0; x < 128; x += 14) {
        gCtx.fillStyle = '#5a626c';
        gCtx.fillRect(x, 4, 6, 56);
      }
      const grateTex = new THREE.CanvasTexture(grateCanvas);
      grateTex.colorSpace = THREE.SRGBColorSpace;
      const grateMat = new THREE.MeshStandardMaterial({
        map: grateTex,
        roughness: 0.58,
        metalness: 0.52,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const grateInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.44, 0.04), grateMat, drainSpecs.length);
      grateInst.name = 'bocas_de_lobo';
      grateInst.receiveShadow = true;
      drainSpecs.forEach((ds, i) => {
        const zG = sampleRoadElev(ds.x, ds.y) + 0.275;
        dummy.position.set(ds.x, ds.y, zG);
        dummy.rotation.set(0, -ds.slopeTilt, ds.yaw);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        grateInst.setMatrixAt(i, dummy.matrix);
      });
      grateInst.instanceMatrix.needsUpdate = true;
      grateInst.computeBoundingSphere();
      furnitureGroup.add(grateInst);
    }

    // 2. Tampas circulares de bueiro / poço de visita no asfalto
    const mhSpecs = computeManholePlacements(urbanWayRoads, { minSpacingM: 42, maxCount: 110 });
    if (mhSpecs.length) {
      const mhCanvas = document.createElement('canvas');
      mhCanvas.width = 128;
      mhCanvas.height = 128;
      const mCtx = mhCanvas.getContext('2d');
      mCtx.fillStyle = '#3b4148';
      mCtx.beginPath();
      mCtx.arc(64, 64, 62, 0, Math.PI * 2);
      mCtx.fill();
      mCtx.strokeStyle = '#1f242a';
      mCtx.lineWidth = 6;
      mCtx.stroke();
      mCtx.strokeStyle = '#5c646e';
      mCtx.lineWidth = 2;
      mCtx.beginPath();
      mCtx.arc(64, 64, 44, 0, Math.PI * 2);
      mCtx.stroke();
      const mhTex = new THREE.CanvasTexture(mhCanvas);
      mhTex.colorSpace = THREE.SRGBColorSpace;
      const mhGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.03, 14);
      mhGeo.rotateX(Math.PI * 0.5);
      const mhMat = new THREE.MeshStandardMaterial({
        map: mhTex,
        roughness: 0.62,
        metalness: 0.48,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const mhInst = new THREE.InstancedMesh(mhGeo, mhMat, mhSpecs.length);
      mhInst.name = 'tampas_bueiro';
      mhInst.receiveShadow = true;
      mhSpecs.forEach((ms, i) => {
        dummy.position.set(ms.x, ms.y, sampleRoadElev(ms.x, ms.y) + 0.312);
        dummy.rotation.set(0, 0, ms.yaw);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mhInst.setMatrixAt(i, dummy.matrix);
      });
      mhInst.instanceMatrix.needsUpdate = true;
      mhInst.computeBoundingSphere();
      furnitureGroup.add(mhInst);
    }

    // 3. Rampas acessíveis de esquina junto às faixas de pedestres
    const rampSpecs = computeCornerRampPlacements(crosswalkCenters, allCurbBlocks, {
      maxDistM: 6.5,
      minSepM: 3.2,
    });
    if (rampSpecs.length) {
      const rampGeo = new THREE.BoxGeometry(1.18, 0.85, 0.14);
      const rampMat = new THREE.MeshStandardMaterial({ color: 0xc2bdb2, roughness: 0.88 });
      const rampInst = new THREE.InstancedMesh(rampGeo, rampMat, rampSpecs.length);
      rampInst.name = 'rampas_acessibilidade';
      rampInst.receiveShadow = true;
      rampSpecs.forEach((rs, i) => {
        const zR = sampleRoadElev(rs.x, rs.y) + 0.295;
        dummy.position.set(rs.x + rs.ox * 0.25, rs.y + rs.oy * 0.25, zR);
        dummy.rotation.set(0.14, 0, rs.yaw);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rampInst.setMatrixAt(i, dummy.matrix);
      });
      rampInst.instanceMatrix.needsUpdate = true;
      rampInst.computeBoundingSphere();
      furnitureGroup.add(rampInst);
    }

    // 4. Placas azuis municipais de identificação de rua nas esquinas principais
    const signSpecs = computeStreetSignPlacements(urbanWayRoads, {
      minSpacingM: 42,
      maxSigns: 44,
      hitDistM: 6.0,
    });
    if (signSpecs.length) {
      const signGroup = new THREE.Group();
      signGroup.name = 'placas_ruas_esquina';
      const postGeo = new THREE.CylinderGeometry(0.032, 0.038, 4.55, 8);
      postGeo.rotateX(Math.PI * 0.5);
      const collarGeo = new THREE.CylinderGeometry(0.095, 0.125, 0.65, 8);
      collarGeo.rotateX(Math.PI * 0.5);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x8b95a1, roughness: 0.48, metalness: 0.55 });
      const collarMat = new THREE.MeshStandardMaterial({ color: 0x9e9a92, roughness: 0.90 });
      const postInst = new THREE.InstancedMesh(postGeo, postMat, signSpecs.length);
      const collarInst = new THREE.InstancedMesh(collarGeo, collarMat, signSpecs.length);
      signSpecs.forEach((ss, i) => {
        const zRoadS = sampleRoadElev(ss.x, ss.y) + 0.28;
        const zTerrS = sampleElev(ss.x, ss.y);
        const zTopS = zRoadS + 2.65;
        const zBotS = Math.min(zRoadS, zTerrS) - 1.90;
        const midZ = (zTopS + zBotS) * 0.5;
        const hScale = Math.max(1.0, (zTopS - zBotS) / 4.55);
        dummy.position.set(ss.x, ss.y, midZ);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, hScale);
        dummy.updateMatrix();
        postInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(ss.x, ss.y, Math.min(zRoadS, zTerrS) + 0.05);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        collarInst.setMatrixAt(i, dummy.matrix);

        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 64;
        const sCtx = c.getContext('2d');
        sCtx.fillStyle = '#14448e';
        sCtx.fillRect(0, 0, 256, 64);
        sCtx.strokeStyle = '#ffffff';
        sCtx.lineWidth = 4;
        sCtx.strokeRect(4, 4, 248, 56);
        sCtx.fillStyle = '#ffffff';
        sCtx.textAlign = 'center';
        sCtx.textBaseline = 'middle';
        sCtx.font = '700 20px sans-serif';
        const line1 = ss.primaryName.length > 22 ? ss.primaryName.slice(0, 22) : ss.primaryName;
        sCtx.fillText(line1, 128, 32);
        const sTex = new THREE.CanvasTexture(c);
        sTex.colorSpace = THREE.SRGBColorSpace;
        const plate = new THREE.Mesh(
          new THREE.BoxGeometry(0.76, 0.035, 0.20),
          new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.36, metalness: 0.16 })
        );
        plate.position.set(ss.x, ss.y, zRoadS + 2.55);
        plate.rotation.z = ss.yaw;
        signGroup.add(plate);
      });
      postInst.instanceMatrix.needsUpdate = true;
      postInst.computeBoundingSphere();
      collarInst.instanceMatrix.needsUpdate = true;
      collarInst.computeBoundingSphere();
      signGroup.add(postInst, collarInst);
      furnitureGroup.add(signGroup);
    }

    // 5. Lixeiras comunitárias metálicas junto a comércios e postes espaçados
    const binSpecs = computeTrashBinPlacements(lampPositions, commercialPts, isInsideBuilding, {
      minSpacingM: 32,
      maxBins: 90,
    });
    if (binSpecs.length) {
      const binPostGeo = new THREE.CylinderGeometry(0.025, 0.028, 1.05, 6);
      binPostGeo.rotateX(Math.PI * 0.5);
      const binBasketGeo = new THREE.BoxGeometry(0.46, 0.34, 0.42);
      const binPostMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.52, metalness: 0.55 });
      const binBasketMat = new THREE.MeshStandardMaterial({ color: 0x1e4e8c, roughness: 0.55, metalness: 0.24 });
      const binPostInst = new THREE.InstancedMesh(binPostGeo, binPostMat, binSpecs.length);
      const binBasketInst = new THREE.InstancedMesh(binBasketGeo, binBasketMat, binSpecs.length);
      binPostInst.name = 'lixeiras_comunitarias_hastes';
      binBasketInst.name = 'lixeiras_comunitarias';
      binSpecs.forEach((bs, i) => {
        const zB = sampleRoadElev(bs.x, bs.y) + 0.28;
        dummy.position.set(bs.x, bs.y, zB + 0.52);
        dummy.rotation.set(0, 0, bs.yaw);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        binPostInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(bs.x, bs.y, zB + 0.96);
        dummy.updateMatrix();
        binBasketInst.setMatrixAt(i, dummy.matrix);
      });
      binPostInst.instanceMatrix.needsUpdate = true;
      binBasketInst.instanceMatrix.needsUpdate = true;
      binPostInst.computeBoundingSphere();
      binBasketInst.computeBoundingSphere();
      furnitureGroup.add(binPostInst, binBasketInst);
    }
  }

  group.add(furnitureGroup);

  // ── 6C. Grafo Viário (Rotas 3D) & Infraestrutura GIS (SAAE/Hidrografia DO2 + CEMIG/ONS) ──
  const roadGraph = buildRoadGraph(urbanWayRoads, sampleRoadElev);

  const hidrografiaGroup = new THREE.Group();
  hidrografiaGroup.name = 'saae_hidrografia_do2';
  hidrografiaGroup.visible = false;
  const energiaInfraGroup = new THREE.Group();
  energiaInfraGroup.visible = false;
  energiaInfraGroup.name = 'cemig_ons_alta_tensao';

  if (gisData?.saaeHidro) {
    const waterPos = [];
    const waterIdx = [];
    const appPos = [];
    const appIdx = [];

    for (const hLine of gisData.saaeHidro.hydroLines || []) {
      for (const poly of hLine.lines || []) {
        const clamped = poly.filter(([x, y]) => Math.abs(x) <= 740 && Math.abs(y) <= 740);
        if (clamped.length < 2) continue;
        appendRibbon(resamplePolyline(clamped, 3.0), 1.35, sampleElev, 0.16, waterPos, null, waterIdx);
      }
    }
    for (const dLine of gisData.saaeHidro.drenagemMapcar || []) {
      for (const poly of dLine.lines || []) {
        const clamped = poly.filter(([x, y]) => Math.abs(x) <= 740 && Math.abs(y) <= 740);
        if (clamped.length < 2) continue;
        appendRibbon(resamplePolyline(clamped, 3.0), 0.95, sampleElev, 0.14, waterPos, null, waterIdx);
      }
    }
    if (waterPos.length) {
      const wMesh = new THREE.Mesh(
        buildGeometryFromBuffers(waterPos, null, null, waterIdx),
        new THREE.MeshStandardMaterial({
          color: 0x0284c7,
          emissive: new THREE.Color(0x0369a1),
          emissiveIntensity: 0.35,
          roughness: 0.22,
          metalness: 0.15,
          transparent: true,
          opacity: 0.85,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        })
      );
      wMesh.name = 'saae_cursos_dagua';
      hidrografiaGroup.add(wMesh);
    }

    for (const az of gisData.saaeHidro.appZones || []) {
      for (const poly of az.polygons || []) {
        const outer = poly[0];
        if (!outer || outer.length < 3) continue;
        const clipped = outer.filter(([x, y]) => Math.abs(x) <= 735 && Math.abs(y) <= 735);
        if (clipped.length < 3) continue;
        appendTriangulatedPolygon([clipped], sampleElev, 0.11, appPos, null, appIdx);
      }
    }
    if (appPos.length) {
      const aMesh = new THREE.Mesh(
        buildGeometryFromBuffers(appPos, null, null, appIdx),
        new THREE.MeshBasicMaterial({
          color: 0x10b981,
          transparent: true,
          opacity: 0.18,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      aMesh.name = 'saae_app_30m';
      hidrografiaGroup.add(aMesh);
    }

    // Marcadores cônicos/toros flutuantes de nascentes removidos conforme solicitação do usuário
    void (gisData.saaeHidro.nascentes || []);
  }
  group.add(hidrografiaGroup);

  // Rede CEMIG 230kV / 69kV, Subestação Itabira 2, Torres Metálicas e Corredores MAPCAR
  if (gisData?.energia) {
    const en = gisData.energia;

    // 1) Subestação Itabira 2 (230 kV) mapeada no OpenStreetMap
    if (en.substation?.pts?.length >= 3) {
      const subPts = en.substation.pts;
      const padPos = [];
      const padIdx = [];
      appendTriangulatedPolygon([subPts], sampleElev, 0.16, padPos, null, padIdx);
      if (padPos.length) {
        const padMesh = new THREE.Mesh(
          buildGeometryFromBuffers(padPos, null, null, padIdx),
          new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.94, side: THREE.DoubleSide })
        );
        padMesh.name = 'subestacao_itabira2_patio';
        padMesh.receiveShadow = true;
        energiaInfraGroup.add(padMesh);
      }

      // Muro / gradil perimetral + barramentos e transformadores industriais no centro da subestação
      let sx = 0;
      let sy = 0;
      for (const p of subPts) { sx += p[0]; sy += p[1]; }
      sx /= subPts.length;
      sy /= subPts.length;
      const sz = sampleElev(sx, sy) + 0.18;

      const fencePos = [];
      const fenceIdx = [];
      for (let i = 0; i < subPts.length; i++) {
        const [ax, ay] = subPts[i];
        const [bx, by] = subPts[(i + 1) % subPts.length];
        if (Math.max(Math.abs(ax), Math.abs(ay)) > 740 && Math.max(Math.abs(bx), Math.abs(by)) > 740) continue;
        const za = sampleElev(ax, ay) + 0.16;
        const zb = sampleElev(bx, by) + 0.16;
        const fb = fencePos.length / 3;
        fencePos.push(ax, ay, za, bx, by, zb, bx, by, zb + 2.4, ax, ay, za + 2.4);
        fenceIdx.push(fb, fb + 1, fb + 2, fb, fb + 2, fb + 3);
      }
      if (fencePos.length) {
        const fMesh = new THREE.Mesh(
          buildGeometryFromBuffers(fencePos, null, null, fenceIdx),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
        );
        fMesh.name = 'subestacao_itabira2_muro';
        energiaInfraGroup.add(fMesh);
      }

      if (Math.abs(sx) <= 725 && Math.abs(sy) <= 725) {
        const xfmrMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.45 });
        const busMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.40, metalness: 0.65 });
        for (const off of [-10, 0, 10]) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.8, 4.2), xfmrMat);
          box.position.set(sx + off, sy, sz + 2.1);
          box.castShadow = true;
          energiaInfraGroup.add(box);
          for (const bxOff of [-1.4, 0, 1.4]) {
            const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.30, 2.2, 8), busMat);
            bush.rotation.x = Math.PI / 2;
            bush.position.set(sx + off + bxOff, sy, sz + 5.2);
            energiaInfraGroup.add(bush);
          }
        }
      }
    }

    // 2) Torres metálicas treliçadas e pórticos exatos (OSM nodes power=tower|portal)
    const towers = (en.osmTowers || []).filter((t) => Math.abs(t.mx) <= 735 && Math.abs(t.my) <= 735);
    const towerNodes = towers.filter((t) => t.kind !== 'portal');
    const portalNodes = towers.filter((t) => t.kind === 'portal');
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.38 });
    const wireFrameMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.70, roughness: 0.35, wireframe: true });

    if (towerNodes.length) {
      const bodyGeo = new THREE.CylinderGeometry(0.55, 2.1, 21.5, 4);
      bodyGeo.rotateX(Math.PI / 2);
      const armGeo = new THREE.BoxGeometry(7.8, 0.45, 0.42);
      const bodyInst = new THREE.InstancedMesh(bodyGeo, wireFrameMat, towerNodes.length);
      const armInst1 = new THREE.InstancedMesh(armGeo, steelMat, towerNodes.length);
      const armInst2 = new THREE.InstancedMesh(armGeo, steelMat, towerNodes.length);
      const dt = new THREE.Object3D();
      towerNodes.forEach((t, i) => {
        const tz = sampleElev(t.mx, t.my);
        dt.position.set(t.mx, t.my, tz + 10.75);
        dt.rotation.set(0, 0, Math.PI / 4);
        dt.scale.set(1, 1, 1);
        dt.updateMatrix();
        bodyInst.setMatrixAt(i, dt.matrix);

        dt.position.set(t.mx, t.my, tz + 20.4);
        dt.rotation.set(0, 0, 0.35);
        dt.updateMatrix();
        armInst1.setMatrixAt(i, dt.matrix);

        dt.position.set(t.mx, t.my, tz + 16.8);
        dt.updateMatrix();
        armInst2.setMatrixAt(i, dt.matrix);
      });
      bodyInst.instanceMatrix.needsUpdate = true;
      armInst1.instanceMatrix.needsUpdate = true;
      armInst2.instanceMatrix.needsUpdate = true;
      bodyInst.computeBoundingSphere();
      energiaInfraGroup.add(bodyInst, armInst1, armInst2);
    }

    if (portalNodes.length) {
      const pLegGeo = new THREE.BoxGeometry(0.45, 0.45, 11.5);
      const pBeamGeo = new THREE.BoxGeometry(8.5, 0.42, 0.45);
      const pLegInst = new THREE.InstancedMesh(pLegGeo, steelMat, portalNodes.length * 2);
      const pBeamInst = new THREE.InstancedMesh(pBeamGeo, steelMat, portalNodes.length);
      const dp = new THREE.Object3D();
      portalNodes.forEach((p, i) => {
        const pz = sampleElev(p.mx, p.my);
        dp.rotation.set(0, 0, 0);
        dp.position.set(p.mx - 3.6, p.my, pz + 5.75);
        dp.updateMatrix();
        pLegInst.setMatrixAt(i * 2, dp.matrix);
        dp.position.set(p.mx + 3.6, p.my, pz + 5.75);
        dp.updateMatrix();
        pLegInst.setMatrixAt(i * 2 + 1, dp.matrix);
        dp.position.set(p.mx, p.my, pz + 11.2);
        dp.updateMatrix();
        pBeamInst.setMatrixAt(i, dp.matrix);
      });
      pLegInst.instanceMatrix.needsUpdate = true;
      pBeamInst.instanceMatrix.needsUpdate = true;
      energiaInfraGroup.add(pLegInst, pBeamInst);
    }

    // 3) Condutores aéreos reais em catenária (16 linhas OSM 230/69kV + fallback ONS/MAPCAR)
    const condVerts = [];
    const appendCatenaryLine = (pts, hTower, sagScale = 2.1, phaseOffsets = [-2.6, 0, 2.6]) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[i + 1];
        if (Math.max(Math.abs(ax), Math.abs(ay)) > 820 && Math.max(Math.abs(bx), Math.abs(by)) > 820) continue;
        const dx = bx - ax;
        const dy = by - ay;
        const len = Math.hypot(dx, dy);
        if (len < 1) continue;
        const nx = -dy / len;
        const ny = dx / len;
        const za = sampleElev(ax, ay) + hTower;
        const zb = sampleElev(bx, by) + hTower;
        const sag = Math.min(4.2, Math.max(0.6, len * 0.018 * sagScale));
        const subSegs = 6;
        for (const pOff of phaseOffsets) {
          for (let s = 0; s < subSegs; s++) {
            const t0 = s / subSegs;
            const t1 = (s + 1) / subSegs;
            const sag0 = 4 * t0 * (1 - t0) * sag;
            const sag1 = 4 * t1 * (1 - t1) * sag;
            condVerts.push(
              ax + dx * t0 + nx * pOff, ay + dy * t0 + ny * pOff, za + (zb - za) * t0 - sag0,
              ax + dx * t1 + nx * pOff, ay + dy * t1 + ny * pOff, za + (zb - za) * t1 - sag1
            );
          }
        }
      }
    };

    for (const ol of en.osmLines || []) {
      const is230 = (ol.voltageKv || 69) >= 138;
      appendCatenaryLine(ol.pts || [], is230 ? 20.5 : 16.8, is230 ? 1.2 : 0.9, is230 ? [-2.9, 0, 2.9] : [-1.8, 0, 1.8]);
    }
    if (condVerts.length) {
      const condGeo = new THREE.BufferGeometry();
      condGeo.setAttribute('position', new THREE.Float32BufferAttribute(condVerts, 3));
      const condLines = new THREE.LineSegments(
        condGeo,
        new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.88 })
      );
      condLines.name = 'linhas_alta_tensao_osm_230_69kv';
      energiaInfraGroup.add(condLines);
    }

    // Faixas de servidão MAPCAR (IDE-Sisema 1:25k) e fallback ONS
    const stripPos = [];
    const stripIdx = [];
    for (const mc of en.mapcarCorridors || []) {
      for (const poly of mc.polygons || []) {
        const outer = poly[0];
        if (!outer || outer.length < 3) continue;
        const clipped = outer.filter(([x, y]) => Math.abs(x) <= 735 && Math.abs(y) <= 735);
        if (clipped.length >= 3) appendTriangulatedPolygon([clipped], sampleElev, 0.14, stripPos, null, stripIdx);
      }
    }
    if (stripPos.length) {
      const sMesh = new THREE.Mesh(
        buildGeometryFromBuffers(stripPos, null, null, stripIdx),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.11, depthWrite: false, side: THREE.DoubleSide })
      );
      sMesh.name = 'faixas_servidao_mapcar';
      energiaInfraGroup.add(sMesh);
    }

    if (!(en.osmLines?.length) && (en.transmissionLines?.length || en.mapcarLines?.length)) {
      const hvVerts = [];
      for (const tl of [...(en.transmissionLines || []), ...(en.mapcarLines || [])]) {
        for (const line of tl.lines || []) {
          const resampled = resamplePolyline(line, 55);
          for (let i = 0; i < resampled.length - 1; i++) {
            const [ax, ay] = resampled[i];
            const [bx, by] = resampled[i + 1];
            if (Math.max(Math.abs(ax), Math.abs(ay)) > 760 && Math.max(Math.abs(bx), Math.abs(by)) > 760) continue;
            hvVerts.push(ax, ay, sampleElev(ax, ay) + 21.0, bx, by, sampleElev(bx, by) + 21.0);
          }
        }
      }
      if (hvVerts.length) {
        const hvGeo = new THREE.BufferGeometry();
        hvGeo.setAttribute('position', new THREE.Float32BufferAttribute(hvVerts, 3));
        const hvLines = new THREE.LineSegments(
          hvGeo,
          new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85 })
        );
        hvLines.name = 'linhas_alta_tensao_ons';
        energiaInfraGroup.add(hvLines);
      }
    }
  }
  energiaInfraGroup.visible = false;
  group.add(energiaInfraGroup);

  // ── 7. Placas 3D com Nomes das Ruas nas Calçadas (Atlas em 1 Draw Call) ─────
  const signPlacements = [];
  const rawLabels = (labelsJson?.labels || []).map((l) => {
    const fixedName = fixStreetName(l.nome);
    if (l.tipo === 'rua' && fixedName === 'Travessa Pardal') {
      return { ...l, nome: fixedName, x: -207.5, y: 200.0 };
    }
    if (l.tipo === 'rua' && fixedName === 'Rua Periquito' && Math.hypot((l.x || 0) + 216, (l.y || 0) - 190) < 42) {
      return { ...l, nome: fixedName, x: -222.5, y: 203.2 };
    }
    return { ...l, nome: fixedName };
  });
  for (const lbl of rawLabels) {
    if (lbl.tipo !== 'rua' || !lbl.nome) continue;
    if (signPlacements.length >= 48) break;
    if (signPlacements.some((s) => Math.hypot(s.lblX - lbl.x, s.lblY - lbl.y) < 48)) continue;

    const roadHit = findNearestRoadForPoint(lbl.x, lbl.y);
    if (!roadHit || roadHit.d > 32) continue;
    if (roadHit.wayId === 485514441 || /travessa\s+pardal/i.test(lbl.nome || '')) continue;

    const signDist = (roadHit.halfAsph || 3.2) + 0.56;
    let chosen = null;
    const tanShifts = [0, 7, -7, 14, -14, 22, -22];
    outerSignLoop:
    for (const ts of tanShifts) {
      for (const side of [1, -1]) {
        const px = roadHit.x + roadHit.tx * ts + roadHit.nx * side * signDist;
        const py = roadHit.y + roadHit.ty * ts + roadHit.ny * side * signDist;
        if (!clampXY(px, py)) continue;
        if (isOnAnyRoadAsphalt(px, py, 0.35)) continue;
        if (isInsideCrossing(px, py)) continue;
        if (findOtherRoadHit(px, py, roadHit.wayId, 0.95)) continue;
        if (isInsideBuilding(px, py, 0.55)) continue;
        if (signPlacements.some((s) => Math.hypot(s.px - px, s.py - py) < 34)) continue;
        chosen = {
          nome: lbl.nome,
          lblX: lbl.x,
          lblY: lbl.y,
          px,
          py,
          pz: sampleElev(px, py) + 0.28,
          ang: Math.atan2(roadHit.ny * side, roadHit.nx * side),
        };
        break outerSignLoop;
      }
    }
    if (chosen) signPlacements.push(chosen);
  }

  const signsGroup = new THREE.Group();
  signsGroup.name = 'placas_rua';
  if (signPlacements.length) {
    const atlasC = document.createElement('canvas');
    atlasC.width = 2048;
    atlasC.height = 1024;
    const aCtx = atlasC.getContext('2d');
    const slotW = 256;
    const slotH = 128;

    const signPos = [];
    const signUv = [];
    const signIdx = [];

    // Haste termina logo abaixo da borda inferior da placa (z0 = pz + 2.02) para não atravessar o texto
    const poleGeo = new THREE.CylinderGeometry(0.04, 0.045, 2.06, 6);
    poleGeo.rotateX(Math.PI / 2);
    const poleInst = new THREE.InstancedMesh(
      poleGeo,
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.4 }),
      signPlacements.length
    );
    poleInst.name = 'placas_rua_hastes';

    const dSign = new THREE.Object3D();
    signPlacements.forEach((sp, idx) => {
      const col = idx % 8;
      const row = Math.floor(idx / 8);
      const sx = col * slotW;
      const sy = row * slotH;

      aCtx.fillStyle = '#123a78';
      aCtx.fillRect(sx + 2, sy + 2, slotW - 4, slotH - 4);
      aCtx.strokeStyle = '#e2e8f0';
      aCtx.lineWidth = 5;
      aCtx.strokeRect(sx + 8, sy + 8, slotW - 16, slotH - 16);
      aCtx.fillStyle = '#ffffff';
      aCtx.textAlign = 'center';
      aCtx.textBaseline = 'middle';
      const fontSize = sp.nome.length > 20 ? 18 : 22;
      aCtx.font = `700 ${fontSize}px sans-serif`;
      aCtx.fillText(sp.nome.slice(0, 26), sx + slotW * 0.5, sy + slotH * 0.44);
      aCtx.fillStyle = '#93c5fd';
      aCtx.font = '600 13px sans-serif';
      aCtx.fillText('PEDREIRA · ITABIRA', sx + slotW * 0.5, sy + slotH * 0.76);

      dSign.position.set(sp.px, sp.py, sp.pz + 1.03);
      dSign.rotation.set(0, 0, 0);
      dSign.updateMatrix();
      poleInst.setMatrixAt(idx, dSign.matrix);

      const hw = 0.65;
      const z0 = sp.pz + 2.02;
      const z1 = sp.pz + 2.66;
      const tx = Math.cos(sp.ang + Math.PI * 0.5) * hw;
      const ty = Math.sin(sp.ang + Math.PI * 0.5) * hw;

      const u0 = col / 8;
      const u1 = (col + 1) / 8;
      const vTop = 1 - row / 8;
      const vBot = 1 - (row + 1) / 8;

      const nxOff = Math.cos(sp.ang) * 0.014;
      const nyOff = Math.sin(sp.ang) * 0.014;

      const vBase = signPos.length / 3;
      // Frente (+nx, +ny)
      signPos.push(
        sp.px + nxOff - tx, sp.py + nyOff - ty, z0,
        sp.px + nxOff + tx, sp.py + nyOff + ty, z0,
        sp.px + nxOff + tx, sp.py + nyOff + ty, z1,
        sp.px + nxOff - tx, sp.py + nyOff - ty, z1
      );
      signUv.push(u0, vBot, u1, vBot, u1, vTop, u0, vTop);
      signIdx.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);

      // Verso (-nx, -ny) com UVs orientados para leitura correta dos dois lados
      const bBase = signPos.length / 3;
      signPos.push(
        sp.px - nxOff + tx, sp.py - nyOff + ty, z0,
        sp.px - nxOff - tx, sp.py - nyOff - ty, z0,
        sp.px - nxOff - tx, sp.py - nyOff - ty, z1,
        sp.px - nxOff + tx, sp.py - nyOff + ty, z1
      );
      signUv.push(u0, vBot, u1, vBot, u1, vTop, u0, vTop);
      signIdx.push(bBase, bBase + 1, bBase + 2, bBase, bBase + 2, bBase + 3);
    });

    poleInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();

    const signTex = new THREE.CanvasTexture(atlasC);
    signTex.colorSpace = THREE.SRGBColorSpace;
    signTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const boardMesh = new THREE.Mesh(
      buildGeometryFromBuffers(signPos, signUv, null, signIdx),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, side: THREE.FrontSide })
    );
    boardMesh.name = 'placas_rua_placas';
    signsGroup.add(poleInst, boardMesh);
  }
  group.add(signsGroup);

  // ── 8. Árvores Multi-Espécies & Ipês via Índice ExG da Ortofoto Real ────────
  const treesGroup = new THREE.Group();
  treesGroup.name = 'arvores_ortofoto';
  group.add(treesGroup);

  function plantTreesFromSpots(treeSpots) {
    while (treesGroup.children.length) {
      const ch = treesGroup.children.pop();
      ch.geometry?.dispose();
      ch.material?.dispose();
    }
    if (!treeSpots.length) return;

    const filteredSpots = treeSpots.filter((t) => !(
      isInsidePracaJoaoDeBarro(t.x, t.y, 1.5) ||
      isInsidePracaLuizLott(t.x, t.y, 1.5) ||
      isInsidePracaPintassilgo(t.x, t.y, 1.5) ||
      isInsideCustomPublicLandmark(t.x, t.y, 3.5)
    ));
    if (filteredSpots.length) {
      treesGroup.add(buildInstancedForestGroup(filteredSpots, {
        renderer,
        namePrefix: 'arvores_procedurais_compostas',
        allowPalm: true,
        allowBlossom: true,
        allowShrub: true,
        castShadow: true,
        receiveShadow: true,
      }));
    }
  }

  // Índice espacial de asfalto (OSM + Geoportal) em mundo Three.js para condução do kart
  const ROAD_CELL = 16;
  const roadPolyBuckets = new Map();
  for (const poly of geoportalRoadPolys) {
    const [x0, y0, x1, y1] = poly.bbox;
    for (let cx = Math.floor(x0 / ROAD_CELL); cx <= Math.ceil(x1 / ROAD_CELL); cx++) {
      for (let cy = Math.floor(y0 / ROAD_CELL); cy <= Math.ceil(y1 / ROAD_CELL); cy++) {
        const k = `${cx},${cy}`;
        let list = roadPolyBuckets.get(k);
        if (!list) { list = []; roadPolyBuckets.set(k, list); }
        list.push(poly);
      }
    }
  }

  function isOnAsphaltWorld(wx, wz) {
    const mx = wx;
    const my = -wz;
    const list = roadPolyBuckets.get(`${Math.floor(mx / ROAD_CELL)},${Math.floor(my / ROAD_CELL)}`);
    if (list) {
      for (const p of list) {
        if (pointInRings(mx, my, p.rings)) return true;
      }
    }
    const nearDr = findNearestRoadForPoint(mx, my);
    return Boolean(nearDr && nearDr.d <= (nearDr.halfAsph || 2.8) + 0.12);
  }

  // Índice espacial para os 278 segmentos reais de meio-fio
  const CURB_CELL = 12;
  const curbBuckets = new Map();
  for (const seg of curbWorldSegments) {
    const minX = Math.min(seg[0], seg[2]);
    const maxX = Math.max(seg[0], seg[2]);
    const minZ = Math.min(seg[1], seg[3]);
    const maxZ = Math.max(seg[1], seg[3]);
    for (let cx = Math.floor(minX / CURB_CELL); cx <= Math.ceil(maxX / CURB_CELL); cx++) {
      for (let cz = Math.floor(minZ / CURB_CELL); cz <= Math.ceil(maxZ / CURB_CELL); cz++) {
        const k = `${cx},${cz}`;
        let list = curbBuckets.get(k);
        if (!list) { list = []; curbBuckets.set(k, list); }
        list.push(seg);
      }
    }
  }

  function checkCurbCollisionWorld(wx, wz, minDist = 0.85) {
    const cx0 = Math.floor(wx / CURB_CELL);
    const cz0 = Math.floor(wz / CURB_CELL);
    let bestD = Infinity;
    let bestSeg = null;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = curbBuckets.get(`${cx0 + dx},${cz0 + dz}`);
        if (!list) continue;
        for (const s of list) {
          const d = distPointToSeg2D(wx, wz, s[0], s[1], s[2], s[3]);
          if (d < bestD) { bestD = d; bestSeg = s; }
        }
      }
    }
    if (bestD < minDist && bestSeg) {
      const sx = bestSeg[2] - bestSeg[0];
      const sz = bestSeg[3] - bestSeg[1];
      const sl = Math.hypot(sx, sz) || 1;
      return { hit: true, tx: sx / sl, tz: sz / sl };
    }
    return { hit: false };
  }

  // Camadas Oficiais Vivas do Geoportal de Itabira (saneadas contra a pista e classificadas em sinergia com Street View)
  const isSportsCourtLocal = (lx, ly) => {
    for (const sp of sportsLocations) {
      if (Math.hypot(lx - sp.x, ly - (-sp.z)) <= 24) return true;
    }
    return false;
  };
  let geoportalLive = null;
  try {
    geoportalLive = await createGeoportalLiveLayers({
      renderer,
      sampleElev,
      sampleRoadElev,
      isOnRoad: (lx, ly) => isOnAsphaltWorld(lx, -ly),
      isInsideBuilding: (lx, ly, pad = 0.25) => isInsideBuilding(lx, ly, pad),
      buildingDistFn: distanceToNearestBuilding,
      isSportsCourt: isSportsCourtLocal,
    });
    group.add(geoportalLive.root);
    // Quando os 1.888 pontos oficiais de árvore 1:1000 carregarem, ocultar fallback genérico para evitar sobreposição
    if (geoportalLive.counts?.arvores1k > 200) {
      treesGroup.visible = false;
    }
    // Quando os postes oficiais 1:1000 classificados carregarem, ocultar postes procedurais duplicados
    if ((geoportalLive.counts?.postes1k || 0) > 50) {
      const dupNames = new Set([
        'postes_concreto',
        'postes_cruzetas',
        'postes_luminarias',
        'postes_transformadores',
        'postes_halos_luz',
        'fios_energia',
      ]);
      for (const ch of furnitureGroup.children) {
        if (dupNames.has(ch.name)) ch.visible = false;
      }
    }
  } catch (err) {
    console.warn('[geoportal_live] falha ao carregar camadas oficiais:', err);
  }

  return {
    group,
    streetLabels: rawLabels,
    radarStreets,
    roadPoints,
    sportsLocations,
    refHouseSpot,
    svTeleports,
    placeLocations,
    unifiedPlaces,
    pinMeshes,
    getPlaceByPinHit,
    mapillaryImages,
    kartaViewImages,
    geoportalBuildingsCount: geoportalEntries.length,
    neighborFacadeQueueCount: neighborFacadeQueue.length,
    mapillaryConfigured: Boolean(mapillaryData?.configured),
    osmPoisSource: osmPoisData?.source || 'local',
    initialQuotaExceeded,
    streamStreetViewNear,
    applyOrthoRoofRealism,
    applyCustomPhotoToNearestHouse,
    applyPhotoUrlToBuilding,
    isSpotBlocked,
    plantTreesFromSpots,
    isOnAsphaltWorld,
    checkCurbCollisionWorld,
    sampleSmoothWorldY: (wx, wz) => sampleRoadElev(wx, -wz),
    roadGraph,
    buildingEditor,
    buildingPickMesh,
    gisData,
    geoportalLive,
    houseCatalog,
    urbanAudit: buildUrbanAuditReport({
      retainingHits: auditRetainingHits,
      sidewalkHits: auditSidewalkHits,
      junctionClears: auditJunctionClears,
      svFiltered: auditSvFiltered,
      buildingOverlaps: auditBuildingOverlaps,
      totalRetainingQuads,
      totalSidewalkTrimmed,
      totalJunctionCleared,
      totalSvFiltered,
    }),
    curbBlocksCount: allCurbBlocks.length,
    highlightCatalogHouse: (entry) => {
      let marker = group.getObjectByName('catalog_highlight_marker');
      if (!entry) {
        if (marker) marker.visible = false;
        return;
      }
      if (!marker) {
        marker = new THREE.Mesh(
          new THREE.RingGeometry(4.2, 5.2, 32),
          new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthTest: false })
        );
        marker.name = 'catalog_highlight_marker';
        marker.renderOrder = 15;
        group.add(marker);
      }
      if (marker.material?.color) {
        marker.material.color.setHex(entry.status === 'corrigido' ? 0x34d399 : 0xf59e0b);
      }
      marker.visible = true;
      marker.position.set(entry.x, entry.y, sampleElev(entry.x, entry.y) + 0.24);
    },
    cemigPoleCount: (geoportalLive?.counts?.postes1k || lampPositions.length) + 5,
    cemigTransformerCount: Math.ceil((geoportalLive?.counts?.postes1k || lampPositions.length) / 7),
    getBuildingPhotos,
    addBuildingHistoricalPhoto,
    removeBuildingHistoricalPhoto,
    getHousePhotoCount: () => housePhotoBank.size,
    layers: {
      svGroup,
      signsGroup,
      storeSignsGroup,
      placePinsGroup,
      treesGroup,
      curbMesh,
      furnitureGroup,
      hidrografiaGroup,
      energiaInfraGroup,
      ...(geoportalLive?.groups || {}),
    },
    materials: {
      wallMat,
      bulbMat,
      floodLightMat,
      lampHaloMat,
    },
  };
}
