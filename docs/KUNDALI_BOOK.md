# Kundali Book (complete Janam Kundali PDF)

A 50-60 page, A4, printable horoscope book in English, Hindi and Marathi, generated
from a saved kundali. Open it from a report with **Complete Kundali Book**
(`/report/:id/book`), then use the browser's **Print -> Save as PDF**.

> Why browser print and not a server-made PDF: Hostinger's Cloud plan blocks Chromium
> (`pthread_create: Resource temporarily unavailable`), so `/kundalis/:id/pdf` cannot work
> there. The book is laid out as fixed A4 sheets so the browser prints it exactly.

## 1. Audit of the astrology API integration

Source of truth: the provider's endpoint catalogue (95 endpoints) plus live probing with the
project's API key (free plan). Base URL `https://json.freeastrologyapi.com`, header `x-api-key`.

### Integrated before this work (10 of 95)

| Area | Endpoints |
|---|---|
| Kundali | `/planets/extended`, `/navamsa-chart-info`, `/vimsottari/maha-dasas-and-antar-dasas` |
| Panchang | `/tithi-durations`, `/nakshatra-durations`, `/yoga-durations`, `/karana-durations`, `/vedicweekday`, `/getsunriseandset`, `/good-bad-times` |

Computed locally (no provider endpoint exists): Ashtakavarga, Yogas, Doshas, transits (current
sky from `/planets/extended`), Gun Milan (local tables).

### Added (verified live, HTTP 200 on the free plan)

| Chapter | Endpoints |
|---|---|
| Divisional charts | `/d2` `/d3` `/d4` `/d5` `/d6` `/d7` `/d8` `/d10` `/d11` `/d12` `/d16` `/d20` `/d24` `/d27` `/d30` `/d40` `/d45` `/d60` `-chart-info`, and D9 re-fetched with sign data |
| Shadbala | `/shadbala/summary`, `/shadbala/break-up` |
| Current dasha cross-check | `/vimsottari/dasa-information` |
| Panchang extras | `/lunarmonthinfo`, `/rituinfo`, `/samvatinfo`, `/aayanam`, `/hora-timings`, `/choghadiya-timings` |
| Matching (provider method only) | `/match-making/ashtakoot-score` - `getAshtakootScore()`; the existing local matching is unchanged |

### Not available (marked "unavailable", never estimated)

| Item | Reason |
|---|---|
| Bhava Chalit chart | No endpoint in the provider catalogue |
| `/complete-panchang` | Documented as not available on the Free package (403 `ACCESS_DENIED`); the detailed Panchang is built from the individual endpoints |
| Yogas / Doshas / Ashtakavarga endpoints | None exist; calculated by the software and labelled as such |
| Full Pratyantardasha table | Provider only answers for one date (~81 calls per kundali) - see below |

### Calculation consistency

Every request carries the same settings: Lahiri ayanamsha, topocentric observation point, the
birth's coordinates and UTC offset (sent as both `settings` and `config`, which the older and
newer endpoints respectively read).

## 2. Where each chapter's content comes from

Each page shows a label: **API** (calculated by the astrology API), **calculated** (by this
software from the chart), **software interpretation** (rule-based text), or **mixed**.

| # | Chapter | Source |
|---|---|---|
| 1 | Birth information | Input data |
| 2 | Lagna and Rashi | API positions + software text |
| 3-4 | Planetary positions, planet-wise | API positions; dignity by software |
| 5 | Rashi chart D1 (North + South) | API |
| 6 | Bhava Chalit / house table | Not offered; whole-sign house table by software |
| 7 | Divisional charts D2-D60 (19 charts, North + South) | API |
| 8 | Twelve houses | Software, from positions |
| 9 | Aspects and conjunctions | Software (graha drishti) |
| 10-11 | Yogas, Doshas | Software rules (16 yogas, 8 doshas checked) |
| 12 | Shadbala | API |
| 13 | Vimshottari | Maha/Antar from API; Pratyantar calculated |
| 14 | Ashtakavarga | Software (classical tables) |
| 15 | Panchang | API |
| 16 | Ashtakoot Gun Milan | Native's Moon-based attributes by software; score needs a partner |
| 17-22 | Marriage, career, finance, education, family, health | Software rules over houses, lords, significators, divisional charts and Shadbala |
| 23 | Transits | Current sky vs natal Lagna; Sade Sati by rule |
| 24 | Remedies | Software selection; traditional remedies text |

Pratyantardasha is the fixed proportional split of each Antardasha (sub-period = antardasha
length x lord's years / 120). It is cross-checked against the provider's own answer for today
and the result is recorded in `meta.validation.pratyantarMatchesProvider`.

## 3. Architecture

```
GET /api/v1/kundalis/:id/book            (same access rules as viewing the kundali)
  kundaliBookService.getBook             cache -> kundali_books table; one job per kundali
    kundaliBookProvider.fetchBookData    ~40 provider calls, 3 at a time, 429 back-off
      bookValidators                     birth input, chart consistency, shadbala, dasha tree
    vimshottariService                   pratyantar split + current periods
    bookInterpretationService            houses, aspects, yogas, life areas, remedies
frontend /report/:id/book
  book/chapters.jsx -> pages             pages are chunked to fit A4, so the table of contents
  book/KundaliBook.jsx                   and page numbers are exact
  book/BookChart.jsx                     North + South Indian SVG charts
  i18n/book/{en,hi,mr}.json              all book text (loaded only on the book page)
```

* Provider failure of one section marks only that section "not available".
* The backend returns language-neutral facts; the frontend turns them into text, so the same
  cached book prints in any of the three languages.
* The cache table is created on first use (`CREATE TABLE IF NOT EXISTS`, same as migration
  `018_create_kundali_books.sql`), so no manual database step is needed on Hostinger.
* Provider quota: about 40 calls per kundali, once (cached). Admins can force a refresh with
  `?refresh=1`.

## 4. Tests and the sample

```
cd backend  && npx jest                 # includes provider, validation, dasha, interpretation,
                                        # orchestration (missing data, cache) and PDF rendering
cd frontend && npm test                 # translation key parity, pagination, chart helpers
cd frontend && npm run build
cd backend  && npm run book:sample      # renders en/hi/mr PDFs, fails on any page overflow
```

`docs/samples/Sample-Kundali-Book-{en,hi,mr}.pdf` were produced from live provider data for a
generic birth (1 Jan 1990, 10:00, New Delhi). Regenerate the data with
`npm run book:fixture` (uses ~40 provider calls).

## 5. Known limits

* Bhava Chalit is unavailable (provider), and Complete Panchang needs a paid plan.
* Life-area readings are classical rule summaries, not predictions; remedies are customary
  practices. Both are stated in the book.
* Rahu/Ketu aspects: only the 7th is applied (schools differ).
* Ashtakavarga and Gun Milan tables were not cross-checked against a second calculator
  (noted in their source files).
* A bug was found and fixed while building this: the Gana table in
  `constants/gunaMilanTables.js` had 8 nakshatras in the wrong group (Bharani, Mrigashira, Ardra,
  Purva Phalguni, Hasta, Swati, Dhanishta, Purva Bhadrapada). It now follows the classical list;
  this changes the Gana koota in the existing Kundali Matching feature for people born under
  those nakshatras.
