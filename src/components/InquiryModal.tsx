import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, Download, Lock, LogOut, Mail, Plane, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { DestinationId } from '../data/destinations';
import {
  BUSINESS_INQUIRY_EMAIL,
  CABIN_SEATS,
  MAX_SPACEPLANE_SEATS,
  TOUR_ROUTES,
  TRAVEL_PACKAGES,
  buildInquiryDraft,
  calculateEstimatedTotal,
  formatUsd,
  getTourRoute,
  getTravelPackage,
  type BookingInquiryRecord,
  type TourRouteId,
  type TravelPackageId,
} from '../data/spaceplaneTours';
import { downloadBoardingPassPng } from '../utils/boardingPass';
import { firebaseDatabaseId, firebaseProjectId, isFirebaseConfigured } from '../firebase/client';
import {
  createCustomerReservation,
  notifyServerNewReservation,
  signInCustomerWithGoogle,
  signOutCustomer,
  type CustomerBookingRecord,
} from '../firebase/customerService';

interface InquiryModalProps {
  open: boolean;
  initialDestinationId: DestinationId;
  initialRouteId?: TourRouteId;
  selectedSeats: string[];
  customerUser: User | null;
  onToggleSeat: (seatId: string) => void;
  onSaveInquiry: (record: BookingInquiryRecord) => void;
  onReservationCreated?: () => void;
  onClose: () => void;
}

type InquiryMode = 'inquiry' | 'reservation';

function mapDestinationToRoute(id: DestinationId): TourRouteId {
  if (id === 'mercury' || id === 'venus' || id === 'mars') return 'rocky-worlds';
  if (id === 'jupiter' || id === 'saturn' || id === 'uranus' || id === 'neptune') return 'outer-voyage';
  if (id === 'sun' || id === 'earth') return 'grand-solar';
  return 'lunar-discovery';
}

export function InquiryModal({
  open,
  initialDestinationId,
  initialRouteId,
  selectedSeats,
  customerUser,
  onToggleSeat,
  onSaveInquiry,
  onReservationCreated,
  onClose,
}: InquiryModalProps) {
  const [mode, setMode] = useState<InquiryMode>(isFirebaseConfigured ? 'reservation' : 'inquiry');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [departureDate, setDepartureDate] = useState(() => {
    const d = new Date(Date.now() + 90 * 86400_000);
    return d.toISOString().slice(0, 10);
  });
  const [passengers, setPassengers] = useState(2);
  const [routeId, setRouteId] = useState<TourRouteId>('grand-solar');
  const [packageId, setPackageId] = useState<TravelPackageId>('premium');
  const [specialRequests, setSpecialRequests] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultRecord, setResultRecord] = useState<BookingInquiryRecord | null>(null);
  const [reservationResult, setReservationResult] = useState<{
    booking: CustomerBookingRecord;
    emailDelivered: boolean;
    emailMessage: string;
  } | null>(null);
  const [draftPayload, setDraftPayload] = useState<{ to: string; subject: string; body: string; mailtoUrl: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setRouteId(initialRouteId ?? mapDestinationToRoute(initialDestinationId));
      setMode(isFirebaseConfigured ? 'reservation' : 'inquiry');
      setError(null);
      setResultRecord(null);
      setReservationResult(null);
      setDraftPayload(null);
      setCopied(false);
    }
  }, [open, initialDestinationId, initialRouteId]);

  useEffect(() => {
    if (!open || !customerUser) return;
    if (customerUser.displayName) {
      setCustomerName((prev) => (prev ? prev : customerUser.displayName ?? ''));
    }
    if (customerUser.email) {
      setCustomerEmail((prev) => (prev ? prev : customerUser.email ?? ''));
    }
  }, [open, customerUser]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const route = useMemo(() => getTourRoute(routeId), [routeId]);
  const pkg = useMemo(() => getTravelPackage(packageId), [packageId]);
  const estimatedTotalUsd = useMemo(
    () => calculateEstimatedTotal(routeId, packageId, passengers),
    [routeId, packageId, passengers]
  );

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setError(null);
    setAuthBusy(true);
    try {
      const signedIn = await signInCustomerWithGoogle();
      if (signedIn.displayName && !customerName.trim()) {
        setCustomerName(signedIn.displayName);
      }
      if (signedIn.email) {
        setCustomerEmail(signedIn.email);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setError(null);
    setAuthBusy(true);
    try {
      await signOutCustomer();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign out.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = customerName.trim();
    const effectiveEmail =
      mode === 'reservation' ? (customerUser?.email ?? '').trim() : customerEmail.trim();

    if (trimmedName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (passengers < 1 || passengers > MAX_SPACEPLANE_SEATS) {
      setError(`Passenger count must be between 1 and ${MAX_SPACEPLANE_SEATS}.`);
      return;
    }

    if (mode === 'reservation') {
      if (!isFirebaseConfigured) {
        setError('Cloud Firestore is not configured yet. Please add VITE_FIREBASE_* variables or use General Inquiry.');
        return;
      }
      if (!customerUser || !customerUser.emailVerified) {
        setError('Please sign in with a verified Google account before submitting a seat reservation.');
        return;
      }

      setError(null);
      setSubmitting(true);
      try {
        const created = await createCustomerReservation(customerUser, {
          customerName: trimmedName,
          departureDate,
          passengers,
          routeId,
          packageId,
          requestedSeats: selectedSeats.slice(0, passengers),
          specialRequests: specialRequests.trim(),
        });

        const notifyResult = await notifyServerNewReservation(customerUser, created);
        const receiptRecord: BookingInquiryRecord = {
          reference: created.id,
          createdAt: created.createdAtIso,
          customerName: created.customerName,
          customerEmail: created.customerEmail,
          departureDate: created.departureDate,
          passengers: created.passengers,
          routeId: created.routeId,
          routeName: created.routeName,
          packageId: created.packageId,
          packageName: created.packageName,
          seats: created.requestedSeats,
          specialRequests: created.specialRequests,
          estimatedTotalUsd: created.estimatedTotalUsd,
          deliveryStatus: notifyResult.delivered ? 'accepted' : 'draft_only',
          deliveryNote: notifyResult.message,
        };

        setReservationResult({
          booking: created,
          emailDelivered: notifyResult.delivered,
          emailMessage: notifyResult.message,
        });
        setResultRecord(receiptRecord);
        setDraftPayload(
          buildInquiryDraft({
            reference: created.id,
            customerName: created.customerName,
            customerEmail: created.customerEmail,
            departureDate: created.departureDate,
            passengers: created.passengers,
            routeName: created.routeName,
            packageName: created.packageName,
            seats: created.requestedSeats,
            specialRequests: created.specialRequests,
            estimatedTotalUsd: created.estimatedTotalUsd,
          })
        );
        onSaveInquiry(receiptRecord);
        onReservationCreated?.();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not save your seat reservation to Firestore. Please try again.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(effectiveEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setError(null);
    setSubmitting(true);

    const payload = {
      customerName: trimmedName,
      customerEmail: effectiveEmail,
      departureDate,
      passengers,
      routeId,
      packageId,
      seats: selectedSeats.slice(0, passengers),
      specialRequests: specialRequests.trim(),
    };

    try {
      const resp = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => null);

      if (!resp.ok || !data) {
        setError(data?.error || 'Could not process your inquiry right now. Please try again.');
        setSubmitting(false);
        return;
      }

      const ref = String(data.reference || `CV-${Math.floor(100000 + Math.random() * 900000)}`);
      const delivered = Boolean(data.delivered);
      const serverTotal = typeof data.estimatedTotalUsd === 'number' ? data.estimatedTotalUsd : estimatedTotalUsd;

      const draft =
        data.draft ||
        buildInquiryDraft({
          reference: ref,
          customerName: trimmedName,
          customerEmail: effectiveEmail,
          departureDate,
          passengers,
          routeName: route.name,
          packageName: pkg.name,
          seats: payload.seats,
          specialRequests: payload.specialRequests,
          estimatedTotalUsd: serverTotal,
        });

      const record: BookingInquiryRecord = {
        reference: ref,
        createdAt: new Date().toISOString(),
        customerName: trimmedName,
        customerEmail: effectiveEmail,
        departureDate,
        passengers,
        routeId,
        routeName: route.name,
        packageId,
        packageName: pkg.name,
        seats: payload.seats,
        specialRequests: payload.specialRequests,
        estimatedTotalUsd: serverTotal,
        deliveryStatus: delivered ? 'accepted' : 'draft_only',
        deliveryNote: delivered
          ? `Inquiry email accepted for delivery to ${BUSINESS_INQUIRY_EMAIL}.`
          : data.message ||
            data.reason ||
            `Automatic email delivery is not configured on this preview server. Use the draft buttons below to send to ${BUSINESS_INQUIRY_EMAIL}.`,
      };

      setResultRecord(record);
      setDraftPayload(draft);
      onSaveInquiry(record);
    } catch {
      const ref = `CV-${Math.floor(100000 + Math.random() * 900000)}`;
      const fallbackDraft = buildInquiryDraft({
        reference: ref,
        customerName: trimmedName,
        customerEmail: effectiveEmail,
        departureDate,
        passengers,
        routeName: route.name,
        packageName: pkg.name,
        seats: payload.seats,
        specialRequests: payload.specialRequests,
        estimatedTotalUsd,
      });
      const record: BookingInquiryRecord = {
        reference: ref,
        createdAt: new Date().toISOString(),
        customerName: trimmedName,
        customerEmail: effectiveEmail,
        departureDate,
        passengers,
        routeId,
        routeName: route.name,
        packageId,
        packageName: pkg.name,
        seats: payload.seats,
        specialRequests: payload.specialRequests,
        estimatedTotalUsd,
        deliveryStatus: 'failed',
        deliveryNote: `Could not reach the inquiry server. Your inquiry receipt is saved locally and ready to send via email draft to ${BUSINESS_INQUIRY_EMAIL}.`,
      };
      setResultRecord(record);
      setDraftPayload(fallbackDraft);
      onSaveInquiry(record);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyDraft = async () => {
    if (!draftPayload) return;
    try {
      await navigator.clipboard.writeText(`To: ${draftPayload.to}\nSubject: ${draftPayload.subject}\n\n${draftPayload.body}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inquiry-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl p-5 md:p-8 animate-subtle-rise">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close booking inquiry form"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-md text-[#9AA3B2] transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-2 text-[11px] tracking-[0.08em] text-[#E6C68A] uppercase">
          <Plane size={14} />
          <span>Fictional Spaceplane Showcase</span>
        </div>
        <h2 id="inquiry-title" className="font-display mt-1 text-3xl font-medium text-[#F5F7FB]">
          Book a Space Tour
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#9AA3B2]">
          Configure a fictional Celestial A350-S itinerary (up to 20 guests). No payment is charged. Guests may send a general inquiry anytime; seat reservations require Google Sign-In and are reviewed by{' '}
          <span className="text-[#DCE2EC]">{BUSINESS_INQUIRY_EMAIL}</span>.
        </p>

        {resultRecord && draftPayload ? (
          <div className="mt-6 space-y-4">
            <div
              className={`rounded-lg border p-5 ${
                reservationResult || resultRecord.deliveryStatus === 'accepted'
                  ? 'border-[#54c286]/45 bg-[#54c286]/10'
                  : 'border-[#D4A85F]/45 bg-[#D4A85F]/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-medium text-[#F7E7C6]">
                  <Check
                    size={16}
                    className={
                      reservationResult || resultRecord.deliveryStatus === 'accepted'
                        ? 'text-[#7be3ab]'
                        : 'text-[#D4A85F]'
                    }
                  />
                  <span>
                    {reservationResult
                      ? 'Seat Reservation Saved in Firestore (Pending Review)'
                      : resultRecord.deliveryStatus === 'accepted'
                        ? 'Inquiry Received (Email Accepted by Provider)'
                        : 'Inquiry Receipt Saved (Unconfirmed Email Draft)'}
                  </span>
                </div>
                <span className="font-mono-data text-xs text-[#E6C68A]">{resultRecord.reference}</span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[#DCE2EC]">
                {reservationResult ? reservationResult.emailMessage : resultRecord.deliveryNote}
              </p>
              {reservationResult && (
                <p className="mt-1.5 text-[11px] text-[#9AA3B2]">
                  Status: <span className="font-medium text-[#E6C68A] uppercase">{reservationResult.booking.status}</span> · View live status updates or cancel inside your Passenger Dashboard → Inquiry History.
                </p>
              )}

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-[10px] text-[#8E98A8]">Route</span>
                  <p className="font-medium text-white">{resultRecord.routeName}</p>
                </div>
                <div>
                  <span className="text-[10px] text-[#8E98A8]">Package</span>
                  <p className="font-medium text-white">{resultRecord.packageName}</p>
                </div>
                <div>
                  <span className="text-[10px] text-[#8E98A8]">Requested Seats</span>
                  <p className="font-mono-data text-white">
                    {resultRecord.seats.length > 0 ? resultRecord.seats.join(', ') : 'Any'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-[#8E98A8]">Est. Price*</span>
                  <p className="font-mono-data text-[#E6C68A]">{formatUsd(resultRecord.estimatedTotalUsd)}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => downloadBoardingPassPng(resultRecord)}
                className="inline-flex items-center gap-2 rounded-md bg-[#D4A85F] px-4 py-2.5 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer"
              >
                <Download size={14} />
                <span>Download Receipt (PNG)</span>
              </button>

              <a
                href={draftPayload.mailtoUrl}
                className="inline-flex items-center gap-2 rounded-md border border-[#D4A85F]/55 bg-[#D4A85F]/14 px-4 py-2.5 text-xs font-medium text-[#F7E7C6] hover:bg-[#D4A85F]/24"
              >
                <Mail size={14} />
                <span>Open Email Draft ({BUSINESS_INQUIRY_EMAIL})</span>
              </a>

              <button
                type="button"
                onClick={handleCopyDraft}
                className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs text-[#DCE2EC] hover:border-white/35 cursor-pointer"
              >
                <Copy size={14} />
                <span>{copied ? 'Copied!' : 'Copy Draft'}</span>
              </button>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="text-xs text-[#9AA3B2] hover:text-white cursor-pointer"
              >
                Done · Return to Experience
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-5" noValidate>
            {/* Mode Toggle: Guest Inquiry vs Authenticated Seat Reservation */}
            <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3.5">
              <button
                type="button"
                onClick={() => {
                  setMode('inquiry');
                  setError(null);
                }}
                className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'inquiry'
                    ? 'bg-[#D4A85F] text-[#07090F]'
                    : 'border border-white/12 bg-white/[0.03] text-[#C8CFDC] hover:text-white'
                }`}
              >
                General Inquiry (Guest Allowed)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('reservation');
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'reservation'
                    ? 'bg-[#D4A85F] text-[#07090F]'
                    : 'border border-white/12 bg-white/[0.03] text-[#C8CFDC] hover:text-white'
                }`}
              >
                <Lock size={12} />
                <span>Reserve Seats (Google Sign-In)</span>
              </button>
            </div>

            {/* Guest Inquiry Clarification Banner */}
            {mode === 'inquiry' && (
              <div className="rounded-lg border border-[#D4A85F]/35 bg-[#D4A85F]/8 p-3.5 text-xs leading-relaxed text-[#E6C68A]">
                General Inquiries prepare an email draft only and do <strong>not</strong> save a document in Cloud Firestore.{' '}
                {isFirebaseConfigured && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reservation');
                      setError(null);
                    }}
                    className="font-medium underline underline-offset-4 hover:text-white cursor-pointer"
                  >
                    Switch to Reserve Seats (Google Sign-In)
                  </button>
                )}{' '}
                to save your booking to Firestore (<span className="font-mono-data">{firebaseProjectId} / {firebaseDatabaseId}</span>).
              </div>
            )}

            {/* Auth Gate Banner for Seat Reservation Mode */}
            {mode === 'reservation' && (
              <div className="rounded-lg border border-white/12 bg-white/[0.03] p-4">
                {!isFirebaseConfigured ? (
                  <p className="text-xs leading-relaxed text-[#E6C68A]">
                    Live Google Sign-In and Cloud Firestore reservations are ready in code, but{' '}
                    <span className="font-mono-data">VITE_FIREBASE_*</span> variables are not configured in this environment yet. You can still submit a guest inquiry using the General Inquiry tab.
                  </p>
                ) : customerUser ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#8fe8b9]">Signed in with verified Google account</p>
                      <p className="font-mono-data text-xs text-[#DCE2EC]">{customerUser.email}</p>
                      <p className="mt-0.5 text-[10px] text-[#8E98A8]">
                        Saves to Firestore: <span className="font-mono-data text-[#C8CFDC]">{firebaseProjectId}</span> / <span className="font-mono-data text-[#C8CFDC]">{firebaseDatabaseId}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={handleGoogleSignOut}
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs text-[#C8CFDC] hover:text-white disabled:opacity-60 cursor-pointer"
                    >
                      <LogOut size={12} />
                      <span>Sign Out</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#F5F7FB]">Sign in required for seat reservations</p>
                      <p className="mt-0.5 text-[11px] text-[#9AA3B2]">
                        Your reservation will be saved privately in Firestore (<span className="font-mono-data">{firebaseProjectId} / {firebaseDatabaseId}</span>) under your Google account.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={handleGoogleSignIn}
                      className="rounded-md bg-[#D4A85F] px-4 py-2 text-xs font-medium text-[#07090F] hover:opacity-90 disabled:opacity-60 cursor-pointer"
                    >
                      {authBusy ? 'Signing In…' : 'Continue with Google'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Selectable Tour Routes */}
            <div>
              <label className="block text-xs font-medium text-[#DCE2EC]">1. Choose Expedition Route</label>
              <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {TOUR_ROUTES.map((r) => {
                  const active = r.id === routeId;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRouteId(r.id)}
                      className={`rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#D4A85F] bg-[#D4A85F]/14'
                          : 'border-white/12 bg-white/[0.03] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[#F5F7FB]">{r.name}</span>
                        <span className="font-mono-data text-[11px] text-[#E6C68A]">
                          {formatUsd(r.basePricePerGuest)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#9AA3B2]">{r.durationLabel}</p>
                      <p className="mt-1 text-[10px] text-[#B8C0CE]">{r.stopLabels.join(' → ')}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Travel Package Tiers */}
            <div>
              <label className="block text-xs font-medium text-[#DCE2EC]">2. Travel Package Tier</label>
              <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {TRAVEL_PACKAGES.map((p) => {
                  const active = p.id === packageId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPackageId(p.id)}
                      className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#D4A85F] bg-[#D4A85F]/14'
                          : 'border-white/12 bg-white/[0.03] hover:border-white/25'
                      }`}
                    >
                      <p className="text-sm font-medium text-[#F5F7FB]">{p.name}</p>
                      <p className="text-[10px] text-[#E6C68A]">{p.badge}</p>
                      <p className="mt-1.5 text-[10px] leading-relaxed text-[#9AA3B2]">{p.perks[0]}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Traveler Details */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="inq-name" className="block text-xs text-[#C8CFDC]">
                  Full Name *
                </label>
                <input
                  id="inq-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Elena Vance"
                  className="mt-1.5 w-full rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-sm text-[#F2F4F8] placeholder:text-[#667085] focus:border-[#D4A85F] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="inq-email" className="block text-xs text-[#C8CFDC]">
                  {mode === 'reservation' ? 'Verified Google Email' : 'Your Email Address (Reply-To) *'}
                </label>
                <input
                  id="inq-email"
                  type="email"
                  required
                  readOnly={mode === 'reservation'}
                  value={mode === 'reservation' ? (customerUser?.email ?? '') : customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder={mode === 'reservation' ? 'Sign in with Google above' : 'elena@example.com'}
                  className={`mt-1.5 w-full rounded-md border border-white/14 px-3 py-2 text-sm focus:border-[#D4A85F] focus:outline-none ${
                    mode === 'reservation'
                      ? 'bg-white/[0.02] text-[#9AA3B2] cursor-not-allowed'
                      : 'bg-white/[0.04] text-[#F2F4F8] placeholder:text-[#667085]'
                  }`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="inq-date" className="block text-xs text-[#C8CFDC]">
                  Preferred Departure Date
                </label>
                <input
                  id="inq-date"
                  type="date"
                  value={departureDate}
                  onChange={(e) => setDepartureDate(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-white/14 bg-[#0D111A] px-3 py-2 text-sm text-[#F2F4F8] focus:border-[#D4A85F] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="inq-pax" className="block text-xs text-[#C8CFDC]">
                  Passengers (1–20)
                </label>
                <input
                  id="inq-pax"
                  type="number"
                  min={1}
                  max={MAX_SPACEPLANE_SEATS}
                  value={passengers}
                  onChange={(e) => setPassengers(Math.max(1, Math.min(MAX_SPACEPLANE_SEATS, Number(e.target.value) || 1)))}
                  className="mt-1.5 w-full rounded-md border border-white/14 bg-[#0D111A] px-3 py-2 text-sm text-[#F2F4F8] focus:border-[#D4A85F] focus:outline-none"
                />
              </div>
            </div>

            {/* Compact Inline 20-Seat Selector */}
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#C8CFDC]">Preferred Seats (optional · A & D are window seats)</span>
                <span className="font-mono-data text-[11px] text-[#E6C68A]">{selectedSeats.length} selected</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CABIN_SEATS.map((seat) => {
                  const chosen = selectedSeats.includes(seat.id);
                  return (
                    <button
                      key={seat.id}
                      type="button"
                      onClick={() => onToggleSeat(seat.id)}
                      className={`rounded border px-2 py-1 font-mono-data text-[11px] transition-colors cursor-pointer ${
                        chosen
                          ? 'border-[#D4A85F] bg-[#D4A85F]/28 text-[#FFF4DC]'
                          : seat.isWindow
                            ? 'border-[#6EA8FE]/35 bg-[#101e36] text-[#DCE8FF] hover:border-[#6EA8FE]'
                            : 'border-white/12 bg-white/[0.03] text-[#9AA3B2] hover:border-white/30'
                      }`}
                    >
                      {seat.id}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="inq-notes" className="block text-xs text-[#C8CFDC]">
                Special Requests (optional)
              </label>
              <textarea
                id="inq-notes"
                rows={2}
                value={specialRequests}
                onChange={(e) => setSpecialRequests(e.target.value)}
                placeholder="Photography windows, Saturn ring-plane angle, dietary preview notes..."
                className="mt-1.5 w-full resize-none rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-sm text-[#F2F4F8] placeholder:text-[#667085] focus:border-[#D4A85F] focus:outline-none"
              />
            </div>

            {error && (
              <div
                className="rounded-lg border border-[#ef6b6b]/55 bg-[#ef6b6b]/12 p-3.5 text-xs leading-relaxed text-[#ffd2d2] break-words"
                role="alert"
              >
                <p className="font-medium text-[#ff9f9f]">Could not save booking</p>
                <p className="mt-1 font-mono-data text-[11px]">{error}</p>
              </div>
            )}

            {/* Total Calculation & Submit Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/12 pt-4">
              <div>
                <p className="text-[10px] tracking-[0.06em] text-[#9AA3B2] uppercase">
                  Estimated Fictional Total ({passengers} × {pkg.name})
                </p>
                <p className="font-mono-data text-2xl font-medium text-[#E6C68A]">
                  {formatUsd(estimatedTotalUsd)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md px-4 py-2.5 text-xs font-medium text-[#B8C0CE] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || (mode === 'reservation' && (!isFirebaseConfigured || !customerUser))}
                  className="rounded-md bg-[#D4A85F] px-5 py-2.5 text-xs font-medium text-[#07090F] transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  {submitting
                    ? mode === 'reservation'
                      ? 'Submitting Reservation…'
                      : 'Preparing Inquiry…'
                    : mode === 'reservation'
                      ? 'Submit Seat Reservation'
                      : 'Submit Booking Inquiry'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

