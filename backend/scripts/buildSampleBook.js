/**
 * Builds a complete sample kundali + book dataset from the LIVE provider
 * for a generic birth (no personal data) and writes it to
 * tests/fixtures/sampleKundali.json. Used to render the sample PDF and to
 * check the book layout against realistic data.
 *
 * Usage (from backend/):  node scripts/buildSampleBook.js [path-to-env-file]
 * Uses the provider quota (~40 calls). Does not touch the database.
 */
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const envFile = process.argv[2] || path.join(__dirname, '..', '.env');
Object.assign(process.env, dotenv.parse(fs.readFileSync(envFile)));

const { getAstrologyProvider } = require('../src/providers/astrology');
const { calculateAshtakavarga, calculateDoshas, calculateYogas, calculateTransits } = require('../src/services/vedicCalculationService');
const kundaliService = require('../src/services/kundaliService');
const bookService = require('../src/services/kundaliBookService');

const BIRTH = {
  year: 1990, month: 1, date: 1, hours: 10, minutes: 0, seconds: 0,
  latitude: 28.6139, longitude: 77.209, utcOffsetHours: 5.5,
};

function flattenDashas(tree) {
  const rows = [];
  let id = 0;
  const walk = (nodes, parentId, level) => {
    for (const n of nodes || []) {
      id += 1;
      const myId = id;
      rows.push({ id: myId, dasha_level: level, planet: n.planet, start_date: n.startDate, end_date: n.endDate, parent_dasha_id: parentId });
      walk(n.children, myId, level + 1);
    }
  };
  walk(tree, null, 1);
  return rows;
}

(async () => {
  const provider = getAstrologyProvider();
  const result = await provider.generateKundali(BIRTH);
  const doshas = calculateDoshas(result.planets);
  const yogas = calculateYogas(result.planets);
  const ashtakavarga = calculateAshtakavarga(result.planets, result.lagna);

  const kundali = {
    id: 1,
    full_name: 'Sample Native',
    gender: 'male',
    date_of_birth: '1990-01-01',
    time_of_birth: '10:00:00',
    place_of_birth: 'New Delhi, India',
    latitude: '28.613900',
    longitude: '77.209000',
    timezone: 'Asia/Kolkata',
    utc_offset_minutes: 330,
    ayanamsa: 'Lahiri',
    language_preference: 'en',
    lagna: result.lagna,
    rashi: result.rashi,
    nakshatra: result.nakshatra,
    nakshatra_pada: result.nakshatraPada,
    personality_summary: null,
    status: 'completed',
    created_at: new Date().toISOString(),
    planets: result.planets.map((p, i) => ({
      id: i + 1, planet: p.planet, sign: p.sign, degree: p.degree, house: p.house,
      nakshatra: p.nakshatra, nakshatra_pada: p.nakshatraPada, retrograde: p.retrograde ? 1 : 0,
    })),
    charts: Object.entries(result.divisionalCharts).map(([chart_type, json], i) => ({ id: i + 1, chart_type, chart_json: json })),
    dashas: flattenDashas(result.vimshottariDasha),
    yogas: yogas.map((y, i) => ({ id: i + 1, yoga_name: y.name, description: y.description, ai_explanation: null })),
    doshas: doshas.map((d, i) => ({ id: i + 1, dosha_name: d.name, present: d.present ? 1 : 0, description: d.description, ai_explanation: null })),
    ashtakavarga: ashtakavarga.map((a, i) => ({ id: i + 1, planet: a.planet, house: a.house, points: a.points })),
  };

  // Transits without a database: current sky against the natal lagna.
  kundaliService.getTransitsForKundali = async () => {
    const now = new Date();
    const current = await provider.generateKundali({
      year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, date: now.getUTCDate(),
      hours: now.getUTCHours(), minutes: now.getUTCMinutes(), seconds: 0,
      latitude: BIRTH.latitude, longitude: BIRTH.longitude, utcOffsetHours: BIRTH.utcOffsetHours,
    });
    return { generatedAt: now.toISOString(), transits: calculateTransits(current.planets, kundali.lagna) };
  };

  const book = await bookService.buildBook(kundali);
  const out = path.join(__dirname, '..', 'tests', 'fixtures', 'sampleKundali.json');
  fs.writeFileSync(out, JSON.stringify({ kundali, book }, null, 1));

  const p = book.provider;
  console.log('charts:', p.charts.status, Object.keys(p.charts.data).length, 'missing', JSON.stringify(p.charts.missing));
  console.log('shadbala:', p.shadbala.status, p.shadbala.reason || '');
  console.log('dashaNow:', p.dashaNow.status, p.dashaNow.reason || '');
  console.log('panchang:', p.panchang.status, p.panchang.reason || '');
  console.log('transits:', book.calculated.transits.status);
  console.log('validation:', JSON.stringify(book.meta.validation));
  console.log('written', out, fs.statSync(out).size, 'bytes');
  process.exit(0);
})().catch((err) => { console.error('FAILED', err.message); process.exit(1); });
