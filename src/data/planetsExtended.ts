import type { DestinationId, PlanetKey } from './destinations';

export type MoonKey =
  | 'moon'
  | 'io'
  | 'europa'
  | 'ganymede'
  | 'titan'
  | 'enceladus'
  | 'triton';

export type BodyId = DestinationId | MoonKey;

export interface MoonInfo {
  key: MoonKey;
  name: string;
  parent: PlanetKey;
  parentLabel: string;
  radius: number;
  orbitDist: number;
  orbitSpeed: number;
  initialAngle: number;
  color: string;
  accentHex: string;
  distanceFromParent: string;
  gravityMs2: number;
  temperatureRange: string;
  atmosphere: string;
  classification: string;
  tagline: string;
  conditions: string;
  hazards: string;
  surfaceType: 'cratered' | 'volcanic' | 'icy' | 'hazy' | 'cryo';
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  groundBaseHex: string;
  groundAltHex: string;
  landmarks: EnvironmentLandmark[];
}

export interface EnvironmentLandmark {
  id: string;
  label: string;
  summary: string;
  kind: 'Crater' | 'Mountain' | 'Canyon' | 'Volcano' | 'Storm' | 'Ring' | 'Aurora' | 'Ice' | 'City' | 'Horizon';
  /** World coords inside the destination's immersive 3D environment */
  pos: [number, number, number];
  scientificNote: string;
}

export interface AtmosphericLayerDef {
  name: string;
  altitude: string;
  temperature: string;
  composition: string;
  description: string;
  colorHex: string;
  thicknessPct: number;
}

export interface WeatherConfig {
  label: string;
  unit: string;
  min: number;
  max: number;
  defaultVal: number;
  step: number;
  description: string;
}

export interface PlanetEnvironmentSpec {
  id: BodyId;
  name: string;
  hasSolidSurface: boolean;
  isMoon?: boolean;
  parentKey?: PlanetKey;
  gravityMs2: number;
  distanceAU: number; // for expedition travel math
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  ambientColor: string;
  ambientIntensity: number;
  pressureLabel: string;
  heatLabel: string;
  terrainNote: string;
  datasetNote: string;
  weather?: WeatherConfig;
  secondaryWeather?: WeatherConfig;
  atmosphericLayers: AtmosphericLayerDef[];
  landmarks: EnvironmentLandmark[];
}

export const MOONS: MoonInfo[] = [
  {
    key: 'moon',
    name: "Earth's Moon",
    parent: 'earth',
    parentLabel: 'Earth',
    radius: 0.42,
    orbitDist: 3.45,
    orbitSpeed: 0.24,
    initialAngle: 0.45,
    color: '#C7C5BF',
    accentHex: '#C9CDD4',
    distanceFromParent: '384,400 km from Earth',
    gravityMs2: 1.62,
    temperatureRange: '-173 °C to 127 °C',
    atmosphere: 'Ultra-tenuous exosphere',
    classification: 'Silicate Natural Satellite',
    tagline: 'Ancient lunar highlands, stark shadow craters, and a glowing blue Earth hanging overhead.',
    conditions: 'Airless silicate regolith sculpted by four billion years of micrometeoroid impacts.',
    hazards: 'Zero atmospheric pressure, cosmic radiation, and abrasive basaltic dust.',
    surfaceType: 'cratered',
    skyColor: '#010205',
    fogColor: '#020306',
    fogDensity: 0.0012,
    groundBaseHex: '#7d7d7a',
    groundAltHex: '#c8c7c2',
    landmarks: [
      {
        id: 'moon-tycho',
        label: 'Tycho Ejecta Ridge',
        summary: 'A bright young impact ridge scattering pale highland rock across dark lunar maria.',
        kind: 'Crater',
        pos: [18, 4.5, -24],
        scientificNote: 'Simulated terrain inspired by Lunar Reconnaissance Orbiter elevation profiles.',
      },
      {
        id: 'moon-earthrise',
        label: 'Earthrise Horizon',
        summary: 'Our home planet suspended permanently near the nearside lunar horizon.',
        kind: 'Horizon',
        pos: [-16, 12, -38],
        scientificNote: 'Because the Moon is tidally locked, Earth remains nearly stationary in the sky.',
      },
    ],
  },
  {
    key: 'io',
    name: 'Io',
    parent: 'jupiter',
    parentLabel: 'Jupiter',
    radius: 0.26,
    orbitDist: 6.45,
    orbitSpeed: 0.34,
    initialAngle: 0.6,
    color: '#DBC27B',
    accentHex: '#E0C063',
    distanceFromParent: '421,700 km from Jupiter',
    gravityMs2: 1.796,
    temperatureRange: '-163 °C plains · 1,600 °C vents',
    atmosphere: 'Trace SO₂ volcanic plumes',
    classification: 'Volcanic Galilean Moon',
    tagline: 'The most volcanically active world in the Solar System, painted in sulfur gold and basalt.',
    conditions: 'Tidal flexing from Jupiter drives hundreds of erupting silicate lava calderas.',
    hazards: 'Extreme Jovian radiation belts, active magma vents, and toxic sulfur fallout.',
    surfaceType: 'volcanic',
    skyColor: '#050408',
    fogColor: '#1a1409',
    fogDensity: 0.0045,
    groundBaseHex: '#634f26',
    groundAltHex: '#d4b44a',
    landmarks: [
      {
        id: 'io-patera',
        label: 'Loki Patera Basin',
        summary: 'A glowing volcanic depression ringed by layered sulfur deposits.',
        kind: 'Volcano',
        pos: [14, 2.5, -22],
        scientificNote: 'Tidal resonance with Europa and Ganymede heats Io’s rocky interior continuously.',
      },
    ],
  },
  {
    key: 'europa',
    name: 'Europa',
    parent: 'jupiter',
    parentLabel: 'Jupiter',
    radius: 0.22,
    orbitDist: 7.5,
    orbitSpeed: 0.24,
    initialAngle: 2.1,
    color: '#CBD0D6',
    accentHex: '#9EC5DE',
    distanceFromParent: '671,100 km from Jupiter',
    gravityMs2: 1.314,
    temperatureRange: '-223 °C to -148 °C',
    atmosphere: 'Trace oxygen exosphere',
    classification: 'Icy Ocean Moon',
    tagline: 'A gleaming fractured shell of water ice veiling a vast global saltwater ocean.',
    conditions: 'Crisp reddish-tan mineral fractures crisscrossing mirror-pale cryogenic ice plains.',
    hazards: 'Severe Jovian radiation flux and shifting tectonic ice ridges.',
    surfaceType: 'icy',
    skyColor: '#03050b',
    fogColor: '#0b111c',
    fogDensity: 0.0028,
    groundBaseHex: '#8c9eb0',
    groundAltHex: '#d8e4ec',
    landmarks: [
      {
        id: 'europa-linea',
        label: 'Conamara Fracture Lineae',
        summary: 'Long reddish troughs where briny subsurface water wells upward and freezes.',
        kind: 'Ice',
        pos: [12, 2.8, -24],
        scientificNote: 'Scientists estimate Europa’s ocean holds twice the water of all Earth’s seas combined.',
      },
    ],
  },
  {
    key: 'ganymede',
    name: 'Ganymede',
    parent: 'jupiter',
    parentLabel: 'Jupiter',
    radius: 0.32,
    orbitDist: 8.9,
    orbitSpeed: 0.16,
    initialAngle: 3.9,
    color: '#A89F92',
    accentHex: '#B6AD9F',
    distanceFromParent: '1.07M km from Jupiter',
    gravityMs2: 1.428,
    temperatureRange: '-203 °C to -113 °C',
    atmosphere: 'Trace O₂ / O₃ exosphere',
    classification: 'Largest Solar System Moon',
    tagline: 'A grooved world of ancient dark craters and bright ice ridges with its own magnetosphere.',
    conditions: 'Larger than planet Mercury, combining rugged cratered rock with sculpted icy bands.',
    hazards: 'Deep cryogenic cold and hard vacuum radiation.',
    surfaceType: 'cratered',
    skyColor: '#02040a',
    fogColor: '#0a0b10',
    fogDensity: 0.002,
    groundBaseHex: '#57524b',
    groundAltHex: '#9d9589',
    landmarks: [
      {
        id: 'ganymede-sulci',
        label: 'Uruk Sulcus Grooves',
        summary: 'Parallel ridges of bright water ice slicing across older dark silicate terrain.',
        kind: 'Ice',
        pos: [-14, 3.8, -26],
        scientificNote: 'Ganymede is the only moon known to generate an intrinsic dipole magnetic field.',
      },
    ],
  },
  {
    key: 'titan',
    name: 'Titan',
    parent: 'saturn',
    parentLabel: 'Saturn',
    radius: 0.31,
    orbitDist: 10.6,
    orbitSpeed: 0.18,
    initialAngle: 0.85,
    color: '#D9A559',
    accentHex: '#D8A252',
    distanceFromParent: '1.22M km from Saturn',
    gravityMs2: 1.352,
    temperatureRange: '-179 °C mean surface',
    atmosphere: '95% N₂ · 5% CH₄ · 1.45 bar haze',
    classification: 'Atmospheric Organic Moon',
    tagline: 'Thick golden nitrogen skies overhanging glassy lakes of liquid methane and ethane.',
    conditions: 'The only moon with a dense atmosphere, featuring organic rain cycles and soft dunes.',
    hazards: 'Sub-180 °C cryogenic liquids and low atmospheric visibility.',
    surfaceType: 'hazy',
    skyColor: '#7a5221',
    fogColor: '#70491e',
    fogDensity: 0.017,
    groundBaseHex: '#4f3a24',
    groundAltHex: '#9e7540',
    landmarks: [
      {
        id: 'titan-kraken',
        label: 'Kraken Mare Shoreline',
        summary: 'Dark reflective banks bordering a hydrocarbon sea beneath perpetual golden haze.',
        kind: 'Horizon',
        pos: [14, 2.2, -25],
        scientificNote: 'Atmospheric pressure at Titan’s surface is 45% higher than sea level on Earth.',
      },
    ],
  },
  {
    key: 'enceladus',
    name: 'Enceladus',
    parent: 'saturn',
    parentLabel: 'Saturn',
    radius: 0.16,
    orbitDist: 9.7,
    orbitSpeed: 0.28,
    initialAngle: 2.8,
    color: '#E7EDF2',
    accentHex: '#CFE5F2',
    distanceFromParent: '238,000 km from Saturn',
    gravityMs2: 0.113,
    temperatureRange: '-240 °C to -128 °C',
    atmosphere: 'Active water-ice geyser plumes',
    classification: 'Cryovolcanic Ice Moon',
    tagline: 'Blinding snow-white ice plains venting towering crystal geysers into Saturn’s E ring.',
    conditions: 'Highest reflectivity in the Solar System above a warm, mineral-rich hidden sea.',
    hazards: 'Ultra-low micro-gravity (0.01 g) and sudden supersonic ice-crystal vents.',
    surfaceType: 'icy',
    skyColor: '#02040a',
    fogColor: '#121822',
    fogDensity: 0.0025,
    groundBaseHex: '#b4c6d4',
    groundAltHex: '#eff5f9',
    landmarks: [
      {
        id: 'enceladus-tigers',
        label: 'South Polar Tiger Stripes',
        summary: 'Tectonic fissures launching delicate jets of frozen water vapor hundreds of km skyward.',
        kind: 'Ice',
        pos: [10, 3.0, -22],
        scientificNote: 'Cassini flew directly through these plumes and detected organic molecules and silica.',
      },
    ],
  },
  {
    key: 'triton',
    name: 'Triton',
    parent: 'neptune',
    parentLabel: 'Neptune',
    radius: 0.25,
    orbitDist: 5.8,
    orbitSpeed: -0.2, // Retrograde orbit!
    initialAngle: 1.1,
    color: '#B8B0B5',
    accentHex: '#C2B4C2',
    distanceFromParent: '354,800 km from Neptune',
    gravityMs2: 0.779,
    temperatureRange: '-235 °C mean surface',
    atmosphere: 'Ultra-thin N₂ haze',
    classification: 'Captured Kuiper Belt Moon',
    tagline: 'Pinkish nitrogen frost plains and dark cryovolcanic streaks orbiting Neptune backward.',
    conditions: 'Cantaloupe-textured cryogenic crust illuminated by dim distant sunlight.',
    hazards: 'Extreme cold nearing 38 Kelvin and active nitrogen geyser eruptions.',
    surfaceType: 'cryo',
    skyColor: '#04060e',
    fogColor: '#10101e',
    fogDensity: 0.0038,
    groundBaseHex: '#6c5c64',
    groundAltHex: '#c6b4ba',
    landmarks: [
      {
        id: 'triton-geyser',
        label: 'Nitrogen Cryo-Plume Field',
        summary: 'Dark wind-blown streaks left behind by erupting frozen nitrogen geysers.',
        kind: 'Ice',
        pos: [15, 2.8, -24],
        scientificNote: 'Triton’s retrograde orbit indicates it was captured from the ancient Kuiper Belt.',
      },
    ],
  },
];

export const MOON_BY_KEY: Record<MoonKey, MoonInfo> = MOONS.reduce(
  (acc, m) => {
    acc[m.key] = m;
    return acc;
  },
  {} as Record<MoonKey, MoonInfo>
);

export const MOONS_BY_PARENT: Partial<Record<PlanetKey, MoonInfo[]>> = MOONS.reduce(
  (acc, m) => {
    if (!acc[m.parent]) acc[m.parent] = [];
    acc[m.parent]!.push(m);
    return acc;
  },
  {} as Partial<Record<PlanetKey, MoonInfo[]>>
);

export const PLANET_ENVIRONMENTS: Record<Exclude<DestinationId, 'overview' | 'finale' | 'asteroid-belt'>, PlanetEnvironmentSpec> = {
  sun: {
    id: 'sun',
    name: 'The Sun',
    hasSolidSurface: false,
    gravityMs2: 274,
    distanceAU: 0.01,
    skyColor: '#2d0f02',
    fogColor: '#5c2405',
    fogDensity: 0.006,
    sunColor: '#ffcf70',
    sunIntensity: 3.6,
    ambientColor: '#a84b14',
    ambientIntensity: 0.95,
    pressureLabel: '0.87 bar (photosphere base)',
    heatLabel: '5,500 °C photosphere',
    terrainNote: 'Plasma flyby above churning magnetic granulation cells.',
    datasetNote: 'Simulated magnetohydrodynamic plasma inspired by SDO EUV imagery.',
    weather: {
      label: 'Solar Flare Activity',
      unit: '%',
      min: 20,
      max: 100,
      defaultVal: 60,
      step: 5,
      description: 'Adjusts simulated coronal prominence brightness and convection turbulence.',
    },
    atmosphericLayers: [
      {
        name: 'Photosphere',
        altitude: '0 – 500 km',
        temperature: '5,500 °C',
        composition: '73% H · 25% He plasma',
        description: 'The luminous visible surface woven with Earth-sized boiling convection granules.',
        colorHex: '#F3B45A',
        thicknessPct: 26,
      },
      {
        name: 'Chromosphere',
        altitude: '500 – 2,500 km',
        temperature: '4,500 – 20,000 °C',
        composition: 'Ionized hydrogen & helium',
        description: 'Crimson-amber transition layer where spicules and erupting prominences root.',
        colorHex: '#E06834',
        thicknessPct: 30,
      },
      {
        name: 'Corona',
        altitude: '2,500 – 1M+ km',
        temperature: '1,000,000+ °C',
        composition: 'Ultra-rarefied magnetic plasma',
        description: 'Outer pearlescent atmosphere launching the continuous supersonic solar wind.',
        colorHex: '#F6E1B5',
        thicknessPct: 44,
      },
    ],
    landmarks: [
      {
        id: 'sun-env-arch',
        label: 'Magnetic Prominence Arch',
        summary: 'A glowing loop of plasma arching hundreds of thousands of kilometers above active sunspots.',
        kind: 'Storm',
        pos: [0, 12, -32],
        scientificNote: 'Solar magnetic loops trap incandescent plasma for days or weeks before snapping.',
      },
      {
        id: 'sun-env-granule',
        label: 'Supergranulation Ridge',
        summary: 'Bright convective cells transporting fusion energy outward from the deep interior.',
        kind: 'Horizon',
        pos: [16, -2, -20],
        scientificNote: 'Each visible granule averages roughly 1,000 km across.',
      },
    ],
  },
  mercury: {
    id: 'mercury',
    name: 'Mercury',
    hasSolidSurface: true,
    gravityMs2: 3.7,
    distanceAU: 0.39,
    skyColor: '#010103',
    fogColor: '#040406',
    fogDensity: 0.0012,
    sunColor: '#fff6e8',
    sunIntensity: 4.1,
    ambientColor: '#1b1d24',
    ambientIntensity: 0.28,
    pressureLabel: '< 10⁻¹⁴ bar (exosphere)',
    heatLabel: '430 °C sunlit · -180 °C shadow',
    terrainNote: 'Simulated cratered terrain referencing MESSENGER global elevation.',
    datasetNote: 'Procedural heightfield styled after real Mercurian thrust scarps and ejecta basins.',
    atmosphericLayers: [
      {
        name: 'Surface-Bounded Exosphere',
        altitude: '0 – 1,500 km',
        temperature: '-180 to 430 °C',
        composition: 'O₂ · Na · H₂ · He · K traces',
        description: 'Not a true weather atmosphere—atoms hop freely across the rocky surface without colliding.',
        colorHex: '#9BA2AD',
        thicknessPct: 100,
      },
    ],
    landmarks: [
      {
        id: 'mercury-env-caloris',
        label: 'Caloris Basin Rim',
        summary: 'Towering impact-thrust ramparts baked under blinding unfiltered solar irradiance.',
        kind: 'Crater',
        pos: [18, 5.0, -28],
        scientificNote: 'Caloris Basin spans 1,550 km—one of the largest impact structures in our Solar System.',
      },
      {
        id: 'mercury-env-scarp',
        label: 'Discovery Rupes Scarp',
        summary: 'A curved compression cliff formed as Mercury’s oversized iron core cooled and contracted.',
        kind: 'Mountain',
        pos: [-16, 4.0, -22],
        scientificNote: 'Thrust scarps rise up to 3 km high and stretch hundreds of kilometers across the crust.',
      },
    ],
  },
  venus: {
    id: 'venus',
    name: 'Venus',
    hasSolidSurface: true,
    gravityMs2: 8.87,
    distanceAU: 0.72,
    skyColor: '#694418',
    fogColor: '#694418',
    fogDensity: 0.022,
    sunColor: '#ffd48a',
    sunIntensity: 1.6,
    ambientColor: '#8d5b24',
    ambientIntensity: 0.95,
    pressureLabel: '92.0 bar (crushing CO₂)',
    heatLabel: '465 °C surface furnace',
    terrainNote: 'Simulated basaltic volcanic plain beneath dense sulfuric acid clouds.',
    datasetNote: 'Atmospheric haze and amber scattering modeled on Venera lander surface panoramas.',
    weather: {
      label: 'Cloud Density & Haze',
      unit: '%',
      min: 30,
      max: 100,
      defaultVal: 78,
      step: 5,
      description: 'Simulated thickening of sulfuric acid decks and optical scattering.',
    },
    atmosphericLayers: [
      {
        name: 'Lower CO₂ Deck',
        altitude: '0 – 45 km',
        temperature: '465 → 110 °C',
        composition: '96.5% CO₂ · 3.5% N₂',
        description: 'Supercritical crushing greenhouse envelope trapping thermal infrared radiation.',
        colorHex: '#B6722E',
        thicknessPct: 38,
      },
      {
        name: 'Sulfuric Cloud Layers',
        altitude: '45 – 70 km',
        temperature: '110 → -45 °C',
        composition: 'H₂SO₄ aerosol droplets',
        description: 'Bright golden clouds super-rotating around the planet every four Earth days.',
        colorHex: '#DFB668',
        thicknessPct: 34,
      },
      {
        name: 'Upper Mesosphere',
        altitude: '70 – 120 km',
        temperature: '-45 → -100 °C',
        composition: 'CO₂ & trace CO haze',
        description: 'Thin upper haze radiating scattered amber sunlight into space.',
        colorHex: '#94774E',
        thicknessPct: 28,
      },
    ],
    landmarks: [
      {
        id: 'venus-env-maxwell',
        label: 'Maxwell Montes Ridge',
        summary: 'Jagged basalt highlands piercing into the slightly cooler upper CO₂ haze.',
        kind: 'Mountain',
        pos: [16, 6.2, -26],
        scientificNote: 'Rising 11 km above mean radius, Maxwell Montes is the highest mountain range on Venus.',
      },
      {
        id: 'venus-env-plain',
        label: 'Volcanic Basalt Flats',
        summary: 'Cracked obsidian-toned lava sheets lit solely by diffused amber sky glow.',
        kind: 'Volcano',
        pos: [-12, 2.2, -18],
        scientificNote: 'Over 80% of Venus’s surface consists of smooth volcanic flood plains.',
      },
    ],
  },
  earth: {
    id: 'earth',
    name: 'Earth',
    hasSolidSurface: true,
    gravityMs2: 9.81,
    distanceAU: 1.0,
    skyColor: '#5b96d0',
    fogColor: '#90b8da',
    fogDensity: 0.006,
    sunColor: '#fff9ee',
    sunIntensity: 3.1,
    ambientColor: '#74a2cc',
    ambientIntensity: 0.72,
    pressureLabel: '1.013 bar (sea level)',
    heatLabel: '15 °C global mean',
    terrainNote: 'Coastal highland viewpoint with Rayleigh sky, clouds, and polar aurora toggle.',
    datasetNote: 'Procedural landscape alongside Earth’s orbital day/night terminator shader.',
    weather: {
      label: 'Cloud Coverage',
      unit: '%',
      min: 10,
      max: 100,
      defaultVal: 55,
      step: 5,
      description: 'Simulated wispy cumulus and orbital cloud-layer density.',
    },
    secondaryWeather: {
      label: 'Aurora Intensity',
      unit: '%',
      min: 0,
      max: 100,
      defaultVal: 65,
      step: 5,
      description: 'Simulated geomagnetic oxygen and nitrogen emission curtains.',
    },
    atmosphericLayers: [
      {
        name: 'Troposphere',
        altitude: '0 – 12 km',
        temperature: '15 → -56 °C',
        composition: '78% N₂ · 21% O₂ · H₂O vapor',
        description: 'Contains 75% of atmospheric mass and virtually all weather and clouds.',
        colorHex: '#63A4E8',
        thicknessPct: 24,
      },
      {
        name: 'Stratosphere',
        altitude: '12 – 50 km',
        temperature: '-56 → -2 °C',
        composition: 'N₂ · O₂ · Ozone (O₃)',
        description: 'Calm layer sheltering the ozone shield that absorbs harsh ultraviolet flux.',
        colorHex: '#3B78C4',
        thicknessPct: 26,
      },
      {
        name: 'Mesosphere',
        altitude: '50 – 85 km',
        temperature: '-2 → -90 °C',
        composition: 'Thin dry air',
        description: 'Coldest atmospheric region where incoming micrometeoroids burn up.',
        colorHex: '#254C8A',
        thicknessPct: 24,
      },
      {
        name: 'Thermosphere',
        altitude: '85 – 600 km',
        temperature: 'Up to 1,500 °C (thin)',
        composition: 'Atomic O · N₂ · He',
        description: 'Home to polar auroras and low-Earth orbital stations.',
        colorHex: '#3AA68E',
        thicknessPct: 26,
      },
    ],
    landmarks: [
      {
        id: 'earth-env-aurora',
        label: 'Polar Aurora Ribbon',
        summary: 'Luminous emerald and violet curtains sparked by charged solar wind particles.',
        kind: 'Aurora',
        pos: [0, 14, -34],
        scientificNote: 'Green auroras form around 100 km altitude when electrons excite oxygen atoms.',
      },
      {
        id: 'earth-env-ridge',
        label: 'Coastal Alpine Vista',
        summary: 'Granite peaks overlooking deep sunlit liquid oceans beneath layered cirrus.',
        kind: 'Horizon',
        pos: [14, 5.2, -24],
        scientificNote: 'Earth remains the only known world sustaining permanent surface liquid oceans.',
      },
    ],
  },
  mars: {
    id: 'mars',
    name: 'Mars',
    hasSolidSurface: true,
    gravityMs2: 3.72,
    distanceAU: 1.52,
    skyColor: '#bfa090',
    fogColor: '#b78971',
    fogDensity: 0.009,
    sunColor: '#fff2de',
    sunIntensity: 2.75,
    ambientColor: '#9b7460',
    ambientIntensity: 0.68,
    pressureLabel: '0.006 bar (thin CO₂)',
    heatLabel: '-63 °C mean (-140 to 20 °C)',
    terrainNote: 'Simulated Martian canyon terrain inspired by MRO HiRISE imagery.',
    datasetNote: 'Procedural heightfield with rocky iron-oxide boulders and animated dust particles.',
    weather: {
      label: 'Dust Storm Intensity',
      unit: '%',
      min: 0,
      max: 100,
      defaultVal: 32,
      step: 5,
      description: 'Simulated suspension of iron-oxide dust particles reducing horizon visibility.',
    },
    atmosphericLayers: [
      {
        name: 'Lower Dusty Troposphere',
        altitude: '0 – 40 km',
        temperature: '-63 → -120 °C',
        composition: '95.3% CO₂ · 2.6% N₂ · 1.9% Ar',
        description: 'Thin convective layer carrying fine iron-oxide dust into seasonal global storms.',
        colorHex: '#CE6F4B',
        thicknessPct: 48,
      },
      {
        name: 'Middle Atmosphere & Mesosphere',
        altitude: '40 – 100 km',
        temperature: '-120 → -145 °C',
        composition: 'CO₂ ice clouds & trace CO',
        description: 'Crisp high-altitude zone where nocturnal carbon-dioxide ice clouds drift.',
        colorHex: '#9A5B47',
        thicknessPct: 52,
      },
    ],
    landmarks: [
      {
        id: 'mars-env-olympus',
        label: 'Olympus Mons Escarpment',
        summary: 'Layered basalt cliffs rising above dusty rust-red outflow plains.',
        kind: 'Mountain',
        pos: [19, 6.2, -30],
        scientificNote: 'Standing 21.9 km tall, Olympus Mons is the tallest volcano in the Solar System.',
      },
      {
        id: 'mars-env-valles',
        label: 'Valles Marineris Wall',
        summary: 'Vast stratified tectonic canyon plunging beneath thin salmon afternoon haze.',
        kind: 'Canyon',
        pos: [-16, 4.0, -24],
        scientificNote: 'Valles Marineris extends more than 4,000 km along Mars’s equatorial bulge.',
      },
    ],
  },
  jupiter: {
    id: 'jupiter',
    name: 'Jupiter',
    hasSolidSurface: false,
    gravityMs2: 24.79,
    distanceAU: 5.2,
    skyColor: '#8a6234',
    fogColor: '#a87842',
    fogDensity: 0.012,
    sunColor: '#ffeaad',
    sunIntensity: 2.15,
    ambientColor: '#b5864c',
    ambientIntensity: 0.92,
    pressureLabel: '1.0 bar (cloud-deck flyby)',
    heatLabel: '-145 °C ammonia tops',
    terrainNote: 'Atmospheric flyby above counter-rotating cloud strata — no solid surface.',
    datasetNote: 'Procedural dynamic zonal belts and cyclonic vortex shaders inspired by Juno.',
    weather: {
      label: 'Storm & Jet Activity',
      unit: '%',
      min: 20,
      max: 100,
      defaultVal: 62,
      step: 5,
      description: 'Simulated zonal wind shear speed and convective storm turbulence.',
    },
    atmosphericLayers: [
      {
        name: 'Ammonia Cloud Deck',
        altitude: '0 – 50 km (from 1 bar)',
        temperature: '-145 → -110 °C',
        composition: 'NH₃ ice crystals in H₂/He',
        description: 'Bright cream-ivory upper cloud zones framing darker rust-brown storm belts.',
        colorHex: '#DFBE92',
        thicknessPct: 36,
      },
      {
        name: 'Ammonium Hydrosulfide Haze',
        altitude: '-50 to -110 km',
        temperature: '-110 → -20 °C',
        composition: 'NH₄SH · H₂ · He',
        description: 'Warm amber-terracotta cloud bands swept by intense lightning storms.',
        colorHex: '#C27E4E',
        thicknessPct: 34,
      },
      {
        name: 'Water Cloud & Deep Interior',
        altitude: 'Below -110 km',
        temperature: '> 0 °C rising steeply',
        composition: 'H₂O droplets · supercritical H₂',
        description: 'Rapidly compressing envelope transitioning smoothly into liquid metallic hydrogen.',
        colorHex: '#7A543E',
        thicknessPct: 30,
      },
    ],
    landmarks: [
      {
        id: 'jupiter-env-grs',
        label: 'Great Red Spot Wall',
        summary: 'Colossal terraced crimson clouds churning counterclockwise at over 430 km/h.',
        kind: 'Storm',
        pos: [12, 3.2, -26],
        scientificNote: 'The anticyclone spans roughly 16,350 km across—wider than the entire Earth.',
      },
      {
        id: 'jupiter-env-deck',
        label: 'Equatorial Shear Deck',
        summary: 'Layered ivory ammonia plumes racing past deep terracotta troughs.',
        kind: 'Horizon',
        pos: [-16, 1.5, -22],
        scientificNote: 'Jupiter completes one full rotation in under 10 hours, driving rapid jet streams.',
      },
    ],
  },
  saturn: {
    id: 'saturn',
    name: 'Saturn',
    hasSolidSurface: false,
    gravityMs2: 10.44,
    distanceAU: 9.58,
    skyColor: '#35506d',
    fogColor: '#d9c698',
    fogDensity: 0.0058,
    sunColor: '#fff4d6',
    sunIntensity: 1.85,
    ambientColor: '#98aec2',
    ambientIntensity: 0.78,
    pressureLabel: '1.0 bar (upper deck flyby)',
    heatLabel: '-178 °C cloud tops',
    terrainNote: 'Ring-plane flyby navigating drifting icy boulders — no solid surface.',
    datasetNote: 'Simulated crystalline ring particles inspired by Cassini Grand Finale passes.',
    weather: {
      label: 'Ring Particle Visibility',
      unit: '%',
      min: 20,
      max: 100,
      defaultVal: 80,
      step: 5,
      description: 'Simulated forward-scattered brightness of drifting water-ice shards.',
    },
    atmosphericLayers: [
      {
        name: 'Upper Ammonia Haze',
        altitude: '0 – 100 km',
        temperature: '-178 → -135 °C',
        composition: '96.3% H₂ · 3.25% He · NH₃',
        description: 'Silky pale-gold photochemical haze smoothing Saturn’s subtle banded clouds.',
        colorHex: '#E0C78E',
        thicknessPct: 48,
      },
      {
        name: 'Deeper Sulfide & Water Decks',
        altitude: '100 – 350 km deep',
        temperature: '-135 → 0+ °C',
        composition: 'H₂ · He · NH₄SH · H₂O',
        description: 'Dense pressurized storms concealed beneath the golden stratospheric veil.',
        colorHex: '#A68E5E',
        thicknessPct: 52,
      },
    ],
    landmarks: [
      {
        id: 'saturn-env-cassini',
        label: 'Cassini Ice Corridor',
        summary: 'Thousands of tumbling water-ice boulders bordering the crisp 4,800 km division gap.',
        kind: 'Ring',
        pos: [15, 2.2, -22],
        scientificNote: 'Ring particles range in size from microscopic frost specks to house-sized ice blocks.',
      },
      {
        id: 'saturn-env-horizon',
        label: 'Golden Cloud Limb',
        summary: 'Saturn’s vast pale-butterscotch curvature lit obliquely by distant sunlight.',
        kind: 'Horizon',
        pos: [-16, 4.5, -28],
        scientificNote: 'Saturn has the lowest mean density of any planet—lighter than liquid water.',
      },
    ],
  },
  uranus: {
    id: 'uranus',
    name: 'Uranus',
    hasSolidSurface: false,
    gravityMs2: 8.69,
    distanceAU: 19.2,
    skyColor: '#4f8995',
    fogColor: '#94c5cf',
    fogDensity: 0.0095,
    sunColor: '#eafcff',
    sunIntensity: 1.7,
    ambientColor: '#7cb5c0',
    ambientIntensity: 0.82,
    pressureLabel: '1.0 bar (methane deck)',
    heatLabel: '-224 °C minimum cloud temp',
    terrainNote: 'Polar-tilt atmospheric flyby with faint vertical rings — no solid surface.',
    datasetNote: 'Simulated quiet methane haze inspired by Voyager 2 and JWST NIRCam observations.',
    weather: {
      label: 'Methane Haze Density',
      unit: '%',
      min: 20,
      max: 100,
      defaultVal: 55,
      step: 5,
      description: 'Simulated scattering depth of upper cyan photochemical aerosols.',
    },
    atmosphericLayers: [
      {
        name: 'Methane Photochemical Haze',
        altitude: '0 – 120 km',
        temperature: '-224 → -195 °C',
        composition: '82.5% H₂ · 15.2% He · 2.3% CH₄',
        description: 'Methane absorbs red sunlight, casting Uranus in tranquil pale aquamarine.',
        colorHex: '#8ED3DE',
        thicknessPct: 50,
      },
      {
        name: 'Hydrogen Sulfide Ice Clouds',
        altitude: 'Deep interior transition',
        temperature: 'Rising smoothly with depth',
        composition: 'H₂S · NH₃ · dense superionic ices',
        description: 'Calm outer strata hiding an electrically conductive mantle of water-ammonia ices.',
        colorHex: '#4F93A1',
        thicknessPct: 50,
      },
    ],
    landmarks: [
      {
        id: 'uranus-env-ring',
        label: 'Epsilon Vertical Ring',
        summary: 'A razor-narrow ribbon of dark ice arcing steeply across the polar twilight sky.',
        kind: 'Ring',
        pos: [12, 8.0, -28],
        scientificNote: 'Uranus rolls almost sideways on its orbit with a dramatic 97.77° axial tilt.',
      },
    ],
  },
  neptune: {
    id: 'neptune',
    name: 'Neptune',
    hasSolidSurface: false,
    gravityMs2: 11.15,
    distanceAU: 30.05,
    skyColor: '#040c24',
    fogColor: '#122f6c',
    fogDensity: 0.011,
    sunColor: '#e4f0ff',
    sunIntensity: 1.65,
    ambientColor: '#2d5ab0',
    ambientIntensity: 0.82,
    pressureLabel: '1.0 bar (supersonic deck)',
    heatLabel: '-214 °C cloud tops',
    terrainNote: 'High-speed sapphire atmospheric flyby — no solid surface.',
    datasetNote: 'Simulated high-altitude methane cirrus streaks inspired by Voyager 2 flyby frames.',
    weather: {
      label: 'Wind & Cirrus Speed',
      unit: '%',
      min: 20,
      max: 100,
      defaultVal: 72,
      step: 5,
      description: 'Simulated velocity of supersonic upper-troposphere ice ribbons.',
    },
    atmosphericLayers: [
      {
        name: 'Methane Cirrus Canopy',
        altitude: '0 – 80 km',
        temperature: '-214 → -190 °C',
        composition: '80% H₂ · 19% He · 1.5% CH₄',
        description: 'Fastest winds in the Solar System shearing crisp icy-white streaks across deep cobalt.',
        colorHex: '#6CA0FF',
        thicknessPct: 48,
      },
      {
        name: 'Deep Azure Storm Layer',
        altitude: '80 – 300 km deep',
        temperature: 'Warming steadily via internal heat',
        composition: 'H₂ · He · CH₄ · H₂S ices',
        description: 'Radiates 2.6 times more internal energy than it receives from the distant Sun.',
        colorHex: '#2C59BA',
        thicknessPct: 52,
      },
    ],
    landmarks: [
      {
        id: 'neptune-env-vortex',
        label: 'Great Dark Vortex',
        summary: 'Deep indigo high-pressure eye bordered by racing white methane companion clouds.',
        kind: 'Storm',
        pos: [-12, 3.0, -24],
        scientificNote: 'Neptune’s equatorial jet streams surpass 2,100 km/h—faster than the speed of sound on Earth.',
      },
    ],
  },
};

export function getEnvironmentSpec(id: BodyId): PlanetEnvironmentSpec {
  if (id in PLANET_ENVIRONMENTS) {
    return PLANET_ENVIRONMENTS[id as keyof typeof PLANET_ENVIRONMENTS];
  }
  const moon = MOON_BY_KEY[id as MoonKey];
  if (moon) {
    const parentEnv = PLANET_ENVIRONMENTS[moon.parent];
    return {
      id: moon.key,
      name: moon.name,
      hasSolidSurface: true,
      isMoon: true,
      parentKey: moon.parent,
      gravityMs2: moon.gravityMs2,
      distanceAU: parentEnv.distanceAU,
      skyColor: moon.skyColor,
      fogColor: moon.fogColor,
      fogDensity: moon.fogDensity,
      sunColor: parentEnv.sunColor,
      sunIntensity: parentEnv.sunIntensity,
      ambientColor: moon.fogColor,
      ambientIntensity: moon.surfaceType === 'hazy' ? 0.9 : 0.35,
      pressureLabel: moon.surfaceType === 'hazy' ? '1.45 bar (N₂/CH₄)' : 'Near vacuum',
      heatLabel: moon.temperatureRange,
      terrainNote: `Simulated ${moon.name} terrain with ${moon.parentLabel} dominating the sky.`,
      datasetNote: 'Procedural heightfield inspired by Cassini, Galileo, and Voyager mission imagery.',
      atmosphericLayers:
        moon.surfaceType === 'hazy'
          ? [
              {
                name: 'Orange Hydrocarbon Haze',
                altitude: '0 – 300 km',
                temperature: '-179 → -110 °C',
                composition: '95% N₂ · 5% CH₄ · tholins',
                description: 'Dense organic smog scattering amber sunlight and concealing liquid methane seas.',
                colorHex: '#D8A252',
                thicknessPct: 100,
              },
            ]
          : [
              {
                name: 'Tenuous Exosphere',
                altitude: '0 – 800 km',
                temperature: moon.temperatureRange,
                composition: moon.atmosphere,
                description: 'Extremely sparse envelope unable to scatter sunlight or sustain weather.',
                colorHex: moon.accentHex,
                thicknessPct: 100,
              },
            ],
      landmarks: moon.landmarks,
    };
  }
  return PLANET_ENVIRONMENTS.mars;
}

export const CURATED_EXPEDITIONS = [
  {
    id: 'inner-worlds',
    title: 'Inner Terrestrial Arc',
    stops: ['mercury', 'venus', 'earth', 'moon', 'mars'] as BodyId[],
    note: 'Sunlit craters, golden clouds, our home biosphere, and crimson canyons.',
  },
  {
    id: 'ringed-giants',
    title: 'Grand Giants & Rings',
    stops: ['jupiter', 'europa', 'saturn', 'titan', 'enceladus'] as BodyId[],
    note: 'Atmospheric flybys alongside icy ocean worlds and hydrocarbon shores.',
  },
  {
    id: 'outer-frontier',
    title: 'Deep Ice Frontier',
    stops: ['saturn', 'uranus', 'neptune', 'triton'] as BodyId[],
    note: 'Distant turquoise horizons, supersonic storms, and retrograde Kuiper moons.',
  },
];

export const DROP_OBJECTS = [
  { id: 'steel-sphere', label: 'Steel Sphere (1 kg)', icon: '●' },
  { id: 'astro-hammer', label: 'Geological Hammer', icon: '▲' },
  { id: 'feather-sample', label: 'Falcon Feather (vacuum)', icon: '◆' },
];
