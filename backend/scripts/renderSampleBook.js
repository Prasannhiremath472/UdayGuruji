/**
 * Renders the Kundali book to PDF in headless Chrome using the sample
 * dataset (tests/fixtures/sampleKundali.json) and checks the layout.
 *
 * It serves the built frontend (../frontend/dist), answers the API calls
 * from the fixture (no backend or network needed) and, for each language:
 *   - fails if any page's content overflows its A4 sheet (cut-off content),
 *   - fails if anything is wider than its sheet,
 *   - fails if the PDF page count differs from the number of book pages,
 *   - writes the PDF to the output directory.
 *
 * Usage (from backend/, after `npm run build` in frontend/):
 *   node scripts/renderSampleBook.js [outDir] [fixture.json]
 * Set CHROME_PATH to override the browser executable.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const puppeteer = require('puppeteer-core');

const DIST = path.join(__dirname, '..', '..', 'frontend', 'dist');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'docs', 'samples'));
const FIXTURE = path.resolve(process.argv[3] || path.join(__dirname, '..', 'tests', 'fixtures', 'sampleKundali.json'));
const PORT = 4179;
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' };

function serveDist() {
  return http.createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);
    let file = path.join(DIST, urlPath);
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  }).listen(PORT);
}

async function main() {
  const chrome = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  if (!chrome) throw new Error('No Chrome/Edge found; set CHROME_PATH');
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('frontend/dist missing; run npm run build in frontend/');
  const { kundali, book, partnerMatch } = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  fs.mkdirSync(OUT, { recursive: true });

  const server = serveDist();
  const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--no-sandbox'], protocolTimeout: 240000 });
  const failures = [];

  try {
    for (const lang of ['en', 'hi', 'mr']) {
      const page = await browser.newPage();
      await page.setViewport({ width: 900, height: 1200 });
      await page.evaluateOnNewDocument((l) => localStorage.setItem('kundali_language', l), lang);
      await page.setRequestInterception(true);
      page.on('request', (req) => {
        const url = req.url();
        if (url.startsWith(`http://localhost:${PORT}`)) return req.continue();
        const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
        if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: cors });
        const json = (data) => req.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ success: true, data }) });
        if (/\/kundalis\/1\/book\/gun-milan/.test(url)) return json(partnerMatch);
        if (/\/kundalis\/1\/book/.test(url)) return json(book);
        if (/\/kundalis\/1(\?|$)/.test(url)) return json(kundali);
        if (/\/brand/.test(url)) return json({ site_name: 'UdayGuruji Kundali', logo_url: null, footer_text: null });
        return req.abort();
      });
      page.on('pageerror', (e) => failures.push(`[${lang}] page error: ${e.message}`));

      await page.goto(`http://localhost:${PORT}/report/1/book`, { waitUntil: 'networkidle0', timeout: 120000 });
      await page.waitForSelector('.bk-page', { timeout: 120000 });
      await page.evaluateHandle('document.fonts.ready');

      // Add a partner through the toolbar form, as a user would, so the sample and the
      // layout check include the Gun Milan partner page.
      if (partnerMatch) {
        const before = await page.$$eval('.bk-page', (els) => els.length);
        await page.click('.bk-partner-open');
        await page.waitForSelector('form.bk-partner');
        const fill = (name, value) => page.$eval(`input[name="${name}"]`, (el, v) => {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          setter.call(el, v);
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }, value);
        await fill('partnerName', 'Sample Partner');
        await fill('partnerDob', '1992-06-15');
        await fill('partnerTob', '08:30');
        await fill('partnerPob', 'Mumbai, India');
        await page.click('.bk-partner-go');
        await page.waitForFunction(() => !document.querySelector('form.bk-partner'), { timeout: 60000 });
        await page.waitForFunction((n) => document.querySelectorAll('.bk-page').length > n, { timeout: 30000 }, before);
      }
      // The toolbar's language switch should drive the same layout.
      const report = await page.evaluate(() => {
        const sheets = [...document.querySelectorAll('.bk-page')];
        const problems = [];
        sheets.forEach((sheet, i) => {
          const body = sheet.querySelector('.bk-page-body');
          if (body && body.scrollHeight > body.clientHeight + 1) {
            problems.push(`page ${i + 1} (${sheet.querySelector('.bk-page-title')?.textContent}): content overflows by ${body.scrollHeight - body.clientHeight}px`);
          }
          const box = sheet.getBoundingClientRect();
          const wide = [...sheet.querySelectorAll('.bk-page-body *')].find((el) => el.getBoundingClientRect().right > box.right - 8);
          if (wide) problems.push(`page ${i + 1}: <${wide.tagName.toLowerCase()}> extends past the page edge`);
        });
        return { pages: sheets.length, problems, lang: document.documentElement.lang };
      });
      failures.push(...report.problems.map((p) => `[${lang}] ${p}`));

      // Optional: SHOTS="1,2,9" also saves PNGs of those sheets (for eyeballing the layout).
      for (const n of (process.env.SHOTS || '').split(',').filter(Boolean)) {
        const sheet = await page.$(`.bk-page[data-page="${n}"]`);
        if (sheet) await sheet.screenshot({ path: path.join(OUT, `shot-${lang}-${n}.png`) });
      }

      const pdf = Buffer.from(await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }));
      // Chrome nests the page tree; the root node carries the total as the largest /Count.
      const pdfPages = Math.max(0, ...[...pdf.toString('latin1').matchAll(/\/Count (\d+)/g)].map((m) => Number(m[1])));
      if (pdfPages !== report.pages) failures.push(`[${lang}] PDF has ${pdfPages} pages but the book has ${report.pages}`);
      const file = path.join(OUT, `Sample-Kundali-Book-${lang}.pdf`);
      fs.writeFileSync(file, pdf);
      console.log(`${lang}: ${report.pages} book pages, ${pdfPages} PDF pages, ${(pdf.length / 1024).toFixed(0)} KB -> ${file}`);
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length) {
    console.error(`\nLAYOUT PROBLEMS (${failures.length}):\n- ${failures.join('\n- ')}`);
    process.exit(1);
  }
  console.log('\nLayout check passed: no overflow, page counts match.');
}

main().catch((err) => { console.error('FAILED:', err.message); process.exit(1); });
