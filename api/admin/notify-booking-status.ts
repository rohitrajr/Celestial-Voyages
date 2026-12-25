import {
  BUSINESS_INQUIRY_EMAIL,
  EMAIL_RE,
  MAX_SPACEPLANE_SEATS,
  VALID_SEAT_RE,
  cleanMultiLine,
  cleanSingleLine,
  readJsonBody,
  sendJson,
  verifyAdminRequest,
  type VercelReq,
  type VercelRes,
} from '../_lib';

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { delivered: false, error: 'Method not allowed.' });
    return;
  }

  const check = await verifyAdminRequest(req);
  if (!check.ok) {
    sendJson(res, check.status, { delivered: false, error: check.error });
    return;
  }

  const body = await readJsonBody(req).catch(() => null);
  if (!body) {
    sendJson(res, 413, { delivered: false, error: 'Request payload too large.' });
    return;
  }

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
    sendJson(res, 400, { delivered: false, error: 'Invalid customer email address.' });
    return;
  }
  if (!['approved', 'declined', 'flight_update'].includes(status)) {
    sendJson(res, 400, { delivered: false, error: 'Invalid booking notification status.' });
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
  const fromAddr =
    process.env.RESEND_FROM_EMAIL?.trim() || 'Celestial Voyages <onboarding@resend.dev>';

  if (!apiKey) {
    sendJson(res, 200, {
      delivered: false,
      reason: 'email_service_not_configured',
      message:
        'Email provider is not configured (missing RESEND_API_KEY). Status saved in Firestore only.',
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
      sendJson(res, 502, {
        delivered: false,
        reason: 'provider_rejected',
        message: result.message || 'Email provider rejected customer notification.',
      });
      return;
    }
    sendJson(res, 200, {
      delivered: true,
      providerMessageId: result.id,
      message: `Status notification email accepted for delivery to ${customerEmail}.`,
    });
  } catch {
    sendJson(res, 502, {
      delivered: false,
      reason: 'network_error',
      message: 'Network error while reaching email provider.',
    });
  }
}
