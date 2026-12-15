import * as THREE from 'three';

export function createKartRig(scene, renderer) {
  const car = new THREE.Group();

  const chassiMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.32, metalness: 0.42 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.65, metalness: 0.4 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.90 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4d8e0, roughness: 0.28, metalness: 0.72 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x191c22, roughness: 0.82 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.85 });

  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 2.25), darkMetal);
  floorPan.position.set(0, 0.22, 0.05);
  car.add(floorPan);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.72), chassiMat);
  nose.position.set(0, 0.34, -0.95);
  nose.rotation.x = 0.14;
  car.add(nose);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 0.16), darkMetal);
  frontBumper.position.set(0, 0.24, -1.28);
  car.add(frontBumper);

  for (const sx of [-0.62, 0.62]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 1.32), chassiMat);
    pod.position.set(sx, 0.30, 0.05);
    car.add(pod);
  }

  const rearEngine = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.32, 0.56), darkMetal);
  rearEngine.position.set(0, 0.42, 0.92);
  car.add(rearEngine);

  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 0.26), chassiMat);
  spoiler.position.set(0, 0.66, 1.15);
  car.add(spoiler);

  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.52), seatMat);
  seatBase.position.set(0, 0.31, 0.22);
  car.add(seatBase);

  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.52, 0.12), seatMat);
  seatBack.position.set(0, 0.54, 0.46);
  seatBack.rotation.x = -0.18;
  car.add(seatBack);

  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.68, 8), darkMetal);
  col.position.set(0, 0.55, -0.52);
  col.rotation.x = 0.62;
  car.add(col);

  const steeringPivot = new THREE.Group();
  steeringPivot.position.set(0, 0.78, -0.32);
  steeringPivot.rotation.x = 0.62;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.024, 8, 16), darkMetal);
  wheelRim.rotation.x = Math.PI / 2;
  steeringPivot.add(wheelRim);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), chassiMat);
  steeringPivot.add(wheelHub);
  car.add(steeringPivot);

  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff0b0,
    emissiveIntensity: 0.1,
    roughness: 0.2,
  });
  for (const hx of [-0.34, 0.34]) {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.08, 10), headLightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(hx, 0.38, -1.26);
    car.add(hl);
  }
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1818, emissiveIntensity: 0.75 });
  for (const tx of [-0.46, 0.46]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.05), tailMat);
    tl.position.set(tx, 0.42, 1.21);
    car.add(tl);
  }

  const headLightSpot = new THREE.SpotLight(0xfff4d0, 0, 58, Math.PI / 5, 0.42, 1.3);
  headLightSpot.position.set(0, 0.48, -1.18);
  const hlTarget = new THREE.Object3D();
  hlTarget.position.set(0, 0.0, -24);
  car.add(headLightSpot);
  car.add(hlTarget);
  headLightSpot.target = hlTarget;

  const wheelGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.22, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.235, 10);
  hubGeo.rotateZ(Math.PI / 2);

  const wheels = [];
  const frontPivots = [];
  const wheelSpecs = [
    [-0.72, 0.27, -0.82, true],
    [0.72, 0.27, -0.82, true],
    [-0.76, 0.27, 0.85, false],
    [0.76, 0.27, 0.85, false],
  ];
  for (const [wx, wy, wz, isFront] of wheelSpecs) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, rubberMat);
    const rim = new THREE.Mesh(hubGeo, rimMat);
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.245, 6), chromeMat);
    nut.rotation.z = Math.PI / 2;
    spinGroup.add(tire, rim, nut);
    pivot.add(spinGroup);
    car.add(pivot);
    wheels.push(spinGroup);
    if (isFront) frontPivots.push(pivot);
  }

  // Piloto estilizado
  const driver = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc98a5b, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.24), shirtMat);
  torso.position.set(0, 0.56, 0.26);
  torso.rotation.x = 0.22;
  driver.add(torso);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), chassiMat);
  helmet.position.set(0, 0.90, 0.20);
  driver.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.12), visorMat);
  visor.position.set(0, 0.90, 0.09);
  driver.add(visor);

  for (const lx of [-0.12, 0.12]) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.48, 8), pantsMat);
    thigh.rotation.x = Math.PI / 2 - 0.12;
    thigh.position.set(lx, 0.36, -0.02);
    driver.add(thigh);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.48, 8), skinMat);
    arm.rotation.x = 0.95;
    arm.rotation.z = lx > 0 ? 0.25 : -0.25;
    arm.position.set(lx * 1.4, 0.68, -0.04);
    driver.add(arm);
  }
  car.add(driver);

  // Anisotropia no entorno
  if (renderer) car.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  car.visible = false;
  car.userData = { wheels, frontPivots, steeringPivot, headLightSpot, headLightMat };
  scene.add(car);

  return car;
}

// ── Áudio Procedural do Motor ─────────────────────────────────────────────────
export function createEngineAudio() {
  let ctx = null;
  let osc = null;
  let osc2 = null;
  let filter = null;
  let gain = null;
  let enabled = false;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 54;
    osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 108;
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc2.start();
  }

  return {
    isEnabled: () => enabled,
    toggle() {
      enabled = !enabled;
      if (enabled) ensureStarted();
      if (!enabled && gain && ctx) {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
      }
      return enabled;
    },
    update(speedAbs, activeDrive) {
      if (!ctx || !gain) return;
      if (!enabled || !activeDrive) {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
        return;
      }
      const ratio = Math.min(1, speedAbs / 28);
      const baseHz = 48 + ratio * 126;
      osc.frequency.setTargetAtTime(baseHz, ctx.currentTime, 0.05);
      osc2.frequency.setTargetAtTime(baseHz * 2.02, ctx.currentTime, 0.05);
      filter.frequency.setTargetAtTime(220 + ratio * 760, ctx.currentTime, 0.06);
      gain.gain.setTargetAtTime(0.032 + ratio * 0.055, ctx.currentTime, 0.06);
    },
  };
}
