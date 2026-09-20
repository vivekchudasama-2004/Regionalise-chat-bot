/* lib/i18n/locale-parity.test.ts — locale QA gate.
 * WHY: the 8 non-English locales must stay key-complete vs en-US and stay
 * free of mojibake. A previous release shipped `nav.outbreaks` only in
 * en-US; every Indian locale silently fell back to English for the nav item.
 *
 * Runs: npx tsx src/lib/i18n/locale-parity.test.ts
 */

import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname2 = dirname(fileURLToPath(import.meta.url));
const DIR = join(__dirname2, 'locales');

const LOCALES = readdirSync(DIR)
    .filter((f) => f.endsWith('.ts') && /^\w{2}-[A-Z]{2}\.ts$/.test(f) && f !== 'format.test.ts')
    .map((f) => f.replace(/\.ts$/, ''));

assert.ok(LOCALES.length >= 9, `expected >=9 locale files, found ${LOCALES.length}: ${LOCALES.join(', ')}`);

// 'key': 'value',  — single-quoted, values may contain escaped quotes
const LINE = /^\s*'([A-Za-z0-9_.\-]+)':\s*'((?:[^'\\]|\\.)*)'\s*,?\s*$/;
// 'key': { ... }   — nested/plural object (allowed, counts as present)
const NESTED = /^\s*'([A-Za-z0-9_.\-]+)':\s*\{/;

type Dict = Record<string, string>;

function parse(file: string): Dict {
    const out: Dict = {};
    let inBlock = false;
    for (const raw of readFileSync(join(DIR, file), 'utf8').split(/\r?\n/)) {
        const line = raw.trimEnd();
        if (/^export const messages/.test(line)) inBlock = true;
        if (/^\s*}\s*(as const)?\s*;?\s*$/.test(line) && inBlock) inBlock = false;
        if (!inBlock) continue;
        const m = LINE.exec(line);
        if (m) {
            out[m[1]] = m[2];
            continue;
        }
        const n = NESTED.exec(line);
        if (n) out[n[1]] = '<object>';
    }
    return out;
}

const en = parse('en-US.ts');
assert.ok(Object.keys(en).length > 100, `en-US parsed ${Object.keys(en).length} keys`);

// Mojibake tells: UTF-8 read as Latin-1 / cp1252.
const MOJIBAKE = /[\u00C0-\u00C3\u00C5\u00C6\u00C8-\u00CF\u00D2-\u00D6\u00D9-\u00DC\u00E0-\u00E6\u00E8-\u00EF\u00F2-\u00F6\u00F9-\u00FC\u201A\u201E\u2020\u2026\u2030\u0152\u0153\u017D\u0178\u02C6\u2039\u20AC]/;
// ASCII latin letters (Indic scripts contain none)
const ASCII_WORD = /[A-Za-z]{2,}/;

let failures = 0;
const summary: string[] = [];

for (const loc of LOCALES) {
    const dict = parse(`${loc}.ts`);
    const keys = Object.keys(dict);

    // 1. key parity
    const missing = Object.keys(en).filter((k) => !(k in dict));
    const extra = keys.filter((k) => !(k in en));
    if (missing.length || extra.length) {
        failures++;
        summary.push(`${loc}: missing ${JSON.stringify(missing)} extra ${JSON.stringify(extra)}`);
    }

    // 2. encoding integrity (en-US is allowed to be ASCII)
    if (loc !== 'en-US') {
        const bad = Object.entries(dict).filter(([, v]) => MOJIBAKE.test(v));
        if (bad.length) {
            failures++;
            summary.push(`${loc}: mojibake in ${JSON.stringify(bad.map(([k]) => k))}`);
        }

        // 3. untranslated detection: value identical to the English source
        //    (only for values that are real ASCII words — proper nouns like
        //    "AI" legitimately stay the same)
        const same = Object.entries(dict).filter(([k, v]) => {
            const ev = en[k];
            return ev && v.trim() === ev.trim() && ASCII_WORD.test(ev) && !/^(AI|API|PDF|CSV|TXT|OK|ID)$/i.test(ev.trim());
        });
        if (same.length) {
            failures++;
            summary.push(`${loc}: untranslated ${JSON.stringify(same.map(([k]) => k))}`);
        }
    }
}

if (failures) {
    console.error(`locale parity: FAIL (${failures})`);
    for (const s of summary) console.error('  ' + s);
    process.exitCode = 1;
} else {
    console.log(`locale parity: PASS across ${LOCALES.length} locales, en-US has ${Object.keys(en).length} keys`);
}
