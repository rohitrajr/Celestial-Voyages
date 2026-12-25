import type * as THREE from 'three';
import type { PlanetGeometryConfig, PlanetKey } from '../data/destinations';

export interface RotatablePlanet {
  key: PlanetKey;
  cfg: PlanetGeometryConfig;
  orbitGroup: THREE.Group;
  spinGroup: THREE.Group;
  cloudsMesh?: THREE.Mesh;
  atmoInnerMat?: THREE.ShaderMaterial;
  ringMaterial?: THREE.ShaderMaterial;
  angle: number;
  worldPos: THREE.Vector3;
  moons?: Array<{
    pivot: THREE.Group;
    mesh: THREE.Mesh;
    speed: number;
  }>;
}

/**
 * Computes heliocentric elliptical orbital position with inclination.
 * Pure math with zero allocation — writes directly into `out`.
 */
export function computeOrbitPosition(
  cfg: PlanetGeometryConfig,
  angle: number,
  out: THREE.Vector3
): THREE.Vector3 {
  if (cfg.orbitRadius <= 0) return out.set(0, 0, 0);
  const ecc = cfg.orbitEccentricity ?? 0;
  const inc = ((cfg.orbitInclinationDeg ?? 0) * Math.PI) / 180;
  const a = cfg.orbitRadius;
  const b = a * Math.sqrt(Math.max(0.1, 1 - ecc * ecc));
  const x = Math.cos(angle) * a;
  const zFlat = Math.sin(angle) * b;
  const y = Math.sin(angle) * a * Math.sin(inc);
  const z = zFlat * Math.cos(inc);
  return out.set(x, y, z);
}

const DEFAULT_SPIN_MULTIPLIER = 6.0;
const DEFAULT_ORBIT_MULTIPLIER = 2.0;

/**
 * Dedicated elapsed-time planetary rotation controller.
 * Keeps every world rotating around its true tilted axis (including retrograde
 * Venus & Uranus) regardless of camera distance, zoom, hover, entry transition,
 * or reducedMotion. Only explicit `paused` stops axial spin.
 */
export class PlanetRotationController {
  public elapsed = 0;

  public step(
    dt: number,
    paused: boolean,
    planets: Iterable<RotatablePlanet>,
    asteroidBelt: THREE.InstancedMesh | null,
    sunMaterial: THREE.ShaderMaterial | null,
    sunCoronaMaterials: THREE.ShaderMaterial[],
    spinMultiplier = 1
  ): number {
    const simDt = paused ? 0 : dt;
    const spinScale = DEFAULT_SPIN_MULTIPLIER * spinMultiplier;
    this.elapsed += simDt;

    if (sunMaterial?.uniforms?.uTime) {
      sunMaterial.uniforms.uTime.value = this.elapsed;
    }
    for (const mat of sunCoronaMaterials) {
      if (mat.uniforms?.uTime) {
        mat.uniforms.uTime.value = this.elapsed;
      }
    }

    if (asteroidBelt) {
      // Orbit 12x faster than Earth's orbital speed in the same prograde direction (+X -> +Z)
      const earthOrbitSpeed = 0.012 * DEFAULT_ORBIT_MULTIPLIER;
      const asteroidSpeed = earthOrbitSpeed * 12;
      asteroidBelt.rotation.y -= simDt * asteroidSpeed * spinMultiplier;
    }

    for (const p of planets) {
      if (p.key === 'sun') {
        p.spinGroup.rotation.y += simDt * p.cfg.rotationSpeed * spinScale;
        continue;
      }

      p.angle += simDt * p.cfg.orbitSpeed * DEFAULT_ORBIT_MULTIPLIER;
      computeOrbitPosition(p.cfg, p.angle, p.worldPos);
      p.orbitGroup.position.copy(p.worldPos);
      // Elapsed-time spin respects retrograde negative rotationSpeed (Venus & Uranus)
      p.spinGroup.rotation.y += simDt * p.cfg.rotationSpeed * spinScale;

      if (p.cloudsMesh) {
        p.cloudsMesh.rotation.y += simDt * 0.145 * spinScale;
      }
      if (p.atmoInnerMat?.uniforms?.uPlanetCenter) {
        p.atmoInnerMat.uniforms.uPlanetCenter.value.copy(p.worldPos);
      }
      if (p.ringMaterial?.uniforms?.uPlanetCenter) {
        p.ringMaterial.uniforms.uPlanetCenter.value.copy(p.worldPos);
      }
      if (p.moons) {
        for (const moon of p.moons) {
          moon.pivot.rotation.y += simDt * moon.speed * Math.max(1, spinMultiplier * 0.65);
          moon.mesh.rotation.y += simDt * 0.25 * spinScale;
        }
      }
    }

    return this.elapsed;
  }
}
