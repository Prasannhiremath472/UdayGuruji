const {
  validateBirthInput, validateChartOutput, validateShadbala, validateDashaTree,
} = require('../src/utils/bookValidators');
const chartFixture = require('./fixtures/chart-d2.json');
const shadbalaSummary = require('./fixtures/shadbala-summary.json');
const shadbalaBreakup = require('./fixtures/shadbala-breakup.json');

const birth = { year: 1990, month: 1, date: 1, hours: 10, minutes: 0, latitude: 28.6139, longitude: 77.209, utcOffsetHours: 5.5 };

describe('validateBirthInput', () => {
  it('accepts a valid birth', () => {
    expect(validateBirthInput(birth).valid).toBe(true);
  });
  it('rejects impossible dates (non-leap Feb 29) and out-of-range values', () => {
    expect(validateBirthInput({ ...birth, year: 2023, month: 2, date: 29 }).valid).toBe(false);
    expect(validateBirthInput({ ...birth, year: 2024, month: 2, date: 29 }).valid).toBe(true);
    expect(validateBirthInput({ ...birth, hours: 24 }).valid).toBe(false);
    expect(validateBirthInput({ ...birth, latitude: 95 }).valid).toBe(false);
    expect(validateBirthInput({ ...birth, utcOffsetHours: 20 }).valid).toBe(false);
    expect(validateBirthInput({ ...birth, year: 1700 }).valid).toBe(false);
  });
});

describe('validateChartOutput', () => {
  it('accepts a real provider chart response', () => {
    expect(validateChartOutput(chartFixture.output)).toEqual({ valid: true, errors: [] });
  });
  it('flags a planet whose house contradicts its sign', () => {
    const bad = JSON.parse(JSON.stringify(chartFixture.output));
    const sun = Object.values(bad).find((e) => e.name === 'Sun');
    sun.house_number = (sun.house_number % 12) + 1;
    const res = validateChartOutput(bad);
    expect(res.valid).toBe(false);
    expect(res.errors[0]).toMatch(/Sun.*inconsistent/);
  });
  it('flags a missing planet and a missing ascendant', () => {
    const noKetu = Object.fromEntries(Object.entries(chartFixture.output).filter(([, v]) => v.name !== 'Ketu'));
    expect(validateChartOutput(noKetu).errors).toContain('Ketu missing');
    const noAsc = Object.fromEntries(Object.entries(chartFixture.output).filter(([, v]) => v.name !== 'Ascendant'));
    expect(validateChartOutput(noAsc).valid).toBe(false);
    expect(validateChartOutput(null).valid).toBe(false);
  });
});

describe('validateShadbala', () => {
  it('accepts real summary + break-up responses', () => {
    expect(validateShadbala(shadbalaSummary.output, shadbalaBreakup.output).valid).toBe(true);
  });
  it('flags incomplete data', () => {
    const partial = { ...shadbalaSummary.output };
    delete partial.Saturn;
    expect(validateShadbala(partial, shadbalaBreakup.output).valid).toBe(false);
    expect(validateShadbala(null, null).valid).toBe(false);
  });
});

describe('validateDashaTree', () => {
  const tree = [
    { planet: 'Venus', startDate: '1987-01-01', endDate: '1990-01-01' },
    { planet: 'Sun', startDate: '1990-01-01', endDate: '1996-01-01' },
    { planet: 'Moon', startDate: '1996-01-01', endDate: '2006-01-01' },
    { planet: 'Mars', startDate: '2006-01-01', endDate: '2013-01-01' },
  ];
  it('accepts contiguous periods of the classical length', () => {
    expect(validateDashaTree(tree).valid).toBe(true);
  });
  it('flags a gap and a wrong period length', () => {
    const gap = tree.map((n) => ({ ...n }));
    gap[2].startDate = '1996-06-01';
    expect(validateDashaTree(gap).valid).toBe(false);
    const wrong = tree.map((n) => ({ ...n }));
    wrong[2].endDate = '2003-01-01';
    expect(validateDashaTree(wrong).errors.join()).toMatch(/Moon mahadasha length/);
    expect(validateDashaTree([]).valid).toBe(false);
  });
});
