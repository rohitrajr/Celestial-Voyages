import * as THREE from 'three';

export interface SpaceplaneRig {
  root: THREE.Group;
  gearGroup: THREE.Group;
  noseGearPivot: THREE.Group;
  mainGearLeftPivot: THREE.Group;
  mainGearRightPivot: THREE.Group;
  doorPivot: THREE.Group;
  stairsGroup: THREE.Group;
  engineFans: THREE.Mesh[];
  thrusterGlows: THREE.MeshBasicMaterial[];
  navStrobeMats: THREE.MeshBasicMaterial[];
  disposables: Array<{ dispose: () => void }>;
  /** 0 = stowed, 1 = deployed */
  setGearDeployment: (amount: number) => void;
  /** 0 = closed, 1 = open */
  setDoorOpen: (amount: number) => void;
  /** 0 = retracted, 1 = extended down to landing pad */
  setStairsExtended: (amount: number) => void;
  /** 0 = idle, 1 = takeoff/cruise thrust */
  setThrust: (amount: number, time: number) => void;
  dispose: () => void;
}

function createFuselageLiveryTexture(maxAnisotropy = 1): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Pearl-white upper body
  ctx.fillStyle = '#f2f5f9';
  ctx.fillRect(0, 0, w, h);

  // Subtle metallic shading along belly (matches A350 cutout blue underside)
  const bellyGrad = ctx.createLinearGradient(0, h * 0.68, 0, h);
  bellyGrad.addColorStop(0.0, '#dde4ee');
  bellyGrad.addColorStop(0.35, '#194a96');
  bellyGrad.addColorStop(1.0, '#0f2f66');
  ctx.fillStyle = bellyGrad;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  // Side accent livery band ("CELESTIAL A350-S") visible on both flanks
  // In LatheGeometry UV mapping, u=0..1 wraps around circumference, v=0 (nose) .. v=1 (tail)
  const drawFlank = (uCenter: number) => {
    const cx = uCenter * w;
    ctx.save();
    ctx.translate(cx, h * 0.44);
    ctx.rotate(-Math.PI / 2);

    // Subtle crisp blue cheatline under windows
    ctx.fillStyle = '#1d56b0';
    ctx.fillRect(-130, 14, 280, 6);

    // Bold blue livery title inspired by reference image
    ctx.fillStyle = '#144b9e';
    ctx.font = 'bold 28px "Inter", "Helvetica Neue", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CELESTIAL', -28, 48);
    ctx.font = '600 18px "Inter", "Helvetica Neue", sans-serif';
    ctx.fillStyle = '#2d6ed6';
    ctx.fillText('A350-S', 86, 46);

    // Row of 10 oval illuminated observation windows per side (20 passenger seats total!)
    for (let i = 0; i < 10; i++) {
      const wx = -140 + i * 28;
      ctx.fillStyle = '#0d1b36';
      ctx.beginPath();
      ctx.ellipse(wx, -6, 6.2, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffe5ad';
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.ellipse(wx, -6, 4.4, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  };

  drawFlank(0.25);
  drawFlank(0.75);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createTailLiveryTexture(maxAnisotropy = 1): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0.0, '#103b82');
  grad.addColorStop(0.55, '#1e5bbd');
  grad.addColorStop(1.0, '#0c2757');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle geometric Airbus-style blue diagonal stripes
  ctx.strokeStyle = 'rgba(130, 186, 255, 0.35)';
  ctx.lineWidth = 10;
  for (let i = -2; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 46, h);
    ctx.lineTo(i * 46 + 110, 0);
    ctx.stroke();
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Inter", sans-serif';
  ctx.fillText('A350', 38, 178);
  ctx.fillStyle = '#d4a85f';
  ctx.beginPath();
  ctx.arc(194, 72, 16, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a detailed fictional Airbus A350-inspired 3D Spaceplane rig.
 * Forward nose points along -Z so standard `lookAt()` aligns flight naturally.
 * At unit scale: fuselage length ~18 units, wingspan ~19 units, landing gear bottom sits at y = -2.2.
 */
export function buildSpaceplaneModel(maxAnisotropy = 1): SpaceplaneRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const engineFans: THREE.Mesh[] = [];
  const thrusterGlows: THREE.MeshBasicMaterial[] = [];
  const navStrobeMats: THREE.MeshBasicMaterial[] = [];

  const root = new THREE.Group();
  root.name = 'CelestialSpaceplane';

  // Shared high-craft PBR materials
  const liveryTex = createFuselageLiveryTexture(maxAnisotropy);
  const tailTex = createTailLiveryTexture(maxAnisotropy);
  disposables.push(liveryTex, tailTex);

  const fuselageMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fc,
    map: liveryTex,
    roughness: 0.24,
    metalness: 0.14,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef2f8,
    roughness: 0.28,
    metalness: 0.16,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
  });
  const airbusBlueMat = new THREE.MeshPhysicalMaterial({
    color: 0x164ea6,
    roughness: 0.28,
    metalness: 0.26,
    clearcoat: 0.85,
  });
  const tailMat = new THREE.MeshPhysicalMaterial({
    map: tailTex,
    roughness: 0.3,
    metalness: 0.24,
    clearcoat: 0.7,
  });
  const cockpitGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b111c,
    roughness: 0.08,
    metalness: 0.82,
    clearcoat: 1.0,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d8e4,
    roughness: 0.18,
    metalness: 0.92,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.52,
    metalness: 0.65,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.92,
    metalness: 0.05,
  });
  const wingEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xc2cad6,
    roughness: 0.36,
    metalness: 0.45,
  });
  disposables.push(
    fuselageMat,
    whiteMat,
    airbusBlueMat,
    tailMat,
    cockpitGlassMat,
    chromeMat,
    darkMetalMat,
    tireMat,
    wingEdgeMat
  );

  // 1. Primary sculpted fuselage via LatheGeometry (aligned along -Z nose -> +Z tail)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -9.2),
    new THREE.Vector2(0.32, -8.85),
    new THREE.Vector2(0.72, -8.15),
    new THREE.Vector2(1.06, -7.1),
    new THREE.Vector2(1.18, -5.8),
    new THREE.Vector2(1.22, -4.4),
    new THREE.Vector2(1.22, 3.8),
    new THREE.Vector2(1.08, 5.6),
    new THREE.Vector2(0.74, 7.2),
    new THREE.Vector2(0.32, 8.65),
    new THREE.Vector2(0.05, 9.15),
  ];
  const fuselageGeo = new THREE.LatheGeometry(profile, 40);
  // Rotate so Lathe Y axis points along +Z (nose at -Z)
  fuselageGeo.rotateX(Math.PI / 2);
  disposables.push(fuselageGeo);
  const fuselage = new THREE.Mesh(fuselageGeo, fuselageMat);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  root.add(fuselage);

  // Signature Airbus A350 black "bandit mask" cockpit windshield wrap
  const maskGeo = new THREE.CylinderGeometry(1.04, 1.15, 1.28, 28, 1, false, Math.PI * 0.62, Math.PI * 0.76);
  maskGeo.rotateX(Math.PI / 2);
  disposables.push(maskGeo);
  const mask = new THREE.Mesh(maskGeo, cockpitGlassMat);
  mask.position.set(0, 0.24, -7.35);
  mask.scale.set(0.98, 0.62, 1.0);
  root.add(mask);

  // Blue belly wing-to-body fairing (matches cutout underside cleanly)
  const bellyGeo = new THREE.BoxGeometry(2.3, 0.65, 6.2);
  disposables.push(bellyGeo);
  const belly = new THREE.Mesh(bellyGeo, airbusBlueMat);
  belly.position.set(0, -0.92, -0.2);
  belly.castShadow = true;
  root.add(belly);

  // Subtle dorsal observation skylight dome along top of passenger cabin
  const skylightGeo = new THREE.CapsuleGeometry(0.36, 4.4, 8, 16);
  skylightGeo.rotateX(Math.PI / 2);
  disposables.push(skylightGeo);
  const skylight = new THREE.Mesh(skylightGeo, cockpitGlassMat);
  skylight.position.set(0, 1.12, -1.6);
  skylight.scale.set(1.05, 0.36, 1);
  root.add(skylight);

  // Subtle white cabin window dots on both flanks (3D emissive glow for crisp visibility in dark space)
  const winGeo = new THREE.SphereGeometry(0.085, 8, 6);
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffe8b8 });
  disposables.push(winGeo, winMat);
  const winInst = new THREE.InstancedMesh(winGeo, winMat, 20);
  const winDummy = new THREE.Object3D();
  for (let i = 0; i < 10; i++) {
    const wz = -4.6 + i * 0.88;
    // Port side (-X)
    winDummy.position.set(-1.19, 0.22, wz);
    winDummy.scale.set(0.35, 1.25, 0.9);
    winDummy.updateMatrix();
    winInst.setMatrixAt(i * 2, winDummy.matrix);
    // Starboard side (+X)
    winDummy.position.set(1.19, 0.22, wz);
    winDummy.updateMatrix();
    winInst.setMatrixAt(i * 2 + 1, winDummy.matrix);
  }
  winInst.instanceMatrix.needsUpdate = true;
  root.add(winInst);

  // 2. Swept supercritical main wings + curved blue blended winglets + flap track fairings
  const buildWing = (side: -1 | 1) => {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -1.6);
    wingShape.lineTo(side * 8.4, 2.3);
    wingShape.lineTo(side * 8.6, 3.25);
    wingShape.lineTo(0, 2.15);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    wingGeo.rotateX(Math.PI / 2);
    disposables.push(wingGeo);

    const wing = new THREE.Mesh(wingGeo, whiteMat);
    wing.position.set(side * 0.85, -0.35, -0.6);
    wing.rotation.z = side * 0.06;
    wing.castShadow = true;
    wing.receiveShadow = true;
    root.add(wing);

    // Swept Airbus-blue blended winglet tip curving gracefully upward
    const wTipShape = new THREE.Shape();
    wTipShape.moveTo(0, 0);
    wTipShape.lineTo(0.85, 0.35);
    wTipShape.lineTo(1.2, 1.48);
    wTipShape.lineTo(0.62, 1.56);
    wTipShape.lineTo(0.05, 0.42);
    wTipShape.closePath();
    const wTipGeo = new THREE.ExtrudeGeometry(wTipShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
    });
    wTipGeo.rotateY(Math.PI / 2);
    disposables.push(wTipGeo);
    const winglet = new THREE.Mesh(wTipGeo, airbusBlueMat);
    winglet.position.set(side * 9.35, 0.02, 2.15);
    winglet.rotation.z = side * -0.18;
    root.add(winglet);

    // Under-wing aerodynamic flap track fairings (signature A350 silhouette detail)
    for (let i = 0; i < 3; i++) {
      const fGeo = new THREE.CapsuleGeometry(0.09, 0.95, 4, 8);
      fGeo.rotateX(Math.PI / 2);
      disposables.push(fGeo);
      const fairing = new THREE.Mesh(fGeo, wingEdgeMat);
      fairing.position.set(side * (2.6 + i * 1.9), -0.46 + i * 0.1, 1.4 + i * 0.72);
      root.add(fairing);
    }

    // Wingtip Navigation Light (Port Red / Starboard Green)
    const navGeo = new THREE.SphereGeometry(0.11, 10, 8);
    const navMat = new THREE.MeshBasicMaterial({ color: side === -1 ? 0xff3b30 : 0x34c759 });
    disposables.push(navGeo, navMat);
    navStrobeMats.push(navMat);
    const navDot = new THREE.Mesh(navGeo, navMat);
    navDot.position.set(side * 9.45, 0.25, 2.45);
    root.add(navDot);

    // 3. Under-wing hybrid turbofan / fictional plasma nacelle engine
    const engGroup = new THREE.Group();
    engGroup.position.set(side * 3.45, -1.06, -0.7);

    const pylonGeo = new THREE.BoxGeometry(0.24, 0.65, 2.1);
    disposables.push(pylonGeo);
    const pylon = new THREE.Mesh(pylonGeo, darkMetalMat);
    pylon.position.set(0, 0.56, 0.35);
    engGroup.add(pylon);

    const nacelleGeo = new THREE.CylinderGeometry(0.84, 0.74, 2.9, 32, 1, true);
    nacelleGeo.rotateX(Math.PI / 2);
    disposables.push(nacelleGeo);
    const nacelle = new THREE.Mesh(nacelleGeo, whiteMat);
    nacelle.castShadow = true;
    engGroup.add(nacelle);

    const lipGeo = new THREE.TorusGeometry(0.81, 0.095, 14, 32);
    disposables.push(lipGeo);
    const lip = new THREE.Mesh(lipGeo, chromeMat);
    lip.position.z = -1.42;
    engGroup.add(lip);

    // Internal spinning fan disc
    const fanGeo = new THREE.CircleGeometry(0.76, 18);
    const fanMat = new THREE.MeshStandardMaterial({
      color: 0x323b4a,
      roughness: 0.4,
      metalness: 0.8,
      side: THREE.DoubleSide,
    });
    disposables.push(fanGeo, fanMat);
    const fan = new THREE.Mesh(fanGeo, fanMat);
    fan.position.z = -1.1;
    engineFans.push(fan);
    engGroup.add(fan);

    // Rear engine core + fictional glowing cyan-blue plasma exhaust cone
    const coreGeo = new THREE.ConeGeometry(0.46, 1.35, 20);
    coreGeo.rotateX(Math.PI / 2);
    disposables.push(coreGeo);
    const core = new THREE.Mesh(coreGeo, darkMetalMat);
    core.position.z = 1.65;
    engGroup.add(core);

    const glowGeo = new THREE.ConeGeometry(0.62, 2.6, 20, 1, true);
    glowGeo.rotateX(Math.PI / 2);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0x62b8ff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposables.push(glowGeo, glowMat);
    thrusterGlows.push(glowMat);
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.z = 2.65;
    engGroup.add(glow);

    root.add(engGroup);
  };

  buildWing(-1);
  buildWing(1);

  // 4. Swept vertical tail fin (Airbus blue livery) & horizontal stabilizers
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(3.8, 0);
  finShape.lineTo(4.9, 3.85);
  finShape.lineTo(3.65, 3.9);
  finShape.lineTo(0.85, 0.72);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
  });
  finGeo.rotateY(-Math.PI / 2);
  disposables.push(finGeo);
  const tailFin = new THREE.Mesh(finGeo, tailMat);
  tailFin.position.set(0.11, 0.52, 4.35);
  tailFin.castShadow = true;
  root.add(tailFin);

  // White strobe beacon at top of tail fin
  const strobeGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const strobeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  disposables.push(strobeGeo, strobeMat);
  navStrobeMats.push(strobeMat);
  const strobe = new THREE.Mesh(strobeGeo, strobeMat);
  strobe.position.set(0, 4.46, 8.95);
  root.add(strobe);

  // Horizontal stabilizers
  for (const side of [-1, 1] as const) {
    const hsShape = new THREE.Shape();
    hsShape.moveTo(0, -0.7);
    hsShape.lineTo(side * 3.4, 1.3);
    hsShape.lineTo(side * 3.55, 2.0);
    hsShape.lineTo(0, 1.15);
    hsShape.closePath();
    const hsGeo = new THREE.ExtrudeGeometry(hsShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
    });
    hsGeo.rotateX(Math.PI / 2);
    disposables.push(hsGeo);
    const hStab = new THREE.Mesh(hsGeo, whiteMat);
    hStab.position.set(side * 0.28, 0.25, 6.75);
    hStab.rotation.z = side * 0.08;
    root.add(hStab);
  }

  // 5. Retractable tricycle landing gear (nose + twin main bogies, resting at y = -2.2)
  const gearGroup = new THREE.Group();
  root.add(gearGroup);

  const strutGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.15, 10);
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  disposables.push(strutGeo, wheelGeo);

  const buildBogie = (x: number, y: number, z: number, dual: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const strut = new THREE.Mesh(strutGeo, chromeMat);
    strut.position.y = -0.58;
    pivot.add(strut);
    if (dual) {
      const wL = new THREE.Mesh(wheelGeo, tireMat);
      wL.position.set(-0.22, -1.16, 0);
      const wR = new THREE.Mesh(wheelGeo, tireMat);
      wR.position.set(0.22, -1.16, 0);
      pivot.add(wL, wR);
    } else {
      const wC = new THREE.Mesh(wheelGeo, tireMat);
      wC.position.set(0, -1.16, 0);
      pivot.add(wC);
    }
    gearGroup.add(pivot);
    return pivot;
  };

  const noseGearPivot = buildBogie(0, -0.78, -6.2, false);
  const mainGearLeftPivot = buildBogie(-1.55, -0.78, 0.65, true);
  const mainGearRightPivot = buildBogie(1.55, -0.78, 0.65, true);

  // 6. Opening forward port cabin door + extending lunar boarding stairs
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-1.12, 0.05, -5.05);
  const doorGeo = new THREE.BoxGeometry(0.1, 1.15, 0.72);
  disposables.push(doorGeo);
  const doorMesh = new THREE.Mesh(doorGeo, whiteMat);
  doorMesh.position.set(-0.04, 0.05, 0.36);
  doorPivot.add(doorMesh);
  root.add(doorPivot);

  const stairsGroup = new THREE.Group();
  stairsGroup.position.set(-1.25, -0.52, -4.65);
  const railMat = chromeMat;
  const stepGeo = new THREE.BoxGeometry(0.75, 0.08, 0.92);
  const railGeo = new THREE.BoxGeometry(0.06, 0.06, 3.2);
  disposables.push(stepGeo, railGeo);
  for (let i = 0; i < 6; i++) {
    const step = new THREE.Mesh(stepGeo, darkMetalMat);
    step.position.set(-0.35 - i * 0.44, -i * 0.28, 0);
    stairsGroup.add(step);
  }
  const handrailL = new THREE.Mesh(railGeo, railMat);
  handrailL.rotation.y = Math.PI / 2;
  handrailL.rotation.z = 0.56;
  handrailL.position.set(-1.45, -0.25, 0.44);
  const handrailR = handrailL.clone();
  handrailR.position.z = -0.44;
  stairsGroup.add(handrailL, handrailR);
  stairsGroup.visible = false;
  root.add(stairsGroup);

  const setGearDeployment = (amount: number) => {
    const t = THREE.MathUtils.clamp(amount, 0, 1);
    // Retract smoothly forward/inward into fuselage bay
    const fold = (1 - t) * (Math.PI * 0.52);
    noseGearPivot.rotation.x = -fold;
    mainGearLeftPivot.rotation.z = fold;
    mainGearRightPivot.rotation.z = -fold;
    gearGroup.visible = t > 0.04;
  };

  const setDoorOpen = (amount: number) => {
    const t = THREE.MathUtils.clamp(amount, 0, 1);
    doorPivot.rotation.y = -t * 1.48;
  };

  const setStairsExtended = (amount: number) => {
    const t = THREE.MathUtils.clamp(amount, 0, 1);
    stairsGroup.visible = t > 0.04;
    stairsGroup.scale.set(t, t, 1);
  };

  const setThrust = (amount: number, time: number) => {
    const t = THREE.MathUtils.clamp(amount, 0, 1);
    for (const fan of engineFans) {
      fan.rotation.z = time * (6 + t * 24);
    }
    const pulse = 0.85 + 0.15 * Math.sin(time * 24);
    for (const mat of thrusterGlows) {
      mat.opacity = t * 0.68 * pulse;
    }
    // Navigation strobe flash on tail beacon every ~1.2s
    const strobe = navStrobeMats[navStrobeMats.length - 1];
    if (strobe) {
      const flash = Math.sin(time * 5.2) > 0.92;
      strobe.color.setHex(flash ? 0xffffff : 0x485468);
    }
  };

  // Start stowed for cruise flight
  setGearDeployment(0);
  setDoorOpen(0);
  setStairsExtended(0);

  return {
    root,
    gearGroup,
    noseGearPivot,
    mainGearLeftPivot,
    mainGearRightPivot,
    doorPivot,
    stairsGroup,
    engineFans,
    thrusterGlows,
    navStrobeMats,
    disposables,
    setGearDeployment,
    setDoorOpen,
    setStairsExtended,
    setThrust,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
