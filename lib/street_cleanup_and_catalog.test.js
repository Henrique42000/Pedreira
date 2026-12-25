import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPointInProtectedRefZone,
  sanitizePolePosition,
  filterNonRoadWallSegments,
  generateCurbBlocksFromRun,
  normalizeStreetName,
  groupCatalogByStreet,
} from './street_cleanup_and_catalog.js';

test('isPointInProtectedRefZone protects Travessa Pardal #39 footprint and margin', () => {
  assert.equal(isPointInProtectedRefZone(-205.0, 194.5, 1.0), true);
  assert.equal(isPointInProtectedRefZone(-210.0, 196.0, 1.0), true);
  assert.equal(isPointInProtectedRefZone(-170.0, 210.0, 1.0), false);
  assert.equal(isPointInProtectedRefZone(-205.0, 215.0, 1.0), false);
});

test('sanitizePolePosition keeps off-road poles and snaps on-road poles onto curb edge', () => {
  const isOnRoad = (x, y) => Math.abs(y) < 3.5; // horizontal road 7m wide
  const kept = sanitizePolePosition(10, 5.2, isOnRoad);
  assert.ok(kept);
  assert.equal(kept.moved, false);
  assert.equal(kept.x, 10);
  assert.equal(kept.y, 5.2);

  const snapped = sanitizePolePosition(10, 1.2, isOnRoad, { maxSnapM: 5.0 });
  assert.ok(snapped);
  assert.equal(snapped.moved, true);
  assert.equal(isOnRoad(snapped.x, snapped.y), false);
  assert.ok(snapped.distMoved <= 5.5);

  const droppedWide = sanitizePolePosition(0, 0, () => true, { maxSnapM: 4.5 });
  assert.equal(droppedWide, null);

  const droppedProtected = sanitizePolePosition(-205, 195, () => false, {
    isProtectedFn: (x, y) => isPointInProtectedRefZone(x, y, 1.5),
  });
  assert.equal(droppedProtected, null);
});

test('filterNonRoadWallSegments splits walls cleanly around roads and protected lots', () => {
  const isOnRoad = (x) => x > 4 && x < 10;
  const pts = [
    [0, 0],
    [3, 0],
    [7, 0],
    [12, 0],
    [15, 0],
  ];
  const runs = filterNonRoadWallSegments(pts, isOnRoad);
  assert.equal(runs.length, 2);
  assert.deepEqual(runs[0], [
    [0, 0],
    [3, 0],
  ]);
  assert.deepEqual(runs[1], [
    [12, 0],
    [15, 0],
  ]);
});

test('generateCurbBlocksFromRun emits discrete ~0.94m blocks with expansion gaps and hill pitch', () => {
  const stations = [
    { x: 0, y: 0, ox: 0, oy: -1, zRoad: 10 },
    { x: 5, y: 0, ox: 0, oy: -1, zRoad: 11 }, // 20% uphill slope
    { x: 10, y: 0, ox: 0, oy: -1, zRoad: 12 },
  ];
  const blocks = generateCurbBlocksFromRun(stations, {
    blockLengthM: 0.94,
    gapM: 0.06,
    curbHeightAt: (x) => (x >= 4 && x <= 6 ? 0.048 : 0.145),
  });
  assert.ok(blocks.length >= 9 && blocks.length <= 10);
  // Check expansion gap between first two blocks
  const gapCenter = Math.hypot(blocks[1].x - blocks[0].x, blocks[1].y - blocks[0].y);
  assert.ok(gapCenter > 0.98 && gapCenter < 1.02);
  // Check driveway drop in the middle
  const midBlock = blocks.find((b) => b.x >= 4.2 && b.x <= 5.8);
  assert.ok(midBlock);
  assert.equal(midBlock.isDriveway, true);
  assert.ok(Math.abs(midBlock.height - 0.048) < 1e-4);
  // Check uphill slope tilt is non-zero
  assert.ok(Math.abs(blocks[0].slopeTilt) > 0.15);
});

test('normalizeStreetName and groupCatalogByStreet normalize and sort official numbers naturally', () => {
  assert.equal(normalizeStreetName('R.', 'SABIA'), 'Rua Sabia');
  assert.equal(normalizeStreetName('TV.', 'PARDAL'), 'Travessa Pardal');
  assert.equal(normalizeStreetName('', 'RUA SEM DENOMINAÇÃO'), 'Sem Denominação Oficial');
  assert.equal(normalizeStreetName('RUA', 'RUA PARDAL'), 'Rua Pardal');

  const grouped = groupCatalogByStreet([
    { id: 'c', rua: 'Rua Pardal', numeroOficial: '108', temCalcadaReal: true, temMeioFioReal: true },
    { id: 'a', rua: 'Travessa Pardal', numeroOficial: '39', temCalcadaReal: true, temMeioFioReal: true },
    { id: 'b', rua: 'Rua Pardal', numeroOficial: '12', temCalcadaReal: false, temMeioFioReal: false },
    { id: 'd', rua: 'Rua Pardal', numeroOficial: 'S/N', temCalcadaReal: null, temMeioFioReal: null },
  ]);
  assert.equal(grouped[0].rua, 'Travessa Pardal');
  assert.equal(grouped[1].rua, 'Rua Pardal');
  assert.deepEqual(
    grouped[1].items.map((i) => i.numeroOficial),
    ['12', '108', 'S/N'],
  );
  assert.equal(grouped[1].withOfficialNumber, 2);
});

test('groupCatalogByStreet consolidates duplicate street names and same-number sub-polygons', () => {
  assert.equal(normalizeStreetName('', 'PERIQUITO'), 'Rua Periquito');
  assert.equal(normalizeStreetName('RUA', 'DAS GAIVOTA'), 'Rua das Gaivotas');
  assert.equal(normalizeStreetName('', 'MG - 462'), 'Rodovia MG-462');

  const grouped = groupCatalogByStreet([
    { id: 'p1', rua: 'PERIQUITO', numeroOficial: '586', areaM2: 40 },
    { id: 'p2', rua: 'Rua Periquito', numeroOficial: '586', areaM2: 95 },
    { id: 'p3', rua: 'Rua Periquito', numeroOficial: '173', areaM2: 80 },
    { id: 'p4', rua: 'Rua Periquito', numeroOficial: '173', areaM2: 25 },
  ]);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].key, 'RUA PERIQUITO');
  assert.equal(grouped[0].totalSubPolygons, 4);
  assert.equal(grouped[0].total, 2);
  const h586 = grouped[0].items.find((i) => i.numeroOficial === '586');
  assert.equal(h586.id, 'p2');
  assert.equal(h586.anexosCount, 1);
});
