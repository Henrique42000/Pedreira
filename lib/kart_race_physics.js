// Balanced sim-cade kart physics (Mario Kart / Forza Horizon feel), continuous sliding track walls,
// AI driver steering, race progression & record logic.
// Zero DOM / Three.js dependencies so it runs identically in Node tests and browser.

import { sampleCircuitAtS } from './circuit_pedreira_gp.js';

export const KART_DEFAULTS = {
  maxSpeed: 24.0, // ~86 km/h normal race pace
  maxSpeedTurbo: 33.0, // ~119 km/h with boost
  maxSpeedOffroad: 18.0, // gentle shoulder scrub, never crawls
  maxReverse: 8.0,
  accel: 13.6,
  accelTurbo: 24.5,
  brake: 24.5,
  reverseAccel: 8.8,
  coastDrag: 1.75,
  offroadDrag: 2.15,
  wheelbase: 1.48,
  maxSteerLow: 0.44, // nimble low-speed turning (~25 deg)
  maxSteerHigh: 0.21, // calm high-speed stability (~12 deg)
  maxYawRateLow: 2.25, // rad/s cap in tight hairpins
  maxYawRateHigh: 1.18, // rad/s cap at top turbo speed
  driftMinSpeed: 7.5,
  driftChargeRate: 30.0,
  turboDrainRate: 35.0,
  turboPassiveRegen: 2.4,
  miniBoostDuration: 0.85,
  miniBoostStrength: 6.2,
  wheelRadius: 0.22,
};

export function createKartPhysicsState(x = 0, z = 0, heading = 0) {
  return {
    x,
    z,
    heading,
    speed: 0,
    steering: 0,
    slipAngle: 0,
    driftActive: false,
    driftDir: 0,
    driftTime: 0,
    turboEnergy: 55,
    turboActive: false,
    miniBoostTimer: 0,
    pitch: 0,
    roll: 0,
    suspBounce: 0,
    suspVel: 0,
    throttleOn: false,
    brakeOn: false,
    onAsphalt: true,
    onCurb: false,
    wallSliding: false,
    wallSlideSide: 0,
    wheelSpinAngle: 0,
    rpm: 0.16,
    gear: 1,
    prevGear: 1,
    justShifted: false,
    justReleasedMiniBoost: false,
  };
}

/**
 * Progressive non-linear steering curve (gentle near center, crisp at full lock).
 */
export function applySteeringCurve(rawSteer) {
  const clamped = Math.max(-1, Math.min(1, Number(rawSteer) || 0));
  return Math.sign(clamped) * Math.pow(Math.abs(clamped), 1.38);
}

/**
 * Smooth continuous sliding guardrail keeping any kart smoothly inside the circuit corridor.
 * Retains tangential forward speed (~94%) and gently deflects heading back toward the road curve
 * (plus a tiny inward margin) so NO kart ever snags, stops dead, or deadlocks on tight inside arcs.
 */
export function resolveTrackCorridorSlide(state, nearestInfo, wallMargin = 0.58) {
  const half = (nearestInfo.sample ? 3.45 : 3.45) + wallMargin; // corridor half-width
  const lat = nearestInfo.lateral;
  const absLat = Math.abs(lat);
  state.wallSliding = false;
  state.wallSlideSide = 0;

  if (absLat <= half) {
    return { hit: false, intensity: 0, side: 0 };
  }

  const side = lat >= 0 ? 1 : -1;
  const pt = nearestInfo.sample;
  const penetration = absLat - half;

  // Clamp inside barrier edge (with tiny inward nudge to prevent radial deadlock on sharp curves)
  const clampedLat = half - 0.04;
  state.x = pt.x + pt.nx * side * clampedLat;
  state.z = pt.z + pt.nz * side * clampedLat;

  // Project velocity onto tangent: keep high forward speed, scrub only angle into wall
  const fx = -Math.sin(state.heading);
  const fz = -Math.cos(state.heading);
  const intoWall = fx * (pt.nx * side) + fz * (pt.nz * side);
  const along = fx * pt.tx + fz * pt.tz;

  if (state.speed > 0.3) {
    // Gently turn heading away from wall back along the track tangent (zero pinball, zero snag)
    const escapeBias = side * 0.09; // steer slightly inward off the barrier
    const tangHeading = (along >= 0 ? pt.heading : pt.heading + Math.PI) + escapeBias;
    let dH = tangHeading - state.heading;
    while (dH > Math.PI) dH -= Math.PI * 2;
    while (dH < -Math.PI) dH += Math.PI * 2;
    const alignStrength = intoWall > 0 ? Math.min(0.58, 0.22 + intoWall * 0.48) : 0.14;
    state.heading += dH * alignStrength;

    // Keep 91-97% of forward speed so grazing barriers flows smoothly
    const keep = intoWall > 0 ? Math.max(0.90, 0.97 - intoWall * 0.08) : 0.99;
    state.speed *= keep;
    state.slipAngle *= 0.60;
    state.steering *= 0.72;
  }

  state.wallSliding = true;
  state.wallSlideSide = side;
  return { hit: true, intensity: Math.min(1, penetration / 0.6 + Math.max(0, intoWall)), side };
}

export function stepKartPhysics(state, input, dtRaw, surface = {}) {
  const dt = Math.min(Math.max(dtRaw, 0), 0.05);
  const cfg = KART_DEFAULTS;
  const onAsphalt = surface.onAsphalt !== false;
  const onCurb = Boolean(surface.onCurb);
  state.onAsphalt = onAsphalt;
  state.onCurb = onCurb;
  state.justReleasedMiniBoost = false;
  state.justShifted = false;

  const throttle = Boolean(input.forward);
  const brakeOrRev = Boolean(input.reverse);
  const steerCurved = applySteeringCurve(input.steer);
  const rawSteerAbs = Math.abs(Number(input.steer) || 0);
  const wantDrift = Boolean(input.drift);
  const wantTurbo = Boolean(input.turbo);

  state.throttleOn = throttle;
  state.brakeOn = brakeOrRev && state.speed > 0.6;

  // Drift engagement (with subtle hop!) & smooth mini-turbo release
  const speedAbs = Math.abs(state.speed);
  const canDrift = state.speed > cfg.driftMinSpeed;

  if (canDrift && wantDrift && (rawSteerAbs > 0.1 || state.driftActive)) {
    if (!state.driftActive) {
      state.driftActive = true;
      state.driftDir = (Number(input.steer) || 0) >= 0 ? 1 : -1;
      state.driftTime = 0;
      // Subtle arcade kart hop when initiating drift
      state.suspVel += 0.62;
    }
    state.driftTime += dt;
    const chargeMult = rawSteerAbs > 0.25 ? 1.18 : 0.78;
    state.turboEnergy = Math.min(100, state.turboEnergy + cfg.driftChargeRate * chargeMult * dt);
  } else {
    if (state.driftActive) {
      if (state.driftTime >= 0.42) {
        state.miniBoostTimer = Math.max(
          state.miniBoostTimer,
          cfg.miniBoostDuration * Math.min(1.35, 0.75 + state.driftTime / 1.1)
        );
        state.turboEnergy = Math.min(100, state.turboEnergy + 12);
        state.justReleasedMiniBoost = true;
      }
      state.driftActive = false;
      state.driftDir = 0;
      state.driftTime = 0;
    }
  }

  // Turbo boost logic
  if (state.miniBoostTimer > 0) {
    state.miniBoostTimer = Math.max(0, state.miniBoostTimer - dt);
  }
  const manualTurbo = wantTurbo && throttle && (state.turboEnergy > 2 || (state.turboActive && state.turboEnergy > 0.5));
  if (manualTurbo) {
    state.turboActive = true;
    state.turboEnergy = Math.max(0, state.turboEnergy - cfg.turboDrainRate * dt);
  } else {
    state.turboActive = false;
    state.turboEnergy = Math.min(100, state.turboEnergy + cfg.turboPassiveRegen * dt);
  }

  const boosting = state.turboActive || state.miniBoostTimer > 0;
  const maxFwd = boosting ? cfg.maxSpeedTurbo : onAsphalt ? cfg.maxSpeed : cfg.maxSpeedOffroad;

  // Longitudinal dynamics
  const prevSpeed = state.speed;
  if (throttle) {
    const accelVal = boosting ? cfg.accelTurbo : cfg.accel * (onAsphalt ? 1.0 : 0.78);
    const headRoom = Math.max(0.28, 1.0 - Math.max(0, state.speed) / (maxFwd * 1.16));
    state.speed += accelVal * headRoom * dt;
    if (state.miniBoostTimer > 0 && state.speed < maxFwd) {
      state.speed += cfg.miniBoostStrength * dt;
    }
  } else if (brakeOrRev) {
    if (state.speed > 0.25) state.speed -= cfg.brake * dt;
    else state.speed -= cfg.reverseAccel * dt;
  } else {
    const drag = onAsphalt ? cfg.coastDrag : cfg.offroadDrag;
    state.speed *= Math.exp(-drag * dt);
    if (Math.abs(state.speed) < 0.06) state.speed = 0;
  }

  // Very mild corner speed scrub in drift (preserves fun momentum)
  if (state.driftActive && !boosting) {
    state.speed *= Math.exp(-0.14 * dt);
  }
  if (!onAsphalt && !boosting && state.speed > cfg.maxSpeedOffroad) {
    state.speed += (cfg.maxSpeedOffroad - state.speed) * (1 - Math.exp(-2.8 * dt));
  }
  state.speed = Math.max(-cfg.maxReverse, Math.min(maxFwd, state.speed));

  // Balanced speed-sensitive steering + smooth return-to-center + yaw-rate cap
  const speedFrac = Math.min(1, speedAbs / cfg.maxSpeedTurbo);
  const maxSteer = cfg.maxSteerLow + (cfg.maxSteerHigh - cfg.maxSteerLow) * Math.pow(speedFrac, 0.72);
  const targetSteer = steerCurved * maxSteer * (state.driftActive ? 1.06 : 1.0);

  // Faster return-to-center damping than turn-in for calm straight-line recovery
  const returningCenter = Math.abs(targetSteer) < Math.abs(state.steering);
  const steerRate = returningCenter ? 11.8 : 7.0;
  state.steering += (targetSteer - state.steering) * (1 - Math.exp(-steerRate * dt));

  // Slip angle: subtle grip slide in normal turns, wider controlled arc in drift
  const targetSlip = state.driftActive
    ? state.driftDir * (0.20 + Math.max(-0.10, steerCurved * state.driftDir * 0.20))
    : state.steering * speedFrac * 0.14;
  state.slipAngle += (targetSlip - state.slipAngle) * (1 - Math.exp(-6.8 * dt));

  if (Math.abs(state.speed) > 0.05) {
    const dirSign = state.speed >= 0 ? 1 : -1;
    const rawYaw = (Math.tan(state.steering) * state.speed) / cfg.wheelbase;

    // Mario Kart-style arc control during drift: steer into turn = tighter, counter-steer = wider
    let desiredYaw = rawYaw;
    if (state.driftActive) {
      const steerAlign = steerCurved * state.driftDir; // +1 into drift, -1 counter-steer
      desiredYaw = state.driftDir * (0.78 + steerAlign * 0.56) * dirSign;
    }

    const yawCap = cfg.maxYawRateLow + (cfg.maxYawRateHigh - cfg.maxYawRateLow) * speedFrac;
    const cappedYaw = Math.max(-yawCap, Math.min(yawCap, desiredYaw));
    state.heading += cappedYaw * dt;
  }

  // Velocity vector aligns smoothly behind heading with controlled slip angle
  const moveAngle = state.heading - state.slipAngle * 0.58;
  const vx = -Math.sin(moveAngle) * state.speed;
  const vz = -Math.cos(moveAngle) * state.speed;
  state.x += vx * dt;
  state.z += vz * dt;

  // Suspension pitch (squat on accel / dive on brake) & body roll
  const longAccel = dt > 1e-4 ? (state.speed - prevSpeed) / dt : 0;
  const targetPitch = Math.max(-0.075, Math.min(0.075, -longAccel * 0.0038));
  const latFactor = (state.steering * Math.abs(state.speed)) / cfg.maxSpeed;
  const targetRoll = Math.max(-0.13, Math.min(0.13, -latFactor * 0.22 - state.slipAngle * 0.08));
  state.pitch += (targetPitch - state.pitch) * (1 - Math.exp(-9 * dt));
  state.roll += (targetRoll - state.roll) * (1 - Math.exp(-9 * dt));

  // Curb rumble / offroad spring-damper vertical bounce
  if (onCurb && speedAbs > 3) {
    state.suspVel += (Math.sin(state.wheelSpinAngle * 2.6) * 0.38 + 0.05) * Math.min(1, speedAbs / 18);
  } else if (!onAsphalt && speedAbs > 3) {
    state.suspVel += Math.sin(state.wheelSpinAngle * 1.8) * 0.16 * Math.min(1, speedAbs / 16);
  }
  const springForce = -115 * state.suspBounce - 14.5 * state.suspVel;
  state.suspVel += springForce * dt;
  state.suspBounce = Math.max(-0.075, Math.min(0.085, state.suspBounce + state.suspVel * dt));

  // Wheel rotation
  state.wheelSpinAngle += (state.speed * dt) / cfg.wheelRadius;

  // Gears & expressive RPM for HUD, live LCD dash & engine synth
  const ratio = Math.min(1, speedAbs / cfg.maxSpeedTurbo);
  const gear = ratio < 0.22 ? 1 : ratio < 0.44 ? 2 : ratio < 0.66 ? 3 : ratio < 0.85 ? 4 : 5;
  const nextGear = state.speed < -0.2 ? 'R' : gear;
  if (typeof nextGear === 'number' && typeof state.prevGear === 'number' && nextGear > state.prevGear && speedAbs > 4) {
    state.justShifted = true;
  }
  state.prevGear = nextGear;
  state.gear = nextGear;

  const bandStart = [0, 0, 0.2, 0.42, 0.64, 0.83][gear];
  const bandEnd = [0, 0.24, 0.46, 0.68, 0.87, 1.0][gear];
  const localRpm = Math.max(0, Math.min(1, (ratio - bandStart) / Math.max(0.05, bandEnd - bandStart)));
  const targetRpm = throttle || boosting ? 0.28 + localRpm * 0.72 : 0.14 + ratio * 0.48;
  state.rpm += (targetRpm - state.rpm) * (1 - Math.exp(-8.5 * dt));

  return { vx, vz, boosting, isDrifting: state.driftActive };
}

/**
 * Computes steering/throttle/drift inputs for an AI rival kart following the real circuit spline.
 */
export function computeAiInput(ai, circuit, playerProgressS = 0, aiProgressS = 0) {
  const s = ai.circuitS || 0;
  const here = sampleCircuitAtS(circuit, s);
  const aheadNear = sampleCircuitAtS(circuit, s + 8);
  const peakNear = Math.max(Math.abs(here.curvature), Math.abs(aheadNear.curvature));

  // Shorter lookahead on tight corners (Rotatória Juriti, Rua Juriti corner) so AI tracks the real centerline
  const baseLook = peakNear > 0.065 ? 5.8 : peakNear > 0.035 ? 8.2 : 11.2;
  const lookAhead = baseLook + Math.min(peakNear > 0.055 ? 3.5 : 10, Math.abs(ai.state.speed) * 0.34);
  const target = sampleCircuitAtS(circuit, s + lookAhead);
  const far = sampleCircuitAtS(circuit, s + lookAhead + 14);

  // Pull toward centerline on tight turns or if sliding against a barrier
  const laneScale = ai.state.wallSliding || ai.state.speed < 4.5 ? 0.0 : peakNear > 0.055 ? 0.25 : 1.0;
  const lane = (ai.laneOffset || 0) * laneScale;
  const tx = target.x + target.nx * lane;
  const tz = target.z + target.nz * lane;

  const desiredHeading = Math.atan2(-(tx - ai.state.x), -(tz - ai.state.z));
  let angleErr = desiredHeading - ai.state.heading;
  while (angleErr > Math.PI) angleErr -= Math.PI * 2;
  while (angleErr < -Math.PI) angleErr += Math.PI * 2;

  const steer = Math.max(-1, Math.min(1, angleErr * 2.25));

  const peakCurv = Math.max(peakNear, Math.abs(target.curvature), Math.abs(far.curvature));
  const cornerSpeedLimit =
    peakCurv > 0.095 ? 10.6 : peakCurv > 0.065 ? 13.4 : peakCurv > 0.036 ? 17.5 : KART_DEFAULTS.maxSpeed;

  const gap = playerProgressS - aiProgressS;
  const skillFactor = ai.skill || 0.9;
  const catchup = Math.max(-0.08, Math.min(0.14, gap * 0.0022));
  const desiredSpeed = Math.min(KART_DEFAULTS.maxSpeed * 1.02, cornerSpeedLimit * (skillFactor + catchup));

  const forward = ai.state.speed < desiredSpeed || ai.state.speed < 4.0;
  const reverse = !ai.state.wallSliding && ai.state.speed > desiredSpeed + 5.0;
  const drift = peakCurv > 0.068 && ai.state.speed > 12 && Math.abs(angleErr) > 0.30;
  const turbo = peakCurv < 0.025 && gap > 22 && ai.state.turboEnergy > 55;

  return { forward, reverse, steer, drift, turbo };
}

/**
 * Race progress, anti-shortcut checkpoint validation, lap counter & live standings.
 */
export function createRaceEngine(circuit, racerIds, totalLaps = 3) {
  const racers = new Map();
  for (const id of racerIds) {
    racers.set(id, {
      id,
      lap: 1,
      nextCheckpoint: 0,
      lastS: circuit.totalLength - 8,
      progressS: 0,
      lapStartTime: 0,
      bestLapTime: null,
      lastLapTime: null,
      finished: false,
      finishTime: null,
      wrongWay: false,
    });
  }
  return {
    phase: 'free', // 'free' | 'countdown' | 'racing' | 'paused' | 'finished'
    totalLaps,
    countdownRemaining: 0,
    lastCountdownBeep: -1,
    raceTime: 0,
    circuitLength: circuit.totalLength,
    checkpointS: circuit.checkpointS.slice(),
    racers,
  };
}

export function startRace(engine) {
  engine.phase = 'countdown';
  engine.countdownRemaining = 3.2;
  engine.lastCountdownBeep = 4;
  engine.raceTime = 0;
  for (const r of engine.racers.values()) {
    r.lap = 1;
    r.nextCheckpoint = 0;
    r.lastS = engine.circuitLength - 6;
    r.progressS = -6;
    r.lapStartTime = 0;
    r.bestLapTime = null;
    r.lastLapTime = null;
    r.finished = false;
    r.finishTime = null;
    r.wrongWay = false;
  }
}

export function updateRacerProgress(engine, id, newS, heading, tangentHeading) {
  const r = engine.racers.get(id);
  if (!r || r.finished) return { lapCompleted: false, raceFinished: false };

  const L = engine.circuitLength;
  const s = ((newS % L) + L) % L;
  const prev = r.lastS;

  let ds = s - prev;
  if (ds < -L * 0.5) ds += L;
  else if (ds > L * 0.5) ds -= L;

  if (typeof heading === 'number' && typeof tangentHeading === 'number') {
    let diff = heading - tangentHeading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    r.wrongWay = Math.abs(diff) > Math.PI * 0.62;
  }

  let lapCompleted = false;
  let raceFinished = false;

  const cps = engine.checkpointS;
  if (r.nextCheckpoint < cps.length) {
    const cpS = cps[r.nextCheckpoint];
    const crossedCp = ds > 0 && prev < cpS && prev + ds >= cpS;
    if (crossedCp || (ds > 0 && Math.abs(s - cpS) < 12 && r.progressS > 30)) {
      r.nextCheckpoint++;
    }
  } else {
    const crossedStart = ds > 0 && prev > L * 0.65 && s < L * 0.35;
    if (crossedStart) {
      const lapTime = Math.max(0.01, engine.raceTime - r.lapStartTime);
      r.lastLapTime = lapTime;
      if (r.bestLapTime === null || lapTime < r.bestLapTime) r.bestLapTime = lapTime;
      r.lapStartTime = engine.raceTime;
      r.nextCheckpoint = 0;
      lapCompleted = true;

      if (r.lap >= engine.totalLaps) {
        r.finished = true;
        r.finishTime = engine.raceTime;
        raceFinished = true;
      } else {
        r.lap += 1;
      }
    }
  }

  r.lastS = s;
  const lapOffset = r.finished ? engine.totalLaps * L : (r.lap - 1) * L;
  const normS = r.lap === 1 && r.nextCheckpoint === 0 && s > L * 0.8 ? s - L : s;
  r.progressS = r.finished ? engine.totalLaps * L + 1000 : lapOffset + normS;

  return { lapCompleted, raceFinished, lapTime: r.lastLapTime, lap: r.lap };
}

export function getRaceStandings(engine) {
  return [...engine.racers.values()].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progressS - a.progressS;
  });
}

export function formatRaceTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '--:--.--';
  const totalMs = Math.round(sec * 1000);
  const min = Math.floor(totalMs / 60000);
  const remSec = Math.floor((totalMs % 60000) / 1000);
  const cs = Math.floor((totalMs % 1000) / 10);
  return `${String(min).padStart(2, '0')}:${String(remSec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export const RECORD_STORAGE_KEY = 'pedreira_gp_records_v1';

export function loadRaceRecords(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return { bestLap: null, bestTotal: null };
  try {
    const raw = storage.getItem(RECORD_STORAGE_KEY);
    if (!raw) return { bestLap: null, bestTotal: null };
    const parsed = JSON.parse(raw);
    return {
      bestLap: Number.isFinite(parsed?.bestLap) ? parsed.bestLap : null,
      bestTotal: Number.isFinite(parsed?.bestTotal) ? parsed.bestTotal : null,
    };
  } catch {
    return { bestLap: null, bestTotal: null };
  }
}

export function saveRaceRecord(
  candidate,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const cur = loadRaceRecords(storage);
  let newBestLap = false;
  let newBestTotal = false;
  if (Number.isFinite(candidate?.bestLap) && (cur.bestLap === null || candidate.bestLap < cur.bestLap)) {
    cur.bestLap = candidate.bestLap;
    newBestLap = true;
  }
  if (Number.isFinite(candidate?.bestTotal) && (cur.bestTotal === null || candidate.bestTotal < cur.bestTotal)) {
    cur.bestTotal = candidate.bestTotal;
    newBestTotal = true;
  }
  if ((newBestLap || newBestTotal) && storage) {
    try {
      storage.setItem(RECORD_STORAGE_KEY, JSON.stringify(cur));
    } catch {
      // Ignore storage quota errors
    }
  }
  return { records: cur, newBestLap, newBestTotal };
}

export function resolveKartVsKart(a, b, minDist = 1.16) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  if (d <= 0.001 || d >= minDist) return { hit: false };
  const nx = dx / d;
  const nz = dz / d;
  const overlap = (minDist - d) * 0.52;
  a.x -= nx * overlap;
  a.z -= nz * overlap;
  b.x += nx * overlap;
  b.z += nz * overlap;
  const avgSpeed = (a.speed + b.speed) * 0.5;
  a.speed = a.speed * 0.90 + avgSpeed * 0.08;
  b.speed = b.speed * 0.90 + avgSpeed * 0.08;
  return { hit: true, strength: Math.min(1, overlap / 0.35) };
}
