import * as THREE from 'three';
import {
  LAT0,
  LON0,
  KX,
  KY,
  MIN_C,
  MAX_C,
  SPAN_C,
  lonLatToLocal,
  lonLatToTile,
  tileLonLatBounds,
} from './geo.js';

export const ORTHO_RES = 4096;

export async function loadTerrainSystem({ renderer, onProgress }) {
  onProgress?.('Carregando relevo topográfico de 1 m...', 18);
  const resp = await fetch('/api/terrain-grid');
  if (!resp.ok) throw new Error('Falha ao obter grade de relevo 1m');

  const gridN = Number(resp.headers.get('X-Grid-N') || 180);
  const minC = Number(resp.headers.get('X-Min-C') || MIN_C);
  const maxC = Number(resp.headers.get('X-Max-C') || MAX_C);
  const zMin = Number(resp.headers.get('X-Z-Min') || 722.6);
  const spanC = maxC - minC;

  const buf = await resp.arrayBuffer();
  const elevGrid = new Float32Array(buf);

  function sampleElev(mx, my) {
    const fx = Math.max(0, Math.min(gridN - 1.0001, ((mx - minC) / spanC) * (gridN - 1)));
    const fy = Math.max(0, Math.min(gridN - 1.0001, ((my - minC) / spanC) * (gridN - 1)));
    const i0 = Math.floor(fx);
    const j0 = Math.floor(fy);
    const i1 = Math.min(gridN - 1, i0 + 1);
    const j1 = Math.min(gridN - 1, j0 + 1);
    const tx = fx - i0;
    const ty = fy - j0;
    const v00 = elevGrid[j0 * gridN + i0];
    const v10 = elevGrid[j0 * gridN + i1];
    const v01 = elevGrid[j1 * gridN + i0];
    const v11 = elevGrid[j1 * gridN + i1];
    return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
  }

  function sampleElevWorld(wx, wz) {
    return sampleElev(wx, -wz);
  }

  // Criar malha do terreno reamostrada bilinearmente em 260x260 (encostas e ruas mais suaves)
  const meshN = Math.max(gridN, 260);
  const geo = new THREE.PlaneGeometry(spanC, spanC, meshN - 1, meshN - 1);
  const pos = geo.attributes.position;
  const colArr = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = sampleElev(vx, vy);
    pos.setZ(i, vz);

    const sx = (sampleElev(vx + 2, vy) - sampleElev(vx - 2, vy)) / 4;
    const sy = (sampleElev(vx, vy + 2) - sampleElev(vx, vy - 2)) / 4;
    const slope = Math.hypot(sx, sy);
    const hNorm = Math.min(1, Math.max(0, vz / 160));

    if (slope > 0.52) {
      c.setRGB(0.38, 0.31, 0.25);
    } else {
      c.setRGB(
        THREE.MathUtils.lerp(0.24, 0.34, hNorm),
        THREE.MathUtils.lerp(0.45, 0.42, hNorm),
        THREE.MathUtils.lerp(0.20, 0.24, hNorm)
      );
    }
    colArr[i * 3] = c.r;
    colArr[i * 3 + 1] = c.g;
    colArr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  geo.computeVertexNormals();

  // Canvas da Ortofoto em 4K (respeitando limite máximo da GPU)
  const orthoRes = Math.min(ORTHO_RES, renderer.capabilities?.maxTextureSize || ORTHO_RES);
  const orthoCanvas = document.createElement('canvas');
  orthoCanvas.width = orthoRes;
  orthoCanvas.height = orthoRes;
  const ctx = orthoCanvas.getContext('2d');

  // Base mineral verde-oliva enquanto os tiles da ortofoto carregam
  ctx.fillStyle = '#3f5634';
  ctx.fillRect(0, 0, orthoRes, orthoRes);

  const orthoTex = new THREE.CanvasTexture(orthoCanvas);
  orthoTex.colorSpace = THREE.SRGBColorSpace;
  orthoTex.anisotropy = renderer.capabilities?.getMaxAnisotropy?.() || 1;
  orthoTex.minFilter = THREE.LinearMipmapLinearFilter;
  orthoTex.magFilter = THREE.LinearFilter;

  const orthoMat = new THREE.MeshStandardMaterial({
    map: orthoTex,
    roughness: 0.94,
    metalness: 0.0,
  });
  // Micro-detalhe procedural dependente da declividade (terra vermelha de Itabira e rocha em taludes íngremes)
  orthoMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTerrLocalPos;
        varying vec3 vTerrLocalNorm;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTerrLocalPos = position;
        vTerrLocalNorm = normalize(normal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTerrLocalPos;
        varying vec3 vTerrLocalNorm;
        float terrHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float terrNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = terrHash(i);
          float b = terrHash(i + vec2(1.0, 0.0));
          float c = terrHash(i + vec2(0.0, 1.0));
          float d = terrHash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float nFine = terrNoise(vTerrLocalPos.xy * 0.34);
        float nMed  = terrNoise(vTerrLocalPos.xy * 0.09 + 13.7);
        float nPatch = terrNoise(vTerrLocalPos.xy * 0.035 + vec2(vTerrLocalPos.z * 0.04, -vTerrLocalPos.z * 0.03));
        float grain = (nFine * 0.55 + nMed * 0.45) - 0.5;
        float steep = smoothstep(0.91, 0.62, abs(vTerrLocalNorm.z));
        vec3 itabiraSoil = vec3(0.45, 0.30, 0.21);
        vec3 ironRock = vec3(0.35, 0.33, 0.30);
        vec3 slopeTint = mix(itabiraSoil, ironRock, smoothstep(0.28, 0.72, nPatch));
        diffuseColor.rgb = mix(diffuseColor.rgb, slopeTint * (0.88 + grain * 0.36), steep * 0.24);
        diffuseColor.rgb *= (1.0 + grain * 0.08);`,
      );
  };

  const topoMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.93,
    metalness: 0.0,
  });

  const terrainMesh = new THREE.Mesh(geo, orthoMat);
  terrainMesh.name = 'terreno_ortofoto';
  terrainMesh.receiveShadow = true;

  // Saia do diorama arquitetônico
  const skirtBase = -24;
  const skirtVerts = [];
  const skirtIdx = [];
  const sideLoops = [
    Array.from({ length: gridN }, (_, i) => [minC + (i / (gridN - 1)) * spanC, minC]),
    Array.from({ length: gridN }, (_, i) => [maxC, minC + (i / (gridN - 1)) * spanC]),
    Array.from({ length: gridN }, (_, i) => [maxC - (i / (gridN - 1)) * spanC, maxC]),
    Array.from({ length: gridN }, (_, i) => [minC, maxC - (i / (gridN - 1)) * spanC]),
  ];
  let vBase = 0;
  for (const loop of sideLoops) {
    for (let i = 0; i < loop.length; i++) {
      const [lx, ly] = loop[i];
      skirtVerts.push(lx, ly, sampleElev(lx, ly), lx, ly, skirtBase);
    }
    for (let i = 0; i < loop.length - 1; i++) {
      const a = vBase + i * 2;
      const b = a + 1;
      const cIdx = a + 2;
      const d = a + 3;
      skirtIdx.push(a, b, cIdx, b, d, cIdx);
    }
    vBase += loop.length * 2;
  }
  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtVerts, 3));
  skirtGeo.setIndex(skirtIdx);
  skirtGeo.computeVertexNormals();
  const skirtMesh = new THREE.Mesh(
    skirtGeo,
    new THREE.MeshStandardMaterial({ color: 0x242830, roughness: 0.92, side: THREE.DoubleSide })
  );
  skirtMesh.name = 'terreno_saia';

  // Máscara rápida 256x256 indicando áreas com cobertura real da ortofoto municipal z20/z21
  const COV_N = 256;
  const localCov = new Uint8Array(COV_N * COV_N);
  const cachedLocalTiles = [];
  let localMunicipalLoaded = false;

  // Mapeamento Local (mx, my) -> Canvas (px, py)
  function localToOrthoPx(mx, my) {
    return [
      ((mx - minC) / spanC) * orthoRes,
      ((maxC - my) / spanC) * orthoRes,
    ];
  }

  function drawTileImage(img, tx, ty, z, markLocal = false) {
    const b = tileLonLatBounds(tx, ty, z);
    const [mx0, myN] = lonLatToLocal(b.west, b.north);
    const [mx1, myS] = lonLatToLocal(b.east, b.south);
    const [px0, py0] = localToOrthoPx(mx0, myN);
    const [px1, py1] = localToOrthoPx(mx1, myS);
    const w = px1 - px0;
    const h = py1 - py0;
    if (px1 < 0 || py1 < 0 || px0 > orthoRes || py0 > orthoRes) return;
    ctx.drawImage(img, px0, py0, w + 0.6, h + 0.6);
    if (markLocal) {
      const cx0 = Math.max(0, Math.floor((px0 / orthoRes) * COV_N));
      const cy0 = Math.max(0, Math.floor((py0 / orthoRes) * COV_N));
      const cx1 = Math.min(COV_N - 1, Math.ceil((px1 / orthoRes) * COV_N));
      const cy1 = Math.min(COV_N - 1, Math.ceil((py1 / orthoRes) * COV_N));
      for (let cy = cy0; cy <= cy1; cy++) {
        const rowOff = cy * COV_N;
        for (let cx = cx0; cx <= cx1; cx++) localCov[rowOff + cx] = 1;
      }
    }
  }

  function hasLocalOrthoAt(mx, my) {
    const cx = Math.floor(((mx - minC) / spanC) * COV_N);
    const cy = Math.floor(((maxC - my) / spanC) * COV_N);
    if (cx < 0 || cx >= COV_N || cy < 0 || cy >= COV_N) return false;
    return localCov[cy * COV_N + cx] === 1;
  }

  const SAMPLE_RES = 1024;
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = SAMPLE_RES;
  sampleCanvas.height = SAMPLE_RES;
  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  let cachedSamplePixels = null;
  let sampleDirty = true;

  function invalidateOrthoSample() {
    sampleDirty = true;
  }

  function getOrthoSamplePixels() {
    if (!sampleDirty && cachedSamplePixels) return cachedSamplePixels;
    sampleCtx.drawImage(orthoCanvas, 0, 0, SAMPLE_RES, SAMPLE_RES);
    cachedSamplePixels = {
      res: SAMPLE_RES,
      data: sampleCtx.getImageData(0, 0, SAMPLE_RES, SAMPLE_RES).data,
    };
    sampleDirty = false;
    return cachedSamplePixels;
  }

  function fetchTileImage(url, timeoutMs = 6000) {
    return new Promise((resolve) => {
      let done = false;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        img.onload = img.onerror = null;
        img.src = '';
        resolve(null);
      }, timeoutMs);
      const finish = (val) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(val);
      };
      img.onload = () => finish(img);
      img.onerror = () => finish(null);
      img.src = url;
    });
  }

  // Pré-carga rápida dos tiles locais z20/z21 do Geoportal antes de construir telhados e caixas d'água
  async function composeLocalMunicipalOrtho(progressCb) {
    if (localMunicipalLoaded) return orthoCanvas;
    try {
      progressCb?.('Carregando ortofoto municipal de alta definição...', 22);
      const manifestResp = await fetch('/api/ortho-manifest');
      const manifest = manifestResp.ok ? await manifestResp.json() : { z20: [], z21: [] };
      const z20 = manifest.z20 || [];
      const z21 = manifest.z21 || [];
      const total = Math.max(1, z20.length + z21.length);
      let loaded = 0;

      const loadLocal = async (tiles, z, batchSize = 64) => {
        for (let i = 0; i < tiles.length; i += batchSize) {
          const slice = tiles.slice(i, i + batchSize);
          await Promise.all(
            slice.map(async ([x, y]) => {
              const img = await fetchTileImage(`/api/ortho-tile/${z}/${x}/${y}`, 5500);
              if (img) {
                drawTileImage(img, x, y, z, true);
                cachedLocalTiles.push({ img, x, y, z });
              }
            })
          );
          loaded += slice.length;
          const pct = Math.min(32, 22 + Math.round((loaded / total) * 10));
          progressCb?.(`Carregando ortofoto municipal (${loaded}/${total})...`, pct);
        }
      };

      await loadLocal(z20, 20, 64);
      await loadLocal(z21, 21, 64);
      localMunicipalLoaded = cachedLocalTiles.length > 0;
      invalidateOrthoSample();
      orthoTex.needsUpdate = true;
    } catch (err) {
      console.warn('Falha ao pré-carregar ortofoto municipal local:', err);
    }
    return orthoCanvas;
  }

  // Composição assíncrona híbrida: Esri z18 (ou Wayback histórico por ano) + z20 Itabira + z21 Geoportal
  async function composeOrthophoto(onComplete, waybackReleaseId = '') {
    try {
      const westLon = LON0 + minC / KX;
      const eastLon = LON0 + maxC / KX;
      const southLat = LAT0 + minC / KY;
      const northLat = LAT0 + maxC / KY;

      if (waybackReleaseId) {
        const [xMin18, yMin18] = lonLatToTile(westLon, northLat, 18);
        const [xMax18, yMax18] = lonLatToTile(eastLon, southLat, 18);
        const wbJobs = [];
        for (let x = xMin18; x <= xMax18; x++) {
          for (let y = yMin18; y <= yMax18; y++) {
            wbJobs.push([18, x, y]);
          }
        }
        for (let i = 0; i < wbJobs.length; i += 24) {
          const slice = wbJobs.slice(i, i + 24);
          await Promise.all(
            slice.map(async ([z, x, y]) => {
              const img = await fetchTileImage(`/api/wayback-tile/${encodeURIComponent(waybackReleaseId)}/${z}/${x}/${y}`);
              if (img) drawTileImage(img, x, y, z);
            })
          );
          orthoTex.needsUpdate = true;
        }
        invalidateOrthoSample();
        onComplete?.(orthoCanvas);
        return;
      }

      if (!localMunicipalLoaded) {
        await composeLocalMunicipalOrtho();
      }

      const [xMin18, yMin18] = lonLatToTile(westLon, northLat, 18);
      const [xMax18, yMax18] = lonLatToTile(eastLon, southLat, 18);
      const baseJobs = [];
      for (let x = xMin18; x <= xMax18; x++) {
        for (let y = yMin18; y <= yMax18; y++) {
          baseJobs.push([18, x, y]);
        }
      }

      // 1. Base completa z18 Esri para cobrir as bordas além do recorte municipal
      await Promise.all(
        baseJobs.map(async ([z, x, y]) => {
          const img = await fetchTileImage(`/api/ortho-tile/${z}/${x}/${y}`);
          if (img) drawTileImage(img, x, y, z);
        })
      );

      // 2. Reaplicar instantaneamente o mosaico 0.27m/px Itabira z20 + z21 por cima sem refazer requisições
      for (const t of cachedLocalTiles) {
        drawTileImage(t.img, t.x, t.y, t.z);
      }

      invalidateOrthoSample();
      orthoTex.needsUpdate = true;
      onComplete?.(orthoCanvas);
    } catch (err) {
      console.warn('Erro parcial na composição da ortofoto:', err);
      onComplete?.(orthoCanvas);
    }
  }

  return {
    zMin,
    gridN,
    minC,
    maxC,
    spanC,
    sampleElev,
    sampleElevWorld,
    terrainMesh,
    skirtMesh,
    orthoRes,
    orthoCanvas,
    orthoTex,
    orthoMat,
    topoMat,
    hasLocalOrthoAt,
    getOrthoSamplePixels,
    composeLocalMunicipalOrtho,
    composeOrthophoto,
  };
}

// Amostragem de vegetação real via ExG = 2G - R - B sobre o mosaico da ortofoto
export function detectVegetationFromOrtho(orthoCanvas, sampleElev, isBlockedFn, targetCount = 1100, preSampled = null) {
  let res;
  let imgData;
  if (preSampled?.data && preSampled?.res) {
    res = preSampled.res;
    imgData = preSampled.data;
  } else {
    res = Math.min(1024, orthoCanvas.width || ORTHO_RES);
    const tmp = document.createElement('canvas');
    tmp.width = res;
    tmp.height = res;
    const ctx = tmp.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(orthoCanvas, 0, 0, res, res);
    imgData = ctx.getImageData(0, 0, res, res).data;
  }
  const spots = [];

  let seed = 42019;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Grade espaçada (~11m mínimo entre árvores) + leve aleatoriedade orgânica
  const stepM = 11.0;
  const candidates = [];
  for (let my = MIN_C + 22; my <= MAX_C - 22; my += stepM) {
    for (let mx = MIN_C + 22; mx <= MAX_C - 22; mx += stepM) {
      const jx = mx + (rand() - 0.5) * 6.5;
      const jy = my + (rand() - 0.5) * 6.5;
      if (isBlockedFn && isBlockedFn(jx, jy)) continue;

      const px = Math.max(0, Math.min(res - 1, Math.round(((jx - MIN_C) / SPAN_C) * res)));
      const py = Math.max(0, Math.min(res - 1, Math.round(((MAX_C - jy) / SPAN_C) * res)));
      const idx = (py * res + px) * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const exg = 2 * g - r - b;

      // Verde real confirmado na ortofoto (matas, quintais, encostas)
      if (exg >= 22 && g > 48 && g < 210) {
        candidates.push({
          x: jx,
          y: jy,
          z: sampleElev(jx, jy),
          exg,
          scale: 0.82 + rand() * 0.42,
          tint: rand(),
        });
      }
    }
  }

  // Embaralhar determinístico se houver mais candidatos do que o limite
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }

  for (let i = 0; i < Math.min(targetCount, candidates.length); i++) {
    spots.push(candidates[i]);
  }
  return spots;
}
