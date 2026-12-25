import * as THREE from 'three';
import {
  MOON_BY_KEY,
  getEnvironmentSpec,
  type BodyId,
  type EnvironmentLandmark,
  type MoonKey,
  type PlanetEnvironmentSpec,
} from '../data/planetsExtended';
import {
  SKY_DOME_FRAGMENT_SHADER,
  SKY_DOME_VERTEX_SHADER,
  VOLUMETRIC_CLOUD_FRAGMENT_SHADER,
  VOLUMETRIC_CLOUD_VERTEX_SHADER,
  WATER_FRAGMENT_SHADER,
  WATER_VERTEX_SHADER,
  createTerrainSurfaceMaps,
} from './environmentShaders';
import { createRingTexture, createStarSpriteTexture } from './proceduralTextures';
import { SUN_FRAGMENT_SHADER, SUN_VERTEX_SHADER } from './shaders';
import { buildSpaceplaneModel, type SpaceplaneRig } from './SpaceplaneModel';
import { buildLunarPadAndPassengers, type LunarPadRig } from './BoardingSystem';
import type { SpaceplaneCameraMode } from '../data/spaceplaneTours';

export type DeploymentPhase =
  | 'idle'
  | 'approaching'
  | 'landing'
  | 'touchdown'
  | 'door_opening'
  | 'boarding'
  | 'closing'
  | 'takeoff'
  | 'tour_flight';

export interface DeploymentSnapshot {
  phase: DeploymentPhase;
  stepIndex: number; // 0..12
  stepLabel: string;
  boardedCount: number; // 0..20
  progress: number; // 0..1 across current phase or sequence
  paused: boolean;
  cameraMode: SpaceplaneCameraMode;
  gearDeployed: boolean;
  doorOpen: boolean;
  stairsExtended: boolean;
}

export interface ProjectedLandmark extends EnvironmentLandmark {
  x: number;
  y: number;
  visible: boolean;
}

export interface EnvironmentState {
  /** 0..1 simulated time of day (0.25 = sunrise, 0.5 = noon, 0.75 = sunset, 0/1 = night) */
  timeOfDay: number;
  /** 0..100 primary weather intensity (dust, haze, cloud cover, storm, ring visibility, wind) */
  weatherValue: number;
  /** 0..100 secondary weather intensity (Earth aurora intensity) */
  secondaryWeatherValue: number;
  /** Camera exploration mode */
  viewMode: 'explore' | 'cinematic';
  /** Allow subtle cursor parallax */
  cursorLook: boolean;
  /** User zoom multiplier (0.55..1.55) */
  zoomFactor: number;
  /** Movement & scroll-flight speed multiplier (0.4..2.5) */
  cameraSpeed?: number;
  paused: boolean;
  reducedMotion: boolean;
}

interface SkyPalette {
  zenith: string;
  horizon: string;
  ground: string;
  sun: string;
  sunSize: number;
  sunHalo: number;
  bandStrength: number;
  bandFreq: number;
  starOpacity: number;
}

const AURORA_VERTEX_SHADER = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const AURORA_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uIntensity;
varying vec2 vUv;

void main() {
  float wave1 = sin(vUv.x * 16.0 + uTime * 0.65) * 0.5 + 0.5;
  float wave2 = sin(vUv.x * 29.0 - uTime * 0.42 + wave1 * 2.0) * 0.5 + 0.5;
  float streak = pow(max(0.0001, wave1 * 0.6 + wave2 * 0.4), 2.2);
  float vertical = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
  vec3 green = vec3(0.18, 0.92, 0.58);
  vec3 violet = vec3(0.46, 0.34, 0.94);
  vec3 col = mix(green, violet, smoothstep(0.35, 0.95, vUv.y));
  float alpha = streak * vertical * uIntensity * 0.72;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

// Reusable scratch vectors (zero GC per frame)
const _proj = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _sunDir = new THREE.Vector3();
const _planePos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _lookOffset = new THREE.Vector3();

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi);
  const b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1);
  const d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm2(x: number, z: number, octaves = 4): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    v += amp * noise2(x * freq, z * freq);
    norm += amp;
    freq *= 2.08;
    amp *= 0.5;
  }
  return v / norm;
}

function createGlowSpriteTexture(coreHex: string, midHex: string, edgeHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, coreHex);
    grad.addColorStop(0.18, midHex);
    grad.addColorStop(0.45, edgeHex);
    grad.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createMiniEarthTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const ocean = ctx.createLinearGradient(0, 0, 0, h);
    ocean.addColorStop(0.0, '#dceaf8');
    ocean.addColorStop(0.12, '#1f4f96');
    ocean.addColorStop(0.5, '#113b82');
    ocean.addColorStop(0.88, '#1a498c');
    ocean.addColorStop(1.0, '#d8e7f6');
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#4c8044';
    const lands: Array<[number, number, number, number, number]> = [
      [130, 88, 52, 34, 0.2],
      [172, 152, 28, 48, -0.3],
      [278, 86, 46, 26, -0.1],
      [295, 134, 38, 42, 0.1],
      [355, 86, 58, 30, 0.08],
      [412, 166, 24, 18, 0.2],
    ];
    for (const [cx, cy, rx, ry, rot] of lands) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#c4a672';
    ctx.beginPath();
    ctx.ellipse(294, 118, 22, 12, 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(244, 248, 255, 0.68)';
    for (let i = 0; i < 48; i++) {
      const cx = hash2(i, 4.1) * w;
      const cy = 20 + hash2(i, 9.3) * (h - 40);
      const rx = 18 + hash2(i, 2.7) * 58;
      const ry = 4 + hash2(i, 6.2) * 10;
      const rot = (hash2(i, 8.8) - 0.5) * 0.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getSkyPalette(bodyId: BodyId, spec: PlanetEnvironmentSpec): SkyPalette {
  switch (bodyId) {
    case 'mercury':
      return {
        zenith: '#010205',
        horizon: '#050609',
        ground: '#121110',
        sun: '#fff8ea',
        sunSize: 0.0022,
        sunHalo: 220,
        bandStrength: 0,
        bandFreq: 0,
        starOpacity: 1.0,
      };
    case 'moon':
      return {
        zenith: '#010204',
        horizon: '#040508',
        ground: '#161618',
        sun: '#fff9ed',
        sunSize: 0.0012,
        sunHalo: 300,
        bandStrength: 0,
        bandFreq: 0,
        starOpacity: 1.0,
      };
    case 'venus':
      return {
        zenith: '#6d4c1c',
        horizon: '#cfa052',
        ground: '#593b1a',
        sun: '#ffdfa0',
        sunSize: 0.012,
        sunHalo: 12,
        bandStrength: 0.35,
        bandFreq: 18,
        starOpacity: 0.0,
      };
    case 'earth':
      return {
        zenith: '#2765b4',
        horizon: '#b8d7f0',
        ground: '#3d5846',
        sun: '#fff6e0',
        sunSize: 0.0014,
        sunHalo: 120,
        bandStrength: 0,
        bandFreq: 0,
        starOpacity: 0.22,
      };
    case 'mars':
      return {
        zenith: '#8c695b',
        horizon: '#caa08a',
        ground: '#7a452b',
        sun: '#f7eee4',
        sunSize: 0.0009,
        sunHalo: 90,
        bandStrength: 0.08,
        bandFreq: 10,
        starOpacity: 0.06,
      };
    case 'jupiter':
      return {
        zenith: '#54341b',
        horizon: '#d8ab6a',
        ground: '#7c4c26',
        sun: '#ffe8b8',
        sunSize: 0.0018,
        sunHalo: 38,
        bandStrength: 0.55,
        bandFreq: 26,
        starOpacity: 0.0,
      };
    case 'saturn':
      return {
        zenith: '#2b2c32',
        horizon: '#dcc99b',
        ground: '#9d8251',
        sun: '#fff2cf',
        sunSize: 0.0011,
        sunHalo: 65,
        bandStrength: 0.28,
        bandFreq: 18,
        starOpacity: 0.42,
      };
    case 'uranus':
      return {
        zenith: '#4c98a6',
        horizon: '#bae3ea',
        ground: '#6eb2bd',
        sun: '#eefcff',
        sunSize: 0.0007,
        sunHalo: 110,
        bandStrength: 0.16,
        bandFreq: 12,
        starOpacity: 0.22,
      };
    case 'neptune':
      return {
        zenith: '#081a4a',
        horizon: '#2d66cc',
        ground: '#0c2360',
        sun: '#e4f0ff',
        sunSize: 0.0006,
        sunHalo: 120,
        bandStrength: 0.42,
        bandFreq: 22,
        starOpacity: 0.35,
      };
    case 'sun':
      return {
        zenith: '#180502',
        horizon: '#9c360c',
        ground: '#ff8224',
        sun: '#ffdfa0',
        sunSize: 0.02,
        sunHalo: 14,
        bandStrength: 0.12,
        bandFreq: 14,
        starOpacity: 0.12,
      };
    default:
      return {
        zenith: spec.skyColor,
        horizon: spec.fogColor,
        ground: '#14151a',
        sun: spec.sunColor,
        sunSize: 0.0012,
        sunHalo: 140,
        bandStrength: 0,
        bandFreq: 0,
        starOpacity: 0.9,
      };
  }
}

export class PlanetEnvironmentController {
  public readonly scene: THREE.Scene;
  public readonly spec: PlanetEnvironmentSpec;
  public readonly bodyId: BodyId;

  private disposables: Array<{ dispose: () => void }> = [];
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private skyMat!: THREE.ShaderMaterial;
  private skyPalette: SkyPalette;
  private stars?: THREE.Points;
  private parentEarthMesh?: THREE.Mesh;
  private dustParticles?: THREE.Points;
  private dustBaseVelocities?: Float32Array;
  private ringParticles?: THREE.InstancedMesh;
  private cloudDeckMats: THREE.ShaderMaterial[] = [];
  private auroraMat?: THREE.ShaderMaterial;
  private sunPlasmaMat?: THREE.ShaderMaterial;
  private plasmaLoopMats: THREE.MeshBasicMaterial[] = [];
  private waterMat?: THREE.ShaderMaterial;
  private earthCityLights?: THREE.Points;
  private saturnRingArcMat?: THREE.MeshBasicMaterial;
  private vortexMesh?: THREE.Mesh;
  private jupiterFlashLight?: THREE.PointLight;
  private jupiterFlashTimer = 2.0;

  private heightSeed = 1.0;
  private isCanyon = false;
  private isCratered = false;
  private isFlatWater = false;
  private simTime = 0;
  private isMobile: boolean;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  // True 360° camera pose + angular inertia + scroll flight impulse
  public pos = new THREE.Vector3(0, 4.2, 22);
  public yaw = 0;
  public pitch = 0.03;
  private targetYaw = 0;
  private targetPitch = 0.03;
  private velYaw = 0;
  private velPitch = 0;
  private scrollFlightVel = 0;
  private keysPressed = new Set<string>();
  private flightBounds = 48;

  // Lunar spaceplane deployment sequence (active when bodyId === 'moon')
  private lunarPad?: LunarPadRig;
  private spaceplane?: SpaceplaneRig;
  private padGroundY = 0;
  private deployPhase: DeploymentPhase = 'idle';
  private deployTimer = 0;
  private deployPaused = false;
  private deployCameraMode: SpaceplaneCameraMode = 'external';
  private boardedFloat = 0;
  private dustIntensity = 0;
  private gearAmount = 0;
  private doorAmount = 0;
  private stairsAmount = 0;
  private thrustAmount = 0;
  private hasAutoSwitchedFlyby = false;

  constructor(
    bodyId: BodyId,
    maxAnisotropy = 1,
    options?: { isMobile?: boolean; isSoftwareGl?: boolean }
  ) {
    this.bodyId = bodyId;
    this.maxAnisotropy = Math.max(1, maxAnisotropy);
    this.isMobile = Boolean(options?.isMobile);
    this.isSoftwareGl = Boolean(options?.isSoftwareGl);
    this.spec = getEnvironmentSpec(bodyId);
    this.skyPalette = getSkyPalette(bodyId, this.spec);
    this.scene = new THREE.Scene();

    const baseBg = new THREE.Color(this.skyPalette.horizon);
    this.scene.background = baseBg;
    this.fog = new THREE.FogExp2(this.spec.fogColor, this.spec.fogDensity);
    this.scene.fog = this.fog;

    // Primary directional sunlight with sharp shadows on solid worlds (skip shadows on software WebGL)
    this.sunLight = new THREE.DirectionalLight(this.spec.sunColor, this.spec.sunIntensity);
    this.sunLight.position.set(48, 38, 22);
    if (this.spec.hasSolidSurface && !this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      const shSize = this.isMobile ? 1024 : 2048;
      this.sunLight.shadow.mapSize.set(shSize, shSize);
      const d = 58;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 180;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.04;
    }
    this.scene.add(this.sunLight);

    const groundFillHex =
      bodyId === 'mars'
        ? '#5b2e1b'
        : bodyId === 'earth'
          ? '#243a24'
          : bodyId === 'venus'
            ? '#4d3214'
            : '#14151a';
    this.hemiLight = new THREE.HemisphereLight(
      this.spec.ambientColor,
      groundFillHex,
      this.spec.ambientIntensity
    );
    this.scene.add(this.hemiLight);

    this.buildSkyAndBackdrop();

    if (this.spec.hasSolidSurface) {
      this.flightBounds = 48;
      this.buildSolidSurfaceEnvironment();
      if (this.bodyId === 'moon') {
        this.buildLunarSpaceplanePad();
      }
      this.pos.set(0, this.groundHeightAt(0, 20) + 3.4, 20);
      this.targetPitch = 0.03;
      this.pitch = 0.03;
    } else {
      this.flightBounds = 62;
      this.buildAtmosphericFlybyEnvironment();
      this.pos.set(0, 6.2, 24);
      this.targetPitch = -0.04;
      this.pitch = -0.04;
    }
  }

  private buildLunarSpaceplanePad() {
    this.padGroundY = this.groundHeightAt(0, -6);
    this.lunarPad = buildLunarPadAndPassengers(this.padGroundY);
    this.scene.add(this.lunarPad.group);
    this.disposables.push(this.lunarPad);

    this.spaceplane = buildSpaceplaneModel(this.maxAnisotropy);
    this.spaceplane.root.visible = false;
    this.spaceplane.root.position.set(0, this.padGroundY + 46, -90);
    this.scene.add(this.spaceplane.root);
    this.disposables.push(this.spaceplane);
  }

  public deploySpaceplane() {
    if (this.bodyId !== 'moon' || !this.spaceplane || !this.lunarPad) return;
    this.deployPhase = 'approaching';
    this.deployTimer = 0;
    this.deployPaused = false;
    this.boardedFloat = 0;
    this.dustIntensity = 0;
    this.gearAmount = 0;
    this.doorAmount = 0;
    this.stairsAmount = 0;
    this.thrustAmount = 0.9;
    this.hasAutoSwitchedFlyby = false;
    this.spaceplane.root.visible = true;
    this.spaceplane.setGearDeployment(0);
    this.spaceplane.setDoorOpen(0);
    this.spaceplane.setStairsExtended(0);
    this.spaceplane.setThrust(0.9, this.simTime);
    this.lunarPad.updateBoarding(0, this.simTime, true);
    this.targetYaw = 0;
    this.targetPitch = 0;
  }

  public startBoarding() {
    if (this.bodyId !== 'moon' || !this.spaceplane || !this.lunarPad) return;
    if (this.deployPhase === 'idle') {
      this.deploySpaceplane();
      return;
    }
    this.spaceplane.root.visible = true;
    this.spaceplane.root.position.set(0, this.padGroundY + 2.65, -6);
    this.spaceplane.root.rotation.set(0, Math.PI * 0.14, 0);
    this.gearAmount = 1;
    this.doorAmount = 1;
    this.stairsAmount = 1;
    this.thrustAmount = 0.12;
    this.spaceplane.setGearDeployment(1);
    this.spaceplane.setDoorOpen(1);
    this.spaceplane.setStairsExtended(1);
    this.deployPhase = 'boarding';
    this.deployTimer = 0;
    this.deployPaused = false;
    this.boardedFloat = Math.min(this.boardedFloat, 19.9);
  }

  public startTourTakeoff() {
    if (this.bodyId !== 'moon' || !this.spaceplane) return;
    if (this.deployPhase === 'idle') {
      this.deploySpaceplane();
      return;
    }
    this.boardedFloat = 20;
    this.doorAmount = 0;
    this.stairsAmount = 0;
    this.spaceplane.setDoorOpen(0);
    this.spaceplane.setStairsExtended(0);
    this.lunarPad?.updateBoarding(20, this.simTime, false);
    this.deployPhase = 'takeoff';
    this.deployTimer = 0;
    this.deployPaused = false;
    this.thrustAmount = 1;
  }

  public setDeploymentPaused(paused: boolean) {
    this.deployPaused = paused;
  }

  public setFlightCameraMode(mode: SpaceplaneCameraMode) {
    this.deployCameraMode = mode;
    this.targetYaw = 0;
    this.targetPitch = 0;
  }

  public resetDeployment() {
    this.deployPhase = 'idle';
    this.deployTimer = 0;
    this.deployPaused = false;
    this.boardedFloat = 0;
    this.dustIntensity = 0;
    this.gearAmount = 0;
    this.doorAmount = 0;
    this.stairsAmount = 0;
    this.thrustAmount = 0;
    if (this.spaceplane) this.spaceplane.root.visible = false;
    if (this.lunarPad) {
      this.lunarPad.updateDust(0, 0);
      this.lunarPad.updateBoarding(0, 0, false);
    }
    this.resetCamera();
  }

  public getDeploymentSnapshot(): DeploymentSnapshot {
    const stepMeta: Record<DeploymentPhase, { idx: number; label: string; prog: number }> = {
      idle: { idx: 0, label: 'Lunar Pad Ready — Awaiting Spaceplane', prog: 0 },
      approaching: { idx: 1, label: 'Approaching from Lunar Orbit', prog: Math.min(1, this.deployTimer / 3.8) },
      landing: { idx: 3, label: 'Landing Gear Extended · Final Descent', prog: Math.min(1, this.deployTimer / 3.4) },
      touchdown: { idx: 5, label: 'Touchdown Confirmed · Regolith Dust Settling', prog: Math.min(1, this.deployTimer / 2.2) },
      door_opening: { idx: 7, label: 'Cabin Door Opening · Boarding Stairs Extending', prog: Math.min(1, this.deployTimer / 2.4) },
      boarding: { idx: 9, label: 'Passengers Boarding Spacesuits Checked', prog: Math.min(1, this.boardedFloat / 20) },
      closing: { idx: 10, label: 'Doors Securing · Pre-Flight Pressurization', prog: Math.min(1, this.deployTimer / 2.2) },
      takeoff: { idx: 11, label: 'Liftoff · Plasma-Hybrid Ascent', prog: Math.min(1, this.deployTimer / 3.6) },
      tour_flight: { idx: 12, label: 'Orbital Departure · Sightseeing Tour Ready', prog: 1 },
    };
    const meta = stepMeta[this.deployPhase];
    return {
      phase: this.deployPhase,
      stepIndex: meta.idx,
      stepLabel: meta.label,
      boardedCount: Math.min(20, Math.max(0, Math.floor(this.boardedFloat))),
      progress: meta.prog,
      paused: this.deployPaused,
      cameraMode: this.deployCameraMode,
      gearDeployed: this.gearAmount > 0.5,
      doorOpen: this.doorAmount > 0.5,
      stairsExtended: this.stairsAmount > 0.5,
    };
  }

  public groundHeightAt(x: number, z: number): number {
    if (!this.spec.hasSolidSurface) return -18;
    const s = this.heightSeed;
    const base = fbm2(x * 0.03 + s, z * 0.03 - s * 0.5, 4);
    const fine = fbm2(x * 0.11 - s, z * 0.11 + s, 3);
    let h = (base - 0.38) * 10.5 + (fine - 0.5) * 1.85;

    // Surrounding 360° mountain / crater amphitheater rising naturally at horizon
    const r = Math.hypot(x, z);
    if (r > 28) {
      const ridgeNoise = 0.8 + 0.45 * Math.sin(Math.atan2(z, x) * 7.0 + s);
      h += Math.pow((r - 28) / 42, 1.85) * 15.5 * ridgeNoise;
    }

    if (this.isCanyon) {
      // Sculpted Martian flat-topped mesas visible in full 360°
      const mesa = Math.sin(x * 0.052 + 0.4) * Math.cos(z * 0.046 - 0.3);
      const terrace = Math.min(0.62, Math.max(-0.55, mesa));
      h += terrace * 8.6;
    }

    if (this.isCratered) {
      // Multi-crater field around the explorer so looking in any direction reveals authentic bowls
      const craters: Array<[number, number, number, number]> = [
        [16, -22, 16, 4.2],
        [-24, -14, 13, 3.3],
        [22, 16, 12, 2.8],
        [-14, 28, 10, 2.2],
      ];
      for (const [cx, cz, cr, depth] of craters) {
        const cd = Math.hypot(x - cx, z - cz);
        if (cd < cr) {
          const t = cd / cr;
          if (t < 0.72) h -= Math.cos((t / 0.72) * Math.PI * 0.5) * depth;
          else h += Math.sin(((t - 0.72) / 0.28) * Math.PI) * (depth * 0.62);
        }
      }
    }

    if (this.isFlatWater) {
      // Earth alpine valley carved around a meandering river with snow-capped 360° peaks
      const riverCenter = Math.sin(z * 0.042) * 8.2;
      const valleyDist = Math.abs(x - riverCenter);
      const valleyCarve = Math.min(1, valleyDist / 26);
      h = h * (0.28 + valleyCarve * 1.12) + Math.pow(valleyCarve, 1.55) * 14.5 - 1.5;
      if (valleyDist < 4.8) {
        h = -0.85;
      }
    }

    return h;
  }

  private buildSkyAndBackdrop() {
    const pal = this.skyPalette;
    const skyGeo = new THREE.SphereGeometry(320, 40, 28);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uZenithColor: { value: new THREE.Color(pal.zenith) },
        uHorizonColor: { value: new THREE.Color(pal.horizon) },
        uGroundColor: { value: new THREE.Color(pal.ground) },
        uSunDir: { value: new THREE.Vector3(0.32, 0.36, -0.88).normalize() },
        uSunColor: { value: new THREE.Color(pal.sun) },
        uSunSize: { value: pal.sunSize },
        uSunHalo: { value: pal.sunHalo },
        uDayFactor: { value: 1.0 },
        uBandStrength: { value: pal.bandStrength },
        uBandFreq: { value: pal.bandFreq },
        uTime: { value: 0 },
      },
      vertexShader: SKY_DOME_VERTEX_SHADER,
      fragmentShader: SKY_DOME_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.disposables.push(skyGeo, this.skyMat);
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));

    // Full 360° crisp starfield above the horizon
    if (pal.starOpacity > 0.01) {
      const count = this.isMobile ? 1200 : 2000;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const theta = hash2(i, 1.3) * Math.PI * 2;
        const phi = Math.acos(Math.max(0.01, hash2(i, 9.7) * 0.98));
        const rad = 265;
        positions[i * 3] = Math.sin(phi) * Math.cos(theta) * rad;
        positions[i * 3 + 1] = Math.cos(phi) * rad;
        positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * rad;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const starTex = createStarSpriteTexture(this.maxAnisotropy);
      const mat = new THREE.PointsMaterial({
        size: this.bodyId === 'moon' || this.bodyId === 'mercury' ? 2.1 : 1.7,
        map: starTex,
        color: 0xeef4ff,
        transparent: true,
        opacity: pal.starOpacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      this.disposables.push(geo, starTex, mat);
      this.stars = new THREE.Points(geo, mat);
      this.scene.add(this.stars);
    }

    // Magnificent parent planet hanging overhead for every selectable moon (Earthrise on Moon!)
    if (this.spec.isMoon && this.spec.parentKey) {
      const parentMap: Record<
        string,
        { color: number; radius: number; pos: [number, number, number]; ring?: boolean }
      > = {
        earth: { color: 0x3b78c4, radius: 18, pos: [0, 34, -106] },
        jupiter: { color: 0xd4a270, radius: 36, pos: [-16, 30, -116] },
        saturn: { color: 0xdac28a, radius: 28, pos: [-18, 30, -118], ring: true },
        neptune: { color: 0x3d73d8, radius: 26, pos: [-20, 28, -114] },
      };
      const cfg = parentMap[this.spec.parentKey];
      if (cfg) {
        const pGroup = new THREE.Group();
        pGroup.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
        const pGeo = new THREE.SphereGeometry(cfg.radius, 48, 36);
        let pMat: THREE.MeshStandardMaterial;
        if (this.spec.parentKey === 'earth') {
          const earthTex = createMiniEarthTexture();
          this.disposables.push(earthTex);
          pMat = new THREE.MeshStandardMaterial({
            map: earthTex,
            roughness: 0.62,
            fog: false,
          });
          const haloTex = createGlowSpriteTexture(
            'rgba(96,174,255,0.28)',
            'rgba(64,136,240,0.18)',
            'rgba(28,84,210,0.0)'
          );
          const haloMat = new THREE.SpriteMaterial({
            map: haloTex,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            fog: false,
          });
          this.disposables.push(haloTex, haloMat);
          const halo = new THREE.Sprite(haloMat);
          halo.scale.set(cfg.radius * 3.15, cfg.radius * 3.15, 1);
          pGroup.add(halo);
        } else {
          pMat = new THREE.MeshStandardMaterial({
            color: cfg.color,
            roughness: 0.72,
            fog: false,
          });
        }
        this.disposables.push(pGeo, pMat);
        const pMesh = new THREE.Mesh(pGeo, pMat);
        if (this.spec.parentKey === 'earth') {
          pMesh.rotation.y = 0.65;
          this.parentEarthMesh = pMesh;
        }
        pGroup.add(pMesh);

        if (cfg.ring) {
          const rGeo = new THREE.RingGeometry(cfg.radius * 1.32, cfg.radius * 2.28, 72);
          const rMat = new THREE.MeshBasicMaterial({
            color: 0xe6d2a4,
            transparent: true,
            opacity: 0.58,
            side: THREE.DoubleSide,
            fog: false,
          });
          this.disposables.push(rGeo, rMat);
          const ring = new THREE.Mesh(rGeo, rMat);
          ring.rotation.x = Math.PI * 0.4;
          ring.rotation.y = 0.22;
          pGroup.add(ring);
        }
        this.scene.add(pGroup);
      }
    }
  }

  private buildSolidSurfaceEnvironment() {
    let baseHex = '#66635d';
    let altHex = '#a8a298';
    this.heightSeed = 3.2;
    this.isCanyon = false;
    this.isCratered = false;
    this.isFlatWater = false;

    if (this.bodyId === 'mercury') {
      baseHex = '#56534e';
      altHex = '#a49f98';
      this.heightSeed = 1.7;
      this.isCratered = true;
    } else if (this.bodyId === 'venus') {
      baseHex = '#4f3518';
      altHex = '#a37133';
      this.heightSeed = 5.4;
    } else if (this.bodyId === 'mars') {
      baseHex = '#904d2d';
      altHex = '#d18456';
      this.heightSeed = 8.1;
      this.isCanyon = true;
      this.isCratered = true;
    } else if (this.bodyId === 'earth') {
      baseHex = '#2a4f28';
      altHex = '#6d757c';
      this.heightSeed = 11.3;
      this.isFlatWater = true;
    } else if (this.bodyId in MOON_BY_KEY) {
      const m = MOON_BY_KEY[this.bodyId as MoonKey];
      baseHex = m.groundBaseHex;
      altHex = m.groundAltHex;
      this.heightSeed = m.radius * 42.7;
      this.isCratered = m.surfaceType === 'cratered';
    }

    // Displaced high-detail 360° terrain mesh with crisp tileable albedo & bump grain
    const size = 240;
    const segs = this.isMobile ? 84 : 116;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(baseHex);
    const cAlt = new THREE.Color(altHex);
    const cSnow = new THREE.Color('#eef3f8');
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = this.groundHeightAt(x, z);
      pos.setY(i, y);

      const t = THREE.MathUtils.clamp((y + 3.0) / 14.5, 0, 1);
      cTmp.copy(cBase).lerp(cAlt, t);
      if (this.bodyId === 'earth' && y > 5.2) {
        cTmp.lerp(cSnow, THREE.MathUtils.clamp((y - 5.2) / 5.5, 0, 0.85));
      }
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const surfaceMaps = createTerrainSurfaceMaps(this.bodyId, this.maxAnisotropy);
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: surfaceMaps.map,
      bumpMap: surfaceMaps.bumpMap,
      bumpScale: this.bodyId === 'earth' ? 0.24 : 0.42,
      roughness: this.bodyId === 'europa' || this.bodyId === 'enceladus' ? 0.42 : 0.92,
      metalness: this.bodyId === 'mercury' ? 0.08 : 0.02,
    });
    this.disposables.push(geo, surfaceMaps.map, surfaceMaps.bumpMap, terrainMat);
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = !this.isSoftwareGl;
    this.scene.add(terrain);

    // Earth: reflective winding river shader + composite 3-part alpine pine trees + volumetric cumulus canopy + aurora
    if (this.bodyId === 'earth') {
      const riverGeo = new THREE.PlaneGeometry(240, 240, 48, 48);
      riverGeo.rotateX(-Math.PI / 2);
      this.waterMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSunDir: { value: new THREE.Vector3(0.45, 0.55, -0.7).normalize() },
          uSkyColor: { value: new THREE.Color(this.skyPalette.zenith) },
          uHorizonColor: { value: new THREE.Color(this.skyPalette.horizon) },
          uDeepColor: { value: new THREE.Color('#13465e') },
          uShallowColor: { value: new THREE.Color('#2c7d96') },
          uDayFactor: { value: 1.0 },
        },
        vertexShader: WATER_VERTEX_SHADER,
        fragmentShader: WATER_FRAGMENT_SHADER,
        transparent: true,
      });
      this.disposables.push(riverGeo, this.waterMat);
      const river = new THREE.Mesh(riverGeo, this.waterMat);
      river.position.y = -0.35;
      this.scene.add(river);

      // Composite 3-part instanced alpine pine forest (trunk + lower bough + crown)
      const treeCap = this.isMobile ? 160 : 280;
      const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.4, 6);
      const lowerGeo = new THREE.ConeGeometry(1.15, 2.2, 7);
      const crownGeo = new THREE.ConeGeometry(0.78, 2.0, 7);

      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3626, roughness: 0.96 });
      const foliageMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.86,
        flatShading: true,
      });
      this.disposables.push(trunkGeo, lowerGeo, crownGeo, trunkMat, foliageMat);

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCap);
      const lowers = new THREE.InstancedMesh(lowerGeo, foliageMat, treeCap);
      const crowns = new THREE.InstancedMesh(crownGeo, foliageMat, treeCap);
      trunks.castShadow = !this.isSoftwareGl;
      lowers.castShadow = !this.isSoftwareGl;
      crowns.castShadow = !this.isSoftwareGl;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      let placedTrees = 0;
      for (let i = 0; i < 820 && placedTrees < treeCap; i++) {
        const tx = (hash2(i, 6.1) - 0.5) * 124;
        const tz = (hash2(i, 2.9) - 0.5) * 124;
        const riverX = Math.sin(tz * 0.042) * 8.2;
        if (Math.abs(tx - riverX) < 6.4) continue;
        const ty = this.groundHeightAt(tx, tz);
        if (ty < -0.05 || ty > 5.8) continue;

        const sc = 0.78 + hash2(i, 9.2) * 1.1;
        const rotY = hash2(i, 1.7) * Math.PI * 2;
        tint.setHSL(0.31 + (hash2(i, 5.4) - 0.5) * 0.05, 0.34, 0.16 + hash2(i, 7.2) * 0.09);

        dummy.position.set(tx, ty + sc * 0.65, tz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        trunks.setMatrixAt(placedTrees, dummy.matrix);

        dummy.position.set(tx, ty + sc * 2.05, tz);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        lowers.setMatrixAt(placedTrees, dummy.matrix);
        lowers.setColorAt(placedTrees, tint);

        dummy.position.set(tx, ty + sc * 3.35, tz);
        dummy.scale.set(sc * 0.96, sc * 1.04, sc * 0.96);
        dummy.updateMatrix();
        crowns.setMatrixAt(placedTrees, dummy.matrix);
        crowns.setColorAt(placedTrees, tint.clone().offsetHSL(0, 0, 0.03));
        placedTrees++;
      }
      trunks.count = placedTrees;
      lowers.count = placedTrees;
      crowns.count = placedTrees;
      trunks.instanceMatrix.needsUpdate = true;
      lowers.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (lowers.instanceColor) lowers.instanceColor.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      this.scene.add(trunks, lowers, crowns);

      // Volumetric drifting cumulus cloud deck overhead in full 360°
      this.addVolumetricCloudDeck(38, '#c5d8eb', '#ffffff', '#e8f4ff', 0.54, 0.12, 3.2, 0.52);

      // Polar aurora curtain sweeping the northern sky at dusk/night
      const auroraGeo = new THREE.PlaneGeometry(180, 42, 48, 4);
      this.auroraMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uIntensity: { value: 0.65 } },
        vertexShader: AURORA_VERTEX_SHADER,
        fragmentShader: AURORA_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      });
      this.disposables.push(auroraGeo, this.auroraMat);
      const aurora = new THREE.Mesh(auroraGeo, this.auroraMat);
      aurora.position.set(0, 42, -96);
      this.scene.add(aurora);

      // Valley dusk lights that appear cleanly after sunset
      const cityCount = 320;
      const cityPos = new Float32Array(cityCount * 3);
      let placed = 0;
      for (let i = 0; i < 1400 && placed < cityCount; i++) {
        const cx = (hash2(i, 3.1) - 0.5) * 145;
        const cz = (hash2(i, 7.9) - 0.5) * 145;
        const ch = this.groundHeightAt(cx, cz);
        if (ch >= -0.2 && ch <= 2.2) {
          cityPos[placed * 3] = cx;
          cityPos[placed * 3 + 1] = ch + 0.18;
          cityPos[placed * 3 + 2] = cz;
          placed++;
        }
      }
      if (placed > 0) {
        const cityGeo = new THREE.BufferGeometry();
        cityGeo.setAttribute('position', new THREE.BufferAttribute(cityPos.subarray(0, placed * 3), 3));
        const cityTex = createStarSpriteTexture(this.maxAnisotropy);
        const cityMat = new THREE.PointsMaterial({
          size: 0.72,
          map: cityTex,
          color: 0xffd28c,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        this.disposables.push(cityGeo, cityTex, cityMat);
        this.earthCityLights = new THREE.Points(cityGeo, cityMat);
        this.scene.add(this.earthCityLights);
      }
    }

    // Venus glowing volcanic fissures + thick drifting golden sulfuric cloud deck
    if (this.bodyId === 'venus') {
      this.addVolumetricCloudDeck(26, '#8a5d22', '#e2b562', '#ffe0a0', 0.58, 0.24, 4.2, 0.34);
      const lavaSpots: Array<[number, number, number, number]> = [
        [14, -22, 22, 5.5],
        [-28, -12, 16, 4.0],
        [6, 30, 14, 3.8],
      ];
      for (const [lx, lz, w, l] of lavaSpots) {
        const lavaGeo = new THREE.PlaneGeometry(w, l);
        lavaGeo.rotateX(-Math.PI / 2);
        const lavaMat = new THREE.MeshBasicMaterial({
          color: 0xd95b16,
          transparent: true,
          opacity: 0.76,
        });
        this.disposables.push(lavaGeo, lavaMat);
        const lava = new THREE.Mesh(lavaGeo, lavaMat);
        lava.position.set(lx, this.groundHeightAt(lx, lz) + 0.14, lz);
        lava.rotation.y = lx * 0.15;
        this.scene.add(lava);
      }
    }

    if (this.bodyId === 'io') {
      const lavaGeo = new THREE.PlaneGeometry(24, 6);
      lavaGeo.rotateX(-Math.PI / 2);
      const lavaMat = new THREE.MeshBasicMaterial({
        color: 0xff7b1f,
        transparent: true,
        opacity: 0.78,
      });
      this.disposables.push(lavaGeo, lavaMat);
      const lava = new THREE.Mesh(lavaGeo, lavaMat);
      lava.position.set(14, this.groundHeightAt(14, -22) + 0.14, -22);
      this.scene.add(lava);
    }

    // Instanced multi-scale foreground/midground boulders grounded strictly on heightfield
    const rockCount = this.isMobile ? 130 : 220;
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      flatShading: true,
    });
    this.disposables.push(rockGeo, rockMat);
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rocks.castShadow = !this.isSoftwareGl;
    rocks.receiveShadow = !this.isSoftwareGl;

    const dummy = new THREE.Object3D();
    const rTint = new THREE.Color();
    for (let i = 0; i < rockCount; i++) {
      const angle = hash2(i, 2.2) * Math.PI * 2;
      const dist = 5 + hash2(i, 5.7) * 62;
      const rx = Math.cos(angle) * dist;
      const rz = Math.sin(angle) * dist;
      const sx = 0.28 + Math.pow(hash2(i, 8.1), 2.0) * 1.9;
      const sy = sx * (0.45 + hash2(i, 3.3) * 0.68);
      const sz = sx * (0.62 + hash2(i, 7.9) * 0.62);
      const ry = this.groundHeightAt(rx, rz);
      dummy.position.set(rx, ry + sy * 0.22, rz);
      dummy.rotation.set(hash2(i, 1.1) * 3, hash2(i, 4.4) * 3, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);

      rTint.set(baseHex).offsetHSL(0, 0, (hash2(i, 6.9) - 0.35) * 0.14);
      rocks.setColorAt(i, rTint);
    }
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    this.scene.add(rocks);

    // Dynamic atmospheric particles (Mars dust storms, Venus golden haze, Enceladus geysers)
    if (this.bodyId === 'mars' || this.bodyId === 'venus' || this.bodyId === 'enceladus' || this.bodyId === 'titan') {
      const pCount = this.isMobile ? 320 : 620;
      const pPos = new Float32Array(pCount * 3);
      this.dustBaseVelocities = new Float32Array(pCount);
      for (let i = 0; i < pCount; i++) {
        pPos[i * 3] = (hash2(i, 1.2) - 0.5) * 100;
        pPos[i * 3 + 1] = this.bodyId === 'enceladus' ? hash2(i, 2.3) * 28 : 0.8 + hash2(i, 2.3) * 18;
        pPos[i * 3 + 2] = (hash2(i, 3.4) - 0.5) * 100;
        this.dustBaseVelocities[i] = 0.65 + hash2(i, 4.5) * 1.5;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      const pColor =
        this.bodyId === 'mars'
          ? 0xdc9068
          : this.bodyId === 'venus' || this.bodyId === 'titan'
            ? 0xe8b86a
            : 0xe8f4ff;
      const pMat = new THREE.PointsMaterial({
        size: this.bodyId === 'enceladus' ? 0.45 : 0.32,
        color: pColor,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
      });
      this.disposables.push(pGeo, pMat);
      this.dustParticles = new THREE.Points(pGeo, pMat);
      this.scene.add(this.dustParticles);
    }
  }

  private addVolumetricCloudDeck(
    y: number,
    colorA: string,
    colorB: string,
    accent: string,
    opacity: number,
    speed: number,
    bandScale: number,
    threshold: number
  ) {
    const geo = new THREE.PlaneGeometry(360, 360, 1, 1);
    geo.rotateX(y > 0 ? Math.PI / 2 : -Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(colorA) },
        uColorB: { value: new THREE.Color(colorB) },
        uAccent: { value: new THREE.Color(accent) },
        uOpacity: { value: opacity },
        uSpeed: { value: speed },
        uBandScale: { value: bandScale },
        uThreshold: { value: threshold },
        uDayFactor: { value: 1.0 },
      },
      vertexShader: VOLUMETRIC_CLOUD_VERTEX_SHADER,
      fragmentShader: VOLUMETRIC_CLOUD_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.cloudDeckMats.push(mat);
    this.disposables.push(geo, mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = y;
    this.scene.add(mesh);
  }

  private buildAtmosphericFlybyEnvironment() {
    if (this.bodyId === 'sun') {
      // Rolling incandescent photosphere horizon + 5 towering glowing prominence loops
      const deckGeo = new THREE.SphereGeometry(110, 64, 48);
      this.sunPlasmaMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: SUN_VERTEX_SHADER,
        fragmentShader: SUN_FRAGMENT_SHADER,
      });
      this.disposables.push(deckGeo, this.sunPlasmaMat);
      const deck = new THREE.Mesh(deckGeo, this.sunPlasmaMat);
      deck.position.set(0, -118, -12);
      this.scene.add(deck);

      const arches: Array<{ pts: THREE.Vector3[]; radius: number; color: number; opacity: number }> = [
        { pts: [new THREE.Vector3(-34, -14, -46), new THREE.Vector3(-8, 28, -50), new THREE.Vector3(24, -12, -44)], radius: 1.6, color: 0xffa642, opacity: 0.78 },
        { pts: [new THREE.Vector3(-42, -12, -52), new THREE.Vector3(-22, 18, -56), new THREE.Vector3(-2, -14, -50)], radius: 1.0, color: 0xffd278, opacity: 0.65 },
        { pts: [new THREE.Vector3(12, -13, -46), new THREE.Vector3(28, 20, -52), new THREE.Vector3(44, -14, -44)], radius: 1.25, color: 0xff7b28, opacity: 0.6 },
        { pts: [new THREE.Vector3(-56, -16, 12), new THREE.Vector3(-48, 22, -6), new THREE.Vector3(-42, -14, -26)], radius: 1.15, color: 0xff9836, opacity: 0.56 },
        { pts: [new THREE.Vector3(46, -16, 18), new THREE.Vector3(48, 19, -4), new THREE.Vector3(38, -15, -24)], radius: 1.05, color: 0xffb858, opacity: 0.52 },
      ];
      for (const a of arches) {
        const aMat = new THREE.MeshBasicMaterial({
          color: a.color,
          transparent: true,
          opacity: a.opacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const aGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(a.pts), 42, a.radius, 10, false);
        this.plasmaLoopMats.push(aMat);
        this.disposables.push(aGeo, aMat);
        this.scene.add(new THREE.Mesh(aGeo, aMat));
      }

      const coronaTex = createGlowSpriteTexture(
        'rgba(255,152,58,0.48)',
        'rgba(182,66,18,0.22)',
        'rgba(64,16,4,0.0)'
      );
      const coronaMat = new THREE.SpriteMaterial({
        map: coronaTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      this.disposables.push(coronaTex, coronaMat);
      const corona = new THREE.Sprite(coronaMat);
      corona.position.set(0, 6, -64);
      corona.scale.set(190, 106, 1);
      this.scene.add(corona);

      // Rising solar plasma ember particles all around 360°
      const eCount = this.isMobile ? 220 : 420;
      const ePos = new Float32Array(eCount * 3);
      this.dustBaseVelocities = new Float32Array(eCount);
      for (let i = 0; i < eCount; i++) {
        const ang = hash2(i, 1.4) * Math.PI * 2;
        const rad = 14 + hash2(i, 2.8) * 58;
        ePos[i * 3] = Math.cos(ang) * rad;
        ePos[i * 3 + 1] = -8 + hash2(i, 3.6) * 34;
        ePos[i * 3 + 2] = Math.sin(ang) * rad;
        this.dustBaseVelocities[i] = 0.8 + hash2(i, 5.2) * 1.8;
      }
      const eGeo = new THREE.BufferGeometry();
      eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
      const eMat = new THREE.PointsMaterial({
        size: 0.48,
        color: 0xffd07a,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.disposables.push(eGeo, eMat);
      this.dustParticles = new THREE.Points(eGeo, eMat);
      this.scene.add(this.dustParticles);
      return;
    }

    // Stacked volumetric 360° atmospheric cloud decks for Jupiter, Saturn, Uranus, and Neptune
    const paletteMap: Record<
      string,
      { a: string; b: string; accent: string; speed: number; scale: number }
    > = {
      jupiter: { a: '#8c5022', b: '#e3c083', accent: '#fff0c8', speed: 1.0, scale: 9.0 },
      saturn: { a: '#b0915c', b: '#e8d8ad', accent: '#fff6da', speed: 0.56, scale: 7.2 },
      uranus: { a: '#7abdc8', b: '#cdeaf0', accent: '#eefafb', speed: 0.3, scale: 4.5 },
      neptune: { a: '#0c245d', b: '#2b5bb8', accent: '#eaf3ff', speed: 1.9, scale: 7.5 },
    };
    const pal = paletteMap[this.bodyId] ?? paletteMap.jupiter;

    // Lower solid sea, mid translucent billowing layer, high wispy zenith veil
    this.addVolumetricCloudDeck(-15, pal.a, pal.b, pal.accent, 1.0, pal.speed * 0.65, pal.scale, 0.02);
    this.addVolumetricCloudDeck(-5.2, pal.a, pal.b, pal.accent, 0.62, pal.speed * 1.15, pal.scale * 1.15, 0.24);
    this.addVolumetricCloudDeck(42, pal.b, pal.accent, '#ffffff', 0.24, pal.speed * 1.4, pal.scale * 0.7, 0.56);

    // Jupiter: fiery rotating Great Red Spot vortex + overhead god-rays + lightning bursts
    if (this.bodyId === 'jupiter') {
      const spotGeo = new THREE.CircleGeometry(20, 56);
      spotGeo.rotateX(-Math.PI / 2);
      spotGeo.scale(1.55, 1, 0.92);
      const spotMat = new THREE.MeshBasicMaterial({
        color: 0xc24c28,
        transparent: true,
        opacity: 0.66,
        depthWrite: false,
      });
      this.disposables.push(spotGeo, spotMat);
      this.vortexMesh = new THREE.Mesh(spotGeo, spotMat);
      this.vortexMesh.position.set(22, -4.6, -42);
      this.scene.add(this.vortexMesh);

      const rayTex = createGlowSpriteTexture(
        'rgba(255,232,172,0.55)',
        'rgba(222,162,78,0.24)',
        'rgba(182,110,36,0.0)'
      );
      const rayMat = new THREE.SpriteMaterial({
        map: rayTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      this.disposables.push(rayTex, rayMat);
      const godRay = new THREE.Sprite(rayMat);
      godRay.position.set(8, 52, -112);
      godRay.scale.set(140, 92, 1);
      this.scene.add(godRay);

      this.jupiterFlashLight = new THREE.PointLight(0xffe0a8, 0, 160);
      this.jupiterFlashLight.position.set(42, 8, -42);
      this.scene.add(this.jupiterFlashLight);
    }

    // Neptune: Great Dark Spot vortex + arching supersonic white methane cirrus ribbons across zenith
    if (this.bodyId === 'neptune') {
      const darkGeo = new THREE.CircleGeometry(15, 56);
      darkGeo.rotateX(-Math.PI / 2);
      darkGeo.scale(1.65, 1, 0.85);
      const darkMat = new THREE.MeshBasicMaterial({
        color: 0x0a1a4b,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      });
      this.disposables.push(darkGeo, darkMat);
      this.vortexMesh = new THREE.Mesh(darkGeo, darkMat);
      this.vortexMesh.position.set(-18, -4.6, -44);
      this.scene.add(this.vortexMesh);

      const cirrusCurves = [
        [new THREE.Vector3(-82, 24, -84), new THREE.Vector3(-10, 14, -66), new THREE.Vector3(68, 28, -74)],
        [new THREE.Vector3(-64, 10, -76), new THREE.Vector3(8, 22, -70), new THREE.Vector3(74, 12, -80)],
        [new THREE.Vector3(-48, 34, 24), new THREE.Vector3(12, 42, -8), new THREE.Vector3(68, 26, -34)],
      ];
      for (const pts of cirrusCurves) {
        const cGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 42, 1.5, 6, false);
        const cMat = new THREE.MeshBasicMaterial({
          color: 0xeaf4ff,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
          fog: false,
        });
        this.disposables.push(cGeo, cMat);
        this.scene.add(new THREE.Mesh(cGeo, cMat));
      }
    }

    // Saturn: colossal full-360° overhead arched rings + Cassini Division + sparkling icy ring particles!
    if (this.bodyId === 'saturn') {
      const count = this.isMobile ? 480 : 960;
      const shardGeo = new THREE.IcosahedronGeometry(0.42, 0);
      const shardMat = new THREE.MeshStandardMaterial({
        color: 0xf4ebd2,
        roughness: 0.32,
        metalness: 0.14,
        flatShading: true,
        transparent: true,
        opacity: 0.88,
      });
      this.disposables.push(shardGeo, shardMat);
      this.ringParticles = new THREE.InstancedMesh(shardGeo, shardMat, count);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < count; i++) {
        const theta = hash2(i, 1.1) * Math.PI * 2;
        const dist = 16 + hash2(i, 3.3) * 68;
        const py = (hash2(i, 2.2) - 0.5) * 7.5 + 3.5;
        const s = 0.22 + Math.pow(hash2(i, 4.4), 2.4) * 2.0;
        dummy.position.set(Math.cos(theta) * dist, py, Math.sin(theta) * dist);
        dummy.rotation.set(hash2(i, 5.5) * 3, hash2(i, 6.6) * 3, 0);
        dummy.scale.set(s, s * 0.72, s * 1.12);
        dummy.updateMatrix();
        this.ringParticles.setMatrixAt(i, dummy.matrix);
      }
      this.ringParticles.instanceMatrix.needsUpdate = true;
      this.scene.add(this.ringParticles);

      // Full 360° ring arch sweeping right overhead across the zenith sky
      const arcInner = 64;
      const arcOuter = 132;
      const arcGeo = new THREE.RingGeometry(arcInner, arcOuter, 128, 1);
      const arcPos = arcGeo.attributes.position as THREE.BufferAttribute;
      const arcUv = arcGeo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < arcPos.count; i++) {
        const vx = arcPos.getX(i);
        const vy = arcPos.getY(i);
        const r = Math.hypot(vx, vy);
        const t = THREE.MathUtils.clamp((r - arcInner) / (arcOuter - arcInner), 0, 1);
        arcUv.setXY(i, t, 0.5);
      }
      arcUv.needsUpdate = true;
      const arcTex = createRingTexture('saturn', this.maxAnisotropy);
      this.saturnRingArcMat = new THREE.MeshBasicMaterial({
        map: arcTex,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      });
      this.disposables.push(arcGeo, arcTex, this.saturnRingArcMat);
      const arcMesh = new THREE.Mesh(arcGeo, this.saturnRingArcMat);
      arcMesh.position.set(0, -12, -26);
      arcMesh.rotation.x = Math.PI * 0.34;
      arcMesh.rotation.y = -0.22;
      this.scene.add(arcMesh);
    }

    // Uranus: crisp narrow vertical dusty rings slicing straight overhead in 360°
    if (this.bodyId === 'uranus') {
      const rGeo = new THREE.RingGeometry(64, 67.2, 128);
      const rMat = new THREE.MeshBasicMaterial({
        color: 0x3b636e,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        fog: false,
      });
      this.disposables.push(rGeo, rMat);
      const ring = new THREE.Mesh(rGeo, rMat);
      ring.position.set(16, -8, -32);
      ring.rotation.y = Math.PI * 0.48;
      ring.rotation.z = 0.08;
      this.scene.add(ring);
    }

    // Supersonic wind streaks rushing around the explorer on Neptune & Jupiter
    if (this.bodyId === 'neptune' || this.bodyId === 'jupiter') {
      const wCount = this.isMobile ? 220 : 420;
      const wPos = new Float32Array(wCount * 3);
      this.dustBaseVelocities = new Float32Array(wCount);
      for (let i = 0; i < wCount; i++) {
        wPos[i * 3] = (hash2(i, 2.5) - 0.5) * 100;
        wPos[i * 3 + 1] = -2 + hash2(i, 4.1) * 22;
        wPos[i * 3 + 2] = (hash2(i, 6.7) - 0.5) * 100;
        this.dustBaseVelocities[i] = 1.2 + hash2(i, 8.9) * 2.2;
      }
      const wGeo = new THREE.BufferGeometry();
      wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
      const wMat = new THREE.PointsMaterial({
        size: this.bodyId === 'neptune' ? 0.34 : 0.38,
        color: this.bodyId === 'neptune' ? 0xcbe4ff : 0xf0d6b2,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      });
      this.disposables.push(wGeo, wMat);
      this.dustParticles = new THREE.Points(wGeo, wMat);
      this.scene.add(this.dustParticles);
    }
  }

  /**
   * Unrestricted 360° horizontal look + vertical zenith-to-ground tilt with angular inertia.
   */
  public addLookDelta(dx: number, dy: number) {
    const yawStep = -dx * 0.0046;
    const pitchStep = -dy * 0.004;
    this.targetYaw += yawStep;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + pitchStep, -1.48, 1.52);
    // Feed gentle inertia impulse carried smoothly after release
    this.velYaw = THREE.MathUtils.clamp(this.velYaw * 0.5 + yawStep * 22, -4.5, 4.5);
    this.velPitch = THREE.MathUtils.clamp(this.velPitch * 0.5 + pitchStep * 22, -3.2, 3.2);
  }

  /**
   * Scroll-controlled forward/backward flight independent of camera rotation.
   * Returns true if scrolling backward past the outer entry threshold should ascend to orbit.
   */
  public addScrollFlight(deltaY: number, speedMult = 1): boolean {
    const norm = THREE.MathUtils.clamp(deltaY / 120, -2.5, 2.5);
    // Scroll down (positive deltaY) flies forward deeper; scroll up reverses backward
    this.scrollFlightVel = THREE.MathUtils.clamp(
      this.scrollFlightVel + norm * 22 * speedMult,
      -42 * speedMult,
      42 * speedMult
    );
    return deltaY < 0 && this.pos.z >= this.flightBounds - 1.5 && Math.abs(this.yaw % (Math.PI * 2)) < 0.85;
  }

  public setKey(code: string, down: boolean) {
    if (down) this.keysPressed.add(code);
    else this.keysPressed.delete(code);
  }

  public clearKeys() {
    this.keysPressed.clear();
  }

  public resetCamera() {
    this.targetYaw = 0;
    this.velYaw = 0;
    this.velPitch = 0;
    this.scrollFlightVel = 0;
    if (this.spec.hasSolidSurface) {
      this.targetPitch = 0.03;
      this.pos.set(0, this.groundHeightAt(0, 20) + 3.4, 20);
    } else {
      this.targetPitch = -0.04;
      this.pos.set(0, 6.2, 24);
    }
  }

  public getHeadingDegrees(): number {
    const deg = ((-THREE.MathUtils.radToDeg(this.yaw)) % 360 + 360) % 360;
    return Math.round(deg);
  }

  public getPitchDegrees(): number {
    return Math.round(THREE.MathUtils.radToDeg(this.pitch));
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    state: EnvironmentState,
    parallaxX: number,
    parallaxY: number
  ) {
    const animate = !state.paused && !state.reducedMotion;
    const simDt = animate ? dt : 0;
    const speedMult = THREE.MathUtils.clamp(state.cameraSpeed ?? 1, 0.4, 2.5);
    this.simTime += simDt;

    // 1. Update Sun direction, atmospheric sky dome, day/night & fog
    const sunAngle = state.timeOfDay * Math.PI * 2 - Math.PI * 0.5;
    const elevation = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle) * 65;
    const sunY = Math.max(-18, elevation * 65);
    this.sunLight.position.set(sunX, sunY, -42);
    _sunDir.copy(this.sunLight.position).normalize();

    const dayFactor = THREE.MathUtils.clamp((elevation + 0.18) / 0.95, 0, 1);
    const effectiveDay =
      this.bodyId === 'sun'
        ? 1.0
        : this.spec.hasSolidSurface
          ? Math.max(0.08, dayFactor)
          : Math.max(0.42, dayFactor);
    this.sunLight.intensity = THREE.MathUtils.lerp(0.22, this.spec.sunIntensity, effectiveDay);

    if (this.skyMat) {
      this.skyMat.uniforms.uSunDir.value.copy(_sunDir);
      this.skyMat.uniforms.uDayFactor.value = effectiveDay;
      this.skyMat.uniforms.uTime.value = this.simTime;
    }

    const nightSky = new THREE.Color('#02040a');
    this.fog.color.copy(nightSky).lerp(new THREE.Color(this.spec.fogColor), effectiveDay);

    if (this.stars) {
      const baseOp = this.skyPalette.starOpacity;
      (this.stars.material as THREE.PointsMaterial).opacity =
        this.bodyId === 'earth' ? THREE.MathUtils.lerp(0.95, 0.14, dayFactor) : baseOp;
    }
    if (this.parentEarthMesh && simDt > 0) {
      this.parentEarthMesh.rotation.y += simDt * 0.04;
    }

    // 2. Planet-specific environmental simulations
    const wNorm = state.weatherValue / 100;
    if (this.bodyId === 'mars') {
      this.fog.density = 0.004 + wNorm * 0.024;
    } else if (this.bodyId === 'venus') {
      this.fog.density = 0.008 + wNorm * 0.03;
    } else if (this.bodyId === 'earth') {
      if (this.waterMat) {
        this.waterMat.uniforms.uTime.value = this.simTime;
        this.waterMat.uniforms.uSunDir.value.copy(_sunDir);
        this.waterMat.uniforms.uDayFactor.value = effectiveDay;
      }
      if (this.auroraMat) {
        this.auroraMat.uniforms.uTime.value = this.simTime;
        this.auroraMat.uniforms.uIntensity.value =
          (state.secondaryWeatherValue / 100) * THREE.MathUtils.lerp(1.15, 0.35, dayFactor);
      }
      if (this.earthCityLights) {
        (this.earthCityLights.material as THREE.PointsMaterial).opacity = THREE.MathUtils.clamp(
          (1 - dayFactor) * 0.92,
          0,
          0.92
        );
      }
    } else if (this.bodyId === 'saturn') {
      if (this.ringParticles) {
        this.ringParticles.visible = wNorm > 0.05;
        this.ringParticles.rotation.y += simDt * 0.014;
        (this.ringParticles.material as THREE.MeshStandardMaterial).opacity = 0.28 + wNorm * 0.68;
      }
      if (this.saturnRingArcMat) {
        this.saturnRingArcMat.opacity = 0.16 + wNorm * 0.56;
      }
    } else if (this.bodyId === 'uranus') {
      this.fog.density = 0.004 + wNorm * 0.02;
    }

    if (this.sunPlasmaMat) {
      this.sunPlasmaMat.uniforms.uTime.value = this.simTime * (0.6 + wNorm * 0.9);
      for (let i = 0; i < this.plasmaLoopMats.length; i++) {
        this.plasmaLoopMats[i].opacity = 0.48 + 0.24 * Math.sin(this.simTime * 1.4 + i * 1.7);
      }
    }
    for (const mat of this.cloudDeckMats) {
      mat.uniforms.uTime.value = this.simTime * (0.55 + wNorm * 1.15);
      mat.uniforms.uDayFactor.value = effectiveDay;
      if (this.bodyId === 'earth') {
        mat.uniforms.uOpacity.value = 0.1 + wNorm * 0.52;
      }
    }
    if (this.vortexMesh && simDt > 0) {
      this.vortexMesh.rotation.y += simDt * (this.bodyId === 'jupiter' ? 0.18 : -0.26);
      this.vortexMesh.position.x += simDt * (this.bodyId === 'neptune' ? 1.8 : 0.72) * (0.4 + wNorm);
      if (this.vortexMesh.position.x > 68) this.vortexMesh.position.x = -68;
    }
    if (this.jupiterFlashLight && simDt > 0) {
      this.jupiterFlashTimer -= simDt * (0.45 + wNorm * 1.15);
      if (this.jupiterFlashTimer <= 0) {
        this.jupiterFlashLight.intensity = 3.0 + wNorm * 4.8;
        this.jupiterFlashTimer = 1.9 + Math.abs(Math.sin(this.simTime * 3.1)) * 3.4;
      }
      this.jupiterFlashLight.intensity = Math.max(0, this.jupiterFlashLight.intensity - simDt * 9.5);
    }

    // Drifting particles (Mars dust, Venus haze, Enceladus geysers, Neptune/Jupiter wind, Sun embers)
    if (this.dustParticles && this.dustBaseVelocities && simDt > 0) {
      const attr = this.dustParticles.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const speed = (this.bodyId === 'neptune' ? 15 : this.bodyId === 'sun' ? 4.2 : 6.8) * (0.3 + wNorm * 1.4);
      for (let i = 0; i < this.dustBaseVelocities.length; i++) {
        const v = this.dustBaseVelocities[i] * speed * simDt;
        if (this.bodyId === 'enceladus' || this.bodyId === 'sun') {
          arr[i * 3 + 1] += v * 0.65;
          if (arr[i * 3 + 1] > 28) arr[i * 3 + 1] = this.bodyId === 'sun' ? -8 : 0.5;
        } else {
          arr[i * 3] += v;
          if (arr[i * 3] > 50) arr[i * 3] = -50;
        }
      }
      attr.needsUpdate = true;
      (this.dustParticles.material as THREE.PointsMaterial).opacity = 0.16 + wNorm * 0.62;
    }

    // 3. Apply gentle angular inertia when user releases drag/touch
    const inertiaDecay = Math.exp(-5.2 * dt);
    this.targetYaw += this.velYaw * dt;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + this.velPitch * dt, -1.48, 1.52);
    this.velYaw *= inertiaDecay;
    this.velPitch *= inertiaDecay;

    // 4. Independent 360° camera flight OR lunar spaceplane deployment camera
    if (this.bodyId === 'moon' && this.spaceplane && this.lunarPad && this.deployPhase !== 'idle') {
      const seqDt = animate && !this.deployPaused ? dt : 0;
      this.stepLunarDeployment(seqDt, camera);
      return;
    }

    if (state.viewMode === 'cinematic' && animate) {
      const sweep = this.simTime * 0.12 * speedMult;
      this.targetYaw = Math.sin(sweep) * 0.42;
      this.pos.x = Math.sin(sweep * 0.65) * 10;
      this.pos.z = 22 + Math.cos(sweep * 0.55) * 5;
    } else {
      const moveSpeed = 13.5 * speedMult * dt;
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
      _right.crossVectors(_forward, _up).normalize();

      if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) {
        this.pos.addScaledVector(_forward, moveSpeed);
      }
      if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) {
        this.pos.addScaledVector(_forward, -moveSpeed);
      }
      if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) {
        this.pos.addScaledVector(_right, -moveSpeed);
      }
      if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) {
        this.pos.addScaledVector(_right, moveSpeed);
      }

      // Smooth scroll-flight impulse independent of look angle
      if (Math.abs(this.scrollFlightVel) > 0.02) {
        this.pos.addScaledVector(_forward, this.scrollFlightVel * dt);
        this.scrollFlightVel *= Math.exp(-5.0 * dt);
      }

      // Keep camera safely inside sculpted 360° horizon perimeter
      this.pos.x = THREE.MathUtils.clamp(this.pos.x, -this.flightBounds, this.flightBounds);
      this.pos.z = THREE.MathUtils.clamp(this.pos.z, -this.flightBounds, this.flightBounds);
    }

    // Strict camera collision prevention above terrain/cloud deck
    if (this.spec.hasSolidSurface) {
      const floorY = this.groundHeightAt(this.pos.x, this.pos.z);
      this.pos.y = THREE.MathUtils.damp(this.pos.y, floorY + 3.4, 9, dt);
      if (this.pos.y < floorY + 2.2) this.pos.y = floorY + 2.2;
    } else {
      const baseAlt = 6.2 + Math.sin(this.simTime * 0.25) * 0.7;
      this.pos.y = THREE.MathUtils.damp(this.pos.y, baseAlt, 5, dt);
    }

    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 9, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, 9, dt);

    const px = state.cursorLook && !state.reducedMotion ? -parallaxX * 0.06 : 0;
    const py = state.cursorLook && !state.reducedMotion ? parallaxY * 0.045 : 0;

    camera.position.copy(this.pos);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = this.yaw + px;
    camera.rotation.x = THREE.MathUtils.clamp(this.pitch + py, -1.52, 1.54);
    camera.rotation.z = 0;

    const prevFov = camera.fov;
    const desiredFov = THREE.MathUtils.clamp(58 * state.zoomFactor, 32, 76);
    camera.fov = THREE.MathUtils.damp(camera.fov, desiredFov, 7, dt);
    if (Math.abs(camera.fov - prevFov) > 1e-4) {
      camera.updateProjectionMatrix();
    }
  }

  private stepLunarDeployment(dt: number, camera: THREE.PerspectiveCamera) {
    const sp = this.spaceplane!;
    const pad = this.lunarPad!;
    const restY = this.padGroundY + 2.65;
    const padZ = -6;
    const restYaw = Math.PI * 0.14;

    this.deployTimer += dt;

    if (this.deployPhase === 'approaching') {
      const u = THREE.MathUtils.clamp(this.deployTimer / 3.8, 0, 1);
      const ease = 1 - Math.pow(1 - u, 3);
      sp.root.position.set(
        THREE.MathUtils.lerp(-28, 0, ease),
        THREE.MathUtils.lerp(this.padGroundY + 42, restY + 12.5, ease),
        THREE.MathUtils.lerp(-94, padZ - 14, ease)
      );
      sp.root.rotation.set(
        THREE.MathUtils.lerp(-0.18, -0.06, ease),
        THREE.MathUtils.lerp(Math.PI * 0.72, restYaw, ease),
        THREE.MathUtils.lerp(-0.18, 0, ease)
      );
      this.gearAmount = THREE.MathUtils.clamp((u - 0.55) / 0.4, 0, 1);
      this.thrustAmount = THREE.MathUtils.lerp(0.95, 0.55, u);
      this.dustIntensity = 0;
      pad.updateBoarding(0, this.simTime, true);
      if (u >= 1) {
        this.deployPhase = 'landing';
        this.deployTimer = 0;
      }
    } else if (this.deployPhase === 'landing') {
      const u = THREE.MathUtils.clamp(this.deployTimer / 3.4, 0, 1);
      const ease = u * u * (3 - 2 * u);
      sp.root.position.set(
        0,
        THREE.MathUtils.lerp(restY + 12.5, restY, ease),
        THREE.MathUtils.lerp(padZ - 14, padZ, ease)
      );
      sp.root.rotation.set(THREE.MathUtils.lerp(-0.06, 0, ease), restYaw, 0);
      this.gearAmount = 1;
      this.thrustAmount = THREE.MathUtils.lerp(0.55, 0.2, u);
      this.dustIntensity = u > 0.55 ? (u - 0.55) / 0.45 : 0;
      pad.updateBoarding(0, this.simTime, true);
      if (u >= 1) {
        this.deployPhase = 'touchdown';
        this.deployTimer = 0;
      }
    } else if (this.deployPhase === 'touchdown') {
      const u = THREE.MathUtils.clamp(this.deployTimer / 2.2, 0, 1);
      sp.root.position.set(0, restY, padZ);
      sp.root.rotation.set(0, restYaw, 0);
      this.gearAmount = 1;
      this.thrustAmount = THREE.MathUtils.lerp(0.2, 0.04, u);
      this.dustIntensity = Math.max(0, 1 - u * 1.1);
      pad.updateBoarding(0, this.simTime, true);
      if (u >= 1) {
        this.deployPhase = 'door_opening';
        this.deployTimer = 0;
      }
    } else if (this.deployPhase === 'door_opening') {
      const u = THREE.MathUtils.clamp(this.deployTimer / 2.4, 0, 1);
      sp.root.position.set(0, restY, padZ);
      sp.root.rotation.set(0, restYaw, 0);
      this.doorAmount = THREE.MathUtils.clamp(u / 0.5, 0, 1);
      this.stairsAmount = THREE.MathUtils.clamp((u - 0.35) / 0.65, 0, 1);
      this.dustIntensity = 0;
      pad.updateBoarding(0, this.simTime, true);
      if (u >= 1) {
        this.deployPhase = 'boarding';
        this.deployTimer = 0;
      }
    } else if (this.deployPhase === 'boarding') {
      sp.root.position.set(0, restY, padZ);
      sp.root.rotation.set(0, restYaw, 0);
      this.gearAmount = 1;
      this.doorAmount = 1;
      this.stairsAmount = 1;
      this.thrustAmount = 0.08;
      this.dustIntensity = 0;
      // 20 spacesuited passengers board briskly (~7.5 seconds total for full 0/20 -> 20/20)
      this.boardedFloat = Math.min(20, this.boardedFloat + dt * 2.75);
      pad.updateBoarding(this.boardedFloat, this.simTime, true);
      if (this.boardedFloat >= 20) {
        this.deployPhase = 'closing';
        this.deployTimer = 0;
      }
    } else if (this.deployPhase === 'closing') {
      const u = THREE.MathUtils.clamp(this.deployTimer / 2.2, 0, 1);
      sp.root.position.set(0, restY, padZ);
      sp.root.rotation.set(0, restYaw, 0);
      this.stairsAmount = THREE.MathUtils.clamp(1 - u / 0.55, 0, 1);
      this.doorAmount = THREE.MathUtils.clamp(1 - (u - 0.35) / 0.65, 0, 1);
      this.thrustAmount = THREE.MathUtils.lerp(0.1, 0.72, u);
      pad.updateBoarding(20, this.simTime, false);
      if (u >= 1) {
        this.deployPhase = 'takeoff';
        this.deployTimer = 0;
      }
    } else if (this.deployPhase === 'takeoff') {
      const u = THREE.MathUtils.clamp(this.deployTimer / 3.8, 0, 1);
      const ease = u * u;
      sp.root.position.set(
        THREE.MathUtils.lerp(0, 26, ease),
        THREE.MathUtils.lerp(restY, restY + 52, ease),
        THREE.MathUtils.lerp(padZ, padZ - 95, ease)
      );
      sp.root.rotation.set(
        THREE.MathUtils.lerp(0, 0.24, Math.min(1, u * 1.4)),
        THREE.MathUtils.lerp(restYaw, -0.35, ease),
        THREE.MathUtils.lerp(0, -0.22, ease)
      );
      this.gearAmount = THREE.MathUtils.clamp(1 - u * 2.2, 0, 1);
      this.thrustAmount = 1.0;
      this.dustIntensity = Math.max(0, 1 - u * 2.0);
      pad.updateBoarding(20, this.simTime, false);
      if (u >= 1 && !this.hasAutoSwitchedFlyby) {
        this.hasAutoSwitchedFlyby = true;
        this.deployPhase = 'tour_flight';
        this.deployTimer = 0;
      }
    } else if (this.deployPhase === 'tour_flight') {
      // High gentle orbital figure-8 overhead while sightseeing tour controls are ready
      const a = this.simTime * 0.35;
      sp.root.position.set(Math.sin(a) * 24, restY + 26 + Math.sin(a * 2) * 3, padZ - 26 + Math.cos(a) * 14);
      sp.root.rotation.set(0.06, -a + Math.PI * 0.5, -0.18 * Math.cos(a));
      this.gearAmount = 0;
      this.thrustAmount = 0.72;
      this.dustIntensity = 0;
      pad.updateBoarding(20, this.simTime, false);
    }

    sp.setGearDeployment(this.gearAmount);
    sp.setDoorOpen(this.doorAmount);
    sp.setStairsExtended(this.stairsAmount);
    sp.setThrust(this.thrustAmount, this.simTime);
    pad.updateDust(this.dustIntensity, dt);

    // Apply one of the 5 selectable cinematic flight cameras with gentle drag-to-look
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 6, Math.max(dt, 0.016));
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, 6, Math.max(dt, 0.016));
    _planePos.copy(sp.root.position);

    if (this.deployCameraMode === 'cockpit') {
      _camDesired.set(0, 0.45, -7.8).applyEuler(sp.root.rotation).add(_planePos);
      _camTarget.set(0, 0.3, -24).applyEuler(sp.root.rotation).add(_planePos);
    } else if (this.deployCameraMode === 'window') {
      _camDesired.set(-1.35, 0.25, -1.6).applyEuler(sp.root.rotation).add(_planePos);
      _camTarget.set(-18, -1.5, -8).applyEuler(sp.root.rotation).add(_planePos);
    } else if (this.deployCameraMode === 'wide') {
      _camDesired.set(22, this.padGroundY + 11.5, 22);
      _camTarget.copy(_planePos).y = Math.max(this.padGroundY + 2, _planePos.y);
    } else if (this.deployCameraMode === 'flyby') {
      _camDesired.set(-14, this.padGroundY + 6.5, padZ - 14);
      _camTarget.copy(_planePos);
    } else {
      // External tracking camera (shifts slightly closer to port door during boarding!)
      const isBoardingPhase =
        this.deployPhase === 'door_opening' || this.deployPhase === 'boarding' || this.deployPhase === 'closing';
      const distX = isBoardingPhase ? -12.5 : -15;
      const distY = isBoardingPhase ? 5.2 : 6.8;
      const distZ = isBoardingPhase ? 9.5 : 16.5;
      const rotY = this.yaw * 0.85;
      _camDesired.set(
        _planePos.x + Math.cos(rotY) * distX - Math.sin(rotY) * distZ,
        Math.max(this.padGroundY + 2.4, _planePos.y + distY + this.pitch * 4),
        _planePos.z + Math.sin(rotY) * distX + Math.cos(rotY) * distZ
      );
      _camTarget.copy(_planePos);
    }

    _lookOffset.set(Math.sin(this.yaw) * 4, Math.sin(this.pitch) * 3, 0);
    if (this.deployCameraMode !== 'external') {
      _camTarget.add(_lookOffset);
    }

    camera.position.lerp(_camDesired, 0.14);
    camera.lookAt(_camTarget);
    const desiredFov = this.deployCameraMode === 'wide' ? 58 : this.deployCameraMode === 'cockpit' ? 68 : 50;
    if (Math.abs(camera.fov - desiredFov) > 0.1) {
      camera.fov = THREE.MathUtils.damp(camera.fov, desiredFov, 5, Math.max(dt, 0.016));
      camera.updateProjectionMatrix();
    }
  }

  public projectLandmarks(
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number
  ): ProjectedLandmark[] {
    const out: ProjectedLandmark[] = [];
    for (const lm of this.spec.landmarks) {
      _proj.set(lm.pos[0], lm.pos[1], lm.pos[2]);
      _proj.project(camera);
      const sx = (_proj.x * 0.5 + 0.5) * width;
      const sy = (-_proj.y * 0.5 + 0.5) * height;
      const visible =
        _proj.z >= -1 &&
        _proj.z <= 1 &&
        sx > 24 &&
        sx < width - 24 &&
        sy > 72 &&
        sy < height - 86;
      out.push({ ...lm, x: sx, y: sy, visible });
    }
    return out;
  }

  public dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
  }
}

export { PlanetEnvironmentController as EnvironmentScene };
