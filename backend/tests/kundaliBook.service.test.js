jest.mock('../src/providers/astrology/kundaliBookProvider', () => ({ fetchBookData: jest.fn() }));
jest.mock('../src/repositories/kundaliBookRepository', () => ({ find: jest.fn(), save: jest.fn() }));
jest.mock('../src/services/kundaliService', () => ({
  getTransitsForKundali: jest.fn(),
  getKundaliById: jest.fn(),
}));

const bookProvider = require('../src/providers/astrology/kundaliBookProvider');
const bookRepo = require('../src/repositories/kundaliBookRepository');
const kundaliService = require('../src/services/kundaliService');
const { buildBook, getBook, buildDashaTree, birthInputFrom } = require('../src/services/kundaliBookService');
const { kundali, book: sample } = require('./fixtures/sampleKundali.json');

const providerData = () => JSON.parse(JSON.stringify({ meta: sample.meta, ...sample.provider }));
const unavailable = (reason) => ({ status: 'unavailable', reason, data: null });
const transitsOk = { generatedAt: '2026-12-02T09:00:00Z', transits: sample.calculated.transits.data.transits };

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2026-12-02T09:00:00Z'));
  kundaliService.getTransitsForKundali.mockResolvedValue(transitsOk);
});
afterEach(() => jest.useRealTimers());

describe('birthInputFrom / buildDashaTree', () => {
  it('converts the stored kundali row into provider birth input', () => {
    expect(birthInputFrom(kundali)).toEqual({
      year: 1990, month: 1, date: 1, hours: 10, minutes: 0, seconds: 0,
      latitude: 28.6139, longitude: 77.209, utcOffsetHours: 5.5,
    });
  });
  it('rebuilds the Maha -> Antar tree from flat rows', () => {
    const tree = buildDashaTree(kundali.dashas);
    expect(tree).toHaveLength(9);
    expect(tree[0].children).toHaveLength(9);
    expect(tree[3]).toMatchObject({ planet: 'Saturn', startDate: '2024-05-14' });
  });
});

describe('buildBook', () => {
  it('assembles provider data, calculations and interpretation, with passing validation', async () => {
    bookProvider.fetchBookData.mockResolvedValue(providerData());
    const book = await buildBook(kundali);

    expect(book.kundaliId).toBe(1);
    expect(book.meta.validation).toEqual({
      chartsComplete: true, dashaTreeValid: true, dashaTreeErrors: [], pratyantarMatchesProvider: true,
    });
    expect(book.calculated.dasha.current).toMatchObject({
      maha: { planet: 'Saturn' }, antar: { planet: 'Saturn' }, pratyantar: { planet: 'Rahu' },
    });
    // The full third level is present for every Mahadasha, including past ones.
    expect(book.calculated.dasha.tree.every((m) => m.children.every((a) => a.children.length === 9))).toBe(true);
    expect(book.calculated.dasha.tree).toHaveLength(9);
    expect(book.calculated.houses).toHaveLength(12);
    expect(book.calculated.houses[0]).toMatchObject({ sign: 'Aquarius', lord: 'Saturn' });
    expect(book.calculated.strengths.find((s) => s.planet === 'Moon').shadbalaPercent).toBeGreaterThan(100);
    expect(book.calculated.sadeSati).toMatchObject({ active: true, phase: 'setting' });
    expect(Object.keys(book.interpretation.lifeAreas)).toHaveLength(6);
    expect(book.interpretation.remedies.planets.map((p) => p.planet)).toContain('Saturn');
    expect(book.provider.bhavaChalit.status).toBe('unavailable');
  });

  it('still builds a coherent book when every provider section is unavailable (nothing invented)', async () => {
    bookProvider.fetchBookData.mockResolvedValue({
      meta: sample.meta,
      charts: { status: 'unavailable', data: {}, missing: { D9: 'HTTP 500' } },
      shadbala: unavailable('HTTP 403'),
      dashaNow: unavailable('HTTP 500'),
      panchang: unavailable('HTTP 500'),
      bhavaChalit: unavailable('not offered'),
    });
    kundaliService.getTransitsForKundali.mockRejectedValue(new Error('geocoder down'));

    const book = await buildBook(kundali);

    expect(book.meta.validation.chartsComplete).toBe(false);
    expect(book.meta.validation.pratyantarMatchesProvider).toBeNull(); // cannot cross-check, so not claimed
    expect(book.calculated.transits).toMatchObject({ status: 'unavailable', data: null });
    expect(book.calculated.sadeSati).toBeNull();
    expect(book.calculated.strengths.every((s) => s.shadbalaPercent === null)).toBe(true);
    expect(book.interpretation.lifeAreas.marriage.divisional.houses).toBeNull();
    expect(book.interpretation.lifeAreas.marriage.significators[0].shadbalaPercent).toBeNull();
    const reasons = book.interpretation.remedies.planets.flatMap((p) => p.reasons.map((r) => r.type));
    expect(reasons).not.toContain('lowShadbala'); // no shadbala data -> no shadbala-based claim
    expect(book.calculated.houses).toHaveLength(12); // pure calculation from natal positions still works
  });

  it('propagates invalid birth data errors from the provider', async () => {
    bookProvider.fetchBookData.mockRejectedValue(Object.assign(new Error('Invalid birth data'), { statusCode: 422 }));
    await expect(buildBook(kundali)).rejects.toMatchObject({ statusCode: 422 });
  });
});

describe('getBook (access, cache, concurrency)', () => {
  beforeEach(() => {
    kundaliService.getKundaliById.mockResolvedValue(kundali);
    bookProvider.fetchBookData.mockResolvedValue(providerData());
  });

  it('checks access through the kundali service before anything else', async () => {
    kundaliService.getKundaliById.mockRejectedValue(Object.assign(new Error('nf'), { statusCode: 404 }));
    await expect(getBook(1, { accessToken: 'bad' })).rejects.toMatchObject({ statusCode: 404 });
    expect(bookRepo.find).not.toHaveBeenCalled();
    expect(bookProvider.fetchBookData).not.toHaveBeenCalled();
  });

  it('returns the cached book without calling the provider', async () => {
    bookRepo.find.mockResolvedValue({ cached: true });
    await expect(getBook(1, { accessToken: 't' })).resolves.toEqual({ cached: true });
    expect(bookProvider.fetchBookData).not.toHaveBeenCalled();
  });

  it('generates and saves on a cache miss; only admins can force a refresh', async () => {
    bookRepo.find.mockResolvedValue({ cached: true });
    const refreshedByVisitor = await getBook(1, { accessToken: 't', refresh: true, isAuthenticated: false });
    expect(refreshedByVisitor).toEqual({ cached: true });

    const refreshedByAdmin = await getBook(1, { refresh: true, isAuthenticated: true });
    expect(refreshedByAdmin.kundaliId).toBe(1);
    expect(bookRepo.save).toHaveBeenCalledTimes(1);
  });

  it('runs one provider job for simultaneous requests for the same kundali', async () => {
    bookRepo.find.mockResolvedValue(null);
    const results = await Promise.all([1, 2, 3].map(() => getBook(1, { accessToken: 't' })));
    expect(bookProvider.fetchBookData).toHaveBeenCalledTimes(1);
    expect(results[0]).toBe(results[1]);
    expect(bookRepo.save).toHaveBeenCalledTimes(1);
  });
});
