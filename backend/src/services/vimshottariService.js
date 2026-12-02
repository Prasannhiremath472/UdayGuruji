const { VIMSHOTTARI_YEARS, VIMSHOTTARI_ORDER, VIMSHOTTARI_TOTAL_YEARS } = require('../constants/bookConstants');

/**
 * Pratyantardasha (third level) is not offered by the provider as a full
 * table (only for one queried date). It is a fixed proportional split of
 * each Antardasha: within an Antardasha, nine sub-periods run in the
 * Vimshottari cycle starting from the Antardasha lord, each lasting
 * (antardasha length) x (sub-lord's years / 120). The Antardasha dates
 * themselves come from the provider; only this split is calculated here.
 */
function computePratyantars(antar) {
  const start = Date.parse(antar.startDate);
  const end = Date.parse(antar.endDate);
  const startIdx = VIMSHOTTARI_ORDER.indexOf(antar.planet);
  if (Number.isNaN(start) || Number.isNaN(end) || startIdx < 0) return [];

  const span = end - start;
  const rows = [];
  let cursor = start;
  for (let i = 0; i < VIMSHOTTARI_ORDER.length; i += 1) {
    const lord = VIMSHOTTARI_ORDER[(startIdx + i) % VIMSHOTTARI_ORDER.length];
    const length = span * (VIMSHOTTARI_YEARS[lord] / VIMSHOTTARI_TOTAL_YEARS);
    const next = i === VIMSHOTTARI_ORDER.length - 1 ? end : cursor + length;
    rows.push({
      level: 3,
      planet: lord,
      startDate: new Date(cursor).toISOString().slice(0, 10),
      endDate: new Date(next).toISOString().slice(0, 10),
    });
    cursor = next;
  }
  return rows;
}

/** The dasha node (at any level) whose range contains `dateStr` (YYYY-MM-DD). */
function findNodeAt(nodes, dateStr) {
  return (nodes || []).find((n) => n.startDate <= dateStr && dateStr <= n.endDate) || null;
}

/**
 * Current Maha/Antar/Pratyantar for a date, using the provider's Maha and
 * Antar dates and the calculated Pratyantar split.
 */
function currentPeriods(tree, dateStr) {
  const maha = findNodeAt(tree, dateStr);
  if (!maha) return null;
  const antar = findNodeAt(maha.children, dateStr);
  const pratyantar = antar ? findNodeAt(computePratyantars(antar), dateStr) : null;
  return {
    maha: { planet: maha.planet, startDate: maha.startDate, endDate: maha.endDate },
    antar: antar ? { planet: antar.planet, startDate: antar.startDate, endDate: antar.endDate } : null,
    pratyantar,
  };
}

/**
 * Attaches calculated Pratyantardashas (level 3) to the Antardashas of the
 * Mahadashas that are running now and next (or, with includePast, from the first Mahadasha).
 */
function withPratyantars(tree, dateStr, mahaCount = 2, { includePast = false } = {}) {
  const idx = (tree || []).findIndex((m) => m.startDate <= dateStr && dateStr <= m.endDate);
  const from = includePast || idx < 0 ? 0 : idx;
  return (tree || []).map((maha, i) => {
    if (i < from || i >= from + mahaCount) return maha;
    return {
      ...maha,
      children: (maha.children || []).map((antar) => ({ ...antar, children: computePratyantars(antar) })),
    };
  });
}

module.exports = { computePratyantars, findNodeAt, currentPeriods, withPratyantars };
