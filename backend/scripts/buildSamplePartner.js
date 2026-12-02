/**
 * Adds a live partner Gun Milan result ("partnerMatch") to the sample
 * fixture, for rendering the sample book. Uses ~5 provider calls and no
 * database or geocoder (fixed coordinates).
 *
 * Usage (from backend/):  node scripts/buildSamplePartner.js [env-file]
 */
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

Object.assign(process.env, dotenv.parse(fs.readFileSync(process.argv[2] || path.join(__dirname, '..', '.env'))));

const { getAstrologyProvider } = require('../src/providers/astrology');
const kundaliService = require('../src/services/kundaliService');
const { compareWithPartner } = require('../src/services/kundaliBookMatchService');

const file = path.join(__dirname, '..', 'tests', 'fixtures', 'sampleKundali.json');
const fixture = JSON.parse(fs.readFileSync(file, 'utf8'));
const partner = { fullName: 'Sample Partner', dateOfBirth: '1992-06-15', timeOfBirth: '08:30', placeOfBirth: 'Mumbai, India' };

kundaliService.getKundaliById = async () => fixture.kundali;
kundaliService.computeAstrologyResult = async () => {
  const location = { latitude: 19.076, longitude: 72.8777, utcOffsetMinutes: 330 };
  const result = await getAstrologyProvider().generateKundali({
    year: 1992, month: 6, date: 15, hours: 8, minutes: 30, seconds: 0,
    latitude: location.latitude, longitude: location.longitude, utcOffsetHours: 5.5,
  });
  return { location, result };
};

compareWithPartner(1, { isAuthenticated: true }, partner)
  .then((match) => {
    fixture.partnerMatch = match;
    fs.writeFileSync(file, JSON.stringify(fixture, null, 1));
    console.log('role', match.nativeRole, '| local', match.local.totalScore, '| provider', match.provider && match.provider.totalScore, '| consistent', match.consistent);
    console.log(JSON.stringify(match.local.kootas.map((k) => `${k.name}:${k.score}`)), JSON.stringify(match.provider && Object.entries(match.provider.kootas).map(([k, v]) => `${k}:${v && v.score}`)));
    process.exit(0);
  })
  .catch((err) => { console.error('FAILED', err.message); process.exit(1); });
