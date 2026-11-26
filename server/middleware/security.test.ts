import test from 'node:test';
import assert from 'node:assert/strict';
import { SlidingWindowRateLimiter } from './security.ts';

test('SlidingWindowRateLimiter allows requests up to maxRequests and blocks excess', () => {
  const limiter = new SlidingWindowRateLimiter({ windowMs: 10_000, maxRequests: 2 });
  try {
    const t0 = 1_000_000;
    assert.equal(limiter.check('10.0.0.1', t0).allowed, true);
    assert.equal(limiter.check('10.0.0.1', t0 + 100).allowed, true);

    const third = limiter.check('10.0.0.1', t0 + 200);
    assert.equal(third.allowed, false);
    assert.equal(third.remaining, 0);
    assert.ok(third.retryAfterSeconds >= 9);

    // After sliding window passes, requests are permitted again
    const afterWindow = limiter.check('10.0.0.1', t0 + 10_500);
    assert.equal(afterWindow.allowed, true);
  } finally {
    limiter.dispose();
  }
});

test('SlidingWindowRateLimiter bounds memory by evicting stale and excess buckets', () => {
  const limiter = new SlidingWindowRateLimiter({
    windowMs: 1_000,
    maxRequests: 5,
    maxTrackedClients: 100,
  });
  try {
    const t0 = 50_000;
    for (let i = 0; i < 120; i += 1) {
      limiter.check(`192.168.1.${i}`, t0);
    }
    assert.ok(limiter.trackedClientsCount <= 100);

    limiter.prune(t0 + 2_000);
    assert.equal(limiter.trackedClientsCount, 0);
  } finally {
    limiter.dispose();
  }
});
