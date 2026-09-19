// Static a11y invariants (no browser): skip link, focus ring, drawer Esc,
// bottom-nav size, touch-target token. Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const read = (p) => readFileSync(join(src, p), 'utf8');

test('skip link targets #main-content', () => {
  const shell = read('components/navigation/CommandShell.tsx');
  assert.ok(shell.includes('main-content'), 'skip link target missing');
});

test('global focus-visible ring exists', () => {
  const css = read('app/globals.css');
  assert.ok(css.includes('*:focus-visible'), 'global :focus-visible rule missing');
  const tokens = read('app/tokens.css');
  assert.ok(tokens.includes('--md-sys-focus-ring'), 'focus-ring token missing');
});

test('drawer closes on Escape and restores focus', () => {
  const shell = read('components/navigation/CommandShell.tsx');
  assert.ok(shell.includes("'Escape'"), 'Escape handler missing');
  assert.ok(shell.includes('menuRef.current?.focus'), 'focus return missing');
});

test('bottom nav has 3-5 items', () => {
  const shell = read('components/navigation/CommandShell.tsx');
  const m = shell.match(/BOTTOM_IDS = \[(.*?)\]/s);
  assert.ok(m, 'BOTTOM_IDS missing');
  const n = m[1].split(',').filter((s) => s.trim()).length;
  assert.ok(n >= 3 && n <= 5, `bottom nav has ${n} items`);
});

test('touch-target token is 44px', () => {
  const tokens = read('app/tokens.css');
  assert.ok(tokens.includes('--md-sys-target-min: 44px'), 'target-min token missing');
});

test('contrast numbers recorded in tokens.css', () => {
  const tokens = read('app/tokens.css');
  for (const s of ['6.21', '4.63']) assert.ok(tokens.includes(s), `contrast ${s} missing`);
});

test('reduced-motion hard stop present', () => {
  const tokens = read('app/tokens.css');
  assert.ok(tokens.includes('prefers-reduced-motion'), 'reduced-motion query missing');
});
