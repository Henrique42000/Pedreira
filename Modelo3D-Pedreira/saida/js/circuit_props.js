import * as THREE from 'three';
import { sampleCircuitAtS, getGridSlots } from '/lib/circuit_pedreira_gp.js';

// ── Texturas procedurais do Circuito Pedreira GP ──────────────────────────────
function makeGantryBannerTex(renderer) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0b101b';
  ctx.fillRect(0, 0, 1024, 256);

  // Checkered left/right edges
  const sq = 32;
  for (let y = 0; y < 256; y += sq) {
    for (let x = 0; x < 128; x += sq) {
      const white = ((x + y) / sq) % 2 === 0;
      ctx.fillStyle = white ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x, y, sq, sq);
      ctx.fillRect(1024 - 128 + x, y, sq, sq);
    }
  }

  // Accent bars
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(128, 0, 768, 16);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(128, 240, 768, 16);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 40px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CIRCUITO DAS ESCOLAS', 512, 106);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 14.5px "JetBrains Mono", monospace';
  ctx.fillText('PÁSSARO VERDE · TV. P. VERDE · LUIZ LOTT · JURITI · 877M', 512, 178);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 4;
  return tex;
}

function makeCheckeredLineTex(renderer) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      ctx.fillStyle = ((x + y) / sq) % 2 === 0 ? '#f8fafc' : '#111827';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 4;
  return tex;
}

function makeChevronTex(renderer, dir = 'right') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 256, 128);
  ctx.save();
  if (dir === 'left') {
    ctx.translate(256, 0);
    ctx.scale(-1, 1);
  }
  ctx.fillStyle = '#f59e0b';
  for (let i = 0; i < 3; i++) {
    const ox = 22 + i * 74;
    ctx.beginPath();
    ctx.moveTo(ox, 16);
    ctx.lineTo(ox + 42, 64);
    ctx.lineTo(ox, 112);
    ctx.lineTo(ox + 26, 112);
    ctx.lineTo(ox + 68, 64);
    ctx.lineTo(ox + 26, 16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 122);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 4;
  return tex;
}

function makeDistanceBoardTex(label, renderer) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 128, 22);
  ctx.fillRect(0, 106, 128, 22);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 58px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 4;
  return tex;
}

function makeFlagTex(colorA, colorB, isCheckered = false) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (isCheckered) {
    const sq = 16;
    for (let y = 0; y < 64; y += sq) {
      for (let x = 0; x < 128; x += sq) {
        ctx.fillStyle = ((x + y) / sq) % 2 === 0 ? '#f8fafc' : '#0f172a';
        ctx.fillRect(x, y, sq, sq);
      }
    }
  } else {
    ctx.fillStyle = colorA;
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = colorB;
    ctx.fillRect(0, 22, 128, 20);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSponsorBannerTex(text, bg, fg, renderer) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 88);
  ctx.fillStyle = fg;
  ctx.font = 'bold 38px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 4;
  return tex;
}

function makeSchoolSignTex(title, subtitle, renderer) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(0, 0, 512, 18);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 142, 512, 18);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 32px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 66);
  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.fillText(subtitle, 256, 112);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 4;
  return tex;
}

/**
 * Populates the ~877 m Circuito das Escolas · Pedreira GP with grounded trackside realism:
 * start/finish gantry with live countdown lights, checkered line, grid boxes,
 * red/white corner rumble curbs, tire stacks, cones, chevron boards, braking markers,
 * school sector boards, covered grandstand with animated spectators, pit tent, waving flags,
 * string lights, corner skidmarks, and lush roadside shrubs.
 */
export function buildCircuitScenery({ scene, renderer, circuit, sampleWorldY, isOnAsphaltWorld }) {
  const group = new THREE.Group();
  group.name = 'pedreira_gp_scenery';

  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.78 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.65 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a34, roughness: 0.85, metalness: 0.04 });
  const tentMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78, side: THREE.DoubleSide });
  const roofMetalMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.5 });
  const zebraRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.72, metalness: 0.05 });
  const zebraWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78, metalness: 0.04 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.94, metalness: 0.04 });
  const tireBandRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.82 });
  const tireBandWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.84 });
  const coneOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  const coneWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, emissive: 0xfff7ed, emissiveIntensity: 0.12 });
  const curbZones = []; // { x, z, r } for suspension rumble detection

  const groundAt = (x, z) => {
    const base = sampleWorldY(x, z);
    const asph = isOnAsphaltWorld?.(x, z) ? 0.28 : 0.04;
    return base + asph;
  };
  const terrainAt = (x, z) => sampleWorldY(x, z);

  // ── 1. Pórtico de Largada / Chegada + Luzes de Contagem (s = 0, Rua Haiti) ─
  const startPt = sampleCircuitAtS(circuit, 0);
  const startY = groundAt(startPt.x, startPt.z);
  const gantry = new THREE.Group();
  gantry.position.set(startPt.x, startY, startPt.z);
  gantry.rotation.y = startPt.heading;

  const spanHalf = 4.35;
  const gantryH = 5.25;
  for (const sx of [-spanHalf, spanHalf]) {
    // Base concrete plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.55, 0.62), zebraWhiteMat);
    plinth.position.set(sx, 0.27, 0);
    gantry.add(plinth);
    // Double vertical truss posts
    for (const pz of [-0.18, 0.18]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, gantryH, 8), metalMat);
      post.position.set(sx, gantryH * 0.5, pz);
      gantry.add(post);
    }
    // Diagonal bracing
    for (let y = 0.8; y < gantryH - 0.5; y += 0.9) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.42), metalMat);
      br.position.set(sx, y, 0);
      br.rotation.x = y % 1.8 < 0.9 ? 0.72 : -0.72;
      gantry.add(br);
    }
  }

  // Overhead horizontal truss beam
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(spanHalf * 2 + 0.5, 0.24, 0.52), darkIronMat);
  topBeam.position.set(0, gantryH, 0);
  gantry.add(topBeam);

  // Double-sided banner
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: makeGantryBannerTex(renderer),
    roughness: 0.48,
    metalness: 0.12,
  });
  const banner = new THREE.Mesh(new THREE.BoxGeometry(spanHalf * 2 - 0.4, 1.38, 0.18), bannerMat);
  banner.position.set(0, gantryH - 0.45, 0);
  gantry.add(banner);

  // 4 Start/Countdown signal lamps mounted under banner
  const startLightMats = [];
  const lightBox = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.46, 0.26), darkIronMat);
  lightBox.position.set(0, gantryH - 1.38, 0.04);
  gantry.add(lightBox);
  for (let i = 0; i < 4; i++) {
    const lm = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      emissive: 0xef4444,
      emissiveIntensity: 0.08,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), lm);
    bulb.position.set(-0.96 + i * 0.64, gantryH - 1.38, 0.17);
    gantry.add(bulb);
    const bulbBack = bulb.clone();
    bulbBack.position.z = -0.11;
    gantry.add(bulbBack);
    startLightMats.push(lm);
  }
  group.add(gantry);

  // ── 2. Faixa Quadriculada + Caixas de Grid no Asfalto ───────────────────────
  const finishLine = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 1.65),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeCheckeredLineTex(renderer),
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  finishLine.rotation.x = -Math.PI / 2;
  finishLine.rotation.z = startPt.heading;
  finishLine.position.set(startPt.x, startY + 0.075, startPt.z);
  group.add(finishLine);

  const gridSlots = getGridSlots(circuit, 4);
  const gridLineMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const gs of gridSlots) {
    const gy = groundAt(gs.x, gs.z) + 0.055;
    const boxGrp = new THREE.Group();
    boxGrp.position.set(gs.x, gy, gs.z);
    boxGrp.rotation.y = gs.heading;
    const frontBar = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.14), gridLineMat);
    frontBar.rotation.x = -Math.PI / 2;
    frontBar.position.z = -1.2;
    boxGrp.add(frontBar);
    for (const sx of [-0.82, 0.82]) {
      const sideBar = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.72), gridLineMat);
      sideBar.rotation.x = -Math.PI / 2;
      sideBar.position.set(sx, 0, -0.88);
      boxGrp.add(sideBar);
    }
    group.add(boxGrp);
  }

  // ── 3. Arquibancada Modular Coberta + Espectadores (próximo à largada) ─────
  const spectatorPivots = [];
  const standPt = sampleCircuitAtS(circuit, -14);
  const standX = standPt.x + standPt.nx * 7.4;
  const standZ = standPt.z + standPt.nz * 7.4;
  const standY = terrainAt(standX, standZ);
  const stand = new THREE.Group();
  stand.position.set(standX, standY, standZ);
  stand.rotation.y = standPt.heading + Math.PI / 2;

  const standLen = 14.5;
  const tiers = 3;
  for (let t = 0; t < tiers; t++) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(standLen, 0.16, 0.92), woodMat);
    bench.position.set(0, 0.55 + t * 0.62, 0.8 + t * 0.95);
    stand.add(bench);
    const riser = new THREE.Mesh(new THREE.BoxGeometry(standLen, 0.55 + t * 0.62, 0.12), darkIronMat);
    riser.position.set(0, (0.55 + t * 0.62) * 0.5, 0.36 + t * 0.95);
    stand.add(riser);
  }
  // Roof canopy + pillars
  for (const px of [-standLen * 0.46, 0, standLen * 0.46]) {
    const backPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.9, 8), metalMat);
    backPost.position.set(px, 1.95, 3.4);
    stand.add(backPost);
    const frontPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.2, 8), metalMat);
    frontPost.position.set(px, 1.6, 0.28);
    stand.add(frontPost);
  }
  const standRoof = new THREE.Mesh(new THREE.BoxGeometry(standLen + 0.8, 0.14, 3.9), roofMetalMat);
  standRoof.position.set(0, 3.72, 1.85);
  standRoof.rotation.x = 0.18;
  stand.add(standRoof);

  const standBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(standLen - 0.6, 0.72),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeSponsorBannerTex('ITABIRA · BAIRRO PEDREIRA', '#0f172a', '#f59e0b', renderer),
      roughness: 0.55,
    })
  );
  standBanner.position.set(0, 3.28, -0.02);
  standBanner.rotation.y = Math.PI;
  stand.add(standBanner);

  // Crowd figures
  const crowdColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xf8fafc, 0xa855f7, 0xec4899];
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc68652, roughness: 0.78 });
  for (let i = 0; i < 20; i++) {
    const tier = i % tiers;
    const xPos = -standLen * 0.44 + ((i * 2.13) % (standLen * 0.88));
    const fan = new THREE.Group();
    fan.position.set(xPos, 0.63 + tier * 0.62, 0.8 + tier * 0.95);
    const shirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.52, 0.22),
      new THREE.MeshStandardMaterial({ color: crowdColors[i % crowdColors.length], roughness: 0.76 })
    );
    shirt.position.y = 0.42;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), skinMat);
    head.position.y = 0.82;
    fan.add(shirt, head);
    fan.userData.phase = i * 0.9;
    fan.userData.baseY = fan.position.y;
    stand.add(fan);
    spectatorPivots.push(fan);
  }
  group.add(stand);

  // ── 4. Tenda de Box / Apoio (no paddock aberto à direita, após o pórtico) ───
  const pitPt = sampleCircuitAtS(circuit, 6);
  const pitX = pitPt.x + pitPt.nx * 7.2;
  const pitZ = pitPt.z + pitPt.nz * 7.2;
  const pitY = terrainAt(pitX, pitZ);
  const pit = new THREE.Group();
  pit.position.set(pitX, pitY, pitZ);
  pit.rotation.y = pitPt.heading;
  for (const px of [-2.2, 2.2]) {
    for (const pz of [-2.2, 2.2]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), metalMat);
      leg.position.set(px, 1.25, pz);
      pit.add(leg);
    }
  }
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.15, 4), tentMat);
  canopy.rotation.y = Math.PI / 4;
  canopy.position.set(0, 3.02, 0);
  pit.add(canopy);
  // Tool chest & spare tires
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.52), zebraRedMat);
  chest.position.set(-0.9, 0.43, -0.8);
  pit.add(chest);
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.09, 8, 14), tireMat);
    t.rotation.x = Math.PI / 2;
    t.position.set(1.1, 0.1 + i * 0.19, 0.4);
    pit.add(t);
  }
  group.add(pit);

  // ── 5. Zebras (Rumble Curbs), Barreiras de Pneus, Cones, Placas e Bandeiras ─
  const zebraGeo = new THREE.BoxGeometry(0.68, 0.14, 1.38);
  const zebraMatricesRed = [];
  const zebraMatricesWhite = [];
  const conePositions = [];
  const bushPositions = [];
  const skidMatrices = [];
  const dummy = new THREE.Object3D();

  const chevronRightTex = makeChevronTex(renderer, 'right');
  const chevronLeftTex = makeChevronTex(renderer, 'left');
  const chevronRightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: chevronRightTex,
    roughness: 0.42,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.12,
  });
  const chevronLeftMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: chevronLeftTex,
    roughness: 0.42,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.12,
  });
  const board50Mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: makeDistanceBoardTex('50', renderer), roughness: 0.45 });
  const board25Mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: makeDistanceBoardTex('25', renderer), roughness: 0.45 });

  const flagMeshes = [];
  const flagTexes = [
    makeFlagTex('#dc2626', '#f8fafc', true),
    makeFlagTex('#dc2626', '#f59e0b', false),
    makeFlagTex('#1d4ed8', '#f8fafc', false),
  ];

  const bulbGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff7ed,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.18,
    roughness: 0.25,
  });

  const tireStackGeo = new THREE.TorusGeometry(0.32, 0.13, 8, 12);
  tireStackGeo.rotateX(Math.PI / 2);

  let lastChevronS = -40;
  let lastTireS = -20;
  let lastFlagS = -25;
  let lastLightS = -35;
  let prevHighCurv = false;

  for (let i = 0; i < circuit.samples.length; i++) {
    const sp = circuit.samples[i];
    const absC = Math.abs(sp.curvature);
    const highCorner = absC > 0.022;
    const verySharp = absC > 0.048;

    // Entering a major corner -> place 50 m and 25 m braking boards on the outside
    if (highCorner && !prevHighCurv) {
      const signOut = sp.curvature >= 0 ? 1 : -1;
      for (const [distBack, mat] of [[28, board50Mat], [14, board25Mat]]) {
        const bp = sampleCircuitAtS(circuit, sp.s - distBack);
        const bx = bp.x + bp.nx * signOut * (circuit.halfWidth + 1.45);
        const bz = bp.z + bp.nz * signOut * (circuit.halfWidth + 1.45);
        const by = terrainAt(bx, bz);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6), metalMat);
        pole.position.set(bx, by + 0.75, bz);
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.06), mat);
        plate.position.set(bx, by + 1.48, bz);
        plate.rotation.y = bp.heading;
        group.add(pole, plate);
      }
    }
    prevHighCurv = highCorner;

    // Rumble curbs (zebras) conforming smoothly to road grade — skip roundabout/open intersection center
    const inIntersection = sp.streetName === 'Rotatória Juriti' || sp.s < 16 || sp.s > circuit.totalLength - 18;
    if (highCorner && !inIntersection) {
      const insideSide = sp.curvature > 0 ? -1 : 1;
      const sides = verySharp ? [insideSide, -insideSide] : [insideSide];
      for (const side of sides) {
        const zx = sp.x + sp.nx * side * (circuit.halfWidth - 0.15);
        const zz = sp.z + sp.nz * side * (circuit.halfWidth - 0.15);
        const zy = groundAt(zx, zz) + 0.02;
        dummy.position.set(zx, zy, zz);
        dummy.rotation.set(0, sp.heading, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        if (i % 2 === 0) zebraMatricesRed.push(dummy.matrix.clone());
        else zebraMatricesWhite.push(dummy.matrix.clone());
        curbZones.push({ x: zx, z: zz, r: 0.95 });
      }

      // Faint apex rubber marks
      if (i % 2 === 0) {
        const rx = sp.x + sp.nx * insideSide * 1.4;
        const rz = sp.z + sp.nz * insideSide * 1.4;
        dummy.position.set(rx, groundAt(rx, rz) + 0.035, rz);
        dummy.rotation.set(0, sp.heading, 0);
        dummy.scale.set(1, 1, 1.8);
        dummy.updateMatrix();
        skidMatrices.push(dummy.matrix.clone());
      }
    }

    // Traffic cones delineating edges around corners & straight gates
    if (i % 6 === 0 || (highCorner && i % 3 === 0)) {
      const side = highCorner ? (sp.curvature > 0 ? 1 : -1) : i % 12 === 0 ? 1 : -1;
      const cx = sp.x + sp.nx * side * (circuit.halfWidth + 0.45);
      const cz = sp.z + sp.nz * side * (circuit.halfWidth + 0.45);
      conePositions.push([cx, groundAt(cx, cz), cz]);
    }

    // Tire barriers on outside of sharp corners
    if (verySharp && sp.s - lastTireS > 4.2) {
      lastTireS = sp.s;
      const outSide = sp.curvature >= 0 ? 1 : -1;
      const tx = sp.x + sp.nx * outSide * (circuit.halfWidth + 1.25);
      const tz = sp.z + sp.nz * outSide * (circuit.halfWidth + 1.25);
      const ty = terrainAt(tx, tz);
      for (let h = 0; h < 2; h++) {
        const tMesh = new THREE.Mesh(
          tireStackGeo,
          h === 1 ? (i % 2 === 0 ? tireBandRedMat : tireBandWhiteMat) : tireMat
        );
        tMesh.position.set(tx, ty + 0.13 + h * 0.25, tz);
        group.add(tMesh);
      }
    }

    // Chevron corner indicator boards facing oncoming traffic (curvature > 0 = LEFT <<<, < 0 = RIGHT >>>)
    if (absC > 0.036 && sp.s - lastChevronS > 10.5) {
      lastChevronS = sp.s;
      const turnsLeft = sp.curvature > 0;
      const outSide = turnsLeft ? 1 : -1;
      const cx = sp.x + sp.nx * outSide * (circuit.halfWidth + 1.55);
      const cz = sp.z + sp.nz * outSide * (circuit.halfWidth + 1.55);
      const cy = terrainAt(cx, cz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.45, 6), metalMat);
      pole.position.set(cx, cy + 0.72, cz);
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(1.55, 0.68, 0.07),
        turnsLeft ? chevronLeftMat : chevronRightMat
      );
      sign.position.set(cx, cy + 1.32, cz);
      // Local +Z faces backward toward oncoming traffic (opposite travel direction)
      sign.rotation.y = sp.heading + (turnsLeft ? -0.22 : 0.22);
      group.add(pole, sign);
    }

    // Waving racing flags every ~48 m along straight & corners
    if (sp.s - lastFlagS > 48) {
      lastFlagS = sp.s;
      const side = Math.floor(sp.s / 48) % 2 === 0 ? 1 : -1;
      const fx = sp.x + sp.nx * side * (circuit.halfWidth + 1.9);
      const fz = sp.z + sp.nz * side * (circuit.halfWidth + 1.9);
      const fy = terrainAt(fx, fz);
      const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 4.4, 8), metalMat);
      fPole.position.set(fx, fy + 2.2, fz);
      const fGeo = new THREE.PlaneGeometry(1.55, 0.82, 6, 1);
      fGeo.translate(0.775, 0, 0);
      const fMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: flagTexes[Math.floor(sp.s / 48) % flagTexes.length],
        roughness: 0.75,
        side: THREE.DoubleSide,
      });
      const fMesh = new THREE.Mesh(fGeo, fMat);
      fMesh.position.set(fx, fy + 3.92, fz);
      fMesh.rotation.y = sp.heading + Math.PI * 0.35;
      fMesh.userData.phase = sp.s * 0.1;
      group.add(fPole, fMesh);
      flagMeshes.push(fMesh);
    }

    // Warm festoon string lights overhead in key stretches (glows in Sunset/Night!)
    if (sp.s - lastLightS > 56 && sp.s > 25 && sp.s < circuit.totalLength - 30) {
      lastLightS = sp.s;
      const lx = sp.x - sp.nx * 4.4;
      const lz = sp.z - sp.nz * 4.4;
      const rx = sp.x + sp.nx * 4.4;
      const rz = sp.z + sp.nz * 4.4;
      const ly = terrainAt(lx, lz);
      const ry = terrainAt(rx, rz);
      for (const [px, py, pz] of [[lx, ly, lz], [rx, ry, rz]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 4.8, 6), darkIronMat);
        post.position.set(px, py + 2.4, pz);
        group.add(post);
      }
      const wirePts = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const wx = lx + (rx - lx) * t;
        const wz = lz + (rz - lz) * t;
        const sag = Math.sin(t * Math.PI) * 0.55;
        const wy = ly + (ry - ly) * t + 4.75 - sag;
        wirePts.push(new THREE.Vector3(wx, wy, wz));
        if (k > 0 && k < 8) {
          const bulb = new THREE.Mesh(bulbGeo, bulbMat);
          bulb.position.set(wx, wy - 0.12, wz);
          group.add(bulb);
        }
      }
      const wire = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(wirePts),
        new THREE.LineBasicMaterial({ color: 0x1e293b })
      );
      group.add(wire);
    }

    // Trackside green planter bushes to enrich roadside silhouettes
    const inPaddock = sp.s < 18 || sp.s > circuit.totalLength - 30;
    if (i % 7 === 0) {
      for (const side of [-1, 1]) {
        if (inPaddock && side === 1) continue;
        const bx = sp.x + sp.nx * side * (circuit.halfWidth + 2.55 + (i % 3) * 0.35);
        const bz = sp.z + sp.nz * side * (circuit.halfWidth + 2.55 + (i % 3) * 0.35);
        if (!isOnAsphaltWorld?.(bx, bz)) {
          bushPositions.push([bx, terrainAt(bx, bz), bz, 0.65 + ((i * 37) % 10) * 0.06]);
        }
      }
    }
  }

  // Batch red/white curbs via InstancedMesh
  if (zebraMatricesRed.length) {
    const imR = new THREE.InstancedMesh(zebraGeo, zebraRedMat, zebraMatricesRed.length);
    zebraMatricesRed.forEach((m, idx) => imR.setMatrixAt(idx, m));
    imR.instanceMatrix.needsUpdate = true;
    imR.computeBoundingSphere();
    group.add(imR);
  }
  if (zebraMatricesWhite.length) {
    const imW = new THREE.InstancedMesh(zebraGeo, zebraWhiteMat, zebraMatricesWhite.length);
    zebraMatricesWhite.forEach((m, idx) => imW.setMatrixAt(idx, m));
    imW.instanceMatrix.needsUpdate = true;
    imW.computeBoundingSphere();
    group.add(imW);
  }

  // Batch reflective cones via InstancedMesh
  if (conePositions.length) {
    const coneBodyGeo = new THREE.ConeGeometry(0.16, 0.56, 10);
    const coneBaseGeo = new THREE.BoxGeometry(0.38, 0.05, 0.38);
    const coneBandGeo = new THREE.CylinderGeometry(0.085, 0.115, 0.12, 10);
    const imBody = new THREE.InstancedMesh(coneBodyGeo, coneOrangeMat, conePositions.length);
    const imBase = new THREE.InstancedMesh(coneBaseGeo, tireMat, conePositions.length);
    const imBand = new THREE.InstancedMesh(coneBandGeo, coneWhiteMat, conePositions.length);
    conePositions.forEach(([x, y, z], idx) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(x, y + 0.025, z);
      dummy.updateMatrix();
      imBase.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(x, y + 0.30, z);
      dummy.updateMatrix();
      imBody.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(x, y + 0.34, z);
      dummy.updateMatrix();
      imBand.setMatrixAt(idx, dummy.matrix);
    });
    imBody.instanceMatrix.needsUpdate = true;
    imBase.instanceMatrix.needsUpdate = true;
    imBand.instanceMatrix.needsUpdate = true;
    imBody.computeBoundingSphere();
    imBase.computeBoundingSphere();
    imBand.computeBoundingSphere();
    group.add(imBase, imBody, imBand);
  }

  // Batch apex skid marks
  if (skidMatrices.length) {
    const skidGeo = new THREE.PlaneGeometry(1.15, 1.8);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0b0d12,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const imSkid = new THREE.InstancedMesh(skidGeo, skidMat, skidMatrices.length);
    skidMatrices.forEach((m, idx) => imSkid.setMatrixAt(idx, m));
    imSkid.instanceMatrix.needsUpdate = true;
    imSkid.computeBoundingSphere();
    group.add(imSkid);
  }

  // Batch roadside greenery bushes
  if (bushPositions.length) {
    const bushGeo = new THREE.DodecahedronGeometry(0.55, 1);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.02 });
    const imBush = new THREE.InstancedMesh(bushGeo, bushMat, bushPositions.length);
    const tint = new THREE.Color();
    bushPositions.forEach(([x, y, z, s], idx) => {
      dummy.position.set(x, y + 0.28 * s, z);
      dummy.rotation.set(0, idx * 1.1, 0);
      dummy.scale.set(s * 1.18, s * 0.82, s * 1.05);
      dummy.updateMatrix();
      imBush.setMatrixAt(idx, dummy.matrix);
      tint.setHSL(0.28 + ((idx * 17) % 10) * 0.008, 0.44, 0.26 + ((idx * 23) % 10) * 0.012);
      imBush.setColorAt(idx, tint);
    });
    imBush.instanceMatrix.needsUpdate = true;
    if (imBush.instanceColor) imBush.instanceColor.needsUpdate = true;
    imBush.computeBoundingSphere();
    group.add(imBush);
  }

  // Placas de setor das escolas ao longo do circuito
  if (Array.isArray(circuit.schoolMarkers)) {
    for (const sc of circuit.schoolMarkers) {
      if (!Number.isFinite(sc.s)) continue;
      const sp = sampleCircuitAtS(circuit, sc.s);
      // Coloca a placa no lado da pista voltado para a escola
      const toSchoolDot = (sc.x - sp.x) * sp.nx + (sc.z - sp.z) * sp.nz;
      const side = toSchoolDot >= 0 ? 1 : -1;
      const sx = sp.x + sp.nx * side * (circuit.halfWidth + 2.15);
      const sz = sp.z + sp.nz * side * (circuit.halfWidth + 2.15);
      const sy = terrainAt(sx, sz);

      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.75, 8), metalMat);
      postL.position.set(sx - sp.tx * 0.95, sy + 1.375, sz - sp.tz * 0.95);
      const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.75, 8), metalMat);
      postR.position.set(sx + sp.tx * 0.95, sy + 1.375, sz + sp.tz * 0.95);

      const signMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: makeSchoolSignTex(sc.shortName.toUpperCase(), sc.street.toUpperCase(), renderer),
        roughness: 0.44,
        metalness: 0.08,
      });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.84, 0.08), signMat);
      panel.position.set(sx, sy + 2.48, sz);
      panel.rotation.y = sp.heading + (side > 0 ? -0.22 : 0.22);
      group.add(postL, postR, panel);
    }
  }

  scene.add(group);

  return {
    group,
    isOnCurb(x, z) {
      for (let i = 0; i < curbZones.length; i++) {
        const cz = curbZones[i];
        const dx = x - cz.x;
        const dz = z - cz.z;
        if (dx * dx + dz * dz < cz.r * cz.r) return true;
      }
      return false;
    },
    update(timeSec, racePhase, countdownRemaining, nightGlow = 0) {
      // Animate waving flags
      for (const fm of flagMeshes) {
        const pos = fm.geometry.attributes.position;
        const ph = fm.userData.phase;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          pos.setZ(i, Math.sin(timeSec * 5.2 + x * 2.6 + ph) * 0.14 * (x / 1.55));
        }
        pos.needsUpdate = true;
      }

      // Gentle crowd excitement bounce
      for (const sp of spectatorPivots) {
        sp.position.y = sp.userData.baseY + Math.abs(Math.sin(timeSec * 2.8 + sp.userData.phase)) * 0.12;
      }

      // Live gantry start lights
      for (let i = 0; i < startLightMats.length; i++) {
        const m = startLightMats[i];
        if (racePhase === 'countdown') {
          if (countdownRemaining <= 0.15) {
            m.emissive.setHex(0x22c55e);
            m.emissiveIntensity = 2.8;
          } else {
            const litCount = Math.min(4, Math.max(0, Math.ceil(3.2 - countdownRemaining)));
            m.emissive.setHex(0xef4444);
            m.emissiveIntensity = i < litCount ? 2.6 : 0.12;
          }
        } else if (racePhase === 'racing') {
          m.emissive.setHex(0x22c55e);
          m.emissiveIntensity = 1.1;
        } else {
          m.emissive.setHex(0x38bdf8);
          m.emissiveIntensity = 0.25 + nightGlow * 0.4;
        }
      }

      // String light glow for Sunset / Night
      bulbMat.emissiveIntensity = 0.18 + nightGlow * 2.2;
    },
  };
}
