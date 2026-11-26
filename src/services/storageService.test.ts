import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INLINE_IMAGE_COMPRESSION_LADDER,
  MAX_INLINE_PDF_BYTES,
  MAX_INLINE_RECEIPT_DATA_URL_CHARS,
  MAX_RECEIPT_BYTES,
  isUsingInlineReceiptStorage,
  selectCompressedDataUrl,
  validateReceiptFile,
} from './storageService';
import { sanitizeLogPayload } from '../domain/sanitizers';

test('isUsingInlineReceiptStorage defaults to zero-cost Spark inline mode when Blaze Storage is not enabled', () => {
  assert.equal(isUsingInlineReceiptStorage(false), true);
  assert.equal(isUsingInlineReceiptStorage(true), true);
});

test('validateReceiptFile enforces MIME whitelist, size bounds, and Spark inline PDF limit', () => {
  assert.ok(validateReceiptFile({ type: 'image/svg+xml', size: 1024 }, { inlineMode: true }));
  assert.ok(validateReceiptFile({ type: 'text/html', size: 1024 }, { inlineMode: true }));
  assert.ok(validateReceiptFile({ type: 'image/jpeg', size: 0 }, { inlineMode: true }));
  assert.ok(
    validateReceiptFile({ type: 'image/jpeg', size: MAX_RECEIPT_BYTES + 1 }, { inlineMode: true }),
  );

  // Images up to 5 MB pass validation in inline mode because they are progressively compressed
  assert.equal(
    validateReceiptFile({ type: 'image/jpeg', size: 4 * 1024 * 1024 }, { inlineMode: true }),
    null,
  );
  assert.equal(
    validateReceiptFile({ type: 'image/png', size: 2 * 1024 * 1024 }, { inlineMode: true }),
    null,
  );

  // PDFs <= 250 KB pass inline mode; larger PDFs are rejected with guidance in inline mode
  assert.equal(
    validateReceiptFile({ type: 'application/pdf', size: MAX_INLINE_PDF_BYTES }, { inlineMode: true }),
    null,
  );
  assert.ok(
    validateReceiptFile(
      { type: 'application/pdf', size: MAX_INLINE_PDF_BYTES + 1 },
      { inlineMode: true },
    ),
  );
  // Larger PDFs remain permitted when external Blaze Storage is explicitly enabled
  assert.equal(
    validateReceiptFile(
      { type: 'application/pdf', size: 2 * 1024 * 1024 },
      { inlineMode: false },
    ),
    null,
  );
});

test('selectCompressedDataUrl picks the highest-quality pass fitting within Firestore ceiling', () => {
  const triedQualities: number[] = [];
  const chosen = selectCompressedDataUrl(
    (pass) => {
      triedQualities.push(pass.quality);
      // Simulate first two passes exceeding ceiling and third fitting nicely
      if (pass.maxDim >= 1280) {
        return `data:image/jpeg;base64,${'A'.repeat(MAX_INLINE_RECEIPT_DATA_URL_CHARS + 500)}`;
      }
      return `data:image/jpeg;base64,${'B'.repeat(120_000)}`;
    },
    MAX_INLINE_RECEIPT_DATA_URL_CHARS,
    INLINE_IMAGE_COMPRESSION_LADDER,
  );

  assert.ok(chosen);
  assert.equal(chosen.length <= MAX_INLINE_RECEIPT_DATA_URL_CHARS, true);
  assert.deepEqual(triedQualities, [0.78, 0.64, 0.56]);

  const impossible = selectCompressedDataUrl(() => 'X'.repeat(MAX_INLINE_RECEIPT_DATA_URL_CHARS + 1));
  assert.equal(impossible, null);
});

test('sanitizeLogPayload preserves valid inline receipts and rejects XSS or oversized payloads without corruption', () => {
  const baseLog = {
    vehicleId: 'veh_1',
    date: '2026-11-20',
    odometerKm: 50_000,
    category: 'Periyodik Bakım' as const,
    partsReplaced: ['Motor Yağı'],
    fluidSpec: '5W-30',
    workshopName: 'Özel Servis',
    totalCostTry: 4500,
    recommendedNextKm: 60_000,
    notes: 'Temiz bakım',
    receiptPath: null,
    receiptFileName: 'fatura.jpg',
    receiptMimeType: 'image/jpeg',
  };

  const validInline = `data:image/jpeg;base64,${'A'.repeat(80_000)}`;
  const cleanValid = sanitizeLogPayload({ ...baseLog, receiptUrl: validInline });
  assert.equal(cleanValid.receiptUrl, validInline);

  // Oversized base64 is nulled rather than silently truncated into a corrupt image
  const oversizedInline = `data:image/jpeg;base64,${'A'.repeat(MAX_INLINE_RECEIPT_DATA_URL_CHARS)}`;
  const cleanOversized = sanitizeLogPayload({ ...baseLog, receiptUrl: oversizedInline });
  assert.equal(cleanOversized.receiptUrl, null);

  // XSS protocols are strictly stripped
  const xssAttempt = sanitizeLogPayload({
    ...baseLog,
    receiptUrl: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
  });
  assert.equal(xssAttempt.receiptUrl, null);
});
