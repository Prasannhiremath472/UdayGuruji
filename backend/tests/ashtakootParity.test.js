const { calculateGunaMilan } = require('../src/services/gunaMilanService');
const { NAKSHATRAS } = require('../src/constants/gunaMilanTables');
const samples = require('./fixtures/ashtakootSamples.json');

/**
 * 150 random bride/groom pairs recorded from the astrology API's Ashtakoot
 * endpoint (together with the Moon sign and nakshatra it used for each person).
 * Gun Milan in this app must reproduce the API koota by koota, so the site's
 * Matching, the Kundali book and the API all give the same answer.
 *
 * Two samples report star number 28 (the API's extra "Abhijit" slot), which
 * the 27-nakshatra system used here has no equivalent for; they are skipped.
 */
const comparable = samples.filter((s) => s.groom.star <= 27 && s.bride.star <= 27);

describe('Gun Milan parity with the astrology API', () => {
  it('has a meaningful sample', () => {
    expect(comparable.length).toBeGreaterThanOrEqual(140);
  });

  const KOOTAS = ['Varna', 'Vashya', 'Tara', 'Yoni', 'Graha Maitri', 'Gana', 'Bhakoot', 'Nadi'];

  // Sagittarius and Capricorn Moons are split between two Vashya groups by degree, and the
  // recorded samples carry no degree. Those pairs are covered by the degree-rule tests below.
  const splitSign = (s) => ['Sagittarius', 'Capricorn'].includes(s.groom.sign) || ['Sagittarius', 'Capricorn'].includes(s.bride.sign);

  it.each(KOOTAS)('%s matches the API on every sampled pair', (koota) => {
    const mismatches = [];
    for (const s of comparable) {
      if (koota === 'Vashya' && splitSign(s)) continue;
      const result = calculateGunaMilan(
        { moonSign: s.groom.sign, nakshatra: NAKSHATRAS[s.groom.star - 1] },
        { moonSign: s.bride.sign, nakshatra: NAKSHATRAS[s.bride.star - 1] }
      );
      const local = result.kootas.find((k) => k.name === koota).score;
      if (local !== s.scores[koota]) {
        mismatches.push(`${s.groom.sign}/${NAKSHATRAS[s.groom.star - 1]} x ${s.bride.sign}/${NAKSHATRAS[s.bride.star - 1]}: local ${local}, API ${s.scores[koota]}`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('gives the same total score as the API', () => {
    for (const s of comparable.filter((x) => !splitSign(x))) {
      const result = calculateGunaMilan(
        { moonSign: s.groom.sign, nakshatra: NAKSHATRAS[s.groom.star - 1] },
        { moonSign: s.bride.sign, nakshatra: NAKSHATRAS[s.bride.star - 1] }
      );
      expect(result.totalScore).toBe(s.total);
    }
  });
});

describe('Gun Milan table properties', () => {
  const { YONI_MATRIX, YONI_ORDER, VASHYA_SCORES } = require('../src/constants/gunaMilanTables');
  it('Yoni table is symmetric with 4 on the diagonal and 0 only for the seven enemy pairs', () => {
    let zeros = 0;
    for (let i = 0; i < 14; i += 1) {
      expect(YONI_MATRIX[i][i]).toBe(4);
      for (let j = 0; j < 14; j += 1) {
        expect(YONI_MATRIX[i][j]).toBe(YONI_MATRIX[j][i]);
        if (YONI_MATRIX[i][j] === 0) zeros += 1;
      }
    }
    expect(zeros / 2).toBe(7);
    expect(YONI_ORDER).toHaveLength(14);
  });
  it('Vashya table is symmetric and scores same-group pairs 2', () => {
    const groups = Object.keys(VASHYA_SCORES);
    for (const a of groups) {
      expect(VASHYA_SCORES[a][a]).toBe(2);
      for (const b of groups) expect(VASHYA_SCORES[a][b]).toBe(VASHYA_SCORES[b][a]);
    }
  });
});

describe('inputs in the provider\'s nakshatra spelling', () => {
  it('scores the same as the canonical spelling instead of failing', () => {
    const canonical = calculateGunaMilan(
      { moonSign: 'Sagittarius', nakshatra: 'Purva Ashadha' },
      { moonSign: 'Cancer', nakshatra: 'Ashlesha' }
    );
    const provider = calculateGunaMilan(
      { moonSign: 'Sagittarius', nakshatra: 'Poorvaashaada' },
      { moonSign: 'Cancer', nakshatra: 'Aaslesha' }
    );
    expect(provider.totalScore).toBe(canonical.totalScore);
  });
});

describe('Vashya for Sagittarius and Capricorn Moons (split by degree)', () => {
  const { vashyaGroup } = require('../src/services/gunaMilanService');
  const idx = (name) => ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'].indexOf(name);
  it('uses the degree when it is known', () => {
    expect(vashyaGroup(idx('Sagittarius'), 5, 18)).toBe('manav');
    expect(vashyaGroup(idx('Sagittarius'), 14.9, 19)).toBe('manav');
    expect(vashyaGroup(idx('Sagittarius'), 15, 19)).toBe('chatushpada');
    expect(vashyaGroup(idx('Capricorn'), 3, 20)).toBe('chatushpada');
    expect(vashyaGroup(idx('Capricorn'), 15, 21)).toBe('jalachar');
    expect(vashyaGroup(idx('Aries'), 29, 0)).toBe('chatushpada');
  });
  it('falls back to the nakshatra when the degree is unknown', () => {
    const N = (n) => NAKSHATRAS.indexOf(n);
    expect(vashyaGroup(idx('Sagittarius'), undefined, N('Mula'))).toBe('manav');
    expect(vashyaGroup(idx('Sagittarius'), undefined, N('Uttara Ashadha'))).toBe('chatushpada');
    expect(vashyaGroup(idx('Capricorn'), undefined, N('Uttara Ashadha'))).toBe('chatushpada');
    expect(vashyaGroup(idx('Capricorn'), undefined, N('Dhanishta'))).toBe('jalachar');
  });
  it('the nakshatra fallback reproduces the API for most recorded Sagittarius/Capricorn pairs', () => {
    const NAK = NAKSHATRAS;
    const withSplit = comparable.filter((s) => ['Sagittarius', 'Capricorn'].includes(s.groom.sign) || ['Sagittarius', 'Capricorn'].includes(s.bride.sign));
    let ok = 0;
    for (const s of withSplit) {
      const r = calculateGunaMilan(
        { moonSign: s.groom.sign, nakshatra: NAK[s.groom.star - 1] },
        { moonSign: s.bride.sign, nakshatra: NAK[s.bride.star - 1] }
      );
      if (r.kootas.find((k) => k.name === 'Vashya').score === s.scores.Vashya) ok += 1;
    }
    expect(withSplit.length).toBeGreaterThan(30);
    expect(ok / withSplit.length).toBeGreaterThan(0.8);
  });
});
