const { NAKSHATRAS } = require('../constants/gunaMilanTables');

function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

const norm = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');

/**
 * The astrology provider spells some nakshatras differently from the names
 * used in our tables ("Poorvaashaada" for Purva Ashadha, "Aaslesha" for
 * Ashlesha). Returns the canonical name, or the input unchanged when there
 * is no clear single match (it never guesses between near-ties).
 */
function canonicalNakshatra(name) {
  if (!name) return name;
  const target = norm(name);
  const exact = NAKSHATRAS.find((n) => norm(n) === target);
  if (exact) return exact;
  const scored = NAKSHATRAS.map((n) => ({ n, d: editDistance(target, norm(n)) })).sort((a, b) => a.d - b.d);
  return scored[0].d <= 3 && scored[1].d - scored[0].d >= 2 ? scored[0].n : name;
}

module.exports = { canonicalNakshatra };
