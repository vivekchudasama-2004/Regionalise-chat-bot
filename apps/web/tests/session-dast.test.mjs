// DAST verification of the HMAC session cookie (apps/web/src/lib/auth/session.ts).
//
// The threat model: the previous `session=1` cookie was written by page JS and
// the middleware only checked *existence*. Anyone could forge it. The fix mints
// `userId.signature` server-side after verifying an Appwrite JWT; middleware
// verifies the HMAC. These tests prove the verification is signature-based, not
// existence-based.
//
//   node --test apps/web/tests/session-dast.test.mjs
//
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(root, '..');
const tscBin = path.join(webRoot, 'node_modules', 'typescript', 'bin', 'tsc');
// Feature-sliced layout (STRUCT-01): session moved to shared/lib/auth.
const src = path.join(webRoot, 'src', 'shared', 'lib', 'auth', 'session.ts');

let session;

before(async () => {
  assert.ok(existsSync(tscBin), 'project tsc not installed — run npm install in apps/web');
  const outDir = mkdtempSync(path.join(tmpdir(), 'session-dast-'));
  execFileSync(process.execPath, [tscBin, src,
    '--outDir', outDir,
    '--module', 'commonjs',
    '--target', 'es2020',
    '--skipLibCheck',
  ], { stdio: 'pipe' });
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url + '/x.js');
  session = require(path.join(outDir, 'session.js'));
});

const SECRET = 'a'.repeat(48); // min 32 chars

describe('HMAC session — happy path', () => {
  it('round-trips a signed cookie', async () => {
    process.env.SESSION_HMAC_SECRET = SECRET;
    const signed = await session.signSession('user-42');
    assert.ok(signed, 'signing must produce a value');
    assert.equal(await session.verifySession(signed), 'user-42');
  });
});

describe('HMAC session — forgery is rejected', () => {
  it('rejects the legacy client-written sentinel', async () => {
    process.env.SESSION_HMAC_SECRET = SECRET;
    assert.equal(await session.verifySession('1'), null);
  });
  it('rejects a tampered signature', async () => {
    process.env.SESSION_HMAC_SECRET = SECRET;
    const signed = await session.signSession('user-42');
    const tampered = signed.slice(0, -2) + (signed.endsWith('A') ? 'B' : 'A') + 'A';
    assert.notEqual(tampered, signed);
    assert.equal(await session.verifySession(tampered), null);
  });
  it('rejects signature reuse for a different user id', async () => {
    process.env.SESSION_HMAC_SECRET = SECRET;
    const signed = await session.signSession('user-42');
    const [_, sig] = signed.split('.');
    assert.equal(await session.verifySession(`attacker.${sig}`), null);
  });
  it('rejects values with no dot separator', async () => {
    process.env.SESSION_HMAC_SECRET = SECRET;
    assert.equal(await session.verifySession('nodot'), null);
  });
  it('rejects base64 garbage after the dot', async () => {
    process.env.SESSION_HMAC_SECRET = SECRET;
    assert.equal(await session.verifySession('user-42.!!!notb64!!!'), null);
  });
  it('rejects empty / nullish input', async () => {
    process.env.SESSION_HMAC_SECRET = SECRET;
    assert.equal(await session.verifySession(''), null);
    assert.equal(await session.verifySession(undefined), null);
    assert.equal(await session.verifySession(null), null);
  });
});

describe('HMAC session — secret handling', () => {
  it('user ids containing a dot are not signed (format collision)', async () => {
    process.env.SESSION_HMAC_SECRET = SECRET;
    assert.equal(await session.signSession('user.evil'), null);
  });
  it('fail-closed in production with no secret', async () => {
    delete process.env.SESSION_HMAC_SECRET;
    process.env.NODE_ENV = 'production';
    assert.equal(await session.verifySession('anything'), null);
    delete process.env.NODE_ENV;
  });
  it('refuses to mint with a short secret', async () => {
    process.env.SESSION_HMAC_SECRET = 'short';
    assert.equal(await session.signSession('user-42'), null);
    delete process.env.SESSION_HMAC_SECRET;
  });
});
