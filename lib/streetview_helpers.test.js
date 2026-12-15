import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBearingDeg,
  wrapYawDeg,
  formatSvDate,
  parsePhotometaRoot,
  buildHistoryItems,
} from './streetview_helpers.js';

test('wrapYawDeg wraps compass deltas to [-180, 180)', () => {
  assert.equal(wrapYawDeg(10, 350), 20);
  assert.equal(wrapYawDeg(350, 10), -20);
  assert.equal(wrapYawDeg(73.4, 73.4), 0);
  assert.equal(Math.round(wrapYawDeg(23.7, 73.4) * 10), -497);
});

test('computeBearingDeg computes cardinal bearings accurately', () => {
  const north = computeBearingDeg(-19.593, -43.195, -19.592, -43.195);
  assert.ok(north < 0.5 || north > 359.5);
  const east = computeBearingDeg(-19.593, -43.196, -19.593, -43.195);
  assert.ok(Math.abs(east - 90) < 0.5);
});

test('formatSvDate and parsePhotometaRoot extract current + historical captures', () => {
  assert.equal(formatSvDate([2025, 8]), '2025-08');
  assert.equal(formatSvDate([2012, 1]), '2012-01');

  const fakeRoot = [
    [1],
    [2, 'PANO_NEW'],
    null,
    [null, null, [['39 Tv. Pardal', 'pt']]],
    null,
    [
      [
        null,
        [[null, null, -19.592599, -43.195772], null, [73.4]],
        null,
        [
          [
            [[2, 'PANO_NEW'], null, [[null, null, -19.592599, -43.195772], null, [73.4]]],
            [[2, 'PANO_OLD'], null, [[null, null, -19.592596, -43.195759], null, [74.3]]],
          ],
        ],
        null,
        null,
        null,
        null,
        [[1, [2012, 1]]],
      ],
    ],
    [null, null, null, null, null, null, null, [2025, 8]],
  ];

  const meta = parsePhotometaRoot(fakeRoot);
  assert.equal(meta.panoId, 'PANO_NEW');
  assert.equal(meta.date, '2025-08');
  assert.equal(meta.hist.length, 1);
  assert.equal(meta.hist[0].panoId, 'PANO_OLD');
  assert.equal(meta.hist[0].date, '2012-01');

  const items = buildHistoryItems(meta, [], -19.592506, -43.195729, 60);
  assert.equal(items.length, 2);
  assert.equal(items[0].year, '2025');
  assert.equal(items[1].year, '2012');
  assert.ok(items[1].previewUrl.includes('pano=PANO_OLD'));
});
