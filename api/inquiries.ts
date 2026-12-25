import {
  BUSINESS_INQUIRY_EMAIL,
  EMAIL_RE,
  MAX_SPACEPLANE_SEATS,
  VALID_SEAT_RE,
  buildInquiryDraft,
  calculateEstimatedTotal,
  cleanMultiLine,
  cleanSingleLine,
  getPackageName,
  getRouteName,
  isValidPackageId,
  isValidRouteId,
  readJsonBody,
  sendJson,
  type VercelReq,
  type VercelRes,
} from './_lib';

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { delivered: false, error: 'Method not allowed.' });
    return;
  }

  const body = await readJsonBody(req).catch(() => null);
  if (!body) {
    sendJson(res, 413, { delivered: false, error: 'Request payload too large.' });
    return;
  }

  const customerName = cleanSingleLine(body.customerName, 120);
  const customerEmail = cleanSingleLine(body.customerEmail, 160);
  const departureDate = cleanSingleLine(body.departureDate, 32);
  const routeIdRaw = cleanSingleLine(body.routeId, 40);
  const packageIdRaw = cleanSingleLine(body.packageId, 32);
  const specialRequests = cleanMultiLine(body.specialRequests, 1200);
  const passengersRaw = Number(body.passengers);
  const passengers = Number.isFinite(passengersRaw) ? Math.round(passengersRaw) : 0;

  if (!customerName) {
    sendJson(res, 400, { delivered: false, error: 'Customer name is required.' });
    return;
  }
  if (!EMAIL_RE.test(customerEmail)) {
    sendJson(res, 400, { delivered: false, error: 'Please provide a valid email address.' });
    return;
  }
  if (!departureDate || !/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
    sendJson(res, 400, { delivered: false, error: 'Please choose a valid departure date.' });
    return;
  }
  if (passengers < 1 || passengers > MAX_SPACEPLANE_SEATS) {
    sendJson(res, 400, {
      delivered: false,
      error: `Passengers must be between 1 and ${MAX_SPACEPLANE_SEATS}.`,
    });
    return;
  }
  if (!isValidRouteId(routeIdRaw)) {
    sendJson(res, 400, { delivered: false, error: 'Invalid tour route selected.' });
    return;
  }
  if (!isValidPackageId(packageIdRaw)) {
    sendJson(res, 400, { delivered: false, error: 'Invalid travel package selected.' });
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

  const routeName = getRouteName(routeIdRaw);
  const packageName = getPackageName(packageIdRaw);
  const estimatedTotalUsd = calculateEstimatedTotal(routeIdRaw, packageIdRaw, passengers);
  const reference = `CV-${Math.floor(100000 + Math.random() * 900000)}`;

  const draft = buildInquiryDraft({
    reference,
    customerName,
    customerEmail,
    departureDate,
    passengers,
    routeName,
    packageName,
    seats,
    specialRequests,
    estimatedTotalUsd,
  });

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromAddr =
    process.env.RESEND_FROM_EMAIL?.trim() || 'Celestial Voyages <onboarding@resend.dev>';

  if (!apiKey) {
    sendJson(res, 200, {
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
      sendJson(res, 502, {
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

    sendJson(res, 200, {
      delivered: true,
      providerMessageId: result.id,
      reference,
      estimatedTotalUsd,
      message: `Inquiry accepted for delivery to ${BUSINESS_INQUIRY_EMAIL} with reply-to ${customerEmail}.`,
      draft,
    });
  } catch {
    sendJson(res, 502, {
      delivered: false,
      reason: 'network_error',
      reference,
      estimatedTotalUsd,
      message:
        'Could not reach the email delivery service. Please use the ready-to-send email draft below.',
      draft,
    });
  }
}
