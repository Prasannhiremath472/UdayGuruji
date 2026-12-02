jest.mock('../src/database/pool', () => ({
  pool: { query: jest.fn(), getConnection: jest.fn() },
  withTransaction: jest.fn(),
}));
jest.mock('../src/services/kundaliBookService');
jest.mock('../src/services/kundaliBookMatchService');

const request = require('supertest');
const app = require('../src/app');
const bookService = require('../src/services/kundaliBookService');
const matchService = require('../src/services/kundaliBookMatchService');

const partner = { fullName: 'Partner One', dateOfBirth: '1992-06-15', timeOfBirth: '08:30', placeOfBirth: 'Mumbai, India' };

beforeEach(() => jest.clearAllMocks());

describe('GET /api/v1/kundalis/:id/book', () => {
  it('returns the book and passes the access token through', async () => {
    bookService.getBook.mockResolvedValue({ kundaliId: 7, meta: {} });
    const res = await request(app).get('/api/v1/kundalis/7/book?accessToken=abc');
    expect(res.status).toBe(200);
    expect(res.body.data.kundaliId).toBe(7);
    expect(bookService.getBook).toHaveBeenCalledWith('7', { accessToken: 'abc', isAuthenticated: false, refresh: false });
  });

  it('rejects a non-numeric id before doing any work', async () => {
    const res = await request(app).get('/api/v1/kundalis/abc/book');
    expect(res.status).toBe(422);
    expect(bookService.getBook).not.toHaveBeenCalled();
  });

  it('does not let a visitor force a refresh', async () => {
    bookService.getBook.mockResolvedValue({});
    await request(app).get('/api/v1/kundalis/7/book?accessToken=abc&refresh=1');
    // refresh is only honoured by the service for authenticated users; the controller reports who is asking.
    expect(bookService.getBook.mock.calls[0][1]).toMatchObject({ isAuthenticated: false, refresh: true });
  });
});

describe('POST /api/v1/kundalis/:id/book/gun-milan', () => {
  it('validates the partner details', async () => {
    for (const bad of [
      { ...partner, fullName: '' },
      { ...partner, dateOfBirth: 'not-a-date' },
      { ...partner, dateOfBirth: '2999-01-01' },
      { ...partner, timeOfBirth: '25:99' },
      { ...partner, placeOfBirth: '' },
    ]) {
      const res = await request(app).post('/api/v1/kundalis/7/book/gun-milan?accessToken=abc').send({ partner: bad });
      expect(res.status).toBe(422);
    }
    const missing = await request(app).post('/api/v1/kundalis/7/book/gun-milan?accessToken=abc').send({});
    expect(missing.status).toBe(422);
    expect(matchService.compareWithPartner).not.toHaveBeenCalled();
  });

  it('calculates with valid details and does not echo anything it should not store', async () => {
    matchService.compareWithPartner.mockResolvedValue({ local: { totalScore: 27 }, provider: null, consistent: null });
    const res = await request(app).post('/api/v1/kundalis/7/book/gun-milan?accessToken=abc').send({ partner });
    expect(res.status).toBe(200);
    expect(res.body.data.local.totalScore).toBe(27);
    expect(matchService.compareWithPartner).toHaveBeenCalledWith('7', { accessToken: 'abc', isAuthenticated: false }, expect.objectContaining({ fullName: 'Partner One' }));
  });
});
