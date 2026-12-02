const { computePratyantars, currentPeriods, withPratyantars, findNodeAt } = require('../src/services/vimshottariService');
const dasaInfo = JSON.parse(require('./fixtures/dasa-information.json').output);

const day = (s) => s.slice(0, 10);
const DAY_MS = 86400000;

describe('computePratyantars', () => {
  const antar = { planet: 'Saturn', startDate: '2024-05-14', endDate: '2027-05-18' };
  const rows = computePratyantars(antar);

  it('produces nine sub-periods starting with the antardasha lord, in cycle order', () => {
    expect(rows.map((r) => r.planet)).toEqual(
      ['Saturn', 'Mercury', 'Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter']
    );
    expect(rows.every((r) => r.level === 3)).toBe(true);
  });
  it('is contiguous and exactly spans the antardasha', () => {
    expect(rows[0].startDate).toBe('2024-05-14');
    expect(rows[8].endDate).toBe('2027-05-18');
    for (let i = 1; i < rows.length; i += 1) expect(rows[i].startDate).toBe(rows[i - 1].endDate);
  });
  it('splits proportionally to the Vimshottari years (Saturn 19/120)', () => {
    const span = Date.parse('2027-05-18') - Date.parse('2024-05-14');
    const saturn = Date.parse(rows[0].endDate) - Date.parse(rows[0].startDate);
    expect(Math.abs(saturn - span * (19 / 120))).toBeLessThan(DAY_MS);
  });
  it('matches the provider for a real date (within one day)', () => {
    // Provider: on 2026-12-02 the pratyantar is Rahu, 2026-07-10 -> 2026-12-22,
    // inside Saturn/Saturn (2024-05-14 -> 2027-05-18).
    const rahu = rows.find((r) => r.planet === 'Rahu');
    const p = dasaInfo.pratyantar_dasa;
    expect(rahu.planet).toBe(p.Lord);
    expect(Math.abs(Date.parse(rahu.startDate) - Date.parse(day(p.start_time)))).toBeLessThanOrEqual(DAY_MS);
    expect(Math.abs(Date.parse(rahu.endDate) - Date.parse(day(p.end_time)))).toBeLessThanOrEqual(DAY_MS);
  });
  it('returns nothing for an unknown lord or bad dates', () => {
    expect(computePratyantars({ planet: 'Pluto', startDate: '2024-01-01', endDate: '2025-01-01' })).toEqual([]);
    expect(computePratyantars({ planet: 'Sun', startDate: 'x', endDate: 'y' })).toEqual([]);
  });
});

describe('currentPeriods / withPratyantars', () => {
  const tree = [
    { planet: 'Saturn', startDate: '2024-05-14', endDate: '2043-05-15', children: [
      { planet: 'Saturn', startDate: '2024-05-14', endDate: '2027-05-18' },
      { planet: 'Mercury', startDate: '2027-05-18', endDate: '2030-01-25' },
    ] },
    { planet: 'Mercury', startDate: '2043-05-15', endDate: '2060-05-15', children: [
      { planet: 'Mercury', startDate: '2043-05-15', endDate: '2045-10-12' },
    ] },
    { planet: 'Ketu', startDate: '2060-05-15', endDate: '2067-05-15', children: [
      { planet: 'Ketu', startDate: '2060-05-15', endDate: '2061-01-01' },
    ] },
  ];
  it('finds maha, antar and pratyantar for a date', () => {
    const cur = currentPeriods(tree, '2026-12-02');
    expect(cur.maha.planet).toBe('Saturn');
    expect(cur.antar.planet).toBe('Saturn');
    expect(cur.pratyantar.planet).toBe('Rahu');
  });
  it('returns null outside the tree', () => {
    expect(currentPeriods(tree, '1900-01-01')).toBeNull();
    expect(findNodeAt([], '2026-01-01')).toBeNull();
  });
  it('can include earlier Mahadashas for the full table', () => {
    const out = withPratyantars(tree, '2043-06-01', 3, { includePast: true });
    expect(out.every((m) => m.children.every((a) => a.children.length === 9))).toBe(true);
  });
  it('attaches pratyantars only to the current and next mahadasha', () => {
    const out = withPratyantars(tree, '2026-12-02', 2);
    expect(out[0].children[0].children).toHaveLength(9);
    expect(out[1].children[0].children).toHaveLength(9);
    expect(out[2].children[0].children).toBeUndefined();
  });
});
