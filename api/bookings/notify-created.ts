import {
  BUSINESS_INQUIRY_EMAIL,
  MAX_SPACEPLANE_SEATS,
  VALID_SEAT_RE,
  calculateEstimatedTotal,
  cleanMultiLine,
  cleanSingleLine,
  getPackageName,
  getRouteName,
  isValidPackageId,
  isValidRouteId,
  readJsonBody,
  sendJson,
  verifyCustomerRequest,
  type VercelReq,
  type VercelRes,
} from '../_lib';

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { delivered: false, error: 'Method not allowed.' });
    return;
  }

  const check = await verifyCustomerRequest(req);
  if (!check.ok || !check.email || !check.uid) {
    sendJson(res, check.status, { delivered: false, error: check.error });
    return;
  }

  const body = await readJsonBody(req).catch(() => null);
  if (!body) {
    sendJson(res, 413, { delivered: false, error: 'Request payload too large.' });
    return;
  }

  const bookingId = cleanSingleLine(body.bookingId, 64);
  const customerName = cleanSingleLine(body.customerName, 120);
  const departureDate = cleanSingleLine(body.departureDate, 32);
  const routeIdRaw = cleanSingleLine(body.routeId, 40);
  const packageIdRaw = cleanSingleLine(body.packageId, 32);
  const specialRequests = cleanMultiLine(body.specialRequests, 1200);
  const passengersRaw = Number(body.passengers);
  const passengers = Number.isFinite(passengersRaw) ? Math.round(passengersRaw) : 0;

  if (!bookingId || !/^[a-zA-Z0-9_-]{4,64}$/.test(bookingId)) {
    sendJson(res, 400, { delivered: false, error: 'Invalid booking reference ID.' });
    return;
  }
  if (customerName.length < 2) {
    sendJson(res, 400, { delivered: false, error: 'Customer name is required.' });
    return;
  }
  if (!departureDate || !/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
    sendJson(res, 400, { delivered: false, error: 'Valid departure date is required.' });
    return;
  }
  if (passengers < 1 || passengers > MAX_SPACEPLANE_SEATS) {
    sendJson(res, 400, {
      delivered: false,
      error: `Passengers must be between 1 and ${MAX_SPACEPLANE_SEATS}.`,
    });
    return;
  }
  if (!isValidRouteId(routeIdRaw) || !isValidPackageId(packageIdRaw)) {
    sendJson(res, 400, { delivered: false, error: 'Invalid route or package selected.' });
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

  const routeName = getRouteName(routeIdRaw);
  const packageName = getPackageName(packageIdRaw);
  const estimatedTotalUsd = calculateEstimatedTotal(routeIdRaw, packageIdRaw, passengers);

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromAddr =
    process.env.RESEND_FROM_EMAIL?.trim() || 'Celestial Voyages <onboarding@resend.dev>';

  if (!apiKey) {
    sendJson(res, 200, {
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
    `Route: ${routeName}`,
    `Package: ${packageName}`,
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
      sendJson(res, 502, {
        delivered: false,
        reason: 'provider_rejected',
        estimatedTotalUsd,
        message: result.message || 'Email provider rejected the reservation alert.',
      });
      return;
    }
    sendJson(res, 200, {
      delivered: true,
      providerMessageId: result.id,
      estimatedTotalUsd,
      message: `Reservation alert email accepted for delivery to ${BUSINESS_INQUIRY_EMAIL}.`,
    });
  } catch {
    sendJson(res, 502, {
      delivered: false,
      reason: 'network_error',
      estimatedTotalUsd,
      message: 'Network error while reaching email provider.',
    });
  }
}
