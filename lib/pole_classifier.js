// Pure classifier & rigid arm-lamp coupling for Geoportal 1:1000 GE_POSTE points
// Cross-referenced with multi-year Street View photos in Travessa Pardal, Rua Periquito & MG-462.

export const PHOTO_VERIFIED_MANUAL_POLES = Object.freeze([
  { id: 'mg462_esq_pardal', street: 'MG-462 × Rua Pardal', x: -179.5, y: 209.8, photo: 'expansao_br_periquito/28778_br_east_2025-08_0.jpg' },
  { id: 'periquito_duplo_t_39', street: 'Rua Periquito (#39)', x: -219.4, y: 194.2, photo: 'expansao_br_periquito/28640_front_2025-08_0.jpg' },
]);

// Auditable Geoportal × Street View evidence overrides in the priority corridor
export const PRIORITY_CORRIDOR_EVIDENCE = Object.freeze({
  7230: {
    kind: 'duplicado_foto',
    reason: 'foto_duplicado',
    street: 'Rua Periquito',
    photo: 'expansao_br_periquito/28640_front_2025-08_0.jpg',
    note: 'Coincide a 2,4m do poste Duplo-T já modelado na Rua Periquito em frente ao #39.',
  },
  7242: {
    kind: 'duplicado_foto',
    reason: 'foto_duplicado',
    street: 'Rua Pardal × MG-462',
    photo: 'expansao_br_periquito/28778_br_east_2025-08_0.jpg',
    note: 'A 0,4m da fachada e 3,1m do poste de concreto já modelado; ponto representa padrão/duplicidade.',
  },
  7235: {
    kind: 'poste_rua',
    reason: 'foto_poste_confirmado',
    street: 'Rua Periquito',
    photo: 'tv_pardal_estudo/17_periquito_to_28706_2025.jpg',
    note: 'Poste real na borda da calçada da Rua Periquito (norte).',
  },
  7231: {
    kind: 'poste_rua',
    reason: 'foto_poste_confirmado',
    street: 'Rua Periquito',
    photo: 'expansao_br_periquito/28640_front_2025-08_0.jpg',
    note: 'Poste real na borda da calçada da Rua Periquito (sul).',
  },
  7241: {
    kind: 'poste_rua',
    reason: 'foto_poste_confirmado',
    street: 'Rua Pardal',
    photo: 'expansao_br_periquito/28778_br_east_2025-08_0.jpg',
    note: 'Poste real na borda da calçada da Rua Pardal (norte).',
  },
  7244: {
    kind: 'poste_rua',
    reason: 'foto_poste_confirmado',
    street: 'Rua Pardal',
    photo: 'expansao_br_periquito/28778_br_east_2025-08_0.jpg',
    note: 'Poste real na borda da calçada da Rua Pardal (sul).',
  },
});

export function distToNearestSegment(px, py, segs) {
  let best = null;
  let bestD2 = Infinity;
  if (!segs || !segs.length) return null;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const ax = s.ax ?? s[0];
    const ay = s.ay ?? s[1];
    const bx = s.bx ?? s[2];
    const by = s.by ?? s[3];
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const cx = ax + t * dx;
    const cy = ay + t * dy;
    const ex = cx - px;
    const ey = cy - py;
    const d2 = ex * ex + ey * ey;
    if (d2 < bestD2) {
      bestD2 = d2;
      const d = Math.sqrt(d2);
      best = {
        dist: d,
        cx,
        cy,
        toRoadX: d > 1e-4 ? ex / d : 1,
        toRoadY: d > 1e-4 ? ey / d : 0,
        roadName: s.nome || '',
      };
    }
  }
  return best;
}

/**
 * Classifies a single Geoportal 1:1000 GE_POSTE point into:
 *   - 'poste_rua'       (tall 8.2m concrete street utility pole with luminaire arm)
 *   - 'padrao_entrada'  (short ~3.4m residential CEMIG meter pillar near facade/wall)
 *   - 'pilar_suprimido' (court floodlight, private interior post, or invalid spot)
 *   - 'duplicado_foto'  (already modeled accurately from Street View photos)
 */
export function classifyGeoportalPole(pt, ctx = {}) {
  const { x, y, objectId } = pt;
  const {
    roadSegs = [],
    bldgDistFn = null,
    isProtectedFn = null,
    isSportsCourtFn = null,
    isOnRoadFn = null,
    isInsideBuildingFn = null,
    manualPoles = PHOTO_VERIFIED_MANUAL_POLES,
    evidenceMap = PRIORITY_CORRIDOR_EVIDENCE,
    manualDedupRadiusM = 6.0,
    maxRoadDistForStreetPoleM = 7.8,
    facadePadraoDistM = 1.9,
    maxRoadDistForPadraoM = 12.5,
    roadSanitizeFn = null,
  } = ctx;

  // 1. Check explicit Street View photo audit override first
  const ov = objectId != null ? evidenceMap[objectId] : null;
  if (ov && (ov.kind === 'duplicado_foto' || ov.kind === 'pilar_suprimido')) {
    return {
      objectId: objectId ?? null,
      kind: ov.kind,
      reason: ov.reason,
      x,
      y,
      yaw: 0,
      armDirX: 1,
      armDirY: 0,
      sourcePhoto: ov.photo || null,
      note: ov.note || '',
    };
  }

  // 2. Check protected reference house zone (Travessa Pardal #39)
  if (isProtectedFn && isProtectedFn(x, y)) {
    return {
      objectId: objectId ?? null,
      kind: 'pilar_suprimido',
      reason: 'zona_protegida',
      x,
      y,
      yaw: 0,
      armDirX: 1,
      armDirY: 0,
      sourcePhoto: null,
    };
  }

  // 3. Deduplicate against photo-verified manual poles already built
  for (const mp of manualPoles) {
    if (Math.hypot(x - mp.x, y - mp.y) <= manualDedupRadiusM) {
      return {
        objectId: objectId ?? null,
        kind: 'duplicado_foto',
        reason: 'foto_duplicado',
        x,
        y,
        yaw: 0,
        armDirX: 1,
        armDirY: 0,
        sourcePhoto: mp.photo || null,
      };
    }
  }

  // 4. Reject points inside sports courts / recreation areas (quadra lighting pillars)
  if (isSportsCourtFn && isSportsCourtFn(x, y)) {
    return {
      objectId: objectId ?? null,
      kind: 'pilar_suprimido',
      reason: 'quadra_ou_campo',
      x,
      y,
      yaw: 0,
      armDirX: 1,
      armDirY: 0,
      sourcePhoto: null,
    };
  }

  // 5. Sanitize road intrusion if a roadSanitizeFn is supplied
  let px = x;
  let py = y;
  let moved = false;
  if (roadSanitizeFn) {
    const clean = roadSanitizeFn(x, y);
    if (!clean) {
      return {
        objectId: objectId ?? null,
        kind: 'pilar_suprimido',
        reason: 'na_pista_sem_escape',
        x,
        y,
        yaw: 0,
        armDirX: 1,
        armDirY: 0,
        sourcePhoto: null,
      };
    }
    px = clean.x;
    py = clean.y;
    moved = Boolean(clean.moved);
  } else if ((isOnRoadFn && isOnRoadFn(px, py)) || (isInsideBuildingFn && isInsideBuildingFn(px, py))) {
    return {
      objectId: objectId ?? null,
      kind: 'pilar_suprimido',
      reason: 'na_pista_sem_escape',
      x: px,
      y: py,
      yaw: 0,
      armDirX: 1,
      armDirY: 0,
      sourcePhoto: null,
    };
  }

  const nearestRoad = distToNearestSegment(px, py, roadSegs);
  const dRoad = nearestRoad ? nearestRoad.dist : 0;
  const armDirX = nearestRoad ? nearestRoad.toRoadX : 1;
  const armDirY = nearestRoad ? nearestRoad.toRoadY : 0;
  const yaw = Math.atan2(armDirY, armDirX);
  const dBldg = bldgDistFn ? bldgDistFn(px, py) : Infinity;

  // 6. Photo-confirmed override for street pole
  if (ov && ov.kind === 'poste_rua') {
    return {
      objectId: objectId ?? null,
      kind: 'poste_rua',
      reason: ov.reason,
      x: px,
      y: py,
      moved,
      dRoad,
      dBldg,
      yaw,
      armDirX,
      armDirY,
      sourcePhoto: ov.photo || null,
      note: ov.note || '',
    };
  }

  // 7. Photo-confirmed override for house meter pillar
  if (ov && ov.kind === 'padrao_entrada') {
    return {
      objectId: objectId ?? null,
      kind: 'padrao_entrada',
      reason: ov.reason,
      x: px,
      y: py,
      moved,
      dRoad,
      dBldg,
      yaw,
      armDirX,
      armDirY,
      sourcePhoto: ov.photo || null,
      note: ov.note || '',
    };
  }

  // 8. Spatial classification heuristic for the rest of the neighborhood
  if (roadSegs.length && dRoad > maxRoadDistForPadraoM) {
    return {
      objectId: objectId ?? null,
      kind: 'pilar_suprimido',
      reason: 'longe_da_via',
      x: px,
      y: py,
      moved,
      dRoad,
      dBldg,
      yaw,
      armDirX,
      armDirY,
      sourcePhoto: null,
    };
  }

  if (dBldg <= facadePadraoDistM || (roadSegs.length && dRoad > maxRoadDistForStreetPoleM)) {
    return {
      objectId: objectId ?? null,
      kind: 'padrao_entrada',
      reason: dBldg <= facadePadraoDistM ? 'fachada_ou_muro' : 'recuo_lote',
      x: px,
      y: py,
      moved,
      dRoad,
      dBldg,
      yaw,
      armDirX,
      armDirY,
      sourcePhoto: null,
    };
  }

  return {
    objectId: objectId ?? null,
    kind: 'poste_rua',
    reason: 'borda_calcada',
    x: px,
    y: py,
    moved,
    dRoad,
    dBldg,
    yaw,
    armDirX,
    armDirY,
    sourcePhoto: null,
  };
}

/**
 * Computes rigidly coupled coordinates for a street utility pole so the arm,
 * luminaire head, and aerial wire anchor NEVER float or detach from each other.
 * Local Z is UP.
 */
export function computeRigidPoleAssembly(x, y, baseZ, yaw, opts = {}) {
  const shaftHeight = opts.shaftHeight ?? 7.8;
  const armLength = opts.armLength ?? 1.45;
  const armHeight = opts.armHeight ?? shaftHeight - 0.55;
  const lampLen = opts.lampLen ?? 0.52;
  const armRadius = opts.armRadius ?? 0.045;
  const lampHeightOffset = opts.lampHeightOffset ?? 0; // Same plane as arm tip!

  const ux = Math.cos(yaw);
  const uy = Math.sin(yaw);

  // Arm extends from pole center (x, y) toward the street centerline (ux, uy)
  const armCenterDist = armLength * 0.5;
  const lampCenterDist = armLength - lampLen * 0.28; // Overlaps tip of arm so it is visibly bolted on!

  return {
    shaft: { x, y, z: baseZ + shaftHeight * 0.5, height: shaftHeight },
    arm: {
      x: x + ux * armCenterDist,
      y: y + uy * armCenterDist,
      z: baseZ + armHeight,
      yaw,
      length: armLength,
      radius: armRadius,
    },
    lamp: {
      x: x + ux * lampCenterDist,
      y: y + uy * lampCenterDist,
      z: baseZ + armHeight + lampHeightOffset,
      yaw,
      length: lampLen,
    },
    wireAnchor: {
      x,
      y,
      z: baseZ + shaftHeight - 0.35,
    },
    collarZ: baseZ + armHeight,
  };
}

export function summarizePoleClassification(items) {
  const summary = {
    total: items.length,
    posteRua: 0,
    padraoEntrada: 0,
    pilarSuprimido: 0,
    duplicadoFoto: 0,
    movidos: 0,
  };
  for (const it of items) {
    if (it.moved) summary.movidos++;
    if (it.kind === 'poste_rua') summary.posteRua++;
    else if (it.kind === 'padrao_entrada') summary.padraoEntrada++;
    else if (it.kind === 'duplicado_foto') summary.duplicadoFoto++;
    else summary.pilarSuprimido++;
  }
  return summary;
}
