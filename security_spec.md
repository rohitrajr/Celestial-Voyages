# Security Specification — Celestial Voyages Firebase Backend

## 1. Data Invariants
1. **Single Authorized Admin**: Only a verified Google account matching `rr9831204@gmail.com` (`request.auth.token.email_verified == true`) or an existing `/admins/{uid}` document holds administrator privileges.
2. **Customer/Admin Separation**: Customer profiles (`/users/{uid}`) contain no `role`, `isAdmin`, or privilege flags. Self-assignment to `/admins/{uid}` is forbidden.
3. **Booking Ownership**: Every booking document must store `ownerUid == request.auth.uid` on creation. Customers may only read/list documents where `resource.data.ownerUid == request.auth.uid`.
4. **Booking State Integrity**: Customers can only create bookings with `status == 'pending'`, `assignedSeats.size() == 0`, and `adminNote == ''`. Only the administrator can transition bookings to `approved`, `declined`, or `cancelled`, assign seats, or edit departure schedules.
5. **Atomic Seat Allocation**: Seat documents under `/flights/{flightId}/seats/{seatId}` (`^[1-5][A-D]$`) are allocated inside Firestore `runTransaction()` exclusively by the administrator, keeping `bookedSeatsCount` within `0..20`.
6. **PII Isolation**: Customer names, emails, and booking messages live strictly inside `/bookings/{bookingId}` and `/users/{uid}`, restricted to document owner and admin. Public seat maps expose seat availability only if admin chooses; rules restrict `passengerName` reads to admin.
7. **Strict Timestamps & Keys**: `createdAt` and `updatedAt` are enforced against `request.time`. All creates enforce `hasAll` + `hasOnly` to block shadow fields.

## 2. The "Dirty Dozen" Attack Payloads (All Must Yield `PERMISSION_DENIED`)
1. **Unverified Admin Email Spoof**: User with `email: "rr9831204@gmail.com"` and `email_verified: false` reading `/bookings`.
2. **Customer Self-Promotion**: Customer writing `/admins/{ownUid}` with `{ role: "admin" }`.
3. **Profile Role Injection**: Customer updating `/users/{ownUid}` with shadow field `{ isAdmin: true }`.
4. **Cross-Customer Booking Read**: Customer A calling `getDoc('/bookings/bookingOfB')`.
5. **Blanket List Scraping**: Customer A calling `getDocs(collection(db, 'bookings'))` without `where('ownerUid', '==', uid)`.
6. **Booking Auto-Approval**: Customer creating `/bookings/b1` with `status: "approved"`.
7. **Forged Owner UID**: Customer A creating `/bookings/b2` with `ownerUid: "victimUid"`.
8. **Shadow Field Update**: Customer updating own booking with `{ estimatedTotalUsd: 0 }`.
9. **Seat Hijacking**: Non-admin writing `/flights/f1/seats/1A` with `{ status: "reserved" }`.
10. **Invalid Seat ID Poisoning**: Admin/user creating `/flights/f1/seats/99Z` (fails `^[1-5][A-D]$`).
11. **Oversized String Poisoning**: Creating booking with `specialRequests` exceeding 1,200 characters.
12. **Client Timestamp Tampering**: Creating booking with `createdAt: "1999-01-01T00:00:00Z"` instead of `serverTimestamp()`.
