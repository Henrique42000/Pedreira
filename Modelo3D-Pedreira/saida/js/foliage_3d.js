import * as THREE from 'three';
import {
  TREE_SPECIES,
  pickTreeArchetype,
  computeBranchedLimbSpecs,
  computeLeafCardPlacements,
} from '/lib/foliage_archetypes.js';

function mergeGeos(geometries) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geometries) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const idx = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (const g of geometries) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const t = g.attributes.uv;
    pos.set(p.array, vOff * 3);
    if (n) norm.set(n.array, vOff * 3);
    if (t) uv.set(t.array, vOff * 2);
    if (g.index) {
      const ia = g.index.array;
      for (let k = 0; k < ia.length; k++) idx[iOff + k] = ia[k] + vOff;
      iOff += ia.length;
    } else {
      for (let k = 0; k < p.count; k++) idx[iOff + k] = vOff + k;
      iOff += p.count;
    }
    vOff += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

function makeBarkTexture(renderer) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5c4534';
  ctx.fillRect(0, 0, 128, 256);
  let s = 3137;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 420; i++) {
    const x = Math.floor(rnd() * 128);
    const y = Math.floor(rnd() * 256);
    const h = 14 + Math.floor(rnd() * 44);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(42,29,20,0.42)' : i % 3 === 1 ? 'rgba(116,92,70,0.28)' : 'rgba(68,54,38,0.26)';
    ctx.fillRect(x, y, 2 + (i % 3), h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (renderer?.capabilities?.getMaxAnisotropy) tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function makeLeafClusterTexture(renderer, blossom = false) {
  const sz = 256;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, sz, sz);

  let s = blossom ? 9127 : 5503;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  // Galhos finos internos dando leitura estrutural
  ctx.strokeStyle = '#5a4636';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let b = 0; b < 5; b++) {
    const ang = -Math.PI * 0.5 + (b - 2) * 0.48 + (rnd() - 0.5) * 0.14;
    ctx.beginPath();
    ctx.moveTo(sz * 0.5, sz * 0.72);
    ctx.lineTo(sz * 0.5 + Math.cos(ang) * 76, sz * 0.55 + Math.sin(ang) * 78);
    ctx.stroke();
  }

  // Folhas ou flores pintadas em camadas com bordas recortadas (sem bolhas/poliedros)
  const count = blossom ? 92 : 108;
  for (let i = 0; i < count; i++) {
    const ang = rnd() * Math.PI * 2;
    const rad = Math.pow(rnd(), 0.62) * (sz * 0.41);
    const lx = sz * 0.5 + Math.cos(ang) * rad;
    const ly = sz * 0.5 + Math.sin(ang) * rad * 0.92;
    const rot = rnd() * Math.PI * 2;
    const lw = (blossom ? 14 : 18) + rnd() * (blossom ? 12 : 16);
    const lh = (blossom ? 10 : 9) + rnd() * (blossom ? 9 : 8);
    const shade = Math.floor(175 + (1 - ly / sz) * 58 + (rnd() - 0.5) * 32);
    const clamped = Math.max(115, Math.min(255, shade));

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    // Base clara neutra multiplicada pela cor da espécie via setColorAt
    ctx.fillStyle = `rgb(${clamped}, ${Math.min(255, clamped + 4)}, ${Math.max(95, clamped - 10)})`;
    ctx.beginPath();
    if (blossom) {
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        ctx.ellipse(Math.cos(pa) * lw * 0.25, Math.sin(pa) * lw * 0.25, lw * 0.34, lh * 0.30, pa, 0, Math.PI * 2);
      }
    } else {
      ctx.moveTo(-lw * 0.55, 0);
      ctx.quadraticCurveTo(0, -lh * 0.85, lw * 0.55, 0);
      ctx.quadraticCurveTo(0, lh * 0.85, -lw * 0.55, 0);
    }
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (renderer?.capabilities?.getMaxAnisotropy) tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function makePalmFrondTexture(renderer) {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Raque central
  ctx.strokeStyle = '#738c4e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.lineTo(w * 0.5, 8);
  ctx.stroke();

  // Folíolos laterais arqueados
  for (let y = h - 18; y >= 14; y -= 10) {
    const t = 1 - y / h;
    const span = Math.sin(Math.pow(t, 0.72) * Math.PI) * (w * 0.48);
    if (span < 4) continue;
    const g = Math.floor(175 + t * 55);
    ctx.strokeStyle = `rgb(${g - 18}, ${g}, ${g - 24})`;
    ctx.lineWidth = 5.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y);
    ctx.quadraticCurveTo(w * 0.5 - span * 0.55, y - 6, w * 0.5 - span, y + 6);
    ctx.moveTo(w * 0.5, y);
    ctx.quadraticCurveTo(w * 0.5 + span * 0.55, y - 6, w * 0.5 + span, y + 6);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (renderer?.capabilities?.getMaxAnisotropy) tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

const _sharedAssets = new WeakMap();
export function getSharedFoliageAssets(renderer = null) {
  const key = renderer || globalThis;
  if (_sharedAssets.has(key)) return _sharedAssets.get(key);

  const barkTex = makeBarkTexture(renderer);
  const leafGreenTex = makeLeafClusterTexture(renderer, false);
  const leafBlossomTex = makeLeafClusterTexture(renderer, true);
  const palmFrondTex = makePalmFrondTexture(renderer);

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    roughness: 0.94,
    metalness: 0.0,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafGreenTex,
    color: 0xffffff,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.86,
    metalness: 0.0,
  });
  const blossomMat = new THREE.MeshStandardMaterial({
    map: leafBlossomTex,
    color: 0xffffff,
    alphaTest: 0.40,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0.0,
  });
  const palmMat = new THREE.MeshStandardMaterial({
    map: palmFrondTex,
    color: 0xffffff,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.80,
    metalness: 0.0,
  });

  const assets = { barkMat, leafMat, blossomMat, palmMat, trunkGeos: new Map(), canopyGeos: new Map() };
  _sharedAssets.set(key, assets);
  return assets;
}

function getOrBuildTrunkGeo(assets, species) {
  if (assets.trunkGeos.has(species)) return assets.trunkGeos.get(species);
  const spec = TREE_SPECIES[species] || TREE_SPECIES.sombra;
  const parts = [];

  // Tronco principal levemente cônico em Z-up com base em z = -0.15 (ancora em morros)
  const tH = spec.trunkHeight + 0.15;
  const trunk = new THREE.CylinderGeometry(spec.trunkR1, spec.trunkR0, tH, species === 'palmeira' ? 7 : 6);
  trunk.rotateX(Math.PI / 2);
  trunk.translate(0, 0, tH * 0.5 - 0.15);
  parts.push(trunk);

  // Galhos primários e secundários conectados
  const limbs = computeBranchedLimbSpecs(species, 17);
  const upVec = new THREE.Vector3(0, 1, 0);
  for (const lb of limbs) {
    const cg = new THREE.CylinderGeometry(lb.rTop, lb.rBottom, lb.len, 5);
    const dir = new THREE.Vector3(lb.dirX, lb.dirY, lb.dirZ).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(upVec, dir);
    const mid = new THREE.Vector3(
      lb.startX + lb.dirX * lb.len * 0.5,
      lb.startY + lb.dirY * lb.len * 0.5,
      lb.startZ + lb.dirZ * lb.len * 0.5,
    );
    const m4 = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
    cg.applyMatrix4(m4);
    parts.push(cg);
  }

  const merged = mergeGeos(parts);
  assets.trunkGeos.set(species, merged);
  return merged;
}

function getOrBuildCanopyGeo(assets, species) {
  if (assets.canopyGeos.has(species)) return assets.canopyGeos.get(species);
  const placements = computeLeafCardPlacements(species, 17);
  const parts = [];
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const m = new THREE.Matrix4();

  for (const c of placements) {
    if (species === 'palmeira') {
      const plane = new THREE.PlaneGeometry(c.w, c.h, 1, 4);
      // Curva parabólica suave imitando a folha real da palmeira
      const pAttr = plane.attributes.position;
      for (let i = 0; i < pAttr.count; i++) {
        const y = pAttr.getY(i);
        const t = Math.max(0, Math.min(1, (y + c.h * 0.5) / c.h)); // 0 na base -> 1 na ponta
        const curveZ = -Math.pow(t, 1.85) * 0.72;
        pAttr.setZ(i, curveZ);
      }
      plane.translate(0, c.h * 0.5, 0);
      plane.computeVertexNormals();
      // Orientar ao longo de +Z depois inclinar e girar pelo azimute
      plane.rotateX(c.droop);
      plane.rotateZ(c.az - Math.PI * 0.5);
      plane.translate(c.x, c.y, c.z);
      parts.push(plane);
    } else {
      const card = new THREE.PlaneGeometry(c.w, c.h, 2, 2);
      // Leve abaulamento orgânico em vez de placa totalmente rígida
      const pAttr = card.attributes.position;
      for (let i = 0; i < pAttr.count; i++) {
        const vx = pAttr.getX(i);
        const vy = pAttr.getY(i);
        const dome = -0.14 * ((vx * vx) / (c.w * c.w * 0.25 + 1e-4) + (vy * vy) / (c.h * c.h * 0.25 + 1e-4));
        pAttr.setZ(i, dome);
      }
      card.computeVertexNormals();
      e.set(c.pitch, c.roll, c.yaw, 'ZXY');
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(c.x, c.y, c.z), q, new THREE.Vector3(1, 1, 1));
      card.applyMatrix4(m);
      parts.push(card);
    }
  }

  const merged = mergeGeos(parts);
  assets.canopyGeos.set(species, merged);
  return merged;
}

export function buildInstancedForestGroup(spots, {
  renderer = null,
  namePrefix = 'arvores_compostas',
  allowPalm = true,
  allowBlossom = true,
  allowShrub = true,
  castShadow = true,
  receiveShadow = true,
} = {}) {
  const group = new THREE.Group();
  group.name = namePrefix;
  if (!spots || !spots.length) return group;

  const assets = getSharedFoliageAssets(renderer);
  const buckets = new Map();

  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    const seed = Math.round((s.x * 13.7 + s.y * 29.3 + i * 7.1) * 10);
    const arch = pickTreeArchetype(seed, {
      allowPalm,
      allowBlossom,
      allowShrub,
      baseScale: s.scale || 1.0,
    });
    let list = buckets.get(arch.species);
    if (!list) { list = []; buckets.set(arch.species, list); }
    list.push({ spot: s, arch });
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (const [species, items] of buckets.entries()) {
    const spec = TREE_SPECIES[species];
    const tGeo = getOrBuildTrunkGeo(assets, species);
    const cGeo = getOrBuildCanopyGeo(assets, species);
    const cMat = species === 'palmeira' ? assets.palmMat : spec.blossom ? assets.blossomMat : assets.leafMat;

    const trunkInst = new THREE.InstancedMesh(tGeo, assets.barkMat, items.length);
    trunkInst.name = `${namePrefix}_${species}_troncos`;
    trunkInst.castShadow = castShadow && species !== 'arbusto';
    trunkInst.receiveShadow = receiveShadow;

    const canopyInst = new THREE.InstancedMesh(cGeo, cMat, items.length);
    canopyInst.name = `${namePrefix}_${species}_copas`;
    canopyInst.castShadow = castShadow;
    canopyInst.receiveShadow = receiveShadow;

    for (let i = 0; i < items.length; i++) {
      const { spot, arch } = items[i];
      dummy.position.set(spot.x, spot.y, spot.z - 0.06);
      dummy.rotation.set(arch.tiltX, arch.tiltY, arch.yaw);
      dummy.scale.setScalar(arch.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      canopyInst.setMatrixAt(i, dummy.matrix);

      color.setHex(arch.tintHex).multiplyScalar(arch.shade);
      canopyInst.setColorAt(i, color);
    }

    trunkInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    group.add(trunkInst, canopyInst);
  }

  return group;
}

// Árvore/arbusto composto em espaço Y-up para praças e marcos públicos
export function buildCompositeTreeYUp({
  renderer = null,
  species = 'sombra',
  scale = 1.0,
  tintHex = null,
  yaw = 0,
  castShadow = true,
} = {}) {
  const assets = getSharedFoliageAssets(renderer);
  const spec = TREE_SPECIES[species] || TREE_SPECIES.sombra;
  const g = new THREE.Group();

  const tGeo = getOrBuildTrunkGeo(assets, species);
  const cGeo = getOrBuildCanopyGeo(assets, species);

  const trunkMesh = new THREE.Mesh(tGeo, assets.barkMat);
  trunkMesh.castShadow = castShadow && species !== 'arbusto';
  trunkMesh.receiveShadow = true;

  const baseMat = species === 'palmeira' ? assets.palmMat : spec.blossom ? assets.blossomMat : assets.leafMat;
  const cMat = tintHex != null ? baseMat.clone() : baseMat;
  if (tintHex != null) cMat.color.setHex(tintHex);
  const canopyMesh = new THREE.Mesh(cGeo, cMat);
  canopyMesh.castShadow = castShadow;
  canopyMesh.receiveShadow = true;

  const inner = new THREE.Group();
  inner.add(trunkMesh, canopyMesh);
  // Converter Z-up interno para Y-up das praças/marcos
  inner.rotation.x = -Math.PI / 2;
  inner.scale.setScalar(scale);
  g.rotation.y = yaw;
  g.add(inner);
  return g;
}
