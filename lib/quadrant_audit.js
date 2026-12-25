/**
 * Pure geographic/orthographic quadrant helpers for vertical 3D vs municipal
 * orthophoto auditing (zero DOM/Three.js dependencies).
 */

export const QUAD_LAT0 = -19.5944;
export const QUAD_LON0 = -43.1938;
export const QUAD_KX = 111320 * Math.cos((QUAD_LAT0 * Math.PI) / 180);
export const QUAD_KY = 110574;

/**
 * Six overlapping 64 x 64 m north-up quadrants covering Rua Periquito
 * (OSM 756122191) and Travessa Pardal (OSM 485514441).
 */
export const PERIQUITO_PARDAL_QUADRANTS = [
  {
    id: 'Q1',
    label: 'Q1 · Periquito Norte',
    subtitle: 'Trecho alto próximo à BR-120',
    cx: -230,
    cy: 260,
    spanM: 64,
    streetCam: { camLx: -233.2, camLy: 251.5, camDy: 2.2, lookLx: -226.5, lookLy: 271.5, lookDy: 1.6 },
  },
  {
    id: 'Q2',
    label: 'Q2 · Periquito Centro-Norte',
    subtitle: 'Descida principal antes da esquina',
    cx: -232,
    cy: 224,
    spanM: 64,
    streetCam: { camLx: -234.8, camLy: 235.8, camDy: 2.8, lookLx: -229.6, lookLy: 207.2, lookDy: 1.8 },
  },
  {
    id: 'Q3',
    label: 'Q3 · Esquina Periquito × Travessa Pardal',
    subtitle: 'Ponto do seu print (-19.59259°, -43.19589°)',
    cx: -222,
    cy: 196,
    spanM: 64,
    streetCam: { camLx: -219.18, camLy: 201.49, camDy: 1.8, lookLx: -222.5, lookLy: 185.0, lookDy: 1.2 },
  },
  {
    id: 'Q4',
    label: 'Q4 · Travessa Pardal Leste',
    subtitle: 'Acesso e casas da Travessa Pardal',
    cx: -188,
    cy: 198,
    spanM: 64,
    streetCam: { camLx: -193.0, camLy: 200.5, camDy: 2.2, lookLx: -216.0, lookLy: 194.5, lookDy: 1.8 },
  },
  {
    id: 'Q5',
    label: 'Q5 · Periquito Centro-Sul',
    subtitle: 'Corredor central entre muros e garagens',
    cx: -220,
    cy: 166,
    spanM: 64,
    streetCam: { camLx: -217.5, camLy: 179.0, camDy: 2.6, lookLx: -220.8, lookLy: 150.0, lookDy: 1.8 },
  },
  {
    id: 'Q6',
    label: 'Q6 · Periquito Sul × Rua Tucano',
    subtitle: 'Encontro com a Rua Tucano',
    cx: -226,
    cy: 138,
    spanM: 64,
    streetCam: { camLx: -223.5, camLy: 149.0, camDy: 2.8, lookLx: -234.0, lookLy: 129.0, lookDy: 1.6 },
  },
];

export function localBoxToLonLatBounds(cx, cy, spanM) {
  const half = spanM * 0.5;
  return {
    west: QUAD_LON0 + (cx - half) / QUAD_KX,
    east: QUAD_LON0 + (cx + half) / QUAD_KX,
    south: QUAD_LAT0 + (cy - half) / QUAD_KY,
    north: QUAD_LAT0 + (cy + half) / QUAD_KY,
  };
}

export function lonLatToTileXY(lon, lat, z) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const rad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
  return [x, y];
}

export function tileBoundsLonLat(tx, ty, z) {
  const n = 2 ** z;
  const west = (tx / n) * 360 - 180;
  const east = ((tx + 1) / n) * 360 - 180;
  const toLat = (y) => (180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  return { west, east, north: toLat(ty), south: toLat(ty + 1) };
}

export function tileLocalRect(tx, ty, z, box) {
  const tb = tileBoundsLonLat(tx, ty, z);
  const half = box.spanM * 0.5;
  const minX = box.cx - half;
  const maxY = box.cy + half;
  const tWest = (tb.west - QUAD_LON0) * QUAD_KX;
  const tEast = (tb.east - QUAD_LON0) * QUAD_KX;
  const tNorth = (tb.north - QUAD_LAT0) * QUAD_KY;
  const tSouth = (tb.south - QUAD_LAT0) * QUAD_KY;
  return {
    sx: ((tWest - minX) / box.spanM) * box.resPx,
    sy: ((maxY - tNorth) / box.spanM) * box.resPx,
    sw: ((tEast - tWest) / box.spanM) * box.resPx,
    sh: ((tNorth - tSouth) / box.spanM) * box.resPx,
  };
}

export function tilesCoveringBox(cx, cy, spanM, z) {
  const b = localBoxToLonLatBounds(cx, cy, spanM);
  const [x0, y0] = lonLatToTileXY(b.west, b.north, z);
  const [x1, y1] = lonLatToTileXY(b.east, b.south, z);
  const list = [];
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      list.push([x, y]);
    }
  }
  return list;
}

export function findQuadrantForPoint(lx, ly, quadrants = PERIQUITO_PARDAL_QUADRANTS) {
  let best = null;
  let bestD = Infinity;
  for (const q of quadrants) {
    const half = q.spanM * 0.5;
    if (Math.abs(lx - q.cx) <= half && Math.abs(ly - q.cy) <= half) {
      const d = Math.hypot(lx - q.cx, ly - q.cy);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
  }
  return best;
}
