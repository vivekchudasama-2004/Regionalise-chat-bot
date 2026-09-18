// DAST verification of the SSRF allowlist gate (apps/web/src/lib/security/ssrf.ts)
// Runs with the Node built-in test runner. Compiles the real TypeScript source
// with the project's own tsc so the assertions exercise shipped code, not a copy.
//
//   node --test apps/web/tests/ssrf-dast.test.mjs
//
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url)); // apps/web/tests
const webRoot = path.resolve(root, '..');
const tscBin = path.join(webRoot, 'node_modules', 'typescript', 'bin', 'tsc');
// Feature-sliced layout (STRUCT-01): SSRF gate moved to shared/lib/security.
const src = path.join(webRoot, 'src', 'shared', 'lib', 'security', 'ssrf.ts');

let ssrf;

before(async () => {
  assert.ok(existsSync(tscBin), 'project tsc not installed — run npm install in apps/web');
  const outDir = mkdtempSync(path.join(tmpdir(), 'ssrf-dast-'));
  execFileSync(process.execPath, [tscBin, src,
    '--outDir', outDir,
    '--module', 'commonjs',
    '--target', 'es2020',
    '--skipLibCheck',
  ], { stdio: 'pipe' });
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url + '/x.js');
  ssrf = require(path.join(outDir, 'ssrf.js'));
});

describe('SSRF allowlist — protocol and scheme', () => {
  it('rejects http, file, gopher, and malformed input', () => {
    assert.equal(ssrf.isUrlAllowed('http://files.appwrite.global/x'), false);
    assert.equal(ssrf.isUrlAllowed('file:///etc/passwd'), false);
    assert.equal(ssrf.isUrlAllowed('gopher://127.0.0.1:6379/'), false);
    assert.equal(ssrf.isUrlAllowed('not a url'), false);
    assert.equal(ssrf.isUrlAllowed(''), false);
  });
  it('accepts only https on an allowlisted host', () => {
    assert.equal(ssrf.isUrlAllowed('https://bucket.appwrite.global/files/x'), true);
    assert.equal(ssrf.isUrlAllowed('https://storage.cloud.appwrite.io/v1/files/y'), true);
  });
});

describe('SSRF allowlist — privatenetworkreachability', () => {
  it('blocks loopback, private, link-local and metadata targets', () => {
    for (const u of [
      'https://127.0.0.1/',                 // loopback v4
      'https://localhost/',                 // localhost name
      'https://[::1]/',                     // loopback v6
      'https://10.0.0.1/',                  // private
      'https://192.168.1.1/',               // private
      'https://172.16.0.1/',                // private
      'https://169.254.169.254/latest/meta-data/', // cloud metadata
      'https://metadata.google.internal/',  // GCE metadata name
      'https://anything.internal/',         // internal suffix
      'https://printer.local/',             // mDNS suffix
    ]) {
      assert.equal(ssrf.isUrlAllowed(u), false, `expected blocked: ${u}`);
    }
  });
  it('blocks host-spoofing of an allowlisted suffix', () => {
    // Not a real subdomain of the allowlist — suffix match must fail.
    assert.equal(ssrf.isUrlAllowed('https://appwrite.global.evil.com/'), false);
    assert.equal(ssrf.isUrlAllowed('https://evil.appwrite.global/'), true); // genuine suffix
  });
  it('rejects credentialed URLs', () => {
    assert.equal(ssrf.isUrlAllowed('https://user:pass@bucket.appwrite.global/x'), false);
  });
});

describe('SSRF allowlist — env override', () => {
  it('honours SSRF_ALLOWED_HOSTS for exact hosts', () => {
    process.env.SSRF_ALLOWED_HOSTS = 'storage.example.com,.cdn.example.com';
    assert.equal(ssrf.isUrlAllowed('https://storage.example.com/a'), true);
    assert.equal(ssrf.isUrlAllowed('https://x.cdn.example.com/a'), true);
    assert.equal(ssrf.isUrlAllowed('https://other.example.com/a'), false);
    delete process.env.SSRF_ALLOWED_HOSTS;
  });
});
