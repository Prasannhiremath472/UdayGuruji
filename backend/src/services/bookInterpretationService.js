const {
  SIGNS, CLASSICAL_PLANETS, SIGN_LORDS, EXALTATION, DEBILITATION, OWN_SIGNS,
  ASPECT_OFFSETS, KENDRA, DUSTHANA, nadiForNakshatraIndex,
} = require('../constants/bookConstants');
const {
  NAKSHATRAS, NAKSHATRA_GANA, NAKSHATRA_YONI, SIGN_VARNA, SIGN_VASHYA,
} = require('../constants/gunaMilanTables');
const { canonicalNakshatra } = require('../utils/nakshatra');

/**
 * Rule-based (software-generated) Jyotish analysis for the Kundali book.
 *
 * Everything here is derived deterministically from planet positions the
 * provider returned. The output is language-neutral: facts and keys with
 * parameters (planet names, house numbers, tones), never prose. The
 * frontend turns these into English/Hindi/Marathi text, and labels this
 * material as "software interpretation" - distinct from provider data.
 */

const signIdx = (name) => SIGNS.indexOf(name);
const houseSign = (lagnaSign, house) => SIGNS[(signIdx(lagnaSign) + house - 1) % 12];
const houseFrom = (fromHouse, toHouse) => ((toHouse - fromHouse + 12) % 12) + 1;

function dignityOf(planet, sign) {
  if (EXALTATION[planet] === sign) return 'exalted';
  if (DEBILITATION[planet] === sign) return 'debilitated';
  if ((OWN_SIGNS[planet] || []).includes(sign)) return 'own';
  return 'neutral';
}

function toneOfPlacement(house, dignity) {
  let score = 0;
  if ([1, 2, 4, 5, 7, 9, 10, 11].includes(house)) score += 1;
  if (DUSTHANA.includes(house)) score -= 1;
  if (dignity === 'exalted' || dignity === 'own') score += 1;
  if (dignity === 'debilitated') score -= 1;
  return score > 0 ? 'positive' : score < 0 ? 'challenging' : 'neutral';
}

function planetMap(planets) {
  const map = {};
  for (const p of planets) map[p.planet] = p;
  return map;
}

/** Whole-sign houses: sign, lord, lord's placement, occupants, aspects received. */
function analyseHouses(planets, lagnaSign) {
  const byName = planetMap(planets);
  const aspects = computeAspects(planets);
  return Array.from({ length: 12 }, (_, i) => {
    const house = i + 1;
    const sign = houseSign(lagnaSign, house);
    const lord = SIGN_LORDS[signIdx(sign)];
    const lordPlanet = byName[lord];
    return {
      house,
      sign,
      lord,
      lordHouse: lordPlanet ? lordPlanet.house : null,
      lordSign: lordPlanet ? lordPlanet.sign : null,
      lordDignity: lordPlanet ? dignityOf(lord, lordPlanet.sign) : null,
      occupants: planets.filter((p) => p.house === house).map((p) => p.planet),
      aspectedBy: aspects.filter((a) => a.targetHouse === house).map((a) => a.planet),
    };
  });
}

/** Graha drishti: for each planet, the houses it aspects and who sits there. */
function computeAspects(planets) {
  const rows = [];
  for (const p of planets) {
    for (const offset of ASPECT_OFFSETS[p.planet] || [7]) {
      const targetHouse = ((p.house + offset - 2) % 12) + 1;
      rows.push({
        planet: p.planet,
        fromHouse: p.house,
        offset,
        targetHouse,
        planetsAspected: planets.filter((q) => q.house === targetHouse && q.planet !== p.planet).map((q) => q.planet),
      });
    }
  }
  return rows;
}

function computeConjunctions(planets) {
  const byHouse = {};
  for (const p of planets) {
    if (!byHouse[p.house]) byHouse[p.house] = [];
    byHouse[p.house].push(p.planet);
  }
  return Object.entries(byHouse)
    .filter(([, list]) => list.length > 1)
    .map(([house, list]) => ({
      house: Number(house),
      sign: planets.find((p) => p.house === Number(house)).sign,
      planets: list,
    }));
}

function planetStrengths(planets, shadbala) {
  return planets.map((p) => {
    const summary = shadbala?.summary?.[p.planet];
    return {
      planet: p.planet,
      sign: p.sign,
      house: p.house,
      dignity: CLASSICAL_PLANETS.includes(p.planet) ? dignityOf(p.planet, p.sign) : null,
      tone: toneOfPlacement(p.house, CLASSICAL_PLANETS.includes(p.planet) ? dignityOf(p.planet, p.sign) : 'neutral'),
      shadbalaPercent: summary ? summary.percentage_strength : null,
      rupas: summary ? summary.rupas : null,
    };
  });
}

/**
 * Yogas and doshas beyond the two/five already computed at generation
 * time. Each uses a standard, mechanical definition and is flagged as a
 * software calculation.
 */
function extendedYogasAndDoshas(planets, lagnaSign) {
  const by = planetMap(planets);
  const yogas = [];
  const doshas = [];
  const lagnaLordHouses = analyseHouses(planets, lagnaSign);
  const lordOf = (h) => lagnaLordHouses[h - 1].lord;
  const placed = (name) => by[name];

  // Pancha Mahapurusha: Mars/Mercury/Jupiter/Venus/Saturn in own or
  // exaltation sign AND in a kendra from the Lagna.
  const mahapurusha = {
    Mars: 'Ruchaka', Mercury: 'Bhadra', Jupiter: 'Hamsa', Venus: 'Malavya', Saturn: 'Shasha',
  };
  for (const [planet, key] of Object.entries(mahapurusha)) {
    const p = placed(planet);
    if (p && KENDRA.includes(p.house) && ['own', 'exalted'].includes(dignityOf(planet, p.sign))) {
      yogas.push({ key: `${key.toLowerCase()}Yoga`, name: `${key} Yoga`, planets: [planet], houses: [p.house] });
    }
  }

  // Raja Yoga: a kendra lord and a trikona lord in the same house (or
  // exchanging signs), counted from the Lagna.
  const kendraLords = new Set([4, 7, 10].map(lordOf));
  const trikonaLords = new Set([5, 9].map(lordOf));
  for (const k of kendraLords) {
    for (const t of trikonaLords) {
      if (k !== t && placed(k) && placed(t) && placed(k).house === placed(t).house) {
        yogas.push({ key: 'rajaYoga', name: 'Raja Yoga', planets: [k, t], houses: [placed(k).house] });
      }
    }
  }

  // Dhana Yoga: lords of the 2nd and 11th houses together.
  const l2 = lordOf(2);
  const l11 = lordOf(11);
  if (l2 !== l11 && placed(l2) && placed(l11) && placed(l2).house === placed(l11).house) {
    yogas.push({ key: 'dhanaYoga', name: 'Dhana Yoga', planets: [l2, l11], houses: [placed(l2).house] });
  }

  // Viparita Raja Yoga: lord of a dusthana (6/8/12) placed in a dusthana.
  for (const h of DUSTHANA) {
    const lord = lordOf(h);
    if (placed(lord) && DUSTHANA.includes(placed(lord).house) && placed(lord).house !== h) {
      yogas.push({ key: 'viparitaRajaYoga', name: 'Viparita Raja Yoga', planets: [lord], houses: [h, placed(lord).house] });
      break;
    }
  }

  // Lunar yogas, counted from the Moon (Sun, Rahu and Ketu excluded).
  const moon = placed('Moon');
  if (moon) {
    const considered = ['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
    const inRel = (rel) => considered.filter((n) => placed(n) && houseFrom(moon.house, placed(n).house) === rel);
    const second = inRel(2);
    const twelfth = inRel(12);
    const withMoon = considered.filter((n) => placed(n) && placed(n).house === moon.house);
    if (second.length && twelfth.length) yogas.push({ key: 'durudharaYoga', name: 'Durudhara Yoga', planets: [...second, ...twelfth], houses: [] });
    else if (second.length) yogas.push({ key: 'sunaphaYoga', name: 'Sunapha Yoga', planets: second, houses: [] });
    else if (twelfth.length) yogas.push({ key: 'anaphaYoga', name: 'Anapha Yoga', planets: twelfth, houses: [] });
    else if (!withMoon.length) {
      const kendraFromMoon = considered.some((n) => placed(n) && KENDRA.includes(houseFrom(moon.house, placed(n).house)));
      if (!kendraFromMoon) doshas.push({ key: 'kemadrumaDosha', name: 'Kemadruma Dosha', planets: ['Moon'], houses: [moon.house] });
    }
  }

  // Conjunction doshas (same house).
  const conj = (a, b, key, name) => {
    if (placed(a) && placed(b) && placed(a).house === placed(b).house) {
      doshas.push({ key, name, planets: [a, b], houses: [placed(a).house] });
    }
  };
  conj('Sun', 'Rahu', 'grahanDosha', 'Grahan Dosha');
  conj('Moon', 'Rahu', 'grahanDosha', 'Grahan Dosha');
  conj('Sun', 'Ketu', 'grahanDosha', 'Grahan Dosha');
  conj('Moon', 'Ketu', 'grahanDosha', 'Grahan Dosha');
  conj('Jupiter', 'Rahu', 'guruChandalDosha', 'Guru Chandal Dosha');
  conj('Saturn', 'Rahu', 'shrapitDosha', 'Shrapit Dosha');
  conj('Mars', 'Rahu', 'angarakDosha', 'Angarak Dosha');
  conj('Moon', 'Saturn', 'vishDosha', 'Vish Dosha');

  // De-duplicate by key (e.g. several Grahan combinations).
  const seen = new Set();
  const uniq = (list) => list.filter((x) => (seen.has(x.key) ? false : seen.add(x.key)));
  return { yogas: uniq(yogas), doshas: uniq(doshas) };
}

/** Native's Moon-based Koota attributes (the inputs to Ashtakoot matching). */
function nativeKootaAttributes(rashi, nakshatra) {
  const ni = NAKSHATRAS.indexOf(canonicalNakshatra(nakshatra));
  const si = signIdx(rashi);
  if (ni < 0 || si < 0) return null;
  return {
    varna: ['Brahmin', 'Kshatriya', 'Vaishya', 'Shudra'][SIGN_VARNA[si] - 1],
    vashya: SIGN_VASHYA[si],
    gana: ['Deva', 'Manushya', 'Rakshasa'][NAKSHATRA_GANA[ni] - 1],
    yoni: NAKSHATRA_YONI[ni],
    nadi: nadiForNakshatraIndex(ni),
    rashiLord: SIGN_LORDS[si],
  };
}

const LIFE_AREAS = {
  marriage: { houses: [7, 2, 8], significators: ['Venus', 'Jupiter'], divisional: { chart: 'D9', houses: [1, 7] } },
  career: { houses: [10, 6, 11], significators: ['Sun', 'Saturn', 'Mercury'], divisional: { chart: 'D10', houses: [10] } },
  finance: { houses: [2, 11, 5, 9], significators: ['Jupiter', 'Venus'], divisional: { chart: 'D2', houses: [1, 2] } },
  education: { houses: [4, 5, 9], significators: ['Mercury', 'Jupiter'], divisional: { chart: 'D24', houses: [4, 5] } },
  family: { houses: [2, 4, 3, 5, 9], significators: ['Moon', 'Sun', 'Mars'], divisional: { chart: 'D12', houses: [1, 4, 9] } },
  health: { houses: [1, 6, 8, 12], significators: ['Sun', 'Moon'], divisional: { chart: 'D6', houses: [1, 6] } },
};

function divisionalOccupants(charts, chartKey, houses) {
  const chart = charts?.data?.[chartKey];
  if (!chart) return null;
  return houses.map((h) => ({
    house: h,
    sign: SIGNS[(chart.ascendantSign - 1 + h - 1) % 12],
    occupants: chart.planets.filter((p) => p.house === h).map((p) => p.planet),
  }));
}

function analyseLifeAreas({ planets, lagnaSign, doshas, charts, shadbala, gender }) {
  const byName = planetMap(planets);
  const houses = analyseHouses(planets, lagnaSign);
  const result = {};

  for (const [area, def] of Object.entries(LIFE_AREAS)) {
    const houseFacts = def.houses.map((h) => {
      const info = houses[h - 1];
      return { ...info, tone: info.lordHouse ? toneOfPlacement(info.lordHouse, info.lordDignity) : 'neutral' };
    });

    let sigs = def.significators;
    if (area === 'marriage') {
      sigs = gender === 'female' ? ['Jupiter'] : gender === 'male' ? ['Venus'] : ['Venus', 'Jupiter'];
    }
    const significators = sigs
      .filter((s) => byName[s])
      .map((s) => {
        const p = byName[s];
        const dignity = dignityOf(s, p.sign);
        const sb = shadbala?.summary?.[s];
        return {
          planet: s, house: p.house, sign: p.sign, dignity,
          tone: toneOfPlacement(p.house, dignity),
          shadbalaPercent: sb ? sb.percentage_strength : null,
        };
      });

    const entry = {
      houses: houseFacts,
      significators,
      divisional: {
        chart: def.divisional.chart,
        houses: divisionalOccupants(charts, def.divisional.chart, def.divisional.houses),
      },
    };
    if (area === 'marriage') {
      const manglik = (doshas || []).find((d) => /Mangal/i.test(d.name || d.dosha_name || ''));
      entry.mangalDosha = manglik ? Boolean(manglik.present) : null;
    }
    if (area === 'health') {
      const lagnaLord = houses[0].lord;
      const p = byName[lagnaLord];
      entry.lagnaLord = p ? { planet: lagnaLord, house: p.house, dignity: dignityOf(lagnaLord, p.sign), tone: toneOfPlacement(p.house, dignityOf(lagnaLord, p.sign)) } : null;
    }
    result[area] = entry;
  }
  return result;
}

/**
 * Planets a traditional astrologer would suggest propitiating, with the
 * reasons, plus dosha-based remedies. Remedy content itself (mantra,
 * gemstone, charity) lives in the frontend translations.
 */
function analyseRemedies({ planets, lagnaSign, shadbala, doshas, extraDoshas, currentMaha, sadeSati }) {
  const houses = analyseHouses(planets, lagnaSign);
  const lagnaLord = houses[0].lord;
  const reasons = {};
  const add = (planet, reason) => {
    if (!reasons[planet]) reasons[planet] = [];
    reasons[planet].push(reason);
  };

  for (const p of planets) {
    if (!CLASSICAL_PLANETS.includes(p.planet)) continue;
    const dignity = dignityOf(p.planet, p.sign);
    if (dignity === 'debilitated') add(p.planet, { type: 'debilitated' });
    if (DUSTHANA.includes(p.house) && dignity !== 'own' && dignity !== 'exalted') add(p.planet, { type: 'dusthana', house: p.house });
    const sb = shadbala?.summary?.[p.planet];
    if (sb && sb.percentage_strength < 100) add(p.planet, { type: 'lowShadbala', percent: sb.percentage_strength });
  }
  const lagnaLordPlanet = planets.find((p) => p.planet === lagnaLord);
  if (lagnaLordPlanet && DUSTHANA.includes(lagnaLordPlanet.house)) add(lagnaLord, { type: 'lagnaLordWeak', house: lagnaLordPlanet.house });
  if (currentMaha && ['Saturn', 'Rahu', 'Ketu', 'Mars'].includes(currentMaha)) add(currentMaha, { type: 'runningDasha' });
  if (sadeSati && sadeSati.active) add('Saturn', { type: 'sadeSati', phase: sadeSati.phase });

  const doshaKeys = [
    ...(doshas || []).filter((d) => d.present).map((d) => d.dosha_name || d.name),
    ...(extraDoshas || []).map((d) => d.key),
  ];
  return {
    planets: Object.entries(reasons).map(([planet, why]) => ({ planet, reasons: why })),
    doshas: doshaKeys,
    // Planets with no flagged reason - shown as "no specific remedy indicated".
    noRemedyNeeded: CLASSICAL_PLANETS.filter((p) => !reasons[p]),
  };
}

/** Sade Sati: Saturn transiting the 12th, 1st or 2nd sign from the natal Moon. */
function sadeSatiFromTransits(natalMoonSign, transitSaturnSign) {
  const moonIdx = signIdx(natalMoonSign);
  const satIdx = signIdx(transitSaturnSign);
  if (moonIdx < 0 || satIdx < 0) return null;
  const rel = ((satIdx - moonIdx + 12) % 12) + 1; // house of Saturn counted from the Moon
  const phase = rel === 12 ? 'rising' : rel === 1 ? 'peak' : rel === 2 ? 'setting' : null;
  return { active: phase !== null, phase, saturnFromMoon: rel };
}

module.exports = {
  analyseHouses, computeAspects, computeConjunctions, planetStrengths,
  extendedYogasAndDoshas, nativeKootaAttributes, analyseLifeAreas, analyseRemedies,
  sadeSatiFromTransits, dignityOf, toneOfPlacement,
};
