import * as THREE from 'three';
import { computeRigidPoleAssembly } from '/lib/pole_classifier.js';

export const CUSTOM_EXPANSAO_BIDS = new Set([
  'gp1k_28637',
  'gp1k_28638',
  'gp1k_28640',
  'gp1k_28679',
  'gp1k_28680',
  'gp1k_28718',
  'gp1k_28719',
  'gp1k_28778',
  'gp1k_28782',
  'gp1k_28783',
  'gp1k_28683',
  'gp1k_28704',
  'gp1k_28785',
]);

// Fotos multi-ângulo e multi-ano (2012–2025) verificadas no Street View para expansão Rua Periquito & início da BR (MG-462)
export const EXPANSAO_PHOTO_SETS = {
  gp1k_28683: [
    { url: 'referencias_satelite/expansao_mg462_pardal/28683_2025-08_0.jpg', dateLabel: '2025-08', source: 'Street View · Muro Bloco Cinza #108 & Tijolo Baiano', panoId: 'iJcbu_e2XnxdY2eXKDaXGA', heading: 205 },
    { url: 'referencias_satelite/expansao_mg462_pardal/28683_2025-08_1.jpg', dateLabel: '2025-08', source: 'Street View · Vista Oblíqua #108 (2025)', panoId: 'liRyHVas3T_Kf6s2hqR5Gw', heading: 215 },
    { url: 'referencias_satelite/expansao_mg462_pardal/28683_2025-08_2.jpg', dateLabel: '2025-08', source: 'Street View · Lateral & Rua Periquito (2025)', panoId: 'X45NYXK4HKMxhsR8QpeB2w', heading: 185 },
    { url: 'referencias_satelite/expansao_mg462_pardal/28683_2023-08_3.jpg', dateLabel: '2023-08', source: 'Street View Histórico · Casa #108 (2023)', panoId: 'hI0Vy3BQL_TkIsxJFbXexg', heading: 200 },
  ],
  gp1k_28704: [
    { url: 'referencias_satelite/expansao_mg462_pardal/28704_2025-08_1.jpg', dateLabel: '2025-08', source: 'Street View · Frontal Tijolo & Janela Grade Losango', panoId: 'qJztbSTqHEHJdoHhDRxfAA', heading: 133 },
    { url: 'referencias_satelite/expansao_mg462_pardal/28704_2025-08_0.jpg', dateLabel: '2025-08', source: 'Street View · Vista Oblíqua Norte (2025)', panoId: 'IDdiiVFIJyaFvNWVFluUMg', heading: 155 },
    { url: 'referencias_satelite/expansao_mg462_pardal/28704_2023-08_2.jpg', dateLabel: '2023-08', source: 'Street View Histórico · Fachada Trav. Pardal (2023)', panoId: 'WWqPnFN4gBiWlkyMTrKgUg', heading: 145 },
    { url: 'referencias_satelite/expansao_mg462_pardal/28704_2022-05_3.jpg', dateLabel: '2022-05', source: 'Street View Histórico · Muro & Garagem (2022)', panoId: 'Tnou6BkdDKNvMYqaNrLd_g', heading: 140 },
  ],
  gp1k_28785: [
    { url: 'referencias_satelite/expansao_mg462_pardal/28785_2025-08_3.jpg', dateLabel: '2025-08', source: 'Street View · Muro Reboco, Portão Cinza & Tijolo (MG-462)', panoId: 'fgPfAV0QLfGOxCIonpT-uA', heading: 187 },
    { url: 'referencias_satelite/expansao_mg462_pardal/28785_2025-08_0.jpg', dateLabel: '2025-08', source: 'Street View · Vista MG-462 Norte (2025)', panoId: 'LhPvf58Lk4Q1Rab2CdRRQA', heading: 205 },
    { url: 'referencias_satelite/expansao_mg462_pardal/28785_2025-08_1.jpg', dateLabel: '2025-08', source: 'Street View · Perspectiva Esquina (2025)', panoId: 'qJztbSTqHEHJdoHhDRxfAA', heading: 55 },
    { url: 'referencias_satelite/expansao_mg462_pardal/28785_2025-08_2.jpg', dateLabel: '2025-08', source: 'Street View · Lateral Superior (2025)', panoId: '41L9idH9wBLzwWg5P09LHw', heading: 195 },
  ],
  gp1k_28637: [
    {
      url: 'referencias_satelite/expansao_br_periquito/28637_front_2025-08_0.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Fachada Chapiscada & Venezianas (Rua Periquito)',
      panoId: 'HBSh-AmxHCD83jTZ7BU5EA',
      heading: 202,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28637_front_2025-08_1.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Vista Diagonal Norte (Rua Periquito)',
      panoId: 'X45NYXK4HKMxhsR8QpeB2w',
      heading: 290,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28637_front_2025-08_2.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Embasamento em Blocos (Rua Periquito)',
      panoId: 'wo2XdzUVqsU8GggkZMaFcA',
      heading: 168,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28637_front_2023-08_3.jpg',
      dateLabel: '2023-08',
      source: 'Street View Histórico · Fachada & Venezianas (2023)',
      panoId: 'mO1opqht51isBFwlHRfn3g',
      heading: 202,
    },
  ],
  gp1k_28638: [
    {
      url: 'referencias_satelite/expansao_br_periquito/28640_front_2025-08_1.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Portão Metálico & Placa 126 (Rua Periquito)',
      panoId: 'X45NYXK4HKMxhsR8QpeB2w',
      heading: 194,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28637_south_2025-08_0.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Muro Sul & Pátio (2025)',
      panoId: 'HBSh-AmxHCD83jTZ7BU5EA',
      heading: 202,
    },
  ],
  gp1k_28640: [
    {
      url: 'referencias_satelite/expansao_br_periquito/28640_front_2025-08_0.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Sobrado nº 39 Portões Cinzas & Basculantes (Rua Periquito)',
      panoId: 'dSGQyJrg-70LLrDJjC-dQA',
      heading: 273,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28640_front_2025-08_1.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Poste Duplo-T & 2º Pavimento Varanda (2025)',
      panoId: 'X45NYXK4HKMxhsR8QpeB2w',
      heading: 194,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28640_front_2025-08_2.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Vista Sul Subindo Rua Periquito (2025)',
      panoId: 'iJcbu_e2XnxdY2eXKDaXGA',
      heading: 320,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28640_front_2023-08_3.jpg',
      dateLabel: '2023-08',
      source: 'Street View Histórico · Fachada nº 39 (2023)',
      panoId: 'hI0Vy3BQL_TkIsxJFbXexg',
      heading: 192,
    },
  ],
  gp1k_28679: [
    {
      url: 'referencias_satelite/expansao_br_periquito/28679_br_south_2025-08_0.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Sobrado Tijolo & Portão Azul #12 (MG-462 Sul)',
      panoId: '72YW4mf47xP-EQgJF7KCjw',
      heading: 247,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28679_br_south_2022-07_1.jpg',
      dateLabel: '2022-07',
      source: 'Street View Histórico · Portão Azul & Fachada MG-462 (2022)',
      panoId: 'zs9_FgwtgQTDJ0eHAdVMIQ',
      heading: 262,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28679_br_south_2012-01_2.jpg',
      dateLabel: '2012-01',
      source: 'Street View Histórico · Fundos & Embasamento em Bloco (2012)',
      panoId: 'glR4C5BLStuJjVIkgpPXcw',
      heading: 250,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28679_br_south_2012-01_3.jpg',
      dateLabel: '2012-01',
      source: 'Street View Histórico · Vista Rodovia MG-462 (2012)',
      panoId: 'kcUgpKWdKiaFnnrFFbrzwA',
      heading: 320,
    },
  ],
  gp1k_28680: [
    {
      url: 'referencias_satelite/expansao_br_periquito/28679_br_south_2012-01_2.jpg',
      dateLabel: '2012-01',
      source: 'Street View Histórico · Anexo Fundos em Tijolo & Escada (2012)',
      panoId: 'glR4C5BLStuJjVIkgpPXcw',
      heading: 250,
    },
  ],
  gp1k_28718: [
    {
      url: 'referencias_satelite/expansao_br_periquito/28718_br_north_2025-08_0.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Pórtico Concreto & Casa Ocre #183 (MG-462 Norte)',
      panoId: 'qJztbSTqHEHJdoHhDRxfAA',
      heading: 276,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28718_br_north_2025-08_1.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Vista Esquina Norte MG-462 (2025)',
      panoId: 'LhPvf58Lk4Q1Rab2CdRRQA',
      heading: 217,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28718_br_north_2022-05_2.jpg',
      dateLabel: '2022-05',
      source: 'Street View Histórico · Antes do Pórtico Frontal (2022)',
      panoId: '-bjS9CeMXEme2jUEanEjVg',
      heading: 264,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28718_br_north_2022-05_3.jpg',
      dateLabel: '2022-05',
      source: 'Street View Histórico · Vista Sul MG-462 (2022)',
      panoId: 'F3qeKnKspVaF7SVNjaa0zg',
      heading: 214,
    },
  ],
  gp1k_28719: [
    {
      url: 'referencias_satelite/expansao_br_periquito/28718_br_north_2025-08_0.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Corpo Principal 2º Pav. Tijolo #183 (2025)',
      panoId: 'qJztbSTqHEHJdoHhDRxfAA',
      heading: 276,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28718_br_north_2022-05_2.jpg',
      dateLabel: '2022-05',
      source: 'Street View Histórico · Casa Interna #183 (2022)',
      panoId: '-bjS9CeMXEme2jUEanEjVg',
      heading: 264,
    },
  ],
  gp1k_28778: [
    {
      url: 'referencias_satelite/expansao_br_periquito/28778_br_east_2025-08_0.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Esquina Leste MG-462 × Rua Pardal & Poste CEMIG',
      panoId: 'qJztbSTqHEHJdoHhDRxfAA',
      heading: 139,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28778_br_east_2025-08_1.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Vista Sul MG-462 Lado Leste (2025)',
      panoId: '72YW4mf47xP-EQgJF7KCjw',
      heading: 12,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28778_br_east_2025-08_2.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Vista da Boca da Tv. Pardal (2025)',
      panoId: 'IDdiiVFIJyaFvNWVFluUMg',
      heading: 77,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28778_br_east_2023-08_3.jpg',
      dateLabel: '2023-08',
      source: 'Street View Histórico · Cruzamento MG-462 × Rua Pardal (2023)',
      panoId: 'WWqPnFN4gBiWlkyMTrKgUg',
      heading: 78,
    },
  ],
  gp1k_28782: [
    {
      url: 'referencias_satelite/expansao_br_periquito/28782_br_east_2025-08_0.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Muro Alto, Tubo PVC Azul & Medidores CEMIG',
      panoId: 'qJztbSTqHEHJdoHhDRxfAA',
      heading: 104,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28782_br_east_2022-05_1.jpg',
      dateLabel: '2022-05',
      source: 'Street View Histórico · Fachada Leste MG-462 (2022)',
      panoId: '-bjS9CeMXEme2jUEanEjVg',
      heading: 115,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28782_br_east_2012-01_2.jpg',
      dateLabel: '2012-01',
      source: 'Street View Histórico · Vista Rua Pardal & Esquina (2012)',
      panoId: '71S_D9MDD7NYSEc9sLdA2A',
      heading: 109,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28782_br_east_2012-01_3.jpg',
      dateLabel: '2012-01',
      source: 'Street View Histórico · Frente MG-462 Lado Leste (2012)',
      panoId: 'TOLUb7WxdSw--vmnFzDfwg',
      heading: 38,
    },
  ],
  gp1k_28783: [
    {
      url: 'referencias_satelite/expansao_br_periquito/28782_br_east_2025-08_0.jpg',
      dateLabel: '2025-08',
      source: 'Street View · Bloco Superior Bege & Janela Verde (2025)',
      panoId: 'qJztbSTqHEHJdoHhDRxfAA',
      heading: 104,
    },
    {
      url: 'referencias_satelite/expansao_br_periquito/28782_br_east_2012-01_3.jpg',
      dateLabel: '2012-01',
      source: 'Street View Histórico · Bloco Leste MG-462 (2012)',
      panoId: 'TOLUb7WxdSw--vmnFzDfwg',
      heading: 38,
    },
  ],
};

function pseudoRand(i) {
  const x = Math.sin(i * 19.37 + 41.29) * 43758.5453;
  return x - Math.floor(x);
}

function createExpansaoMaterials(renderer) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const makeMat = (hex, rough = 0.86, metal = 0.0) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      roughness: rough,
      metalness: Math.min(0.28, metal),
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

  // Tijolo cerâmico 8 furos alaranjado (casas #12 e #183 da BR)
  const ceramicBrickTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c86a46';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 26) {
      const sh = ((y / 26) % 2) * 28;
      for (let x = -28 + sh; x < w; x += 56) {
        const d = ((x * 9 + y * 15) % 22) - 11;
        ctx.fillStyle = `rgb(${202 + d},${106 + Math.round(d * 0.55)},${68 + Math.round(d * 0.35)})`;
        ctx.fillRect(x + 2, y + 2, 52, 21);
        ctx.fillStyle = 'rgba(255,232,208,0.12)';
        ctx.fillRect(x + 4, y + 6, 48, 2);
        ctx.fillRect(x + 4, y + 14, 48, 2);
      }
      ctx.fillStyle = 'rgba(182,170,158,0.62)';
      ctx.fillRect(0, y, w, 3);
    }
  }, 0.55, 0.55);

  // Chapisco / emboço riscado sobre tijolo (28637 na Rua Periquito)
  const scratchedBrickTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#baa791';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 24) {
      ctx.fillStyle = 'rgba(155, 98, 72, 0.16)';
      ctx.fillRect(0, y, w, 2);
      for (let x = 0; x < w; x += 6) {
        if (pseudoRand(x * 3 + y * 7) > 0.48) {
          ctx.fillStyle = 'rgba(92, 76, 62, 0.18)';
          ctx.fillRect(x, y + 4, 4, 2);
        }
      }
    }
    for (let i = 0; i < 2800; i++) {
      const rx = Math.floor(pseudoRand(i * 2 + 1) * w);
      const ry = Math.floor(pseudoRand(i * 2 + 2) * h);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.06)' : 'rgba(62,52,42,0.06)';
      ctx.fillRect(rx, ry, 2, 2);
    }
  }, 0.52, 0.52);

  // Blocos de concreto aparente (embasamento 28637)
  const concreteBlockTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#9c927d';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 28) {
      const sh = ((y / 28) % 2) * 32;
      for (let x = -32 + sh; x < w; x += 64) {
        const v = ((x * 5 + y * 13) % 16) - 8;
        ctx.fillStyle = `rgb(${164 + v},${154 + v},${132 + v})`;
        ctx.fillRect(x + 2, y + 2, 60, 24);
      }
      ctx.fillStyle = 'rgba(65,58,48,0.42)';
      ctx.fillRect(0, y, w, 3);
    }
  }, 0.52, 0.52);

  const makeStucco = (baseHex, stain = 0.08) =>
    new THREE.MeshStandardMaterial({
      map: makeTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 3600; i++) {
          const rx = Math.floor(pseudoRand(i * 3 + 1) * w);
          const ry = Math.floor(pseudoRand(i * 3 + 2) * h);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : `rgba(38,32,26,${stain * 0.45})`;
          ctx.fillRect(rx, ry, 2, 2);
        }
        // Leve escurecimento próximo ao solo e topo de muro
        ctx.fillStyle = `rgba(36,30,24,${stain})`;
        ctx.fillRect(0, h - 34, w, 34);
      }, 0.42, 0.42),
      roughness: 0.90,
    });

  // Janela veneziana em madeira avermelhada/marrom (28637)
  const venetianWoodTex = makeTex(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#3c2116';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#6f3b26';
    ctx.fillRect(8, 8, w * 0.46 - 8, h - 16);
    ctx.fillRect(w * 0.54, 8, w * 0.46 - 8, h - 16);
    for (let y = 14; y < h - 12; y += 10) {
      ctx.fillStyle = 'rgba(255,215,180,0.14)';
      ctx.fillRect(10, y, w * 0.46 - 12, 3);
      ctx.fillRect(w * 0.54 + 2, y, w * 0.46 - 12, 3);
      ctx.fillStyle = 'rgba(20,8,4,0.42)';
      ctx.fillRect(10, y + 4, w * 0.46 - 12, 4);
      ctx.fillRect(w * 0.54 + 2, y + 4, w * 0.46 - 12, 4);
    }
    ctx.fillStyle = '#532b1b';
    ctx.fillRect(w * 0.5 - 5, 0, 10, h);
  });

  // Portão canelado metálico genérico (azul real #1948b8, cinza #9ea4ab, marrom enferrujado #6e4532)
  const makeCorrugatedGate = (hexMain, hexRibHi, hexRibLo, rough = 0.55) =>
    new THREE.MeshStandardMaterial({
      map: makeTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = hexMain;
        ctx.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 14) {
          ctx.fillStyle = hexRibHi;
          ctx.fillRect(x, 0, 5, h);
          ctx.fillStyle = hexRibLo;
          ctx.fillRect(x + 7, 0, 5, h);
        }
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(0, h * 0.48, w, 6);
        ctx.strokeStyle = 'rgba(0,0,0,0.30)';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, w - 4, h - 4);
      }),
      roughness: rough,
      metalness: 0.24,
    });

  // Porta em madeira envelhecida (#39 e #183)
  const oldWoodDoorTex = makeTex(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#543f31';
    ctx.fillRect(0, 0, w, h);
    for (let x = 8; x < w - 8; x += 22) {
      ctx.fillStyle = 'rgba(28,18,12,0.28)';
      ctx.fillRect(x, 8, 3, h - 16);
      ctx.fillStyle = 'rgba(220,190,155,0.10)';
      ctx.fillRect(x + 4, 8, 12, h - 16);
    }
    ctx.strokeStyle = '#33241b';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });

  // Janela quadriculada c/ grade losango (#183)
  const diamondWindow183Tex = makeTex(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#182228';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(130, 165, 185, 0.34)';
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = '#d4cab6';
    ctx.lineWidth = 4;
    for (let x = -h; x < w + h; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h * 0.65, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + h * 0.65, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.strokeStyle = '#beb59e';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#beb59e';
    ctx.fillRect(0, h * 0.25, w, 6);
  });

  // Janela blindex alumínio c/ cortina esverdeada (28782/28783)
  const alumCurtainWindowTex = makeTex(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#294847';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(120, 200, 185, 0.42)';
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = 'rgba(235, 232, 222, 0.72)';
    ctx.fillRect(w * 0.28, 10, w * 0.44, h - 20);
    for (let x = w * 0.3; x < w * 0.7; x += 14) {
      ctx.fillStyle = 'rgba(95, 110, 105, 0.22)';
      ctx.fillRect(x, 10, 4, h - 20);
    }
    ctx.strokeStyle = '#dce3e8';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#dce3e8';
    ctx.fillRect(w * 0.5 - 3, 4, 6, h - 8);
  });

  // Janela simples alumínio escuro (28679 2º pav)
  const alumDarkWindowTex = makeTex(256, 140, (ctx, w, h) => {
    ctx.fillStyle = '#141d26';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(130, 175, 215, 0.34)';
    ctx.fillRect(8, 8, w * 0.45 - 6, h - 16);
    ctx.fillRect(w * 0.55 - 2, 8, w * 0.45 - 6, h - 16);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 7;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(w * 0.5 - 3, 4, 6, h - 8);
  });

  // Portão estreito em tela metálica (28778 / 28782 muro leste)
  const meshGateTex = makeTex(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#202428';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#8b939c';
    ctx.lineWidth = 3;
    for (let y = 0; y < h; y += 12) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let x = 0; x < w; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.strokeStyle = '#606870';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });

  // Fibrocimento e telha colonial
  const fibroTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#787e85';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(x, 0, 3, h);
      ctx.fillStyle = 'rgba(22,26,30,0.14)';
      ctx.fillRect(x + 4, 0, 3, h);
    }
  }, 3.2, 2.4);

  const tileRoofTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ae5132';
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

  return {
    matFoundation: makeMat(0x5b5852, 0.94),
    matConcrete: makeMat(0x9a958d, 0.90),
    matConcreteDark: makeMat(0x6d6a64, 0.90),
    matBrick: new THREE.MeshStandardMaterial({ map: ceramicBrickTex, roughness: 0.90 }),
    matScratchedBrick: new THREE.MeshStandardMaterial({ map: scratchedBrickTex, roughness: 0.92 }),
    matConcreteBlock: new THREE.MeshStandardMaterial({ map: concreteBlockTex, roughness: 0.92 }),
    matBeigeTaupe: makeStucco('#baa995', 0.14),
    matBeige39: makeStucco('#cbb9a4', 0.10),
    matOchre183: makeStucco('#aa967b', 0.18),
    matEastBeige: makeStucco('#b8a58f', 0.16),
    matVenetian: new THREE.MeshStandardMaterial({ map: venetianWoodTex, roughness: 0.72 }),
    matBlueGate: makeCorrugatedGate('#1647b5', 'rgba(130,185,255,0.20)', 'rgba(8,24,78,0.32)', 0.48),
    matGrayGate: makeCorrugatedGate('#a4aaaf', 'rgba(255,255,255,0.22)', 'rgba(42,48,54,0.24)', 0.56),
    matRustGate: makeCorrugatedGate('#6c4534', 'rgba(215,145,105,0.15)', 'rgba(32,18,12,0.34)', 0.78),
    matWoodDoor: new THREE.MeshStandardMaterial({ map: oldWoodDoorTex, roughness: 0.85 }),
    matDiamond183: new THREE.MeshStandardMaterial({ map: diamondWindow183Tex, roughness: 0.42, metalness: 0.22 }),
    matAlumCurtain: new THREE.MeshStandardMaterial({ map: alumCurtainWindowTex, roughness: 0.28, metalness: 0.22 }),
    matAlumDark: new THREE.MeshStandardMaterial({ map: alumDarkWindowTex, roughness: 0.28, metalness: 0.22 }),
    matMeshGate: new THREE.MeshStandardMaterial({ map: meshGateTex, roughness: 0.55, metalness: 0.26 }),
    matFibro: new THREE.MeshStandardMaterial({ map: fibroTex, roughness: 0.86, side: THREE.DoubleSide }),
    matTileRoof: new THREE.MeshStandardMaterial({ map: tileRoofTex, roughness: 0.82, side: THREE.DoubleSide }),
    matDarkInterior: makeMat(0x1b1d20, 0.95),
    matMeterBox: makeMat(0xdce2e8, 0.55, 0.12),
    matBluePvc: makeMat(0x88b4cc, 0.46),
    matWhitePvc: makeMat(0xe7ecf0, 0.48),
    matGalvMetal: makeMat(0xb6bec6, 0.48, 0.24),
    matBlackSteel: makeMat(0x23272d, 0.58, 0.22),
    matBlueBasket: makeMat(0x1f5bb8, 0.60, 0.10),
  };
}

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
  const det = frame.ux * frame.ny - frame.uy * frame.nx;
  const ySign = det >= 0 ? 1 : -1;
  const m4 = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(frame.ux, frame.uy, 0),
    new THREE.Vector3(frame.nx * ySign, frame.ny * ySign, 0),
    new THREE.Vector3(0, 0, 1)
  );
  mesh.quaternion.setFromRotationMatrix(m4);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addSlopedSlabRoof(parent, frame, u0, u1, v0, v1, zBack, zFront, thick, mat) {
  const pt = (u, v, z) => [frame.ax + frame.ux * u + frame.nx * v, frame.ay + frame.uy * u + frame.ny * v, z];
  const halfT = thick * 0.5;
  const p = [
    pt(u0, v0, zFront - halfT),
    pt(u1, v0, zFront - halfT),
    pt(u1, v1, zBack - halfT),
    pt(u0, v1, zBack - halfT),
    pt(u0, v0, zFront + halfT),
    pt(u1, v0, zFront + halfT),
    pt(u1, v1, zBack + halfT),
    pt(u0, v1, zBack + halfT),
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
  addQuad(4, 5, 6, 7);
  addQuad(3, 2, 1, 0);
  addQuad(0, 1, 5, 4);
  addQuad(2, 3, 7, 6);
  addQuad(3, 0, 4, 7);
  addQuad(1, 2, 6, 5);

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

export function buildExpansaoBrPeriquito({
  group,
  sampleElev,
  renderer,
  allFrontWalls,
  buildingRegistry,
  pickEntries,
  entryByBid,
}) {
  const mats = createExpansaoMaterials(renderer);
  const expGroup = new THREE.Group();
  expGroup.name = 'expansao_br_periquito_3d';

  const registerCustomWallAndPick = (bId, pts, frontWallSpec, zSill, wallH, defaultRoofType, defaultRoofHex) => {
    allFrontWalls.push({
      id: bId,
      wallKey: `${bId}_front`,
      buildingId: bId,
      isCorner: Boolean(frontWallSpec.isCorner),
      isPriorityNeighborhood: true,
      isCustom3D: true,
      ...frontWallSpec,
      zSill,
      h: wallH,
      streetName: frontWallSpec.streetName || 'Rodovia MG-462',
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
        streetName: frontWallSpec.streetName || 'Rodovia MG-462',
        areaM2: ent?.areaM2 || 48,
        isGeoportal: true,
        isCustom3D: true,
        frontWall: { midX: frontWallSpec.midX, midY: frontWallSpec.midY, nx: frontWallSpec.nx, ny: frontWallSpec.ny },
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
        lenU: Math.max(2.4, ax.lenU || 6.5),
        lenV: Math.max(2.4, ax.lenV || 5.5),
        yaw: Math.atan2(ax.uy || 0, ax.ux || 1),
      });
    }
  };

  const getPts = (bId, fallback) => entryByBid.get(bId)?.pts || fallback;
  const minCornerZ = (pts) => {
    let mz = Infinity;
    for (const p of pts) {
      const z = sampleElev(p[0], p[1]);
      if (z < mz) mz = z;
    }
    return mz;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. GP1K_28637 + GP1K_28638 (Rua Periquito Oeste, oposto à Travessa Pardal)
  //    Embasamento em blocos + emboço chapiscado riscado + 2 janelas veneziana madeira
  //    + anexo sul em muro cinza com portão metálico enferrujado (nº 126)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const bId = 'gp1k_28637';
    const pts28637 = getPts(bId, [
      [-228.84, 206.96], [-228.07, 207.3], [-222.42, 198.0], [-224.48, 197.01],
      [-228.22, 195.2], [-228.99, 196.47], [-232.74, 202.67], [-231.61, 203.36], [-232.45, 204.72],
    ]);
    const bIdWall = 'gp1k_28638';
    const pts28638 = getPts(bIdWall, [
      [-227.97, 194.68], [-228.22, 195.2], [-224.48, 197.01], [-224.2, 196.36],
      [-223.85, 196.51], [-222.87, 194.21], [-226.88, 192.5], [-227.82, 194.74],
    ]);

    const zStreetS = sampleElev(-222.42, 198.0) + 0.16;
    const zStreetN = sampleElev(-228.07, 207.3) + 0.16;
    const zBase = Math.max(zStreetS, zStreetN);
    const zFound = minCornerZ(pts28637) - 1.6;
    const zTop = zBase + 3.72;

    const f = makeWallFrame(-222.42, 198.0, -228.07, 207.3, -229.0, 201.5);
    const g28637 = new THREE.Group();

    addPolyExtrude(g28637, pts28637, zFound, zBase + 1.25, mats.matConcreteBlock);
    addPolyExtrude(g28637, pts28637, zBase + 1.25, zTop, mats.matScratchedBrick);
    // Cinta superior de concreto
    addFrameBox(g28637, f, -0.02, f.len + 0.02, -0.02, 0.24, zTop - 0.16, zTop + 0.05, mats.matConcrete);

    // 2 janelas venezianas de madeira na fachada voltada para Rua Periquito
    addFrameBox(g28637, f, 1.55, 3.25, -0.10, 0.12, zBase + 1.92, zBase + 3.04, mats.matVenetian);
    addFrameBox(g28637, f, 5.75, 7.45, -0.10, 0.12, zBase + 1.92, zBase + 3.04, mats.matVenetian);

    // Telhado fibrocimento levemente inclinado atrás da platibanda frontal
    addSlopedSlabRoof(g28637, f, -0.18, f.len + 0.18, -0.10, 6.95, zTop + 0.55, zTop - 0.02, 0.10, mats.matFibro);

    // Parede leste/muro anexo gp1k_28638 com portão metálico vertical marrom
    const fWall = makeWallFrame(-222.87, 194.21, -224.20, 196.36, -227.0, 194.5);
    const zWallBase = sampleElev(-222.87, 194.21) + 0.16;
    const zWallTop = zWallBase + 2.55;
    addPolyExtrude(g28637, pts28638, zFound, zWallTop, mats.matConcreteBlock);
    addFrameBox(g28637, fWall, 0.25, 1.45, -0.08, 0.18, zWallBase + 0.04, zWallBase + 2.15, mats.matRustGate);
    addFrameBox(g28637, fWall, 1.65, 2.05, -0.08, 0.12, zWallBase + 0.72, zWallBase + 1.12, mats.matMeterBox);
    // Mureta de bloqueio entre 28638 e 28640
    const fGap = makeWallFrame(-222.87, 194.21, -226.88, 192.5, -228.0, 195.0);
    addFrameBox(g28637, fGap, 0.0, fGap.len, -0.08, 0.18, zWallBase - 0.4, zWallBase + 2.45, mats.matBeigeTaupe);

    expGroup.add(g28637);
    registerCustomWallAndPick(
      bId,
      pts28637,
      { a: [-222.42, 198.0], b: [-228.07, 207.3], nx: -f.nx, ny: -f.ny, midX: -225.25, midY: 202.65, za: zBase, zb: zBase, streetName: 'Rua Periquito' },
      zBase,
      zTop - zBase,
      'fibrocimento',
      '#787e85'
    );
    registerCustomWallAndPick(
      bIdWall,
      pts28638,
      { a: [-222.87, 194.21], b: [-224.2, 196.36], nx: -fWall.nx, ny: -fWall.ny, midX: -223.54, midY: 195.28, za: zWallBase, zb: zWallBase, streetName: 'Rua Periquito' },
      zWallBase,
      zWallTop - zWallBase,
      'slab',
      '#8f8b83'
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. GP1K_28640 (Rua Periquito Sul nº 39)
  //    Sobrado bege liso: porta madeira + caixa nº 39 + 2 portões cinza correr
  //    + 3 vãos basculantes na viga alta + 2º pavimento varanda aberta e telhado
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const bId = 'gp1k_28640';
    const pts = getPts(bId, [
      [-223.78, 185.12], [-223.87, 185.33], [-226.88, 192.5], [-222.87, 194.21],
      [-221.05, 194.99], [-218.11, 187.53],
    ]);
    const zBase = Math.max(sampleElev(-218.11, 187.53), sampleElev(-221.05, 194.99)) + 0.16;
    const zFound = minCornerZ(pts) - 1.8;
    const zBeamBot = zBase + 2.48;
    const zFloor2 = zBase + 3.45;
    const zTop2 = zBase + 6.45;

    const f = makeWallFrame(-221.05, 194.99, -218.11, 187.53, -224.0, 190.0);
    const g28640 = new THREE.Group();

    // Fundação e corpo base dos fundos (deslocado para v >= 1.2m atrás da varanda frontal)
    addPolyExtrude(g28640, pts, zFound, zFloor2, mats.matFoundation);
    addPolyExtrude(g28640, pts, zBase, zBeamBot, mats.matBeige39);

    // Viga superior com 3 vãos escuros horizontais + pilastras entre eles
    addFrameBox(g28640, f, 0.0, f.len, 0.0, 0.45, zBeamBot, zBeamBot + 0.18, mats.matBeige39);
    addFrameBox(g28640, f, 0.0, f.len, 0.0, 0.45, zFloor2 - 0.30, zFloor2 + 0.05, mats.matBeige39);
    // Pilares dividindo os 3 vãos
    for (const px of [0.0, 2.35, 5.15, f.len - 0.32]) {
      addFrameBox(g28640, f, px, px + 0.32, -0.02, 0.42, zBeamBot + 0.15, zFloor2 - 0.25, mats.matBeige39);
    }
    // Fundo escuro nos 3 vãos horizontais
    addFrameBox(g28640, f, 0.28, f.len - 0.28, 0.08, 0.48, zBeamBot + 0.16, zFloor2 - 0.28, mats.matDarkInterior);

    // Térreo frente: porta madeira esquerda, medidor 39, 2 portões canelados cinza + trilho
    addFrameBox(g28640, f, 0.32, 1.48, -0.08, 0.12, zBase + 0.02, zBase + 2.28, mats.matWoodDoor);
    addFrameBox(g28640, f, 1.62, 1.98, -0.14, 0.04, zBase + 1.22, zBase + 1.74, mats.matMeterBox);
    addFrameBox(g28640, f, 1.76, 1.84, -0.12, -0.02, zBase + 1.72, zTop2 + 0.35, mats.matGalvMetal);
    addFrameBox(g28640, f, 2.08, 4.72, -0.08, 0.12, zBase + 0.02, zBase + 2.32, mats.matGrayGate);
    addFrameBox(g28640, f, 4.82, 7.65, -0.08, 0.12, zBase + 0.02, zBase + 2.32, mats.matGrayGate);
    addFrameBox(g28640, f, 0.28, 7.72, -0.14, -0.02, zBase + 2.33, zBase + 2.41, mats.matGalvMetal);
    // Tubo branco na ponta direita
    addFrameBox(g28640, f, f.len - 0.18, f.len - 0.06, -0.14, -0.02, zBase, zFloor2 + 2.8, mats.matWhitePvc);

    // 2º Pavimento: peitoril frontal em reboco bege liso + colunas + parede de tijolo/bloco nos fundos e laterais
    addFrameBox(g28640, f, 0.0, f.len, 0.0, 0.24, zFloor2, zFloor2 + 1.15, mats.matBeige39);
    for (const px of [0.0, 1.75, 4.05, 6.20, f.len - 0.26]) {
      addFrameBox(g28640, f, px, px + 0.26, 0.0, 0.24, zFloor2 + 1.15, zTop2, mats.matConcrete);
    }
    // Parede norte/sul em tijolo e bloco aparente da varanda (vista na foto diagonal 28640_front_2025-08_1.jpg)
    addFrameBox(g28640, f, 0.02, 0.24, 0.24, 3.10, zFloor2, zTop2 - 0.45, mats.matBrick);
    addFrameBox(g28640, f, 0.02, 0.24, 3.10, 5.45, zFloor2, zTop2 - 0.45, mats.matConcreteBlock);
    addFrameBox(g28640, f, 0.15, f.len - 0.15, 3.20, 5.45, zFloor2, zTop2, mats.matBrick);

    // Telhado alto inclinado sobre pilares
    addSlopedSlabRoof(g28640, f, -0.20, f.len + 0.20, -0.22, 5.85, zTop2 + 0.65, zTop2 + 0.05, 0.12, mats.matTileRoof);

    expGroup.add(g28640);
    registerCustomWallAndPick(
      bId,
      pts,
      { a: [-221.05, 194.99], b: [-218.11, 187.53], nx: -f.nx, ny: -f.ny, midX: -219.58, midY: 191.26, za: zBase, zb: zBase, streetName: 'Rua Periquito' },
      zBase,
      zTop2 - zBase,
      'colonial',
      '#ae5132'
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. GP1K_28679 + GP1K_28680 (Rodovia MG-462 Sul nº 12)
  //    Sobrado em tijolo cerâmico 8 furos aparente + estrutura concreta rústica
  //    + portão canelado azul royal vibrante + porta #12 + cesto azul na fachada
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const bId = 'gp1k_28679';
    const pts = getPts(bId, [
      [-186.21, 193.89], [-182.75, 194.51], [-182.74, 194.43], [-181.72, 181.68], [-186.13, 180.76], [-186.14, 182.84],
    ]);
    const bIdRear = 'gp1k_28680';
    const ptsRear = getPts(bIdRear, [
      [-186.14, 182.84], [-190.44, 182.6], [-190.47, 180.97], [-193.51, 180.55],
      [-193.67, 184.06], [-194.04, 192.48], [-190.53, 193.11], [-186.21, 193.89],
    ]);

    const zBase = Math.max(sampleElev(-181.72, 181.68), sampleElev(-182.75, 194.51)) + 0.18;
    const zFound = minCornerZ(pts) - 1.8;
    const zSlab2 = zBase + 3.08;
    const zTop2 = zBase + 6.18;

    const f = makeWallFrame(-181.72, 181.68, -182.75, 194.51, -186.0, 188.0);
    const g28679 = new THREE.Group();

    addPolyExtrude(g28679, pts, zFound, zBase + 0.05, mats.matFoundation);
    addPolyExtrude(g28679, pts, zBase, zTop2, mats.matBrick);

    // Cinta rústica de concreto entre pavimentos + pilares frontais
    addFrameBox(g28679, f, -0.04, f.len + 0.04, -0.06, 0.35, zSlab2 - 0.14, zSlab2 + 0.24, mats.matConcreteDark);
    for (const px of [0.0, 4.10, 9.65, f.len - 0.32]) {
      addFrameBox(g28679, f, px, px + 0.30, -0.06, 0.26, zBase, zTop2, mats.matConcreteDark);
    }

    // Portão azul royal canelado + faixa vertical creme #12 + porta estreita direita
    addFrameBox(g28679, f, 4.42, 9.55, -0.08, 0.12, zBase + 0.02, zSlab2 - 0.22, mats.matBlueGate);
    addFrameBox(g28679, f, 9.65, 10.60, -0.08, 0.12, zBase + 0.02, zSlab2 - 0.14, mats.matBeige39);
    addFrameBox(g28679, f, 10.65, 11.95, -0.08, 0.12, zBase + 0.02, zBase + 2.25, mats.matGrayGate);
    // Lixeira azul aramada na esquerda da parede de tijolo
    addFrameBox(g28679, f, 2.25, 3.05, -0.45, -0.04, zBase + 0.65, zBase + 1.05, mats.matBlueBasket);

    // 2 janelas de alumínio no 2º pavimento
    addFrameBox(g28679, f, 1.35, 3.35, -0.08, 0.12, zSlab2 + 1.15, zSlab2 + 2.25, mats.matAlumDark);
    addFrameBox(g28679, f, 5.65, 7.95, -0.08, 0.12, zSlab2 + 1.15, zSlab2 + 2.25, mats.matAlumDark);
    addFrameBox(g28679, f, 9.85, 11.45, -0.08, 0.12, zSlab2 + 1.15, zSlab2 + 2.25, mats.matDarkInterior);

    // Laje / telhado plano em fibrocimento
    addSlopedSlabRoof(g28679, f, -0.15, f.len + 0.15, -0.12, 4.45, zTop2 + 0.35, zTop2 + 0.02, 0.10, mats.matFibro);

    // Corpo traseiro escalonado gp1k_28680 (base em bloco + tijolo aparente acima)
    const zRearBase = minCornerZ(ptsRear) + 0.15;
    addPolyExtrude(g28679, ptsRear, zRearBase - 1.8, zRearBase + 1.95, mats.matConcreteBlock);
    addPolyExtrude(g28679, ptsRear, zRearBase + 1.95, zSlab2 + 2.1, mats.matBrick);
    const fRear = makeWallFrame(-190.53, 193.11, -186.21, 193.89, -188.5, 187.0);
    addSlopedSlabRoof(g28679, fRear, -0.1, fRear.len + 0.1, -0.1, 10.8, zSlab2 + 2.35, zSlab2 + 2.05, 0.10, mats.matFibro);

    expGroup.add(g28679);
    registerCustomWallAndPick(
      bId,
      pts,
      { a: [-181.72, 181.68], b: [-182.75, 194.51], nx: -f.nx, ny: -f.ny, midX: -182.24, midY: 188.10, za: zBase, zb: zBase, streetName: 'Rodovia MG-462' },
      zBase,
      zTop2 - zBase,
      'fibrocimento',
      '#787e85'
    );
    registerCustomWallAndPick(
      bIdRear,
      ptsRear,
      { a: [-190.53, 193.11], b: [-186.21, 193.89], nx: -fRear.nx, ny: -fRear.ny, midX: -188.37, midY: 193.50, za: zRearBase, zb: zRearBase, streetName: 'Rodovia MG-462' },
      zRearBase,
      zSlab2 + 2.1 - zRearBase,
      'fibrocimento',
      '#787e85'
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. GP1K_28718 + GP1K_28719 (Rodovia MG-462 Norte nº 183)
  //    Pórtico frontal em concreto + mureta baixa tijolo 8 furos + casa recuada
  //    em ocre envelhecido (#183), porta madeira, janela losango e 2º pav. tijolo
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const bId = 'gp1k_28718';
    const ptsFront = getPts(bId, [
      [-198.36, 219.59], [-196.06, 220.21], [-193.2, 220.98], [-190.17, 221.8], [-189.19, 218.58], [-197.14, 216.16],
    ]);
    const bIdMain = 'gp1k_28719';
    const ptsMain = getPts(bIdMain, [
      [-198.36, 219.59], [-199.19, 221.91], [-196.8, 222.64], [-189.06, 225.0], [-188.42, 222.27], [-190.17, 221.8],
    ]);

    const zBase = Math.max(sampleElev(-189.19, 218.58), sampleElev(-190.17, 221.80)) + 0.18;
    const zFound = minCornerZ(ptsFront) - 1.8;
    const zWallFront = zBase + 1.32;
    const zPortalTop = zBase + 3.45;
    const zHouseFloor2 = zBase + 3.25;
    const zHouseTop = zBase + 5.75;

    const f = makeWallFrame(-190.17, 221.80, -189.19, 218.58, -195.0, 220.0);
    const g28718 = new THREE.Group();

    // Mureta baixa frontal em tijolo cerâmico + retorno na divisa norte
    addFrameBox(g28718, f, -0.1, f.len + 0.1, -0.05, 0.24, zFound, zWallFront, mats.matBrick);
    addFrameBox(g28718, f, -0.15, 0.25, 0.0, 3.6, zFound, zPortalTop + 0.35, mats.matBrick);
    addFrameBox(g28718, f, f.len - 0.25, f.len + 0.15, 0.0, 3.6, zFound, zPortalTop + 0.10, mats.matBeigeTaupe);

    // Pórtico frontal em concreto aparente (2 pilares nas extremidades + viga alta vazada sem laje)
    addFrameBox(g28718, f, -0.05, 0.28, -0.08, 0.22, zBase, zPortalTop, mats.matConcrete);
    addFrameBox(g28718, f, f.len - 0.30, f.len + 0.04, -0.08, 0.22, zBase, zPortalTop, mats.matConcrete);
    addFrameBox(g28718, f, -0.05, f.len + 0.04, -0.08, 0.24, zPortalTop - 0.38, zPortalTop, mats.matConcrete);
    // Vigas longitudinais ligando o pórtico até a casa interna
    addFrameBox(g28718, f, 0.0, 0.26, 0.22, 3.5, zPortalTop - 0.36, zPortalTop, mats.matConcrete);
    addFrameBox(g28718, f, f.len - 0.28, f.len, 0.22, 3.5, zPortalTop - 0.36, zPortalTop, mats.matConcrete);

    // Casa recuada atrás do quintal (#183 em gp1k_28718): térreo em ocre envelhecido + 2º pav tijolo cerâmico
    addFrameBox(g28718, f, 0.0, f.len, 3.30, 8.35, zFound, zHouseFloor2, mats.matOchre183);
    addFrameBox(g28718, f, 0.0, f.len, 3.30, 8.35, zHouseFloor2, zHouseTop, mats.matBrick);
    // Pilastra central manchada + porta madeira + janela losango na face frontal da casa recuada (v ~ 3.22..3.34)
    addFrameBox(g28718, f, 1.35, 1.65, 3.16, 3.34, zBase, zHouseFloor2, mats.matConcreteDark);
    addFrameBox(g28718, f, 0.38, 1.24, 3.18, 3.34, zBase + 0.05, zBase + 2.15, mats.matWoodDoor);
    addFrameBox(g28718, f, 1.82, 3.02, 3.18, 3.34, zBase + 0.92, zBase + 2.08, mats.matDiamond183);
    addSlopedSlabRoof(g28718, f, -0.1, f.len + 0.1, 3.2, 8.5, zHouseTop + 0.35, zHouseTop + 0.05, 0.10, mats.matFibro);

    // Anexo contíguo ao norte (gp1k_28719): térreo reboco creme + platibanda telha colonial + 2º pav tijolo cerâmico
    const fHouse = makeWallFrame(-190.17, 221.80, -189.06, 225.00, -197.0, 221.0);
    addPolyExtrude(g28718, ptsMain, zFound, zBase + 0.05, mats.matFoundation);
    addPolyExtrude(g28718, ptsMain, zBase, zHouseFloor2, mats.matBeige39);
    addPolyExtrude(g28718, ptsMain, zHouseFloor2, zHouseTop, mats.matBrick);
    addSlopedSlabRoof(g28718, fHouse, -0.1, fHouse.len + 0.1, -0.25, 4.2, zHouseFloor2 + 0.25, zHouseFloor2 - 0.12, 0.10, mats.matTileRoof);

    expGroup.add(g28718);
    registerCustomWallAndPick(
      bId,
      ptsFront,
      { a: [-190.17, 221.8], b: [-189.19, 218.58], nx: -f.nx, ny: -f.ny, midX: -189.68, midY: 220.19, za: zBase, zb: zBase, streetName: 'Rodovia MG-462' },
      zBase,
      zPortalTop - zBase,
      'slab',
      '#b86342'
    );
    registerCustomWallAndPick(
      bIdMain,
      ptsMain,
      { a: [-189.06, 225.0], b: [-188.42, 222.27], nx: -fHouse.nx, ny: -fHouse.ny, midX: -188.74, midY: 223.64, za: zBase, zb: zBase, streetName: 'Rodovia MG-462' },
      zBase,
      zHouseTop - zBase,
      'fibrocimento',
      '#787e85'
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. GP1K_28778 + GP1K_28782 + GP1K_28783 (MG-462 Lado Leste × Rua Pardal)
  //    Muro alto bege texturizado na calçada + portão tela estreito + 2 medidores
  //    + tubo PVC azul-claro vertical + sobrado recuado c/ janela verde & marquise
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const bIdCorner = 'gp1k_28778';
    const pts778 = getPts(bIdCorner, [
      [-173.6, 209.03], [-173.94, 204.81], [-175.97, 204.51], [-179.08, 204.06], [-180.26, 208.78], [-174.09, 210.64],
    ]);
    const bIdMid = 'gp1k_28782';
    const pts782 = getPts(bIdMid, [
      [-171.99, 212.85], [-180.61, 210.18], [-181.22, 212.67], [-179.97, 212.97], [-180.6, 215.62], [-173.01, 217.5],
    ]);
    const bIdNorth = 'gp1k_28783';
    const pts783 = getPts(bIdNorth, [
      [-180.6, 215.62], [-181.87, 215.3], [-182.48, 217.8], [-181.14, 218.13],
      [-182.24, 222.53], [-174.28, 224.5], [-172.54, 220.87], [-173.77, 220.56], [-173.01, 217.5],
    ]);

    const zRoad778 = sampleElev(-180.26, 208.78) + 0.16;
    const zRoad783 = sampleElev(-182.24, 222.53) + 0.16;
    const zBase = Math.max(zRoad778, zRoad783);
    const zFound = Math.min(minCornerZ(pts778), minCornerZ(pts782), minCornerZ(pts783)) - 1.8;
    const zWallRetain = zBase + 3.05;
    const zTopMain = zBase + 6.35;

    const fEast = makeWallFrame(-180.26, 208.78, -182.24, 222.53, -174.0, 214.0);
    const gEast = new THREE.Group();

    // Grande muro frontal bege de arrimo ao longo do bordo leste da MG-462
    addFrameBox(gEast, fEast, 0.0, fEast.len, -0.05, 0.25, zFound, zWallRetain, mats.matEastBeige);
    // Marquise / caixa em balanço de concreto na esquina sul sobre Rua Pardal (28778)
    addFrameBox(gEast, fEast, -0.15, 2.25, -0.35, 3.20, zWallRetain + 0.35, zWallRetain + 1.85, mats.matEastBeige);
    addFrameBox(gEast, fEast, -0.18, 2.28, -0.38, 3.22, zWallRetain + 0.20, zWallRetain + 0.38, mats.matConcrete);
    addFrameBox(gEast, fEast, 0.15, 0.35, 0.0, 0.20, zWallRetain, zWallRetain + 0.35, mats.matConcreteDark);

    // Portão estreito tela metálica + twin medidores CEMIG brancos no muro (perto da esquina sul)
    addFrameBox(gEast, fEast, 2.45, 3.35, -0.10, 0.12, zBase + 0.02, zBase + 2.25, mats.matMeshGate);
    addFrameBox(gEast, fEast, 1.82, 2.15, -0.12, 0.04, zBase + 1.25, zBase + 1.62, mats.matMeterBox);
    addFrameBox(gEast, fEast, 1.82, 2.15, -0.12, 0.04, zBase + 1.70, zBase + 2.06, mats.matMeterBox);

    // Tubo PVC azul-claro vertical contínuo na fachada de 28782
    addFrameBox(gEast, fEast, 4.95, 5.12, -0.18, 0.02, zBase - 0.15, zTopMain - 0.10, mats.matBluePvc);

    // Corpos recuados dos sobrados leste em reboco bege liso
    addPolyExtrude(gEast, pts778, zFound, zWallRetain + 1.65, mats.matEastBeige);
    addPolyExtrude(gEast, pts782, zFound, zTopMain, mats.matEastBeige);
    addPolyExtrude(gEast, pts783, zFound, zTopMain, mats.matEastBeige);

    // Janela blindex com cortina verde no bloco norte + janela escura/cortina bege + pequeno respiro
    const fUpper = makeWallFrame(-181.14, 218.13, -182.24, 222.53, -174.0, 220.0);
    addFrameBox(gEast, fUpper, 1.05, 3.35, -0.10, 0.12, zWallRetain + 0.55, zWallRetain + 1.85, mats.matAlumCurtain);
    addFrameBox(gEast, fEast, 6.95, 8.65, -0.98, -0.68, zWallRetain + 0.25, zWallRetain + 1.75, mats.matDarkInterior);
    addFrameBox(gEast, fEast, 4.15, 4.75, 0.52, 0.72, zWallRetain + 1.55, zWallRetain + 2.15, mats.matDarkInterior);

    // Lajes/fibrocimento dos blocos leste
    addSlopedSlabRoof(gEast, fEast, 2.1, fEast.len + 0.1, -0.85, 8.8, zTopMain + 0.40, zTopMain + 0.02, 0.10, mats.matFibro);

    expGroup.add(gEast);
    registerCustomWallAndPick(
      bIdCorner,
      pts778,
      { a: [-179.08, 204.06], b: [-180.26, 208.78], nx: -fEast.nx, ny: -fEast.ny, midX: -179.67, midY: 206.42, za: zBase, zb: zBase, isCorner: true, streetName: 'Rua Pardal' },
      zBase,
      zWallRetain + 1.65 - zBase,
      'fibrocimento',
      '#787e85'
    );
    registerCustomWallAndPick(
      bIdMid,
      pts782,
      { a: [-180.61, 210.18], b: [-180.60, 215.62], nx: -fEast.nx, ny: -fEast.ny, midX: -180.61, midY: 212.90, za: zBase, zb: zBase, streetName: 'Rodovia MG-462' },
      zBase,
      zTopMain - zBase,
      'fibrocimento',
      '#787e85'
    );
    registerCustomWallAndPick(
      bIdNorth,
      pts783,
      { a: [-180.60, 215.62], b: [-182.24, 222.53], nx: -fEast.nx, ny: -fEast.ny, midX: -181.42, midY: 219.08, za: zBase, zb: zBase, streetName: 'Rodovia MG-462' },
      zBase,
      zTopMain - zBase,
      'fibrocimento',
      '#787e85'
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. POSTES REAIS CEMIG OBSERVADOS NO STREET VIEW (Esquina Leste & Duplo-T Periquito)
  //    + Cruzamento aéreo conectando à Travessa Pardal
  // ═══════════════════════════════════════════════════════════════════════════
  const poleConfigs = [
    { x: -179.5, y: 209.8, duploT: false, yaw: 0.35, h: 7.8 }, // Esquina MG-462 × Rua Pardal (28778 foto)
    { x: -219.4, y: 194.2, duploT: true, yaw: 1.22, h: 7.6 }, // Poste perfurado Duplo-T na Rua Periquito em frente #39 (28640 foto)
  ];
  const poleTops = [];
  for (const pc of poleConfigs) {
    const pz = sampleElev(pc.x, pc.y) + 0.08;
    const asm = computeRigidPoleAssembly(pc.x, pc.y, pz, pc.yaw, {
      shaftHeight: pc.h,
      armLength: 1.28,
      armHeight: pc.h - 0.55,
      lampLen: 0.48,
    });
    if (pc.duploT) {
      const colMat = mats.matConcrete;
      const flangeL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, asm.shaft.height), colMat);
      flangeL.position.set(asm.shaft.x, asm.shaft.y, asm.shaft.z);
      flangeL.rotation.z = pc.yaw;
      flangeL.castShadow = true;
      expGroup.add(flangeL);
      // Furos escuros simbólicos do poste duplo-T
      for (let hz = 1.2; hz <= 6.2; hz += 0.62) {
        const hole = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.10, 0.22), mats.matDarkInterior);
        hole.position.set(pc.x, pc.y, pz + hz);
        hole.rotation.z = pc.yaw;
        expGroup.add(hole);
      }
    } else {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.125, asm.shaft.height, 8), mats.matConcrete);
      cyl.rotation.x = Math.PI / 2;
      cyl.position.set(asm.shaft.x, asm.shaft.y, asm.shaft.z);
      cyl.castShadow = true;
      expGroup.add(cyl);
    }

    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(asm.arm.length, 0.085, 0.09), mats.matGalvMetal);
    crossArm.position.set(asm.arm.x, asm.arm.y, asm.arm.z);
    crossArm.rotation.z = asm.arm.yaw;
    expGroup.add(crossArm);

    const lampHead = new THREE.Mesh(new THREE.BoxGeometry(asm.lamp.length, 0.18, 0.09), mats.matGalvMetal);
    lampHead.position.set(asm.lamp.x, asm.lamp.y, asm.lamp.z);
    lampHead.rotation.z = asm.lamp.yaw;
    expGroup.add(lampHead);

    poleTops.push(new THREE.Vector3(asm.wireAnchor.x, asm.wireAnchor.y, asm.wireAnchor.z));
  }

  // Ramal aéreo real do poste Duplo-T (-219.4, 194.2) para o padrão do sobrado nº 39 em frente (gp1k_28640)
  // (Removidos ramais que apontavam para postes inexistentes da Travessa Pardal)
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x16191e });
  const crossLinks = [
    [poleTops[1], new THREE.Vector3(-219.6, 191.5, sampleElev(-219.6, 191.5) + 4.9)],
  ];
  for (const [pA, pB] of crossLinks) {
    const mid = pA.clone().lerp(pB, 0.5);
    mid.z -= 0.34;
    const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
    expGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.018, 4, false), wireMat));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. EXPANSÃO SEQUENCIAL: MG-462 NORTE & TRAVESSA PARDAL (gp1k_28683, 28704, 28785, 28675)
  // ═══════════════════════════════════════════════════════════════════════════
  // gp1k_28683 (#108): Muro bloco cinza + portão branco canelado + volume superior tijolo baiano c/ telha ondulada
  {
    const f = makeWallFrame(-197.7, 183.6, -207.6, 185.6, -203.4, 185.2);
    const z0 = sampleElev(-203.4, 182.5) - 0.5;
    const zG = sampleElev(-202.5, 184.5) + 0.14;
    // Muro frontal bloco de concreto cinza + portão canelado claro na esquerda
    addFrameBox(expGroup, f, 0.0, 2.3, -0.1, 0.18, z0, zG + 2.25, mats.matGrayGate);
    addFrameBox(expGroup, f, 2.3, 2.7, -0.16, 0.24, z0, zG + 2.42, mats.matConcrete);
    addFrameBox(expGroup, f, 2.7, f.len, -0.12, 0.20, z0, zG + 2.32, mats.matConcreteBlock);
    // Corpo principal tijolo baiano aparente + pilares de concreto + abertura
    addFrameBox(expGroup, f, 0.6, f.len - 0.4, 0.9, 6.2, z0, zG + 2.65, mats.matOchre183);
    addFrameBox(expGroup, f, 0.8, 7.6, 1.0, 5.4, zG + 2.65, zG + 5.10, mats.matBrick);
    addFrameBox(expGroup, f, 0.78, 1.15, 0.95, 1.35, zG + 2.65, zG + 5.18, mats.matConcrete);
    addFrameBox(expGroup, f, 7.25, 7.62, 0.95, 1.35, zG + 2.65, zG + 5.18, mats.matConcrete);
    addFrameBox(expGroup, f, 2.9, 5.2, 0.92, 1.12, zG + 3.05, zG + 4.72, mats.matDarkInterior);
    addSlopedSlabRoof(expGroup, f, 0.5, 7.9, 0.7, 5.65, zG + 5.02, zG + 5.48, 0.12, mats.matFibro);
    // Caixa d'água azul apoiada sobre laje no telhado de gp1k_28683
    const wtPad = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 0.24), mats.matConcrete);
    wtPad.position.set(-203.2, 187.8, zG + 5.30);
    wtPad.castShadow = true;
    expGroup.add(wtPad);
    const wt = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.58, 0.92, 14), mats.matBlueBasket);
    wt.rotation.x = Math.PI / 2;
    wt.position.set(-203.2, 187.8, zG + 5.88);
    wt.castShadow = true;
    expGroup.add(wt);
  }

  // gp1k_28704: Muro frontal bloco cerâmico inacabado + viga concreto + fachada interna reboco ocre c/ janela losango
  {
    const f = makeWallFrame(-200.7, 213.8, -210.5, 214.4, -206.0, 218.0);
    const z0 = sampleElev(-205.5, 216.0) - 0.5;
    const zG = sampleElev(-205.5, 214.2) + 0.14;
    // Muro dianteiro tijolo baiano aberto + viga superior concreto
    addFrameBox(expGroup, f, 0.0, f.len, -0.1, 0.16, z0, zG + 1.32, mats.matBrick);
    addFrameBox(expGroup, f, 0.0, 1.4, -0.12, 0.20, zG + 1.32, zG + 3.2, mats.matBrick);
    addFrameBox(expGroup, f, f.len - 1.4, f.len, -0.12, 0.20, zG + 1.32, zG + 3.2, mats.matBrick);
    addFrameBox(expGroup, f, 0.0, f.len, -0.16, 0.26, zG + 3.05, zG + 3.45, mats.matConcrete);
    // Corpo principal recuado reboco ocre com porta madeira e janela quadriculada com grade losango
    addFrameBox(expGroup, f, 0.4, f.len - 0.4, 2.2, 8.2, z0, zG + 3.55, mats.matOchre183);
    addFrameBox(expGroup, f, 2.1, 3.2, 2.12, 2.28, zG + 0.15, zG + 2.32, mats.matWoodDoor);
    addFrameBox(expGroup, f, 4.7, 6.7, 2.12, 2.28, zG + 0.95, zG + 2.28, mats.matDiamond183);
    addFrameBox(expGroup, f, 4.2, 4.5, 2.10, 2.32, z0, zG + 3.55, mats.matConcrete);
    addSlopedSlabRoof(expGroup, f, 0.2, f.len - 0.2, 1.8, 8.4, zG + 3.55, zG + 3.92, 0.14, mats.matFibro);
  }

  // gp1k_28785 (MG-462 Norte): Muro alto reboco áspero + portão cinza escuro + tijolo superior c/ telha ondulada
  {
    const f = makeWallFrame(-174.6, 225.7, -183.9, 223.7, -179.0, 228.8);
    const z0 = sampleElev(-179.0, 228.8) - 0.5;
    const zG = sampleElev(-179.2, 224.8) + 0.14;
    addFrameBox(expGroup, f, 0.0, 4.8, -0.14, 0.18, z0, zG + 2.55, mats.matConcrete);
    addFrameBox(expGroup, f, 4.8, 8.3, -0.06, 0.16, z0, zG + 2.32, mats.matGrayGate);
    addFrameBox(expGroup, f, 8.3, f.len, -0.14, 0.20, z0, zG + 2.58, mats.matConcrete);
    addFrameBox(expGroup, f, 4.6, 8.5, -0.18, 0.28, zG + 2.32, zG + 2.66, mats.matConcreteDark);
    // Guarda-corpo superior metálico improvisado sobre o muro
    addFrameBox(expGroup, f, 0.2, 4.7, -0.02, 0.05, zG + 3.15, zG + 3.22, mats.matBlackSteel);
    for (const uPost of [0.4, 2.4, 4.5]) {
      addFrameBox(expGroup, f, uPost, uPost + 0.06, -0.02, 0.05, zG + 2.55, zG + 3.22, mats.matBlackSteel);
    }
    // Volume residencial superior em tijolo baiano + cobertura ondulada
    addFrameBox(expGroup, f, 0.6, f.len - 0.6, 1.4, 6.8, z0, zG + 5.25, mats.matBrick);
    addFrameBox(expGroup, f, 2.0, 4.4, 1.32, 1.48, zG + 3.45, zG + 4.75, mats.matWhitePvc);
    addSlopedSlabRoof(expGroup, f, 0.4, f.len - 0.4, 1.1, 7.0, zG + 5.22, zG + 5.58, 0.12, mats.matFibro);
  }

  // Nota: gp1k_28675 coincide com a pegada da Casa de Referência (Travessa Pardal, 39) — preservada intacta no modelo original buildReferenceHouse.

  group.add(expGroup);
}
