import * as THREE from 'three';
import {
  compassToLocalRotZ,
  PSF_MAIN_RING,
  PSF_ANNEX_RING,
  IG_NSG_MAIN_RING,
  IG_NSG_SIDE_RING,
  IG_NSG_NORTH_RING,
  IG_NSG_WEST_WING_RING,
  CAMPO_PEDREIRA_RING,
  QUADRA_213_RING,
  QUADRA_184_RING,
  QUADRA_194_RING,
  QUADRA_214_RING,
} from '/lib/pedreira_public_landmarks.js';
import { buildCompositeTreeYUp } from './foliage_3d.js';

function addLocalYUp(parent, obj, lx, ly, lz, rotLocalZ = 0) {
  obj.position.set(lx, ly, lz);
  obj.rotation.set(Math.PI * 0.5, 0, rotLocalZ, 'ZXY');
  parent.add(obj);
}

const _schoolSvLoader = new THREE.TextureLoader();
function loadSchoolSvTex(url, offsetX = 0, offsetY = 0, repeatX = 1, repeatY = 1) {
  const tex = _schoolSvLoader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.offset.set(offsetX, offsetY);
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

function makePhotoOverlay(w, h, url, crop = [0, 0, 1, 1], roughness = 0.88) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: loadSchoolSvTex(url, crop[0], crop[1], crop[2], crop[3]),
    roughness,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

function makeIeqSignTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 148);
  // Emblema 4 quadrantes (cruz, pomba, cálice, coroa simplificados)
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 26, 86, 108);
  ctx.beginPath();
  ctx.moveTo(63, 26); ctx.lineTo(63, 134);
  ctx.moveTo(20, 80); ctx.lineTo(106, 80);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(39, 36, 5, 34);
  ctx.fillRect(30, 47, 23, 5);
  ctx.beginPath(); ctx.arc(84, 53, 11, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(31, 96); ctx.lineTo(52, 96); ctx.lineTo(42, 120); ctx.closePath(); ctx.fill();
  ctx.fillRect(72, 104, 24, 14);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IGREJA DO EVANGELHO QUADRANGULAR', 308, 60);
  ctx.font = 'italic 20px sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('"A igreja da família"', 308, 96);
  ctx.font = '12.5px sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('Terça 19h30 · Quinta 19h30 · Domingo 18h30', 308, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCrasSignTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 240;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dde2da';
  ctx.fillRect(0, 0, 512, 240);
  ctx.fillStyle = '#1b533b';
  ctx.fillRect(0, 210, 512, 30);
  ctx.fillRect(0, 0, 14, 240);
  ctx.fillRect(498, 0, 14, 240);
  ctx.fillStyle = '#c2610c';
  ctx.fillRect(14, 0, 484, 20);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CRAS', 256, 82);
  ctx.font = 'bold 19px sans-serif';
  ctx.fillStyle = '#1f2937';
  ctx.fillText('Centro de Referência de Assistência Social', 256, 114);
  ctx.font = 'bold 38px sans-serif';
  ctx.fillStyle = '#090d16';
  ctx.fillText('CRAS Pedreira', 256, 162);
  ctx.font = 'bold 19px sans-serif';
  ctx.fillStyle = '#1b533b';
  ctx.fillText('Itabira · MG', 256, 195);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeEmPedreiraSignTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c44337';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 31px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('E.M. PEDREIRA DO INSTITUTO', 256, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeEeBethaniaSignTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f3f1eb';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#9b968a';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 506, 122);
  ctx.fillStyle = '#2d2926';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('E. E. DA FAZENDA DA BETÂNIA', 256, 52);
  ctx.fillStyle = '#7c766b';
  ctx.fillRect(28, 88, 456, 3);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCorrugatedTex(baseHex = '#a8aba7', lineHex = '#7c807c') {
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
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCeramicTileTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8d482d';
  ctx.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 8; r++) {
    for (let col = 0; col < 10; col++) {
      const sh = ((r * 13 + col * 7) % 18) - 9;
      ctx.fillStyle = `rgb(${150 + sh},${74 + Math.round(sh * 0.6)},${46 + Math.round(sh * 0.4)})`;
      ctx.fillRect(col * 13 + 1, r * 16 + 1, 11, 14);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildBarredWindow(w, h, frameHex = 0x52525b, arched = false) {
  const g = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: 0x26323c, roughness: 0.35, metalness: 0.25 });
  const frame = new THREE.MeshStandardMaterial({ color: frameHex, roughness: 0.55, metalness: 0.5 });

  const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), glass);
  g.add(pane);
  if (arched) {
    const archMat = glass.clone();
    archMat.side = THREE.DoubleSide;
    const arch = new THREE.Mesh(new THREE.CircleGeometry(w * 0.5, 16, 0, Math.PI), archMat);
    arch.position.set(0, h * 0.5, 0.045);
    g.add(arch);
    const archRim = new THREE.Mesh(new THREE.TorusGeometry(w * 0.5, 0.04, 6, 18, Math.PI), frame);
    archRim.position.set(0, h * 0.5, 0.06);
    g.add(archRim);
  }
  const borderT = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.08, 0.14), frame);
  borderT.position.set(0, h * 0.5, 0.03);
  const borderB = borderT.clone();
  borderB.position.set(0, -h * 0.5, 0.03);
  g.add(borderT, borderB);

  const vBars = Math.max(2, Math.floor(w / 0.24));
  for (let i = 0; i <= vBars; i++) {
    const bx = -w * 0.5 + (i / vBars) * w;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, h + (arched ? w * 0.28 : 0), 0.05), frame);
    bar.position.set(bx, arched ? w * 0.12 : 0, 0.08);
    g.add(bar);
  }
  const hBars = Math.max(1, Math.floor(h / 0.42));
  for (let j = 1; j < hBars; j++) {
    const by = -h * 0.5 + (j / hBars) * h;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, 0.05), frame);
    bar.position.set(0, by, 0.08);
    g.add(bar);
  }
  return g;
}

// 1. Igreja do Evangelho Quadrangular (sv_ieq_0.jpg)
// Plinto de contenção em concreto + fachada amarelo-claro + placa preta "A igreja da família" + 2 janelas em arco com grade.
function buildIgrejaQuadrangular(sampleElev) {
  const cx = -92.5;
  const cy = -69.5;
  const baseZ = sampleElev(cx, cy);
  const g = new THREE.Group();

  const plinthMat = new THREE.MeshStandardMaterial({ color: 0xc2beb6, roughness: 0.94 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf0e4ab, roughness: 0.9 });
  const patchMat = new THREE.MeshStandardMaterial({ color: 0xd0cbc0, roughness: 0.95 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeCorrugatedTex('#b1b3ae', '#7d807b'), roughness: 0.85, side: THREE.DoubleSide });
  const signMat = new THREE.MeshStandardMaterial({ map: makeIeqSignTex(), roughness: 0.52 });

  // Fundação / muro de arrimo em concreto abaixo da fachada (enterra 2,4 m na encosta)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(15.2, 4.1, 10.6), plinthMat);
  plinth.position.set(0, -0.35, -0.4);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Corpo principal amarelo-creme
  const body = new THREE.Mesh(new THREE.BoxGeometry(14.8, 3.6, 10.1), wallMat);
  body.position.set(0, 3.5, -0.4);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Anexo posterior
  const annex = new THREE.Mesh(new THREE.BoxGeometry(14.4, 3.4, 3.6), new THREE.MeshStandardMaterial({ color: 0xe6d89d, roughness: 0.92 }));
  annex.position.set(0, 2.5, -6.9);
  g.add(annex);

  // Cobertura metálica inclinada
  const roof = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.14, 11.4), roofMat);
  roof.position.set(0, 5.42, -0.5);
  roof.rotation.x = 0.06;
  roof.castShadow = true;
  g.add(roof);

  // Placa preta "IGREJA DO EVANGELHO QUADRANGULAR" no topo frontal
  const sign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.32, 0.14), signMat);
  sign.position.set(0, 4.48, 4.68);
  g.add(sign);

  // Trecho central rebocado cinza (como na foto real)
  const patch = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.85, 0.08), patchMat);
  patch.position.set(0.35, 3.1, 4.66);
  g.add(patch);

  // Duas janelas em arco com grade de ferro
  for (const wx of [-4.4, 4.3]) {
    const win = buildBarredWindow(1.18, 1.15, 0x6b6a58, true);
    win.position.set(wx, 3.35, 4.7);
    g.add(win);
  }

  // Orifícios de drenagem (barbacãs) no muro de contenção frontal
  const drainMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.95 });
  for (const dx of [-3.4, 2.9]) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 8), drainMat);
    hole.rotation.x = Math.PI * 0.5;
    hole.position.set(dx, 0.65, 4.92);
    g.add(hole);
  }

  const holder = new THREE.Group();
  holder.name = 'landmark_ieq';
  addLocalYUp(holder, g, cx, cy, baseZ, compassToLocalRotZ(9));
  return holder;
}

// 2. CEI Irmã Maria Clara I (sv_cei_0.jpg)
// Pavilhão frontal azul-celeste com telha colonial cerâmica, platibanda amarela escalonada com janela recortada e muro com portão telado.
function buildCeiIrmaMariaClara(sampleElev) {
  const cx = 147.8;
  const cy = -57.0;
  const baseZ = sampleElev(cx, cy);
  const g = new THREE.Group();

  const blueMat = new THREE.MeshStandardMaterial({ color: 0x4ca1c9, roughness: 0.86 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xe3b22f, roughness: 0.86 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xded5cb, roughness: 0.92 });
  const tileMat = new THREE.MeshStandardMaterial({ map: makeCeramicTileTex(), roughness: 0.82, side: THREE.DoubleSide });
  const foundMat = new THREE.MeshStandardMaterial({ color: 0xa49c93, roughness: 0.94 });
  const gateMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.55, metalness: 0.45 });

  // Fundação enterrada para não flutuar na encosta
  const found = new THREE.Mesh(new THREE.BoxGeometry(22.0, 2.8, 21.0), foundMat);
  found.position.set(0, -1.2, -1.0);
  g.add(found);

  // Corpo principal de fundo (creche)
  const backHall = new THREE.Mesh(new THREE.BoxGeometry(16.8, 3.8, 12.2), wallMat);
  backHall.position.set(-1.5, 2.0, -5.2);
  backHall.castShadow = true;
  g.add(backHall);

  const backRoof = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.18, 13.0), tileMat);
  backRoof.position.set(-1.5, 4.05, -5.2);
  backRoof.rotation.x = 0.08;
  g.add(backRoof);

  // Pavilhão frontal azul-celeste
  const blueBlock = new THREE.Mesh(new THREE.BoxGeometry(12.6, 3.35, 8.6), blueMat);
  blueBlock.position.set(-1.8, 1.75, 2.8);
  blueBlock.castShadow = true;
  blueBlock.receiveShadow = true;
  g.add(blueBlock);

  // Telhado colonial cerâmico (4 águas simplificado)
  const roofPyr = new THREE.Mesh(new THREE.ConeGeometry(8.9, 1.65, 4), tileMat);
  roofPyr.rotation.y = Math.PI * 0.25;
  roofPyr.scale.set(1.06, 1.0, 0.78);
  roofPyr.position.set(-1.8, 4.2, 2.8);
  roofPyr.castShadow = true;
  g.add(roofPyr);

  // Porta + 2 janelas horizontais gradeadas brancas na fachada azul
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.15, 0.12), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }));
  door.position.set(-3.9, 1.15, 7.12);
  g.add(door);
  for (const wx of [-1.2, 1.7]) {
    const win = buildBarredWindow(1.85, 0.88, 0xe5e7eb, false);
    win.position.set(wx, 2.25, 7.15);
    g.add(win);
  }

  // Icônica empena amarela escalonada com recorte quadrado atrás/à direita
  const yellowGroup = new THREE.Group();
  yellowGroup.position.set(3.2, 0.2, 2.2);
  const seg1 = new THREE.Mesh(new THREE.BoxGeometry(9.6, 5.2, 0.52), yellowMat);
  seg1.position.set(0, 2.6, 0);
  seg1.castShadow = true;
  yellowGroup.add(seg1);
  // Degraus da platibanda amarela (idêntico a sv_cei_0.jpg)
  const stepWidths = [5.2, 3.6, 2.0];
  stepWidths.forEach((sw, i) => {
    const step = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.65, 0.52), yellowMat);
    step.position.set(-2.2 + i * 0.4, 5.5 + i * 0.58, 0);
    yellowGroup.add(step);
  });
  // Asa direita com "janela recortada" no muro amarelo
  const rightPierL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 6.2, 0.52), yellowMat);
  rightPierL.position.set(5.4, 3.1, 0);
  const rightPierR = new THREE.Mesh(new THREE.BoxGeometry(1.2, 6.2, 0.52), yellowMat);
  rightPierR.position.set(8.3, 3.1, 0);
  const rightBarMid = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 0.52), yellowMat);
  rightBarMid.position.set(6.9, 3.2, 0);
  const rightBarTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 0.52), yellowMat);
  rightBarTop.position.set(6.9, 5.8, 0);
  yellowGroup.add(rightPierL, rightPierR, rightBarMid, rightBarTop);
  g.add(yellowGroup);

  // Muro frontal creme + portão telado cinza com flores laranjas
  const frontWallL = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.05, 0.28), wallMat);
  frontWallL.position.set(-6.0, 1.0, 9.6);
  const frontWallR = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.05, 0.28), wallMat);
  frontWallR.position.set(4.9, 1.0, 9.6);
  g.add(frontWallL, frontWallR);
  const gate = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.05, 0.1), gateMat);
  gate.position.set(-1.35, 1.0, 9.6);
  g.add(gate);
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });
  for (const [fx, fy] of [[-2.1, 1.45], [-0.55, 1.45], [-2.1, 0.65], [-0.55, 0.65]]) {
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 8), flowerMat);
    fl.rotation.x = Math.PI * 0.5;
    fl.position.set(fx, fy, 9.65);
    g.add(fl);
  }
  // Lixeira verde metálica ao lado esquerdo do portão
  const bin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.52), new THREE.MeshStandardMaterial({ color: 0x3b6e35, roughness: 0.72 }));
  bin.position.set(-6.5, 0.85, 10.1);
  g.add(bin);

  // Revestimento fotográfico real Street View (2025-08) na fachada azul & muro frontal do CEI
  const ceiBluePhoto = makePhotoOverlay(12.2, 3.15, '/sv_textures/schools/cei_front.jpg', [0.06, 0.25, 0.72, 0.44], 0.86);
  ceiBluePhoto.position.set(-1.8, 1.72, 7.13);
  const ceiWallPhoto = makePhotoOverlay(14.5, 2.02, '/sv_textures/schools/cei_front.jpg', [0.22, 0.04, 0.68, 0.28], 0.90);
  ceiWallPhoto.position.set(0.6, 1.0, 9.75);
  g.add(ceiBluePhoto, ceiWallPhoto);

  const holder = new THREE.Group();
  holder.name = 'landmark_cei';
  addLocalYUp(holder, g, cx, cy, baseZ, compassToLocalRotZ(63));
  return holder;
}

// 3. CRAS III - Pedreira (sv_cras_0.jpg)
// Muro branco/creme com grades verticais marrons + placa oficial CRAS Pedreira + edifício bege com varanda coberta.
function buildCrasPedreira(sampleElev) {
  const cx = -433.6;
  const cy = -245.2;
  const baseZ = sampleElev(cx, cy);
  const g = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.9 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xc2af82, roughness: 0.92 });
  const darkBrown = new THREE.MeshStandardMaterial({ color: 0x4b3b31, roughness: 0.65, metalness: 0.35 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeCorrugatedTex('#a6a39a', '#78746c'), roughness: 0.86, side: THREE.DoubleSide });
  const signMat = new THREE.MeshStandardMaterial({ map: makeCrasSignTex(), roughness: 0.48 });

  // Fundação enterrada
  const found = new THREE.Mesh(new THREE.BoxGeometry(17.0, 3.0, 17.5), new THREE.MeshStandardMaterial({ color: 0x9b968d, roughness: 0.95 }));
  found.position.set(0, -1.3, 0);
  g.add(found);

  // Edifício principal bege/ocre recuado
  const body = new THREE.Mesh(new THREE.BoxGeometry(14.5, 3.55, 11.4), bodyMat);
  body.position.set(0, 1.9, -2.5);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Varanda frontal inclinada com cobertura metálica
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.14, 4.8), roofMat);
  porchRoof.position.set(0.8, 3.0, 4.2);
  porchRoof.rotation.x = 0.14;
  porchRoof.castShadow = true;
  g.add(porchRoof);
  for (const px of [-4.2, -0.5, 3.2, 6.2]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.85, 0.24), wallMat);
    col.position.set(px, 1.45, 6.0);
    g.add(col);
  }

  // Muro frontal creme com pilares e vãos de grade marrom
  const wallBase = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.88, 0.28), wallMat);
  wallBase.position.set(-0.6, 0.44, 7.6);
  g.add(wallBase);
  const wallTopBeam = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.34, 0.28), wallMat);
  wallTopBeam.position.set(-0.6, 2.25, 7.6);
  g.add(wallTopBeam);
  for (const px of [-7.7, -4.4, -1.4, 2.8, 6.5]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.45, 0.34), wallMat);
    pier.position.set(px, 1.22, 7.6);
    g.add(pier);
  }
  // Painéis gradeados verticais marrons
  for (const [sx, w] of [[-6.05, 2.8], [-2.9, 2.55], [0.7, 3.8], [4.65, 3.3]]) {
    for (let k = -4; k <= 4; k++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.25, 0.05), darkBrown);
      bar.position.set(sx + (k / 9) * w, 1.5, 7.6);
      g.add(bar);
    }
  }
  // Placa oficial "CRAS Pedreira" destacada no muro frontal
  const sign = new THREE.Mesh(new THREE.BoxGeometry(3.45, 1.58, 0.14), signMat);
  sign.position.set(0.7, 1.45, 7.82);
  sign.castShadow = true;
  g.add(sign);

  // Portão marrom de entrada à direita
  const gate = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.32, 0.1), darkBrown);
  gate.position.set(7.6, 1.16, 7.6);
  g.add(gate);

  // Arbustos verdes compostos dentro do pátio atrás do muro
  for (const [idx, bx] of [-3.2, -1.8, -0.5].entries()) {
    const bush = buildCompositeTreeYUp({
      species: 'arbusto',
      scale: 1.45 + (idx % 2) * 0.18,
      tintHex: idx === 1 ? 0x4f7634 : 0x3f692c,
      yaw: idx * 1.4,
      castShadow: true,
    });
    bush.position.set(bx, 1.35, 6.7);
    g.add(bush);
  }

  const holder = new THREE.Group();
  holder.name = 'landmark_cras';
  addLocalYUp(holder, g, cx, cy, baseZ, compassToLocalRotZ(168));
  return holder;
}

// 4. Centro Comunitário Bairro Pedreira (sv_cc_0.jpg)
// Prédio térreo verde-menta com janelas amplas gradeadas, rodapé úmido e anexo de apoio voltado à Praça Luiz Lott.
function buildCentroComunitario(sampleElev) {
  const cx = 114.5;
  const cy = 107.0;
  const baseZ = sampleElev(cx, cy);
  const g = new THREE.Group();

  const mintMat = new THREE.MeshStandardMaterial({ color: 0xcbe2be, roughness: 0.9 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x6f735b, roughness: 0.96 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x9b5a3c, roughness: 0.94 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeCorrugatedTex('#9f9f97', '#6f7068'), roughness: 0.86, side: THREE.DoubleSide });

  // Fundação enterrada
  const found = new THREE.Mesh(new THREE.BoxGeometry(19.0, 2.6, 10.6), skirtMat);
  found.position.set(0, -1.1, 0);
  g.add(found);

  // Salão principal verde-menta
  const hall = new THREE.Mesh(new THREE.BoxGeometry(18.2, 3.65, 9.8), mintMat);
  hall.position.set(0, 1.95, 0);
  hall.castShadow = true;
  hall.receiveShadow = true;
  g.add(hall);

  // Rodapé de umidade na base da parede frontal
  const baseBand = new THREE.Mesh(new THREE.BoxGeometry(18.3, 0.55, 9.9), skirtMat);
  baseBand.position.set(0, 0.4, 0);
  g.add(baseBand);

  // Telhado de fibrocimento inclinado
  const roof = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.16, 10.8), roofMat);
  roof.position.set(0, 3.92, 0);
  roof.rotation.x = 0.08;
  roof.castShadow = true;
  g.add(roof);

  // 3 grandes janelas gradeadas + 1 menor + porta marrom na fachada voltada à Praça Luiz Lott
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.2, 0.1), new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.82 }));
  door.position.set(-7.1, 1.2, 4.94);
  g.add(door);
  const smallWin = buildBarredWindow(1.35, 1.15, 0x5d4a3a, false);
  smallWin.position.set(-4.2, 2.05, 4.96);
  g.add(smallWin);
  for (const wx of [-0.6, 3.4, 7.0]) {
    const win = buildBarredWindow(2.55, 1.75, 0x5d4a3a, false);
    win.position.set(wx, 1.9, 4.96);
    g.add(win);
  }

  // Anexo lateral de tijolo baiano atrás/ao lado
  const annex = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.9, 4.2), brickMat);
  annex.position.set(-9.8, 1.5, -2.5);
  g.add(annex);

  const holder = new THREE.Group();
  holder.name = 'landmark_centro_comunitario';
  addLocalYUp(holder, g, cx, cy, baseZ, compassToLocalRotZ(229));
  return holder;
}

// 5. E.M. Pedreira do Instituto (lm_em_s.jpg + lm_em_e.jpg)
// Muro cinza com painel azul-claro, pórtico terracota-vermelho com nome branco, portões cinza corrugados,
// rampa de concreto, pavilhão bege com telha cerâmica e alambrado/rede escura da Quadra 214 atrás.
function buildEmPedreira(sampleElev) {
  const cx = -5.5;
  const cy = -11.5;
  const baseZ = sampleElev(cx, cy);
  const g = new THREE.Group();

  const foundMat = new THREE.MeshStandardMaterial({ color: 0x8d8f8c, roughness: 0.96 });
  const wallGrey = new THREE.MeshStandardMaterial({ color: 0x9ca09e, roughness: 0.92 });
  const wallBlue = new THREE.MeshStandardMaterial({ color: 0x6b8eb2, roughness: 0.88 });
  const portalRed = new THREE.MeshStandardMaterial({ color: 0xc44337, roughness: 0.84 });
  const signRedMat = new THREE.MeshStandardMaterial({ map: makeEmPedreiraSignTex(), roughness: 0.62 });
  const gateMat = new THREE.MeshStandardMaterial({ map: makeCorrugatedTex('#adb1ae', '#7d817e'), roughness: 0.68, metalness: 0.35 });
  const rampMat = new THREE.MeshStandardMaterial({ color: 0xa69d94, roughness: 0.95 });
  const pavilionMat = new THREE.MeshStandardMaterial({ color: 0xcbc2b0, roughness: 0.91 });
  const tileMat = new THREE.MeshStandardMaterial({ map: makeCeramicTileTex(), roughness: 0.85, side: THREE.DoubleSide });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x454a4f, roughness: 0.65, metalness: 0.4 });
  const netMat = new THREE.MeshStandardMaterial({ color: 0x2a3136, roughness: 0.9, transparent: true, opacity: 0.42, side: THREE.DoubleSide });

  // Fundação enterrada na encosta
  const found = new THREE.Mesh(new THREE.BoxGeometry(22.5, 4.2, 26.0), foundMat);
  found.position.set(0, -1.9, -1.0);
  g.add(found);

  // Pavilhão principal bege atrás do muro
  const pavilion = new THREE.Mesh(new THREE.BoxGeometry(14.0, 4.4, 15.5), pavilionMat);
  pavilion.position.set(-3.2, 2.5, -2.5);
  pavilion.castShadow = true;
  pavilion.receiveShadow = true;
  g.add(pavilion);

  // Telhado colonial/cerâmico inclinado do pavilhão
  const roof = new THREE.Mesh(new THREE.ConeGeometry(10.8, 1.8, 4), tileMat);
  roof.rotation.y = Math.PI * 0.25;
  roof.scale.set(0.95, 1.0, 1.08);
  roof.position.set(-3.2, 5.55, -2.5);
  roof.castShadow = true;
  g.add(roof);

  // Janelas discretas da lateral escolar
  for (const wz of [-6.0, -2.0, 2.0]) {
    const win = buildBarredWindow(2.0, 1.15, 0x5d6166, false);
    win.rotation.y = -Math.PI * 0.5;
    win.position.set(-10.22, 3.2, wz);
    g.add(win);
  }

  // Muro frontal contínuo cinza (lado esquerdo + lado direito)
  const frontZ = 10.6;
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.6, 0.36), wallGrey);
  wallL.position.set(-7.6, 1.9, frontZ);
  wallL.castShadow = true;
  wallL.receiveShadow = true;
  g.add(wallL);

  const wallR = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.15, 0.36), wallGrey);
  wallR.position.set(7.1, 1.65, frontZ);
  wallR.castShadow = true;
  wallR.receiveShadow = true;
  g.add(wallR);

  // Painel azul-claro adjacente ao pórtico (exatamente como em lm_em_s.jpg)
  const bluePanel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.65, 0.42), wallBlue);
  bluePanel.position.set(-2.5, 1.92, frontZ + 0.04);
  bluePanel.castShadow = true;
  bluePanel.receiveShadow = true;
  g.add(bluePanel);

  // Pórtico terracota-vermelho emoldurando a entrada
  const portalTop = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.12, 0.52), portalRed);
  portalTop.position.set(1.2, 3.38, frontZ + 0.14);
  portalTop.castShadow = true;
  g.add(portalTop);

  const signPlate = new THREE.Mesh(new THREE.PlaneGeometry(5.65, 0.92), signRedMat);
  signPlate.position.set(1.2, 3.38, frontZ + 0.42);
  g.add(signPlate);

  const portalLegL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.95, 0.52), portalRed);
  portalLegL.position.set(-1.42, 1.48, frontZ + 0.14);
  portalLegL.castShadow = true;
  g.add(portalLegL);

  const portalLegR = new THREE.Mesh(new THREE.BoxGeometry(0.72, 3.55, 0.52), portalRed);
  portalLegR.position.set(3.94, 1.78, frontZ + 0.14);
  portalLegR.castShadow = true;
  g.add(portalLegR);

  // Portão social corrugado + portão duplo de veículos
  const pedDoor = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.65, 0.1), gateMat);
  pedDoor.position.set(-0.36, 1.42, frontZ + 0.06);
  g.add(pedDoor);

  const carGate = new THREE.Mesh(new THREE.BoxGeometry(3.15, 2.65, 0.1), gateMat);
  carGate.position.set(1.92, 1.42, frontZ + 0.06);
  g.add(carGate);

  // Divisor cinza fino entre portão social e veicular
  const gatePier = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.8, 0.24), wallGrey);
  gatePier.position.set(0.26, 1.45, frontZ + 0.1);
  g.add(gatePier);

  // Rampa de acesso em concreto maciço ancorada na encosta (evita canto em balanço)
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.8, 3.4), rampMat);
  ramp.position.set(1.3, -1.12, frontZ + 1.65);
  ramp.rotation.x = 0.08;
  ramp.receiveShadow = true;
  g.add(ramp);

  // Grade / rede alta da Quadra 214 visível acima do muro à direita
  const courtNetFront = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 3.1), netMat);
  courtNetFront.position.set(4.8, 4.75, frontZ - 1.4);
  g.add(courtNetFront);
  const courtNetTop = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 8.2), netMat);
  courtNetTop.rotation.x = Math.PI * 0.5;
  courtNetTop.position.set(4.8, 6.28, frontZ - 5.5);
  g.add(courtNetTop);
  for (const px of [-0.9, 2.0, 4.9, 7.8, 10.5]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.3, 6), postMat);
    post.position.set(px, 4.75, frontZ - 1.4);
    g.add(post);
  }
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.09, 0.09), postMat);
  topRail.position.set(4.8, 6.32, frontZ - 1.4);
  g.add(topRail);

  // Revestimento fotográfico real multi-ângulo Google Street View (2025-08) da E.M. Pedreira do Instituto
  // Asa esquerda (100% concreto cinza real sem faixa de céu)
  const emWallLPhoto = makePhotoOverlay(6.72, 3.52, '/sv_textures/schools/em_wide.jpg', [0.06, 0.08, 0.56, 0.36], 0.90);
  emWallLPhoto.position.set(-7.6, 1.9, frontZ + 0.20);
  // Painel azul-claro real (em_portal_close)
  const emBluePhoto = makePhotoOverlay(3.76, 3.58, '/sv_textures/schools/em_portal_close.jpg', [0.28, 0.08, 0.25, 0.42], 0.86);
  emBluePhoto.position.set(-2.5, 1.92, frontZ + 0.26);
  // Pórtico vermelho + letreiro real "E.M. PEDREIRA DO INSTITUTO"
  const emPortalPhoto = makePhotoOverlay(6.05, 1.06, '/sv_textures/schools/em_portal_close.jpg', [0.54, 0.44, 0.42, 0.14], 0.62);
  emPortalPhoto.position.set(1.2, 3.38, frontZ + 0.43);
  // Asa direita voltada à Rua Juriti (100% muro cinza real capturado da Rua Juriti!)
  const emWallRPhoto = makePhotoOverlay(7.12, 3.10, '/sv_textures/schools/em_juriti.jpg', [0.46, 0.06, 0.48, 0.38], 0.90);
  emWallRPhoto.position.set(7.1, 1.65, frontZ + 0.20);
  // Face lateral leste visível por quem desce a Rua Juriti (para maior reconhecimento de longe)
  const emSideBadge = makePhotoOverlay(5.4, 2.2, '/sv_textures/schools/em_portal_close.jpg', [0.53, 0.41, 0.43, 0.20], 0.72);
  emSideBadge.rotation.y = Math.PI * 0.5;
  emSideBadge.position.set(10.72, 2.35, frontZ - 2.6);
  g.add(emWallLPhoto, emBluePhoto, emPortalPhoto, emWallRPhoto, emSideBadge);

  const holder = new THREE.Group();
  holder.name = 'landmark_em_pedreira';
  addLocalYUp(holder, g, cx, cy, baseZ, compassToLocalRotZ(152));
  return holder;
}

// 6. E.E. da Fazenda da Betânia (lm_ee_s.jpg + lm_ee_w.jpg)
// Talude de terra avermelhada + muro de contenção chapiscado com pilastras verticais + portão duplo verde
// com bandeira gradeada branca + placa branca "E. E. DA FAZENDA DA BETÂNIA" + alambrado tubular marrom alto + ala verde-claro atrás.
function buildEeBethania(sampleElev) {
  const cx = 200.5;
  const cy = 88.5;
  const baseZ = sampleElev(cx, cy);
  const g = new THREE.Group();

  const earthMat = new THREE.MeshStandardMaterial({ color: 0xb97c56, roughness: 0.98 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xb5afa3, roughness: 0.95 });
  const pilasterMat = new THREE.MeshStandardMaterial({ color: 0x9b968c, roughness: 0.92 });
  const gateGreen = new THREE.MeshStandardMaterial({ color: 0x3b6e41, roughness: 0.62, metalness: 0.25 });
  const grilleWhite = new THREE.MeshStandardMaterial({ color: 0xdce4d6, roughness: 0.68 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xd8e2c4, roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeCorrugatedTex('#a8aaa0', '#797c74'), roughness: 0.85, side: THREE.DoubleSide });
  const fenceMetal = new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.65, metalness: 0.45 });
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x4b433b, roughness: 0.8, transparent: true, opacity: 0.26, side: THREE.DoubleSide });
  const signMat = new THREE.MeshStandardMaterial({ map: makeEeBethaniaSignTex(), roughness: 0.52 });

  // Fundação enterrada no barranco
  const found = new THREE.Mesh(new THREE.BoxGeometry(36.0, 5.2, 20.0), pilasterMat);
  found.position.set(0, -2.5, -2.0);
  g.add(found);

  // Ala escolar verde-pálido/creme recuada atrás do muro
  const wing = new THREE.Mesh(new THREE.BoxGeometry(34.0, 5.2, 13.5), wingMat);
  wing.position.set(0, 3.0, -3.5);
  wing.castShadow = true;
  wing.receiveShadow = true;
  g.add(wing);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(35.0, 0.2, 14.5), roofMat);
  roof.position.set(0, 5.72, -3.5);
  roof.rotation.x = 0.08;
  roof.castShadow = true;
  g.add(roof);

  // Talude de terra avermelhada enterrado na encosta (sem vão abaixo)
  const frontZ = 8.4;
  const bank = new THREE.Mesh(new THREE.BoxGeometry(30.5, 4.4, 3.6), earthMat);
  bank.position.set(3.2, -0.78, frontZ + 1.2);
  bank.rotation.x = 0.32;
  bank.receiveShadow = true;
  g.add(bank);

  // Muro frontal chapiscado com vão para o portão verde à esquerda
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.1, 0.45), wallMat);
  wallLeft.position.set(-14.2, 2.05, frontZ);
  wallLeft.castShadow = true;
  wallLeft.receiveShadow = true;
  g.add(wallLeft);

  const wallMain = new THREE.Mesh(new THREE.BoxGeometry(24.8, 4.1, 0.45), wallMat);
  wallMain.position.set(4.6, 2.05, frontZ);
  wallMain.castShadow = true;
  wallMain.receiveShadow = true;
  g.add(wallMain);

  // Cinta/capeamento superior do muro
  const coping = new THREE.Mesh(new THREE.BoxGeometry(36.0, 0.22, 0.56), pilasterMat);
  coping.position.set(-0.2, 4.14, frontZ);
  g.add(coping);

  // Pilastras estruturais verticais ao longo do muro chapiscado
  for (const px of [-16.6, -13.6, -11.4, -7.8, -3.2, 1.4, 6.0, 10.6, 15.2]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.46, 4.2, 0.62), pilasterMat);
    pil.position.set(px, 2.05, frontZ + 0.08);
    pil.castShadow = true;
    g.add(pil);
  }

  // Portão duplo verde-escuro + bandeira gradeada branca acima
  const gate = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.55, 0.14), gateGreen);
  gate.position.set(-9.6, 1.32, frontZ + 0.04);
  g.add(gate);

  const gateSeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.55, 0.18), pilasterMat);
  gateSeam.position.set(-9.6, 1.32, frontZ + 0.06);
  g.add(gateSeam);

  // Bandeira gradeada branca sobre o portão
  for (let k = -4; k <= 4; k++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.38, 0.06), grilleWhite);
    bar.position.set(-9.6 + k * 0.36, 3.3, frontZ + 0.06);
    g.add(bar);
  }
  const transomTop = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.09, 0.08), grilleWhite);
  transomTop.position.set(-9.6, 3.96, frontZ + 0.06);
  const transomMid = transomTop.clone();
  transomMid.position.set(-9.6, 3.3, frontZ + 0.06);
  g.add(transomTop, transomMid);

  // Alambrado tubular marrom alto em todo o topo do muro
  const fenceH = 2.65;
  const fenceMesh = new THREE.Mesh(new THREE.PlaneGeometry(34.5, fenceH), wireMat);
  fenceMesh.position.set(-0.2, 4.24 + fenceH * 0.5, frontZ + 0.05);
  g.add(fenceMesh);
  for (let px = -16.8; px <= 16.5; px += 3.3) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, fenceH + 0.15, 6), fenceMetal);
    post.position.set(px, 4.24 + fenceH * 0.5, frontZ + 0.06);
    g.add(post);
  }
  for (const ry of [4.32, 4.24 + fenceH]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(34.6, 0.08, 0.08), fenceMetal);
    rail.position.set(-0.2, ry, frontZ + 0.06);
    g.add(rail);
  }

  // Placa branca "E. E. DA FAZENDA DA BETÂNIA" presa ao alambrado
  const sign = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.0, 0.14), signMat);
  sign.position.set(7.8, 5.45, frontZ + 0.18);
  sign.castShadow = true;
  g.add(sign);

  // Revestimento fotográfico real multi-ângulo Google Street View (2025-08) da E.E. Fazenda da Bethânia
  // Portão verde duplo real + bandeira gradeada branca (ee_north.jpg)
  const eeGatePhoto = makePhotoOverlay(3.42, 3.92, '/sv_textures/schools/ee_north.jpg', [0.71, 0.17, 0.17, 0.36], 0.72);
  eeGatePhoto.position.set(-9.6, 2.05, frontZ + 0.14);
  // Muro esquerdo chapiscado com pilastras e tijolo aparente (100% concreto sem céu)
  const eeLeftWallPhoto = makePhotoOverlay(5.55, 4.02, '/sv_textures/schools/ee_north.jpg', [0.06, 0.24, 0.62, 0.34], 0.92);
  eeLeftWallPhoto.position.set(-14.2, 2.05, frontZ + 0.25);
  // Trecho central do muro chapiscado real (100% concreto sem céu)
  const eeCenterPhoto = makePhotoOverlay(12.2, 4.02, '/sv_textures/schools/ee_front.jpg', [0.09, 0.26, 0.88, 0.35], 0.92);
  eeCenterPhoto.position.set(-1.6, 2.05, frontZ + 0.25);
  // Trecho direito do muro chapiscado real + reboco + tijolos (100% concreto sem céu)
  const eeRightPhoto = makePhotoOverlay(12.4, 4.02, '/sv_textures/schools/ee_east_end.jpg', [0.04, 0.28, 0.92, 0.32], 0.92);
  eeRightPhoto.position.set(10.7, 2.05, frontZ + 0.25);
  // Placa real fotografada sobreposta na placa branca alta
  const eeSignPhoto = makePhotoOverlay(8.16, 1.96, '/sv_textures/schools/ee_front.jpg', [0.65, 0.79, 0.34, 0.17], 0.50);
  eeSignPhoto.position.set(7.8, 5.45, frontZ + 0.27);
  // Talude real de terra vermelha na base do muro
  const eeBankPhoto = makePhotoOverlay(29.8, 3.0, '/sv_textures/schools/ee_east_end.jpg', [0.05, 0.04, 0.90, 0.22], 0.96);
  eeBankPhoto.rotation.x = -0.35;
  eeBankPhoto.position.set(3.2, -0.15, frontZ + 2.05);
  g.add(eeGatePhoto, eeLeftWallPhoto, eeCenterPhoto, eeRightPhoto, eeSignPhoto, eeBankPhoto);

  const holder = new THREE.Group();
  holder.name = 'landmark_ee_bethania';
  addLocalYUp(holder, g, cx, cy, baseZ, compassToLocalRotZ(243));
  return holder;
}

// ── Utilitários Z-Up para polígonos oficiais Geoportal 1:1000 ────────────────
function sampleRingStats(ring, sampleElev) {
  const pts = ring.slice(0, ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? -1 : ring.length);
  let cx = 0;
  let cy = 0;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let sumZ = 0;
  for (const [x, y] of pts) {
    cx += x;
    cy += y;
    const z = sampleElev(x, y);
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    sumZ += z;
  }
  cx /= pts.length || 1;
  cy /= pts.length || 1;
  const zC = sampleElev(cx, cy);
  if (zC < minZ) minZ = zC;
  if (zC > maxZ) maxZ = zC;
  return { pts, cx, cy, minZ, maxZ, meanZ: (sumZ + zC) / (pts.length + 1), centerZ: zC };
}

function getQuadAxes(ring) {
  const pts = ring.slice(0, 4);
  const edges = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    edges.push({ a, b, dx: b[0] - a[0], dy: b[1] - a[1], len });
  }
  edges.sort((e1, e2) => e2.len - e1.len);
  const main = edges[0];
  const ux = main.dx / main.len;
  const uy = main.dy / main.len;
  const vx = -uy;
  const vy = ux;
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [x, y] of pts) {
    const u = (x - cx) * ux + (y - cy) * uy;
    const v = (x - cx) * vx + (y - cy) * vy;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const lenU = maxU - minU;
  const lenV = maxV - minV;
  const toXY = (u, v) => [cx + u * ux + v * vx, cy + u * uy + v * vy];
  return { cx, cy, ux, uy, vx, vy, lenU, lenV, halfU: lenU * 0.5, halfV: lenV * 0.5, toXY, rotZ: Math.atan2(uy, ux) };
}

function extrudeRingZUp(ring, zBase, height, mat) {
  const pts = ring.slice(0, ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? -1 : ring.length);
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.08, height), bevelEnabled: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.z = zBase;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildRingRetainingWall(ring, zTop, sampleElev, mat) {
  const pts = ring.slice(0, ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? -1 : ring.length);
  const pos = [];
  const idx = [];
  for (let i = 0; i < pts.length; i++) {
    const [p0x, p0y] = pts[i];
    const [p1x, p1y] = pts[(i + 1) % pts.length];
    const segLen = Math.hypot(p1x - p0x, p1y - p0y);
    const steps = Math.max(1, Math.ceil(segLen / 3.0));
    for (let k = 0; k < steps; k++) {
      const t0 = k / steps;
      const t1 = (k + 1) / steps;
      const ax = p0x + (p1x - p0x) * t0;
      const ay = p0y + (p1y - p0y) * t0;
      const bx = p0x + (p1x - p0x) * t1;
      const by = p0y + (p1y - p0y) * t1;
      const botA = Math.min(zTop - 1.4, sampleElev(ax, ay) - 1.2);
      const botB = Math.min(zTop - 1.4, sampleElev(bx, by) - 1.2);
      const b = pos.length / 3;
      pos.push(ax, ay, botA, bx, by, botB, bx, by, zTop + 0.08, ax, ay, zTop + 0.08);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addBoxZUp(parent, w, d, h, x, y, zCenter, mat, rotZ = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, d, h), mat);
  m.position.set(x, y, zCenter);
  m.rotation.z = rotZ;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCylinderZUp(parent, rt, rb, h, x, y, zCenter, mat, seg = 8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.rotation.x = Math.PI * 0.5;
  m.position.set(x, y, zCenter);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function makePsfSignTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 170;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 170);
  ctx.fillStyle = '#1d6f9f';
  ctx.fillRect(0, 0, 512, 34);
  ctx.fillStyle = '#1b533b';
  ctx.fillRect(0, 142, 512, 28);
  // Cruz SUS
  ctx.fillStyle = '#1d6f9f';
  ctx.fillRect(36, 56, 22, 66);
  ctx.fillRect(14, 78, 66, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PREFEITURA DE ITABIRA · SUS', 256, 23);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('PSF PEDREIRA I · II', 292, 86);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('Unidade de Saúde da Família', 292, 120);
  ctx.fillStyle = '#e2f5ec';
  ctx.font = '15px sans-serif';
  ctx.fillText('Atendimento Básico · Vacinação · Enfermagem', 256, 161);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNsgSignTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IGREJA NOSSA SENHORA', 256, 54);
  ctx.fillStyle = '#f3d98b';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('DAS GRAÇAS', 256, 94);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStainedGlassTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 192);
  g.addColorStop(0, '#38bdf8');
  g.addColorStop(0.45, '#1d4ed8');
  g.addColorStop(0.8, '#d97706');
  g.addColorStop(1, '#7c2d12');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = 'rgba(255,248,220,0.65)';
  ctx.beginPath();
  ctx.arc(64, 52, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 186);
  ctx.beginPath();
  ctx.moveTo(64, 0); ctx.lineTo(64, 192);
  ctx.moveTo(0, 64); ctx.lineTo(128, 64);
  ctx.moveTo(0, 128); ctx.lineTo(128, 128);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeChainLinkTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = '#b9c4c8';
  ctx.lineWidth = 3;
  for (let i = -128; i < 256; i += 24) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 128, 128); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i + 128, 0); ctx.lineTo(i, 128); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSoccerFieldTex() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  // Base gramado listado
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3f7333' : '#4a833b';
    ctx.fillRect(0, (i * 1024) / 12, 1024, 1024 / 12 + 1);
  }
  // Leve variação natural de terra/desgaste nas pequenas áreas e meio
  const dirt = (cx, cy, rx, ry, alpha) => {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry));
    g.addColorStop(0, `rgba(150,115,74,${alpha})`);
    g.addColorStop(1, 'rgba(150,115,74,0)');
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  dirt(512, 118, 95, 58, 0.55);
  dirt(512, 906, 95, 58, 0.55);
  dirt(512, 512, 68, 52, 0.25);

  // Micro-textura orgânica
  for (let i = 0; i < 900; i++) {
    const px = (i * 733) % 1024;
    const py = (i * 397) % 1024;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(30,60,20,0.12)' : 'rgba(140,180,90,0.1)';
    ctx.fillRect(px, py, 8, 5);
  }

  // Linhas brancas de cal
  ctx.strokeStyle = 'rgba(248,250,252,0.92)';
  ctx.lineWidth = 10;
  ctx.strokeRect(72, 64, 880, 896);
  ctx.beginPath(); ctx.moveTo(72, 512); ctx.lineTo(952, 512); ctx.stroke();
  ctx.beginPath(); ctx.arc(512, 512, 94, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.arc(512, 512, 10, 0, Math.PI * 2); ctx.fill();
  // Grandes áreas e pequenas áreas
  ctx.strokeRect(272, 64, 480, 152);
  ctx.strokeRect(392, 64, 240, 56);
  ctx.strokeRect(272, 808, 480, 152);
  ctx.strokeRect(392, 904, 240, 56);
  // Marcas do pênalti e meias-luas
  ctx.beginPath(); ctx.arc(512, 178, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(512, 846, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(512, 178, 68, 0.56, Math.PI - 0.56); ctx.stroke();
  ctx.beginPath(); ctx.arc(512, 846, 68, Math.PI + 0.56, Math.PI * 2 - 0.56); ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCourtSurfaceTex(primaryHex = '#2c5d87', borderHex = '#a65138', hasBasketball = true) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = borderHex;
  ctx.fillRect(0, 0, 512, 1024);
  ctx.fillStyle = primaryHex;
  ctx.fillRect(42, 62, 428, 900);
  // Desgaste realista de quadra comunitária
  for (let i = 0; i < 650; i++) {
    const px = (i * 293) % 512;
    const py = (i * 617) % 1024;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(10,15,25,0.05)';
    ctx.fillRect(px, py, 14, 14);
  }
  ctx.strokeStyle = 'rgba(248,250,252,0.92)';
  ctx.lineWidth = 7;
  ctx.strokeRect(42, 62, 428, 900);
  ctx.beginPath(); ctx.moveTo(42, 512); ctx.lineTo(470, 512); ctx.stroke();
  ctx.beginPath(); ctx.arc(256, 512, 62, 0, Math.PI * 2); ctx.stroke();
  // Áreas de gol (futsal)
  ctx.beginPath(); ctx.arc(256, 62, 92, 0, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(256, 962, 92, Math.PI, Math.PI * 2); ctx.stroke();
  // Garrafões de basquete em amarelo suave
  if (hasBasketball) {
    ctx.strokeStyle = 'rgba(253,224,71,0.88)';
    ctx.lineWidth = 5;
    ctx.strokeRect(190, 62, 132, 145);
    ctx.beginPath(); ctx.arc(256, 207, 46, 0, Math.PI); ctx.stroke();
    ctx.strokeRect(190, 817, 132, 145);
    ctx.beginPath(); ctx.arc(256, 817, 46, Math.PI, Math.PI * 2); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTexturedQuadZUp(axes, zHeight, tex, roughness = 0.88, marginU = 0, marginV = 0) {
  const u0 = -axes.halfU + marginU;
  const u1 = axes.halfU - marginU;
  const v0 = -axes.halfV + marginV;
  const v1 = axes.halfV - marginV;
  // u along long axis maps to V (1024); v along short axis maps to U (512)
  const p0 = axes.toXY(u0, v0);
  const p1 = axes.toXY(u0, v1);
  const p2 = axes.toXY(u1, v1);
  const p3 = axes.toXY(u1, v0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [p0[0], p0[1], zHeight, p1[0], p1[1], zHeight, p2[0], p2[1], zHeight, p3[0], p3[1], zHeight],
      3
    )
  );
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ map: tex, roughness, side: THREE.DoubleSide })
  );
  mesh.receiveShadow = true;
  return mesh;
}

function addGoalZUp(parent, axes, uGoal, zFloor, width, height, depth) {
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.42, metalness: 0.2 });
  const netMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.9,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });
  const signOut = uGoal >= 0 ? 1 : -1;
  const pL = axes.toXY(uGoal, -width * 0.5);
  const pR = axes.toXY(uGoal, width * 0.5);
  const bL = axes.toXY(uGoal + signOut * depth, -width * 0.5);
  const bR = axes.toXY(uGoal + signOut * depth, width * 0.5);
  const pMid = axes.toXY(uGoal, 0);
  const bMid = axes.toXY(uGoal + signOut * depth, 0);
  const r = width > 5 ? 0.08 : 0.055;

  addCylinderZUp(parent, r, r, height, pL[0], pL[1], zFloor + height * 0.5, whiteMat);
  addCylinderZUp(parent, r, r, height, pR[0], pR[1], zFloor + height * 0.5, whiteMat);
  addBoxZUp(parent, r * 2, width + r * 2, r * 2, pMid[0], pMid[1], zFloor + height, whiteMat, axes.rotZ);
  addCylinderZUp(parent, r * 0.7, r * 0.7, height, bL[0], bL[1], zFloor + height * 0.5, whiteMat);
  addCylinderZUp(parent, r * 0.7, r * 0.7, height, bR[0], bR[1], zFloor + height * 0.5, whiteMat);
  addBoxZUp(parent, r * 1.4, width, r * 1.4, bMid[0], bMid[1], zFloor + height, whiteMat, axes.rotZ);

  // Painéis de rede (fundo + laterais + topo)
  const backGeo = new THREE.PlaneGeometry(width, height);
  const backNet = new THREE.Mesh(backGeo, netMat);
  backNet.position.set(bMid[0], bMid[1], zFloor + height * 0.5);
  backNet.rotation.set(Math.PI * 0.5, 0, axes.rotZ + Math.PI * 0.5, 'ZXY');
  parent.add(backNet);
  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(depth, width), netMat);
  topNet.position.set((pMid[0] + bMid[0]) * 0.5, (pMid[1] + bMid[1]) * 0.5, zFloor + height);
  topNet.rotation.z = axes.rotZ;
  parent.add(topNet);
}

function addChainFenceLineZUp(parent, ax, ay, bx, by, zBase, height, wireMat, postMat) {
  const len = Math.hypot(bx - ax, by - ay);
  if (len < 0.5) return;
  const matClone = wireMat.clone();
  if (matClone.map) {
    matClone.map = matClone.map.clone();
    matClone.map.needsUpdate = true;
    matClone.map.repeat.set(Math.max(1, len / 1.4), Math.max(1, height / 1.4));
  }
  const mx = (ax + bx) * 0.5;
  const my = (ay + by) * 0.5;
  const ang = Math.atan2(by - ay, bx - ax);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(len, height), matClone);
  plane.position.set(mx, my, zBase + height * 0.5);
  plane.rotation.set(Math.PI * 0.5, 0, ang, 'ZXY');
  parent.add(plane);

  // Travessas horizontais
  addBoxZUp(parent, len, 0.06, 0.07, mx, my, zBase + height, postMat, ang);
  addBoxZUp(parent, len, 0.05, 0.06, mx, my, zBase + height * 0.45, postMat, ang);
  const posts = Math.max(1, Math.round(len / 3.6));
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    const px = ax + (bx - ax) * t;
    const py = ay + (by - ay) * t;
    addCylinderZUp(parent, 0.05, 0.055, height + 0.14, px, py, zBase + height * 0.5, postMat, 6);
  }
}

function addFloodlightTowerZUp(parent, x, y, zFloor, height, aimX, aimY) {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x525861, roughness: 0.55, metalness: 0.6 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfde68a,
    emissiveIntensity: 0.75,
    roughness: 0.25,
  });
  addCylinderZUp(parent, 0.11, 0.18, height, x, y, zFloor + height * 0.5, poleMat, 8);
  const ang = Math.atan2(aimY - y, aimX - x);
  addBoxZUp(parent, 0.24, 1.9, 0.24, x, y, zFloor + height, poleMat, ang);
  for (const off of [-0.65, 0, 0.65]) {
    const lx = x - Math.sin(ang) * off + Math.cos(ang) * 0.16;
    const ly = y + Math.cos(ang) * off + Math.sin(ang) * 0.16;
    addBoxZUp(parent, 0.16, 0.42, 0.26, lx, ly, zFloor + height + 0.05, lampMat, ang);
  }
}

function addWindowsAlongPolygonEdges(parent, ring, zFloor, minEdgeLen, winH, winW, matFrameHex = 0x475569, arched = false) {
  const pts = ring.slice(0, ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? -1 : ring.length);
  // Compute signed area to orient outward normals properly
  let area2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    area2 += x1 * y2 - x2 * y1;
  }
  const ccwSign = area2 >= 0 ? 1 : -1;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < minEdgeLen) continue;
    const nx = ((by - ay) / len) * ccwSign;
    const ny = (-(bx - ax) / len) * ccwSign;
    const ang = Math.atan2(ny, nx);
    const count = Math.max(1, Math.min(5, Math.floor(len / (winW * 2.35))));
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      const wx = ax + (bx - ax) * t + nx * 0.09;
      const wy = ay + (by - ay) * t + ny * 0.09;
      const win = buildBarredWindow(winW, winH, matFrameHex, arched);
      addLocalYUp(parent, win, wx, wy, zFloor, ang + Math.PI * 0.5);
    }
  }
}

// 7. PSF Pedreira I / PSF Pedreira II (OBJECTID 57 + 56 Geoportal 1:1000)
function buildPsfPedreira(sampleElev) {
  const stats = sampleRingStats(PSF_MAIN_RING, sampleElev);
  const zFloor = stats.meanZ + 0.35;
  const zBot = stats.minZ - 9.0;
  const g = new THREE.Group();
  g.name = 'landmark_psf_pedreira';

  const foundMat = new THREE.MeshStandardMaterial({ color: 0x9b9891, roughness: 0.94, side: THREE.DoubleSide });
  const whiteWall = new THREE.MeshStandardMaterial({ color: 0xebe8e1, roughness: 0.88 });
  const susBlue = new THREE.MeshStandardMaterial({ color: 0x1f6f9f, roughness: 0.72 });
  const dadoBlue = new THREE.MeshStandardMaterial({ color: 0x2b5b84, roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeCorrugatedTex('#a6aaa6', '#767a76'), roughness: 0.85, side: THREE.DoubleSide });
  const signMat = new THREE.MeshStandardMaterial({ map: makePsfSignTex(), roughness: 0.48 });

  // Fundação enterrada no terreno + muro de arrimo exacto
  g.add(extrudeRingZUp(PSF_MAIN_RING, zBot, zFloor - zBot, foundMat));
  // Corpo principal branco + faixa institucional SUS azul no topo
  g.add(extrudeRingZUp(PSF_MAIN_RING, zFloor, 3.85, whiteWall));
  g.add(extrudeRingZUp(PSF_MAIN_RING, zFloor, 0.85, dadoBlue));
  g.add(extrudeRingZUp(PSF_MAIN_RING, zFloor + 3.85, 0.55, susBlue));
  g.add(extrudeRingZUp(PSF_MAIN_RING, zFloor + 4.4, 0.22, foundMat));
  // Cobertura de fibrocimento levemente sobreposta
  g.add(extrudeRingZUp(PSF_MAIN_RING, zFloor + 4.55, 0.14, roofMat));

  // Anexo frontal (OBJECTID 56) — recepção / marquise de entrada SUS
  g.add(extrudeRingZUp(PSF_ANNEX_RING, zBot, zFloor - zBot, foundMat));
  g.add(extrudeRingZUp(PSF_ANNEX_RING, zFloor, 3.15, whiteWall));
  g.add(extrudeRingZUp(PSF_ANNEX_RING, zFloor + 3.15, 0.28, susBlue));

  // Janelas gradeadas em todas as fachadas longas oficiais
  addWindowsAlongPolygonEdges(g, PSF_MAIN_RING, zFloor + 2.1, 6.2, 1.15, 1.45, 0x334155, false);

  // Marquise frontal voltada para o acesso oeste (-X)
  addBoxZUp(g, 3.6, 5.2, 0.2, -138.8, -106.2, zFloor + 3.15, susBlue, 0.08);
  addCylinderZUp(g, 0.09, 0.1, 3.15, -140.2, -108.4, zFloor + 1.57, whiteWall);
  addCylinderZUp(g, 0.09, 0.1, 3.15, -140.2, -104.0, zFloor + 1.57, whiteWall);
  // Rampa acessível de concreto até o terreno
  const rampBot = Math.min(zFloor - 0.8, sampleElev(-141.6, -106.2) - 2.0);
  addBoxZUp(g, 3.2, 2.2, Math.max(1.4, zFloor - rampBot), -141.4, -106.2, (zFloor + rampBot) * 0.5, foundMat, 0.08);

  // Placa oficial "PSF PEDREIRA I · II"
  const sign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.46, 0.16), signMat);
  addLocalYUp(g, sign, -140.58, -106.2, zFloor + 3.65, compassToLocalRotZ(270) + Math.PI);

  return g;
}

// 8. Igreja Nossa Senhora das Graças (OBJECTID 122 + 120 + 118 + 119 Geoportal 1:1000)
function buildIgrejaNsg(sampleElev) {
  const stats = sampleRingStats(IG_NSG_MAIN_RING, sampleElev);
  const zFloor = stats.meanZ - 1.2;
  const zBot = stats.minZ - 16.0;
  const g = new THREE.Group();
  g.name = 'landmark_igreja_nsg';

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x80796e, roughness: 0.96, side: THREE.DoubleSide });
  const naveMat = new THREE.MeshStandardMaterial({ color: 0xf1e5cf, roughness: 0.88 });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xe7d9be, roughness: 0.9 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x8f775d, roughness: 0.86 });
  const tileMat = new THREE.MeshStandardMaterial({ map: makeCeramicTileTex(), roughness: 0.84, side: THREE.DoubleSide });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x5c3822, roughness: 0.78 });
  const crossMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.35, metalness: 0.72 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x926239, roughness: 0.42, metalness: 0.68 });
  const stainedMat = new THREE.MeshStandardMaterial({ map: makeStainedGlassTex(), roughness: 0.3, metalness: 0.15 });
  const signMat = new THREE.MeshStandardMaterial({ map: makeNsgSignTex(), roughness: 0.5 });

  // Fundação / embasamento profundo em pedra descendo na encosta (evita qualquer canto flutuante)
  for (const ring of [IG_NSG_MAIN_RING, IG_NSG_SIDE_RING, IG_NSG_NORTH_RING, IG_NSG_WEST_WING_RING]) {
    g.add(extrudeRingZUp(ring, zBot, zFloor - zBot + 0.15, stoneMat));
    g.add(buildRingRetainingWall(ring, zFloor + 0.18, sampleElev, stoneMat));
  }

  // Nave principal (OBJECTID 122) + cornija + cobertura cerâmica
  g.add(extrudeRingZUp(IG_NSG_MAIN_RING, zFloor, 6.2, naveMat));
  g.add(extrudeRingZUp(IG_NSG_MAIN_RING, zFloor, 0.72, trimMat));
  g.add(extrudeRingZUp(IG_NSG_MAIN_RING, zFloor + 6.2, 0.38, trimMat));
  g.add(extrudeRingZUp(IG_NSG_MAIN_RING, zFloor + 6.55, 0.32, tileMat));
  // Telhado cerâmico duas águas sobre a nave central
  const roofSlopeL = addBoxZUp(g, 11.4, 34.0, 0.24, -72.0, -179.0, zFloor + 7.9, tileMat, 0.2);
  roofSlopeL.rotation.y = -0.24;
  const roofSlopeR = addBoxZUp(g, 11.4, 34.0, 0.24, -61.8, -179.0, zFloor + 7.9, tileMat, 0.2);
  roofSlopeR.rotation.y = 0.24;

  // Salão lateral / casa paroquial (OBJECTID 120)
  g.add(extrudeRingZUp(IG_NSG_SIDE_RING, zFloor, 3.85, sideMat));
  g.add(extrudeRingZUp(IG_NSG_SIDE_RING, zFloor + 3.85, 0.32, tileMat));

  // Pórtico / sacristia norte (OBJECTID 118) e varanda oeste (OBJECTID 119)
  g.add(extrudeRingZUp(IG_NSG_NORTH_RING, zFloor, 4.1, sideMat));
  g.add(extrudeRingZUp(IG_NSG_NORTH_RING, zFloor + 4.1, 0.26, tileMat));
  g.add(extrudeRingZUp(IG_NSG_WEST_WING_RING, zFloor, 3.75, sideMat));
  g.add(extrudeRingZUp(IG_NSG_WEST_WING_RING, zFloor + 3.75, 0.26, tileMat));

  // Campanário frontal elevado com sino de bronze, porta dupla, abertura frontal e cruz dourada
  const tx = -71.5;
  const ty = -163.5;
  const towerRot = 0.2;
  addBoxZUp(g, 4.6, 4.6, 11.4, tx, ty, zFloor + 5.7, naveMat, towerRot);
  addBoxZUp(g, 5.1, 5.1, 0.48, tx, ty, zFloor + 11.45, trimMat, towerRot);
  // Face frontal visível voltada para a rua (+Y local = -Z mundo)
  const fx = -Math.sin(towerRot);
  const fy = Math.cos(towerRot);
  addBoxZUp(g, 2.2, 0.22, 3.4, tx + fx * 2.34, ty + fy * 2.34, zFloor + 1.7, doorMat, towerRot);
  // Janela/veneziana do campanário acima da cobertura das alas
  addBoxZUp(g, 1.55, 0.22, 2.15, tx + fx * 2.34, ty + fy * 2.34, zFloor + 9.2, doorMat, towerRot);
  addBoxZUp(g, 1.85, 0.28, 0.24, tx + fx * 2.36, ty + fy * 2.36, zFloor + 8.05, trimMat, towerRot);
  // Telhado piramidal cerâmico do campanário
  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.75, 2.8, 4), tileMat);
  spire.position.set(tx, ty, zFloor + 13.05);
  spire.rotation.set(Math.PI * 0.5, Math.PI * 0.25 + towerRot, 0);
  spire.castShadow = true;
  g.add(spire);
  // Sino de bronze visível na face frontal do campanário
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.58, 0.9, 12), bronzeMat);
  bell.position.set(tx + fx * 2.05, ty + fy * 2.05, zFloor + 9.15);
  bell.rotation.x = Math.PI * 0.5;
  g.add(bell);
  // Cruz latina dourada no ápice
  addBoxZUp(g, 0.26, 0.26, 3.1, tx, ty, zFloor + 15.85, crossMat, towerRot);
  addBoxZUp(g, 1.75, 0.24, 0.26, tx, ty, zFloor + 16.45, crossMat, towerRot);

  // Vitrais em arco voltados para a face oeste/noroeste da nave
  for (const [vx, vy, rot] of [
    [-82.0, -173.5, Math.PI * 0.5],
    [-82.2, -180.5, Math.PI * 0.5],
    [-82.4, -187.0, Math.PI * 0.5],
    [-55.2, -171.0, -Math.PI * 0.5],
    [-54.1, -178.0, -Math.PI * 0.5],
    [-53.2, -184.5, -Math.PI * 0.5],
  ]) {
    const sg = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.4, 0.14), stainedMat);
    addLocalYUp(g, sg, vx, vy, zFloor + 3.4, rot);
  }

  // Placa paroquial visível na face frontal do campanário acima do telhado
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.95, 0.16), signMat);
  addLocalYUp(g, plaque, tx + fx * 2.42, ty + fy * 2.42, zFloor + 6.9, towerRot + Math.PI);

  return g;
}

// 9. Campo de Futebol do Pedreira - Triângulo (OBJECTID 211 Geoportal 1:1000)
function buildCampoPedreira(sampleElev, zOverride = null) {
  const stats = sampleRingStats(CAMPO_PEDREIRA_RING, sampleElev);
  const axes = getQuadAxes(CAMPO_PEDREIRA_RING);
  const zLevel = zOverride != null ? Number(zOverride) : stats.meanZ + 0.2;
  const g = new THREE.Group();
  g.name = 'landmark_campo_pedreira';

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xa19e97, roughness: 0.94 });
  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xe6e4dc, roughness: 0.88 });
  const greenTrim = new THREE.MeshStandardMaterial({ color: 0x2f6b3c, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ map: makeCorrugatedTex('#adb0ad', '#787d78'), roughness: 0.82, side: THREE.DoubleSide });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.55, metalness: 0.5 });
  const wireMat = new THREE.MeshStandardMaterial({
    map: makeChainLinkTex(),
    alphaTest: 0.22,
    transparent: true,
    roughness: 0.75,
    side: THREE.DoubleSide,
  });

  // Muro de arrimo + base nivelada
  g.add(buildRingRetainingWall(CAMPO_PEDREIRA_RING, zLevel, sampleElev, concreteMat));
  g.add(extrudeRingZUp(CAMPO_PEDREIRA_RING, zLevel - 0.5, 0.52, new THREE.MeshStandardMaterial({ color: 0x4c7c3d, roughness: 0.95 })));

  // Gramado listado + marcações oficiais
  g.add(buildTexturedQuadZUp(axes, zLevel + 0.08, makeSoccerFieldTex(), 0.95, 2.2, 2.2));

  // Traves com rede nas duas pontas
  const goalU = axes.halfU - 5.2;
  addGoalZUp(g, axes, -goalU, zLevel + 0.08, 7.32, 2.44, 2.1);
  addGoalZUp(g, axes, goalU, zLevel + 0.08, 7.32, 2.44, 2.1);

  // Arquibancada coberta em 3 degraus na lateral oeste
  const standLen = Math.min(44, axes.lenU * 0.46);
  const vStand = -axes.halfV + 1.8;
  for (let tier = 0; tier < 3; tier++) {
    const [sx, sy] = axes.toXY(0, vStand - tier * 0.92);
    addBoxZUp(g, standLen, 0.95, 0.55 + tier * 0.55, sx, sy, zLevel + 0.27 + tier * 0.275, concreteMat, axes.rotZ);
  }
  const [rcx, rcy] = axes.toXY(0, vStand - 1.15);
  addBoxZUp(g, standLen + 1.2, 4.1, 0.16, rcx, rcy, zLevel + 4.35, roofMat, axes.rotZ);
  for (let k = -2; k <= 2; k++) {
    const [px, py] = axes.toXY(k * (standLen * 0.24), vStand - 2.45);
    addCylinderZUp(g, 0.09, 0.1, 4.3, px, py, zLevel + 2.15, postMat);
  }

  // Vestiário / apoio lateral
  const [lx, ly] = axes.toXY(standLen * 0.5 + 8.5, vStand - 0.8);
  addBoxZUp(g, 11.2, 4.2, 3.2, lx, ly, zLevel + 1.6, plasterMat, axes.rotZ);
  addBoxZUp(g, 11.4, 4.4, 0.42, lx, ly, zLevel + 3.1, greenTrim, axes.rotZ);
  addBoxZUp(g, 11.9, 4.9, 0.16, lx, ly, zLevel + 3.4, roofMat, axes.rotZ);

  // Dois bancos de reserva na lateral oposta
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.65 });
  for (const bu of [-10, 10]) {
    const [bx, by] = axes.toXY(bu, axes.halfV - 1.8);
    addBoxZUp(g, 5.2, 1.35, 2.05, bx, by, zLevel + 1.02, benchMat, axes.rotZ);
    addBoxZUp(g, 5.4, 1.5, 0.12, bx, by, zLevel + 2.1, roofMat, axes.rotZ);
  }

  // Alambrado alto perimetral
  const pts = CAMPO_PEDREIRA_RING.slice(0, 4);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    addChainFenceLineZUp(g, a[0], a[1], b[0], b[1], zLevel + 0.08, 4.6, wireMat, postMat);
  }

  // 4 torres de refletores nos cantos
  for (const [x, y] of pts) {
    addFloodlightTowerZUp(g, x, y, zLevel, 11.5, axes.cx, axes.cy);
  }

  return g;
}

// 10-13. Quadras Esportivas Poliesportivas (Quadra 213, CQ 184, CQ 194, CQ 214)
function buildCustomSportsCourt(sampleElev, {
  name,
  ring,
  zOverride = null,
  primaryHex = '#2c5d87',
  borderHex = '#a65138',
  hasBasketball = true,
  hasBleachers = false,
  hasFloodlights = false,
  hasOverheadNet = false,
  fenceHeight = 4.2,
}) {
  const stats = sampleRingStats(ring, sampleElev);
  const axes = getQuadAxes(ring);
  const zLevel = zOverride != null ? Number(zOverride) : stats.meanZ + 0.2;
  const g = new THREE.Group();
  g.name = name;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xa19e97, roughness: 0.94 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x454d56, roughness: 0.58, metalness: 0.45 });
  const wireMat = new THREE.MeshStandardMaterial({
    map: makeChainLinkTex(),
    alphaTest: 0.22,
    transparent: true,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });

  // Arrimo + laje de concreto + pintura poliesportiva
  g.add(buildRingRetainingWall(ring, zLevel, sampleElev, concreteMat));
  g.add(extrudeRingZUp(ring, zLevel - 0.55, 0.58, concreteMat));
  g.add(buildTexturedQuadZUp(axes, zLevel + 0.08, makeCourtSurfaceTex(primaryHex, borderHex, hasBasketball), 0.86, 0.45, 0.45));

  // Traves de futsal com rede nas extremidades
  const goalU = Math.max(4.0, axes.halfU - 1.65);
  addGoalZUp(g, axes, -goalU, zLevel + 0.08, Math.min(3.2, axes.lenV * 0.28), 2.05, 1.05);
  addGoalZUp(g, axes, goalU, zLevel + 0.08, Math.min(3.2, axes.lenV * 0.28), 2.05, 1.05);

  // Tabelas de basquete
  if (hasBasketball) {
    const boardMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.35 });
    for (const s of [-1, 1]) {
      const [px, py] = axes.toXY(s * (axes.halfU - 0.55), 0);
      addCylinderZUp(g, 0.08, 0.09, 3.6, px, py, zLevel + 1.8, postMat);
      const [bx, by] = axes.toXY(s * (axes.halfU - 1.1), 0);
      addBoxZUp(g, 0.1, 1.55, 0.98, bx, by, zLevel + 3.42, boardMat, axes.rotZ);
      const [rx, ry] = axes.toXY(s * (axes.halfU - 1.45), 0);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 6, 14), rimMat);
      rim.position.set(rx, ry, zLevel + 3.05);
      g.add(rim);
    }
  }

  // Arquibancada lateral (Quadra 213)
  if (hasBleachers) {
    const bLen = Math.min(20, axes.lenU * 0.62);
    for (let tier = 0; tier < 3; tier++) {
      const [sx, sy] = axes.toXY(0, axes.halfV + 0.85 + tier * 0.72);
      addBoxZUp(g, bLen, 0.76, 0.48 + tier * 0.45, sx, sy, zLevel + 0.24 + tier * 0.225, concreteMat, axes.rotZ);
    }
  }

  // Alambrado perimetral alto
  const pts = ring.slice(0, 4);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    addChainFenceLineZUp(g, a[0], a[1], b[0], b[1], zLevel + 0.08, fenceHeight, wireMat, postMat);
  }

  // Rede antibola superior (quadra escolar CQ 214)
  if (hasOverheadNet) {
    const topNetMat = new THREE.MeshStandardMaterial({
      color: 0x2a3136,
      roughness: 0.9,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    });
    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(axes.lenU, axes.lenV), topNetMat);
    topNet.position.set(axes.cx, axes.cy, zLevel + fenceHeight + 0.05);
    topNet.rotation.z = axes.rotZ;
    g.add(topNet);
  }

  // Refletores nos cantos
  if (hasFloodlights) {
    for (const [x, y] of pts) {
      addFloodlightTowerZUp(g, x, y, zLevel, 8.2, axes.cx, axes.cy);
    }
  }

  return g;
}

export function buildCustomPublicLandmarks(sampleElev, options = {}) {
  const courtLevels = options?.courtLevels || {};
  const group = new THREE.Group();
  group.name = 'marcos_publicos_fieis';
  group.add(buildIgrejaQuadrangular(sampleElev));
  group.add(buildCeiIrmaMariaClara(sampleElev));
  group.add(buildCrasPedreira(sampleElev));
  group.add(buildCentroComunitario(sampleElev));
  group.add(buildEmPedreira(sampleElev));
  group.add(buildEeBethania(sampleElev));
  group.add(buildPsfPedreira(sampleElev));
  group.add(buildIgrejaNsg(sampleElev));
  group.add(buildCampoPedreira(sampleElev, courtLevels[211] ?? null));
  group.add(
    buildCustomSportsCourt(sampleElev, {
      name: 'landmark_quadra_213',
      ring: QUADRA_213_RING,
      zOverride: courtLevels[213] ?? null,
      primaryHex: '#2c5d87',
      borderHex: '#a65138',
      hasBasketball: true,
      hasBleachers: true,
      hasFloodlights: true,
      fenceHeight: 4.5,
    })
  );
  group.add(
    buildCustomSportsCourt(sampleElev, {
      name: 'landmark_quadra_184',
      ring: QUADRA_184_RING,
      zOverride: courtLevels[184] ?? null,
      primaryHex: '#25637a',
      borderHex: '#9c523b',
      hasBasketball: true,
      fenceHeight: 4.0,
    })
  );
  group.add(
    buildCustomSportsCourt(sampleElev, {
      name: 'landmark_quadra_194',
      ring: QUADRA_194_RING,
      zOverride: courtLevels[194] ?? null,
      primaryHex: '#316854',
      borderHex: '#9e5c3e',
      hasBasketball: false,
      fenceHeight: 3.8,
    })
  );
  group.add(
    buildCustomSportsCourt(sampleElev, {
      name: 'landmark_quadra_214',
      ring: QUADRA_214_RING,
      zOverride: courtLevels[214] ?? null,
      primaryHex: '#28567e',
      borderHex: '#3b6d4a',
      hasBasketball: true,
      hasOverheadNet: true,
      fenceHeight: 4.6,
    })
  );
  return group;
}
