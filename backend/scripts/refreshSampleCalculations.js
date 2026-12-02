/**
 * Recomputes the calculated and interpreted parts of the sample book from
 * the provider data already stored in tests/fixtures/sampleKundali.json.
 * Makes NO API calls - use it after changing calculation or interpretation
 * code. (Use `npm run book:fixture` to refresh the provider data itself.)
 *
 * Usage (from backend/):  node scripts/refreshSampleCalculations.js
 */
const fs = require('fs');
const path = require('path');

const bookProvider = require('../src/providers/astrology/kundaliBookProvider');
const kundaliService = require('../src/services/kundaliService');
const { buildBook } = require('../src/services/kundaliBookService');

const file = path.join(__dirname, '..', 'tests', 'fixtures', 'sampleKundali.json');
const fixture = JSON.parse(fs.readFileSync(file, 'utf8'));
const stored = fixture.book;

// Serve the stored provider and transit data instead of calling out.
bookProvider.fetchBookData = async () => JSON.parse(JSON.stringify({ meta: stored.meta, ...stored.provider }));
kundaliService.getTransitsForKundali = async () => ({
  generatedAt: stored.calculated.transits.data.generatedAt,
  transits: stored.calculated.transits.data.transits,
});

buildBook(fixture.kundali)
  .then((book) => {
    // Keep the original "as of" so dasha/transit snapshots stay consistent with the stored provider data.
    book.meta.asOf = stored.meta.asOf;
    fixture.book = book;
    fs.writeFileSync(file, JSON.stringify(fixture, null, 1));
    const tree = book.calculated.dasha.tree;
    console.log('rebuilt; mahadashas with full pratyantar table:', tree.filter((m) => m.children.every((a) => a.children && a.children.length === 9)).length, 'of', tree.length);
    process.exit(0);
  })
  .catch((err) => { console.error('FAILED', err.message); process.exit(1); });
