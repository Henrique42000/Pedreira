import fs from 'node:fs';
import path from 'node:path';

const LAT0 = -19.5944;
const LON0 = -43.1938;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const KY = 110574;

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

function utmToWorldXZ(east, north) {
  const [lon, lat] = utm23sToLonLat(east, north);
  const lx = (lon - LON0) * KX;
  const ly = (lat - LAT0) * KY;
  return [lx, -ly]; // Three.js world (x, z)
}

const rows = Number(process.argv[2] || 4);
const cols = Number(process.argv[3] || 5);
const overlap = 0.15;

const root = process.cwd();
const gjPath = path.join(
  root,
  'Modelo3D-Pedreira',
  'saida',
  'referencias_satelite',
  'geoportal_live',
  'edgv_1000_passeio_poligono.geojson'
);
const gj = JSON.parse(fs.readFileSync(gjPath, 'utf8'));

let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
const featBoxes = [];
for (const feat of gj.features || []) {
  if (!feat?.geometry) continue;
  let fx0 = Infinity, fx1 = -Infinity, fz0 = Infinity, fz1 = -Infinity;
  const walk = (c) => {
    if (typeof c[0] === 'number') {
      const [wx, wz] = utmToWorldXZ(c[0], c[1]);
      if (wx < fx0) fx0 = wx;
      if (wx > fx1) fx1 = wx;
      if (wz < fz0) fz0 = wz;
      if (wz > fz1) fz1 = wz;
    } else {
      for (const child of c) walk(child);
    }
  };
  walk(feat.geometry.coordinates);
  if (!Number.isFinite(fx0)) continue;
  featBoxes.push({ id: feat.properties?.OBJECTID ?? featBoxes.length, fx0, fx1, fz0, fz1 });
  minX = Math.min(minX, fx0);
  maxX = Math.max(maxX, fx1);
  minZ = Math.min(minZ, fz0);
  maxZ = Math.max(maxZ, fz1);
}

const spanX = maxX - minX;
const spanZ = maxZ - minZ;
const cellW = spanX / cols;
const cellH = spanZ / rows;
const padW = cellW * overlap;
const padH = cellH * overlap;

const sectors = [];
const covered = new Set();

for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    const sx0 = minX + c * cellW - padW;
    const sx1 = minX + (c + 1) * cellW + padW;
    const sz0 = minZ + r * cellH - padH;
    const sz1 = minZ + (r + 1) * cellH + padH;
    const hits = featBoxes.filter((b) => b.fx1 >= sx0 && b.fx0 <= sx1 && b.fz1 >= sz0 && b.fz0 <= sz1);
    if (!hits.length) continue;
    for (const h of hits) covered.add(h.id);
    sectors.push({
      id: `setor_r${r}_c${c}`,
      row: r,
      col: c,
      cx: Math.round(((sx0 + sx1) * 0.5) * 10) / 10,
      cz: Math.round(((sz0 + sz1) * 0.5) * 10) / 10,
      height: Math.round(Math.max(cellW, cellH) * 1.15),
      sidewalkCount: hits.length,
    });
  }
}

const out = {
  generatedAt: new Date().toISOString(),
  grid: { rows, cols, overlap },
  totalPolygons: featBoxes.length,
  coveredPolygons: covered.size,
  worldBounds: {
    minX: Math.round(minX * 10) / 10,
    maxX: Math.round(maxX * 10) / 10,
    minZ: Math.round(minZ * 10) / 10,
    maxZ: Math.round(maxZ * 10) / 10,
  },
  sectors,
};

const outPath = path.join(root, 'scripts', 'sidewalk_grid.json');
fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8');
console.log(`Sidewalk grid saved: ${outPath}`);
console.log(`Polygons covered: ${covered.size}/${featBoxes.length} | Active sectors: ${sectors.length}/${rows * cols}`);
