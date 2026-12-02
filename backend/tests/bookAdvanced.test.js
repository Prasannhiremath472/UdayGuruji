const adv = require('../src/services/bookAdvancedService');
const { canonicalNakshatra } = require('../src/utils/nakshatra');
const { calculateAshtakavarga } = require('../src/services/vedicCalculationService');
const { kundali, book } = require('./fixtures/sampleKundali.json');

const mk = (planet, sign, house, degree = 10, retrograde = false) => ({ planet, sign, house, degree, retrograde });

describe('canonicalNakshatra (provider spellings)', () => {
  it('maps provider spellings to canonical names and never guesses ties', () => {
    expect(canonicalNakshatra('Poorvaashaada')).toBe('Purva Ashadha');
    expect(canonicalNakshatra('Aaslesha')).toBe('Ashlesha');
    expect(canonicalNakshatra('Revathi')).toBe('Revati');
    expect(canonicalNakshatra('Dhanishta')).toBe('Dhanishta');
    expect(canonicalNakshatra('Purva Phalguni')).toBe('Purva Phalguni');
    expect(canonicalNakshatra('Uttara Phalguni')).toBe('Uttara Phalguni');
    expect(canonicalNakshatra('Not A Star')).toBe('Not A Star');
  });
});

describe('naturalRelation (BPHS)', () => {
  it('follows the classical friend / enemy / neutral lists', () => {
    expect(adv.naturalRelation('Sun', 'Moon')).toBe('friend');
    expect(adv.naturalRelation('Sun', 'Saturn')).toBe('enemy');
    expect(adv.naturalRelation('Venus', 'Moon')).toBe('enemy');
    expect(adv.naturalRelation('Saturn', 'Mars')).toBe('enemy');
    expect(adv.naturalRelation('Moon', 'Mars')).toBe('neutral');
    expect(adv.naturalRelation('Mars', 'Mars')).toBe('self');
    expect(adv.naturalRelation('Jupiter', 'Rahu')).toBe('neutral');
    expect(adv.naturalRelation('Saturn', 'Rahu')).toBe('friend');
  });
});

describe('combustion and vargottama', () => {
  it('flags a planet within its orb of the Sun, using the smaller orb when retrograde', () => {
    const planets = [mk('Sun', 'Leo', 1, 10), mk('Mercury', 'Leo', 1, 23, true), mk('Venus', 'Leo', 1, 18, false), mk('Moon', 'Leo', 1, 29)];
    const out = Object.fromEntries(adv.computeCombustion(planets).map((c) => [c.planet, c]));
    expect(out.Mercury).toMatchObject({ orb: 12, combust: false }); // 13 degrees away, retro orb 12
    expect(out.Venus).toMatchObject({ orb: 10, combust: true }); // 8 degrees away
    expect(out.Moon).toMatchObject({ combust: false });
  });
  it('handles the 0/360 wrap-around', () => {
    const out = adv.computeCombustion([mk('Sun', 'Aries', 1, 2), mk('Mars', 'Pisces', 12, 28)]);
    expect(out[0].separation).toBeCloseTo(4, 1);
    expect(out[0].combust).toBe(true);
  });
  it('finds planets in the same sign in D1 and D9, and null without D9', () => {
    const d9 = { planets: [{ planet: 'Sun', sign: 5 }, { planet: 'Moon', sign: 7 }] };
    expect(adv.computeVargottama([mk('Sun', 'Leo', 1), mk('Moon', 'Cancer', 12)], d9)).toEqual(['Sun']);
    expect(adv.computeVargottama([mk('Sun', 'Leo', 1)], null)).toBeNull();
  });
});

describe('functionalNature', () => {
  it('finds the classical Yogakarakas', () => {
    expect(adv.functionalNature('Taurus').yogakaraka).toEqual(['Saturn']);
    expect(adv.functionalNature('Libra').yogakaraka).toEqual(['Saturn']);
    expect(adv.functionalNature('Cancer').yogakaraka).toEqual(['Mars']);
    expect(adv.functionalNature('Leo').yogakaraka).toEqual(['Mars']);
    expect(adv.functionalNature('Capricorn').yogakaraka).toEqual(['Venus']);
    expect(adv.functionalNature('Aquarius').yogakaraka).toEqual(['Venus']);
    expect(adv.functionalNature('Aries').yogakaraka).toEqual([]);
  });
  it('lists lords of trikona as benefic and of 3/6/11 as malefic, with marakas', () => {
    const n = adv.functionalNature('Aries');
    expect(n.lagnaLord).toBe('Mars');
    expect(n.benefics).toEqual(expect.arrayContaining(['Jupiter', 'Sun']));
    expect(n.malefics).toEqual(expect.arrayContaining(['Mercury', 'Saturn']));
    expect(n.marakas).toEqual(expect.arrayContaining(['Venus']));
    expect(n.eighthLord).toBe('Mars');
  });
});

describe('jaiminiKarakas', () => {
  it('ranks the seven planets by degree and derives the Karakamsa from D9', () => {
    const planets = [mk('Sun', 'Leo', 1, 5), mk('Moon', 'Leo', 1, 25), mk('Mars', 'Leo', 1, 12), mk('Mercury', 'Leo', 1, 1),
      mk('Jupiter', 'Leo', 1, 20), mk('Venus', 'Leo', 1, 8), mk('Saturn', 'Leo', 1, 15), mk('Rahu', 'Leo', 1, 29)];
    const d9 = { planets: [{ planet: 'Moon', sign: 9 }] };
    const out = adv.jaiminiKarakas(planets, d9);
    expect(out.karakas.map((k) => `${k.karaka}:${k.planet}`)).toEqual([
      'Atmakaraka:Moon', 'Amatyakaraka:Jupiter', 'Bhratrukaraka:Saturn', 'Matrukaraka:Mars',
      'Putrakaraka:Venus', 'Gnatikaraka:Sun', 'Darakaraka:Mercury',
    ]);
    expect(out.karakamsa).toEqual({ sign: 'Sagittarius', planet: 'Moon' });
    expect(adv.jaiminiKarakas(planets, null).karakamsa).toBeNull();
  });
});

describe('dashaBalance', () => {
  it('returns the unexpired part of the birth Mahadasha (matches the sample birth)', () => {
    const tree = [{ planet: 'Mars', startDate: '1983-05-14', endDate: '1990-05-14' }];
    expect(adv.dashaBalance(tree, '1990-01-01')).toEqual({ planet: 'Mars', years: 0, months: 4, days: 13 });
    expect(adv.dashaBalance([], '1990-01-01')).toBeNull();
    expect(adv.dashaBalance(tree, '1995-01-01')).toBeNull();
  });
});

describe('analyseDashas', () => {
  const tree = [
    { planet: 'Saturn', startDate: '2024-05-14', endDate: '2043-05-15', children: [
      { planet: 'Saturn', startDate: '2024-05-14', endDate: '2027-05-18' },
      { planet: 'Mercury', startDate: '2027-05-18', endDate: '2030-01-25' },
    ] },
  ];
  const planets = [mk('Saturn', 'Sagittarius', 11, 21.9), mk('Mercury', 'Capricorn', 12, 2)];
  it('describes each Mahadasha lord and each Antardasha relation', () => {
    const [saturn] = adv.analyseDashas({ tree, planets, lagnaSign: 'Aquarius', shadbala: { summary: { Saturn: { percentage_strength: 114 } } }, today: '2026-12-02' });
    expect(saturn).toMatchObject({ planet: 'Saturn', isCurrent: true, owned: [1, 12], house: 11, nature: 'benefic', shadbalaPercent: 114 });
    expect(saturn.antars[0]).toMatchObject({ planet: 'Saturn', relation: 'self', fromMaha: 1, isCurrent: true });
    expect(saturn.antars[1]).toMatchObject({ planet: 'Mercury', relation: 'friend', fromMaha: 2, isCurrent: false });
  });
  it('gives Rahu/Ketu a dispositor instead of owned houses', () => {
    const [rahu] = adv.analyseDashas({
      tree: [{ planet: 'Rahu', startDate: '2000-01-01', endDate: '2018-01-01', children: [] }],
      planets: [mk('Rahu', 'Capricorn', 12)], lagnaSign: 'Aquarius', shadbala: null, today: '2010-01-01',
    });
    expect(rahu).toMatchObject({ owned: [], dispositor: 'Saturn', shadbalaPercent: null });
  });
});

describe('moreYogasAndDoshas', () => {
  const base = (over) => {
    const m = Object.fromEntries([
      ['Sun', mk('Sun', 'Leo', 5)], ['Moon', mk('Moon', 'Cancer', 4)], ['Mars', mk('Mars', 'Aries', 1)],
      ['Mercury', mk('Mercury', 'Virgo', 6)], ['Jupiter', mk('Jupiter', 'Cancer', 4)], ['Venus', mk('Venus', 'Pisces', 12)],
      ['Saturn', mk('Saturn', 'Libra', 7)], ['Rahu', mk('Rahu', 'Taurus', 2)], ['Ketu', mk('Ketu', 'Scorpio', 8)],
    ]);
    return Object.values({ ...m, ...over });
  };
  const keys = (r) => ({ y: r.yogas.map((x) => x.key), d: r.doshas.map((x) => x.key) });

  it('detects Parivartana with its kind', () => {
    // Mars in Taurus(2), Venus in Aries(1): exchange between houses 1 and 2 -> maha.
    const r = adv.moreYogasAndDoshas(base({ Mars: mk('Mars', 'Taurus', 2), Venus: mk('Venus', 'Aries', 1) }), 'Aries');
    const p = r.yogas.find((y) => y.key === 'parivartanaYoga');
    expect(p).toMatchObject({ planets: ['Mars', 'Venus'], detail: 'maha' });
    const d = adv.moreYogasAndDoshas(base({ Mars: mk('Mars', 'Virgo', 6), Mercury: mk('Mercury', 'Aries', 1) }), 'Aries');
    expect(d.yogas.find((y) => y.key === 'parivartanaYoga').detail).toBe('dainya');
  });
  it('detects Adhi, Amala and Guru-Mangal only when their conditions hold', () => {
    // Moon in house 4; Mercury/Venus/Jupiter in 9, 10, 11 = 6th, 7th, 8th from Moon.
    const adhi = adv.moreYogasAndDoshas(base({ Mercury: mk('Mercury', 'Pisces', 9), Venus: mk('Venus', 'Aries', 10), Jupiter: mk('Jupiter', 'Taurus', 11) }), 'Aries');
    expect(keys(adhi).y).toContain('adhiYoga');
    expect(keys(adv.moreYogasAndDoshas(base({}), 'Aries')).y).not.toContain('adhiYoga');
    expect(keys(adhi).y).toContain('amalaYoga'); // Venus in the 10th
    const gm = adv.moreYogasAndDoshas(base({ Jupiter: mk('Jupiter', 'Aries', 1) }), 'Aries');
    expect(keys(gm).y).toContain('guruMangalYoga');
  });
  it('detects Neecha Bhanga when the dispositor is in a kendra', () => {
    // Sun debilitated in Libra (house 7); Libra's lord Venus in kendra house 10.
    const r = adv.moreYogasAndDoshas(base({ Sun: mk('Sun', 'Libra', 7), Venus: mk('Venus', 'Capricorn', 10) }), 'Aries');
    expect(keys(r).y).toContain('neechaBhangaRajaYoga');
    const none = adv.moreYogasAndDoshas(base({ Sun: mk('Sun', 'Libra', 7), Venus: mk('Venus', 'Gemini', 3), Saturn: mk('Saturn', 'Scorpio', 8) }), 'Aries');
    expect(keys(none).y).not.toContain('neechaBhangaRajaYoga');
  });
  it('detects Vesi / Vosi / Ubhayachari from the Sun', () => {
    const vesi = adv.moreYogasAndDoshas(base({ Sun: mk('Sun', 'Gemini', 3), Jupiter: mk('Jupiter', 'Cancer', 4), Mercury: mk('Mercury', 'Capricorn', 10), Venus: mk('Venus', 'Leo', 5), Mars: mk('Mars', 'Virgo', 6), Saturn: mk('Saturn', 'Libra', 7) }), 'Aries');
    expect(keys(vesi).y).toContain('vesiYoga');
    expect(keys(vesi).y).not.toContain('vosiYoga');
  });
  it('detects Gand Mool from the Moon nakshatra (provider spelling accepted) and Pitru dosha', () => {
    expect(keys(adv.moreYogasAndDoshas(base({}), 'Aries', { moonNakshatra: 'Aaslesha' })).d).toContain('gandMoolDosha');
    expect(keys(adv.moreYogasAndDoshas(base({}), 'Aries', { moonNakshatra: 'Rohini' })).d).not.toContain('gandMoolDosha');
    expect(keys(adv.moreYogasAndDoshas(base({ Rahu: mk('Rahu', 'Sagittarius', 9) }), 'Aries')).d).toContain('pitruDosha');
    expect(keys(adv.moreYogasAndDoshas(base({}), 'Aries')).d).not.toContain('pitruDosha');
  });
  it('names the Kaal Sarp type by the position of Rahu', () => {
    const r = adv.moreYogasAndDoshas(base({}), 'Aries', { kaalSarpPresent: true });
    expect(r.doshas.find((d) => d.key === 'kaalSarpType')).toMatchObject({ detail: 'Kulik', houses: [2] });
    expect(keys(adv.moreYogasAndDoshas(base({}), 'Aries', { kaalSarpPresent: false })).d).not.toContain('kaalSarpType');
  });
  it('detects Shakata and Mangal-from-Moon', () => {
    const r = adv.moreYogasAndDoshas(base({ Moon: mk('Moon', 'Virgo', 6) }), 'Aries'); // Moon 3rd from Jupiter? (4->6 = 3rd) so not shakata
    expect(keys(r).d).not.toContain('shakataDosha');
    const s = adv.moreYogasAndDoshas(base({ Moon: mk('Moon', 'Scorpio', 8) }), 'Aries'); // 8th house is 5th from Jupiter(4)
    expect(keys(s).d).not.toContain('shakataDosha');
    const t = adv.moreYogasAndDoshas(base({ Jupiter: mk('Jupiter', 'Gemini', 3), Moon: mk('Moon', 'Libra', 7) }), 'Aries'); // Moon 5th from Jupiter
    expect(keys(t).d).not.toContain('shakataDosha');
    const u = adv.moreYogasAndDoshas(base({ Jupiter: mk('Jupiter', 'Gemini', 3), Moon: mk('Moon', 'Virgo', 6) }), 'Aries'); // 4th
    expect(keys(u).d).not.toContain('shakataDosha');
    const v = adv.moreYogasAndDoshas(base({ Jupiter: mk('Jupiter', 'Gemini', 3), Moon: mk('Moon', 'Capricorn', 10), Mars: mk('Mars', 'Scorpio', 8) }), 'Aries'); // Moon 8th from Jupiter, in kendra -> cancelled
    expect(keys(v).d).not.toContain('shakataDosha');
    const w = adv.moreYogasAndDoshas(base({ Jupiter: mk('Jupiter', 'Aries', 1), Moon: mk('Moon', 'Virgo', 6), Mars: mk('Mars', 'Scorpio', 8) }), 'Aries'); // Moon 6th from Jupiter, not kendra
    expect(keys(w).d).toContain('shakataDosha');
    expect(keys(w).d).not.toContain('mangalFromMoonDosha'); // Mars is the 3rd from the Moon
    const m = adv.moreYogasAndDoshas(base({ Moon: mk('Moon', 'Virgo', 6), Mars: mk('Mars', 'Pisces', 12) }), 'Aries');
    expect(keys(m).d).toContain('mangalFromMoonDosha'); // Mars is the 7th from the Moon

  });
  it('does not invent anything for an empty chart', () => {
    expect(adv.moreYogasAndDoshas([], 'Aries')).toEqual({ yogas: [], doshas: [] });
  });
});

describe('Ashtakavarga tables (classical totals)', () => {
  // Every Bhinnashtakavarga has a fixed total regardless of the chart.
  const TOTALS = { Sun: 48, Moon: 49, Mars: 39, Mercury: 54, Jupiter: 56, Venus: 52, Saturn: 39 };
  const charts = [kundali.planets, kundali.planets.map((p, i) => ({ ...p, sign: ['Aries', 'Leo', 'Libra', 'Pisces', 'Gemini', 'Virgo', 'Taurus', 'Scorpio', 'Cancer'][i % 9] }))];
  it.each(charts.map((c, i) => [i, c]))('each planet sums to its fixed total and Sarva to 337 (chart %i)', (_, planets) => {
    const rows = calculateAshtakavarga(planets, kundali.lagna);
    for (const [planet, total] of Object.entries(TOTALS)) {
      expect(rows.filter((r) => r.planet === planet).reduce((s, r) => s + r.points, 0)).toBe(total);
    }
    expect(rows.filter((r) => r.planet === 'SARVA').reduce((s, r) => s + r.points, 0)).toBe(337);
  });
});

describe('sample book fixture integrity', () => {
  it('has the data the new chapters rely on', () => {
    expect(book.provider.charts.data.D9.planets).toHaveLength(9);
    expect(kundali.planets.length).toBeGreaterThanOrEqual(9);
  });
});
