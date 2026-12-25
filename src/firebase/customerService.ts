import {
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  MAX_SPACEPLANE_SEATS,
  calculateEstimatedTotal,
  getTourRoute,
  getTravelPackage,
  type TourRouteId,
  type TravelPackageId,
} from '../data/spaceplaneTours';
import {
  OperationType,
  auth,
  db,
  firebaseDatabaseId,
  firebaseProjectId,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
} from './client';

export type CustomerBookingStatus = 'pending' | 'approved' | 'declined' | 'cancelled';
export type BookingEmailStatus = 'pending' | 'accepted' | 'not_configured' | 'failed';

export interface CustomerBookingRecord {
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
  status: CustomerBookingStatus;
  adminNote: string;
  emailStatus: BookingEmailStatus;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CreateReservationInput {
  customerName: string;
  departureDate: string;
  passengers: number;
  routeId: TourRouteId;
  packageId: TravelPackageId;
  requestedSeats: string[];
  specialRequests: string;
}

const VALID_SEAT_RE = /^[1-5][A-D]$/;

function toIsoString(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function generateBookingId(): string {
  const randomPart = Math.random().toString(36).slice(2, 7).toUpperCase();
  const stamp = Date.now().toString(36).toUpperCase();
  return `CVR-${stamp}-${randomPart}`;
}

export async function signInCustomerWithGoogle(): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error(
      'Firebase client configuration is missing. Add VITE_FIREBASE_* variables to connect live Google Sign-In.'
    );
  }
  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  if (!user.email || !user.emailVerified) {
    await signOut(auth).catch(() => undefined);
    throw new Error('Please sign in with a verified Google email address to reserve seats.');
  }
  await syncCustomerProfile(user).catch((err) => {
    console.warn('Non-blocking customer profile sync failed:', err instanceof Error ? err.message : err);
  });
  return user;
}

export async function signOutCustomer(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export async function syncCustomerProfile(user: User): Promise<void> {
  if (!db || !user.email) return;
  const userRef = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email.split('@')[0] || 'Traveler')
    .trim()
    .slice(0, 120);

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: user.email.slice(0, 200),
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingName = String(snap.data()?.displayName ?? '');
      if (existingName !== displayName) {
        await updateDoc(userRef, {
          displayName,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function createCustomerReservation(
  user: User,
  input: CreateReservationInput
): Promise<CustomerBookingRecord> {
  if (!isFirebaseConfigured || !db) {
    throw new Error(
      'Cloud Firestore is not configured yet. Add VITE_FIREBASE_* variables to enable real seat reservations.'
    );
  }
  if (!user.email || !user.emailVerified) {
    throw new Error('A verified Google account is required to create a seat reservation.');
  }

  const customerName = input.customerName.trim().slice(0, 120);
  if (customerName.length < 2) {
    throw new Error('Please enter your full name (at least 2 characters).');
  }

  const departureDate = input.departureDate.trim().slice(0, 32);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
    throw new Error('Please choose a valid departure date (YYYY-MM-DD).');
  }

  const passengers = Math.max(1, Math.min(MAX_SPACEPLANE_SEATS, Math.round(input.passengers || 1)));
  const requestedSeats = Array.from(
    new Set(
      input.requestedSeats
        .map((s) => s.trim().toUpperCase())
        .filter((s) => VALID_SEAT_RE.test(s))
    )
  ).slice(0, passengers);

  const route = getTourRoute(input.routeId);
  const pkg = getTravelPackage(input.packageId);
  const specialRequests = input.specialRequests.trim().slice(0, 1200);
  const estimatedTotalUsd = calculateEstimatedTotal(route.id, pkg.id, passengers);
  const bookingId = generateBookingId();

  const bookingRef = doc(db, 'bookings', bookingId);
  const nowIso = new Date().toISOString();

  // Exact schema matching firestore.rules isValidBooking + create invariants
  const payload = {
    id: bookingId,
    ownerUid: user.uid,
    customerName,
    customerEmail: user.email.slice(0, 200),
    departureDate,
    passengers,
    routeId: route.id,
    routeName: route.name.slice(0, 80),
    packageId: pkg.id,
    packageName: pkg.name.slice(0, 40),
    requestedSeats,
    assignedSeats: [] as string[],
    specialRequests,
    estimatedTotalUsd,
    status: 'pending' as const,
    adminNote: '',
    emailStatus: 'pending' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(bookingRef, payload);
    const verifiedSnap = await getDocFromServer(bookingRef);
    if (!verifiedSnap.exists()) {
      throw new Error(
        `Write was not found on server at bookings/${bookingId} (project: ${firebaseProjectId}, db: ${firebaseDatabaseId}).`
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `bookings/${bookingId}`);
  }

  return {
    id: bookingId,
    ownerUid: user.uid,
    customerName,
    customerEmail: payload.customerEmail,
    departureDate,
    passengers,
    routeId: route.id,
    routeName: payload.routeName,
    packageId: pkg.id,
    packageName: payload.packageName,
    requestedSeats,
    assignedSeats: [],
    specialRequests,
    estimatedTotalUsd,
    status: 'pending',
    adminNote: '',
    emailStatus: 'pending',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

export async function loadCustomerBookings(uid: string): Promise<CustomerBookingRecord[]> {
  if (!isFirebaseConfigured || !db || !uid) return [];
  try {
    const q = query(collection(db, 'bookings'), where('ownerUid', '==', uid));
    const snap = await getDocs(q);
    const items: CustomerBookingRecord[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id ?? d.id),
        ownerUid: String(data.ownerUid ?? uid),
        customerName: String(data.customerName ?? ''),
        customerEmail: String(data.customerEmail ?? ''),
        departureDate: String(data.departureDate ?? ''),
        passengers: Number(data.passengers ?? 1),
        routeId: (String(data.routeId ?? 'lunar-discovery') as TourRouteId),
        routeName: String(data.routeName ?? 'Solar Tour'),
        packageId: (String(data.packageId ?? 'explorer') as TravelPackageId),
        packageName: String(data.packageName ?? 'Explorer'),
        requestedSeats: Array.isArray(data.requestedSeats) ? data.requestedSeats.map(String) : [],
        assignedSeats: Array.isArray(data.assignedSeats) ? data.assignedSeats.map(String) : [],
        flightId: data.flightId ? String(data.flightId) : undefined,
        specialRequests: String(data.specialRequests ?? ''),
        estimatedTotalUsd: Number(data.estimatedTotalUsd ?? 0),
        status: (String(data.status ?? 'pending') as CustomerBookingStatus),
        adminNote: String(data.adminNote ?? ''),
        emailStatus: (String(data.emailStatus ?? 'pending') as BookingEmailStatus),
        createdAtIso: toIsoString(data.createdAt),
        updatedAtIso: toIsoString(data.updatedAt),
      };
    });
    items.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bookings');
  }
}

export async function cancelOwnPendingBooking(bookingId: string): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Cloud Firestore is not configured yet.');
  }
  const ref = doc(db, 'bookings', bookingId);
  try {
    await updateDoc(ref, {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

export async function notifyServerNewReservation(
  user: User,
  booking: CustomerBookingRecord
): Promise<{ delivered: boolean; reason?: string; message: string }> {
  try {
    const idToken = await user.getIdToken();
    const resp = await fetch('/api/bookings/notify-created', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        bookingId: booking.id,
        customerName: booking.customerName,
        departureDate: booking.departureDate,
        passengers: booking.passengers,
        routeId: booking.routeId,
        packageId: booking.packageId,
        requestedSeats: booking.requestedSeats,
        specialRequests: booking.specialRequests,
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      delivered?: boolean;
      reason?: string;
      message?: string;
      error?: string;
    };
    if (!resp.ok) {
      return {
        delivered: false,
        reason: data.reason || 'server_error',
        message: data.message || data.error || 'Reservation saved, but email notification could not be dispatched.',
      };
    }
    return {
      delivered: Boolean(data.delivered),
      reason: data.reason,
      message: data.message || (data.delivered ? 'Admin notification email accepted.' : 'Notification skipped.'),
    };
  } catch {
    return {
      delivered: false,
      reason: 'network_error',
      message: 'Reservation saved in Firestore, but notification server could not be reached.',
    };
  }
}
