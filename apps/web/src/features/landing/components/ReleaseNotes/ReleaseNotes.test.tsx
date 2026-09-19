/* features/landing/components/ReleaseNotes/ReleaseNotes.test.tsx — static
 * contract test. WHY: triad rule — every component ships a test. Release
 * rows contract: section id, editorial rows bound from props, own CSS,
 * tokens only, no Tailwind, focus-visible links. */

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const tsx = readFileSync(join(__dirname, 'ReleaseNotes.tsx'), 'utf8');
const css = readFileSync(join(__dirname, 'ReleaseNotes.css'), 'utf8');

// Contract: section identity + header + aria wiring.
assert.ok(tsx.includes('id="releases"'), 'section renders with id="releases"');
assert.ok(tsx.includes('id="releases-title"'), 'heading id for aria-labelledby');
assert.ok(tsx.includes('aria-labelledby="releases-title"'), 'section labelled by heading');
assert.ok(tsx.includes('Release notes'), 'mono kicker header present');

// Contract: editorial rows — date, tag, title, desc, arrow link — all bound
// from props, with the link href from data (never hardcoded).
assert.ok(tsx.includes('{release.date}'), 'mono date renders from props');
assert.ok(tsx.includes('{release.tag}'), 'tag pill renders from props');
assert.ok(tsx.includes('{release.title}'), 'release title renders from props');
assert.ok(tsx.includes('{release.desc}'), 'release desc renders from props');
assert.ok(tsx.includes('href={release.href}'), 'arrow link href comes from props data');
assert.ok(!tsx.includes('href="#"'), 'no fake placeholder links');
assert.ok(
  tsx.includes("import type { LabRelease } from '@/features/landing/model/model'"),
  'LabRelease type imported from the landing model',
);
assert.ok(tsx.startsWith("'use client'"), "'use client' is the first line");

// Contract: semantic classes only — never Tailwind utilities.
assert.ok(tsx.includes("import './ReleaseNotes.css'"), 'component imports its own external CSS');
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

// Contract: CSS owns all visual values via tokens; hairline dividers (not
// cards), desktop row rules, focus ring, touch targets, reduced motion.
assert.ok(!/#[0-9a-fA-F]{3,8}/.test(css), 'ReleaseNotes.css holds no hex (tokens only)');
assert.ok(css.includes('border-bottom: 1px solid var(--health-ai-line)'), 'hairline row dividers');
assert.ok(!css.includes('box-shadow'), 'rows stay flat — no card shadows');
assert.ok(css.includes('@media (min-width: 1024px)'), 'desktop breakpoint declared');
assert.ok(css.includes(':focus-visible'), 'visible focus rule present');
assert.ok(css.includes('box-shadow: var(--md-sys-focus-ring)'), 'focus uses the token ring');
assert.ok(css.includes('var(--md-sys-target-min)'), '44px touch targets via token');
assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'), 'reduced-motion block present');

console.log('ReleaseNotes.test: PASS — release-rows contract + external-CSS contract hold.');
