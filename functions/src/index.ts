/**
 * Celestial Voyages — Deployable Firebase Cloud Functions (Gen 2, Node.js 20)
 *
 * Project: celestial-voyages
 * Secrets (Google Cloud Secret Manager — NEVER hardcode):
 *   firebase functions:secrets:set RESEND_API_KEY
 *   Optional env var: RESEND_FROM_EMAIL (defaults to Celestial Voyages <onboarding@resend.dev>)
 *
 * Functions exported:
 *   1. onBookingCreated       — recomputes authoritative price, sends admin alert via Resend to rr9831204@gmail.com
 *   2. onBookingStatusChanged — sends customer status update email via Resend & logs audit record
 *   3. allocateSeatsCallable  — verified-admin atomic seat reservation transaction (1A..5D, max 20 seats)
 *
 * Do NOT deploy until you have reviewed firestore.rules and configured secrets.
 */

import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

if (!getApps().length) {
  initializeApp();
}

const db = getFirestore();

const AUTHORIZED_ADMIN_EMAIL = 'rr9831204@gmail.com';
const VALID_SEAT_RE = /^[1-5][A-D]$/;
const MAX_SEATS = 20;

const resendApiKey = defineSecret('RESEND_API_KEY');

// Server-authoritative fictional pricing table (matches src/data/spaceplaneTours.ts)
const ROUTE_BASE_PRICES: Record<string, number> = {
  'lunar-discovery': 24000,
  'rocky-worlds': 48000,
  'outer-voyage': 82000,
  'grand-solar': 128000,
};

const PACKAGE_PRICING: Record<string, { multiplier: number; surchargePerGuest: number }> = {
  explorer: { multiplier: 1.0, surchargePerGuest: 0 },
  premium: { multiplier: 1.35, surchargePerGuest: 4500 },
  luxury: { multiplier: 1.8, surchargePerGuest: 12000 },
};

function computeAuthoritativeTotal(routeId: string, packageId: string, passengers: number): number {
  const base = ROUTE_BASE_PRICES[routeId] ?? 24000;
  const pkg = PACKAGE_PRICING[packageId] ?? PACKAGE_PRICING.explorer;
  const pax = Math.max(1, Math.min(MAX_SEATS, Math.round(passengers || 1)));
  return Math.round((base * pkg.multiplier + pkg.surchargePerGuest) * pax);
}

async function sendResendEmail(params: {
  apiKey: string;
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
}): Promise<{ status: 'accepted' | 'not_configured' | 'failed'; summary: string }> {
  const key = params.apiKey.trim();
  if (!key) {
    return {
      status: 'not_configured',
      summary: 'RESEND_API_KEY secret is not configured; notification recorded without email dispatch.',
    };
  }
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: params.from.trim() || 'Celestial Voyages <onboarding@resend.dev>',
        to: [params.to],
        ...(params.replyTo ? { reply_to: params.replyTo } : {}),
        subject: params.subject,
        text: params.text,
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!resp.ok || !data.id) {
      return {
        status: 'failed',
        summary: data.message || `Resend rejected message (HTTP ${resp.status}).`,
      };
    }
    return {
      status: 'accepted',
      summary: `Accepted by Resend (id: ${data.id}) for ${params.to}.`,
    };
  } catch (err) {
    return {
      status: 'failed',
      summary: err instanceof Error ? err.message : 'Network error calling Resend.',
    };
  }
}

async function writeNotificationLog(entry: {
  bookingId: string;
  recipient: string;
  kind: 'admin_new_booking' | 'customer_approved' | 'customer_declined' | 'flight_update';
  deliveryStatus: 'accepted' | 'not_configured' | 'failed';
  summary: string;
}): Promise<void> {
  const ref = db.collection('notifications').doc();
  await ref.set({
    id: ref.id,
    bookingId: entry.bookingId,
    recipient: entry.recipient,
    kind: entry.kind,
    deliveryStatus: entry.deliveryStatus,
    summary: entry.summary.slice(0, 320),
    createdAt: FieldValue.serverTimestamp(),
  });
}

/**
 * 1. Triggered when an authenticated customer creates a pending reservation.
 *    Recomputes authoritative estimatedTotalUsd server-side and emails rr9831204@gmail.com.
 */
export const onBookingCreated = onDocumentCreated(
  {
    document: 'bookings/{bookingId}',
    secrets: [resendApiKey],
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const bookingId = event.params.bookingId;
    const data = snap.data() as Record<string, unknown>;

    const routeId = String(data.routeId ?? 'lunar-discovery');
    const packageId = String(data.packageId ?? 'explorer');
    const passengers = Number(data.passengers ?? 1);
    const authoritativeTotal = computeAuthoritativeTotal(routeId, packageId, passengers);

    const customerName = String(data.customerName ?? 'Traveler');
    const customerEmail = String(data.customerEmail ?? '');
    const routeName = String(data.routeName ?? routeId);
    const packageName = String(data.packageName ?? packageId);
    const departureDate = String(data.departureDate ?? 'TBD');
    const requestedSeats = Array.isArray(data.requestedSeats) ? data.requestedSeats.join(', ') : 'None';
    const specialRequests = String(data.specialRequests ?? '');

    const subject = `[Celestial Voyages] New Reservation ${bookingId} — ${customerName}`;
    const text = [
      `A new seat reservation request was submitted on Celestial Voyages.`,
      ``,
      `Booking ID: ${bookingId}`,
      `Customer: ${customerName} (${customerEmail})`,
      `Route: ${routeName}`,
      `Package: ${packageName}`,
      `Departure Date: ${departureDate}`,
      `Passengers: ${passengers}`,
      `Preferred Seats: ${requestedSeats || 'Any available'}`,
      `Authoritative Est. Total (Fictional): $${authoritativeTotal.toLocaleString('en-US')}`,
      specialRequests ? `\nSpecial Requests:\n${specialRequests}` : '',
      ``,
      `Review and assign seats in the Celestial Voyages Admin Panel.`,
    ]
      .filter(Boolean)
      .join('\n');

    const result = await sendResendEmail({
      apiKey: resendApiKey.value() || '',
      from: process.env.RESEND_FROM_EMAIL || '',
      to: AUTHORIZED_ADMIN_EMAIL,
      replyTo: customerEmail || undefined,
      subject,
      text,
    });

    await snap.ref.update({
      estimatedTotalUsd: authoritativeTotal,
      emailStatus: result.status,
      updatedAt: FieldValue.serverTimestamp(),
    });

    await writeNotificationLog({
      bookingId,
      recipient: AUTHORIZED_ADMIN_EMAIL,
      kind: 'admin_new_booking',
      deliveryStatus: result.status,
      summary: result.summary,
    });
  }
);

/**
 * 2. Triggered when a booking status changes (approved / declined / cancelled).
 *    Sends a customer status update email via Resend and logs to /notifications.
 */
export const onBookingStatusChanged = onDocumentUpdated(
  {
    document: 'bookings/{bookingId}',
    secrets: [resendApiKey],
  },
  async (event) => {
    const before = event.data?.before?.data() as Record<string, unknown> | undefined;
    const after = event.data?.after?.data() as Record<string, unknown> | undefined;
    if (!before || !after) return;

    const prevStatus = String(before.status ?? '');
    const nextStatus = String(after.status ?? '');
    if (prevStatus === nextStatus) return;
    if (!['approved', 'declined', 'cancelled'].includes(nextStatus)) return;

    const bookingId = event.params.bookingId;
    const customerEmail = String(after.customerEmail ?? '').trim();
    const customerName = String(after.customerName ?? 'Traveler');
    if (!customerEmail) return;

    const assignedSeats = Array.isArray(after.assignedSeats) && after.assignedSeats.length
      ? after.assignedSeats.join(', ')
      : 'None assigned';
    const routeName = String(after.routeName ?? 'Solar Tour');
    const departureDate = String(after.departureDate ?? 'TBD');
    const adminNote = String(after.adminNote ?? '');

    const subject =
      nextStatus === 'approved'
        ? `[Celestial Voyages] Reservation ${bookingId} Approved`
        : nextStatus === 'declined'
          ? `[Celestial Voyages] Update on Reservation ${bookingId}`
          : `[Celestial Voyages] Reservation ${bookingId} Cancelled`;

    const text = [
      `Hello ${customerName},`,
      ``,
      `Your fictional Celestial Voyages reservation (${bookingId}) is now: ${nextStatus.toUpperCase()}.`,
      `Route: ${routeName}`,
      `Departure Date: ${departureDate}`,
      `Assigned Seats: ${assignedSeats}`,
      adminNote ? `\nNote from Mission Coordinator:\n${adminNote}` : '',
      ``,
      `Reminder: Celestial Voyages is a fictional showcase — no payment has been charged.`,
      `Reply to: ${AUTHORIZED_ADMIN_EMAIL}`,
    ]
      .filter(Boolean)
      .join('\n');

    const result = await sendResendEmail({
      apiKey: resendApiKey.value() || '',
      from: process.env.RESEND_FROM_EMAIL || '',
      to: customerEmail,
      replyTo: AUTHORIZED_ADMIN_EMAIL,
      subject,
      text,
    });

    await writeNotificationLog({
      bookingId,
      recipient: customerEmail,
      kind:
        nextStatus === 'approved'
          ? 'customer_approved'
          : nextStatus === 'declined'
            ? 'customer_declined'
            : 'flight_update',
      deliveryStatus: result.status,
      summary: result.summary,
    });
  }
);

/**
 * 3. Server-authoritative atomic seat allocation callable (verified admin ONLY).
 */
export const allocateSeatsCallable = onCall(async (request) => {
  const token = request.auth?.token;
  if (!token || token.email_verified !== true || String(token.email || '').toLowerCase() !== AUTHORIZED_ADMIN_EMAIL) {
    throw new HttpsError('permission-denied', `Only verified administrator ${AUTHORIZED_ADMIN_EMAIL} may allocate seats.`);
  }

  const input = (request.data ?? {}) as {
    bookingId?: unknown;
    flightId?: unknown;
    seatIds?: unknown;
    adminNote?: unknown;
    departureDate?: unknown;
  };

  const bookingId = String(input.bookingId ?? '').trim();
  const flightId = String(input.flightId ?? '').trim();
  const adminNote = String(input.adminNote ?? '').trim().slice(0, 800);
  const departureDate = String(input.departureDate ?? '').trim().slice(0, 32);
  const rawSeats = Array.isArray(input.seatIds) ? input.seatIds : [];
  const seatIds = Array.from(
    new Set(rawSeats.map((s) => String(s).trim().toUpperCase()).filter((s) => VALID_SEAT_RE.test(s)))
  ).slice(0, MAX_SEATS);

  if (!bookingId || !flightId || seatIds.length === 0) {
    throw new HttpsError('invalid-argument', 'bookingId, flightId, and at least one valid seat (1A–5D) are required.');
  }

  const bookingRef = db.collection('bookings').doc(bookingId);
  const flightRef = db.collection('flights').doc(flightId);

  await db.runTransaction(async (tx) => {
    const [bookingSnap, flightSnap] = await Promise.all([tx.get(bookingRef), tx.get(flightRef)]);
    if (!bookingSnap.exists) {
      throw new HttpsError('not-found', `Booking ${bookingId} does not exist.`);
    }
    if (!flightSnap.exists) {
      throw new HttpsError('not-found', `Flight ${flightId} does not exist.`);
    }

    const booking = bookingSnap.data() as Record<string, unknown>;
    const flight = flightSnap.data() as Record<string, unknown>;
    const customerName = String(booking.customerName ?? 'Passenger');
    const prevAssigned = Array.isArray(booking.assignedSeats) ? (booking.assignedSeats as string[]) : [];

    // Check every requested seat atomically inside the transaction
    const seatRefs = seatIds.map((id) => flightRef.collection('seats').doc(id));
    const seatSnaps = await Promise.all(seatRefs.map((ref) => tx.get(ref)));

    for (let i = 0; i < seatSnaps.length; i++) {
      const sData = seatSnaps[i].data() as { status?: string; bookingId?: string } | undefined;
      if (sData && sData.status === 'blocked') {
        throw new HttpsError('failed-precondition', `Seat ${seatIds[i]} is blocked by crew hold.`);
      }
      if (sData && sData.status === 'reserved' && sData.bookingId && sData.bookingId !== bookingId) {
        throw new HttpsError('already-exists', `Seat ${seatIds[i]} is already assigned to another booking.`);
      }
    }

    // Release any seats previously assigned to this booking that are no longer selected
    const toRelease = prevAssigned.filter((id) => VALID_SEAT_RE.test(id) && !seatIds.includes(id));
    for (const relId of toRelease) {
      tx.set(flightRef.collection('seats').doc(relId), {
        seatId: relId,
        status: 'available',
        bookingId: '',
        passengerName: '',
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    for (let i = 0; i < seatIds.length; i++) {
      tx.set(seatRefs[i], {
        seatId: seatIds[i],
        status: 'reserved',
        bookingId,
        passengerName: customerName,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    const currentCount = Number(flight.bookedSeatsCount ?? 0);
    const newlyClaimed = seatSnaps.filter((s) => {
      const d = s.data() as { status?: string; bookingId?: string } | undefined;
      return !d || d.status !== 'reserved' || d.bookingId !== bookingId;
    }).length;
    const nextCount = Math.max(0, Math.min(MAX_SEATS, currentCount + newlyClaimed - toRelease.length));

    tx.update(flightRef, {
      bookedSeatsCount: nextCount,
      updatedAt: FieldValue.serverTimestamp(),
    });

    tx.update(bookingRef, {
      status: 'approved',
      flightId,
      assignedSeats: seatIds,
      ...(departureDate ? { departureDate } : {}),
      adminNote,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return { ok: true, bookingId, flightId, assignedSeats: seatIds };
});
