# Kundali Book (complete Janam Kundali PDF)

A 65-70 page, A4, printable horoscope book in English, Hindi and Marathi, generated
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
| Panchang extras | `/lunarmonthinfo`, `/rituinfo`, `/samvatinfo`, `/aayanam`, `/hora-timings`, `/choghadiya-timings`, `/good-bad-times` (Rahu Kalam, Yama Gandam, Gulika Kalam, Abhijit, Amrit Kaal, Brahma Muhurat, Dur Muhurat, Varjyam) |
| Lagna details | `/planets/extended` Ascendant entry: degree, nakshatra, pada, nakshatra lord |
| Gun Milan with a partner | `/match-making/ashtakoot-score`, used by the book's optional partner form |

### Not available (marked "unavailable", never estimated)

| Item | Reason |
|---|---|
| Bhava Chalit chart | No endpoint in the provider catalogue |
| `/complete-panchang` | Documented as not available on the Free package (403 `ACCESS_DENIED`); the detailed Panchang is built from the individual endpoints |
| Yogas / Doshas / Ashtakavarga endpoints | None exist; calculated by the software and labelled as such |

### Calculation consistency

Every request carries the same settings: Lahiri ayanamsha, topocentric observation point, the
birth's coordinates and UTC offset (sent as both `settings` and `config`, which the older and
newer endpoints respectively read).

## 2. Where each chapter's content comes from

Each page shows a label: **API** (calculated by the astrology API), **calculated** (by this
software from the chart), **software interpretation** (rule-based text), or **mixed**.

| # | Chapter | Source |
|---|---|---|
| 1 | Kundali at a Glance | Summary of the chapters below |
| 2 | Birth information | Input data |
| 3 | Lagna and Rashi (with Lagna degree, nakshatra, character of Lagna and Moon sign) | API positions + software text |
| 4 | Janma Nakshatra profile (lord, deity, symbol, Gana, Yoni, Nadi, Lagna nakshatra) | API + fixed reference text |
| 5-6 | Planetary positions (dignity, combust, Vargottama), planet-wise analysis | API positions; the rest by software |
| 7 | Functional nature of planets (Yogakaraka, benefics, malefics, marakas), combustion, Vargottama | Software (Parashari rules) |
| 8 | Jaimini karakas and Karakamsa | Software, from degrees and D9 |
| 9 | Rashi chart D1 (North + South) | API |
| 10 | Bhava Chalit / house table | Not offered by the API; whole-sign house table by software |
| 11 | Divisional charts D2-D60 (19 charts, North + South) | API |
| 12 | Twelve houses | Software, from positions |
| 13 | Aspects and conjunctions | Software (graha drishti) |
| 14-15 | Yogas (29 rules), Doshas (14 rules) | Software rules |
| 16 | Shadbala | API |
| 17 | Vimshottari: Maha, Antar (with relation to the Maha lord), complete Pratyantar table | Maha/Antar from API; Pratyantar calculated |
| 18 | Dasha Phala: effects of each Mahadasha | Software, from lordship, placement, dignity, strength |
| 19 | Ashtakavarga | Software (classical tables, checked against the fixed totals 48/49/39/54/56/52/39 = 337) |
| 20 | Panchang, with auspicious/inauspicious periods and the periods the birth time falls in | API |
| 21 | Ashtakoot Gun Milan: native's attributes; with a partner, the full 36-point score | API score + local cross-check |
| 22-27 | Marriage, career, finance, education, family, health | Software rules over houses, lords, significators, divisional charts and Shadbala |
| 28 | Transits | Current sky vs natal Lagna; Sade Sati by rule |
| 29 | Remedies | Software selection; traditional remedies text |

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

## 5. Gun Milan with a partner

The book's toolbar has **Add partner for Gun Milan** (name, date, time and place of birth). The
partner's details are sent to `POST /kundalis/:id/book/gun-milan`, used for that one calculation
and **not stored**. The page shows the API's 36-point score as the authority, and the classical
site's own Gun Milan calculation as a cross-check.

**Matching accuracy (fixed):** while building this, the site's own Gun Milan (used by the
Matching page) disagreed with the astrology API (live example: API 25, site 27). Causes: a reversed
Varna comparison, Graha Maitri computed from nakshatra lords instead of Moon-sign lords (and with a
non-classical friendship grid), a Nadi grouping by index mod 3 instead of the zig-zag
Adi/Madhya/Antya/Antya/Madhya/Adi pattern, simplified Vashya/Yoni/Gana scoring, and Janma Tara
not treated as unfavourable. All were corrected from the API's own behaviour.

* **Evidence:** 201 random and targeted bride/groom pairs were recorded from the API
  (`tests/fixtures/ashtakootSamples.json`); `tests/ashtakootParity.test.js` requires the site's
  calculation to give the same score on every koota and the same total. All 105 distinct Yoni
  pairs were checked individually (one cell of my first table was wrong: Horse-Deer is 2).
* **Vashya for Sagittarius/Capricorn Moons** depends on the Moon's degree (Sagittarius: Manav
  below 15, Chatushpada above; Capricorn: Chatushpada below 15, Jalachara above). Matching and the
  book now pass the Moon's degree. Without it, the nakshatra is used and agrees with the API in
  over 80% of those pairs.
* **Effect on existing data:** matches already saved in `kundali_matches` keep their old stored
  scores; new matches use the corrected scoring.
* The API's 28th "star" (an Abhijit slot) has no equivalent in the 27-nakshatra system and is not
  modelled.

## 6. Known limits

* Bhava Chalit is unavailable (provider), and Complete Panchang needs a paid plan.
* Life-area and Dasha Phala readings are classical rule summaries, not predictions; remedies
  are customary practices. Both are stated in the book. No AI-written text is used (the Gemini
  key is not set), so every sentence comes from fixed, reviewed text.
* Rahu/Ketu aspects: only the 7th is applied (schools differ). Planet friendships follow BPHS.
* Yoga and dosha definitions differ between schools; the rules used are listed in
  `bookAdvancedService.js` and each is stated mechanically in the book.
* Existing-code bugs found and fixed on the way: the Gana table had 8 nakshatras in the wrong
  group; Matching could not read the provider's nakshatra spellings (e.g. "Poorvaashaada"); and the
  Gun Milan problems listed in section 5.
