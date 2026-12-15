import * as THREE from 'three';

function distSeg2D(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-8) return { d: Math.hypot(px - ax, py - ay), x: ax, y: ay, t: 0 };
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  const rx = ax + dx * t;
  const ry = ay + dy * t;
  return { d: Math.hypot(px - rx, py - ry), x: rx, y: ry, t };
}

// ── Grafo Viário Real de Pedreira + Roteamento A* ─────────────────────────────
export function buildRoadGraph(urbanWayRoads, sampleElev) {
  const SNAP_R = 2.6;
  const nodes = []; // { id, x, y, z, adj: [{ to, len, wayId, hw, streetName, halfAsph }] }
  const CELL = 8;
  const nodeBuckets = new Map();

  const registerNode = (x, y) => {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    let bestId = -1;
    let bestD = SNAP_R;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = nodeBuckets.get(`${cx + dx},${cy + dy}`);
        if (!list) continue;
        for (const nid of list) {
          const n = nodes[nid];
          const d = Math.hypot(n.x - x, n.y - y);
          if (d < bestD) {
            bestD = d;
            bestId = nid;
          }
        }
      }
    }
    if (bestId >= 0) return bestId;
    const id = nodes.length;
    nodes.push({ id, x, y, z: sampleElev(x, y), adj: [] });
    const k = `${cx},${cy}`;
    let bucket = nodeBuckets.get(k);
    if (!bucket) { bucket = []; nodeBuckets.set(k, bucket); }
    bucket.push(id);
    return id;
  };

  const addEdge = (a, b, wayId, hw, streetName, halfAsph) => {
    if (a === b) return;
    const na = nodes[a];
    const nb = nodes[b];
    const len = Math.hypot(nb.x - na.x, nb.y - na.y);
    if (len < 0.4) return;
    if (!na.adj.some((e) => e.to === b)) {
      na.adj.push({ to: b, len, wayId, hw, streetName, halfAsph });
    }
    if (!nb.adj.some((e) => e.to === a)) {
      nb.adj.push({ to: a, len, wayId, hw, streetName, halfAsph });
    }
  };

  const rawSegments = [];
  for (const road of urbanWayRoads) {
    const pts = road.filteredPts || [];
    if (pts.length < 2) continue;
    const nIds = pts.map(([px, py]) => registerNode(px, py));
    for (let i = 0; i < nIds.length - 1; i++) {
      rawSegments.push({
        a: nIds[i],
        b: nIds[i + 1],
        wayId: road.wayId,
        hw: road.hw,
        streetName: road.streetName || '',
        halfAsph: road.halfAsph || 2.8,
      });
    }
  }

  // Conectar junções em T onde um nó termina próximo do meio de outro segmento
  const segSplits = new Map();
  for (let nIdx = 0; nIdx < nodes.length; nIdx++) {
    const n = nodes[nIdx];
    for (let sIdx = 0; sIdx < rawSegments.length; sIdx++) {
      const seg = rawSegments[sIdx];
      if (seg.a === nIdx || seg.b === nIdx) continue;
      const na = nodes[seg.a];
      const nb = nodes[seg.b];
      const hit = distSeg2D(n.x, n.y, na.x, na.y, nb.x, nb.y);
      if (hit.t > 0.06 && hit.t < 0.94 && hit.d < 3.4) {
        let splits = segSplits.get(sIdx);
        if (!splits) { splits = []; segSplits.set(sIdx, splits); }
        splits.push({ t: hit.t, nodeId: nIdx });
      }
    }
  }

  for (let sIdx = 0; sIdx < rawSegments.length; sIdx++) {
    const seg = rawSegments[sIdx];
    const splits = segSplits.get(sIdx);
    if (!splits || !splits.length) {
      addEdge(seg.a, seg.b, seg.wayId, seg.hw, seg.streetName, seg.halfAsph);
    } else {
      splits.sort((p, q) => p.t - q.t);
      let prev = seg.a;
      for (const sp of splits) {
        addEdge(prev, sp.nodeId, seg.wayId, seg.hw, seg.streetName, seg.halfAsph);
        prev = sp.nodeId;
      }
      addEdge(prev, seg.b, seg.wayId, seg.hw, seg.streetName, seg.halfAsph);
    }
  }

  function nearestNode(lx, ly) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (!nodes[i].adj.length) continue;
      const d = Math.hypot(nodes[i].x - lx, nodes[i].y - ly);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function computeRoadRoute(startWorldX, startWorldZ, targetWorldX, targetWorldZ) {
    const sx = startWorldX;
    const sy = -startWorldZ;
    const tx = targetWorldX;
    const ty = -targetWorldZ;

    const startId = nearestNode(sx, sy);
    const goalId = nearestNode(tx, ty);
    if (startId < 0 || goalId < 0) return { ok: false };

    const nCount = nodes.length;
    const gScore = new Float64Array(nCount).fill(Infinity);
    const fScore = new Float64Array(nCount).fill(Infinity);
    const cameFrom = new Int32Array(nCount).fill(-1);
    const cameStreet = new Array(nCount).fill('');
    const closed = new Uint8Array(nCount);

    const gx = nodes[goalId].x;
    const gy = nodes[goalId].y;
    gScore[startId] = 0;
    fScore[startId] = Math.hypot(gx - nodes[startId].x, gy - nodes[startId].y);

    const open = [startId];
    while (open.length) {
      let bestIdx = 0;
      let bestF = fScore[open[0]];
      for (let i = 1; i < open.length; i++) {
        const f = fScore[open[i]];
        if (f < bestF) {
          bestF = f;
          bestIdx = i;
        }
      }
      const cur = open[bestIdx];
      open[bestIdx] = open[open.length - 1];
      open.pop();

      if (cur === goalId) break;
      if (closed[cur]) continue;
      closed[cur] = 1;

      const curNode = nodes[cur];
      for (const edge of curNode.adj) {
        if (closed[edge.to]) continue;
        const hwBonus = edge.hw === 'primary' || edge.hw === 'secondary' ? 0.94 : 1.0;
        const tentative = gScore[cur] + edge.len * hwBonus;
        if (tentative < gScore[edge.to]) {
          cameFrom[edge.to] = cur;
          cameStreet[edge.to] = edge.streetName || '';
          gScore[edge.to] = tentative;
          fScore[edge.to] = tentative + Math.hypot(gx - nodes[edge.to].x, gy - nodes[edge.to].y);
          open.push(edge.to);
        }
      }
    }

    if (cameFrom[goalId] < 0 && startId !== goalId) {
      // Fallback linha direta pelo relevo caso o ponto esteja num segmento isolado
      const directPts = [];
      const steps = Math.max(4, Math.ceil(Math.hypot(tx - sx, ty - sy) / 8));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const px = sx + (tx - sx) * u;
        const py = sy + (ty - sy) * u;
        directPts.push([px, sampleElev(px, py) + 0.55, -py]);
      }
      const dDirect = Math.hypot(tx - sx, ty - sy);
      return {
        ok: true,
        pointsWorld: directPts,
        distanceM: Math.round(dDirect),
        walkMinutes: Math.max(1, Math.round(dDirect / 78)),
        driveMinutes: Math.max(1, Math.round(dDirect / 420)),
        streetsUsed: [],
      };
    }

    const nodeSeq = [];
    const streetsSet = new Set();
    let curr = goalId;
    while (curr >= 0) {
      nodeSeq.push(curr);
      if (cameStreet[curr]) streetsSet.add(cameStreet[curr]);
      if (curr === startId) break;
      curr = cameFrom[curr];
    }
    nodeSeq.reverse();

    const rawLocal = [];
    if (Math.hypot(nodes[startId].x - sx, nodes[startId].y - sy) > 2.5) {
      rawLocal.push([sx, sy]);
    }
    for (const nid of nodeSeq) rawLocal.push([nodes[nid].x, nodes[nid].y]);
    if (Math.hypot(nodes[goalId].x - tx, nodes[goalId].y - ty) > 2.5) {
      rawLocal.push([tx, ty]);
    }

    // Reamostrar a cada 4 m para acompanhar suavemente subidas e descidas
    const pointsWorld = [];
    let totalDist = 0;
    for (let i = 0; i < rawLocal.length - 1; i++) {
      const [ax, ay] = rawLocal[i];
      const [bx, by] = rawLocal[i + 1];
      const segLen = Math.hypot(bx - ax, by - ay);
      if (segLen < 0.2) continue;
      totalDist += segLen;
      const steps = Math.max(1, Math.ceil(segLen / 4.0));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const px = ax + (bx - ax) * t;
        const py = ay + (by - ay) * t;
        pointsWorld.push([px, sampleElev(px, py) + 0.52, -py]);
      }
    }
    const last = rawLocal[rawLocal.length - 1];
    if (last) pointsWorld.push([last[0], sampleElev(last[0], last[1]) + 0.52, -last[1]]);

    return {
      ok: pointsWorld.length >= 2,
      pointsWorld,
      distanceM: Math.round(totalDist),
      walkMinutes: Math.max(1, Math.round(totalDist / 78)),
      driveMinutes: Math.max(1, Math.round(totalDist / 420)),
      streetsUsed: Array.from(streetsSet),
    };
  }

  return {
    nodes,
    computeRoadRoute,
  };
}

// ── Fita 3D Animada da Rota + Marcador de Destino ─────────────────────────────
export function createRouteVisuals(scene) {
  const routeGroup = new THREE.Group();
  routeGroup.name = 'rota_3d_navegacao';
  scene.add(routeGroup);

  const texCanvas = document.createElement('canvas');
  texCanvas.width = 128;
  texCanvas.height = 128;
  const ctx = texCanvas.getContext('2d');
  ctx.fillStyle = 'rgba(14, 165, 233, 0.25)';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(22, 84);
  ctx.lineTo(64, 34);
  ctx.lineTo(106, 84);
  ctx.stroke();

  const routeTex = new THREE.CanvasTexture(texCanvas);
  routeTex.wrapS = routeTex.wrapT = THREE.RepeatWrapping;
  routeTex.colorSpace = THREE.SRGBColorSpace;

  const ribbonMat = new THREE.MeshBasicMaterial({
    map: routeTex,
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -6,
  });

  const beaconGroup = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(1.4, 2.2, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  const beamGeo = new THREE.CylinderGeometry(0.18, 0.55, 28, 12, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.y = 14;
  beaconGroup.add(ringMesh, beamMesh);
  beaconGroup.visible = false;
  routeGroup.add(beaconGroup);

  let ribbonMesh = null;

  function clearRoute() {
    if (ribbonMesh) {
      routeGroup.remove(ribbonMesh);
      ribbonMesh.geometry?.dispose();
      ribbonMesh = null;
    }
    beaconGroup.visible = false;
  }

  function setRoute(routeRes) {
    clearRoute();
    if (!routeRes?.ok || !routeRes.pointsWorld || routeRes.pointsWorld.length < 2) return;
    const pts = routeRes.pointsWorld;
    const positions = [];
    const uvs = [];
    const indices = [];
    const halfW = 0.88;
    let distAcc = 0;

    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[Math.min(pts.length - 1, i + 1)];
      if (i > 0) {
        distAcc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
      }
      const dx = p1[0] - p0[0];
      const dz = p1[2] - p0[2];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const cx = pts[i][0];
      const cy = pts[i][1];
      const cz = pts[i][2];
      positions.push(
        cx - nx * halfW, cy, cz - nz * halfW,
        cx + nx * halfW, cy, cz + nz * halfW
      );
      uvs.push(0, distAcc * 0.24, 1, distAcc * 0.24);
      if (i < pts.length - 1) {
        const b = i * 2;
        indices.push(b, b + 1, b + 3, b, b + 3, b + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    ribbonMesh = new THREE.Mesh(geo, ribbonMat);
    ribbonMesh.renderOrder = 4;
    routeGroup.add(ribbonMesh);

    const endPt = pts[pts.length - 1];
    beaconGroup.position.set(endPt[0], endPt[1] + 0.12, endPt[2]);
    beaconGroup.visible = true;
  }

  function update(dt, elapsed) {
    if (!ribbonMesh) return;
    routeTex.offset.y -= dt * 1.45;
    const pulse = 1.0 + Math.sin(elapsed * 4.2) * 0.14;
    ringMesh.scale.set(pulse, 1, pulse);
  }

  return { setRoute, clearRoute, update };
}

// ── Tráfego Vivo nas Vias Principais de Pedreira (Z-up dentro de urban.group) ──
export function createTrafficSystem({ group, roadGraph, sampleElev }) {
  const trafficGroup = new THREE.Group();
  trafficGroup.name = 'trafego_vivo';
  group.add(trafficGroup);

  const allowedHw = new Set(['primary', 'trunk', 'secondary', 'tertiary', 'residential']);
  const candidateNodes = [];
  for (const n of roadGraph.nodes) {
    const mainEdges = n.adj.filter((e) => allowedHw.has(e.hw));
    if (mainEdges.length > 0) candidateNodes.push(n);
  }

  if (candidateNodes.length < 4) {
    return { group: trafficGroup, update: () => {}, setNightGlow: () => {} };
  }

  const pickBestNextEdge = (nodeId, prevNodeId, preferMain) => {
    const node = roadGraph.nodes[nodeId];
    if (!node || !node.adj.length) return null;
    let pool = node.adj.filter((e) => allowedHw.has(e.hw));
    if (preferMain) {
      const arterial = pool.filter((e) => e.hw === 'primary' || e.hw === 'secondary' || e.hw === 'tertiary');
      if (arterial.length) pool = arterial;
    }
    if (!pool.length) pool = node.adj;
    const nonBack = pool.filter((e) => e.to !== prevNodeId);
    const chosenPool = nonBack.length ? nonBack : pool;

    if (prevNodeId >= 0 && chosenPool.length > 1) {
      const prev = roadGraph.nodes[prevNodeId];
      const inDx = node.x - prev.x;
      const inDy = node.y - prev.y;
      const inLen = Math.hypot(inDx, inDy) || 1;
      let best = chosenPool[0];
      let bestScore = -Infinity;
      for (const e of chosenPool) {
        const nxt = roadGraph.nodes[e.to];
        const outDx = nxt.x - node.x;
        const outDy = nxt.y - node.y;
        const outLen = Math.hypot(outDx, outDy) || 1;
        const dot = (inDx * outDx + inDy * outDy) / (inLen * outLen);
        const hwWeight = e.hw === 'primary' || e.hw === 'secondary' ? 0.35 : 0;
        const sc = dot + hwWeight;
        if (sc > bestScore) {
          bestScore = sc;
          best = e;
        }
      }
      return best;
    }
    return chosenPool[Math.floor(Math.random() * chosenPool.length)];
  };

  const VEHICLE_COUNT = 22;
  const agents = [];
  const primarySeeds = candidateNodes.filter((n) =>
    n.adj.some((e) => e.hw === 'primary' || e.hw === 'secondary' || e.hw === 'tertiary')
  );
  const seedPool = primarySeeds.length >= 6 ? primarySeeds : candidateNodes;

  for (let i = 0; i < VEHICLE_COUNT; i++) {
    const startNode = seedPool[(i * 7 + 3) % seedPool.length];
    const edge = startNode.adj[i % startNode.adj.length];
    if (!edge) continue;
    const isBus = i % 7 === 0 && (edge.hw === 'primary' || edge.hw === 'secondary' || edge.hw === 'tertiary');
    agents.push({
      fromId: startNode.id,
      toId: edge.to,
      edge,
      dist: Math.min(edge.len * 0.5, (i * 4.5) % Math.max(2, edge.len)),
      speed: isBus ? 7.2 : 8.5 + (i % 4) * 1.4,
      isBus,
      preferMain: i < 16,
      x: startNode.x,
      y: startNode.y,
      z: startNode.z,
      yaw: 0,
      pitch: 0,
    });
  }

  if (!agents.length) {
    return { group: trafficGroup, update: () => {}, setNightGlow: () => {} };
  }

  const count = agents.length;
  const bodyGeo = new THREE.BoxGeometry(3.85, 1.62, 0.56);
  const cabinGeo = new THREE.BoxGeometry(2.05, 1.38, 0.46);
  const wheelGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.20, 10);
  const headGeo = new THREE.BoxGeometry(0.10, 0.22, 0.14);
  const tailGeo = new THREE.BoxGeometry(0.10, 0.22, 0.12);

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.42, roughness: 0.34 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x162030, metalness: 0.55, roughness: 0.20 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88 });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: new THREE.Color(0xfff1b5),
    emissiveIntensity: 0.15,
    roughness: 0.25,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: new THREE.Color(0xff2424),
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });

  const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
  const cabinInst = new THREE.InstancedMesh(cabinGeo, cabinMat, count);
  const wheelInst = new THREE.InstancedMesh(wheelGeo, wheelMat, count * 4);
  const headInst = new THREE.InstancedMesh(headGeo, headMat, count * 2);
  const tailInst = new THREE.InstancedMesh(tailGeo, tailMat, count * 2);

  bodyInst.castShadow = true;
  bodyInst.frustumCulled = false;
  cabinInst.frustumCulled = false;
  wheelInst.frustumCulled = false;
  headInst.frustumCulled = false;
  tailInst.frustumCulled = false;

  const carColors = [0xe2e8f0, 0x334155, 0xb91c1c, 0x1d4ed8, 0xf8fafc, 0x475569, 0x0f766e, 0xd97706];
  const busColor = new THREE.Color(0xeab308);
  const tmpCol = new THREE.Color();
  agents.forEach((a, i) => {
    tmpCol.copy(a.isBus ? busColor : tmpCol.setHex(carColors[(i * 3 + 1) % carColors.length]));
    bodyInst.setColorAt(i, tmpCol);
  });
  if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;

  trafficGroup.add(bodyInst, cabinInst, wheelInst, headInst, tailInst);

  const _dummy = new THREE.Object3D();
  const _wheelOffsets = [
    [1.18, 0.78],
    [1.18, -0.78],
    [-1.18, 0.78],
    [-1.18, -0.78],
  ];

  function update(dt) {
    if (!trafficGroup.visible) return;
    for (let i = 0; i < count; i++) {
      const a = agents[i];
      a.dist += a.speed * dt;
      while (a.dist >= a.edge.len) {
        a.dist -= a.edge.len;
        const nextEdge = pickBestNextEdge(a.toId, a.fromId, a.preferMain);
        if (!nextEdge) {
          const rev = a.fromId;
          a.fromId = a.toId;
          a.toId = rev;
          a.dist = 0;
          break;
        }
        a.fromId = a.toId;
        a.toId = nextEdge.to;
        a.edge = nextEdge;
      }

      const na = roadGraph.nodes[a.fromId];
      const nb = roadGraph.nodes[a.toId];
      const dx = nb.x - na.x;
      const dy = nb.y - na.y;
      const segLen = Math.hypot(dx, dy) || 1;
      const tx = dx / segLen;
      const ty = dy / segLen;
      const nx = ty;
      const ny = -tx; // Mão direita em coordenadas Z-up locais
      const t = Math.max(0, Math.min(1, a.dist / segLen));
      const laneOff = Math.min(2.1, Math.max(1.05, (a.edge.halfAsph || 3.0) * 0.44));

      const cx = na.x + dx * t + nx * laneOff;
      const cy = na.y + dy * t + ny * laneOff;
      const zFront = sampleElev(cx + tx * 1.4, cy + ty * 1.4);
      const zRear = sampleElev(cx - tx * 1.4, cy - ty * 1.4);
      const cz = 0.5 * (zFront + zRear) + 0.30;

      a.x = cx;
      a.y = cy;
      a.z = cz;
      a.yaw = Math.atan2(ty, tx);
      a.pitch = Math.atan2(zFront - zRear, 2.8);

      const scaleLen = a.isBus ? 1.85 : 1.0;
      const scaleH = a.isBus ? 2.05 : 1.0;
      const cosA = Math.cos(a.yaw);
      const sinA = Math.sin(a.yaw);

      _dummy.position.set(cx, cy, cz + 0.54 * scaleH);
      _dummy.rotation.set(0, -a.pitch, a.yaw);
      _dummy.scale.set(scaleLen, a.isBus ? 1.18 : 1.0, scaleH);
      _dummy.updateMatrix();
      bodyInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(cx - cosA * (a.isBus ? 0.0 : 0.16), cy - sinA * (a.isBus ? 0.0 : 0.16), cz + (a.isBus ? 1.65 : 1.02));
      _dummy.rotation.set(0, -a.pitch, a.yaw);
      _dummy.scale.set(a.isBus ? 2.9 : 1.0, a.isBus ? 1.16 : 1.0, a.isBus ? 1.4 : 1.0);
      _dummy.updateMatrix();
      cabinInst.setMatrixAt(i, _dummy.matrix);

      for (let w = 0; w < 4; w++) {
        const lx = _wheelOffsets[w][0] * scaleLen;
        const ly = _wheelOffsets[w][1] * (a.isBus ? 1.18 : 1.0);
        _dummy.position.set(cx + lx * cosA - ly * sinA, cy + lx * sinA + ly * cosA, cz + 0.29);
        _dummy.rotation.set(0, -a.pitch, a.yaw);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        wheelInst.setMatrixAt(i * 4 + w, _dummy.matrix);
      }

      for (let hIdx = 0; hIdx < 2; hIdx++) {
        const side = hIdx === 0 ? 0.56 : -0.56;
        const fLx = 1.92 * scaleLen;
        const rLx = -1.92 * scaleLen;
        const fLy = side * (a.isBus ? 1.15 : 1.0);

        _dummy.position.set(cx + fLx * cosA - fLy * sinA, cy + fLx * sinA + fLy * cosA, cz + 0.56);
        _dummy.rotation.set(0, -a.pitch, a.yaw);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        headInst.setMatrixAt(i * 2 + hIdx, _dummy.matrix);

        _dummy.position.set(cx + rLx * cosA - fLy * sinA, cy + rLx * sinA + fLy * cosA, cz + 0.58);
        _dummy.updateMatrix();
        tailInst.setMatrixAt(i * 2 + hIdx, _dummy.matrix);
      }
    }

    bodyInst.instanceMatrix.needsUpdate = true;
    cabinInst.instanceMatrix.needsUpdate = true;
    wheelInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    tailInst.instanceMatrix.needsUpdate = true;
  }

  function setNightGlow(lampGlow) {
    headMat.emissiveIntensity = lampGlow > 0.2 ? 1.9 + lampGlow * 0.6 : 0.15;
    tailMat.emissiveIntensity = lampGlow > 0.2 ? 1.5 + lampGlow * 0.4 : 0.55;
  }

  return {
    group: trafficGroup,
    update,
    setNightGlow,
  };
}
