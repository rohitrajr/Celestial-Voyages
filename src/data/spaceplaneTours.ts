import type { BodyId } from './planetsExtended';

export const BUSINESS_INQUIRY_EMAIL = 'rr9831204@gmail.com';
export const MAX_SPACEPLANE_SEATS = 20;
export const SPACEPLANE_REFERENCE_IMG = '/assets/aistudio/airbus-aircraft-cutout_f5558ddc.png';

export type TourRouteId = 'lunar-discovery' | 'rocky-worlds' | 'outer-voyage' | 'grand-solar';
export type TravelPackageId = 'explorer' | 'premium' | 'luxury';
export type SpaceplaneCameraMode = 'external' | 'cockpit' | 'window' | 'wide' | 'flyby';

export interface TourRouteSpec {
  id: TourRouteId;
  name: string;
  tagline: string;
  stops: BodyId[];
  stopLabels: string[];
  durationLabel: string;
  basePricePerGuest: number; // Fictional showcase pricing (USD)
  accentHex: string;
  description: string;
}

export interface TravelPackageSpec {
  id: TravelPackageId;
  name: string;
  multiplier: number;
  surchargePerGuest: number;
  badge: string;
  perks: string[];
}

export interface SeatSpec {
  id: string; // e.g., "1A" .. "5D"
  row: number; // 1..5
  col: 'A' | 'B' | 'C' | 'D';
  isWindow: boolean;
  side: 'port' | 'starboard';
  defaultAvailable: boolean;
  cabinZone: 'Forward Lounge' | 'Mid-Deck Observatory' | 'Aft Horizon';
  viewAngleLabel: string;
}

export interface BookingInquiryRecord {
  reference: string;
  createdAt: string;
  customerName: string;
  customerEmail: string;
  departureDate: string;
  passengers: number;
  routeId: TourRouteId;
  routeName: string;
  packageId: TravelPackageId;
  packageName: string;
  seats: string[];
  specialRequests: string;
  estimatedTotalUsd: number;
  deliveryStatus: 'accepted' | 'draft_only' | 'failed';
  deliveryNote: string;
}

export const TOUR_ROUTES: TourRouteSpec[] = [
  {
    id: 'lunar-discovery',
    name: 'Lunar Discovery',
    tagline: 'Moon craters, Tycho ejecta rays, and dramatic Earthrise.',
    stops: ['moon'],
    stopLabels: ['Moon'],
    durationLabel: '3 Days (Simulated)',
    basePricePerGuest: 24000,
    accentHex: '#b8c4d8',
    description: 'Low-altitude orbital loop and crater landing pad departure across Mare Tranquillitatis with panoramic Earthrise viewing.',
  },
  {
    id: 'rocky-worlds',
    name: 'Rocky Worlds',
    tagline: 'Moon, Mercury, Venus haze, and Martian rust canyons.',
    stops: ['moon', 'mercury', 'venus', 'mars'],
    stopLabels: ['Moon', 'Mercury', 'Venus', 'Mars'],
    durationLabel: '14 Days (Simulated)',
    basePricePerGuest: 48000,
    accentHex: '#cf7c52',
    description: 'Inner solar system expedition comparing cratered airless crusts, golden sulfuric cloud tops, and Martian dust horizons.',
  },
  {
    id: 'outer-voyage',
    name: 'Outer Planet Voyage',
    tagline: 'Jupiter storms, Saturn icy rings, Uranus, and Neptune winds.',
    stops: ['jupiter', 'saturn', 'uranus', 'neptune'],
    stopLabels: ['Jupiter', 'Saturn', 'Uranus', 'Neptune'],
    durationLabel: '28 Days (Simulated)',
    basePricePerGuest: 82000,
    accentHex: '#d4a85f',
    description: 'High-altitude safe-distance atmospheric flybys around the gas and ice giants, including a Saturn ring-plane crossing.',
  },
  {
    id: 'grand-solar',
    name: 'Grand Solar Expedition',
    tagline: 'All 8 planets, the Moon, and distant Sun plasma observation.',
    stops: ['moon', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'sun'],
    stopLabels: ['Moon', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Sun'],
    durationLabel: '45 Days (Simulated)',
    basePricePerGuest: 128000,
    accentHex: '#f0b868',
    description: 'The flagship celestial voyage departing Lunar Base Alpha across every major world and concluding with distant solar corona observation.',
  },
];

export const TRAVEL_PACKAGES: TravelPackageSpec[] = [
  {
    id: 'explorer',
    name: 'Explorer',
    multiplier: 1.0,
    surchargePerGuest: 0,
    badge: 'Standard Cabin',
    perks: [
      'Ergonomic reclined observation seat',
      'Shared panoramic skylight & telemetry feed',
      'Digital inquiry receipt & route briefing',
    ],
  },
  {
    id: 'premium',
    name: 'Premium',
    multiplier: 1.35,
    surchargePerGuest: 4500,
    badge: 'Priority Window',
    perks: [
      'Priority window seat selection (A / D columns)',
      'Dedicated low-glare optical viewing visor',
      'Guided planetary science audio commentary',
    ],
  },
  {
    id: 'luxury',
    name: 'Luxury',
    multiplier: 1.8,
    surchargePerGuest: 12000,
    badge: 'Forward Lounge',
    perks: [
      'Row 1 Forward Lounge suite seat option',
      'Extended Saturn ring & Earthrise photo windows',
      'Private fictional flight-deck preview session',
    ],
  },
];

// 20-seat cabin layout (5 rows × 4 seats: A & D are panoramic window seats, B & C are aisle seats)
export const CABIN_SEATS: SeatSpec[] = Array.from({ length: 5 }, (_, rowIdx) => {
  const row = rowIdx + 1;
  const zone: SeatSpec['cabinZone'] =
    row === 1 ? 'Forward Lounge' : row <= 3 ? 'Mid-Deck Observatory' : 'Aft Horizon';
  return (['A', 'B', 'C', 'D'] as const).map((col) => {
    const isWindow = col === 'A' || col === 'D';
    const side: 'port' | 'starboard' = col === 'A' || col === 'B' ? 'port' : 'starboard';
    // Realistic mix: 17 available, 3 pre-reserved demo seats? Keep all 20 selectable so booking up to 20 works cleanly!
    return {
      id: `${row}${col}`,
      row,
      col,
      isWindow,
      side,
      defaultAvailable: true,
      cabinZone: zone,
      viewAngleLabel: isWindow
        ? side === 'port'
          ? 'Unobstructed Port Horizon Dome'
          : 'Unobstructed Starboard Ring View'
        : 'Central Aisle · Overhead Skylight',
    };
  });
}).flat();

export const CAMERA_MODES: Array<{ id: SpaceplaneCameraMode; label: string; shortLabel: string }> = [
  { id: 'external', label: 'External Tracking Camera', shortLabel: 'Tracking' },
  { id: 'cockpit', label: 'Cockpit Camera', shortLabel: 'Cockpit' },
  { id: 'window', label: 'Passenger Window Camera', shortLabel: 'Window' },
  { id: 'wide', label: 'Wide Cinematic Camera', shortLabel: 'Wide' },
  { id: 'flyby', label: 'Planet Flyby Camera', shortLabel: 'Flyby' },
];

export function getTourRoute(id: TourRouteId): TourRouteSpec {
  return TOUR_ROUTES.find((r) => r.id === id) ?? TOUR_ROUTES[0];
}

export function getTravelPackage(id: TravelPackageId): TravelPackageSpec {
  return TRAVEL_PACKAGES.find((p) => p.id === id) ?? TRAVEL_PACKAGES[0];
}

export function calculateEstimatedTotal(
  routeId: TourRouteId,
  packageId: TravelPackageId,
  passengers: number
): number {
  const route = getTourRoute(routeId);
  const pkg = getTravelPackage(packageId);
  const count = Math.max(1, Math.min(MAX_SPACEPLANE_SEATS, Math.round(passengers || 1)));
  return Math.round((route.basePricePerGuest * pkg.multiplier + pkg.surchargePerGuest) * count);
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function buildInquiryDraft(params: {
  reference: string;
  customerName: string;
  customerEmail: string;
  departureDate: string;
  passengers: number;
  routeName: string;
  packageName: string;
  seats: string[];
  specialRequests: string;
  estimatedTotalUsd: number;
}): { to: string; subject: string; body: string; mailtoUrl: string } {
  const subject = `[Celestial Voyages Fictional Inquiry ${params.reference}] ${params.routeName} (${params.passengers} guests)`;
  const body = [
    `Celestial Voyages — Fictional Spaceplane Tour Inquiry`,
    `Reference: ${params.reference}`,
    `Status: Unconfirmed Inquiry Receipt`,
    ``,
    `Customer Name: ${params.customerName}`,
    `Customer Email (Reply-To): ${params.customerEmail}`,
    `Requested Departure Date: ${params.departureDate}`,
    `Passengers: ${params.passengers} / ${MAX_SPACEPLANE_SEATS}`,
    `Selected Route: ${params.routeName}`,
    `Travel Package: ${params.packageName}`,
    `Seat Preferences: ${params.seats.length > 0 ? params.seats.join(', ') : 'No preference'}`,
    `Estimated Fictional Price: ${formatUsd(params.estimatedTotalUsd)}`,
    ``,
    `Special Requests:`,
    params.specialRequests.trim() || 'None specified.',
    ``,
    `Note: This inquiry is for the fictional Celestial Voyages space tourism showcase. No payment has been processed.`,
  ].join('\n');

  const mailtoUrl = `mailto:${BUSINESS_INQUIRY_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { to: BUSINESS_INQUIRY_EMAIL, subject, body, mailtoUrl };
}
