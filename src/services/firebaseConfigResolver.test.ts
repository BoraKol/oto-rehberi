import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDatabaseId,
  resolveFirebaseConfig,
} from './firebaseConfigResolver.ts';

test('resolves VITE_FIREBASE_* variables cleanly with sensible defaults', () => {
  const resolved = resolveFirebaseConfig({
    VITE_FIREBASE_API_KEY: 'test-env-key',
    VITE_FIREBASE_PROJECT_ID: 'otokarne-prod',
    VITE_FIREBASE_APP_ID: '1:123:web:abc',
    VITE_FIREBASE_DATABASE_ID: 'otokarne-db',
  });

  assert.ok(resolved);
  assert.equal(resolved.apiKey, 'test-env-key');
  assert.equal(resolved.projectId, 'otokarne-prod');
  assert.equal(resolved.authDomain, 'otokarne-prod.firebaseapp.com');
  assert.equal(resolved.storageBucket, 'otokarne-prod.firebasestorage.app');
  assert.equal(resolved.firestoreDatabaseId, 'otokarne-db');
});

test('returns null cleanly when environment variables are omitted (Demo Mode)', () => {
  const resolved = resolveFirebaseConfig({});
  assert.equal(resolved, null);
});

test('rejects placeholder values and normalizes default database IDs safely', () => {
  const resolved = resolveFirebaseConfig({
    VITE_FIREBASE_API_KEY: 'YOUR_FIREBASE_API_KEY',
    VITE_FIREBASE_PROJECT_ID: 'MY_PROJECT_ID',
  });
  assert.equal(resolved, null);
  assert.equal(normalizeDatabaseId('default'), undefined);
  assert.equal(normalizeDatabaseId('(default)'), undefined);
  assert.equal(normalizeDatabaseId('  '), undefined);
  assert.equal(normalizeDatabaseId('otokarne-eu'), 'otokarne-eu');
});
