import * as THREE from 'three';
import { buildGeometryFromBuffers } from './geo.js';

const STORAGE_KEY = 'pedreira3d_building_overrides_v1';

export function loadBuildingOverrides() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveBuildingOverrides(map) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

export function resizeImageToDataUrl(fileOrImg, maxDim = 768) {
  return new Promise((resolve, reject) => {
    const processImg = (img) => {
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(32, Math.round((img.width || maxDim) * scale));
      const h = Math.max(32, Math.round((img.height || maxDim) * scale));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    if (fileOrImg instanceof HTMLImageElement) {
      processImg(fileOrImg);
      return;
    }
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onload = () => processImg(img);
      img.onerror = reject;
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(fileOrImg);
  });
}

export function createBuildingEditor({
  group,
  renderer,
  sampleElev,
  buildingRegistry,
  batchMeshes,
  facadeMaps,
  roofMaps,
  fibroMaps,
  foundationMaps,
  wallFenceMaps,
}) {
  const editedGroup = new THREE.Group();
  editedGroup.name = 'edificacoes_editadas';
  group.add(editedGroup);

  const highlightGroup = new THREE.Group();
  highlightGroup.name = 'edificacao_selecionada_destaque';
  group.add(highlightGroup);

  const overrides = loadBuildingOverrides();
  const hiddenSnapshots = new Map(); // bId -> array de { geo, startV, endV, prevXYZ }
  const customMeshes = new Map(); // bId -> THREE.Group

  function collapseBatchBuilding(meta) {
    if (!meta || hiddenSnapshots.has(meta.bId)) return;
    const saved = [];
    for (const slice of meta.slices || []) {
      const mesh = batchMeshes[slice.meshKey];
      const posAttr = mesh?.geometry?.attributes?.position;
      if (!posAttr || slice.endV <= slice.startV) continue;
      const prevXYZ = new Float32Array((slice.endV - slice.startV) * 3);
      for (let v = slice.startV, k = 0; v < slice.endV; v++, k += 3) {
        prevXYZ[k] = posAttr.getX(v);
        prevXYZ[k + 1] = posAttr.getY(v);
        prevXYZ[k + 2] = posAttr.getZ(v);
        posAttr.setXYZ(v, 0, 0, -9999);
      }
      posAttr.needsUpdate = true;
      saved.push({ posAttr, startV: slice.startV, endV: slice.endV, prevXYZ });
    }
    hiddenSnapshots.set(meta.bId, saved);
  }

  function restoreBatchBuilding(bId) {
    const saved = hiddenSnapshots.get(bId);
    if (!saved) return;
    for (const s of saved) {
      for (let v = s.startV, k = 0; v < s.endV; v++, k += 3) {
        s.posAttr.setXYZ(v, s.prevXYZ[k], s.prevXYZ[k + 1], s.prevXYZ[k + 2]);
      }
      s.posAttr.needsUpdate = true;
    }
    hiddenSnapshots.delete(bId);
  }

  function disposeGroupChildren(grp) {
    while (grp.children.length) {
      const ch = grp.children.pop();
      if (ch.isGroup) disposeGroupChildren(ch);
      ch.geometry?.dispose();
      if (Array.isArray(ch.material)) {
        ch.material.forEach((m) => m.dispose());
      } else if (ch.material) {
        if (ch.material.userData?.ownsTexture && ch.material.map) {
          ch.material.map.dispose();
        }
        ch.material.dispose();
      }
    }
  }

  function getDefaultRoofType(meta) {
    if (meta.defaultRoofType) return meta.defaultRoofType;
    return meta.defaultIsColonial ? 'colonial' : 'slab';
  }

  function buildCustomBuildingMesh(meta, ov) {
    const existing = customMeshes.get(meta.bId);
    if (existing) {
      editedGroup.remove(existing);
      disposeGroupChildren(existing);
      customMeshes.delete(meta.bId);
    }

    const bGrp = new THREE.Group();
    bGrp.name = `editado_${meta.bId}`;

    const h = THREE.MathUtils.clamp(Number(ov.height ?? meta.defaultH), 2.2, 22.0);
    const colBay = Number.isInteger(ov.wallStyle) ? ov.wallStyle : meta.defaultBay;
    const uBayOffset = (colBay % 8) * 0.125;
    const roofType = ov.roofType || getDefaultRoofType(meta);
    const hasFence = ov.hasFence !== undefined ? Boolean(ov.hasFence) : meta.defaultHasFence;
    const wallTint = new THREE.Color(ov.wallColor || '#ffffff');
    const roofTint = new THREE.Color(ov.roofColor || meta.defaultRoofHex || '#c25b3b');

    const { pts, ax, zFound, zSill } = meta;
    const zTop = zSill + h;
    const floors = Math.max(1, Math.round(h / 3.1));

    // 1. Fundação em alvenaria + Paredes segmentadas sem corte de janela
    const foundPos = [];
    const foundUv = [];
    const foundIdx = [];
    const wallPos = [];
    const wallUv = [];
    const wallIdx = [];

    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      const segLen = Math.hypot(x1 - x0, y1 - y0);
      if (segLen < 0.05) continue;

      const fBase = foundPos.length / 3;
      const fH = Math.max(0.2, zSill + 0.12 - zFound);
      foundPos.push(x0, y0, zFound, x1, y1, zFound, x1, y1, zSill + 0.12, x0, y0, zSill + 0.12);
      foundUv.push(0, 0, segLen * 0.45, 0, segLen * 0.45, fH * 0.45, 0, fH * 0.45);
      foundIdx.push(fBase, fBase + 1, fBase + 2, fBase, fBase + 2, fBase + 3);

      const nU = Math.max(1, Math.round(segLen / 4.2));
      for (let su = 0; su < nU; su++) {
        const t0 = su / nU;
        const t1 = (su + 1) / nU;
        const sx0 = x0 + (x1 - x0) * t0;
        const sy0 = y0 + (y1 - y0) * t0;
        const sx1 = x0 + (x1 - x0) * t1;
        const sy1 = y0 + (y1 - y0) * t1;

        for (let fl = 0; fl < floors; fl++) {
          const fz0 = zSill + (fl / floors) * h;
          const fz1 = zSill + ((fl + 1) / floors) * h;
          const v0 = fl === 0 ? 0.0 : 0.5;
          const v1 = fl === 0 ? 0.5 : 1.0;
          const wBase = wallPos.length / 3;
          wallPos.push(sx0, sy0, fz0, sx1, sy1, fz0, sx1, sy1, fz1, sx0, sy0, fz1);
          wallUv.push(uBayOffset, v0, uBayOffset + 0.125, v0, uBayOffset + 0.125, v1, uBayOffset, v1);
          wallIdx.push(wBase, wBase + 1, wBase + 2, wBase, wBase + 2, wBase + 3);
        }
      }
    }

    if (foundPos.length) {
      const fMesh = new THREE.Mesh(
        buildGeometryFromBuffers(foundPos, foundUv, null, foundIdx),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: foundationMaps?.map || null,
          normalMap: foundationMaps?.normalMap || null,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughness: 0.94,
        })
      );
      bGrp.add(fMesh);
    }
    if (wallPos.length) {
      const wMat = new THREE.MeshStandardMaterial({
        color: wallTint,
        map: facadeMaps.map,
        normalMap: facadeMaps.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: facadeMaps.roughnessMap,
        emissiveMap: facadeMaps.emissiveMap,
        emissive: new THREE.Color(0xffb85c),
        emissiveIntensity: batchMeshes.wallMat?.emissiveIntensity || 0,
        roughness: 0.88,
      });
      const wMesh = new THREE.Mesh(buildGeometryFromBuffers(wallPos, wallUv, null, wallIdx), wMat);
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      bGrp.add(wMesh);
    }

    // 2. Telhado (Colonial, Fibrocimento Ondulado, ou Laje com Platibanda)
    if (roofType === 'colonial' || roofType === 'fibrocimento') {
      const isFibro = roofType === 'fibrocimento';
      const tilePos = [];
      const tileUv = [];
      const tileIdx = [];
      const ridgePos = [];
      const ridgeIdx = [];

      const eaveExpand = isFibro ? 0.25 : 0.42;
      const eavePts = pts.map(([px, py]) => {
        const dx = px - ax.cx;
        const dy = py - ax.cy;
        const d = Math.hypot(dx, dy) || 1;
        return [px + (dx / d) * eaveExpand, py + (dy / d) * eaveExpand];
      });
      const ridgeLen = Math.max(0.2, (ax.lenU - ax.lenV) * 0.42);
      const ridgeZ = zTop + (isFibro
        ? Math.min(0.95, Math.max(0.42, ax.lenV * 0.085))
        : Math.min(2.35, Math.max(1.2, ax.lenV * 0.19)));
      const rA = [ax.cx - ax.ux * ridgeLen * 0.5, ax.cy - ax.uy * ridgeLen * 0.5];
      const rB = [ax.cx + ax.ux * ridgeLen * 0.5, ax.cy + ax.uy * ridgeLen * 0.5];

      for (let i = 0; i < eavePts.length; i++) {
        const [p0x, p0y] = eavePts[i];
        const [p1x, p1y] = eavePts[(i + 1) % eavePts.length];
        const mx = 0.5 * (p0x + p1x);
        const my = 0.5 * (p0y + p1y);
        const dA = Math.hypot(mx - rA[0], my - rA[1]);
        const dB = Math.hypot(mx - rB[0], my - rB[1]);
        const tBase = tilePos.length / 3;
        const segL = Math.hypot(p1x - p0x, p1y - p0y);

        if (Math.abs(dA - dB) < segL * 0.35 && ridgeLen > 0.6) {
          const pickFirstA =
            Math.hypot(p0x - rA[0], p0y - rA[1]) + Math.hypot(p1x - rB[0], p1y - rB[1]) <=
            Math.hypot(p0x - rB[0], p0y - rB[1]) + Math.hypot(p1x - rA[0], p1y - rA[1]);
          const vNear = pickFirstA ? rA : rB;
          const vFar = pickFirstA ? rB : rA;
          tilePos.push(
            p0x, p0y, zTop - 0.06,
            p1x, p1y, zTop - 0.06,
            vFar[0], vFar[1], ridgeZ,
            vNear[0], vNear[1], ridgeZ
          );
          tileUv.push(0, 0, segL * 0.25, 0, segL * 0.25, 1, 0, 1);
          tileIdx.push(tBase, tBase + 1, tBase + 2, tBase, tBase + 2, tBase + 3);
        } else {
          const apex = dA <= dB ? rA : rB;
          tilePos.push(p0x, p0y, zTop - 0.06, p1x, p1y, zTop - 0.06, apex[0], apex[1], ridgeZ);
          tileUv.push(0, 0, segL * 0.25, 0, segL * 0.125, 1);
          tileIdx.push(tBase, tBase + 1, tBase + 2);
        }
      }

      if (ridgeLen > 0.35) {
        const nx = -ax.uy * 0.14;
        const ny = ax.ux * 0.14;
        ridgePos.push(
          rA[0] - nx, rA[1] - ny, ridgeZ + 0.06,
          rB[0] - nx, rB[1] - ny, ridgeZ + 0.06,
          rB[0] + nx, rB[1] + ny, ridgeZ + 0.06,
          rA[0] + nx, rA[1] + ny, ridgeZ + 0.06
        );
        ridgeIdx.push(0, 1, 2, 0, 2, 3);
      }

      const activeMaps = isFibro && fibroMaps ? fibroMaps : roofMaps;
      const roofMat = new THREE.MeshStandardMaterial({
        color: roofTint,
        map: activeMaps.map,
        normalMap: activeMaps.normalMap,
        normalScale: new THREE.Vector2(1.05, 1.05),
        roughness: isFibro ? 0.82 : 0.72,
        side: THREE.DoubleSide,
      });
      const rMesh = new THREE.Mesh(buildGeometryFromBuffers(tilePos, tileUv, null, tileIdx), roofMat);
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      bGrp.add(rMesh);

      if (ridgePos.length) {
        const capMesh = new THREE.Mesh(
          buildGeometryFromBuffers(ridgePos, null, null, ridgeIdx),
          new THREE.MeshStandardMaterial({ color: roofTint.clone().multiplyScalar(0.78), roughness: 0.72, side: THREE.DoubleSide })
        );
        bGrp.add(capMesh);
      }
    } else {
      const vecPts = pts.map((p) => new THREE.Vector2(p[0], p[1]));
      const tris = THREE.ShapeUtils.triangulateShape(vecPts, []);
      const slabPos = [];
      const slabIdx = [];
      for (const p of pts) slabPos.push(p[0], p[1], zTop);
      for (const [a, b, c] of tris) slabIdx.push(a, b, c);
      const sMesh = new THREE.Mesh(
        buildGeometryFromBuffers(slabPos, null, null, slabIdx),
        new THREE.MeshStandardMaterial({ color: roofTint, roughness: 0.88 })
      );
      sMesh.receiveShadow = true;
      bGrp.add(sMesh);

      const parPos = [];
      const parIdx = [];
      for (let i = 0; i < pts.length; i++) {
        const [p0x, p0y] = pts[i];
        const [p1x, p1y] = pts[(i + 1) % pts.length];
        const pBase = parPos.length / 3;
        parPos.push(p0x, p0y, zTop, p1x, p1y, zTop, p1x, p1y, zTop + 0.45, p0x, p0y, zTop + 0.45);
        parIdx.push(pBase, pBase + 1, pBase + 2, pBase, pBase + 2, pBase + 3);
      }
      const pMesh = new THREE.Mesh(
        buildGeometryFromBuffers(parPos, null, null, parIdx),
        new THREE.MeshStandardMaterial({ color: wallTint.clone().lerp(new THREE.Color(0xc8c4ba), 0.5), roughness: 0.86, side: THREE.DoubleSide })
      );
      pMesh.castShadow = true;
      bGrp.add(pMesh);
    }

    // 3. Muro Frontal com Portão
    if (hasFence && meta.frontWall) {
      const fw = meta.frontWall;
      const setback = 0.85;
      const wx0 = fw.a[0] + fw.nx * setback;
      const wy0 = fw.a[1] + fw.ny * setback;
      const wx1 = fw.b[0] + fw.nx * setback;
      const wy1 = fw.b[1] + fw.ny * setback;
      const zw0 = sampleElev(wx0, wy0);
      const zw1 = sampleElev(wx1, wy1);
      const flen = Math.hypot(wx1 - wx0, wy1 - wy0);
      const mBay = ((colBay % 4) * 0.25);
      const uSpan = flen > 6.5 ? 0.5 : 0.25;
      const fPos = [
        wx0, wy0, zw0 - 0.12,
        wx1, wy1, zw1 - 0.12,
        wx1, wy1, zw1 + 1.48,
        wx0, wy0, zw0 + 1.48,
      ];
      const fUv = [mBay, 0, mBay + uSpan, 0, mBay + uSpan, 1, mBay, 1];
      const fIdx = [0, 1, 2, 0, 2, 3];
      const fMesh = new THREE.Mesh(
        buildGeometryFromBuffers(fPos, fUv, null, fIdx),
        new THREE.MeshStandardMaterial({
          map: wallFenceMaps.map,
          normalMap: wallFenceMaps.normalMap,
          roughness: 0.90,
          side: THREE.DoubleSide,
        })
      );
      fMesh.castShadow = true;
      bGrp.add(fMesh);
    }

    // 4. Foto Personalizada ou Histórica na Fachada Frontal
    const photoSrc = ov.customPhotoUrl || ov.customPhotoDataUrl;
    if (photoSrc && meta.frontWall) {
      const fw = meta.frontWall;
      const img = new Image();
      if (!photoSrc.startsWith('/') && !photoSrc.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        if (!customMeshes.has(meta.bId)) return;
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        tex.needsUpdate = true;
        const recuo = 0.068;
        const verts = new Float32Array([
          fw.a[0] + fw.nx * recuo, fw.a[1] + fw.ny * recuo, zSill - 0.12,
          fw.b[0] + fw.nx * recuo, fw.b[1] + fw.ny * recuo, zSill - 0.12,
          fw.a[0] + fw.nx * recuo, fw.a[1] + fw.ny * recuo, zSill + h,
          fw.b[0] + fw.nx * recuo, fw.b[1] + fw.ny * recuo, zSill + h,
        ]);
        const uvs = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]);
        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
        pGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        pGeo.setIndex([0, 1, 2, 1, 3, 2]);
        pGeo.computeVertexNormals();
        const pMat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.84,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -4,
        });
        pMat.userData = { ownsTexture: true };
        const pMesh = new THREE.Mesh(pGeo, pMat);
        bGrp.add(pMesh);
      };
      img.src = photoSrc;
    }

    editedGroup.add(bGrp);
    customMeshes.set(meta.bId, bGrp);
  }

  function applyOverride(bId, patch) {
    const meta = buildingRegistry.get(bId);
    if (!meta) return null;
    const prev = overrides[bId] || {};
    const next = { ...prev, ...patch };
    overrides[bId] = next;
    saveBuildingOverrides(overrides);
    collapseBatchBuilding(meta);
    buildCustomBuildingMesh(meta, next);
    showSelectionHighlight(bId);
    return getBuildingState(bId);
  }

  function resetBuilding(bId) {
    const meta = buildingRegistry.get(bId);
    delete overrides[bId];
    saveBuildingOverrides(overrides);
    const existing = customMeshes.get(bId);
    if (existing) {
      editedGroup.remove(existing);
      disposeGroupChildren(existing);
      customMeshes.delete(bId);
    }
    restoreBatchBuilding(bId);
    if (meta) showSelectionHighlight(bId);
    return getBuildingState(bId);
  }

  function resetAllOverrides() {
    for (const bId of Object.keys(overrides)) {
      delete overrides[bId];
      const existing = customMeshes.get(bId);
      if (existing) {
        editedGroup.remove(existing);
        disposeGroupChildren(existing);
        customMeshes.delete(bId);
      }
      restoreBatchBuilding(bId);
    }
    saveBuildingOverrides(overrides);
    clearSelectionHighlight();
  }

  function getBuildingState(bId) {
    const meta = buildingRegistry.get(bId);
    if (!meta) return null;
    const ov = overrides[bId] || {};
    return {
      bId,
      streetName: meta.streetName || 'Pedreira',
      areaM2: Math.round(meta.areaM2 || meta.ax.lenU * meta.ax.lenV),
      isGeoportal: Boolean(meta.isGeoportal),
      isCustomized: Boolean(overrides[bId]),
      height: Number((ov.height ?? meta.defaultH).toFixed(1)),
      wallStyle: Number.isInteger(ov.wallStyle) ? ov.wallStyle : meta.defaultBay,
      wallColor: ov.wallColor || '#ffffff',
      roofType: ov.roofType || getDefaultRoofType(meta),
      roofColor: ov.roofColor || meta.defaultRoofHex || '#c25b3b',
      hasFence: ov.hasFence !== undefined ? Boolean(ov.hasFence) : meta.defaultHasFence,
      hasCustomPhoto: Boolean(ov.customPhotoUrl || ov.customPhotoDataUrl),
      customPhotoDataUrl: ov.customPhotoDataUrl || '',
      customPhotoUrl: ov.customPhotoUrl || '',
      cx: meta.ax.cx,
      cy: meta.ax.cy,
      x: meta.ax.cx,
      z: -meta.ax.cy,
    };
  }

  function clearSelectionHighlight() {
    while (highlightGroup.children.length) {
      const ch = highlightGroup.children.pop();
      ch.geometry?.dispose();
      ch.material?.dispose();
    }
  }

  function showSelectionHighlight(bId) {
    clearSelectionHighlight();
    const meta = buildingRegistry.get(bId);
    if (!meta) return;
    const ov = overrides[bId] || {};
    const h = Number(ov.height ?? meta.defaultH);
    const zBase = meta.zSill;
    const activeRoof = ov.roofType || getDefaultRoofType(meta);
    const roofExtra = activeRoof === 'colonial' ? 1.8 : activeRoof === 'fibrocimento' ? 0.95 : 0.6;
    const zTop = zBase + h + roofExtra;

    const pts = meta.pts;
    const lineVerts = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      lineVerts.push(x0, y0, zBase + 0.08, x1, y1, zBase + 0.08);
      lineVerts.push(x0, y0, zTop, x1, y1, zTop);
      lineVerts.push(x0, y0, zBase + 0.08, x0, y0, zTop);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
    const lines = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95 })
    );
    highlightGroup.add(lines);
  }

  // Reaplicar edições salvas em localStorage após construir o bairro
  for (const [bId, ov] of Object.entries(overrides)) {
    const meta = buildingRegistry.get(bId);
    if (!meta) continue;
    collapseBatchBuilding(meta);
    buildCustomBuildingMesh(meta, ov);
  }

  function exportOverridesJson() {
    return JSON.stringify(overrides, null, 2);
  }

  return {
    applyOverride,
    resetBuilding,
    resetAllOverrides,
    getBuildingState,
    showSelectionHighlight,
    clearSelectionHighlight,
    exportOverridesJson,
    getCustomizedCount: () => Object.keys(overrides).length,
  };
}
