import * as THREE from 'three';

export interface PlanetTextureSet {
  map: THREE.Texture;
  bumpMap?: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
  cloudsMap?: THREE.Texture;
  nightMap?: THREE.Texture;
}

// Fast deterministic 3D hash + value noise for seamless equirectangular sphere sampling
function hash3(x: number, y: number, z: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function noise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = fade(x - xi);
  const yf = fade(y - yi);
  const zf = fade(z - zi);

  const n000 = hash3(xi, yi, zi);
  const n100 = hash3(xi + 1, yi, zi);
  const n010 = hash3(xi, yi + 1, zi);
  const n110 = hash3(xi + 1, yi + 1, zi);
  const n001 = hash3(xi, yi, zi + 1);
  const n101 = hash3(xi + 1, yi, zi + 1);
  const n011 = hash3(xi, yi + 1, zi + 1);
  const n111 = hash3(xi + 1, yi + 1, zi + 1);

  const nx00 = lerp(n000, n100, xf);
  const nx10 = lerp(n010, n110, xf);
  const nx01 = lerp(n001, n101, xf);
  const nx11 = lerp(n011, n111, xf);

  const nxy0 = lerp(nx00, nx10, yf);
  const nxy1 = lerp(nx01, nx11, yf);
  return lerp(nxy0, nxy1, zf);
}

function fbm3(x: number, y: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise3(x * freq, y * freq, z * freq);
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return value / norm;
}

function makeSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Precomputed sRGB <-> Linear LUTs for physically accurate mipmap downsampling
const SRGB_TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgbByte(v: number): number {
  const c = v <= 0 ? 0 : v >= 1 ? 1 : v;
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(clamp(s * 255, 0, 255));
}

function flipRowsVertically(src: Uint8ClampedArray | Uint8Array, width: number, height: number): Uint8Array {
  const dst = new Uint8Array(width * height * 4);
  const rowBytes = width * 4;
  for (let y = 0; y < height; y++) {
    const srcOff = (height - 1 - y) * rowBytes;
    const dstOff = y * rowBytes;
    dst.set(src.subarray(srcOff, srcOff + rowBytes), dstOff);
  }
  return dst;
}

interface MipLevel {
  data: Uint8Array;
  width: number;
  height: number;
}

interface HighQualityTextureOptions {
  isColor: boolean;
  isNormal?: boolean;
  wrapS: THREE.Wrapping;
  wrapT: THREE.Wrapping;
  maxAnisotropy: number;
  sharpen?: boolean;
}

function buildMipmapPyramid(
  baseRgba: Uint8Array,
  width: number,
  height: number,
  opts: HighQualityTextureOptions
): MipLevel[] {
  const mipmaps: MipLevel[] = [{ data: baseRgba, width, height }];
  const wrapS = opts.wrapS === THREE.RepeatWrapping;
  const wrapT = opts.wrapT === THREE.RepeatWrapping;
  const isNormal = Boolean(opts.isNormal);
  const isColor = opts.isColor && !isNormal;

  let curData = baseRgba;
  let cw = width;
  let ch = height;
  let level = 0;

  while (cw > 1 || ch > 1) {
    level++;
    const nw = Math.max(1, cw >> 1);
    const nh = Math.max(1, ch >> 1);
    const next = new Uint8Array(nw * nh * 4);

    for (let y = 0; y < nh; y++) {
      const sy0 = Math.min(ch - 1, y * 2);
      const sy1 = wrapT ? (sy0 + 1) % ch : Math.min(ch - 1, sy0 + 1);
      const r0 = sy0 * cw;
      const r1 = sy1 * cw;

      for (let x = 0; x < nw; x++) {
        const sx0 = Math.min(cw - 1, x * 2);
        const sx1 = wrapS ? (sx0 + 1) % cw : Math.min(cw - 1, sx0 + 1);

        const i00 = (r0 + sx0) * 4;
        const i10 = (r0 + sx1) * 4;
        const i01 = (r1 + sx0) * 4;
        const i11 = (r1 + sx1) * 4;
        const dstIdx = (y * nw + x) * 4;

        if (isNormal) {
          // Decode tangent-space vectors, average, and re-normalize to preserve relief lighting across mip levels
          const nx =
            (curData[i00] + curData[i10] + curData[i01] + curData[i11]) * (2 / (4 * 255)) - 1;
          const ny =
            (curData[i00 + 1] + curData[i10 + 1] + curData[i01 + 1] + curData[i11 + 1]) * (2 / (4 * 255)) - 1;
          const nz =
            (curData[i00 + 2] + curData[i10 + 2] + curData[i01 + 2] + curData[i11 + 2]) * (2 / (4 * 255)) - 1;
          const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          next[dstIdx] = Math.round(clamp((nx / len * 0.5 + 0.5) * 255, 0, 255));
          next[dstIdx + 1] = Math.round(clamp((ny / len * 0.5 + 0.5) * 255, 0, 255));
          next[dstIdx + 2] = Math.round(clamp((nz / len * 0.5 + 0.5) * 255, 0, 255));
          next[dstIdx + 3] = 255;
        } else if (isColor) {
          // Alpha-weighted linear-light downsampling prevents dark fringes and preserves albedo brightness
          const a00 = curData[i00 + 3];
          const a10 = curData[i10 + 3];
          const a01 = curData[i01 + 3];
          const a11 = curData[i11 + 3];
          const aSum = a00 + a10 + a01 + a11;

          if (aSum === 1020) {
            const lr =
              (SRGB_TO_LINEAR[curData[i00]] +
                SRGB_TO_LINEAR[curData[i10]] +
                SRGB_TO_LINEAR[curData[i01]] +
                SRGB_TO_LINEAR[curData[i11]]) * 0.25;
            const lg =
              (SRGB_TO_LINEAR[curData[i00 + 1]] +
                SRGB_TO_LINEAR[curData[i10 + 1]] +
                SRGB_TO_LINEAR[curData[i01 + 1]] +
                SRGB_TO_LINEAR[curData[i11 + 1]]) * 0.25;
            const lb =
              (SRGB_TO_LINEAR[curData[i00 + 2]] +
                SRGB_TO_LINEAR[curData[i10 + 2]] +
                SRGB_TO_LINEAR[curData[i01 + 2]] +
                SRGB_TO_LINEAR[curData[i11 + 2]]) * 0.25;
            next[dstIdx] = linearToSrgbByte(lr);
            next[dstIdx + 1] = linearToSrgbByte(lg);
            next[dstIdx + 2] = linearToSrgbByte(lb);
            next[dstIdx + 3] = 255;
          } else if (aSum > 0) {
            const invA = 1 / aSum;
            const lr =
              (SRGB_TO_LINEAR[curData[i00]] * a00 +
                SRGB_TO_LINEAR[curData[i10]] * a10 +
                SRGB_TO_LINEAR[curData[i01]] * a01 +
                SRGB_TO_LINEAR[curData[i11]] * a11) * invA;
            const lg =
              (SRGB_TO_LINEAR[curData[i00 + 1]] * a00 +
                SRGB_TO_LINEAR[curData[i10 + 1]] * a10 +
                SRGB_TO_LINEAR[curData[i01 + 1]] * a01 +
                SRGB_TO_LINEAR[curData[i11 + 1]] * a11) * invA;
            const lb =
              (SRGB_TO_LINEAR[curData[i00 + 2]] * a00 +
                SRGB_TO_LINEAR[curData[i10 + 2]] * a10 +
                SRGB_TO_LINEAR[curData[i01 + 2]] * a01 +
                SRGB_TO_LINEAR[curData[i11 + 2]] * a11) * invA;
            next[dstIdx] = linearToSrgbByte(lr);
            next[dstIdx + 1] = linearToSrgbByte(lg);
            next[dstIdx + 2] = linearToSrgbByte(lb);
            next[dstIdx + 3] = Math.round(aSum * 0.25);
          } else {
            next[dstIdx] = 0;
            next[dstIdx + 1] = 0;
            next[dstIdx + 2] = 0;
            next[dstIdx + 3] = 0;
          }
        } else {
          // Linear data map (roughness, bump)
          next[dstIdx] = (curData[i00] + curData[i10] + curData[i01] + curData[i11] + 2) >> 2;
          next[dstIdx + 1] = (curData[i00 + 1] + curData[i10 + 1] + curData[i01 + 1] + curData[i11 + 1] + 2) >> 2;
          next[dstIdx + 2] = (curData[i00 + 2] + curData[i10 + 2] + curData[i01 + 2] + curData[i11 + 2] + 2) >> 2;
          next[dstIdx + 3] = (curData[i00 + 3] + curData[i10 + 3] + curData[i01 + 3] + curData[i11 + 3] + 2) >> 2;
        }
      }
    }

    // Gentle contrast-preserving unsharp pass on mip levels 1..4 to keep surface features sharp through zoom transitions
    if (opts.sharpen && isColor && level <= 4 && nw >= 8 && nh >= 4) {
      const strength = 0.16 * (1 - (level - 1) * 0.18);
      const copy = new Uint8Array(next);
      for (let y = 0; y < nh; y++) {
        const ym = y > 0 ? y - 1 : wrapT ? nh - 1 : 0;
        const yp = y < nh - 1 ? y + 1 : wrapT ? 0 : nh - 1;
        const row = y * nw;
        const rowM = ym * nw;
        const rowP = yp * nw;
        for (let x = 0; x < nw; x++) {
          const idx = (row + x) * 4;
          const a = copy[idx + 3];
          if (a < 16) continue;
          const xm = x > 0 ? x - 1 : wrapS ? nw - 1 : 0;
          const xp = x < nw - 1 ? x + 1 : wrapS ? 0 : nw - 1;
          const il = (row + xm) * 4;
          const ir = (row + xp) * 4;
          const iu = (rowM + x) * 4;
          const id = (rowP + x) * 4;

          // Weight neighbor blend by alpha to avoid haloing along transparent edges
          const wl = copy[il + 3];
          const wr = copy[ir + 3];
          const wu = copy[iu + 3];
          const wd = copy[id + 3];
          const wSum = wl + wr + wu + wd;
          if (wSum === 0) continue;
          const invW = 1 / wSum;

          for (let c = 0; c < 3; c++) {
            const blur =
              (copy[il + c] * wl + copy[ir + c] * wr + copy[iu + c] * wu + copy[id + c] * wd) * invW;
            const sharpened = copy[idx + c] + (copy[idx + c] - blur) * strength;
            next[idx + c] = Math.round(clamp(sharpened, 0, 255));
          }
        }
      }
    }

    mipmaps.push({ data: next, width: nw, height: nh });
    curData = next;
    cw = nw;
    ch = nh;
  }

  return mipmaps;
}

function createHighQualityTexture(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  opts: HighQualityTextureOptions
): THREE.DataTexture {
  const flipped = flipRowsVertically(rgba, width, height);
  const mipmaps = buildMipmapPyramid(flipped, width, height, opts);
  const tex = new THREE.DataTexture(
    mipmaps[0].data,
    width,
    height,
    THREE.RGBAFormat,
    THREE.UnsignedByteType
  );
  tex.mipmaps = mipmaps as unknown as THREE.DataTexture['mipmaps'];
  tex.colorSpace = opts.isColor && !opts.isNormal ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = opts.wrapS;
  tex.wrapT = opts.wrapT;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, opts.maxAnisotropy);
  tex.flipY = false;
  tex.unpackAlignment = 1;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  sharpen = isColor
): THREE.DataTexture {
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return createHighQualityTexture(img.data, canvas.width, canvas.height, {
    isColor,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    maxAnisotropy,
    sharpen,
  });
}

function createNormalMapFromHeight(
  heightData: Float32Array,
  width: number,
  height: number,
  strength: number,
  maxAniso: number
): THREE.DataTexture {
  const data = new Uint8Array(width * height * 4);

  for (let y = 0; y < height; y++) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y < height - 1 ? y + 1 : height - 1;
    const row = y * width;
    const rowUp = ym1 * width;
    const rowDn = yp1 * width;
    for (let x = 0; x < width; x++) {
      const xm1 = x > 0 ? x - 1 : width - 1;
      const xp1 = x < width - 1 ? x + 1 : 0;

      // Sobel gradient with horizontal equirectangular wrapping
      const tl = heightData[rowUp + xm1];
      const tc = heightData[rowUp + x];
      const tr = heightData[rowUp + xp1];
      const ml = heightData[row + xm1];
      const mr = heightData[row + xp1];
      const bl = heightData[rowDn + xm1];
      const bc = heightData[rowDn + x];
      const br = heightData[rowDn + xp1];

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (row + x) * 4;
      data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  return createHighQualityTexture(data, width, height, {
    isColor: false,
    isNormal: true,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    maxAnisotropy: maxAniso,
    sharpen: false,
  });
}

function forEachSpherePixel(
  width: number,
  height: number,
  cb: (idx: number, nx: number, ny: number, nz: number, u: number, v: number) => void
) {
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const phi = v * Math.PI; // 0 = north pole, PI = south pole
    const sinPhi = Math.sin(phi);
    const ny = Math.cos(phi);
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const theta = u * Math.PI * 2;
      const nx = -Math.cos(theta) * sinPhi;
      const nz = Math.sin(theta) * sinPhi;
      cb((y * width + x) * 4, nx, ny, nz, u, v);
    }
  }
}

interface Crater {
  x: number;
  y: number;
  z: number;
  r: number;
  depth: number;
}

function generateCraters(seed: number, count: number, minR: number, maxR: number): Crater[] {
  const rand = makeSeededRandom(seed);
  const craters: Crater[] = [];
  for (let i = 0; i < count; i++) {
    const z = rand() * 2 - 1;
    const theta = rand() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - z * z));
    const r = minR + Math.pow(rand(), 2.2) * (maxR - minR);
    craters.push({
      x: Math.cos(theta) * s,
      y: z,
      z: Math.sin(theta) * s,
      r,
      depth: 0.4 + rand() * 0.6,
    });
  }
  return craters;
}

function craterInfluence(nx: number, ny: number, nz: number, craters: Crater[]): number {
  let delta = 0;
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i];
    const dx = nx - c.x;
    const dy = ny - c.y;
    const dz = nz - c.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    const outer = c.r * 1.38;
    if (d2 > outer * outer) continue;
    const d = Math.sqrt(d2) / c.r;
    if (d < 0.85) {
      // Smooth depressed bowl
      const bowl = Math.cos((d / 0.85) * Math.PI * 0.5);
      delta -= bowl * bowl * 0.55 * c.depth;
    } else if (d < 1.38) {
      // Bright raised ejecta rim
      const rim = Math.sin(((d - 0.85) / 0.53) * Math.PI);
      delta += rim * 0.34 * c.depth;
    }
  }
  return delta;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = clamp(t, 0, 1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

export function createMercuryTextures(width: number, height: number, maxAniso: number): PlanetTextureSet {
  const albedo = document.createElement('canvas');
  albedo.width = width;
  albedo.height = height;
  const aCtx = albedo.getContext('2d')!;
  const aImg = aCtx.createImageData(width, height);

  const bump = document.createElement('canvas');
  bump.width = width;
  bump.height = height;
  const bCtx = bump.getContext('2d')!;
  const bImg = bCtx.createImageData(width, height);
  const heightField = new Float32Array(width * height);

  const craters = generateCraters(101, 165, 0.026, 0.23);
  const rayCraters = [
    { x: 0.72, y: 0.14, z: 0.68, span: 0.42 },
    { x: -0.58, y: -0.26, z: 0.77, span: 0.36 },
    { x: 0.25, y: -0.48, z: -0.84, span: 0.38 },
  ];

  forEachSpherePixel(width, height, (idx, nx, ny, nz) => {
    const base = fbm3(nx * 3.4 + 1.2, ny * 3.4, nz * 3.4 + 4.3, 4);
    const fine = fbm3(nx * 16.0, ny * 16.0 + 3.0, nz * 16.0, 3);
    const c = craterInfluence(nx, ny, nz, craters);

    // Subtle wispy bright ejecta rays matching Mercury orbital reference (_2)
    let rays = 0;
    for (const rc of rayCraters) {
      const dx = nx - rc.x;
      const dy = ny - rc.y;
      const dz = nz - rc.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < rc.span) {
        const ang = Math.atan2(dy, dx + dz * 0.5);
        const spoke = Math.pow(Math.max(0, Math.sin(ang * 13.0 + fine * 3.8)), 4.0);
        rays += spoke * (1 - d / rc.span) * 0.42;
      }
    }

    const h = clamp(base * 0.56 + fine * 0.3 + 0.14 + c * 0.56, 0, 1);
    heightField[idx >>> 2] = h;

    // Neutral dusty gray silicate palette (distinct from Moon's dark basaltic maria)
    const regolith = mixRgb([96, 95, 93], [162, 160, 157], h);
    const highlight = smoothstep(0.64, 0.96, h);
    const col = mixRgb(regolith, [220, 219, 215], clamp(highlight * 0.55 + rays, 0, 0.85));

    aImg.data[idx] = col[0];
    aImg.data[idx + 1] = col[1];
    aImg.data[idx + 2] = col[2];
    aImg.data[idx + 3] = 255;

    const bv = Math.round(h * 255);
    bImg.data[idx] = bv;
    bImg.data[idx + 1] = bv;
    bImg.data[idx + 2] = bv;
    bImg.data[idx + 3] = 255;
  });

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: finalizeTexture(albedo, true, maxAniso),
    bumpMap: finalizeTexture(bump, false, maxAniso),
    normalMap: createNormalMapFromHeight(heightField, width, height, 3.6, maxAniso),
  };
}

export function createMoonTextures(width: number, height: number, maxAniso: number): PlanetTextureSet {
  const albedo = document.createElement('canvas');
  albedo.width = width;
  albedo.height = height;
  const aCtx = albedo.getContext('2d')!;
  const aImg = aCtx.createImageData(width, height);
  const heightField = new Float32Array(width * height);

  const craters = generateCraters(404, 130, 0.032, 0.24);
  // Iconic bright southern Tycho ray system & western Copernicus rays matching Moon reference (_1)
  const tycho = { x: 0.2, y: -0.68, z: 0.7, span: 0.92 };
  const copernicus = { x: -0.35, y: 0.16, z: 0.92, span: 0.48 };

  forEachSpherePixel(width, height, (idx, nx, ny, nz) => {
    const mariaNoise = fbm3(nx * 2.1 + 5.1, ny * 2.1 - 1.3, nz * 2.1, 4);
    const basinWarp = fbm3(nx * 3.8 - 2.0, ny * 3.8, nz * 3.8 + 1.5, 3);
    const detail = fbm3(nx * 14.0, ny * 14.0, nz * 14.0, 3);
    const c = craterInfluence(nx, ny, nz, craters);

    // Distinct dark basaltic maria patches on near-side hemisphere
    const mariaMask = smoothstep(0.56, 0.34, mariaNoise * 0.78 + basinWarp * 0.22);
    const h = clamp(mariaNoise * 0.54 + detail * 0.28 + 0.18 + c * 0.52 - mariaMask * 0.26, 0, 1);
    heightField[idx >>> 2] = h;

    const highland = mixRgb([162, 160, 156], [220, 218, 212], smoothstep(0.32, 0.92, h));
    const basalt = mixRgb([68, 69, 73], [116, 115, 114], detail);
    let col = mixRgb(highland, basalt, mariaMask * 0.88);

    // Bright radial ejecta rays from Tycho & Copernicus
    for (const rc of [tycho, copernicus]) {
      const dx = nx - rc.x;
      const dy = ny - rc.y;
      const dz = nz - rc.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < rc.span) {
        const ang = Math.atan2(dy, dx + dz * 0.4);
        const spoke = Math.pow(Math.max(0, Math.sin(ang * 11.0 + detail * 2.2)), 5.0);
        const core = smoothstep(0.09, 0.015, d);
        col = mixRgb(col, [242, 240, 236], clamp(spoke * (1 - d / rc.span) * 0.55 + core * 0.7, 0, 0.85));
      }
    }

    aImg.data[idx] = col[0];
    aImg.data[idx + 1] = col[1];
    aImg.data[idx + 2] = col[2];
    aImg.data[idx + 3] = 255;
  });

  aCtx.putImageData(aImg, 0, 0);
  return {
    map: finalizeTexture(albedo, true, maxAniso),
    normalMap: createNormalMapFromHeight(heightField, width, height, 3.2, maxAniso),
  };
}

export function createVenusTextures(width: number, height: number, maxAniso: number): PlanetTextureSet {
  const albedo = document.createElement('canvas');
  albedo.width = width;
  albedo.height = height;
  const ctx = albedo.getContext('2d')!;
  const img = ctx.createImageData(width, height);

  forEachSpherePixel(width, height, (idx, nx, ny, nz) => {
    const chevron = fbm3(nx * 2.6 + 3.0, ny * 5.8, nz * 2.6 + 1.1, 4);
    const swirl = Math.sin(ny * 12.0 + chevron * 4.8 + Math.atan2(nz, nx) * 0.6) * 0.5 + 0.5;
    const fine = fbm3(nx * 13.0 + swirl * 1.6, ny * 18.0, nz * 13.0, 3);
    const wisp = Math.sin(ny * 46.0 + fine * 6.2 + chevron * 3.4) * 0.5 + 0.5;
    const band = clamp(swirl * 0.42 + chevron * 0.26 + fine * 0.2 + wisp * 0.14, 0, 1);

    const poleBright = smoothstep(0.54, 0.96, Math.abs(ny));
    let col = mixRgb([184, 138, 76], [238, 206, 146], band);
    col = mixRgb(col, [252, 238, 198], smoothstep(0.58, 0.95, band) * 0.66 + poleBright * 0.28);

    img.data[idx] = col[0];
    img.data[idx + 1] = col[1];
    img.data[idx + 2] = col[2];
    img.data[idx + 3] = 255;
  });

  ctx.putImageData(img, 0, 0);
  return { map: finalizeTexture(albedo, true, maxAniso) };
}

export function createEarthTextures(width: number, height: number, maxAniso: number): PlanetTextureSet {
  const albedo = document.createElement('canvas');
  albedo.width = width;
  albedo.height = height;
  const aCtx = albedo.getContext('2d')!;
  const aImg = aCtx.createImageData(width, height);

  const rough = document.createElement('canvas');
  rough.width = width;
  rough.height = height;
  const rCtx = rough.getContext('2d')!;
  const rImg = rCtx.createImageData(width, height);

  const bump = document.createElement('canvas');
  bump.width = width;
  bump.height = height;
  const bCtx = bump.getContext('2d')!;
  const bImg = bCtx.createImageData(width, height);
  const heightField = new Float32Array(width * height);

  const cloudW = width;
  const cloudH = height;
  const clouds = document.createElement('canvas');
  clouds.width = cloudW;
  clouds.height = cloudH;
  const cCtx = clouds.getContext('2d')!;
  const cImg = cCtx.createImageData(cloudW, cloudH);

  const night = document.createElement('canvas');
  night.width = width;
  night.height = height;
  const nCtx = night.getContext('2d')!;
  const nImg = nCtx.createImageData(width, height);

  forEachSpherePixel(width, height, (idx, nx, ny, nz) => {
    const warpX = fbm3(nx * 2.1 + 7.2, ny * 2.1, nz * 2.1 - 3.4, 3);
    const warpZ = fbm3(nx * 2.1 - 2.3, ny * 2.1 + 4.1, nz * 2.1 + 1.8, 3);
    const elevation = fbm3(nx * 2.6 + warpX * 0.9, ny * 2.4, nz * 2.6 + warpZ * 0.9, 4);
    const detail = fbm3(nx * 14.0, ny * 14.0, nz * 14.0, 3);

    const absLat = Math.abs(ny);
    const seaLevel = 0.502;
    const isPolarIce = absLat > 0.82 - (detail - 0.5) * 0.14;

    let col: [number, number, number];
    let roughnessVal: number;
    let bumpVal: number;
    let cityVal = 0;

    if (isPolarIce) {
      col = mixRgb([224, 232, 240], [244, 248, 252], detail);
      roughnessVal = 205;
      bumpVal = 165;
    } else if (elevation < seaLevel) {
      const depth = clamp((seaLevel - elevation) / 0.28, 0, 1);
      const shallow = [32, 114, 158] as [number, number, number];
      const deep = [14, 42, 92] as [number, number, number];
      col = mixRgb(shallow, deep, smoothstep(0.0, 0.72, depth));
      roughnessVal = 60; // Crisp specular sunlit sapphire oceans
      bumpVal = 96;
    } else {
      const landH = clamp((elevation - seaLevel) / 0.36, 0, 1);
      const aridBand = smoothstep(0.11, 0.34, absLat) * (1 - smoothstep(0.4, 0.58, absLat));
      const aridNoise = aridBand > 0.01 ? fbm3(nx * 4.5 + 11.2, ny * 4.5, nz * 4.5, 3) : 0;
      const desert = aridBand * smoothstep(0.32, 0.62, aridNoise);

      const forest = mixRgb([44, 90, 46], [76, 118, 56], detail);
      const savanna = mixRgb(forest, [218, 186, 130], desert * 0.92);
      const mountain = mixRgb(savanna, [132, 120, 106], smoothstep(0.45, 0.78, landH));
      col = mixRgb(mountain, [232, 236, 240], smoothstep(0.76, 0.96, landH));

      roughnessVal = 216;
      bumpVal = Math.round(115 + landH * 130);

      // Realistic coastal / temperate city-light clusters
      const coastal = 1 - smoothstep(0.0, 0.28, landH);
      const habitability = (1 - desert * 0.65) * (1 - smoothstep(0.62, 0.78, absLat));
      if (habitability > 0.22) {
        const cluster = fbm3(nx * 18.0 + 3.1, ny * 18.0, nz * 18.0 - 2.2, 2);
        if (cluster > 0.53 && (coastal > 0.28 || cluster > 0.66)) {
          const sparks = hash3(Math.round(nx * 190), Math.round(ny * 190), Math.round(nz * 190));
          const density = smoothstep(0.53, 0.74, cluster) * (0.4 + 0.6 * sparks) * habitability;
          cityVal = clamp(density * 1.15, 0, 1);
        }
      }
    }

    heightField[idx >>> 2] = bumpVal / 255;

    aImg.data[idx] = col[0];
    aImg.data[idx + 1] = col[1];
    aImg.data[idx + 2] = col[2];
    aImg.data[idx + 3] = 255;

    rImg.data[idx] = roughnessVal;
    rImg.data[idx + 1] = roughnessVal;
    rImg.data[idx + 2] = roughnessVal;
    rImg.data[idx + 3] = 255;

    bImg.data[idx] = bumpVal;
    bImg.data[idx + 1] = bumpVal;
    bImg.data[idx + 2] = bumpVal;
    bImg.data[idx + 3] = 255;

    const nv = Math.round(cityVal * 255);
    nImg.data[idx] = nv;
    nImg.data[idx + 1] = Math.round(nv * 0.86);
    nImg.data[idx + 2] = Math.round(nv * 0.58);
    nImg.data[idx + 3] = 255;
  });

  // Generate cloud layer at matching full resolution for crisp wispy cyclone filaments
  forEachSpherePixel(cloudW, cloudH, (idx, nx, ny, nz) => {
    const cWarp = fbm3(nx * 2.6 - 4.0, ny * 4.0, nz * 2.6 + 2.0, 3);
    const cloudVal = fbm3(nx * 5.0 + cWarp * 1.75, ny * 6.0, nz * 5.0 - cWarp * 1.45, 4);
    const wisp = fbm3(nx * 16.0 + cWarp, ny * 18.0, nz * 16.0, 2);
    const cAlpha = smoothstep(0.49, 0.76, cloudVal * 0.76 + wisp * 0.3);
    cImg.data[idx] = 248;
    cImg.data[idx + 1] = 250;
    cImg.data[idx + 2] = 254;
    cImg.data[idx + 3] = Math.round(cAlpha * 212);
  });

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  cCtx.putImageData(cImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  return {
    map: finalizeTexture(albedo, true, maxAniso, true),
    roughnessMap: finalizeTexture(rough, false, maxAniso, false),
    bumpMap: finalizeTexture(bump, false, maxAniso, false),
    normalMap: createNormalMapFromHeight(heightField, width, height, 2.7, maxAniso),
    cloudsMap: finalizeTexture(clouds, true, maxAniso, false),
    nightMap: finalizeTexture(night, true, maxAniso, true),
  };
}

export function createMarsTextures(width: number, height: number, maxAniso: number): PlanetTextureSet {
  const albedo = document.createElement('canvas');
  albedo.width = width;
  albedo.height = height;
  const aCtx = albedo.getContext('2d')!;
  const aImg = aCtx.createImageData(width, height);

  const bump = document.createElement('canvas');
  bump.width = width;
  bump.height = height;
  const bCtx = bump.getContext('2d')!;
  const bImg = bCtx.createImageData(width, height);
  const heightField = new Float32Array(width * height);

  const craters = generateCraters(202, 110, 0.024, 0.19);

  forEachSpherePixel(width, height, (idx, nx, ny, nz, u) => {
    const continent = fbm3(nx * 2.6 - 1.7, ny * 2.6 + 0.5, nz * 2.6 + 3.2, 4);
    const fine = fbm3(nx * 14.0, ny * 14.0, nz * 14.0, 3);
    const c = craterInfluence(nx, ny, nz, craters);

    // Prominent equatorial canyon scar (Valles Marineris analogue matching Mars reference _5)
    const canyonMask =
      smoothstep(0.068, 0.0, Math.abs(ny + 0.14 + Math.sin(u * 16.0) * 0.022)) *
      smoothstep(0.18, 0.0, Math.abs(u - 0.36));

    const h = clamp(continent * 0.6 + fine * 0.28 + 0.12 + c * 0.48 - canyonMask * 0.46, 0, 1);
    heightField[idx >>> 2] = h;

    const basalt = [92, 60, 48] as [number, number, number];
    const rust = [194, 114, 68] as [number, number, number];
    const dust = [226, 152, 98] as [number, number, number];

    let col = mixRgb(basalt, rust, smoothstep(0.24, 0.62, h));
    col = mixRgb(col, dust, smoothstep(0.62, 0.96, h) * 0.72);
    if (canyonMask > 0.04) {
      col = mixRgb(col, [68, 38, 28], canyonMask * 0.8);
    }

    // Crisp spiral north polar ice cap + thinner southern frost cap
    const northSpiral = Math.sin(Math.atan2(nz, nx) * 4.0 + (1 - ny) * 42.0) * 0.04;
    const iceEdge = ny > 0 ? 0.84 - (fine - 0.5) * 0.1 - northSpiral : 0.92 - (fine - 0.5) * 0.06;
    if (Math.abs(ny) > iceEdge) {
      const cap = smoothstep(iceEdge, iceEdge + 0.045, Math.abs(ny));
      col = mixRgb(col, [242, 236, 230], cap * 0.96);
    }

    aImg.data[idx] = col[0];
    aImg.data[idx + 1] = col[1];
    aImg.data[idx + 2] = col[2];
    aImg.data[idx + 3] = 255;

    const bv = Math.round(h * 255);
    bImg.data[idx] = bv;
    bImg.data[idx + 1] = bv;
    bImg.data[idx + 2] = bv;
    bImg.data[idx + 3] = 255;
  });

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: finalizeTexture(albedo, true, maxAniso),
    bumpMap: finalizeTexture(bump, false, maxAniso),
    normalMap: createNormalMapFromHeight(heightField, width, height, 3.4, maxAniso),
  };
}

export function createJupiterTextures(width: number, height: number, maxAniso: number): PlanetTextureSet {
  const albedo = document.createElement('canvas');
  albedo.width = width;
  albedo.height = height;
  const ctx = albedo.getContext('2d')!;
  const img = ctx.createImageData(width, height);

  // Palette closely matched to Jupiter orbital reference (_7): cream, slate-blue, burnt sienna & rust
  const palette: [number, number, number][] = [
    [118, 108, 98],
    [186, 152, 118],
    [226, 224, 214],
    [174, 96, 56],
    [238, 226, 200],
    [188, 200, 206],
    [206, 126, 74],
    [156, 84, 50],
    [222, 226, 226],
    [166, 128, 98],
    [104, 96, 88],
  ];

  forEachSpherePixel(width, height, (idx, nx, ny, nz, u) => {
    const turb = fbm3(nx * 4.6, ny * 11.5, nz * 4.6, 4) - 0.5;
    const fineEddy = fbm3(nx * 16.0 + turb * 2.8, ny * 28.0, nz * 16.0, 3) - 0.5;
    const lat = clamp((ny + 1) * 0.5 + turb * 0.078 + fineEddy * 0.032, 0, 0.999);

    const bandPos = lat * (palette.length - 1);
    const i0 = Math.floor(bandPos);
    const i1 = Math.min(palette.length - 1, i0 + 1);
    const frac = fade(bandPos - i0);
    let col = mixRgb(palette[i0], palette[i1], frac);

    // Crisp high-frequency zonal filaments & turbulent festoons
    const stripe = Math.sin(lat * 155.0 + turb * 12.5 + fineEddy * 7.0) * 0.5 + 0.5;
    const micro = Math.sin(lat * 285.0 + fineEddy * 15.0) * 0.5 + 0.5;
    col = mixRgb(col, [244, 234, 212], stripe * 0.18);
    col = mixRgb(col, [138, 76, 44], (1 - micro) * 0.12);

    // Vivid fiery-orange Great Red Spot matching reference (_7)
    const grsU = 0.36;
    const grsY = -0.34;
    let du = u - grsU;
    if (du > 0.5) du -= 1;
    if (du < -0.5) du += 1;
    const ex = du / 0.092;
    const ey = (ny - grsY) / 0.098;
    const dist = Math.sqrt(ex * ex + ey * ey);
    if (dist < 1.38) {
      const swirlAngle = Math.atan2(ey, ex) + (1.38 - dist) * 3.1;
      const swirl = Math.sin(swirlAngle * 4.5 + fineEddy * 7.0) * 0.5 + 0.5;
      const spotMask = smoothstep(1.12, 0.25, dist);
      const collar = smoothstep(1.38, 1.0, dist) * smoothstep(0.65, 1.0, dist);
      const spotCol = mixRgb([196, 86, 36], [238, 148, 76], swirl * 0.72 + (1 - dist) * 0.22);
      col = mixRgb(col, [238, 226, 206], collar * 0.68);
      col = mixRgb(col, spotCol, spotMask * 0.98);
    }

    // Slight darkening at poles
    const polar = smoothstep(0.72, 0.99, Math.abs(ny));
    col = mixRgb(col, [86, 82, 76], polar * 0.48);

    img.data[idx] = col[0];
    img.data[idx + 1] = col[1];
    img.data[idx + 2] = col[2];
    img.data[idx + 3] = 255;
  });

  ctx.putImageData(img, 0, 0);
  return { map: finalizeTexture(albedo, true, maxAniso) };
}

export function createSaturnTextures(width: number, height: number, maxAniso: number): PlanetTextureSet {
  const albedo = document.createElement('canvas');
  albedo.width = width;
  albedo.height = height;
  const ctx = albedo.getContext('2d')!;
  const img = ctx.createImageData(width, height);

  const palette: [number, number, number][] = [
    [138, 134, 114],
    [198, 178, 134],
    [232, 210, 162],
    [216, 186, 132],
    [240, 220, 174],
    [212, 182, 128],
    [236, 216, 168],
    [192, 174, 132],
    [152, 150, 130],
  ];

  forEachSpherePixel(width, height, (idx, nx, ny, nz) => {
    const turb = fbm3(nx * 3.4, ny * 9.0, nz * 3.4, 4) - 0.5;
    const lat = clamp((ny + 1) * 0.5 + turb * 0.022, 0, 0.999);
    const bandPos = lat * (palette.length - 1);
    const i0 = Math.floor(bandPos);
    const i1 = Math.min(palette.length - 1, i0 + 1);
    let col = mixRgb(palette[i0], palette[i1], fade(bandPos - i0));

    const microBand = Math.sin(lat * 180.0 + turb * 5.8) * 0.5 + 0.5;
    const fineBand = Math.cos(lat * 320.0 + turb * 8.5) * 0.5 + 0.5;
    col = mixRgb(col, [248, 238, 208], microBand * 0.14);
    col = mixRgb(col, [168, 146, 108], fineBand * 0.07);

    // Subtle olive-slate north polar hexagon ring matching Saturn reference (_8)
    const polar = smoothstep(0.75, 0.96, ny);
    const hexAng = Math.atan2(nz, nx);
    const hexMod = 0.02 * Math.cos(hexAng * 6.0);
    const hexBand = smoothstep(0.06, 0.0, Math.abs(ny - (0.86 + hexMod)));
    col = mixRgb(col, [144, 146, 134], clamp(polar * 0.36 + hexBand * 0.25, 0, 0.55));
    const sPolar = smoothstep(0.78, 0.98, -ny);
    col = mixRgb(col, [120, 122, 108], sPolar * 0.42);

    img.data[idx] = col[0];
    img.data[idx + 1] = col[1];
    img.data[idx + 2] = col[2];
    img.data[idx + 3] = 255;
  });

  ctx.putImageData(img, 0, 0);
  return { map: finalizeTexture(albedo, true, maxAniso) };
}

export function createUranusTextures(width: number, height: number, maxAniso: number): PlanetTextureSet {
  const albedo = document.createElement('canvas');
  albedo.width = width;
  albedo.height = height;
  const ctx = albedo.getContext('2d')!;
  const img = ctx.createImageData(width, height);

  forEachSpherePixel(width, height, (idx, nx, ny, nz) => {
    const haze = fbm3(nx * 3.0, ny * 8.0, nz * 3.0, 4) - 0.5;
    const band = Math.sin((ny + haze * 0.028) * 18.0) * 0.5 + 0.5;
    const micro = Math.sin((ny + haze * 0.012) * 60.0) * 0.5 + 0.5;
    let col = mixRgb([144, 212, 224], [194, 238, 242], band * 0.52 + 0.28);
    col = mixRgb(col, [212, 246, 248], micro * 0.14);

    // Bright pale methane polar hood matching Uranus reference (_9)
    const polarHood = smoothstep(0.38, 0.94, ny);
    col = mixRgb(col, [224, 246, 248], polarHood * 0.5);

    img.data[idx] = col[0];
    img.data[idx + 1] = col[1];
    img.data[idx + 2] = col[2];
    img.data[idx + 3] = 255;
  });

  ctx.putImageData(img, 0, 0);
  return { map: finalizeTexture(albedo, true, maxAniso) };
}

export function createNeptuneTextures(width: number, height: number, maxAniso: number): PlanetTextureSet {
  const albedo = document.createElement('canvas');
  albedo.width = width;
  albedo.height = height;
  const ctx = albedo.getContext('2d')!;
  const img = ctx.createImageData(width, height);

  forEachSpherePixel(width, height, (idx, nx, ny, nz, u) => {
    const turb = fbm3(nx * 4.2, ny * 11.0, nz * 4.2, 4) - 0.5;
    const band = Math.sin((ny + turb * 0.068) * 26.0) * 0.5 + 0.5;
    const fineJet = Math.sin((ny + turb * 0.045) * 92.0) * 0.5 + 0.5;
    // Deep royal cobalt + brighter cerulean mid-latitude belt matching Neptune reference (_11)
    let col = mixRgb([36, 76, 178], [108, 158, 232], band);
    col = mixRgb(col, [58, 112, 214], fineJet * 0.24);

    // Crisp high-altitude supersonic white methane cirrus streaks
    const streak = fbm3(nx * 3.4, ny * 34.0 + turb * 2.6, nz * 3.4, 3);
    const cirrus = smoothstep(0.64, 0.81, streak) * (1 - smoothstep(0.75, 0.98, Math.abs(ny)));
    col = mixRgb(col, [232, 244, 255], cirrus * 0.88);

    // Prominent Great Dark Spot storm oval with bright companion cirrus wake
    let du = u - 0.34;
    if (du > 0.5) du -= 1;
    if (du < -0.5) du += 1;
    const ex = du / 0.088;
    const ey = (ny + 0.22) / 0.095;
    const dist = Math.sqrt(ex * ex + ey * ey);
    if (dist < 1.32) {
      const wake = smoothstep(1.32, 0.92, dist) * smoothstep(0.7, 0.98, dist) * (ey > -0.3 ? 0.78 : 0.35);
      col = mixRgb(col, [224, 240, 255], wake * (0.6 + 0.4 * cirrus));
      col = mixRgb(col, [18, 42, 134], smoothstep(0.98, 0.22, dist) * 0.9);
    }

    img.data[idx] = col[0];
    img.data[idx + 1] = col[1];
    img.data[idx + 2] = col[2];
    img.data[idx + 3] = 255;
  });

  ctx.putImageData(img, 0, 0);
  return { map: finalizeTexture(albedo, true, maxAniso) };
}

export function createRingTexture(kind: 'saturn' | 'uranus', maxAniso = 1): THREE.DataTexture {
  const width = 1024;
  const height = 4;
  const data = new Uint8Array(width * height * 4);
  const rand = makeSeededRandom(kind === 'saturn' ? 777 : 999);

  for (let x = 0; x < width; x++) {
    const t = x / (width - 1);
    let r = 220;
    let g = 205;
    let b = 175;
    let alpha = 0;

    if (kind === 'saturn') {
      const micro = 0.8 + 0.2 * Math.sin(t * 420.0) + (rand() - 0.5) * 0.12;
      const fineBand = 0.86 + 0.14 * Math.cos(t * 140.0);

      if (t < 0.06) {
        // Soft inner edge
        alpha = smoothstep(0.0, 0.06, t) * 0.18;
        r = 160; g = 148; b = 128;
      } else if (t < 0.22) {
        // C Ring (dusky translucent)
        alpha = (0.18 + 0.22 * smoothstep(0.06, 0.22, t)) * micro;
        r = 176; g = 162; b = 138;
      } else if (t < 0.56) {
        // B Ring (bright dense icy-gold)
        alpha = (0.72 + 0.24 * Math.sin((t - 0.22) * 28.0)) * micro * fineBand;
        r = 232; g = 216; b = 182;
        if (t > 0.34 && t < 0.44) {
          r = 242; g = 228; b = 198;
        }
      } else if (t < 0.625) {
        // Cassini Division
        alpha = 0.05 * micro;
        r = 120; g = 112; b = 98;
      } else if (t < 0.90) {
        // A Ring
        alpha = (0.52 + 0.16 * fineBand) * micro;
        r = 214; g = 202; b = 176;
        // Encke Gap
        if (t > 0.845 && t < 0.862) {
          alpha = 0.04;
        }
      } else if (t > 0.935 && t < 0.955) {
        // Delicate outer F Ring
        alpha = 0.36;
        r = 228; g = 218; b = 198;
      }
      alpha = clamp(alpha, 0, 0.96);
    } else {
      // Narrow delicate icy-dusty vertical rings of Uranus
      const band1 = Math.exp(-Math.pow((t - 0.24) / 0.035, 2)) * 0.25;
      const band2 = Math.exp(-Math.pow((t - 0.48) / 0.02, 2)) * 0.32;
      const band3 = Math.exp(-Math.pow((t - 0.72) / 0.028, 2)) * 0.28;
      const epsilon = Math.exp(-Math.pow((t - 0.9) / 0.025, 2)) * 0.56;
      alpha = clamp(band1 + band2 + band3 + epsilon, 0, 0.62);
      r = 176; g = 218; b = 228;
    }

    const aByte = Math.round(alpha * 255);
    for (let y = 0; y < height; y++) {
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = aByte;
    }
  }

  return createHighQualityTexture(data, width, height, {
    isColor: true,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    maxAnisotropy: maxAniso,
    sharpen: true,
  });
}

export function createSolarGlowSpriteTexture(maxAniso = 1): THREE.DataTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 246, 214, 0.95)');
  grad.addColorStop(0.16, 'rgba(255, 200, 118, 0.62)');
  grad.addColorStop(0.36, 'rgba(235, 128, 44, 0.24)');
  grad.addColorStop(0.66, 'rgba(180, 72, 18, 0.05)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal anamorphic optical streak (cinematic lens flare cue)
  const flareGrad = ctx.createLinearGradient(0, half, size, half);
  flareGrad.addColorStop(0, 'rgba(255, 200, 130, 0)');
  flareGrad.addColorStop(0.35, 'rgba(255, 214, 150, 0.08)');
  flareGrad.addColorStop(0.5, 'rgba(255, 238, 200, 0.22)');
  flareGrad.addColorStop(0.65, 'rgba(255, 214, 150, 0.08)');
  flareGrad.addColorStop(1, 'rgba(255, 200, 130, 0)');
  ctx.fillStyle = flareGrad;
  ctx.fillRect(0, half - 6, size, 12);

  const img = ctx.getImageData(0, 0, size, size);
  return createHighQualityTexture(img.data, size, size, {
    isColor: true,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    maxAnisotropy: maxAniso,
    sharpen: false,
  });
}

export function createStarSpriteTexture(maxAniso = 1): THREE.DataTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(245,248,255,0.75)');
  grad.addColorStop(0.65, 'rgba(210,224,255,0.12)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  return createHighQualityTexture(img.data, size, size, {
    isColor: true,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    maxAnisotropy: maxAniso,
    sharpen: false,
  });
}

export function createMilkyWayBackdropTexture(maxAniso = 1): THREE.DataTexture {
  const width = 512;
  const height = 256;
  const data = new Uint8Array(width * height * 4);

  forEachSpherePixel(width, height, (idx, nx, ny, nz) => {
    // Tilt galactic plane subtly across the sky
    const gLat = ny * 0.86 + nz * 0.5;
    const band = Math.exp(-Math.pow(gLat / 0.24, 2));
    const dust = fbm3(nx * 3.8 + 2.0, ny * 3.8, nz * 3.8 - 1.5, 4);
    const rift = smoothstep(0.42, 0.72, fbm3(nx * 6.4, ny * 6.4 + 3.0, nz * 6.4, 3));
    const lum = band * dust * (0.45 + 0.55 * (1 - rift * 0.75));

    // Very restrained deep-space blue-slate & faint warm core dust
    const baseR = 3 + lum * 28;
    const baseG = 4 + lum * 32;
    const baseB = 9 + lum * 48;

    data[idx] = clamp(baseR, 0, 255);
    data[idx + 1] = clamp(baseG, 0, 255);
    data[idx + 2] = clamp(baseB, 0, 255);
    data[idx + 3] = 255;
  });

  return createHighQualityTexture(data, width, height, {
    isColor: true,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    maxAnisotropy: maxAniso,
    sharpen: false,
  });
}

export function createAsteroidTexture(maxAniso = 1): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n = fbm3(x * 0.035, y * 0.035, 2.5, 4);
      const fine = fbm3(x * 0.14, y * 0.14, 7.1, 2);
      const v = Math.round(72 + n * 76 + fine * 24);
      data[idx] = clamp(v + 4, 0, 255);
      data[idx + 1] = clamp(v, 0, 255);
      data[idx + 2] = clamp(v - 6, 0, 255);
      data[idx + 3] = 255;
    }
  }

  return createHighQualityTexture(data, size, size, {
    isColor: true,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    maxAnisotropy: maxAniso,
    sharpen: true,
  });
}
