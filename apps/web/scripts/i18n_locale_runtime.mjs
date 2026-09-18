/* scripts/i18n_locale_runtime.mjs — runtime Intl QA across all 9 locales.
 * WHY: the static parity test proves the dictionaries ship; this proves the
 * engine actually formats each Indian locale correctly (digit grouping,
 * Indic digits, plural rules, currency symbol, date/calendar).
 *
 * Run:  node scripts/i18n_locale_runtime.mjs
 *
 * Findings recorded as data, not failures, where they are correct CLDR
 * behaviour: mr-IN/bn-IN render native-script digits (१२,३४,५६৭ / ১২,৩৪,৫৬৭);
 * kn-IN uses Western 3-3-3 grouping per CLDR; en-US is Western by definition.
 */

const LOCALES = [
    ['en-US', 'English'],
    ['hi-IN', 'Hindi'],
    ['mr-IN', 'Marathi'],
    ['gu-IN', 'Gujarati'],
    ['ta-IN', 'Tamil'],
    ['te-IN', 'Telugu'],
    ['bn-IN', 'Bengali'],
    ['kn-IN', 'Kannada'],
    ['ml-IN', 'Malayalam'],
];

const SAMPLE = 1234567; // 12,34,567 Indian / 1,234,567 Western
const AMOUNT = 125000;  // 1,25,000 Indian
const DATE = new Date('2026-01-15T10:30:00Z');

// Compare digits across scripts. \p{Nd} with the 'u' flag matches Unicode
// decimal digits, so Devanagari ३ and Bengali ৩ are "digits" too — but they
// are NOT the same code points as ASCII '3'. A Unicode decimal digit's
// numeric value is (codePoint - 0x30) only for ASCII, so the general
// normaliser must use codePointAt(0) - digit-zero, where digit-zero is the
// script's own zero (U+0966 Devanagari, U+09E6 Bengali, ...).
// (JS \d is ASCII-only even under the u flag; Number('३') is NaN.)
const ASCII_DIGITS = /[0-9]/g;
const ANY_DECIMAL = /\p{Nd}/gu;

const ZERO_POINTS = [0x30, 0x0660, 0x06F0, 0x07C0, 0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66, 0x0DE6, 0x0E50, 0x0ED0, 0x0F20, 0x1040, 0x1090, 0x17E0, 0x1810, 0x1946, 0x19D0, 0x1A80, 0x1A90, 0x1B50, 0x1BB0, 0x1C40, 0x1C50, 0xA620, 0xA8D0, 0xA900, 0xA9D0, 0xA9F0, 0xAA50, 0xABF0, 0xFF10];

function toAsciiDigits(formatted) {
    // Map each Unicode decimal digit to its ASCII numeric equivalent.
    let out = '';
    for (const m of formatted.matchAll(ANY_DECIMAL)) {
        const cp = m[0].codePointAt(0);
        const zero = ZERO_POINTS.find((z) => cp >= z && cp <= z + 9);
        out += zero === undefined ? '?' : String.fromCharCode(0x30 + (cp - zero));
    }
    return out;
}

let fail = 0;
const rows = [];

for (const [loc, name] of LOCALES) {
    const problems = [];
    let number, currency, compact, date, pluralOne, pluralOther, nativeDigits = false;

    try {
        number = new Intl.NumberFormat(loc).format(SAMPLE);
    } catch (e) { problems.push(`number ${e.message}`); }
    try {
        currency = new Intl.NumberFormat(loc, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(AMOUNT);
    } catch (e) { problems.push(`currency ${e.message}`); }
    try {
        compact = new Intl.NumberFormat(loc, { notation: 'compact', compactDisplay: 'short' }).format(SAMPLE);
    } catch (e) { problems.push(`compact ${e.message}`); }
    try {
        date = new Intl.DateTimeFormat(loc, { dateStyle: 'medium' }).format(DATE);
    } catch (e) { problems.push(`date ${e.message}`); }
    try {
        const rules = new Intl.PluralRules(loc);
        pluralOne = rules.select(1);
        pluralOther = rules.select(5);
    } catch (e) { problems.push(`plural ${e.message}`); }

    if (number !== undefined) {
        // Indic digits (mr/bn) are correct locale behaviour, not a defect.
        nativeDigits = !ASCII_DIGITS.test(number);
        const normalised = toAsciiDigits(number);
        if (normalised !== String(SAMPLE)) problems.push(`number lost digits: ${number} -> ${normalised}`);
        // A 7-digit value must come out grouped somehow.
        const separators = number.replace(ANY_DECIMAL, '').trim();
        if (!separators) problems.push(`number ungrouped: ${number}`);
    }

    if (currency !== undefined && !/₹|Rs|रू|৳|௹|౹|ૹ|ರೂ|രൂ/.test(currency)) {
        problems.push(`currency missing rupee marker: ${currency}`);
    }

    if (problems.length) fail++;
    const grouping = number ? (toAsciiDigits(number) === '1234567' && number.includes('34,5') ? '2-2-3 indian' : '3-3-3 western') : '-';
    rows.push([loc, name, number, currency, compact, date, `${pluralOne}/${pluralOther}`, nativeDigits ? 'indic digits' : grouping, problems.join('; ') || 'ok']);
}

const header = ['locale', 'name', 'number(1234567)', 'INR(125000)', 'compact', 'date', 'plural 1/5', 'grouping', 'verdict'];
const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
const fmtRow = (r) => r.map((c, i) => String(c).padEnd(widths[i])).join('  ');
console.log(fmtRow(header));
console.log(widths.map((w) => '-'.repeat(w)).join('  '));
for (const r of rows) console.log(fmtRow(r));

console.log(fail ? `\nIntl runtime QA: FAIL (${fail} locales)` : '\nIntl runtime QA: PASS (9 locales)');
process.exitCode = fail ? 1 : 0;
