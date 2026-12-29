import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANGUAGES, STRINGS, translate } from '../src/i18n.js';

// Every registered language has a dictionary and vice versa.
assert.deepEqual(Object.keys(STRINGS).sort(), Object.keys(LANGUAGES).sort());

// Full key parity with English, no empty strings.
const base = Object.keys(STRINGS.en).sort();
for (const [lang, dict] of Object.entries(STRINGS)) {
  assert.deepEqual(Object.keys(dict).sort(), base, `${lang} key parity`);
  for (const [key, value] of Object.entries(dict)) {
    assert.ok(typeof value === 'string' && value.trim(), `${lang}:${key} non-empty`);
  }
}

// Arabic is RTL, the rest LTR.
assert.equal(LANGUAGES.ar.dir, 'rtl');
for (const lang of ['en', 'fr', 'de', 'es', 'it']) assert.equal(LANGUAGES[lang].dir, 'ltr');

// Fallback: unknown language/key degrades gracefully.
assert.equal(translate('xx', 'nav.monitor'), STRINGS.en['nav.monitor']);
assert.equal(translate('fr', 'no.such.key'), 'no.such.key');

// Every data-i18n* key used in index.html exists in the dictionary.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const used = [...html.matchAll(/data-i18n(?:-html|-aria)?="([^"]+)"/g)].map((m) => m[1]);
assert.ok(used.length > 40, 'index.html is annotated');
for (const key of used) assert.ok(key in STRINGS.en, `missing key: ${key}`);

// The selector offers exactly the registered languages.
const options = [...html.matchAll(/<option value="([a-z]{2})">/g)].map((m) => m[1]);
assert.deepEqual(options.sort(), Object.keys(LANGUAGES).sort());

console.log(`i18n tests passed (${Object.keys(LANGUAGES).length} languages, ${base.length} keys each).`);
