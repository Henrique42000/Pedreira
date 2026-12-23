// Arquétipos puros e determinísticos de vegetação urbana (Itabira, MG)

export const TREE_SPECIES = {
  sombra: {
    id: 'sombra',
    label: 'Árvore de sombra (nativa)',
    trunkHeight: 2.55,
    trunkR0: 0.24,
    trunkR1: 0.12,
    limbCount: 4,
    limbLen: 2.1,
    limbSpread: 0.72,
    cardCount: 16,
    cardSize: 2.15,
    crownBaseZ: 2.9,
    crownSpread: 1.75,
    blossom: false,
    colors: [0x2d5a27, 0x35682d, 0x3f7533, 0x264e23, 0x477d38],
  },
  amendoeira: {
    id: 'amendoeira',
    label: 'Amendoeira-da-praia',
    trunkHeight: 2.25,
    trunkR0: 0.22,
    trunkR1: 0.11,
    limbCount: 5,
    limbLen: 2.65,
    limbSpread: 0.98,
    cardCount: 18,
    cardSize: 2.3,
    crownBaseZ: 2.6,
    crownSpread: 2.2,
    blossom: false,
    colors: [0x3b6329, 0x4f7331, 0x5c7c34, 0x766c36, 0x345824],
  },
  ipe_amarelo: {
    id: 'ipe_amarelo',
    label: 'Ipê-amarelo',
    trunkHeight: 2.75,
    trunkR0: 0.2,
    trunkR1: 0.1,
    limbCount: 4,
    limbLen: 2.0,
    limbSpread: 0.66,
    cardCount: 16,
    cardSize: 2.05,
    crownBaseZ: 3.15,
    crownSpread: 1.65,
    blossom: true,
    colors: [0xfacc15, 0xeab308, 0xfde047, 0xf59e0b],
  },
  ipe_roxo: {
    id: 'ipe_roxo',
    label: 'Ipê-roxo / Quaresmeira',
    trunkHeight: 2.65,
    trunkR0: 0.2,
    trunkR1: 0.1,
    limbCount: 4,
    limbLen: 1.95,
    limbSpread: 0.68,
    cardCount: 16,
    cardSize: 2.05,
    crownBaseZ: 3.05,
    crownSpread: 1.6,
    blossom: true,
    colors: [0xa855f7, 0xc026d3, 0x9333ea, 0xd946ef],
  },
  palmeira: {
    id: 'palmeira',
    label: 'Palmeira residencial',
    trunkHeight: 4.35,
    trunkR0: 0.18,
    trunkR1: 0.09,
    limbCount: 0,
    limbLen: 0,
    limbSpread: 0,
    cardCount: 10,
    cardSize: 2.35,
    crownBaseZ: 4.25,
    crownSpread: 0.2,
    blossom: false,
    colors: [0x2e6f31, 0x377e39, 0x265f2a, 0x438a40],
  },
  arbusto: {
    id: 'arbusto',
    label: 'Arbusto / folhagem baixa',
    trunkHeight: 0.45,
    trunkR0: 0.07,
    trunkR1: 0.03,
    limbCount: 3,
    limbLen: 0.55,
    limbSpread: 0.65,
    cardCount: 7,
    cardSize: 1.05,
    crownBaseZ: 0.48,
    crownSpread: 0.58,
    blossom: false,
    colors: [0x35622a, 0x457333, 0x2d5424, 0x527f3b],
  },
};

function hashSeed(n) {
  let x = (Math.floor(n) ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function unitRand(seed) {
  return hashSeed(seed) / 4294967296;
}

export function pickTreeArchetype(seedInt, { allowPalm = true, allowBlossom = true, allowShrub = true, baseScale = 1.0 } = {}) {
  const bucket = hashSeed(seedInt * 37 + 11) % 100;
  let species = 'sombra';
  if (allowPalm && bucket < 11) species = 'palmeira';
  else if (allowShrub && bucket >= 84) species = 'arbusto';
  else if (allowBlossom && bucket >= 66 && bucket < 73) species = 'ipe_amarelo';
  else if (allowBlossom && bucket >= 73 && bucket < 79) species = 'ipe_roxo';
  else if (bucket >= 40 && bucket < 66) species = 'amendoeira';

  const spec = TREE_SPECIES[species];
  const rScale = unitRand(seedInt * 53 + 7);
  const rYaw = unitRand(seedInt * 97 + 3);
  const rTiltX = unitRand(seedInt * 131 + 19);
  const rTiltY = unitRand(seedInt * 173 + 29);
  const rCol = hashSeed(seedInt * 211 + 41) % spec.colors.length;

  const scaleVar = species === 'arbusto' ? (0.78 + rScale * 0.44) : (0.76 + rScale * 0.48);
  const scale = Number((baseScale * scaleVar).toFixed(3));
  const maxTilt = species === 'palmeira' ? 0.085 : 0.055;

  return {
    species,
    spec,
    scale,
    yaw: rYaw * Math.PI * 2,
    tiltX: (rTiltX - 0.5) * 2 * maxTilt,
    tiltY: (rTiltY - 0.5) * 2 * maxTilt,
    tintHex: spec.colors[rCol],
    shade: 0.88 + unitRand(seedInt * 251 + 5) * 0.22,
  };
}

export function computeBranchedLimbSpecs(species = 'sombra', seedInt = 1) {
  const spec = TREE_SPECIES[species] || TREE_SPECIES.sombra;
  const limbs = [];
  if (spec.limbCount <= 0) return limbs;

  const forkZ = spec.trunkHeight * 0.72;
  for (let i = 0; i < spec.limbCount; i++) {
    const baseAz = (i / spec.limbCount) * Math.PI * 2;
    const az = baseAz + (unitRand(seedInt * 41 + i * 13) - 0.5) * 0.48;
    const tilt = spec.limbSpread * (0.86 + unitRand(seedInt * 67 + i * 17) * 0.28);
    const len = spec.limbLen * (0.84 + unitRand(seedInt * 89 + i * 23) * 0.30);
    const zStart = forkZ + (i % 2) * (spec.trunkHeight * 0.14);
    const dirX = Math.sin(tilt) * Math.cos(az);
    const dirY = Math.sin(tilt) * Math.sin(az);
    const dirZ = Math.cos(tilt);

    limbs.push({
      level: 1,
      az,
      tilt,
      len,
      rBottom: spec.trunkR1 * 0.92,
      rTop: spec.trunkR1 * 0.34,
      startX: dirX * 0.05,
      startY: dirY * 0.05,
      startZ: zStart,
      tipX: dirX * len,
      tipY: dirY * len,
      tipZ: zStart + dirZ * len,
      dirX,
      dirY,
      dirZ,
    });

    // Galho secundário bifurcando a ~62% do comprimento do galho primário
    if (species !== 'arbusto' && i % 2 === 0) {
      const subAz = az + (i % 4 === 0 ? 0.58 : -0.58);
      const subTilt = Math.min(1.18, tilt + 0.16);
      const subLen = len * 0.58;
      const sx = dirX * len * 0.60;
      const sy = dirY * len * 0.60;
      const sz = zStart + dirZ * len * 0.60;
      const sdx = Math.sin(subTilt) * Math.cos(subAz);
      const sdy = Math.sin(subTilt) * Math.sin(subAz);
      const sdz = Math.cos(subTilt);
      limbs.push({
        level: 2,
        az: subAz,
        tilt: subTilt,
        len: subLen,
        rBottom: spec.trunkR1 * 0.48,
        rTop: spec.trunkR1 * 0.18,
        startX: sx,
        startY: sy,
        startZ: sz,
        tipX: sx + sdx * subLen,
        tipY: sy + sdy * subLen,
        tipZ: sz + sdz * subLen,
        dirX: sdx,
        dirY: sdy,
        dirZ: sdz,
      });
    }
  }
  return limbs;
}

export function computeLeafCardPlacements(species = 'sombra', seedInt = 1) {
  const spec = TREE_SPECIES[species] || TREE_SPECIES.sombra;
  const cards = [];
  if (species === 'palmeira') {
    for (let i = 0; i < spec.cardCount; i++) {
      const az = (i / spec.cardCount) * Math.PI * 2 + (unitRand(seedInt * 17 + i) - 0.5) * 0.18;
      const droop = i % 3 === 0 ? 0.42 : i % 3 === 1 ? 0.72 : 1.02;
      cards.push({
        x: Math.cos(az) * 0.08,
        y: Math.sin(az) * 0.08,
        z: spec.crownBaseZ + (i % 3 === 0 ? 0.18 : 0.02),
        az,
        droop,
        w: 0.92,
        h: spec.cardSize * (0.92 + unitRand(seedInt * 31 + i) * 0.22),
      });
    }
    return cards;
  }

  const limbs = computeBranchedLimbSpecs(species, seedInt);
  let idx = 0;
  for (const lb of limbs) {
    // 2 planos cruzados na ponta de cada galho criam volume sem aspecto esférico
    for (let p = 0; p < 2; p++) {
      const rJ = unitRand(seedInt * 109 + idx * 19);
      const sz = spec.cardSize * (lb.level === 2 ? 0.76 : 0.92) * (0.86 + rJ * 0.26);
      cards.push({
        x: lb.tipX * (0.86 + rJ * 0.18),
        y: lb.tipY * (0.86 + rJ * 0.18),
        z: lb.tipZ + (p === 0 ? 0.22 : -0.05) + (species === 'amendoeira' ? 0.0 : 0.18),
        yaw: lb.az + p * 1.18 + (rJ - 0.5) * 0.5,
        pitch: species === 'amendoeira' ? (1.18 + (rJ - 0.5) * 0.35) : (0.58 + p * 0.48 + (rJ - 0.5) * 0.3),
        roll: (unitRand(seedInt * 139 + idx * 7) - 0.5) * 0.5,
        w: sz * (species === 'amendoeira' ? 1.24 : 1.06),
        h: sz * (species === 'amendoeira' ? 0.98 : 0.95),
        shade: 0.84 + rJ * 0.26,
      });
      idx++;
    }
  }
  // Camada superior central preenchendo a copa
  const topExtras = Math.max(2, spec.cardCount - cards.length);
  for (let k = 0; k < topExtras; k++) {
    const az = (k / topExtras) * Math.PI * 2 + unitRand(seedInt * 79 + k) * 0.7;
    const rad = spec.crownSpread * (k === 0 ? 0.12 : 0.34);
    const sz = spec.cardSize * (k === 0 ? 1.08 : 0.90);
    cards.push({
      x: Math.cos(az) * rad,
      y: Math.sin(az) * rad,
      z: spec.crownBaseZ + spec.limbLen * (species === 'amendoeira' ? 0.48 : 0.72) + (k % 2) * 0.26,
      yaw: az,
      pitch: species === 'amendoeira' ? 1.28 : 0.72 + (k % 2) * 0.45,
      roll: (k - topExtras * 0.5) * 0.18,
      w: sz * 1.12,
      h: sz * 0.95,
      shade: 0.94 + (k % 2) * 0.14,
    });
  }
  return cards;
}
