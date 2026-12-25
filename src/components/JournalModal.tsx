import { useCallback, useEffect, useState } from 'react';
import { BookmarkCheck, Download, LogOut, Plane, RefreshCw, Star, Trash2, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { getEnvironmentSpec, type BodyId } from '../data/planetsExtended';
import {
  TOUR_ROUTES,
  formatUsd,
  type BookingInquiryRecord,
  type TourRouteId,
} from '../data/spaceplaneTours';
import { downloadBoardingPassPng } from '../utils/boardingPass';
import { isFirebaseConfigured } from '../firebase/client';
import {
  cancelOwnPendingBooking,
  loadCustomerBookings,
  signInCustomerWithGoogle,
  signOutCustomer,
  type CustomerBookingRecord,
} from '../firebase/customerService';

export interface SavedLandmarkEntry {
  id: string;
  bodyId: BodyId;
  bodyName: string;
  label: string;
  scientificNote: string;
  savedAt: string;
}

interface JournalModalProps {
  open: boolean;
  visitedIds: BodyId[];
  favoriteIds: BodyId[];
  savedLandmarks: SavedLandmarkEntry[];
  savedRouteIds: TourRouteId[];
  inquiries: BookingInquiryRecord[];
  selectedSeats: string[];
  totalDiscoverable: number;
  customerUser: User | null;
  bookingsRefreshToken?: number;
  onClose: () => void;
  onEnterBody: (id: BodyId) => void;
  onToggleFavorite: (id: BodyId) => void;
  onToggleSavedRoute: (routeId: TourRouteId) => void;
  onStartRoute: (routeId: TourRouteId) => void;
  onOpenCabinSeats: () => void;
  onOpenInquiry?: () => void;
  onDeleteLandmark: (id: string) => void;
  onClearVisited: () => void;
}

export function JournalModal({
  open,
  visitedIds,
  favoriteIds,
  savedLandmarks,
  savedRouteIds,
  inquiries,
  selectedSeats,
  totalDiscoverable,
  customerUser,
  bookingsRefreshToken = 0,
  onClose,
  onEnterBody,
  onToggleFavorite,
  onToggleSavedRoute,
  onStartRoute,
  onOpenCabinSeats,
  onOpenInquiry,
  onDeleteLandmark,
  onClearVisited,
}: JournalModalProps) {
  const [tab, setTab] = useState<'overview' | 'bookings' | 'itineraries'>('overview');
  const [myBookings, setMyBookings] = useState<CustomerBookingRecord[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const refreshMyBookings = useCallback(async () => {
    if (!open || !isFirebaseConfigured || !customerUser) {
      setMyBookings([]);
      setBookingsError(null);
      return;
    }
    setBookingsLoading(true);
    setBookingsError(null);
    try {
      const items = await loadCustomerBookings(customerUser.uid);
      setMyBookings(items);
    } catch (err) {
      setBookingsError(
        err instanceof Error ? err.message : 'Unable to load your reservations from Firestore.'
      );
    } finally {
      setBookingsLoading(false);
    }
  }, [open, customerUser]);

  useEffect(() => {
    if (open && tab === 'bookings' && customerUser && isFirebaseConfigured) {
      void refreshMyBookings();
    }
  }, [open, tab, customerUser, bookingsRefreshToken, refreshMyBookings]);

  const handleSignIn = async () => {
    setBookingsError(null);
    setAuthBusy(true);
    try {
      await signInCustomerWithGoogle();
    } catch (err) {
      setBookingsError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBookingsError(null);
    setAuthBusy(true);
    try {
      await signOutCustomer();
      setMyBookings([]);
    } catch (err) {
      setBookingsError(err instanceof Error ? err.message : 'Could not sign out.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCancelPending = async (bookingId: string) => {
    setCancellingId(bookingId);
    setBookingsError(null);
    try {
      await cancelOwnPendingBooking(bookingId);
      setMyBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: 'cancelled' } : b))
      );
    } catch (err) {
      setBookingsError(
        err instanceof Error ? err.message : 'Could not cancel this reservation.'
      );
    } finally {
      setCancellingId(null);
    }
  };

  if (!open) return null;

  const progressPct = Math.min(100, Math.round((visitedIds.length / Math.max(1, totalDiscoverable)) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="journal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl p-5 md:p-8 animate-subtle-rise">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close customer dashboard"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-md text-[#9AA3B2] hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X size={18} />
        </button>

        <p className="text-[11px] tracking-[0.1em] text-[#E6C68A] uppercase">
          Saved Locally in Your Browser
        </p>
        <h2 id="journal-title" className="font-display mt-1 text-3xl font-medium text-[#F5F7FB]">
          Passenger Dashboard & Journal
        </h2>

        {/* Tabs */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-b border-white/10 pb-3">
          {[
            { id: 'overview', label: `Worlds & Progress (${visitedIds.length}/${totalDiscoverable})` },
            { id: 'bookings', label: `Inquiry History (${inquiries.length})` },
            { id: 'itineraries', label: `Saved Routes (${savedRouteIds.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'overview' | 'bookings' | 'itineraries')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-[#D4A85F] text-[#07090F]'
                  : 'border border-white/10 bg-white/[0.03] text-[#C8CFDC] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <div className="mt-5 space-y-6">
            {/* Exploration Progress & Seat Preference */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#C8CFDC]">Tour Discovery Progress</span>
                  <span className="font-mono-data text-[#E6C68A]">{progressPct}%</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#D4A85F] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-[#8E98A8]">
                  {visitedIds.length} of {totalDiscoverable} worlds explored
                </p>
              </div>

              <div className="flex flex-col justify-between rounded-lg border border-white/10 bg-white/[0.03] p-4">
                <div>
                  <span className="text-xs text-[#C8CFDC]">Spaceplane Seat Preferences</span>
                  <p className="mt-1.5 font-mono-data text-sm text-[#F7E7C6]">
                    {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'No seats selected'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCabinSeats();
                  }}
                  className="mt-2 text-left text-[11px] font-medium text-[#D4A85F] hover:underline cursor-pointer"
                >
                  Open 20-Seat Cabin Selector →
                </button>
              </div>
            </div>

            {/* Favorites */}
            <div>
              <h3 className="text-xs font-medium text-[#F2F4F8]">Favorite Destinations</h3>
              {favoriteIds.length === 0 ? (
                <p className="mt-2 text-xs text-[#8E98A8]">
                  Star any planet or moon from its briefing panel or environment HUD to save it here.
                </p>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {favoriteIds.map((id) => {
                    const spec = getEnvironmentSpec(id);
                    return (
                      <div
                        key={id}
                        className="inline-flex items-center rounded-md border border-[#D4A85F]/40 bg-[#D4A85F]/10 text-xs text-[#F7E7C6]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onEnterBody(id);
                            onClose();
                          }}
                          className="px-2.5 py-1.5 hover:text-white cursor-pointer"
                        >
                          {spec.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(id)}
                          aria-label={`Remove ${spec.name} from favorites`}
                          className="pr-2 pl-0.5 text-[#D4A85F] hover:text-white cursor-pointer"
                        >
                          <Star size={12} fill="currentColor" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Visited Worlds */}
            <div className="border-t border-white/10 pt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-medium text-[#F2F4F8]">Visited Worlds</h3>
                {visitedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearVisited}
                    className="text-[11px] text-[#8E98A8] hover:text-[#F29E80] cursor-pointer"
                  >
                    Reset Log
                  </button>
                )}
              </div>
              {visitedIds.length === 0 ? (
                <p className="mt-2 text-xs text-[#8E98A8]">
                  Enter any world to record it in your flight log.
                </p>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {visitedIds.map((id) => {
                    const spec = getEnvironmentSpec(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          onEnterBody(id);
                          onClose();
                        }}
                        className="rounded-md border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs text-[#F2F4F8] hover:border-[#D4A85F]/60 cursor-pointer"
                      >
                        {spec.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Saved Landmarks */}
            <div className="border-t border-white/10 pt-5">
              <h3 className="text-xs font-medium text-[#F2F4F8]">Saved Landmarks</h3>
              {savedLandmarks.length === 0 ? (
                <p className="mt-2 text-xs text-[#8E98A8]">
                  Save landmarks inside any planetary environment to review them here.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {savedLandmarks.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-3.5"
                    >
                      <div>
                        <p className="text-[11px] text-[#E6C68A]">{entry.bodyName}</p>
                        <p className="text-xs font-medium text-[#F2F4F8]">{entry.label}</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#9AA3B2]">
                          {entry.scientificNote}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteLandmark(entry.id)}
                        aria-label={`Delete ${entry.label}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#8E98A8] hover:bg-white/8 hover:text-[#F29E80] cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'bookings' && (
          <div className="mt-5 space-y-5">
            {/* Authenticated Customer Firestore Reservations */}
            <div className="rounded-lg border border-white/12 bg-white/[0.03] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-medium text-[#F2F4F8]">My Spaceplane Reservations</h3>
                  <p className="mt-0.5 text-[11px] text-[#8E98A8]">
                    {!isFirebaseConfigured
                      ? 'Connect VITE_FIREBASE_* environment variables to view live Cloud Firestore reservations.'
                      : customerUser
                        ? `Signed in as ${customerUser.email}`
                        : 'Sign in with Google to view your private seat reservations and live approval status.'}
                  </p>
                </div>
                {isFirebaseConfigured && (
                  <div className="flex items-center gap-2">
                    {customerUser ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void refreshMyBookings()}
                          disabled={bookingsLoading}
                          className="inline-flex items-center gap-1 rounded-md border border-white/14 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-[#DCE2EC] hover:border-white/30 disabled:opacity-60 cursor-pointer"
                        >
                          <RefreshCw size={12} className={bookingsLoading ? 'animate-spin' : ''} />
                          <span>Refresh</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleSignOut}
                          disabled={authBusy}
                          className="inline-flex items-center gap-1 rounded-md border border-white/14 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-[#C8CFDC] hover:text-white disabled:opacity-60 cursor-pointer"
                        >
                          <LogOut size={12} />
                          <span>Sign Out</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSignIn}
                        disabled={authBusy}
                        className="rounded-md bg-[#D4A85F] px-3.5 py-1.5 text-xs font-medium text-[#07090F] hover:opacity-90 disabled:opacity-60 cursor-pointer"
                      >
                        {authBusy ? 'Signing In…' : 'Continue with Google'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {bookingsError && (
                <p className="mt-3 text-xs text-[#F29E80]" role="alert">
                  {bookingsError}
                </p>
              )}

              {isFirebaseConfigured && customerUser && (
                <div className="mt-3.5 space-y-2.5">
                  {bookingsLoading ? (
                    <p className="text-xs text-[#9AA3B2]">Loading your reservations…</p>
                  ) : myBookings.length === 0 ? (
                    <div className="rounded-md border border-white/8 bg-black/20 p-4 text-center">
                      <p className="text-xs text-[#DCE2EC]">No reservations found for your Google account yet.</p>
                      {onOpenInquiry && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenInquiry();
                          }}
                          className="mt-2 text-xs font-medium text-[#D4A85F] hover:underline cursor-pointer"
                        >
                          Reserve Seats Now →
                        </button>
                      )}
                    </div>
                  ) : (
                    myBookings.map((b) => (
                      <div
                        key={b.id}
                        className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-white/10 bg-black/25 p-3.5"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-data text-xs text-[#E6C68A]">{b.id}</span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-medium uppercase ${
                                b.status === 'approved'
                                  ? 'bg-[#54c286]/18 text-[#8fe8b9]'
                                  : b.status === 'declined' || b.status === 'cancelled'
                                    ? 'bg-[#ef6b6b]/18 text-[#ffb4b4]'
                                    : 'bg-[#D4A85F]/18 text-[#f2dfb8]'
                              }`}
                            >
                              {b.status}
                            </span>
                          </div>
                          <p className="text-sm font-medium text-[#F5F7FB]">
                            {b.routeName} · {b.packageName}
                          </p>
                          <p className="text-[11px] text-[#9AA3B2]">
                            {b.passengers} guest{b.passengers === 1 ? '' : 's'} · Departure {b.departureDate || 'TBD'} · Est. {formatUsd(b.estimatedTotalUsd)}
                          </p>
                          <p className="text-[11px] text-[#C8CFDC]">
                            {b.assignedSeats.length > 0
                              ? `Assigned Seats: ${b.assignedSeats.join(', ')}`
                              : b.requestedSeats.length > 0
                                ? `Requested Seats: ${b.requestedSeats.join(', ')}`
                                : 'Seats: Any available'}
                            {b.flightId ? ` · Flight: ${b.flightId}` : ''}
                          </p>
                          {b.adminNote && (
                            <p className="mt-1 text-[11px] text-[#E6C68A]">
                              Note: {b.adminNote}
                            </p>
                          )}
                        </div>
                        {b.status === 'pending' && (
                          <button
                            type="button"
                            disabled={cancellingId === b.id}
                            onClick={() => void handleCancelPending(b.id)}
                            className="rounded-md border border-[#ef6b6b]/35 bg-[#ef6b6b]/10 px-3 py-1.5 text-[11px] font-medium text-[#ffb4b4] hover:bg-[#ef6b6b]/20 disabled:opacity-50 cursor-pointer"
                          >
                            {cancellingId === b.id ? 'Cancelling…' : 'Cancel Pending'}
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Local Browser Inquiry Receipts */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-medium text-[#F2F4F8]">
                Local Browser Inquiry Receipts ({inquiries.length})
              </h3>
              {inquiries.length === 0 ? (
                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-5 text-center">
                  <p className="text-sm text-[#DCE2EC]">No booking inquiries saved locally yet.</p>
                  <p className="mt-1 text-xs text-[#8E98A8]">
                    Submit a fictional Space Tour inquiry to receive a downloadable receipt here.
                  </p>
                </div>
              ) : (
                inquiries.map((rec) => (
                  <div
                    key={rec.reference}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/12 bg-white/[0.03] p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-data text-xs text-[#E6C68A]">{rec.reference}</span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                            rec.deliveryStatus === 'accepted'
                              ? 'bg-[#54c286]/18 text-[#8fe8b9]'
                              : 'bg-[#D4A85F]/18 text-[#f2dfb8]'
                          }`}
                        >
                          {rec.deliveryStatus === 'accepted'
                            ? 'Inquiry Received'
                            : 'Unconfirmed Draft'}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-[#F5F7FB]">
                        {rec.routeName} · {rec.packageName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#9AA3B2]">
                        {rec.customerName} · {rec.passengers} guest{rec.passengers === 1 ? '' : 's'} · Departure{' '}
                        {rec.departureDate || 'TBD'} · Est. {formatUsd(rec.estimatedTotalUsd)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => downloadBoardingPassPng(rec, selectedSeats[0])}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D4A85F]/50 bg-[#D4A85F]/12 px-3.5 py-2 text-xs font-medium text-[#F7E7C6] hover:bg-[#D4A85F]/24 cursor-pointer"
                    >
                      <Download size={13} />
                      <span>Download Pass</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'itineraries' && (
          <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {TOUR_ROUTES.map((route) => {
              const isSaved = savedRouteIds.includes(route.id);
              return (
                <div
                  key={route.id}
                  className="flex flex-col justify-between rounded-lg border border-white/12 bg-white/[0.03] p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-[#F5F7FB]">{route.name}</p>
                        <p className="text-[11px] text-[#E6C68A]">{route.durationLabel}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleSavedRoute(route.id)}
                        className={`rounded-md p-1.5 cursor-pointer ${
                          isSaved ? 'text-[#D4A85F]' : 'text-[#8E98A8] hover:text-white'
                        }`}
                        aria-label={isSaved ? 'Remove saved route' : 'Save route'}
                      >
                        <BookmarkCheck size={16} />
                      </button>
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-[#9AA3B2]">{route.description}</p>
                    <p className="mt-2 text-[10px] text-[#C8CFDC]">{route.stopLabels.join(' → ')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartRoute(route.id);
                    }}
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#D4A85F] px-3 py-2 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer"
                  >
                    <Plane size={13} />
                    <span>Launch Route Tour</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
