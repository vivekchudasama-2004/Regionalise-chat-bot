// Token lint (static): hex values in *.css must live in tokens.css only.
// Run: node --test tests/*.test.mjs  (no new deps)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const HEX = /#[0-9a-fA-F]{3,8}\b/g;

function cssFiles(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) cssFiles(p, out);
    else if (p.endsWith('.css')) out.push(p);
  }
  return out;
}

test('css hex lives in tokens.css only', () => {
  const violators = [];
  for (const f of cssFiles(root)) {
    if (f.endsWith('tokens.css')) continue;
    const hits = readFileSync(f, 'utf8').match(HEX);
    if (hits) violators.push(`${f}: ${[...new Set(hits)].join(', ')}`);
  }
  assert.deepEqual(violators, [], `hex outside tokens.css:\n${violators.join('\n')}`);
});
