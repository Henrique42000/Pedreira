import * as THREE from 'three';
import {
  isInsideEmPedreira,
  isInsideEeBethania,
  isInsideCeiIrmaMariaClara,
  isInsideIgrejaQuadrangular,
  isInsideCentroComunitario,
} from '/lib/pedreira_public_landmarks.js';
import { findClosestOnCircuit } from '/lib/circuit_pedreira_gp.js';

function isProtectedLandmark(wx, wz) {
  // Note: public_landmarks_3d uses local (x=east, y=north), Three.js world z = -y
  const ly = -wz;
  return (
    isInsideEmPedreira(wx, ly, 4.5) ||
    isInsideEeBethania(wx, ly, 4.5) ||
    isInsideCeiIrmaMariaClara(wx, ly, 4.5) ||
    isInsideIgrejaQuadrangular(wx, ly, 3.0) ||
    isInsideCentroComunitario(wx, ly, 3.0)
  );
}

/**
 * Loads the real cached Google Street View facade JPGs for photographed buildings
 * along the ~877 m Circuito das Escolas and drapes them strictly parallel to each real building wall edge.
 * Rejects any panel whose center or corners intrude near the racing corridor or over asphalt.
 */
export async function applyCircuitRealFacades({ scene, renderer, sampleWorldY, circuit, isOnAsphaltWorld }) {
  let manifest;
  try {
    const resp = await fetch('/circuit_schools_facades.json');
    if (!resp.ok) return { applied: 0, skipped: 0 };
    manifest = await resp.json();
  } catch {
    return { applied: 0, skipped: 0 };
  }

  const group = new THREE.Group();
  group.name = 'circuit_real_sv_facades';
  const loader = new THREE.TextureLoader();
  const maxAniso = renderer?.capabilities?.getMaxAnisotropy?.() || 4;
  let applied = 0;
  let skipped = 0;

  const list = Array.isArray(manifest?.buildings) ? manifest.buildings : [];
  const MIN_CENTER_CLEARANCE = 3.85;
  const MIN_CORNER_CLEARANCE = 4.05;

  const isPointClear = (wx, wz, minLat = MIN_CORNER_CLEARANCE) => {
    if (isOnAsphaltWorld?.(wx, wz)) return false;
    if (circuit?.samples?.length) {
      const near = findClosestOnCircuit(circuit, wx, wz);
      if (Math.abs(near.lateral) < minLat) return false;
    }
    return true;
  };

  const CHUNK = 16;
  const loadOne = (b) =>
    new Promise((resolve) => {
      if (!b?.file || isProtectedLandmark(b.cx, b.cz) || isProtectedLandmark(b.wallX, b.wallZ)) {
        skipped++;
        resolve();
        return;
      }

      // Compute TRUE wall edge orientation from wallA -> (wallX, wallZ) when available
      const toRoadX = b.roadX - b.wallX;
      const toRoadZ = b.roadZ - b.wallZ;
      const toRoadLen = Math.hypot(toRoadX, toRoadZ) || 1;
      let nx = toRoadX / toRoadLen;
      let nz = toRoadZ / toRoadLen;

      let tx = -nz;
      let tz = nx;
      if (Array.isArray(b.wallA) && b.wallA.length === 2) {
        const ex = b.wallX - b.wallA[0];
        const ez = b.wallZ - b.wallA[1];
        const eLen = Math.hypot(ex, ez);
        if (eLen > 0.6) {
          tx = ex / eLen;
          tz = ez / eLen;
          // Outward normal perpendicular to the REAL building wall edge
          let cnx = -tz;
          let cnz = tx;
          if (cnx * toRoadX + cnz * toRoadZ < 0) {
            cnx = -cnx;
            cnz = -cnz;
          }
          nx = cnx;
          nz = cnz;
        }
      }

      // Start flush on the real building wall (inset slightly backward if barely close to road)
      let px = b.wallX + nx * 0.06;
      let pz = b.wallZ + nz * 0.06;
      if (!isPointClear(px, pz, MIN_CENTER_CLEARANCE)) {
        // Try pulling slightly back along building inward normal so the real photo still shows on the wall
        const backX = b.wallX - nx * 0.85;
        const backZ = b.wallZ - nz * 0.85;
        if (isPointClear(backX, backZ, MIN_CENTER_CLEARANCE)) {
          px = backX;
          pz = backZ;
        } else {
          skipped++;
          resolve();
          return;
        }
      }

      // Trim panel width dynamically along the real wall tangent so NO corner ever touches asphalt or the racing lane
      let panelW = Math.max(3.0, Math.min(12.0, (Number(b.edgeLen) || 6.5) * 0.90));
      let hw = panelW * 0.5;
      for (let attempt = 0; attempt < 4; attempt++) {
        const leftOk = isPointClear(px - tx * hw, pz - tz * hw, MIN_CORNER_CLEARANCE);
        const rightOk = isPointClear(px + tx * hw, pz + tz * hw, MIN_CORNER_CLEARANCE);
        if (leftOk && rightOk) break;
        panelW *= 0.78;
        hw = panelW * 0.5;
      }
      if (panelW < 2.2) {
        skipped++;
        resolve();
        return;
      }

      const panelH = Math.max(3.2, Math.min(11.0, Number(b.height) || 5.2));
      const url = `/${b.file.replace(/^\/+/, '')}`;
      loader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = maxAniso;
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.offset.set(0.02, 0.04);
          tex.repeat.set(0.96, 0.72);
          tex.needsUpdate = true;

          const baseY = sampleWorldY(px, pz);
          const mat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: tex,
            roughness: 0.88,
            metalness: 0.02,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          });
          // Slight vertical extension downward so sloped sidewalks never expose gaps under the real facade
          const mesh = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH + 0.6), mat);
          mesh.position.set(px, baseY + panelH * 0.48 - 0.18, pz);
          mesh.rotation.y = Math.atan2(nx, nz);
          group.add(mesh);
          applied++;
          resolve();
        },
        undefined,
        () => {
          skipped++;
          resolve();
        }
      );
    });

  scene.add(group);
  for (let i = 0; i < list.length; i += CHUNK) {
    await Promise.all(list.slice(i, i + CHUNK).map(loadOne));
  }
  return { applied, skipped, total: list.length };
}
