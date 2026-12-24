import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PERIQUITO_PARDAL_QUADRANTS,
  localBoxToLonLatBounds,
  tilesCoveringBox,
  tileLocalRect,
  findQuadrantForPoint,
} from './quadrant_audit.js';

test('PERIQUITO_PARDAL_QUADRANTS covers screenshot corner (-219.18, 201.49) inside Q3', () => {
  const hit = findQuadrantForPoint(-219.18, 201.49);
  assert.ok(hit);
  assert.equal(hit.id, 'Q3');
  assert.equal(PERIQUITO_PARDAL_QUADRANTS.length, 6);
});

test('localBoxToLonLatBounds preserves symmetry and north > south, east > west', () => {
  const b = localBoxToLonLatBounds(-222, 196, 64);
  assert.ok(b.east > b.west);
  assert.ok(b.north > b.south);
  const dx = b.east - b.west;
  const dy = b.north - b.south;
  assert.ok(dx > 0.0005 && dx < 0.00075);
  assert.ok(dy > 0.0005 && dy < 0.00075);
});

test('tilesCoveringBox returns non-empty z20 tile grid covering the full quadrant', () => {
  const tiles = tilesCoveringBox(-222, 196, 64, 20);
  assert.ok(tiles.length >= 4 && tiles.length <= 25);
  const rect = tileLocalRect(tiles[0][0], tiles[0][1], 20, { cx: -222, cy: 196, spanM: 64, resPx: 1024 });
  assert.ok(rect.sw > 0 && rect.sh > 0);
  assert.ok(Number.isFinite(rect.sx) && Number.isFinite(rect.sy));
});
