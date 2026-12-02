const kundaliService = require('./kundaliService');
const kundaliBookRepository = require('../repositories/kundaliBookRepository');
const bookProvider = require('../providers/astrology/kundaliBookProvider');
const interpretation = require('./bookInterpretationService');
const advanced = require('./bookAdvancedService');
const vimshottari = require('./vimshottariService');
const { validateDashaTree } = require('../utils/bookValidators');
const logger = require('../utils/logger');

const inFlight = new Map();

/** Rebuilds the Maha -> Antar tree from the flat kundali_dashas rows. */
function buildDashaTree(dashas) {
  const byId = {};
  for (const d of dashas || []) {
    byId[d.id] = { planet: d.planet, startDate: String(d.start_date).slice(0, 10), endDate: String(d.end_date).slice(0, 10), level: d.dasha_level, parentId: d.parent_dasha_id, children: [] };
  }
  const roots = [];
  for (const d of dashas || []) {
    const node = byId[d.id];
    if (d.parent_dasha_id && byId[d.parent_dasha_id]) byId[d.parent_dasha_id].children.push(node);
    else if (d.dasha_level === 1) roots.push(node);
  }
  return roots;
}

function birthInputFrom(kundali) {
  const [year, month, date] = String(kundali.date_of_birth).slice(0, 10).split('-').map(Number);
  const [hours, minutes] = String(kundali.time_of_birth).split(':').map(Number);
  return {
    year, month, date, hours, minutes, seconds: 0,
    latitude: parseFloat(kundali.latitude),
    longitude: parseFloat(kundali.longitude),
    utcOffsetHours: kundali.utc_offset_minutes / 60,
  };
}

async function safeTransits(kundaliId) {
  try {
    const t = await kundaliService.getTransitsForKundali(kundaliId, { isAuthenticated: true });
    return { status: 'available', data: { generatedAt: t.generatedAt, transits: t.transits } };
  } catch (err) {
    logger.error(`Book transits unavailable: ${err.message}`);
    return { status: 'unavailable', reason: err.message, data: null };
  }
}

async function buildBook(kundali) {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const birth = birthInputFrom(kundali);

  const [providerData, transits] = await Promise.all([
    bookProvider.fetchBookData(birth, now),
    safeTransits(kundali.id),
  ]);

  const planets = kundali.planets;
  const lagnaSign = kundali.lagna;

  // Dasha: provider dates for Maha/Antar, calculated Pratyantar split.
  const tree = buildDashaTree(kundali.dashas);
  // Full third level: every Antardasha of every Mahadasha, past and future (81 x 9 sub-periods).
  const dashaTree = vimshottari.withPratyantars(tree, today, tree.length, { includePast: true });
  const current = vimshottari.currentPeriods(tree, today);
  const treeCheck = validateDashaTree(tree);
  const apiNow = providerData.dashaNow.data;
  const pratyantarMatchesProvider = apiNow && current?.pratyantar
    ? apiNow.pratyantar.planet === current.pratyantar.planet : null;

  const shadbala = providerData.shadbala.data;
  const baseExtras = interpretation.extendedYogasAndDoshas(planets, lagnaSign);
  const kaalSarpPresent = (kundali.doshas || []).some((d) => /Kaal Sarp/i.test(d.dosha_name) && d.present);
  const moreExtras = advanced.moreYogasAndDoshas(planets, lagnaSign, { moonNakshatra: kundali.nakshatra, kaalSarpPresent });
  const dedupe = (list) => { const seen = new Set(); return list.filter((x) => (seen.has(x.key) ? false : seen.add(x.key))); };
  const extraYogas = dedupe([...baseExtras.yogas, ...moreExtras.yogas]);
  const extraDoshas = dedupe([...baseExtras.doshas, ...moreExtras.doshas]);
  const d9 = providerData.charts.data?.D9 || null;

  const saturnTransit = transits.data?.transits?.find((t) => t.planet === 'Saturn');
  const sadeSati = saturnTransit
    ? interpretation.sadeSatiFromTransits(kundali.rashi, saturnTransit.currentSign) : null;

  const lifeAreas = interpretation.analyseLifeAreas({
    planets, lagnaSign, doshas: kundali.doshas, charts: providerData.charts, shadbala, gender: kundali.gender,
  });
  const remedies = interpretation.analyseRemedies({
    planets, lagnaSign, shadbala, doshas: kundali.doshas, extraDoshas, currentMaha: current?.maha.planet, sadeSati,
  });

  return {
    kundaliId: kundali.id,
    meta: {
      ...providerData.meta,
      asOf: today,
      validation: {
        chartsComplete: providerData.charts.status === 'available',
        dashaTreeValid: treeCheck.valid,
        dashaTreeErrors: treeCheck.errors,
        pratyantarMatchesProvider,
      },
    },
    provider: {
      charts: providerData.charts,
      shadbala: providerData.shadbala,
      dashaNow: providerData.dashaNow,
      panchang: providerData.panchang,
      ascendant: providerData.ascendant,
      bhavaChalit: providerData.bhavaChalit,
    },
    calculated: {
      dasha: {
        tree: dashaTree,
        current,
        balance: advanced.dashaBalance(tree, String(kundali.date_of_birth).slice(0, 10)),
        analysis: advanced.analyseDashas({ tree, planets, lagnaSign, shadbala, today }),
      },
      combustion: advanced.computeCombustion(planets),
      vargottama: advanced.computeVargottama(planets, d9),
      functionalNature: advanced.functionalNature(lagnaSign),
      jaimini: advanced.jaiminiKarakas(planets, d9),
      houses: interpretation.analyseHouses(planets, lagnaSign),
      aspects: interpretation.computeAspects(planets),
      conjunctions: interpretation.computeConjunctions(planets),
      strengths: interpretation.planetStrengths(planets, shadbala),
      extraYogas,
      extraDoshas,
      kootaAttributes: interpretation.nativeKootaAttributes(kundali.rashi, kundali.nakshatra),
      transits,
      sadeSati,
    },
    interpretation: { lifeAreas, remedies },
  };
}

/**
 * Returns the complete book data for a kundali, generating (and caching)
 * it on first request. Access control is the same as viewing the kundali.
 */
async function getBook(id, { accessToken, isAuthenticated = false, refresh = false } = {}) {
  const kundali = await kundaliService.getKundaliById(id, { accessToken, isAuthenticated });

  if (!(refresh && isAuthenticated)) {
    const cached = await kundaliBookRepository.find(kundali.id);
    if (cached) return cached;
  }

  // Collapse concurrent requests for the same kundali into one provider run.
  if (!inFlight.has(kundali.id)) {
    const job = buildBook(kundali)
      .then(async (book) => {
        await kundaliBookRepository.save(kundali.id, book);
        return book;
      })
      .finally(() => inFlight.delete(kundali.id));
    inFlight.set(kundali.id, job);
  }
  return inFlight.get(kundali.id);
}

module.exports = { getBook, buildBook, buildDashaTree, birthInputFrom };
