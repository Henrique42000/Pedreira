import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGeoportalPole,
  computeRigidPoleAssembly,
  distToNearestSegment,
  summarizePoleClassification,
} from './pole_classifier.js';

const sampleRoads = [
  { ax: -200, ay: 180, bx: -200, by: 240, nome: 'Rua Teste' },
];

test('distToNearestSegment points from pole straight toward road centerline', () => {
  const r = distToNearestSegment(-196, 200, sampleRoads);
  assert.ok(Math.abs(r.dist - 4) < 1e-6);
  assert.ok(Math.abs(r.toRoadX - -1) < 1e-6);
  assert.ok(Math.abs(r.toRoadY - 0) < 1e-6);
});

test('priority corridor photo overrides deduplicate GE_POSTE 7230 and 7242', () => {
  const p7230 = classifyGeoportalPole({ objectId: 7230, x: -220.6, y: 196.3 }, { roadSegs: sampleRoads });
  assert.equal(p7230.kind, 'duplicado_foto');
  assert.equal(p7230.reason, 'foto_duplicado');

  const p7242 = classifyGeoportalPole({ objectId: 7242, x: -180.1, y: 206.7 }, { roadSegs: sampleRoads });
  assert.equal(p7242.kind, 'duplicado_foto');
  assert.equal(p7242.reason, 'foto_duplicado');
});

test('separates street utility pole vs house meter pillar vs suppressed court/far post', () => {
  // Normal curb pole 3.5m from road, 4.5m from building
  const curbPole = classifyGeoportalPole(
    { objectId: 9001, x: -196.5, y: 200 },
    { roadSegs: sampleRoads, bldgDistFn: () => 4.5 }
  );
  assert.equal(curbPole.kind, 'poste_rua');
  assert.equal(curbPole.reason, 'borda_calcada');
  assert.ok(Math.abs(curbPole.armDirX - -1) < 1e-6);

  // Wall-mounted meter pillar 0.6m from building
  const padrao = classifyGeoportalPole(
    { objectId: 9002, x: -195.5, y: 200 },
    { roadSegs: sampleRoads, bldgDistFn: () => 0.6 }
  );
  assert.equal(padrao.kind, 'padrao_entrada');
  assert.equal(padrao.reason, 'fachada_ou_muro');

  // Sports court floodlight pillar
  const courtPillar = classifyGeoportalPole(
    { objectId: 9003, x: -196.5, y: 200 },
    { roadSegs: sampleRoads, isSportsCourtFn: () => true }
  );
  assert.equal(courtPillar.kind, 'pilar_suprimido');
  assert.equal(courtPillar.reason, 'quadra_ou_campo');

  // Interior backyard post far from any road (>12.5m)
  const farPost = classifyGeoportalPole(
    { objectId: 9004, x: -180, y: 200 },
    { roadSegs: sampleRoads, bldgDistFn: () => 5.0 }
  );
  assert.equal(farPost.kind, 'pilar_suprimido');
  assert.equal(farPost.reason, 'longe_da_via');
});

test('deduplicates generic pole inside 6m of any photo-verified manual pole', () => {
  const dup = classifyGeoportalPole(
    { objectId: 9999, x: -180.5, y: 210.2 }, // ~1.1m from mg462_esq_pardal
    { roadSegs: sampleRoads }
  );
  assert.equal(dup.kind, 'duplicado_foto');
});

test('computeRigidPoleAssembly attaches lamp directly to tip of arm with zero gap', () => {
  const yaw = Math.PI / 3;
  const asm = computeRigidPoleAssembly(10, 20, 5, yaw, {
    shaftHeight: 8.0,
    armLength: 1.5,
    armHeight: 7.45,
    lampLen: 0.5,
  });

  // Shaft bottom flush at baseZ = 5
  assert.ok(Math.abs(asm.shaft.z - asm.shaft.height * 0.5 - 5) < 1e-6);

  // Lamp Z matches arm Z exactly (zero vertical floating!)
  assert.equal(asm.lamp.z, asm.arm.z);
  assert.equal(asm.lamp.yaw, asm.arm.yaw);

  // Lamp rear edge overlaps arm tip along (cos(yaw), sin(yaw))
  const armTipDist = asm.arm.length;
  const lampCenterDist = Math.hypot(asm.lamp.x - 10, asm.lamp.y - 20);
  const lampRearEdge = lampCenterDist - asm.lamp.length * 0.5;
  assert.ok(lampRearEdge < armTipDist, 'lamp must overlap arm tip');
  assert.ok(lampCenterDist > armTipDist * 0.5, 'lamp must sit near far end of arm');

  // Same direction vector
  const dirDot =
    ((asm.lamp.x - 10) / lampCenterDist) * Math.cos(yaw) +
    ((asm.lamp.y - 20) / lampCenterDist) * Math.sin(yaw);
  assert.ok(Math.abs(dirDot - 1) < 1e-6);
});

test('summarizePoleClassification counts all categories accurately', () => {
  const s = summarizePoleClassification([
    { kind: 'poste_rua', moved: true },
    { kind: 'poste_rua', moved: false },
    { kind: 'padrao_entrada', moved: false },
    { kind: 'pilar_suprimido', moved: false },
    { kind: 'duplicado_foto', moved: false },
  ]);
  assert.deepEqual(s, {
    total: 5,
    posteRua: 2,
    padraoEntrada: 1,
    pilarSuprimido: 1,
    duplicadoFoto: 1,
    movidos: 1,
  });
});
