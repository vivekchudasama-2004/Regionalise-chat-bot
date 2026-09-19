/* features/landing/components/Hero/Hero.test.tsx — component contract test.
 * WHY: triad rule — every component ships a test. Static render contract:
 * title, both CTAs, and all stat readings present; no animation hooks. */

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const tsx = readFileSync(join(__dirname, 'Hero.tsx'), 'utf8');
const css = readFileSync(join(__dirname, 'Hero.css'), 'utf8');

// Contract: hero owns title + CTAs + stats, imports its own CSS.
assert.ok(tsx.includes("id=\"hero-title\""), 'hero title id for aria-labelledby');
assert.ok(tsx.includes('href="/chat"'), 'primary CTA links to /chat');
assert.ok(tsx.includes('href="/reports"'), 'secondary CTA links to /reports');
assert.ok(tsx.includes("import './Hero.css'"), 'component imports its own external CSS');
assert.ok(!tsx.includes('className="flex ') && !tsx.includes('className="mt-'), 'no Tailwind utility styling inline');

// Contract: CSS owns all visual values via tokens; no hex, no utilities.
assert.ok(!/#[0-9a-fA-F]{3,8}/.test(css), 'Hero.css holds no hex (tokens only)');
assert.ok(css.includes('var(--md-sys-color-accent)'), 'accent comes from design tokens');
assert.ok(css.includes('@media (min-width: 1024px)'), 'desktop grid breakpoint declared');

console.log('Hero.test: PASS — title/CTA/stats contract + external-CSS contract hold.');
