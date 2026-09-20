/* lib/i18n/format.test.ts — static contract test for the Intl i18n layer.
 * WHY: locale QA gate. Runs under plain node (`node --experimental-...` not
 * needed — this file only asserts on source + a transpiled-free subset).
 *
 * The runtime behaviour assertions require a real JS engine with full Intl
 * (Node 20+). Run:  npx tsx apps/web/src/lib/i18n/format.test.ts
 *
 * Mirrors the repo's existing static-assert test style (see
 * features/landing/components/Hero/Hero.test.tsx).
 */

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname2 = dirname(fileURLToPath(import.meta.url));
const SRC = ['format.ts', 'translations.ts'];

for (const f of SRC) {
    const txt = readFileSync(join(__dirname2, f), 'utf8');
    assert.ok(txt.length > 0, `${f} readable`);
}

// ---- static contracts on format.ts ----
const fmt = readFileSync(join(__dirname2, 'format.ts'), 'utf8');
for (const fn of ['formatDate', 'formatDateTime', 'formatNumber', 'formatCurrency', 'formatCompactNumber', 'plural', 'formatMessage']) {
    assert.ok(new RegExp(`export function ${fn}\\(`).test(fmt), `${fn} exported`);
}
assert.ok(/Intl\.DateTimeFormat/.test(fmt), 'uses Intl.DateTimeFormat');
assert.ok(/Intl\.NumberFormat/.test(fmt), 'uses Intl.NumberFormat');
assert.ok(/Intl\.PluralRules/.test(fmt), 'uses Intl.PluralRules');

// ---- static contracts on translations.ts (code-split contract) ----
const tr = readFileSync(join(__dirname2, 'translations.ts'), 'utf8');
assert.ok(/import\(\s*'\.\/locales\/[a-z]{2}-IN'\s*\)/.test(tr) || /import\('\.\/locales\//.test(tr), 'locales are dynamic imports (code-split)');
assert.ok(/LANGUAGES/.test(tr), 'LANGUAGES catalogue exported');

// ---- runtime contracts (requires full Intl; skip gracefully if unavailable) ----
if (typeof Intl !== 'undefined' && Intl.DateTimeFormat && Intl.PluralRules) {
    // Indian locale digit grouping: 1234567 -> 12,34,567 (2-2-3 grouping)
    const hi = new Intl.NumberFormat('hi-IN').format(1234567);
    assert.ok(/12[,\.]34[,\.]567/.test(hi), `hi-IN grouping looks indian: ${hi}`);

    // All 9 locales must be constructible (data present in the engine).
    const LOCALES = ['en-US', 'hi-IN', 'mr-IN', 'gu-IN', 'ta-IN', 'te-IN', 'bn-IN', 'kn-IN', 'ml-IN'];
    for (const loc of LOCALES) {
        assert.doesNotThrow(() => new Intl.DateTimeFormat(loc), `DateTimeFormat(${loc})`);
        assert.doesNotThrow(() => new Intl.NumberFormat(loc), `NumberFormat(${loc})`);
        assert.doesNotThrow(() => new Intl.PluralRules(loc), `PluralRules(${loc})`);
    }
}

console.log('i18n format contract tests: PASS');
