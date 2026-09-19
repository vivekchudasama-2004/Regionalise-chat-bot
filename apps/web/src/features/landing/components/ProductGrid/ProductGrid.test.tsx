/* features/landing/components/ProductGrid/ProductGrid.test.tsx — static
 * contract test. WHY: triad rule — every component ships a test. Product
 * grid contract: section id, header, item fields bound from props, own CSS,
 * tokens only, no Tailwind, focus-visible links. */

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const tsx = readFileSync(join(__dirname, 'ProductGrid.tsx'), 'utf8');
const css = readFileSync(join(__dirname, 'ProductGrid.css'), 'utf8');

// Contract: section identity + header + aria wiring.
assert.ok(tsx.includes('id="products"'), 'section renders with id="products"');
assert.ok(tsx.includes('id="products-title"'), 'heading id for aria-labelledby');
assert.ok(tsx.includes('aria-labelledby="products-title"'), 'section labelled by heading');
assert.ok(tsx.includes('The products'), 'mono kicker header present');

// Contract: every item field renders from props — icon, name, tagline,
// desc, meta, and a real link bound to the data href (never hardcoded).
assert.ok(tsx.includes('{item.name}'), 'product name renders from props');
assert.ok(tsx.includes('{item.tagline}'), 'product tagline renders from props');
assert.ok(tsx.includes('{item.desc}'), 'product desc renders from props');
assert.ok(tsx.includes('{item.meta}'), 'product meta renders from props');
assert.ok(tsx.includes('href={item.href}'), 'link href comes from props data');
assert.ok(!tsx.includes('href="#"'), 'no fake placeholder links');
assert.ok(
  tsx.includes("import type { LabProduct } from '@/features/landing/model/model'"),
  'LabProduct type imported from the landing model',
);
assert.ok(tsx.startsWith("'use client'"), "'use client' is the first line");

// Contract: semantic classes only — never Tailwind utilities.
assert.ok(tsx.includes("import './ProductGrid.css'"), 'component imports its own external CSS');
assert.ok(
  !tsx.includes('className="flex ') &&
    !tsx.includes('className="grid ') &&
    !tsx.includes('className="mt-') &&
    !tsx.includes('className="mb-') &&
    !tsx.includes('className="px-') &&
    !tsx.includes('className="py-') &&
    !tsx.includes('className="text-'),
  'no Tailwind utility styling inline',
);

// Contract: CSS owns all visual values via tokens; display type, desktop
// 2x2 grid, focus ring, touch targets, reduced motion.
assert.ok(!/#[0-9a-fA-F]{3,8}/.test(css), 'ProductGrid.css holds no hex (tokens only)');
assert.ok(css.includes('font-family: var(--health-ai-font-display)'), 'headline uses lab display font');
assert.ok(css.includes('@media (min-width: 1024px)'), 'desktop breakpoint declared');
assert.ok(css.includes('repeat(2,'), '2x2 grid on desktop');
assert.ok(css.includes(':focus-visible'), 'visible focus rule present');
assert.ok(css.includes('box-shadow: var(--md-sys-focus-ring)'), 'focus uses the token ring');
assert.ok(css.includes('var(--md-sys-target-min)'), '44px touch targets via token');
assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'), 'reduced-motion block present');

console.log('ProductGrid.test: PASS — grid contract + external-CSS contract hold.');
