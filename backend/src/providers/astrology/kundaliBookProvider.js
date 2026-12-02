const axios = require('axios');
const env = require('../../config/env');
const logger = require('../../utils/logger');
const { ApiError } = require('../../utils/apiResponse');
const panchangProvider = require('./panchangProvider');
const { DIVISIONAL_CHARTS, GRAHAS, SIGNS } = require('../../constants/bookConstants');
const {
  validateBirthInput, validateChartOutput, validateShadbala,
} = require('../../utils/bookValidators');

const client = axios.create({
  baseURL: env.astrology.baseUrl,
  timeout: 20000,
  headers: { 'Content-Type': 'application/json', 'x-api-key': env.astrology.apiKey },
});

// Free-tier friendly: a few requests in flight, staggered, with 429 backoff.
const CONCURRENCY = 3;
const STAGGER_MS = 250;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One configuration for every call so all charts, strengths and dashas
 * share the same astronomical settings (Lahiri ayanamsha, topocentric).
 * Both `settings` (used by the original endpoints) and `config` (used by
 * the newer ones) are sent with identical values.
 */
function buildPayload(birth) {
  const calc = { observation_point: 'topocentric', ayanamsha: 'lahiri' };
  return {
    year: birth.year,
    month: birth.month,
    date: birth.date,
    hours: birth.hours,
    minutes: birth.minutes,
    seconds: birth.seconds || 0,
    latitude: birth.latitude,
    longitude: birth.longitude,
    timezone: birth.utcOffsetHours,
    settings: calc,
    config: calc,
  };
}

async function callEndpoint(path, payload, retriesLeft = 2) {
  if (!env.astrology.apiKey) {
    throw new ApiError(500, 'Astrology provider is not configured', 'ASTROLOGY_PROVIDER_NOT_CONFIGURED');
  }
  try {
    const response = await client.post(path, payload);
    return response.data;
  } catch (err) {
    const status = err.response?.status;
    if (status === 429 && retriesLeft > 0) {
      await sleep((3 - retriesLeft) * 1500);
      return callEndpoint(path, payload, retriesLeft - 1);
    }
    const reason = status ? `HTTP ${status}` : err.message;
    const error = new Error(`${path}: ${reason}`);
    error.status = status;
    throw error;
  }
}

/** Provider output is sometimes a JSON string, occasionally double-encoded. */
function parseOutput(raw) {
  let value = raw;
  for (let i = 0; i < 2 && typeof value === 'string'; i += 1) {
    try { value = JSON.parse(value); } catch { break; }
  }
  return value;
}

/** Runs async task factories with limited concurrency and a stagger. */
async function runPool(tasks, concurrency = CONCURRENCY) {
  const results = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next;
      next += 1;
      results[i] = await tasks[i]();
      await sleep(STAGGER_MS);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
  return results;
}

const unavailable = (reason) => ({ status: 'unavailable', reason, data: null });

function normalizeChart(output) {
  const entries = Object.values(output);
  const asc = entries.find((e) => e.name === 'Ascendant');
  return {
    ascendantSign: asc.current_sign,
    ascendantSignName: SIGNS[asc.current_sign - 1],
    planets: GRAHAS.map((name) => {
      const p = entries.find((e) => e.name === name);
      return {
        planet: name,
        sign: p.current_sign,
        signName: SIGNS[p.current_sign - 1],
        house: p.house_number,
        retrograde: p.isRetro === 'true' || p.isRetro === true,
      };
    }),
  };
}

async function fetchCharts(payload) {
  const tasks = DIVISIONAL_CHARTS.map(({ key, endpoint }) => async () => {
    try {
      const response = await callEndpoint(endpoint, payload);
      const check = validateChartOutput(response.output);
      if (!check.valid) return { key, error: `invalid response: ${check.errors[0]}` };
      return { key, chart: normalizeChart(response.output) };
    } catch (err) {
      logger.error(`Book chart ${key} unavailable: ${err.message}`);
      return { key, error: err.message };
    }
  });
  const results = await runPool(tasks);

  const charts = {};
  const missing = {};
  for (const r of results) {
    if (r.chart) charts[r.key] = r.chart; else missing[r.key] = r.error;
  }
  const status = Object.keys(missing).length === 0 ? 'available'
    : Object.keys(charts).length === 0 ? 'unavailable' : 'partial';
  return { status, data: charts, missing };
}

async function fetchShadbala(payload) {
  try {
    const [summary, breakup] = await Promise.all([
      callEndpoint('/shadbala/summary', payload),
      callEndpoint('/shadbala/break-up', payload),
    ]);
    const check = validateShadbala(summary.output, breakup.output);
    if (!check.valid) return unavailable(`invalid response: ${check.errors[0]}`);
    return { status: 'available', data: { summary: summary.output, breakup: breakup.output } };
  } catch (err) {
    logger.error(`Book shadbala unavailable: ${err.message}`);
    return unavailable(err.message);
  }
}

/** Vimshottari state on a given date: Maha/Antar/Pratyantar lords and dates. */
async function fetchDashaOnDate(payload, event) {
  try {
    const response = await callEndpoint('/vimsottari/dasa-information', {
      ...payload,
      event_data: {
        year: event.year, month: event.month, date: event.date,
        hours: event.hours, minutes: event.minutes, seconds: 0,
      },
    });
    const parsed = parseOutput(response.output);
    if (!parsed || !parsed.maha_dasa || !parsed.antar_dasa || !parsed.pratyantar_dasa) {
      return unavailable('invalid response: missing dasha levels');
    }
    const pick = (x) => ({ planet: x.Lord, startDate: x.start_time.slice(0, 10), endDate: x.end_time.slice(0, 10) });
    return {
      status: 'available',
      data: { asOf: `${event.year}-${String(event.month).padStart(2, '0')}-${String(event.date).padStart(2, '0')}`,
        maha: pick(parsed.maha_dasa), antar: pick(parsed.antar_dasa), pratyantar: pick(parsed.pratyantar_dasa) },
    };
  } catch (err) {
    logger.error(`Book dasha-on-date unavailable: ${err.message}`);
    return unavailable(err.message);
  }
}

/** Lagna details (degree, nakshatra, pada) from /planets/extended's Ascendant entry. */
async function fetchAscendant(payload) {
  try {
    const response = await callEndpoint('/planets/extended', payload);
    const a = response.output && response.output.Ascendant;
    if (!a || !(a.current_sign >= 1 && a.current_sign <= 12) || !Number.isFinite(Number(a.normDegree))) {
      return unavailable('invalid response: Ascendant missing');
    }
    return {
      status: 'available',
      data: {
        sign: a.current_sign,
        signName: SIGNS[a.current_sign - 1],
        degree: Number(a.normDegree),
        nakshatra: a.nakshatra_name,
        pada: a.nakshatra_pada,
        nakshatraLord: a.nakshatra_vimsottari_lord,
      },
    };
  } catch (err) {
    logger.error(`Book ascendant unavailable: ${err.message}`);
    return unavailable(err.message);
  }
}

const pad = (n) => String(n).padStart(2, '0');

/** The period (hora / choghadiya) whose [start, end) contains the birth time. */
function findPeriodAtBirth(periods, birth) {
  if (!periods || typeof periods !== 'object') return null;
  const stamp = `${birth.year}-${pad(birth.month)}-${pad(birth.date)} ${pad(birth.hours)}:${pad(birth.minutes)}:00`;
  const hit = Object.values(periods).find((p) => p.starts_at <= stamp && stamp < p.ends_at);
  return hit ? { ...hit } : null;
}

async function fetchPanchang(payload, birth) {
  const safe = async (path) => {
    try { return parseOutput((await callEndpoint(path, payload)).output); } catch (err) {
      logger.error(`Book panchang ${path} unavailable: ${err.message}`);
      return null;
    }
  };

  const [base, lunarMonth, ritu, samvat, aayanam, hora, choghadiya, inauspicious] = await Promise.all([
    panchangProvider.getFullPanchang(payload).catch((err) => {
      logger.error(`Book panchang base unavailable: ${err.message}`);
      return null;
    }),
    safe('/lunarmonthinfo'), safe('/rituinfo'), safe('/samvatinfo'), safe('/aayanam'),
    safe('/hora-timings'), safe('/choghadiya-timings'),
    panchangProvider.getGoodBadTimes(payload).catch((err) => {
      logger.error(`Book good/bad times unavailable: ${err.message}`);
      return null;
    }),
  ]);

  const data = {
    base,
    lunarMonth,
    ritu,
    samvat,
    aayanam: aayanam?.aayanam || null,
    horaAtBirth: findPeriodAtBirth(hora, birth),
    choghadiyaAtBirth: findPeriodAtBirth(choghadiya, birth),
    // Abhijit, Amrit Kaal, Brahma Muhurat, Rahu Kalam, Yama Gandam, Gulika Kalam, Dur Muhurat, Varjyam.
    timesOfDay: inauspicious && Object.keys(inauspicious).length ? inauspicious : null,
  };
  const parts = [data.base, data.lunarMonth, data.ritu, data.samvat, data.aayanam];
  const status = !base ? 'unavailable' : parts.every(Boolean) ? 'available' : 'partial';
  return status === 'unavailable' ? unavailable('Panchang base data could not be fetched') : { status, data };
}

/**
 * Fetches every provider-backed section of the Kundali book. Sections are
 * independent: a failure marks only that section as unavailable.
 *
 * @param {object} birth {year, month, date, hours, minutes, latitude, longitude, utcOffsetHours}
 * @param {Date} [now] "today" for the current-dasha lookup
 */
async function fetchBookData(birth, now = new Date()) {
  const check = validateBirthInput(birth);
  if (!check.valid) {
    throw new ApiError(422, `Invalid birth data: ${check.errors.join('; ')}`, 'INVALID_BIRTH_DATA');
  }
  const payload = buildPayload(birth);
  const event = {
    year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, date: now.getUTCDate(),
    hours: now.getUTCHours(), minutes: now.getUTCMinutes(),
  };

  const [charts, shadbala, dashaNow, panchang, ascendant] = await Promise.all([
    fetchCharts(payload),
    fetchShadbala(payload),
    fetchDashaOnDate(payload, event),
    fetchPanchang(payload, birth),
    fetchAscendant(payload),
  ]);

  return {
    meta: {
      source: 'freeastrologyapi.com',
      ayanamsha: 'lahiri',
      observationPoint: 'topocentric',
      generatedAt: now.toISOString(),
    },
    charts,
    shadbala,
    dashaNow,
    panchang,
    ascendant,
    bhavaChalit: unavailable('The astrology provider does not offer a Bhava Chalit chart'),
  };
}

/**
 * Ashtakoot score for two people (used by matching; not part of the
 * single-person book). Returns the provider's score breakdown or throws.
 */
async function getAshtakootScore(female, male, language = 'en') {
  // This endpoint takes plain birth fields per person; settings go in the top-level config.
  const person = (birth) => {
    const { settings, config, ...fields } = buildPayload(birth);
    return fields;
  };
  const response = await callEndpoint('/match-making/ashtakoot-score', {
    female: person(female),
    male: person(male),
    config: { observation_point: 'topocentric', ayanamsha: 'lahiri', language },
  });
  const out = response.output;
  if (!out || typeof out.total_score !== 'number' || out.out_of !== 36) {
    throw new ApiError(502, 'Unexpected Ashtakoot response', 'ASTROLOGY_PROVIDER_ERROR');
  }
  return out;
}

module.exports = {
  fetchBookData, getAshtakootScore, buildPayload, parseOutput, normalizeChart, findPeriodAtBirth, runPool,
};
