import test from 'node:test';
import assert from 'node:assert/strict';
import {
  smoothStations,
  harmonizeRoadNodes,
  buildRoadSegmentIndex,
  sampleSmoothRoadSurface,
  computeMiterNormals,
  subdividePolylineForSlope,
  applyRoadHeightSamples,
  clampRoadGrade,
} from './road_smoothing.js';

test('smoothStations suppresses an isolated terrain spike while preserving road slope', () => {
  const stations = [];
  for (let i = 0; i <= 30; i++) {
    const d = i * 2.0;
    const zBase = 10.0 + i * 0.15;
    const spike = i === 15 ? 2.4 : 0;
    stations.push({ x: d, y: 0, d, z: zBase + spike });
  }
  const out = smoothStations(stations);
  assert.equal(out.length, stations.length);
  const zMidExpected = 10.0 + 15 * 0.15;
  assert.ok(Math.abs(out[15].z - zMidExpected) < 0.25, `expected spike flattened near ${zMidExpected}, got ${out[15].z}`);

  let maxD2 = 0;
  for (let i = 1; i < out.length - 1; i++) {
    const d2 = Math.abs(out[i].z - 0.5 * (out[i - 1].z + out[i + 1].z));
    if (d2 > maxD2) maxD2 = d2;
  }
  assert.ok(maxD2 < 0.04, `expected low curvature, got maxD2=${maxD2}`);
});

test('harmonizeRoadNodes aligns intersecting roads smoothly without step discontinuities', () => {
  const mainRoad = {
    wayId: 1,
    halfW: 6.2,
    stations: Array.from({ length: 21 }, (_, i) => ({
      x: (i - 10) * 2.5,
      y: 0,
      d: i * 2.5,
      z: 20.0,
    })),
  };
  const sideStreet = {
    wayId: 2,
    halfW: 3.2,
    stations: Array.from({ length: 21 }, (_, i) => ({
      x: 0,
      y: i * 2.5,
      d: i * 2.5,
      z: 21.8 + i * 0.1,
    })),
  };

  const harmonized = harmonizeRoadNodes([mainRoad, sideStreet]);
  const idx = buildRoadSegmentIndex(harmonized);
  const zAtCrossMain = harmonized[0].stations[10].z;
  const zAtCrossSide = harmonized[1].stations[0].z;
  assert.ok(Math.abs(zAtCrossMain - zAtCrossSide) < 0.25, `crossing mismatch ${zAtCrossMain} vs ${zAtCrossSide}`);

  const surfaceZ = sampleSmoothRoadSurface(0, 0, idx, () => 999);
  assert.ok(Number.isFinite(surfaceZ) && surfaceZ < 50);
});

test('harmonizeRoadNodes snaps offset T-junction endpoint to interior segment on hillside', () => {
  const mainHill = {
    wayId: 100,
    halfW: 6.0,
    stations: Array.from({ length: 25 }, (_, i) => ({
      x: (i - 12) * 3.0,
      y: 0,
      d: i * 3.0,
      z: 30.0 + i * 0.25,
    })),
  };
  // Endpoint is 3.4m away from the interior of mainHill (between vertices) and 2.1m higher
  const branch = {
    wayId: 101,
    halfW: 3.0,
    stations: Array.from({ length: 16 }, (_, i) => ({
      x: 1.4,
      y: 3.4 + i * 2.5,
      d: i * 2.5,
      z: 35.1 + i * 0.15,
    })),
  };

  const out = harmonizeRoadNodes([mainHill, branch]);
  const zMainNear = out[0].stations[12].z;
  const zBranchEnd = out[1].stations[0].z;
  assert.ok(Math.abs(zBranchEnd - zMainNear) < 0.45, `T-junction step too large: ${zBranchEnd} vs ${zMainNear}`);
});

test('applyRoadHeightSamples nudges road profile gently toward GPS survey points and rejects outliers', () => {
  const road = {
    wayId: 7,
    halfW: 3.2,
    stations: Array.from({ length: 10 }, (_, i) => ({ x: i * 2, y: 0, d: i * 2, z: 40.0 })),
  };
  const samples = [
    { x: 4, y: 0.5, z: 40.8 },
    { x: 6, y: -0.4, z: 40.9 },
    { x: 14, y: 0.1, z: 55.0 }, // outlier (>1.8m diff) must be rejected
  ];
  applyRoadHeightSamples([road], samples, { maxDistM: 3.5, maxDiffM: 1.8, strength: 0.6 });
  assert.ok(road.stations[2].z > 40.35 && road.stations[2].z < 40.75);
  assert.equal(road.stations[7].z, 40.0, 'outlier sample must not pull road elevation');
});

test('computeMiterNormals clamps sharp bends and never produces NaN or huge spikes', () => {
  const sharpTurn = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ];
  const normals = computeMiterNormals(sharpTurn, 1.65);
  assert.equal(normals.length, sharpTurn.length);
  for (const n of normals) {
    const mag = Math.hypot(n.nx, n.ny);
    assert.ok(Math.abs(mag - 1.0) < 1e-6, `expected unit normal, got ${mag}`);
    assert.ok(n.scale >= 1.0 && n.scale <= 1.65, `expected clamped scale, got ${n.scale}`);
  }
});

test('subdividePolylineForSlope refines sharp corners more tightly than straight segments', () => {
  const pts = [
    [0, 0],
    [10, 0],
    [10, 10],
  ];
  const refined = subdividePolylineForSlope(pts, 2.5, 30);
  assert.ok(refined.length > 10, `expected refined curve points, got ${refined.length}`);
  assert.deepEqual(refined[0], [0, 0]);
  assert.deepEqual(refined[refined.length - 1], [10, 10]);
});

test('sampleSmoothRoadSurface stays flat transversely even if hillside terrain spikes nearby', () => {
  const way = {
    wayId: 10,
    halfW: 3.6,
    stations: Array.from({ length: 16 }, (_, i) => ({
      x: i * 2.0,
      y: 0,
      d: i * 2.0,
      z: 50.0 + i * 0.05,
    })),
  };
  const index = buildRoadSegmentIndex([way]);
  const spikyTerrain = (_x, y) => (y > 2.0 ? 53.5 : 50.2);

  const zCenter = sampleSmoothRoadSurface(14.0, 0.0, index, spikyTerrain);
  const zEdgeL = sampleSmoothRoadSurface(14.0, 3.4, index, spikyTerrain);
  const zEdgeR = sampleSmoothRoadSurface(14.0, -3.4, index, spikyTerrain);

  assert.ok(Math.abs(zEdgeL - zCenter) < 0.01, `expected flat left edge, got diff ${zEdgeL - zCenter}`);
  assert.ok(Math.abs(zEdgeR - zCenter) < 0.01, `expected flat right edge, got diff ${zEdgeR - zCenter}`);
});

test('clampRoadGrade removes sudden 45% contour plunges symmetrically', () => {
  const stations = [
    { x: 0, y: 0, d: 0, z: 50.0 },
    { x: 2, y: 0, d: 2, z: 50.0 },
    { x: 4, y: 0, d: 4, z: 50.9 },
    { x: 6, y: 0, d: 6, z: 51.8 },
    { x: 8, y: 0, d: 8, z: 52.0 },
  ];
  const clamped = clampRoadGrade(stations, 0.25, 2);
  for (let i = 1; i < clamped.length; i++) {
    const grade = Math.abs(clamped[i].z - clamped[i - 1].z) / (clamped[i].d - clamped[i - 1].d);
    assert.ok(grade <= 0.2501, `expected grade <= 25%, got ${(grade * 100).toFixed(1)}%`);
  }
});

test('sampleSmoothRoadSurface ignores a vertically distant parallel hillside road', () => {
  const lowRoad = {
    wayId: 1,
    halfW: 3.2,
    stations: [
      { x: 0, y: 0, d: 0, z: 40 },
      { x: 20, y: 0, d: 20, z: 40 },
    ],
  };
  const highRoad = {
    wayId: 2,
    halfW: 3.2,
    stations: [
      { x: 0, y: 5.5, d: 0, z: 48 },
      { x: 20, y: 5.5, d: 20, z: 48 },
    ],
  };
  const index = buildRoadSegmentIndex([lowRoad, highRoad]);
  const zLowEdge = sampleSmoothRoadSurface(10, 2.0, index, () => 40);
  assert.ok(Math.abs(zLowEdge - 40) < 0.05, `expected low road near 40m, got ${zLowEdge}`);
});
