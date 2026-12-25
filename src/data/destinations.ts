export type DestinationId =
  | 'overview'
  | 'sun'
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'mars'
  | 'asteroid-belt'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'finale';

export type PlanetKey =
  | 'sun'
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune';

export interface HotspotDef {
  id: string;
  label: string;
  summary: string;
  /** Unit normal vector on the planet's local sphere (y-up) */
  localDir: [number, number, number];
  /** Optional radial multiplier (default 1.04) */
  radiusScale?: number;
}

export interface PlanetGeometryConfig {
  key: PlanetKey;
  radius: number;
  orbitRadius: number;
  orbitEccentricity?: number;
  orbitInclinationDeg?: number;
  initialAngleRad: number;
  orbitSpeed: number;
  axialTiltDeg: number;
  rotationSpeed: number;
  oblateness?: number;
  hasAtmosphere?: boolean;
  atmosphereColor?: string;
  atmosphereIntensity?: number;
  atmospherePower?: number;
  ring?: {
    innerRadius: number;
    outerRadius: number;
    kind: 'saturn' | 'uranus';
  };
}

export interface DestinationInfo {
  id: DestinationId;
  index: number;
  name: string;
  shortLabel: string;
  classification: string;
  experienceMode: 'Overview' | 'Orbital Flyby' | 'Atmospheric Flyby' | 'Belt Transit';
  isGiantOrStar?: boolean;
  distanceFromSun: string;
  temperatureRange: string;
  atmosphere: string;
  gravity: string;
  dayLength: string;
  tagline: string;
  conditions: string;
  hazards: string;
  recommendedExperience: string;
  flybyDurationLabel: string;
  accentHex: string;
  cameraDistanceMult: number;
  cameraElevation: number;
  hotspots: HotspotDef[];
  planetConfig?: PlanetGeometryConfig;
}

/**
 * Curated initial angles arrange all eight planets sweeping gracefully
 * from the glowing Sun on the left across to Neptune on the right.
 * Orbital distances and planetary radii are artistically adjusted for
 * cinematic visibility (explicitly labeled "not to scale" in the UI).
 */
export const DESTINATIONS: DestinationInfo[] = [
  {
    id: 'overview',
    index: 0,
    name: 'Solar System',
    shortLabel: 'Overview',
    classification: 'Heliocentric Star System',
    experienceMode: 'Overview',
    distanceFromSun: '0 – 30.05 AU',
    temperatureRange: '-235 °C to 5,500 °C',
    atmosphere: 'Heliospheric plasma & planetary envelopes',
    gravity: '274 m/s² at solar photosphere',
    dayLength: '25.4 days (solar equatorial)',
    tagline: 'Eight distinct worlds held in silent choreography around a single yellow dwarf star.',
    conditions: 'Ultra-high vacuum interplanetary medium threaded by solar wind and magnetic field lines.',
    hazards: 'Cosmic radiation, solar coronal mass ejections, and high-velocity micrometeoroids.',
    recommendedExperience: 'Wide-angle heliocentric panorama observing planetary orbital planes and inner-to-outer scale.',
    flybyDurationLabel: 'Continuous overview',
    accentHex: '#D4A85F',
    cameraDistanceMult: 1,
    cameraElevation: 0,
    hotspots: [],
  },
  {
    id: 'sun',
    index: 1,
    name: 'The Sun',
    shortLabel: 'Sun',
    classification: 'G2V Main-Sequence Star',
    experienceMode: 'Orbital Flyby',
    isGiantOrStar: true,
    distanceFromSun: '0.00 AU · Center',
    temperatureRange: '5,500 °C surface · 15M °C core',
    atmosphere: '73% Hydrogen · 25% Helium · 2% heavier elements',
    gravity: '274.0 m/s² (27.9 g)',
    dayLength: '25.4 Earth days (equator)',
    tagline: 'A boiling sphere of magnetized plasma whose light sculpts every horizon in our system.',
    conditions: 'Boiling granulation cells, magnetic sunspot pairs, and erupting coronal loops tens of thousands of kilometers tall.',
    hazards: 'Extreme thermal radiation, blinding optical flux, ionized solar wind, and sudden X-class flares.',
    recommendedExperience: 'Shielded high-standoff coronal flyby watching plasma prominences arc above the limb.',
    flybyDurationLabel: '14 min shielded loop',
    accentHex: '#F3B45A',
    cameraDistanceMult: 3.1,
    cameraElevation: 0.14,
    hotspots: [
      {
        id: 'sun-granulation',
        label: 'Photospheric Granules',
        summary: 'Earth-sized convection cells rising with incandescent plasma before cooling and sinking along dark lanes.',
        localDir: [0.68, 0.22, 0.7],
        radiusScale: 1.03,
      },
      {
        id: 'sun-prominence',
        label: 'Coronal Prominence Arc',
        summary: 'Superheated loops of hydrogen and helium suspended by twisted solar magnetic fields.',
        localDir: [0.15, 0.85, 0.45],
        radiusScale: 1.15,
      },
      {
        id: 'sun-sunspot',
        label: 'Active Sunspot Group',
        summary: 'Intense magnetic knots suppressing convection, appearing starkly darker than surrounding plasma.',
        localDir: [-0.25, -0.32, 0.91],
        radiusScale: 1.03,
      },
    ],
    planetConfig: {
      key: 'sun',
      radius: 8.2,
      orbitRadius: 0,
      initialAngleRad: 0,
      orbitSpeed: 0,
      axialTiltDeg: 7.25,
      rotationSpeed: 0.045,
    },
  },
  {
    id: 'mercury',
    index: 2,
    name: 'Mercury',
    shortLabel: 'Mercury',
    classification: 'Terrestrial Planet',
    experienceMode: 'Orbital Flyby',
    distanceFromSun: '0.39 AU · 57.9M km',
    temperatureRange: '-180 °C to 430 °C',
    atmosphere: 'Ultra-thin exosphere (O₂, Na, H₂, He)',
    gravity: '3.70 m/s² (0.38 g)',
    dayLength: '58.6 Earth days',
    tagline: 'A scorched, airless world of ancient basins and razor-sharp terminator shadows.',
    conditions: 'Heavily cratered silicate crust, giant thrust scarps from planetary cooling, and permanently shadowed polar ice craters.',
    hazards: 'Seventy-times stronger solar flux than Earth, extreme day-to-night thermal shock, and zero atmospheric radiation shielding.',
    recommendedExperience: 'Low-altitude terminator skimming flight tracing sunlight across Caloris Basin ridges.',
    flybyDurationLabel: '18 min terminator pass',
    accentHex: '#B6ACA1',
    cameraDistanceMult: 3.15,
    cameraElevation: 0.18,
    hotspots: [
      {
        id: 'mercury-caloris',
        label: 'Caloris Basin',
        summary: 'A 1,550 km impact crater ringed by jagged 2 km mountain walls sculpted early in solar history.',
        localDir: [0.55, 0.28, 0.78],
      },
      {
        id: 'mercury-terminator',
        label: 'Twilight Terminator',
        summary: 'The razor-thin divide where surface temperatures plunge more than 600 °C into deep night.',
        localDir: [-0.72, 0.05, 0.69],
      },
    ],
    planetConfig: {
      key: 'mercury',
      radius: 1.05,
      orbitRadius: 14.5,
      orbitEccentricity: 0.06,
      orbitInclinationDeg: 2.2,
      initialAngleRad: 0.22,
      orbitSpeed: 0.022,
      axialTiltDeg: 0.03,
      rotationSpeed: 0.085,
    },
  },
  {
    id: 'venus',
    index: 3,
    name: 'Venus',
    shortLabel: 'Venus',
    classification: 'Terrestrial Planet',
    experienceMode: 'Atmospheric Flyby',
    isGiantOrStar: true,
    distanceFromSun: '0.72 AU · 108.2M km',
    temperatureRange: '465 °C mean surface',
    atmosphere: '96.5% CO₂ · 3.5% N₂ · H₂SO₄ cloud decks',
    gravity: '8.87 m/s² (0.90 g)',
    dayLength: '243 Earth days (retrograde)',
    tagline: 'A golden shroud of super-rotating sulfuric clouds hiding volcanic plains below.',
    conditions: 'Runaway greenhouse furnace, crushing 92-bar surface pressure, and high-altitude cloud decks circling the planet in four days.',
    hazards: 'Sulfuric acid droplets, extreme heat capable of melting lead, and intense atmospheric lightning.',
    recommendedExperience: 'Upper-deck cloud-top atmospheric flyby gliding above luminous golden vortex bands.',
    flybyDurationLabel: '22 min upper-deck glide',
    accentHex: '#D8B57C',
    cameraDistanceMult: 3.1,
    cameraElevation: 0.16,
    hotspots: [
      {
        id: 'venus-vortex',
        label: 'Polar Cloud Vortex',
        summary: 'Fast-moving golden chevron clouds driven by hurricane-force super-rotation winds.',
        localDir: [0.22, 0.72, 0.66],
      },
      {
        id: 'venus-haze',
        label: 'Sulfuric Limb Haze',
        summary: 'Dense stratospheric aerosols scattering warm amber sunlight into a radiant halo.',
        localDir: [0.85, -0.1, 0.52],
        radiusScale: 1.07,
      },
    ],
    planetConfig: {
      key: 'venus',
      radius: 1.65,
      orbitRadius: 21.0,
      orbitEccentricity: 0.02,
      orbitInclinationDeg: 1.4,
      initialAngleRad: -0.06,
      orbitSpeed: 0.016,
      axialTiltDeg: 177.36, // Retrograde rotation
      rotationSpeed: -0.068,
      hasAtmosphere: true,
      atmosphereColor: '#E8B872',
      atmosphereIntensity: 1.05,
      atmospherePower: 3.0,
    },
  },
  {
    id: 'earth',
    index: 4,
    name: 'Earth',
    shortLabel: 'Earth',
    classification: 'Terrestrial Ocean World',
    experienceMode: 'Orbital Flyby',
    distanceFromSun: '1.00 AU · 149.6M km',
    temperatureRange: '-89 °C to 56 °C',
    atmosphere: '78% N₂ · 21% O₂ · 1% Ar & trace gases',
    gravity: '9.81 m/s² (1.00 g)',
    dayLength: '23h 56m',
    tagline: 'Sapphire oceans, drifting cloud architecture, and golden threads of nightside civilization.',
    conditions: 'Active plate tectonics, liquid water cycle, protective magnetosphere, and thriving global biosphere.',
    hazards: 'Orbital debris corridors, geomagnetic storms, and atmospheric re-entry heating.',
    recommendedExperience: 'Low-Earth orbital crossing from sunlit continental ridges into the glowing nightside terminator.',
    flybyDurationLabel: '26 min orbital crossing',
    accentHex: '#63A4E8',
    cameraDistanceMult: 3.05,
    cameraElevation: 0.16,
    hotspots: [
      {
        id: 'earth-ocean',
        label: 'Specular Ocean Gyres',
        summary: 'Deep liquid seas reflecting sharp sunlight beneath thin spiraling trade-wind cloud systems.',
        localDir: [0.6, 0.15, 0.78],
      },
      {
        id: 'earth-nightlights',
        label: 'Nocturnal City Grids',
        summary: 'Luminous golden urban corridors tracing coastlines across the shadowed hemisphere.',
        localDir: [-0.74, 0.25, 0.62],
      },
      {
        id: 'earth-limb',
        label: 'Rayleigh Horizon Glow',
        summary: 'A razor-thin veil of blue nitrogen and oxygen scattering starlight around our biosphere.',
        localDir: [0.1, 0.92, 0.36],
        radiusScale: 1.07,
      },
    ],
    planetConfig: {
      key: 'earth',
      radius: 1.85,
      orbitRadius: 29.0,
      orbitEccentricity: 0.017,
      orbitInclinationDeg: 0,
      initialAngleRad: 0.18,
      orbitSpeed: 0.012,
      axialTiltDeg: 23.44,
      rotationSpeed: 0.135,
      hasAtmosphere: true,
      atmosphereColor: '#5DA6F5',
      atmosphereIntensity: 1.15,
      atmospherePower: 3.6,
    },
  },
  {
    id: 'mars',
    index: 5,
    name: 'Mars',
    shortLabel: 'Mars',
    classification: 'Terrestrial Desert World',
    experienceMode: 'Orbital Flyby',
    distanceFromSun: '1.52 AU · 227.9M km',
    temperatureRange: '-140 °C to 20 °C',
    atmosphere: '95.3% CO₂ · 2.6% N₂ · 1.9% Ar',
    gravity: '3.72 m/s² (0.38 g)',
    dayLength: '24h 37m',
    tagline: 'Rust-red highlands carved by colossal rift canyons and seasonal iron-oxide dust veils.',
    conditions: 'Arid iron-rich deserts, extinct shield volcanoes, vast polar ice caps, and delicate salmon-tinted skies.',
    hazards: 'Planet-encircling dust storms, thin-air radiation exposure, and unbreathable carbon dioxide atmosphere.',
    recommendedExperience: 'Low ridge pass tracing the full 4,000 km length of Valles Marineris into sunset haze.',
    flybyDurationLabel: '20 min canyon pass',
    accentHex: '#CE6F4B',
    cameraDistanceMult: 3.1,
    cameraElevation: 0.18,
    hotspots: [
      {
        id: 'mars-valles',
        label: 'Valles Marineris',
        summary: 'A tectonic canyon system deep enough to swallow the Grand Canyon several times over.',
        localDir: [0.58, -0.08, 0.81],
      },
      {
        id: 'mars-polar',
        label: 'North Polar Ice Cap',
        summary: 'Layered spirals of water ice and frozen carbon dioxide expanding during Martian winter.',
        localDir: [0.08, 0.94, 0.32],
      },
    ],
    planetConfig: {
      key: 'mars',
      radius: 1.32,
      orbitRadius: 37.5,
      orbitEccentricity: 0.045,
      orbitInclinationDeg: 1.85,
      initialAngleRad: -0.09,
      orbitSpeed: 0.0095,
      axialTiltDeg: 25.19,
      rotationSpeed: 0.13,
      hasAtmosphere: true,
      atmosphereColor: '#D8825D',
      atmosphereIntensity: 0.65,
      atmospherePower: 3.8,
    },
  },
  {
    id: 'asteroid-belt',
    index: 6,
    name: 'Asteroid Belt',
    shortLabel: 'Asteroid Belt',
    classification: 'Circumstellar Debris Torus',
    experienceMode: 'Belt Transit',
    isGiantOrStar: true,
    distanceFromSun: '2.2 – 3.2 AU',
    temperatureRange: '-110 °C to -70 °C',
    atmosphere: 'None · Interplanetary vacuum',
    gravity: 'Negligible (< 0.001 g local bodies)',
    dayLength: 'Variable tumbling (2–20 hours)',
    tagline: 'A silent expanse of primordial silicate and metallic remnants orbiting between Mars and Jupiter.',
    conditions: 'Widely spaced carbonaceous and metallic asteroids drifting in stark solar contrast against deep space.',
    hazards: 'High-speed relative collisions, unlit tumbling rock silhouettes, and irregular micro-gravity.',
    recommendedExperience: 'Slow corridor transit watching distant sunlit boulders rotate lazily through the ring plane.',
    flybyDurationLabel: '16 min drift transit',
    accentHex: '#A79E93',
    cameraDistanceMult: 1,
    cameraElevation: 0.25,
    hotspots: [],
  },
  {
    id: 'jupiter',
    index: 7,
    name: 'Jupiter',
    shortLabel: 'Jupiter',
    classification: 'Gas Giant',
    experienceMode: 'Atmospheric Flyby',
    isGiantOrStar: true,
    distanceFromSun: '5.20 AU · 778.5M km',
    temperatureRange: '-145 °C cloud tops',
    atmosphere: '89.8% H₂ · 10.2% He · trace NH₃ & CH₄',
    gravity: '24.79 m/s² (2.53 g)',
    dayLength: '9h 55m',
    tagline: 'Colossal jet streams, amber storm belts, and an ancient anticyclone wider than Earth.',
    conditions: 'No solid surface—only counter-flowing ammonia cloud decks deepening into supercritical liquid metallic hydrogen.',
    hazards: 'Intense trapped radiation belts, crushing pressure, 600 km/h equatorial winds, and lightning storms.',
    recommendedExperience: 'High-latitude atmospheric flyby skimming the Great Red Spot and Galilean moon alignments.',
    flybyDurationLabel: '30 min cloud-band pass',
    accentHex: '#D79E6B',
    cameraDistanceMult: 2.95,
    cameraElevation: 0.14,
    hotspots: [
      {
        id: 'jupiter-grs',
        label: 'Great Red Spot',
        summary: 'A persistent high-pressure crimson storm spinning counterclockwise for more than 350 years.',
        localDir: [0.62, -0.32, 0.71],
      },
      {
        id: 'jupiter-bands',
        label: 'Equatorial Jet Bands',
        summary: 'Counter-rotating ammonia cloud zones and dark belts sculpted by rapid ten-hour rotation.',
        localDir: [-0.28, 0.36, 0.89],
      },
    ],
    planetConfig: {
      key: 'jupiter',
      radius: 4.55,
      orbitRadius: 56.5,
      orbitEccentricity: 0.028,
      orbitInclinationDeg: 1.3,
      initialAngleRad: 0.08,
      orbitSpeed: 0.0052,
      axialTiltDeg: 3.13,
      rotationSpeed: 0.22,
      oblateness: 0.935,
      hasAtmosphere: true,
      atmosphereColor: '#E3B98F',
      atmosphereIntensity: 0.55,
      atmospherePower: 4.0,
    },
  },
  {
    id: 'saturn',
    index: 8,
    name: 'Saturn',
    shortLabel: 'Saturn',
    classification: 'Ringed Gas Giant',
    experienceMode: 'Atmospheric Flyby',
    isGiantOrStar: true,
    distanceFromSun: '9.58 AU · 1.43B km',
    temperatureRange: '-178 °C cloud tops',
    atmosphere: '96.3% H₂ · 3.25% He · trace NH₃ & CH₄',
    gravity: '10.44 m/s² (1.07 g)',
    dayLength: '10h 33m',
    tagline: 'A pale golden giant encircled by a razor-thin cathedral of crystalline water ice.',
    conditions: 'Trillions of orbiting ice particles spanning 282,000 km across yet averaging only tens of meters thick.',
    hazards: 'Ring-plane ice impacts, extreme outer-system cold, and deep atmospheric pressure.',
    recommendedExperience: 'Grazing ring-plane atmospheric flyby watching Saturn’s sweeping shadow cleave across the A and B rings.',
    flybyDurationLabel: '34 min ring-plane arc',
    accentHex: '#E0C78E',
    cameraDistanceMult: 3.35,
    cameraElevation: 0.27,
    hotspots: [
      {
        id: 'saturn-cassini',
        label: 'Cassini Division',
        summary: 'A 4,800 km gravitational gap carved cleanly between the dense B ring and outer A ring.',
        localDir: [1.0, 0.02, 0.85],
        radiusScale: 1.42,
      },
      {
        id: 'saturn-shadow',
        label: 'Ring Eclipse Shadow',
        summary: 'The crisp nightside arc of Saturn cast directly across billions of drifting ice shards.',
        localDir: [-0.95, 0.04, -0.45],
        radiusScale: 1.38,
      },
    ],
    planetConfig: {
      key: 'saturn',
      radius: 3.75,
      orbitRadius: 74.0,
      orbitEccentricity: 0.032,
      orbitInclinationDeg: 2.1,
      initialAngleRad: -0.05,
      orbitSpeed: 0.0038,
      axialTiltDeg: 26.73,
      rotationSpeed: 0.2,
      oblateness: 0.905,
      hasAtmosphere: true,
      atmosphereColor: '#E5CE9A',
      atmosphereIntensity: 0.5,
      atmospherePower: 4.2,
      ring: {
        innerRadius: 4.95,
        outerRadius: 9.2,
        kind: 'saturn',
      },
    },
  },
  {
    id: 'uranus',
    index: 9,
    name: 'Uranus',
    shortLabel: 'Uranus',
    classification: 'Ice Giant',
    experienceMode: 'Atmospheric Flyby',
    isGiantOrStar: true,
    distanceFromSun: '19.2 AU · 2.87B km',
    temperatureRange: '-224 °C cloud tops',
    atmosphere: '82.5% H₂ · 15.2% He · 2.3% CH₄',
    gravity: '8.69 m/s² (0.89 g)',
    dayLength: '17h 14m (retrograde)',
    tagline: 'A serene pale-cyan world rolling sideways along its orbit with delicate vertical rings.',
    conditions: 'Smooth methane-haze atmosphere hiding a dense interior mantle of hot water, ammonia, and methane ices.',
    hazards: 'Extreme seasonal darkness lasting 42 years at each pole, biting sub-200 °C temperatures, and high-altitude shear.',
    recommendedExperience: 'Polar-approach atmospheric flyby looking straight down the bullseye of its tilted vertical rings.',
    flybyDurationLabel: '24 min polar-axis flyby',
    accentHex: '#8ED3DE',
    cameraDistanceMult: 3.15,
    cameraElevation: 0.18,
    hotspots: [
      {
        id: 'uranus-rings',
        label: 'Epsilon Ring Arc',
        summary: 'Narrow ribbons of dark ice and radiation-reddened dust orbiting nearly perpendicular to the ecliptic.',
        localDir: [0.05, 0.95, 0.2],
        radiusScale: 1.55,
      },
      {
        id: 'uranus-hood',
        label: 'Methane Polar Hood',
        summary: 'Seasonal photochemical haze brightening gradually across the sunlit hemisphere.',
        localDir: [0.85, 0.18, 0.49],
      },
    ],
    planetConfig: {
      key: 'uranus',
      radius: 2.55,
      orbitRadius: 90.0,
      orbitEccentricity: 0.025,
      orbitInclinationDeg: 0.8,
      initialAngleRad: 0.06,
      orbitSpeed: 0.0026,
      axialTiltDeg: 97.77,
      rotationSpeed: -0.16,
      oblateness: 0.975,
      hasAtmosphere: true,
      atmosphereColor: '#90DCE6',
      atmosphereIntensity: 0.8,
      atmospherePower: 3.4,
      ring: {
        innerRadius: 3.6,
        outerRadius: 4.55,
        kind: 'uranus',
      },
    },
  },
  {
    id: 'neptune',
    index: 10,
    name: 'Neptune',
    shortLabel: 'Neptune',
    classification: 'Ice Giant',
    experienceMode: 'Atmospheric Flyby',
    isGiantOrStar: true,
    distanceFromSun: '30.05 AU · 4.50B km',
    temperatureRange: '-214 °C cloud tops',
    atmosphere: '80% H₂ · 19% He · 1.5% CH₄',
    gravity: '11.15 m/s² (1.14 g)',
    dayLength: '16h 06m',
    tagline: 'A deep sapphire frontier swept by supersonic methane cirrus and restless dark storms.',
    conditions: 'Fastest planetary winds in the solar system—surpassing 2,100 km/h—powered by faint internal heat.',
    hazards: 'Hypersonic atmospheric turbulence, dim sunlight at 1/900th Earth intensity, and extreme cold.',
    recommendedExperience: 'High-altitude dusk flyby skimming white methane ice streaks along the azure twilight limb.',
    flybyDurationLabel: '28 min frontier pass',
    accentHex: '#5082E6',
    cameraDistanceMult: 3.1,
    cameraElevation: 0.16,
    hotspots: [
      {
        id: 'neptune-spot',
        label: 'Great Dark Vortex',
        summary: 'A transient high-pressure sapphire storm framed by bright companion clouds of frozen methane.',
        localDir: [0.65, -0.18, 0.74],
      },
      {
        id: 'neptune-cirrus',
        label: 'Supersonic Cirrus',
        summary: 'High-altitude white crystal ribbons casting subtle shadows across deeper indigo cloud decks.',
        localDir: [-0.15, 0.48, 0.86],
      },
    ],
    planetConfig: {
      key: 'neptune',
      radius: 2.45,
      orbitRadius: 104.5,
      orbitEccentricity: 0.01,
      orbitInclinationDeg: 1.77,
      initialAngleRad: -0.02,
      orbitSpeed: 0.002,
      axialTiltDeg: 28.32,
      rotationSpeed: 0.175,
      oblateness: 0.98,
      hasAtmosphere: true,
      atmosphereColor: '#4F88FF',
      atmosphereIntensity: 1.0,
      atmospherePower: 3.2,
    },
  },
  {
    id: 'finale',
    index: 11,
    name: 'Return to Orbit',
    shortLabel: 'Grand Finale',
    classification: 'Full Heliocentric Horizon',
    experienceMode: 'Overview',
    distanceFromSun: '30+ AU Vantage',
    temperatureRange: '-235 °C interplanetary',
    atmosphere: 'Outer heliosphere',
    gravity: 'Micro-gravity drift',
    dayLength: 'Timeless perspective',
    tagline: 'From incandescent solar storms to sapphire ice frontiers—every orbit awaits your next departure.',
    conditions: 'Unobstructed panoramic vantage spanning all eight planetary planes against the Milky Way.',
    hazards: 'Deep-space distance beyond rapid Earth communications.',
    recommendedExperience: 'Quiet contemplative pullback before charting a customized virtual expedition itinerary.',
    flybyDurationLabel: 'Open horizon',
    accentHex: '#D4A85F',
    cameraDistanceMult: 1,
    cameraElevation: 0,
    hotspots: [],
  },
];

export const PLANET_DESTINATIONS = DESTINATIONS.filter(
  (d): d is DestinationInfo & { planetConfig: PlanetGeometryConfig } => Boolean(d.planetConfig)
);

export const NAV_DESTINATIONS = DESTINATIONS.filter(
  (d) => d.id !== 'overview' && d.id !== 'finale'
);

export const DESTINATION_BY_ID: Record<DestinationId, DestinationInfo> = DESTINATIONS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DestinationId, DestinationInfo>
);

export const PLANET_KEY_TO_DESTINATION_ID: Record<PlanetKey, DestinationId> = {
  sun: 'sun',
  mercury: 'mercury',
  venus: 'venus',
  earth: 'earth',
  mars: 'mars',
  jupiter: 'jupiter',
  saturn: 'saturn',
  uranus: 'uranus',
  neptune: 'neptune',
};
