import * as THREE from 'three';

function maxAniso(renderer) {
  return renderer?.capabilities?.getMaxAnisotropy?.() || 1;
}

function heightDataToNormalTexture(heightData, w, h, strength = 2.4, renderer = null) {
  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const ctx = normCanvas.getContext('2d');
  const out = ctx.createImageData(w, h);
  const dst = out.data;

  const sampleH = (x, y) => {
    const xx = ((x % w) + w) % w;
    const yy = ((y % h) + h) % h;
    return heightData[yy * w + xx];
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sampleH(x - 1, y);
      const hR = sampleH(x + 1, y);
      const hU = sampleH(x, y - 1);
      const hD = sampleH(x, y + 1);
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);
      const i = (y * w + x) * 4;
      dst[i] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      dst[i + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst[i + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[i + 3] = 255;
    }
  }

  ctx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(normCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (renderer) tex.anisotropy = maxAniso(renderer);
  return tex;
}

export function makeAsphaltPbrMaps(renderer) {
  const sz = 512;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#282c33';
  ctx.fillRect(0, 0, sz, sz);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = sz;
  rCanvas.height = sz;
  const rCtx = rCanvas.getContext('2d');
  rCtx.fillStyle = '#dedede';
  rCtx.fillRect(0, 0, sz, sz);

  const hData = new Float32Array(sz * sz);
  hData.fill(0.5);

  let s = 9871;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  // Trilhos longitudinais de pneu mais escuros e polidos + brita mineral fina
  for (let y = 0; y < sz; y++) {
    const laneU = y / sz;
    const rutL = Math.exp(-Math.pow((laneU - 0.30) / 0.085, 2));
    const rutR = Math.exp(-Math.pow((laneU - 0.70) / 0.085, 2));
    const laneWear = (rutL + rutR) * 0.65;
    for (let x = 0; x < sz; x++) {
      const grain = (rnd() - 0.5) * 0.42;
      hData[y * sz + x] = 0.5 + grain * 0.5 - laneWear * 0.06;
      const rRoll = rnd();
      if (rRoll < 0.28) {
        const g = Math.floor(34 + rnd() * 34 - laneWear * 11);
        ctx.fillStyle = `rgb(${Math.max(18, g)},${Math.max(20, g + 2)},${Math.max(23, g + 5)})`;
        ctx.fillRect(x, y, 2, 2);
        const rg = Math.floor(204 + rnd() * 44 - laneWear * 56);
        rCtx.fillStyle = `rgb(${Math.max(118, rg)},${Math.max(118, rg)},${Math.max(118, rg)})`;
        rCtx.fillRect(x, y, 2, 2);
      } else if (rRoll > 0.991) {
        ctx.fillStyle = 'rgba(136,142,152,0.24)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  // Variações tonais suaves de desgaste/recapeamento (sem bordas quadradas marcadas)
  for (let p = 0; p < 4; p++) {
    const cx = rnd() * sz;
    const cy = rnd() * sz;
    const rad = 42 + rnd() * 56;
    const grad = ctx.createRadialGradient(cx, cy, rad * 0.15, cx, cy, rad);
    grad.addColorStop(0, 'rgba(24, 27, 32, 0.22)');
    grad.addColorStop(0.6, 'rgba(24, 27, 32, 0.10)');
    grad.addColorStop(1, 'rgba(24, 27, 32, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    const rGrad = rCtx.createRadialGradient(cx, cy, rad * 0.15, cx, cy, rad);
    rGrad.addColorStop(0, 'rgba(155, 155, 155, 0.28)');
    rGrad.addColorStop(1, 'rgba(155, 155, 155, 0)');
    rCtx.fillStyle = rGrad;
    rCtx.beginPath();
    rCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    rCtx.fill();
  }
  // Micro-trincas orgânicas discretas de asfalto envelhecido
  ctx.strokeStyle = 'rgba(16,18,22,0.40)';
  ctx.lineWidth = 1.1;
  for (let k = 0; k < 8; k++) {
    let cx = rnd() * sz;
    let cy = rnd() * sz;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let step = 0; step < 14; step++) {
      cx += (rnd() - 0.5) * 30;
      cy += (rnd() - 0.5) * 30;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso(renderer);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso(renderer);

  const normalMap = heightDataToNormalTexture(hData, sz, sz, 1.55, renderer);
  return { map, normalMap, roughnessMap };
}

export function makeSidewalkPbrMaps(renderer) {
  const sz = 512;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#aeb3bc';
  ctx.fillRect(0, 0, sz, sz);

  const hData = new Float32Array(sz * sz);
  hData.fill(0.65);

  let s = 4421;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 12000; i++) {
    const x = Math.floor(rnd() * sz);
    const y = Math.floor(rnd() * sz);
    const tone = Math.floor(156 + rnd() * 32);
    ctx.fillStyle = `rgb(${tone},${tone + 2},${tone + 4})`;
    ctx.fillRect(x, y, 2, 2);
    hData[y * sz + x] = 0.54 + rnd() * 0.2;
  }
  // Sutis variações tonais entre placas de concreto
  for (let py = 0; py < sz; py += 128) {
    for (let px = 0; px < sz; px += 128) {
      const shade = (rnd() - 0.5) * 16;
      ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${shade / 260})` : `rgba(38,40,46,${-shade / 200})`;
      ctx.fillRect(px, py, 128, 128);
    }
  }

  // Juntas de placas cimentadas de calçada
  ctx.fillStyle = 'rgba(55, 60, 68, 0.46)';
  for (let p = 0; p < sz; p += 128) {
    ctx.fillRect(p, 0, 5, sz);
    ctx.fillRect(0, p, sz, 5);
    for (let k = 0; k < sz; k++) {
      for (let d = 0; d < 4; d++) {
        hData[k * sz + ((p + d) % sz)] = 0.16;
        hData[((p + d) % sz) * sz + k] = 0.16;
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso(renderer);
  const normalMap = heightDataToNormalTexture(hData, sz, sz, 1.9, renderer);
  return { map, normalMap };
}

export function makeCurbPbrMaps(renderer) {
  const sz = 512;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d4cfc4';
  ctx.fillRect(0, 0, sz, sz);

  const hData = new Float32Array(sz * sz);
  hData.fill(0.62);

  let s = 7731;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 12000; i++) {
    const x = Math.floor(rnd() * sz);
    const y = Math.floor(rnd() * sz);
    const v = Math.floor(184 + rnd() * 38);
    ctx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
    ctx.fillRect(x, y, 2, 2);
    hData[y * sz + x] = 0.54 + rnd() * 0.16;
  }

  // Escurecimento sutil na sarjeta (v próximo de 0) e topo desgastado
  const g = ctx.createLinearGradient(0, sz, 0, 0);
  g.addColorStop(0, 'rgba(55,58,64,0.34)');
  g.addColorStop(0.28, 'rgba(65,68,72,0.07)');
  g.addColorStop(1, 'rgba(255,255,255,0.09)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, sz, sz);

  // Juntas reais de pré-moldado a cada 1 metro (u = metros -> 1 unidade por peça)
  ctx.fillStyle = 'rgba(42, 46, 52, 0.55)';
  ctx.fillRect(0, 0, 6, sz);
  ctx.fillRect(sz - 5, 0, 5, sz);
  for (let y = 0; y < sz; y++) {
    for (let d = 0; d < 5; d++) hData[y * sz + d] = 0.15;
    for (let d = 1; d <= 4; d++) hData[y * sz + (sz - d)] = 0.15;
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso(renderer);
  const normalMap = heightDataToNormalTexture(hData, sz, sz, 2.2, renderer);
  return { map, normalMap };
}

export function makeRoofPbrMaps(renderer) {
  const sz = 256;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dcd8d4';
  ctx.fillRect(0, 0, sz, sz);

  const hData = new Float32Array(sz * sz);

  for (let y = 0; y < sz; y++) {
    const rowY = y % 16;
    const rowWave = rowY < 13 ? 0.48 + Math.sin((rowY / 13) * Math.PI) * 0.16 : 0.16;
    for (let x = 0; x < sz; x++) {
      const colWave = 0.5 + 0.5 * Math.sin(((x % 24) / 24) * Math.PI * 2);
      hData[y * sz + x] = Math.min(1, rowWave + colWave * 0.28);
    }
  }

  for (let y = 0; y < sz; y += 16) {
    ctx.fillStyle = 'rgba(28,24,20,0.38)';
    ctx.fillRect(0, y + 13, sz, 3);
    for (let x = 0; x < sz; x += 24) {
      const shade = ((x * 7 + y * 13) % 26) - 13;
      const g = 216 + shade;
      ctx.fillStyle = `rgb(${g}, ${g - 2}, ${g - 4})`;
      ctx.fillRect(x + 1, y + 1, 21, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 2, y + 2, 7, 10);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso(renderer);
  const normalMap = heightDataToNormalTexture(hData, sz, sz, 2.8, renderer);
  return { map, normalMap };
}

export function makeCorrugatedRoofPbrMaps(renderer) {
  const sz = 256;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b4b8be';
  ctx.fillRect(0, 0, sz, sz);

  const hData = new Float32Array(sz * sz);
  let s = 3319;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  // Ondulação longitudinal clássica de fibrocimento / zinco + sobreposição de chapas
  for (let y = 0; y < sz; y++) {
    const seamY = y % 64;
    const stepDrop = seamY < 4 ? 0.14 : 0.0;
    for (let x = 0; x < sz; x++) {
      const wave = 0.5 + 0.5 * Math.sin((x / sz) * Math.PI * 2 * 16);
      const grain = (rnd() - 0.5) * 0.08;
      hData[y * sz + x] = Math.max(0.1, Math.min(1.0, 0.25 + wave * 0.62 - stepDrop + grain));
    }
  }

  for (let x = 0; x < sz; x += 16) {
    const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, '#969ba3');
    grad.addColorStop(0.35, '#d4d8de');
    grad.addColorStop(0.75, '#aeb3bb');
    grad.addColorStop(1, '#8c9199');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 16, sz);
  }

  // Juntas de sobreposição das telhas + leve pátina mineral
  for (let y = 0; y < sz; y += 64) {
    ctx.fillStyle = 'rgba(35, 38, 44, 0.36)';
    ctx.fillRect(0, y, sz, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.fillRect(0, y + 3, sz, 2);
  }
  for (let i = 0; i < 1600; i++) {
    const px = Math.floor(rnd() * sz);
    const py = Math.floor(rnd() * sz);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(60, 56, 48, 0.10)' : 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(px, py, 3, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso(renderer);
  const normalMap = heightDataToNormalTexture(hData, sz, sz, 2.5, renderer);
  return { map, normalMap };
}

export function makeFoundationPbrMaps(renderer) {
  const sz = 512;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b877e';
  ctx.fillRect(0, 0, sz, sz);

  const hData = new Float32Array(sz * sz);
  hData.fill(0.5);
  let s = 8821;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  // Alvenaria de bloco estrutural / arrimo cimentado (48px altura x 96px largura em 512px)
  for (let by = 0; by < sz; by += 48) {
    const shift = ((by / 48) % 2) * 48;
    for (let bx = -48 + shift; bx < sz; bx += 96) {
      const tone = Math.floor(122 + rnd() * 30);
      ctx.fillStyle = `rgb(${tone}, ${tone - 3}, ${tone - 8})`;
      ctx.fillRect(bx + 3, by + 3, 90, 42);
      for (let yy = Math.max(0, by + 3); yy < Math.min(sz, by + 45); yy++) {
        for (let xx = Math.max(0, bx + 3); xx < Math.min(sz, bx + 93); xx++) {
          hData[yy * sz + xx] = 0.70;
        }
      }
    }
    ctx.fillStyle = 'rgba(48, 45, 40, 0.48)';
    ctx.fillRect(0, by, sz, 3);
  }

  // Manchas de umidade e chapisco mineral
  for (let i = 0; i < 8500; i++) {
    const px = Math.floor(rnd() * sz);
    const py = Math.floor(rnd() * sz);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(40,36,30,0.09)' : 'rgba(220,215,205,0.06)';
    ctx.fillRect(px, py, 3, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso(renderer);
  const normalMap = heightDataToNormalTexture(hData, sz, sz, 2.1, renderer);
  return { map, normalMap };
}

export function makeFacadePbrMaps(renderer) {
  const w = 2048;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const e = document.createElement('canvas');
  e.width = w;
  e.height = h;
  const eCtx = e.getContext('2d');
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Canvas compacto 1024x512 para normalMap + roughnessMap rápido e detalhado
  const nw = 1024;
  const nh = 512;
  const hData = new Float32Array(nw * nh);
  hData.fill(0.55);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = nw;
  rCanvas.height = nh;
  const rCtx = rCanvas.getContext('2d');
  rCtx.fillStyle = '#dedede';
  rCtx.fillRect(0, 0, nw, nh);

  const fillHeightRect = (x, y, rw, rh, val) => {
    const sx = Math.max(0, Math.floor(x * 0.5));
    const sy = Math.max(0, Math.floor(y * 0.5));
    const ex = Math.min(nw, Math.ceil((x + rw) * 0.5));
    const ey = Math.min(nh, Math.ceil((y + rh) * 0.5));
    for (let yy = sy; yy < ey; yy++) {
      for (let xx = sx; xx < ex; xx++) {
        hData[yy * nw + xx] = val;
      }
    }
  };

  // 8 estilos reais observados no Street View de Pedreira (reboco mineiro, tijolo furado + pilar concreto, cerâmica, comércio)
  const styles = [
    { wall: '#ece4d6', trim: '#c7bdb0', plinth: '#7d756b', brick: false, ceramic: false, concreteFrame: false, garage: false, shop: false, winFrame: '#d8d2c7' },
    { wall: '#e2d7c5', trim: '#b8aa96', plinth: '#6c645a', brick: false, ceramic: false, concreteFrame: false, garage: true,  shop: false, winFrame: '#2d3748' },
    { wall: '#b86242', trim: '#8a867e', plinth: '#78746d', brick: true,  ceramic: false, concreteFrame: true,  garage: false, shop: false, winFrame: '#334155' },
    { wall: '#d0d7dd', trim: '#95a3af', plinth: '#5b6773', brick: false, ceramic: false, concreteFrame: false, garage: true,  shop: false, winFrame: '#1f2937' },
    { wall: '#e6c5b2', trim: '#c39c88', plinth: '#7b5f53', brick: false, ceramic: false, concreteFrame: false, garage: false, shop: false, winFrame: '#f1ede6' },
    { wall: '#cde0d8', trim: '#97b2a6', plinth: '#586d64', brick: false, ceramic: false, concreteFrame: false, garage: false, shop: false, winFrame: '#334155' },
    { wall: '#e4ded5', trim: '#94a3b8', plinth: '#475569', brick: false, ceramic: false, concreteFrame: false, garage: false, shop: true,  winFrame: '#334155' },
    { wall: '#d8cfc2', trim: '#9a9083', plinth: '#635b52', brick: false, ceramic: true,  concreteFrame: false, garage: false, shop: false, winFrame: '#1e293b' },
  ];

  const colW = w / 8;
  const floorH = h / 2;

  for (let col = 0; col < 8; col++) {
    const x0 = col * colW;
    const st = styles[col];
    ctx.fillStyle = st.wall;
    ctx.fillRect(x0, 0, colW, h);

    if (st.brick) {
      // Tijolo cerâmico furado alaranjado + estrutura de pilares/vigas de concreto aparente
      fillHeightRect(x0, 0, colW, h, 0.36);
      for (let by = 0; by < h; by += 20) {
        const rowIdx = Math.floor(by / 20);
        const shift = rowIdx % 2 === 0 ? 0 : 20;
        for (let bx = -20 + shift; bx < colW; bx += 42) {
          const rx = Math.max(x0, x0 + bx + 2);
          const rw = Math.min(x0 + colW, x0 + bx + 40) - rx;
          if (rw <= 2) continue;
          const tone = ((bx * 3 + by * 5) % 20) - 10;
          ctx.fillStyle = `rgb(${176 + tone}, ${92 + Math.floor(tone * 0.65)}, ${58 + Math.floor(tone * 0.45)})`;
          ctx.fillRect(rx, by + 2, rw, 16);
          fillHeightRect(rx, by + 2, rw, 16, 0.72);
        }
        ctx.fillStyle = 'rgba(182, 174, 162, 0.62)';
        ctx.fillRect(x0, by, colW, 3);
      }
      if (st.concreteFrame) {
        // Pilares laterais e cinta de concreto cinza cru típicas de Itabira
        ctx.fillStyle = '#97948d';
        ctx.fillRect(x0, 0, 14, h);
        ctx.fillRect(x0 + colW - 14, 0, 14, h);
        ctx.fillRect(x0, floorH - 22, colW, 24);
        ctx.fillRect(x0, 0, colW, 20);
        fillHeightRect(x0, 0, 14, h, 0.78);
        fillHeightRect(x0 + colW - 14, 0, 14, h, 0.78);
        fillHeightRect(x0, floorH - 22, colW, 24, 0.80);
      }
    } else if (st.ceramic) {
      // Revestimento cerâmico / canjiquinha bege-cinza no térreo + pastilha discreta acima
      fillHeightRect(x0, 0, colW, h, 0.56);
      for (let by = floorH; by < h; by += 18) {
        const shift = ((by / 18) % 2) * 16;
        for (let bx = -16 + shift; bx < colW; bx += 32) {
          const rx = Math.max(x0, x0 + bx + 1);
          const rw = Math.min(x0 + colW, x0 + bx + 30) - rx;
          if (rw <= 2) continue;
          const t = ((bx * 5 + by * 7) % 18) - 9;
          ctx.fillStyle = `rgb(${198 + t}, ${188 + t}, ${175 + t})`;
          ctx.fillRect(rx, by + 1, rw, 15);
          fillHeightRect(rx, by + 1, rw, 15, 0.72);
        }
        ctx.fillStyle = 'rgba(95, 88, 78, 0.35)';
        ctx.fillRect(x0, by, colW, 2);
      }
      rCtx.fillStyle = '#929292';
      rCtx.fillRect(x0 * 0.5, floorH * 0.5, colW * 0.5, floorH * 0.5);
    } else {
      let plasterSeed = ((col + 1) * 92821 + 1337) >>> 0;
      const plasterRnd = () => ((plasterSeed = (Math.imul(plasterSeed, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < 2400; i++) {
        const px = x0 + Math.floor(plasterRnd() * colW);
        const py = Math.floor(plasterRnd() * h);
        const pw = 2 + Math.floor(plasterRnd() * 4);
        const ph = 2 + Math.floor(plasterRnd() * 3);
        const isLight = plasterRnd() > 0.48;
        ctx.fillStyle = isLight ? 'rgba(255,255,255,0.045)' : 'rgba(48,40,32,0.042)';
        ctx.fillRect(px, py, pw, ph);
        const hx = Math.floor(px * 0.5);
        const hy = Math.floor(py * 0.5);
        if (hx < nw && hy < nh) hData[hy * nw + hx] = isLight ? 0.58 : 0.51;
      }
      const wg = ctx.createLinearGradient(0, h - 120, 0, h);
      wg.addColorStop(0, 'rgba(30,25,20,0)');
      wg.addColorStop(1, 'rgba(30,25,20,0.16)');
      ctx.fillStyle = wg;
      ctx.fillRect(x0, h - 120, colW, 120);
    }

    // Rodapé cerâmico / cimentado no térreo
    ctx.fillStyle = st.plinth;
    ctx.fillRect(x0, h - 54, colW, 54);
    fillHeightRect(x0, h - 54, colW, 54, 0.68);
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.fillRect(x0, h - 56, colW, 4);

    for (let floor = 0; floor < 2; floor++) {
      const fy = floor * floorH;
      // Cimalha / laje divisória entre pavimentos (na base e topo de cada pavimento)
      ctx.fillStyle = st.trim;
      ctx.fillRect(x0, fy, colW, 18);
      fillHeightRect(x0, fy, colW, 18, 0.78);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(x0, fy + 18, colW, 4);

      if (floor === 1 && st.shop) {
        // Porta de aço comercial ondulada + faixa superior de placa comercial
        ctx.fillStyle = '#334155';
        ctx.fillRect(x0 + 26, fy + 114, 204, 394);
        ctx.fillStyle = '#536275';
        ctx.fillRect(x0 + 34, fy + 124, 188, 380);
        fillHeightRect(x0 + 34, fy + 124, 188, 380, 0.42);
        rCtx.fillStyle = '#787878';
        rCtx.fillRect((x0 + 34) * 0.5, (fy + 124) * 0.5, 94, 190);
        for (let gy = fy + 136; gy < fy + 498; gy += 15) {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(x0 + 36, gy, 184, 4);
          fillHeightRect(x0 + 36, gy, 184, 5, 0.25);
        }
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(x0 + 20, fy + 72, 216, 36);
        fillHeightRect(x0 + 20, fy + 72, 216, 36, 0.85);
        for (let sx = x0 + 28; sx < x0 + 228; sx += 28) {
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(sx, fy + 72, 10, 36);
        }
        continue;
      }

      if (floor === 1 && st.garage) {
        // Portão basculante de chapa metálica + janela residencial ao lado
        ctx.fillStyle = '#2d3748';
        ctx.fillRect(x0 + 24, fy + 150, 136, 358);
        ctx.fillStyle = col === 1 ? '#57687c' : '#64748b';
        ctx.fillRect(x0 + 28, fy + 158, 128, 348);
        fillHeightRect(x0 + 28, fy + 158, 128, 348, 0.38);
        rCtx.fillStyle = '#848484';
        rCtx.fillRect((x0 + 28) * 0.5, (fy + 158) * 0.5, 64, 174);
        for (let gy = fy + 174; gy < fy + 502; gy += 22) {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(x0 + 30, gy, 124, 5);
          fillHeightRect(x0 + 30, gy, 124, 6, 0.24);
        }
        const wx = x0 + 176;
        const wy = fy + 140;
        ctx.fillStyle = '#8b8378';
        ctx.fillRect(wx - 5, wy - 5, 62, 146);
        fillHeightRect(wx - 5, wy - 5, 62, 146, 0.72);
        ctx.fillStyle = '#182433';
        ctx.fillRect(wx, wy, 52, 136);
        fillHeightRect(wx, wy, 52, 136, 0.20);
        rCtx.fillStyle = '#282828';
        rCtx.fillRect(wx * 0.5, wy * 0.5, 26, 68);
        ctx.fillStyle = 'rgba(175,215,245,0.32)';
        ctx.fillRect(wx + 6, wy + 8, 16, 110);
        ctx.fillStyle = st.winFrame;
        ctx.fillRect(wx + 25, wy, 3, 136);
        continue;
      }

      const winPositions = floor === 1 && col % 2 === 0 ? [x0 + 138] : [x0 + 34, x0 + 146];
      for (const wx of winPositions) {
        const wy = fy + 118;
        const ww = 74;
        const wh = 152;
        ctx.fillStyle = '#6d655b';
        ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 20);
        fillHeightRect(wx - 6, wy - 6, ww + 12, wh + 20, 0.74);

        // Peitoril saliente abaixo da janela
        ctx.fillStyle = '#bfb7ab';
        ctx.fillRect(wx - 5, wy + wh, ww + 10, 14);
        fillHeightRect(wx - 5, wy + wh, ww + 10, 14, 0.86);

        // Vidro escuro reflexivo
        ctx.fillStyle = '#152232';
        ctx.fillRect(wx, wy, ww, wh);
        fillHeightRect(wx, wy, ww, wh, 0.18);
        rCtx.fillStyle = '#262626';
        rCtx.fillRect(wx * 0.5, wy * 0.5, ww * 0.5, wh * 0.5);

        if (col === 4 || col === 5) {
          ctx.fillStyle = '#3d4f60';
          ctx.fillRect(wx + 2, wy + 2, 18, wh - 4);
          fillHeightRect(wx + 2, wy + 2, 18, wh - 4, 0.44);
          for (let ly = wy + 8; ly < wy + wh - 6; ly += 10) {
            ctx.fillStyle = '#24313d';
            ctx.fillRect(wx + 4, ly, 14, 3);
          }
        }

        ctx.fillStyle = 'rgba(175,215,248,0.28)';
        ctx.beginPath();
        ctx.moveTo(wx + 4, wy + 4);
        ctx.lineTo(wx + 36, wy + 4);
        ctx.lineTo(wx + 12, wy + wh - 6);
        ctx.lineTo(wx + 4, wy + wh - 6);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = st.winFrame;
        ctx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
        ctx.fillRect(wx, wy + wh * 0.46, ww, 4);

        if (floor === 1 && col === 3) {
          ctx.fillStyle = 'rgba(30,41,59,0.78)';
          for (let gx = wx + 10; gx < wx + ww; gx += 14) {
            ctx.fillRect(gx, wy, 2, wh);
          }
        }

        if ((col + floor + wx) % 3 !== 0) {
          eCtx.fillStyle = '#ffcf78';
          eCtx.fillRect(wx + 4, wy + 4, ww - 8, wh - 8);
        }
      }

      if (floor === 1 && col % 2 === 0) {
        const dx = x0 + 36;
        const dy = fy + 148;
        ctx.fillStyle = '#8b7e70';
        ctx.fillRect(dx - 5, dy - 5, 80, 365);
        fillHeightRect(dx - 5, dy - 5, 80, 365, 0.72);
        ctx.fillStyle = col === 7 ? '#2c3643' : '#5c3c27';
        ctx.fillRect(dx, dy, 70, 360);
        fillHeightRect(dx, dy, 70, 360, 0.34);
        ctx.strokeStyle = col === 7 ? '#475569' : '#82573a';
        ctx.lineWidth = 4;
        ctx.strokeRect(dx + 8, dy + 14, 54, 148);
        ctx.strokeRect(dx + 8, dy + 178, 54, 160);
        ctx.fillStyle = '#e2c15a';
        ctx.fillRect(dx + 54, dy + 166, 6, 12);
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso(renderer);

  const emissiveMap = new THREE.CanvasTexture(e);
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  const normalMap = heightDataToNormalTexture(hData, nw, nh, 2.2, renderer);

  return { map, emissiveMap, normalMap, roughnessMap };
}

export function makeContinuousMasonryWallPbrMaps(renderer) {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const hData = new Float32Array(w * h);

  // Base em reboco / concreto aparente neutro
  ctx.fillStyle = '#c8c2b7';
  ctx.fillRect(0, 0, w, h);
  hData.fill(0.54);

  // Fiadas discretas de blocos de concreto/cimento
  const rows = 8;
  const cols = 8;
  const rh = h / rows;
  const cw = w / cols;
  let s = 8821;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const bx = Math.round(col * cw + off);
      const by = Math.round(r * rh);
      const tone = 186 + Math.floor((rnd() - 0.5) * 20);
      ctx.fillStyle = `rgb(${tone + 4}, ${tone}, ${tone - 6})`;
      ctx.fillRect(bx + 1, by + 1, Math.ceil(cw) - 2, Math.ceil(rh) - 2);
    }
    ctx.fillStyle = 'rgba(85,80,72,0.28)';
    ctx.fillRect(0, Math.round(r * rh), w, 2);
  }
  // Micro-granulação orgânica de reboco/chapisco
  for (let i = 0; i < 4200; i++) {
    const px = Math.floor(rnd() * w);
    const py = Math.floor(rnd() * h);
    const a = 0.04 + rnd() * 0.07;
    ctx.fillStyle = rnd() > 0.45 ? `rgba(60,55,48,${a})` : `rgba(240,236,228,${a})`;
    ctx.fillRect(px, py, 2 + Math.floor(rnd() * 3), 2 + Math.floor(rnd() * 2));
    hData[py * w + px] += (rnd() - 0.5) * 0.14;
  }
  // Juntas de bloco no mapa de relevo
  for (let r = 0; r < rows; r++) {
    const py = Math.round(r * rh);
    for (let x = 0; x < w; x++) hData[py * w + x] = 0.32;
  }
  // Escurecimento sutil de umidade/terra na base (v = 0) e leve desgaste no topo
  const botGrad = ctx.createLinearGradient(0, h * 0.62, 0, h);
  botGrad.addColorStop(0, 'rgba(65,58,48,0)');
  botGrad.addColorStop(1, 'rgba(65,58,48,0.28)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso(renderer);
  const normalMap = heightDataToNormalTexture(hData, w, h, 1.4, renderer);
  return { map, normalMap };
}

export function makeWallFencePbrMaps(renderer) {
  const w = 1024;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const bayW = w / 4;

  const nw = 512;
  const nh = 128;
  const hData = new Float32Array(nw * nh);
  hData.fill(0.55);

  const setH = (x, y, rw, rh, val) => {
    const sx = Math.max(0, Math.floor(x * 0.5));
    const sy = Math.max(0, Math.floor(y * 0.5));
    const ex = Math.min(nw, Math.ceil((x + rw) * 0.5));
    const ey = Math.min(nh, Math.ceil((y + rh) * 0.5));
    for (let yy = sy; yy < ey; yy++) {
      for (let xx = sx; xx < ex; xx++) hData[yy * nw + xx] = val;
    }
  };

  // Muros e portões reais vistos em Pedreira (reboco + grade, bloco cinza + chapa azul, tijolo + ferro, creme + basculante)
  const styles = [
    { wall: '#e4ddd0', cap: '#9e978d', gate: '#1f2937', mode: 'plaster', bars: true },
    { wall: '#95999e', cap: '#6f747b', gate: '#2c4a6b', mode: 'block',   bars: false },
    { wall: '#b05b40', cap: '#8a8278', gate: '#1e293b', mode: 'brick',   bars: true },
    { wall: '#ebe5da', cap: '#78716c', gate: '#64748b', mode: 'plaster', bars: false },
  ];

  for (let b = 0; b < 4; b++) {
    const x0 = b * bayW;
    const st = styles[b];
    ctx.fillStyle = st.wall;
    ctx.fillRect(x0, 0, bayW, h);

    if (st.mode === 'brick' || st.mode === 'block') {
      setH(x0, 0, bayW, h, 0.35);
      for (let by = 18; by < h; by += 18) {
        const sh = ((by / 18) % 2) * 18;
        for (let bx = -18 + sh; bx < bayW; bx += 36) {
          const rx = Math.max(x0, x0 + bx + 1);
          const rw = Math.min(x0 + bayW, x0 + bx + 35) - rx;
          if (rw > 1) {
            ctx.fillStyle =
              st.mode === 'brick'
                ? ((bx + by) % 24 === 0 ? '#9c4e36' : '#b86244')
                : ((bx + by) % 24 === 0 ? '#858a90' : '#9ca1a7');
            ctx.fillRect(rx, by + 1, rw, 15);
            setH(rx, by + 1, rw, 15, 0.72);
          }
        }
        ctx.fillStyle = 'rgba(215,208,198,0.45)';
        ctx.fillRect(x0, by, bayW, 2);
      }
    } else {
      let wallSeed = ((b + 1) * 48271 + 7919) >>> 0;
      const wallRnd = () => ((wallSeed = (Math.imul(wallSeed, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < 650; i++) {
        const isLight = wallRnd() > 0.48;
        ctx.fillStyle = isLight ? 'rgba(255,255,255,0.045)' : 'rgba(42,36,30,0.045)';
        ctx.fillRect(x0 + Math.floor(wallRnd() * bayW), Math.floor(wallRnd() * h), 2 + Math.floor(wallRnd() * 3), 2);
      }
    }

    ctx.fillStyle = st.cap;
    ctx.fillRect(x0, 0, bayW, 18);
    setH(x0, 0, bayW, 18, 0.85);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x0, 18, bayW, 4);

    const gx = x0 + 68;
    const gw = 116;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(gx - 4, 24, gw + 8, h - 24);
    ctx.fillStyle = st.gate;
    ctx.fillRect(gx, 28, gw, h - 28);
    setH(gx, 28, gw, h - 28, 0.38);

    if (st.bars) {
      ctx.fillStyle = '#94a3b8';
      for (let bx = gx + 8; bx < gx + gw; bx += 12) {
        ctx.fillRect(bx, 32, 3, h - 36);
        setH(bx, 32, 4, h - 36, 0.78);
      }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      for (let by = 38; by < h; by += 20) {
        ctx.fillRect(gx + 6, by, gw - 12, 4);
      }
    }
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(gx + 6, 134, 6, 14);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso(renderer);
  const normalMap = heightDataToNormalTexture(hData, nw, nh, 2.2, renderer);
  return { map, normalMap };
}
