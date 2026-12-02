import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chunk, planBook, signNumber, formatDegree, formatUtcOffset, formatTime, nameKey,
  houseSignNumber, planetsBySign, SOUTH_CELLS, VARGA_KEYS, SIGNS,
} from '../src/book/bookUtils.js';

test('chunk splits into groups and handles edge cases', () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunk([], 3), []);
  assert.deepEqual(chunk([1], 0), []);
  assert.deepEqual(chunk(null, 2), []);
});

test('planBook numbers chapters consecutively after the front matter', () => {
  const plan = planBook(3, [
    { id: 'a', pageCount: 1 },
    { id: 'b', pageCount: 4 },
    { id: 'skipped', pageCount: 0 },
    { id: 'c', pageCount: 2 },
  ]);
  assert.deepEqual(plan.toc, [
    { id: 'a', startPage: 4, pageCount: 1 },
    { id: 'b', startPage: 5, pageCount: 4 },
    { id: 'c', startPage: 9, pageCount: 2 },
  ]);
  assert.equal(plan.totalPages, 10);
});

test('planBook with no chapters is just the front matter', () => {
  assert.deepEqual(planBook(3, []), { toc: [], totalPages: 3 });
});

test('formatting helpers', () => {
  assert.equal(formatDegree(5.971), '5°58′');
  assert.equal(formatDegree(29.9999), '30°00′');
  assert.equal(formatDegree('x'), '');
  assert.equal(formatUtcOffset(330), '+05:30');
  assert.equal(formatUtcOffset(-270), '-04:30');
  assert.equal(formatTime('10:00:00'), '10:00');
});

test('nameKey maps names to i18n keys', () => {
  assert.equal(nameKey('Mangal Dosha (Manglik)'), 'mangaldosha');
  assert.equal(nameKey('Chandra-Mangal Yoga'), 'chandramangalyoga');
  assert.equal(nameKey('Kaal Sarp Dosha'), 'kaalsarpdosha');
  assert.equal(nameKey('ruchakaYoga'), 'ruchakayoga');
});

test('sign helpers', () => {
  assert.equal(signNumber('Aries'), 1);
  assert.equal(signNumber('Pisces'), 12);
  assert.equal(signNumber('Nope'), 0);
  assert.equal(houseSignNumber(11, 1), 11);
  assert.equal(houseSignNumber(11, 3), 1); // Aquarius lagna: 3rd house is Aries
  assert.equal(houseSignNumber(12, 2), 1);
});

test('South Indian layout places all 12 signs in distinct border cells of a 4x4 grid', () => {
  const cells = Object.values(SOUTH_CELLS).map(([c, r]) => `${c},${r}`);
  assert.equal(new Set(cells).size, 12);
  for (const [c, r] of Object.values(SOUTH_CELLS)) {
    assert.ok(c === 0 || c === 3 || r === 0 || r === 3, 'on the border');
  }
  assert.deepEqual(SOUTH_CELLS[12], [0, 0]); // Pisces top-left
  assert.deepEqual(SOUTH_CELLS[1], [1, 0]); // Aries next to it
  assert.equal(Object.keys(SOUTH_CELLS).length, SIGNS.length);
});

test('planetsBySign groups planets and keeps retrograde flags', () => {
  const map = planetsBySign([
    { planet: 'Sun', sign: 5 }, { planet: 'Mercury', sign: 5, retrograde: true }, { planet: 'Moon', sign: 0 },
  ]);
  assert.deepEqual(map, { 5: [{ planet: 'Sun', retrograde: false }, { planet: 'Mercury', retrograde: true }] });
});

test('there are 19 divisional charts and D1 is not among them', () => {
  assert.equal(VARGA_KEYS.length, 19);
  assert.ok(!VARGA_KEYS.includes('D1'));
});

import { canonicalNakshatra, ordinalEn } from '../src/book/bookUtils.js';

test('canonicalNakshatra maps provider spellings and leaves unknown names alone', () => {
  assert.equal(canonicalNakshatra('Poorvaashaada'), 'Purva Ashadha');
  assert.equal(canonicalNakshatra('Aaslesha'), 'Ashlesha');
  assert.equal(canonicalNakshatra('Dhanishta'), 'Dhanishta');
  assert.equal(canonicalNakshatra('Purva Phalguni'), 'Purva Phalguni');
  assert.equal(canonicalNakshatra('Uttara Phalguni'), 'Uttara Phalguni');
  assert.equal(canonicalNakshatra('Totally Unknown Star'), 'Totally Unknown Star');
  assert.equal(canonicalNakshatra(''), '');
});

test('ordinalEn', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 112].map(ordinalEn),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '112th']);
});
