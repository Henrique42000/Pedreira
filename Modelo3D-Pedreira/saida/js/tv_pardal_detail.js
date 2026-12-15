import * as THREE from 'three';

export const CUSTOM_TV_PARDAL_BIDS = new Set([
  'gp1k_28720',
  'gp1k_28703',
  'gp1k_28705',
  'gp1k_28706',
  'gp1k_28678',
  'gp1k_79417',
]);

// Fotos multi-ângulo e multi-ano (2012, 2022, 2023, 2025) verificadas no Street View para cada imóvel da Travessa Pardal
export const TV_PARDAL_PHOTO_SETS = {
  gp1k_28720: [
    {
      url: 'referencias_satelite/tv_pardal_estudo/02_br_corner_north_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Esquina MG-462 × Tv. Pardal',
      panoId: 'qJztbSTqHEHJdoHhDRxfAA',
      heading: 209,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/16_br_south_to_28720_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Vista Frontal Sul (MG-462)',
      panoId: '72YW4mf47xP-EQgJF7KCjw',
      heading: 317,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/01_br_mouth_2012.jpg',
      dateLabel: '2012-01',
      source: 'Street View Histórico · Esquina 189 (2012)',
      panoId: 'TOLUb7WxdSw--vmnFzDfwg',
      heading: 244,
    },
  ],
  gp1k_28703: [
    {
      url: 'referencias_satelite/tv_pardal_estudo/08_tv_mid_north_28703_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Bar Sinuca & Sobrado (Tv. Pardal, 20)',
      panoId: 'FBQRZM962dJDulUsIC3pPg',
      heading: 24,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/04_tv_low_north_28720_28703_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Casa nº 20 Ala Leste',
      panoId: 'IDdiiVFIJyaFvNWVFluUMg',
      heading: 3,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/18_tv_low_north_2023.jpg',
      dateLabel: '2023-08',
      source: 'Street View Histórico · Casa nº 20 (2023)',
      panoId: 'WWqPnFN4gBiWlkyMTrKgUg',
      heading: 28,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/09_tv_mid_north_28703_2022.jpg',
      dateLabel: '2022-05',
      source: 'Street View Histórico · Telhado e nº 20 (2022)',
      panoId: 'txf1PECC_3r5J8HmbCM6Fw',
      heading: 10,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/10_tv_mid_north_28703_2012.jpg',
      dateLabel: '2012-01',
      source: 'Street View Histórico · Fachada Original (2012)',
      panoId: 'GMQstJVsFIR62Q2R-tO7NA',
      heading: 18,
    },
  ],
  gp1k_28705: [
    {
      url: 'referencias_satelite/tv_pardal_estudo/11_tv_mid_nw_28705_28706_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Sobrado Varanda & Telhado Cerâmico',
      panoId: 'FBQRZM962dJDulUsIC3pPg',
      heading: 317,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/07_tv_low_west_up_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Subida Tv. Pardal',
      panoId: 'IDdiiVFIJyaFvNWVFluUMg',
      heading: 245,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/12_tv_top_east_down_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Vista da Esquina Periquito',
      panoId: 'X45NYXK4HKMxhsR8QpeB2w',
      heading: 82,
    },
  ],
  gp1k_28706: [
    {
      url: 'referencias_satelite/tv_pardal_estudo/17_periquito_to_28706_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Fachada Rua Periquito & Oratório',
      panoId: 'HBSh-AmxHCD83jTZ7BU5EA',
      heading: 108,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/13_tv_top_ne_28706_28705_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Placa Rua Periquito & Portão Branco',
      panoId: 'X45NYXK4HKMxhsR8QpeB2w',
      heading: 27,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/14_tv_top_ne_28706_28705_2012.jpg',
      dateLabel: '2012-01',
      source: 'Street View Histórico · Obra em Tijolo (2012)',
      panoId: 'cQxWOQW27LnlwjmhtXt52w',
      heading: 31,
    },
  ],
  gp1k_28678: [
    {
      url: 'referencias_satelite/tv_pardal_estudo/02b_br_south_corner_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Esquina Sul MG-462 × Tv. Pardal',
      panoId: '72YW4mf47xP-EQgJF7KCjw',
      heading: 320,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/15_br_north_to_28678_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Vista Norte da Rodovia',
      panoId: 'qJztbSTqHEHJdoHhDRxfAA',
      heading: 189,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/06_tv_low_east_br_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Descida Tv. Pardal para MG-462',
      panoId: 'IDdiiVFIJyaFvNWVFluUMg',
      heading: 77,
    },
  ],
  gp1k_79417: [
    {
      url: 'referencias_satelite/tv_pardal_estudo/03_tv_low_south_28678_79417_2025.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Sobrado Tijolo & Grades (Tv. Pardal)',
      panoId: 'IDdiiVFIJyaFvNWVFluUMg',
      heading: 124,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/19_tv_low_south_2023.jpg',
      dateLabel: '2023-08',
      source: 'Street View Histórico · Garagem & Laje (2023)',
      panoId: 'WWqPnFN4gBiWlkyMTrKgUg',
      heading: 138,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/03b_tv_low_south_2022.jpg',
      dateLabel: '2022-05',
      source: 'Street View Histórico · Faixa de Tijolo (2022)',
      panoId: 'Tnou6BkdDKNvMYqaNrLd_g',
      heading: 151,
    },
    {
      url: 'referencias_satelite/tv_pardal_estudo/01_br_mouth_2012.jpg',
      dateLabel: '2012-01',
      source: 'Street View Histórico · Varanda Antiga (2012)',
      panoId: 'TOLUb7WxdSw--vmnFzDfwg',
      heading: 244,
    },
  ],
};

function pseudoRand(i) {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function createMaterialLibrary(renderer) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const makeMat = (hex, rough = 0.86, metal = 0.0) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      roughness: rough,
      metalness: Math.min(0.25, metal),
    });

  const makeTex = (w, h, drawFn, repX = 1, repY = 1) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    drawFn(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    tex.anisotropy = maxAniso;
    return tex;
  };

  const makeBumpTex = (w, h, drawFn, repX = 1, repY = 1) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    drawFn(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    tex.anisotropy = maxAniso;
    return tex;
  };

  const brickTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#bd5838';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 26) {
      const sh = ((y / 26) % 2) * 28;
      for (let x = -28 + sh; x < w; x += 56) {
        const d = ((x * 7 + y * 13) % 18) - 9;
        ctx.fillStyle = `rgb(${192 + d},${92 + Math.round(d * 0.5)},${56 + Math.round(d * 0.3)})`;
        ctx.fillRect(x + 2, y + 2, 52, 21);
        ctx.fillStyle = 'rgba(255,220,190,0.09)';
        ctx.fillRect(x + 5, y + 6, 46, 2);
        ctx.fillRect(x + 5, y + 14, 46, 2);
      }
      ctx.fillStyle = 'rgba(204,194,182,0.58)';
      ctx.fillRect(0, y, w, 3);
    }
  }, 0.52, 0.52);

  const brickBump = makeBumpTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#909090';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 26) {
      const sh = ((y / 26) % 2) * 28;
      ctx.fillStyle = '#505050';
      ctx.fillRect(0, y, w, 3);
      for (let x = -28 + sh; x < w; x += 56) {
        ctx.fillStyle = '#d4d4d4';
        ctx.fillRect(x + 2, y + 3, 52, 20);
      }
    }
  }, 0.52, 0.52);

  const blockTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#938e85';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 28) {
      const sh = ((y / 28) % 2) * 32;
      for (let x = -32 + sh; x < w; x += 64) {
        const v = ((x * 5 + y * 11) % 18) - 9;
        ctx.fillStyle = `rgb(${144 + v},${140 + v},${132 + v})`;
        ctx.fillRect(x + 2, y + 2, 60, 24);
      }
      ctx.fillStyle = 'rgba(55,52,48,0.45)';
      ctx.fillRect(0, y, w, 3);
    }
    ctx.fillStyle = 'rgba(35,34,30,0.16)';
    ctx.fillRect(0, h - 42, w, 42);
  }, 0.45, 0.45);

  const makeStucco = (baseHex) =>
    makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4200; i++) {
        const rx = Math.floor(pseudoRand(i * 2 + 1) * w);
        const ry = Math.floor(pseudoRand(i * 2 + 2) * h);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(42,38,32,0.032)';
        ctx.fillRect(rx, ry, 2, 2);
      }
    }, 0.42, 0.42);

  const stuccoCream = new THREE.MeshStandardMaterial({
    map: makeStucco('#e5cf94', '#a79573', 0.18),
    roughness: 0.88,
  });
  const stuccoMint = new THREE.MeshStandardMaterial({
    map: makeStucco('#cdddb8', '#8e9e80', 0.14),
    roughness: 0.86,
  });
  const stuccoWeatheredGray = new THREE.MeshStandardMaterial({
    map: makeStucco('#8f8b83', '#635f59', 0.24),
    roughness: 0.92,
  });
  const stuccoWarmBeige = new THREE.MeshStandardMaterial({
    map: makeStucco('#d9cbb8', '#786f64', 0.22),
    roughness: 0.89,
  });
  const stuccoSmoothPlaster = new THREE.MeshStandardMaterial({
    map: makeStucco('#cec7bc', '#a69e92', 0.12),
    roughness: 0.86,
  });

  const fibroTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7b8087';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(x, 0, 3, h);
      ctx.fillStyle = 'rgba(22,26,30,0.14)';
      ctx.fillRect(x + 4, 0, 3, h);
    }
    for (let i = 0; i < 900; i++) {
      const rx = Math.floor(pseudoRand(i * 3 + 7) * w);
      const ry = Math.floor(pseudoRand(i * 3 + 9) * h);
      ctx.fillStyle = 'rgba(38,40,44,0.07)';
      ctx.fillRect(rx, ry, 3, 3);
    }
  }, 3.5, 2.5);

  const tileRoofTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b45232';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 22) {
      ctx.fillStyle = 'rgba(70,22,12,0.28)';
      ctx.fillRect(0, y, w, 4);
      for (let x = 0; x < w; x += 20) {
        ctx.fillStyle = (x + y) % 40 === 0 ? 'rgba(255,185,140,0.15)' : 'rgba(90,32,18,0.15)';
        ctx.fillRect(x + 2, y + 4, 15, 16);
      }
    }
  }, 2.4, 2.0);

  const diamondGrilleTex = makeTex(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#1c2630';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(96, 138, 172, 0.28)';
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#9aa4ad';
    ctx.lineWidth = 4;
    for (let x = -h; x < w + h; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h * 0.72, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + h * 0.72, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.strokeStyle = '#758088';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });

  const barredOpeningTex = makeTex(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#1b2b28';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(130, 168, 152, 0.22)';
    ctx.fillRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#d4ded9';
    for (let x = 14; x < w - 10; x += 18) {
      ctx.fillRect(x, 0, 5, h);
    }
    ctx.fillStyle = '#8fa399';
    ctx.fillRect(0, 0, w, 7);
    ctx.fillRect(0, h - 7, w, 7);
  });

  const alumWindowTex = makeTex(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#20303e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(145, 198, 238, 0.40)';
    ctx.fillRect(8, 8, w * 0.46 - 8, h - 16);
    ctx.fillRect(w * 0.54, 8, w * 0.46 - 8, h - 16);
    ctx.fillStyle = '#cfd8df';
    ctx.fillRect(0, 0, w, 6);
    ctx.fillRect(0, h - 6, w, 6);
    ctx.fillRect(0, 0, 6, h);
    ctx.fillRect(w - 6, 0, 6, h);
    ctx.fillRect(w * 0.5 - 4, 0, 8, h);
  });

  const corrugatedBrownGateTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5d3e31';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 14) {
      ctx.fillStyle = 'rgba(255,220,200,0.08)';
      ctx.fillRect(x, 0, 5, h);
      ctx.fillStyle = 'rgba(25,12,8,0.26)';
      ctx.fillRect(x + 7, 0, 5, h);
    }
    ctx.strokeStyle = '#3c271d';
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });

  const corrugatedWhiteGateTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#dcdad2';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(x, 0, 7, h);
      ctx.fillStyle = 'rgba(90,90,85,0.22)';
      ctx.fillRect(x + 8, 0, 6, h);
    }
    ctx.fillStyle = '#9ca1a6';
    ctx.fillRect(0, 0, w, 8);
  });

  const streetSignTex = (line1, line2) =>
    makeTex(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#14448e';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 32px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(line1, 18, 52);
      ctx.font = '600 18px sans-serif';
      ctx.fillText(line2, 18, 92);
    });

  const number20Tex = makeTex(128, 96, (ctx, w, h) => {
    ctx.fillStyle = '#e5cf94';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2d2a24';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#1d1b18';
    ctx.font = '700 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('20', w * 0.5, h * 0.54);
  });

  const cocaSignTex = makeTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#c41e25';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, w * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BAR', w * 0.5, h * 0.52);
  });

  return {
    matFoundation: makeMat(0x5d5a54, 0.94),
    matConcrete: makeMat(0x9b978f, 0.90),
    matConcreteDark: makeMat(0x6e6c67, 0.90),
    matBrick: new THREE.MeshStandardMaterial({ map: brickTex, bumpMap: brickBump, bumpScale: 0.04, roughness: 0.90 }),
    matBlock: new THREE.MeshStandardMaterial({ map: blockTex, roughness: 0.92 }),
    stuccoCream,
    stuccoMint,
    stuccoWeatheredGray,
    stuccoWarmBeige,
    stuccoSmoothPlaster,
    matFibro: new THREE.MeshStandardMaterial({ map: fibroTex, roughness: 0.86, side: THREE.DoubleSide }),
    matTileRoof: new THREE.MeshStandardMaterial({ map: tileRoofTex, roughness: 0.82, side: THREE.DoubleSide }),
    matDiamondGrille: new THREE.MeshStandardMaterial({ map: diamondGrilleTex, roughness: 0.42, metalness: 0.22 }),
    matBarredOpening: new THREE.MeshStandardMaterial({ map: barredOpeningTex, roughness: 0.45, metalness: 0.20 }),
    matAlumWindow: new THREE.MeshStandardMaterial({ map: alumWindowTex, roughness: 0.25, metalness: 0.24 }),
    matBrownGate: new THREE.MeshStandardMaterial({ map: corrugatedBrownGateTex, roughness: 0.68, metalness: 0.18 }),
    matWhiteGate: new THREE.MeshStandardMaterial({ map: corrugatedWhiteGateTex, roughness: 0.60, metalness: 0.20 }),
    matGreenTrim: makeMat(0x1f5c3a, 0.72, 0.12),
    matBlackSteel: makeMat(0x23272d, 0.55, 0.22),
    matGalvMetal: makeMat(0xb6bec6, 0.48, 0.24),
    matWhitePvc: makeMat(0xebeff2, 0.45),
    matBlueTank: makeMat(0x1969ad, 0.45, 0.06),
    matPoolFelt: makeMat(0x136f45, 0.90),
    matPoolFrame: makeMat(0x7c2d1d, 0.65),
    matBarInterior: makeMat(0x1a1e1c, 0.95),
    matChalkboard: makeMat(0x182b24, 0.88),
    matSignPeriquito: new THREE.MeshStandardMaterial({ map: streetSignTex('Rua Periquito', 'Pedreira · CEP 35900-419'), roughness: 0.38, metalness: 0.18 }),
    matSignPardal: new THREE.MeshStandardMaterial({ map: streetSignTex('Tv. Pardal', 'Pedreira · Itabira'), roughness: 0.38, metalness: 0.18 }),
    matNumber20: new THREE.MeshStandardMaterial({ map: number20Tex, roughness: 0.86 }),
    matBarSign: new THREE.MeshStandardMaterial({ map: cocaSignTex, roughness: 0.36, metalness: 0.20 }),
  };
}

// Cria referencial onde +u = A->B e +v = SEMPRE para dentro do lote (em direção a lotX, lotY); -v = para a rua!
function makeWallFrame(ax, ay, bx, by, lotX, lotY) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  let nx = -uy;
  let ny = ux;
  const midX = 0.5 * (ax + bx);
  const midY = 0.5 * (ay + by);
  if ((lotX - midX) * nx + (lotY - midY) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return { ax, ay, bx, by, len, ux, uy, nx, ny };
}

// Caixa exata nos eixos (u, v, z) via matriz 3D ortonormal (funciona para qualquer orientação de +v!)
function addFrameBox(parent, frame, u0, u1, v0, v1, z0, z1, mat, cast = true) {
  const cu = 0.5 * (u0 + u1);
  const cv = 0.5 * (v0 + v1);
  const wx = frame.ax + frame.ux * cu + frame.nx * cv;
  const wy = frame.ay + frame.uy * cu + frame.ny * cv;
  const wU = Math.max(0.03, Math.abs(u1 - u0));
  const wV = Math.max(0.03, Math.abs(v1 - v0));
  const hZ = Math.max(0.03, Math.abs(z1 - z0));
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(wU, wV, hZ), mat);
  mesh.position.set(wx, wy, 0.5 * (z0 + z1));
  const m4 = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(frame.ux, frame.uy, 0),
    new THREE.Vector3(frame.nx, frame.ny, 0),
    new THREE.Vector3(0, 0, 1)
  );
  mesh.quaternion.setFromRotationMatrix(m4);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Prisma exato inclinado de telhado: v0 fica em zFront (beiral), v1 fica em zBack (cumeeira), espessura thick
function addSlopedSlabRoof(parent, frame, u0, u1, v0, v1, zBack, zFront, thick, mat) {
  const pt = (u, v, z) => [frame.ax + frame.ux * u + frame.nx * v, frame.ay + frame.uy * u + frame.ny * v, z];
  const halfT = thick * 0.5;
  // 8 cantos: 0..3 inferior, 4..7 superior
  const p = [
    pt(u0, v0, zFront - halfT), // 0: front-left-bot
    pt(u1, v0, zFront - halfT), // 1: front-right-bot
    pt(u1, v1, zBack - halfT),  // 2: back-right-bot
    pt(u0, v1, zBack - halfT),  // 3: back-left-bot
    pt(u0, v0, zFront + halfT), // 4: front-left-top
    pt(u1, v0, zFront + halfT), // 5: front-right-top
    pt(u1, v1, zBack + halfT),  // 6: back-right-top
    pt(u0, v1, zBack + halfT),  // 7: back-left-top
  ];
  const wU = Math.max(0.5, Math.abs(u1 - u0));
  const wV = Math.max(0.5, Math.abs(v1 - v0));
  const uvs = [
    [0, 0], [wU, 0], [wU, wV], [0, wV],
    [0, 0], [wU, 0], [wU, wV], [0, wV],
  ];
  const pos = [];
  const uvArr = [];
  const idx = [];
  const addQuad = (a, b, c, d) => {
    const base = pos.length / 3;
    for (const k of [a, b, c, d]) {
      pos.push(p[k][0], p[k][1], p[k][2]);
      uvArr.push(uvs[k][0] * 0.22, uvs[k][1] * 0.22);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  addQuad(4, 5, 6, 7); // topo
  addQuad(3, 2, 1, 0); // baixo
  addQuad(0, 1, 5, 4); // frente
  addQuad(2, 3, 7, 6); // trás
  addQuad(3, 0, 4, 7); // esq
  addQuad(1, 2, 6, 5); // dir

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addPolyExtrude(parent, pts, zBot, zTop, mat) {
  if (!pts || pts.length < 3) return null;
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.1, zTop - zBot), bevelEnabled: false });
  const m = new THREE.Mesh(geo, mat);
  m.position.z = zBot;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addWaterTank(parent, x, y, zBase, mats) {
  const pad = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.24), mats.matConcrete);
  pad.position.set(x, y, zBase + 0.12);
  pad.castShadow = true;
  parent.add(pad);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.55, 0.96, 14), mats.matBlueTank);
  cyl.rotation.x = Math.PI / 2;
  cyl.position.set(x, y, zBase + 0.72);
  cyl.castShadow = true;
  parent.add(cyl);
}

export function buildTravessaPardalShowcase({
  group,
  furnitureGroup,
  sampleElev,
  renderer,
  allFrontWalls,
  buildingRegistry,
  pickEntries,
  entryByBid,
}) {
  const mats = createMaterialLibrary(renderer);
  const showcaseGroup = new THREE.Group();
  showcaseGroup.name = 'travessa_pardal_detalhamento_3d';

  const registerCustomWallAndPick = (bId, pts, frontWallSpec, zSill, wallH, defaultRoofType, defaultRoofHex) => {
    allFrontWalls.push({
      id: bId,
      wallKey: `${bId}_front`,
      buildingId: bId,
      isCorner: false,
      isPriorityNeighborhood: true,
      isCustom3D: true,
      ...frontWallSpec,
      zSill,
      h: wallH,
      streetName: frontWallSpec.streetName || 'Travessa Pardal',
    });

    const ent = entryByBid.get(bId);
    const ax = ent?.ax || { cx: frontWallSpec.midX, cy: frontWallSpec.midY, lenU: 6.5, lenV: 5.5, ux: 1, uy: 0 };
    if (buildingRegistry) {
      buildingRegistry.set(bId, {
        bId,
        pts,
        ax,
        zFound: zSill - 1.8,
        zSill,
        defaultH: wallH,
        defaultBay: 0,
        defaultIsColonial: defaultRoofType === 'colonial',
        defaultRoofType,
        defaultRoofHex,
        defaultHasFence: true,
        streetName: frontWallSpec.streetName || 'Travessa Pardal',
        areaM2: ent?.areaM2 || 65,
        isGeoportal: true,
        isCustom3D: true,
        frontWall: { buildingId: bId, streetName: frontWallSpec.streetName || 'Travessa Pardal', midX: frontWallSpec.midX, midY: frontWallSpec.midY },
        slices: [],
      });
    }
    if (pickEntries) {
      pickEntries.push({
        bId,
        cx: ax.cx,
        cy: ax.cy,
        zSill,
        h: wallH,
        lenU: Math.max(2.6, ax.lenU),
        lenV: Math.max(2.6, ax.lenV),
        yaw: Math.atan2(ax.uy, ax.ux),
      });
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. ESQUINA NORTE BR × TRAVESSA PARDAL (gp1k_28720 — 2 pav. tijolo aparente + muro de blocos)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const bId = 'gp1k_28720';
    const g28720 = new THREE.Group();
    g28720.name = 'casa_28720_esquina_br_norte';
    const f = makeWallFrame(-192.64, 207.91, -187.59, 210.81, -191.5, 214.5); // +v aponta NW para dentro do lote!
    const zMin = Math.min(sampleElev(-193.6, 208.1), sampleElev(-187.5, 210.5), sampleElev(-191.5, 215.5));
    const zFound = zMin - 1.8;
    const zGround = sampleElev(-190.8, 211.0) + 0.14;
    const zSlab2 = zGround + 2.95;
    const zTop = zSlab2 + 2.85;

    const polyPts = entryByBid.get(bId)?.pts || [
      [-193.74, 210.81], [-195.07, 210.36], [-195.36, 211.17], [-197.14, 216.16],
      [-190.17, 218.28], [-187.59, 210.81], [-192.64, 207.91],
    ];
    addPolyExtrude(g28720, polyPts, zFound, zGround + 0.05, mats.matFoundation);
    addPolyExtrude(g28720, polyPts, zGround, zSlab2, mats.stuccoSmoothPlaster);
    addPolyExtrude(g28720, polyPts, zSlab2, zTop, mats.matBrick);
    // Cinta da laje intermediária e superior ao longo da fachada frontal (-v = fora)
    addFrameBox(g28720, f, -0.05, f.len + 0.05, -0.10, 0.30, zSlab2 - 0.14, zSlab2 + 0.06, mats.matConcrete);
    addFrameBox(g28720, f, -0.05, f.len + 0.05, -0.10, 0.30, zTop - 0.12, zTop + 0.06, mats.matConcrete);

    // Portão metálico marrom ondulado da garagem voltado à esquina da BR/Tv. Pardal (-v é frente)
    addFrameBox(g28720, f, 3.05, 5.45, -0.08, 0.08, zGround + 0.05, zGround + 2.45, mats.matBrownGate);
    addFrameBox(g28720, f, 2.90, 3.06, -0.16, 0.10, zGround, zGround + 2.55, mats.matConcrete);
    addFrameBox(g28720, f, 5.44, 5.62, -0.16, 0.10, zGround, zGround + 2.55, mats.matConcrete);
    // Janelas superiores escuras na alvenaria de tijolo
    addFrameBox(g28720, f, 0.95, 2.15, -0.08, 0.08, zSlab2 + 1.05, zSlab2 + 2.15, mats.matAlumWindow);
    addFrameBox(g28720, f, 3.65, 4.95, -0.08, 0.08, zSlab2 + 1.05, zSlab2 + 2.20, mats.matAlumWindow);

    // Muro frontal de blocos aparentes acompanhando a esquina da BR/Travessa Pardal e fechando até o nº 20
    const wallPts = [
      [-195.4, 207.0, -193.2, 207.7],
      [-193.2, 207.7, -190.4, 209.0],
      [-190.4, 209.0, -187.5, 210.3],
      [-187.5, 210.3, -187.0, 213.2],
    ];
    for (const [ax, ay, bx, by] of wallPts) {
      const wf = makeWallFrame(ax, ay, bx, by, -191.5, 214.5);
      const za = sampleElev(ax, ay) + 0.10;
      const zb = sampleElev(bx, by) + 0.10;
      addFrameBox(g28720, wf, 0, wf.len, -0.12, 0.12, Math.min(za, zb) - 0.6, 0.5 * (za + zb) + 2.25, mats.matBlock);
      addFrameBox(g28720, wf, 0, wf.len, -0.13, 0.13, 0.5 * (za + zb) + 2.22, 0.5 * (za + zb) + 2.55, mats.matBrick);
    }
    // Placa azul "Tv. Pardal" na quina da BR + condutor galvanizado
    addFrameBox(g28720, f, 5.1, 5.75, -0.20, -0.08, zGround + 1.95, zGround + 2.28, mats.matSignPardal);
    addFrameBox(g28720, f, 0.02, 0.12, -0.18, -0.04, zGround, zTop, mats.matGalvMetal);

    // Telhado fibrocimento sobre a casa (+v = 0..6.4 para dentro do lote!) + caixa d'água azul
    addSlopedSlabRoof(g28720, f, -0.3, f.len + 0.2, -0.25, 6.5, zTop + 0.42, zTop + 0.05, 0.12, mats.matFibro);
    addWaterTank(g28720, -191.6, 214.0, zTop + 0.26, mats);

    showcaseGroup.add(g28720);
    registerCustomWallAndPick(
      bId,
      polyPts,
      { a: [-192.64, 207.91], b: [-187.59, 210.81], nx: -f.nx, ny: -f.ny, midX: -190.1, midY: 209.4, za: zGround, zb: zGround },
      zGround,
      zTop - zGround,
      'fibrocimento',
      '#7b8087'
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. CASA Nº 20 + BAR / SINUCA & SOBRADO (gp1k_28703 — Travessa Pardal Norte)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const bId = 'gp1k_28703';
    const g28703 = new THREE.Group();
    g28703.name = 'casa_28703_bar_sinuca_n20';

    // Ala Leste: Casa nº 20 — +v aponta NW para dentro do lote (-198.8, 209.5)
    const fEast = makeWallFrame(-201.1, 204.91, -195.32, 206.96, -198.8, 209.5);
    const zE0 = sampleElev(-201.1, 204.91);
    const zE1 = sampleElev(-195.32, 206.96);
    const zEBase = Math.min(zE0, zE1) + 0.12;
    const zEFound = zEBase - 1.8;
    const zERoofFront = zEBase + 2.88;
    const zERoofBack = zEBase + 3.45;

    // Corpo térreo nº 20 (profundidade 4.7m dentro do lote, nunca na rua!)
    addFrameBox(g28703, fEast, 0.0, 5.95, 0.0, 4.7, zEFound, zEBase + 0.05, mats.matFoundation);
    addFrameBox(g28703, fEast, 0.0, 5.95, 0.0, 4.7, zEBase, zERoofFront, mats.stuccoCream);
    // Janela direita com grade losangular na fachada voltada à Travessa Pardal (-v)
    addFrameBox(g28703, fEast, 3.85, 5.45, -0.07, 0.06, zEBase + 0.92, zEBase + 2.25, mats.matDiamondGrille);
    // Pilar padrão CEMIG fino + caixa de medidor + placa "20"
    addFrameBox(g28703, fEast, 2.82, 3.04, -0.18, 0.06, zEBase - 0.1, zERoofFront + 1.45, mats.matConcreteDark);
    addFrameBox(g28703, fEast, 2.76, 3.08, -0.25, -0.15, zEBase + 1.12, zEBase + 1.52, mats.matGalvMetal);
    addFrameBox(g28703, fEast, 2.38, 2.78, -0.06, 0.02, zEBase + 2.02, zEBase + 2.34, mats.matNumber20);
    // Abertura esquerda da varanda/garagem gradeada
    addFrameBox(g28703, fEast, 0.42, 2.32, -0.06, 0.08, zEBase + 0.88, zEBase + 2.38, mats.matBarredOpening);
    addFrameBox(g28703, fEast, 0.38, 2.36, -0.09, 0.03, zEBase + 0.82, zEBase + 0.90, mats.matConcreteDark);
    // Calha galvanizada frontal + condutor lateral + telhado fibrocimento inclinado para o lote
    addFrameBox(g28703, fEast, -0.10, 6.02, -0.25, -0.02, zERoofFront - 0.08, zERoofFront + 0.06, mats.matGalvMetal);
    addFrameBox(g28703, fEast, 5.75, 5.88, -0.16, -0.04, zEBase - 0.1, zERoofFront, mats.matGalvMetal);
    addSlopedSlabRoof(g28703, fEast, -0.12, 6.05, -0.22, 4.9, zERoofBack, zERoofFront, 0.10, mats.matFibro);

    // Ala Oeste: Bar / Sinuca + Sobrado 2 pavimentos — +v aponta NW para dentro do lote (-204.5, 209.5)
    const fWest = makeWallFrame(-205.41, 203.83, -201.1, 204.91, -204.5, 209.5);
    const zW0 = sampleElev(-205.41, 203.83);
    const zW1 = sampleElev(-201.1, 204.91);
    const zWBase = Math.max(zW0, zW1) - 0.08;
    const zWSlab = zWBase + 3.08;
    const zWTop = zWSlab + 2.98;

    // Térreo do Bar: alvenaria dentro do lote (v: 0.25 .. 6.2), fachada para a rua
    addFrameBox(g28703, fWest, 0.0, 4.44, 0.25, 6.2, zEFound, zWBase + 0.05, mats.matFoundation);
    addFrameBox(g28703, fWest, 0.0, 0.62, 0.25, 6.2, zWBase, zWSlab, mats.stuccoMint); // Pilar esquerdo
    addFrameBox(g28703, fWest, 3.25, 4.44, 0.25, 6.2, zWBase, zWSlab, mats.stuccoMint); // Parede direita
    addFrameBox(g28703, fWest, 0.62, 3.25, 1.55, 6.2, zWBase, zWSlab, mats.matBarInterior); // Recinto escuro interno
    addFrameBox(g28703, fWest, 0.0, 4.44, 0.25, 1.55, zWSlab - 0.58, zWSlab, mats.stuccoMint); // Verga superior
    addFrameBox(g28703, fWest, 0.62, 3.25, 0.20, 0.30, zWSlab - 0.34, zWSlab - 0.06, mats.matBrick); // Friso de tijolinho
    // Mesa de sinuca verde 3D dentro da abertura do bar!
    addFrameBox(g28703, fWest, 1.05, 2.85, 0.55, 1.45, zWBase + 0.68, zWBase + 0.84, mats.matPoolFrame);
    addFrameBox(g28703, fWest, 1.13, 2.77, 0.62, 1.38, zWBase + 0.84, zWBase + 0.89, mats.matPoolFelt);
    // Toldo metálico inclinado sobre a porta do bar (v: -0.45 .. 0.28) + placa redonda + lousa preta
    addSlopedSlabRoof(g28703, fWest, 0.55, 3.35, -0.45, 0.28, zWBase + 2.38, zWBase + 2.15, 0.06, mats.matFibro);
    addFrameBox(g28703, fWest, 3.38, 4.18, 0.19, 0.26, zWBase + 0.95, zWBase + 1.85, mats.matChalkboard);
    addFrameBox(g28703, fWest, 4.22, 4.28, -0.02, 0.25, zWBase + 1.94, zWBase + 2.02, mats.matBlackSteel);
    const barSign = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 16), mats.matBarSign);
    barSign.position.set(
      fWest.ax + fWest.ux * 4.25 + fWest.nx * -0.02,
      fWest.ay + fWest.uy * 4.25 + fWest.ny * -0.02,
      zWBase + 1.98
    );
    barSign.castShadow = true;
    g28703.add(barSign);

    // 2º Pavimento (Sobrado acima do Bar): corpo recuado (v: 0.95 .. 6.2) + sacada em balanço (v: -0.58 .. 0.95)
    addFrameBox(g28703, fWest, 0.0, 4.44, 0.95, 6.2, zWSlab, zWTop, mats.stuccoSmoothPlaster);
    addFrameBox(g28703, fWest, -0.02, 0.22, 0.90, 6.2, zWSlab, zWTop, mats.matBrick); // Oitão tijolo oeste
    addFrameBox(g28703, fWest, 4.22, 4.46, 0.90, 6.2, zWSlab, zWTop, mats.matBrick); // Oitão tijolo leste
    addFrameBox(g28703, fWest, 1.0, 3.1, 0.88, 1.02, zWSlab + 1.0, zWSlab + 2.25, mats.matAlumWindow);
    // Laje da sacada + forro cerâmico + pilares + guarda-corpo preto
    addFrameBox(g28703, fWest, 0.0, 4.44, -0.58, 0.98, zWSlab - 0.14, zWSlab + 0.06, mats.matConcrete);
    addFrameBox(g28703, fWest, 0.12, 4.32, -0.50, 0.90, zWSlab - 0.17, zWSlab - 0.12, mats.matBrick);
    addFrameBox(g28703, fWest, 0.02, 0.22, -0.56, -0.36, zWSlab, zWTop, mats.matConcrete);
    addFrameBox(g28703, fWest, 4.22, 4.42, -0.56, -0.36, zWSlab, zWTop, mats.matConcrete);
    addFrameBox(g28703, fWest, 0.20, 4.24, -0.54, -0.48, zWSlab + 0.96, zWSlab + 1.04, mats.matBlackSteel);
    for (let px = 0.42; px <= 4.05; px += 0.34) {
      addFrameBox(g28703, fWest, px, px + 0.04, -0.54, -0.48, zWSlab + 0.05, zWSlab + 1.00, mats.matBlackSteel);
    }
    // Laje superior cobrindo a sacada + caixa d'água nos fundos do lote
    addFrameBox(g28703, fWest, -0.08, 4.52, -0.68, 6.25, zWTop - 0.05, zWTop + 0.14, mats.matConcrete);
    addWaterTank(g28703, -205.2, 209.2, zWTop + 0.14, mats);

    showcaseGroup.add(g28703);
    const polyPts28703 = entryByBid.get(bId)?.pts || [
      [-195.32, 206.96], [-201.1, 204.91], [-205.41, 203.83], [-210.43, 211.21], [-200.82, 212.46],
    ];
    registerCustomWallAndPick(
      bId,
      polyPts28703,
      { a: [-205.41, 203.83], b: [-195.32, 206.96], nx: -fWest.nx, ny: -fWest.ny, midX: -200.4, midY: 205.4, za: zWBase, zb: zEBase },
      zEBase,
      zWTop - zEBase,
      'fibrocimento',
      '#7b8087'
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. CASA DA VARANDA E TELHADO COLONIAL (gp1k_28705 — Norte Alto)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const bId = 'gp1k_28705';
    const g28705 = new THREE.Group();
    g28705.name = 'casa_28705_varanda_telhado_colonial';
    const f = makeWallFrame(-209.06, 202.91, -205.82, 204.43, -212.5, 210.5); // +v aponta NW para dentro do lote!
    const zBase = sampleElev(-207.5, 203.7) + 0.10;
    const zFound = zBase - 1.8;
    const zSlab2 = zBase + 3.05;
    const zTop = zSlab2 + 2.75;

    const polyPts = entryByBid.get(bId)?.pts || [
      [-205.82, 204.43], [-207.68, 203.26], [-209.06, 202.91], [-210.99, 205.41],
      [-218.42, 215.14], [-216.88, 220.68], [-210.43, 211.21],
    ];
    // Térreo em reboco cinza envelhecido + laje até zSlab2
    addPolyExtrude(g28705, polyPts, zFound, zBase + 0.05, mats.matFoundation);
    addPolyExtrude(g28705, polyPts, zBase, zSlab2, mats.stuccoWeatheredGray);
    // Janela gradeada verde + tubo PVC vertical na fachada voltada à Travessa Pardal (-v)
    addFrameBox(g28705, f, 0.70, 2.35, -0.07, 0.08, zBase + 1.05, zBase + 2.15, mats.matBarredOpening);
    addFrameBox(g28705, f, 3.05, 3.18, -0.20, -0.04, zBase - 0.1, zSlab2 + 0.85, mats.matWhitePvc);

    // Platibanda frontal da varanda do 2º pavimento + faixa verde no topo + muretas laterais
    addFrameBox(g28705, f, 0.0, f.len, 0.0, 0.24, zSlab2, zSlab2 + 0.88, mats.stuccoWeatheredGray);
    addFrameBox(g28705, f, 0.0, f.len, -0.02, 0.26, zSlab2 + 0.88, zSlab2 + 1.02, mats.matGreenTrim);
    addFrameBox(g28705, f, 0.0, 0.24, 0.20, 1.55, zSlab2, zTop, mats.matConcrete);
    addFrameBox(g28705, f, f.len - 0.24, f.len, 0.20, 1.55, zSlab2, zTop, mats.matConcrete);
    // Corpo recuado do 2º pavimento dentro do lote (v: 1.55 .. 9.6) + telhado cerâmico colonial
    addFrameBox(g28705, f, 0.05, f.len - 0.05, 1.55, 9.5, zSlab2, zTop, mats.stuccoSmoothPlaster);
    addSlopedSlabRoof(g28705, f, -0.15, f.len + 0.15, -0.18, 9.7, zTop + 0.85, zTop + 0.05, 0.14, mats.matTileRoof);

    showcaseGroup.add(g28705);
    registerCustomWallAndPick(
      bId,
      polyPts,
      { a: [-209.06, 202.91], b: [-205.82, 204.43], nx: -f.nx, ny: -f.ny, midX: -207.4, midY: 203.7, za: zBase, zb: zBase },
      zBase,
      zTop - zBase,
      'colonial',
      '#b45232'
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. ESQUINA RUA PERIQUITO × TRAVESSA PARDAL (gp1k_28706 — muro alto, portão branco & placa)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const bId = 'gp1k_28706';
    const g28706 = new THREE.Group();
    g28706.name = 'casa_28706_esquina_periquito_norte';
    const fTv = makeWallFrame(-215.4, 202.12, -210.99, 205.41, -218.0, 209.5); // +v aponta NW para dentro do lote!
    const fPer = makeWallFrame(-224.69, 209.78, -218.32, 202.27, -218.0, 209.5); // +v aponta NE para dentro do lote!
    const zCorner = sampleElev(-217.8, 202.2) + 0.12;
    const zFound = sampleElev(-211.0, 205.4) - 1.8;
    const zWallTop = zCorner + 3.85;
    const zVerandaTop = zWallTop + 2.35;

    const polyPts = entryByBid.get(bId)?.pts || [
      [-218.32, 202.27], [-224.69, 209.78], [-225.08, 210.3], [-218.42, 215.14],
      [-210.99, 205.41], [-215.4, 202.12], [-216.51, 203.62],
    ];
    addPolyExtrude(g28706, polyPts, zFound, zCorner + 0.05, mats.matFoundation);
    addPolyExtrude(g28706, polyPts, zCorner, zWallTop, mats.stuccoWeatheredGray);

    // Portão metálico branco estriado com trilho superior na quina Tv. Pardal (-v para fora, ancorado ao desnível da rua)
    addFrameBox(g28706, fTv, 0.25, 1.85, -0.09, 0.06, zCorner - 1.25, zCorner + 2.35, mats.matWhiteGate);
    addFrameBox(g28706, fTv, 0.10, 2.35, -0.14, 0.05, zCorner + 2.34, zCorner + 2.46, mats.matGalvMetal);

    // Placa azul oficial "Rua Periquito · CEP 35900-419" na esquina oeste + oratório embutido (-v para fora)
    addFrameBox(g28706, fPer, 5.45, 6.20, -0.06, 0.04, zCorner + 1.45, zCorner + 1.85, mats.matSignPeriquito);
    addFrameBox(g28706, fPer, 2.75, 3.12, -0.06, 0.04, zCorner + 1.55, zCorner + 2.02, mats.stuccoSmoothPlaster);

    // Varanda superior aberta com estrutura metálica verde (v: 1.5 .. 7.4 dentro do lote) + telhado fibrocimento
    addFrameBox(g28706, fTv, 0.2, 5.2, 1.5, 7.4, zWallTop, zVerandaTop, mats.stuccoSmoothPlaster);
    addFrameBox(g28706, fTv, 0.15, 0.30, 0.12, 0.28, zWallTop, zVerandaTop, mats.matGreenTrim);
    addFrameBox(g28706, fTv, 2.55, 2.70, 0.12, 0.28, zWallTop, zVerandaTop, mats.matGreenTrim);
    addFrameBox(g28706, fTv, 5.05, 5.20, 0.12, 0.28, zWallTop, zVerandaTop, mats.matGreenTrim);
    addSlopedSlabRoof(g28706, fTv, -0.1, 5.4, -0.1, 7.5, zVerandaTop + 0.42, zVerandaTop + 0.05, 0.10, mats.matFibro);
    addWaterTank(g28706, -217.5, 207.2, zVerandaTop + 0.20, mats);

    showcaseGroup.add(g28706);
    registerCustomWallAndPick(
      bId,
      polyPts,
      { a: [-215.4, 202.12], b: [-210.99, 205.41], nx: -fTv.nx, ny: -fTv.ny, midX: -213.2, midY: 203.8, za: zCorner, zb: zCorner },
      zCorner,
      zVerandaTop - zCorner,
      'fibrocimento',
      '#7b8087'
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. ESQUINA SUL BR × TRAVESSA PARDAL (gp1k_28678 — 2 pav. bege/cinza + janelas alumínio)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const bId = 'gp1k_28678';
    const g28678 = new THREE.Group();
    g28678.name = 'casa_28678_esquina_br_sul';

    const rawPts = entryByBid.get(bId)?.pts || [
      [-182.85, 195.02], [-189.38, 193.65], [-192.1, 202.09], [-186.87, 203.55], [-183.96, 200.82],
    ];
    const polyPts = rawPts.map(([x, y]) => (y > 203.4 ? [x, y - 0.50] : [x, y]));
    const fNE = makeWallFrame(-183.96, 200.82, -186.87, 203.55, -187.2, 197.5); // +v aponta SW para dentro do lote!
    const zBase = sampleElev(-186.8, 200.0) + 0.12;
    const zFound = sampleElev(-185.5, 194.5) - 1.8;
    const zMid = zBase + 2.85;
    const zTop = zMid + 2.75;

    addPolyExtrude(g28678, polyPts, zFound, zBase + 0.05, mats.matFoundation);
    addPolyExtrude(g28678, polyPts, zBase, zMid, mats.stuccoWeatheredGray); // Térreo cinza escuro rústico
    addPolyExtrude(g28678, polyPts, zMid, zTop, mats.stuccoWarmBeige); // 2º pav. creme bege limpo
    // Duas janelas de alumínio de correr no 2º pavimento voltadas para a BR (-v)
    addFrameBox(g28678, fNE, 0.45, 1.65, -0.08, 0.06, zMid + 0.95, zMid + 2.15, mats.matAlumWindow);
    addFrameBox(g28678, fNE, 2.00, 3.20, -0.08, 0.06, zMid + 0.95, zMid + 2.15, mats.matAlumWindow);
    // Cano PVC branco em L na fachada NO
    addFrameBox(g28678, fNE, 3.55, 3.68, -0.35, 0.04, zMid - 0.25, zMid + 0.12, mats.matWhitePvc);
    // Telhado fibrocimento ondulado com leve caimento sobre o volume real (+v para dentro do lote)
    const fRoof = makeWallFrame(-190.5, 202.5, -184.5, 200.0, -187.2, 195.8);
    addSlopedSlabRoof(g28678, fRoof, -0.2, 6.5, -0.15, 7.6, zTop + 0.45, zTop + 0.05, 0.12, mats.matFibro);

    showcaseGroup.add(g28678);
    registerCustomWallAndPick(
      bId,
      polyPts,
      { a: [-186.87, 203.55], b: [-183.96, 200.82], nx: -fNE.nx, ny: -fNE.ny, midX: -185.4, midY: 202.2, za: zBase, zb: zBase },
      zBase,
      zTop - zBase,
      'fibrocimento',
      '#7b8087'
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. SOBRADO TIJOLO & GARAGEM GRADEADA (gp1k_79417 — Sul Meio da Tv. Pardal)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const bId = 'gp1k_79417';
    const g79417 = new THREE.Group();
    g79417.name = 'casa_79417_tijolo_grades_sul';
    const f = makeWallFrame(-194.36, 201.89, -199.87, 200.5, -195.0, 195.5); // +v aponta SUL exatamente na parede principal!
    const fEast = makeWallFrame(-192.1, 202.09, -194.36, 201.89, -195.0, 195.5);
    const zBase = sampleElev(-195.8, 201.0) + 0.10;
    const zFound = sampleElev(-194.5, 193.0) - 1.8;
    const zSlab2 = zBase + 3.10;
    const zTop = zSlab2 + 2.85;

    const rawPts = entryByBid.get(bId)?.pts || [
      [-192.1, 202.09], [-194.36, 201.89], [-199.87, 200.5], [-196.49, 192.02], [-190.53, 193.11],
    ];
    // Preserva pista da Travessa Pardal livre mantendo o apêndice NE atrás da guia sul
    const polyPts = rawPts.map(([x, y]) => (y > 202.3 ? [x, 202.18] : [x, y]));

    // Térreo em reboco liso cinza-bege claro + faixa superior de tijolo cerâmico antes do beiral da laje!
    addPolyExtrude(g79417, polyPts, zFound, zBase + 0.05, mats.matFoundation);
    addPolyExtrude(g79417, polyPts, zBase, zSlab2 - 0.65, mats.stuccoSmoothPlaster);
    addPolyExtrude(g79417, polyPts, zSlab2 - 0.65, zSlab2, mats.matBrick);
    // Beiral saliente da laje sobre a fachada (-v = 0.28m projetado na frente)
    addFrameBox(g79417, f, -0.08, f.len + 0.05, -0.28, 7.6, zSlab2 - 0.06, zSlab2 + 0.12, mats.matConcrete);
    addFrameBox(g79417, fEast, -0.05, fEast.len + 0.05, -0.24, 2.2, zSlab2 - 0.06, zSlab2 + 0.12, mats.matConcrete);
    // 2 grandes vãos horizontais gradeados + portão de correr branco/cinza rentes à parede principal + lixeira & degrau
    addFrameBox(g79417, f, 0.35, 2.55, -0.10, 0.08, zBase + 1.05, zBase + 2.38, mats.matBarredOpening);
    addFrameBox(g79417, f, 2.95, 5.15, -0.10, 0.08, zBase + 1.05, zBase + 2.38, mats.matBarredOpening);
    addFrameBox(g79417, f, 0.35, 2.55, -0.08, 0.08, zBase + 0.05, zBase + 1.02, mats.matWhiteGate);
    addFrameBox(g79417, fEast, 0.45, 0.88, -0.34, -0.02, zBase + 0.68, zBase + 0.98, mats.matBarredOpening);
    addFrameBox(g79417, fEast, 0.10, 1.05, -0.36, 0.02, zBase - 0.15, zBase + 0.12, mats.matConcrete);

    // 2º Pavimento todo em tijolo cerâmico alaranjado aparente + pilares de concreto nos cantos
    addPolyExtrude(g79417, polyPts, zSlab2 + 0.12, zTop, mats.matBrick);
    addFrameBox(g79417, f, 0.0, 0.24, -0.04, 0.22, zSlab2 + 0.12, zTop, mats.matConcrete);
    addFrameBox(g79417, f, f.len - 0.24, f.len, -0.04, 0.22, zSlab2 + 0.12, zTop, mats.matConcrete);
    addFrameBox(g79417, f, 1.65, 3.95, -0.10, 0.08, zSlab2 + 1.05, zSlab2 + 2.15, mats.matAlumWindow);

    showcaseGroup.add(g79417);
    registerCustomWallAndPick(
      bId,
      polyPts,
      { a: [-199.87, 200.5], b: [-192.1, 202.09], nx: -f.nx, ny: -f.ny, midX: -196.0, midY: 201.3, za: zBase, zb: zBase },
      zBase,
      zTop - zBase,
      'slab',
      '#a85638'
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. ELEMENTOS REAIS DA RUA TRAVESSA PARDAL (Meio-fio/Passeio, Grelhas, Fiação & Postes CEMIG)
  // ═══════════════════════════════════════════════════════════════════════════
  const tvCenterPts = [
    [-184.6, 206.6],
    [-194.5, 204.75],
    [-202.1, 202.45],
    [-210.5, 198.7],
    [-216.2, 197.8],
  ];

  // Passeios / meios-fios estreitos encostados nas fachadas e muros ao longo da ladeira (acompanhando o relevo real)
  {
    const fineCenter = [];
    for (let i = 0; i < tvCenterPts.length - 1; i++) {
      const [ax, ay] = tvCenterPts[i];
      const [bx, by] = tvCenterPts[i + 1];
      const segLen = Math.hypot(bx - ax, by - ay) || 1;
      const steps = Math.max(1, Math.ceil(segLen / 1.4));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        fineCenter.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
      }
    }
    fineCenter.push(tvCenterPts[tvCenterPts.length - 1]);

    // Começar as guias após a boca da rodovia MG-462 (~2.2 m do eixo da BR) até a esquina da Rua Periquito
    const mouthX = tvCenterPts[0][0];
    const mouthY = tvCenterPts[0][1];
    const curbCenter = fineCenter.filter(([x, y]) => Math.hypot(x - mouthX, y - mouthY) >= 2.2);

    if (curbCenter.length >= 2) {
      const dirs = curbCenter.map((_, i) => {
        const p0 = curbCenter[Math.max(0, i - 1)];
        const p1 = curbCenter[Math.min(curbCenter.length - 1, i + 1)];
        const dx = p1[0] - p0[0];
        const dy = p1[1] - p0[1];
        const d = Math.hypot(dx, dy) || 1;
        return [dy / d, -dx / d];
      });

      const pos = [];
      const idx = [];
      const addQuad = (p0, p1, p2, p3) => {
        const b = pos.length / 3;
        pos.push(...p0, ...p1, ...p2, ...p3);
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      };

      for (const side of [-1, 1]) {
        const strips = curbCenter.map(([cx, cy], i) => {
          const [nx, ny] = dirs[i];
          const ix = cx + nx * (1.76 * side);
          const iy = cy + ny * (1.76 * side);
          const ox = cx + nx * (2.32 * side);
          const oy = cy + ny * (2.32 * side);
          const zRoadEdge = sampleElev(ix, iy) + 0.27;
          const zWalkOut = Math.max(zRoadEdge + 0.09, sampleElev(ox, oy) + 0.34);
          return {
            inTop: [ix, iy, zRoadEdge + 0.11],
            inBot: [ix, iy, zRoadEdge - 0.32],
            outTop: [ox, oy, zWalkOut],
            outBot: [ox, oy, zWalkOut - 0.45],
          };
        });

        for (let i = 0; i < strips.length - 1; i++) {
          const a = strips[i];
          const b = strips[i + 1];
          if (side > 0) {
            addQuad(a.inTop, a.outTop, b.outTop, b.inTop);   // topo do passeio
            addQuad(a.inBot, a.inTop, b.inTop, b.inBot);     // espelho do meio-fio na sarjeta
            addQuad(a.outTop, a.outBot, b.outBot, b.outTop); // borda externa encostada no muro
          } else {
            addQuad(a.outTop, a.inTop, b.inTop, b.outTop);
            addQuad(a.inTop, a.inBot, b.inBot, b.inTop);
            addQuad(a.outBot, a.outTop, b.outTop, b.outBot);
          }
        }
      }

      const curbGeo = new THREE.BufferGeometry();
      curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      curbGeo.setIndex(idx);
      curbGeo.computeVertexNormals();
      const curbMesh = new THREE.Mesh(curbGeo, mats.matConcrete);
      curbMesh.castShadow = true;
      curbMesh.receiveShadow = true;
      showcaseGroup.add(curbMesh);
    }
  }

  // Grelhas metálicas de drenagem pluvial na sarjeta / boca da BR e meio da ladeira
  const grateSpecs = [
    [-186.2, 206.3, 1.35, 0.55, -0.22],
    [-195.8, 205.7, 1.25, 0.42, -0.28],
    [-192.2, 203.2, 1.25, 0.42, -0.24],
  ];
  for (const [gx, gy, gw, gd, gYaw] of grateSpecs) {
    const gz = sampleElev(gx, gy) + 0.29;
    const grate = new THREE.Mesh(new THREE.BoxGeometry(gw, gd, 0.06), mats.matBlackSteel);
    grate.position.set(gx, gy, gz);
    grate.rotation.z = gYaw;
    grate.receiveShadow = true;
    showcaseGroup.add(grate);
  }

  // Rede elétrica aérea CEMIG específica da Travessa Pardal (3 postes reais + ramais)
  const tvPoles = [
    [-184.4, 209.6], // Boca Norte MG-462 × Tv. Pardal
    [-197.8, 206.3], // Em frente ao nº 20 (poste padrão e distribuição)
    [-215.2, 195.9], // Esquina Tv. Pardal × Rua Periquito
  ];
  const poleTops = [];
  for (const [px, py] of tvPoles) {
    const pz = sampleElev(px, py) + 0.16;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 7.2, 8), mats.matConcreteDark);
    pole.rotation.x = Math.PI / 2;
    pole.position.set(px, py, pz + 3.4);
    pole.castShadow = true;
    showcaseGroup.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 0.09), mats.matGalvMetal);
    arm.position.set(px, py, pz + 6.65);
    arm.rotation.z = 0.45;
    showcaseGroup.add(arm);

    const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.08), mats.matGalvMetal);
    lampHead.position.set(px, py - 0.55, pz + 5.75);
    showcaseGroup.add(lampHead);
    poleTops.push(new THREE.Vector3(px, py, pz + 6.68));
  }

  // Fios aéreos em catenária ligando os postes ao longo da Travessa Pardal + ramais
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x16191e });
  const linkPairs = [
    [poleTops[0], poleTops[1]],
    [poleTops[1], poleTops[2]],
    [poleTops[1], new THREE.Vector3(-198.1, 206.0, sampleElev(-198.1, 206.0) + 4.45)],
    [poleTops[1], new THREE.Vector3(-196.2, 201.4, sampleElev(-196.2, 201.4) + 5.65)],
  ];
  for (const [pA, pB] of linkPairs) {
    const mid = pA.clone().lerp(pB, 0.5);
    mid.z -= 0.36;
    const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.018, 4, false), wireMat);
    showcaseGroup.add(tube);
  }

  group.add(showcaseGroup);
  void furnitureGroup;
}
