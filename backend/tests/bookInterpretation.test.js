const svc = require('../src/services/bookInterpretationService');
const { nadiForNakshatraIndex } = require('../src/constants/bookConstants');

// Lagna Aries. houses: sign of house h = Aries + h - 1.
const mk = (planet, sign, house) => ({ planet, sign, house });
const planets = [
  mk('Sun', 'Leo', 5), mk('Moon', 'Cancer', 4), mk('Mars', 'Aries', 1), mk('Mercury', 'Virgo', 6),
  mk('Jupiter', 'Cancer', 4), mk('Venus', 'Pisces', 12), mk('Saturn', 'Libra', 7),
  mk('Rahu', 'Taurus', 2), mk('Ketu', 'Scorpio', 8),
];

describe('dignity and tone', () => {
  it('classifies exalted / debilitated / own / neutral', () => {
    expect(svc.dignityOf('Sun', 'Aries')).toBe('exalted');
    expect(svc.dignityOf('Sun', 'Libra')).toBe('debilitated');
    expect(svc.dignityOf('Mars', 'Scorpio')).toBe('own');
    expect(svc.dignityOf('Mercury', 'Aries')).toBe('neutral');
  });
  it('rates placements by house and dignity', () => {
    expect(svc.toneOfPlacement(10, 'neutral')).toBe('positive');
    expect(svc.toneOfPlacement(8, 'neutral')).toBe('challenging');
    expect(svc.toneOfPlacement(3, 'neutral')).toBe('neutral');
    expect(svc.toneOfPlacement(8, 'own')).toBe('neutral');
    expect(svc.toneOfPlacement(7, 'debilitated')).toBe('neutral');
  });
});

describe('analyseHouses', () => {
  const houses = svc.analyseHouses(planets, 'Aries');
  it('uses whole-sign houses from the lagna with correct lords', () => {
    expect(houses).toHaveLength(12);
    expect(houses[0]).toMatchObject({ house: 1, sign: 'Aries', lord: 'Mars', lordHouse: 1, lordDignity: 'own' });
    expect(houses[3]).toMatchObject({ house: 4, sign: 'Cancer', lord: 'Moon' });
    expect(houses[9]).toMatchObject({ house: 10, sign: 'Capricorn', lord: 'Saturn', lordHouse: 7, lordDignity: 'exalted' });
  });
  it('lists occupants and aspects received', () => {
    expect(houses[3].occupants.sort()).toEqual(['Jupiter', 'Moon']);
    // Saturn (7th house) aspects 3rd, 7th and 10th from itself: houses 9, 1, 4.
    expect(houses[3].aspectedBy).toContain('Saturn');
    // Mars (house 1) aspects 4th, 7th, 8th: houses 4, 7, 8.
    expect(houses[6].aspectedBy).toContain('Mars');
  });
});

describe('computeAspects', () => {
  const aspects = svc.computeAspects(planets);
  it('gives Mars 4/7/8, Jupiter 5/7/9, Saturn 3/7/10, others only the 7th', () => {
    const offsets = (name) => aspects.filter((a) => a.planet === name).map((a) => a.offset);
    expect(offsets('Mars')).toEqual([4, 7, 8]);
    expect(offsets('Jupiter')).toEqual([5, 7, 9]);
    expect(offsets('Saturn')).toEqual([3, 7, 10]);
    expect(offsets('Venus')).toEqual([7]);
  });
  it('wraps around the zodiac and lists planets aspected', () => {
    const venus = aspects.find((a) => a.planet === 'Venus'); // house 12 -> 7th = house 6
    expect(venus.targetHouse).toBe(6);
    expect(venus.planetsAspected).toEqual(['Mercury']);
  });
});

describe('computeConjunctions', () => {
  it('groups planets sharing a house', () => {
    expect(svc.computeConjunctions(planets)).toEqual([{ house: 4, sign: 'Cancer', planets: ['Moon', 'Jupiter'] }]);
  });
});

describe('extendedYogasAndDoshas', () => {
  it('finds Hamsa Yoga (Jupiter exalted in a kendra) and Ruchaka-style requirements', () => {
    const { yogas } = svc.extendedYogasAndDoshas(planets, 'Aries');
    expect(yogas.map((y) => y.key)).toContain('hamsaYoga');
    // Mars is in its own sign Aries in the 1st (a kendra) -> Ruchaka.
    expect(yogas.map((y) => y.key)).toContain('ruchakaYoga');
  });
  it('does not report a mahapurusha yoga outside a kendra', () => {
    const moved = planets.map((p) => (p.planet === 'Mars' ? mk('Mars', 'Scorpio', 8) : p));
    const keys = svc.extendedYogasAndDoshas(moved, 'Aries').yogas.map((y) => y.key);
    expect(keys).not.toContain('ruchakaYoga');
  });
  it('detects conjunction doshas', () => {
    const withRahuSun = planets.map((p) => (p.planet === 'Sun' ? mk('Sun', 'Taurus', 2) : p));
    const { doshas } = svc.extendedYogasAndDoshas(withRahuSun, 'Aries');
    expect(doshas.map((d) => d.key)).toContain('grahanDosha');
  });
  it('returns empty lists rather than inventing yogas for an empty chart', () => {
    expect(svc.extendedYogasAndDoshas([], 'Aries')).toEqual({ yogas: [], doshas: [] });
  });
});

describe('nativeKootaAttributes', () => {
  it('derives Moon-based attributes from rashi and nakshatra', () => {
    const k = svc.nativeKootaAttributes('Leo', 'Purva Phalguni');
    expect(k).toMatchObject({ gana: 'Manushya', yoni: 'Rat', nadi: 'Madhya', rashiLord: 'Sun', varna: 'Kshatriya' });
  });
  it('returns null for unknown names instead of guessing', () => {
    expect(svc.nativeKootaAttributes('Nowhere', 'Ashwini')).toBeNull();
  });
  it('follows the classical Nadi zig-zag', () => {
    const names = Array.from({ length: 9 }, (_, i) => nadiForNakshatraIndex(i));
    expect(names).toEqual(['Adi', 'Madhya', 'Antya', 'Antya', 'Madhya', 'Adi', 'Adi', 'Madhya', 'Antya']);
  });
});

describe('analyseLifeAreas', () => {
  const shadbala = { summary: { Venus: { percentage_strength: 120 }, Jupiter: { percentage_strength: 90 } } };
  const charts = { data: { D9: { ascendantSign: 1, planets: [{ planet: 'Venus', house: 7 }] } } };
  const areas = svc.analyseLifeAreas({
    planets, lagnaSign: 'Aries', doshas: [{ dosha_name: 'Mangal Dosha (Manglik)', present: 1 }], charts, shadbala, gender: 'male',
  });

  it('covers all six life areas', () => {
    expect(Object.keys(areas).sort()).toEqual(['career', 'education', 'family', 'finance', 'health', 'marriage']);
  });
  it('analyses the 7th house and its lord for marriage, with Venus as significator for a male native', () => {
    expect(areas.marriage.houses[0]).toMatchObject({ house: 7, sign: 'Libra', lord: 'Venus', lordHouse: 12 });
    expect(areas.marriage.significators.map((s) => s.planet)).toEqual(['Venus']);
    expect(areas.marriage.significators[0].shadbalaPercent).toBe(120);
    expect(areas.marriage.mangalDosha).toBe(true);
  });
  it('uses divisional chart data when present and null when the chart is missing', () => {
    expect(areas.marriage.divisional.houses[1]).toMatchObject({ house: 7, occupants: ['Venus'] });
    expect(areas.career.divisional.houses).toBeNull();
  });
  it('does not invent shadbala when it is unavailable', () => {
    const noSb = svc.analyseLifeAreas({ planets, lagnaSign: 'Aries', doshas: [], charts: null, shadbala: null, gender: 'female' });
    expect(noSb.marriage.significators[0]).toMatchObject({ planet: 'Jupiter', shadbalaPercent: null });
    expect(noSb.marriage.mangalDosha).toBeNull();
  });
});

describe('analyseRemedies', () => {
  it('flags debilitated, dusthana and weak-shadbala planets with reasons', () => {
    const chart = [mk('Sun', 'Libra', 7), mk('Moon', 'Cancer', 4), mk('Mars', 'Aries', 1), mk('Mercury', 'Scorpio', 8),
      mk('Jupiter', 'Cancer', 4), mk('Venus', 'Taurus', 2), mk('Saturn', 'Capricorn', 10)];
    const shadbala = { summary: { Saturn: { percentage_strength: 80 } } };
    const out = svc.analyseRemedies({ planets: chart, lagnaSign: 'Aries', shadbala, doshas: [], extraDoshas: [], currentMaha: 'Saturn', sadeSati: { active: true, phase: 'peak' } });
    const reasonsOf = (p) => out.planets.find((x) => x.planet === p)?.reasons.map((r) => r.type);
    expect(reasonsOf('Sun')).toContain('debilitated');
    expect(reasonsOf('Mercury')).toContain('dusthana');
    expect(reasonsOf('Saturn')).toEqual(expect.arrayContaining(['lowShadbala', 'runningDasha', 'sadeSati']));
    expect(out.noRemedyNeeded).toContain('Moon');
  });
  it('carries present doshas through', () => {
    const out = svc.analyseRemedies({ planets: [], lagnaSign: 'Aries', doshas: [{ dosha_name: 'Kaal Sarp Dosha', present: 1 }, { dosha_name: 'Mangal Dosha', present: 0 }], extraDoshas: [{ key: 'grahanDosha' }] });
    expect(out.doshas).toEqual(['Kaal Sarp Dosha', 'grahanDosha']);
  });
});

describe('sadeSatiFromTransits', () => {
  it('is active when Saturn is in the 12th, 1st or 2nd sign from the Moon', () => {
    expect(svc.sadeSatiFromTransits('Cancer', 'Gemini')).toMatchObject({ active: true, phase: 'rising' });
    expect(svc.sadeSatiFromTransits('Cancer', 'Cancer')).toMatchObject({ active: true, phase: 'peak' });
    expect(svc.sadeSatiFromTransits('Cancer', 'Leo')).toMatchObject({ active: true, phase: 'setting' });
    expect(svc.sadeSatiFromTransits('Cancer', 'Libra').active).toBe(false);
  });
  it('returns null for unknown signs', () => {
    expect(svc.sadeSatiFromTransits('x', 'Leo')).toBeNull();
  });
});
