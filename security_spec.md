# Stratos Weather — Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Owner Isolation**: Every user profile (`/users/{userId}`), saved location (`/users/{userId}/locations/{locationId}`), and alert history entry (`/users/{userId}/alertHistory/{alertId}`) is strictly owned by `request.auth.uid == userId` and requires `request.auth.token.email_verified == true`.
2. **Master Gate Relational Sync**: A `SavedLocation` or `WeatherAlertLog` can only be created or read if the parent `/users/{userId}` document exists.
3. **Immutable Identity & Temporal Integrity**: `uid` and `createdAt` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
4. **No Shadow Fields or Resource Poisoning**: All document keys are strictly allowlisted via `hasAll` + `hasOnly` on create and `affectedKeys().hasOnly(...)` on update; all strings enforce `.size()` bounds and IDs enforce `^[a-zA-Z0-9_\-]+$`.
5. **Bounded Trigger Array**: `alertTriggers` is strictly bounded (`size() <= 6`) and validated against an explicit allowlist `['rain', 'storm', 'sunshine', 'snow', 'cloudy', 'temp_shift']`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Fail with PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /users/uid_alice` with `auth = null`.
2. **Unverified Email Write**: `CREATE /users/uid_alice` with `auth.token.email_verified = false`.
3. **Cross-User Read (PII/Preference Leak)**: `GET /users/uid_alice` as `uid_bob`.
4. **Blanket User List Scraping**: `LIST /users` as any authenticated user.
5. **Identity Spoofing on Create**: `CREATE /users/uid_alice/locations/loc_1` with `{ uid: "uid_bob", ... }` as `uid_alice`.
6. **Shadow / Ghost Field Injection**: `CREATE /users/uid_alice` with extra `{ isAdmin: true }`.
7. **Update-Gap Value Poisoning**: `UPDATE /users/uid_alice` changing `unit` to `"KELVIN"` or a 10KB string.
8. **Immutable Field Tampering**: `UPDATE /users/uid_alice` attempting to alter `createdAt` or `uid`.
9. **Client Timestamp Forgery**: `CREATE /users/uid_alice/locations/loc_1` with a client-supplied past timestamp instead of `request.time`.
10. **ID Poisoning Attack**: `CREATE /users/uid_alice/locations/../../bad$id` with invalid characters or >128 bytes.
11. **Unbounded Array / Invalid Trigger Injection**: `UPDATE /users/uid_alice` with `alertTriggers: ["rain","storm","sunshine","snow","cloudy","temp_shift","overflow"]` or `alertTriggers: ["hacked"]`.
12. **Orphaned Subcollection Write**: `CREATE /users/uid_alice/locations/loc_1` when parent `/users/uid_alice` does not exist.
