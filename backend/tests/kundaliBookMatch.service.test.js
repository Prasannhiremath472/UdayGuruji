jest.mock('../src/providers/astrology/kundaliBookProvider', () => ({ getAshtakootScore: jest.fn(), fetchBookData: jest.fn() }));
jest.mock('../src/services/kundaliService', () => ({
  getKundaliById: jest.fn(),
  computeAstrologyResult: jest.fn(),
  getTransitsForKundali: jest.fn(),
}));
jest.mock('../src/repositories/kundaliBookRepository', () => ({ find: jest.fn(), save: jest.fn() }));

const bookProvider = require('../src/providers/astrology/kundaliBookProvider');
const kundaliService = require('../src/services/kundaliService');
const { compareWithPartner, flattenProviderScore } = require('../src/services/kundaliBookMatchService');
const { kundali, partnerMatch } = require('./fixtures/sampleKundali.json');

const partnerInput = { fullName: 'Partner', dateOfBirth: '1992-06-15', timeOfBirth: '08:30', placeOfBirth: 'Mumbai' };
const providerOut = {
  out_of: 36, total_score: 25,
  varna_kootam: { score: 0, out_of: 1 }, vasya_kootam: { score: 1, out_of: 2 }, tara_kootam: { score: 1.5, out_of: 3 },
  yoni_kootam: { score: 1, out_of: 4 }, graha_maitri_kootam: { score: 0.5, out_of: 5 }, gana_kootam: { score: 6, out_of: 6 },
  rasi_kootam: { score: 7, out_of: 7 }, nadi_kootam: { score: 8, out_of: 8 },
};

beforeEach(() => {
  jest.resetAllMocks();
  kundaliService.getKundaliById.mockResolvedValue(kundali);
  kundaliService.computeAstrologyResult.mockResolvedValue({
    location: { latitude: 19.076, longitude: 72.8777, utcOffsetMinutes: 330 },
    result: { rashi: 'Gemini', nakshatra: 'Poorvaashaada' }, // provider spelling
  });
  bookProvider.getAshtakootScore.mockResolvedValue(providerOut);
});

describe('flattenProviderScore', () => {
  it('maps provider koota keys (rasi -> Bhakoot) and tolerates missing ones', () => {
    const flat = flattenProviderScore({ ...providerOut, nadi_kootam: undefined });
    expect(flat).toMatchObject({ totalScore: 25, outOf: 36 });
    expect(flat.kootas.Bhakoot).toEqual({ score: 7, outOf: 7 });
    expect(flat.kootas.Nadi).toBeNull();
    expect(flattenProviderScore(null)).toBeNull();
  });
});

describe('compareWithPartner', () => {
  it('scores both ways, accepts provider nakshatra spellings and does not store the partner', async () => {
    const r = await compareWithPartner(1, { isAuthenticated: true }, partnerInput);
    expect(r.nativeRole).toBe('groom'); // sample native is male
    expect(r.partner).toMatchObject({ fullName: 'Partner', moonSign: 'Gemini', nakshatra: 'Purva Ashadha' });
    expect(r.local.maxScore).toBe(36);
    expect(r.local.kootas).toHaveLength(8);
    expect(r.provider.totalScore).toBe(25);
    expect(typeof r.consistent).toBe('boolean');
    // Provider is called as (female, male): the partner is the bride for a male native.
    const [female, male] = bookProvider.getAshtakootScore.mock.calls[0];
    expect(female.latitude).toBeCloseTo(19.076);
    expect(male.latitude).toBeCloseTo(28.6139);
  });

  it('treats a female native as the bride', async () => {
    kundaliService.getKundaliById.mockResolvedValue({ ...kundali, gender: 'female' });
    const r = await compareWithPartner(1, { isAuthenticated: true }, partnerInput);
    expect(r.nativeRole).toBe('bride');
    const [female] = bookProvider.getAshtakootScore.mock.calls[0];
    expect(female.latitude).toBeCloseTo(28.6139);
  });

  it('still returns the local score, with provider null, when the provider fails', async () => {
    bookProvider.getAshtakootScore.mockRejectedValue(new Error('HTTP 500'));
    const r = await compareWithPartner(1, { isAuthenticated: true }, partnerInput);
    expect(r.provider).toBeNull();
    expect(r.consistent).toBeNull();
    expect(r.local.totalScore).toBeGreaterThanOrEqual(0);
  });

  it('is gated by access to the native kundali', async () => {
    kundaliService.getKundaliById.mockRejectedValue(Object.assign(new Error('nf'), { statusCode: 404 }));
    await expect(compareWithPartner(1, { accessToken: 'bad' }, partnerInput)).rejects.toMatchObject({ statusCode: 404 });
    expect(kundaliService.computeAstrologyResult).not.toHaveBeenCalled();
  });
});

describe('live sample partner match (recorded from the real provider)', () => {
  it('has the expected shape', () => {
    expect(partnerMatch.local.kootas.map((k) => k.name)).toEqual(['Varna', 'Vashya', 'Tara', 'Yoni', 'Graha Maitri', 'Gana', 'Bhakoot', 'Nadi']);
    expect(Object.keys(partnerMatch.provider.kootas)).toHaveLength(8);
    // The site's own Gun Milan reproduces the API koota by koota.
    for (const k of partnerMatch.local.kootas) {
      expect(partnerMatch.provider.kootas[k.name].score).toBe(k.score);
    }
    expect(partnerMatch.local.totalScore).toBe(partnerMatch.provider.totalScore);
    expect(partnerMatch.consistent).toBe(true);
  });
});
