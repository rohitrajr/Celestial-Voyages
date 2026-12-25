import * as THREE from 'three';

/**
 * Seamless 360-degree atmospheric sky dome shader with Rayleigh/Mie horizon glow,
 * directional Sun disc + soft scattering halo, and day/night blending.
 */
export const SKY_DOME_VERTEX_SHADER = `
varying vec3 vWorldDir;
void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(worldPos.xyz - cameraPosition);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SKY_DOME_FRAGMENT_SHADER = `
uniform vec3 uZenithColor;
uniform vec3 uHorizonColor;
uniform vec3 uGroundColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunSize;
uniform float uSunHalo;
uniform float uDayFactor;
uniform float uBandStrength;
uniform float uBandFreq;
uniform float uTime;
varying vec3 vWorldDir;

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = dir.y;

  // Smooth horizon-to-zenith atmospheric gradient
  float upT = pow(clamp(h, 0.0, 1.0), 0.58);
  vec3 sky = mix(uHorizonColor, uZenithColor, upT);

  // Subtle horizontal cloud/haze banding for gas giants & Venus
  if (uBandStrength > 0.001) {
    float wave = sin(h * uBandFreq + sin(dir.x * 3.0 + uTime * 0.08) * 0.65) * 0.5 + 0.5;
    float belt = mix(0.84, 1.14, wave);
    sky = mix(sky, sky * belt, uBandStrength * smoothstep(-0.25, 0.35, h));
  }

  // Below horizon softly blends toward ground haze color so looking down feels cohesive
  float downT = smoothstep(0.02, -0.35, h);
  sky = mix(sky, uGroundColor, downT);

  // Twilight darkening toward deep indigo-black night sky
  vec3 nightTint = vec3(0.008, 0.014, 0.032);
  sky = mix(nightTint, sky, uDayFactor);

  // Directional Sun disc & Mie forward scattering halo
  float cosTheta = max(dot(dir, normalize(uSunDir)), 0.0);
  float halo = pow(cosTheta, uSunHalo) * 0.55;
  float disc = smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.25, cosTheta);
  float horizonMask = smoothstep(-0.18, 0.04, h);
  sky += uSunColor * (halo * 0.65 + disc * 1.45) * horizonMask * max(0.2, uDayFactor);

  gl_FragColor = vec4(sky, 1.0);
}
`;

/**
 * Earth alpine river animated reflective water shader with Fresnel sky/mountain
 * reflection, dual-direction ripple normals, sunlit specular sparkle, and bank shading.
 */
export const WATER_VERTEX_SHADER = `
uniform float uTime;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 pos = position;
  float wave = sin(pos.x * 0.65 + uTime * 1.55) * 0.055 + cos(pos.z * 0.48 - uTime * 1.15) * 0.045;
  pos.y += wave;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const WATER_FRAGMENT_SHADER = `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSkyColor;
uniform vec3 uHorizonColor;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform float uDayFactor;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  // Analytical ripple normal derived from scrolling sine/cosine waves
  float nx = cos(vWorldPos.x * 1.9 + uTime * 1.8) * 0.09 + cos((vWorldPos.x - vWorldPos.z) * 1.3 - uTime * 1.4) * 0.06;
  float nz = sin(vWorldPos.z * 2.2 - uTime * 2.1) * 0.09 + sin((vWorldPos.x + vWorldPos.z) * 1.1 + uTime * 1.2) * 0.05;
  vec3 N = normalize(vec3(-nx, 1.0, -nz));
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);

  float fresnel = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 3.2);
  vec3 reflDir = reflect(-V, N);
  vec3 skyRefl = mix(uHorizonColor, uSkyColor, pow(clamp(reflDir.y, 0.0, 1.0), 0.55));
  vec3 baseWater = mix(uDeepColor, uShallowColor, clamp(0.45 + 0.55 * sin(vWorldPos.z * 0.2), 0.0, 1.0));

  vec3 col = mix(baseWater * max(0.18, uDayFactor), skyRefl * max(0.12, uDayFactor), clamp(fresnel * 0.85 + 0.14, 0.0, 0.92));

  // Crisp sunlit specular sparkle along river surface
  float spec = pow(max(dot(N, H), 0.0), 140.0) * 1.4 * uDayFactor;
  float broadSpec = pow(max(dot(N, H), 0.0), 22.0) * 0.25 * uDayFactor;
  col += vec3(1.0, 0.96, 0.88) * (spec + broadSpec);

  // Soft atmospheric distance fade into valley haze
  float distFade = smoothstep(32.0, 118.0, length(vWorldPos.xz - cameraPosition.xz));
  vec3 fogTint = mix(vec3(0.015, 0.024, 0.045), uHorizonColor, max(0.15, uDayFactor));
  col = mix(col, fogTint, distFade * 0.85);

  gl_FragColor = vec4(col, 0.92);
}
`;

/**
 * Volumetric-feeling curved cloud canopy shader for Earth cumulus clouds,
 * Venus sulfuric veil, and towering gas/ice giant atmospheric flight decks.
 */
export const VOLUMETRIC_CLOUD_VERTEX_SHADER = `
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const VOLUMETRIC_CLOUD_FRAGMENT_SHADER = `
uniform float uTime;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uAccent;
uniform float uOpacity;
uniform float uSpeed;
uniform float uBandScale;
uniform float uThreshold;
uniform float uDayFactor;
varying vec2 vUv;
varying vec3 vWorldPos;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.06 + vec2(5.2, 3.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 p = vUv * vec2(6.5, uBandScale) + vec2(uTime * uSpeed * 0.12, uTime * uSpeed * 0.012);
  float n1 = fbm(p);
  float n2 = fbm(p * 1.95 + vec2(n1 * 1.4 - uTime * uSpeed * 0.055, n1 * 0.9));
  float bands = sin(vUv.y * uBandScale * 3.14159 + n1 * 4.2) * 0.5 + 0.5;
  float density = clamp(bands * 0.42 + n2 * 0.72, 0.0, 1.0);

  float alpha = smoothstep(uThreshold, uThreshold + 0.36, density);
  vec3 col = mix(uColorA, uColorB, smoothstep(0.22, 0.8, density));
  col = mix(col, uAccent, smoothstep(0.68, 0.96, n2) * 0.65);

  // Day/night illumination tint on cloud tops
  col *= mix(0.22, 1.0, uDayFactor);

  float distFade = 1.0 - smoothstep(75.0, 185.0, length(vWorldPos.xz));
  float finalAlpha = alpha * uOpacity * distFade;
  if (finalAlpha < 0.01) discard;
  gl_FragColor = vec4(col, finalAlpha);
}
`;

export interface TerrainSurfaceMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function tileHash(x: number, y: number, seed: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Generates crisp tileable procedural albedo & bump maps for close-up ground inspection
 * (looking straight down at regolith, sand, basalt, snow, or forest floor).
 */
export function createTerrainSurfaceMaps(
  bodyId: string,
  maxAnisotropy: number
): TerrainSurfaceMaps {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base neutral mid-gray so vertexColors control exact biome tint cleanly
  aCtx.fillStyle = '#cfcfcf';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const seed = bodyId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 17);
  const grainCount = bodyId === 'earth' ? 2800 : 3400;

  for (let i = 0; i < grainCount; i++) {
    const x = tileHash(i, 1.3, seed) * size;
    const y = tileHash(i, 2.7, seed) * size;
    const r = 0.9 + Math.pow(tileHash(i, 3.9, seed), 2.2) * (bodyId === 'mars' ? 5.5 : 4.2);
    const shade = 150 + Math.round((tileHash(i, 5.1, seed) - 0.5) * 90);
    const bumpShade = 128 + Math.round((tileHash(i, 6.3, seed) - 0.5) * 110);

    aCtx.fillStyle = `rgba(${shade},${shade},${shade},0.28)`;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();

    bCtx.fillStyle = `rgba(${bumpShade},${bumpShade},${bumpShade},0.42)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Subtle micro-craters on airless/rocky worlds
  if (bodyId === 'mercury' || bodyId === 'moon' || bodyId === 'mars' || bodyId === 'venus') {
    const craterCount = bodyId === 'mars' ? 18 : bodyId === 'venus' ? 10 : 38;
    for (let i = 0; i < craterCount; i++) {
      const cx = tileHash(i, 8.1, seed) * size;
      const cy = tileHash(i, 9.5, seed) * size;
      const cr = 5 + Math.pow(tileHash(i, 11.2, seed), 1.6) * 20;

      // Dark crater floor
      aCtx.fillStyle = 'rgba(72,72,72,0.22)';
      aCtx.beginPath();
      aCtx.arc(cx, cy, cr, 0, Math.PI * 2);
      aCtx.fill();

      // Bright raised rim highlight
      aCtx.strokeStyle = 'rgba(240,240,240,0.24)';
      aCtx.lineWidth = Math.max(1.2, cr * 0.14);
      aCtx.beginPath();
      aCtx.arc(cx, cy, cr, 0, Math.PI * 2);
      aCtx.stroke();

      // Matching bump crater
      const grad = bCtx.createRadialGradient(cx, cy, cr * 0.15, cx, cy, cr * 1.15);
      grad.addColorStop(0.0, 'rgba(32,32,32,0.75)');
      grad.addColorStop(0.68, 'rgba(72,72,72,0.45)');
      grad.addColorStop(0.86, 'rgba(235,235,235,0.68)');
      grad.addColorStop(1.0, 'rgba(128,128,128,0)');
      bCtx.fillStyle = grad;
      bCtx.beginPath();
      bCtx.arc(cx, cy, cr * 1.15, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // Wind-rippled sand dune streaks on Mars & Venus
  if (bodyId === 'mars' || bodyId === 'venus') {
    aCtx.strokeStyle = 'rgba(235,220,205,0.16)';
    bCtx.strokeStyle = 'rgba(215,215,215,0.25)';
    for (let i = 0; i < 42; i++) {
      const y = (i / 42) * size;
      aCtx.lineWidth = 2.2;
      bCtx.lineWidth = 3.0;
      aCtx.beginPath();
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const wy = y + Math.sin((x / size) * Math.PI * 4 + i * 0.8) * 6;
        if (x === 0) {
          aCtx.moveTo(x, wy);
          bCtx.moveTo(x, wy);
        } else {
          aCtx.lineTo(x, wy);
          bCtx.lineTo(x, wy);
        }
      }
      aCtx.stroke();
      bCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(16, 16);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.max(1, maxAnisotropy);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(16, 16);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = Math.max(1, maxAnisotropy);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}
