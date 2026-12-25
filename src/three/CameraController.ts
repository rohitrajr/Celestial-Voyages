import * as THREE from 'three';
import { DESTINATIONS, type DestinationInfo, type PlanetKey } from '../data/destinations';

export interface CameraTargetState {
  radius: number;
  worldPos: THREE.Vector3;
}

const _dirToSun = new THREE.Vector3();
const _sunPos = new THREE.Vector3(0, 0, 0);
const _up = new THREE.Vector3(0, 1, 0);
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

/**
 * Computes orbital camera pose for any destination stop with safe planetary/ring
 * surface clearance (`minSafeDist`) so zooming never clips through globes or rings.
 */
export function computeStopCameraPose(
  stopIndex: number,
  isMobile: boolean,
  smoothedZoom: number,
  userYaw: number,
  userPitch: number,
  getPlanet: (key: PlanetKey) => CameraTargetState | undefined,
  onPrioritizePlanet: (key: PlanetKey) => void,
  outCam: THREE.Vector3,
  outLook: THREE.Vector3
): number {
  const clampedIdx = THREE.MathUtils.clamp(stopIndex, 0, DESTINATIONS.length - 1);
  const dest: DestinationInfo = DESTINATIONS[clampedIdx];

  if (dest.id === 'overview') {
    if (isMobile) {
      outCam.set(50, 50, 198);
      outLook.set(50, 10, 0);
    } else {
      outCam.set(48, 30, 134);
      outLook.set(50, 9.5, 0);
    }
    return 44;
  }

  if (dest.id === 'finale') {
    if (isMobile) {
      outCam.set(54, 62, 152);
      outLook.set(32, -2, 0);
    } else {
      outCam.set(66, 52, 114);
      outLook.set(28, -3, 0);
    }
    return 46;
  }

  if (dest.id === 'asteroid-belt') {
    const beltAngle = 0.16;
    const midR = 46.8;
    const cx = Math.cos(beltAngle) * midR;
    const cz = Math.sin(beltAngle) * midR;
    outCam.set(cx + 3.2, 2.2, cz + 12.5);
    outLook.set(cx - 5.5, 0.2, cz - 14.0);
    return 50;
  }

  const key = dest.planetConfig!.key;
  const runtime = getPlanet(key);
  if (!runtime) {
    outCam.set(0, 12, 40);
    outLook.set(0, 0, 0);
    return 42;
  }

  onPrioritizePlanet(key);
  const r = runtime.radius;
  const p = runtime.worldPos;
  const baseDist = r * dest.cameraDistanceMult * smoothedZoom;
  // Safe minimum standoff keeps Saturn's rings & rocky/gas surfaces completely unclipped
  const minSafeDist = r * (dest.id === 'saturn' ? 1.62 : 1.26);
  const dist = Math.max(minSafeDist, isMobile ? baseDist * 1.32 : baseDist);

  if (dest.id === 'sun') {
    const yaw = 0.42 + userYaw;
    const pitch = 0.16 + userPitch;
    outCam.set(
      Math.sin(yaw) * Math.cos(pitch) * dist,
      Math.sin(pitch) * dist,
      Math.cos(yaw) * Math.cos(pitch) * dist
    );
    outLook.set(isMobile ? 0 : -r * 0.62, isMobile ? -r * 0.28 : 0, 0);
    return 42;
  }

  _dirToSun.subVectors(_sunPos, p).normalize();
  const baseAzimuth = Math.atan2(_dirToSun.x, _dirToSun.z) - 1.02 + userYaw;
  const pitch = THREE.MathUtils.clamp(dest.cameraElevation + userPitch, -0.85, 0.95);
  _v1.set(
    Math.sin(baseAzimuth) * Math.cos(pitch) * dist,
    Math.sin(pitch) * dist,
    Math.cos(baseAzimuth) * Math.cos(pitch) * dist
  );
  outCam.copy(p).add(_v1);

  _v2.subVectors(p, outCam).normalize();
  _v3.crossVectors(_v2, _up).normalize();
  if (isMobile) {
    outLook.copy(p).addScaledVector(_up, -r * 0.45);
  } else {
    outLook.copy(p).addScaledVector(_v3, -r * (dest.id === 'saturn' ? 1.15 : 0.72));
  }
  return 40;
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
