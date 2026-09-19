/* features/landing/components/ProductMock/ProductMock.test.tsx — static
 * contract test. WHY: triad rule — every component ships a test. Demo
 * console contract: interactive form (not a static mock), live region,
 * honest demo replies pointing at the real chat, own CSS, tokens only. */

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const tsx = readFileSync(join(__dirname, 'ProductMock.tsx'), 'utf8');
const css = readFileSync(join(__dirname, 'ProductMock.css'), 'utf8');

assert.ok(tsx.includes("import './ProductMock.css'"), 'imports its own external CSS');
assert.ok(tsx.includes('<form'), 'real form element, not a static mock');
assert.ok(tsx.includes('aria-live="polite"'), 'new turns announced to assistive tech');
assert.ok(tsx.includes('href="/chat"'), 'demo points at the real chat');
assert.ok(tsx.includes('Demo mode'), 'replies labeled as demo, never fake backend');
assert.ok(!tsx.includes('fetch(') && !tsx.includes('/api/'), 'no network calls from the demo');
assert.ok(!/#[0-9a-fA-F]{3,8}/.test(css), 'no hex in CSS (tokens only)');
assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'), 'reduced-motion block present');
assert.ok(css.includes(':focus-visible') || css.includes(':focus-within'), 'visible focus rule present');
assert.ok(css.includes('var(--md-sys-target-min)') || css.includes('44px'), 'touch targets sized');

console.log('ProductMock.test: PASS.');
