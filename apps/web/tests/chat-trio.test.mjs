// PG-04 chat-trio tests: pure-logic coverage for the shared chat kit.
// Runs with the Node 22 built-in runner — no extra devDependencies:
//
//   node --test apps/web/tests/chat-trio.test.mjs
//
// The shared utils are TypeScript with zero imports. This file compiles
// time.ts / languages.ts / sse.ts with the project's own tsc
// (apps/web/node_modules/typescript) into a temp dir and asserts on the
// compiled output, so tests always exercise the real sources.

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
// Feature-sliced layout (STRUCT-01): the chat kit split by layer — pure helpers
// live in shared/lib/chat, the React hook (useTts) moved to the chat feature.
const srcDir = path.join(webRoot, 'src', 'shared', 'lib', 'chat');

let time, languages, sse;

before(async () => {
  assert.ok(existsSync(tscBin), `project tsc not installed at ${tscBin} — run npm install in apps/web first`);
  const outDir = mkdtempSync(path.join(tmpdir(), 'chat-trio-'));
  execFileSync(process.execPath, [tscBin,
    path.join(srcDir, 'time.ts'),
    path.join(srcDir, 'languages.ts'),
    path.join(srcDir, 'sse.ts'),
    '--outDir', outDir,
    '--module', 'commonjs',
    '--target', 'es2020',
    '--skipLibCheck',
  ], { stdio: 'pipe' });
  const req = (await_import) => {
    // eslint-disable-next-line global-require
    const { createRequire } = await_import;
    return createRequire(import.meta.url);
  };
  void req;
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url + '/x.js');
  time = require(path.join(outDir, 'time.js'));
  languages = require(path.join(outDir, 'languages.js'));
  sse = require(path.join(outDir, 'sse.js'));
});

describe('time utils (single source of truth)', () => {
  it('formatRelativeTime buckets', () => {
    const now = Date.now();
    assert.equal(time.formatRelativeTime(now - 10_000), 'Just now');
    assert.equal(time.formatRelativeTime(now - 5 * 60_000), '5m ago');
    assert.equal(time.formatRelativeTime(now - 3 * 3_600_000), '3h ago');
    assert.equal(time.formatRelativeTime(now - 2 * 86_400_000), '2d ago');
    const old = time.formatRelativeTime(now - 30 * 86_400_000);
    assert.ok(old && !old.includes('ago'), `expected locale date, got ${old}`);
  });

  it('isDifferentDay compares calendar days', () => {
    const a = new Date(2026, 0, 5, 10, 0).getTime();
    assert.equal(time.isDifferentDay(a, a + 60_000), false);
    assert.equal(time.isDifferentDay(a, a + 86_400_000), true);
  });

  it('formatDateSeparator labels Today/Yesterday', () => {
    assert.equal(time.formatDateSeparator(Date.now()), 'Today');
    assert.equal(time.formatDateSeparator(Date.now() - 86_400_000), 'Yesterday');
  });

  it('formatClock returns a non-empty clock label', () => {
    assert.ok(time.formatClock(Date.now()).length > 0);
  });
});

describe('language catalogue (8 Indian + English)', () => {
  it('has 9 unique normalized codes', () => {
    const codes = languages.INDIAN_LANGUAGES.map((l) => l.code);
    assert.equal(codes.length, 9);
    assert.equal(new Set(codes).size, 9);
    for (const code of codes) {
      assert.match(code, /^[a-z]{2}-IN$/);
    }
  });

  it('normalizeLanguageCode unifies case/separator/bare codes', () => {
    assert.equal(languages.normalizeLanguageCode('en-in'), 'en-IN');
    assert.equal(languages.normalizeLanguageCode('hi_IN'), 'hi-IN');
    assert.equal(languages.normalizeLanguageCode('ta'), 'ta-IN');
    assert.equal(languages.normalizeLanguageCode('xx-YY'), 'en-IN');
    assert.equal(languages.normalizeLanguageCode(null), 'en-IN');
    assert.equal(languages.normalizeLanguageCode(undefined), 'en-IN');
  });

  it('toTranslateLang strips the region', () => {
    assert.equal(languages.toTranslateLang('hi-IN'), 'hi');
    assert.equal(languages.toTranslateLang('en-in'), 'en');
  });

  it('getAppwriteLanguage maps every supported language (no collapse to English)', () => {
    const expected = {
      en: 'English', hi: 'Hindi', mr: 'Marathi', gu: 'Gujarati',
      ta: 'Tamil', te: 'Telugu', bn: 'Bengali', kn: 'Kannada', ml: 'Malayalam',
    };
    for (const [base, label] of Object.entries(expected)) {
      assert.equal(languages.getAppwriteLanguage(`${base}-IN`), label);
      assert.equal(languages.getAppwriteLanguage(base), label); // bare code too
    }
  });

  it('getLanguageName resolves display names', () => {
    assert.equal(languages.getLanguageName('ta-IN'), 'Tamil');
    assert.equal(languages.getLanguageName('en-in'), 'English');
  });
});

describe('robust SSE parsing', () => {
  it('parses a single JSON token frame', () => {
    const { events, rest } = sse.parseSseChunk('data: {"token":"hello"}\n\n');
    assert.equal(events.length, 1);
    assert.equal(events[0].token, 'hello');
    assert.equal(rest, '');
  });

  it('handles CRLF endings and [DONE]', () => {
    const { events } = sse.parseSseChunk('data: {"token":"a"}\r\n\r\ndata: [DONE]\r\n\r\n');
    assert.equal(events.length, 2);
    assert.equal(events[0].token, 'a');
    assert.equal(events[1].done, true);
  });

  it('buffers frames split across chunks', () => {
    const first = sse.parseSseChunk('data: {"token":"hel');
    assert.equal(first.events.length, 0);
    const second = sse.parseSseChunk('lo"}\n\n', first.rest);
    assert.equal(second.events.length, 1);
    assert.equal(second.events[0].token, 'hello');
  });

  it('joins multi-line data fields and skips comments/event lines', () => {
    const { events } = sse.parseSseChunk(
      ': heartbeat\n' + 'event: message\n' + 'data: {"tok' + 'en":"x"}\n' + 'data: {"token":"y"}\n\n'
    );
    // Per the SSE spec the two data: lines are joined with a newline, so the
    // joined payload is *not* valid JSON and the frame falls back to a raw
    // text token. The assertion documents that behaviour instead of wishing
    // for a 'y' the parser is contractually not required to produce.
    assert.ok(events.length >= 1, 'at least one event');
    const ev = events[events.length - 1];
    assert.ok(
      typeof ev.token === 'string' && ev.token.includes('"token":"y"'),
      `expected raw-text fallback token, got ${JSON.stringify(ev)}`
    );
  });

  it('extracts sources from the final frame', () => {
    const payload = JSON.stringify({ done: true, sources: [{ label: '[1]', file: 'a.pdf', page: 3 }] });
    const { events } = sse.parseSseChunk(`data: ${payload}\n\n`);
    assert.equal(events.length, 1);
    assert.equal(events[0].done, true);
    assert.deepEqual(events[0].sources, [{ label: '[1]', file: 'a.pdf', page: 3 }]);
  });

  it('tolerates bare-text tokens and alternate token fields', () => {
    const { events } = sse.parseSseChunk('data: plain text token\n\n');
    assert.equal(events[0].token, 'plain text token');
    const alt = sse.parseSseChunk('data: {"text":"alt-field"}\n\n');
    assert.equal(alt.events[0].token, 'alt-field');
  });

  it('flushSseRest drains a trailing frame without terminator', () => {
    const { rest } = sse.parseSseChunk('data: {"token":"tail"}');
    const flushed = sse.flushSseRest(rest);
    assert.equal(flushed.length, 1);
    assert.equal(flushed[0].token, 'tail');
    assert.deepEqual(sse.flushSseRest('   '), []);
  });
});
