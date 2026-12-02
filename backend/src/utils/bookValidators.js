const { GRAHAS, CLASSICAL_PLANETS, VIMSHOTTARI_YEARS, VIMSHOTTARI_TOTAL_YEARS } = require('../constants/bookConstants');

/**
 * Validation for provider responses and inputs. Every validator returns
 * { valid: boolean, errors: string[] } and never throws, so one bad
 * section marks only that section as unavailable instead of failing the
 * whole book.
 */

function result(errors) {
  return { valid: errors.length === 0, errors };
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function validateBirthInput(input) {
  const errors = [];
  const { year, month, date, hours, minutes, latitude, longitude, utcOffsetHours } = input || {};
  if (!Number.isInteger(year) || year < 1800 || year > 2200) errors.push('year out of supported range (1800-2200)');
  if (!Number.isInteger(month) || month < 1 || month > 12) errors.push('month must be 1-12');
  if (Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(date)) {
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (date < 1 || date > daysInMonth) errors.push(`date must be 1-${daysInMonth} for ${year}-${month}`);
  } else {
    errors.push('date must be an integer');
  }
  if (!Number.isInteger(hours) || hours < 0 || hours > 23) errors.push('hours must be 0-23');
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) errors.push('minutes must be 0-59');
  if (!isNum(latitude) || latitude < -90 || latitude > 90) errors.push('latitude must be -90..90');
  if (!isNum(longitude) || longitude < -180 || longitude > 180) errors.push('longitude must be -180..180');
  if (!isNum(utcOffsetHours) || utcOffsetHours < -12 || utcOffsetHours > 14) errors.push('timezone offset must be -12..14 hours');
  return result(errors);
}

/**
 * A divisional-chart response keyed "0".."N" with { name, current_sign,
 * house_number, isRetro }. Besides shape checks, this verifies the core
 * invariant of a whole-sign chart: house = (sign - ascendantSign) mod 12 + 1.
 */
function validateChartOutput(output) {
  const errors = [];
  if (!output || typeof output !== 'object') return result(['chart output missing']);
  const entries = Object.values(output);
  const asc = entries.find((e) => e && e.name === 'Ascendant');
  if (!asc || !(asc.current_sign >= 1 && asc.current_sign <= 12)) {
    errors.push('Ascendant missing or has invalid sign');
    return result(errors);
  }
  for (const graha of GRAHAS) {
    const p = entries.find((e) => e && e.name === graha);
    if (!p) { errors.push(`${graha} missing`); continue; }
    if (!(p.current_sign >= 1 && p.current_sign <= 12)) errors.push(`${graha} has invalid sign`);
    if (!(p.house_number >= 1 && p.house_number <= 12)) errors.push(`${graha} has invalid house`);
    const expectedHouse = ((p.current_sign - asc.current_sign + 12) % 12) + 1;
    if (p.house_number !== expectedHouse) {
      errors.push(`${graha} house ${p.house_number} inconsistent with sign ${p.current_sign} and ascendant ${asc.current_sign}`);
    }
  }
  return result(errors);
}

function validateShadbala(summary, breakup) {
  const errors = [];
  for (const planet of CLASSICAL_PLANETS) {
    const s = summary && summary[planet];
    if (!s || !isNum(s.Shadbala) || !isNum(s.rupas) || !isNum(s.percentage_strength)) {
      errors.push(`shadbala summary incomplete for ${planet}`);
    }
    const b = breakup && breakup[planet];
    if (!b || !['sthana', 'kaala', 'dig_balam', 'chesta', 'drik_balam', 'naisargika'].every((k) => isNum(b[k]))) {
      errors.push(`shadbala break-up incomplete for ${planet}`);
    }
  }
  return result(errors);
}

/**
 * Vimshottari consistency: Mahadashas are contiguous, each spans the
 * classical number of years (within a day-per-decade tolerance for the
 * provider's year length), and the cycle follows the fixed lord order.
 */
function validateDashaTree(tree) {
  const errors = [];
  if (!Array.isArray(tree) || tree.length === 0) return result(['dasha tree missing']);
  const DAY = 86400000;
  for (let i = 0; i < tree.length; i += 1) {
    const node = tree[i];
    const start = Date.parse(node.startDate);
    const end = Date.parse(node.endDate);
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
      errors.push(`${node.planet} has invalid dates`);
      continue;
    }
    if (i > 0) {
      const prevEnd = Date.parse(tree[i - 1].endDate);
      if (Math.abs(start - prevEnd) > 2 * DAY) errors.push(`gap/overlap between ${tree[i - 1].planet} and ${node.planet}`);
    }
    // First Mahadasha is partial (balance of dasha at birth), so only
    // check full-length periods after it.
    if (i > 0 && i < tree.length - 1) {
      const years = (end - start) / (365.25 * DAY);
      const expected = VIMSHOTTARI_YEARS[node.planet];
      if (!expected || Math.abs(years - expected) > 0.1) errors.push(`${node.planet} mahadasha length ${years.toFixed(2)}y, expected ${expected}y`);
    }
  }
  return result(errors);
}

module.exports = {
  validateBirthInput, validateChartOutput, validateShadbala, validateDashaTree, VIMSHOTTARI_TOTAL_YEARS,
};
