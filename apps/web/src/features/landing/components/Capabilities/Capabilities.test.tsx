/* Capabilities.test.tsx — triad spec: rows contract + external-CSS contract. */

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const tsx = readFileSync(join(__dirname, 'Capabilities.tsx'), 'utf8');
const css = readFileSync(join(__dirname, 'Capabilities.css'), 'utf8');

assert.ok(tsx.includes("import './Capabilities.css'"), 'imports its own external CSS');
assert.ok(tsx.includes('<ol className="cap-list">'), 'numbered rows, not a card grid');
assert.ok(!/uppercase|tracking-\[/.test(tsx), 'no eyebrow styling inline');
assert.ok(!/#[0-9a-fA-F]{3,8}/.test(css), 'no hex in CSS (tokens only)');
assert.ok(css.includes('var(--md-sys-font-mono)'), 'index numerals use mono token');

console.log('Capabilities.test: PASS.');
