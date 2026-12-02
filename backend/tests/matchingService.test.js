jest.mock('../src/services/kundaliService', () => ({ computeAstrologyResult: jest.fn() }));
jest.mock('../src/repositories/matchRepository', () => ({
  create: jest.fn(),
  findById: jest.fn(),
  fetchAccessTokenById: jest.fn(),
  findByCustomerId: jest.fn(),
}));

const kundaliService = require('../src/services/kundaliService');
const matchRepository = require('../src/repositories/matchRepository');
const { generateMatch } = require('../src/services/matchingService');

const person = (name) => ({ fullName: name, dateOfBirth: '1990-01-01', timeOfBirth: '10:00', placeOfBirth: 'Delhi' });
const astrology = (rashi, nakshatra, moonDegree) => ({
  location: {},
  result: { rashi, nakshatra, planets: [{ planet: 'Sun', degree: 1 }, { planet: 'Moon', degree: moonDegree }] },
});

beforeEach(() => {
  jest.clearAllMocks();
  matchRepository.create.mockResolvedValue({ id: 5, accessToken: 't' });
  matchRepository.findById.mockResolvedValue({ id: 5 });
});

describe('generateMatch', () => {
  it('passes each Moon\'s degree so Sagittarius/Capricorn Vashya is exact', async () => {
    // Groom: Sagittarius Moon at 3 degrees (Manav). Bride: Taurus (Chatushpada) -> Vashya 1.
    // With the Moon at 20 degrees the groom would be Chatushpada -> Vashya 2.
    kundaliService.computeAstrologyResult
      .mockResolvedValueOnce(astrology('Sagittarius', 'Mula', 3))
      .mockResolvedValueOnce(astrology('Taurus', 'Rohini', 10));
    await generateMatch({ groom: person('G'), bride: person('B') });
    const saved = matchRepository.create.mock.calls[0][0];
    expect(saved.kootas.find((k) => k.name === 'Vashya').score).toBe(1);

    jest.clearAllMocks();
    matchRepository.create.mockResolvedValue({ id: 6, accessToken: 't' });
    matchRepository.findById.mockResolvedValue({ id: 6 });
    kundaliService.computeAstrologyResult
      .mockResolvedValueOnce(astrology('Sagittarius', 'Purva Ashadha', 20))
      .mockResolvedValueOnce(astrology('Taurus', 'Rohini', 10));
    await generateMatch({ groom: person('G'), bride: person('B') });
    expect(matchRepository.create.mock.calls[0][0].kootas.find((k) => k.name === 'Vashya').score).toBe(2);
  });

  it('accepts the provider\'s nakshatra spellings', async () => {
    kundaliService.computeAstrologyResult
      .mockResolvedValueOnce(astrology('Sagittarius', 'Poorvaashaada', 20))
      .mockResolvedValueOnce(astrology('Cancer', 'Aaslesha', 10));
    await generateMatch({ groom: person('G'), bride: person('B') });
    const saved = matchRepository.create.mock.calls[0][0];
    expect(saved.totalScore).toBeGreaterThanOrEqual(0);
    expect(saved.kootas).toHaveLength(8);
  });
});
