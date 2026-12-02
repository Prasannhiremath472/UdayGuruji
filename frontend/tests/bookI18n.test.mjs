import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = (l) => JSON.parse(readFileSync(new URL(`../src/i18n/book/${l}.json`, import.meta.url), 'utf8'));
const en = load('en');
const hi = load('hi');
const mr = load('mr');

function keys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]);
}
function leaves(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? leaves(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]]);
}
const vars = (s) => (String(s).match(/\{\{\s*\w+\s*\}\}/g) || []).map((x) => x.replace(/\s/g, '')).sort();

for (const [name, lang] of [['hi', hi], ['mr', mr]]) {
  test(`${name}: has exactly the same keys as English`, () => {
    assert.deepEqual(keys(lang).sort(), keys(en).sort());
  });

  test(`${name}: every string is non-empty and keeps the same {{placeholders}}`, () => {
    const enMap = Object.fromEntries(leaves(en));
    for (const [key, value] of leaves(lang)) {
      assert.ok(String(value).trim().length > 0, `${name}.${key} is empty`);
      assert.deepEqual(vars(value), vars(enMap[key]), `${name}.${key} placeholders differ`);
    }
  });

  test(`${name}: translated text actually uses Devanagari`, () => {
    const devanagari = /[ऀ-ॿ]/;
    const sample = ['cover.title', 'ch.birth', 'tone.positive', 'remedies.intro'];
    const map = Object.fromEntries(leaves(lang));
    for (const k of sample) assert.match(map[k], devanagari, `${name}.${k}`);
  });
}

test('every planet, sign-independent table covers all nine grahas and 12 houses', () => {
  for (const lang of [en, hi, mr]) {
    for (const p of ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu']) {
      assert.ok(lang.planetThemes[p], `planetThemes.${p}`);
      assert.ok(lang.remedyPlanet[p].mantra, `remedyPlanet.${p}`);
      assert.ok(lang.abbr[p], `abbr.${p}`);
    }
    for (let h = 1; h <= 12; h += 1) {
      assert.ok(lang.houseThemes[h] && lang.houseName[h], `house ${h}`);
    }
    assert.equal(Object.keys(lang.varga).length, 19);
  }
});
