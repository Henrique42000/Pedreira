import * as THREE from 'three';
import { utmToLocal, buildGeometryFromBuffers, MIN_C, MAX_C } from './geo.js';
import {
  isPointInProtectedRefZone,
  sanitizePolePosition,
  filterNonRoadWallSegments,
} from '/lib/street_cleanup_and_catalog.js';
import {
  classifyGeoportalPole,
  computeRigidPoleAssembly,
  summarizePoleClassification,
} from '/lib/pole_classifier.js';
import {
  isInsidePracaJoaoDeBarro,
  isPracaJoaoDeBarroFeature,
  computeRingCentroid,
} from '/lib/praca_joao_de_barro.js';
import { buildPracaJoaoDeBarro } from './praca_joao_de_barro_3d.js';
import {
  isPracaLuizLottFeature,
  isPracaPintassilgoFeature,
} from '/lib/pedreira_landmarks.js';
import {
  buildPracaLuizLott,
  buildPracaPintassilgo,
} from './praca_landmarks_3d.js';
import { makeContinuousMasonryWallPbrMaps } from './materials_pbr.js';
import { buildInstancedForestGroup } from './foliage_3d.js';
import {
  subdivideRingForSlope,
  subdividePolylineForSlope,
  computeMiterNormals,
} from '/lib/road_smoothing.js';
import { shouldRejectSidewalkPolyTri } from '/lib/urban_audit.js';

function clampInBounds(x, y, margin = 4) {
  return x >= MIN_C - margin && x <= MAX_C + margin && y >= MIN_C - margin && y <= MAX_C + margin;
}

function appendLineRibbon(pts, halfW, elevFn, zOffset, posOut, idxOut) {
  if (!pts || pts.length < 2) return;
  const smoothPts = subdividePolylineForSlope(pts, 3.0, 24);
  const miters = computeMiterNormals(smoothPts, 1.45);
  const base = posOut.length / 3;
  for (let i = 0; i < smoothPts.length; i++) {
    const { nx, ny, scale } = miters[i];
    const hw = halfW * Math.min(scale, 1.35);
    const [cx, cy] = smoothPts[i];
    const zC = elevFn(cx, cy) + zOffset;
    posOut.push(cx + nx * hw, cy + ny * hw, zC, cx - nx * hw, cy - ny * hw, zC);
  }
  for (let i = 0; i < smoothPts.length - 1; i++) {
    const a = base + i * 2;
    idxOut.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
}

function appendFlatPoly(ring, elevFn, zOffset, posOut, idxOut, isBlockedFn = null, opts = null) {
  if (!ring || ring.length < 3) return { kept: 0, dropped: 0 };
  let pts = ring.slice();
  const last = pts[pts.length - 1];
  if (Math.hypot(pts[0][0] - last[0], pts[0][1] - last[1]) < 0.05) pts.pop();
  if (pts.length < 3) return { kept: 0, dropped: 0 };
  const subdivideStep = Number(opts?.subdivideStep) || 0;
  if (subdivideStep > 0) {
    pts = subdivideRingForSlope(pts, subdivideStep);
    if (pts.length < 3) return { kept: 0, dropped: 0 };
  }
  const contour = pts.map((p) => new THREE.Vector2(p[0], p[1]));
  let tris;
  try {
    tris = THREE.ShapeUtils.triangulateShape(contour, []);
  } catch {
    return { kept: 0, dropped: 0 };
  }
  if (!tris || !tris.length) return { kept: 0, dropped: 0 };
  const elevs = new Float64Array(pts.length);
  for (let i = 0; i < pts.length; i++) {
    elevs[i] = elevFn(pts[i][0], pts[i][1]) + zOffset;
  }
  const relaxed = Boolean(opts?.relaxedBlock);
  const filterBadTris = Boolean(opts?.filterBadTris);
  const strictRoadFn = typeof opts?.strictRoadFn === 'function' ? opts.strictRoadFn : null;
  const validTris = [];
  let dropped = 0;
  for (const [ia, ib, ic] of tris) {
    const a = pts[ia];
    const b = pts[ib];
    const c = pts[ic];
    if (filterBadTris && shouldRejectSidewalkPolyTri({
      ax: a[0], ay: a[1], az: elevs[ia],
      bx: b[0], by: b[1], bz: elevs[ib],
      cx: c[0], cy: c[1], cz: elevs[ic],
    })) {
      dropped++;
      continue;
    }
    if (strictRoadFn) {
      const cx = (a[0] + b[0] + c[0]) / 3;
      const cy = (a[1] + b[1] + c[1]) / 3;
      const m1x = 0.5 * (a[0] + b[0]), m1y = 0.5 * (a[1] + b[1]);
      const m2x = 0.5 * (b[0] + c[0]), m2y = 0.5 * (b[1] + c[1]);
      const m3x = 0.5 * (c[0] + a[0]), m3y = 0.5 * (c[1] + a[1]);
      if (
        strictRoadFn(a[0], a[1]) ||
        strictRoadFn(b[0], b[1]) ||
        strictRoadFn(c[0], c[1]) ||
        strictRoadFn(cx, cy) ||
        strictRoadFn(m1x, m1y) ||
        strictRoadFn(m2x, m2y) ||
        strictRoadFn(m3x, m3y)
      ) {
        dropped++;
        continue;
      }
    }
    if (isBlockedFn) {
      const cx = (a[0] + b[0] + c[0]) / 3;
      const cy = (a[1] + b[1] + c[1]) / 3;
      if (relaxed) {
        let vBlocked = 0;
        if (isBlockedFn(a[0], a[1])) vBlocked++;
        if (isBlockedFn(b[0], b[1])) vBlocked++;
        if (isBlockedFn(c[0], c[1])) vBlocked++;
        if (isBlockedFn(cx, cy) || vBlocked >= 2) {
          dropped++;
          continue;
        }
      } else {
        const m1x = 0.5 * (a[0] + b[0]), m1y = 0.5 * (a[1] + b[1]);
        const m2x = 0.5 * (b[0] + c[0]), m2y = 0.5 * (b[1] + c[1]);
        const m3x = 0.5 * (c[0] + a[0]), m3y = 0.5 * (c[1] + a[1]);
        if (
          isBlockedFn(cx, cy) ||
          isBlockedFn(m1x, m1y) ||
          isBlockedFn(m2x, m2y) ||
          isBlockedFn(m3x, m3y)
        ) {
          dropped++;
          continue;
        }
      }
    }
    validTris.push([ia, ib, ic]);
  }
  if (!validTris.length) return { kept: 0, dropped };
  const base = posOut.length / 3;
  for (let i = 0; i < pts.length; i++) {
    posOut.push(pts[i][0], pts[i][1], elevs[i]);
  }
  for (const [ia, ib, ic] of validTris) {
    idxOut.push(base + ia, base + ib, base + ic);
  }
  const skirtDepth = Number(opts?.skirtDepth) || 0;
  if (skirtDepth > 0) {
    for (let i = 0; i < pts.length; i++) {
      const iNext = (i + 1) % pts.length;
      const a = pts[i];
      const b = pts[iNext];
      if (isBlockedFn && (isBlockedFn(a[0], a[1]) || isBlockedFn(b[0], b[1]))) continue;
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.15) continue;
      const za = elevs[i];
      const zb = elevs[iNext];
      const sb = posOut.length / 3;
      posOut.push(
        a[0], a[1], za - skirtDepth,
        b[0], b[1], zb - skirtDepth,
        b[0], b[1], zb,
        a[0], a[1], za,
      );
      idxOut.push(sb, sb + 1, sb + 2, sb, sb + 2, sb + 3);
    }
  }
  return { kept: validTris.length, dropped };
}

function appendWallStrip(pts, height, elevFn, zBaseOffset, posOut, idxOut, uvOut = null, capPosOut = null, capIdxOut = null) {
  if (!pts || pts.length < 2) return;
  let distAcc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 0.25) continue;
    const za = elevFn(ax, ay) + zBaseOffset - 0.18;
    const zb = elevFn(bx, by) + zBaseOffset - 0.18;
    const hTot = height + 0.18;
    const b = posOut.length / 3;
    posOut.push(
      ax, ay, za,
      bx, by, zb,
      bx, by, zb + hTot,
      ax, ay, za + hTot,
    );
    if (uvOut) {
      const u0 = distAcc * 0.25;
      const u1 = (distAcc + len) * 0.25;
      uvOut.push(u0, 0.0, u1, 0.0, u1, 0.92, u0, 0.92);
    }
    idxOut.push(b, b + 1, b + 2, b, b + 2, b + 3);
    if (capPosOut && capIdxOut) {
      const nx = (-(by - ay) / len) * 0.095;
      const ny = ((bx - ax) / len) * 0.095;
      const cb = capPosOut.length / 3;
      const ta = za + hTot + 0.02;
      const tb = zb + hTot + 0.02;
      capPosOut.push(
        ax + nx, ay + ny, ta,
        bx + nx, by + ny, tb,
        bx - nx, by - ny, tb,
        ax - nx, ay - ny, ta,
      );
      capIdxOut.push(cb, cb + 1, cb + 2, cb, cb + 2, cb + 3);
    }
    distAcc += len;
  }
}

function forEachLine(geojson, fn) {
  for (const feat of geojson?.features || []) {
    const g = feat?.geometry;
    if (!g) continue;
    const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    for (const line of lines || []) {
      const local = [];
      for (const c of line || []) {
        if (!Array.isArray(c) || c.length < 2) continue;
        const [x, y] = utmToLocal(c[0], c[1]);
        if (clampInBounds(x, y, 25)) local.push([x, y]);
      }
      if (local.length >= 2) fn(local, feat.properties || {});
    }
  }
}

function forEachPoly(geojson, fn) {
  for (const feat of geojson?.features || []) {
    const g = feat?.geometry;
    if (!g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const poly of polys || []) {
      if (!poly || !poly[0] || poly[0].length < 3) continue;
      const ring = [];
      for (const c of poly[0]) {
        if (!Array.isArray(c) || c.length < 2) continue;
        const [x, y] = utmToLocal(c[0], c[1]);
        ring.push([x, y]);
      }
      if (ring.length >= 3 && ring.some((p) => clampInBounds(p[0], p[1], 10))) {
        fn(ring, feat.properties || {}, feat.id || '');
      }
    }
  }
}

function forEachPoint(geojson, fn) {
  for (const feat of geojson?.features || []) {
    const g = feat?.geometry;
    if (!g) continue;
    const pts = g.type === 'Point' ? [g.coordinates] : g.type === 'MultiPoint' ? g.coordinates : [];
    for (const c of pts || []) {
      if (!Array.isArray(c) || c.length < 2) continue;
      const [x, y] = utmToLocal(c[0], c[1]);
      if (clampInBounds(x, y, 4)) fn(x, y, feat.properties || {});
    }
  }
}

async function fetchLayer(name) {
  try {
    const r = await fetch(`/api/geoportal/layer/${encodeURIComponent(name)}`);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

function zoningColorHex(nome) {
  const n = String(nome || '').toUpperCase();
  if (n.includes('ZEIS')) return 0xf59e0b;
  if (n.includes('ZUR') || n.includes('ZR')) return 0x38bdf8;
  if (n.includes('ZEU') || n.includes('ZE')) return 0xa78bfa;
  if (n.includes('ZAM') || n.includes('ZCS') || n.includes('ZC')) return 0xf97316;
  if (n.includes('ZPA') || n.includes('APP') || n.includes('ZP')) return 0x22c55e;
  if (n.includes('ZI')) return 0xef4444;
  return 0x64748b;
}

export async function createGeoportalLiveLayers({
  renderer = null,
  sampleElev,
  sampleRoadElev,
  isOnRoad,
  isInsideBuilding,
  buildingDistFn = null,
  isSportsCourt = null,
}) {
  const root = new THREE.Group();
  root.name = 'geoportal_itabira_oficial';
  const isProtected = (x, y) => isPointInProtectedRefZone(x, y, 2.2);
  const isOnRoadClear = (x, y) => Boolean(isOnRoad && isOnRoad(x, y));
  // A calçada da esquina Travessa Pardal × Rua Periquito é modelada continuamente em urban.js (evita triângulos sobrepostos)
  const isCornerReplacedWalk = (x, y) => x >= -216.2 && x <= -208.0 && y >= 184.0 && y <= 199.4;
  // Os polígonos municipais de passeio encostam às fachadas e às vezes entram
  // alguns centímetros nas pegadas. Recortar pela footprint evita piso de
  // passeio atravessando paredes/garagens no modelo 3D.
  const isBlockedSidewalk = (x, y) =>
    isOnRoadClear(x, y) ||
    isProtected(x, y) ||
    isCornerReplacedWalk(x, y) ||
    Boolean(isInsideBuilding && isInsideBuilding(x, y, 0.12));

  const postes1kGroup = new THREE.Group();
  postes1kGroup.name = 'gp_postes_1k';
  const energia10kGroup = new THREE.Group();
  energia10kGroup.name = 'gp_energia_10k';
  const passeios1kGroup = new THREE.Group();
  passeios1kGroup.name = 'gp_passeios_1k';
  const muros1kGroup = new THREE.Group();
  muros1kGroup.name = 'gp_muros_1k';
  const arvores1kGroup = new THREE.Group();
  arvores1kGroup.name = 'gp_arvores_1k';
  const saaeGroup = new THREE.Group();
  saaeGroup.name = 'gp_saae_oficial';
  const drenagem1kGroup = new THREE.Group();
  drenagem1kGroup.name = 'gp_drenagem_1k';
  const lotesZoneamentoGroup = new THREE.Group();
  lotesZoneamentoGroup.name = 'gp_lotes_zoneamento';
  const equipamentos1kGroup = new THREE.Group();
  equipamentos1kGroup.name = 'gp_equipamentos_1k';
  const landrunnerPtsGroup = new THREE.Group();
  landrunnerPtsGroup.name = 'gp_landrunner_gps';
  const relevoCortesGroup = new THREE.Group();
  relevoCortesGroup.name = 'gp_relevo_cortes_1k';

  // Visíveis por padrão: elementos físicos reais que aumentam fidedignidade do bairro
  postes1kGroup.visible = true;
  passeios1kGroup.visible = true;
  muros1kGroup.visible = true;
  arvores1kGroup.visible = true;
  equipamentos1kGroup.visible = true;

  // Camadas técnicas/temáticas ligadas via drawer Mapas & Terreno (sem formas abstratas ou manchas sobre a ortofoto)
  relevoCortesGroup.visible = false;
  energia10kGroup.visible = false;
  saaeGroup.visible = false;
  drenagem1kGroup.visible = false;
  lotesZoneamentoGroup.visible = false;
  landrunnerPtsGroup.visible = false;

  root.add(
    postes1kGroup,
    energia10kGroup,
    passeios1kGroup,
    muros1kGroup,
    arvores1kGroup,
    saaeGroup,
    drenagem1kGroup,
    lotesZoneamentoGroup,
    equipamentos1kGroup,
    landrunnerPtsGroup,
    relevoCortesGroup,
  );

  const counts = {};
  const namedStreets = [];

  // Fetch all key official layers in parallel batches
  const [
    postesGeo,
    energia1kGeo,
    energia10kGeo,
    torres10kGeo,
    passeiosGeo,
    canteirosGeo,
    escadariasGeo,
    murosGeo,
    arvoresGeo,
    saaeAguaGeo,
    saaeEsgotoGeo,
    saaePvGeo,
    saaeRegGeo,
    saaeResPtGeo,
    saaeViasGeo,
    dren1kGeo,
    vala1kGeo,
    bueiro10kGeo,
    bueiro1kGeo,
    massaAguaGeo,
    lotesGeo,
    testadasGeo,
    zone2024Geo,
    quadrasGeo,
    bairroGeo,
    piscinasGeo,
    pracasGeo,
    ensinoGeo,
    religGeo,
    saudeGeo,
    marcosGeo,
    landrunnerGeo,
    trechosUrbGeo,
    corte1kGeo,
    aterro1kGeo,
    rocha1kGeo,
    campo1kGeo,
    floresta1kGeo,
    trilha1kGeo,
    trechos230310Geo,
  ] = await Promise.all([
    fetchLayer('edgv_1000_poste_ponto'),
    fetchLayer('edgv_1000_trecho_energia_linha'),
    fetchLayer('edgv_10000_trecho_energia_linha'),
    fetchLayer('edgv_10000_torre_energia_ponto'),
    fetchLayer('edgv_1000_passeio_poligono'),
    fetchLayer('edgv_1000_canteiro_central_poligono'),
    fetchLayer('edgv_1000_escadaria_poligono'),
    fetchLayer('edgv_1000_delimitacao_fisica_linha'),
    fetchLayer('edgv_1000_arvore_isolada_ponto'),
    fetchLayer('sig_saae_rede_agua_ln_a'),
    fetchLayer('sig_saae_rede_esgoto_ln_a'),
    fetchLayer('sig_saae_pv_pt_a'),
    fetchLayer('sig_saae_registros_pt_a'),
    fetchLayer('sig_saae_reservatorio_pt_a'),
    fetchLayer('sig_saae_vias_ln_a'),
    fetchLayer('edgv_1000_trecho_drenagem_linha'),
    fetchLayer('edgv_1000_vala_linha'),
    fetchLayer('edgv_10000_galeria_bueiro_linha'),
    fetchLayer('edgv_1000_galeria_bueiro_linha'),
    fetchLayer('edgv_1000_massa_dagua_poligono'),
    fetchLayer('lotes_completo'),
    fetchLayer('testadas'),
    fetchLayer('Zoneamento_Urbano_2024'),
    fetchLayer('gvw_quadras'),
    fetchLayer('gvw_bairros'),
    fetchLayer('edgv_1000_piscina_poligono'),
    fetchLayer('edgv_1000_praca_poligono'),
    fetchLayer('edgv_1000_edif_ensino_poligono'),
    fetchLayer('edgv_1000_edif_religiosa_poligono'),
    fetchLayer('edgv_1000_edif_saude_poligono'),
    fetchLayer('marcos_rrcm'),
    fetchLayer('fotos_landrunner'),
    fetchLayer('gvw_trechos_urbano'),
    fetchLayer('edgv_1000_corte_poligono'),
    fetchLayer('edgv_1000_aterro_poligono'),
    fetchLayer('edgv_1000_rocha_poligono'),
    fetchLayer('edgv_1000_campo_poligono'),
    fetchLayer('edgv_1000_floresta_poligono'),
    fetchLayer('edgv_1000_trilha_picada_linha'),
    fetchLayer('trechos_230310'),
  ]);

  // Coletar nomes oficiais SAAE e atributos urbanos (iluminação/pavimento/drenagem)
  const streetInfoList = [];
  forEachLine(saaeViasGeo, (pts, props) => {
    if (props.nome) namedStreets.push({ nome: props.nome, pts });
  });
  forEachLine(trechosUrbGeo, (pts, props) => {
    streetInfoList.push({
      nome: props.nome || '',
      iluminacao: props.iluminacao === 'true' || props.iluminacao === true,
      eletricidade: props.eletricidade === 'true' || props.eletricidade === true,
      drenagem: props.drenagem === 'true' || props.drenagem === true,
      esgoto: props.esgoto === 'true' || props.esgoto === true,
      agua: props.agua === 'true' || props.agua === true,
      pts,
    });
  });
  let trechosOficiais = 0;
  forEachLine(trechos230310Geo, (pts, props) => {
    trechosOficiais++;
    const nome = String(props.logradouro || props.nome_log_p || props.nome_log_2 || '').trim();
    if (nome) namedStreets.push({ nome, pts });
    const pav = String(props.desc_pav || '').trim();
    streetInfoList.push({
      nome,
      pavimento: pav,
      iluminacao: /^sim$/i.test(String(props.desc_ilumi || '')),
      eletricidade: /^sim$/i.test(String(props.desc_elet || '')),
      drenagem: /^sim$/i.test(String(props.desc_dren || '')),
      esgoto: /^sim$/i.test(String(props.desc_esgot || '')),
      agua: /^sim$/i.test(String(props.desc_agua || '')),
      fonte: 'trechos_230310',
      pts,
    });
  });
  counts.trechosOficiais = trechosOficiais;

  // 1. POSTES OFICIAIS 1:1000 (GE_POSTE) classificados em sinergia com Street View:
  //    • poste_rua: poste de concreto 8m com braço + luminária rigidamente acoplados para a pista
  //    • padrao_entrada: pilar baixo/eletroduto residencial (~3,5m) com caixa de medidor, sem braço nem fiação pesada
  //    • pilar_suprimido / duplicado_foto: quadras, lotes fundos ou duplicados de postes já modelados por foto
  const roadSegsForPoles = [];
  for (const st of streetInfoList) {
    for (let i = 0; i < st.pts.length - 1; i++) {
      roadSegsForPoles.push({
        ax: st.pts[i][0],
        ay: st.pts[i][1],
        bx: st.pts[i + 1][0],
        by: st.pts[i + 1][1],
        nome: st.nome,
      });
    }
  }
  const classifiedPoles = [];
  for (const feat of postesGeo?.features || []) {
    const geom = feat?.geometry;
    if (!geom || geom.type !== 'Point') continue;
    const [east, north] = geom.coordinates;
    const [rawX, rawY] = utmToLocal(east, north);
    if (!clampInBounds(rawX, rawY) || Math.abs(rawX) > 720 || Math.abs(rawY) > 720) continue;
    const cls = classifyGeoportalPole(
      { objectId: feat.properties?.OBJECTID ?? null, x: rawX, y: rawY },
      {
        roadSegs: roadSegsForPoles,
        bldgDistFn: buildingDistFn,
        isProtectedFn: isProtected,
        isSportsCourtFn: isSportsCourt,
        roadSanitizeFn: (px, py) =>
          sanitizePolePosition(px, py, isOnRoadClear, {
            maxSnapM: 5.5,
            stepM: 0.65,
            angles: 16,
            isProtectedFn: isProtected,
            isBlockedFn: isInsideBuilding ? (bx, by) => isInsideBuilding(bx, by, 0.25) : null,
          }),
      }
    );
    classifiedPoles.push(cls);
  }
  const poleStats = summarizePoleClassification(classifiedPoles);
  const streetPolePts = [];
  const padraoPts = [];
  for (const cp of classifiedPoles) {
    const baseZ = sampleElev(cp.x, cp.y) + 0.08;
    if (cp.kind === 'poste_rua') {
      streetPolePts.push({ ...cp, z: baseZ });
    } else if (cp.kind === 'padrao_entrada') {
      padraoPts.push({ ...cp, z: baseZ });
    }
  }
  counts.postes1k = streetPolePts.length;
  counts.postesRua = poleStats.posteRua;
  counts.padroesEntrada = poleStats.padraoEntrada;
  counts.postesDuplicados = poleStats.duplicadoFoto;
  counts.postesSuprimidos = poleStats.pilarSuprimido;
  counts.postesMovidos = poleStats.movidos;
  counts.postesRemovidos = poleStats.pilarSuprimido + poleStats.duplicadoFoto;

  // 1A. Postes reais de rua (CEMIG) — luminária presa exatamente na ponta do braço, apontando para a rua
  if (streetPolePts.length) {
    const shaftH = 7.8;
    const armLen = 1.45;
    const lampLen = 0.52;

    const shaftGeo = new THREE.CylinderGeometry(0.095, 0.145, shaftH, 7);
    shaftGeo.rotateX(Math.PI / 2);
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xb7b3a9, roughness: 0.9, metalness: 0.05 });
    const shaftInst = new THREE.InstancedMesh(shaftGeo, shaftMat, streetPolePts.length);
    shaftInst.name = 'gp_postes_rua_troncos';
    shaftInst.castShadow = false;
    shaftInst.receiveShadow = true;

    const armGeo = new THREE.BoxGeometry(armLen, 0.085, 0.095);
    const armMat = new THREE.MeshStandardMaterial({ color: 0x6f7276, roughness: 0.65, metalness: 0.42 });
    const armInst = new THREE.InstancedMesh(armGeo, armMat, streetPolePts.length);
    armInst.name = 'gp_postes_rua_bracos';

    const lampGeo = new THREE.BoxGeometry(lampLen, 0.21, 0.11);
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xe6e8ea,
      emissive: 0xffd27a,
      emissiveIntensity: 0.28,
      roughness: 0.35,
      metalness: 0.45,
    });
    const lampInst = new THREE.InstancedMesh(lampGeo, lampMat, streetPolePts.length);
    lampInst.name = 'gp_postes_rua_luminarias';

    const dummy = new THREE.Object3D();
    const wireAnchors = [];
    for (let i = 0; i < streetPolePts.length; i++) {
      const p = streetPolePts[i];
      const asm = computeRigidPoleAssembly(p.x, p.y, p.z, p.yaw, {
        shaftHeight: shaftH,
        armLength: armLen,
        armHeight: shaftH - 0.55,
        lampLen,
        lampHeightOffset: 0.0,
      });
      wireAnchors.push(asm.wireAnchor);

      dummy.position.set(asm.shaft.x, asm.shaft.y, asm.shaft.z);
      dummy.rotation.set(0, 0, p.yaw);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      shaftInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(asm.arm.x, asm.arm.y, asm.arm.z);
      dummy.rotation.set(0, 0, asm.arm.yaw);
      dummy.updateMatrix();
      armInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(asm.lamp.x, asm.lamp.y, asm.lamp.z);
      dummy.rotation.set(0, 0, asm.lamp.yaw);
      dummy.updateMatrix();
      lampInst.setMatrixAt(i, dummy.matrix);
    }
    shaftInst.instanceMatrix.needsUpdate = true;
    armInst.instanceMatrix.needsUpdate = true;
    lampInst.instanceMatrix.needsUpdate = true;
    shaftInst.computeBoundingSphere();
    armInst.computeBoundingSphere();
    lampInst.computeBoundingSphere();
    postes1kGroup.add(shaftInst, armInst, lampInst);

    // Cabos aéreos limpos SOMENTE entre postes de rua colineares (nunca em padrões residenciais)
    const wireVerts = [];
    const seenEdges = new Set();
    for (let i = 0; i < wireAnchors.length; i++) {
      const a = wireAnchors[i];
      const neighbors = [];
      for (let j = 0; j < wireAnchors.length; j++) {
        if (i === j) continue;
        const b = wireAnchors[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= 10 && d <= 38) neighbors.push({ j, d, ux: dx / d, uy: dy / d });
      }
      neighbors.sort((u, v) => u.d - v.d);
      const picked = [];
      for (const nb of neighbors) {
        if (picked.length === 0) {
          picked.push(nb);
        } else if (picked.length === 1) {
          const dot = nb.ux * picked[0].ux + nb.uy * picked[0].uy;
          if (dot <= -0.5) {
            picked.push(nb);
            break;
          }
        }
      }
      for (const nb of picked) {
        const edgeKey = i < nb.j ? `${i}_${nb.j}` : `${nb.j}_${i}`;
        if (seenEdges.has(edgeKey)) continue;
        seenEdges.add(edgeKey);
        const b = wireAnchors[nb.j];
        const segs = 4;
        for (const hOff of [0.0, -0.32]) {
          for (let s = 0; s < segs; s++) {
            const t0 = s / segs;
            const t1 = (s + 1) / segs;
            const sag0 = -0.45 * 4 * t0 * (1 - t0);
            const sag1 = -0.45 * 4 * t1 * (1 - t1);
            wireVerts.push(
              a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0, a.z + (b.z - a.z) * t0 + hOff + sag0,
              a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1, a.z + (b.z - a.z) * t1 + hOff + sag1,
            );
          }
        }
      }
    }
    if (wireVerts.length) {
      const wireGeo = new THREE.BufferGeometry();
      wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
      const wireMat = new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.32 });
      postes1kGroup.add(new THREE.LineSegments(wireGeo, wireMat));
    }
  }

  // 1B. Padrões de entrada residenciais (padrão CEMIG) — pilar fino/eletroduto + caixa de medidor, sem braço de rua
  if (padraoPts.length) {
    const colGeo = new THREE.BoxGeometry(0.16, 0.16, 1.85);
    const colMat = new THREE.MeshStandardMaterial({ color: 0xa8a49c, roughness: 0.92, metalness: 0.04 });
    const colInst = new THREE.InstancedMesh(colGeo, colMat, padraoPts.length);
    colInst.name = 'gp_padroes_cemig_pilares';

    const pipeGeo = new THREE.CylinderGeometry(0.032, 0.036, 3.35, 6);
    pipeGeo.rotateX(Math.PI / 2);
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x8d959e, roughness: 0.45, metalness: 0.65 });
    const pipeInst = new THREE.InstancedMesh(pipeGeo, pipeMat, padraoPts.length);
    pipeInst.name = 'gp_padroes_cemig_mastros';

    const boxGeo = new THREE.BoxGeometry(0.18, 0.28, 0.38);
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.52, metalness: 0.35 });
    const boxInst = new THREE.InstancedMesh(boxGeo, boxMat, padraoPts.length);
    boxInst.name = 'gp_padroes_cemig_caixas';

    const dummy = new THREE.Object3D();
    for (let i = 0; i < padraoPts.length; i++) {
      const p = padraoPts[i];
      const ux = Math.cos(p.yaw);
      const uy = Math.sin(p.yaw);

      dummy.position.set(p.x, p.y, p.z + 0.925);
      dummy.rotation.set(0, 0, p.yaw);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      colInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y, p.z + 1.675);
      dummy.updateMatrix();
      pipeInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x + ux * 0.12, p.y + uy * 0.12, p.z + 1.48);
      dummy.updateMatrix();
      boxInst.setMatrixAt(i, dummy.matrix);
    }
    colInst.instanceMatrix.needsUpdate = true;
    pipeInst.instanceMatrix.needsUpdate = true;
    boxInst.instanceMatrix.needsUpdate = true;
    colInst.computeBoundingSphere();
    pipeInst.computeBoundingSphere();
    boxInst.computeBoundingSphere();
    postes1kGroup.add(colInst, pipeInst, boxInst);
  }

  // 2. LINHAS E TORRES DE ENERGIA OFICIAIS (Geoportal 1:1000 & 1:10000)
  const enVerts = [];
  forEachLine(energia1kGeo, (pts) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      enVerts.push(a[0], a[1], sampleElev(a[0], a[1]) + 11.5, b[0], b[1], sampleElev(b[0], b[1]) + 11.5);
    }
  });
  forEachLine(energia10kGeo, (pts) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      enVerts.push(a[0], a[1], sampleElev(a[0], a[1]) + 12.2, b[0], b[1], sampleElev(b[0], b[1]) + 12.2);
    }
  });
  if (enVerts.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(enVerts, 3));
    energia10kGroup.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.72 })));
  }
  const towerPts = [];
  forEachPoint(torres10kGeo, (x, y) => towerPts.push({ x, y, z: sampleElev(x, y) }));
  counts.torresEnergia = towerPts.length;
  if (towerPts.length) {
    const tGeo = new THREE.CylinderGeometry(0.28, 1.05, 13.5, 4);
    tGeo.rotateX(Math.PI / 2);
    const tMat = new THREE.MeshStandardMaterial({ color: 0xd97706, wireframe: true, roughness: 0.5 });
    const tInst = new THREE.InstancedMesh(tGeo, tMat, towerPts.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < towerPts.length; i++) {
      dummy.position.set(towerPts[i].x, towerPts[i].y, towerPts[i].z + 6.75);
      dummy.updateMatrix();
      tInst.setMatrixAt(i, dummy.matrix);
    }
    tInst.instanceMatrix.needsUpdate = true;
    energia10kGroup.add(tInst);
  }

  // 3. CALÇADAS OFICIAIS 1:1000 (271 polígonos) + CANTEIROS + ESCADARIAS — recortados fora da pista e zona protegida
  const swPos = [], swIdx = [];
  let swCount = 0;
  let triCalcadasRemovidos = 0;
  const swOpts = {
    relaxedBlock: false,
    skirtDepth: 0.65,
    subdivideStep: 4.0,
    filterBadTris: true,
    strictRoadFn: isOnRoadClear,
  };
  forEachPoly(passeiosGeo, (ring) => {
    const res = appendFlatPoly(ring, sampleRoadElev, 0.375, swPos, swIdx, isBlockedSidewalk, swOpts);
    if (res.kept > 0) swCount++;
    triCalcadasRemovidos += res.dropped;
  });
  forEachPoly(canteirosGeo, (ring) => {
    const c = computeRingCentroid(ring);
    if (isInsidePracaJoaoDeBarro(c.x, c.y, 1.0)) return;
    const res = appendFlatPoly(ring, sampleRoadElev, 0.40, swPos, swIdx, isBlockedSidewalk, swOpts);
    triCalcadasRemovidos += res.dropped;
  });
  counts.passeios1k = swCount;
  counts.triCalcadasRemovidos = triCalcadasRemovidos;
  if (swPos.length) {
    const swMesh = new THREE.Mesh(
      buildGeometryFromBuffers(swPos, null, null, swIdx),
      new THREE.MeshStandardMaterial({
        color: 0xc9c4bc,
        roughness: 0.92,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    swMesh.name = 'gp_calcadas_limpas';
    swMesh.receiveShadow = true;
    passeios1kGroup.add(swMesh);
  }
  const stPos = [], stIdx = [];
  let escCount = 0;
  forEachPoly(escadariasGeo, (ring) => {
    const res = appendFlatPoly(ring, sampleRoadElev, 0.39, stPos, stIdx, isProtected);
    if (res.kept > 0) escCount++;
  });
  counts.escadarias1k = escCount;
  if (stPos.length) {
    passeios1kGroup.add(
      new THREE.Mesh(
        buildGeometryFromBuffers(stPos, null, null, stIdx),
        new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85, side: THREE.DoubleSide }),
      ),
    );
  }

  // 4. MUROS & ALINHAMENTOS PREDIAIS 1:1000 — recortados fora da pista e com textura PBR + capeamento
  const wallPos = [], wallUv = [], wallIdx = [], wallCapPos = [], wallCapIdx = [];
  let muroCount = 0;
  let murosRecortados = 0;
  forEachLine(murosGeo, (pts) => {
    const runs = filterNonRoadWallSegments(pts, isOnRoadClear, isProtected, 1.4);
    if (!runs.length) {
      murosRecortados++;
      return;
    }
    for (const run of runs) {
      muroCount++;
      const stepPts = run.length > 60 ? run.filter((_, i) => i % 2 === 0 || i === run.length - 1) : run;
      appendWallStrip(stepPts, 1.32, sampleElev, 0.14, wallPos, wallIdx, wallUv, wallCapPos, wallCapIdx);
    }
  });
  counts.muros1k = muroCount;
  counts.murosRecortados = murosRecortados;
  if (wallPos.length) {
    const wallMaps = renderer ? makeContinuousMasonryWallPbrMaps(renderer) : null;
    const wMat = wallMaps
      ? new THREE.MeshStandardMaterial({
          map: wallMaps.map,
          normalMap: wallMaps.normalMap,
          normalScale: new THREE.Vector2(0.7, 0.7),
          color: 0xdcd7ce,
          roughness: 0.94,
          metalness: 0.02,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshStandardMaterial({ color: 0xbcb6aa, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide });
    const wMesh = new THREE.Mesh(buildGeometryFromBuffers(wallPos, wallUv, null, wallIdx), wMat);
    wMesh.name = 'gp_muros_limpos';
    wMesh.castShadow = true;
    wMesh.receiveShadow = true;
    muros1kGroup.add(wMesh);
    if (wallCapPos.length) {
      const capMesh = new THREE.Mesh(
        buildGeometryFromBuffers(wallCapPos, null, null, wallCapIdx),
        new THREE.MeshStandardMaterial({ color: 0x9b958b, roughness: 0.92, side: THREE.DoubleSide }),
      );
      capMesh.name = 'gp_muros_capeamento';
      capMesh.receiveShadow = true;
      muros1kGroup.add(capMesh);
    }
  }

  // 5. ÁRVORES ISOLADAS OFICIAIS 1:1000 — troncos ramificados e copas de folhagem em camadas (zero poliedros)
  const treePts = [];
  forEachPoint(arvoresGeo, (x, y) => {
    if (isOnRoadClear(x, y) || isProtected(x, y)) return;
    treePts.push({ x, y, z: sampleElev(x, y) + 0.04 });
  });
  counts.arvores1k = treePts.length;
  if (treePts.length) {
    const forestGroup = buildInstancedForestGroup(treePts, {
      renderer,
      namePrefix: 'gp_arvores_compostas',
      allowPalm: true,
      allowBlossom: true,
      allowShrub: true,
      castShadow: true,
      receiveShadow: true,
    });
    arvores1kGroup.add(forestGroup);
  }

  // 6. REDE SAAE (Água, Esgoto, Poços de Visita / Tampões, Registros, Reservatórios)
  const aguaPos = [], aguaIdx = [];
  let aguaCount = 0;
  forEachLine(saaeAguaGeo, (pts) => {
    aguaCount++;
    appendLineRibbon(pts, 0.42, sampleRoadElev, 0.48, aguaPos, aguaIdx);
  });
  counts.saaeAgua = aguaCount;
  if (aguaPos.length) {
    saaeGroup.add(
      new THREE.Mesh(
        buildGeometryFromBuffers(aguaPos, null, null, aguaIdx),
        new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.86, side: THREE.DoubleSide }),
      ),
    );
  }
  const esgPos = [], esgIdx = [];
  let esgCount = 0;
  forEachLine(saaeEsgotoGeo, (pts) => {
    esgCount++;
    appendLineRibbon(pts, 0.44, sampleRoadElev, 0.44, esgPos, esgIdx);
  });
  counts.saaeEsgoto = esgCount;
  if (esgPos.length) {
    saaeGroup.add(
      new THREE.Mesh(
        buildGeometryFromBuffers(esgPos, null, null, esgIdx),
        new THREE.MeshBasicMaterial({ color: 0xd97706, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
      ),
    );
  }
  const pvPts = [];
  forEachPoint(saaePvGeo, (x, y) => pvPts.push({ x, y, z: sampleRoadElev(x, y) + 0.36 }));
  counts.saaePv = pvPts.length;
  if (pvPts.length) {
    const pvGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.08, 10);
    pvGeo.rotateX(Math.PI / 2);
    const pvMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.45 });
    const pvInst = new THREE.InstancedMesh(pvGeo, pvMat, pvPts.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pvPts.length; i++) {
      dummy.position.set(pvPts[i].x, pvPts[i].y, pvPts[i].z);
      dummy.updateMatrix();
      pvInst.setMatrixAt(i, dummy.matrix);
    }
    pvInst.instanceMatrix.needsUpdate = true;
    saaeGroup.add(pvInst);
  }
  const regPts = [];
  forEachPoint(saaeRegGeo, (x, y) => regPts.push({ x, y, z: sampleRoadElev(x, y) + 0.6 }));
  forEachPoint(saaeResPtGeo, (x, y) => regPts.push({ x, y, z: sampleElev(x, y) + 2.5, big: true }));
  for (const r of regPts) {
    const m = new THREE.Mesh(
      r.big ? new THREE.CylinderGeometry(3.2, 3.2, 4.5, 16) : new THREE.SphereGeometry(0.6, 8, 8),
      new THREE.MeshStandardMaterial({ color: r.big ? 0x0284c7 : 0x38bdf8, roughness: 0.4 }),
    );
    if (r.big) m.rotation.x = Math.PI / 2;
    m.position.set(r.x, r.y, r.z);
    saaeGroup.add(m);
  }

  // 7. DRENAGEM, VALAS, BUEIROS & MASSAS D'ÁGUA 1:1000
  const drenPos = [], drenIdx = [];
  let drenCount = 0;
  for (const geo of [dren1kGeo, vala1kGeo, bueiro10kGeo, bueiro1kGeo]) {
    forEachLine(geo, (pts) => {
      drenCount++;
      appendLineRibbon(pts, 0.72, sampleElev, 0.36, drenPos, drenIdx);
    });
  }
  forEachPoly(massaAguaGeo, (ring) => {
    appendFlatPoly(ring, sampleElev, 0.32, drenPos, drenIdx);
  });
  counts.drenagem1k = drenCount;
  if (drenPos.length) {
    drenagem1kGroup.add(
      new THREE.Mesh(
        buildGeometryFromBuffers(drenPos, null, null, drenIdx),
        new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
      ),
    );
  }

  // 8. LOTES, TESTADAS, QUADRAS & ZONEAMENTO URBANO 2024
  const lotVerts = [];
  let lotCount = 0;
  forEachPoly(lotesGeo, (ring) => {
    lotCount++;
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i + 1];
      lotVerts.push(a[0], a[1], sampleElev(a[0], a[1]) + 0.42, b[0], b[1], sampleElev(b[0], b[1]) + 0.42);
    }
  });
  forEachLine(testadasGeo, (pts) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      lotVerts.push(a[0], a[1], sampleElev(a[0], a[1]) + 0.48, b[0], b[1], sampleElev(b[0], b[1]) + 0.48);
    }
  });
  forEachPoly(quadrasGeo, (ring) => {
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i + 1];
      lotVerts.push(a[0], a[1], sampleElev(a[0], a[1]) + 0.55, b[0], b[1], sampleElev(b[0], b[1]) + 0.55);
    }
  });
  counts.lotes = lotCount;
  if (lotVerts.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(lotVerts, 3));
    lotesZoneamentoGroup.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.72 })));
  }
  const bVerts = [];
  forEachPoly(bairroGeo, (ring) => {
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i + 1];
      bVerts.push(a[0], a[1], sampleElev(a[0], a[1]) + 1.2, b[0], b[1], sampleElev(b[0], b[1]) + 1.2);
    }
  });
  if (bVerts.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bVerts, 3));
    lotesZoneamentoGroup.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 })));
  }
  let zCount = 0;
  forEachPoly(zone2024Geo, (ring, props) => {
    zCount++;
    const pArr = [], iArr = [];
    appendFlatPoly(ring, sampleElev, 0.25, pArr, iArr);
    if (!pArr.length) return;
    lotesZoneamentoGroup.add(
      new THREE.Mesh(
        buildGeometryFromBuffers(pArr, null, null, iArr),
        new THREE.MeshBasicMaterial({
          color: zoningColorHex(props.nome),
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
  });
  counts.zoneamento2024 = zCount;

  // 9. PISCINAS, PRAÇAS, ESCOLAS, IGREJAS, SAÚDE & MARCOS RRCM 1:1000
  const poolPos = [], poolIdx = [];
  let poolCount = 0;
  forEachPoly(piscinasGeo, (ring) => {
    poolCount++;
    appendFlatPoly(ring, sampleElev, 0.36, poolPos, poolIdx);
  });
  counts.piscinas1k = poolCount;
  if (poolPos.length) {
    equipamentos1kGroup.add(
      new THREE.Mesh(
        buildGeometryFromBuffers(poolPos, null, null, poolIdx),
        new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.14, metalness: 0.25, side: THREE.DoubleSide }),
      ),
    );
  }
  const pracaPos = [], pracaIdx = [];
  let pracaJoaoDeBarroBuilt = false;
  let pracaLuizLottBuilt = false;
  let pracaPintassilgoBuilt = false;
  forEachPoly(pracasGeo, (ring, props, featId) => {
    if (isPracaJoaoDeBarroFeature(featId, props)) {
      const jbGroup = buildPracaJoaoDeBarro(ring, sampleRoadElev);
      if (jbGroup) {
        equipamentos1kGroup.add(jbGroup);
        pracaJoaoDeBarroBuilt = true;
        return;
      }
    }
    if (isPracaLuizLottFeature(featId, props)) {
      const llGroup = buildPracaLuizLott(ring, sampleRoadElev);
      if (llGroup) {
        equipamentos1kGroup.add(llGroup);
        pracaLuizLottBuilt = true;
        return;
      }
    }
    if (isPracaPintassilgoFeature(featId, props)) {
      const ptGroup = buildPracaPintassilgo(ring, sampleRoadElev);
      if (ptGroup) {
        equipamentos1kGroup.add(ptGroup);
        pracaPintassilgoBuilt = true;
        return;
      }
    }
    appendFlatPoly(ring, sampleElev, 0.30, pracaPos, pracaIdx);
  });
  counts.pracaJoaoDeBarro = pracaJoaoDeBarroBuilt ? 1 : 0;
  counts.pracaLuizLott = pracaLuizLottBuilt ? 1 : 0;
  counts.pracaPintassilgo = pracaPintassilgoBuilt ? 1 : 0;
  if (pracaPos.length) {
    equipamentos1kGroup.add(
      new THREE.Mesh(
        buildGeometryFromBuffers(pracaPos, null, null, pracaIdx),
        new THREE.MeshStandardMaterial({ color: 0x4d7c43, roughness: 0.9, side: THREE.DoubleSide }),
      ),
    );
  }
  // Polígonos temáticos translúcidos (igrejas, escolas, saúde) vão para a camada temática oculta por padrão
  for (const [geo, col] of [
    [ensinoGeo, 0x3b82f6],
    [religGeo, 0xa855f7],
    [saudeGeo, 0xef4444],
  ]) {
    const pA = [], iA = [];
    forEachPoly(geo, (ring) => appendFlatPoly(ring, sampleElev, 0.42, pA, iA));
    if (pA.length) {
      lotesZoneamentoGroup.add(
        new THREE.Mesh(
          buildGeometryFromBuffers(pA, null, null, iA),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false }),
        ),
      );
    }
  }
  // Marcos geodésicos RRCM (octaedros flutuantes removidos conforme solicitação do usuário)
  void marcosGeo;

  // 10. PONTOS GPS LANDRUNNER (3.373 amostras altimétricas de rua)
  const lrCoords = [];
  forEachPoint(landrunnerGeo, (x, y) => {
    lrCoords.push(x, y, sampleRoadElev(x, y) + 0.65);
  });
  counts.landrunner = lrCoords.length / 3;
  if (lrCoords.length) {
    const ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute('position', new THREE.Float32BufferAttribute(lrCoords, 3));
    landrunnerPtsGroup.add(new THREE.Points(ptGeo, new THREE.PointsMaterial({ color: 0x22d3ee, size: 1.5, sizeAttenuation: true })));
  }

  // 11. RELEVO, CORTES, ATERROS, ROCHAS, MATAS, CAMPOS & TRILHAS 1:1000
  const isBlockedTerrainOverlay = (x, y) => isOnRoadClear(x, y) || isProtected(x, y);
  const addOverlayPolySet = (geo, zOff, matOpts, targetGrp, filterFn = null, blockFn = null) => {
    const pos = [], idx = [];
    let count = 0;
    forEachPoly(geo, (ring, props) => {
      if (filterFn && !filterFn(props)) return;
      count++;
      appendFlatPoly(ring, sampleElev, zOff, pos, idx, blockFn);
    });
    if (pos.length) {
      const m = new THREE.Mesh(
        buildGeometryFromBuffers(pos, null, null, idx),
        new THREE.MeshStandardMaterial({
          roughness: 0.94,
          metalness: 0.02,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
          ...matOpts,
        }),
      );
      m.receiveShadow = true;
      targetGrp.add(m);
    }
    return count;
  };
  counts.cortes1k = addOverlayPolySet(
    corte1kGeo,
    0.10,
    { color: 0x8f6f4e, transparent: true, opacity: 0.58, depthWrite: false },
    relevoCortesGroup,
    null,
    isBlockedTerrainOverlay,
  );
  counts.aterros1k = addOverlayPolySet(
    aterro1kGeo,
    0.09,
    { color: 0x7d7463, transparent: true, opacity: 0.55, depthWrite: false },
    relevoCortesGroup,
    null,
    isBlockedTerrainOverlay,
  );
  counts.rochas1k = addOverlayPolySet(
    rocha1kGeo,
    0.14,
    { color: 0x8c8a84, roughness: 0.96, transparent: true, opacity: 0.36, depthWrite: false },
    relevoCortesGroup,
    null,
    isBlockedTerrainOverlay,
  );
  counts.florestas1k = addOverlayPolySet(
    floresta1kGeo,
    0.11,
    { color: 0x2f5a30, transparent: true, opacity: 0.50, depthWrite: false },
    arvores1kGroup,
    null,
    isBlockedTerrainOverlay,
  );
  const camposLimpos = addOverlayPolySet(
    campo1kGeo,
    0.05,
    { color: 0x567340, transparent: true, opacity: 0.24, depthWrite: false },
    relevoCortesGroup,
    (p) => String(p.LAYER || '').includes('LIMPO'),
    isBlockedTerrainOverlay,
  );
  const camposSujos = addOverlayPolySet(
    campo1kGeo,
    0.04,
    { color: 0x6b6f40, transparent: true, opacity: 0.22, depthWrite: false },
    relevoCortesGroup,
    (p) => !String(p.LAYER || '').includes('LIMPO'),
    isBlockedTerrainOverlay,
  );
  counts.campos1k = camposLimpos + camposSujos;

  const trilhaPos = [], trilhaIdx = [];
  let trilhasCount = 0;
  forEachLine(trilha1kGeo, (pts) => {
    const clean = [];
    for (const [tx, ty] of pts) {
      if (isBlockedTerrainOverlay(tx, ty)) {
        if (clean.length >= 2) {
          appendLineRibbon(clean, 0.55, sampleElev, 0.14, trilhaPos, trilhaIdx);
          trilhasCount++;
        }
        clean.length = 0;
      } else {
        clean.push([tx, ty]);
      }
    }
    if (clean.length >= 2) {
      appendLineRibbon(clean, 0.55, sampleElev, 0.14, trilhaPos, trilhaIdx);
      trilhasCount++;
    }
  });
  counts.trilhas1k = trilhasCount;
  if (trilhaPos.length) {
    passeios1kGroup.add(
      new THREE.Mesh(
        buildGeometryFromBuffers(trilhaPos, null, null, trilhaIdx),
        new THREE.MeshStandardMaterial({
          color: 0x9c8260,
          roughness: 0.96,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
  }

  return {
    root,
    counts,
    namedStreets,
    streetInfoList,
    groups: {
      postes1kGroup,
      energia10kGroup,
      passeios1kGroup,
      muros1kGroup,
      arvores1kGroup,
      saaeGroup,
      drenagem1kGroup,
      lotesZoneamentoGroup,
      equipamentos1kGroup,
      landrunnerPtsGroup,
      relevoCortesGroup,
    },
  };
}
