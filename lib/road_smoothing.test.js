import test from 'node:test';
import assert from 'node:assert/strict';
import {
  smoothStations,
  harmonizeRoadNodes,
  buildRoadSegmentIndex,
  sampleSmoothRoadSurface,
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

  // Second derivative (curvature/bumpiness) should be tiny everywhere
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
