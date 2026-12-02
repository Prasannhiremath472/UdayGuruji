const {
  ZODIAC_SIGNS, NAKSHATRAS, NAKSHATRA_GANA, SIGN_VARNA, SIGN_VASHYA, VASHYA_SCORES,
  NAKSHATRA_YONI, YONI_ORDER, YONI_MATRIX, GANA_SCORES,
} = require('../constants/gunaMilanTables');
const { SIGN_LORDS, nadiForNakshatraIndex } = require('../constants/bookConstants');
const { naturalRelation } = require('../constants/planetaryFriendship');
const { canonicalNakshatra } = require('../utils/nakshatra');

function nakIndex(name) {
  // Accept the provider's spellings ("Poorvaashaada") as well as our canonical names.
  return NAKSHATRAS.indexOf(canonicalNakshatra(name));
}

/**
 * Varna Koota (max 1): 1 point when the groom's Varna is equal to or higher
 * than the bride's (Brahmin > Kshatriya > Vaishya > Shudra), else 0.
 * SIGN_VARNA numbers Brahmin = 1 ... Shudra = 4, so lower is higher.
 */
function varnaKoota(groomSignIdx, brideSignIdx) {
  const score = SIGN_VARNA[groomSignIdx] <= SIGN_VARNA[brideSignIdx] ? 1 : 0;
  return { name: 'Varna', maxScore: 1, score, description: 'Spiritual and work compatibility.' };
}

/**
 * Vashya group of a Moon placement. Most signs have one group, but two are
 * split by the Moon's degree: Sagittarius is Manav below 15 degrees and
 * Chatushpada above; Capricorn is Chatushpada below 15 and Jalachar above.
 * When the degree is unknown the nakshatra is used (Sagittarius: Mula is in the
 * first half, Purva/Uttara Ashadha mostly in the second; Capricorn: Uttara
 * Ashadha is in the first half, Shravana mostly in the second, Dhanishta in the
 * second) - exact only when the degree is supplied.
 */
function vashyaGroup(signIdx, degree, nakshatraIdx) {
  const sign = ZODIAC_SIGNS[signIdx];
  const hasDegree = Number.isFinite(degree);
  if (sign === 'Sagittarius') {
    if (hasDegree) return degree < 15 ? 'manav' : 'chatushpada';
    return NAKSHATRAS[nakshatraIdx] === 'Mula' ? 'manav' : 'chatushpada';
  }
  if (sign === 'Capricorn') {
    if (hasDegree) return degree < 15 ? 'chatushpada' : 'jalachar';
    return NAKSHATRAS[nakshatraIdx] === 'Uttara Ashadha' ? 'chatushpada' : 'jalachar';
  }
  return SIGN_VASHYA[signIdx];
}

/**
 * Vashya Koota (max 2): mutual attraction by the Vashya group of each Moon
 * sign (chatushpada, manav, jalachar, vanachar, keet), from the 5x5 table.
 */
function vashyaKoota(groomSignIdx, brideSignIdx, groomDegree, brideDegree, groomNakIdx, brideNakIdx) {
  const score = VASHYA_SCORES[vashyaGroup(groomSignIdx, groomDegree, groomNakIdx)][vashyaGroup(brideSignIdx, brideDegree, brideNakIdx)];
  return { name: 'Vashya', maxScore: 2, score, description: 'Mutual control and attraction in the relationship.' };
}

/**
 * Tara Koota (max 3): counted distance between the two Nakshatras in
 * groups of 9, mapped to a 1-9 Tara number; certain Taras are favorable.
 */
function taraKoota(groomNakIdx, brideNakIdx) {
  const countForward = (from, to) => (((to - from + 27) % 27) + 1);
  const taraFrom = (count) => ((count - 1) % 9) + 1;

  const groomToBride = taraFrom(countForward(groomNakIdx, brideNakIdx));
  const brideToGroom = taraFrom(countForward(brideNakIdx, groomNakIdx));

  // Vipat (3), Pratyak (5) and Vadha (7) are unfavourable; so is Janma (1), which only
  // arises as (1, 1), i.e. the same nakshatra or one exactly nine apart.
  const unfavorableTaras = new Set([1, 3, 5, 7]);
  const bothFavorable = !unfavorableTaras.has(groomToBride) && !unfavorableTaras.has(brideToGroom);
  const oneFavorable = !unfavorableTaras.has(groomToBride) || !unfavorableTaras.has(brideToGroom);

  const score = bothFavorable ? 3 : oneFavorable ? 1.5 : 0;
  return { name: 'Tara', maxScore: 3, score, description: 'Birth-star compatibility and general wellbeing.' };
}

/**
 * Yoni Koota (max 4): animal-symbol compatibility, from the 14x14 table.
 */
function yoniKoota(groomNakIdx, brideNakIdx) {
  const score = YONI_MATRIX[YONI_ORDER.indexOf(NAKSHATRA_YONI[groomNakIdx])][YONI_ORDER.indexOf(NAKSHATRA_YONI[brideNakIdx])];
  return { name: 'Yoni', maxScore: 4, score, description: 'Sexual and physical compatibility.' };
}

/**
 * Graha Maitri Koota (max 5): mutual natural friendship of the two Moon-sign
 * lords. Same lord or two friends 5; friend + neutral 4; two neutrals 3;
 * friend + enemy 1; neutral + enemy 0.5; two enemies 0.
 */
function grahaMaitriKoota(groomSignIdx, brideSignIdx) {
  const groomLord = SIGN_LORDS[groomSignIdx];
  const brideLord = SIGN_LORDS[brideSignIdx];
  const toBride = naturalRelation(groomLord, brideLord);
  const toGroom = naturalRelation(brideLord, groomLord);
  const rank = [toBride, toGroom].sort().join('+');

  const scores = {
    'self+self': 5, 'friend+friend': 5, 'friend+neutral': 4, 'neutral+neutral': 3,
    'enemy+friend': 1, 'enemy+neutral': 0.5, 'enemy+enemy': 0,
  };
  const score = groomLord === brideLord ? 5 : scores[rank];
  return { name: 'Graha Maitri', maxScore: 5, score, description: 'Mental compatibility and intellectual rapport.' };
}

/**
 * Gana Koota (max 6): temperament group (Deva/Manushya/Rakshasa), scored by
 * [groom gana][bride gana].
 */
function ganaKoota(groomNakIdx, brideNakIdx) {
  const score = GANA_SCORES[NAKSHATRA_GANA[groomNakIdx]][NAKSHATRA_GANA[brideNakIdx]];
  return { name: 'Gana', maxScore: 6, score, description: 'Temperament and behavioral compatibility.' };
}

/**
 * Bhakoot Koota (max 7): compatibility by the distance between Moon
 * signs. Certain sign-distance pairs (2/12, 6/8, 5/9 from each other)
 * are classically considered inauspicious (Bhakoot dosha).
 */
function bhakootKoota(groomSignIdx, brideSignIdx) {
  const distance = (((brideSignIdx - groomSignIdx + 12) % 12) + 1);
  const inauspiciousDistances = new Set([2, 12, 6, 8, 5, 9]);
  const score = inauspiciousDistances.has(distance) ? 0 : 7;
  return { name: 'Bhakoot', maxScore: 7, score, description: 'Emotional, financial, and family-life compatibility.' };
}

/**
 * Nadi Koota (max 8): each nakshatra belongs to one of three Nadis (Adi, Madhya,
 * Antya) in the zig-zag pattern Adi, Madhya, Antya, Antya, Madhya, Adi, ...
 * Two people with the same Nadi get 0 (Nadi Dosha), otherwise 8.
 */
function nadiKoota(groomNakIdx, brideNakIdx) {
  const score = nadiForNakshatraIndex(groomNakIdx) === nadiForNakshatraIndex(brideNakIdx) ? 0 : 8;
  return { name: 'Nadi', maxScore: 8, score, description: 'Health and genetic compatibility for progeny.' };
}

/**
 * Computes the full classical Ashtakoot (36-point) Guna Milan between two
 * people's Moon sign + Nakshatra. Both inputs: { moonSign, nakshatra, moonDegree? }.
 * moonDegree (0-30, the Moon's degree within its sign) makes Vashya exact for
 * Sagittarius and Capricorn Moons. Scores reproduce the astrology API's
 * Ashtakoot endpoint (tests/ashtakootParity.test.js).
 */
function calculateGunaMilan(groom, bride) {
  const groomSignIdx = ZODIAC_SIGNS.indexOf(groom.moonSign);
  const brideSignIdx = ZODIAC_SIGNS.indexOf(bride.moonSign);
  const groomNakIdx = nakIndex(groom.nakshatra);
  const brideNakIdx = nakIndex(bride.nakshatra);

  const kootas = [
    varnaKoota(groomSignIdx, brideSignIdx),
    vashyaKoota(groomSignIdx, brideSignIdx, groom.moonDegree, bride.moonDegree, groomNakIdx, brideNakIdx),
    taraKoota(groomNakIdx, brideNakIdx),
    yoniKoota(groomNakIdx, brideNakIdx),
    grahaMaitriKoota(groomSignIdx, brideSignIdx),
    ganaKoota(groomNakIdx, brideNakIdx),
    bhakootKoota(groomSignIdx, brideSignIdx),
    nadiKoota(groomNakIdx, brideNakIdx),
  ];

  const totalScore = kootas.reduce((sum, k) => sum + k.score, 0);
  const maxScore = kootas.reduce((sum, k) => sum + k.maxScore, 0);

  let verdict;
  if (totalScore >= 28) verdict = 'Excellent match';
  else if (totalScore >= 21) verdict = 'Good match';
  else if (totalScore >= 18) verdict = 'Average match - consider other factors';
  else verdict = 'Not recommended by classical Guna Milan scoring alone';

  const hasNadiDosha = kootas.find((k) => k.name === 'Nadi').score === 0;
  const hasBhakootDosha = kootas.find((k) => k.name === 'Bhakoot').score === 0;

  return { kootas, totalScore, maxScore, verdict, hasNadiDosha, hasBhakootDosha };
}

module.exports = { calculateGunaMilan, vashyaGroup };
