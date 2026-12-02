const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const dist = path.join(root, '..', 'frontend', 'dist', 'index.html');
const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);
const canRun = fs.existsSync(dist) && chromeCandidates.some((p) => fs.existsSync(p));

// Needs a built frontend (npm run build in frontend/) and a local Chrome/Edge.
// Skipped, not failed, when either is missing (e.g. on a bare CI box).
(canRun ? describe : describe.skip)('Kundali book PDF rendering', () => {
  jest.setTimeout(180000);
  let out;
  let run;

  beforeAll(() => {
    out = fs.mkdtempSync(path.join(os.tmpdir(), 'kundali-book-'));
    run = spawnSync(process.execPath, [path.join(root, 'scripts', 'renderSampleBook.js'), out], { encoding: 'utf8' });
  });

  it('renders English, Hindi and Marathi books with no overflow and matching page counts', () => {
    expect({ status: run.status, err: String(run.stderr).slice(-600) }).toEqual({ status: 0, err: '' });
    expect(run.stdout).toContain('Layout check passed');
    expect(run.stderr).not.toMatch(/LAYOUT PROBLEMS/);
  });

  it.each(['en', 'hi', 'mr'])('produces a real A4 PDF of 50-80 pages (%s)', (lang) => {
    const file = path.join(out, `Sample-Kundali-Book-${lang}.pdf`);
    const data = fs.readFileSync(file);
    expect(data.subarray(0, 5).toString()).toBe('%PDF-');
    const pages = Math.max(...[...data.toString('latin1').matchAll(/\/Count (\d+)/g)].map((m) => Number(m[1])));
    expect(pages).toBeGreaterThanOrEqual(50);
    expect(pages).toBeLessThanOrEqual(80);
    const mediaBox = data.toString('latin1').match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/);
    expect(Math.round(Number(mediaBox[1]))).toBe(595); // A4 width in points
    expect(Math.round(Number(mediaBox[2]))).toBe(842); // A4 height in points
  });
});
