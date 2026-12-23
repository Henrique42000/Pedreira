import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRACA_JB_CENTER_LOCAL,
  PRACA_JB_ISLAND_CLEAR_RADIUS,
  isPracaJoaoDeBarroFeature,
  isInsidePracaJoaoDeBarro,
  sanitizePracaRing,
  ensureCCWRing,
  buildPracaJoaoDeBarroPlan,
} from './praca_joao_de_barro.js';

const SAMPLE_RING = [
  [-360.56, -77.26],
  [-363.17, -78.34],
  [-366.44, -78.04],
  [-369.1, -73.19],
  [-366.44, -69.3],
  [-362.63, -68.62],
  [-358.14, -72.63],
  [-358.58, -75.23],
  [-360.56, -77.26],
];

test('isPracaJoaoDeBarroFeature identifies official OBJECTID 17 and name variants', () => {
  assert.equal(isPracaJoaoDeBarroFeature('edgv_1000_praca_poligono.17', {}), true);
  assert.equal(isPracaJoaoDeBarroFeature('other.1', { OBJECTID: 17 }), true);
  assert.equal(isPracaJoaoDeBarroFeature('other.2', { Nome: 'PRAÇA JOÃO DE BARRO' }), true);
  assert.equal(isPracaJoaoDeBarroFeature('edgv_1000_praca_poligono.64', { Nome: 'PRAÇA LUIZ LOTT' }), false);
});

test('isInsidePracaJoaoDeBarro bounds the roundabout island accurately', () => {
  assert.equal(isInsidePracaJoaoDeBarro(PRACA_JB_CENTER_LOCAL.x, PRACA_JB_CENTER_LOCAL.y), true);
  assert.equal(
    isInsidePracaJoaoDeBarro(PRACA_JB_CENTER_LOCAL.x + PRACA_JB_ISLAND_CLEAR_RADIUS - 0.5, PRACA_JB_CENTER_LOCAL.y),
    true,
  );
  assert.equal(
    isInsidePracaJoaoDeBarro(PRACA_JB_CENTER_LOCAL.x + 25, PRACA_JB_CENTER_LOCAL.y),
    false,
  );
});

test('sanitizePracaRing and ensureCCWRing produce clean CCW contour', () => {
  const clean = ensureCCWRing(sanitizePracaRing(SAMPLE_RING));
  assert.equal(clean.length, 8);
  let area2 = 0;
  for (let i = 0; i < clean.length; i++) {
    const a = clean[i];
    const b = clean[(i + 1) % clean.length];
    area2 += a[0] * b[1] - b[0] * a[1];
  }
  assert.ok(area2 > 0, 'Expected positive signed area (CCW)');
});

test('buildPracaJoaoDeBarroPlan places bus shelter facing BR-120 and furniture inside island', () => {
  const plan = buildPracaJoaoDeBarroPlan(SAMPLE_RING);
  assert.ok(plan.ring.length >= 6);
  assert.equal(plan.tables.length, 2);
  assert.equal(plan.benches.length, 2);
  assert.equal(plan.planterArcs.length, 3);
  const dShelter = Math.hypot(plan.shelter.x - plan.center.x, plan.shelter.y - plan.center.y);
  assert.ok(dShelter > 2.2 && dShelter < 4.5, `Shelter distance ${dShelter} should sit on south plaza edge`);
  assert.ok(plan.shelter.y < plan.center.y, 'Shelter must sit on the south (BR-120) side');
  assert.ok(plan.busSign.x < plan.shelter.x, 'Bus stop sign sits near west corner facing approaching BR traffic');
});
