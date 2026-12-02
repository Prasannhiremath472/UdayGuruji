const kundaliService = require('./kundaliService');
const bookProvider = require('../providers/astrology/kundaliBookProvider');
const { calculateGunaMilan } = require('./gunaMilanService');
const { canonicalNakshatra } = require('../utils/nakshatra');
const { birthInputFrom } = require('./kundaliBookService');
const logger = require('../utils/logger');

// Provider koota keys -> our koota names (the provider calls Bhakoot "rasi").
const PROVIDER_KOOTAS = {
  Varna: 'varna_kootam', Vashya: 'vasya_kootam', Tara: 'tara_kootam', Yoni: 'yoni_kootam',
  'Graha Maitri': 'graha_maitri_kootam', Gana: 'gana_kootam', Bhakoot: 'rasi_kootam', Nadi: 'nadi_kootam',
};

function flattenProviderScore(out) {
  if (!out) return null;
  return {
    totalScore: out.total_score,
    outOf: out.out_of,
    kootas: Object.fromEntries(Object.entries(PROVIDER_KOOTAS).map(([name, key]) => [
      name, out[key] ? { score: out[key].score, outOf: out[key].out_of } : null,
    ])),
  };
}

/**
 * Ashtakoot Gun Milan between the native of a saved kundali and a partner.
 * Scores come from the astrology API and from the local classical tables,
 * and the response says whether they agree. The partner's details are used
 * for this one calculation only - nothing about the partner is stored.
 */
async function compareWithPartner(id, access, partnerInput) {
  const kundali = await kundaliService.getKundaliById(id, access);
  const { location, result } = await kundaliService.computeAstrologyResult(partnerInput);

  // The native is the bride when female, otherwise the groom (a convention
  // the scoring needs; the koota scores are symmetric except Varna/Vashya).
  const nativeIsBride = kundali.gender === 'female';
  const moonDegree = (planets) => { const m = (planets || []).find((p) => p.planet === 'Moon'); return m ? Number(m.degree) : undefined; };
  const native = { moonSign: kundali.rashi, nakshatra: canonicalNakshatra(kundali.nakshatra), moonDegree: moonDegree(kundali.planets) };
  const partner = { moonSign: result.rashi, nakshatra: canonicalNakshatra(result.nakshatra), moonDegree: moonDegree(result.planets) };
  const groom = nativeIsBride ? partner : native;
  const bride = nativeIsBride ? native : partner;
  const local = calculateGunaMilan(groom, bride);

  const [year, month, date] = partnerInput.dateOfBirth.split('-').map(Number);
  const [hours, minutes] = partnerInput.timeOfBirth.split(':').map(Number);
  const partnerBirth = {
    year, month, date, hours, minutes, seconds: 0,
    latitude: location.latitude, longitude: location.longitude, utcOffsetHours: location.utcOffsetMinutes / 60,
  };
  const nativeBirth = birthInputFrom(kundali);

  let provider = null;
  try {
    const out = await bookProvider.getAshtakootScore(
      nativeIsBride ? nativeBirth : partnerBirth,
      nativeIsBride ? partnerBirth : nativeBirth
    );
    provider = flattenProviderScore(out);
  } catch (err) {
    logger.error(`Provider Ashtakoot score unavailable: ${err.message}`);
  }

  return {
    nativeRole: nativeIsBride ? 'bride' : 'groom',
    native,
    partner: {
      fullName: partnerInput.fullName,
      dateOfBirth: partnerInput.dateOfBirth,
      timeOfBirth: partnerInput.timeOfBirth,
      placeOfBirth: partnerInput.placeOfBirth,
      ...partner,
    },
    local: {
      totalScore: local.totalScore, maxScore: local.maxScore, verdict: local.verdict,
      kootas: local.kootas.map((k) => ({ name: k.name, score: k.score, maxScore: k.maxScore })),
      hasNadiDosha: local.hasNadiDosha, hasBhakootDosha: local.hasBhakootDosha,
    },
    provider,
    consistent: provider ? Math.round(provider.totalScore) === local.totalScore : null,
  };
}

module.exports = { compareWithPartner, flattenProviderScore };
