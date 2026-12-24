import test from 'node:test';
import assert from 'node:assert/strict';
import {
  seededRng,
  sampleCatenarySpan,
  isCableSpanClearOfBuildings,
  computeStormDrainPlacements,
  computeManholePlacements,
  computeCornerRampPlacements,
  computeStreetSignPlacements,
  computeTrashBinPlacements,
} from './street_realism.js';

test('seededRng is deterministic and bounded in [0, 1)', () => {
  const a = seededRng(42);
  const b = seededRng(42);
  for (let i = 0; i < 20; i++) {
    const va = a();
    const vb = b();
    assert.equal(va, vb);
    assert.ok(va >= 0 && va < 1);
  }
});

test('sampleCatenarySpan peaks sag at midpoint and preserves endpoints', () => {
  const a = { x: 0, y: 0, z: 6 };
  const b = { x: 20, y: 0, z: 8 };
  const pts = sampleCatenarySpan(a, b, 0.5, 4);
  assert.equal(pts.length, 5);
  assert.deepEqual(pts[0], a);
  assert.deepEqual(pts[4], b);
  assert.equal(pts[2].x, 10);
  assert.equal(pts[2].z, 6.5); // linear mid 7.0 minus sag 0.5
  assert.ok(Math.abs(pts[1].z - (6.5 - 0.375)) < 1e-9);
  assert.ok(Math.abs(pts[3].z - (7.5 - 0.375)) < 1e-9);
  assert.ok(pts[1].z < 6.5 && pts[3].z < 7.5);
});

test('isCableSpanClearOfBuildings rejects spans crossing buildings', () => {
  const a = { x: 0, y: 0 };
  const b = { x: 20, y: 0 };
  const blocker = (x, y, pad) => x >= 8 - pad && x <= 12 + pad && Math.abs(y) <= 2 + pad;
  assert.equal(isCableSpanClearOfBuildings(a, b, blocker), false);
  assert.equal(isCableSpanClearOfBuildings({ x: 0, y: 10 }, { x: 20, y: 10 }, blocker), true);
});

test('computeStormDrainPlacements skips driveways, crosswalks, and enforces spacing', () => {
  const blocks = [
    { x: 0, y: 0, zBase: 1, yaw: 0, ox: 0, oy: 1, length: 0.94, isDriveway: false },
    { x: 2, y: 0, zBase: 1, yaw: 0, ox: 0, oy: 1, length: 0.94, isDriveway: false },
    { x: 40, y: 0, zBase: 1, yaw: 0, ox: 0, oy: 1, length: 0.94, isDriveway: true },
    { x: 60, y: 0, zBase: 1, yaw: 0, ox: 0, oy: 1, length: 0.94, isDriveway: false },
  ];
  // Fill enough blocks so deterministic hash admits candidates
  const many = [];
  for (let i = 0; i < 80; i++) {
    many.push({ x: i * 1.5, y: 0, zBase: 1, yaw: 0, ox: 0, oy: 1, length: 0.94, isDriveway: i === 25 });
  }
  const drains = computeStormDrainPlacements(many, [[30, 0]], { minSpacingM: 25, crossingClearM: 6 });
  assert.ok(drains.length >= 2);
  for (const d of drains) {
    assert.ok(Math.hypot(d.x - 30, d.y) >= 5.5, 'must stay clear of crosswalk');
  }
  for (let i = 0; i < drains.length; i++) {
    for (let j = i + 1; j < drains.length; j++) {
      assert.ok(Math.hypot(drains[i].x - drains[j].x, drains[i].y - drains[j].y) >= 24.5);
    }
  }
  assert.equal(computeStormDrainPlacements(blocks, [[0, 0]], { crossingClearM: 10 }).every((d) => d.x > 10), true);
});

test('computeManholePlacements places manholes along urban roads skipping BR', () => {
  const roads = [
    { isBR: true, hw: 'primary', halfAsph: 5, filteredPts: [[0, 0], [200, 0]] },
    { isBR: false, hw: 'residential', halfAsph: 3, filteredPts: [[0, 20], [160, 20]] },
  ];
  const mhs = computeManholePlacements(roads, { minSpacingM: 40 });
  assert.ok(mhs.length >= 2);
  assert.ok(mhs.every((m) => Math.abs(m.y - 20) <= 1.2));
});

test('computeCornerRampPlacements selects opposite flanking curb blocks', () => {
  const curbs = [
    { x: 0, y: -3, zBase: 1, yaw: 0, ox: 0, oy: -1, isDriveway: false },
    { x: 0.5, y: -3, zBase: 1, yaw: 0, ox: 0, oy: -1, isDriveway: false },
    { x: 0, y: 3, zBase: 1, yaw: 0, ox: 0, oy: 1, isDriveway: false },
  ];
  const ramps = computeCornerRampPlacements([[0, 0]], curbs, { maxDistM: 6, minSepM: 3.5 });
  assert.equal(ramps.length, 2);
  assert.ok(Math.hypot(ramps[0].x - ramps[1].x, ramps[0].y - ramps[1].y) >= 3.5);
});

test('computeStreetSignPlacements finds named intersection and deduplicates', () => {
  const roads = [
    { isBR: false, hw: 'residential', halfAsph: 3, streetName: 'Rua Periquito', filteredPts: [[0, 0], [50, 0]] },
    { isBR: false, hw: 'residential', halfAsph: 3, streetName: 'Rua Tucano', filteredPts: [[0, -20], [0, 30]] },
  ];
  const signs = computeStreetSignPlacements(roads, { minSpacingM: 30, hitDistM: 5 });
  assert.equal(signs.length, 1);
  assert.equal(signs[0].primaryName, 'Rua Periquito');
  assert.equal(signs[0].crossName, 'Rua Tucano');
});

test('computeTrashBinPlacements avoids buildings and honors spacing', () => {
  const poles = [
    { x: 0, y: 0, z: 1, nx: 0, ny: 1 },
    { x: 10, y: 0, z: 1, nx: 0, ny: 1 },
    { x: 45, y: 0, z: 1, nx: 0, ny: 1 },
  ];
  const bins = computeTrashBinPlacements(poles, [[1, 1]], (x, y) => Math.hypot(x - 0.0, y - 0.6) < 0.2, { minSpacingM: 30 });
  assert.ok(bins.length >= 1);
  assert.ok(bins.every((b) => Math.hypot(b.x, b.y - 0.6) >= 0.2));
});
