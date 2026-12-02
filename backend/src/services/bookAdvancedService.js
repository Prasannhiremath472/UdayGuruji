const {
  SIGNS, CLASSICAL_PLANETS, SIGN_LORDS, OWN_SIGNS, EXALTATION, DEBILITATION, KENDRA, DUSTHANA,
} = require('../constants/bookConstants');
const { dignityOf, toneOfPlacement } = require('./bookInterpretationService');
const { canonicalNakshatra } = require('../utils/nakshatra');

/**
 * Advanced, rule-based Jyotish facts for the Kundali book: combustion,
 * Vargottama, functional nature of planets, Jaimini karakas, dasha
 * analysis, and a wider set of yogas and doshas. All are deterministic
 * calculations from planet positions (software-generated, never from the
 * astrology API) and return language-neutral facts.
 */

const signIdx = (name) => SIGNS.indexOf(name);
const houseFrom = (fromHouse, toHouse) => ((toHouse - fromHouse + 12) % 12) + 1;
const NODES = ['Rahu', 'Ketu'];
const BENEFICS = ['Jupiter', 'Venus', 'Mercury'];
const TRIKONA = [1, 5, 9];

// Natural (naisargika) friendship per Brihat Parashara Hora Shastra.
const FRIENDS = {
  Sun: ['Moon', 'Mars', 'Jupiter'],
  Moon: ['Sun', 'Mercury'],
  Mars: ['Sun', 'Moon', 'Jupiter'],
  Mercury: ['Sun', 'Venus'],
  Jupiter: ['Sun', 'Moon', 'Mars'],
  Venus: ['Mercury', 'Saturn'],
  Saturn: ['Mercury', 'Venus'],
  Rahu: ['Mercury', 'Venus', 'Saturn'],
  Ketu: ['Mercury', 'Venus', 'Saturn'],
};
const ENEMIES = {
  Sun: ['Venus', 'Saturn'],
  Moon: [],
  Mars: ['Mercury'],
  Mercury: ['Moon'],
  Jupiter: ['Mercury', 'Venus'],
  Venus: ['Sun', 'Moon'],
  Saturn: ['Sun', 'Moon', 'Mars'],
  Rahu: ['Sun', 'Moon', 'Mars'],
  Ketu: ['Sun', 'Moon', 'Mars'],
};

/** Natural relation of `a` towards `b`: self | friend | enemy | neutral. */
function naturalRelation(a, b) {
  if (a === b) return 'self';
  if (FRIENDS[a]?.includes(b)) return 'friend';
  if (ENEMIES[a]?.includes(b)) return 'enemy';
  // Nodes are not in every planet's list; mirror the node's own view.
  if (NODES.includes(b) && !NODES.includes(a)) {
    if (FRIENDS[b].includes(a)) return 'friend';
    if (ENEMIES[b].includes(a)) return 'enemy';
  }
  return 'neutral';
}

const longitude = (p) => signIdx(p.sign) * 30 + Number(p.degree);

// Combustion orbs (degrees from the Sun); Mercury and Venus use a smaller orb when retrograde.
const COMBUST_ORB = { Moon: 12, Mars: 17, Mercury: 14, Jupiter: 11, Venus: 10, Saturn: 15 };
const COMBUST_ORB_RETRO = { Mercury: 12, Venus: 8 };

function computeCombustion(planets) {
  const sun = planets.find((p) => p.planet === 'Sun');
  if (!sun) return [];
  return planets
    .filter((p) => COMBUST_ORB[p.planet])
    .map((p) => {
      const raw = Math.abs(longitude(p) - longitude(sun)) % 360;
      const separation = raw > 180 ? 360 - raw : raw;
      const orb = (p.retrograde && COMBUST_ORB_RETRO[p.planet]) || COMBUST_ORB[p.planet];
      return { planet: p.planet, separation: Number(separation.toFixed(2)), orb, combust: separation < orb };
    });
}

/** Planets in the same sign in D1 and D9 (Vargottama). Needs the D9 chart; null when absent. */
function computeVargottama(planets, d9) {
  if (!d9) return null;
  return planets
    .filter((p) => CLASSICAL_PLANETS.includes(p.planet))
    .filter((p) => {
      const n = d9.planets.find((x) => x.planet === p.planet);
      return n && n.sign === signIdx(p.sign) + 1;
    })
    .map((p) => p.planet);
}

/** Parashari functional nature of the planets for a Lagna. */
function functionalNature(lagnaSign) {
  const lagna = signIdx(lagnaSign);
  const owned = {};
  for (let h = 1; h <= 12; h += 1) {
    const lord = SIGN_LORDS[(lagna + h - 1) % 12];
    (owned[lord] = owned[lord] || []).push(h);
  }
  const ownsAny = (planet, houses) => (owned[planet] || []).some((h) => houses.includes(h));
  const planets = Object.keys(owned);

  const yogakaraka = planets.filter((p) => ownsAny(p, [4, 7, 10]) && ownsAny(p, [5, 9]));
  const benefics = planets.filter((p) => !yogakaraka.includes(p) && ownsAny(p, TRIKONA));
  const malefics = planets.filter((p) => !yogakaraka.includes(p) && !benefics.includes(p) && ownsAny(p, [3, 6, 11]));
  const marakas = planets.filter((p) => ownsAny(p, [2, 7]));
  return {
    lagnaLord: SIGN_LORDS[lagna],
    eighthLord: SIGN_LORDS[(lagna + 7) % 12],
    ownedHouses: owned,
    yogakaraka, benefics, malefics, marakas,
  };
}

/**
 * Jaimini Chara Karakas (seven-planet scheme): planets ranked by degree
 * within their sign, highest first. Karakamsa is the Atmakaraka's D9 sign.
 */
function jaiminiKarakas(planets, d9) {
  const order = ['Atmakaraka', 'Amatyakaraka', 'Bhratrukaraka', 'Matrukaraka', 'Putrakaraka', 'Gnatikaraka', 'Darakaraka'];
  const ranked = planets
    .filter((p) => CLASSICAL_PLANETS.includes(p.planet))
    .sort((a, b) => Number(b.degree) - Number(a.degree));
  const karakas = ranked.map((p, i) => ({ karaka: order[i], planet: p.planet, degree: Number(p.degree) }));
  const ak = karakas[0];
  const akD9 = ak && d9 ? d9.planets.find((x) => x.planet === ak.planet) : null;
  return { karakas, karakamsa: akD9 ? { sign: SIGNS[akD9.sign - 1], planet: ak.planet } : null };
}

function kaalSarpType(planets, present) {
  const types = ['Anant', 'Kulik', 'Vasuki', 'Shankhpal', 'Padma', 'Mahapadma', 'Takshak', 'Karkotak', 'Shankhchur', 'Ghatak', 'Vishdhar', 'Sheshnag'];
  const rahu = planets.find((p) => p.planet === 'Rahu');
  if (!present || !rahu) return null;
  return { rahuHouse: rahu.house, type: types[rahu.house - 1] };
}

/** Balance of the first (birth) Mahadasha as years/months/days. */
function dashaBalance(tree, birthDate) {
  const first = (tree || [])[0];
  if (!first) return null;
  const from = new Date(`${birthDate}T00:00:00Z`);
  const to = new Date(`${first.endDate}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to) || to <= from) return null;
  let years = to.getUTCFullYear() - from.getUTCFullYear();
  let months = to.getUTCMonth() - from.getUTCMonth();
  let days = to.getUTCDate() - from.getUTCDate();
  if (days < 0) { months -= 1; days += new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 0)).getUTCDate(); }
  if (months < 0) { years -= 1; months += 12; }
  return { planet: first.planet, years, months, days };
}

/**
 * Analysis of every Mahadasha: which houses its lord owns, where it sits,
 * its dignity, strength and functional nature - plus, for each Antardasha,
 * the natural relation to the Mahadasha lord and its position from it.
 */
function analyseDashas({ tree, planets, lagnaSign, shadbala, today }) {
  const byName = Object.fromEntries(planets.map((p) => [p.planet, p]));
  const nature = functionalNature(lagnaSign);
  const natureOf = (p) => (nature.yogakaraka.includes(p) ? 'yogakaraka' : nature.benefics.includes(p) ? 'benefic'
    : nature.malefics.includes(p) ? 'malefic' : 'neutral');

  return (tree || []).map((maha) => {
    const p = byName[maha.planet];
    const dignity = p && CLASSICAL_PLANETS.includes(maha.planet) ? dignityOf(maha.planet, p.sign) : null;
    // Rahu/Ketu own no signs: they act through the lord of the sign they occupy.
    const dispositor = p && NODES.includes(maha.planet) ? SIGN_LORDS[signIdx(p.sign)] : null;
    return {
      planet: maha.planet,
      startDate: maha.startDate,
      endDate: maha.endDate,
      isCurrent: maha.startDate <= today && today <= maha.endDate,
      owned: nature.ownedHouses[maha.planet] || [],
      dispositor,
      house: p ? p.house : null,
      sign: p ? p.sign : null,
      dignity,
      tone: p ? toneOfPlacement(p.house, dignity || 'neutral') : 'neutral',
      nature: natureOf(maha.planet),
      shadbalaPercent: shadbala?.summary?.[maha.planet]?.percentage_strength ?? null,
      antars: (maha.children || []).map((a) => {
        const ap = byName[a.planet];
        const fromMaha = p && ap ? houseFrom(p.house, ap.house) : null;
        return {
          planet: a.planet,
          startDate: a.startDate,
          endDate: a.endDate,
          // How the Mahadasha lord regards the Antardasha lord (friendship is not symmetric).
          relation: naturalRelation(maha.planet, a.planet),
          fromMaha,
          tone: fromMaha ? toneOfPlacement(fromMaha, 'neutral') : 'neutral',
          isCurrent: a.startDate <= today && today <= a.endDate && maha.startDate <= today && today <= maha.endDate,
        };
      }),
    };
  });
}

const GAND_MOOL = ['Ashwini', 'Ashlesha', 'Magha', 'Jyeshtha', 'Mula', 'Revati'];

/**
 * Additional yogas and doshas (each a mechanical, classical definition).
 * Returns { yogas, doshas } of { key, name, planets, houses, detail? }.
 */
function moreYogasAndDoshas(planets, lagnaSign, { moonNakshatra, kaalSarpPresent } = {}) {
  const by = Object.fromEntries(planets.map((p) => [p.planet, p]));
  const yogas = [];
  const doshas = [];
  const lordOfHouse = (h) => SIGN_LORDS[(signIdx(lagnaSign) + h - 1) % 12];
  const moon = by.Moon;
  const sun = by.Sun;
  const dig = (n) => (by[n] ? dignityOf(n, by[n].sign) : null);
  const strongSign = (n) => ['own', 'exalted'].includes(dig(n));
  const inHouses = (n, list) => by[n] && list.includes(by[n].house);

  // Parivartana: two planets in each other's own sign.
  const classical = CLASSICAL_PLANETS.filter((n) => by[n]);
  for (let i = 0; i < classical.length; i += 1) {
    for (let j = i + 1; j < classical.length; j += 1) {
      const a = classical[i];
      const b = classical[j];
      if ((OWN_SIGNS[b] || []).includes(by[a].sign) && (OWN_SIGNS[a] || []).includes(by[b].sign)) {
        const hs = [by[a].house, by[b].house];
        const kind = hs.some((h) => DUSTHANA.includes(h)) ? 'dainya' : hs.includes(3) ? 'khala' : 'maha';
        yogas.push({ key: 'parivartanaYoga', name: 'Parivartana Yoga', planets: [a, b], houses: hs, detail: kind });
      }
    }
  }

  // Adhi Yoga: Mercury, Venus and Jupiter each in the 6th/7th/8th from the Moon.
  if (moon && BENEFICS.every((n) => by[n] && [6, 7, 8].includes(houseFrom(moon.house, by[n].house)))) {
    yogas.push({ key: 'adhiYoga', name: 'Adhi Yoga', planets: BENEFICS, houses: [] });
  }

  // Amala Yoga: a natural benefic in the 10th from the Lagna or from the Moon.
  const amalaLagna = BENEFICS.filter((n) => inHouses(n, [10]));
  const amalaMoon = moon ? BENEFICS.filter((n) => by[n] && houseFrom(moon.house, by[n].house) === 10) : [];
  if (amalaLagna.length || amalaMoon.length) {
    yogas.push({ key: 'amalaYoga', name: 'Amala Yoga', planets: [...new Set([...amalaLagna, ...amalaMoon])], houses: [], detail: amalaLagna.length ? 'lagna' : 'moon' });
  }

  // Lakshmi Yoga: 9th lord in own/exalted sign in a kendra or trikona, with a well-placed Lagna lord.
  const l9 = lordOfHouse(9);
  const l1 = lordOfHouse(1);
  if (by[l9] && strongSign(l9) && inHouses(l9, [...KENDRA, ...TRIKONA])
    && by[l1] && (inHouses(l1, [...KENDRA, ...TRIKONA]) || strongSign(l1))) {
    yogas.push({ key: 'lakshmiYoga', name: 'Lakshmi Yoga', planets: [...new Set([l9, l1])], houses: [by[l9].house] });
  }

  // Saraswati Yoga: Jupiter, Venus, Mercury in kendra/trikona/2nd, Jupiter in own or exalted sign.
  if (BENEFICS.every((n) => inHouses(n, [1, 2, 4, 5, 7, 9, 10])) && strongSign('Jupiter')) {
    yogas.push({ key: 'saraswatiYoga', name: 'Saraswati Yoga', planets: BENEFICS, houses: [] });
  }

  // Vasumati Yoga: the three benefics in upachaya houses (3, 6, 10, 11) from the Lagna or the Moon.
  const upachaya = [3, 6, 10, 11];
  const vasuLagna = BENEFICS.every((n) => inHouses(n, upachaya));
  const vasuMoon = moon && BENEFICS.every((n) => by[n] && upachaya.includes(houseFrom(moon.house, by[n].house)));
  if (vasuLagna || vasuMoon) yogas.push({ key: 'vasumatiYoga', name: 'Vasumati Yoga', planets: BENEFICS, houses: [] });

  // Dharma-Karmadhipati: the 9th and 10th lords together, or one planet owning both.
  const l10 = lordOfHouse(10);
  if (l9 === l10 && by[l9]) {
    yogas.push({ key: 'dharmaKarmadhipatiYoga', name: 'Dharma-Karmadhipati Yoga', planets: [l9], houses: [by[l9].house] });
  } else if (by[l9] && by[l10] && by[l9].house === by[l10].house) {
    yogas.push({ key: 'dharmaKarmadhipatiYoga', name: 'Dharma-Karmadhipati Yoga', planets: [l9, l10], houses: [by[l9].house] });
  }

  // Neecha Bhanga: a debilitated planet whose dispositor, or the planet exalted in that sign, is in a kendra from the Lagna or Moon.
  for (const p of classical) {
    if (dig(p) !== 'debilitated') continue;
    const sign = by[p].sign;
    const dispositor = SIGN_LORDS[signIdx(sign)];
    const exaltedHere = Object.keys(EXALTATION).find((n) => EXALTATION[n] === sign);
    const inKendra = (n) => by[n] && (KENDRA.includes(by[n].house) || (moon && KENDRA.includes(houseFrom(moon.house, by[n].house))));
    if (inKendra(dispositor) || (exaltedHere && inKendra(exaltedHere))) {
      yogas.push({ key: 'neechaBhangaRajaYoga', name: 'Neecha Bhanga Raja Yoga', planets: [p, dispositor], houses: [by[p].house] });
    }
  }

  // Guru-Mangal Yoga: Jupiter and Mars in the same house or opposite each other.
  if (by.Jupiter && by.Mars && [1, 7].includes(houseFrom(by.Jupiter.house, by.Mars.house))) {
    yogas.push({ key: 'guruMangalYoga', name: 'Guru-Mangal Yoga', planets: ['Jupiter', 'Mars'], houses: [by.Jupiter.house] });
  }

  // Vesi / Vosi / Ubhayachari: planets (not Moon or nodes) in the 2nd / 12th from the Sun.
  if (sun) {
    const around = ['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].filter((n) => by[n]);
    const second = around.filter((n) => houseFrom(sun.house, by[n].house) === 2);
    const twelfth = around.filter((n) => houseFrom(sun.house, by[n].house) === 12);
    if (second.length && twelfth.length) yogas.push({ key: 'ubhayachariYoga', name: 'Ubhayachari Yoga', planets: [...second, ...twelfth], houses: [] });
    else if (second.length) yogas.push({ key: 'vesiYoga', name: 'Vesi Yoga', planets: second, houses: [] });
    else if (twelfth.length) yogas.push({ key: 'vosiYoga', name: 'Vosi Yoga', planets: twelfth, houses: [] });
  }

  // Kartari around the Lagna: planets in both the 2nd and the 12th.
  const inHouse = (h, set) => set.filter((n) => by[n] && by[n].house === h);
  const beneficsHere = ['Jupiter', 'Venus', 'Mercury'];
  const maleficsHere = ['Sun', 'Mars', 'Saturn', 'Rahu', 'Ketu'];
  if (inHouse(2, beneficsHere).length && inHouse(12, beneficsHere).length) {
    yogas.push({ key: 'shubhaKartariYoga', name: 'Shubha Kartari Yoga', planets: [...inHouse(2, beneficsHere), ...inHouse(12, beneficsHere)], houses: [2, 12] });
  }
  if (inHouse(2, maleficsHere).length && inHouse(12, maleficsHere).length) {
    doshas.push({ key: 'paapaKartariDosha', name: 'Papa Kartari Dosha', planets: [...inHouse(2, maleficsHere), ...inHouse(12, maleficsHere)], houses: [2, 12] });
  }

  // Doshas ---------------------------------------------------------------
  if (moon && by.Jupiter && [6, 8, 12].includes(houseFrom(by.Jupiter.house, moon.house)) && !KENDRA.includes(moon.house)) {
    doshas.push({ key: 'shakataDosha', name: 'Shakata Yoga', planets: ['Moon', 'Jupiter'], houses: [moon.house] });
  }
  if (moonNakshatra && GAND_MOOL.includes(canonicalNakshatra(moonNakshatra))) {
    doshas.push({ key: 'gandMoolDosha', name: 'Gand Mool Dosha', planets: ['Moon'], houses: moon ? [moon.house] : [], detail: canonicalNakshatra(moonNakshatra) });
  }
  if (moon && by.Mars && [1, 2, 4, 7, 8, 12].includes(houseFrom(moon.house, by.Mars.house))) {
    doshas.push({ key: 'mangalFromMoonDosha', name: 'Mangal Dosha from the Moon', planets: ['Mars'], houses: [by.Mars.house] });
  }
  const pitru = (by.Rahu && by.Rahu.house === 9) || (by.Ketu && by.Ketu.house === 9)
    || (sun && sun.house === 9 && ['Rahu', 'Ketu', 'Saturn'].some((n) => by[n] && by[n].house === 9));
  if (pitru) doshas.push({ key: 'pitruDosha', name: 'Pitru Dosha', planets: ['Sun'], houses: [9] });

  const ksd = kaalSarpType(planets, kaalSarpPresent);
  if (ksd) doshas.push({ key: 'kaalSarpType', name: 'Kaal Sarp type', planets: ['Rahu', 'Ketu'], houses: [ksd.rahuHouse], detail: ksd.type });

  return { yogas, doshas };
}

module.exports = {
  naturalRelation, computeCombustion, computeVargottama, functionalNature, jaiminiKarakas,
  kaalSarpType, dashaBalance, analyseDashas, moreYogasAndDoshas,
};
