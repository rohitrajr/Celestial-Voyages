import * as THREE from 'three';
import type { PlanetGeometryConfig } from '../data/destinations';
import {
  ATMOSPHERE_FRAGMENT_SHADER,
  ATMOSPHERE_OUTER_FRAGMENT_SHADER,
  ATMOSPHERE_OUTER_VERTEX_SHADER,
  ATMOSPHERE_VERTEX_SHADER,
} from './shaders';

const SUNSET_TINTS: Record<string, string> = {
  earth: '#f5a870',
  mars: '#e88b5a',
  venus: '#f2c16b',
  jupiter: '#e6a66a',
  saturn: '#ebd098',
  uranus: '#b8e8f0',
  neptune: '#7ab2ff',
};

export interface BuiltAtmospherePair {
  innerMesh: THREE.Mesh;
  innerMaterial: THREE.ShaderMaterial;
  outerMesh: THREE.Mesh;
  outerMaterial: THREE.ShaderMaterial;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Reusable PlanetRenderer helper for dual-layer Rayleigh/Mie planetary atmospheres
 * (tight FrontSide limb veil + analytical BackSide oblate horizon halo).
 */
export function buildPlanetAtmosphere(
  cfg: PlanetGeometryConfig,
  sunPosition: THREE.Vector3
): BuiltAtmospherePair | null {
  if (!cfg.hasAtmosphere || !cfg.atmosphereColor) return null;

  const oblate = cfg.oblateness ?? 1.0;
  const sunsetColor = new THREE.Color(SUNSET_TINTS[cfg.key] ?? cfg.atmosphereColor);
  const atmoColor = new THREE.Color(cfg.atmosphereColor);

  const innerRadiusScale = cfg.key === 'earth' ? 1.018 : 1.012;
  const innerGeo = new THREE.SphereGeometry(cfg.radius * innerRadiusScale, 96, 72);
  if (cfg.oblateness) innerGeo.scale(1, cfg.oblateness, 1);

  const innerMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: atmoColor },
      uSunsetColor: { value: sunsetColor },
      uSunPosition: { value: sunPosition },
      uPlanetCenter: { value: new THREE.Vector3() },
      uPlanetRadius: { value: cfg.radius },
      uIntensity: { value: (cfg.atmosphereIntensity ?? 0.85) * 0.72 },
      uPower: { value: Math.max(4.4, (cfg.atmospherePower ?? 3.4) + 1.0) },
    },
    vertexShader: ATMOSPHERE_VERTEX_SHADER,
    fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const outerBandScale =
    cfg.key === 'venus' ? 1.068 : cfg.key === 'earth' ? 1.064 : cfg.key === 'neptune' ? 1.058 : 1.05;
  const shellRadius = cfg.radius * (outerBandScale + 0.02);
  const outerGeo = new THREE.SphereGeometry(shellRadius, 96, 72);

  const outerMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: atmoColor },
      uSunsetColor: { value: sunsetColor },
      uSunPosition: { value: sunPosition },
      uPlanetRadius: { value: cfg.radius * 0.996 },
      uAtmoRadius: { value: cfg.radius * outerBandScale },
      uOblateness: { value: oblate },
      uScaleHeight: { value: cfg.key === 'mars' ? 5.6 : cfg.key === 'earth' ? 4.6 : 4.2 },
      uIntensity: {
        value:
          (cfg.atmosphereIntensity ?? 0.85) *
          (cfg.key === 'earth' ? 0.92 : cfg.key === 'venus' ? 0.82 : 0.72),
      },
    },
    vertexShader: ATMOSPHERE_OUTER_VERTEX_SHADER,
    fragmentShader: ATMOSPHERE_OUTER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });

  return {
    innerMesh: new THREE.Mesh(innerGeo, innerMaterial),
    innerMaterial,
    outerMesh: new THREE.Mesh(outerGeo, outerMaterial),
    outerMaterial,
    disposables: [innerGeo, innerMaterial, outerGeo, outerMaterial],
  };
}
