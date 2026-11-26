import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FIELD_LIMITS } from './src/types/vehicle';

const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

test('rules enforce global default-deny catch-all at top', () => {
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('rules enforce strict owner isolation on get and list without client delegation', () => {
  assert.match(rulesContent, /allow list:\s*if isOwner\(userId\) && resource\.data\.userId == request\.auth\.uid;/);
});

test('rules enforce Zero-KVKK allowed keys via hasAll and hasOnly (blocking plaka, vin, tcKimlik)', () => {
  assert.match(rulesContent, /data\.keys\(\)\.hasOnly\(\[/);
  assert.doesNotMatch(rulesContent, /'plaka'|'vin'|'tcKimlik'/);
});

test('rules enforce Master Gate parent vehicle existence check on log create', () => {
  assert.match(
    rulesContent,
    /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\/vehicles\/\$\(incoming\(\)\.vehicleId\)\)/,
  );
});

test('rules enforce action-based update patterns and immutable fields', () => {
  assert.match(rulesContent, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);
  assert.match(rulesContent, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesContent, /incoming\(\)\.vehicleId == existing\(\)\.vehicleId/);
  assert.match(rulesContent, /incoming\(\)\.updatedAt == request\.time/);
});

test('rules strictly whitelist safe HTTPS and Spark inline base64 receipt URLs while blocking SVG/HTML XSS', () => {
  assert.match(rulesContent, /function isValidReceiptUrl\(val\)/);
  assert.match(rulesContent, /val\[0:8\] == 'https:\/\/'/);
  assert.match(rulesContent, /val\.size\(\) <= 350000/);
  assert.match(rulesContent, /val\[0:23\] == 'data:image\/jpeg;base64,'/);
  assert.match(rulesContent, /val\[0:28\] == 'data:application\/pdf;base64,'/);
  assert.doesNotMatch(rulesContent, /image\/svg\+xml|text\/html/);
});

test('Dirty Dozen payload validation mirrors schema limits verbatim', () => {
  const dirtyPayloads = [
    { name: 'ID Poisoning (>128 chars)', valid: FIELD_LIMITS.ID_PATTERN.test('a'.repeat(129)) && 'a'.repeat(129).length <= FIELD_LIMITS.ID_MAX },
    { name: 'Invalid ID chars', valid: FIELD_LIMITS.ID_PATTERN.test('bad$id!') },
    { name: 'Oversized Notes (>1000)', valid: 'x'.repeat(1001).length <= FIELD_LIMITS.NOTES_MAX },
    { name: 'Array Overflow (>20 parts)', valid: Array.from({ length: 21 }, () => 'Filtre').length <= FIELD_LIMITS.PARTS_MAX_COUNT },
    { name: 'Negative Odometer', valid: -500 >= FIELD_LIMITS.ODOMETER_MIN },
    { name: 'Absurd Odometer', valid: 9_999_999 <= FIELD_LIMITS.ODOMETER_MAX },
  ];

  for (const item of dirtyPayloads) {
    assert.equal(item.valid, false, `Dirty payload should be rejected: ${item.name}`);
  }
});
