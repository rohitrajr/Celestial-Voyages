import * as THREE from 'three';

export interface LunarPadRig {
  group: THREE.Group;
  dustPoints: THREE.Points;
  dustVel: Float32Array;
  passengers: THREE.Group[];
  disposables: Array<{ dispose: () => void }>;
  /** Update dust plume intensity (0..1) and elapsed animation */
  updateDust: (intensity: number, dt: number) => void;
  /** Position 20 waiting spacesuited passengers walking up stairs into the cabin (0..20) */
  updateBoarding: (boardedFloat: number, time: number, showQueue: boolean) => void;
  dispose: () => void;
}

/**
 * Builds the designated lunar landing pad ("PAD 01") with glowing approach beacons,
 * a subtle dust plume particle emitter, and 20 articulated spacesuited passengers.
 */
export function buildLunarPadAndPassengers(groundY: number): LunarPadRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();
  group.position.set(0, groundY, -6);

  // Octagonal concrete-composite lunar landing pad surface
  const padGeo = new THREE.CylinderGeometry(11.5, 12.6, 0.45, 24);
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x3b3d42,
    roughness: 0.9,
    metalness: 0.12,
  });
  disposables.push(padGeo, padMat);
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.y = 0.22;
  pad.receiveShadow = true;
  group.add(pad);

  // Glowing gold/white landing ring markings
  const ringGeo = new THREE.RingGeometry(6.8, 7.25, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xd4a85f,
    transparent: true,
    opacity: 0.85,
  });
  disposables.push(ringGeo, ringMat);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.47;
  group.add(ring);

  // 8 perimeter runway/pad strobe beacons
  const beaconGeo = new THREE.CylinderGeometry(0.14, 0.2, 0.45, 8);
  const bulbGeo = new THREE.SphereGeometry(0.16, 10, 8);
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.6, metalness: 0.7 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x8bc4ff });
  disposables.push(beaconGeo, bulbGeo, beaconMat, bulbMat);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bx = Math.cos(a) * 10.6;
    const bz = Math.sin(a) * 10.6;
    const post = new THREE.Mesh(beaconGeo, beaconMat);
    post.position.set(bx, 0.48, bz);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(bx, 0.78, bz);
    group.add(post, bulb);
  }

  // Fine lunar regolith dust plume rising briefly during touchdown/liftoff
  const dustCount = 260;
  const dustPos = new Float32Array(dustCount * 3);
  const dustVel = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const a = (i / dustCount) * Math.PI * 2 * 7.3;
    const r = 1.5 + (i % 17) * 0.48;
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = 0.4;
    dustPos[i * 3 + 2] = Math.sin(a) * r;
    dustVel[i * 3] = Math.cos(a) * (2.5 + (i % 7) * 0.65);
    dustVel[i * 3 + 1] = 1.2 + (i % 5) * 0.55;
    dustVel[i * 3 + 2] = Math.sin(a) * (2.5 + (i % 7) * 0.65);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.62,
    color: 0xc2beb8,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  disposables.push(dustGeo, dustMat);
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  // 20 articulated spacesuited passengers waiting in orderly dual-file queue beside the pad
  const suitMat = new THREE.MeshStandardMaterial({ color: 0xecf0f5, roughness: 0.62, metalness: 0.12 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0xd4a23d, roughness: 0.15, metalness: 0.92 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x264b8c, roughness: 0.5, metalness: 0.25 });
  const bodyGeo = new THREE.CapsuleGeometry(0.18, 0.48, 6, 8);
  const headGeo = new THREE.SphereGeometry(0.18, 12, 10);
  const visorGeo = new THREE.SphereGeometry(0.145, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65);
  const packGeo = new THREE.BoxGeometry(0.24, 0.38, 0.16);
  disposables.push(suitMat, visorMat, packMat, bodyGeo, headGeo, visorGeo, packGeo);

  const passengers: THREE.Group[] = [];
  for (let i = 0; i < 20; i++) {
    const p = new THREE.Group();
    const torso = new THREE.Mesh(bodyGeo, suitMat);
    torso.position.y = 0.58;
    const head = new THREE.Mesh(headGeo, suitMat);
    head.position.y = 1.12;
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.rotation.x = Math.PI * 0.42;
    visor.position.set(0, 1.13, 0.07);
    const pack = new THREE.Mesh(packGeo, packMat);
    pack.position.set(0, 0.66, -0.2);
    p.add(torso, head, visor, pack);
    p.visible = false;
    group.add(p);
    passengers.push(p);
  }

  const updateDust = (intensity: number, dt: number) => {
    dustMat.opacity = THREE.MathUtils.clamp(intensity * 0.56, 0, 0.56);
    if (intensity <= 0.01) {
      dustPoints.visible = false;
      return;
    }
    dustPoints.visible = true;
    const attr = dustGeo.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < dustCount; i++) {
      arr[i * 3] += dustVel[i * 3] * dt;
      arr[i * 3 + 1] += dustVel[i * 3 + 1] * dt;
      arr[i * 3 + 2] += dustVel[i * 3 + 2] * dt;
      if (arr[i * 3 + 1] > 4.6 || Math.hypot(arr[i * 3], arr[i * 3 + 2]) > 14.5) {
        const a = (i / dustCount) * Math.PI * 2 * 7.3;
        arr[i * 3] = Math.cos(a) * 1.4;
        arr[i * 3 + 1] = 0.45;
        arr[i * 3 + 2] = Math.sin(a) * 1.4;
      }
    }
    attr.needsUpdate = true;
  };

  // Stairs base sits roughly at (-4.1, 0.45, -4.65) in pad coordinates (when plane is centered at (0, 2.65, 0))
  const stairsFootX = -4.25;
  const stairsFootZ = -4.65;
  const doorTopX = -1.25;
  const doorTopY = 2.15;
  const doorTopZ = -4.65;

  const updateBoarding = (boardedFloat: number, time: number, showQueue: boolean) => {
    for (let i = 0; i < 20; i++) {
      const p = passengers[i];
      if (!showQueue || i < Math.floor(boardedFloat)) {
        p.visible = false;
        continue;
      }
      p.visible = true;

      // Single passenger actively walking up the stairs when i == Math.floor(boardedFloat)
      const activeProgress = boardedFloat - i;
      if (activeProgress > -0.95 && activeProgress < 0) {
        // Climbing smoothly up the boarding stairs!
        const climb = THREE.MathUtils.clamp(activeProgress + 0.95, 0, 1);
        p.position.set(
          THREE.MathUtils.lerp(stairsFootX - 1.2, doorTopX, climb),
          THREE.MathUtils.lerp(0.45, doorTopY, climb) + Math.abs(Math.sin(time * 9 + i)) * 0.06,
          stairsFootZ
        );
        p.rotation.y = Math.PI / 2;
      } else {
        // Waiting calmly in orderly dual-file line beside the boarding stairs
        const queueIndex = Math.max(0, i - Math.floor(boardedFloat));
        const lane = (i % 2) * 0.72 - 0.36;
        const depth = Math.floor(queueIndex / 2) * 0.72;
        p.position.set(
          stairsFootX - 1.5 - depth,
          0.45 + Math.abs(Math.sin(time * 2.2 + i * 0.7)) * 0.025,
          stairsFootZ + lane
        );
        p.rotation.y = Math.PI / 2;
      }
    }
  };

  return {
    group,
    dustPoints,
    dustVel,
    passengers,
    disposables,
    updateDust,
    updateBoarding,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
