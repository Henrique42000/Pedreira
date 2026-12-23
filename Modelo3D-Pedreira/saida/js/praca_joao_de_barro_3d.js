import * as THREE from 'three';
import { buildGeometryFromBuffers } from './geo.js';
import { buildPracaJoaoDeBarroPlan } from '/lib/praca_joao_de_barro.js';
import { getSharedFoliageAssets } from './foliage_3d.js';

function makeConcretePavingTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c4bfb6';
  ctx.fillRect(0, 0, 256, 256);

  // Variação sutil de agregado de concreto
  for (let i = 0; i < 1800; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137 + Math.floor(i / 256) * 29) % 256;
    const v = 172 + ((i * 31) % 36);
    ctx.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Juntas de dilatação de calçamento cimentado de praça
  ctx.strokeStyle = 'rgba(92,88,82,0.42)';
  ctx.lineWidth = 2;
  for (let g = 0; g <= 256; g += 64) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(256, g);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.32, 0.32);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheckerTableTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c7c2b9';
  ctx.fillRect(0, 0, 128, 128);
  const start = 28;
  const cell = 9;
  for (let r = 0; r < 8; r++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#d8d3ca' : '#6c665f';
      ctx.fillRect(start + col * cell, start + r * cell, cell, cell);
    }
  }
  ctx.strokeStyle = '#5c564f';
  ctx.lineWidth = 2;
  ctx.strokeRect(start, start, cell * 8, cell * 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBusSignTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 128, 192);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, 112, 176);
  // Silhueta simples de ônibus
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(30, 34, 68, 56);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(38, 44, 52, 24);
  ctx.fillRect(38, 76, 12, 6);
  ctx.fillRect(78, 76, 12, 6);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(36, 90, 12, 10);
  ctx.fillRect(80, 90, 12, 10);
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PONTO', 64, 140);
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('ÔNIBUS', 64, 166);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Note: o grupo de equipamentos do Geoportal já está em coordenadas locais (X=leste, Y=norte, Z=elevação).
// Criamos cada móvel em espaço Three.js Y-up internamente e giramos +90° em X (ou escrevemos direto X,Y,Z).
function addYUpToLocal(parent, obj, lx, ly, lz, rotLocalZ = 0) {
  obj.position.set(lx, ly, lz);
  obj.rotation.set(Math.PI * 0.5, 0, rotLocalZ, 'ZXY');
  parent.add(obj);
}

function buildBusShelter(plan, baseElev) {
  const shelter = new THREE.Group();
  shelter.name = 'praca_jb_abrigo_onibus';

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x7c2d26, // vermelho-vinho característico do abrigo real
    roughness: 0.42,
    metalness: 0.48,
  });
  const basePlateMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.72, metalness: 0.35 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x8b6c4c, // policarbonato âmbar-fumê translúcido
    roughness: 0.28,
    metalness: 0.08,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });
  const seatWoodMat = new THREE.MeshStandardMaterial({ color: 0x8d3a2f, roughness: 0.65, metalness: 0.12 });

  const spanX = 2.45; // distância entre os 2 pilares tubulares
  const h = plan.shelter.height;
  const depth = plan.shelter.depth;

  // Dois pilares tubulares verticais levemente inclinados com sapata aparafusada
  for (const side of [-1, 1]) {
    const px = side * spanX * 0.5;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), basePlateMat);
    plate.position.set(px, 0.03, 0);
    shelter.add(plate);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, h - 0.12, 12), steelMat);
    col.position.set(px, (h - 0.12) * 0.5, 0);
    col.castShadow = true;
    shelter.add(col);

    // Mãos-francesas curvas no topo sustentando a abóbada
    const archGeo = new THREE.TorusGeometry(depth * 0.52, 0.036, 8, 18, Math.PI);
    const arch = new THREE.Mesh(archGeo, steelMat);
    arch.position.set(px, h - 0.24, 0);
    arch.rotation.y = Math.PI * 0.5;
    arch.scale.set(1, 0.55, 1);
    shelter.add(arch);
  }

  // Barra traseira de apoio (face norte, voltada para o interior da praça)
  const backBar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, spanX + 0.08, 10), steelMat);
  backBar.rotation.z = Math.PI * 0.5;
  backBar.position.set(0, 0.96, -0.06);
  shelter.add(backBar);

  // Travessa superior e longarinas da cobertura curva
  for (const zOff of [-depth * 0.46, 0, depth * 0.46]) {
    const purlin = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, plan.shelter.length, 8), steelMat);
    purlin.rotation.z = Math.PI * 0.5;
    const yOff = zOff === 0 ? h + 0.11 : h - 0.22;
    purlin.position.set(0, yOff, zOff);
    shelter.add(purlin);
  }

  // Costela central da cobertura
  const midArch = new THREE.Mesh(new THREE.TorusGeometry(depth * 0.52, 0.024, 8, 18, Math.PI), steelMat);
  midArch.position.set(0, h - 0.24, 0);
  midArch.rotation.y = Math.PI * 0.5;
  midArch.scale.set(1, 0.55, 1);
  shelter.add(midArch);

  // Cobertura em abóbada de policarbonato alinhada exatamente sobre os arcos de aço
  const arcSegs = 16;
  const rRoof = depth * 0.53;
  const halfLen = plan.shelter.length * 0.5;
  const vPos = [];
  const vIdx = [];
  for (let i = 0; i <= arcSegs; i++) {
    const theta = (Math.PI * i) / arcSegs;
    const pz = Math.cos(theta) * rRoof;
    const py = Math.sin(theta) * rRoof * 0.56;
    vPos.push(-halfLen, py, pz, halfLen, py, pz);
  }
  for (let i = 0; i < arcSegs; i++) {
    const a = i * 2;
    vIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const vaultGeo = new THREE.BufferGeometry();
  vaultGeo.setAttribute('position', new THREE.Float32BufferAttribute(vPos, 3));
  vaultGeo.setIndex(vIdx);
  vaultGeo.computeVertexNormals();
  const vault = new THREE.Mesh(vaultGeo, roofMat);
  vault.position.set(0, h - 0.23, 0);
  vault.castShadow = true;
  shelter.add(vault);

  // Banco ripado voltado para a BR-120 (+Z local antes da rotação = face sul após alinhamento)
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(spanX + 0.02, 0.045, 0.11), seatWoodMat);
    slat.position.set(0, 0.46, 0.14 + i * 0.125);
    slat.castShadow = true;
    shelter.add(slat);
  }
  for (const sx of [-spanX * 0.36, 0, spanX * 0.36]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.45, 0.34), steelMat);
    leg.position.set(sx, 0.225, 0.25);
    shelter.add(leg);
  }

  // O lado +Z local aponta para SUL (-Y no mapa local) quando rotZ = brAngle
  // Verificamos com (sin(brAngle), -cos(brAngle)): quando brAngle=0, +Z Y-up -> -Y local (sul)!
  const root = new THREE.Group();
  root.add(shelter);
  const target = new THREE.Group();
  addYUpToLocal(target, root, plan.shelter.x, plan.shelter.y, baseElev, plan.shelter.angle);
  return target;
}

function buildShadeTree(x, y, baseElev) {
  const tree = new THREE.Group();
  tree.name = 'praca_jb_arvore_central';

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.94, metalness: 0.0 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x3b6332, roughness: 0.88, metalness: 0.0 });
  const leafMid = new THREE.MeshStandardMaterial({ color: 0x4d7c3f, roughness: 0.86, metalness: 0.0 });
  const leafLight = new THREE.MeshStandardMaterial({ color: 0x628f48, roughness: 0.84, metalness: 0.0 });

  // Tronco principal levemente sinuoso (como na foto real do Street View)
  const trunkLower = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.21, 1.55, 10), barkMat);
  trunkLower.position.set(0, 0.77, 0);
  trunkLower.rotation.z = 0.05;
  trunkLower.castShadow = true;
  tree.add(trunkLower);

  const trunkUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.145, 1.15, 10), barkMat);
  trunkUpper.position.set(-0.07, 1.98, 0.02);
  trunkUpper.rotation.z = -0.06;
  trunkUpper.castShadow = true;
  tree.add(trunkUpper);

  // Galhos abertos em formato de guarda-sol natural
  const branches = [
    { ang: 0.2, tilt: 0.82, len: 2.35, r0: 0.085, r1: 0.032 },
    { ang: 1.45, tilt: 0.74, len: 2.25, r0: 0.08, r1: 0.03 },
    { ang: 2.75, tilt: 0.78, len: 2.45, r0: 0.085, r1: 0.032 },
    { ang: 4.05, tilt: 0.84, len: 2.15, r0: 0.078, r1: 0.028 },
    { ang: 5.25, tilt: 0.76, len: 2.3, r0: 0.08, r1: 0.03 },
  ];
  const foliageAssets = getSharedFoliageAssets(null);
  const leafCardGeo = new THREE.PlaneGeometry(1.75, 1.55);
  const leafMatA = foliageAssets.leafMat.clone();
  leafMatA.color.setHex(0x3a6a30);
  const leafMatB = foliageAssets.leafMat.clone();
  leafMatB.color.setHex(0x52823d);
  branches.forEach((b, idx) => {
    const br = new THREE.Group();
    br.position.set(-0.04, 2.45, 0.01);
    br.rotation.y = b.ang;
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(b.r1, b.r0, b.len, 8), barkMat);
    limb.position.set(Math.sin(b.tilt) * b.len * 0.5, Math.cos(b.tilt) * b.len * 0.5, 0);
    limb.rotation.z = -b.tilt;
    br.add(limb);

    const tipX = Math.sin(b.tilt) * b.len * 0.88;
    const tipY = Math.cos(b.tilt) * b.len * 0.88;
    for (let k = 0; k < 5; k++) {
      const a2 = k * 1.25 + idx;
      const card = new THREE.Mesh(leafCardGeo, k % 2 === 0 ? leafMatA : leafMatB);
      const sc = k === 0 ? 1.12 : 0.78 + (k % 2) * 0.16;
      card.scale.set(sc, sc * 0.88, sc);
      card.position.set(
        tipX + (k === 0 ? 0 : Math.cos(a2) * 0.58),
        tipY + (k === 0 ? 0.32 : (k % 2) * 0.24 - 0.02),
        k === 0 ? 0 : Math.sin(a2) * 0.54,
      );
      card.rotation.set(k === 0 ? -Math.PI * 0.38 : -0.65 + (k % 2) * 0.45, a2, k * 0.35);
      card.castShadow = true;
      card.receiveShadow = true;
      br.add(card);
    }
    tree.add(br);
  });

  // Copa central composta em cartas foliares (sem poliedros)
  for (let c = 0; c < 4; c++) {
    const crown = new THREE.Mesh(leafCardGeo, c % 2 === 0 ? leafMatB : leafMatA);
    crown.scale.set(c === 0 ? 1.45 : 1.12, c === 0 ? 1.25 : 1.0, 1.0);
    crown.position.set(c === 0 ? 0 : Math.cos(c * 2.1) * 0.62, 4.35 + c * 0.12, c === 0 ? 0 : Math.sin(c * 2.1) * 0.52);
    crown.rotation.set(-0.95 + (c % 2) * 0.4, c * 1.57, c * 0.22);
    crown.castShadow = true;
    crown.receiveShadow = true;
    tree.add(crown);
  }

  const holder = new THREE.Group();
  addYUpToLocal(holder, tree, x, y, baseElev, 0);
  return holder;
}

function buildConcreteTableSet(x, y, baseElev, checkerTex) {
  const g = new THREE.Group();
  const concMat = new THREE.MeshStandardMaterial({ color: 0xbdb7ad, roughness: 0.88, metalness: 0.02 });
  const topMat = new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.82, metalness: 0.02 });

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.72, 12), concMat);
  ped.position.set(0, 0.36, 0);
  g.add(ped);

  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.52, 0.075, 20), [concMat, topMat, concMat]);
  top.position.set(0, 0.755, 0);
  top.castShadow = true;
  g.add(top);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const sx = Math.cos(a) * 0.78;
    const sz = Math.sin(a) * 0.78;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.42, 10), concMat);
    leg.position.set(sx, 0.21, sz);
    g.add(leg);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.175, 0.055, 14), concMat);
    seat.position.set(sx, 0.44, sz);
    g.add(seat);
  }

  const holder = new THREE.Group();
  addYUpToLocal(holder, g, x, y, baseElev, 0);
  return holder;
}

function buildConcreteBench(x, y, baseElev, rotZ) {
  const g = new THREE.Group();
  const concMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a8, roughness: 0.9, metalness: 0.02 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.07, 0.42), concMat);
  seat.position.set(0, 0.44, 0);
  seat.castShadow = true;
  g.add(seat);
  for (const sx of [-0.52, 0.52]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.41, 0.36), concMat);
    leg.position.set(sx, 0.205, 0);
    g.add(leg);
  }
  const holder = new THREE.Group();
  addYUpToLocal(holder, g, x, y, baseElev, rotZ);
  return holder;
}

function buildLampPost(x, y, baseElev) {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.48, metalness: 0.65 });
  const fixtureMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.5, metalness: 0.6 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff7d6,
    emissive: 0xffd27a,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.072, 5.2, 10), metalMat);
  pole.position.set(0, 2.6, 0);
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.95, 8), metalMat);
  arm.position.set(0.36, 5.25, 0);
  arm.rotation.z = -1.18;
  g.add(arm);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.22), fixtureMat);
  hood.position.set(0.82, 5.44, 0);
  g.add(hood);

  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.16), bulbMat);
  lens.position.set(0.82, 5.39, 0);
  g.add(lens);

  const holder = new THREE.Group();
  addYUpToLocal(holder, g, x, y, baseElev, 0.55);
  return holder;
}

function buildTrashBin(x, y, baseElev) {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.55, metalness: 0.55 });
  const binMat = new THREE.MeshStandardMaterial({ color: 0xd9a422, roughness: 0.55, metalness: 0.2 });

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.05, 8), postMat);
  post.position.set(0, 0.525, 0);
  g.add(post);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.48, 12), binMat);
  drum.position.set(0.16, 0.72, 0);
  g.add(drum);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 6, 12), postMat);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.set(0.16, 0.96, 0);
  g.add(rim);

  const holder = new THREE.Group();
  addYUpToLocal(holder, g, x, y, baseElev, 0.35);
  return holder;
}

function buildBusStopSign(x, y, baseElev, rotZ, signTex) {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.45, metalness: 0.65 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45, metalness: 0.2 });
  const faceMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4, metalness: 0.1 });

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 2.55, 8), postMat);
  post.position.set(0, 1.275, 0);
  g.add(post);

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.62, 0.028),
    [plateMat, plateMat, plateMat, plateMat, faceMat, faceMat],
  );
  sign.position.set(0, 2.38, 0);
  g.add(sign);

  const holder = new THREE.Group();
  addYUpToLocal(holder, g, x, y, baseElev, rotZ);
  return holder;
}

export function buildPracaJoaoDeBarro(rawRing, sampleRoadElev) {
  const plan = buildPracaJoaoDeBarroPlan(rawRing);
  if (plan.ring.length < 3) return null;

  const group = new THREE.Group();
  group.name = 'praca_joao_de_barro_3d';

  // Amostra cota máxima da borda para a ilha nunca afundar abaixo do asfalto da rotatória/BR-120
  const centerZ = sampleRoadElev(plan.center.x, plan.center.y);
  let minEdgeZ = centerZ;
  let maxEdgeZ = centerZ;
  for (const [rx, ry] of plan.ring) {
    const rz = sampleRoadElev(rx, ry);
    minEdgeZ = Math.min(minEdgeZ, rz);
    maxEdgeZ = Math.max(maxEdgeZ, rz);
  }
  // O topo do asfalto fica em sampleRoadElev + ~0.26m; +0.44m garante meio-fio limpo (~18 cm acima da pista)
  const deckZ = Math.max(maxEdgeZ + 0.44, centerZ + 0.48);
  const skirtBottomZ = Math.min(minEdgeZ - 0.85, deckZ - 1.45);

  const pavingTex = makeConcretePavingTexture();
  const checkerTex = makeCheckerTableTexture();
  const signTex = makeBusSignTexture();

  // 1. Piso cimentado da praça + saia / meio-fio contínuo
  const contour = plan.ring.map(([x, y]) => new THREE.Vector2(x, y));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const topPos = [];
  const topUv = [];
  const topIdx = [];
  for (const [x, y] of plan.ring) {
    topPos.push(x, y, deckZ);
    topUv.push(x - plan.center.x, y - plan.center.y);
  }
  for (const [ia, ib, ic] of tris) {
    topIdx.push(ia, ib, ic);
  }
  const topMesh = new THREE.Mesh(
    buildGeometryFromBuffers(topPos, null, topUv, topIdx),
    new THREE.MeshStandardMaterial({
      map: pavingTex,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  topMesh.receiveShadow = true;
  group.add(topMesh);

  // Saia lateral do meio-fio descendo até o asfalto da rotatória
  const curbPos = [];
  const curbIdx = [];
  const lipPos = [];
  const lipIdx = [];
  const n = plan.ring.length;
  for (let i = 0; i < n; i++) {
    const a = plan.ring[i];
    const b = plan.ring[(i + 1) % n];
    const sb = curbPos.length / 3;
    curbPos.push(
      a[0], a[1], skirtBottomZ,
      b[0], b[1], skirtBottomZ,
      b[0], b[1], deckZ + 0.045,
      a[0], a[1], deckZ + 0.045,
    );
    curbIdx.push(sb, sb + 1, sb + 2, sb, sb + 2, sb + 3);

    // Topo estreito da guia chanfrada
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const ix = -dy / len * 0.22;
    const iy = dx / len * 0.22;
    const lb = lipPos.length / 3;
    lipPos.push(
      a[0], a[1], deckZ + 0.045,
      b[0], b[1], deckZ + 0.045,
      b[0] + ix, b[1] + iy, deckZ + 0.045,
      a[0] + ix, a[1] + iy, deckZ + 0.045,
    );
    lipIdx.push(lb, lb + 1, lb + 2, lb, lb + 2, lb + 3);
  }
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x8f8b84, roughness: 0.92, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(buildGeometryFromBuffers(curbPos, null, null, curbIdx), curbMat));
  group.add(new THREE.Mesh(
    buildGeometryFromBuffers(lipPos, null, null, lipIdx),
    new THREE.MeshStandardMaterial({ color: 0xd8d3cb, roughness: 0.85, side: THREE.DoubleSide }),
  ));

  // 2. Canteiros verdes perimetrais (oeste, norte e leste) com capim/arbustos ornamentais
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.96, side: THREE.DoubleSide });
  const bedBorderMat = new THREE.MeshStandardMaterial({ color: 0xb9b2a8, roughness: 0.88, side: THREE.DoubleSide });
  const bushColors = [0x3d6d31, 0x4d7e39, 0x5c8b3f, 0x355c2a];
  const tuftMatrices = [];
  const tuftColors = [];
  const dummy = new THREE.Object3D();

  for (const arc of plan.planterArcs) {
    const segs = 10;
    const soilRing = [];
    for (let i = 0; i <= segs; i++) {
      const a = arc.startRad + ((arc.endRad - arc.startRad) * i) / segs;
      soilRing.push([plan.center.x + Math.cos(a) * arc.outerR, plan.center.y + Math.sin(a) * arc.outerR]);
    }
    for (let i = segs; i >= 0; i--) {
      const a = arc.startRad + ((arc.endRad - arc.startRad) * i) / segs;
      soilRing.push([plan.center.x + Math.cos(a) * arc.innerR, plan.center.y + Math.sin(a) * arc.innerR]);
    }
    // Limita os vértices ao interior do polígono da praça para nunca vazar para o asfalto
    const clampedSoil = soilRing.map(([sx, sy]) => {
      const dx = sx - plan.center.x;
      const dy = sy - plan.center.y;
      const r = Math.hypot(dx, dy);
      const maxR = 4.45;
      if (r > maxR) {
        return [plan.center.x + (dx / r) * maxR, plan.center.y + (dy / r) * maxR];
      }
      return [sx, sy];
    });
    const sc = clampedSoil.map(([x, y]) => new THREE.Vector2(x, y));
    let st = [];
    try { st = THREE.ShapeUtils.triangulateShape(sc, []); } catch { st = []; }
    if (st.length) {
      const sPos = [];
      const sIdx = [];
      for (const [x, y] of clampedSoil) sPos.push(x, y, deckZ + 0.14);
      for (const [ia, ib, ic] of st) sIdx.push(ia, ib, ic);
      group.add(new THREE.Mesh(buildGeometryFromBuffers(sPos, null, null, sIdx), soilMat));

      const wPos = [];
      const wIdx = [];
      for (let i = 0; i < clampedSoil.length; i++) {
        const a = clampedSoil[i];
        const b = clampedSoil[(i + 1) % clampedSoil.length];
        const wb = wPos.length / 3;
        wPos.push(a[0], a[1], deckZ, b[0], b[1], deckZ, b[0], b[1], deckZ + 0.16, a[0], a[1], deckZ + 0.16);
        wIdx.push(wb, wb + 1, wb + 2, wb, wb + 2, wb + 3);
      }
      group.add(new THREE.Mesh(buildGeometryFromBuffers(wPos, null, null, wIdx), bedBorderMat));

      // Popula arbustos/capim ornamental verticais naturais ao longo de cada canteiro
      const span = arc.endRad - arc.startRad;
      const count = Math.max(12, Math.round(span * 16));
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const ang = arc.startRad + span * t;
        const rowR = k % 2 === 0 ? arc.innerR + 0.36 : Math.min(4.02, arc.outerR - 0.48);
        const tx = plan.center.x + Math.cos(ang) * rowR;
        const ty = plan.center.y + Math.sin(ang) * rowR;
        dummy.position.set(tx, ty, deckZ + 0.28);
        dummy.rotation.set(Math.PI * 0.5, k * 1.15, (k % 3 - 1) * 0.08);
        const sx = 0.82 + ((k * 19) % 10) * 0.05;
        const sy = 0.72 + ((k * 13) % 10) * 0.055;
        dummy.scale.set(sx, sy, sx * 0.9);
        dummy.updateMatrix();
        tuftMatrices.push(dummy.matrix.clone());
        tuftColors.push(new THREE.Color(bushColors[k % bushColors.length]));
      }
    }
  }

  if (tuftMatrices.length) {
    // Base arbustiva com cartas foliares recortadas (alpha-test) + pontas de capim
    const bushGeo = new THREE.PlaneGeometry(0.76, 0.58);
    bushGeo.rotateX(-0.35);
    const bushMat = getSharedFoliageAssets(null).leafMat;
    const inst = new THREE.InstancedMesh(bushGeo, bushMat, tuftMatrices.length);
    for (let i = 0; i < tuftMatrices.length; i++) {
      inst.setMatrixAt(i, tuftMatrices[i]);
      inst.setColorAt(i, tuftColors[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);

    // Folhas finas verticais saindo de cada moita (visual fiel ao capim das fotos reais)
    const bladeGeo = new THREE.ConeGeometry(0.08, 0.56, 4);
    bladeGeo.translate(0, 0.26, 0);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x4f7f38, roughness: 0.88, metalness: 0.0 });
    const bladeInst = new THREE.InstancedMesh(bladeGeo, bladeMat, tuftMatrices.length * 3);
    const bDummy = new THREE.Object3D();
    const mPos = new THREE.Vector3();
    const mQuat = new THREE.Quaternion();
    const mScale = new THREE.Vector3();
    for (let i = 0; i < tuftMatrices.length; i++) {
      tuftMatrices[i].decompose(mPos, mQuat, mScale);
      for (let b = 0; b < 3; b++) {
        const a = b * 2.1 + i * 0.7;
        bDummy.position.set(mPos.x + Math.cos(a) * 0.14, mPos.y + Math.sin(a) * 0.14, deckZ + 0.18);
        bDummy.rotation.set(Math.PI * 0.5 + (b - 1) * 0.16, a, (b % 2 === 0 ? 1 : -1) * 0.2);
        bDummy.scale.set(0.9, 0.85 + (b * 0.15), 0.9);
        bDummy.updateMatrix();
        bladeInst.setMatrixAt(i * 3 + b, bDummy.matrix);
      }
    }
    bladeInst.instanceMatrix.needsUpdate = true;
    group.add(bladeInst);
  }

  // 3. Mureta circular terracota central + brita + árvore frondosa
  const terracottaMat = new THREE.MeshStandardMaterial({ color: 0xb96a56, roughness: 0.82, metalness: 0.03 });
  const gravelMat = new THREE.MeshStandardMaterial({ color: 0x8a837a, roughness: 0.96, metalness: 0.0 });
  const tr = plan.treeRing;
  const ringHolder = new THREE.Group();
  const ringWall = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(tr.innerR, 0),
        new THREE.Vector2(tr.outerR, 0),
        new THREE.Vector2(tr.outerR, tr.height),
        new THREE.Vector2(tr.innerR, tr.height),
        new THREE.Vector2(tr.innerR, 0),
      ],
      28,
    ),
    terracottaMat,
  );
  ringWall.castShadow = true;
  ringWall.receiveShadow = true;
  ringHolder.add(ringWall);

  // Braço/mureta baixa lateral voltada ao leste (detalhe real de sv_jb_e.jpg / sv_jb_s.jpg)
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.85, tr.height * 0.92, 0.34), terracottaMat);
  wing.position.set(tr.outerR + 0.72, tr.height * 0.46, 0.42);
  wing.rotation.y = -0.35;
  ringHolder.add(wing);

  const gravel = new THREE.Mesh(new THREE.CylinderGeometry(tr.innerR + 0.02, tr.innerR + 0.02, 0.14, 24), gravelMat);
  gravel.position.set(0, 0.07, 0);
  ringHolder.add(gravel);

  const ringLocal = new THREE.Group();
  addYUpToLocal(ringLocal, ringHolder, tr.x, tr.y, deckZ, tr.wingAngle);
  group.add(ringLocal);

  group.add(buildShadeTree(tr.x, tr.y, deckZ + 0.08));

  // 4. Abrigo de ônibus vermelho-vinho + placa oficial de ponto voltado para a BR-120
  group.add(buildBusShelter(plan, deckZ));
  group.add(buildBusStopSign(plan.busSign.x, plan.busSign.y, deckZ, plan.busSign.angle, signTex));

  // 5. Mesas redondas de concreto com 4 banquinhos, bancos, poste metálico e lixeira
  for (const t of plan.tables) {
    group.add(buildConcreteTableSet(t.x, t.y, deckZ, checkerTex));
  }
  for (const b of plan.benches) {
    group.add(buildConcreteBench(b.x, b.y, deckZ, b.rotZ));
  }
  group.add(buildLampPost(plan.lampPost.x, plan.lampPost.y, deckZ));
  group.add(buildTrashBin(plan.trashBin.x, plan.trashBin.y, deckZ));

  return group;
}
