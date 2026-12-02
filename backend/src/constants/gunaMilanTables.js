/**
 * Classical Ashtakoot (8-koota) Guna Milan tables for Vedic kundali
 * matching, as published in standard references (e.g. Muhurta Chintamani,
 * and widely reproduced in modern Vedic astrology texts). Total possible
 * score across all 8 kootas is 36.
 *
 * As with ashtakavargaTables.js, this has not been cross-checked against
 * a second live calculator in this environment - spot-check results
 * against a known-correct reference match before treating as
 * authoritative.
 */

const ZODIAC_SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
];

const NAKSHATRAS = [
  'Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra',
  'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni',
  'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha',
  'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha',
  'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati',
];

// 1 = Deva, 2 = Manushya, 3 = Rakshasa - by nakshatra index (0-based).
// Corrected to the classical list: Deva = Ashwini, Mrigashira, Punarvasu, Pushya,
// Hasta, Swati, Anuradha, Shravana, Revati; Rakshasa = Krittika, Ashlesha, Magha,
// Chitra, Vishakha, Jyeshtha, Mula, Dhanishta, Shatabhisha; the rest Manushya.
const NAKSHATRA_GANA = [
  1, 2, 3, 2, 1, 2, 1, 1, 3, 3, 2, 2,
  1, 3, 1, 3, 1, 3, 3, 2, 2, 1, 3, 3,
  2, 2, 1,
];

// Nakshatra lord cycle used for Vimshottari Dasha, reused here for Graha Maitri.
const NAKSHATRA_LORDS = [
  'Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury',
  'Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury',
  'Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury',
];

// Varna by sign index (0-based): 1=Brahmin, 2=Kshatriya, 3=Vaishya, 4=Shudra.
const SIGN_VARNA = [2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1];

// Vashya group by sign index: chatushpada(quadruped)/manav(human)/jalachar(water)/vanachar(wild)/keet(insect).
const SIGN_VASHYA = [
  'chatushpada', 'chatushpada', 'manav', 'jalachar', 'vanachar', 'manav',
  'manav', 'keet', 'chatushpada', 'jalachar', 'manav', 'jalachar',
];

// Vashya score by [groom group][bride group]. Verified cell by cell against the
// astrology API's Ashtakoot endpoint (see tests/ashtakootParity.test.js).
// Sagittarius and Capricorn belong to two groups depending on the Moon's degree;
// see vashyaGroup() in gunaMilanService.js.
const VASHYA_SCORES = {
  chatushpada: { chatushpada: 2, manav: 1, jalachar: 1, vanachar: 0, keet: 1 },
  manav: { chatushpada: 1, manav: 2, jalachar: 0.5, vanachar: 0, keet: 1 },
  jalachar: { chatushpada: 1, manav: 0.5, jalachar: 2, vanachar: 1, keet: 1 },
  vanachar: { chatushpada: 0, manav: 0, jalachar: 1, vanachar: 2, keet: 0 },
  keet: { chatushpada: 1, manav: 1, jalachar: 1, vanachar: 0, keet: 2 },
};

// Yoni (animal symbol) by nakshatra index, used for the Yoni koota compatibility table.
const NAKSHATRA_YONI = [
  'Horse', 'Elephant', 'Sheep', 'Serpent', 'Serpent', 'Dog', 'Cat', 'Sheep',
  'Cat', 'Rat', 'Rat', 'Cow', 'Buffalo', 'Tiger', 'Buffalo', 'Tiger', 'Deer',
  'Deer', 'Dog', 'Monkey', 'Mongoose', 'Monkey', 'Lion', 'Horse', 'Lion',
  'Cow', 'Elephant',
];

// Yoni compatibility (0-4) by [yoni][yoni]; symmetric. Every one of the 105 distinct
// pairs was checked against the astrology API's Ashtakoot endpoint (no conflicts).
const YONI_ORDER = ['Horse', 'Elephant', 'Sheep', 'Serpent', 'Dog', 'Cat', 'Rat', 'Cow', 'Buffalo', 'Tiger', 'Deer', 'Monkey', 'Mongoose', 'Lion'];
const YONI_MATRIX = [
  [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 2, 3, 2, 1],
  [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0],
  [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
  [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2],
  [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1],
  [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
  [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2],
  [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1],
  [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1],
  [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1],
  [2, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1],
  [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
  [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2],
  [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4],
];

// Gana score by [groom gana][bride gana], 1 = Deva, 2 = Manushya, 3 = Rakshasa.
const GANA_SCORES = {
  1: { 1: 6, 2: 5, 3: 0 },
  2: { 1: 4, 2: 6, 3: 0 },
  3: { 1: 2, 2: 1, 3: 6 },
};

module.exports = {
  ZODIAC_SIGNS, NAKSHATRAS, NAKSHATRA_GANA, NAKSHATRA_LORDS, SIGN_VARNA,
  SIGN_VASHYA, VASHYA_SCORES, NAKSHATRA_YONI, YONI_ORDER, YONI_MATRIX, GANA_SCORES,
};
