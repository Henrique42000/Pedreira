import * as THREE from 'three';
import { buildGeometryFromBuffers } from './geo.js';
import {
  fitPlazaPlane,
  buildPracaLuizLottPlan,
  buildPracaPintassilgoPlan,
} from '/lib/pedreira_landmarks.js';
import { buildCompositeTreeYUp } from './foliage_3d.js';

function makePaverTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#736255';
  ctx.fillRect(0, 0, 256, 256);
  const bw = 32;
  const bh = 16;
  for (let row = 0; row < 16; row++) {
    const off = (row % 2) * (bw * 0.5);
    for (let col = -1; col < 9; col++) {
      const shade = ((row * 19 + col * 37) & 31) - 15;
      ctx.fillStyle = `rgb(${182 + shade},${160 + shade},${143 + shade})`;
      ctx.fillRect(col * bw + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.45, 0.45);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlazaConcreteTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c5b8a3';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 89) % 256;
    const y = (i * 151 + Math.floor(i / 256) * 41) % 256;
    const v = 165 + ((i * 29) % 42);
    ctx.fillStyle = `rgb(${v},${v - 10},${v - 22})`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(92,82,70,0.48)';
  ctx.lineWidth = 3;
  for (let g = 0; g <= 256; g += 64) {
    ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(256, g); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.28, 0.28);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTableCheckerTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cac4ba';
  ctx.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 8; r++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#dbd6cd' : '#6f6962';
      ctx.fillRect(28 + col * 9, 28 + r * 9, 9, 9);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addLocalYUp(parent, obj, lx, ly, lz, rotLocalZ = 0) {
  obj.position.set(lx, ly, lz);
  obj.rotation.set(Math.PI * 0.5, 0, rotLocalZ, 'ZXY');
  parent.add(obj);
}

function buildGroundedPlazaDeck(ring, sampleRoadElev, pavingMat, curbColor = 0x8f8b84) {
  const g = new THREE.Group();
  const plane = fitPlazaPlane(ring, sampleRoadElev, { curbLift: 0.44, maxSlope: 0.14 });
  const contour = ring.map(([x, y]) => new THREE.Vector2(x, y));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const topPos = [];
  const topUv = [];
  const topIdx = [];
  for (const [x, y] of ring) {
    topPos.push(x, y, plane.sample(x, y));
    topUv.push(x - plane.cx, y - plane.cy);
  }
  for (const [ia, ib, ic] of tris) topIdx.push(ia, ib, ic);
  const topMesh = new THREE.Mesh(buildGeometryFromBuffers(topPos, topUv, null, topIdx), pavingMat);
  topMesh.receiveShadow = true;
  g.add(topMesh);

  const curbPos = [];
  const curbIdx = [];
  const lipPos = [];
  const lipIdx = [];
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const za = plane.sample(a[0], a[1]);
    const zb = plane.sample(b[0], b[1]);
    const ba = sampleRoadElev(a[0], a[1]) - 0.55;
    const bb = sampleRoadElev(b[0], b[1]) - 0.55;
    const sb = curbPos.length / 3;
    curbPos.push(a[0], a[1], ba, b[0], b[1], bb, b[0], b[1], zb + 0.04, a[0], a[1], za + 0.04);
    curbIdx.push(sb, sb + 1, sb + 2, sb, sb + 2, sb + 3);

    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const ix = (-dy / len) * 0.24;
    const iy = (dx / len) * 0.24;
    const lb = lipPos.length / 3;
    lipPos.push(
      a[0], a[1], za + 0.04,
      b[0], b[1], zb + 0.04,
      b[0] + ix, b[1] + iy, zb + 0.04,
      a[0] + ix, a[1] + iy, za + 0.04,
    );
    lipIdx.push(lb, lb + 1, lb + 2, lb, lb + 2, lb + 3);
  }
  g.add(new THREE.Mesh(
    buildGeometryFromBuffers(curbPos, null, null, curbIdx),
    new THREE.MeshStandardMaterial({ color: curbColor, roughness: 0.92, side: THREE.DoubleSide }),
  ));
  g.add(new THREE.Mesh(
    buildGeometryFromBuffers(lipPos, null, null, lipIdx),
    new THREE.MeshStandardMaterial({ color: 0xd9d3ca, roughness: 0.86, side: THREE.DoubleSide }),
  ));
  return { group: g, plane };
}

function buildGardenBed(w, d, lx, ly, lz, rotZ, style = 'lush') {
  const g = new THREE.Group();
  const isDry = style === 'dry';
  const curbMat = new THREE.MeshStandardMaterial({ color: isDry ? 0x9b9082 : 0xb5aba0, roughness: 0.9 });
  const soilMat = new THREE.MeshStandardMaterial({ color: isDry ? 0x8d7b58 : 0x4b6b37, roughness: 0.96 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), curbMat);
  base.position.set(0, 0.07, 0);
  base.receiveShadow = true;
  g.add(base);
  const soil = new THREE.Mesh(new THREE.BoxGeometry(w - 0.26, 0.05, d - 0.26), soilMat);
  soil.position.set(0, 0.145, 0);
  soil.receiveShadow = true;
  g.add(soil);

  // Tufos de grama e arbustos baixos para o canteiro não parecer uma caixa lisa
  const grassHex = isDry ? 0x9a8f5a : 0x4f7d3a;
  const grassAltHex = isDry ? 0x7c7447 : 0x3b632d;
  const grassMat = new THREE.MeshStandardMaterial({ color: grassHex, roughness: 0.9 });
  const grassAltMat = new THREE.MeshStandardMaterial({ color: grassAltHex, roughness: 0.92 });
  const cols = Math.max(3, Math.floor((w - 0.6) / 0.85));
  const rows = Math.max(2, Math.floor((d - 0.5) / 0.8));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const seed = (r * 31 + c * 17) % 11;
      const gx = -w * 0.5 + 0.55 + (c + 0.5) * ((w - 1.1) / cols) + ((seed - 5) * 0.05);
      const gz = -d * 0.5 + 0.45 + (r + 0.5) * ((d - 0.9) / rows) + (((seed * 3) % 7 - 3) * 0.05);
      if (isDry) {
        if (seed % 2 === 0) {
          const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22 + (seed % 3) * 0.05, 5), seed % 4 === 0 ? grassMat : grassAltMat);
          tuft.position.set(gx, 0.25, gz);
          g.add(tuft);
        }
      } else {
        if (seed === 0 || seed === 5) {
          const shrub = buildCompositeTreeYUp({
            species: 'arbusto',
            scale: 0.58 + (seed === 0 ? 0.14 : 0),
            tintHex: grassAltHex,
            yaw: seed * 1.1,
            castShadow: false,
          });
          shrub.position.set(gx, 0.18, gz);
          g.add(shrub);
        } else {
          const blade = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28 + (seed % 4) * 0.06, 5), seed % 2 === 0 ? grassMat : grassAltMat);
          blade.position.set(gx, 0.28, gz);
          g.add(blade);
        }
      }
    }
  }
  const holder = new THREE.Group();
  addLocalYUp(holder, g, lx, ly, lz, rotZ);
  return holder;
}

function buildShadeTree(lx, ly, lz, scale = 1.0, flowering = false, umbrella = false) {
  const species = flowering ? 'ipe_roxo' : umbrella ? 'amendoeira' : 'sombra';
  const tintHex = flowering ? 0xa94a3f : umbrella ? 0x526b34 : 0x3b6a31;
  const t = buildCompositeTreeYUp({
    species,
    scale: scale * (umbrella ? 1.08 : 1.0),
    tintHex,
    yaw: (lx * 0.37 + ly * 0.71) % (Math.PI * 2),
    castShadow: true,
  });
  const holder = new THREE.Group();
  addLocalYUp(holder, t, lx, ly, lz, 0);
  return holder;
}

function buildGymEquipment(kind, primaryHex, accentHex, lx, ly, lz, rotZ) {
  const g = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({ color: primaryHex, roughness: 0.42, metalness: 0.45 });
  const accMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.45, metalness: 0.48 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), accMat);
  base.position.set(0, 0.04, 0);
  g.add(base);

  if (kind === 'wheel') {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.65, 10), accMat);
    post.position.set(0, 0.82, 0);
    g.add(post);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 0.09), accMat);
    bar.position.set(0, 1.48, 0);
    g.add(bar);
    for (const sx of [-0.42, 0.42]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.032, 8, 18), mainMat);
      wheel.position.set(sx, 1.48, 0.16);
      g.add(wheel);
    }
  } else if (kind === 'walker') {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.38, 10), accMat);
    post.position.set(0, 0.69, 0);
    g.add(post);
    for (const sx of [-0.26, 0.26]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.25, 8), mainMat);
      arm.position.set(sx, 0.78, 0.14);
      arm.rotation.x = sx < 0 ? 0.18 : -0.18;
      g.add(arm);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.36), mainMat);
      foot.position.set(sx, 0.24, sx < 0 ? 0.26 : -0.02);
      g.add(foot);
    }
  } else if (kind === 'rider') {
    const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.2, 10), accMat);
    frame.position.set(0, 0.56, 0);
    frame.rotation.x = 0.22;
    g.add(frame);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.32), mainMat);
    seat.position.set(0, 0.58, -0.35);
    g.add(seat);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.68, 8), mainMat);
    handle.rotation.z = Math.PI * 0.5;
    handle.position.set(0, 1.08, 0.22);
    g.add(handle);
  } else {
    // ski / alongamento
    for (const sx of [-0.34, 0.34]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 1.28, 8), mainMat);
      rail.position.set(sx, 0.64, 0);
      g.add(rail);
    }
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.72, 8), accMat);
    cross.rotation.z = Math.PI * 0.5;
    cross.position.set(0, 1.22, 0);
    g.add(cross);
    const crossLow = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.72, 8), mainMat);
    crossLow.rotation.z = Math.PI * 0.5;
    crossLow.position.set(0, 0.34, 0);
    g.add(crossLow);
  }
  g.scale.setScalar(1.18);
  const holder = new THREE.Group();
  addLocalYUp(holder, g, lx, ly, lz, rotZ);
  return holder;
}

function buildRedCantileverShelter(plan, lz) {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc84336, roughness: 0.65, metalness: 0.12 });
  const roofTopMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c7, roughness: 0.85, metalness: 0.05 });

  // Pilar central robusto vermelho (idêntico ao abrigo real da Praça Luiz Lott em sv_lott_w.jpg)
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.46, plan.shelter.height - 0.16, 0.44), redMat);
  pillar.position.set(0, (plan.shelter.height - 0.16) * 0.5, 0);
  pillar.castShadow = true;
  g.add(pillar);

  // Laje plana em balanço com testeira vermelha
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(plan.shelter.length, 0.16, plan.shelter.depth), redMat);
  fascia.position.set(0, plan.shelter.height - 0.08, 0.18);
  fascia.castShadow = true;
  g.add(fascia);
  const topSlab = new THREE.Mesh(
    new THREE.BoxGeometry(plan.shelter.length - 0.08, 0.05, plan.shelter.depth - 0.08),
    roofTopMat,
  );
  topSlab.position.set(0, plan.shelter.height + 0.025, 0.18);
  g.add(topSlab);

  const holder = new THREE.Group();
  addLocalYUp(holder, g, plan.shelter.x, plan.shelter.y, lz, plan.shelter.angle);
  return holder;
}

function buildSquareStoolTable(lx, ly, lz, checkerTex) {
  const g = new THREE.Group();
  const concMat = new THREE.MeshStandardMaterial({ color: 0xbcb5aa, roughness: 0.9 });
  const topMat = new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.84 });
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.72, 10), concMat);
  ped.position.set(0, 0.36, 0);
  g.add(ped);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.52, 0.075, 18), [concMat, topMat, concMat]);
  top.position.set(0, 0.75, 0);
  top.castShadow = true;
  g.add(top);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const stool = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.32), concMat);
    stool.position.set(Math.cos(a) * 0.78, 0.22, Math.sin(a) * 0.78);
    g.add(stool);
  }
  const holder = new THREE.Group();
  addLocalYUp(holder, g, lx, ly, lz, 0);
  return holder;
}

function buildParkBench(lx, ly, lz, rotZ, tone = 'wood') {
  const g = new THREE.Group();
  const seatHex = tone === 'terracotta' ? 0xb56555 : tone === 'concrete' ? 0xbdb7ad : 0xd3a76a;
  const legHex = tone === 'wood' ? 0xc2bcb2 : 0xa59f96;
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 0.075, 0.42),
    new THREE.MeshStandardMaterial({ color: seatHex, roughness: 0.82 }),
  );
  seat.position.set(0, 0.45, 0);
  seat.castShadow = true;
  g.add(seat);
  for (const sx of [-0.58, 0.58]) {
    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.42, 0.36),
      new THREE.MeshStandardMaterial({ color: legHex, roughness: 0.9 }),
    );
    leg.position.set(sx, 0.21, 0);
    g.add(leg);
  }
  const holder = new THREE.Group();
  addLocalYUp(holder, g, lx, ly, lz, rotZ);
  return holder;
}

function buildOrangeBin(lx, ly, lz) {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.55, metalness: 0.55 });
  const binMat = new THREE.MeshStandardMaterial({ color: 0xd96127, roughness: 0.52, metalness: 0.22 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 1.05, 8), postMat);
  post.position.set(0, 0.525, 0);
  g.add(post);
  const bin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.28), binMat);
  bin.position.set(0.18, 0.72, 0);
  g.add(bin);
  const holder = new THREE.Group();
  addLocalYUp(holder, g, lx, ly, lz, 0.4);
  return holder;
}

function buildTallLamp(lx, ly, lz, rotZ) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.45, metalness: 0.65 });
  const bulb = new THREE.MeshStandardMaterial({ color: 0xfff7d6, emissive: 0xffd27a, emissiveIntensity: 0.85 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 5.4, 10), metal);
  pole.position.set(0, 2.7, 0);
  g.add(pole);
  for (const dir of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.72, 8), metal);
    arm.position.set(dir * 0.28, 5.42, 0);
    arm.rotation.z = dir * -0.92;
    g.add(arm);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.16), bulb);
    lens.position.set(dir * 0.56, 5.62, 0);
    g.add(lens);
  }
  const holder = new THREE.Group();
  addLocalYUp(holder, g, lx, ly, lz, rotZ);
  return holder;
}

export function buildPracaLuizLott(rawRing, sampleRoadElev) {
  const plan = buildPracaLuizLottPlan(rawRing);
  if (plan.ring.length < 3) return null;
  const root = new THREE.Group();
  root.name = 'praca_luiz_lott_3d';
  const pavingMat = new THREE.MeshStandardMaterial({
    map: makePaverTexture(),
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const checkerTex = makeTableCheckerTex();
  const { group: deck, plane } = buildGroundedPlazaDeck(plan.ring, sampleRoadElev, pavingMat, 0x8f8880);
  root.add(deck);

  for (const gb of plan.gardenBeds) {
    root.add(buildGardenBed(gb.w, gb.d, gb.x, gb.y, plane.sample(gb.x, gb.y), gb.rotZ, gb.style || 'lush'));
  }
  root.add(buildRedCantileverShelter(plan, plane.sample(plan.shelter.x, plan.shelter.y)));
  for (const eq of plan.gym) {
    root.add(buildGymEquipment(eq.kind, 0xe06024, 0x334155, eq.x, eq.y, plane.sample(eq.x, eq.y), eq.rotZ));
  }
  for (const tb of plan.tables) {
    root.add(buildSquareStoolTable(tb.x, tb.y, plane.sample(tb.x, tb.y), checkerTex));
  }
  for (const bn of plan.benches) {
    root.add(buildParkBench(bn.x, bn.y, plane.sample(bn.x, bn.y), bn.rotZ, 'wood'));
  }
  for (const tr of plan.trashBins) {
    root.add(buildOrangeBin(tr.x, tr.y, plane.sample(tr.x, tr.y)));
  }
  for (const tree of plan.trees) {
    root.add(buildShadeTree(tree.x, tree.y, plane.sample(tree.x, tree.y), tree.scale, tree.flowering, Boolean(tree.umbrella)));
  }
  for (const lp of plan.lamps) {
    root.add(buildTallLamp(lp.x, lp.y, plane.sample(lp.x, lp.y), lp.rotZ));
  }
  return root;
}

export function buildPracaPintassilgo(rawRing, sampleRoadElev) {
  const plan = buildPracaPintassilgoPlan(rawRing);
  if (plan.ring.length < 3) return null;
  const root = new THREE.Group();
  root.name = 'praca_pintassilgo_3d';
  const pavingMat = new THREE.MeshStandardMaterial({
    map: makePlazaConcreteTexture(),
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const { group: deck, plane } = buildGroundedPlazaDeck(plan.ring, sampleRoadElev, pavingMat, 0x918a81);
  root.add(deck);

  for (const gb of plan.gardenBeds) {
    root.add(buildGardenBed(gb.w, gb.d, gb.x, gb.y, plane.sample(gb.x, gb.y), gb.rotZ, gb.style || 'dry'));
  }
  for (const eq of plan.gym) {
    root.add(buildGymEquipment(eq.kind, 0xeab308, 0x1e3a8a, eq.x, eq.y, plane.sample(eq.x, eq.y), eq.rotZ));
  }
  for (const bn of plan.benches) {
    root.add(buildParkBench(bn.x, bn.y, plane.sample(bn.x, bn.y), bn.rotZ, bn.tone));
  }
  for (const tr of plan.trashBins) {
    root.add(buildOrangeBin(tr.x, tr.y, plane.sample(tr.x, tr.y)));
  }
  for (const tree of plan.trees) {
    root.add(buildShadeTree(tree.x, tree.y, plane.sample(tree.x, tree.y), tree.scale, tree.flowering, Boolean(tree.umbrella)));
  }
  for (const lp of plan.lamps) {
    root.add(buildTallLamp(lp.x, lp.y, plane.sample(lp.x, lp.y), lp.rotZ));
  }
  return root;
}
