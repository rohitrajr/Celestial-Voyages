import type * as THREE from 'three';

export interface PlanetMicroDetailConfig {
  key: string;
  radius: number;
  /** Base object-space noise frequency */
  scale: number;
  /** Vertical stretch (>1 creates horizontal atmospheric bands for gas/ice giants) */
  bandStretch: number;
  /** Signed albedo relief strength when fully zoomed in */
  contrast: number;
  /** Screen-space derivative micro-normal bump strength (0 for gas giants) */
  bumpStrength: number;
  /** Dampens detail on Earth-style blue ocean pixels */
  isOceanWorld?: boolean;
}

const MICRO_NOISE_GLSL = `
float cvHash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float cvNoise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(cvHash31(i + vec3(0.0, 0.0, 0.0)), cvHash31(i + vec3(1.0, 0.0, 0.0)), f.x),
      mix(cvHash31(i + vec3(0.0, 1.0, 0.0)), cvHash31(i + vec3(1.0, 1.0, 0.0)), f.x),
      f.y
    ),
    mix(
      mix(cvHash31(i + vec3(0.0, 0.0, 1.0)), cvHash31(i + vec3(1.0, 0.0, 1.0)), f.x),
      mix(cvHash31(i + vec3(0.0, 1.0, 1.0)), cvHash31(i + vec3(1.0, 1.0, 1.0)), f.x),
      f.y
    ),
    f.z
  );
}

float cvFbmMicro(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 4; i++) {
    v += a * cvNoise3(p);
    p = p * 2.14 + vec3(7.3, 13.1, 4.7);
    a *= 0.48;
  }
  return v;
}

float cvRidgeMicro(vec3 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(cvNoise3(p) * 2.0 - 1.0);
    v += a * n * n;
    p = p * 2.25 + vec3(11.1, 5.7, 8.3);
    a *= 0.48;
  }
  return v;
}
`;

export function getPlanetMicroDetailConfig(key: string, radius: number): PlanetMicroDetailConfig {
  switch (key) {
    case 'mercury':
      return { key, radius, scale: 38.0, bandStretch: 1.0, contrast: 0.34, bumpStrength: 0.56 };
    case 'venus':
      return { key, radius, scale: 22.0, bandStretch: 2.3, contrast: 0.2, bumpStrength: 0.0 };
    case 'earth':
      return {
        key,
        radius,
        scale: 34.0,
        bandStretch: 1.0,
        contrast: 0.28,
        bumpStrength: 0.44,
        isOceanWorld: true,
      };
    case 'mars':
      return { key, radius, scale: 36.0, bandStretch: 1.0, contrast: 0.34, bumpStrength: 0.56 };
    case 'jupiter':
      return { key, radius, scale: 26.0, bandStretch: 4.4, contrast: 0.26, bumpStrength: 0.0 };
    case 'saturn':
      return { key, radius, scale: 24.0, bandStretch: 4.8, contrast: 0.18, bumpStrength: 0.0 };
    case 'uranus':
      return { key, radius, scale: 20.0, bandStretch: 3.4, contrast: 0.12, bumpStrength: 0.0 };
    case 'neptune':
      return { key, radius, scale: 24.0, bandStretch: 3.8, contrast: 0.22, bumpStrength: 0.0 };
    default:
      return { key, radius, scale: 34.0, bandStretch: 1.0, contrast: 0.3, bumpStrength: 0.48 };
  }
}

/**
 * Injects distance-aware, seamless 3D object-space micro-detail and micro-bump
 * into a MeshStandardMaterial so zoomed-in planets and moons remain razor sharp
 * past the base equirectangular texture magnification limit.
 */
export function applyPlanetMicroDetail(
  material: THREE.MeshStandardMaterial,
  cfg: PlanetMicroDetailConfig
) {
  material.customProgramCacheKey = () => `cv-micro-${cfg.key}-${cfg.isOceanWorld ? 'ocean' : 'dry'}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMicroScale = { value: cfg.scale };
    shader.uniforms.uMicroBandStretch = { value: cfg.bandStretch };
    shader.uniforms.uMicroContrast = { value: cfg.contrast };
    shader.uniforms.uMicroRadius = { value: cfg.radius };
    shader.uniforms.uMicroBump = { value: cfg.bumpStrength };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vCvLocalPos;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvCvLocalPos = normalize(position);`
      );

    const oceanDampen = cfg.isOceanWorld
      ? `
        float cvOceanMask = smoothstep(0.05, 0.22, diffuseColor.b - diffuseColor.r * 1.15);
        cvDetailScale *= mix(1.0, 0.22, cvOceanMask);
      `
      : '';

    const bumpBlock =
      cfg.bumpStrength > 0.0
        ? `
          {
            float cvNBumpDist = length(vViewPosition) / max(0.05, uMicroRadius);
            float cvNZoom = smoothstep(11.0, 2.0, cvNBumpDist);
            vec3 cvNDir = normalize(vCvLocalPos);
            vec3 cvNP = vec3(cvNDir.x, cvNDir.y * uMicroBandStretch, cvNDir.z) * uMicroScale;
            vec3 cvSurfPos = -vViewPosition;
            vec3 cvDpx = dFdx(cvSurfPos);
            vec3 cvDpy = dFdy(cvSurfPos);
            float cvH = cvFbmMicro(cvNP) * 0.5 + cvRidgeMicro(cvNP * 1.8) * 0.32 + cvNoise3(cvNP * 3.8 + vec3(11.7)) * 0.18;
            float cvDx = dFdx(cvH);
            float cvDy = dFdy(cvH);
            if (cvNZoom > 0.005) {
              vec3 cvR1 = cross(cvDpy, normal);
              vec3 cvR2 = cross(normal, cvDpx);
              float cvDet = dot(cvDpx, cvR1);
              float cvAbsDet = abs(cvDet);
              if (cvAbsDet > 1e-6) {
                vec3 cvGrad = sign(cvDet) * (cvDx * cvR1 + cvDy * cvR2);
                float cvBumpAmt = uMicroBump * cvNZoom${cfg.isOceanWorld ? ' * mix(1.0, 0.16, smoothstep(0.05, 0.22, diffuseColor.b - diffuseColor.r * 1.15))' : ''};
                normal = normalize(cvAbsDet * normal - cvGrad * cvBumpAmt);
              }
            }
          }
        `
        : '';

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uMicroScale;
        uniform float uMicroBandStretch;
        uniform float uMicroContrast;
        uniform float uMicroRadius;
        uniform float uMicroBump;
        varying vec3 vCvLocalPos;
        ${MICRO_NOISE_GLSL}`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          float cvDist = length(vViewPosition) / max(0.05, uMicroRadius);
          float cvZoom = smoothstep(11.5, 1.8, cvDist);
          if (cvZoom > 0.005) {
            vec3 cvDir = normalize(vCvLocalPos);
            vec3 cvP = vec3(cvDir.x, cvDir.y * uMicroBandStretch, cvDir.z) * uMicroScale;
            float cvD = cvFbmMicro(cvP);
            float cvR = cvRidgeMicro(cvP * 1.8);
            float cvF = cvNoise3(cvP * 3.8 + vec3(11.7));
            float cvSigned = (cvD * 0.48 + cvR * 0.30 + cvF * 0.22) - 0.5;
            float cvDetailScale = uMicroContrast * cvZoom;
            ${oceanDampen}
            diffuseColor.rgb = max(vec3(0.0), diffuseColor.rgb * (1.0 + cvSigned * cvDetailScale));
          }
        }`
      )
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${bumpBlock}`);
  };
  material.needsUpdate = true;
}

/**
 * Injects crisp 3D wispy turbulence into Earth's cloud sphere so close-up zooms
 * show sharp cloud filaments rather than magnified low-frequency blobs.
 */
export function applyCloudMicroDetail(material: THREE.MeshStandardMaterial, radius: number) {
  material.customProgramCacheKey = () => 'cv-earth-cloud-micro';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCloudRadius = { value: radius };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vCvCloudPos;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvCvCloudPos = normalize(position);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uCloudRadius;
        varying vec3 vCvCloudPos;
        ${MICRO_NOISE_GLSL}`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          float cvDist = length(vViewPosition) / max(0.05, uCloudRadius);
          float cvZoom = smoothstep(10.0, 2.0, cvDist);
          if (cvZoom > 0.005 && diffuseColor.a > 0.02) {
            vec3 cvP = normalize(vCvCloudPos) * 36.0;
            float cvWisp = cvFbmMicro(cvP);
            float cvAlphaMod = mix(1.0, smoothstep(0.22, 0.8, cvWisp) * 1.24, cvZoom * 0.78);
            diffuseColor.a *= cvAlphaMod;
          }
        }`
      );
  };
  material.needsUpdate = true;
}
