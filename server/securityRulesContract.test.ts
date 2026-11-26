import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('firebase.json declares both firestore.rules and storage.rules', () => {
  const firebaseJsonPath = path.join(ROOT, 'firebase.json');
  assert.equal(fs.existsSync(firebaseJsonPath), true);

  const config = JSON.parse(fs.readFileSync(firebaseJsonPath, 'utf8')) as {
    firestore?: { rules?: string };
    storage?: { rules?: string };
  };

  assert.equal(config.firestore?.rules, 'firestore.rules');
  assert.equal(config.storage?.rules, 'storage.rules');
});

test('storage.rules enforces default-deny, strict uid ownership, verified email, size, MIME, and immutability', () => {
  const rulesPath = path.join(ROOT, 'storage.rules');
  assert.equal(fs.existsSync(rulesPath), true);

  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /service\s+firebase\.storage/);
  // Default-deny safety net
  assert.match(rules, /match\s+\/\{allPaths=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;/);
  // Strict user isolation & email verification
  assert.match(rules, /request\.auth\.uid\s*==\s*userId/);
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
  // Scoped strictly to /users/{userId}/receipts/{fileName}
  assert.match(rules, /match\s+\/users\/\{userId\}\/receipts\/\{fileName\}/);
  // 5 MB ceiling, allowed image/PDF MIME types, path traversal guard, immutable updates
  assert.match(rules, /5\s*\*\s*1024\s*\*\s*1024/);
  assert.match(rules, /image\/\(jpeg\|png\|webp\)\|application\/pdf/);
  assert.match(rules, /allow\s+update:\s*if\s+false;/);
});
