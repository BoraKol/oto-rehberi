import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GEMINI_MODEL,
  isAllowedGeminiModel,
  resolveSafeGeminiModel,
} from '../config.ts';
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
    modelName: 'gemini-3.8-flash',
  });

  assert.equal(parser.modelName, 'gemini-3.8-flash');

  await assert.rejects(
    () => parser.parse({ text: 'ab', currentOdometerKm: null }),
    (err: unknown) => err instanceof ParserServiceError && err.code === 'INVALID_INPUT' && err.statusCode === 400,
  );

  await assert.rejects(
    () => parser.parse({ text: '120000 km yağ ve filtre değişimi yapıldı', currentOdometerKm: 120000 }),
    (err: unknown) => err instanceof ParserServiceError && err.code === 'API_KEY_MISSING' && err.statusCode === 503,
  );
});

test('Gemini model policy strictly blocks models below 3.5 and defaults to stable gemini-3.8-flash', () => {
  assert.equal(DEFAULT_GEMINI_MODEL, 'gemini-3.8-flash');

  // Blocked legacy / below-3.5 models
  for (const legacy of [
    'gemini-1.5-flash',
    'gemini-2.0-flash',
    'gemini-2.5-flash',
    'gemini-2.5-pro',
    'gemini-3-flash-preview',
    'gemini-3.1-flash-lite',
    'gemini-3.4-flash',
    'invalid-model',
  ]) {
    assert.equal(isAllowedGeminiModel(legacy), false, `Should reject ${legacy}`);
    assert.equal(resolveSafeGeminiModel(legacy), DEFAULT_GEMINI_MODEL);
  }

  // Allowed >= 3.5 stable and newer generation models
  for (const allowed of [
    'gemini-3.5-flash',
    'gemini-3.6-flash',
    'gemini-3.7-flash',
    'gemini-3.8-flash',
    'gemini-4-carbon',
  ]) {
    assert.equal(isAllowedGeminiModel(allowed), true, `Should allow ${allowed}`);
    assert.equal(resolveSafeGeminiModel(allowed), allowed);
  }

  // Parser constructor also enforces the minimum model floor
  const legacyParser = new GeminiMechanicNoteParser({
    apiKey: '',
    modelName: 'gemini-2.5-flash',
  });
  assert.equal(legacyParser.modelName, DEFAULT_GEMINI_MODEL);
});
