/**
 * Phase 0 Security TDD Specification Tests for Firestore Rules
 * Verifies Dirty Dozen adversarial payloads against the TradeJournalEntry & DailySessionQuota invariants.
 */

export interface RulesTestCase {
  id: number;
  name: string;
  path: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expected: 'PERMISSION_DENIED';
  reason: string;
}

export const DIRTY_DOZEN_RULES_TESTS: RulesTestCase[] = [
  { id: 1, name: 'Unauthenticated Trade Create', path: '/users/u1/trades/t1', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'request.auth == null' },
  { id: 2, name: 'Unverified Email Create', path: '/users/u1/trades/t1', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'email_verified != true' },
  { id: 3, name: 'Cross-User Path Write', path: '/users/u2/trades/t1', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'userId != request.auth.uid' },
  { id: 4, name: 'Payload UID Mismatch', path: '/users/u1/trades/t1', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'incoming().userId != userId' },
  { id: 5, name: 'Shadow Field Injection', path: '/users/u1/trades/t1', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'Blocked by keys().hasOnly()' },
  { id: 6, name: 'Client Timestamp Forgery', path: '/users/u1/trades/t1', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'createdAt != request.time' },
  { id: 7, name: 'Invalid Direction Enum', path: '/users/u1/trades/t1', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'direction not in [BUY, SELL]' },
  { id: 8, name: 'Oversized String Poisoning', path: '/users/u1/trades/t1', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'closeReason.size() > 64' },
  { id: 9, name: 'Path ID Poisoning', path: '/users/u1/trades/bad$id', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'isValidId(tradeId) fails regex' },
  { id: 10, name: 'Immutable Trade Mutation', path: '/users/u1/trades/t1', operation: 'update', expected: 'PERMISSION_DENIED', reason: 'allow update: if false' },
  { id: 11, name: 'Out-of-Bounds Daily Quota', path: '/users/u1/dailyQuotas/2026-11-22', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'approvedCount > 50 or negative' },
  { id: 12, name: 'Cross-User List Read', path: '/users/u1/trades', operation: 'list', expected: 'PERMISSION_DENIED', reason: 'resource.data.userId != request.auth.uid' },
];
