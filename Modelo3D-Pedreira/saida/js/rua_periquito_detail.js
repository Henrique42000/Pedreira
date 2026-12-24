import * as THREE from 'three';
import { seededRng, hashStringSeed } from '/lib/street_realism.js';

// Eixo oficial OSM way 756122191 — Rua Periquito (147 m, Pedreira · Itabira, MG)
export const RUA_PERIQUITO_CENTERLINE = [
  [-221.98, 277.91], [-223.11, 276.97], [-223.96, 275.41], [-230.64, 256.62],
  [-232.85, 248.24], [-234.82, 235.84], [-235.56, 225.81], [-235.11, 220.47],
  [-232.75, 212.69], [-229.65, 207.16], [-225.44, 200.47], [-220.37, 192.18],
  [-218.43, 186.66], [-217.49, 179.72], [-217.41, 170.28], [-218.68, 160.22],
  [-220.86, 153.86], [-224.73, 147.31], [-229.58, 140.66],
];

// 47 edificações oficiais Geoportal 1:1000 restantes da Rua Periquito (d <= 18 m, area >= 14 m²).
// Exclui imóveis já detalhados em tv_pardal_detail.js / expansao_br_periquito.js (28637, 28640, 28683, 28705, 28706)
// e exclui gp1k_28675 (pegada da Casa de Referência Travessa Pardal, 39).
const RUA_PERIQUITO_NEW_IDS = [
  26609, 26610, 26613, 28603, 28625, 28627, 28628, 28629, 28633, 28635,
  28636, 28639, 28643, 28646, 28647, 28648, 28649, 28650, 28651, 28669,
  28670, 28672, 28673, 28674, 28676, 28685, 28686, 28689, 28694, 28707,
  28708, 28709, 28711, 28712, 28713, 28978, 28979, 28980, 28981, 28982,
  28983, 28984, 28989, 79357, 79412, 79415, 79419,
];

export const CUSTOM_RUA_PERIQUITO_BIDS = new Set(
  RUA_PERIQUITO_NEW_IDS.map((id) => `gp1k_${id}`)
);

// Ponto de teleporte ao longo da Rua Periquito
export const RUA_PERIQUITO_TELEPORT = {
  nome: 'Rua Periquito (100% Detalhada)',
  x: -222.5,
  z: -199.0,
  lookX: -220.0,
  lookZ: -158.0,
};

function makeSeededPlasterTex(hex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);
  const rnd = seededRng(hashStringSeed(hex) || 7013);
  for (let i = 0; i < 2400; i++) {
    const x = Math.floor(rnd() * 256);
    const y = Math.floor(rnd() * 256);
    const w = 1 + Math.floor(rnd() * 4);
    const h = 1 + Math.floor(rnd() * 3);
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.038)' : 'rgba(34,28,22,0.042)';
    ctx.fillRect(x, y, w, h);
  }
  const g = ctx.createLinearGradient(0, 198, 0, 256);
  g.addColorStop(0, 'rgba(55,48,40,0)');
  g.addColorStop(1, 'rgba(55,48,40,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 198, 256, 58);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.18, 0.18);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBrickTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#a89f96';
  ctx.fillRect(0, 0, 256, 256);
  const rnd = seededRng(9123);
  const rows = 16;
  const cols = 8;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const sh = Math.floor((rnd() - 0.5) * 24);
      ctx.fillStyle = `rgb(${172 + sh},${88 + Math.round(sh * 0.6)},${56 + Math.round(sh * 0.4)})`;
      ctx.fillRect(col * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.32, 0.32);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeColonialRoofTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b462b';
  ctx.fillRect(0, 0, 256, 256);
  const rnd = seededRng(4567);
  for (let r = 0; r < 12; r++) {
    for (let col = 0; col < 14; col++) {
      const sh = Math.floor((rnd() - 0.5) * 26);
      ctx.fillStyle = `rgb(${156 + sh},${76 + Math.round(sh * 0.55)},${45 + Math.round(sh * 0.38)})`;
      ctx.fillRect(col * 18.3 + 1, r * 21.3 + 1, 16.2, 19.2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.28, 0.28);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCorrugatedTex(baseHex = '#a6a9a5', lineHex = '#727672') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = lineHex;
  for (let x = 0; x < 128; x += 12) ctx.fillRect(x, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.45, 0.45);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRollingGateTex(hex = '#7b858e') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(0, y, 128, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, y + 2, 128, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function nearestOnPolyline(px, py, line) {
  let best = { d: Infinity, sx: px, sy: py, nx: 0, ny: 1 };
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i];
    const [bx, by] = line[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
    const sx = ax + t * dx;
    const sy = ay + t * dy;
    const d = Math.hypot(px - sx, py - sy);
    if (d < best.d) {
      best = { d, sx, sy, nx: (sx - px) / (d || 1), ny: (sy - py) / (d || 1) };
    }
  }
  return best;
}

export function findStreetFacingEdge(pts, targetX, targetY) {
  let area2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    area2 += x1 * y2 - x2 * y1;
  }
  const ccwSign = area2 >= 0 ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 2.2) continue;
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const nx = ((by - ay) / len) * ccwSign;
    const ny = (-(bx - ax) / len) * ccwSign;
    const tx = targetX - mx;
    const ty = targetY - my;
    const dist = Math.hypot(tx, ty) || 1;
    const dot = (nx * tx + ny * ty) / dist;
    const score = dot * 10 - dist * 0.25 + Math.min(len, 10) * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = { ax, ay, bx, by, mx, my, nx, ny, len, tx: (bx - ax) / len, ty: (by - ay) / len, ang: Math.atan2(ny, nx) };
    }
  }
  return best;
}

function extrudePolyZUp(pts, zBase, height, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.08, height), bevelEnabled: false });
  const m = new THREE.Mesh(geo, mat);
  m.position.z = zBase;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function createPalette() {
  const plasterHexes = ['#ede6d8', '#e3d8c4', '#d8e2e8', '#d5e0d0', '#ebd9b0', '#e4cec1', '#d6d6d2', '#f1e9db'];
  return {
    plasterMats: plasterHexes.map((h) => new THREE.MeshStandardMaterial({ map: makeSeededPlasterTex(h), roughness: 0.90 })),
    brickMat: new THREE.MeshStandardMaterial({ map: makeBrickTex(), roughness: 0.94 }),
    plinthMat: new THREE.MeshStandardMaterial({ color: 0x8a867e, roughness: 0.95 }),
    columnMat: new THREE.MeshStandardMaterial({ color: 0xbfbab1, roughness: 0.91 }),
    colonialMat: new THREE.MeshStandardMaterial({ map: makeColonialRoofTex(), roughness: 0.84, side: THREE.DoubleSide }),
    fibroMat: new THREE.MeshStandardMaterial({ map: makeCorrugatedTex('#a6a9a5', '#727672'), roughness: 0.86, side: THREE.DoubleSide }),
    glassMat: new THREE.MeshStandardMaterial({ color: 0x203140, roughness: 0.28, metalness: 0.35 }),
    frameDark: new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.54, metalness: 0.42 }),
    frameLight: new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.56 }),
    doorWood: new THREE.MeshStandardMaterial({ color: 0x6b452a, roughness: 0.78 }),
    gateMats: ['#7b858e', '#2d4a66', '#4a554c', '#5b4338', '#8f3f36'].map(
      (hex) => new THREE.MeshStandardMaterial({ map: makeRollingGateTex(hex), roughness: 0.56, metalness: 0.34 })
    ),
    awningMats: [0x214e78, 0x8a3a2f, 0x2f684e, 0x56606a].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.74, side: THREE.DoubleSide })
    ),
    apronMat: new THREE.MeshStandardMaterial({ color: 0xb8b4ab, roughness: 0.92 }),
    tankMat: new THREE.MeshStandardMaterial({ color: 0x1d68a8, roughness: 0.42 }),
    railMat: new THREE.MeshStandardMaterial({ color: 0x333c48, roughness: 0.50, metalness: 0.58 }),
  };
}

function addFacadeWindow(parent, x, y, zCenter, w, h, rotAng, glassMat, frameMat, withBars = false) {
  const wg = new THREE.Group();
  wg.add(new THREE.Mesh(new THREE.BoxGeometry(0.10, w, h), glassMat));
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.16, w + 0.14, 0.08), frameMat);
  top.position.set(0.02, 0, h * 0.5);
  const bot = top.clone();
  bot.position.set(0.02, 0, -h * 0.5);
  const mid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, h), frameMat);
  mid.position.set(0.02, 0, 0);
  wg.add(top, bot, mid);
  if (withBars) {
    for (let k = -1; k <= 1; k++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, h), frameMat);
      bar.position.set(0.09, k * (w * 0.28), 0);
      wg.add(bar);
    }
  }
  wg.position.set(x, y, zCenter);
  wg.rotation.z = rotAng;
  parent.add(wg);
}

function addOpening(parent, x, y, zCenter, thickness, w, h, rotAng, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(thickness, w, h), mat);
  m.position.set(x, y, zCenter);
  m.rotation.z = rotAng;
  parent.add(m);
}

export function buildRuaPeriquitoShowcase({
  group,
  sampleElev,
  allFrontWalls,
  buildingRegistry,
  pickEntries,
  entryByBid,
}) {
  if (!entryByBid || entryByBid.size === 0) return;
  const mats = createPalette();
  const grp = new THREE.Group();
  grp.name = 'rua_periquito_detalhada';

  for (const [bId, ent] of entryByBid.entries()) {
    const rawPts = ent?.pts;
    if (!rawPts || rawPts.length < 3) continue;
    const pts =
      rawPts.length > 1 &&
      rawPts[0][0] === rawPts[rawPts.length - 1][0] &&
      rawPts[0][1] === rawPts[rawPts.length - 1][1]
        ? rawPts.slice(0, -1)
        : rawPts.slice();
    if (pts.length < 3) continue;

    const seed = hashStringSeed(bId);
    const cx = ent.ax?.cx ?? pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = ent.ax?.cy ?? pts.reduce((s, p) => s + p[1], 0) / pts.length;

    let minZ = Infinity;
    for (const [px, py] of pts) {
      const z = sampleElev(px, py);
      if (z < minZ) minZ = z;
    }
    const zGroundC = sampleElev(cx, cy);
    if (zGroundC < minZ) minZ = zGroundC;

    const isRuin = Boolean(ent.isRuinOrBrick || ent.prop?.LAYER === 'ED_CONSTRUCAO_FUNDACAO_RUINA');
    const roadNear = nearestOnPolyline(cx, cy, RUA_PERIQUITO_CENTERLINE);
    const zRoad = sampleElev(roadNear.sx, roadNear.sy);
    const zSill = Math.min(Math.max(zGroundC, zRoad - 0.12), zRoad + 2.8) + 0.08;
    const zFoundBot = minZ - 2.4;

    if (isRuin) {
      const ruinH = 1.05 + (seed % 3) * 0.18;
      grp.add(extrudePolyZUp(pts, zFoundBot, Math.max(0.4, zSill - zFoundBot), mats.plinthMat));
      grp.add(extrudePolyZUp(pts, zSill, ruinH, mats.brickMat));
      buildingRegistry?.set(bId, {
        bId,
        pts,
        ax: ent.ax,
        zFound: zFoundBot,
        zSill,
        defaultH: ruinH,
        defaultBay: 0,
        defaultIsColonial: false,
        defaultRoofType: 'none',
        defaultRoofHex: '#9c7860',
        defaultHasFence: false,
        streetName: 'Rua Periquito',
        areaM2: ent.areaM2 || 25,
        isGeoportal: true,
        isCustom3D: true,
        frontWall: null,
        slices: [],
      });
      continue;
    }

    const isTwoStory = (ent.areaM2 || 40) >= 62 && (seed % 5 <= 1);
    const wallH = isTwoStory ? 5.85 + (seed % 2) * 0.35 : 3.05 + (seed % 3) * 0.25;
    const isBrick = seed % 5 === 0;
    const wallMat = isBrick ? mats.brickMat : mats.plasterMats[seed % mats.plasterMats.length];
    const isColonial = (seed >> 2) % 3 !== 0;
    const roofMat = isColonial ? mats.colonialMat : mats.fibroMat;
    const frameMat = seed % 2 === 0 ? mats.frameDark : mats.frameLight;

    // Fundação / muro de arrimo enterrado na encosta
    grp.add(extrudePolyZUp(pts, zFoundBot, zSill - zFoundBot, mats.plinthMat));
    // Corpo principal no polígono oficial Geoportal 1:1000
    grp.add(extrudePolyZUp(pts, zSill, wallH, wallMat));
    // Rodapé cimentado / platibanda e cobertura
    grp.add(extrudePolyZUp(pts, zSill, 0.44, mats.plinthMat));
    if (isTwoStory) {
      grp.add(extrudePolyZUp(pts, zSill + 2.95, 0.18, mats.columnMat));
    }
    grp.add(extrudePolyZUp(pts, zSill + wallH, 0.22, mats.columnMat));
    grp.add(extrudePolyZUp(pts, zSill + wallH + 0.20, isColonial ? 0.26 : 0.12, roofMat));

    // Pilares aparentes nos cantos para edificações em tijolo cerâmico
    if (isBrick) {
      for (let i = 0; i < Math.min(pts.length, 8); i++) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, wallH + 0.08), mats.columnMat);
        pil.position.set(pts[i][0], pts[i][1], zSill + wallH * 0.5);
        grp.add(pil);
      }
    }

    // Caixa d'água azul nas coberturas maiores
    if ((seed % 3 === 0) && (ent.areaM2 || 40) >= 40) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.48, 0.72, 12), mats.tankMat);
      tank.rotation.x = Math.PI * 0.5;
      tank.position.set(cx, cy, zSill + wallH + 0.80);
      tank.castShadow = true;
      grp.add(tank);
    }

    const front = findStreetFacingEdge(pts, roadNear.sx, roadNear.sy);
    if (front) {
      const fLen = front.len;
      const outX = front.nx * 0.08;
      const outY = front.ny * 0.08;
      const hasGarage = fLen >= 5.2 && (seed % 3 !== 1);

      if (hasGarage) {
        const gx = front.ax + (front.bx - front.ax) * 0.34 + outX;
        const gy = front.ay + (front.by - front.ay) * 0.34 + outY;
        addOpening(
          grp, gx, gy, zSill + 1.18, 0.12,
          Math.min(2.75, fLen * 0.42), 2.24, front.ang,
          mats.gateMats[seed % mats.gateMats.length]
        );
        const dx = front.ax + (front.bx - front.ax) * 0.74 + outX;
        const dy = front.ay + (front.by - front.ay) * 0.74 + outY;
        addOpening(grp, dx, dy, zSill + 1.08, 0.12, 0.90, 2.08, front.ang, mats.doorWood);
      } else {
        const nWin = Math.max(1, Math.min(3, Math.floor(fLen / 2.8)));
        for (let k = 0; k < nWin; k++) {
          const t = (k + 0.5) / nWin;
          const wx = front.ax + (front.bx - front.ax) * t + outX;
          const wy = front.ay + (front.by - front.ay) * t + outY;
          addFacadeWindow(grp, wx, wy, zSill + 1.72, 1.24, 1.08, front.ang, mats.glassMat, frameMat, (seed + k) % 2 === 0);
        }
      }

      // 2º pavimento: janelas e guarda-corpo metálico de varanda
      if (isTwoStory) {
        const nUp = Math.max(1, Math.min(3, Math.floor(fLen / 3.0)));
        for (let k = 0; k < nUp; k++) {
          const t = (k + 0.5) / nUp;
          const wx = front.ax + (front.bx - front.ax) * t + outX;
          const wy = front.ay + (front.by - front.ay) * t + outY;
          addFacadeWindow(grp, wx, wy, zSill + 4.45, 1.28, 1.12, front.ang, mats.glassMat, frameMat, false);
        }
        const rx = front.mx + front.nx * 0.22;
        const ry = front.my + front.ny * 0.22;
        addOpening(grp, rx, ry, zSill + 3.92, 0.06, Math.min(fLen - 0.5, 4.8), 0.07, front.ang, mats.railMat);
        addOpening(grp, rx, ry, zSill + 3.48, 0.05, Math.min(fLen - 0.5, 4.8), 0.06, front.ang, mats.railMat);
      }

      // Toldo simples / marquise em parte das frentes próximas da rua
      if (seed % 4 === 0 && roadNear.d <= 12.5 && fLen >= 4.4) {
        const awn = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, Math.min(fLen * 0.65, 4.2), 0.08),
          mats.awningMats[seed % mats.awningMats.length]
        );
        awn.position.set(front.mx + front.nx * 0.46, front.my + front.ny * 0.46, zSill + 2.68);
        awn.rotation.z = front.ang;
        awn.rotation.y = 0.22;
        awn.castShadow = true;
        grp.add(awn);
      }

      // Avental de concreto ligando fachada/garagem à Rua Periquito sem invadir a pista (checa cantos)
      if (roadNear.d <= 14.0) {
        const frontRoad = nearestOnPolyline(front.mx, front.my, RUA_PERIQUITO_CENTERLINE);
        const safeDepth = Math.min(2.0, frontRoad.d - 3.45);
        if (safeDepth >= 0.55) {
          const halfW = Math.min(fLen + 0.2, 8.8) * 0.5;
          const axMid = front.mx + front.nx * (safeDepth * 0.5);
          const ayMid = front.my + front.ny * (safeDepth * 0.5);
          const f1x = front.mx + front.nx * safeDepth + front.tx * halfW;
          const f1y = front.my + front.ny * safeDepth + front.ty * halfW;
          const f2x = front.mx + front.nx * safeDepth - front.tx * halfW;
          const f2y = front.my + front.ny * safeDepth - front.ty * halfW;
          const dMid = nearestOnPolyline(axMid, ayMid, RUA_PERIQUITO_CENTERLINE).d;
          const d1 = nearestOnPolyline(f1x, f1y, RUA_PERIQUITO_CENTERLINE).d;
          const d2 = nearestOnPolyline(f2x, f2y, RUA_PERIQUITO_CENTERLINE).d;
          if (Math.min(dMid, d1, d2) >= 3.35) {
            const zMid = Math.min(zSill, sampleElev(axMid, ayMid));
            const apron = new THREE.Mesh(
              new THREE.BoxGeometry(safeDepth, halfW * 2, 0.36),
              mats.apronMat
            );
            apron.position.set(axMid, ayMid, zMid - 0.14);
            apron.rotation.z = front.ang;
            apron.receiveShadow = true;
            grp.add(apron);
          }
        }
      }

      allFrontWalls?.push({
        id: bId,
        wallKey: `${bId}_front`,
        buildingId: bId,
        isCorner: false,
        isPriorityNeighborhood: true,
        isCustom3D: true,
        midX: front.mx,
        midY: front.my,
        nx: front.nx,
        ny: front.ny,
        a: [front.ax, front.ay],
        b: [front.bx, front.by],
        ax: front.ax,
        ay: front.ay,
        bx: front.bx,
        by: front.by,
        length: front.len,
        zSill,
        h: wallH,
        streetName: 'Rua Periquito',
      });
    }

    buildingRegistry?.set(bId, {
      bId,
      pts,
      ax: ent.ax,
      zFound: zFoundBot,
      zSill,
      defaultH: wallH,
      defaultBay: 0,
      defaultIsColonial: isColonial,
      defaultRoofType: isColonial ? 'colonial' : 'fibro',
      defaultRoofHex: isColonial ? '#8b462b' : '#a6a9a5',
      defaultHasFence: true,
      streetName: 'Rua Periquito',
      areaM2: ent.areaM2 || 55,
      isGeoportal: true,
      isCustom3D: true,
      frontWall: front ? { midX: front.mx, midY: front.my, nx: front.nx, ny: front.ny } : null,
      slices: [],
    });

    pickEntries?.push({
      bId,
      cx,
      cy,
      zSill,
      h: wallH,
      lenU: Math.max(2.4, ent.ax?.lenU || 6.8),
      lenV: Math.max(2.4, ent.ax?.lenV || 5.8),
      yaw: Math.atan2(ent.ax?.uy || 0, ent.ax?.ux || 1),
    });
  }

  // Fechamento sólido contínuo das calçadas e taludes da esquina Rua Periquito × Travessa Pardal (Q3)
  const buildSidewalkRibbon = (name, pairs, dropM = 3.0) => {
    const pos = [];
    const uv = [];
    const idx = [];
    const pushQuad = (a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1) => {
      const base = pos.length / 3;
      pos.push(...a, ...b, ...c, ...d);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    let sDist = 0;
    const rows = pairs.map(([r, w], i) => {
      if (i > 0) sDist += Math.hypot(r[0] - pairs[i - 1][0][0], r[1] - pairs[i - 1][0][1]);
      const zR = sampleElev(r[0], r[1]) + 0.31;
      const zW = Math.max(zR + 0.03, sampleElev(w[0], w[1]) + 0.24);
      return { r, w, zR, zW, d: sDist };
    });
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i];
      const b = rows[i + 1];
      // Tampo da calçada
      pushQuad([a.r[0], a.r[1], a.zR], [b.r[0], b.r[1], b.zR], [b.w[0], b.w[1], b.zW], [a.w[0], a.w[1], a.zW], a.d * 0.5, 0, b.d * 0.5, 1);
      // Saia frontal voltada para o asfalto
      pushQuad([a.r[0], a.r[1], a.zR - dropM], [b.r[0], b.r[1], b.zR - dropM], [b.r[0], b.r[1], b.zR], [a.r[0], a.r[1], a.zR], a.d * 0.5, 0, b.d * 0.5, 1);
      // Saia traseira junto ao muro
      pushQuad([b.w[0], b.w[1], b.zW - dropM], [a.w[0], a.w[1], a.zW - dropM], [a.w[0], a.w[1], a.zW], [b.w[0], b.w[1], b.zW], b.d * 0.5, 0, a.d * 0.5, 1);
    }
    if (rows.length >= 2) {
      const f = rows[0];
      const l = rows[rows.length - 1];
      // Tampa oeste (fecha visão lateral do vão na esquina da Travessa Pardal)
      pushQuad([f.r[0], f.r[1], f.zR - dropM], [f.w[0], f.w[1], f.zW - dropM], [f.w[0], f.w[1], f.zW], [f.r[0], f.r[1], f.zR]);
      // Tampa leste
      pushQuad([l.w[0], l.w[1], l.zW - dropM], [l.r[0], l.r[1], l.zR - dropM], [l.r[0], l.r[1], l.zR], [l.w[0], l.w[1], l.zW]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: 0xb5b1a8,
        roughness: 0.92,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    grp.add(mesh);
  };

  // Flanco norte da Travessa Pardal (sólido fechado com tampas laterais, fecha 100% o vão esquerdo sem invadir a pista)
  buildSidewalkRibbon('calcada_fechamento_tv_pardal_norte', [
    [[-218.8, 199.8], [-219.6, 202.8]],
    [[-216.2, 199.1], [-216.4, 202.1]],
    [[-213.6, 199.8], [-213.8, 202.7]],
    [[-210.8, 200.8], [-211.0, 203.6]],
    [[-207.8, 201.9], [-208.0, 204.7]],
    [[-205.0, 202.9], [-205.2, 205.6]],
  ], 3.8);

  // Vegetação de quintal confirmada na ortofoto municipal (Q1, Q3 e Q5)
  const yardSpots = [
    [-242.5, 249.0, 1.15],
    [-239.0, 243.5, 0.95],
    [-214.2, 248.5, 1.10],
    [-231.2, 196.2, 1.05],
    [-234.8, 192.4, 1.15],
    [-228.5, 191.5, 0.90],
    [-230.8, 175.2, 1.00],
    [-234.2, 169.5, 1.12],
  ];
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.94 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x3b6e2f, roughness: 0.82, side: THREE.DoubleSide });
  const leafLight = new THREE.MeshStandardMaterial({ color: 0x4f8a3c, roughness: 0.80, side: THREE.DoubleSide });
  const frondGeo = new THREE.ConeGeometry(0.45, 2.35, 5);
  frondGeo.scale(0.55, 1.0, 0.16);
  for (let i = 0; i < yardSpots.length; i++) {
    const [tx, ty, sc] = yardSpots[i];
    const tz = sampleElev(tx, ty);
    const tree = new THREE.Group();
    tree.position.set(tx, ty, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * sc, 0.18 * sc, 3.0 * sc, 6), trunkMat);
    trunk.rotation.x = Math.PI * 0.5;
    trunk.position.z = 1.4 * sc;
    trunk.castShadow = true;
    tree.add(trunk);
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2 + (i * 0.45);
      const frond = new THREE.Mesh(frondGeo, f % 2 === 0 ? leafDark : leafLight);
      frond.scale.setScalar(sc);
      frond.position.set(Math.cos(ang) * 0.85 * sc, Math.sin(ang) * 0.85 * sc, 2.85 * sc);
      frond.rotation.z = ang - Math.PI * 0.5;
      frond.rotation.x = -0.95;
      frond.castShadow = true;
      tree.add(frond);
    }
    grp.add(tree);
  }

  group.add(grp);
}
