import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPedreiraCircuit, sampleCircuitAtS } from './circuit_pedreira_gp.js';
import {
  createKartPhysicsState,
  stepKartPhysics,
  computeAiInput,
  createRaceEngine,
  startRace,
  updateRacerProgress,
  getRaceStandings,
  saveRaceRecord,
  loadRaceRecords,
  formatRaceTime,
  applySteeringCurve,
  resolveTrackCorridorSlide,
  KART_DEFAULTS,
} from './kart_race_physics.js';

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test('kart accelerates, steers, drifts to charge turbo, and triggers mini-boost on release', () => {
  const s = createKartPhysicsState(0, 0, 0);
  // Accelerate straight up to drift speed
  for (let i = 0; i < 60; i++) {
    stepKartPhysics(s, { forward: true, steer: 0 }, 0.03, { onAsphalt: true });
  }
  assert.ok(s.speed > 12, `expected speed > 12, got ${s.speed}`);
  const energyBefore = s.turboEnergy;

  // Drift around a corner for ~0.75s
  for (let i = 0; i < 25; i++) {
    stepKartPhysics(s, { forward: true, steer: 1, drift: true }, 0.03, { onAsphalt: true });
  }
  assert.equal(s.driftActive, true);
  assert.ok(s.turboEnergy > energyBefore, 'drifting must charge turbo energy');
  assert.ok(Math.abs(s.slipAngle) > 0.15, 'drifting must produce rear slip angle');

  // Release drift -> triggers mini-boost
  stepKartPhysics(s, { forward: true, steer: 0, drift: false }, 0.03, { onAsphalt: true });
  assert.equal(s.driftActive, false);
  assert.equal(s.justReleasedMiniBoost, true);
  assert.ok(s.miniBoostTimer > 0.4);
});

test('turbo consumes energy and pushes speed beyond normal cap', () => {
  const s = createKartPhysicsState(0, 0, 0);
  s.speed = 23.0;
  s.turboEnergy = 80;
  for (let i = 0; i < 40; i++) {
    stepKartPhysics(s, { forward: true, turbo: true }, 0.03, { onAsphalt: true });
  }
  assert.ok(s.speed > 25.5, `expected turbo speed > 25.5, got ${s.speed}`);
  assert.ok(s.turboEnergy < 80, 'turbo must consume energy');
});

test('race engine prevents shortcut lap counting and advances properly across checkpoints', () => {
  const circuit = buildPedreiraCircuit(2.0);
  const L = circuit.totalLength;
  const eng = createRaceEngine(circuit, ['player', 'ai1'], 3);
  startRace(eng);
  eng.phase = 'racing';

  // Try crossing start line without hitting checkpoints
  eng.raceTime = 10;
  updateRacerProgress(eng, 'player', L - 2, 0, 0);
  const cheat = updateRacerProgress(eng, 'player', 5, 0, 0);
  assert.equal(cheat.lapCompleted, false);
  assert.equal(eng.racers.get('player').lap, 1);

  // Now complete 1 full valid lap
  for (const frac of [0.1, 0.25, 0.4, 0.52, 0.68, 0.78, 0.92]) {
    eng.raceTime += 3;
    updateRacerProgress(eng, 'player', frac * L, 0, 0);
  }
  eng.raceTime += 3;
  const valid = updateRacerProgress(eng, 'player', 4, 0, 0);
  assert.equal(valid.lapCompleted, true);
  assert.equal(eng.racers.get('player').lap, 2);

  // Standings put player ahead of stationary ai1
  const standings = getRaceStandings(eng);
  assert.equal(standings[0].id, 'player');
});

test('AI input steers toward the spline lookahead and modulates speed in corners', () => {
  const circuit = buildPedreiraCircuit(2.0);
  const pt = sampleCircuitAtS(circuit, 100);
  const ai = {
    circuitS: 100,
    laneOffset: 0,
    skill: 0.95,
    state: createKartPhysicsState(pt.x, pt.z, pt.heading + 0.35),
  };
  ai.state.speed = 14;
  const input = computeAiInput(ai, circuit, 100, 100);
  assert.ok(input.steer < 0, 'AI must steer right when pointing too far left');
});

test('record persistence saves only improved best times and formats mm:ss.cc cleanly', () => {
  const store = makeMemoryStorage();
  const r1 = saveRaceRecord({ bestLap: 31.42, bestTotal: 96.8 }, store);
  assert.equal(r1.newBestLap, true);
  assert.equal(r1.newBestTotal, true);

  const r2 = saveRaceRecord({ bestLap: 35.0, bestTotal: 99.0 }, store);
  assert.equal(r2.newBestLap, false);
  assert.equal(r2.newBestTotal, false);
  assert.equal(loadRaceRecords(store).bestLap, 31.42);
  assert.equal(formatRaceTime(96.805), '01:36.80');
});

test('applySteeringCurve is progressive, symmetric, and clamps to [-1, 1]', () => {
  assert.equal(applySteeringCurve(0), 0);
  assert.equal(applySteeringCurve(1), 1);
  assert.equal(applySteeringCurve(-1), -1);
  assert.ok(Math.abs(applySteeringCurve(0.5)) < 0.5, 'half-lock should feel softer than linear');
  assert.ok(Math.abs(applySteeringCurve(0.5) + applySteeringCurve(-0.5)) < 1e-6);
});

test('high-speed steering caps yaw rate and returns toward center smoothly', () => {
  const s = createKartPhysicsState(0, 0, 0);
  s.speed = KART_DEFAULTS.maxSpeedTurbo;
  const h0 = s.heading;
  stepKartPhysics(s, { forward: true, steer: 1 }, 0.05, { onAsphalt: true });
  const yawDelta = Math.abs(s.heading - h0) / 0.05;
  assert.ok(yawDelta <= KART_DEFAULTS.maxYawRateHigh + 0.05, `yaw rate ${yawDelta} exceeded high-speed cap`);

  // Build up steer, then release -> should damp back faster toward center
  for (let i = 0; i < 12; i++) {
    stepKartPhysics(s, { forward: true, steer: 1 }, 0.03, { onAsphalt: true });
  }
  const peakSteer = Math.abs(s.steering);
  for (let i = 0; i < 8; i++) {
    stepKartPhysics(s, { forward: true, steer: 0 }, 0.03, { onAsphalt: true });
  }
  assert.ok(Math.abs(s.steering) < peakSteer * 0.25, 'steering must smoothly return toward center');
});

test('resolveTrackCorridorSlide prevents snagging and retains >=90% tangential speed', () => {
  const circuit = buildPedreiraCircuit(2.0);
  const pt = sampleCircuitAtS(circuit, 40);
  const lat = 4.9; // outside corridor (3.45 + 0.58 = 4.03)
  const s = createKartPhysicsState(pt.x + pt.nx * lat, pt.z + pt.nz * lat, pt.heading - 0.25);
  s.speed = 20.0;
  const nearest = {
    lateral: lat,
    sample: pt,
  };
  const res = resolveTrackCorridorSlide(s, nearest, 0.58);
  assert.equal(res.hit, true);
  assert.equal(s.wallSliding, true);
  assert.ok(s.speed >= 18.0, `expected >=90% speed retained, got ${s.speed}`);
  const finalLat = (s.x - pt.x) * pt.nx + (s.z - pt.z) * pt.nz;
  assert.ok(Math.abs(finalLat - 4.03) < 0.05, `expected clamped to 4.03m, got ${finalLat}`);
});

