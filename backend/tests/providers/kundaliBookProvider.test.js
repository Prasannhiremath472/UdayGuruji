const mockPost = jest.fn();
jest.mock('axios', () => ({
  create: jest.fn(() => ({ post: mockPost, get: jest.fn() })),
}));

const chartFixture = require('../fixtures/chart-d2.json');
const shadbalaSummary = require('../fixtures/shadbala-summary.json');
const shadbalaBreakup = require('../fixtures/shadbala-breakup.json');
const dasaInfo = require('../fixtures/dasa-information.json');
const horaFixture = require('../fixtures/hora-timings.json');
const extendedFixture = require('../fixtures/planets_extended.json');
const goodBadFixture = require('../fixtures/good-bad-times.json');

const provider = require('../../src/providers/astrology/kundaliBookProvider');

const birth = {
  year: 1990, month: 1, date: 1, hours: 10, minutes: 0,
  latitude: 28.6139, longitude: 77.209, utcOffsetHours: 5.5,
};

const httpError = (status) => Object.assign(new Error(`HTTP ${status}`), { response: { status } });

/** Default happy-path responses, overridable per path. */
function routeMock(overrides = {}) {
  mockPost.mockImplementation((path, body) => {
    if (overrides[path]) return overrides[path](body);
    if (/-chart-info$/.test(path)) return Promise.resolve({ data: chartFixture });
    switch (path) {
      case '/shadbala/summary': return Promise.resolve({ data: shadbalaSummary });
      case '/shadbala/break-up': return Promise.resolve({ data: shadbalaBreakup });
      case '/vimsottari/dasa-information': return Promise.resolve({ data: dasaInfo });
      case '/planets/extended': return Promise.resolve({ data: extendedFixture });
      case '/good-bad-times': return Promise.resolve({ data: goodBadFixture });
      case '/hora-timings': return Promise.resolve({ data: horaFixture });
      case '/choghadiya-timings': return Promise.resolve({ data: { output: JSON.stringify({ 1: { name: 'Amrit', starts_at: '1990-01-01 07:13:44', ends_at: '1990-01-01 08:31:22' }, 2: { name: 'Shubh', starts_at: '1990-01-01 09:49:00', ends_at: '1990-01-01 11:06:38' } }) } });
      case '/lunarmonthinfo': return Promise.resolve({ data: { output: JSON.stringify({ lunar_month_name: 'Pushyam' }) } });
      case '/rituinfo': return Promise.resolve({ data: { output: { number: 6, name: 'Sisira' } } });
      case '/samvatinfo': return Promise.resolve({ data: { output: JSON.stringify(JSON.stringify({ saka_salivahana_number: 1911 })) } });
      case '/aayanam': return Promise.resolve({ data: { output: JSON.stringify({ aayanam: 'Dakshinayanam' }) } });
      case '/tithi-durations': return Promise.resolve({ data: { output: JSON.stringify({ name: 'Dwadashi', number: 5 }) } });
      case '/nakshatra-durations': return Promise.resolve({ data: { output: JSON.stringify({ name: 'Mula' }) } });
      case '/yoga-durations': return Promise.resolve({ data: { output: JSON.stringify({ 1: { name: 'Siddha' } }) } });
      case '/karana-durations': return Promise.resolve({ data: { output: JSON.stringify({ 1: { name: 'Bava' } }) } });
      case '/vedicweekday': return Promise.resolve({ data: { output: 'Monday' } });
      case '/getsunriseandset': return Promise.resolve({ data: { output: { sun_rise_time: '07:13:44', sun_set_time: '17:37:00' } } });
      default: return Promise.reject(httpError(404));
    }
  });
}

beforeEach(() => mockPost.mockReset());

describe('fetchBookData', () => {
  it('assembles every provider section and marks Bhava Chalit unavailable', async () => {
    routeMock();
    const book = await provider.fetchBookData(birth, new Date('2026-12-02T09:00:00Z'));

    expect(book.charts.status).toBe('available');
    expect(Object.keys(book.charts.data)).toHaveLength(19);
    expect(Object.keys(book.charts.data)).toEqual(expect.arrayContaining(['D2', 'D9', 'D10', 'D60']));
    expect(book.charts.data.D2.planets).toHaveLength(9);
    expect(book.shadbala.status).toBe('available');
    expect(book.shadbala.data.summary.Sun.rupas).toBeCloseTo(5.845, 2);
    expect(book.dashaNow.data).toMatchObject({
      asOf: '2026-12-02',
      maha: { planet: 'Saturn' }, antar: { planet: 'Saturn' }, pratyantar: { planet: 'Rahu' },
    });
    expect(book.panchang.status).toBe('available');
    expect(book.panchang.data.horaAtBirth).toMatchObject({ lord: 'Jupiter' }); // 10:00 falls in 09:13-10:13? see fixture
    expect(book.ascendant).toMatchObject({
      status: 'available',
      data: { sign: 11, signName: 'Aquarius', nakshatra: 'Dhanishta', pada: 3, nakshatraLord: 'Mars' },
    });
    expect(book.ascendant.data.degree).toBeCloseTo(2.13, 2);
    expect(Object.keys(book.panchang.data.timesOfDay)).toEqual(expect.arrayContaining(['rahu_kalam', 'yama_gandam', 'gulika_kalam', 'abhijit', 'varjyam']));
    expect(book.bhavaChalit).toMatchObject({ status: 'unavailable' });
    expect(book.meta).toMatchObject({ ayanamsha: 'lahiri', observationPoint: 'topocentric' });
  });

  it('sends identical astronomical settings with every request', async () => {
    routeMock();
    await provider.fetchBookData(birth);
    const bodies = mockPost.mock.calls
      .filter(([path]) => /-chart-info$|^\/shadbala|dasa-information/.test(path))
      .map(([, body]) => body);
    expect(bodies.length).toBeGreaterThan(20);
    for (const b of bodies) {
      expect(b.settings).toEqual({ observation_point: 'topocentric', ayanamsha: 'lahiri' });
      expect(b.config).toEqual(b.settings);
      expect(b).toMatchObject({ latitude: 28.6139, longitude: 77.209, timezone: 5.5, year: 1990 });
    }
  });

  it('marks only the failing charts as missing and keeps the rest (partial)', async () => {
    routeMock({
      '/d7-chart-info': () => Promise.reject(httpError(500)),
      '/d30-chart-info': () => Promise.resolve({ data: { output: {} } }), // invalid shape
    });
    const book = await provider.fetchBookData(birth);
    expect(book.charts.status).toBe('partial');
    expect(Object.keys(book.charts.missing).sort()).toEqual(['D30', 'D7']);
    expect(book.charts.data.D7).toBeUndefined();
    expect(book.charts.data.D9).toBeDefined();
    expect(book.charts.missing.D30).toMatch(/invalid response/);
  });

  it('marks shadbala unavailable (not fabricated) when the provider refuses', async () => {
    routeMock({ '/shadbala/summary': () => Promise.reject(httpError(403)) });
    const book = await provider.fetchBookData(birth);
    expect(book.shadbala).toMatchObject({ status: 'unavailable', data: null });
    expect(book.shadbala.reason).toMatch(/403/);
    expect(book.charts.status).toBe('available'); // other sections unaffected
  });

  it('marks the Ascendant unavailable, and drops inauspicious times, without failing the rest', async () => {
    routeMock({
      '/planets/extended': () => Promise.resolve({ data: { output: {} } }),
      '/good-bad-times': () => Promise.reject(httpError(500)),
    });
    const book = await provider.fetchBookData(birth);
    expect(book.ascendant).toMatchObject({ status: 'unavailable', data: null });
    expect(book.panchang.data.timesOfDay).toBeNull();
    expect(book.panchang.status).not.toBe('unavailable');
    expect(book.charts.status).toBe('available');
  });

  it('marks all charts unavailable when none can be fetched', async () => {
    routeMock(Object.fromEntries(
      ['d2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd10', 'd11', 'd12', 'd16', 'd20', 'd24', 'd27', 'd30', 'd40', 'd45', 'd60']
        .map((d) => [`/${d}-chart-info`, () => Promise.reject(httpError(500))])
        .concat([['/navamsa-chart-info', () => Promise.reject(httpError(500))]])
    ));
    const book = await provider.fetchBookData(birth);
    expect(book.charts.status).toBe('unavailable');
    expect(book.charts.data).toEqual({});
  });

  it('degrades Panchang to partial when optional endpoints fail, unavailable if the base fails', async () => {
    routeMock({ '/rituinfo': () => Promise.reject(httpError(500)) });
    expect((await provider.fetchBookData(birth)).panchang.status).toBe('partial');

    mockPost.mockReset();
    routeMock({ '/tithi-durations': () => Promise.reject(httpError(500)) });
    const book = await provider.fetchBookData(birth);
    expect(book.panchang).toMatchObject({ status: 'unavailable', data: null });
  });

  it('rejects impossible birth data before calling the provider', async () => {
    routeMock();
    await expect(provider.fetchBookData({ ...birth, month: 2, date: 30 }))
      .rejects.toMatchObject({ statusCode: 422, errorCode: 'INVALID_BIRTH_DATA' });
    expect(mockPost).not.toHaveBeenCalled();
  });
});

describe('helpers', () => {
  it('parseOutput handles plain and double-encoded JSON strings', () => {
    expect(provider.parseOutput('{"a":1}')).toEqual({ a: 1 });
    expect(provider.parseOutput(JSON.stringify(JSON.stringify({ a: 1 })))).toEqual({ a: 1 });
    expect(provider.parseOutput({ a: 1 })).toEqual({ a: 1 });
  });

  it('findPeriodAtBirth returns the containing period or null (never guesses)', () => {
    const periods = JSON.parse(horaFixture.output);
    expect(provider.findPeriodAtBirth(periods, { year: 1990, month: 1, date: 1, hours: 7, minutes: 30 }).lord).toBe('Moon');
    expect(provider.findPeriodAtBirth(periods, { year: 1990, month: 1, date: 1, hours: 3, minutes: 0 })).toBeNull();
    expect(provider.findPeriodAtBirth(null, birth)).toBeNull();
  });

  it('buildPayload maps the birth input and the single settings block', () => {
    const p = provider.buildPayload(birth);
    expect(p).toMatchObject({ timezone: 5.5, seconds: 0, settings: { ayanamsha: 'lahiri' } });
  });
});

describe('getAshtakootScore', () => {
  const out = { out_of: 36, total_score: 14, varna_kootam: {} };

  it('posts plain birth fields per person with the language in config', async () => {
    mockPost.mockResolvedValue({ data: { output: out } });
    const res = await provider.getAshtakootScore(birth, { ...birth, month: 5 }, 'hi');
    expect(res.total_score).toBe(14);
    const [path, body] = mockPost.mock.calls[0];
    expect(path).toBe('/match-making/ashtakoot-score');
    expect(body.female.settings).toBeUndefined();
    expect(body.male.month).toBe(5);
    expect(body.config).toMatchObject({ language: 'hi', ayanamsha: 'lahiri' });
  });

  it('rejects a response that is not out of 36', async () => {
    mockPost.mockResolvedValue({ data: { output: { out_of: 10, total_score: 3 } } });
    await expect(provider.getAshtakootScore(birth, birth)).rejects.toMatchObject({ statusCode: 502 });
  });
});
