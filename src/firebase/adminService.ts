import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AUTHORIZED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './client';
import {
  TOUR_ROUTES,
  type TourRouteId,
  type TravelPackageId,
} from '../data/spaceplaneTours';

export type BookingStatus = 'pending' | 'approved' | 'declined' | 'cancelled';
export type FlightStatus = 'scheduled' | 'boarding' | 'departed' | 'arrived' | 'cancelled';
export type SeatStatus = 'available' | 'reserved' | 'blocked';

export interface FirestoreBookingDoc {
  id: string;
  ownerUid: string;
  customerName: string;
  customerEmail: string;
  departureDate: string;
  passengers: number;
  routeId: TourRouteId;
  routeName: string;
  packageId: TravelPackageId;
  packageName: string;
  requestedSeats: string[];
  assignedSeats: string[];
  flightId?: string;
  specialRequests: string;
  estimatedTotalUsd: number;
  status: BookingStatus;
  adminNote: string;
  emailStatus: 'pending' | 'accepted' | 'not_configured' | 'failed';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface FirestoreFlightDoc {
  id: string;
  flightCode: string;
  spaceplaneName: string;
  routeId: TourRouteId;
  routeName: string;
  departureDate: string;
  departureWindow: string;
  status: FlightStatus;
  totalSeats: number;
  bookedSeatsCount: number;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface FirestoreSeatDoc {
  seatId: string;
  status: SeatStatus;
  bookingId: string;
  passengerName: string;
  updatedAt?: Timestamp | string;
}

export interface FirestoreTourDoc {
  id: string;
  name: string;
  packageLabel: string;
  tagline: string;
  description: string;
  durationLabel: string;
  basePriceUsd: number;
  stopLabels: string[];
  previewImage: string;
  active: boolean;
  updatedAt?: Timestamp | string;
}

export interface FirestoreNotificationDoc {
  id: string;
  bookingId: string;
  recipient: string;
  kind: 'admin_new_booking' | 'customer_approved' | 'customer_declined' | 'flight_update';
  deliveryStatus: 'accepted' | 'not_configured' | 'failed';
  summary: string;
  createdAt?: Timestamp | string;
}

export interface FirestoreSettingsDoc {
  adminEmail: string;
  emailProviderLabel: string;
  autoNotifyAdmin: boolean;
  autoNotifyCustomerOnStatus: boolean;
  maintenanceBanner: string;
  updatedAt?: Timestamp | string;
}

export function isAuthorizedAdminUser(user: User | null): boolean {
  if (!user) return false;
  return Boolean(
    user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === AUTHORIZED_ADMIN_EMAIL.toLowerCase()
  );
}

export async function verifyAdminTokenOnBackend(user: User): Promise<{ ok: boolean; error?: string }> {
  try {
    const token = await user.getIdToken(true);
    const resp = await fetch('/api/admin/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data?.authorized) {
      return { ok: false, error: data?.error || 'Backend rejected administrator authorization.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not reach backend authorization verification endpoint.' };
  }
}

export async function signInAdminWithGoogle(): Promise<{
  user: User | null;
  status: 'authorized' | 'denied' | 'unconfigured' | 'cancelled' | 'error';
  message: string;
}> {
  if (!auth) {
    return {
      user: null,
      status: 'unconfigured',
      message: 'Firebase Authentication is not configured yet on this preview environment.',
    };
  }
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    if (!isAuthorizedAdminUser(cred.user)) {
      await signOut(auth);
      return {
        user: null,
        status: 'denied',
        message: `Access denied. Only the verified administrator account (${AUTHORIZED_ADMIN_EMAIL}) is authorized.`,
      };
    }

    const backendCheck = await verifyAdminTokenOnBackend(cred.user);
    if (!backendCheck.ok) {
      await signOut(auth);
      return {
        user: null,
        status: 'denied',
        message: backendCheck.error || 'Access denied by server verification.',
      };
    }

    return {
      user: cred.user,
      status: 'authorized',
      message: 'Administrator session verified.',
    };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { user: null, status: 'cancelled', message: 'Sign-in popup closed before completion.' };
    }
    return {
      user: null,
      status: 'error',
      message: err instanceof Error ? err.message : 'Google Sign-In failed.',
    };
  }
}

export async function signOutAdmin() {
  if (auth) await signOut(auth);
}

export async function loadAdminSnapshot(): Promise<{
  bookings: FirestoreBookingDoc[];
  flights: FirestoreFlightDoc[];
  tours: FirestoreTourDoc[];
  notifications: FirestoreNotificationDoc[];
  settings: FirestoreSettingsDoc | null;
}> {
  if (!db) throw new Error('Firestore is not configured.');

  try {
    const [bSnap, fSnap, tSnap, nSnap, sSnap] = await Promise.all([
      getDocs(query(collection(db, 'bookings'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'flights'), orderBy('departureDate', 'asc'), limit(40))),
      getDocs(query(collection(db, 'tours'), limit(30))),
      getDocs(query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(60))),
      getDocs(query(collection(db, 'settings'), limit(5))),
    ]);

    return {
      bookings: bSnap.docs.map((d) => d.data() as FirestoreBookingDoc),
      flights: fSnap.docs.map((d) => d.data() as FirestoreFlightDoc),
      tours: tSnap.docs.map((d) => d.data() as FirestoreTourDoc),
      notifications: nSnap.docs.map((d) => d.data() as FirestoreNotificationDoc),
      settings: sSnap.docs[0]?.data() as FirestoreSettingsDoc | null ?? null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bookings');
  }
}

export async function loadFlightSeats(flightId: string): Promise<FirestoreSeatDoc[]> {
  if (!db) return [];
  const path = `flights/${flightId}/seats`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(25)));
    return snap.docs.map((d) => d.data() as FirestoreSeatDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

const VALID_SEAT_RE = /^[1-5][A-D]$/;

/**
 * Atomically approves a booking and reserves requested seats inside a single Firestore transaction.
 * Prevents double-booking across concurrent admins.
 */
export async function approveBookingAndAssignSeatsAtomic(params: {
  bookingId: string;
  flightId: string;
  seats: string[];
  departureDate: string;
  adminNote: string;
  passengerName: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore is not configured.');
  const cleanSeats = Array.from(new Set(params.seats.filter((s) => VALID_SEAT_RE.test(s)))).slice(0, 20);
  if (cleanSeats.length === 0) {
    throw new Error('Select at least one valid seat (1A–5D) to assign before approving.');
  }

  const firestore = db;
  const bookingRef = doc(firestore, 'bookings', params.bookingId);
  const flightRef = doc(firestore, 'flights', params.flightId);

  try {
    await runTransaction(firestore, async (tx) => {
      const [bookingSnap, flightSnap] = await Promise.all([tx.get(bookingRef), tx.get(flightRef)]);
      if (!bookingSnap.exists()) throw new Error('Booking document not found.');
      if (!flightSnap.exists()) throw new Error('Selected flight schedule not found.');

      const prevBooking = bookingSnap.data() as FirestoreBookingDoc;
      const prevSeats = Array.isArray(prevBooking.assignedSeats) ? prevBooking.assignedSeats : [];

      // Read all target seats inside the transaction before writing
      const targetRefs = cleanSeats.map((seatId) => ({
        seatId,
        ref: doc(firestore, 'flights', params.flightId, 'seats', seatId),
      }));
      const seatSnaps = await Promise.all(targetRefs.map((t) => tx.get(t.ref)));

      let newlyReserved = 0;
      seatSnaps.forEach((snap, idx) => {
        const seatId = targetRefs[idx].seatId;
        if (snap.exists()) {
          const cur = snap.data() as FirestoreSeatDoc;
          if (cur.status !== 'available' && cur.bookingId !== params.bookingId) {
            throw new Error(`Seat ${seatId} is already ${cur.status} for another booking.`);
          }
          if (cur.bookingId !== params.bookingId) newlyReserved++;
        } else {
          newlyReserved++;
        }
      });

      // Release previously assigned seats that were dropped
      const droppedSeats = prevSeats.filter((s) => VALID_SEAT_RE.test(s) && !cleanSeats.includes(s));
      for (const dropped of droppedSeats) {
        tx.set(doc(firestore, 'flights', params.flightId, 'seats', dropped), {
          seatId: dropped,
          status: 'available',
          bookingId: '',
          passengerName: '',
          updatedAt: serverTimestamp(),
        });
      }

      // Reserve assigned seats
      for (const t of targetRefs) {
        tx.set(t.ref, {
          seatId: t.seatId,
          status: 'reserved',
          bookingId: params.bookingId,
          passengerName: params.passengerName.slice(0, 120),
          updatedAt: serverTimestamp(),
        });
      }

      const flightData = flightSnap.data() as FirestoreFlightDoc;
      const nextBookedCount = Math.max(
        0,
        Math.min(20, (flightData.bookedSeatsCount || 0) + newlyReserved - droppedSeats.length)
      );

      tx.update(flightRef, {
        bookedSeatsCount: nextBookedCount,
        updatedAt: serverTimestamp(),
      });

      tx.update(bookingRef, {
        status: 'approved',
        flightId: params.flightId,
        assignedSeats: cleanSeats,
        departureDate: params.departureDate.slice(0, 32),
        adminNote: params.adminNote.slice(0, 800),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Seat ') || err.message.includes('not found'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${params.bookingId}`);
  }
}

export async function declineBookingAtomic(params: {
  bookingId: string;
  adminNote: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore is not configured.');
  const firestore = db;
  const bookingRef = doc(firestore, 'bookings', params.bookingId);

  try {
    await runTransaction(firestore, async (tx) => {
      const bSnap = await tx.get(bookingRef);
      if (!bSnap.exists()) throw new Error('Booking document not found.');
      const bData = bSnap.data() as FirestoreBookingDoc;
      const prevFlightId = bData.flightId;
      const prevSeats = Array.isArray(bData.assignedSeats) ? bData.assignedSeats.filter((s) => VALID_SEAT_RE.test(s)) : [];

      if (prevFlightId && prevSeats.length > 0) {
        const flightRef = doc(firestore, 'flights', prevFlightId);
        const fSnap = await tx.get(flightRef);
        for (const s of prevSeats) {
          tx.set(doc(firestore, 'flights', prevFlightId, 'seats', s), {
            seatId: s,
            status: 'available',
            bookingId: '',
            passengerName: '',
            updatedAt: serverTimestamp(),
          });
        }
        if (fSnap.exists()) {
          const curCount = (fSnap.data() as FirestoreFlightDoc).bookedSeatsCount || 0;
          tx.update(flightRef, {
            bookedSeatsCount: Math.max(0, curCount - prevSeats.length),
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(bookingRef, {
        status: 'declined',
        assignedSeats: [],
        adminNote: params.adminNote.slice(0, 800),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${params.bookingId}`);
  }
}

export async function upsertFlightSchedule(flight: Omit<FirestoreFlightDoc, 'createdAt' | 'updatedAt'>) {
  if (!db) throw new Error('Firestore is not configured.');
  const path = `flights/${flight.id}`;
  try {
    await setDoc(doc(db, 'flights', flight.id), {
      ...flight,
      totalSeats: 20,
      bookedSeatsCount: Math.max(0, Math.min(20, flight.bookedSeatsCount)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateSeatBlockStatus(flightId: string, seatId: string, status: SeatStatus) {
  if (!db || !VALID_SEAT_RE.test(seatId)) return;
  const path = `flights/${flightId}/seats/${seatId}`;
  try {
    await setDoc(doc(db, 'flights', flightId, 'seats', seatId), {
      seatId,
      status,
      bookingId: '',
      passengerName: status === 'blocked' ? 'Crew Hold' : '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertTourPackage(tour: Omit<FirestoreTourDoc, 'updatedAt'>) {
  if (!db) throw new Error('Firestore is not configured.');
  const path = `tours/${tour.id}`;
  try {
    await setDoc(doc(db, 'tours', tour.id), {
      ...tour,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveAdminSettings(settings: Omit<FirestoreSettingsDoc, 'updatedAt'>) {
  if (!db) throw new Error('Firestore is not configured.');
  try {
    await setDoc(doc(db, 'settings', 'general'), {
      ...settings,
      adminEmail: AUTHORIZED_ADMIN_EMAIL,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/general');
  }
}

export async function logNotification(entry: Omit<FirestoreNotificationDoc, 'createdAt'>) {
  if (!db) return;
  try {
    await setDoc(doc(db, 'notifications', entry.id), {
      ...entry,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${entry.id}`);
  }
}

export async function sendBookingStatusEmailViaBackend(params: {
  bookingId: string;
  customerEmail: string;
  customerName: string;
  status: 'approved' | 'declined' | 'flight_update';
  routeName: string;
  departureDate: string;
  assignedSeats: string[];
  adminNote: string;
}): Promise<{ delivered: boolean; status: 'accepted' | 'not_configured' | 'failed'; message: string }> {
  const user = auth?.currentUser;
  if (!user) {
    return { delivered: false, status: 'failed', message: 'Not authenticated as administrator.' };
  }
  try {
    const token = await user.getIdToken();
    const resp = await fetch('/api/admin/notify-booking-status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data) {
      return {
        delivered: false,
        status: 'failed',
        message: data?.error || 'Status notification endpoint failed.',
      };
    }
    const status = data.delivered
      ? 'accepted'
      : data.reason === 'email_service_not_configured'
        ? 'not_configured'
        : 'failed';
    return {
      delivered: Boolean(data.delivered),
      status,
      message: data.message || (data.delivered ? 'Email notification accepted.' : 'Email provider not configured.'),
    };
  } catch {
    return { delivered: false, status: 'failed', message: 'Could not reach notification server.' };
  }
}

export async function updateBookingEmailStatus(
  bookingId: string,
  emailStatus: 'pending' | 'accepted' | 'not_configured' | 'failed'
) {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      emailStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

export async function seedInitialCatalogOnce() {
  if (!db) throw new Error('Firestore is not configured.');
  // Seed default 4 tour routes + 2 sample upcoming flights (6 docs total, explicit admin click only)
  for (const r of TOUR_ROUTES) {
    await upsertTourPackage({
      id: r.id,
      name: r.name,
      packageLabel: 'Route Catalog',
      tagline: r.tagline,
      description: r.description,
      durationLabel: r.durationLabel,
      basePriceUsd: r.basePricePerGuest,
      stopLabels: r.stopLabels,
      previewImage: `/assets/orbital/${r.stops[0] ?? 'moon'}.png`,
      active: true,
    });
  }

  await upsertFlightSchedule({
    id: 'cv-a350-001',
    flightCode: 'CV-350',
    spaceplaneName: 'Celestial A350-S Horizon',
    routeId: 'grand-solar',
    routeName: 'Grand Solar Expedition',
    departureDate: '2027-06-15',
    departureWindow: '08:00 UTC · Lunar Pad 01',
    status: 'scheduled',
    totalSeats: 20,
    bookedSeatsCount: 0,
  });
  await upsertFlightSchedule({
    id: 'cv-a350-002',
    flightCode: 'CV-352',
    spaceplaneName: 'Celestial A350-S Aurora',
    routeId: 'lunar-discovery',
    routeName: 'Lunar Discovery',
    departureDate: '2027-07-04',
    departureWindow: '14:30 UTC · Lunar Pad 01',
    status: 'scheduled',
    totalSeats: 20,
    bookedSeatsCount: 0,
  });
}

export async function loadCustomerOwnBookings(uid: string): Promise<FirestoreBookingDoc[]> {
  if (!db || !uid) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'bookings'), where('ownerUid', '==', uid), limit(50))
    );
    return snap.docs.map((d) => d.data() as FirestoreBookingDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bookings');
  }
}
