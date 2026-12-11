/**
 * Dirty Dozen Security Test Specification for firestore.rules
 *
 * Run against the Firebase Local Emulator Suite with:
 *   npm install -D @firebase/rules-unit-testing vitest
 *   firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
 */

export interface AdversarialCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read of user profile',
    operation: 'get',
    path: 'users/uid_alice',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email profile create',
    operation: 'create',
    path: 'users/uid_alice',
    auth: { uid: 'uid_alice', email_verified: false },
    payload: { uid: 'uid_alice', displayName: 'Alice', unit: 'C', alertsEnabled: true, alertIntervalHours: 6, alertTriggers: ['rain'], lastNotifiedCondition: '', lastNotifiedAt: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-user read (Bob reading Alice)',
    operation: 'get',
    path: 'users/uid_alice',
    auth: { uid: 'uid_bob', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Blanket list of /users collection',
    operation: 'list',
    path: 'users',
    auth: { uid: 'uid_alice', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity spoofing in SavedLocation',
    operation: 'create',
    path: 'users/uid_alice/locations/loc_1',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: { uid: 'uid_bob', name: 'Tokyo', region: 'Kanto', country: 'Japan', lat: 35.67, lon: 139.65, isPrimary: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow/ghost field injection (isAdmin)',
    operation: 'create',
    path: 'users/uid_alice',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: { uid: 'uid_alice', displayName: 'Alice', unit: 'C', alertsEnabled: true, alertIntervalHours: 6, alertTriggers: ['rain'], lastNotifiedCondition: '', lastNotifiedAt: 0, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Update-gap value poisoning on unit field',
    operation: 'update',
    path: 'users/uid_alice',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: { unit: 'KELVIN' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable createdAt tampering on update',
    operation: 'update',
    path: 'users/uid_alice',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-forged timestamp on location create',
    operation: 'create',
    path: 'users/uid_alice/locations/loc_2',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: { uid: 'uid_alice', name: 'London', region: '', country: 'UK', lat: 51.5, lon: -0.12, isPrimary: false, createdAt: 1700000000000, updatedAt: 1700000000000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'ID poisoning with invalid characters',
    operation: 'create',
    path: 'users/uid_alice/locations/bad$id!with.chars',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: { uid: 'uid_alice', name: 'Paris', region: '', country: 'France', lat: 48.85, lon: 2.35, isPrimary: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Invalid trigger value outside allowlist',
    operation: 'update',
    path: 'users/uid_alice',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: { alertTriggers: ['rain', 'arbitrary_injection'] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Orphaned subcollection create without parent user doc',
    operation: 'create',
    path: 'users/uid_orphan/locations/loc_1',
    auth: { uid: 'uid_orphan', email_verified: true },
    payload: { uid: 'uid_orphan', name: 'Seoul', region: '', country: 'KR', lat: 37.56, lon: 126.97, isPrimary: true },
    expected: 'PERMISSION_DENIED',
  },
];
