// Pure helpers for the Kundali book (no React): pagination planning,
// formatting and small astrology lookups. Kept dependency-free so they can
// be unit-tested with `node --test`.

export const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
];

export const GRAHAS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];

export const SIGN_LORDS = [
  'Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury',
  'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter',
];

export const VARGA_KEYS = [
  'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10', 'D11',
  'D12', 'D16', 'D20', 'D24', 'D27', 'D30', 'D40', 'D45', 'D60',
];

/** Splits an array into consecutive groups of `size` (last group may be shorter). */
export function chunk(items, size) {
  if (!Array.isArray(items) || size < 1) return [];
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Plans page numbers. Page 1 is the cover, then `frontPages` front-matter
 * pages (contents, about), then each chapter's pages in order. Returns the
 * table of contents (with starting page numbers) and the total page count.
 *
 * @param {number} frontPages pages before chapter 1, including the cover
 * @param {{id: string, pageCount: number}[]} chapters
 */
export function planBook(frontPages, chapters) {
  let next = frontPages + 1;
  const toc = [];
  for (const chapter of chapters) {
    if (chapter.pageCount < 1) continue;
    toc.push({ id: chapter.id, startPage: next, pageCount: chapter.pageCount });
    next += chapter.pageCount;
  }
  return { toc, totalPages: next - 1 };
}

const NAKSHATRAS = [
  'Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu', 'Pushya', 'Ashlesha',
  'Magha', 'Purva Phalguni', 'Uttara Phalguni', 'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha',
  'Jyeshtha', 'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha',
  'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati',
];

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

/**
 * The astrology provider spells some nakshatras differently from the names
 * used here ("Poorvaashaada" for Purva Ashadha, "Aaslesha" for Ashlesha).
 * Returns the canonical name for a provider spelling, or the input unchanged
 * when there is no clear single match (never guesses between near-ties).
 */
export function canonicalNakshatra(name) {
  if (!name) return name;
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
  const target = norm(name);
  const exact = NAKSHATRAS.find((n) => norm(n) === target);
  if (exact) return exact;
  const scored = NAKSHATRAS.map((n) => ({ n, d: editDistance(target, norm(n)) })).sort((a, b) => a.d - b.d);
  return scored[0].d <= 3 && scored[1].d - scored[0].d >= 2 ? scored[0].n : name;
}

/** Vimshottari lord of a (canonical) nakshatra: the nine lords repeat three times. */
export function nakshatraLord(canonicalName) {
  const i = NAKSHATRAS.indexOf(canonicalName);
  return i < 0 ? null : ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'][i % 9];
}

/** English ordinal: 1 -> "1st", 11 -> "11th". */
export function ordinalEn(n) {
  const v = Number(n);
  if (!Number.isInteger(v)) return n;
  const mod100 = v % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${v}th`;
  return `${v}${{ 1: 'st', 2: 'nd', 3: 'rd' }[v % 10] || 'th'}`;
}

/** Sign name -> 1..12 (0 if unknown). */
export function signNumber(name) {
  return SIGNS.indexOf(name) + 1;
}

/** "5.97" degrees -> "5°58′". */
export function formatDegree(deg) {
  const value = Number(deg);
  if (!Number.isFinite(value)) return '';
  let d = Math.floor(value);
  let m = Math.round((value - d) * 60);
  if (m === 60) { d += 1; m = 0; }
  return `${d}°${String(m).padStart(2, '0')}′`;
}

/** 330 -> "+05:30", -270 -> "-04:30". */
export function formatUtcOffset(minutes) {
  const m = Number(minutes);
  if (!Number.isFinite(m)) return '';
  const sign = m < 0 ? '-' : '+';
  const abs = Math.abs(m);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

/** "10:00:00" -> "10:00". */
export function formatTime(value) {
  return String(value || '').slice(0, 5);
}

/** Normalises a yoga/dosha name to the i18n key: "Mangal Dosha (Manglik)" -> "mangaldosha". */
export function nameKey(name) {
  return String(name || '').replace(/\(.*?\)/g, '').toLowerCase().replace(/[^a-z]/g, '');
}

/** Whole-sign house -> sign number (1..12) given the Lagna sign number. */
export function houseSignNumber(ascSign, house) {
  return ((ascSign - 1 + house - 1) % 12) + 1;
}

/**
 * Cell layout for the South Indian chart: sign number -> [column, row] on a
 * 4x4 grid (signs are fixed; Pisces is top-left, going clockwise).
 */
export const SOUTH_CELLS = {
  12: [0, 0], 1: [1, 0], 2: [2, 0], 3: [3, 0],
  11: [0, 1], 4: [3, 1],
  10: [0, 2], 5: [3, 2],
  9: [0, 3], 8: [1, 3], 7: [2, 3], 6: [3, 3],
};

/**
 * Groups planets by sign number for chart drawing.
 * planets: [{ planet, sign (number), retrograde }]
 */
export function planetsBySign(planets) {
  const map = {};
  for (const p of planets || []) {
    if (!p.sign) continue;
    if (!map[p.sign]) map[p.sign] = [];
    map[p.sign].push({ planet: p.planet, retrograde: Boolean(p.retrograde) });
  }
  return map;
}
