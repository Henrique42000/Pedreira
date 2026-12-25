import * as THREE from 'three';

// ── Texturas procedurais PBR do Kart de Competição (zero 404, SRGB + anisotropia) ─
function makeCarbonFloorTexture(renderer) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#12161c';
  ctx.fillRect(0, 0, 128, 128);
  const step = 8;
  for (let y = 0; y < 128; y += step) {
    for (let x = 0; x < 128; x += step) {
      const alt = ((x + y) / step) % 2 === 0;
      ctx.fillStyle = alt ? '#232a35' : '#0f1318';
      ctx.fillRect(x, y, step - 1, step - 1);
      ctx.fillStyle = alt ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.02)';
      ctx.fillRect(x, y, step - 1, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 4;
  return tex;
}

function makeTireSlickTexture(renderer) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#17191f';
  ctx.fillRect(0, 0, 256, 256);
  // Crown scuff & subtle warm rubber sheen bands across tread width
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, '#101216');
  grad.addColorStop(0.18, '#23262e');
  grad.addColorStop(0.5, '#1b1e25');
  grad.addColorStop(0.82, '#23262e');
  grad.addColorStop(1.0, '#101216');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  // Micro-abrasion lines for rolling motion cues
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < 256; y += 8) {
    ctx.fillRect(28, y, 200, 1);
  }
  // Subtle racing slick wear indicators
  ctx.fillStyle = '#090a0d';
  for (const x of [76, 128, 180]) {
    for (let y = 16; y < 256; y += 48) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // White sidewall compound stripes
  ctx.fillStyle = 'rgba(226,232,240,0.42)';
  ctx.fillRect(10, 0, 6, 256);
  ctx.fillRect(240, 0, 6, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 4;
  return tex;
}

function makeRadiatorFinTexture(renderer) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? '#94a3b8' : '#1e293b';
    ctx.fillRect(0, y, 128, 2);
  }
  ctx.fillStyle = 'rgba(15,23,42,0.55)';
  for (let x = 16; x < 128; x += 24) {
    ctx.fillRect(x, 0, 3, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 4;
  return tex;
}

function makeNumberPlateTexture(number, bgHex, accentHex, renderer) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal FIA-style racing slash
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(0, 24);
  ctx.lineTo(106, 0);
  ctx.lineTo(256, 160);
  ctx.lineTo(256, 256);
  ctx.lineTo(176, 256);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(40, 46, 176, 164, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 114px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), 128, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 4;
  return tex;
}

function makeContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 16, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.58, 'rgba(0,0,0,0.34)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Rounded competition kart slick tire profile via LatheGeometry (crowned tread + curved sidewalls).
 */
function buildRoundedTireGeometry(outerRadius, width, rimRadius, radialSegs = 28) {
  const hw = width * 0.5;
  const crown = outerRadius;
  const shoulder = outerRadius * 0.945;
  const sideBulge = hw * 1.06;
  const bead = rimRadius * 1.02;

  const profile = [
    new THREE.Vector2(bead, -hw * 0.88),
    new THREE.Vector2(rimRadius + (shoulder - rimRadius) * 0.45, -sideBulge),
    new THREE.Vector2(shoulder, -hw * 0.92),
    new THREE.Vector2(crown * 0.985, -hw * 0.62),
    new THREE.Vector2(crown, -hw * 0.28),
    new THREE.Vector2(crown, hw * 0.28),
    new THREE.Vector2(crown * 0.985, hw * 0.62),
    new THREE.Vector2(shoulder, hw * 0.92),
    new THREE.Vector2(rimRadius + (shoulder - rimRadius) * 0.45, sideBulge),
    new THREE.Vector2(bead, hw * 0.88),
  ];

  const geo = new THREE.LatheGeometry(profile, radialSegs);
  geo.rotateZ(Math.PI / 2); // Align axle along X axis
  geo.computeVertexNormals();
  return geo;
}

/**
 * Live telemetry LCD canvas controller mounted directly on the steering wheel (MyChron-style).
 */
function createLiveDashController(renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 4;

  let lastKmh = -999;
  let lastGear = '';
  let lastRpmStep = -1;

  function draw(kmh = 0, gear = 1, rpm = 0.2) {
    const k = Math.max(0, Math.round(kmh));
    const g = String(gear);
    const rpmStep = Math.round(Math.max(0, Math.min(1, rpm)) * 10);
    if (k === lastKmh && g === lastGear && rpmStep === lastRpmStep) return;
    lastKmh = k;
    lastGear = g;
    lastRpmStep = rpmStep;

    ctx.fillStyle = '#070b11';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 250, 122);

    // 10-LED RPM shift bar
    for (let i = 0; i < 10; i++) {
      const lit = i < rpmStep;
      const col = i < 4 ? '#22c55e' : i < 7 ? '#eab308' : i < 9 ? '#ef4444' : '#38bdf8';
      ctx.fillStyle = lit ? col : '#16202e';
      ctx.fillRect(14 + i * 23, 14, 18, 16);
    }

    // Digital speed
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 58px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(k), 160, 74);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('KM/H', 168, 58);

    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 14px "JetBrains Mono", monospace';
    ctx.fillText('PEDREIRA', 168, 92);

    // Gear box on right
    ctx.fillStyle = '#111827';
    ctx.fillRect(16, 44, 52, 62);
    ctx.strokeStyle = rpmStep >= 9 ? '#ef4444' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 44, 52, 62);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 38px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(g, 42, 77);

    // Thin RPM progress bar along bottom
    ctx.fillStyle = '#16202e';
    ctx.fillRect(14, 110, 228, 7);
    ctx.fillStyle = rpmStep >= 8 ? '#ef4444' : '#38bdf8';
    ctx.fillRect(14, 110, 228 * (rpmStep / 10), 7);

    tex.needsUpdate = true;
  }

  draw(0, 1, 0.16);
  return { texture: tex, update: draw };
}

let sharedCarbonTex = null;
let sharedTireTex = null;
let sharedRadTex = null;
let sharedShadowTex = null;
let sharedFrontTireGeo = null;
let sharedRearTireGeo = null;

function ensureSharedResources(renderer) {
  if (!sharedCarbonTex) sharedCarbonTex = makeCarbonFloorTexture(renderer);
  if (!sharedTireTex) sharedTireTex = makeTireSlickTexture(renderer);
  if (!sharedRadTex) sharedRadTex = makeRadiatorFinTexture(renderer);
  if (!sharedShadowTex) sharedShadowTex = makeContactShadowTexture();
  if (!sharedFrontTireGeo) sharedFrontTireGeo = buildRoundedTireGeometry(0.22, 0.175, 0.118, 28);
  if (!sharedRearTireGeo) sharedRearTireGeo = buildRoundedTireGeometry(0.258, 0.275, 0.132, 30);
}

export const KART_LIVERIES = [
  {
    id: 'player',
    name: 'Você (#07)',
    number: '07',
    bodyColor: 0xdc2626,
    bodyHex: '#dc2626',
    accentColor: 0xf8fafc,
    accentHex: '#f8fafc',
    suitColor: 0x991b1b,
    helmetColor: 0xf8fafc,
    visorColor: 0x0f172a,
    caliperColor: 0xef4444,
    frameColor: 0x1f2937,
    isPlayer: true,
  },
  {
    id: 'ai_1',
    name: 'Léo · Itabira (#12)',
    number: '12',
    bodyColor: 0x1d4ed8,
    bodyHex: '#1d4ed8',
    accentColor: 0xf59e0b,
    accentHex: '#f59e0b',
    suitColor: 0x1e3a8a,
    helmetColor: 0xf59e0b,
    visorColor: 0x0c4a6e,
    caliperColor: 0xf59e0b,
    frameColor: 0x1f2937,
    isPlayer: false,
  },
  {
    id: 'ai_2',
    name: 'Bianca · Serra (#24)',
    number: '24',
    bodyColor: 0x059669,
    bodyHex: '#059669',
    accentColor: 0xe2e8f0,
    accentHex: '#e2e8f0',
    suitColor: 0x065f46,
    helmetColor: 0x0f172a,
    visorColor: 0x10b981,
    caliperColor: 0x10b981,
    frameColor: 0x111827,
    isPlayer: false,
  },
  {
    id: 'ai_3',
    name: 'Thiago · Minas (#88)',
    number: '88',
    bodyColor: 0xea580c,
    bodyHex: '#ea580c',
    accentColor: 0x0f172a,
    accentHex: '#0f172a',
    suitColor: 0x1e293b,
    helmetColor: 0xea580c,
    visorColor: 0x090d14,
    caliperColor: 0xf97316,
    frameColor: 0x18181b,
    isPlayer: false,
  },
];

// ── Rig PBR Realista de Kart de Competição (FIA/Rotax Tubular) ───────────────
export function createKartRig(scene, renderer, livery = KART_LIVERIES[0]) {
  ensureSharedResources(renderer);

  const car = new THREE.Group();
  car.name = `kart_${livery.id}`;

  const bodyRoot = new THREE.Group(); // recebe pitch/roll/bounce da suspensão
  car.add(bodyRoot);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: livery.bodyColor,
    roughness: 0.22,
    metalness: 0.26,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: livery.accentColor,
    roughness: 0.26,
    metalness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: sharedCarbonTex,
    roughness: 0.48,
    metalness: 0.42,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: livery.frameColor,
    roughness: 0.36,
    metalness: 0.78,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    roughness: 0.15,
    metalness: 0.94,
  });
  const exhaustHeatMat = new THREE.MeshStandardMaterial({
    color: 0xb69c78,
    roughness: 0.28,
    metalness: 0.88,
  });
  const engineMat = new THREE.MeshStandardMaterial({
    color: 0xa1a8b3,
    roughness: 0.36,
    metalness: 0.80,
  });
  const radMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: sharedRadTex,
    roughness: 0.44,
    metalness: 0.74,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x171c24,
    roughness: 0.56,
    metalness: 0.58,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: sharedTireTex,
    roughness: 0.88,
    metalness: 0.06,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd4d8de,
    roughness: 0.20,
    metalness: 0.88,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: livery.caliperColor,
    roughness: 0.32,
    metalness: 0.38,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x15181f,
    roughness: 0.84,
    metalness: 0.06,
  });
  const hoseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.75,
    metalness: 0.12,
  });

  const plateTex = makeNumberPlateTexture(livery.number, livery.bodyHex, livery.accentHex, renderer);
  const plateMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: plateTex,
    roughness: 0.26,
    metalness: 0.08,
    clearcoat: 0.82,
  });

  // ── Sombra de contato macia no piso ────────────────────────────────────────
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 2.75),
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, -0.02, 0.04);
  car.add(shadowPlane);

  // ── Chassi tubular chrome-moly + assoalho em fibra de carbono ──────────────
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.048, 1.92), carbonMat);
  floorPan.position.set(0, 0.148, 0.02);
  bodyRoot.add(floorPan);

  // Trilhos principais duplos (longarinas curvas em aço 30mm)
  for (const sx of [-1, 1]) {
    const outerRail = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.30, 0.175, -1.06),
      new THREE.Vector3(sx * 0.42, 0.168, -0.62),
      new THREE.Vector3(sx * 0.48, 0.168, -0.10),
      new THREE.Vector3(sx * 0.50, 0.172, 0.48),
      new THREE.Vector3(sx * 0.44, 0.195, 0.90),
    ]);
    bodyRoot.add(new THREE.Mesh(new THREE.TubeGeometry(outerRail, 22, 0.026, 10, false), paintMat));

    const innerBrace = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.24, 0.175, -0.78),
      new THREE.Vector3(sx * 0.30, 0.172, -0.12),
      new THREE.Vector3(sx * 0.34, 0.185, 0.68),
    ]);
    bodyRoot.add(new THREE.Mesh(new THREE.TubeGeometry(innerBrace, 14, 0.020, 8, false), frameMat));

    // Suportes diagonais laterais do banco
    const seatStay = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 8), frameMat);
    seatStay.position.set(sx * 0.27, 0.30, 0.30);
    seatStay.rotation.x = -0.52;
    seatStay.rotation.z = sx * -0.18;
    bodyRoot.add(seatStay);

    // Nerf bar tubular cromado externo protegendo o chassi
    const nerfCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.48, 0.19, -0.46),
      new THREE.Vector3(sx * 0.68, 0.19, -0.34),
      new THREE.Vector3(sx * 0.68, 0.19, 0.36),
      new THREE.Vector3(sx * 0.50, 0.19, 0.48),
    ]);
    bodyRoot.add(new THREE.Mesh(new THREE.TubeGeometry(nerfCurve, 16, 0.018, 8, false), chromeMat));
  }

  // Travessas frontais, eixo rígido traseiro cromado e mancais
  const rearAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 1.50, 16), chromeMat);
  rearAxle.rotation.z = Math.PI / 2;
  rearAxle.position.set(0, 0.258, 0.78);
  bodyRoot.add(rearAxle);

  for (const bx of [-0.42, 0.42]) {
    const bearing = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.06, 12), darkMetal);
    bearing.rotation.z = Math.PI / 2;
    bearing.position.set(bx, 0.258, 0.78);
    bodyRoot.add(bearing);
  }

  // Barra frontal inferior + suportes dos cubos (stub axles) + barras de direção (tie-rods)
  const frontBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.18, 12), frameMat);
  frontBeam.rotation.z = Math.PI / 2;
  frontBeam.position.set(0, 0.22, -0.78);
  bodyRoot.add(frontBeam);

  const tieRods = [];
  for (const sx of [-1, 1]) {
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.09), darkMetal);
    yoke.position.set(sx * 0.54, 0.22, -0.78);
    bodyRoot.add(yoke);
    const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.46, 8), chromeMat);
    tie.rotation.z = Math.PI / 2;
    tie.position.set(sx * 0.28, 0.26, -0.70);
    tie.rotation.y = sx * 0.22;
    bodyRoot.add(tie);
    tieRods.push(tie);
  }

  // ── Bico dianteiro esculpido FIA + Painel Nassau aerodinâmico ──────────────
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-0.46, -0.09);
  noseShape.quadraticCurveTo(0, -0.14, 0.46, -0.09);
  noseShape.lineTo(0.32, 0.09);
  noseShape.quadraticCurveTo(0, 0.15, -0.32, 0.09);
  noseShape.closePath();

  const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.56,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.032,
    bevelSegments: 3,
  });
  noseGeo.center();
  const noseMesh = new THREE.Mesh(noseGeo, paintMat);
  noseMesh.position.set(0, 0.285, -0.92);
  noseMesh.rotation.x = 0.26;
  bodyRoot.add(noseMesh);

  // Painel Nassau vertical curvado (acima da coluna de direção, característico de kart real)
  const nassauShape = new THREE.Shape();
  nassauShape.moveTo(-0.18, -0.22);
  nassauShape.lineTo(0.18, -0.22);
  nassauShape.quadraticCurveTo(0.20, 0.05, 0.14, 0.20);
  nassauShape.quadraticCurveTo(0, 0.24, -0.14, 0.20);
  nassauShape.quadraticCurveTo(-0.20, 0.05, -0.18, -0.22);
  const nassauGeo = new THREE.ExtrudeGeometry(nassauShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  nassauGeo.center();
  const nassauMesh = new THREE.Mesh(nassauGeo, paintMat);
  nassauMesh.position.set(0, 0.50, -0.60);
  nassauMesh.rotation.x = -0.68;
  bodyRoot.add(nassauMesh);

  // Placa numérica dianteira integrada no painel Nassau
  const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.28), plateMat);
  frontPlate.position.set(0, 0.535, -0.648);
  frontPlate.rotation.x = -0.68;
  frontPlate.rotation.y = Math.PI;
  bodyRoot.add(frontPlate);

  // Para-choque dianteiro envolvente de proteção + splitter em carbono
  const bumperCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.68, 0.20, -1.04),
    new THREE.Vector3(-0.52, 0.18, -1.24),
    new THREE.Vector3(0, 0.17, -1.30),
    new THREE.Vector3(0.52, 0.18, -1.24),
    new THREE.Vector3(0.68, 0.20, -1.04),
  ]);
  bodyRoot.add(new THREE.Mesh(new THREE.TubeGeometry(bumperCurve, 24, 0.036, 10, false), darkMetal));

  const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.038, 0.26), carbonMat);
  frontSplitter.position.set(0, 0.132, -1.12);
  bodyRoot.add(frontSplitter);

  // Faixa de destaque no bico
  const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.54), accentMat);
  noseStripe.position.set(0, 0.365, -0.94);
  noseStripe.rotation.x = 0.26;
  bodyRoot.add(noseStripe);

  // ── Sidepods laterais duplos esculpidos + número + tomadas de ar ───────────
  for (const sx of [-1, 1]) {
    const podShape = new THREE.Shape();
    podShape.moveTo(0, 0);
    podShape.lineTo(0.24, 0.01);
    podShape.quadraticCurveTo(0.29, 0.12, 0.24, 0.24);
    podShape.lineTo(0.08, 0.29);
    podShape.quadraticCurveTo(0.01, 0.24, 0, 0.14);
    podShape.closePath();

    const podGeo = new THREE.ExtrudeGeometry(podShape, {
      depth: 1.04,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.025,
      bevelSegments: 3,
    });
    podGeo.center();
    const pod = new THREE.Mesh(podGeo, paintMat);
    if (sx < 0) pod.scale.x = -1;
    pod.position.set(sx * 0.56, 0.275, -0.02);
    bodyRoot.add(pod);

    // Faixa esportiva lateral
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.068, 0.94), accentMat);
    stripe.position.set(sx * 0.70, 0.285, -0.02);
    bodyRoot.add(stripe);

    // Placa numérica lateral
    const sidePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.20), plateMat);
    sidePlate.position.set(sx * 0.718, 0.285, 0.10);
    sidePlate.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    bodyRoot.add(sidePlate);

    // Tomada de ar dianteira com aleta
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.08), darkMetal);
    intake.position.set(sx * 0.56, 0.28, -0.58);
    bodyRoot.add(intake);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.10), carbonMat);
    fin.position.set(sx * 0.56, 0.28, -0.60);
    bodyRoot.add(fin);
  }

  // ── Traseira de competição (para-choque FIA, difusor, asa + proteção motor) ─
  const rearDiffuser = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.10, 0.24), carbonMat);
  rearDiffuser.position.set(0, 0.16, 1.01);
  bodyRoot.add(rearDiffuser);
  for (const fx of [-0.36, -0.12, 0.12, 0.36]) {
    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.12, 0.26), darkMetal);
    vane.position.set(fx, 0.16, 1.02);
    bodyRoot.add(vane);
  }

  // Para-choque traseiro tubular envolvente (estilo FIA homologado)
  const rearBumperCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, 0.24, 0.88),
    new THREE.Vector3(-0.70, 0.24, 1.12),
    new THREE.Vector3(0, 0.24, 1.15),
    new THREE.Vector3(0.70, 0.24, 1.12),
    new THREE.Vector3(0.78, 0.24, 0.88),
  ]);
  bodyRoot.add(new THREE.Mesh(new THREE.TubeGeometry(rearBumperCurve, 24, 0.044, 10, false), darkMetal));

  const rearSpoiler = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.048, 0.22), paintMat);
  rearSpoiler.position.set(0, 0.62, 1.02);
  rearSpoiler.rotation.x = 0.14;
  bodyRoot.add(rearSpoiler);
  for (const wx of [-0.56, 0.56]) {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.19, 0.30), accentMat);
    endplate.position.set(wx, 0.62, 1.02);
    bodyRoot.add(endplate);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.34, 0.055), frameMat);
    strut.position.set(wx * 0.72, 0.43, 0.96);
    strut.rotation.x = -0.18;
    bodyRoot.add(strut);
  }

  // ── Motor 2T Rotax/OK detalhado + radiador + câmara de expansão ────────────
  const crankcase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.30), engineMat);
  crankcase.position.set(0.26, 0.29, 0.56);
  bodyRoot.add(crankcase);

  const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.22, 14), engineMat);
  cylinder.position.set(0.26, 0.46, 0.56);
  cylinder.rotation.x = -0.14;
  bodyRoot.add(cylinder);

  for (let i = 0; i < 5; i++) {
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.014, 14), darkMetal);
    fin.position.set(0.26, 0.39 + i * 0.032, 0.56 - i * 0.004);
    fin.rotation.x = -0.14;
    bodyRoot.add(fin);
  }

  const headCap = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.055, 14), paintMat);
  headCap.position.set(0.26, 0.57, 0.54);
  headCap.rotation.x = -0.14;
  bodyRoot.add(headCap);

  // Vela + cabo vermelho
  const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.07, 8), accentMat);
  plug.position.set(0.26, 0.62, 0.53);
  bodyRoot.add(plug);

  // Airbox / filtro de ar de competição inclinado
  const airbox = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.22, 14), darkMetal);
  airbox.rotation.x = Math.PI / 2 - 0.18;
  airbox.position.set(0.26, 0.47, 0.34);
  bodyRoot.add(airbox);
  const airCap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.03, 14), accentMat);
  airCap.rotation.x = Math.PI / 2 - 0.18;
  airCap.position.set(0.26, 0.49, 0.23);
  bodyRoot.add(airCap);

  // Radiador lateral esquerdo com aletas + mangueira de arrefecimento
  const radFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.30, 0.30), darkMetal);
  radFrame.position.set(-0.29, 0.39, 0.44);
  radFrame.rotation.x = -0.22;
  bodyRoot.add(radFrame);
  const radCore = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), radMat);
  radCore.position.set(-0.29, 0.39, 0.285);
  radCore.rotation.x = -0.22;
  radCore.rotation.y = Math.PI;
  bodyRoot.add(radCore);

  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.44, 0.56),
    new THREE.Vector3(0.0, 0.48, 0.60),
    new THREE.Vector3(0.18, 0.51, 0.55),
  ]);
  bodyRoot.add(new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 12, 0.016, 8, false), hoseMat));

  // Coroa + protetor de corrente traseiro
  const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.022, 18), chromeMat);
  sprocket.rotation.z = Math.PI / 2;
  sprocket.position.set(0.15, 0.258, 0.78);
  bodyRoot.add(sprocket);
  const chainGuard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.34), carbonMat);
  chainGuard.position.set(0.15, 0.32, 0.71);
  bodyRoot.add(chainGuard);

  // Tanque de combustível translúcido sob a coluna
  const fuelTank = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.17, 0.28),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.38, metalness: 0.06 })
  );
  fuelTank.position.set(0, 0.255, -0.35);
  bodyRoot.add(fuelTank);

  // Câmara de expansão 2T (escape curvado dourado-titânio) + ponteira de carbono
  const exhCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.32, 0.44, 0.56),
    new THREE.Vector3(0.46, 0.48, 0.66),
    new THREE.Vector3(0.48, 0.46, 0.88),
    new THREE.Vector3(0.36, 0.45, 1.03),
  ]);
  bodyRoot.add(new THREE.Mesh(new THREE.TubeGeometry(exhCurve, 18, 0.036, 10, false), exhaustHeatMat));

  const expansionBelly = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.044, 0.34, 14), exhaustHeatMat);
  expansionBelly.rotation.x = Math.PI / 2 + 0.06;
  expansionBelly.position.set(0.46, 0.465, 0.82);
  bodyRoot.add(expansionBelly);

  const silencer = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.28, 12), carbonMat);
  silencer.rotation.x = Math.PI / 2;
  silencer.position.set(0.36, 0.45, 1.12);
  bodyRoot.add(silencer);
  const exhaustTip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.07, 10), chromeMat);
  exhaustTip.rotation.x = Math.PI / 2;
  exhaustTip.position.set(0.36, 0.45, 1.28);
  bodyRoot.add(exhaustTip);

  // Chama azul/âmbar do turbo
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameMesh = new THREE.Mesh(new THREE.ConeGeometry(0.064, 0.44, 10), flameMat);
  flameMesh.rotation.x = Math.PI / 2;
  flameMesh.position.set(0.36, 0.45, 1.50);
  bodyRoot.add(flameMesh);

  // ── Banco concha ergonômico + pedais + volante com LCD ao vivo ─────────────
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.46), seatMat);
  seatBase.position.set(0, 0.215, 0.16);
  bodyRoot.add(seatBase);

  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.46, 0.08), seatMat);
  seatBack.position.set(0, 0.44, 0.36);
  seatBack.rotation.x = -0.28;
  bodyRoot.add(seatBack);

  for (const bx of [-0.21, 0.21]) {
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.26, 0.38), seatMat);
    bolster.position.set(bx, 0.34, 0.18);
    bodyRoot.add(bolster);
  }

  for (const px of [-0.14, 0.14]) {
    const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.125, 0.022), chromeMat);
    pedal.position.set(px, 0.25, -0.78);
    pedal.rotation.x = -0.35;
    bodyRoot.add(pedal);
  }

  // Arco tubular de suporte da coluna de direção
  const hoopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 0.19, -0.58),
    new THREE.Vector3(-0.18, 0.48, -0.46),
    new THREE.Vector3(0, 0.56, -0.42),
    new THREE.Vector3(0.18, 0.48, -0.46),
    new THREE.Vector3(0.24, 0.19, -0.58),
  ]);
  bodyRoot.add(new THREE.Mesh(new THREE.TubeGeometry(hoopCurve, 18, 0.017, 8, false), frameMat));

  // Coluna + Volante esportivo base chata + Display LCD ao vivo (MyChron)
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.024, 0.56, 12), darkMetal);
  col.position.set(0, 0.46, -0.45);
  col.rotation.x = 0.72;
  bodyRoot.add(col);

  const steeringPivot = new THREE.Group();
  steeringPivot.position.set(0, 0.67, -0.255);
  steeringPivot.rotation.x = 0.72;

  const steerRim = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.020, 12, 24), seatMat);
  steerRim.rotation.x = Math.PI / 2;
  steeringPivot.add(steerRim);

  // Marcação central superior no volante
  const steerMark = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.044, 0.044), paintMat);
  steerMark.position.set(0, 0.0, -0.142);
  steeringPivot.add(steerMark);

  const steerSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.022, 0.032), darkMetal);
  steeringPivot.add(steerSpoke);
  const steerLowSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.13), darkMetal);
  steerLowSpoke.position.set(0, 0, 0.068);
  steeringPivot.add(steerLowSpoke);

  // Display LCD animado (só o jogador precisa atualizar todo quadro, mas todos exibem)
  const dashCtrl = livery.isPlayer ? createLiveDashController(renderer) : null;
  const dashBox = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.038, 0.088), darkMetal);
  dashBox.position.set(0, 0.026, -0.024);
  steeringPivot.add(dashBox);
  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.128, 0.064),
    dashCtrl
      ? new THREE.MeshBasicMaterial({ map: dashCtrl.texture })
      : new THREE.MeshBasicMaterial({ color: 0x0f172a })
  );
  dashScreen.rotation.x = -Math.PI / 2;
  dashScreen.position.set(0, 0.047, -0.024);
  steeringPivot.add(dashScreen);

  bodyRoot.add(steeringPivot);

  // ── Faróis compactos & lanterna de freio ───────────────────────────────────
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff0b0,
    emissiveIntensity: livery.isPlayer ? 0.25 : 0.48,
    roughness: 0.14,
  });
  for (const hx of [-0.30, 0.30]) {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.058, 12), darkMetal);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(hx, 0.32, -1.16);
    bodyRoot.add(bezel);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.02, 12), headLightMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(hx, 0.32, -1.19);
    bodyRoot.add(lens);
  }

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xff1a1a,
    emissiveIntensity: 0.55,
    roughness: 0.22,
  });
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.048, 0.036), tailMat);
  tailBar.position.set(0, 0.33, 1.15);
  bodyRoot.add(tailBar);

  let headLightSpot = null;
  if (livery.isPlayer) {
    headLightSpot = new THREE.SpotLight(0xfff4d0, 0, 72, Math.PI / 4.8, 0.45, 1.2);
    headLightSpot.position.set(0, 0.46, -1.18);
    const hlTarget = new THREE.Object3D();
    hlTarget.position.set(0, 0.0, -28);
    car.add(headLightSpot);
    car.add(hlTarget);
    headLightSpot.target = hlTarget;
  }

  // ── Rodas slick arredondadas (LatheGeometry), aros beadlock, discos e pinças ─
  const wheels = [];
  const frontPivots = [];
  const wheelSpecs = [
    [-0.64, 0.22, -0.78, true],
    [0.64, 0.22, -0.78, true],
    [-0.72, 0.258, 0.78, false],
    [0.72, 0.258, 0.78, false],
  ];

  for (const [wx, wy, wz, isFront] of wheelSpecs) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);

    // Pinça de freio anodizada fixa
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.105, 0.095), caliperMat);
    caliper.position.set(wx < 0 ? 0.115 : -0.115, 0.04, 0.05);
    pivot.add(caliper);

    const spinGroup = new THREE.Group();
    const r = isFront ? 0.22 : 0.258;
    const w = isFront ? 0.175 : 0.275;
    const tire = new THREE.Mesh(isFront ? sharedFrontTireGeo : sharedRearTireGeo, rubberMat);
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.54, r * 0.54, w * 0.78, 18).rotateZ(Math.PI / 2),
      rimMat
    );
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(r * 0.52, 0.012, 8, 22).rotateY(Math.PI / 2),
      darkMetal
    );
    lip.position.x = wx < 0 ? -w * 0.42 : w * 0.42;

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.42, r * 0.42, 0.022, 16).rotateZ(Math.PI / 2),
      chromeMat
    );
    disc.position.x = wx < 0 ? w * 0.42 : -w * 0.42;
    spinGroup.add(tire, rim, lip, disc);

    // 5 raios de liga leve
    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.026, r * 0.86), frameMat);
      spoke.rotation.x = a;
      spinGroup.add(spoke);
    }
    const centerNut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, w * 0.94, 6).rotateZ(Math.PI / 2),
      caliperMat
    );
    spinGroup.add(centerNut);

    pivot.add(spinGroup);
    car.add(pivot);
    wheels.push(spinGroup);
    if (isFront) frontPivots.push(pivot);
  }

  // ── Piloto realista articulado (tronco esculpido, colar, viseira -Z) ───────
  const driver = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ color: livery.suitColor, roughness: 0.70, metalness: 0.08 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.82 });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: livery.helmetColor,
    roughness: 0.14,
    metalness: 0.28,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: livery.visorColor,
    roughness: 0.05,
    metalness: 0.88,
    clearcoat: 1.0,
  });

  // Pernas & sapatilhas de pilotagem
  for (const lx of [-0.115, 0.115]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.050, 0.56, 12), suitMat);
    leg.rotation.x = Math.PI / 2 - 0.10;
    leg.position.set(lx, 0.295, -0.14);
    driver.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.088, 0.185), gloveMat);
    boot.position.set(lx, 0.268, -0.52);
    driver.add(boot);
  }

  const upperBodyPivot = new THREE.Group();
  upperBodyPivot.position.set(0, 0.315, 0.16);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.20, 8, 14), suitMat);
  torso.scale.set(1.08, 1.0, 0.66);
  torso.position.set(0, 0.24, 0.06);
  torso.rotation.x = 0.24;
  upperBodyPivot.add(torso);

  // Ombros largos para silhueta atlética realista
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.26, 6, 12), suitMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.position.set(0, 0.37, 0.075);
  upperBodyPivot.add(shoulders);

  // Faixas do macacão / cinto
  for (const hx of [-0.095, 0.095]) {
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.36, 0.23), accentMat);
    belt.position.set(hx, 0.24, 0.06);
    belt.rotation.x = 0.24;
    upperBodyPivot.add(belt);
  }

  // Braços estendidos para o volante + luvas
  for (const ax of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.45, 10), suitMat);
    arm.position.set(ax * 0.20, 0.34, -0.15);
    arm.rotation.x = 1.18;
    arm.rotation.z = ax * -0.26;
    upperBodyPivot.add(arm);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), gloveMat);
    glove.position.set(ax * 0.138, 0.375, -0.36);
    upperBodyPivot.add(glove);
  }

  // Capacete aerodinâmico integral com viseira virada para -Z (frente do kart)
  const helmetGroup = new THREE.Group();
  helmetGroup.position.set(0, 0.56, 0.08);
  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.162, 22, 16), helmetMat);
  helmetShell.scale.set(0.95, 1.0, 1.14);
  helmetGroup.add(helmetShell);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.158, 18, 10, -Math.PI / 2 - 0.78, 1.56, 0.92, 0.76),
    visorMat
  );
  visor.position.set(0, 0.01, -0.026);
  visor.rotation.y = 0;
  helmetGroup.add(visor);

  // Colar protetor de pescoço (rib/neck brace)
  const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.034, 8, 16), gloveMat);
  neckCollar.rotation.x = Math.PI / 2;
  neckCollar.position.set(0, -0.142, 0.01);
  helmetGroup.add(neckCollar);

  // Aerofólio traseiro do capacete
  const helmSpoiler = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.030, 0.11), accentMat);
  helmSpoiler.position.set(0, 0.06, 0.175);
  helmSpoiler.rotation.x = -0.28;
  helmetGroup.add(helmSpoiler);

  // Faixa central do capacete
  const helmStripe = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.11, 0.24), paintMat);
  helmStripe.position.set(0, 0.125, 0.04);
  helmStripe.rotation.x = 0.25;
  helmetGroup.add(helmStripe);

  upperBodyPivot.add(helmetGroup);
  driver.add(upperBodyPivot);
  bodyRoot.add(driver);

  if (renderer) {
    car.traverse((o) => {
      if (o.isMesh && o !== shadowPlane && o !== flameMesh) {
        o.castShadow = true;
      }
    });
  }

  car.scale.setScalar(0.75);
  car.visible = false;
  car.userData = {
    livery,
    bodyRoot,
    driver,
    upperBodyPivot,
    helmetGroup,
    wheels,
    frontPivots,
    tieRods,
    steeringPivot,
    headLightSpot,
    headLightMat,
    tailMat,
    flameMesh,
    flameMat,
    updateDash: dashCtrl ? dashCtrl.update : null,
  };
  scene.add(car);

  return car;
}

/**
 * Updates visual articulation on any kart rig (wheels, steering, tie-rods, suspension, driver lean, brake light, flame, dash).
 */
export function syncKartRigVisuals(car, physState, groundY, timeSec = 0) {
  const {
    bodyRoot,
    upperBodyPivot,
    helmetGroup,
    wheels,
    frontPivots,
    tieRods,
    steeringPivot,
    tailMat,
    flameMesh,
    flameMat,
    updateDash,
  } = car.userData;

  car.position.set(physState.x, groundY + 0.048, physState.z);
  car.rotation.y = physState.heading;

  bodyRoot.position.y = physState.suspBounce;
  bodyRoot.rotation.x = physState.pitch;
  bodyRoot.rotation.z = physState.roll;

  for (const w of wheels) w.rotation.x = -physState.wheelSpinAngle;
  for (const fp of frontPivots) fp.rotation.y = physState.steering * 0.78;
  if (tieRods?.length === 2) {
    tieRods[0].rotation.y = -0.22 + physState.steering * 0.32;
    tieRods[1].rotation.y = 0.22 + physState.steering * 0.32;
  }
  steeringPivot.rotation.y = -physState.steering * 1.48;

  if (upperBodyPivot) {
    upperBodyPivot.rotation.z = -physState.steering * 0.26 - physState.slipAngle * 0.20;
    upperBodyPivot.rotation.x = -physState.pitch * 0.7;
  }
  if (helmetGroup) {
    helmetGroup.rotation.y = physState.steering * 0.30 + physState.slipAngle * 0.38;
  }

  if (tailMat) {
    tailMat.emissiveIntensity = physState.brakeOn ? 3.4 : 0.45;
  }

  const boosting = physState.turboActive || physState.miniBoostTimer > 0;
  if (flameMesh && flameMat) {
    if (boosting) {
      const flicker = 0.72 + Math.sin(timeSec * 58) * 0.30;
      flameMat.opacity = 0.88 * flicker;
      flameMat.color.setHex(physState.turboActive ? 0x38bdf8 : 0xf59e0b);
      flameMesh.scale.set(0.95, 0.8 + flicker * 0.82, 0.95);
      flameMesh.visible = true;
    } else if (physState.driftActive && physState.driftTime > 0.35) {
      flameMat.opacity = 0.42;
      flameMat.color.setHex(physState.driftTime > 0.85 ? 0x38bdf8 : 0xf59e0b);
      flameMesh.scale.set(0.55, 0.42, 0.55);
      flameMesh.visible = true;
    } else {
      flameMesh.visible = false;
    }
  }

  if (updateDash) {
    updateDash(Math.abs(physState.speed || 0) * 3.6, physState.gear ?? 1, physState.rpm ?? 0.2);
  }
}

// ── Sistema Zero-GC de Fumaça, Faíscas e Marcas de Pneu ───────────────────────
export function createKartParticles(scene) {
  const MAX_SMOKE = 96;
  const MAX_SPARK = 64;
  const MAX_SKID = 220;

  const smokeGeo = new THREE.SphereGeometry(0.18, 6, 5);
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
  smokeMesh.frustumCulled = false;

  const sparkGeo = new THREE.BoxGeometry(0.055, 0.055, 0.22);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARK);
  sparkMesh.frustumCulled = false;

  const skidGeo = new THREE.PlaneGeometry(0.24, 0.65);
  skidGeo.rotateX(-Math.PI / 2);
  const skidMat = new THREE.MeshBasicMaterial({
    color: 0x0b0d12,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, MAX_SKID);
  skidMesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const hideMat = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX_SMOKE; i++) smokeMesh.setMatrixAt(i, hideMat);
  for (let i = 0; i < MAX_SPARK; i++) sparkMesh.setMatrixAt(i, hideMat);
  for (let i = 0; i < MAX_SKID; i++) skidMesh.setMatrixAt(i, hideMat);
  smokeMesh.instanceMatrix.needsUpdate = true;
  sparkMesh.instanceMatrix.needsUpdate = true;
  skidMesh.instanceMatrix.needsUpdate = true;

  scene.add(smokeMesh, sparkMesh, skidMesh);

  const smokes = Array.from({ length: MAX_SMOKE }, () => ({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, s: 1 }));
  const sparks = Array.from({ length: MAX_SPARK }, () => ({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4 }));
  let smokeIdx = 0;
  let sparkIdx = 0;
  let skidIdx = 0;
  let skidTimer = 0;

  return {
    emitSmoke(x, y, z, vx = 0, vy = 0.8, vz = 0, scale = 1.0) {
      const p = smokes[smokeIdx++ % MAX_SMOKE];
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = vx + (Math.random() - 0.5) * 1.1;
      p.vy = vy + Math.random() * 0.8;
      p.vz = vz + (Math.random() - 0.5) * 1.1;
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.35;
      p.s = scale;
    },
    emitSpark(x, y, z, vx, vy, vz) {
      const p = sparks[sparkIdx++ % MAX_SPARK];
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = vx + (Math.random() - 0.5) * 3.2;
      p.vy = vy + 1.5 + Math.random() * 2.2;
      p.vz = vz + (Math.random() - 0.5) * 3.2;
      p.life = 0;
      p.maxLife = 0.18 + Math.random() * 0.18;
    },
    emitSkid(x, y, z, heading) {
      dummy.position.set(x, y + 0.045, z);
      dummy.rotation.set(0, heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      skidMesh.setMatrixAt(skidIdx++ % MAX_SKID, dummy.matrix);
      skidMesh.instanceMatrix.needsUpdate = true;
    },
    clearSkids() {
      for (let i = 0; i < MAX_SKID; i++) skidMesh.setMatrixAt(i, hideMat);
      skidMesh.instanceMatrix.needsUpdate = true;
    },
    update(dt, physState, groundY) {
      const cosH = Math.cos(physState.heading);
      const sinH = Math.sin(physState.heading);
      const rx = -0.52;
      const rz = 0.58;
      const rearLX = physState.x + rx * cosH + rz * sinH;
      const rearLZ = physState.z - rx * sinH + rz * cosH;
      const rearRX = physState.x - rx * cosH + rz * sinH;
      const rearRZ = physState.z + rx * sinH + rz * cosH;

      skidTimer += dt;
      if ((physState.driftActive || Math.abs(physState.slipAngle) > 0.16) && Math.abs(physState.speed) > 6) {
        this.emitSmoke(rearLX, groundY + 0.18, rearLZ, 0, 0.7, 0, 0.9);
        this.emitSmoke(rearRX, groundY + 0.18, rearRZ, 0, 0.7, 0, 0.9);
        if (physState.driftTime > 0.35 && Math.random() < 0.75) {
          this.emitSpark(rearLX, groundY + 0.12, rearLZ, sinH * 4, 0.6, cosH * 4);
          this.emitSpark(rearRX, groundY + 0.12, rearRZ, sinH * 4, 0.6, cosH * 4);
        }
        if (skidTimer > 0.045) {
          skidTimer = 0;
          this.emitSkid(rearLX, groundY, rearLZ, physState.heading);
          this.emitSkid(rearRX, groundY, rearRZ, physState.heading);
        }
      } else if (!physState.onAsphalt && Math.abs(physState.speed) > 5 && Math.random() < 0.45) {
        this.emitSmoke(rearLX, groundY + 0.15, rearLZ, 0, 0.6, 0, 0.65);
        this.emitSmoke(rearRX, groundY + 0.15, rearRZ, 0, 0.6, 0, 0.65);
      }

      let smokeDirty = false;
      for (let i = 0; i < MAX_SMOKE; i++) {
        const p = smokes[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          smokeMesh.setMatrixAt(i, hideMat);
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          const k = p.life / p.maxLife;
          const sc = p.s * (0.6 + k * 2.2) * (1 - k * 0.45);
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(Math.max(0.01, sc));
          dummy.updateMatrix();
          smokeMesh.setMatrixAt(i, dummy.matrix);
        }
        smokeDirty = true;
      }
      if (smokeDirty) smokeMesh.instanceMatrix.needsUpdate = true;

      let sparkDirty = false;
      for (let i = 0; i < MAX_SPARK; i++) {
        const p = sparks[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          sparkMesh.setMatrixAt(i, hideMat);
        } else {
          p.vy -= 12 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, Math.atan2(p.vx, p.vz), 0);
          dummy.scale.setScalar(1 - p.life / p.maxLife);
          dummy.updateMatrix();
          sparkMesh.setMatrixAt(i, dummy.matrix);
        }
        sparkDirty = true;
      }
      if (sparkDirty) sparkMesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// ── Áudio Procedural Multicamada de Kart de Competição ────────────────────────
// 6 osciladores harmônicos + distorção WaveShaper de escapamento + ruído de combustão
// + corte/pipoco de troca de marcha + guincho ressonante de pneu + vento + zebra.
function makeSoftClipCurve(amount = 18) {
  const n = 512;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

const HARMONIC_RATIOS = [0.5, 1.0, 1.5, 2.0, 3.0, 4.5];
const HARMONIC_TYPES = ['square', 'sawtooth', 'sawtooth', 'triangle', 'sawtooth', 'triangle'];
const HARMONIC_GAINS = [0.22, 0.34, 0.16, 0.24, 0.14, 0.08];

export function createRacingAudio() {
  let ctx = null;
  let masterGain = null;
  let engOscs = [];
  let engOscGains = [];
  let engFilter = null;
  let engBand = null;
  let engGain = null;
  let intakeFilter = null;
  let intakeGain = null;
  let tireFilter = null;
  let tireHiFilter = null;
  let tireGain = null;
  let windFilter = null;
  let windGain = null;
  let curbGain = null;
  let curbFilter = null;
  let noiseBuf = null;
  let enabled = false;
  let shiftCutUntil = 0;

  function createNoiseBuffer(audioCtx) {
    const len = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.85;
    masterGain.connect(ctx.destination);

    // 6-harmonic engine synth -> soft exhaust WaveShaper -> LP + BP resonant body
    const sumBus = ctx.createGain();
    sumBus.gain.value = 0.55;

    const shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(16);
    shaper.oversample = '2x';

    engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 420;
    engFilter.Q.value = 2.0;

    engBand = ctx.createBiquadFilter();
    engBand.type = 'peaking';
    engBand.frequency.value = 680;
    engBand.Q.value = 1.6;
    engBand.gain.value = 6.5;

    engGain = ctx.createGain();
    engGain.gain.value = 0;

    sumBus.connect(shaper);
    shaper.connect(engFilter);
    engFilter.connect(engBand);
    engBand.connect(engGain);
    engGain.connect(masterGain);

    engOscs = [];
    engOscGains = [];
    for (let i = 0; i < HARMONIC_RATIOS.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = HARMONIC_TYPES[i];
      osc.frequency.value = 60 * HARMONIC_RATIOS[i];
      const g = ctx.createGain();
      g.gain.value = HARMONIC_GAINS[i];
      osc.connect(g);
      g.connect(sumBus);
      osc.start();
      engOscs.push(osc);
      engOscGains.push(g);
    }

    noiseBuf = createNoiseBuffer(ctx);

    // Combustion / intake rasp tracked to RPM
    const intakeSrc = ctx.createBufferSource();
    intakeSrc.buffer = noiseBuf;
    intakeSrc.loop = true;
    intakeFilter = ctx.createBiquadFilter();
    intakeFilter.type = 'bandpass';
    intakeFilter.frequency.value = 520;
    intakeFilter.Q.value = 2.6;
    intakeGain = ctx.createGain();
    intakeGain.gain.value = 0;
    intakeSrc.connect(intakeFilter);
    intakeFilter.connect(intakeGain);
    intakeGain.connect(masterGain);
    intakeSrc.start();

    // Dual-band resonant tire screech (~1.45 kHz body + ~2.6 kHz squeal)
    const tireSrc = ctx.createBufferSource();
    tireSrc.buffer = noiseBuf;
    tireSrc.loop = true;
    tireFilter = ctx.createBiquadFilter();
    tireFilter.type = 'bandpass';
    tireFilter.frequency.value = 1480;
    tireFilter.Q.value = 6.2;
    tireHiFilter = ctx.createBiquadFilter();
    tireHiFilter.type = 'bandpass';
    tireHiFilter.frequency.value = 2620;
    tireHiFilter.Q.value = 9.0;
    tireGain = ctx.createGain();
    tireGain.gain.value = 0;
    const tireHiGain = ctx.createGain();
    tireHiGain.gain.value = 0.55;
    tireSrc.connect(tireFilter);
    tireSrc.connect(tireHiFilter);
    tireFilter.connect(tireGain);
    tireHiFilter.connect(tireHiGain);
    tireHiGain.connect(tireGain);
    tireGain.connect(masterGain);
    tireSrc.start();

    // Wind rush & turbo air flow
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 460;
    windFilter.Q.value = 0.75;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();

    // Low-frequency curb rumble thump
    const curbSrc = ctx.createBufferSource();
    curbSrc.buffer = noiseBuf;
    curbSrc.loop = true;
    curbFilter = ctx.createBiquadFilter();
    curbFilter.type = 'lowpass';
    curbFilter.frequency.value = 140;
    curbFilter.Q.value = 2.0;
    curbGain = ctx.createGain();
    curbGain.gain.value = 0;
    curbSrc.connect(curbFilter);
    curbFilter.connect(curbGain);
    curbGain.connect(masterGain);
    curbSrc.start();
  }

  function silenceAll() {
    if (!ctx) return;
    const t = ctx.currentTime;
    if (engGain) engGain.gain.setTargetAtTime(0, t, 0.05);
    if (intakeGain) intakeGain.gain.setTargetAtTime(0, t, 0.05);
    if (tireGain) tireGain.gain.setTargetAtTime(0, t, 0.05);
    if (windGain) windGain.gain.setTargetAtTime(0, t, 0.05);
    if (curbGain) curbGain.gain.setTargetAtTime(0, t, 0.05);
  }

  function playTone(freq, dur, vol = 0.08, type = 'triangle', endFreq = freq) {
    if (!enabled) return;
    ensureStarted();
    if (!ctx || !masterGain) return;
    const t0 = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(masterGain);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function playShiftPop() {
    if (!enabled || !ctx || !noiseBuf || !masterGain) return;
    const t0 = ctx.currentTime;
    shiftCutUntil = t0 + 0.075;
    // Brief exhaust pop burst
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(340, t0);
    f.frequency.exponentialRampToValueAtTime(110, t0 + 0.09);
    f.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);
    src.connect(f);
    f.connect(g);
    g.connect(masterGain);
    src.start(t0);
    src.stop(t0 + 0.10);
  }

  return {
    isEnabled: () => enabled,
    setEnabled(flag) {
      enabled = Boolean(flag);
      if (enabled) ensureStarted();
      else silenceAll();
      return enabled;
    },
    toggle() {
      return this.setEnabled(!enabled);
    },
    unlock() {
      if (enabled) ensureStarted();
    },
    ensureActive() {
      if (enabled) ensureStarted();
    },
    update(speedOrState, activeDrive) {
      if (!ctx || !engGain) return;
      if (!enabled || !activeDrive) {
        silenceAll();
        return;
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const isObj = typeof speedOrState === 'object' && speedOrState !== null;
      const speedAbs = isObj ? Math.abs(speedOrState.speed || 0) : Math.abs(speedOrState || 0);
      const rpm = isObj ? Math.max(0.12, Math.min(1, speedOrState.rpm || 0.16)) : Math.min(1, speedAbs / 28);
      const throttle = isObj ? Boolean(speedOrState.throttleOn) : speedAbs > 1;
      const boosting = isObj ? Boolean(speedOrState.turboActive || speedOrState.miniBoostTimer > 0) : false;
      const onCurb = isObj ? Boolean(speedOrState.onCurb) : false;
      const wallSliding = isObj ? Boolean(speedOrState.wallSliding) : false;
      const driftLevel = isObj
        ? Math.min(1, Math.abs(speedOrState.slipAngle || 0) * 2.4 + (speedOrState.driftActive ? 0.50 : 0))
        : 0;
      const ratio = Math.min(1, speedAbs / 33);

      if (isObj && speedOrState.justShifted) {
        playShiftPop();
      }

      const t = ctx.currentTime;
      const shiftCut = t < shiftCutUntil ? 0.35 : 1.0;

      // High-revving competition kart pitch range (~58 Hz idle -> ~240 Hz redline)
      const baseHz = 58 + rpm * 165 + (boosting ? 34 : 0);
      for (let i = 0; i < engOscs.length; i++) {
        const detune = i === 2 ? 1.008 : 1.0;
        engOscs[i].frequency.setTargetAtTime(baseHz * HARMONIC_RATIOS[i] * detune, t, 0.032);
        const loadBoost = i >= 3 ? (throttle || boosting ? 1.25 : 0.45) : 1.0;
        engOscGains[i].gain.setTargetAtTime(HARMONIC_GAINS[i] * loadBoost, t, 0.045);
      }

      const load = throttle || boosting ? 1.0 : 0.52;
      engFilter.frequency.setTargetAtTime(340 + rpm * 1650 + (boosting ? 560 : 0), t, 0.04);
      engBand.frequency.setTargetAtTime(520 + rpm * 980, t, 0.05);
      engGain.gain.setTargetAtTime((0.032 + rpm * 0.056 * load + (boosting ? 0.022 : 0)) * shiftCut, t, 0.035);

      intakeFilter.frequency.setTargetAtTime(420 + rpm * 1150, t, 0.05);
      intakeGain.gain.setTargetAtTime((0.012 + rpm * 0.032 * load) * shiftCut, t, 0.05);

      // Tire screech during drift or high slip
      const screech = speedAbs > 5 ? driftLevel * 0.052 : 0;
      tireGain.gain.setTargetAtTime(screech, t, 0.035);
      tireFilter.frequency.setTargetAtTime(1320 + driftLevel * 580, t, 0.05);
      tireHiFilter.frequency.setTargetAtTime(2480 + driftLevel * 440, t, 0.05);

      // Wind rush & subtle wall-scrape hiss
      windFilter.frequency.setTargetAtTime(340 + ratio * 1380 + (boosting ? 680 : 0), t, 0.06);
      windGain.gain.setTargetAtTime(ratio * ratio * 0.052 + (boosting ? 0.042 : 0) + (wallSliding ? 0.022 : 0), t, 0.05);

      // Rumble curb thump
      curbGain.gain.setTargetAtTime(onCurb && speedAbs > 3 ? Math.min(0.085, 0.025 + ratio * 0.06) : 0, t, 0.03);
      curbFilter.frequency.setTargetAtTime(105 + ratio * 75, t, 0.04);
    },
    playShiftPop,
    playCountdownBeep(go = false) {
      if (go) {
        playTone(880, 0.36, 0.11, 'square', 920);
        playTone(1320, 0.28, 0.06, 'triangle');
      } else {
        playTone(440, 0.16, 0.09, 'square');
      }
    },
    playMiniBoost() {
      playTone(230, 0.28, 0.08, 'sawtooth', 680);
    },
    playLapChime(isBest = false) {
      playTone(523.25, 0.14, 0.08, 'triangle');
      setTimeout(() => playTone(isBest ? 783.99 : 659.25, 0.22, 0.08, 'triangle'), 120);
    },
    playFinishFanfare() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => setTimeout(() => playTone(f, 0.28, 0.09, 'triangle'), idx * 110));
    },
    playBump(strength = 0.5) {
      playTone(125, 0.11, Math.min(0.11, 0.04 + strength * 0.07), 'sawtooth', 52);
    },
  };
}

export const createEngineAudio = createRacingAudio;
