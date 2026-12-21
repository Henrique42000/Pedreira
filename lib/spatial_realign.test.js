import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSpatialPolyIndex,
  alignRoadToViario,
  findViarioCenterShift,
  countRoadBuildingHits,
  formatArruamentoLayer,
  buildRoadJunctionLockFn,
} from './spatial_realign.js';

test('findViarioCenterShift locates center of nearest road cross-section', () => {
  // Vertical 4m-wide road centered at x = 2..6
  const viario = buildSpatialPolyIndex([
    [[2, 0], [6, 0], [6, 40], [2, 40], [2, 0]],
  ]);
  const res = findViarioCenterShift(1.0, 20, 1, 0, viario);
  assert.ok(res);
  assert.ok(Math.abs(res.shift - 3.0) <= 0.3, `expected ~3.0 got ${res.shift}`);
  assert.ok(res.spanWidth >= 3.5 && res.spanWidth <= 4.5);
});

test('alignRoadToViario pulls shifted interior vertices out of building and preserves endpoints', () => {
  const viario = buildSpatialPolyIndex([
    [[2, 0], [6, 0], [6, 60], [2, 60], [2, 0]],
  ]);
  const bldg = buildSpatialPolyIndex([
    [[-3, 15], [1.5, 15], [1.5, 45], [-3, 45], [-3, 15]],
  ]);
  const raw = [[4, 0], [0.5, 20], [0.5, 40], [4, 60]];
  const beforeHits = countRoadBuildingHits(raw, bldg, 2.0);
  const aligned = alignRoadToViario(raw, viario, bldg, { maxShift: 5.0 });
  const afterHits = countRoadBuildingHits(aligned, bldg, 2.0);

  assert.ok(beforeHits > 0);
  assert.equal(afterHits, 0);
  assert.deepEqual(aligned[0], [4, 0]);
  assert.deepEqual(aligned[aligned.length - 1], [4, 60]);
});

test('alignRoadToViario respects locked junction vertices', () => {
  const viario = buildSpatialPolyIndex([
    [[2, 0], [6, 0], [6, 40], [2, 40], [2, 0]],
  ]);
  const lockFn = buildRoadJunctionLockFn(
    [{ id: 2, pts: [[-5, 20], [0.5, 20]] }],
    1,
    0.85
  );
  const raw = [[4, 0], [0.5, 20], [4, 40]];
  const aligned = alignRoadToViario(raw, viario, [], { isLockedFn: lockFn, maxSegLen: 25 });
  const juncPt = aligned.find((p) => Math.abs(p[1] - 20) < 0.01);
  assert.ok(juncPt);
  assert.ok(Math.abs(juncPt[0] - 0.5) < 0.01);
});

test('formatArruamentoLayer maps official Geoportal codes to Portuguese labels', () => {
  assert.equal(formatArruamentoLayer('GE_VIA_PAVIMENTADA_COM_MEIO_FIO').pavimentado, true);
  assert.equal(formatArruamentoLayer('GE_VIA_PAVIMENTADA_COM_MEIO_FIO').meioFio, true);
  assert.equal(formatArruamentoLayer('GE_BECO').beco, true);
  assert.equal(formatArruamentoLayer('UNKNOWN'), null);
});
