/**
 * Static Jyotish reference data used by the Kundali book. These are
 * standard, widely-published classical conventions (Parashari), not
 * provider data. Anything derived from them is software-generated and is
 * labelled as such in the book.
 */

const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
];

const GRAHAS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
const CLASSICAL_PLANETS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];

// Index (0-based) of each sign's ruling planet.
const SIGN_LORDS = [
  'Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury',
  'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter',
];

const EXALTATION = {
  Sun: 'Aries', Moon: 'Taurus', Mars: 'Capricorn', Mercury: 'Virgo',
  Jupiter: 'Cancer', Venus: 'Pisces', Saturn: 'Libra',
};
const DEBILITATION = {
  Sun: 'Libra', Moon: 'Scorpio', Mars: 'Cancer', Mercury: 'Pisces',
  Jupiter: 'Capricorn', Venus: 'Virgo', Saturn: 'Aries',
};
const OWN_SIGNS = {
  Sun: ['Leo'], Moon: ['Cancer'], Mars: ['Aries', 'Scorpio'],
  Mercury: ['Gemini', 'Virgo'], Jupiter: ['Sagittarius', 'Pisces'],
  Venus: ['Taurus', 'Libra'], Saturn: ['Capricorn', 'Aquarius'],
};

// Graha drishti: houses (counted from the planet's own house) that a
// planet aspects. Every planet aspects the 7th; Mars, Jupiter and Saturn
// have special aspects. Rahu/Ketu are given the 7th only (conventions for
// their special aspects differ between schools).
const ASPECT_OFFSETS = {
  Sun: [7], Moon: [7], Mercury: [7], Venus: [7], Rahu: [7], Ketu: [7],
  Mars: [4, 7, 8], Jupiter: [5, 7, 9], Saturn: [3, 7, 10],
};

const KENDRA = [1, 4, 7, 10];
const TRIKONA = [1, 5, 9];
const DUSTHANA = [6, 8, 12];

// Vimshottari: Mahadasha years per lord, and the fixed cycle order.
const VIMSHOTTARI_YEARS = {
  Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17,
};
const VIMSHOTTARI_ORDER = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];
const VIMSHOTTARI_TOTAL_YEARS = 120;

// Divisional charts offered by the provider (D1 comes from /planets/extended).
const DIVISIONAL_CHARTS = [
  { key: 'D2', endpoint: '/d2-chart-info' },
  { key: 'D3', endpoint: '/d3-chart-info' },
  { key: 'D4', endpoint: '/d4-chart-info' },
  { key: 'D5', endpoint: '/d5-chart-info' },
  { key: 'D6', endpoint: '/d6-chart-info' },
  { key: 'D7', endpoint: '/d7-chart-info' },
  { key: 'D8', endpoint: '/d8-chart-info' },
  { key: 'D9', endpoint: '/navamsa-chart-info' },
  { key: 'D10', endpoint: '/d10-chart-info' },
  { key: 'D11', endpoint: '/d11-chart-info' },
  { key: 'D12', endpoint: '/d12-chart-info' },
  { key: 'D16', endpoint: '/d16-chart-info' },
  { key: 'D20', endpoint: '/d20-chart-info' },
  { key: 'D24', endpoint: '/d24-chart-info' },
  { key: 'D27', endpoint: '/d27-chart-info' },
  { key: 'D30', endpoint: '/d30-chart-info' },
  { key: 'D40', endpoint: '/d40-chart-info' },
  { key: 'D45', endpoint: '/d45-chart-info' },
  { key: 'D60', endpoint: '/d60-chart-info' },
];

// Nadi by nakshatra index follows a fixed zig-zag: Adi, Madhya, Antya,
// Antya, Madhya, Adi, ... (repeating every 6 nakshatras).
function nadiForNakshatraIndex(i) {
  const group = Math.floor(i / 3);
  const pos = i % 3;
  const idx = group % 2 === 0 ? pos : 2 - pos;
  return ['Adi', 'Madhya', 'Antya'][idx];
}

module.exports = {
  SIGNS, GRAHAS, CLASSICAL_PLANETS, SIGN_LORDS, EXALTATION, DEBILITATION, OWN_SIGNS,
  ASPECT_OFFSETS, KENDRA, TRIKONA, DUSTHANA,
  VIMSHOTTARI_YEARS, VIMSHOTTARI_ORDER, VIMSHOTTARI_TOTAL_YEARS,
  DIVISIONAL_CHARTS, nadiForNakshatraIndex,
};
