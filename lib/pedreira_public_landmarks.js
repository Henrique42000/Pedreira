// Metadados, polígonos oficiais, contornos de exclusão e teleports dos marcos públicos em Pedreira
// Baseados nas fotos reais do Street View (2025-08) e nos polígonos oficiais do Geoportal Itabira 1:1000.

export const IEQ_TELEPORT = {
  nome: 'Igreja do Evangelho Quadrangular',
  x: -92.5,
  z: 58.0,
  lookX: -92.5,
  lookZ: 68.5,
};

export const CEI_TELEPORT = {
  nome: 'CEI Irmã Maria Clara I (Creche)',
  x: 169.5,
  z: 44.5,
  lookX: 147.8,
  lookZ: 57.0,
};

export const CRAS_TELEPORT = {
  nome: 'CRAS III - Pedreira',
  x: -427.5,
  z: 268.0,
  lookX: -433.6,
  lookZ: 245.2,
};

export const CENTRO_COM_TELEPORT = {
  nome: 'Centro Comunitário Bairro Pedreira',
  x: 96.5,
  z: -95.0,
  lookX: 114.5,
  lookZ: -107.0,
};

export const EM_PEDREIRA_TELEPORT = {
  nome: 'E.M. Pedreira do Instituto',
  x: -0.5,
  z: 29.0,
  lookX: -5.5,
  lookZ: 12.0,
};

export const EE_BETHANIA_TELEPORT = {
  nome: 'E.E. Fazenda da Bethânia',
  x: 175.0,
  z: -80.0,
  lookX: 200.5,
  lookZ: -88.5,
};

export const PSF_TELEPORT = {
  nome: 'PSF Pedreira I / II',
  x: -146.0,
  z: 102.0,
  lookX: -123.6,
  lookZ: 109.4,
};

export const IG_NSG_TELEPORT = {
  nome: 'Igreja Nossa Senhora das Graças',
  x: -95.0,
  z: 162.0,
  lookX: -70.0,
  lookZ: 179.0,
};

export const CAMPO_PEDREIRA_TELEPORT = {
  nome: 'Campo de Futebol do Pedreira - Triângulo',
  x: -4.0,
  z: -582.0,
  lookX: 34.5,
  lookZ: -625.9,
};

export const QUADRA_213_TELEPORT = {
  nome: 'Quadra de Esportes do Bairro Pedreira',
  x: -144.0,
  z: 132.0,
  lookX: -169.0,
  lookZ: 150.2,
};

export const QUADRA_184_TELEPORT = {
  nome: 'Quadra Esportiva (CQ 184)',
  x: 142.0,
  z: 413.0,
  lookX: 123.7,
  lookZ: 428.5,
};

export const QUADRA_194_TELEPORT = {
  nome: 'Quadra Esportiva (CQ 194)',
  x: -508.0,
  z: 150.0,
  lookX: -527.9,
  lookZ: 161.6,
};

export const QUADRA_214_TELEPORT = {
  nome: 'Quadra Esportiva (CQ 214)',
  x: 27.0,
  z: 8.0,
  lookX: 10.5,
  lookZ: 10.4,
};

// Polígonos oficiais Geoportal 1:1000 em coordenadas locais (X=Leste, Y=Norte; Three.js wx=x, wz=-y)
export const PSF_MAIN_RING = [
  [-135.29, -109.76], [-137.78, -109.96], [-138.53, -100.51], [-126.39, -99.54],
  [-126.24, -101.38], [-116.89, -100.63], [-117.03, -98.92], [-105.3, -97.98],
  [-103.89, -115.57], [-110.66, -116.11], [-110.86, -113.62], [-112.79, -113.77],
  [-112.87, -112.72], [-121.78, -113.44], [-121.51, -116.84], [-136.18, -118.01],
  [-136.56, -113.36], [-134.98, -113.24], [-132.81, -113.06], [-133.09, -109.59],
  [-135.29, -109.76],
];

export const PSF_ANNEX_RING = [
  [-134.98, -113.24], [-135.29, -109.76], [-133.09, -109.59], [-132.81, -113.06],
  [-134.98, -113.24],
];

export const IG_NSG_MAIN_RING = [
  [-73.85, -164.78], [-73.32, -160.47], [-71.38, -160.63], [-69.64, -160.77],
  [-68.62, -156.85], [-61.96, -154.8], [-58.91, -153.87], [-58.69, -158.6],
  [-58.03, -160.46], [-57.38, -160.78], [-56.57, -162.99], [-55.95, -166.98],
  [-54.72, -170.7], [-54.22, -173.11], [-53.88, -176.69], [-52.98, -181.42],
  [-52.11, -186.08], [-52.47, -187.93], [-54.11, -190.23], [-55.46, -191.3],
  [-56.58, -192.07], [-61.5, -193.75], [-64.9, -195.51], [-67.2, -197.28],
  [-70.26, -198.42], [-74.18, -199.75], [-78.13, -200.63], [-82.16, -201.02],
  [-82.22, -198.31], [-82.33, -193.5], [-81.52, -192.73], [-82.12, -192.11],
  [-82.47, -191.39], [-82.64, -190.49], [-82.54, -187.82], [-82.39, -186.38],
  [-82.29, -185.46], [-81.58, -182.14], [-81.47, -180.14], [-81.88, -177.79],
  [-83.15, -173.13], [-80.45, -168.31], [-71.57, -165.7], [-73.03, -165.26],
  [-73.85, -164.78],
];

export const IG_NSG_SIDE_RING = [
  [-84.41, -186.16], [-82.39, -186.38], [-82.54, -187.82], [-82.64, -190.49],
  [-82.47, -191.39], [-82.12, -192.11], [-81.52, -192.73], [-82.33, -193.5],
  [-82.22, -198.31], [-95.22, -196.89], [-95.09, -195.72], [-94.68, -195.76],
  [-94.59, -194.92], [-94.25, -194.95], [-94.14, -193.92], [-93.79, -193.96],
  [-93.48, -191.05], [-92.24, -191.19], [-92.03, -189.22], [-91.45, -189.28],
  [-91.24, -187.34], [-91.01, -187.37], [-90.92, -186.51], [-90.48, -186.55],
  [-90.37, -185.52], [-84.41, -186.16],
];

export const IG_NSG_NORTH_RING = [
  [-71.38, -160.63], [-71.04, -158.15], [-70.84, -157.59], [-70.09, -156.43],
  [-69.2, -155.6], [-68.08, -155.02], [-62.43, -152.97], [-61.96, -154.8],
  [-68.62, -156.85], [-69.64, -160.77], [-71.38, -160.63],
];

export const IG_NSG_WEST_WING_RING = [
  [-84.41, -186.16], [-83.48, -181.78], [-83.58, -179.8], [-84.69, -175.76],
  [-85.49, -171.57], [-85.28, -170.86], [-84.63, -169.31], [-83.59, -168],
  [-81.95, -167.23], [-73.85, -164.78], [-73.03, -165.26], [-71.57, -165.7],
  [-80.45, -168.31], [-83.15, -173.13], [-81.88, -177.79], [-81.47, -180.14],
  [-81.58, -182.14], [-82.29, -185.46], [-82.39, -186.38], [-84.41, -186.16],
];

export const CAMPO_PEDREIRA_RING = [
  [11.71, 573.06], [-2.86, 669.76], [57.22, 678.8], [71.8, 582.1], [11.71, 573.06],
];

export const QUADRA_213_RING = [
  [-188.13, -149.14], [-177.27, -132.57], [-149.73, -151.25], [-160.93, -167.67], [-188.13, -149.14],
];

export const QUADRA_184_RING = [
  [121.52, -416.05], [134.73, -423.32], [125.64, -440.9], [112.76, -433.69], [121.52, -416.05],
];

export const QUADRA_194_RING = [
  [-535.7, -164.81], [-526.95, -152.91], [-520.02, -158.34], [-528.86, -170.19], [-535.7, -164.81],
];

export const QUADRA_214_RING = [
  [2.82, -17.37], [10.6, -0.09], [18.17, -3.48], [10.39, -20.77], [2.82, -17.37],
];

// OBJECTIDs de quadras e campo reconstruídos em public_landmarks_3d.js (pular extrusão genérica em urban.js)
export const REBUILT_SPORTS_OBJECT_IDS = new Set([211, 213, 184, 194, 214]);

// Converte azimute de bússola (0°=Norte/+Y, 90°=Leste/+X, 180°=Sul/-Y, 270°=Oeste/-X)
// para rotação local Z de um grupo Y-up montado com rotation.set(Math.PI/2, 0, rotZ, 'ZXY').
export function compassToLocalRotZ(bearingDeg) {
  return Math.PI - ((Number(bearingDeg) || 0) * Math.PI) / 180;
}

function pointInRingLocal(px, py, ring) {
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

function ringBBoxContains(px, py, ring, margin = 0) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return (
    px >= minX - margin &&
    px <= maxX + margin &&
    py >= minY - margin &&
    py <= maxY + margin
  );
}

export function isInsideIgrejaQuadrangular(x, y, margin = 0) {
  return (
    x >= -101.0 - margin &&
    x <= -83.5 + margin &&
    y >= -77.5 - margin &&
    y <= -63.5 + margin
  );
}

export function isInsideCeiIrmaMariaClara(x, y, margin = 0) {
  return (
    x >= 135.5 - margin &&
    x <= 162.8 + margin &&
    y >= -69.5 - margin &&
    y <= -41.5 + margin
  );
}

export function isInsideCrasPedreira(x, y, margin = 0) {
  return (
    x >= -444.0 - margin &&
    x <= -423.0 + margin &&
    y >= -257.0 - margin &&
    y <= -232.8 + margin
  );
}

export function isInsideCentroComunitario(x, y, margin = 0) {
  return (
    x >= 102.0 - margin &&
    x <= 120.5 + margin &&
    y >= 90.8 - margin &&
    y <= 115.6 + margin
  );
}

export function isInsideEmPedreira(x, y, margin = 0) {
  return (
    x >= -17.5 - margin &&
    x <= 6.2 + margin &&
    y >= -29.8 - margin &&
    y <= 7.5 + margin
  );
}

export function isInsideEeBethania(x, y, margin = 0) {
  return (
    x >= 186.8 - margin &&
    x <= 227.5 + margin &&
    y >= 60.0 - margin &&
    y <= 124.5 + margin
  );
}

export function isInsidePsfPedreira(x, y, margin = 0) {
  if (margin <= 0 && pointInRingLocal(x, y, PSF_MAIN_RING)) return true;
  return (
    x >= -138.8 - margin &&
    x <= -103.5 + margin &&
    y >= -118.2 - margin &&
    y <= -97.8 + margin
  );
}

export function isInsideIgrejaNsg(x, y, margin = 0) {
  if (margin <= 0) {
    return (
      pointInRingLocal(x, y, IG_NSG_MAIN_RING) ||
      pointInRingLocal(x, y, IG_NSG_SIDE_RING) ||
      pointInRingLocal(x, y, IG_NSG_NORTH_RING) ||
      pointInRingLocal(x, y, IG_NSG_WEST_WING_RING)
    );
  }
  return (
    x >= -95.6 - margin &&
    x <= -51.8 + margin &&
    y >= -201.3 - margin &&
    y <= -152.6 + margin
  );
}

export function isInsideCampoPedreira(x, y, margin = 0) {
  return margin <= 0
    ? pointInRingLocal(x, y, CAMPO_PEDREIRA_RING)
    : ringBBoxContains(x, y, CAMPO_PEDREIRA_RING, margin);
}

export function isInsideQuadra213(x, y, margin = 0) {
  return margin <= 0
    ? pointInRingLocal(x, y, QUADRA_213_RING)
    : ringBBoxContains(x, y, QUADRA_213_RING, margin);
}

export function isInsideQuadra184(x, y, margin = 0) {
  return margin <= 0
    ? pointInRingLocal(x, y, QUADRA_184_RING)
    : ringBBoxContains(x, y, QUADRA_184_RING, margin);
}

export function isInsideQuadra194(x, y, margin = 0) {
  return margin <= 0
    ? pointInRingLocal(x, y, QUADRA_194_RING)
    : ringBBoxContains(x, y, QUADRA_194_RING, margin);
}

export function isInsideQuadra214(x, y, margin = 0) {
  return margin <= 0
    ? pointInRingLocal(x, y, QUADRA_214_RING)
    : ringBBoxContains(x, y, QUADRA_214_RING, margin);
}

export function isInsideCustomPublicLandmark(x, y, margin = 0.6) {
  return (
    isInsideIgrejaQuadrangular(x, y, margin) ||
    isInsideCeiIrmaMariaClara(x, y, margin) ||
    isInsideCrasPedreira(x, y, margin) ||
    isInsideCentroComunitario(x, y, margin) ||
    isInsideEmPedreira(x, y, margin) ||
    isInsideEeBethania(x, y, margin) ||
    isInsidePsfPedreira(x, y, margin) ||
    isInsideIgrejaNsg(x, y, margin) ||
    isInsideCampoPedreira(x, y, margin) ||
    isInsideQuadra213(x, y, margin) ||
    isInsideQuadra184(x, y, margin) ||
    isInsideQuadra194(x, y, margin) ||
    isInsideQuadra214(x, y, margin)
  );
}

export const PUBLIC_LANDMARK_SPECS = [
  {
    id: 'lm_ieq',
    name: 'Igreja do Evangelho Quadrangular',
    category: 'religiosa',
    status: 'fiel',
    x: -92.5,
    y: -69.5,
    lookX: -92.5,
    lookZ: 68.5,
    spawnX: -92.5,
    spawnZ: 58.0,
    facingDeg: 9,
    sourceDate: '2025-08',
    panoId: 'lBJaq-Q0QGImfY1mOcsrfQ',
    detail: 'Plinto de contenção em concreto, fachada amarelo-claro, placa preta "A igreja da família" e 2 janelas em arco com grade.',
  },
  {
    id: 'lm_cei',
    name: 'CEI Irmã Maria Clara I',
    category: 'ensino',
    status: 'fiel',
    x: 147.8,
    y: -57.0,
    lookX: 147.8,
    lookZ: 57.0,
    spawnX: 169.5,
    spawnZ: 44.5,
    facingDeg: 63,
    sourceDate: '2025-08',
    panoId: 'SOmK_lW5U4XMez2PBJoYUQ',
    detail: 'Pavilhão azul-celeste com telhado colonial cerâmico, platibanda amarela escalonada com janela recortada e muro com portão telado.',
  },
  {
    id: 'lm_cras',
    name: 'CRAS III - Pedreira',
    category: 'social',
    status: 'fiel',
    x: -433.6,
    y: -245.2,
    lookX: -433.6,
    lookZ: 245.2,
    spawnX: -427.5,
    spawnZ: 268.0,
    facingDeg: 168,
    sourceDate: '2025-08',
    panoId: 'e2tqIjlbg0SpqdULZgTSIg',
    detail: 'Muro creme com grades marrons verticais, placa oficial CRAS Pedreira (verde/laranja) e edifício bege com varanda coberta.',
  },
  {
    id: 'lm_cc',
    name: 'Centro Comunitário Bairro Pedreira',
    category: 'social',
    status: 'fiel',
    x: 114.5,
    y: 107.0,
    lookX: 114.5,
    lookZ: -107.0,
    spawnX: 96.5,
    spawnZ: -95.0,
    facingDeg: 229,
    sourceDate: '2025-08',
    panoId: 'Q2RiGL5EBSgEw4UdlnvU9A',
    detail: 'Prédio térreo verde-menta com janelas amplas gradeadas, rodapé úmido, cobertura de fibrocimento e anexo lateral de apoio.',
  },
  {
    id: 'lm_em_pedreira',
    name: 'Escola Municipal Pedreira do Instituto',
    category: 'ensino',
    status: 'fiel',
    x: -5.5,
    y: -11.5,
    lookX: -6.5,
    lookZ: 12.0,
    spawnX: -4.5,
    spawnZ: 36.0,
    facingDeg: 152,
    sourceDate: '2025-08',
    panoId: 'NCeDwZ36xx-wv-he2VH8eQ',
    detail: 'Muro cinza com painel azul-claro e portal vermelho "E.M. PEDREIRA DO INSTITUTO", portão metálico duplo cinza, pavilhão bege e alambrado da quadra.',
  },
  {
    id: 'lm_ee_bethania',
    name: 'Escola Estadual Fazenda da Bethânia',
    category: 'ensino',
    status: 'fiel',
    x: 200.5,
    y: 88.5,
    lookX: 198.5,
    lookZ: -86.5,
    spawnX: 175.0,
    spawnZ: -80.0,
    facingDeg: 243,
    sourceDate: '2025-08',
    panoId: 'juHnf6TkPJBA1boKm3lhvQ',
    detail: 'Muro de arrimo chapiscado com pilastras verticais, portão duplo verde com bandeira gradeada, placa "E. E. DA FAZENDA DA BETÂNIA", alambrado alto e ala escolar verde-claro.',
  },
  {
    id: 'lm_psf',
    name: 'PSF Pedreira I / PSF Pedreira II',
    category: 'saude',
    status: 'fiel',
    x: -123.6,
    y: -109.4,
    lookX: PSF_TELEPORT.lookX,
    lookZ: PSF_TELEPORT.lookZ,
    spawnX: PSF_TELEPORT.x,
    spawnZ: PSF_TELEPORT.z,
    facingDeg: 255,
    sourceDate: 'Geoportal 1:1000',
    panoId: null,
    detail: 'Contorno oficial Geoportal 1:1000 (OBJECTID 57+56); unidade de saúde SUS branca/azul com marquise, rampa acessível, placa oficial e janelas gradeadas. Fachada base aguardando foto frontal livre.',
  },
  {
    id: 'lm_ig_nsg',
    name: 'Igreja Nossa Senhora das Graças',
    category: 'religiosa',
    status: 'fiel',
    x: -70.0,
    y: -179.0,
    lookX: IG_NSG_TELEPORT.lookX,
    lookZ: IG_NSG_TELEPORT.lookZ,
    spawnX: IG_NSG_TELEPORT.x,
    spawnZ: IG_NSG_TELEPORT.z,
    facingDeg: 310,
    sourceDate: 'Geoportal 1:1000',
    panoId: null,
    detail: 'Contorno oficial Geoportal 1:1000 (OBJECTID 122+120+118+119); nave principal, salão lateral, ala oeste, telhado cerâmico, campanário com cruz, vitrais em arco e adro. Fachada base aguardando foto frontal livre.',
  },
  {
    id: 'lm_campo_pedreira',
    name: 'Campo de Futebol do Pedreira - Triângulo',
    category: 'esporte',
    status: 'fiel',
    x: 34.5,
    y: 625.9,
    lookX: CAMPO_PEDREIRA_TELEPORT.lookX,
    lookZ: CAMPO_PEDREIRA_TELEPORT.lookZ,
    spawnX: CAMPO_PEDREIRA_TELEPORT.x,
    spawnZ: CAMPO_PEDREIRA_TELEPORT.z,
    facingDeg: 262,
    sourceDate: 'Geoportal 1:1000',
    panoId: null,
    detail: 'Contorno oficial Geoportal 1:1000 (OBJECTID 211); gramado listado com marcações oficiais, traves com rede, arquibancada coberta em degraus, vestiário, bancos de reserva, alambrado alto e 4 torres de refletores.',
  },
  {
    id: 'lm_quadra_213',
    name: 'Quadra de Esportes do Bairro Pedreira',
    category: 'esporte',
    status: 'fiel',
    x: -169.0,
    y: -150.2,
    lookX: QUADRA_213_TELEPORT.lookX,
    lookZ: QUADRA_213_TELEPORT.lookZ,
    spawnX: QUADRA_213_TELEPORT.x,
    spawnZ: QUADRA_213_TELEPORT.z,
    facingDeg: 55,
    sourceDate: 'Geoportal 1:1000',
    panoId: null,
    detail: 'Contorno oficial Geoportal 1:1000 (OBJECTID 213); quadra poliesportiva com pintura futsal/basquete, traves com rede, tabelas, arquibancada lateral, alambrado alto e 4 refletores.',
  },
  {
    id: 'lm_quadra_184',
    name: 'Quadra Esportiva (CQ 184)',
    category: 'esporte',
    status: 'fiel',
    x: 123.7,
    y: -428.5,
    lookX: QUADRA_184_TELEPORT.lookX,
    lookZ: QUADRA_184_TELEPORT.lookZ,
    spawnX: QUADRA_184_TELEPORT.x,
    spawnZ: QUADRA_184_TELEPORT.z,
    facingDeg: 28,
    sourceDate: 'Geoportal 1:1000',
    panoId: null,
    detail: 'Contorno oficial Geoportal 1:1000 (OBJECTID 184); quadra comunitária azul/terracota com muro de arrimo, demarcação completa, traves com rede, portão metálico e alambrado alto.',
  },
  {
    id: 'lm_quadra_194',
    name: 'Quadra Esportiva (CQ 194)',
    category: 'esporte',
    status: 'fiel',
    x: -527.9,
    y: -161.6,
    lookX: QUADRA_194_TELEPORT.lookX,
    lookZ: QUADRA_194_TELEPORT.lookZ,
    spawnX: QUADRA_194_TELEPORT.x,
    spawnZ: QUADRA_194_TELEPORT.z,
    facingDeg: 140,
    sourceDate: 'Geoportal 1:1000',
    panoId: null,
    detail: 'Contorno oficial Geoportal 1:1000 (OBJECTID 194); quadra comunitária verde/terracota com muro de arrimo, demarcação futsal, traves com rede e alambrado perimetral.',
  },
  {
    id: 'lm_quadra_214',
    name: 'Quadra Esportiva (CQ 214)',
    category: 'esporte',
    status: 'fiel',
    x: 10.5,
    y: -10.4,
    lookX: QUADRA_214_TELEPORT.lookX,
    lookZ: QUADRA_214_TELEPORT.lookZ,
    spawnX: QUADRA_214_TELEPORT.x,
    spawnZ: QUADRA_214_TELEPORT.z,
    facingDeg: 24,
    sourceDate: 'Geoportal 1:1000',
    panoId: null,
    detail: 'Contorno oficial Geoportal 1:1000 (OBJECTID 214); quadra escolar azul/verde junto à E.M. Pedreira do Instituto com rede superior antibola, traves, tabelas e mureta de contenção.',
  },
];
