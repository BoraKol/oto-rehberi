import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GeminiMechanicNoteParser,
  ParserServiceError,
  redactKvkkPii,
  sanitizeParsedNote,
} from './mechanicNoteParser.ts';

test('redactKvkkPii strips Turkish license plates, 11-digit TCKN, and 17-char VINs', () => {
  const input = '34 ABC 1234 plakalı araç, TC 12345678901, şasi WVWZZZ1KZ6W123456 bakım yapıldı';
  const cleaned = redactKvkkPii(input);

  assert.doesNotMatch(cleaned, /34 ABC 1234/);
  assert.doesNotMatch(cleaned, /12345678901/);
  assert.doesNotMatch(cleaned, /WVWZZZ1KZ6W123456/);
  assert.match(cleaned, /bakım yapıldı/);
});

test('sanitizeParsedNote clamps out-of-range values and enforces category whitelist', () => {
  const result = sanitizeParsedNote(
    {
      odometerKm: 99_000_000,
      date: 'not-a-date',
      category: 'InvalidCategory',
      partsReplaced: ['Yağ Filtresi', '', 42],
      totalCostTry: -500,
      recommendedNextKm: 3_000_000,
      notes: '34XYZ987 yağ değişti',
    },
    'fallback note',
  );

  assert.equal(result.odometerKm, 2_000_000);
  assert.equal(result.date, null);
  assert.equal(result.category, 'Diğer');
  assert.deepEqual(result.partsReplaced, ['Yağ Filtresi']);
  assert.equal(result.totalCostTry, 0);
  assert.equal(result.recommendedNextKm, 2_500_000);
  assert.doesNotMatch(result.notes, /34XYZ987/);
});

test('GeminiMechanicNoteParser rejects short/long input and missing API key with typed errors', async () => {
  const parser = new GeminiMechanicNoteParser({
    apiKey: '',
    modelName: 'gemini-2.5-flash',
  });

  await assert.rejects(
    () => parser.parse({ text: 'ab', currentOdometerKm: null }),
    (err: unknown) => err instanceof ParserServiceError && err.code === 'INVALID_INPUT' && err.statusCode === 400,
  );

  await assert.rejects(
    () => parser.parse({ text: '120000 km yağ ve filtre değişimi yapıldı', currentOdometerKm: 120000 }),
    (err: unknown) => err instanceof ParserServiceError && err.code === 'API_KEY_MISSING' && err.statusCode === 503,
  );
});
