# Security Specification — Persistent Trade Journal & Session Analytics

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}/trades/{tradeId}` and `/users/{userId}/dailyQuotas/{dateKey}` belongs strictly to `userId == request.auth.uid` with `request.auth.token.email_verified == true`.
2. **Immutable Trade Audit Log**: Once a closed trade is persisted to `/users/{userId}/trades/{tradeId}`, it cannot be altered (`allow update: if false;`). Users may delete their own trade entries or create new ones.
3. **Strict Schema Enforcement**: No shadow/ghost fields allowed (`hasAll` + `hasOnly`), bounded string lengths, numeric ranges, enum allowlists, and `request.time` server timestamps.
4. **Secure List Queries**: `allow list` verifies `resource.data.userId == request.auth.uid` without `get()` calls.
5. **Path ID Hardening**: Single-document operations validate `isValidId(userId)`, `isValidId(tradeId)`, and `dateKey.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}$')`.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Creating `/users/u1/trades/t1` with `auth == null`.
2. **Unverified Email Write**: Creating trade with `auth.uid == 'u1'` and `email_verified == false`.
3. **Cross-User Spoofed Owner**: `auth.uid == 'u1'` creating `/users/u2/trades/t1`.
4. **Payload UID Mismatch**: `auth.uid == 'u1'` creating `/users/u1/trades/t1` with `data.userId = 'u2'`.
5. **Shadow Field Injection**: Valid trade payload plus `isAdmin: true` or `verified: true`.
6. **Client Timestamp Forgery**: `createdAt` set to client date instead of `request.time`.
7. **Invalid Direction Enum**: `direction: 'LONG'` instead of `'BUY' | 'SELL'`.
8. **Oversized String Poisoning**: `closeReason` > 64 chars or `setupId` > 128 chars.
9. **Path ID Poisoning**: `tradeId` containing `../` or exceeding 128 chars.
10. **Immutable Trade Mutation**: Attempting `update` on an existing `/users/u1/trades/t1`.
11. **Out-of-Bounds Daily Quota**: Setting `approvedCount: 999` or negative `lots: -1`.
12. **Cross-User Read/List**: `auth.uid == 'u2'` attempting `get` or `list` on `/users/u1/trades`.
