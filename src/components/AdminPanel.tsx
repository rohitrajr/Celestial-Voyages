import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bell,
  CalendarDays,
  Check,
  Compass,
  Download,
  LayoutDashboard,
  LogOut,
  Menu,
  Plane,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AUTHORIZED_ADMIN_EMAIL,
  auth,
  isFirebaseConfigured,
  testConnection,
} from '../firebase/client';
import {
  approveBookingAndAssignSeatsAtomic,
  declineBookingAtomic,
  isAuthorizedAdminUser,
  loadAdminSnapshot,
  loadFlightSeats,
  logNotification,
  saveAdminSettings,
  seedInitialCatalogOnce,
  sendBookingStatusEmailViaBackend,
  signInAdminWithGoogle,
  signOutAdmin,
  updateBookingEmailStatus,
  updateSeatBlockStatus,
  upsertFlightSchedule,
  upsertTourPackage,
  verifyAdminTokenOnBackend,
  type BookingStatus,
  type FirestoreBookingDoc,
  type FirestoreFlightDoc,
  type FirestoreNotificationDoc,
  type FirestoreSeatDoc,
  type FirestoreSettingsDoc,
  type FirestoreTourDoc,
  type FlightStatus,
} from '../firebase/adminService';
import {
  CABIN_SEATS,
  TOUR_ROUTES,
  formatUsd,
  type TourRouteId,
} from '../data/spaceplaneTours';
import { exportBookingsCsv } from '../utils/csvExport';

type AdminSection =
  | 'overview'
  | 'bookings'
  | 'flights'
  | 'passengers'
  | 'tours'
  | 'notifications'
  | 'settings';

interface AdminPanelProps {
  open: boolean;
  onClose: () => void;
}

const NAV_ITEMS: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'bookings', label: 'Bookings', icon: CalendarDays },
  { id: 'flights', label: 'Flights', icon: Plane },
  { id: 'passengers', label: 'Passengers', icon: Users },
  { id: 'tours', label: 'Tour Packages', icon: Compass },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AdminPanel({ open, onClose }: AdminPanelProps) {
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [user, setUser] = useState<User | null>(null);
  const [backendVerified, setBackendVerified] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Firestore data state
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [bookings, setBookings] = useState<FirestoreBookingDoc[]>([]);
  const [flights, setFlights] = useState<FirestoreFlightDoc[]>([]);
  const [tours, setTours] = useState<FirestoreTourDoc[]>([]);
  const [notifications, setNotifications] = useState<FirestoreNotificationDoc[]>([]);
  const [settings, setSettings] = useState<FirestoreSettingsDoc>({
    adminEmail: AUTHORIZED_ADMIN_EMAIL,
    emailProviderLabel: 'Resend API (Server-Side)',
    autoNotifyAdmin: true,
    autoNotifyCustomerOnStatus: true,
    maintenanceBanner: '',
  });
  const [serverEmailConfigured, setServerEmailConfigured] = useState(false);

  // Booking search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [routeFilter, setRouteFilter] = useState<'all' | TourRouteId>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [activeBooking, setActiveBooking] = useState<FirestoreBookingDoc | null>(null);
  const [assignFlightId, setAssignFlightId] = useState('');
  const [assignSeats, setAssignSeats] = useState<string[]>([]);
  const [assignDate, setAssignDate] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [busyBookingAction, setBusyBookingAction] = useState(false);

  // Flight editor & seat map state
  const [selectedFlightId, setSelectedFlightId] = useState('');
  const [flightSeats, setFlightSeats] = useState<FirestoreSeatDoc[]>([]);
  const [newFlightCode, setNewFlightCode] = useState('CV-360');
  const [newPlaneName, setNewPlaneName] = useState('Celestial A350-S Voyager');
  const [newFlightRoute, setNewFlightRoute] = useState<TourRouteId>('grand-solar');
  const [newFlightDate, setNewFlightDate] = useState('2027-08-12');
  const [newFlightWindow, setNewFlightWindow] = useState('10:00 UTC · Lunar Pad 01');

  // Tour editor state
  const [editingTour, setEditingTour] = useState<FirestoreTourDoc | null>(null);

  useEffect(() => {
    if (!open) return;
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setServerEmailConfigured(Boolean(d?.emailConfigured)))
      .catch(() => {});
  }, [open]);

  const clearAdminData = useCallback(() => {
    setBookings([]);
    setFlights([]);
    setTours([]);
    setNotifications([]);
    setFlightSeats([]);
    setActiveBooking(null);
    setEditingTour(null);
    setSelectedFlightId('');
    setAssignFlightId('');
    setDataError(null);
    setActionMsg(null);
  }, []);

  useEffect(() => {
    if (!open || !isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }
    testConnection().catch(() => {});
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        setUser(null);
        setBackendVerified(false);
        clearAdminData();
        setAuthReady(true);
        return;
      }
      if (!isAuthorizedAdminUser(nextUser)) {
        setUser(null);
        setBackendVerified(false);
        clearAdminData();
        setAuthError(
          `Access denied. Signed-in account (${nextUser.email || 'unknown'}) is not authorized to view this page.`
        );
        await signOutAdmin();
        setAuthReady(true);
        return;
      }
      const verify = await verifyAdminTokenOnBackend(nextUser);
      if (!verify.ok) {
        setUser(null);
        setBackendVerified(false);
        clearAdminData();
        setAuthError(verify.error || 'Access denied by server verification.');
        await signOutAdmin();
        setAuthReady(true);
        return;
      }
      setUser(nextUser);
      setBackendVerified(true);
      setAuthError(null);
      setAuthReady(true);
    });
    return unsub;
  }, [open, clearAdminData]);

  const refreshAllData = useCallback(async () => {
    if (!isFirebaseConfigured || !backendVerified || !user || !isAuthorizedAdminUser(user)) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const snap = await loadAdminSnapshot();
      setBookings(snap.bookings);
      setFlights(snap.flights);
      setTours(snap.tours);
      setNotifications(snap.notifications);
      if (snap.settings) setSettings(snap.settings);
      if (snap.flights.length > 0) {
        setSelectedFlightId((prev) => prev || snap.flights[0].id);
        setAssignFlightId((prev) => prev || snap.flights[0].id);
      }
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to load Firestore records.');
    } finally {
      setLoadingData(false);
    }
  }, [backendVerified, user]);

  useEffect(() => {
    if (open && backendVerified && user && isAuthorizedAdminUser(user)) {
      refreshAllData();
    }
  }, [open, backendVerified, user, refreshAllData]);

  useEffect(() => {
    if (!open || !backendVerified || !user || !isAuthorizedAdminUser(user) || !selectedFlightId) return;
    loadFlightSeats(selectedFlightId)
      .then(setFlightSeats)
      .catch(() => setFlightSeats([]));
  }, [open, backendVerified, user, selectedFlightId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeBooking) setActiveBooking(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, activeBooking, onClose]);

  const stats = useMemo(() => {
    const total = bookings.length;
    const pending = bookings.filter((b) => b.status === 'pending').length;
    const approved = bookings.filter((b) => b.status === 'approved').length;
    const declined = bookings.filter((b) => b.status === 'declined').length;
    const upcomingFlights = flights.filter((f) => f.status !== 'cancelled' && f.status !== 'arrived').length;
    const availableSeats = flights
      .filter((f) => f.status !== 'cancelled')
      .reduce((acc, f) => acc + Math.max(0, 20 - (f.bookedSeatsCount || 0)), 0);

    const routeCounts = new Map<string, number>();
    for (const b of bookings) {
      routeCounts.set(b.routeName, (routeCounts.get(b.routeName) || 0) + 1);
    }
    const popular = Array.from(routeCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    return { total, pending, approved, declined, upcomingFlights, availableSeats, popular };
  }, [bookings, flights]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (routeFilter !== 'all' && b.routeId !== routeFilter) return false;
      if (dateFilter && b.departureDate !== dateFilter) return false;
      if (q) {
        const hit =
          b.id.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          b.customerEmail.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [bookings, searchQuery, statusFilter, routeFilter, dateFilter]);

  const passengersManifest = useMemo(
    () =>
      bookings
        .filter((b) => b.status === 'approved')
        .flatMap((b) => {
          const flight = flights.find((f) => f.id === b.flightId);
          return (b.assignedSeats || []).map((seatId) => ({
            seatId,
            bookingId: b.id,
            customerName: b.customerName,
            customerEmail: b.customerEmail,
            packageName: b.packageName,
            routeName: b.routeName,
            flightCode: flight?.flightCode || 'Unassigned',
            departureDate: b.departureDate,
          }));
        }),
    [bookings, flights]
  );

  if (!open) return null;

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setAuthError(null);
    const res = await signInAdminWithGoogle();
    setSigningIn(false);
    if (res.status === 'authorized' && res.user) {
      setUser(res.user);
      setBackendVerified(true);
    } else if (res.status !== 'cancelled') {
      clearAdminData();
      setAuthError(res.message);
    }
  };

  const openBookingEditor = (b: FirestoreBookingDoc) => {
    setActiveBooking(b);
    setAssignFlightId(b.flightId || flights[0]?.id || '');
    setAssignSeats(b.assignedSeats.length ? b.assignedSeats : b.requestedSeats.slice(0, b.passengers));
    setAssignDate(b.departureDate);
    setAdminNote(b.adminNote || '');
    setActionMsg(null);
  };

  const handleApproveBooking = async () => {
    if (!activeBooking) return;
    if (!assignFlightId) {
      setActionMsg('Please create or select a flight schedule first.');
      return;
    }
    setBusyBookingAction(true);
    setActionMsg(null);
    try {
      await approveBookingAndAssignSeatsAtomic({
        bookingId: activeBooking.id,
        flightId: assignFlightId,
        seats: assignSeats,
        departureDate: assignDate,
        adminNote,
        passengerName: activeBooking.customerName,
      });

      let emailMsg = 'Status saved in Firestore.';
      if (settings.autoNotifyCustomerOnStatus) {
        const notify = await sendBookingStatusEmailViaBackend({
          bookingId: activeBooking.id,
          customerEmail: activeBooking.customerEmail,
          customerName: activeBooking.customerName,
          status: 'approved',
          routeName: activeBooking.routeName,
          departureDate: assignDate,
          assignedSeats: assignSeats,
          adminNote,
        });
        await updateBookingEmailStatus(activeBooking.id, notify.status);
        await logNotification({
          id: `notif-${Date.now()}`,
          bookingId: activeBooking.id,
          recipient: activeBooking.customerEmail,
          kind: 'customer_approved',
          deliveryStatus: notify.status,
          summary: notify.message.slice(0, 300),
        });
        emailMsg = notify.message;
      }

      setActionMsg(`Booking approved atomically. ${emailMsg}`);
      setActiveBooking(null);
      await refreshAllData();
      if (assignFlightId === selectedFlightId) {
        loadFlightSeats(assignFlightId).then(setFlightSeats).catch(() => {});
      }
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Approval transaction failed.');
    } finally {
      setBusyBookingAction(false);
    }
  };

  const handleDeclineBooking = async () => {
    if (!activeBooking) return;
    setBusyBookingAction(true);
    setActionMsg(null);
    try {
      await declineBookingAtomic({ bookingId: activeBooking.id, adminNote });
      let emailMsg = 'Booking declined.';
      if (settings.autoNotifyCustomerOnStatus) {
        const notify = await sendBookingStatusEmailViaBackend({
          bookingId: activeBooking.id,
          customerEmail: activeBooking.customerEmail,
          customerName: activeBooking.customerName,
          status: 'declined',
          routeName: activeBooking.routeName,
          departureDate: activeBooking.departureDate,
          assignedSeats: [],
          adminNote,
        });
        await updateBookingEmailStatus(activeBooking.id, notify.status);
        await logNotification({
          id: `notif-${Date.now()}`,
          bookingId: activeBooking.id,
          recipient: activeBooking.customerEmail,
          kind: 'customer_declined',
          deliveryStatus: notify.status,
          summary: notify.message.slice(0, 300),
        });
        emailMsg = notify.message;
      }
      setActionMsg(`Booking declined and seats released. ${emailMsg}`);
      setActiveBooking(null);
      await refreshAllData();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Failed to decline booking.');
    } finally {
      setBusyBookingAction(false);
    }
  };

  const handleCreateFlight = async () => {
    const route = TOUR_ROUTES.find((r) => r.id === newFlightRoute) ?? TOUR_ROUTES[0];
    const id = `${newFlightCode.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    try {
      await upsertFlightSchedule({
        id,
        flightCode: newFlightCode.trim() || 'CV-360',
        spaceplaneName: newPlaneName.trim() || 'Celestial A350-S',
        routeId: route.id,
        routeName: route.name,
        departureDate: newFlightDate,
        departureWindow: newFlightWindow.trim() || '10:00 UTC',
        status: 'scheduled',
        totalSeats: 20,
        bookedSeatsCount: 0,
      });
      setActionMsg(`Scheduled flight ${newFlightCode} created.`);
      setSelectedFlightId(id);
      await refreshAllData();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Could not create flight.');
    }
  };

  const handleUpdateFlightStatus = async (flight: FirestoreFlightDoc, status: FlightStatus) => {
    try {
      await upsertFlightSchedule({
        id: flight.id,
        flightCode: flight.flightCode,
        spaceplaneName: flight.spaceplaneName,
        routeId: flight.routeId,
        routeName: flight.routeName,
        departureDate: flight.departureDate,
        departureWindow: flight.departureWindow,
        status,
        totalSeats: 20,
        bookedSeatsCount: flight.bookedSeatsCount,
      });
      await refreshAllData();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Failed to update flight status.');
    }
  };

  const handleToggleSeatBlock = async (seatId: string) => {
    if (!selectedFlightId) return;
    const existing = flightSeats.find((s) => s.seatId === seatId);
    if (existing?.status === 'reserved') return;
    const nextStatus = existing?.status === 'blocked' ? 'available' : 'blocked';
    await updateSeatBlockStatus(selectedFlightId, seatId, nextStatus);
    const updated = await loadFlightSeats(selectedFlightId);
    setFlightSeats(updated);
  };

  const handleSaveTour = async () => {
    if (!editingTour) return;
    try {
      await upsertTourPackage({
        id: editingTour.id,
        name: editingTour.name,
        packageLabel: editingTour.packageLabel,
        tagline: editingTour.tagline,
        description: editingTour.description,
        durationLabel: editingTour.durationLabel,
        basePriceUsd: Number(editingTour.basePriceUsd) || 0,
        stopLabels: editingTour.stopLabels,
        previewImage: editingTour.previewImage,
        active: editingTour.active,
      });
      setActionMsg(`Saved tour package "${editingTour.name}".`);
      setEditingTour(null);
      await refreshAllData();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Failed to save tour package.');
    }
  };

  // ---------- UNAUTHENTICATED / ADMIN GOOGLE LOGIN SCREEN ----------
  if (!backendVerified || !user) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#03050c]/94 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Administrator Sign In"
      >
        <div className="glass-panel relative w-full max-w-md rounded-2xl p-7 md:p-8 animate-subtle-rise">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin login"
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-md text-[#9AA3B2] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>

          <div className="flex items-center gap-2.5 text-[#D4A85F]">
            <ShieldCheck size={20} />
            <span className="text-[11px] font-medium tracking-[0.12em] uppercase">
              Authorized Administrator Access
            </span>
          </div>

          <h2 className="font-display mt-3 text-3xl font-medium text-[#F5F7FB]">
            Mission Control Login
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#9AA3B2]">
            This page is restricted exclusively to the verified administrator Google account. All other accounts receive Access denied and no admin data is loaded.
          </p>

          {!isFirebaseConfigured ? (
            <div className="mt-5 rounded-xl border border-[#D4A85F]/45 bg-[#D4A85F]/10 p-4 text-xs leading-relaxed text-[#F2E3C4]">
              <p className="font-medium">Firebase Setup Required</p>
              <p className="mt-1.5 text-[#DCE2EC]">
                Firebase environment variables (<code className="text-[#E6C68A]">VITE_FIREBASE_*</code>) are not configured yet on this server, so Google Sign-In and Firestore are disabled until connected.
              </p>
              <p className="mt-2 text-[11px] text-[#B8C0CE]">
                Add your Firebase Web App config keys to <code className="text-[#E6C68A]">.env</code> (see <code className="text-[#E6C68A]">.env.example</code>) and enable Google Sign-In in Firebase Console → Authentication → Sign-in method.
              </p>
            </div>
          ) : !authReady ? (
            <p className="mt-6 text-xs text-[#9AA3B2]">Verifying session…</p>
          ) : (
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={signingIn}
              className="mt-6 flex w-full items-center justify-center gap-3 rounded-lg bg-[#F5F7FB] px-4 py-3 text-xs font-semibold text-[#0B101C] transition-opacity hover:opacity-92 disabled:opacity-60 cursor-pointer"
            >
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#164ea6] text-[11px] font-bold text-white">
                G
              </span>
              <span>{signingIn ? 'Verifying Google Account…' : 'Continue with Google'}</span>
            </button>
          )}

          {authError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-[#F29E80]/45 bg-[#F29E80]/12 p-3 text-xs text-[#FFD4C4]"
            >
              <ShieldAlert size={15} className="mt-0.5 shrink-0 text-[#F29E80]" />
              <div>
                <p className="font-semibold text-[#FFD4C4]">Access denied</p>
                <p className="mt-0.5">{authError}</p>
              </div>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-[11px] text-[#8E98A8]">
            <span>Customer dashboard remains separate</span>
            <button type="button" onClick={onClose} className="text-[#DCE2EC] hover:text-white cursor-pointer">
              Return to Site
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- AUTHENTICATED 7-SECTION ADMIN PANEL ----------
  return (
    <div className="fixed inset-0 z-50 flex bg-[#03050c]/96 text-[#F5F7FB]" role="dialog" aria-modal="true" aria-label="Celestial Voyages Admin Panel">
      {/* Sidebar */}
      <aside
        className={`${
          mobileNavOpen ? 'fixed inset-y-0 left-0 z-50 flex' : 'hidden'
        } w-64 shrink-0 flex-col border-r border-white/10 bg-[#060913] p-5 md:static md:flex`}
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="font-display text-xl font-medium tracking-[0.04em] text-[#F5F7FB]">
              Celestial Admin
            </p>
            <p className="text-[10px] tracking-[0.08em] text-[#D4A85F] uppercase">
              Mission Control
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="md:hidden text-[#9AA3B2] hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="mt-7 flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D4A85F]/18 text-[#F7E7C6] border border-[#D4A85F]/40'
                    : 'text-[#9AA3B2] hover:bg-white/[0.05] hover:text-white border border-transparent'
                }`}
              >
                <Icon size={15} className={active ? 'text-[#D4A85F]' : ''} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 pt-4 text-[11px]">
          <p className="truncate font-medium text-[#DCE2EC]">{user.email}</p>
          <p className="text-[10px] text-[#7be3ab]">Verified Administrator</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={signOutAdmin}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-[#C8CFDC] hover:text-white cursor-pointer"
            >
              <LogOut size={12} />
              <span>Logout</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-white/15 px-3 py-1.5 text-[11px] text-[#C8CFDC] hover:text-white cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 bg-[#050812]/90 px-5 md:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden text-[#C8CFDC] hover:text-white cursor-pointer"
              aria-label="Open admin navigation"
            >
              <Menu size={20} />
            </button>
            <h1 className="font-display text-2xl font-medium capitalize text-[#F5F7FB]">
              {NAV_ITEMS.find((n) => n.id === section)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={refreshAllData}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs text-[#DCE2EC] hover:border-[#D4A85F]/60 cursor-pointer"
            >
              <RefreshCw size={13} className={loadingData ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#9AA3B2] hover:bg-white/10 hover:text-white cursor-pointer"
              aria-label="Close Admin Panel"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-5 md:p-8">
          {dataError && (
            <div className="mb-5 rounded-lg border border-[#F29E80]/45 bg-[#F29E80]/10 p-3.5 text-xs text-[#FFD4C4]">
              {dataError}
            </div>
          )}
          {actionMsg && (
            <div className="mb-5 flex items-center justify-between rounded-lg border border-[#D4A85F]/45 bg-[#D4A85F]/12 p-3.5 text-xs text-[#F7E7C6]">
              <span>{actionMsg}</span>
              <button type="button" onClick={() => setActionMsg(null)} className="text-[#D4A85F] hover:text-white cursor-pointer">
                <X size={14} />
              </button>
            </div>
          )}

          {/* 1. OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                {[
                  { label: 'Total Booking Inquiries', value: stats.total },
                  { label: 'Pending Requests', value: stats.pending },
                  { label: 'Approved Bookings', value: stats.approved },
                  { label: 'Declined Bookings', value: stats.declined },
                  { label: 'Upcoming Fictional Flights', value: stats.upcomingFlights },
                  { label: 'Available Seats (Total)', value: stats.availableSeats },
                ].map((kpi) => (
                  <div key={kpi.label} className="glass-panel rounded-xl p-5">
                    <p className="text-[11px] text-[#9AA3B2]">{kpi.label}</p>
                    <p className="font-mono-data mt-2 text-3xl font-medium text-[#E6C68A]">{kpi.value}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="glass-panel rounded-xl p-5">
                  <h2 className="text-sm font-medium text-[#F5F7FB]">Popular Destinations</h2>
                  {stats.popular.length === 0 ? (
                    <p className="mt-3 text-xs text-[#8E98A8]">No bookings recorded in Firestore yet.</p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {stats.popular.map(([name, count]) => (
                        <div key={name}>
                          <div className="flex justify-between text-xs">
                            <span className="text-[#DCE2EC]">{name}</span>
                            <span className="font-mono-data text-[#E6C68A]">{count}</span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-[#D4A85F]"
                              style={{ width: `${Math.round((count / Math.max(1, stats.total)) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="glass-panel rounded-xl p-5">
                  <h2 className="text-sm font-medium text-[#F5F7FB]">Initial Catalog & Diagnostics</h2>
                  <p className="mt-2 text-xs leading-relaxed text-[#9AA3B2]">
                    Populate Firestore with the 4 default Celestial Voyages tour routes and 2 initial scheduled spaceplane flights (6 documents total). Safe to click once on a fresh database.
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      await seedInitialCatalogOnce();
                      setActionMsg('Seeded 4 default tour routes and 2 scheduled flights into Firestore.');
                      await refreshAllData();
                    }}
                    className="mt-4 rounded-md bg-[#D4A85F] px-4 py-2 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer"
                  >
                    Seed Default Tours & Flights
                  </button>
                  <p className="mt-4 text-[11px] text-[#9AA3B2]">
                    Server email provider:{' '}
                    <span className={serverEmailConfigured ? 'text-[#7be3ab]' : 'text-[#F2DFB8]'}>
                      {serverEmailConfigured ? 'Configured (Resend API)' : 'Not Configured (RESEND_API_KEY missing)'}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 2. BOOKINGS */}
          {section === 'bookings' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-2.5 text-[#8E98A8]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search ID, name, or email..."
                      className="w-56 rounded-md border border-white/14 bg-white/[0.04] py-2 pl-9 pr-3 text-xs text-white placeholder:text-[#6B7689] focus:border-[#D4A85F] focus:outline-none"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'all' | BookingStatus)}
                    className="rounded-md border border-white/14 bg-[#0D111A] px-3 py-2 text-xs text-white"
                  >
                    <option value="all">All Statuses</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="declined">Declined</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <select
                    value={routeFilter}
                    onChange={(e) => setRouteFilter(e.target.value as 'all' | TourRouteId)}
                    className="rounded-md border border-white/14 bg-[#0D111A] px-3 py-2 text-xs text-white"
                  >
                    <option value="all">All Destinations</option>
                    {TOUR_ROUTES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="rounded-md border border-white/14 bg-[#0D111A] px-3 py-2 text-xs text-white"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => exportBookingsCsv(filteredBookings)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D4A85F]/50 bg-[#D4A85F]/14 px-3.5 py-2 text-xs font-medium text-[#F7E7C6] hover:bg-[#D4A85F]/24 cursor-pointer"
                >
                  <Download size={13} />
                  <span>Export CSV</span>
                </button>
              </div>

              <div className="glass-panel overflow-x-auto rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[10px] tracking-[0.06em] text-[#9AA3B2] uppercase">
                    <tr>
                      <th className="px-4 py-3">Booking ID</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Route & Package</th>
                      <th className="px-4 py-3">Departure</th>
                      <th className="px-4 py-3">Pax / Seats</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {filteredBookings.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-[#8E98A8]">
                          No booking inquiries match your current filters.
                        </td>
                      </tr>
                    ) : (
                      filteredBookings.map((b) => (
                        <tr key={b.id} className="hover:bg-white/[0.03]">
                          <td className="px-4 py-3 font-mono-data text-[#E6C68A]">{b.id}</td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#F5F7FB]">{b.customerName}</p>
                            <p className="text-[10px] text-[#9AA3B2]">{b.customerEmail}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-[#DCE2EC]">{b.routeName}</p>
                            <p className="text-[10px] text-[#9AA3B2]">{b.packageName} · {formatUsd(b.estimatedTotalUsd)}</p>
                          </td>
                          <td className="px-4 py-3 font-mono-data text-[#C8CFDC]">{b.departureDate}</td>
                          <td className="px-4 py-3">
                            <span>{b.passengers}</span>
                            <span className="ml-1.5 text-[10px] text-[#9AA3B2]">
                              ({b.assignedSeats.length ? b.assignedSeats.join(', ') : b.requestedSeats.join(', ') || 'Any'})
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-medium uppercase ${
                                b.status === 'approved'
                                  ? 'bg-[#54c286]/18 text-[#8fe8b9]'
                                  : b.status === 'declined' || b.status === 'cancelled'
                                    ? 'bg-[#F29E80]/18 text-[#FFD4C4]'
                                    : 'bg-[#D4A85F]/18 text-[#F2DFB8]'
                              }`}
                            >
                              {b.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openBookingEditor(b)}
                              className="rounded-md border border-white/15 px-3 py-1 text-[11px] text-[#E6C68A] hover:border-[#D4A85F] cursor-pointer"
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. FLIGHTS & 20-SEAT AVAILABILITY */}
          {section === 'flights' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="space-y-4">
                <div className="glass-panel rounded-xl p-5">
                  <h2 className="text-sm font-medium text-[#F5F7FB]">Schedule New Fictional Flight</h2>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input value={newFlightCode} onChange={(e) => setNewFlightCode(e.target.value)} placeholder="Flight Code (CV-360)" className="rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-xs text-white" />
                    <input value={newPlaneName} onChange={(e) => setNewPlaneName(e.target.value)} placeholder="Spaceplane Name" className="rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-xs text-white" />
                    <select value={newFlightRoute} onChange={(e) => setNewFlightRoute(e.target.value as TourRouteId)} className="rounded-md border border-white/14 bg-[#0D111A] px-3 py-2 text-xs text-white">
                      {TOUR_ROUTES.map((r) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                    <input type="date" value={newFlightDate} onChange={(e) => setNewFlightDate(e.target.value)} className="rounded-md border border-white/14 bg-[#0D111A] px-3 py-2 text-xs text-white" />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <input value={newFlightWindow} onChange={(e) => setNewFlightWindow(e.target.value)} placeholder="Departure Window" className="flex-1 rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-xs text-white" />
                    <button type="button" onClick={handleCreateFlight} className="rounded-md bg-[#D4A85F] px-4 py-2 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer">
                      Add Flight
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {flights.map((f) => (
                    <div
                      key={f.id}
                      onClick={() => setSelectedFlightId(f.id)}
                      className={`glass-panel cursor-pointer rounded-xl p-4 transition-colors ${
                        selectedFlightId === f.id ? 'border-[#D4A85F]/70' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono-data text-xs text-[#E6C68A]">{f.flightCode}</span>
                          <span className="ml-2 text-sm font-medium text-[#F5F7FB]">{f.spaceplaneName}</span>
                          <p className="mt-0.5 text-[11px] text-[#9AA3B2]">
                            {f.routeName} · {f.departureDate} ({f.departureWindow})
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-data text-xs text-[#DCE2EC]">
                            {20 - (f.bookedSeatsCount || 0)}/20 open
                          </span>
                          <select
                            value={f.status}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => handleUpdateFlightStatus(f, e.target.value as FlightStatus)}
                            className="rounded border border-white/15 bg-[#0D111A] px-2 py-1 text-[11px] text-white"
                          >
                            <option value="scheduled">Scheduled</option>
                            <option value="boarding">Boarding</option>
                            <option value="departed">Departed</option>
                            <option value="arrived">Arrived</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass-panel rounded-xl p-5">
                <h2 className="text-sm font-medium text-[#F5F7FB]">20-Seat Cabin Map</h2>
                <p className="mt-1 text-[11px] text-[#9AA3B2]">
                  Click any unreserved seat to toggle Crew Hold block.
                </p>
                {!selectedFlightId ? (
                  <p className="mt-4 text-xs text-[#8E98A8]">Select or create a flight to inspect seats.</p>
                ) : (
                  <div className="mt-4 grid grid-cols-4 gap-2">
                    {CABIN_SEATS.map((seat) => {
                      const rec = flightSeats.find((s) => s.seatId === seat.id);
                      const status = rec?.status ?? 'available';
                      return (
                        <button
                          key={seat.id}
                          type="button"
                          onClick={() => handleToggleSeatBlock(seat.id)}
                          disabled={status === 'reserved'}
                          title={rec?.passengerName || status}
                          className={`flex flex-col items-center rounded-lg border py-2.5 text-xs font-medium cursor-pointer disabled:cursor-not-allowed ${
                            status === 'reserved'
                              ? 'border-[#54c286]/60 bg-[#54c286]/20 text-[#b4f2d0]'
                              : status === 'blocked'
                                ? 'border-[#F29E80]/55 bg-[#F29E80]/18 text-[#FFD4C4]'
                                : 'border-white/14 bg-white/[0.04] text-[#DCE2EC] hover:border-[#D4A85F]'
                          }`}
                        >
                          <span className="font-mono-data">{seat.id}</span>
                          <span className="mt-0.5 text-[9px] capitalize opacity-80">{status}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4. PASSENGERS */}
          {section === 'passengers' && (
            <div className="glass-panel overflow-x-auto rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[10px] tracking-[0.06em] text-[#9AA3B2] uppercase">
                  <tr>
                    <th className="px-4 py-3">Seat</th>
                    <th className="px-4 py-3">Passenger</th>
                    <th className="px-4 py-3">Flight</th>
                    <th className="px-4 py-3">Route & Package</th>
                    <th className="px-4 py-3">Departure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {passengersManifest.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#8E98A8]">
                        Approved seat assignments will appear on this manifest.
                      </td>
                    </tr>
                  ) : (
                    passengersManifest.map((p) => (
                      <tr key={`${p.bookingId}-${p.seatId}`}>
                        <td className="px-4 py-3 font-mono-data text-[#E6C68A]">{p.seatId}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#F5F7FB]">{p.customerName}</p>
                          <p className="text-[10px] text-[#9AA3B2]">{p.customerEmail}</p>
                        </td>
                        <td className="px-4 py-3 font-mono-data text-[#DCE2EC]">{p.flightCode}</td>
                        <td className="px-4 py-3">{p.routeName} · {p.packageName}</td>
                        <td className="px-4 py-3 font-mono-data text-[#C8CFDC]">{p.departureDate}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 5. TOUR PACKAGES */}
          {section === 'tours' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {tours.map((t) => (
                <div key={t.id} className="glass-panel flex flex-col justify-between rounded-xl p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-medium text-[#F5F7FB]">{t.name}</p>
                        <p className="text-xs text-[#E6C68A]">{t.durationLabel} · {formatUsd(t.basePriceUsd)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingTour({ ...t })}
                        className="rounded-md border border-white/15 px-3 py-1 text-[11px] text-[#DCE2EC] hover:border-[#D4A85F] cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#9AA3B2]">{t.description}</p>
                    <p className="mt-2 text-[11px] text-[#C8CFDC]">{t.stopLabels.join(' → ')}</p>
                  </div>
                </div>
              ))}
              {tours.length === 0 && (
                <div className="glass-panel rounded-xl p-6 text-xs text-[#9AA3B2]">
                  No tour packages saved yet. Go to Overview and click “Seed Default Tours & Flights”.
                </div>
              )}
            </div>
          )}

          {/* 6. NOTIFICATIONS */}
          {section === 'notifications' && (
            <div className="space-y-4">
              <div className="glass-panel rounded-xl p-4 text-xs">
                <p className="font-medium text-[#F5F7FB]">Admin Notification Recipient: {AUTHORIZED_ADMIN_EMAIL}</p>
                <p className="mt-1 text-[#9AA3B2]">
                  Provider status:{' '}
                  <span className={serverEmailConfigured ? 'text-[#7be3ab]' : 'text-[#F2DFB8]'}>
                    {serverEmailConfigured ? 'Resend API Ready' : 'Not Configured — set RESEND_API_KEY secret on server'}
                  </span>
                </p>
              </div>
              <div className="space-y-2.5">
                {notifications.map((n) => (
                  <div key={n.id} className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-xl p-4 text-xs">
                    <div>
                      <p className="font-medium text-[#F5F7FB]">{n.recipient} · {n.kind}</p>
                      <p className="mt-0.5 text-[11px] text-[#9AA3B2]">{n.summary}</p>
                    </div>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-medium uppercase ${
                      n.deliveryStatus === 'accepted'
                        ? 'bg-[#54c286]/18 text-[#8fe8b9]'
                        : 'bg-[#D4A85F]/18 text-[#F2DFB8]'
                    }`}>
                      {n.deliveryStatus}
                    </span>
                  </div>
                ))}
                {notifications.length === 0 && (
                  <p className="text-xs text-[#8E98A8]">No notification logs recorded yet.</p>
                )}
              </div>
            </div>
          )}

          {/* 7. SETTINGS & SETUP INSTRUCTIONS */}
          {section === 'settings' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="glass-panel rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-medium text-[#F5F7FB]">Operational Settings</h2>
                <label className="flex items-center justify-between text-xs text-[#DCE2EC]">
                  <span>Notify {AUTHORIZED_ADMIN_EMAIL} on new bookings</span>
                  <input
                    type="checkbox"
                    checked={settings.autoNotifyAdmin}
                    onChange={(e) => setSettings({ ...settings, autoNotifyAdmin: e.target.checked })}
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-[#DCE2EC]">
                  <span>Send customer email on approve / decline</span>
                  <input
                    type="checkbox"
                    checked={settings.autoNotifyCustomerOnStatus}
                    onChange={(e) => setSettings({ ...settings, autoNotifyCustomerOnStatus: e.target.checked })}
                  />
                </label>
                <div>
                  <label className="block text-xs text-[#9AA3B2]">Maintenance Notice Banner</label>
                  <input
                    value={settings.maintenanceBanner}
                    onChange={(e) => setSettings({ ...settings, maintenanceBanner: e.target.value })}
                    placeholder="Optional notice displayed to guests"
                    className="mt-1.5 w-full rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-xs text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await saveAdminSettings(settings);
                    setActionMsg('Settings saved to Firestore.');
                  }}
                  className="inline-flex items-center gap-2 rounded-md bg-[#D4A85F] px-4 py-2 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer"
                >
                  <Check size={14} />
                  <span>Save Settings</span>
                </button>
              </div>

              <div className="glass-panel rounded-xl p-5 text-xs leading-relaxed text-[#C8CFDC]">
                <h2 className="text-sm font-medium text-[#F5F7FB]">Firebase Admin Setup Checklist</h2>
                <ol className="mt-3 list-decimal space-y-2 pl-4 text-[#9AA3B2]">
                  <li>Open Firebase Console → Authentication → Sign-in method and enable <strong className="text-white">Google</strong>.</li>
                  <li>Add this app’s domain under Authorized Domains.</li>
                  <li>Configure <code className="text-[#E6C68A]">VITE_FIREBASE_*</code> variables in your environment (see <code className="text-[#E6C68A]">.env.example</code>).</li>
                  <li>Deploy the hardened rules from <code className="text-[#E6C68A]">/firestore.rules</code>.</li>
                  <li>Add <code className="text-[#E6C68A]">RESEND_API_KEY</code> as a server secret for real status notification emails.</li>
                  <li>Optionally deploy <code className="text-[#E6C68A]">/functions/src/index.ts</code> triggers on a Blaze-plan Firebase project.</li>
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Booking Approval / Seat Assignment Drawer Modal */}
      {activeBooking && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4">
          <div className="glass-panel w-full max-w-lg rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono-data text-xs text-[#E6C68A]">{activeBooking.id}</p>
                <h3 className="font-display text-2xl text-[#F5F7FB]">{activeBooking.customerName}</h3>
                <p className="text-xs text-[#9AA3B2]">{activeBooking.customerEmail}</p>
              </div>
              <button type="button" onClick={() => setActiveBooking(null)} className="text-[#9AA3B2] hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs text-[#DCE2EC]">
              <p>{activeBooking.routeName} · {activeBooking.packageName} · {activeBooking.passengers} guest(s)</p>
              {activeBooking.specialRequests && (
                <p className="mt-1.5 text-[11px] text-[#9AA3B2]">Message: {activeBooking.specialRequests}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[#9AA3B2]">Assign Flight</label>
                <select value={assignFlightId} onChange={(e) => setAssignFlightId(e.target.value)} className="mt-1 w-full rounded-md border border-white/14 bg-[#0D111A] px-3 py-2 text-white">
                  {flights.map((f) => (
                    <option key={f.id} value={f.id}>{f.flightCode} ({f.departureDate})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[#9AA3B2]">Departure Date</label>
                <input type="date" value={assignDate} onChange={(e) => setAssignDate(e.target.value)} className="mt-1 w-full rounded-md border border-white/14 bg-[#0D111A] px-3 py-2 text-white" />
              </div>
            </div>

            <div>
              <p className="text-xs text-[#9AA3B2]">Assign Seats ({assignSeats.length} selected)</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CABIN_SEATS.map((seat) => {
                  const picked = assignSeats.includes(seat.id);
                  return (
                    <button
                      key={seat.id}
                      type="button"
                      onClick={() =>
                        setAssignSeats((prev) =>
                          prev.includes(seat.id) ? prev.filter((s) => s !== seat.id) : [...prev, seat.id].sort()
                        )
                      }
                      className={`rounded border px-2 py-1 font-mono-data text-[11px] cursor-pointer ${
                        picked
                          ? 'border-[#D4A85F] bg-[#D4A85F]/28 text-white'
                          : 'border-white/14 bg-white/[0.03] text-[#9AA3B2]'
                      }`}
                    >
                      {seat.id}
                    </button>
                  );
                })}
              </div>
            </div>

            <textarea
              rows={2}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Optional message included in status notification..."
              className="w-full rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-xs text-white"
            />

            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                disabled={busyBookingAction}
                onClick={handleDeclineBooking}
                className="rounded-md border border-[#F29E80]/50 px-4 py-2 text-xs font-medium text-[#FFD4C4] hover:bg-[#F29E80]/15 cursor-pointer"
              >
                Decline Request
              </button>
              <button
                type="button"
                disabled={busyBookingAction}
                onClick={handleApproveBooking}
                className="rounded-md bg-[#D4A85F] px-4 py-2 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer"
              >
                {busyBookingAction ? 'Committing…' : 'Approve & Lock Seats'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tour Editor Modal */}
      {editingTour && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4">
          <div className="glass-panel w-full max-w-lg rounded-xl p-6 space-y-3 text-xs">
            <h3 className="font-display text-2xl text-[#F5F7FB]">Edit Tour Package</h3>
            <input value={editingTour.name} onChange={(e) => setEditingTour({ ...editingTour, name: e.target.value })} placeholder="Tour Name" className="w-full rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-white" />
            <div className="grid grid-cols-2 gap-3">
              <input value={editingTour.durationLabel} onChange={(e) => setEditingTour({ ...editingTour, durationLabel: e.target.value })} placeholder="Duration" className="rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-white" />
              <input type="number" value={editingTour.basePriceUsd} onChange={(e) => setEditingTour({ ...editingTour, basePriceUsd: Number(e.target.value) })} placeholder="Price USD" className="rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-white" />
            </div>
            <textarea rows={3} value={editingTour.description} onChange={(e) => setEditingTour({ ...editingTour, description: e.target.value })} placeholder="Description" className="w-full rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-white" />
            <input value={editingTour.previewImage} onChange={(e) => setEditingTour({ ...editingTour, previewImage: e.target.value })} placeholder="Preview image path" className="w-full rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-white" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingTour(null)} className="px-3 py-2 text-[#9AA3B2] hover:text-white cursor-pointer">Cancel</button>
              <button type="button" onClick={handleSaveTour} className="rounded-md bg-[#D4A85F] px-4 py-2 font-medium text-[#07090F] cursor-pointer">Save Changes</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
