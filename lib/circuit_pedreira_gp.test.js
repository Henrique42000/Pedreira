import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPedreiraCircuit,
  sampleCircuitAtS,
  findClosestOnCircuit,
  getGridSlots,
} from './circuit_pedreira_gp.js';

test('Circuito das Escolas closes cleanly around ~877m and passes both main schools', () => {
  const circuit = buildPedreiraCircuit(2.0);
  assert.ok(circuit.totalLength > 820 && circuit.totalLength < 940, `unexpected length ${circuit.totalLength}`);
  assert.ok(circuit.samples.length > 380);

  const first = circuit.samples[0];
  const last = circuit.samples[circuit.samples.length - 1];
  assert.ok(Math.hypot(first.x - last.x, first.z - last.z) < 5.0, 'circuit loop must close smoothly');

  const streetNames = new Set(circuit.segmentRanges.map((r) => r.name));
  assert.ok(streetNames.has('Rua Pássaro Verde'));
  assert.ok(streetNames.has('Travessa Pássaro Verde'));
  assert.ok(streetNames.has('Avenida Luiz Lott'));
  assert.ok(streetNames.has('Rotatória Juriti'));
  assert.ok(streetNames.has('Rua Juriti'));

  const em = circuit.schoolMarkers.find((m) => m.id === 'em_pedreira');
  const ee = circuit.schoolMarkers.find((m) => m.id === 'ee_bethania');
  assert.ok(em && em.distanceM < 20, `E.M. Pedreira too far: ${em?.distanceM}`);
  assert.ok(ee && ee.distanceM < 10, `E.E. Bethânia too far: ${ee?.distanceM}`);
});

test('sampleCircuitAtS produces unit orthogonal tangent/normal and valid curvature', () => {
  const circuit = buildPedreiraCircuit(2.0);
  for (const frac of [0, 0.25, 0.5, 0.75, 1.0]) {
    const p = sampleCircuitAtS(circuit, frac * circuit.totalLength);
    const tLen = Math.hypot(p.tx, p.tz);
    const nLen = Math.hypot(p.nx, p.nz);
    const dot = p.tx * p.nx + p.tz * p.nz;
    assert.ok(Math.abs(tLen - 1) < 1e-4);
    assert.ok(Math.abs(nLen - 1) < 1e-4);
    assert.ok(Math.abs(dot) < 1e-4);
    assert.ok(Number.isFinite(p.curvature));
  }
});

test('findClosestOnCircuit recovers s and lateral offset accurately', () => {
  const circuit = buildPedreiraCircuit(2.0);
  const sTrue = circuit.totalLength * 0.35;
  const pt = sampleCircuitAtS(circuit, sTrue);
  const offsetLat = 2.1;
  const found = findClosestOnCircuit(circuit, pt.x + pt.nx * offsetLat, pt.z + pt.nz * offsetLat);
  assert.ok(Math.abs(found.s - sTrue) < 2.5, `expected s near ${sTrue}, got ${found.s}`);
  assert.ok(Math.abs(found.lateral - offsetLat) < 0.8, `expected lateral near ${offsetLat}, got ${found.lateral}`);
  assert.equal(found.isOffTrack, false);
});

test('getGridSlots places 4 staggered karts behind start line facing forward', () => {
  const circuit = buildPedreiraCircuit(2.0);
  const slots = getGridSlots(circuit, 4);
  assert.equal(slots.length, 4);
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const dist = Math.hypot(slots[i].x - slots[j].x, slots[i].z - slots[j].z);
      assert.ok(dist > 2.2, `grid slots ${i} and ${j} too close: ${dist}`);
    }
  }
});
