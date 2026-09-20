/**
 * I18N integration test: plural + placeholder substitution through the real
 * locale dictionaries (not mocks).
 *
 * The dashboard renders "5 minutes ago" via t('dashboard.time.minutes_ago',
 * {count}). That only looks right if BOTH pieces work:
 *   1. the {count} placeholder is substituted, and
 *   2. Intl.PluralRules for the locale picked singular vs plural correctly.
 * A locale that silently emitted "{count} minutes ago" or the wrong plural
 * form would be a visible shipping defect, so this covers them together.
 *
 * Run: npx tsx --tsconfig tsconfig.json src/lib/i18n/i18n-message.test.ts
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plural, formatMessage } from './format';

const __dirname2 = dirname(fileURLToPath(import.meta.url));
const DIR = join(__dirname2, 'locales');

type Dict = Record<string, string>;

function loadDict(file: string): Dict {
    // Locale modules are plain `export const messages = { ... }` objects.
    const src = readFileSync(join(DIR, file), 'utf8');
    const out: Dict = {};
    for (const m of src.matchAll(/^\s*'([^']+)':\s*'((?:[^'\\]|\\.)*)',/gm)) {
        out[m[1]] = m[2].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
    }
    return out;
}

let failures = 0;
const check = (ok: boolean, msg: string) => {
    if (!ok) {
        failures++;
        console.log('  FAIL: ' + msg);
    }
};

const files = readdirSync(DIR).filter((f) => /^\w{2}-[A-Z]{2}\.ts$/.test(f));
const dicts: Record<string, Dict> = {};
for (const f of files) dicts[f.replace(/\.ts$/, '')] = loadDict(f);

// 1. Every locale has the relative-time family, and every one of those
//    messages carries a {count} placeholder except the two count-less ones.
for (const [loc, d] of Object.entries(dicts)) {
    const family = ['just_now', 'minute_ago', 'minutes_ago', 'hour_ago', 'hours_ago', 'day_ago', 'days_ago'];
    for (const k of family) {
        const key = `dashboard.time.${k}`;
        check(d[key] !== undefined, `${loc} missing ${key}`);
        if (k === 'just_now') continue;
        check(d[key].includes('{count}'), `${loc} ${key} has no {count} placeholder: "${d[key]}"`);
    }
    check(!!d['dashboard.time.yesterday'], `${loc} missing dashboard.time.yesterday`);
}

// 2. formatMessage substitutes {count} and leaves unrelated text intact.
check(formatMessage('{count} minutes ago', { count: 5 }) === '5 minutes ago', 'formatMessage count sub');
check(formatMessage('no placeholders', {}) === 'no placeholders', 'formatMessage passthrough');
check(formatMessage('{a} and {b}', { a: 'x', b: 'y' }) === 'x and y', 'formatMessage two placeholders');

// 3. plural() picks the right form per locale and interpolates the count.
//    hi-IN/mr-IN use Devanagari digits via Intl.NumberFormat — assert the
//    placeholder is filled, not the specific glyph set.
for (const loc of Object.keys(dicts)) {
    const one = plural({ one: '{count} minute ago', other: '{count} minutes ago' }, 1, loc);
    const five = plural({ one: '{count} minute ago', other: '{count} minutes ago' }, 5, loc);
    check(!one.includes('{count}'), `${loc} plural one left a literal {count}: "${one}"`);
    check(!five.includes('{count}'), `${loc} plural other left a literal {count}: "${five}"`);
    check(one !== five, `${loc} plural 1 and 5 collapsed to the same string`);
}

// 4. Real dictionary round-trip: what the dashboard actually renders.
const hi = dicts['hi-IN'];
const rendered = formatMessage(hi['dashboard.time.minutes_ago'], { count: 5 });
check(rendered.includes('5') && rendered.includes('मिनट'), `hi-IN minutes_ago render: "${rendered}"`);

if (failures > 0) {
    console.log(`i18n message integration: FAIL (${failures})`);
    process.exit(1);
}
console.log(`i18n message integration: PASS across ${files.length} locales`);
