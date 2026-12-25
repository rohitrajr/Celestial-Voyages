import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  BUSINESS_INQUIRY_EMAIL,
  MAX_SPACEPLANE_SEATS,
  buildInquiryDraft,
  calculateEstimatedTotal,
  getTourRoute,
  getTravelPackage,
  type TourRouteId,
  type TravelPackageId,
} from './src/data/spaceplaneTours.ts';

const FIREBASE_PROJECT_ID = (
  process.env.VITE_FIREBASE_PROJECT_ID ||
  process.env.FIREBASE_PROJECT_ID ||
  ''
).trim();

function getAdminAuth() {
  if (!FIREBASE_PROJECT_ID) return null;
  const app = getApps().length ? getApp() : initializeApp({ projectId: FIREBASE_PROJECT_ID });
  return getAuth(app);
}

async function verifyAdminRequest(req: Request): Promise<{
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
      error: 'Firebase project ID is not configured on the server yet.',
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

async function verifyCustomerRequest(req: Request): Promise<{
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
      error: 'Firebase project ID is not configured on the server yet.',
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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Lightweight per-IP rate limiter (max 8 inquiries per 10 minutes)
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 8;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const prev = (rateBuckets.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX) {
    rateBuckets.set(ip, prev);
    return false;
  }
  prev.push(now);
  rateBuckets.set(ip, prev);
  return true;
}

function cleanSingleLine(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanMultiLine(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLen);
}

const VALID_ROUTE_IDS = new Set<TourRouteId>([
  'lunar-discovery',
  'rocky-worlds',
  'outer-voyage',
  'grand-solar',
]);
const VALID_PACKAGE_IDS = new Set<TravelPackageId>(['explorer', 'premium', 'luxury']);
const VALID_SEAT_RE = /^[1-5][A-D]$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const dbId = (process.env.VITE_FIREBASE_DATABASE_ID || '').trim();
    res.json({
      ok: true,
      emailConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
      firebaseConfigured: Boolean(FIREBASE_PROJECT_ID),
      firebaseProjectId: FIREBASE_PROJECT_ID || null,
      firebaseDatabaseId: dbId && dbId !== '(default)' ? dbId : '(default)',
      adminEmail: BUSINESS_INQUIRY_EMAIL,
    });
  });

  app.post('/api/admin/verify', async (req: Request, res: Response) => {
    const check = await verifyAdminRequest(req);
    if (!check.ok) {
      res.status(check.status).json({ authorized: false, error: check.error });
      return;
    }
    res.json({ authorized: true, email: check.email, uid: check.uid });
  });

  app.post('/api/admin/notify-booking-status', async (req: Request, res: Response) => {
    const check = await verifyAdminRequest(req);
    if (!check.ok) {
      res.status(check.status).json({ delivered: false, error: check.error });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const bookingId = cleanSingleLine(body.bookingId, 64);
    const customerEmail = cleanSingleLine(body.customerEmail, 160);
    const customerName = cleanSingleLine(body.customerName, 120);
    const status = cleanSingleLine(body.status, 32);
    const routeName = cleanSingleLine(body.routeName, 80);
    const departureDate = cleanSingleLine(body.departureDate, 32);
    const adminNote = cleanMultiLine(body.adminNote, 800);
    const assignedSeats = Array.isArray(body.assignedSeats)
      ? body.assignedSeats
          .map((s) => cleanSingleLine(s, 4).toUpperCase())
          .filter((s) => VALID_SEAT_RE.test(s))
          .slice(0, MAX_SPACEPLANE_SEATS)
      : [];

    if (!EMAIL_RE.test(customerEmail)) {
      res.status(400).json({ delivered: false, error: 'Invalid customer email address.' });
      return;
    }
    if (!['approved', 'declined', 'flight_update'].includes(status)) {
      res.status(400).json({ delivered: false, error: 'Invalid booking notification status.' });
      return;
    }

    const subject =
      status === 'approved'
        ? `[Celestial Voyages] Fictional Inquiry ${bookingId} Approved`
        : status === 'declined'
          ? `[Celestial Voyages] Update on Fictional Inquiry ${bookingId}`
          : `[Celestial Voyages] Schedule Update for ${bookingId}`;

    const text = [
      `Hello ${customerName || 'Traveler'},`,
      ``,
      `Your fictional Celestial Voyages spaceplane inquiry (${bookingId}) has an update:`,
      `Status: ${status.replace('_', ' ').toUpperCase()}`,
      `Route: ${routeName}`,
      `Departure Date: ${departureDate || 'TBD'}`,
      `Assigned Seats: ${assignedSeats.length ? assignedSeats.join(', ') : 'Not assigned'}`,
      ``,
      adminNote ? `Message from Mission Coordinator:\n${adminNote}\n` : '',
      `Note: Celestial Voyages is a fictional space tourism showcase. No payment has been charged.`,
      `Reply to: ${BUSINESS_INQUIRY_EMAIL}`,
    ]
      .filter(Boolean)
      .join('\n');

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const fromAddr = process.env.RESEND_FROM_EMAIL?.trim() || 'Celestial Voyages <onboarding@resend.dev>';

    if (!apiKey) {
      res.status(200).json({
        delivered: false,
        reason: 'email_service_not_configured',
        message: 'Email provider is not configured (missing RESEND_API_KEY). Status saved in Firestore only.',
      });
      return;
    }

    try {
      const emailResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [customerEmail],
          reply_to: BUSINESS_INQUIRY_EMAIL,
          subject,
          text,
        }),
      });
      const result = (await emailResp.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!emailResp.ok || !result.id) {
        res.status(502).json({
          delivered: false,
          reason: 'provider_rejected',
          message: result.message || 'Email provider rejected customer notification.',
        });
        return;
      }
      res.status(200).json({
        delivered: true,
        providerMessageId: result.id,
        message: `Status notification email accepted for delivery to ${customerEmail}.`,
      });
    } catch {
      res.status(502).json({
        delivered: false,
        reason: 'network_error',
        message: 'Network error while reaching email provider.',
      });
    }
  });

  app.post('/api/bookings/notify-created', async (req: Request, res: Response) => {
    const check = await verifyCustomerRequest(req);
    if (!check.ok || !check.email || !check.uid) {
      res.status(check.status).json({ delivered: false, error: check.error });
      return;
    }

    const rateKey = `${req.ip || 'unknown'}:${check.uid}`;
    if (!checkRateLimit(rateKey)) {
      res.status(429).json({
        delivered: false,
        error: 'Too many reservation notifications sent recently. Please wait a few minutes.',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const bookingId = cleanSingleLine(body.bookingId, 64);
    const customerName = cleanSingleLine(body.customerName, 120);
    const departureDate = cleanSingleLine(body.departureDate, 32);
    const routeId = cleanSingleLine(body.routeId, 40) as TourRouteId;
    const packageId = cleanSingleLine(body.packageId, 32) as TravelPackageId;
    const specialRequests = cleanMultiLine(body.specialRequests, 1200);
    const passengersRaw = Number(body.passengers);
    const passengers = Number.isFinite(passengersRaw) ? Math.round(passengersRaw) : 0;

    if (!bookingId || !/^[a-zA-Z0-9_-]{4,64}$/.test(bookingId)) {
      res.status(400).json({ delivered: false, error: 'Invalid booking reference ID.' });
      return;
    }
    if (customerName.length < 2) {
      res.status(400).json({ delivered: false, error: 'Customer name is required.' });
      return;
    }
    if (!departureDate || !/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
      res.status(400).json({ delivered: false, error: 'Valid departure date is required.' });
      return;
    }
    if (passengers < 1 || passengers > MAX_SPACEPLANE_SEATS) {
      res.status(400).json({
        delivered: false,
        error: `Passengers must be between 1 and ${MAX_SPACEPLANE_SEATS}.`,
      });
      return;
    }
    if (!VALID_ROUTE_IDS.has(routeId) || !VALID_PACKAGE_IDS.has(packageId)) {
      res.status(400).json({ delivered: false, error: 'Invalid route or package selected.' });
      return;
    }

    const requestedSeats = Array.isArray(body.requestedSeats)
      ? Array.from(
          new Set(
            body.requestedSeats
              .map((s) => cleanSingleLine(s, 4).toUpperCase())
              .filter((s) => VALID_SEAT_RE.test(s))
          )
        ).slice(0, MAX_SPACEPLANE_SEATS)
      : [];

    const route = getTourRoute(routeId);
    const pkg = getTravelPackage(packageId);
    const estimatedTotalUsd = calculateEstimatedTotal(routeId, packageId, passengers);

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const fromAddr = process.env.RESEND_FROM_EMAIL?.trim() || 'Celestial Voyages <onboarding@resend.dev>';

    if (!apiKey) {
      res.status(200).json({
        delivered: false,
        reason: 'email_service_not_configured',
        estimatedTotalUsd,
        message:
          'Reservation saved in Firestore. Automatic email alert is not configured on this server (missing RESEND_API_KEY).',
      });
      return;
    }

    const subject = `[Celestial Voyages] New Reservation ${bookingId} — ${customerName}`;
    const text = [
      `A new authenticated seat reservation request was submitted on Celestial Voyages.`,
      ``,
      `Booking ID: ${bookingId}`,
      `Customer UID: ${check.uid}`,
      `Customer Name: ${customerName}`,
      `Verified Email (Reply-To): ${check.email}`,
      `Route: ${route.name}`,
      `Package: ${pkg.name}`,
      `Departure Date: ${departureDate}`,
      `Passengers: ${passengers} / ${MAX_SPACEPLANE_SEATS}`,
      `Requested Seats: ${requestedSeats.length ? requestedSeats.join(', ') : 'Any available'}`,
      `Authoritative Est. Total (Fictional): $${estimatedTotalUsd.toLocaleString('en-US')}`,
      specialRequests ? `\nSpecial Requests:\n${specialRequests}` : '',
      ``,
      `Review and allocate seats in the Celestial Voyages Admin Panel.`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const emailResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [BUSINESS_INQUIRY_EMAIL],
          reply_to: check.email,
          subject,
          text,
        }),
      });
      const result = (await emailResp.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!emailResp.ok || !result.id) {
        res.status(502).json({
          delivered: false,
          reason: 'provider_rejected',
          estimatedTotalUsd,
          message: result.message || 'Email provider rejected the reservation alert.',
        });
        return;
      }
      res.status(200).json({
        delivered: true,
        providerMessageId: result.id,
        estimatedTotalUsd,
        message: `Reservation alert email accepted for delivery to ${BUSINESS_INQUIRY_EMAIL}.`,
      });
    } catch {
      res.status(502).json({
        delivered: false,
        reason: 'network_error',
        estimatedTotalUsd,
        message: 'Network error while reaching email provider.',
      });
    }
  });

  app.post('/api/inquiries', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        delivered: false,
        error: 'Too many inquiries submitted from this address. Please wait a few minutes and try again.',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const customerName = cleanSingleLine(body.customerName, 120);
    const customerEmail = cleanSingleLine(body.customerEmail, 160);
    const departureDate = cleanSingleLine(body.departureDate, 32);
    const routeId = cleanSingleLine(body.routeId, 40) as TourRouteId;
    const packageId = cleanSingleLine(body.packageId, 32) as TravelPackageId;
    const specialRequests = cleanMultiLine(body.specialRequests, 1200);
    const passengersRaw = Number(body.passengers);
    const passengers = Number.isFinite(passengersRaw) ? Math.round(passengersRaw) : 0;

    if (!customerName) {
      res.status(400).json({ delivered: false, error: 'Customer name is required.' });
      return;
    }
    if (!EMAIL_RE.test(customerEmail)) {
      res.status(400).json({ delivered: false, error: 'Please provide a valid email address.' });
      return;
    }
    if (!departureDate || !/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
      res.status(400).json({ delivered: false, error: 'Please choose a valid departure date.' });
      return;
    }
    if (passengers < 1 || passengers > MAX_SPACEPLANE_SEATS) {
      res.status(400).json({
        delivered: false,
        error: `Passengers must be between 1 and ${MAX_SPACEPLANE_SEATS}.`,
      });
      return;
    }
    if (!VALID_ROUTE_IDS.has(routeId)) {
      res.status(400).json({ delivered: false, error: 'Invalid tour route selected.' });
      return;
    }
    if (!VALID_PACKAGE_IDS.has(packageId)) {
      res.status(400).json({ delivered: false, error: 'Invalid travel package selected.' });
      return;
    }

    const seatsInput = Array.isArray(body.seats) ? body.seats : [];
    const seats = Array.from(
      new Set(
        seatsInput
          .map((s) => cleanSingleLine(s, 4).toUpperCase())
          .filter((s) => VALID_SEAT_RE.test(s))
      )
    ).slice(0, MAX_SPACEPLANE_SEATS);

    const route = getTourRoute(routeId);
    const pkg = getTravelPackage(packageId);
    // Compute authoritative fictional estimate on the server (never trust client price)
    const estimatedTotalUsd = calculateEstimatedTotal(routeId, packageId, passengers);
    const reference = `CV-${Math.floor(100000 + Math.random() * 900000)}`;

    const draft = buildInquiryDraft({
      reference,
      customerName,
      customerEmail,
      departureDate,
      passengers,
      routeName: route.name,
      packageName: pkg.name,
      seats,
      specialRequests,
      estimatedTotalUsd,
    });

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const fromAddr = process.env.RESEND_FROM_EMAIL?.trim() || 'Celestial Voyages <onboarding@resend.dev>';

    if (!apiKey) {
      res.status(200).json({
        delivered: false,
        reason: 'email_service_not_configured',
        reference,
        estimatedTotalUsd,
        message:
          'Automatic server email delivery is not configured yet (missing RESEND_API_KEY secret). Use the ready-to-send draft addressed to rr9831204@gmail.com below.',
        draft,
      });
      return;
    }

    try {
      const emailResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [BUSINESS_INQUIRY_EMAIL],
          reply_to: customerEmail,
          subject: draft.subject,
          text: draft.body,
        }),
      });

      const result = (await emailResp.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!emailResp.ok || !result.id) {
        res.status(502).json({
          delivered: false,
          reason: 'provider_rejected',
          reference,
          estimatedTotalUsd,
          message:
            result.message ||
            'Email provider rejected delivery. Please use the email draft addressed to rr9831204@gmail.com instead.',
          draft,
        });
        return;
      }

      res.status(200).json({
        delivered: true,
        providerMessageId: result.id,
        reference,
        estimatedTotalUsd,
        message: `Inquiry accepted for delivery to ${BUSINESS_INQUIRY_EMAIL} with reply-to ${customerEmail}.`,
        draft,
      });
    } catch {
      res.status(502).json({
        delivered: false,
        reason: 'network_error',
        reference,
        estimatedTotalUsd,
        message:
          'Could not reach the email delivery service. Please use the ready-to-send email draft below.',
        draft,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Celestial Voyages listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
