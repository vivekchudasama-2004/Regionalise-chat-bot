/* features/landing/components/TickerStrip/TickerStrip.test.tsx — static
 * contract test. WHY: triad rule — every component ships a test. Ticker
 * contract: night band, real capability items only, own CSS, tokens only. */

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const tsx = readFileSync(join(__dirname, 'TickerStrip.tsx'), 'utf8');
const css = readFileSync(join(__dirname, 'TickerStrip.css'), 'utf8');

assert.ok(tsx.includes("import './TickerStrip.css'"), 'imports its own external CSS');
assert.ok(tsx.includes('role="note"'), 'landmark role for assistive tech');
assert.ok(tsx.includes('9 languages'), 'real capability present');
assert.ok(tsx.includes('dpdp consent'), 'real capability present');
assert.ok(!tsx.includes('20,000') && !tsx.includes('testimonial'), 'no fake proof');
assert.ok(!/#[0-9a-fA-F]{3,8}/.test(css), 'no hex in CSS (tokens only)');
assert.ok(css.includes('var(--health-ai-night)'), 'night band token used');
assert.ok(css.includes('overflow-x: auto'), '375px scrolls without page overflow');

console.log('TickerStrip.test: PASS.');
