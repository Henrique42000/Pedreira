// Layouts puros, ajuste de plano topográfico e metadados das praças oficiais de Pedreira
import {
  sanitizePracaRing,
  ensureCCWRing,
  computeRingCentroid,
} from './praca_joao_de_barro.js';

export const PRACA_LUIZ_LOTT_TELEPORT = {
  nome: 'Praça Luiz Lott (Academia & Ponto)',
  x: 61.5,
  z: -99.5,
  lookX: 80.5,
  lookZ: -98.5,
};

export const PRACA_PINTASSILGO_TELEPORT = {
  nome: 'Praça Rua Pintassilgo (Academia)',
  x: -443.5,
  z: 261.0,
  lookX: -444.5,
  lookZ: 278.5,
};

export function isPracaLuizLottFeature(id, props) {
  const idStr = String(id || '');
  const nome = String(props?.Nome || props?.NOME || props?.nome || '').toUpperCase();
  return idStr.endsWith('edgv_1000_praca_poligono.64') || props?.OBJECTID === 64 || nome.includes('LUIZ LOTT');
}

export function isPracaPintassilgoFeature(id, props) {
  const idStr = String(id || '');
  const nome = String(props?.Nome || props?.NOME || props?.nome || '').toUpperCase();
  return idStr.endsWith('edgv_1000_praca_poligono.75') || props?.OBJECTID === 75 || nome === 'PRAÇA';
}

// Caixas delimitadoras aproximadas em coordenadas locais (x leste, y norte) para filtrar
// árvores genéricas e quadras antigas sobrepostas às praças modeladas manualmente.
export function isInsidePracaLuizLott(x, y, margin = 0) {
  return x >= 70.5 - margin && x <= 93.5 + margin && y >= 81.5 - margin && y <= 114.5 + margin;
}

export function isInsidePracaPintassilgo(x, y, margin = 0) {
  return x >= -456.5 - margin && x <= -430.5 + margin && y >= -293.0 - margin && y <= -264.5 + margin;
}

// Ajusta um plano z = a + b*(x-cx) + c*(y-cy) por mínimos quadrados aos vértices do polígono
// com inclinação limitada para praças em ladeira acompanharem a rua sem afundar nem formar paredões altos.
export function fitPlazaPlane(ring, elevFn, opts = {}) {
  const center = computeRingCentroid(ring);
  const curbLift = Number.isFinite(opts.curbLift) ? opts.curbLift : 0.42;
  const maxSlope = Number.isFinite(opts.maxSlope) ? opts.maxSlope : 0.14;
  if (!Array.isArray(ring) || ring.length < 3) {
    const z0 = elevFn(center.x, center.y) + curbLift;
    return { cx: center.x, cy: center.y, a: z0, b: 0, c: 0, sample: () => z0 };
  }
  const samples = ring.map(([x, y]) => ({
    dx: x - center.x,
    dy: y - center.y,
    z: elevFn(x, y),
  }));
  let s1 = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0, sz = 0, sxz = 0, syz = 0;
  for (const s of samples) {
    s1 += 1;
    sx += s.dx;
    sy += s.dy;
    sxx += s.dx * s.dx;
    sxy += s.dx * s.dy;
    syy += s.dy * s.dy;
    sz += s.z;
    sxz += s.dx * s.z;
    syz += s.dy * s.z;
  }
  // Resolve sistema normal 3x3 por eliminação Gaussiana simples
  const m = [
    [s1, sx, sy, sz],
    [sx, sxx, sxy, sxz],
    [sy, sxy, syy, syz],
  ];
  let a = sz / s1;
  let b = 0;
  let c = 0;
  try {
    for (let col = 0; col < 3; col++) {
      let pivot = col;
      for (let r = col + 1; r < 3; r++) {
        if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
      }
      if (Math.abs(m[pivot][col]) < 1e-8) throw new Error('singular');
      if (pivot !== col) [m[col], m[pivot]] = [m[pivot], m[col]];
      for (let r = col + 1; r < 3; r++) {
        const f = m[r][col] / m[col][col];
        for (let k = col; k < 4; k++) m[r][k] -= f * m[col][k];
      }
    }
    const sol = [0, 0, 0];
    for (let r = 2; r >= 0; r--) {
      let sum = m[r][3];
      for (let k = r + 1; k < 3; k++) sum -= m[r][k] * sol[k];
      sol[r] = sum / m[r][r];
    }
    a = sol[0];
    b = Math.max(-maxSlope, Math.min(maxSlope, sol[1]));
    c = Math.max(-maxSlope, Math.min(maxSlope, sol[2]));
  } catch {
    a = sz / s1;
    b = 0;
    c = 0;
  }
  // Eleva o plano para que nenhum ponto da borda fique abaixo do asfalto da rua
  let minClear = Infinity;
  for (const s of samples) {
    const pz = a + b * s.dx + c * s.dy;
    const clear = pz - s.z;
    if (clear < minClear) minClear = clear;
  }
  const shift = Math.max(0, curbLift - minClear);
  const aFinal = a + shift;
  return {
    cx: center.x,
    cy: center.y,
    a: aFinal,
    b,
    c,
    sample: (x, y) => aFinal + b * (x - center.x) + c * (y - center.y),
  };
}

export function pointInPolygon2D(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Praça Luiz Lott (511 m²): piso intertravado, abrigo vermelho em T voltado à rua oeste,
// academia ao ar livre laranja/preto, 3 mesas com banquinhos quadrados, lixeiras laranja e 3 árvores.
export function buildPracaLuizLottPlan(rawRing) {
  const cleanRing = ensureCCWRing(sanitizePracaRing(rawRing));
  const center = computeRingCentroid(cleanRing);
  const westAngle = -1.36; // tangente da guia oeste (~ -78°); normal frontal aponta para oeste (-X)
  return {
    name: 'Praça Luiz Lott',
    center,
    ring: cleanRing,
    shelter: { x: 74.6, y: 100.8, angle: westAngle, length: 3.35, depth: 1.95, height: 2.52 },
    benches: [
      { x: 74.1, y: 101.9, rotZ: westAngle },
      { x: 73.7, y: 99.6, rotZ: westAngle },
      { x: 78.2, y: 88.8, rotZ: 0.25 },
    ],
    gym: [
      { kind: 'walker', x: 82.0, y: 101.6, rotZ: 0.35 },
      { kind: 'wheel', x: 84.4, y: 103.8, rotZ: 0.2 },
      { kind: 'rider', x: 85.4, y: 100.4, rotZ: -0.25 },
      { kind: 'ski', x: 82.6, y: 97.8, rotZ: 0.5 },
    ],
    tables: [
      { x: 79.0, y: 106.8 },
      { x: 77.6, y: 94.2 },
      { x: 80.5, y: 91.6 },
    ],
    trashBins: [
      { x: 76.2, y: 106.2 },
      { x: 80.4, y: 96.4 },
    ],
    trees: [
      { x: 77.0, y: 109.6, scale: 1.15, flowering: false },
      { x: 82.8, y: 108.4, scale: 1.05, flowering: false },
      { x: 76.8, y: 91.2, scale: 0.96, flowering: true },
    ],
    lamps: [
      { x: 77.4, y: 98.8, rotZ: 0.2 },
    ],
    gardenBeds: [
      { x: 77.8, y: 87.6, w: 5.8, d: 3.4, rotZ: 0.18, style: 'lush' },
      { x: 86.2, y: 107.6, w: 5.2, d: 2.6, rotZ: 0.45, style: 'lush' },
    ],
  };
}

// Praça Rua Pintassilgo (481 m²): piso cimentado amplo, 4 aparelhos de academia amarelo/azul,
// canteiro divisor com 2 bancos de concreto, 2 amendoeiras amplas ao sul e postes de luz.
export function buildPracaPintassilgoPlan(rawRing) {
  const cleanRing = ensureCCWRing(sanitizePracaRing(rawRing));
  const center = computeRingCentroid(cleanRing);
  return {
    name: 'Praça Rua Pintassilgo',
    center,
    ring: cleanRing,
    gym: [
      { kind: 'wheel', x: -447.8, y: -271.2, rotZ: -0.25 },
      { kind: 'walker', x: -445.0, y: -270.0, rotZ: -0.22 },
      { kind: 'ski', x: -442.0, y: -269.4, rotZ: -0.18 },
      { kind: 'rider', x: -439.0, y: -269.2, rotZ: -0.15 },
    ],
    benches: [
      { x: -447.0, y: -275.4, rotZ: -0.18, tone: 'terracotta' },
      { x: -441.8, y: -274.5, rotZ: -0.18, tone: 'concrete' },
    ],
    gardenBeds: [
      { x: -444.4, y: -274.0, w: 12.6, d: 2.8, rotZ: -0.18, style: 'dry' },
      { x: -449.2, y: -281.4, w: 4.8, d: 3.2, rotZ: 0.35, style: 'dry' },
    ],
    trees: [
      { x: -447.6, y: -283.2, scale: 1.18, flowering: false, umbrella: true },
      { x: -440.6, y: -281.2, scale: 1.14, flowering: false, umbrella: true },
    ],
    lamps: [
      { x: -450.2, y: -278.4, rotZ: 0.3 },
      { x: -437.8, y: -276.2, rotZ: 2.4 },
    ],
    trashBins: [
      { x: -449.6, y: -273.6 },
    ],
  };
}
