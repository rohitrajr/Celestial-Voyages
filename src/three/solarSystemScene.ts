import * as THREE from 'three';
import {
  DESTINATIONS,
  PLANET_DESTINATIONS,
  PLANET_KEY_TO_DESTINATION_ID,
  type DestinationId,
  type DestinationInfo,
  type PlanetGeometryConfig,
  type PlanetKey,
} from '../data/destinations';
import {
  MOONS_BY_PARENT,
  MOON_BY_KEY,
  type BodyId,
  type MoonKey,
} from '../data/planetsExtended';
import {
  PlanetEnvironmentController,
  type DeploymentSnapshot,
  type EnvironmentState,
  type ProjectedLandmark,
} from './environmentScene';
import { buildSpaceplaneModel, type SpaceplaneRig } from './SpaceplaneModel';
import type { SpaceplaneCameraMode } from '../data/spaceplaneTours';
import {
  applyCloudMicroDetail,
  applyPlanetMicroDetail,
  getPlanetMicroDetailConfig,
} from './planetDetailShader';
import {
  createAsteroidTexture,
  createEarthTextures,
  createJupiterTextures,
  createMarsTextures,
  createMercuryTextures,
  createMilkyWayBackdropTexture,
  createMoonTextures,
  createNeptuneTextures,
  createRingTexture,
  createSaturnTextures,
  createSolarGlowSpriteTexture,
  createStarSpriteTexture,
  createUranusTextures,
  createVenusTextures,
  type PlanetTextureSet,
} from './proceduralTextures';
import {
  ATMOSPHERE_FRAGMENT_SHADER,
  ATMOSPHERE_OUTER_FRAGMENT_SHADER,
  ATMOSPHERE_OUTER_VERTEX_SHADER,
  ATMOSPHERE_VERTEX_SHADER,
  EARTH_NIGHT_LIGHTS_FRAGMENT_SHADER,
  EARTH_NIGHT_LIGHTS_VERTEX_SHADER,
  RING_FRAGMENT_SHADER,
  RING_VERTEX_SHADER,
  SUN_CORONA_FRAGMENT_SHADER,
  SUN_CORONA_VERTEX_SHADER,
  SUN_FRAGMENT_SHADER,
  SUN_VERTEX_SHADER,
} from './shaders';
import { computeStopCameraPose, easeInOutCubic } from './CameraController';
import { buildPlanetAtmosphere } from './PlanetRenderer';
import { PlanetRotationController, computeOrbitPosition } from './PlanetRotation';
import { PlanetTextureManager } from './TextureLoader';

export {
  ATMOSPHERE_FRAGMENT_SHADER,
  ATMOSPHERE_OUTER_FRAGMENT_SHADER,
  ATMOSPHERE_OUTER_VERTEX_SHADER,
  ATMOSPHERE_VERTEX_SHADER,
};

export interface ProjectedHotspot {
  id: string;
  label: string;
  summary: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface HoverPayload {
  id: BodyId;
  x: number;
  y: number;
  isMoon: boolean;
  targetX: number;
  targetY: number;
  targetRadius: number;
  lockProgress: number; // 0..1 over 1.5s dwell
}

export type SceneMode = 'solar' | 'entering' | 'environment' | 'returning';

export interface SceneCallbacks {
  onHoverChange?: (hover: HoverPayload | null) => void;
  onSelectDestination?: (id: DestinationId) => void;
  onAutoEnterBody?: (id: BodyId) => void;
  onHotspotsUpdate?: (hotspots: ProjectedHotspot[]) => void;
  onLandmarksUpdate?: (landmarks: ProjectedLandmark[]) => void;
  onModeChange?: (mode: SceneMode, fadeAlpha: number, stageLabel: string) => void;
  onEnvironmentZoomDelta?: (delta: number) => void;
  onAscendToOrbit?: () => void;
  onOrientationChange?: (headingDeg: number, pitchDeg: number) => void;
  onDeploymentUpdate?: (snapshot: DeploymentSnapshot) => void;
  onSelectSpaceplane?: () => void;
  onFlybyComplete?: () => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  onReady?: () => void;
}

export interface SceneOptions {
  paused: boolean;
  reducedMotion: boolean;
  showHotspots: boolean;
  scrollProgress: number;
  zoomFactor: number;
  exposure: number;
  flybyDestination: DestinationId | null;
  autoHoverEnter: boolean;
  spinSpeedMultiplier?: number;
  envState: EnvironmentState;
}

interface MoonRuntime {
  key: MoonKey;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  speed: number;
  worldPos: THREE.Vector3;
}

interface PlanetRuntime {
  key: PlanetKey;
  dest: DestinationInfo;
  cfg: PlanetGeometryConfig;
  orbitGroup: THREE.Group;
  tiltGroup: THREE.Group;
  spinGroup: THREE.Group;
  planetMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  cloudsMesh?: THREE.Mesh;
  atmoInnerMat?: THREE.ShaderMaterial;
  ringMaterial?: THREE.ShaderMaterial;
  angle: number;
  worldPos: THREE.Vector3;
  moons?: MoonRuntime[];
}

// Reusable scratch math objects (zero GC per frame)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camPosA = new THREE.Vector3();
const _camPosB = new THREE.Vector3();
const _lookA = new THREE.Vector3();
const _lookB = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _sunPos = new THREE.Vector3(0, 0, 0);
const _up = new THREE.Vector3(0, 1, 0);
const _proj = new THREE.Vector3();
const _dirToSun = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _mouseNdc = new THREE.Vector2();
const _worldNormalCheck = new THREE.Vector3();
const _toCamera = new THREE.Vector3();

const HOVER_LOCK_DURATION_MS = 1500;

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

// Helper aliases delegated to modular CameraController & PlanetRotation
const getOrbitPosition = computeOrbitPosition;

export class SolarSystemEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private callbacks: SceneCallbacks;
  private isSoftwareGl: boolean;

  private planets = new Map<PlanetKey, PlanetRuntime>();
  private moons = new Map<MoonKey, MoonRuntime>();
  private hitMeshes: THREE.Object3D[] = [];
  private sunMaterial!: THREE.ShaderMaterial;
  private sunCoronaMaterials: THREE.ShaderMaterial[] = [];
  private asteroidBelt!: THREE.InstancedMesh;
  private orbitLinesGroup = new THREE.Group();
  private solarSpaceplane?: SpaceplaneRig;
  private solarSpaceplaneHit?: THREE.Mesh;
  private lastDeployEmitTime = 0;
  private raycaster = new THREE.Raycaster();

  // Dedicated active 3D environment scene (lazy-built when entering a world!)
  private envController: PlanetEnvironmentController | null = null;
  private mode: SceneMode = 'solar';
  private transitionElapsed = 0;
  private transitionDuration = 2.6;
  private transitionTarget: BodyId | null = null;
  private transitionStartCam = new THREE.Vector3();
  private transitionStartLook = new THREE.Vector3();
  private lastEmittedMode: SceneMode = 'solar';
  private lastEmittedFade = -1;
  private lastEmittedStage = '';

  private options: SceneOptions;
  private simTime = 0;
  private smoothedProgress = 0;
  private smoothedZoom = 1;
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private lastRaycastTime = 0;
  private lastHotspotEmit = 0;
  private rotationController = new PlanetRotationController();
  private textureManager = new PlanetTextureManager();

  // Magnetic hover dwell tracking
  private hoveredId: BodyId | null = null;
  private hoveredIsMoon = false;
  private hoverStartTime = 0;
  private lastPointerScreenX = 0;
  private lastPointerScreenY = 0;
  private lastEmittedHoverId: BodyId | null = null;
  private lastEmittedHoverX = -999;
  private lastEmittedHoverY = -999;
  private lastEmittedHoverProgress = -1;
  private lastHotspotsEmpty = true;
  private lastHotspotsKey = '';

  // Pointer drag + parallax state
  private isDragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private userYaw = 0;
  private userPitch = 0;
  private targetUserYaw = 0;
  private targetUserPitch = 0;
  private pointerParallaxX = 0;
  private pointerParallaxY = 0;
  private smoothedParallaxX = 0;
  private smoothedParallaxY = 0;

  // Flyby preview state
  private flybyActive = false;
  private flybyElapsed = 0;
  private flybyDuration = 9.5;
  private flybyId: DestinationId | null = null;

  // Bound listeners
  private onResizeBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onPointerLeaveBound: () => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onTouchStartBound: (e: TouchEvent) => void;
  private onTouchMoveBound: (e: TouchEvent) => void;
  private onTouchEndBound: () => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;
  private lastPinchDist = 0;
  private lastHeadingEmit = -1;
  private lastPitchEmit = -999;
  private lastOrientEmitTime = 0;

  private disposables: Array<{ dispose: () => void }> = [];

  constructor(container: HTMLElement, initialOptions: SceneOptions, callbacks: SceneCallbacks = {}) {
    this.container = container;
    this.options = { ...initialOptions };
    this.smoothedProgress = initialOptions.scrollProgress;
    this.smoothedZoom = initialOptions.zoomFactor;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = initialOptions.exposure || 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = false;
    this.renderer.setClearColor(0x030408, 1);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030408);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 1600);
    this.camera.position.set(42, 25, 114);

    this.buildLights();
    this.buildCosmicBackdrop();
    this.buildSun();
    this.buildPlanets();
    this.buildAsteroidBelt();
    this.buildSolarSpaceplane();
    this.scene.add(this.orbitLinesGroup);
    this.enforceMaxAnisotropyOnScene(this.scene);

    this.onResizeBound = this.handleResize.bind(this);
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerUpBound = this.handlePointerUp.bind(this);
    this.onPointerLeaveBound = this.handlePointerLeave.bind(this);
    this.onWheelBound = this.handleWheel.bind(this);
    this.onTouchStartBound = this.handleTouchStart.bind(this);
    this.onTouchMoveBound = this.handleTouchMove.bind(this);
    this.onTouchEndBound = () => {
      this.lastPinchDist = 0;
    };
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost?.();
    };
    this.onContextRestoredBound = () => {
      this.handleResize();
      this.enforceMaxAnisotropyOnScene(this.scene);
      if (this.envController) {
        this.enforceMaxAnisotropyOnScene(this.envController.scene);
      }
      this.callbacks.onContextRestored?.();
    };

    const dom = this.renderer.domElement;
    dom.style.touchAction = 'pan-y';
    dom.style.cursor = 'grab';
    window.addEventListener('resize', this.onResizeBound);
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    dom.addEventListener('pointermove', this.onPointerMoveBound);
    dom.addEventListener('pointerup', this.onPointerUpBound);
    dom.addEventListener('pointerleave', this.onPointerLeaveBound);
    dom.addEventListener('wheel', this.onWheelBound, { passive: false });
    dom.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    dom.addEventListener('touchmove', this.onTouchMoveBound, { passive: false });
    dom.addEventListener('touchend', this.onTouchEndBound, { passive: true });
    dom.addEventListener('webglcontextlost', this.onContextLostBound);
    dom.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.updateSolarCamera(1, true);
    this.renderer.render(this.scene, this.camera);
    this.callbacks.onReady?.();

    this.lastTimestamp = performance.now();
    this.startLoop();
    this.scheduleNextHdUpgrade(1400);
  }

  public updateOptions(next: Partial<SceneOptions>) {
    const prevFlyby = this.options.flybyDestination;
    this.options = { ...this.options, ...next };
    if (next.exposure !== undefined) {
      this.renderer.toneMappingExposure = next.exposure;
    }

    if (next.flybyDestination !== undefined && next.flybyDestination !== prevFlyby) {
      if (next.flybyDestination && next.flybyDestination !== 'overview' && next.flybyDestination !== 'finale') {
        this.flybyActive = true;
        this.flybyElapsed = 0;
        this.flybyId = next.flybyDestination;
      } else {
        this.flybyActive = false;
        this.flybyId = null;
      }
    }
  }

  public enterBody(id: BodyId) {
    if (id === 'overview' || id === 'finale' || id === 'asteroid-belt') return;
    this.clearHover();
    this.flybyActive = false;
    this.transitionTarget = id;
    this.textureManager.prioritize(id as PlanetKey);
    this.textureManager.preloadDestinationAssets(id);
    this.transitionElapsed = 0;
    this.transitionDuration = this.options.reducedMotion ? 0.25 : 0.95;
    this.transitionStartCam.copy(this.camera.position);
    this.getCurrentLookPoint(this.transitionStartLook);
    this.mode = 'entering';
      this.lastHotspotsEmpty = true;
      this.lastHotspotsKey = '';
      this.callbacks.onHotspotsUpdate?.([]);
    this.callbacks.onModeChange?.('entering', 0, 'Approaching Orbital Perimeter');
  }

  public skipTransition() {
    if (this.mode === 'entering' && this.transitionTarget) {
      this.mountEnvironment(this.transitionTarget);
      this.mode = 'environment';
      this.callbacks.onModeChange?.('environment', 0, '');
    } else if (this.mode === 'returning') {
      this.unmountEnvironment();
      this.mode = 'solar';
      this.callbacks.onModeChange?.('solar', 0, '');
    }
  }

  public exitEnvironment() {
    if (this.mode === 'solar' || this.mode === 'returning') return;
    this.mode = 'returning';
    this.transitionElapsed = 0;
    this.transitionDuration = this.options.reducedMotion ? 0.2 : 0.55;
    this.callbacks.onLandmarksUpdate?.([]);
    this.callbacks.onModeChange?.('returning', 0, 'Ascending to Orbit');
  }

  public setEnvironmentKey(code: string, down: boolean) {
    this.envController?.setKey(code, down);
  }

  public clearEnvironmentKeys() {
    this.envController?.clearKeys();
  }

  public resetViewOffsets() {
    this.targetUserYaw = 0;
    this.targetUserPitch = 0;
    this.envController?.resetCamera();
  }

  public deploySpaceplane() {
    this.envController?.deploySpaceplane();
  }

  public startBoarding() {
    this.envController?.startBoarding();
  }

  public startTourTakeoff() {
    this.envController?.startTourTakeoff();
  }

  public setDeploymentPaused(paused: boolean) {
    this.envController?.setDeploymentPaused(paused);
  }

  public setFlightCameraMode(mode: SpaceplaneCameraMode) {
    this.envController?.setFlightCameraMode(mode);
  }

  public resetDeployment() {
    this.envController?.resetDeployment();
  }

  public getDeploymentSnapshot(): DeploymentSnapshot | null {
    return this.envController ? this.envController.getDeploymentSnapshot() : null;
  }

  public capturePng(exposure?: number): string {
    const prev = this.renderer.toneMappingExposure;
    if (exposure !== undefined) this.renderer.toneMappingExposure = exposure;
    const activeScene = this.mode === 'environment' && this.envController ? this.envController.scene : this.scene;
    this.renderer.render(activeScene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    this.renderer.toneMappingExposure = prev;
    return dataUrl;
  }

  private mountEnvironment(id: BodyId) {
    if (this.envController) {
      this.envController.dispose();
      this.envController = null;
    }
    const isMobile = this.container.clientWidth < 768;
    this.envController = new PlanetEnvironmentController(id, this.renderer.capabilities.getMaxAnisotropy(), {
      isMobile,
      isSoftwareGl: this.isSoftwareGl,
    });
    this.enforceMaxAnisotropyOnScene(this.envController.scene);
    this.renderer.domElement.style.touchAction = 'none';
    this.camera.rotation.set(0, 0, 0);
    this.lastHeadingEmit = -1;
    this.lastPitchEmit = -999;
  }

  private unmountEnvironment() {
    if (this.envController) {
      this.envController.dispose();
      this.envController = null;
    }
    this.renderer.domElement.style.touchAction = 'pan-y';
    this.camera.rotation.order = 'XYZ';
    this.camera.fov = 44;
    this.camera.updateProjectionMatrix();
    this.updateSolarCamera(1, true);
  }

  private getCurrentLookPoint(out: THREE.Vector3): THREE.Vector3 {
    const numStops = DESTINATIONS.length - 1;
    const scaled = this.smoothedProgress * numStops;
    const idxA = Math.floor(scaled);
    const idxB = Math.min(numStops, idxA + 1);
    const localT = easeInOutCubic(scaled - idxA);
    this.getStopCameraPose(idxA, _camPosA, _lookA);
    this.getStopCameraPose(idxB, _camPosB, _lookB);
    return out.lerpVectors(_lookA, _lookB, localT);
  }

  private getBodyWorldPosition(id: BodyId, out: THREE.Vector3): { pos: THREE.Vector3; radius: number } {
    if (id in MOON_BY_KEY) {
      const m = this.moons.get(id as MoonKey);
      if (m) {
        m.mesh.getWorldPosition(out);
        return { pos: out, radius: MOON_BY_KEY[id as MoonKey].radius };
      }
    }
    const p = this.planets.get(id as PlanetKey);
    if (p) {
      out.copy(p.worldPos);
      return { pos: out, radius: p.cfg.radius };
    }
    return { pos: out.set(0, 0, 0), radius: 2 };
  }

  private buildLights() {
    const sunLight = new THREE.PointLight(0xfff1d8, 3.35, 0, 0);
    sunLight.position.set(0, 0, 0);
    this.scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(0x4c6294, 0x0e1320, 0.34);
    this.scene.add(hemiLight);
  }

  private buildCosmicBackdrop() {
    const mwTex = createMilkyWayBackdropTexture(this.renderer.capabilities.getMaxAnisotropy());
    this.disposables.push(mwTex);
    const skyGeo = new THREE.SphereGeometry(780, 40, 24);
    const skyMat = new THREE.MeshBasicMaterial({
      map: mwTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.disposables.push(skyGeo, skyMat);
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    const count = 3200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    let seed = 4219;
    const rand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const tmpColor = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const r = 340 + rand() * 380;
      const z = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - z * z));
      positions[i * 3] = Math.cos(theta) * s * r;
      positions[i * 3 + 1] = z * r;
      positions[i * 3 + 2] = Math.sin(theta) * s * r;

      const temp = rand();
      const brightness = 0.42 + Math.pow(rand(), 2.2) * 0.58;
      if (temp < 0.22) tmpColor.setRGB(1.0 * brightness, 0.84 * brightness, 0.68 * brightness);
      else if (temp < 0.65) tmpColor.setRGB(0.95 * brightness, 0.96 * brightness, 1.0 * brightness);
      else tmpColor.setRGB(0.74 * brightness, 0.85 * brightness, 1.0 * brightness);

      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starTex = createStarSpriteTexture(this.renderer.capabilities.getMaxAnisotropy());
    const starMat = new THREE.PointsMaterial({
      size: 1.55,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.disposables.push(starGeo, starMat, starTex);
    this.scene.add(new THREE.Points(starGeo, starMat));
  }

  private buildSun() {
    const sunDest = PLANET_DESTINATIONS.find((d) => d.planetConfig.key === 'sun')!;
    const cfg = sunDest.planetConfig;
    const radius = cfg.radius;

    const orbitGroup = new THREE.Group();
    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = THREE.MathUtils.degToRad(cfg.axialTiltDeg);
    const spinGroup = new THREE.Group();
    orbitGroup.add(tiltGroup);
    tiltGroup.add(spinGroup);

    const sunGeo = new THREE.SphereGeometry(radius, 64, 48);
    this.sunMaterial = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: SUN_VERTEX_SHADER,
      fragmentShader: SUN_FRAGMENT_SHADER,
    });
    this.disposables.push(sunGeo, this.sunMaterial);
    const sunMesh = new THREE.Mesh(sunGeo, this.sunMaterial);
    spinGroup.add(sunMesh);

    const hitGeo = new THREE.SphereGeometry(radius * 1.15, 20, 14);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.disposables.push(hitGeo, hitMat);
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData.bodyId = 'sun' as BodyId;
    hitMesh.userData.isMoon = false;
    orbitGroup.add(hitMesh);
    this.hitMeshes.push(hitMesh);

    const makeCorona = (scale: number, intensity: number) => {
      const geo = new THREE.SphereGeometry(radius * scale, 48, 32);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uIntensity: { value: intensity } },
        vertexShader: SUN_CORONA_VERTEX_SHADER,
        fragmentShader: SUN_CORONA_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
      });
      this.sunCoronaMaterials.push(mat);
      this.disposables.push(geo, mat);
      return new THREE.Mesh(geo, mat);
    };
    orbitGroup.add(makeCorona(1.18, 0.92));
    orbitGroup.add(makeCorona(1.42, 0.42));

    const promGroup = new THREE.Group();
    const promSpecs = [
      { phi: 0.9, theta: 0.4, height: 1.45, span: 0.34, tube: 0.09 },
      { phi: 1.6, theta: -0.7, height: 1.25, span: 0.28, tube: 0.075 },
      { phi: 2.1, theta: 1.5, height: 1.6, span: 0.38, tube: 0.085 },
      { phi: 1.2, theta: 2.6, height: 1.32, span: 0.3, tube: 0.07 },
      { phi: 1.85, theta: -2.2, height: 1.48, span: 0.32, tube: 0.08 },
    ];
    const promMat = new THREE.MeshBasicMaterial({
      color: 0xff8a38,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(promMat);

    for (const spec of promSpecs) {
      const p0 = new THREE.Vector3().setFromSphericalCoords(radius * 0.96, spec.phi - spec.span * 0.5, spec.theta);
      const pMid = new THREE.Vector3().setFromSphericalCoords(radius + spec.height, spec.phi, spec.theta + 0.04);
      const p1 = new THREE.Vector3().setFromSphericalCoords(radius * 0.96, spec.phi + spec.span * 0.5, spec.theta);
      const tubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, pMid, p1]), 24, spec.tube, 8, false);
      this.disposables.push(tubeGeo);
      promGroup.add(new THREE.Mesh(tubeGeo, promMat));
    }
    spinGroup.add(promGroup);

    const glowTex = createSolarGlowSpriteTexture(this.renderer.capabilities.getMaxAnisotropy());
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffd08a,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(glowTex, glowMat);
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.scale.set(radius * 5.2, radius * 4.4, 1);
    orbitGroup.add(glowSprite);

    this.scene.add(orbitGroup);

    this.planets.set('sun', {
      key: 'sun',
      dest: sunDest,
      cfg,
      orbitGroup,
      tiltGroup,
      spinGroup,
      planetMesh: sunMesh,
      hitMesh,
      angle: 0,
      worldPos: new THREE.Vector3(0, 0, 0),
    });
  }

  private buildPlanets() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    // Fast lightweight textures on reload so the solar system opens almost instantaneously
    const bootW = 256;
    const bootH = 128;
    const isSmallScreen = this.container.clientWidth < 768;
    const hdW = this.isSoftwareGl || isSmallScreen ? 512 : 1024;
    const hdH = this.isSoftwareGl || isSmallScreen ? 256 : 512;

    const factories: Record<Exclude<PlanetKey, 'sun'>, (w: number, h: number) => PlanetTextureSet> = {
      mercury: (w, h) => createMercuryTextures(w, h, maxAniso),
      venus: (w, h) => createVenusTextures(w, h, maxAniso),
      earth: (w, h) => createEarthTextures(w, h, maxAniso),
      mars: (w, h) => createMarsTextures(w, h, maxAniso),
      jupiter: (w, h) => createJupiterTextures(w, h, maxAniso),
      saturn: (w, h) => createSaturnTextures(w, h, maxAniso),
      uranus: (w, h) => createUranusTextures(w, h, maxAniso),
      neptune: (w, h) => createNeptuneTextures(w, h, maxAniso),
    };

    const sharedMoonTex = createMoonTextures(256, 128, maxAniso);
    this.disposables.push(sharedMoonTex.map);
    if (sharedMoonTex.normalMap) this.disposables.push(sharedMoonTex.normalMap);

    for (const dest of PLANET_DESTINATIONS) {
      const cfg = dest.planetConfig;
      if (cfg.key === 'sun') continue;

      const orbitGroup = new THREE.Group();
      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.z = THREE.MathUtils.degToRad(cfg.axialTiltDeg);
      const spinGroup = new THREE.Group();
      orbitGroup.add(tiltGroup);
      tiltGroup.add(spinGroup);

      const segs = 180;
      const linePts: THREE.Vector3[] = [];
      for (let i = 0; i < segs; i++) {
        linePts.push(getOrbitPosition(cfg, (i / segs) * Math.PI * 2, new THREE.Vector3()));
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0xbac8e0,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });
      this.disposables.push(lineGeo, lineMat);
      this.orbitLinesGroup.add(new THREE.LineLoop(lineGeo, lineMat));

      const texSet = factories[cfg.key](bootW, bootH);
      let activeTexSet = texSet;

      const sphereGeo = new THREE.SphereGeometry(cfg.radius, 64, 48);
      if (cfg.oblateness) sphereGeo.scale(1, cfg.oblateness, 1);

      const planetMatParams: THREE.MeshStandardMaterialParameters = {
        map: texSet.map,
        roughness: texSet.roughnessMap ? 1.0 : cfg.key === 'mercury' || cfg.key === 'mars' ? 0.92 : 0.78,
        metalness: cfg.key === 'earth' ? 0.08 : 0.02,
        envMapIntensity: cfg.key === 'earth' ? 0.55 : 0.25,
      };
      if (texSet.normalMap) {
        const ns = cfg.key === 'mercury' ? 0.9 : cfg.key === 'mars' ? 0.8 : 0.45;
        planetMatParams.normalMap = texSet.normalMap;
        planetMatParams.normalScale = new THREE.Vector2(ns, ns);
      } else if (texSet.bumpMap) {
        planetMatParams.bumpMap = texSet.bumpMap;
        planetMatParams.bumpScale = cfg.key === 'mercury' ? 0.065 : cfg.key === 'mars' ? 0.055 : 0.03;
      }
      if (texSet.roughnessMap) {
        planetMatParams.roughnessMap = texSet.roughnessMap;
      }
      const planetMat = new THREE.MeshStandardMaterial(planetMatParams);
      applyPlanetMicroDetail(planetMat, getPlanetMicroDetailConfig(cfg.key, cfg.radius));
      this.disposables.push(sphereGeo, planetMat);
      const planetMesh = new THREE.Mesh(sphereGeo, planetMat);
      spinGroup.add(planetMesh);

      let cloudsMesh: THREE.Mesh | undefined;
      let cloudMat: THREE.MeshStandardMaterial | undefined;
      let nightMat: THREE.ShaderMaterial | undefined;
      if (cfg.key === 'earth' && texSet.cloudsMap && texSet.nightMap) {
        const nightGeo = new THREE.SphereGeometry(cfg.radius * 1.003, 48, 32);
        nightMat = new THREE.ShaderMaterial({
          uniforms: { uNightMap: { value: texSet.nightMap }, uSunPosition: { value: _sunPos } },
          vertexShader: EARTH_NIGHT_LIGHTS_VERTEX_SHADER,
          fragmentShader: EARTH_NIGHT_LIGHTS_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        this.disposables.push(nightGeo, nightMat);
        spinGroup.add(new THREE.Mesh(nightGeo, nightMat));

        const cloudGeo = new THREE.SphereGeometry(cfg.radius * 1.015, 48, 32);
        cloudMat = new THREE.MeshStandardMaterial({
          map: texSet.cloudsMap,
          transparent: true,
          opacity: 0.68,
          roughness: 0.95,
          metalness: 0,
          depthWrite: false,
        });
        applyCloudMicroDetail(cloudMat, cfg.radius * 1.015);
        this.disposables.push(cloudGeo, cloudMat);
        cloudsMesh = new THREE.Mesh(cloudGeo, cloudMat);
        tiltGroup.add(cloudsMesh);
      }

      // Track current active textures for clean disposal on shutdown
      this.disposables.push({
        dispose: () => {
          activeTexSet.map.dispose();
          activeTexSet.bumpMap?.dispose();
          activeTexSet.normalMap?.dispose();
          activeTexSet.roughnessMap?.dispose();
          activeTexSet.cloudsMap?.dispose();
          activeTexSet.nightMap?.dispose();
        },
      });

      // Queue seamless non-blocking HD texture upgrade after first paint
      const planetKey = cfg.key;
      const upgradeTask = () => {
        if (this.disposed) return;
        const hdTex = factories[planetKey](hdW, hdH);
        const oldTex = activeTexSet;
        activeTexSet = hdTex;

        planetMat.map = hdTex.map;
        if (hdTex.normalMap) planetMat.normalMap = hdTex.normalMap;
        else if (hdTex.bumpMap) planetMat.bumpMap = hdTex.bumpMap;
        if (hdTex.roughnessMap) planetMat.roughnessMap = hdTex.roughnessMap;
        planetMat.needsUpdate = true;

        if (cloudMat && hdTex.cloudsMap) {
          cloudMat.map = hdTex.cloudsMap;
          cloudMat.needsUpdate = true;
        }
        if (nightMat && hdTex.nightMap) {
          nightMat.uniforms.uNightMap.value = hdTex.nightMap;
        }

        oldTex.map.dispose();
        oldTex.bumpMap?.dispose();
        oldTex.normalMap?.dispose();
        oldTex.roughnessMap?.dispose();
        oldTex.cloudsMap?.dispose();
        oldTex.nightMap?.dispose();
      };
      this.textureManager.enqueue(
        planetKey,
        upgradeTask,
        planetKey === 'earth' || planetKey === 'saturn' || planetKey === 'jupiter' || planetKey === 'mars'
      );

      let atmoInnerMat: THREE.ShaderMaterial | undefined;
      const atmoPair = buildPlanetAtmosphere(cfg, _sunPos);
      if (atmoPair) {
        atmoInnerMat = atmoPair.innerMaterial;
        this.disposables.push(...atmoPair.disposables);
        tiltGroup.add(atmoPair.innerMesh);
        tiltGroup.add(atmoPair.outerMesh);
      }

      let ringMaterial: THREE.ShaderMaterial | undefined;
      if (cfg.ring) {
        const ringGeo = new THREE.RingGeometry(cfg.ring.innerRadius, cfg.ring.outerRadius, 128, 1);
        const ringTex = createRingTexture(cfg.ring.kind, maxAniso);
        ringMaterial = new THREE.ShaderMaterial({
          uniforms: {
            uRingMap: { value: ringTex },
            uSunPosition: { value: _sunPos },
            uPlanetCenter: { value: new THREE.Vector3() },
            uPlanetRadius: { value: cfg.radius * 0.98 },
            uInnerRadius: { value: cfg.ring.innerRadius },
            uOuterRadius: { value: cfg.ring.outerRadius },
            uOpacity: { value: cfg.ring.kind === 'saturn' ? 0.96 : 0.72 },
          },
          vertexShader: RING_VERTEX_SHADER,
          fragmentShader: RING_FRAGMENT_SHADER,
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        this.disposables.push(ringGeo, ringTex, ringMaterial);
        const ringMesh = new THREE.Mesh(ringGeo, ringMaterial);
        ringMesh.rotation.x = Math.PI / 2;
        ringMesh.renderOrder = 2;
        tiltGroup.add(ringMesh);
      }

      // Build all 7 selectable moons orbiting their parent planets!
      const moonDefs = MOONS_BY_PARENT[cfg.key] ?? [];
      const moonRuntimes: MoonRuntime[] = moonDefs.map((md) => {
        const mGeo = new THREE.SphereGeometry(md.radius, 24, 18);
        const moonMatParams: THREE.MeshStandardMaterialParameters = {
          map: sharedMoonTex.map,
          color: new THREE.Color(md.color),
          roughness: md.surfaceType === 'icy' ? 0.5 : 0.92,
          metalness: 0.02,
        };
        if (sharedMoonTex.normalMap) {
          moonMatParams.normalMap = sharedMoonTex.normalMap;
          moonMatParams.normalScale = new THREE.Vector2(0.75, 0.75);
        }
        const mMat = new THREE.MeshStandardMaterial(moonMatParams);
        applyPlanetMicroDetail(mMat, {
          key: `moon-${md.key}`,
          radius: md.radius,
          scale: 32.0,
          bandStretch: 1.0,
          contrast: md.surfaceType === 'icy' ? 0.16 : 0.24,
          bumpStrength: md.surfaceType === 'icy' ? 0.26 : 0.4,
        });
        this.disposables.push(mGeo, mMat);
        const pivot = new THREE.Group();
        pivot.rotation.y = md.initialAngle;
        pivot.rotation.z = THREE.MathUtils.degToRad(md.key === 'moon' ? 5.1 : 1.5);
        const mesh = new THREE.Mesh(mGeo, mMat);
        mesh.position.set(md.orbitDist, 0, 0);
        pivot.add(mesh);

        const mHitGeo = new THREE.SphereGeometry(Math.max(md.radius * 2.1, 0.55), 10, 8);
        const mHitMat = new THREE.MeshBasicMaterial({ visible: false });
        this.disposables.push(mHitGeo, mHitMat);
        const mHit = new THREE.Mesh(mHitGeo, mHitMat);
        mHit.position.copy(mesh.position);
        mHit.userData.bodyId = md.key as BodyId;
        mHit.userData.isMoon = true;
        pivot.add(mHit);
        this.hitMeshes.push(mHit);

        orbitGroup.add(pivot);
        const rt: MoonRuntime = {
          key: md.key,
          pivot,
          mesh,
          hitMesh: mHit,
          speed: md.orbitSpeed,
          worldPos: new THREE.Vector3(),
        };
        this.moons.set(md.key, rt);
        return rt;
      });

      const pickRadius = Math.max(cfg.radius * 1.45, cfg.ring ? cfg.ring.outerRadius * 0.58 : 2.15);
      const hitGeo = new THREE.SphereGeometry(pickRadius, 16, 12);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      this.disposables.push(hitGeo, hitMat);
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData.bodyId = PLANET_KEY_TO_DESTINATION_ID[cfg.key] as BodyId;
      hitMesh.userData.isMoon = false;
      orbitGroup.add(hitMesh);
      this.hitMeshes.push(hitMesh);

      const worldPos = getOrbitPosition(cfg, cfg.initialAngleRad, new THREE.Vector3());
      orbitGroup.position.copy(worldPos);
      if (atmoInnerMat) atmoInnerMat.uniforms.uPlanetCenter.value.copy(worldPos);
      if (ringMaterial) ringMaterial.uniforms.uPlanetCenter.value.copy(worldPos);
      this.scene.add(orbitGroup);

      this.planets.set(cfg.key, {
        key: cfg.key,
        dest,
        cfg,
        orbitGroup,
        tiltGroup,
        spinGroup,
        planetMesh,
        hitMesh,
        cloudsMesh,
        atmoInnerMat,
        ringMaterial,
        angle: cfg.initialAngleRad,
        worldPos,
        moons: moonRuntimes,
      });
    }
  }

  private buildAsteroidBelt() {
    const count = 1200;
    const baseGeo = new THREE.DodecahedronGeometry(1, 0);
    const posAttr = baseGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const k = 0.72 + 0.38 * Math.abs(Math.sin(vx * 3.1 + vy * 2.7 + vz * 1.9));
      posAttr.setXYZ(i, vx * k, vy * k * 0.78, vz * k);
    }
    baseGeo.computeVertexNormals();

    const asteroidTex = createAsteroidTexture(this.renderer.capabilities.getMaxAnisotropy());
    const mat = new THREE.MeshStandardMaterial({
      map: asteroidTex,
      roughness: 0.94,
      metalness: 0.14,
      flatShading: true,
    });
    this.disposables.push(baseGeo, asteroidTex, mat);

    this.asteroidBelt = new THREE.InstancedMesh(baseGeo, mat, count);
    this.asteroidBelt.instanceMatrix.setUsage(THREE.StaticDrawUsage);

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    let seed = 8842;
    const rand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const r = 43.0 + Math.pow(rand(), 0.95) * 7.6;
      const theta = rand() * Math.PI * 2;
      const y = (rand() - 0.5) * 2.2 * Math.pow(rand(), 0.7);
      const sx = 0.06 + Math.pow(rand(), 2.8) * 0.32;
      dummy.position.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
      dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      dummy.scale.set(sx, sx * (0.68 + rand() * 0.52), sx * (0.72 + rand() * 0.5));
      dummy.updateMatrix();
      this.asteroidBelt.setMatrixAt(i, dummy.matrix);
      const tone = 0.48 + rand() * 0.42;
      tint.setRGB(tone * 1.04, tone * 0.97, tone * 0.89);
      this.asteroidBelt.setColorAt(i, tint);
    }
    this.asteroidBelt.instanceMatrix.needsUpdate = true;
    if (this.asteroidBelt.instanceColor) this.asteroidBelt.instanceColor.needsUpdate = true;
    this.asteroidBelt.frustumCulled = false;
    this.scene.add(this.asteroidBelt);
  }

  private buildSolarSpaceplane() {
    const sp = buildSpaceplaneModel(this.renderer.capabilities.getMaxAnisotropy());
    sp.root.scale.setScalar(0.18);
    sp.setGearDeployment(0);
    sp.setThrust(0.85, 0);
    this.disposables.push(sp);
    this.scene.add(sp.root);
    this.solarSpaceplane = sp;

    const hitGeo = new THREE.SphereGeometry(2.8, 12, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.disposables.push(hitGeo, hitMat);
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.userData.isSpaceplane = true;
    sp.root.add(hit);
    this.solarSpaceplaneHit = hit;
    this.hitMeshes.push(hit);
  }

  private enforceMaxAnisotropyOnScene(targetScene: THREE.Scene) {
    PlanetTextureManager.enforceMaxAnisotropy(targetScene, this.renderer);
  }

  private getStopCameraPose(stopIndex: number, outCam: THREE.Vector3, outLook: THREE.Vector3): number {
    return computeStopCameraPose(
      stopIndex,
      this.container.clientWidth < 768,
      this.smoothedZoom,
      this.userYaw,
      this.userPitch,
      (key) => {
        const runtime = this.planets.get(key);
        return runtime ? { radius: runtime.cfg.radius, worldPos: runtime.worldPos } : undefined;
      },
      (key) => this.textureManager.prioritize(key),
      outCam,
      outLook
    );
  }

  private updateSolarCamera(dt: number, instant = false) {
    const numStops = DESTINATIONS.length - 1;
    const targetProgress = THREE.MathUtils.clamp(this.options.scrollProgress, 0, 1);
    const dampingSpeed = this.options.reducedMotion ? 16 : 5.2;

    if (instant) {
      this.smoothedProgress = targetProgress;
      this.smoothedZoom = this.options.zoomFactor;
      this.userYaw = this.targetUserYaw;
      this.userPitch = this.targetUserPitch;
      this.smoothedParallaxX = this.pointerParallaxX;
      this.smoothedParallaxY = this.pointerParallaxY;
    } else {
      this.smoothedProgress = THREE.MathUtils.damp(this.smoothedProgress, targetProgress, dampingSpeed, dt);
      this.smoothedZoom = THREE.MathUtils.damp(this.smoothedZoom, this.options.zoomFactor, 7, dt);
      this.userYaw = THREE.MathUtils.damp(this.userYaw, this.targetUserYaw, 8, dt);
      this.userPitch = THREE.MathUtils.damp(this.userPitch, this.targetUserPitch, 8, dt);
      this.smoothedParallaxX = THREE.MathUtils.damp(this.smoothedParallaxX, this.pointerParallaxX, 3.8, dt);
      this.smoothedParallaxY = THREE.MathUtils.damp(this.smoothedParallaxY, this.pointerParallaxY, 3.8, dt);
    }

    let targetFov = 44;

    if (this.flybyActive && this.flybyId) {
      this.flybyElapsed += this.options.reducedMotion ? dt * 0.4 : dt;
      const u = Math.min(1, this.flybyElapsed / this.flybyDuration);
      const easeU = easeInOutCubic(u);
      const dest = DESTINATIONS.find((d) => d.id === this.flybyId);

      if (dest && dest.planetConfig) {
        const runtime = this.planets.get(dest.planetConfig.key)!;
        const p = runtime.worldPos;
        const r = runtime.cfg.radius;
        const angle = -0.8 + easeU * Math.PI * 1.45;
        const sweepDist = r * (2.55 - Math.sin(u * Math.PI) * 0.65);
        _desiredCamPos.set(
          p.x + Math.sin(angle) * sweepDist,
          p.y + Math.sin(u * Math.PI * 2) * r * 0.48 + r * 0.14,
          p.z + Math.cos(angle) * sweepDist
        );
        _desiredLook.copy(p);
        targetFov = 36 + Math.sin(u * Math.PI) * 6;
      } else {
        const a = 0.04 + easeU * 0.36;
        _desiredCamPos.set(Math.cos(a) * 46.8, Math.sin(u * Math.PI) * 1.8, Math.sin(a) * 46.8);
        _desiredLook.set(Math.cos(a + 0.14) * 46.8, 0, Math.sin(a + 0.14) * 46.8);
        targetFov = 54;
      }

      if (u >= 1) {
        this.flybyActive = false;
        this.flybyId = null;
        this.callbacks.onFlybyComplete?.();
      }
    } else {
      const scaled = this.smoothedProgress * numStops;
      const idxA = Math.floor(scaled);
      const idxB = Math.min(numStops, idxA + 1);
      const localT = easeInOutCubic(scaled - idxA);
      const fovA = this.getStopCameraPose(idxA, _camPosA, _lookA);
      const fovB = this.getStopCameraPose(idxB, _camPosB, _lookB);
      _desiredCamPos.lerpVectors(_camPosA, _camPosB, localT);
      _desiredLook.lerpVectors(_lookA, _lookB, localT);
      const arcBoost = Math.sin(localT * Math.PI);
      if (idxA !== idxB && idxA !== 0 && idxB !== numStops) {
        _desiredCamPos.y += arcBoost * 4.5;
      }
      targetFov = THREE.MathUtils.lerp(fovA, fovB, localT) + arcBoost * 2.2;
    }

    if (!this.options.reducedMotion) {
      const distMag = _desiredCamPos.distanceTo(_desiredLook);
      const parallaxAmp = Math.min(distMag * 0.04, 2.0);
      _desiredCamPos.x += this.smoothedParallaxX * parallaxAmp;
      _desiredCamPos.y += this.smoothedParallaxY * parallaxAmp * 0.6;
    }

    const prevFov = this.camera.fov;
    if (instant) {
      this.camera.position.copy(_desiredCamPos);
      this.camera.fov = targetFov;
    } else {
      const camLambda = this.flybyActive ? 5.5 : 7.2;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _desiredCamPos.x, camLambda, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _desiredCamPos.y, camLambda, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _desiredCamPos.z, camLambda, dt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    }

    if (instant || Math.abs(this.camera.fov - prevFov) > 1e-4) {
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(_desiredLook);
  }

  private emitHoverProgress(now: number) {
    if (!this.hoveredId || this.mode !== 'solar' || !this.callbacks.onHoverChange) return;
    const { pos, radius } = this.getBodyWorldPosition(this.hoveredId, _proj);
    _proj.copy(pos).project(this.camera);
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const sx = (_proj.x * 0.5 + 0.5) * width;
    const sy = (-_proj.y * 0.5 + 0.5) * height;
    const dist = Math.max(0.5, this.camera.position.distanceTo(pos));
    const pxPerUnit = (height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)))) / dist;
    const targetRadius = THREE.MathUtils.clamp(radius * pxPerUnit * 1.18, 28, 170);

    const canAutoEnter = this.options.autoHoverEnter && this.hoveredId !== 'overview' && this.hoveredId !== 'finale';
    const progress = canAutoEnter
      ? Math.min(1, (now - this.hoverStartTime) / HOVER_LOCK_DURATION_MS)
      : 0;

    const moved =
      Math.abs(this.lastPointerScreenX - this.lastEmittedHoverX) > 3 ||
      Math.abs(this.lastPointerScreenY - this.lastEmittedHoverY) > 3;
    const progressChanged = Math.abs(progress - this.lastEmittedHoverProgress) >= 0.025 || (progress >= 1 && this.lastEmittedHoverProgress < 1);
    const idChanged = this.hoveredId !== this.lastEmittedHoverId;

    if (idChanged || moved || progressChanged) {
      this.lastEmittedHoverId = this.hoveredId;
      this.lastEmittedHoverX = this.lastPointerScreenX;
      this.lastEmittedHoverY = this.lastPointerScreenY;
      this.lastEmittedHoverProgress = progress;

      this.callbacks.onHoverChange({
        id: this.hoveredId,
        x: this.lastPointerScreenX,
        y: this.lastPointerScreenY,
        isMoon: this.hoveredIsMoon,
        targetX: sx,
        targetY: sy,
        targetRadius,
        lockProgress: progress,
      });
    }

    if (canAutoEnter && progress >= 1) {
      const target = this.hoveredId;
      this.clearHover();
      this.callbacks.onAutoEnterBody?.(target);
      this.enterBody(target);
    }
  }

  private clearHover() {
    if (this.hoveredId !== null) {
      this.hoveredId = null;
      this.hoveredIsMoon = false;
      this.hoverStartTime = 0;
      this.lastEmittedHoverId = null;
      this.lastEmittedHoverX = -999;
      this.lastEmittedHoverY = -999;
      this.lastEmittedHoverProgress = -1;
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onHoverChange?.(null);
    }
  }

  private emitHotspots(now: number) {
    if (!this.callbacks.onHotspotsUpdate || now - this.lastHotspotEmit < 48) return;
    this.lastHotspotEmit = now;

    if (!this.options.showHotspots || this.flybyActive || this.mode !== 'solar') {
      if (!this.lastHotspotsEmpty) {
        this.lastHotspotsEmpty = true;
        this.lastHotspotsKey = '';
        this.callbacks.onHotspotsUpdate([]);
      }
      return;
    }

    const numStops = DESTINATIONS.length - 1;
    const activeIndex = Math.round(this.options.scrollProgress * numStops);
    const activeDest = DESTINATIONS[activeIndex];
    const distFromStop = Math.abs(this.options.scrollProgress * numStops - activeIndex);

    if (!activeDest || !activeDest.planetConfig || activeDest.hotspots.length === 0 || distFromStop > 0.24) {
      if (!this.lastHotspotsEmpty) {
        this.lastHotspotsEmpty = true;
        this.lastHotspotsKey = '';
        this.callbacks.onHotspotsUpdate([]);
      }
      return;
    }

    const runtime = this.planets.get(activeDest.planetConfig.key);
    if (!runtime) return;

    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const results: ProjectedHotspot[] = [];
    let key = '';
    runtime.spinGroup.updateMatrixWorld(true);

    for (const hs of activeDest.hotspots) {
      const rScale = hs.radiusScale ?? 1.03;
      _proj.set(hs.localDir[0], hs.localDir[1], hs.localDir[2]).normalize();
      _worldNormalCheck.copy(_proj).transformDirection(runtime.spinGroup.matrixWorld).normalize();
      _proj.multiplyScalar(runtime.cfg.radius * rScale);
      runtime.spinGroup.localToWorld(_proj);

      _toCamera.subVectors(this.camera.position, runtime.worldPos).normalize();
      const facing = _worldNormalCheck.dot(_toCamera);

      _proj.project(this.camera);
      const sx = (_proj.x * 0.5 + 0.5) * width;
      const sy = (-_proj.y * 0.5 + 0.5) * height;
      const onScreen = _proj.z < 1 && sx > 24 && sx < width - 24 && sy > 70 && sy < height - 80;
      const visible = onScreen && (facing > -0.05 || (hs.radiusScale ?? 1) > 1.25);

      key += `${hs.id}:${visible ? 1 : 0}:${Math.round(sx)},${Math.round(sy)}|`;
      results.push({
        id: hs.id,
        label: hs.label,
        summary: hs.summary,
        x: sx,
        y: sy,
        visible,
      });
    }

    if (key !== this.lastHotspotsKey) {
      this.lastHotspotsKey = key;
      this.lastHotspotsEmpty = false;
      this.callbacks.onHotspotsUpdate(results);
    }
  }

  private stepSolarSimulation(dt: number) {
    this.simTime = this.rotationController.step(
      dt,
      this.options.paused,
      this.planets.values(),
      this.asteroidBelt ?? null,
      this.sunMaterial ?? null,
      this.sunCoronaMaterials,
      this.options.spinSpeedMultiplier ?? 1
    );

    // Orbit the selectable Celestial A350-S Spaceplane gracefully around Earth / Moon corridor
    if (this.solarSpaceplane) {
      const earth = this.planets.get('earth');
      const anchor = earth ? earth.worldPos : _sunPos;
      const orbAngle = this.simTime * 0.42;
      const orbRadius = earth ? earth.cfg.radius + 3.2 : 16;
      this.solarSpaceplane.root.position.set(
        anchor.x + Math.cos(orbAngle) * orbRadius,
        anchor.y + 0.65 + Math.sin(orbAngle * 2) * 0.45,
        anchor.z + Math.sin(orbAngle) * orbRadius
      );
      this.solarSpaceplane.root.rotation.set(0.08, -orbAngle, -0.22);
      this.solarSpaceplane.setThrust(0.75, this.simTime);
    }
  }

  private emitModeState(mode: SceneMode, fade: number, stage: string) {
    if (
      mode !== this.lastEmittedMode ||
      Math.abs(fade - this.lastEmittedFade) > 0.02 ||
      stage !== this.lastEmittedStage
    ) {
      this.lastEmittedMode = mode;
      this.lastEmittedFade = fade;
      this.lastEmittedStage = stage;
      this.callbacks.onModeChange?.(mode, fade, stage);
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
      this.lastTimestamp = now;

      this.smoothedParallaxX = THREE.MathUtils.damp(this.smoothedParallaxX, this.pointerParallaxX, 4.5, dt);
      this.smoothedParallaxY = THREE.MathUtils.damp(this.smoothedParallaxY, this.pointerParallaxY, 4.5, dt);

      if (this.mode === 'solar') {
        this.stepSolarSimulation(dt);
        this.updateSolarCamera(dt, false);
        this.renderer.render(this.scene, this.camera);
        this.emitHoverProgress(now);
        this.emitHotspots(now);
      } else if (this.mode === 'entering' && this.transitionTarget) {
        // Keep full consistent axial rotation independent of cinematic approach & zoom
        this.stepSolarSimulation(dt);
        this.transitionElapsed += dt;
        const u = Math.min(1, this.transitionElapsed / this.transitionDuration);
        const ease = easeInOutCubic(u);
        const { pos, radius } = this.getBodyWorldPosition(this.transitionTarget, _v1);

        _v2.subVectors(this.transitionStartCam, pos);
        if (_v2.lengthSq() > 1e-6) _v2.normalize();
        else _v2.set(0, 0, 1);
        const closePos = _v3.copy(pos).addScaledVector(_v2, radius * 1.18);
        this.camera.position.lerpVectors(this.transitionStartCam, closePos, ease);
        this.camera.fov = THREE.MathUtils.lerp(42, 32, ease);
        this.camera.updateProjectionMatrix();
        _lookA.lerpVectors(this.transitionStartLook, pos, Math.min(1, ease * 1.5));
        this.camera.lookAt(_lookA);

        const fade = u < 0.72 ? 0 : (u - 0.72) / 0.28;
        const stage =
          u < 0.35
            ? 'Locking onto Target Trajectory'
            : u < 0.72
              ? 'Approaching Atmospheric Interface'
              : 'Entering Local Environment';
        this.emitModeState('entering', fade, stage);
        this.renderer.render(this.scene, this.camera);

        if (u >= 1) {
          this.mountEnvironment(this.transitionTarget);
          this.mode = 'environment';
          this.emitModeState('environment', 0, '');
        }
      } else if (this.mode === 'environment' && this.envController) {
        this.envController.update(
          dt,
          this.camera,
          this.options.envState,
          this.smoothedParallaxX,
          this.smoothedParallaxY
        );
        this.renderer.render(this.envController.scene, this.camera);
        if (this.callbacks.onLandmarksUpdate && now - this.lastHotspotEmit > 36) {
          this.lastHotspotEmit = now;
          const list = this.envController.projectLandmarks(
            this.camera,
            this.container.clientWidth,
            this.container.clientHeight
          );
          this.callbacks.onLandmarksUpdate(list);
        }
        if (this.callbacks.onOrientationChange && now - this.lastOrientEmitTime > 90) {
          const hd = this.envController.getHeadingDegrees();
          const pt = this.envController.getPitchDegrees();
          if (hd !== this.lastHeadingEmit || pt !== this.lastPitchEmit) {
            this.lastHeadingEmit = hd;
            this.lastPitchEmit = pt;
            this.lastOrientEmitTime = now;
            this.callbacks.onOrientationChange(hd, pt);
          }
        }
        if (this.callbacks.onDeploymentUpdate && now - this.lastDeployEmitTime > 120) {
          this.lastDeployEmitTime = now;
          this.callbacks.onDeploymentUpdate(this.envController.getDeploymentSnapshot());
        }
      } else if (this.mode === 'returning') {
        this.transitionElapsed += dt;
        const u = Math.min(1, this.transitionElapsed / this.transitionDuration);
        const fade = u < 0.5 ? u * 2 : 1 - (u - 0.5) * 2;
        if (u >= 0.5 && this.envController) {
          this.unmountEnvironment();
        }
        this.emitModeState('returning', fade, 'Ascending to Orbit');
        const activeScene = this.envController ? this.envController.scene : this.scene;
        this.renderer.render(activeScene, this.camera);

        if (u >= 1) {
          this.mode = 'solar';
          this.emitModeState('solar', 0, '');
        }
      }

      if (this.isSoftwareGl) {
        this.scheduleAfterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) this.scheduleAfterDraw(tick);
    else this.frameId = requestAnimationFrame(tick);
  }

  private scheduleAfterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 36);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height);
  }

  private handlePointerDown(e: PointerEvent) {
    this.isDragging = true;
    this.dragMoved = false;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.renderer.domElement.style.cursor = 'grabbing';
  }

  private handlePointerMove(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.lastPointerScreenX = e.clientX;
    this.lastPointerScreenY = e.clientY;
    this.pointerParallaxX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerParallaxY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

    if (this.isDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      if (Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY) > 5) {
        this.dragMoved = true;
      }

      if (this.mode === 'environment' && this.envController) {
        this.envController.addLookDelta(dx, dy);
      } else {
        this.targetUserYaw -= dx * 0.0065;
        this.targetUserPitch = THREE.MathUtils.clamp(this.targetUserPitch + dy * 0.005, -0.75, 0.75);
      }
      return;
    }

    if (this.mode !== 'solar') return;

    const now = performance.now();
    if (now - this.lastRaycastTime < 45) return;
    this.lastRaycastTime = now;

    _mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_mouseNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    if (hits.length > 0) {
      const hitObj = hits[0].object;
      if (hitObj.userData.isSpaceplane) {
        this.clearHover();
        this.renderer.domElement.style.cursor = 'pointer';
        return;
      }
      const id = hitObj.userData.bodyId as BodyId;
      const isMoon = Boolean(hitObj.userData.isMoon);
      if (this.hoveredId !== id) {
        this.hoveredId = id;
        this.hoveredIsMoon = isMoon;
        this.hoverStartTime = now;
        this.renderer.domElement.style.cursor = 'crosshair';
      }
    } else {
      this.clearHover();
    }
  }

  private handlePointerUp(e: PointerEvent) {
    if (!this.isDragging) return;
    this.isDragging = false;
    this.renderer.domElement.style.cursor = this.hoveredId ? 'crosshair' : 'grab';

    if (!this.dragMoved && this.mode === 'solar') {
      const rect = this.renderer.domElement.getBoundingClientRect();
      _mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(_mouseNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        if (hitObj.userData.isSpaceplane) {
          this.clearHover();
          this.callbacks.onSelectSpaceplane?.();
          return;
        }
        const id = hitObj.userData.bodyId as BodyId;
        const isMoon = Boolean(hitObj.userData.isMoon);
        this.clearHover();
        if (isMoon) {
          this.callbacks.onAutoEnterBody?.(id);
          this.enterBody(id);
        } else {
          const destId = id as DestinationId;
          // If already focused on that planet, clicking enters its environment directly!
          const activeIdx = Math.round(this.options.scrollProgress * (DESTINATIONS.length - 1));
          const activeDest = DESTINATIONS[activeIdx];
          if (activeDest?.id === destId) {
            this.callbacks.onAutoEnterBody?.(destId);
            this.enterBody(destId);
          } else {
            this.callbacks.onSelectDestination?.(destId);
          }
        }
      }
    }
  }

  private handlePointerLeave() {
    this.clearHover();
  }

  private handleWheel(e: WheelEvent) {
    if (this.mode !== 'environment' || !this.envController) return;
    e.preventDefault();
    const shouldAscend = this.envController.addScrollFlight(
      e.deltaY,
      this.options.envState.cameraSpeed ?? 1
    );
    if (shouldAscend) {
      this.callbacks.onAscendToOrbit?.();
    }
  }

  private handleTouchStart(e: TouchEvent) {
    if (this.mode === 'environment' && e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      this.lastPinchDist = Math.hypot(dx, dy);
    }
  }

  private handleTouchMove(e: TouchEvent) {
    if (this.mode !== 'environment' || e.touches.length !== 2) return;
    e.preventDefault();
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const dist = Math.hypot(dx, dy);
    if (this.lastPinchDist > 12) {
      const delta = (this.lastPinchDist - dist) * 0.0032;
      if (Math.abs(delta) > 0.003) {
        this.callbacks.onEnvironmentZoomDelta?.(delta);
      }
    }
    this.lastPinchDist = dist;
  }

  private scheduleNextHdUpgrade(delayMs = 1400) {
    this.textureManager.startQueue(() => {
      // Textures created by factories already apply maxAniso; avoid full-scene traversal hitches.
    }, delayMs);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.textureManager.dispose();

    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.onResizeBound);
    dom.removeEventListener('pointerdown', this.onPointerDownBound);
    dom.removeEventListener('pointermove', this.onPointerMoveBound);
    dom.removeEventListener('pointerup', this.onPointerUpBound);
    dom.removeEventListener('pointerleave', this.onPointerLeaveBound);
    dom.removeEventListener('wheel', this.onWheelBound);
    dom.removeEventListener('touchstart', this.onTouchStartBound);
    dom.removeEventListener('touchmove', this.onTouchMoveBound);
    dom.removeEventListener('touchend', this.onTouchEndBound);
    dom.removeEventListener('webglcontextlost', this.onContextLostBound);
    dom.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    if (this.envController) {
      this.envController.dispose();
      this.envController = null;
    }
    for (const item of this.disposables) item.dispose();
    this.disposables = [];

    this.renderer.dispose();
    if (dom.parentNode === this.container) this.container.removeChild(dom);
  }
}
