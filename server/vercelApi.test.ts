import test from 'node:test';
import assert from 'node:assert/strict';
import { GET as healthGet } from '../api/health.ts';
import { createParseMechanicNoteHandlers } from '../api/parse-mechanic-note.ts';
import { SlidingWindowRateLimiter } from './middleware/security.ts';
import {
  ParserServiceError,
  type IMechanicNoteParser,
} from './services/mechanicNoteParser.ts';

test('Vercel /api/health returns 200 with no-store and security headers', async () => {
  const res = healthGet();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  const data = (await res.json()) as { ok: boolean; service: string; runtime: string };
  assert.equal(data.ok, true);
  assert.equal(data.service, 'otokarne-api');
  assert.equal(data.runtime, 'vercel');
});

test('Vercel /api/parse-mechanic-note enforces origin, content-type, payload cap, rate-limit, and returns parsed note', async () => {
  const mockParser: IMechanicNoteParser = {
    modelName: 'mock-model',
    async parse({ text }) {
      if (text.length < 4) {
        throw new ParserServiceError('INVALID_INPUT', 400, 'Çok kısa not');
      }
      return {
        model: 'mock-model',
        parsed: {
          odometerKm: 120_000,
          date: '2026-11-20',
          category: 'Periyodik Bakım',
          partsReplaced: ['Motor Yağı'],
          fluidSpec: '5W-30',
          workshopName: 'Özel Servis',
          totalCostTry: 6500,
          recommendedNextKm: 130_000,
          notes: 'Yağ bakımı yapıldı',
        },
      };
    },
  };

  const limiter = new SlidingWindowRateLimiter({ windowMs: 60_000, maxRequests: 2 });
  const handlers = createParseMechanicNoteHandlers({
    parser: mockParser,
    limiter,
    allowedOrigins: ['https://otokarne.vercel.app'],
  });

  try {
    // 1. Disallowed cross-origin request -> 403
    const crossOriginRes = await handlers.POST(
      new Request('https://otokarne.vercel.app/api/parse-mechanic-note', {
        method: 'POST',
        headers: {
          origin: 'https://evil.example',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ text: '120000 km yağ değişimi' }),
      }),
    );
    assert.equal(crossOriginRes.status, 403);

    // 2. Allowed OPTIONS preflight -> 204
    const preflightRes = handlers.OPTIONS(
      new Request('https://otokarne.vercel.app/api/parse-mechanic-note', {
        method: 'OPTIONS',
        headers: { origin: 'https://otokarne.vercel.app' },
      }),
    );
    assert.equal(preflightRes.status, 204);
    assert.equal(
      preflightRes.headers.get('access-control-allow-origin'),
      'https://otokarne.vercel.app',
    );

    // 3. Wrong content-type -> 415
    const wrongTypeRes = await handlers.POST(
      new Request('https://otokarne.vercel.app/api/parse-mechanic-note', {
        method: 'POST',
        headers: { 'content-type': 'text/plain', 'x-forwarded-for': '203.0.113.10' },
        body: 'plain text',
      }),
    );
    assert.equal(wrongTypeRes.status, 415);

    // 4. Oversized payload > 16 KB -> 413
    const oversizedRes = await handlers.POST(
      new Request('https://otokarne.vercel.app/api/parse-mechanic-note', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.11' },
        body: JSON.stringify({ text: 'a'.repeat(17_000) }),
      }),
    );
    assert.equal(oversizedRes.status, 413);

    // 5. Valid POST -> 200
    const okRes = await handlers.POST(
      new Request('https://otokarne.vercel.app/api/parse-mechanic-note', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.20' },
        body: JSON.stringify({ text: '120000 km 5W-30 yağ değişti', currentOdometerKm: 120000 }),
      }),
    );
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get('cache-control'), 'no-store');
    const okPayload = (await okRes.json()) as { parsed: { odometerKm: number } };
    assert.equal(okPayload.parsed.odometerKm, 120_000);

    // 6. Rate-limit exceeded on 3rd request from same IP -> 429
    const secondOk = await handlers.POST(
      new Request('https://otokarne.vercel.app/api/parse-mechanic-note', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.20' },
        body: JSON.stringify({ text: '120000 km filtre değişti' }),
      }),
    );
    assert.equal(secondOk.status, 200);

    const rateLimited = await handlers.POST(
      new Request('https://otokarne.vercel.app/api/parse-mechanic-note', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.20' },
        body: JSON.stringify({ text: '120000 km balata değişti' }),
      }),
    );
    assert.equal(rateLimited.status, 429);
    assert.ok(rateLimited.headers.get('retry-after'));
  } finally {
    limiter.dispose();
  }
});
