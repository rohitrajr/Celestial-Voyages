import type { IncomingMessage, ServerResponse } from 'http';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export const BUSINESS_INQUIRY_EMAIL = 'rr9831204@gmail.com';
export const MAX_SPACEPLANE_SEATS = 20;

export type TourRouteId = 'lunar-discovery' | 'rocky-worlds' | 'outer-voyage' | 'grand-solar';
export type TravelPackageId = 'explorer' | 'premium' | 'luxury';

const TOUR_ROUTE_MAP: Record<TourRouteId, { name: string; basePricePerGuest: number }> = {
  'lunar-discovery': { name: 'Lunar Discovery', basePricePerGuest: 24000 },
  'rocky-worlds': { name: 'Rocky Worlds', basePricePerGuest: 48000 },
  'outer-voyage': { name: 'Outer Planet Voyage', basePricePerGuest: 82000 },
  'grand-solar': { name: 'Grand Solar Expedition', basePricePerGuest: 128000 },
};

const TRAVEL_PACKAGE_MAP: Record<
  TravelPackageId,
  { name: string; multiplier: number; surchargePerGuest: number }
> = {
  explorer: { name: 'Explorer', multiplier: 1.0, surchargePerGuest: 0 },
  premium: { name: 'Premium', multiplier: 1.35, surchargePerGuest: 4500 },
  luxury: { name: 'Luxury', multiplier: 1.8, surchargePerGuest: 12000 },
};

export const VALID_SEAT_RE = /^[1-5][A-D]$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidRouteId(val: string): val is TourRouteId {
  return val in TOUR_ROUTE_MAP;
}

export function isValidPackageId(val: string): val is TravelPackageId {
  return val in TRAVEL_PACKAGE_MAP;
}

export function getRouteName(id: TourRouteId): string {
  return TOUR_ROUTE_MAP[id].name;
}

export function getPackageName(id: TravelPackageId): string {
  return TRAVEL_PACKAGE_MAP[id].name;
}

export function calculateEstimatedTotal(
  routeId: TourRouteId,
  packageId: TravelPackageId,
  passengers: number
): number {
  const route = TOUR_ROUTE_MAP[routeId];
  const pkg = TRAVEL_PACKAGE_MAP[packageId];
  const count = Math.max(1, Math.min(MAX_SPACEPLANE_SEATS, Math.round(passengers || 1)));
  return Math.round((route.basePricePerGuest * pkg.multiplier + pkg.surchargePerGuest) * count);
}

export function getFirebaseProjectId(): string {
  return (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    ''
  ).trim();
}

export function getFirebaseDatabaseId(): string {
  const dbId = (process.env.VITE_FIREBASE_DATABASE_ID || '').trim();
  return dbId && dbId !== '(default)' ? dbId : '(default)';
}

function getAdminAuth() {
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export type VercelReq = IncomingMessage & {
  body?: unknown;
};

export type VercelRes = ServerResponse & {
  status?: (code: number) => VercelRes;
  json?: (data: unknown) => void;
};

export function sendJson(res: VercelRes, statusCode: number, payload: unknown): void {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const nextRes = res.status(statusCode);
    if (typeof nextRes.json === 'function') {
      nextRes.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export async function readJsonBody(req: VercelReq): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    if (chunks.reduce((sum, c) => sum + c.length, 0) > 16 * 1024) {
      throw new Error('Request payload too large.');
    }
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function cleanSingleLine(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function cleanMultiLine(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLen);
}

export async function verifyAdminRequest(req: VercelReq): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  email?: string;
  uid?: string;
}> {
  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return {
      ok: false,
      status: 503,
      error: 'Firebase project ID is not configured on the server yet (set FIREBASE_PROJECT_ID).',
    };
  }
  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { ok: false, status: 401, error: 'Missing Authorization Bearer token.' };
  }
  try {
    const decoded = await adminAuth.verifyIdToken(match[1].trim());
    const email = String(decoded.email || '').toLowerCase();
    if (!decoded.email_verified || email !== BUSINESS_INQUIRY_EMAIL.toLowerCase()) {
      return {
        ok: false,
        status: 403,
        error: `Access denied. Only verified account ${BUSINESS_INQUIRY_EMAIL} is authorized.`,
      };
    }
    return { ok: true, status: 200, email, uid: decoded.uid };
  } catch {
    return { ok: false, status: 401, error: 'Invalid or expired Firebase ID token.' };
  }
}

export async function verifyCustomerRequest(req: VercelReq): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  email?: string;
  uid?: string;
}> {
  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return {
      ok: false,
      status: 503,
      error: 'Firebase project ID is not configured on the server yet (set FIREBASE_PROJECT_ID).',
    };
  }
  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { ok: false, status: 401, error: 'Missing Authorization Bearer token.' };
  }
  try {
    const decoded = await adminAuth.verifyIdToken(match[1].trim());
    const email = String(decoded.email || '').trim().toLowerCase();
    if (!decoded.email_verified || !EMAIL_RE.test(email)) {
      return {
        ok: false,
        status: 403,
        error: 'A verified Google email account is required to reserve seats.',
      };
    }
    return { ok: true, status: 200, email, uid: decoded.uid };
  } catch {
    return { ok: false, status: 401, error: 'Invalid or expired Firebase ID token.' };
  }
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
  const formattedPrice = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(params.estimatedTotalUsd);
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
    `Estimated Fictional Price: ${formattedPrice}`,
    ``,
    `Special Requests:`,
    params.specialRequests.trim() || 'None specified.',
    ``,
    `Note: This inquiry is for the fictional Celestial Voyages space tourism showcase. No payment has been processed.`,
  ].join('\n');

  const mailtoUrl = `mailto:${BUSINESS_INQUIRY_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { to: BUSINESS_INQUIRY_EMAIL, subject, body, mailtoUrl };
}
