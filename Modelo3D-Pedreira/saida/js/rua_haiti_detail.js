import * as THREE from 'three';

// Todos os 47 edifícios oficiais Geoportal 1:1000 no corredor da Rua Haiti e travessas centrais
// (d <= 18 m do eixo oficial, área >= 18 m²). Inclui 40 pavimentos térreos + 7 volumes superiores (29xxx).
export const RUA_HAITI_CENTERLINE = [
  [-123.83, -2.19], [-87.46, 13.41], [-73.37, 19.64], [-47.57, 30.02],
  [-32.62, 37.4], [-19.28, 44.24], [-9.09, 48.71], [-1.01, 52.02],
  [10.58, 56.35], [26.37, 62.44], [41.91, 68.79], [47.1, 70.5],
  [52.79, 72.33], [57.34, 73.63], [64.06, 75.4],
];

const RUA_HAITI_GROUND_IDS = [
  35031, 35030, 34830, 34831, 34920, 79437, 34832, 34919, 34833, 34834,
  34923, 34808, 34835, 34924, 34925, 34837, 34932, 34931, 34838, 34934,
  34839, 34845, 34846, 34935, 34903, 79533, 33976, 34950, 34951, 34952,
  79534, 33981, 34953, 34954, 34856, 34855, 34955, 34853, 34956, 34854,
];

const RUA_HAITI_UPPER_IDS = new Set([29278, 29277, 29271, 29276, 29269, 29275, 29270]);

export const CUSTOM_RUA_HAITI_BIDS = new Set([
  ...RUA_HAITI_GROUND_IDS.map((id) => `gp1k_${id}`),
  ...Array.from(RUA_HAITI_UPPER_IDS, (id) => `gp1k_${id}`),
]);

// Ponto de teleporte no trecho central da Rua Haiti
export const RUA_HAITI_TELEPORT = {
  nome: 'Rua Haiti (Corredor Detalhado)',
  x: -36.0,
  z: -36.0,
  lookX: 6.0,
  lookZ: -54.0,
};

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function makeBrickTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#a89f96';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 16;
  const cols = 8;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const sh = ((r * 29 + col * 17) % 24) - 12;
      ctx.fillStyle = `rgb(${168 + sh},${86 + Math.round(sh * 0.6)},${56 + Math.round(sh * 0.45)})`;
      ctx.fillRect(col * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.32, 0.32);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlasterTex(hex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);
  let s = hashSeed(hex) || 4099;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 2200; i++) {
    const x = Math.floor(rnd() * 256);
    const y = Math.floor(rnd() * 256);
    const w = 1 + Math.floor(rnd() * 4);
    const h = 1 + Math.floor(rnd() * 3);
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(30,25,20,0.04)';
    ctx.fillRect(x, y, w, h);
  }
  // Leve marca de umidade junto à base
  const g = ctx.createLinearGradient(0, 204, 0, 256);
  g.addColorStop(0, 'rgba(60,55,48,0)');
  g.addColorStop(1, 'rgba(60,55,48,0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 204, 256, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.18, 0.18);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeColonialRoofTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8e4a2f';
  ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 12; r++) {
    for (let col = 0; col < 14; col++) {
      const sh = ((r * 13 + col * 19) % 22) - 11;
      ctx.fillStyle = `rgb(${152 + sh},${76 + Math.round(sh * 0.6)},${46 + Math.round(sh * 0.4)})`;
      ctx.fillRect(col * 18.3 + 1, r * 21.3 + 1, 16, 19);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.28, 0.28);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCorrugatedTex(baseHex = '#a8aba7', lineHex = '#757a75') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = lineHex;
  for (let x = 0; x < 128; x += 12) ctx.fillRect(x, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.45, 0.45);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRollingGateTex(hex = '#8b949d') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y, 128, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, y + 2, 128, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function nearestOnHaiti(px, py) {
  let best = { d: Infinity, sx: px, sy: py, ang: 0 };
  for (let i = 0; i < RUA_HAITI_CENTERLINE.length - 1; i++) {
    const [ax, ay] = RUA_HAITI_CENTERLINE[i];
    const [bx, by] = RUA_HAITI_CENTERLINE[i + 1];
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

function findStreetFacingEdge(pts, targetX, targetY) {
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

function createMaterialsPalette() {
  const plasterHexes = ['#ebe5d8', '#e3dac8', '#d7e2ea', '#d6e3d2', '#ecdcb4', '#e5cfc4', '#d8d8d4', '#f0e7d6'];
  const plasterMats = plasterHexes.map((hex) => new THREE.MeshStandardMaterial({ map: makePlasterTex(hex), roughness: 0.9 }));
  const brickMat = new THREE.MeshStandardMaterial({ map: makeBrickTex(), roughness: 0.94 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x8f8c85, roughness: 0.95 });
  const columnMat = new THREE.MeshStandardMaterial({ color: 0xc2beb6, roughness: 0.92 });
  const colonialMat = new THREE.MeshStandardMaterial({ map: makeColonialRoofTex(), roughness: 0.84, side: THREE.DoubleSide });
  const fibroMat = new THREE.MeshStandardMaterial({ map: makeCorrugatedTex('#a8aba7', '#737874'), roughness: 0.86, side: THREE.DoubleSide });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x223240, roughness: 0.3, metalness: 0.35 });
  const frameDark = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.55, metalness: 0.45 });
  const frameLight = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.58 });
  const doorWood = new THREE.MeshStandardMaterial({ color: 0x6e472b, roughness: 0.78 });
  const gateMats = ['#7b858e', '#2d4a66', '#4a554c', '#5b4338'].map(
    (hex) => new THREE.MeshStandardMaterial({ map: makeRollingGateTex(hex), roughness: 0.58, metalness: 0.38 })
  );
  const apronMat = new THREE.MeshStandardMaterial({ color: 0xbcb8af, roughness: 0.93 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x1d68a8, roughness: 0.42 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.52, metalness: 0.65 });
  return { plasterMats, brickMat, plinthMat, columnMat, colonialMat, fibroMat, glassMat, frameDark, frameLight, doorWood, gateMats, apronMat, tankMat, railMat };
}

function addFacadeWindowZUp(parent, x, y, zCenter, w, h, rotAng, glassMat, frameMat) {
  const winGroup = new THREE.Group();
  const pane = new THREE.Mesh(new THREE.BoxGeometry(0.1, w, h), glassMat);
  winGroup.add(pane);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.16, w + 0.14, 0.08), frameMat);
  top.position.set(0.02, 0, h * 0.5);
  const bot = top.clone();
  bot.position.set(0.02, 0, -h * 0.5);
  winGroup.add(top, bot);
  const mid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, h), frameMat);
  mid.position.set(0.02, 0, 0);
  winGroup.add(mid);
  winGroup.position.set(x, y, zCenter);
  winGroup.rotation.z = rotAng;
  parent.add(winGroup);
}

function addFacadeOpeningZUp(parent, x, y, zCenter, thickness, w, h, rotAng, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(thickness, w, h), mat);
  m.position.set(x, y, zCenter);
  m.rotation.z = rotAng;
  parent.add(m);
}

export function buildRuaHaitiShowcase({
  group,
  sampleElev,
  allFrontWalls,
  buildingRegistry,
  pickEntries,
  entryByBid,
}) {
  if (!entryByBid || entryByBid.size === 0) return;

  const mats = createMaterialsPalette();
  const haitiGroup = new THREE.Group();
  haitiGroup.name = 'rua_haiti_detalhada';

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

    const numId = parseInt(String(bId).replace(/\D+/g, ''), 10) || 0;
    const isUpper = RUA_HAITI_UPPER_IDS.has(numId);
    const seed = hashSeed(bId);
    const cx = ent.ax?.cx ?? pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = ent.ax?.cy ?? pts.reduce((s, p) => s + p[1], 0) / pts.length;

    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [px, py] of pts) {
      const z = sampleElev(px, py);
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const zGroundC = sampleElev(cx, cy);
    if (zGroundC < minZ) minZ = zGroundC;
    if (zGroundC > maxZ) maxZ = zGroundC;

    const roadNear = nearestOnHaiti(cx, cy);
    const zRoad = sampleElev(roadNear.sx, roadNear.sy);
    const zSill = isUpper ? Math.max(zGroundC, zRoad) + 3.15 : Math.max(zGroundC, zRoad - 0.15) + 0.08;
    const zFoundBot = isUpper ? zSill - 0.25 : minZ - 2.4;

    const isBrick = seed % 5 === 0;
    const wallMat = isBrick ? mats.brickMat : mats.plasterMats[seed % mats.plasterMats.length];
    const isColonial = (seed >> 2) % 3 !== 0;
    const roofMat = isColonial ? mats.colonialMat : mats.fibroMat;
    const wallH = isUpper ? 2.95 + (seed % 2) * 0.25 : 3.05 + (seed % 3) * 0.28;
    const frameMat = seed % 2 === 0 ? mats.frameDark : mats.frameLight;

    // Fundação / embasamento enterrado na encosta
    if (!isUpper) {
      haitiGroup.add(extrudePolyZUp(pts, zFoundBot, zSill - zFoundBot, mats.plinthMat));
    }
    // Corpo principal do imóvel no polígono exato Geoportal 1:1000
    haitiGroup.add(extrudePolyZUp(pts, zSill, wallH, wallMat));

    // Cinta / rodapé e platibanda superior
    if (!isUpper) {
      haitiGroup.add(extrudePolyZUp(pts, zSill, 0.42, mats.plinthMat));
    }
    haitiGroup.add(extrudePolyZUp(pts, zSill + wallH, 0.24, mats.columnMat));
    haitiGroup.add(extrudePolyZUp(pts, zSill + wallH + 0.22, isColonial ? 0.26 : 0.12, roofMat));

    // Pilares de concreto nos cantos se for tijolo aparente (padrão real MG)
    if (isBrick) {
      for (let i = 0; i < Math.min(pts.length, 8); i++) {
        const [px, py] = pts[i];
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, wallH + 0.1), mats.columnMat);
        pil.position.set(px, py, zSill + wallH * 0.5);
        haitiGroup.add(pil);
      }
    }

    // Caixa d'água azul em parte das coberturas residenciais
    if ((isUpper || (seed % 3 === 0)) && (ent.areaM2 || 40) >= 42) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.48, 0.72, 12), mats.tankMat);
      tank.rotation.x = Math.PI * 0.5;
      tank.position.set(cx, cy, zSill + wallH + 0.85);
      tank.castShadow = true;
      haitiGroup.add(tank);
    }

    // Fachada voltada para a Rua Haiti: portas, garagem, janelas, guarda-corpo e avental de concreto
    const front = findStreetFacingEdge(pts, roadNear.sx, roadNear.sy);
    if (front) {
      const fLen = front.len;
      const outX = front.nx * 0.08;
      const outY = front.ny * 0.08;

      if (!isUpper && fLen >= 5.2 && (seed % 3 !== 1)) {
        // Portão metálico de garagem corrugado
        const gx = front.ax + (front.bx - front.ax) * 0.34 + outX;
        const gy = front.ay + (front.by - front.ay) * 0.34 + outY;
        addFacadeOpeningZUp(
          haitiGroup,
          gx,
          gy,
          zSill + 1.18,
          0.12,
          Math.min(2.75, fLen * 0.42),
          2.25,
          front.ang,
          mats.gateMats[seed % mats.gateMats.length]
        );
        // Porta social ao lado
        const dx = front.ax + (front.bx - front.ax) * 0.72 + outX;
        const dy = front.ay + (front.by - front.ay) * 0.72 + outY;
        addFacadeOpeningZUp(haitiGroup, dx, dy, zSill + 1.1, 0.12, 0.92, 2.1, front.ang, mats.doorWood);
      } else {
        // Janelas distribuídas uniformemente pela fachada real
        const nWin = Math.max(1, Math.min(3, Math.floor(fLen / 2.9)));
        for (let k = 0; k < nWin; k++) {
          const t = (k + 0.5) / nWin;
          const wx = front.ax + (front.bx - front.ax) * t + outX;
          const wy = front.ay + (front.by - front.ay) * t + outY;
          addFacadeWindowZUp(
            haitiGroup,
            wx,
            wy,
            zSill + wallH * 0.58,
            1.28,
            1.08,
            front.ang,
            mats.glassMat,
            frameMat
          );
        }
        if (isUpper) {
          // Guarda-corpo metálico frontal (varanda típica de sobrado)
          const rx = front.mx + front.nx * 0.24;
          const ry = front.my + front.ny * 0.24;
          addFacadeOpeningZUp(haitiGroup, rx, ry, zSill + 0.95, 0.06, Math.min(fLen - 0.4, 5.2), 0.08, front.ang, mats.railMat);
          addFacadeOpeningZUp(haitiGroup, rx, ry, zSill + 0.5, 0.05, Math.min(fLen - 0.4, 5.2), 0.06, front.ang, mats.railMat);
        }
      }

      // Avental frontal de concreto fechando o vão entre lote/fachada e Rua Haiti
      if (!isUpper && roadNear.d <= 14.5) {
        const apronDepth = Math.min(4.2, Math.max(1.2, roadNear.d * 0.35));
        const ax = front.mx + front.nx * (apronDepth * 0.5);
        const ay = front.my + front.ny * (apronDepth * 0.5);
        const apron = new THREE.Mesh(
          new THREE.BoxGeometry(apronDepth, Math.min(fLen + 0.4, 9.5), 0.22),
          mats.apronMat
        );
        apron.position.set(ax, ay, Math.min(zSill, zRoad) - 0.02);
        apron.rotation.z = front.ang;
        apron.receiveShadow = true;
        haitiGroup.add(apron);
      }

      // Registro nas listas do mapa, minimapa, busca e editor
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
        ax: front.ax,
        ay: front.ay,
        bx: front.bx,
        by: front.by,
        length: front.len,
        zSill,
        h: wallH,
        streetName: 'Rua Haiti',
      });
    }

    if (buildingRegistry) {
      buildingRegistry.set(bId, {
        bId,
        pts,
        ax: ent.ax,
        zFound: zFoundBot,
        zSill,
        defaultH: wallH,
        defaultBay: 0,
        defaultIsColonial: isColonial,
        defaultRoofType: isColonial ? 'colonial' : 'fibro',
        defaultRoofHex: isColonial ? '#8e4a2f' : '#a8aba7',
        defaultHasFence: !isUpper,
        streetName: 'Rua Haiti',
        areaM2: ent.areaM2 || 60,
        isGeoportal: true,
        isCustom3D: true,
        frontWall: front ? { midX: front.mx, midY: front.my, nx: front.nx, ny: front.ny } : null,
        slices: [],
      });
    }
    if (pickEntries) {
      pickEntries.push({
        bId,
        cx,
        cy,
        zSill,
        h: wallH,
        lenU: Math.max(2.4, ent.ax?.lenU || 7.0),
        lenV: Math.max(2.4, ent.ax?.lenV || 6.0),
        yaw: Math.atan2(ent.ax?.uy || 0, ent.ax?.ux || 1),
      });
    }
  }

  group.add(haitiGroup);
}
