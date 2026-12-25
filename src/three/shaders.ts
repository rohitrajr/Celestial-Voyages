// Custom GLSL shaders for photorealistic solar plasma, atmospheric scattering,
// Earth nightside city lights, and analytically shadowed planetary rings.

const NOISE_3D_GLSL = `
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float valueNoise3D(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);

  return mix(
    mix(
      mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
      mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x),
      f.y
    ),
    mix(
      mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
      mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x),
      f.y
    ),
    f.z
  );
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  mat3 m = mat3(
    0.80,  0.60,  0.00,
   -0.60,  0.80,  0.00,
    0.00,  0.00,  1.00
  );
  for (int i = 0; i < 5; i++) {
    v += a * valueNoise3D(p);
    p = m * p * 2.07 + vec3(13.1, 7.7, 3.3);
    a *= 0.5;
  }
  return v;
}
`;

export const SUN_VERTEX_SHADER = `
varying vec3 vNormal;
varying vec3 vWorldNormal;
varying vec3 vLocalPos;
varying vec3 vWorldPos;

void main() {
  vLocalPos = normalize(position);
  vNormal = normalize(normalMatrix * normal);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const SUN_FRAGMENT_SHADER = `
uniform float uTime;
varying vec3 vNormal;
varying vec3 vWorldNormal;
varying vec3 vLocalPos;
varying vec3 vWorldPos;

${NOISE_3D_GLSL}

void main() {
  vec3 p = vLocalPos * 4.2;
  float t = uTime * 0.085;

  // Domain-warped convective granulation plasma
  vec3 warp = vec3(
    fbm(p + vec3(t, 0.0, -t * 0.6)),
    fbm(p + vec3(-t * 0.7, t * 0.9, 2.3)),
    fbm(p + vec3(1.4, -t * 0.5, t * 0.8))
  );
  float granules = fbm(p * 2.1 + warp * 1.9);
  float fine = fbm(p * 7.5 - warp * 0.95 + vec3(t * 1.25));
  float micro = fbm(p * 22.0 + warp * 0.45 - vec3(t * 0.95));
  float filament = 1.0 - abs(fbm(p * 4.4 - warp * 1.3 + vec3(0.0, t * 0.8, 0.0)) * 2.0 - 1.0);
  filament = pow(clamp(filament, 0.0, 1.0), 2.8);

  // Active magnetic sunspot clusters + bright surrounding flare faculae
  float spotNoise = fbm(vLocalPos * 3.1 + vec3(0.0, uTime * 0.015, 0.0));
  float latMask = smoothstep(0.66, 0.14, abs(vLocalPos.y));
  float sunspots = smoothstep(0.28, 0.15, spotNoise) * latMask;
  float activeBright = smoothstep(0.68, 0.88, granules + filament * 0.35) * latMask;

  float energy = clamp(granules * 0.56 + fine * 0.24 + micro * 0.14 + filament * 0.26 + activeBright * 0.28 - sunspots * 0.64, 0.0, 1.0);

  vec3 cUmbra = vec3(0.18, 0.03, 0.005);
  vec3 cOrange = vec3(0.88, 0.30, 0.03);
  vec3 cGold = vec3(1.0, 0.68, 0.18);
  vec3 cCore = vec3(1.0, 0.96, 0.80);

  vec3 col = mix(cUmbra, cOrange, smoothstep(0.07, 0.40, energy));
  col = mix(col, cGold, smoothstep(0.36, 0.70, energy));
  col = mix(col, cCore, smoothstep(0.68, 0.94, energy));

  // Realistic limb darkening + bright incandescent chromospheric rim
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float ndotv = clamp(dot(normalize(vWorldNormal), viewDir), 0.0, 1.0);
  float limbDark = mix(0.68, 1.14, pow(max(0.0001, ndotv), 0.44));
  float rimBright = pow(max(0.0001, 1.0 - ndotv), 3.4) * 1.05;

  col = col * limbDark + vec3(1.0, 0.52, 0.12) * rimBright;

  // Boost slightly above 1.0 for subtle ACES Filmic shoulder roll-off
  gl_FragColor = vec4(col * 1.22, 1.0);
}
`;

export const SUN_CORONA_VERTEX_SHADER = `
varying vec3 vNormal;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

void main() {
  vLocalPos = normalize(position);
  vNormal = normalize(normalMatrix * normal);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const SUN_CORONA_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uIntensity;
varying vec3 vNormal;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

${NOISE_3D_GLSL}

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float ndotv = clamp(abs(dot(normalize(vWorldNormal), viewDir)), 0.0, 1.0);
  // Crisp inner chromospheric boundary with radial streamer rays decaying into deep space
  float glow = pow(max(0.0001, 1.0 - ndotv), 2.55) * smoothstep(0.0, 0.34, ndotv);
  float streamers = 0.64 + 0.68 * fbm(vLocalPos * 7.2 + vec3(uTime * 0.07, -uTime * 0.05, uTime * 0.04));

  vec3 col = mix(vec3(0.98, 0.36, 0.04), vec3(1.0, 0.82, 0.40), smoothstep(0.08, 0.56, ndotv));
  float alpha = glow * streamers * uIntensity;
  gl_FragColor = vec4(col * 1.18, clamp(alpha, 0.0, 0.92));
}
`;

export const ATMOSPHERE_VERTEX_SHADER = `
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

/**
 * Inner FrontSide Rayleigh/Mie limb veil.
 * Adapts Fresnel falloff with camera distance so high-magnification zooms keep
 * surface continents, craters, and cloud bands completely crisp while sharpening
 * the illuminated horizon edge and twilight terminator scatter.
 */
export const ATMOSPHERE_FRAGMENT_SHADER = `
uniform vec3 uColor;
uniform vec3 uSunsetColor;
uniform vec3 uSunPosition;
uniform vec3 uPlanetCenter;
uniform float uPlanetRadius;
uniform float uIntensity;
uniform float uPower;

varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunPosition - vWorldPos);

  float camDistRatio = length(cameraPosition - uPlanetCenter) / max(0.05, uPlanetRadius);
  float zoomTighten = smoothstep(8.0, 1.8, camDistRatio);

  // Tighten Fresnel exponent & suppress disc-center haze as zoom increases
  float effectivePower = uPower + zoomTighten * 2.8;
  float ndotv = clamp(dot(N, V), 0.0, 1.0);
  float rawFresnel = pow(max(0.0001, 1.0 - ndotv), effectivePower);
  float centerMask = smoothstep(0.62, 0.14, ndotv);
  float fresnel = rawFresnel * mix(1.0, centerMask, 0.85);

  float sunDot = dot(N, L);
  float dayScatter = smoothstep(-0.22, 0.55, sunDot);
  // Subtle warm twilight glow peaking cleanly along the planetary terminator
  float terminator = exp(-pow((sunDot + 0.04) * 5.2, 2.0)) * (0.4 + 0.6 * centerMask);
  float rimBacklight = pow(max(0.0001, dot(-L, V)), 4.5) * 0.34;

  vec3 dayTint = mix(uColor * 0.82, uColor * 1.24 + vec3(0.08, 0.08, 0.06), dayScatter);
  vec3 tint = mix(dayTint, uSunsetColor * 1.18, terminator * 0.62);

  float alpha = fresnel * (0.04 + 0.86 * dayScatter + terminator * 0.45 + rimBacklight) * uIntensity;
  gl_FragColor = vec4(tint, clamp(alpha, 0.0, 0.78));
}
`;

export const ATMOSPHERE_OUTER_VERTEX_SHADER = `
varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vLocalCamPos;
varying vec3 vLocalSunDir;

uniform vec3 uSunPosition;

void main() {
  vLocalPos = position;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;

  // Orthonormal rotation-only modelMatrix inside tiltGroup allows exact inverse via column dots (WebGL1/2 safe)
  mat3 m3 = mat3(modelMatrix);
  vec3 origin = modelMatrix[3].xyz;
  vec3 dCam = cameraPosition - origin;
  vec3 dSun = uSunPosition - origin;
  vLocalCamPos = vec3(dot(m3[0], dCam), dot(m3[1], dCam), dot(m3[2], dCam));
  vLocalSunDir = normalize(vec3(dot(m3[0], dSun), dot(m3[1], dSun), dot(m3[2], dSun)));

  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

/**
 * Outer BackSide analytical exponential atmosphere halo.
 * Computes exact ray-to-ellipsoid closest-approach altitude so the glowing
 * horizon line hugs the true planetary silhouette (including oblateness) with
 * sub-pixel sharpness at any zoom magnification and zero washout over the disc.
 */
export const ATMOSPHERE_OUTER_FRAGMENT_SHADER = `
uniform vec3 uColor;
uniform vec3 uSunsetColor;
uniform float uPlanetRadius;
uniform float uAtmoRadius;
uniform float uOblateness;
uniform float uScaleHeight;
uniform float uIntensity;

varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vLocalCamPos;
varying vec3 vLocalSunDir;

void main() {
  vec3 rd = normalize(vLocalPos - vLocalCamPos);
  float oblate = max(0.5, uOblateness);

  // Transform ray into unit-sphere space matching the oblate planet ellipsoid
  vec3 roS = vec3(vLocalCamPos.x, vLocalCamPos.y / oblate, vLocalCamPos.z);
  vec3 rdS = normalize(vec3(rd.x, rd.y / oblate, rd.z));

  float tClosest = max(0.0, -dot(roS, rdS));
  vec3 closestPt = roS + rdS * tClosest;
  float b = length(closestPt);

  // Altitude normalized from 0.0 (exact physical horizon) to 1.0 (outer edge)
  float thickness = max(0.001, uAtmoRadius - uPlanetRadius);
  float alt = (b - uPlanetRadius) / thickness;
  if (alt >= 1.0) discard;

  float camDistRatio = length(roS) / max(0.05, uPlanetRadius);
  float zoomSharp = mix(uScaleHeight, uScaleHeight + 2.2, smoothstep(8.0, 1.8, camDistRatio));

  // Crisp peak right at the horizon (alt = 0), exponential Rayleigh decay outward
  float clampedAlt = max(0.0, alt);
  float radialFade = 1.0 - smoothstep(0.68, 1.0, clampedAlt);
  float density = exp(-clampedAlt * zoomSharp) * radialFade;

  // Evaluate solar illumination & twilight color at the closest grazing horizon point
  vec3 horizonN = normalize(closestPt);
  float sunDot = dot(horizonN, vLocalSunDir);
  float dayMask = smoothstep(-0.26, 0.42, sunDot);
  float terminator = exp(-pow((sunDot + 0.05) * 4.4, 2.0));

  // Mie forward-scattering crescent glow when backlit by the Sun
  float mie = pow(max(0.0001, dot(rdS, vLocalSunDir)), 6.0) * 0.65;

  vec3 col = mix(uColor * 0.92, uColor * 1.28 + vec3(0.06, 0.07, 0.08), dayMask);
  col = mix(col, uSunsetColor * 1.22, terminator * 0.58 + mie * 0.25);

  float alpha = density * (0.05 + 0.92 * dayMask + terminator * 0.32 + mie * 0.48) * uIntensity;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
}
`;

export const RING_VERTEX_SHADER = `
varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vLocalPos = position;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const RING_FRAGMENT_SHADER = `
uniform sampler2D uRingMap;
uniform vec3 uSunPosition;
uniform vec3 uPlanetCenter;
uniform float uPlanetRadius;
uniform float uInnerRadius;
uniform float uOuterRadius;
uniform float uOpacity;

varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  float r = length(vLocalPos.xy);
  float t = clamp((r - uInnerRadius) / (uOuterRadius - uInnerRadius), 0.0, 1.0);
  vec4 tex = texture2D(uRingMap, vec2(t, 0.5));
  if (tex.a < 0.015) discard;

  // Real-time analytical sphere shadow cast by planet onto its ring plane
  vec3 ro = vWorldPos - uPlanetCenter;
  vec3 rd = normalize(uSunPosition - vWorldPos);
  float b = dot(ro, rd);
  float shadow = 1.0;
  if (b < 0.0) {
    vec3 closest = ro - rd * b;
    float d = length(closest);
    shadow = smoothstep(uPlanetRadius * 0.96, uPlanetRadius * 1.08, d);
    shadow = mix(0.08, 1.0, shadow);
  }

  // Subtle forward-scatter glow when backlit by the Sun
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  float forwardScatter = pow(max(0.0001, dot(viewDir, rd)), 3.0) * 0.26;

  // Infinite-resolution procedural radial micro-ringlets scaled gently by zoom distance
  float camDist = length(cameraPosition - vWorldPos) / max(1.0, uOuterRadius);
  float ringZoom = smoothstep(6.0, 1.4, camDist);
  float ringlet = 0.88 + 0.12 * sin(t * 920.0) * sin(t * 240.0 + 1.3);
  float fineMod = mix(1.0, ringlet, ringZoom * 0.75);

  vec3 lit = tex.rgb * fineMod * (shadow * 1.05 + forwardScatter + 0.04);
  gl_FragColor = vec4(lit, clamp(tex.a * uOpacity * mix(1.0, 0.92 + 0.16 * ringlet, ringZoom * 0.5), 0.0, 1.0));
}
`;

export const EARTH_NIGHT_LIGHTS_VERTEX_SHADER = `
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const EARTH_NIGHT_LIGHTS_FRAGMENT_SHADER = `
uniform sampler2D uNightMap;
uniform vec3 uSunPosition;

varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunPosition - vWorldPos);
  float nightMask = smoothstep(0.16, -0.22, dot(N, L));
  if (nightMask <= 0.01) discard;

  vec3 lights = texture2D(uNightMap, vUv).rgb;
  gl_FragColor = vec4(lights * vec3(1.15, 0.92, 0.62) * nightMask * 1.45, nightMask * max(lights.r, max(lights.g, lights.b)));
}
`;
