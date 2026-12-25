// Pure geometry & data module for the real ~880 m circular "Circuito das Escolas" in Bairro Pedreira, Itabira/MG.
// Connects BOTH main schools in one seamless closed loop (0 m gaps, exact OSM geometry in local XZ world space):
//   Rua Pássaro Verde (Sul, perto do CEI Irmã Maria Clara I)
//   -> Rua Pássaro Verde (Leste/Norte, em frente à E.E. Fazenda da Bethânia)
//   -> Travessa Pássaro Verde
//   -> Avenida Luiz Lott (perto do Centro Comunitário)
//   -> Rotatória da Rua Juriti
//   -> Rua Juriti (em frente à E.M. Pedreira do Instituto & Quadra CQ 214)

export const CIRCUIT_NAME = 'Circuito das Escolas · Pedreira GP';
export const CIRCUIT_TOTAL_LAPS = 3;
export const CIRCUIT_HALF_WIDTH = 3.45;
export const CHECKPOINT_FRACTIONS = [0.24, 0.50, 0.76];

export const SCHOOL_LANDMARKS = [
  {
    id: 'em_pedreira',
    name: 'E.M. Pedreira do Instituto',
    shortName: 'E.M. Pedreira',
    x: -0.5,
    z: 29.0,
    street: 'Rua Juriti',
  },
  {
    id: 'ee_bethania',
    name: 'E.E. Fazenda da Bethânia',
    shortName: 'E.E. Bethânia',
    x: 175.0,
    z: -80.0,
    street: 'Rua Pássaro Verde',
  },
  {
    id: 'cei_maria_clara',
    name: 'CEI Irmã Maria Clara I',
    shortName: 'CEI Maria Clara',
    x: 169.5,
    z: 44.5,
    street: 'Rua Pássaro Verde',
  },
];

export const RAW_CIRCUIT_SEGMENTS = [
  {
    name: 'Rua Pássaro Verde',
    shortName: 'Pássaro Verde Sul',
    points: [
      [-2.7, 84.2],
      [4.6, 89.6],
      [13.9, 97.7],
      [19.6, 100.8],
      [26.5, 103.5],
      [37.2, 105.8],
      [45.2, 107.4],
      [65.7, 106.9],
      [76.8, 106.7],
      [87.1, 107.2],
      [103.0, 109.4],
      [120.4, 111.7],
      [130.2, 112.0],
      [141.6, 111.4],
      [154.7, 111.3],
      [164.6, 112.8],
      [177.9, 116.1],
      [189.1, 117.9],
      [195.1, 117.8],
      [201.1, 115.9],
    ],
  },
  {
    name: 'Rua Pássaro Verde',
    shortName: 'Pássaro Verde Leste',
    points: [
      [204.1, 111.7],
      [206.6, 106.1],
      [208.2, 99.2],
      [209.2, 93.0],
      [208.9, 82.5],
      [207.1, 74.2],
      [194.0, 37.1],
      [190.3, 24.1],
      [185.3, -8.9],
      [178.5, -57.8],
      [175.9, -76.7],
      [175.1, -86.2],
      [175.1, -92.5],
      [179.7, -117.5],
      [179.9, -121.3],
      [179.5, -125.6],
    ],
  },
  {
    name: 'Travessa Pássaro Verde',
    shortName: 'Tv. Pássaro Verde',
    points: [
      [177.5, -129.4],
      [174.1, -133.0],
      [156.0, -144.2],
      [136.4, -155.2],
      [113.7, -168.4],
      [95.7, -182.5],
      [86.9, -188.4],
    ],
  },
  {
    name: 'Avenida Luiz Lott',
    shortName: 'Av. Luiz Lott',
    points: [
      [76.2, -141.7],
      [69.2, -109.7],
      [64.8, -85.2],
    ],
  },
  {
    name: 'Rotatória Juriti',
    shortName: 'Rotatória',
    points: [
      [67.3, -84.4],
      [69.3, -82.9],
      [70.7, -80.7],
      [71.3, -78.2],
      [71.0, -75.7],
      [69.9, -73.4],
      [68.2, -71.7],
      [66.0, -70.6],
      [63.6, -70.2],
    ],
  },
  {
    name: 'Rua Juriti',
    shortName: 'Rua Juriti',
    points: [
      [62.5, -64.5],
      [60.1, -58.2],
      [53.3, -44.8],
      [45.1, -31.9],
      [33.6, -16.6],
      [26.7, -4.0],
      [18.9, 14.8],
      [6.7, 53.3],
      [2.3, 67.8],
    ],
  },
];

function catmullRom2D(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 *
      (2 * p1[0] +
        (-p0[0] + p2[0]) * t +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 *
      (2 * p1[1] +
        (-p0[1] + p2[1]) * t +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildDeduplicatedControlPoints() {
  const pts = [];
  const meta = [];
  for (const seg of RAW_CIRCUIT_SEGMENTS) {
    for (const p of seg.points) {
      const prev = pts[pts.length - 1];
      if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 1.8) continue;
      pts.push([p[0], p[1]]);
      meta.push(seg.name);
    }
  }
  if (pts.length > 2) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1.8) {
      pts.pop();
      meta.pop();
    }
  }
  return { pts, meta };
}

/**
 * Builds an arc-length-parameterized closed circuit spline.
 * Start line (s = 0) sits on the wide open straight of Rua Pássaro Verde Sul (~48 m past Juriti corner,
 * 13–16 m clearance to buildings on both sides for unobstructed gantry, grandstand, and pit paddock).
 */
export function buildPedreiraCircuit(sampleSpacingM = 2.0) {
  const { pts, meta } = buildDeduplicatedControlPoints();
  const n = pts.length;

  const dense = [];
  const denseStreet = [];
  const SUB = 14;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SUB; k++) {
      const t = k / SUB;
      dense.push(catmullRom2D(p0, p1, p2, p3, t));
      denseStreet.push(meta[i]);
    }
  }

  const cum = [0];
  let total = 0;
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(total);
  }

  // Shift s = 0 onto the wide unobstructed boulevard of Avenida Luiz Lott ([68.5, -106.1], open on both sides!)
  const startShift = 662.0;

  const count = Math.max(160, Math.round(total / sampleSpacingM));
  const step = total / count;
  const samples = [];

  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const targetS = (i * step + startShift) % total;
    while (cursor < dense.length - 1 && cum[cursor + 1] < targetS) cursor++;
    if (targetS < cum[cursor]) cursor = 0;
    while (cursor < dense.length - 1 && cum[cursor + 1] < targetS) cursor++;
    const segLen = Math.max(1e-6, cum[cursor + 1] - cum[cursor]);
    const frac = (targetS - cum[cursor]) / segLen;
    const a = dense[cursor];
    const b = dense[(cursor + 1) % dense.length];
    const x = a[0] + (b[0] - a[0]) * frac;
    const z = a[1] + (b[1] - a[1]) * frac;
    samples.push({
      s: i * step,
      x,
      z,
      streetName: denseStreet[cursor],
      tx: 0,
      tz: -1,
      nx: 1,
      nz: 0,
      heading: 0,
      curvature: 0,
    });
  }

  // Compute smooth tangents, right normals, heading (Three.js front = (-sin(h), 0, -cos(h)))
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 2 + count) % count];
    const next = samples[(i + 2) % count];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    samples[i].tx = tx;
    samples[i].tz = tz;
    samples[i].nx = -tz;
    samples[i].nz = tx;
    samples[i].heading = Math.atan2(-tx, -tz);
  }

  // Signed curvature smoothed over wide window for reliable zebra & AI corner braking cues
  for (let i = 0; i < count; i++) {
    const a = samples[(i - 4 + count) % count];
    const b = samples[(i + 4) % count];
    let dAngle = b.heading - a.heading;
    while (dAngle > Math.PI) dAngle -= Math.PI * 2;
    while (dAngle < -Math.PI) dAngle += Math.PI * 2;
    const ds = step * 8;
    samples[i].curvature = dAngle / ds;
  }

  const segmentRanges = [];
  let curStreet = samples[0].streetName;
  let startIdx = 0;
  for (let i = 1; i <= count; i++) {
    const st = i < count ? samples[i].streetName : '__end__';
    if (st !== curStreet) {
      segmentRanges.push({
        name: curStreet,
        startS: samples[startIdx].s,
        endS: i < count ? samples[i].s : total,
        midS: (samples[startIdx].s + (i < count ? samples[i].s : total)) * 0.5,
      });
      curStreet = st;
      startIdx = i;
    }
  }

  // Locate approximate s along circuit for each school landmark
  const schoolMarkers = SCHOOL_LANDMARKS.map((sc) => {
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < samples.length; i++) {
      const dx = sc.x - samples[i].x;
      const dz = sc.z - samples[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    return { ...sc, s: samples[bestIdx].s, distanceM: Math.sqrt(bestD2) };
  });

  return {
    name: CIRCUIT_NAME,
    totalLength: total,
    step,
    halfWidth: CIRCUIT_HALF_WIDTH,
    samples,
    segmentRanges,
    checkpointS: CHECKPOINT_FRACTIONS.map((f) => f * total),
    schoolMarkers,
  };
}

export function wrapS(circuit, s) {
  const L = circuit.totalLength;
  const r = s % L;
  return r < 0 ? r + L : r;
}

export function sampleCircuitAtS(circuit, sRaw) {
  const s = wrapS(circuit, sRaw);
  const { samples, step } = circuit;
  const n = samples.length;
  const f = s / step;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  const a = samples[i0];
  const b = samples[i1];

  let dh = b.heading - a.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;

  const tx = a.tx + (b.tx - a.tx) * t;
  const tz = a.tz + (b.tz - a.tz) * t;
  const tLen = Math.hypot(tx, tz) || 1;
  const ntx = tx / tLen;
  const ntz = tz / tLen;

  return {
    s,
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    tx: ntx,
    tz: ntz,
    nx: -ntz,
    nz: ntx,
    heading: a.heading + dh * t,
    curvature: a.curvature + (b.curvature - a.curvature) * t,
    streetName: t < 0.5 ? a.streetName : b.streetName,
  };
}

export function findClosestOnCircuit(circuit, x, z, hintS = null, searchRadiusS = 44) {
  const { samples, step, totalLength } = circuit;
  const n = samples.length;

  let bestIdx = 0;
  let bestD2 = Infinity;

  if (hintS !== null && Number.isFinite(hintS)) {
    const center = Math.floor(wrapS(circuit, hintS) / step) % n;
    const span = Math.ceil(searchRadiusS / step);
    for (let k = -span; k <= span; k++) {
      const idx = (center + k + n) % n;
      const p = samples[idx];
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = idx;
      }
    }
  }

  if (bestD2 > 18 * 18) {
    for (let i = 0; i < n; i++) {
      const p = samples[i];
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
  }

  const sp = samples[bestIdx];
  const dx = x - sp.x;
  const dz = z - sp.z;
  const along = dx * sp.tx + dz * sp.tz;
  const lateral = dx * sp.nx + dz * sp.nz;
  const s = wrapS(circuit, sp.s + along);
  const refined = sampleCircuitAtS(circuit, s);

  return {
    s,
    distance: Math.sqrt(bestD2),
    lateral,
    sample: refined,
    isOffTrack: Math.abs(lateral) > circuit.halfWidth + 0.9,
    totalLength,
  };
}

/**
 * Returns staggered 2x2 starting grid slots behind s = 0 on the wide straight of Rua Pássaro Verde Sul.
 */
export function getGridSlots(circuit, count = 4) {
  const slots = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const s = wrapS(circuit, -5.5 - row * 4.8 - col * 1.4);
    const lateral = col === 0 ? -0.94 : 0.94;
    const pt = sampleCircuitAtS(circuit, s);
    slots.push({
      slot: i,
      s,
      lateral,
      x: pt.x + pt.nx * lateral,
      z: pt.z + pt.nz * lateral,
      heading: pt.heading,
      tx: pt.tx,
      tz: pt.tz,
    });
  }
  return slots;
}
