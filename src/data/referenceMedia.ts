import type { BodyId } from './planetsExtended';

export type VistaEffectKind = 'dust' | 'aurora' | 'lightning' | 'wind' | 'embers' | 'haze' | 'stars' | 'rings';

export interface OrbitalReferenceSpec {
  src: string;
  label: string;
  caption: string;
  /** Crop scale keeps the planet globe crisp while hiding the bottom-right sparkle badge */
  cropScale: number;
  objectPosition: string;
  hasRings?: boolean;
}

export interface ReferenceVistaSpec {
  src: string;
  /** CSS object-position keeping focal horizon centered while cropping bottom-right watermark */
  focalX: number; // 0..1 (normalized crop center X)
  focalY: number; // 0..1 (normalized crop center Y)
  /** Base zoom multiplier ensuring the bottom-right corner badge is cleanly cropped out */
  baseCropScale: number;
  /** Primary animated overlay layered seamlessly over the vista */
  effect: VistaEffectKind;
  /** Subtle warm/cool dusk tint matching the world's real atmosphere */
  atmosphereHex: string;
  /** Nighttime overlay hex */
  nightHex: string;
  /** Maximum darkness strength at local midnight (0 = stays bright like Sun) */
  maxNightDarken: number;
  /** Crisp short label for HUD toggle */
  label: string;
}

/**
 * Set 1 — Orbital reference globe images stored in /public/assets/orbital/.
 * Used for orbital previews, targeting reticles, and visual reference matching
 * (never wrapped directly onto 3D spheres so full 3D rotation stays seamless).
 */
export const ORBITAL_REFERENCES: Partial<Record<BodyId, OrbitalReferenceSpec>> = {
  sun: {
    src: '/assets/orbital/sun.png',
    label: 'Sun — Orbital Reference',
    caption: 'Boiling golden plasma granulation, active sunspot umbra, and arcing magnetic prominences.',
    cropScale: 1.12,
    objectPosition: '50% 50%',
  },
  moon: {
    src: '/assets/orbital/moon.png',
    label: 'Moon — Orbital Reference',
    caption: 'Dark basaltic lunar maria contrasting with bright rayed impact craters.',
    cropScale: 1.12,
    objectPosition: '50% 50%',
  },
  mercury: {
    src: '/assets/orbital/mercury.png',
    label: 'Mercury — Orbital Reference',
    caption: 'Uniform dusty-gray heavily cratered crust with wispy bright ejecta rays.',
    cropScale: 1.12,
    objectPosition: '50% 50%',
  },
  venus: {
    src: '/assets/orbital/venus.png',
    label: 'Venus — Orbital Reference',
    caption: 'Luminous pale cream and golden sulfuric cloud decks wrapping a retrograde sphere.',
    cropScale: 1.12,
    objectPosition: '50% 50%',
  },
  earth: {
    src: '/assets/orbital/earth.png',
    label: 'Earth — Orbital Reference',
    caption: 'Sapphire oceans, emerald and desert continents, Greenland ice, and swirling white clouds.',
    cropScale: 1.12,
    objectPosition: '50% 50%',
  },
  mars: {
    src: '/assets/orbital/mars.png',
    label: 'Mars — Orbital Reference',
    caption: 'Terracotta desert plains, Valles Marineris canyon rift, and bright north polar ice cap.',
    cropScale: 1.12,
    objectPosition: '50% 50%',
  },
  jupiter: {
    src: '/assets/orbital/jupiter.png',
    label: 'Jupiter — Orbital Reference',
    caption: 'Turbulent cream, burnt-sienna, and slate-blue belts encircling the Great Red Spot.',
    cropScale: 1.12,
    objectPosition: '50% 50%',
  },
  saturn: {
    src: '/assets/orbital/saturn.png',
    label: 'Saturn — Orbital Reference',
    caption: 'Silky pale golden bands, polar hexagon hood, Cassini Division, and crisp eclipse shadow.',
    cropScale: 1.06,
    objectPosition: '50% 48%',
    hasRings: true,
  },
  uranus: {
    src: '/assets/orbital/uranus.png',
    label: 'Uranus — Orbital Reference',
    caption: 'Pale aquamarine ice giant with nearly vertical concentric rings rolling sideways.',
    cropScale: 1.08,
    objectPosition: '50% 50%',
    hasRings: true,
  },
  neptune: {
    src: '/assets/orbital/neptune.png',
    label: 'Neptune — Orbital Reference',
    caption: 'Deep cobalt-blue jet streams, Great Dark Spot vortex, and supersonic white methane cirrus.',
    cropScale: 1.12,
    objectPosition: '50% 50%',
  },
};

/**
 * Set 2 — Ground & atmospheric environment images stored in /public/assets/environments/.
 * Displayed full-screen after descending through orbit into the destination environment.
 * Note: Mercury and Venus render their dedicated live 3D environments until photos are supplied.
 */
export const REFERENCE_VISTAS: Partial<Record<BodyId, ReferenceVistaSpec>> = {
  sun: {
    src: '/assets/environments/sun.png',
    focalX: 0.48,
    focalY: 0.44,
    baseCropScale: 1.18,
    effect: 'embers',
    atmosphereHex: '#ff9030',
    nightHex: '#180600',
    maxNightDarken: 0.18,
    label: 'Solar Photosphere Vista',
  },
  earth: {
    src: '/assets/environments/earth.png',
    focalX: 0.48,
    focalY: 0.46,
    baseCropScale: 1.18,
    effect: 'aurora',
    atmosphereHex: '#5ca0e6',
    nightHex: '#040a18',
    maxNightDarken: 0.78,
    label: 'Alpine Valley Vista',
  },
  mars: {
    src: '/assets/environments/mars.png',
    focalX: 0.46,
    focalY: 0.46,
    baseCropScale: 1.18,
    effect: 'dust',
    atmosphereHex: '#c89074',
    nightHex: '#140906',
    maxNightDarken: 0.74,
    label: 'Rust Mesa Vista',
  },
  jupiter: {
    src: '/assets/environments/jupiter.png',
    focalX: 0.46,
    focalY: 0.46,
    baseCropScale: 1.18,
    effect: 'lightning',
    atmosphereHex: '#d49a4c',
    nightHex: '#140c04',
    maxNightDarken: 0.56,
    label: 'Cloud Tower Vista',
  },
  saturn: {
    src: '/assets/environments/saturn.png',
    focalX: 0.48,
    focalY: 0.44,
    baseCropScale: 1.18,
    effect: 'rings',
    atmosphereHex: '#d9c698',
    nightHex: '#0d111a',
    maxNightDarken: 0.62,
    label: 'Ring Horizon Cloud Vista',
  },
  uranus: {
    src: '/assets/environments/uranus.png',
    focalX: 0.48,
    focalY: 0.45,
    baseCropScale: 1.18,
    effect: 'haze',
    atmosphereHex: '#7cc4cf',
    nightHex: '#071a20',
    maxNightDarken: 0.54,
    label: 'Cyan Ring Deck Vista',
  },
  neptune: {
    src: '/assets/environments/neptune.png',
    focalX: 0.48,
    focalY: 0.45,
    baseCropScale: 1.18,
    effect: 'wind',
    atmosphereHex: '#2f6ad8',
    nightHex: '#020718',
    maxNightDarken: 0.48,
    label: 'Cobalt Cirrus Vista',
  },
  moon: {
    src: '/assets/environments/moon.png',
    focalX: 0.48,
    focalY: 0.44,
    baseCropScale: 1.18,
    effect: 'stars',
    atmosphereHex: '#b8c4d8',
    nightHex: '#010205',
    maxNightDarken: 0.62,
    label: 'Earthrise Crater Vista',
  },
};

export function getOrbitalReference(id: BodyId | null): OrbitalReferenceSpec | null {
  if (!id) return null;
  return ORBITAL_REFERENCES[id] ?? null;
}

export function getReferenceVista(id: BodyId | null): ReferenceVistaSpec | null {
  if (!id) return null;
  return REFERENCE_VISTAS[id] ?? null;
}

const preloadedSrcs = new Set<string>();

function preloadUrl(src: string | undefined): void {
  if (typeof window === 'undefined' || !src || preloadedSrcs.has(src)) return;
  preloadedSrcs.add(src);
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
}

export function preloadOrbitalReference(id: BodyId | null): void {
  if (!id) return;
  preloadUrl(getOrbitalReference(id)?.src);
}

export function preloadReferenceVista(id: BodyId | null): void {
  if (!id) return;
  preloadUrl(getOrbitalReference(id)?.src);
  preloadUrl(getReferenceVista(id)?.src);
}
