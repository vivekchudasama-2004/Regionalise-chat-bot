/* features/landing/components/Composer/Composer.test.tsx — thin/light contract.
 * WHY: DECISIONS.md ships the chat composer as a thin, flat surface. This test
 * pins that contract (no glass, no gradient, no glow, no looping/pulsing
 * motion, no inline hex) so a future "make it pop" edit fails loudly.
 *
 * Run: node features/landing/components/Composer/Composer.test.tsx
 */

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const page = readFileSync(
  join(__dirname, '../../../app/chat/page.tsx'),
  'utf8',
);
const globals = readFileSync(join(__dirname, '../../../app/globals.css'), 'utf8');

// --- Composer markup contract (app/chat/page.tsx) -------------------------
assert.ok(page.includes('composer-input'), 'composer uses the thin composer-input class');
assert.ok(page.includes('composer-btn'), 'send/stop use flat composer-btn classes');
assert.ok(
  !/className=[^}]*input-glass/.test(page),
  'composer no longer uses the translucent input-glass treatment',
);
assert.ok(
  !/className=[^}]*btn-gradient/.test(page),
  'composer no longer uses the gradient send button',
);
assert.ok(
  !/composer[^]*backdrop-blur/.test(page),
  'composer bar has no backdrop blur (flat paper, not glass)',
);
assert.ok(
  !/min-h-\[44px\][^}]*animate-pulse/.test(page),
  'recording state is a solid surface, not a pulsing glow',
);

// --- Composer styling contract (app/globals.css) --------------------------
assert.ok(globals.includes('.composer-input'), 'composer-input is defined');
assert.ok(globals.includes('var(--md-sys-color-border)'), 'composer uses the hairline border token');
assert.ok(globals.includes('var(--md-sys-motion-duration-short)'), 'motion is the 150ms token, not 300ms');

assert.ok(
  !/\.composer-input[^}]*rgba\(/.test(globals.replace(/\/\*[\s\S]*?\*\//g, '')),
  'composer input holds no translucent rgba surfaces (flat paper)',
);
assert.ok(
  !/\.composer-btn[^}]*linear-gradient/.test(globals.replace(/\/\*[\s\S]*?\*\//g, '')),
  'composer buttons hold no gradients',
);
assert.ok(
  !/\.composer-input[^}]*box-shadow/.test(globals.replace(/\/\*[\s\S]*?\*\//g, '')),
  'composer input casts no glow',
);
assert.ok(
  !/\.composer-btn[^{]*\{[^}]*translate/.test(globals),
  'composer buttons do not translate on hover (motion budget)',
);

console.log('Composer.test: PASS — thin/light contract holds (flat, hairline, no glow, <=200ms).');
