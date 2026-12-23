import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPracaLuizLottFeature,
  isPracaPintassilgoFeature,
  fitPlazaPlane,
  pointInPolygon2D,
  buildPracaLuizLottPlan,
  buildPracaPintassilgoPlan,
} from './pedreira_landmarks.js';

const LOTT_RING = [
  [93.63, 107.66], [89.61, 100.52], [86.92, 95.3], [84.17, 89.98],
  [81.98, 85.24], [79.77, 83.67], [76.3, 83.84], [73.13, 85.26],
  [70.53, 88.43], [70.27, 92.29], [74.37, 112.83], [88.62, 113.88],
  [99.88, 114.45], [96.62, 110.95], [93.63, 107.66],
];

const PINT_RING = [
  [-431.53, -276.22], [-441.92, -291.04], [-446.38, -293.34], [-450.49, -290.04],
  [-453.65, -284.16], [-454.33, -276.94], [-451.83, -271.02], [-446.69, -266.55],
  [-441.0, -264.75], [-435.85, -266.29], [-426.83, -269.65], [-431.53, -276.22],
];

test('feature matchers identify Praça Luiz Lott and Praça Pintassilgo accurately', () => {
  assert.equal(isPracaLuizLottFeature('edgv_1000_praca_poligono.64', {}), true);
  assert.equal(isPracaLuizLottFeature('x', { Nome: 'PRAÇA LUIZ LOTT' }), true);
  assert.equal(isPracaLuizLottFeature('edgv_1000_praca_poligono.75', {}), false);
  assert.equal(isPracaPintassilgoFeature('edgv_1000_praca_poligono.75', {}), true);
  assert.equal(isPracaPintassilgoFeature('x', { Nome: 'PRAÇA' }), true);
  assert.equal(isPracaPintassilgoFeature('edgv_1000_praca_poligono.17', { Nome: 'PRAÇA JOÃO DE BARRO' }), false);
});

test('fitPlazaPlane keeps every boundary vertex above the street grade', () => {
  const elevFn = (x, y) => 800 + 0.05 * x + 0.04 * y;
  const plane = fitPlazaPlane(LOTT_RING, elevFn, { curbLift: 0.42 });
  for (const [x, y] of LOTT_RING) {
    assert.ok(plane.sample(x, y) - elevFn(x, y) >= 0.419, 'Plaza vertex must sit above street surface');
  }
});

test('buildPracaLuizLottPlan keeps shelter, gym, tables, and trees inside official polygon', () => {
  const plan = buildPracaLuizLottPlan(LOTT_RING);
  assert.equal(pointInPolygon2D(plan.shelter.x, plan.shelter.y, plan.ring), true);
  assert.equal(plan.gym.length, 4);
  for (const eq of plan.gym) {
    assert.equal(pointInPolygon2D(eq.x, eq.y, plan.ring), true, `Gym ${eq.kind} outside polygon`);
  }
  for (const tb of plan.tables) {
    assert.equal(pointInPolygon2D(tb.x, tb.y, plan.ring), true, 'Table outside polygon');
  }
  for (const tr of plan.trees) {
    assert.equal(pointInPolygon2D(tr.x, tr.y, plan.ring), true, 'Tree outside polygon');
  }
});

test('buildPracaPintassilgoPlan keeps gym strip, benches, and trees inside official polygon', () => {
  const plan = buildPracaPintassilgoPlan(PINT_RING);
  assert.equal(plan.gym.length, 4);
  for (const eq of plan.gym) {
    assert.equal(pointInPolygon2D(eq.x, eq.y, plan.ring), true, `Gym ${eq.kind} outside polygon`);
  }
  for (const bn of plan.benches) {
    assert.equal(pointInPolygon2D(bn.x, bn.y, plan.ring), true, 'Bench outside polygon');
  }
  for (const tr of plan.trees) {
    assert.equal(pointInPolygon2D(tr.x, tr.y, plan.ring), true, 'Tree outside polygon');
  }
});
