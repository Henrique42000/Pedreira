import * as THREE from 'three';
import { seededRng, hashStringSeed } from '/lib/street_realism.js';
import { PRACA_JB_CENTER_LOCAL } from '/lib/praca_joao_de_barro.js';
import { findStreetFacingEdge } from './rua_periquito_detail.js';

// Eixo oficial OSM way 485514438 — Rua Tucano (205 m, liga Rua Periquito à Rua João de Barro)
export const RUA_TUCANO_CENTERLINE = [
  [-229.58, 140.66], [-240.70, 129.28], [-251.66, 119.99], [-256.16, 114.19],
  [-259.75, 108.25], [-268.05, 92.40], [-275.71, 79.68], [-278.10, 72.49],
  [-278.18, 66.28], [-276.13, 59.78], [-264.11, 46.93], [-255.48, 36.38],
  [-254.55, 33.16], [-254.48, 28.21], [-255.25, 22.40], [-257.99, 17.09],
  [-267.49, 6.09], [-277.30, -3.78], [-287.11, -10.64], [-293.79, -13.21],
  [-297.80, -14.13], [-299.94, -13.92], [-301.70, -13.39],
];

// 40 edificações oficiais Geoportal 1:1000 exclusivas da Rua Tucano (excluindo as 10 compartilhadas com Rua Periquito)
const RUA_TUCANO_NEW_IDS = [
  28523, 28524, 28543, 28544, 28549, 28550, 28551, 28552, 28554, 28555,
  28556, 28557, 28558, 28559, 28560, 28562, 28592, 28593, 28594, 28595,
  28596, 28597, 28598, 28599, 28600, 28604, 28605, 28607, 28608, 28699,
  28700, 28724, 28725, 28726, 28730, 28732, 28733, 79408, 79410, 79422,
];

// 17 edificações oficiais Geoportal 1:1000 no entorno imediato da Praça João de Barro (raio <= 38 m)
const PRACA_JB_NEW_IDS = [
  26600, 26602, 27989, 28395, 28398, 28399, 28400, 28401, 28402, 28460,
  28461, 28463, 28464, 28483, 28484, 28485, 28486,
];

const PRACA_JB_ID_SET = new Set(PRACA_JB_NEW_IDS.map((id) => `gp1k_${id}`));

export const CUSTOM_PRACA_TUCANO_BIDS = new Set([
  ...RUA_TUCANO_NEW_IDS.map((id) => `gp1k_${id}`),
  ...PRACA_JB_NEW_IDS.map((id) => `gp1k_${id}`),
]);

// Comércios reais identificados nos pontos locais (Places + Geoportal 1:1000)
const COMMERCIAL_SPECS = {
  gp1k_28460: {
    label: 'AÇOUGUE PEDREIRA',
    sublabel: 'Carnes Frescas · Pedreira',
    wallHex: '#f1ece4',
    dadoHex: '#c8d1d9',
    signBg: '#991b1b',
    signFg: '#ffffff',
    awningHex: '#b91c1c',
    streetName: 'Praça João de Barro',
    shutterCount: 2,
  },
  gp1k_28485: {
    label: 'COMERCIAL MORAES',
    sublabel: 'R. João de Barro, 167',
    wallHex: '#eae3d2',
    dadoHex: '#4b5e73',
    signBg: '#1e3a8a',
    signFg: '#fde047',
    awningHex: '#1d4ed8',
    streetName: 'Praça João de Barro',
    shutterCount: 2,
  },
  gp1k_28401: {
    label: 'ESPAÇO FASHION',
    sublabel: 'R. João de Barro, 351',
    wallHex: '#efe9e4',
    dadoHex: '#6b6560',
    signBg: '#1f2937',
    signFg: '#f5f3ef',
    awningHex: '#374151',
    streetName: 'Praça João de Barro',
    shutterCount: 1,
  },
  gp1k_28544: {
    label: 'PANIFICADORA BOM GOSTO',
    sublabel: 'R. João de Barro · Pedreira',
    wallHex: '#f0e2ca',
    dadoHex: '#7a5438',
    signBg: '#78350f',
    signFg: '#fef3c7',
    awningHex: '#92400e',
    streetName: 'Rua Tucano',
    shutterCount: 2,
  },
};

function makeSeededPlasterTex(hex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);
  const rnd = seededRng(hashStringSeed(hex) || 3313);
  for (let i = 0; i < 2200; i++) {
    const x = Math.floor(rnd() * 256);
    const y = Math.floor(rnd() * 256);
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.038)' : 'rgba(32,26,20,0.042)';
    ctx.fillRect(x, y, 2 + Math.floor(rnd() * 3), 2 + Math.floor(rnd() * 2));
  }
  const g = ctx.createLinearGradient(0, 200, 0, 256);
  g.addColorStop(0, 'rgba(50,45,38,0)');
  g.addColorStop(1, 'rgba(50,45,38,0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 200, 256, 56);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.18, 0.18);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTiledDadoTex(hex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  for (let p = 0; p < 128; p += 32) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 128); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(128, p); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.65, 0.65);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignTexture(label, sublabel, bgHex, fgHex) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${label.length > 18 ? 30 : 38}px sans-serif`;
  ctx.fillText(label, 256, 52);
  ctx.font = '500 20px sans-serif';
  ctx.globalAlpha = 0.88;
  ctx.fillText(sublabel, 256, 94);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeShutterTex(hex = '#525f6d') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 7) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, y, 128, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, y + 2, 128, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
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
  const rnd = seededRng(5471);
  for (let r = 0; r < 16; r++) {
    const off = r % 2 === 0 ? 0 : 16;
    for (let col = -1; col <= 8; col++) {
      const sh = Math.floor((rnd() - 0.5) * 22);
      ctx.fillStyle = `rgb(${170 + sh},${88 + Math.round(sh * 0.58)},${56 + Math.round(sh * 0.4)})`;
      ctx.fillRect(col * 32 + off + 1.5, r * 16 + 1.5, 29, 13);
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
  ctx.fillStyle = '#8b472c';
  ctx.fillRect(0, 0, 256, 256);
  const rnd = seededRng(6211);
  for (let r = 0; r < 12; r++) {
    for (let col = 0; col < 14; col++) {
      const sh = Math.floor((rnd() - 0.5) * 24);
      ctx.fillStyle = `rgb(${155 + sh},${76 + Math.round(sh * 0.55)},${45 + Math.round(sh * 0.38)})`;
      ctx.fillRect(col * 18.3 + 1, r * 21.3 + 1, 16, 19);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.28, 0.28);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFibroTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#a4a8a4';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#707470';
  for (let x = 0; x < 128; x += 12) ctx.fillRect(x, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.45, 0.45);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function nearestOnPolyline(px, py, line) {
  let best = { d: Infinity, sx: px, sy: py };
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
    if (d < best.d) best = { d, sx, sy };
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

function addOpening(parent, x, y, zCenter, thickness, w, h, rotAng, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(thickness, w, h), mat);
  m.position.set(x, y, zCenter);
  m.rotation.z = rotAng;
  parent.add(m);
}

function addFacadeWindow(parent, x, y, zCenter, w, h, rotAng, glassMat, frameMat) {
  const wg = new THREE.Group();
  wg.add(new THREE.Mesh(new THREE.BoxGeometry(0.10, w, h), glassMat));
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.16, w + 0.14, 0.08), frameMat);
  top.position.set(0.02, 0, h * 0.5);
  const bot = top.clone();
  bot.position.set(0.02, 0, -h * 0.5);
  const mid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, h), frameMat);
  mid.position.set(0.02, 0, 0);
  wg.add(top, bot, mid);
  wg.position.set(x, y, zCenter);
  wg.rotation.z = rotAng;
  parent.add(wg);
}

export function buildPracaTucanoShowcase({
  group,
  sampleElev,
  allFrontWalls,
  buildingRegistry,
  pickEntries,
  entryByBid,
}) {
  if (!entryByBid || entryByBid.size === 0) return;

  const plasterHexes = ['#ede6d8', '#e2d7c3', '#d6e1e8', '#d4dfd0', '#e9d7b2', '#e4cec1', '#d7d7d3', '#efe8da'];
  const plasterMats = plasterHexes.map((h) => new THREE.MeshStandardMaterial({ map: makeSeededPlasterTex(h), roughness: 0.90 }));
  const brickMat = new THREE.MeshStandardMaterial({ map: makeBrickTex(), roughness: 0.94 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x8a867e, roughness: 0.95 });
  const columnMat = new THREE.MeshStandardMaterial({ color: 0xc0bbb2, roughness: 0.91 });
  const colonialMat = new THREE.MeshStandardMaterial({ map: makeColonialRoofTex(), roughness: 0.84, side: THREE.DoubleSide });
  const fibroMat = new THREE.MeshStandardMaterial({ map: makeFibroTex(), roughness: 0.86, side: THREE.DoubleSide });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1f3040, roughness: 0.28, metalness: 0.35 });
  const frameDark = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.54, metalness: 0.42 });
  const frameLight = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.56 });
  const doorWood = new THREE.MeshStandardMaterial({ color: 0x6b452a, roughness: 0.78 });
  const shutterMat = new THREE.MeshStandardMaterial({ map: makeShutterTex('#566371'), roughness: 0.50, metalness: 0.42 });
  const gateMats = ['#78838c', '#2b4a68', '#4a554c', '#5b4338'].map(
    (hex) => new THREE.MeshStandardMaterial({ map: makeShutterTex(hex), roughness: 0.58, metalness: 0.34 })
  );
  const apronMat = new THREE.MeshStandardMaterial({ color: 0xb8b4ab, roughness: 0.92 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x1d68a8, roughness: 0.42 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x333c48, roughness: 0.50, metalness: 0.58 });

  const grp = new THREE.Group();
  grp.name = 'praca_jb_rua_tucano_detalhada';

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

    const comm = COMMERCIAL_SPECS[bId] || null;
    const isPraca = PRACA_JB_ID_SET.has(bId);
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

    // Face either Praça João de Barro center or Rua Tucano centerline
    const target = isPraca
      ? { sx: PRACA_JB_CENTER_LOCAL.x, sy: PRACA_JB_CENTER_LOCAL.y, d: Math.hypot(cx - PRACA_JB_CENTER_LOCAL.x, cy - PRACA_JB_CENTER_LOCAL.y) }
      : nearestOnPolyline(cx, cy, RUA_TUCANO_CENTERLINE);
    const isRuin = Boolean(ent.isRuinOrBrick || ent.prop?.LAYER === 'ED_CONSTRUCAO_FUNDACAO_RUINA');
    const roadNear = nearestOnPolyline(cx, cy, RUA_TUCANO_CENTERLINE);
    const zRoad = sampleElev(target.sx, target.sy);
    // Avoid towering concrete cliffs for roadside buildings sitting on steep slopes
    const zSill = comm
      ? Math.min(Math.max(zGroundC, zRoad - 0.10), zRoad + 0.85) + 0.08
      : Math.min(Math.max(zGroundC, zRoad - 0.14), zRoad + 2.6) + 0.08;
    const zFoundBot = minZ - 2.4;

    if (isRuin) {
      const ruinH = 1.05 + (seed % 3) * 0.18;
      grp.add(extrudePolyZUp(pts, zFoundBot, Math.max(0.4, zSill - zFoundBot), plinthMat));
      grp.add(extrudePolyZUp(pts, zSill, ruinH, brickMat));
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
        streetName: isPraca ? 'Praça João de Barro' : 'Rua Tucano',
        areaM2: ent.areaM2 || 20,
        isGeoportal: true,
        isCustom3D: true,
        frontWall: null,
        slices: [],
      });
      continue;
    }

    const isTwoStory = comm ? (ent.areaM2 || 0) >= 85 : ((ent.areaM2 || 40) >= 64 && (seed % 5 <= 1));
    const wallH = comm ? (isTwoStory ? 6.4 : 3.95) : (isTwoStory ? 5.9 + (seed % 2) * 0.35 : 3.1 + (seed % 3) * 0.25);
    const isBrick = !comm && (seed % 5 === 0);
    const wallMat = comm
      ? new THREE.MeshStandardMaterial({ map: makeSeededPlasterTex(comm.wallHex), roughness: 0.86 })
      : (isBrick ? brickMat : plasterMats[seed % plasterMats.length]);
    const isColonial = comm ? false : ((seed >> 2) % 3 !== 0);
    const roofMat = isColonial ? colonialMat : fibroMat;
    const frameMat = seed % 2 === 0 ? frameDark : frameLight;

    // Fundação + corpo principal
    grp.add(extrudePolyZUp(pts, zFoundBot, zSill - zFoundBot, plinthMat));
    grp.add(extrudePolyZUp(pts, zSill, wallH, wallMat));

    if (comm) {
      const dadoMat = new THREE.MeshStandardMaterial({ map: makeTiledDadoTex(comm.dadoHex), roughness: 0.62 });
      grp.add(extrudePolyZUp(pts, zSill, 1.05, dadoMat));
    } else {
      grp.add(extrudePolyZUp(pts, zSill, 0.44, plinthMat));
    }

    if (isTwoStory) {
      grp.add(extrudePolyZUp(pts, zSill + (comm ? 3.4 : 2.95), 0.20, columnMat));
    }
    grp.add(extrudePolyZUp(pts, zSill + wallH, 0.24, columnMat));
    grp.add(extrudePolyZUp(pts, zSill + wallH + 0.22, isColonial ? 0.26 : 0.12, roofMat));

    if ((comm || seed % 3 === 0) && (ent.areaM2 || 40) >= 42) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.48, 0.72, 12), tankMat);
      tank.rotation.x = Math.PI * 0.5;
      tank.position.set(cx, cy, zSill + wallH + 0.82);
      tank.castShadow = true;
      grp.add(tank);
    }

    const front = findStreetFacingEdge(pts, target.sx, target.sy);
    void roadNear;
    if (front) {
      const fLen = front.len;
      const outX = front.nx * 0.09;
      const outY = front.ny * 0.09;

      if (comm) {
        // Fachada comercial completa: portas de aço de enrolar, marquise/toldo e letreiro integrado
        const nShut = Math.min(comm.shutterCount, fLen >= 6.8 ? 2 : 1);
        for (let s = 0; s < nShut; s++) {
          const t = nShut === 1 ? 0.5 : (s === 0 ? 0.30 : 0.70);
          const sx = front.ax + (front.bx - front.ax) * t + outX;
          const sy = front.ay + (front.by - front.ay) * t + outY;
          addOpening(
            grp, sx, sy, zSill + 1.28, 0.14,
            Math.min(2.8, fLen * (nShut === 1 ? 0.58 : 0.34)), 2.52, front.ang,
            bId === 'gp1k_28401' ? glassMat : shutterMat
          );
        }

        // Marquise / toldo comercial saliente
        const awnW = Math.min(fLen + 0.15, 9.2);
        const awnMat = new THREE.MeshStandardMaterial({ color: comm.awningHex, roughness: 0.65, side: THREE.DoubleSide });
        const awn = new THREE.Mesh(new THREE.BoxGeometry(1.45, awnW, 0.10), awnMat);
        awn.position.set(front.mx + front.nx * 0.72, front.my + front.ny * 0.72, zSill + 2.78);
        awn.rotation.z = front.ang;
        awn.rotation.y = 0.14;
        awn.castShadow = true;
        grp.add(awn);

        // Placa letreiro integrada acima da marquise (PlaneGeometry frontal com base ortonormal correta)
        const signTex = makeSignTexture(comm.label, comm.sublabel, comm.signBg, comm.signFg);
        const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42, metalness: 0.08 });
        const signW = Math.min(fLen * 0.86, 5.4);
        const signH = Math.min(1.08, Math.max(0.84, signW * 0.24));
        const signHolder = new THREE.Group();
        signHolder.position.set(front.mx + front.nx * 0.22, front.my + front.ny * 0.22, zSill + 3.42);
        signHolder.rotation.z = front.ang;
        const signFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, signW + 0.12, signH + 0.10), frameDark);
        signHolder.add(signFrame);
        const signFace = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), signMat);
        // Local +X faces outward (front.nx, front.ny), +Z is UP, +Y is screen-right
        const signBasis = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(0, 0, 1),
          new THREE.Vector3(1, 0, 0)
        );
        signFace.setRotationFromMatrix(signBasis);
        signFace.position.set(0.068, 0, 0);
        signHolder.add(signFace);
        grp.add(signHolder);

        if (isTwoStory) {
          const nUp = Math.max(2, Math.min(3, Math.floor(fLen / 2.9)));
          for (let k = 0; k < nUp; k++) {
            const t = (k + 0.5) / nUp;
            const wx = front.ax + (front.bx - front.ax) * t + outX;
            const wy = front.ay + (front.by - front.ay) * t + outY;
            addFacadeWindow(grp, wx, wy, zSill + 4.92, 1.32, 1.15, front.ang, glassMat, frameDark);
          }
          addOpening(grp, front.mx + front.nx * 0.24, front.my + front.ny * 0.24, zSill + 4.32, 0.06, Math.min(fLen - 0.5, 5.8), 0.07, front.ang, railMat);
        }
      } else {
        const hasGarage = fLen >= 5.2 && (seed % 3 !== 1);
        if (hasGarage) {
          const gx = front.ax + (front.bx - front.ax) * 0.34 + outX;
          const gy = front.ay + (front.by - front.ay) * 0.34 + outY;
          addOpening(grp, gx, gy, zSill + 1.18, 0.12, Math.min(2.75, fLen * 0.42), 2.24, front.ang, gateMats[seed % gateMats.length]);
          const dx = front.ax + (front.bx - front.ax) * 0.74 + outX;
          const dy = front.ay + (front.by - front.ay) * 0.74 + outY;
          addOpening(grp, dx, dy, zSill + 1.08, 0.12, 0.90, 2.08, front.ang, doorWood);
        } else {
          const nWin = Math.max(1, Math.min(3, Math.floor(fLen / 2.8)));
          for (let k = 0; k < nWin; k++) {
            const t = (k + 0.5) / nWin;
            const wx = front.ax + (front.bx - front.ax) * t + outX;
            const wy = front.ay + (front.by - front.ay) * t + outY;
            addFacadeWindow(grp, wx, wy, zSill + 1.72, 1.24, 1.08, front.ang, glassMat, frameMat);
          }
        }
        if (isTwoStory) {
          const nUp = Math.max(1, Math.min(3, Math.floor(fLen / 3.0)));
          for (let k = 0; k < nUp; k++) {
            const t = (k + 0.5) / nUp;
            const wx = front.ax + (front.bx - front.ax) * t + outX;
            const wy = front.ay + (front.by - front.ay) * t + outY;
            addFacadeWindow(grp, wx, wy, zSill + 4.45, 1.28, 1.12, front.ang, glassMat, frameMat);
          }
          addOpening(grp, front.mx + front.nx * 0.22, front.my + front.ny * 0.22, zSill + 3.92, 0.06, Math.min(fLen - 0.5, 4.8), 0.07, front.ang, railMat);
        }
      }

      // Avental de concreto ligando fachada/loja à calçada
      const apronDepth = comm ? 2.4 : Math.min(3.8, Math.max(1.1, target.d * 0.30));
      const apron = new THREE.Mesh(
        new THREE.BoxGeometry(apronDepth, Math.min(fLen + 0.4, 10.2), 0.22),
        apronMat
      );
      apron.position.set(
        front.mx + front.nx * (apronDepth * 0.5),
        front.my + front.ny * (apronDepth * 0.5),
        Math.min(zSill, zRoad) - 0.02
      );
      apron.rotation.z = front.ang;
      apron.receiveShadow = true;
      grp.add(apron);

      const streetName = comm?.streetName || (isPraca ? 'Praça João de Barro' : 'Rua Tucano');
      allFrontWalls?.push({
        id: bId,
        wallKey: `${bId}_front`,
        buildingId: bId,
        isCorner: Boolean(comm),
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
        streetName,
      });
    }

    const streetLabel = comm?.streetName || (isPraca ? 'Praça João de Barro' : 'Rua Tucano');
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
      defaultRoofHex: isColonial ? '#8b472c' : '#a4a8a4',
      defaultHasFence: !comm,
      streetName: streetLabel,
      areaM2: ent.areaM2 || 60,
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
      lenU: Math.max(2.4, ent.ax?.lenU || 7.0),
      lenV: Math.max(2.4, ent.ax?.lenV || 6.0),
      yaw: Math.atan2(ent.ax?.uy || 0, ent.ax?.ux || 1),
    });
  }

  group.add(grp);
}
