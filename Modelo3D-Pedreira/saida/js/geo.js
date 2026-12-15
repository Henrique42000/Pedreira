import * as THREE from 'three';

export const LAT0 = -19.5944;
export const LON0 = -43.1938;
export const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180);
export const KY = 110574;

export const R_MODEL = 700;
export const MIN_C = -735;
export const MAX_C = 735;
export const SPAN_C = MAX_C - MIN_C;

export const SPAWN_LAT = -19.592591;
export const SPAWN_LON = -43.195779;
export const SPAWN_X = (SPAWN_LON - LON0) * KX;
export const SPAWN_Z = -(SPAWN_LAT - LAT0) * KY;

export const CORRECOES_NOMES = {
  'Rua Pardai': 'Rua Pardal',
  'Travessa Pardai': 'Travessa Pardal',
  'Rua Agui Branca': 'Rua Águia Branca',
  'Rua Beija Flor': 'Rua Beija-Flor',
  'Travessa Beja Flor': 'Travessa Beija-Flor',
  'MG-462': 'Rodovia MG-462 (Anel Rodoviário)',
};

export function fixStreetName(name) {
  if (!name) return '';
  return CORRECOES_NOMES[name] || name;
}

export function lonLatToLocal(lon, lat) {
  return [(lon - LON0) * KX, (lat - LAT0) * KY];
}

export function threeToGPS(x, z) {
  return {
    lat: LAT0 + -z / KY,
    lon: LON0 + x / KX,
  };
}

export function utm23sToLonLat(x, y) {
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

export function utmToLocal(east, north) {
  const [lon, lat] = utm23sToLonLat(east, north);
  return lonLatToLocal(lon, lat);
}

export function tileLonLatBounds(tx, ty, z) {
  const n = 2 ** z;
  const west = (tx / n) * 360 - 180;
  const east = ((tx + 1) / n) * 360 - 180;
  const toLat = (y) => (180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  const north = toLat(ty);
  const south = toLat(ty + 1);
  return { west, south, east, north };
}

export function lonLatToTile(lon, lat, z) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const rad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
  return [x, y];
}

export function pointInRing(px, py, ring) {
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

export function pointInRings(px, py, rings) {
  if (!rings || !rings.length || !pointInRing(px, py, rings[0])) return false;
  for (let h = 1; h < rings.length; h++) {
    if (pointInRing(px, py, rings[h])) return false;
  }
  return true;
}

export function distPointToSeg2D(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-12) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function buildGeometryFromBuffers(positions, uvs, colors, indices) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (uvs && uvs.length) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (colors && colors.length) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (indices && indices.length) geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
