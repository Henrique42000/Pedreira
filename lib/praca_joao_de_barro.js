// Layout puro e helpers espaciais da Praça João de Barro (Rotatória BR-120 / MG-462 × Rua João de Barro)

export const PRACA_JB_CENTER_LOCAL = { x: -363.26, y: -73.83 };
export const PRACA_JB_LAT = -19.595068;
export const PRACA_JB_LON = -43.197264;
// Alinhamento da BR-120 / MG-462 (WSW -> ENE, ~22° CCW em coordenadas locais)
export const PRACA_JB_BR_ANGLE_RAD = 0.39;
export const PRACA_JB_ISLAND_CLEAR_RADIUS = 7.4;

export const PRACA_JB_TELEPORT = {
  nome: 'Praça João de Barro (Ponto BR)',
  x: -353.5,
  z: 86.2,
  lookX: -363.26,
  lookZ: 73.83,
};

export function isPracaJoaoDeBarroFeature(id, props) {
  const idStr = String(id || '');
  const nome = String(props?.Nome || props?.NOME || props?.nome || '').toUpperCase();
  return idStr.endsWith('edgv_1000_praca_poligono.17') || props?.OBJECTID === 17 || nome.includes('JOÃO DE BARRO') || nome.includes('JOAO DE BARRO');
}

export function isInsidePracaJoaoDeBarro(x, y, margin = 0) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const dx = x - PRACA_JB_CENTER_LOCAL.x;
  const dy = y - PRACA_JB_CENTER_LOCAL.y;
  const r = PRACA_JB_ISLAND_CLEAR_RADIUS + Math.max(0, Number(margin) || 0);
  return dx * dx + dy * dy <= r * r;
}

export function computeRingCentroid(ring) {
  if (!Array.isArray(ring) || !ring.length) {
    return { x: PRACA_JB_CENTER_LOCAL.x, y: PRACA_JB_CENTER_LOCAL.y };
  }
  const pts = ring.length > 1 &&
    Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) < 0.05
    ? ring.slice(0, -1)
    : ring;
  let sx = 0;
  let sy = 0;
  for (const p of pts) {
    sx += p[0];
    sy += p[1];
  }
  return { x: sx / pts.length, y: sy / pts.length };
}

export function sanitizePracaRing(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return [];
  const pts = ring.slice();
  const last = pts[pts.length - 1];
  if (Math.hypot(pts[0][0] - last[0], pts[0][1] - last[1]) < 0.05) {
    pts.pop();
  }
  // Remove micro-segmentos duplicados para garantir meio-fio limpo e contínuo
  const clean = [];
  for (const p of pts) {
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) >= 0.18) {
      clean.push([Number(p[0]), Number(p[1])]);
    }
  }
  if (clean.length >= 3) {
    const first = clean[0];
    const end = clean[clean.length - 1];
    if (Math.hypot(first[0] - end[0], first[1] - end[1]) < 0.18) {
      clean.pop();
    }
  }
  return clean;
}

export function ensureCCWRing(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return ring;
  let area2 = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    area2 += a[0] * b[1] - b[0] * a[1];
  }
  return area2 < 0 ? ring.slice().reverse() : ring.slice();
}

export function sampleRingOffset(ring, center, scale = 0.84) {
  return ring.map(([x, y]) => [
    center.x + (x - center.x) * scale,
    center.y + (y - center.y) * scale,
  ]);
}

function pointAtPolar(center, angleRad, radius) {
  return {
    x: center.x + Math.cos(angleRad) * radius,
    y: center.y + Math.sin(angleRad) * radius,
  };
}

// Gera plano geométrico fiel às fotos do Street View da Praça João de Barro:
// - Ilha cimentada com meio-fio contínuo seguindo o polígono oficial 1:1000
// - Mureta circular terracota com árvore frondosa no centro
// - Abrigo tubular vermelho-vinho na face sul/sudeste voltado para a BR-120
// - 2 mesas redondas de concreto com 4 banquinhos cada (sudoeste e leste)
// - Canteiros perimetrais com capim/arbustos (oeste, norte e leste) com acessos livres
// - 2 bancos de concreto, poste de iluminação e lixeira
export function buildPracaJoaoDeBarroPlan(rawRing) {
  const cleanRing = ensureCCWRing(sanitizePracaRing(rawRing));
  const center = computeRingCentroid(cleanRing);
  const brAngle = PRACA_JB_BR_ANGLE_RAD;
  const brOutX = Math.sin(brAngle); // aponta para Sul/Sudeste (em direção à BR-120)
  const brOutY = -Math.cos(brAngle);

  // Abrigo de ônibus alinhado à borda sul/sudeste voltado para a BR-120
  const shelterPos = {
    x: center.x + Math.cos(brAngle) * 1.15 + brOutX * 2.95,
    y: center.y + Math.sin(brAngle) * 1.15 + brOutY * 2.95,
  };

  // Placa oficial de ponto de ônibus próxima à ponta oeste do abrigo (visível a quem vem pela BR)
  const busSignPos = {
    x: shelterPos.x - Math.cos(brAngle) * 1.85 + brOutX * 0.55,
    y: shelterPos.y - Math.sin(brAngle) * 1.85 + brOutY * 0.55,
  };

  // Canteiros curvos de vegetação (ângulos em radianos a partir de +X / Leste, CCW)
  const planterArcs = [
    { name: 'oeste', startRad: 2.38, endRad: 3.92, innerR: 2.75, outerR: 4.55 },
    { name: 'norte', startRad: 0.72, endRad: 1.98, innerR: 2.85, outerR: 4.35 },
    { name: 'leste', startRad: -0.35, endRad: 0.36, innerR: 2.85, outerR: 4.45 },
  ];

  // Duas mesas redondas de concreto com 4 banquinhos (como nas fotos reais do Street View)
  const tables = [
    { name: 'mesa_sudoeste', ...pointAtPolar(center, -2.28, 2.35), stoolR: 0.78 },
    { name: 'mesa_leste', ...pointAtPolar(center, -0.18, 2.28), stoolR: 0.78 },
  ];

  // Dois bancos baixos de concreto encostados nos canteiros oeste e norte
  const benches = [
    { name: 'banco_oeste', ...pointAtPolar(center, 2.95, 2.55), rotZ: 2.95 + Math.PI * 0.5 },
    { name: 'banco_norte', ...pointAtPolar(center, 1.35, 2.60), rotZ: 1.35 + Math.PI * 0.5 },
  ];

  // Poste fino metálico de praça + lixeira amarela próxima à mesa leste/abrigo
  const lampPost = { ...pointAtPolar(center, -2.75, 3.35) };
  const trashBin = {
    x: shelterPos.x + Math.cos(brAngle) * 1.75 - brOutX * 0.55,
    y: shelterPos.y + Math.sin(brAngle) * 1.75 - brOutY * 0.55,
  };

  return {
    center,
    ring: cleanRing,
    brAngle,
    brOutNormal: { x: brOutX, y: brOutY },
    treeRing: {
      x: center.x,
      y: center.y,
      innerR: 0.92,
      outerR: 1.32,
      height: 0.48,
      wingAngle: brAngle - 0.15,
    },
    shelter: {
      x: shelterPos.x,
      y: shelterPos.y,
      angle: brAngle,
      length: 3.15,
      depth: 1.35,
      height: 2.42,
    },
    busSign: {
      x: busSignPos.x,
      y: busSignPos.y,
      angle: brAngle,
    },
    planterArcs,
    tables,
    benches,
    lampPost,
    trashBin,
  };
}
