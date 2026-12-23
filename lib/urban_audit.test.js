import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldBlockSidewalkRibbonStation,
  shouldAllowNeighborStreetView,
  shouldSkipRetainingOnJunction,
  clusterNearbyIssues,
  buildUrbanAuditReport,
  summarizeAuditIssues,
  isSkyHeavyFacadePixels,
  isValidSidewalkApronQuad,
  shouldRejectSidewalkPolyTri,
  clampFacadeTrimLength,
  shouldBlockSidewalkCrossing,
  pickSafeApronWidth,
  computeFrontApronDepth,
  nudgeRoadPointClear,
  classifyBuildingRoadOverlap,
} from './urban_audit.js';

test('shouldBlockSidewalkRibbonStation blocks steep cross-slope, center step, and cliff overhang', () => {
  assert.equal(
    shouldBlockSidewalkRibbonStation({ zCenter: 82.0, zIn: 82.0, zOut: 82.4, terrOut: 82.0 }).reason,
    'cross_slope'
  );
  assert.equal(
    shouldBlockSidewalkRibbonStation({ zCenter: 82.0, zIn: 82.5, zOut: 82.5, terrOut: 82.4 }).reason,
    'center_step'
  );
  assert.equal(
    shouldBlockSidewalkRibbonStation({ zCenter: 82.0, zIn: 82.0, zOut: 82.0, terrOut: 80.5 }).reason,
    'steep_drop'
  );
  const ok = shouldBlockSidewalkRibbonStation({ zCenter: 80.6, zIn: 80.65, zOut: 80.68, terrOut: 80.4 });
  assert.equal(ok.blocked, false);
  assert.equal(ok.reason, null);
});

test('shouldAllowNeighborStreetView rejects retaining walls, narrow slivers, and Rua Pardal x 822853990 zone', () => {
  assert.equal(
    shouldAllowNeighborStreetView({ wallLen: 3.1, za: 80, zb: 80, dotFacing: 0.6, midX: -100, midY: 100 }).reason,
    'narrow_wall'
  );
  assert.equal(
    shouldAllowNeighborStreetView({ wallLen: 6.0, za: 80, zb: 81.4, dotFacing: 0.6, midX: -100, midY: 100 }).reason,
    'retaining_slope'
  );
  assert.equal(
    shouldAllowNeighborStreetView({ wallLen: 6.0, za: 80, zb: 80, isRetainingWall: true, dotFacing: 0.6, midX: -100, midY: 100 }).reason,
    'retaining_wall'
  );
  assert.equal(
    shouldAllowNeighborStreetView({ wallLen: 7.0, za: 82, zb: 82, dotFacing: 0.7, midX: -192, midY: 130 }).reason,
    'pardal_822853990_barranco'
  );
  assert.equal(
    shouldAllowNeighborStreetView({ wallLen: 6.5, za: 80.2, zb: 80.4, dotFacing: 0.75, midX: -120, midY: 80 }).allow,
    true
  );
});

test('shouldSkipRetainingOnJunction prevents retaining walls across intersecting lanes', () => {
  assert.equal(shouldSkipRetainingOnJunction({ otherRoadHitOut: true, otherRoadHitMid: false }), true);
  assert.equal(shouldSkipRetainingOnJunction({ otherRoadHitOut: false, otherRoadHitMid: true }), true);
  assert.equal(shouldSkipRetainingOnJunction({ otherRoadHitOut: false, otherRoadHitMid: false }), false);
});

test('clusterNearbyIssues merges nearby segments on same street and tracks worst drop', () => {
  const clusters = clusterNearbyIssues([
    { category: 'via_flutuante', status: 'corrigido', street: 'Rua A', x: 10, y: 20, dropM: 1.1 },
    { category: 'via_flutuante', status: 'corrigido', street: 'Rua A', x: 15, y: 22, dropM: 2.4 },
    { category: 'via_flutuante', status: 'corrigido', street: 'Rua B', x: 15, y: 22, dropM: 1.5 },
  ], 16);
  assert.equal(clusters.length, 2);
  const ruaA = clusters.find((c) => c.street === 'Rua A');
  assert.equal(ruaA.occurrences, 2);
  assert.equal(ruaA.maxDropM, 2.4);
  assert.equal(ruaA.x, 15);
});

test('buildUrbanAuditReport aggregates historical fixes, live findings, and summary counts', () => {
  const report = buildUrbanAuditReport({
    retainingHits: [{ street: 'Rua X', x: 1, y: 2, dropM: 2.2 }],
    sidewalkHits: [{ street: 'Rua X', x: 1, y: 2, reason: 'steep_drop', dropM: 1.4 }],
    junctionClears: [{ street: 'Rua X', otherStreet: 'Rua Y', x: 3, y: 4 }],
    svFiltered: [{ street: 'Rua X', x: 5, y: 6, reason: 'narrow_wall' }],
    buildingOverlaps: [{ street: 'Rua Z', x: 7, y: 8 }],
    totalRetainingQuads: 42,
    totalSidewalkTrimmed: 19,
    totalJunctionCleared: 7,
    totalSvFiltered: 33,
  });
  assert.equal(report.metrics.totalRetainingQuads, 42);
  assert.equal(report.summary.revisao, 1);
  assert.ok(report.summary.corrigidos >= 9);
  const check = summarizeAuditIssues(report.issues);
  assert.equal(check.total, report.summary.total);
  assert.equal(check.revisao, report.summary.revisao);
});

test('isSkyHeavyFacadePixels rejects upward blue-sky shots and keeps normal facade walls', () => {
  const w = 16;
  const h = 16;
  const skyBuf = new Uint8ClampedArray(w * h * 4);
  const wallBuf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (y < 7) {
        skyBuf[i] = 110; skyBuf[i + 1] = 165; skyBuf[i + 2] = 235; skyBuf[i + 3] = 255;
      } else {
        skyBuf[i] = 175; skyBuf[i + 1] = 105; skyBuf[i + 2] = 75; skyBuf[i + 3] = 255;
      }
      wallBuf[i] = 185; wallBuf[i + 1] = 148; wallBuf[i + 2] = 118; wallBuf[i + 3] = 255;
    }
  }
  assert.equal(isSkyHeavyFacadePixels(skyBuf, w, h), true);
  assert.equal(isSkyHeavyFacadePixels(wallBuf, w, h), false);
});

test('isValidSidewalkApronQuad rejects twisted flaps, sharp bends, and excessive vertical jumps', () => {
  assert.equal(isValidSidewalkApronQuad({ segLen: 1.5, dzIn: 0.1, dzOut: 0.12, dw: 0.0, normDot: 0.96, outerDot: 1.2, crossA: 1.0, crossB: 1.0 }), true);
  assert.equal(isValidSidewalkApronQuad({ segLen: 1.5, dzIn: 0.1, dzOut: 0.12, dw: 0.0, normDot: 0.45, outerDot: 1.2, crossA: 1.0, crossB: 1.0 }), false);
  assert.equal(isValidSidewalkApronQuad({ segLen: 1.5, dzIn: 0.1, dzOut: 0.12, dw: 0.0, normDot: 0.95, outerDot: 0.8, crossA: 1.0, crossB: -0.5 }), false);
  assert.equal(isValidSidewalkApronQuad({ segLen: 1.5, dzIn: 0.65, dzOut: 0.1, dw: 0.0, normDot: 0.95, outerDot: 0.8, crossA: 1.0, crossB: 1.0 }), false);
  assert.equal(isValidSidewalkApronQuad({ segLen: 1.5, dzIn: 0.1, dzOut: 0.1, dw: 0.0, normDot: 0.95, outerDot: -0.1, crossA: 1.0, crossB: 1.0 }), false);
});

test('shouldRejectSidewalkPolyTri rejects cliff-spanning, long, and needle-sliver triangles', () => {
  // Clean 2m x 2m right triangle on flat ground
  assert.equal(shouldRejectSidewalkPolyTri({ ax: 0, ay: 0, az: 10, bx: 2, by: 0, bz: 10.1, cx: 0, cy: 2, cz: 10.2 }), false);
  // Steep drop triangle (> 1.15 m)
  assert.equal(shouldRejectSidewalkPolyTri({ ax: 0, ay: 0, az: 10, bx: 2, by: 0, bz: 10.1, cx: 0, cy: 2, cz: 11.9 }), true);
  // Long un-subdivided triangle (> 12 m)
  assert.equal(shouldRejectSidewalkPolyTri({ ax: 0, ay: 0, az: 10, bx: 18, by: 0, bz: 10, cx: 9, cy: 2, cz: 10 }), true);
  // Ultra-thin sliver triangle
  assert.equal(shouldRejectSidewalkPolyTri({ ax: 0, ay: 0, az: 10, bx: 8, by: 0, bz: 10, cx: 4, cy: 0.05, cz: 10 }), true);
});

test('clampFacadeTrimLength keeps trim bars inside building facade corners', () => {
  assert.equal(clampFacadeTrimLength(3.2, 3.6, 0.25), 2.7);
  assert.equal(clampFacadeTrimLength(0.4, 2.0, 0.25), 0);
  assert.equal(clampFacadeTrimLength(8.0, 3.6, 0.25), 3.6);
});

test('shouldBlockSidewalkCrossing blocks sidewalks invading own road, other road, crossing, or geoportal polygon', () => {
  assert.deepEqual(shouldBlockSidewalkCrossing({}), { blocked: false, reason: null });
  assert.equal(shouldBlockSidewalkCrossing({ onOwnRoad: true }).blocked, true);
  assert.equal(shouldBlockSidewalkCrossing({ onOtherRoad: true }).reason, 'other_road');
  assert.equal(shouldBlockSidewalkCrossing({ onGeoportalRoad: true }).reason, 'geoportal_road');
  assert.equal(shouldBlockSidewalkCrossing({ insideCrossing: true }).reason, 'inside_crossing');
  assert.equal(shouldBlockSidewalkCrossing({ insideBuilding: true }).reason, 'inside_building');
});

test('pickSafeApronWidth selects the widest unobstructed sidewalk apron candidate', () => {
  assert.equal(pickSafeApronWidth([1.65, 1.25, 0.85, 0.5], (w) => w <= 1.0), 0.85);
  assert.equal(pickSafeApronWidth([1.65, 1.25, 0.85, 0.5], (w) => w <= 0.3), 0);
  assert.equal(pickSafeApronWidth([1.65, 1.25], () => true), 1.65);
});

test('computeFrontApronDepth marches from house wall to road curb without crossing asphalt', () => {
  assert.equal(computeFrontApronDepth(4.0, 0.5, (d) => d >= 2.8), 2.5);
  assert.equal(computeFrontApronDepth(4.0, 0.5, () => false), 4.0);
  assert.equal(computeFrontApronDepth(4.0, 0.5, (d) => d >= 0.4), 0);
});

test('nudgeRoadPointClear shifts road vertex perpendicularly into official road polygon outside building', () => {
  const unchanged = nudgeRoadPointClear(0, 0, 1, 0, () => false);
  assert.equal(unchanged.shifted, false);

  const inBld = (x, y) => y >= -0.8 && y <= 0.8;
  const inRoad = (x, y) => y <= -1.2;
  const shifted = nudgeRoadPointClear(0, 0, 1, 0, inBld, inRoad);
  assert.equal(shifted.shifted, true);
  assert.ok(shifted.y < -0.8);
  assert.equal(inBld(shifted.x, shifted.y), false);
});

test('classifyBuildingRoadOverlap distinguishes verified overhangs/nudges from pending penetrations', () => {
  assert.equal(classifyBuildingRoadOverlap({ inGeoportalRoad: true }).status, 'corrigido');
  assert.equal(classifyBuildingRoadOverlap({ shiftedClear: true }).status, 'corrigido');
  assert.equal(classifyBuildingRoadOverlap({ nearEdgeM: 0.4 }).status, 'corrigido');
  assert.equal(classifyBuildingRoadOverlap({ inGeoportalRoad: false, nearEdgeM: 2.5 }).status, 'revisao');

  const rep = buildUrbanAuditReport({
    buildingOverlaps: [
      { category: 'eixo_viario', status: 'corrigido', street: 'Rua A', x: 10, y: 10, cause: 'Beiral', action: 'Livre' },
      { category: 'eixo_viario', status: 'revisao', street: 'Rua B', x: 50, y: 50 },
    ],
  });
  const ovA = rep.issues.find((i) => i.street === 'Rua A');
  const ovB = rep.issues.find((i) => i.street === 'Rua B');
  assert.equal(ovA.status, 'corrigido');
  assert.equal(ovB.status, 'revisao');
});


