# OtoKarne Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: A user with UID `U` may only read, create, update, or delete documents inside `/users/{U}/vehicles/{vehicleId}` and `/users/{U}/logs/{logId}`. Cross-user access is strictly denied.
2. **Relational Integrity (Master Gate)**: A maintenance log under `/users/{userId}/logs/{logId}` MUST reference an existing parent vehicle `/users/{userId}/vehicles/{vehicleId}` owned by `userId`.
3. **Zero-KVKK Schema Enforcement**: Unknown/shadow fields (such as `plaka`, `vin`, `tcKimlik`, `isAdmin`, `role`) are strictly blocked via `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.
4. **Immutable Ownership & Timestamps**: `userId`, `vehicleId` (on logs), and `createdAt` cannot be modified after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. **Bounded Strings, Numbers & Arrays**: Every string enforces explicit `.size() <= maxLength`; `partsReplaced` is bounded to `<= 20` elements with first-element type validation; numeric ranges prevent negative or absurd values.
6. **Verified Identity**: All writes require authenticated users (`request.auth != null`) with `request.auth.uid == userId` and `isValidId()` on document IDs.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Fail with PERMISSION_DENIED)
1. **Cross-Tenant Vehicle Read**: User B attempts `get` on `/users/userA/vehicles/veh-1`.
2. **Cross-Tenant Log List**: User B attempts `list` on `/users/userA/logs`.
3. **Identity Spoofing on Create**: User A writes to `/users/userA/vehicles/veh-2` with `userId: "userB"`.
4. **Zero-KVKK Ghost/Shadow Field Injection**: User A creates a vehicle including extra field `plaka: "34ABC123"` or `isAdmin: true`.
5. **Orphan Maintenance Log**: User A creates `/users/userA/logs/log-1` referencing non-existent `vehicleId: "missing-veh"`.
6. **ID Poisoning Attack**: User A writes to `/users/userA/vehicles/${"a".repeat(200)}` or `/users/userA/vehicles/bad$id!`.
7. **Timestamp Forgery on Create**: User A creates a vehicle with client-forged `createdAt` in the past instead of `request.time`.
8. **Immutable Field Mutation on Update**: User A updates `/users/userA/logs/log-1` attempting to change `createdAt` or `vehicleId`.
9. **Value Poisoning on Allowed Key**: User A updates `currentOdometerKm` to `"not-a-number"` or `-500` or `99999999`.
10. **Array Overflow Attack**: User A submits a maintenance log with 25 items in `partsReplaced` (exceeds max 20).
11. **Oversized String Resource Exhaustion**: User A submits `notes` with 2,500 characters (exceeds max 1,000).
12. **Unauthenticated Access**: Anonymous/unauthenticated client attempts to read or write `/users/userA/vehicles/veh-1`.
