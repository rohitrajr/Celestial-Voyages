/**
 * Firestore Security Rules Verification Spec (run with @firebase/rules-unit-testing against Emulator)
 * Covers the Dirty Dozen attack payloads documented in security_spec.md.
 */
export const SECURITY_TEST_CASES = [
  { id: 1, name: 'Unverified admin email spoof rejected on /bookings read', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Customer self-promotion to /admins/{uid} rejected', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Customer injecting isAdmin field in /users/{uid} rejected', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Customer reading another customer booking rejected', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Blanket un-scoped list query on /bookings rejected', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Customer creating pre-approved booking rejected', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Forged ownerUid on booking creation rejected', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Shadow update on estimatedTotalUsd rejected', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Non-admin seat reservation write rejected', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Invalid seatId 99Z rejected by ^[1-5][A-D]$ pattern', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Oversized specialRequests (>1200 chars) rejected', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Client-forged createdAt timestamp rejected', expected: 'PERMISSION_DENIED' },
] as const;
